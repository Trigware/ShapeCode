import * as Utils from "@Utils"
import { ShapeContent, TextType, TextStylingElement, TextSegment } from "@RenderCore/RendererSharedTypes.js"
import { RenderedShape, AddShape, MeasureTextSize } from "@RenderCore/ShapeRenderer.js";
import { TextField } from "@Field/TextFieldOwner.js"

import { collapseButtonRotateBegin } from "./WindowManager.js"
import type { VirtualWindow } from "./WindowManager.js"
import { WindowElementAttribute, WindowElementData, WindowElementType } from "./VirtualWindowData.js";

const paragraphYOffsetOnMultiline: number = 10, paragraphYOffsetOnSingleline: number = 2;
const summaryContentsYOffset: number = 16;
const summarySectionOffset: number = 12, summaryTitleYOffset = 15;
const generalSectionAdditionalOffset: number = 9;

class WindowSectionElements {
    public sectionRoot: HTMLDivElement | null = null;
    public sectionContents: HTMLDivElement | null = null;
    public branchRoot: HTMLDivElement | null = null;
    public titleRootElement: HTMLDivElement | null = null;

    public constructor(public sectionData: WindowElementData) {}
}

class LayoutElementInfo {
    public constructor(public cssClass: string, public htmlElementType: Utils.ElementType = "div") {}
    public static Default(): LayoutElementInfo { return new LayoutElementInfo("CLASS_PLACEHOLDER"); }
}

interface ILineSubElement { isLast: boolean; }

class LineSubElement<T> implements ILineSubElement {
    public constructor(public underlyingElement: T, public isLast: boolean) {}
}

class LineLayoutElement {
    public subTextFields: LineSubElement<TextField>[] = [];
    public subElements: LineSubElement<HTMLElement>[] = [];
}

class WindowLayoutElement {
    public isRoot: boolean = false;
    public lineLayoutElement: LineLayoutElement | null = null;
    public isLine: boolean = false;
    public isLast: boolean = false;
    public constructor(public elementData: WindowElementData, public layoutParent: HTMLElement) {}
}

class LayoutElementGenerationResult {
    public associatedTextField: TextField | null = null;
    public constructor(public elementRoot: HTMLElement) {}
}

enum LineLayoutSubElementType { Unknown, Regular, TextField }

const layoutElementClasses: Map<WindowElementType, LayoutElementInfo> = new Map([
    [WindowElementType.Text, new LayoutElementInfo("TextElementContainer", "span")], [WindowElementType.Line, new LayoutElementInfo("LineElementContainer")],
]);

export class WindowGenerationManager {
    private owner: VirtualWindow | null = null;
    private summaryShape: RenderedShape | null = null;
    private summaryContainer: HTMLDivElement | null = null;
    private windowSections: WindowSectionElements[] = [];
    private summarySection: WindowSectionElements | null = null;
    public textFields: TextField[] = [];
    private lineLayoutElementsArr: LineLayoutElement[] = [];

    public constructor(ownerRef: VirtualWindow) { this.owner = ownerRef; }
    
    public AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null) return;

        this.textFields.length = 0;
        this.owner.windowBody = Utils.CreateDiv("WindowBody", this.owner.windowRoot);
        this.AddSummary();

        for (let sectionElement of this.owner.layoutData.sectionList) this.AddSection(sectionElement);
        this.UpdateAllSectionSizes();
    }

    private AddSummary() {
        if (this.owner === null || this.owner.layoutData === null) return;

        let windowSection: WindowSectionElements = this.AddSection(WindowElementData.Summary());
        let summaryShapeContents: ShapeContent = new ShapeContent(this.owner.layoutData.shapeText, TextType.Bolded);
        if (windowSection.sectionContents === null) return;

        this.summaryShape = AddShape(this.owner.layoutData.shapeType, Utils.Vec2.Zero(), summaryShapeContents, false, true, windowSection.sectionContents);
        let summaryShapeWidth: number = this.summaryShape.GetSize().x;
        let virtualWindowShapeScale: number = Utils.GetNumberFromRoot("--virtual-window-shape-scale"), summaryLeftPadding: number = Utils.GetFromRootPX("--summary-paragraph-left-padding");
        let descriptionOffsetX: number = summaryShapeWidth * virtualWindowShapeScale + summaryLeftPadding;
        this.summaryContainer = this.GetSummaryContentElements(windowSection.sectionContents, descriptionOffsetX);
    }

    private AddSection(sectionData: WindowElementData): WindowSectionElements {
        let resultSection: WindowSectionElements = new WindowSectionElements(sectionData);
        this.windowSections.push(resultSection);
        if (sectionData.isSummary) this.summarySection = resultSection;
        
        resultSection.sectionRoot = Utils.CreateDiv("SectionHeader", this.owner?.windowBody ?? null);
        if (this.owner === null) return resultSection;

        resultSection.branchRoot = Utils.CreateDiv("SectionBranch", resultSection.sectionRoot);
        resultSection.titleRootElement = Utils.CreateDiv("SectionTitle", resultSection.branchRoot);
        let titleTextElement: HTMLSpanElement = Utils.CreateElement("span", "SectionTitleContent", resultSection.titleRootElement) as HTMLSpanElement;
        titleTextElement.textContent = sectionData.Get(WindowElementAttribute.Title);

        let sectionDropdown: HTMLDivElement = Utils.CreateElement("div", "SectionDropdown", resultSection.titleRootElement) as HTMLDivElement;
        sectionDropdown.addEventListener("click", () => { this.owner?.interactionManager.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");

        let sectionClass: string = sectionData.isSummary ? "SummaryContents" : "SectionContents";
        resultSection.sectionContents = Utils.CreateDiv(sectionClass, resultSection.sectionRoot);
        this.GenerateSectionContents(sectionData, resultSection.sectionContents);
        return resultSection;
    }

    private GenerateSectionContents(sectionData: WindowElementData, contentsParent: HTMLElement) {
        if (sectionData.subElements.length === 0) return;

        let rootLayoutElement: WindowLayoutElement = new WindowLayoutElement(sectionData, contentsParent);
        rootLayoutElement.isRoot = true;
        let layoutElementStack: WindowLayoutElement[] = [rootLayoutElement];

        while (layoutElementStack.length > 0) {
            let currentWindowElement: WindowLayoutElement = layoutElementStack.pop()!;
            let elementGenerationResult: LayoutElementGenerationResult = new LayoutElementGenerationResult(contentsParent);
            if (!currentWindowElement.isRoot) elementGenerationResult = this.GenerateContentsElement(currentWindowElement);
            let layoutElementParent: HTMLElement = currentWindowElement.isRoot ? contentsParent : elementGenerationResult.elementRoot;
            let currentElementType: WindowElementType = currentWindowElement.elementData.elementType;

            switch (currentElementType) {
                case WindowElementType.Line:
                    let lineLayoutElement: LineLayoutElement = new LineLayoutElement();
                    currentWindowElement.lineLayoutElement = lineLayoutElement;
                    this.lineLayoutElementsArr.push(lineLayoutElement);
                    break;
                case WindowElementType.Expression:
                    if (currentWindowElement.lineLayoutElement === null || elementGenerationResult.associatedTextField === null) break;
                    this.AddElementToLineLayout(currentWindowElement.lineLayoutElement, elementGenerationResult.associatedTextField, currentWindowElement.isLast);
                    break;
                default:
                    if (currentWindowElement.lineLayoutElement === null) break;
                    this.AddElementToLineLayout(currentWindowElement.lineLayoutElement, elementGenerationResult.elementRoot, currentWindowElement.isLast);
                    break;
            }

            let subElementCount: number = currentWindowElement.elementData.subElements.length;
            for (let i: number = subElementCount - 1; i >= 0; i--) {
                let currentSubElementData: WindowElementData = currentWindowElement.elementData.subElements[i];
                let currentLayoutSubElement: WindowLayoutElement = new WindowLayoutElement(currentSubElementData, layoutElementParent);
                currentLayoutSubElement.isLast = i === subElementCount - 1;

                currentLayoutSubElement.lineLayoutElement = currentWindowElement.lineLayoutElement;
                layoutElementStack.push(currentLayoutSubElement);
            }
        }
    }

    private AddElementToLineLayout<T extends TextField | HTMLElement>(lineLayout: LineLayoutElement, subElementObject: T, isLast: boolean) {
        let lineSubElement: LineSubElement<T> = new LineSubElement<T>(subElementObject, isLast);

        if (subElementObject instanceof TextField) { lineLayout.subTextFields.push(lineSubElement as LineSubElement<TextField>); return; }
        if (subElementObject instanceof HTMLElement) { lineLayout.subElements.push(lineSubElement as LineSubElement<HTMLElement>); return; }
    }

    private GenerateContentsElement(layoutElement: WindowLayoutElement): LayoutElementGenerationResult {
        switch (layoutElement.elementData.elementType) {
            case WindowElementType.Expression: return this.CreateTextField(layoutElement);
            default: return this.CreateGenericLayoutElement(layoutElement);
        }
    }

    private CreateTextField(layoutElement: WindowLayoutElement): LayoutElementGenerationResult {
        let isFieldInlined: boolean = layoutElement.elementData.Get(WindowElementAttribute.Inline) === "true";
        let textField: TextField = new TextField(layoutElement.elementData, layoutElement.layoutParent, isFieldInlined);
        this.textFields.push(textField);
        textField.OnUpdate();

        let generationResult: LayoutElementGenerationResult = new LayoutElementGenerationResult(textField.textFieldParent!);
        generationResult.associatedTextField = textField;
        return generationResult;
    }

    private CreateGenericLayoutElement(layoutElement: WindowLayoutElement): LayoutElementGenerationResult {
        let genericElementInfo: LayoutElementInfo = layoutElementClasses.get(layoutElement.elementData.elementType) ?? LayoutElementInfo.Default();
        let genericElementContainer: HTMLSpanElement = Utils.CreateElement(genericElementInfo.htmlElementType, genericElementInfo.cssClass, layoutElement.layoutParent);

        let hasAnyFormattedContent: boolean = !layoutElement.elementData.textContent.IsEmpty();
        if (hasAnyFormattedContent) this.SetShapeContentsToElement(layoutElement.elementData.textContent, genericElementContainer);
        if (layoutElement.elementData.elementType === WindowElementType.Note) genericElementContainer.textContent = "";

        let generationResult: LayoutElementGenerationResult = new LayoutElementGenerationResult(genericElementContainer);
        return generationResult;
    }

    private GetSummaryContentElements(sectionContents: HTMLDivElement, offsetX: number): HTMLDivElement {
        let resultContainer: HTMLDivElement = Utils.CreateDiv("ShapeDescriptionContainer", sectionContents);
        Utils.SetProperty(resultContainer, "--element-offset-x", offsetX.toString() + "px");
        if (this.owner === null || this.owner.layoutData === null) return resultContainer;

        let linesContent: ShapeContent[] = this.GetSummaryLinesContent();
        for (let currentLine of linesContent) {
            let currentParagraphElement: HTMLParagraphElement = Utils.CreateElement("p", "", resultContainer) as HTMLParagraphElement;
            this.SetShapeContentsToElement(currentLine, currentParagraphElement);
        }
        
        return resultContainer;
    }

    private SetShapeContentsToElement(shapeContents: ShapeContent, contentsRoot: HTMLElement) {
        for (let currentSection of shapeContents.segments) {
            let sectionWithoutLeadingWhitespace: string = Utils.RemoveSurroundingWhitespace(currentSection.segmentContent, true);
            let sectionContainsOnlyWhitespace: boolean = sectionWithoutLeadingWhitespace.length === 0;
            if (sectionContainsOnlyWhitespace) continue;

            let currentLineRoot: HTMLElement = contentsRoot;
            let appliedTypesCount: number = currentSection.appliedTypes.length;
            if (appliedTypesCount === 0) { currentSection.appliedTypes.push(TextType.None); appliedTypesCount++; }

            for (let i: number = appliedTypesCount - 1; i >= 0; i--) {
                let appliedStyleType: TextType = currentSection.appliedTypes[i];
                let isSectionVariable: boolean = appliedStyleType === TextType.Variable;
                let stylingElementData: TextStylingElement = TextStylingElement.GetStylingElement(appliedStyleType);

                let currentStylingElement: HTMLElement = currentLineRoot;
                if (!isSectionVariable) currentStylingElement = Utils.CreateElement(stylingElementData.textType, stylingElementData.elementClass, currentLineRoot);

                currentLineRoot = currentStylingElement;
                let isFirstStylingElement: boolean = i === 0;
                if (!isFirstStylingElement) continue;
                
                let sectionContent: string = currentSection.segmentContent;
                let contentDisplayed: string = isSectionVariable ? `{{${sectionContent} is undefined}}` : sectionContent;
                currentStylingElement.textContent = contentDisplayed;
            }
        }

        let isRootChildless: boolean = contentsRoot.children.length === 0;
        if (isRootChildless) contentsRoot.remove();
    }

    private AppendLineContent(linesContent: ShapeContent[], currentContent: ShapeContent) {
        linesContent.push(currentContent.Copy());
        currentContent.segments.length = 0;
    }

    private GetSummaryLinesContent(): ShapeContent[] {
        if (this.owner === null || this.owner.layoutData === null) return [];

        let linesContent: ShapeContent[] = []; let currentContent: ShapeContent = new ShapeContent();
        let summarySegmentsArr: TextSegment[] = this.owner.layoutData.summaryContent.segments;

        for (let i: number = 0; i < summarySegmentsArr.length; i++) {
            let currentSegment: TextSegment = summarySegmentsArr[i];
            let isSegmentNewline: boolean = currentSegment.segmentContent === '\n';
            if (!isSegmentNewline) { currentContent.segments.push(currentSegment); continue; }

            this.AppendLineContent(linesContent, currentContent);
        }

        this.AppendLineContent(linesContent, currentContent);
        return linesContent;        
    }

    public GetMinimumSummaryWidth(): number {
        if (this.owner === null || this.owner.layoutData === null) return 0;

        let minimumSummaryWidth: number = 0;
        for (let currentSegment of this.owner.layoutData.summaryContent.segments) {
            if (currentSegment.segmentContent === '\n') continue;

            let segmentWordArray: string[] = currentSegment.segmentContent.split(' ');
            for (let currentWord of segmentWordArray) {
                let wordAsContent: ShapeContent = new ShapeContent(currentWord, currentSegment.appliedTypes);
                let currentWordWidth: number = MeasureTextSize(wordAsContent).x;
                if (currentWordWidth > minimumSummaryWidth) minimumSummaryWidth = currentWordWidth;
            }
        }

        return minimumSummaryWidth;
    }

    public UpdateAllSectionSizes() {
        this.UpdateParagraphSize();
        this.UpdateLineElementPortions();
        this.UpdateTextFieldSizes();
        let sectionYPos: number = 0;

        for (let i: number = 0; i < this.windowSections.length; i++) {
            let currentSection: WindowSectionElements = this.windowSections[i];
            if (currentSection.titleRootElement === null) continue;

            let isSummarySection: boolean = i === 0;
            let currentSectionHeight: number = isSummarySection ? summarySectionOffset : this.GetSectionHeight(this.windowSections[i - 1]);
            Utils.SetPropertyPX(currentSection.branchRoot, "--section-height", currentSectionHeight);
            Utils.SetPropertyPX(currentSection.sectionRoot, "--header-y-pos", sectionYPos);

            let titleElementOffset: Utils.Vec2 = new Utils.Vec2(Utils.GetFromRootPX("--default-branch-length"), currentSectionHeight - summaryTitleYOffset);
            Utils.SetVectorPropertyPX(currentSection.titleRootElement, "--offset", titleElementOffset);

            let sectionContentsX: number = this.GetSectionContentsX();
            let contentsOffset: Utils.Vec2 = new Utils.Vec2(sectionContentsX, summaryContentsYOffset);
            Utils.SetVectorPropertyPX(currentSection.sectionContents, "--contents-pos", contentsOffset);
            sectionYPos += currentSectionHeight;
        }
    }

    private UpdateLineElementPortions() {
        if (this.owner === null) return;

        let availableContentSpace: number = this.GetAvailableContentWidth();
        let gapBetweenElementsSize: number = Utils.GetFromRootPX("--gap-between-line-elements"),
            textFieldBorderSize: number = Utils.GetFromRootPX("--text-field-border-size"),
            textFieldHorizontalPadding: number = Utils.GetFromRootPX("--text-field-padding-x"),
            textFieldAdditionalWidth: number = (textFieldHorizontalPadding + textFieldBorderSize) * 2;

        for (let lineLayout of this.lineLayoutElementsArr) {
            let knownOccupiedSpace: number = 0;
            let typeOfLastLineSubElement: LineLayoutSubElementType = this.GetTypeOfLastLineSubElement(lineLayout);

            for (let currentElement of lineLayout.subElements) {
                let elementWidth: number = Utils.GetElementSize(currentElement.underlyingElement).x;
                if (!currentElement.isLast) elementWidth += gapBetweenElementsSize;
                knownOccupiedSpace += elementWidth;
            }

            let textFieldCount: number = lineLayout.subTextFields.length;
            let widthAvailableForTextFields: number = availableContentSpace - knownOccupiedSpace;
            let isTextFieldLastElement: boolean = typeOfLastLineSubElement === LineLayoutSubElementType.TextField;
            let textFieldWithGapCount: number = isTextFieldLastElement ? textFieldCount - 1 : textFieldCount;
            widthAvailableForTextFields -= gapBetweenElementsSize * textFieldWithGapCount;

            let textFieldWidth: number = widthAvailableForTextFields / textFieldCount - textFieldAdditionalWidth,
                textFieldWidthPortion: number = textFieldWidth / availableContentSpace;
            
            for (let currentTextField of lineLayout.subTextFields) {
                Utils.SetPropertyPX(currentTextField.underlyingElement.textFieldParent, "--width-portion", textFieldWidthPortion);
            }
        }
    }

    private GetTypeOfLastLineSubElement(lineLayout: LineLayoutElement): LineLayoutSubElementType {
        let elementArrToLineSubElementTypeMap: [ILineSubElement[], LineLayoutSubElementType][] = [
            [lineLayout.subTextFields, LineLayoutSubElementType.TextField], [lineLayout.subElements, LineLayoutSubElementType.Regular]
        ];

        for (let [currentSubElementArr, lineSubElementType] of elementArrToLineSubElementTypeMap) {
            let hasLastElement: boolean = currentSubElementArr.some(element => element.isLast);
            if (hasLastElement) return lineSubElementType;
        }

        return LineLayoutSubElementType.Unknown;
    }

    private UpdateTextFieldSizes() {
        let availableContentWidth: number = this.GetAvailableContentWidth();
        for (let currentTextField of this.textFields) {
            let fieldWidthPortion: number = Utils.GetPropertyPX(currentTextField.textFieldParent, "--width-portion", 1);
            let actualTextFieldWidth: number = availableContentWidth * fieldWidthPortion;
            Utils.SetPropertyPX(currentTextField.textFieldParent, "--field-size-x", actualTextFieldWidth);
        }
    }

    private GetSectionHeight(currentSection: WindowSectionElements): number {
        if (currentSection.sectionContents === null) return 0;

        let sectionHeight: number = 0;
        for (let currentElement of currentSection.sectionContents.children) {
            if (!(currentElement instanceof HTMLElement)) continue;

            let currentElementHeight: number = Utils.GetElementSize(currentElement).y;
            let elementHeightOffset: number = Utils.GetPropertyPX(currentElement, "--additional-offset-y");
            let elementBottomMargin: number = Utils.GetNumericPixels(getComputedStyle(currentElement).marginBottom);
            let elementTotalHeight: number = currentElementHeight + elementHeightOffset + elementBottomMargin;

            if (currentSection.sectionData.isSummary) sectionHeight = Math.max(sectionHeight, elementTotalHeight);
            else sectionHeight += elementTotalHeight;
        }

        sectionHeight += summaryContentsYOffset * 2 + generalSectionAdditionalOffset;
        return sectionHeight;
    }

    private GetSectionContentsX(): number {
        let branchLengthPixels: number = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize: number = Utils.GetFromRootPX("--branch-to-title-margin");
        return branchLengthPixels + branchToTitleGapSize;
    }

    private GetWindowContentGapSize(): number {
        let windowBodyPadding: number = Utils.GetFromRootPX("--window-body-padding"),
            sectionBranchLength: number = Utils.GetFromRootPX("--default-branch-length"),
            branchToTitleDist: number = Utils.GetFromRootPX("--branch-to-title-margin");
        
        let contentGapSize: number = windowBodyPadding + sectionBranchLength + branchToTitleDist;
        return contentGapSize;
    }

    private GetAvailableContentWidth(): number {
        if (this.owner === null) return 0;

        let windowWidth: number = Utils.GetPropertyPX(this.owner.windowRoot, "--size-x");
        let contentHorizontalGapSize: number = this.GetWindowContentGapSize();
        let availableContentWidth: number = windowWidth - contentHorizontalGapSize * 2;
        return availableContentWidth;
    }

    private UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null || this.summarySection === null || this.summarySection.sectionContents === null) return;

        let windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let descriptionXOffset: number = Utils.GetPropertyPX(this.summaryContainer, "--element-offset-x");
        let summaryContentsPosX: number = this.GetSectionContentsX();
        
        let windowBorderSize: number = Utils.GetFromRootPX("--window-border-size");
        let maxParagraphWidth: number = windowSize.x - descriptionXOffset - summaryContentsPosX - windowBorderSize * 2 - this.GetWindowContentGapSize();
        Utils.SetProperty(this.summaryContainer, "--appropriate-max-width", maxParagraphWidth.toString() + "px");

        let defaultLineHeight: number = Utils.GetFromRootPX("--default-summary-line-height");
        let summaryContainerChildren: HTMLCollection = this.summaryContainer.children;

        for (let i: number = 0; i < summaryContainerChildren.length - 1; i++) {
            let currentChild: HTMLElement = summaryContainerChildren[i] as HTMLElement, nextChild: HTMLElement = summaryContainerChildren[i + 1] as HTMLElement;
            let hasNextChildMultipleLines: boolean = nextChild.clientHeight > defaultLineHeight * 2;

            let paragraphYOffset: number = hasNextChildMultipleLines ? paragraphYOffsetOnMultiline : paragraphYOffsetOnSingleline;
            Utils.SetProperty(currentChild, "--paragraph-y-offset", paragraphYOffset.toString() + "px");
        }
    }
}