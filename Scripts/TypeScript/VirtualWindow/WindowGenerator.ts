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

export class WindowGenerationManager {
    private owner: VirtualWindow | null = null;
    private summaryShape: RenderedShape | null = null;
    private summaryContainer: HTMLDivElement | null = null;
    private windowSections: WindowSectionElements[] = [];
    private summarySection: WindowSectionElements | null = null;
    public textFields: TextField[] = [];

    public constructor(ownerRef: VirtualWindow) { this.owner = ownerRef; }
    
    public AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null) return;

        this.textFields.length = 0;
        this.owner.windowBody = Utils.CreateDiv("WindowBody", this.owner.windowRoot);
        this.AddSummary();

        for (let sectionElement of this.owner.layoutData.sectionList) this.AddSection(sectionElement);
        this.UpdateSectionSizes();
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
        this.GenerateSectionContents(sectionData);
        return resultSection;
    }

    private GenerateSectionContents(sectionData: WindowElementData) {
        if (sectionData.subElements.length === 0) return;

        let subElementStack: WindowElementData[] = [sectionData];

        while (subElementStack.length > 0) {
            let currentWindowElement: WindowElementData = subElementStack.pop()!;
            let isElementSectionRoot: boolean = currentWindowElement === sectionData;
            if (!isElementSectionRoot) this.GenerateContentsElement(currentWindowElement);

            if (currentWindowElement instanceof ShapeContent) continue;
            for (let i: number = currentWindowElement.subElements.length - 1; i >= 0; i--) {
                let currentSubElement: WindowElementData = currentWindowElement.subElements[i];
                subElementStack.push(currentSubElement);
            }
        }
    }

    private GenerateContentsElement(elementData: WindowElementData) {
        let latestSectionElements: WindowSectionElements = this.windowSections[this.windowSections.length - 1];
        if (latestSectionElements.sectionContents === null) return;

        switch (elementData.elementType) {
            case WindowElementType.Expression: this.CreateTextField(elementData, latestSectionElements.sectionContents); break;
            case WindowElementType.Text: this.CreateTextElement(elementData, latestSectionElements.sectionContents); break;
        }
    }

    private CreateTextField(elementData: WindowElementData, textFieldParent: HTMLDivElement) {
        let isFieldInlined: boolean = elementData.Get(WindowElementAttribute.Inline) === "true";
        let textFieldElements: TextField = new TextField(elementData, textFieldParent, isFieldInlined);
        this.textFields.push(textFieldElements);
        textFieldElements.OnUpdate();
    }

    private CreateTextElement(elementData: WindowElementData, textFieldParent: HTMLDivElement) {
        let textElementContainer: HTMLSpanElement = Utils.CreateElement("span", "TextElementContainer", textFieldParent);
        this.SetShapeContentsToElement(elementData.textContent, textElementContainer);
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
                let stylingElementData: TextStylingElement = TextStylingElement.GetStylingElement(appliedStyleType);
                let currentStylingElement: HTMLElement = Utils.CreateElement(stylingElementData.textType, stylingElementData.elementClass, currentLineRoot);

                currentLineRoot = currentStylingElement;
                let isFirstStylingElement: boolean = i === 0;
                if (isFirstStylingElement) currentStylingElement.textContent = currentSection.segmentContent;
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

    public UpdateSectionSizes() {
        this.UpdateParagraphSize();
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

    private GetRightSideWindowGapSize(): number {
        let branchLengthPixels: number = Utils.GetFromRootPX("--default-branch-length"),
            branchToTitleGapSize: number = Utils.GetFromRootPX("--branch-to-title-margin"),
            windowBodyPadding: number = Utils.GetFromRootPX("--window-body-padding"),
            distFromLeftEdge: number = branchLengthPixels + branchToTitleGapSize + windowBodyPadding;
        
        return distFromLeftEdge;
    }

    private UpdateTextFieldSizes() {
        if (this.owner === null) return;

        let windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let rightSideGapSize: number = this.GetRightSideWindowGapSize();
        let fieldAdditionGapWidth: number = Utils.GetFromRootPX("--text-field-padding-x") + Utils.GetFromRootPX("--text-field-border-size"),
            textFieldWidthOffset: number = rightSideGapSize * 2 + fieldAdditionGapWidth * 2;

        for (let currentTextField of this.textFields) {
            let textFieldWidth: number = windowSize.x - textFieldWidthOffset;
            Utils.SetPropertyPX(currentTextField.textFieldParent, "--field-size-x", textFieldWidth);

            currentTextField.SetCaretPositionPX();
            currentTextField.lineSplitter.UpdateTextSplitByLines(currentTextField);
            currentTextField.keyPressManager.UpdateCameraPos();
            currentTextField.UpdateFieldContentElements();
        }
    }

    private UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null || this.summarySection === null || this.summarySection.sectionContents === null) return;

        let windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let descriptionXOffset: number = Utils.GetPropertyPX(this.summaryContainer, "--element-offset-x");
        let summaryContentsPosX: number = this.GetSectionContentsX();
        let branchToTitleMargin: number = Utils.GetFromRootPX("--branch-to-title-margin");
        let rightSideGapSize: number = this.GetRightSideWindowGapSize();
        
        let maxParagraphWidth: number = windowSize.x - descriptionXOffset - summaryContentsPosX - branchToTitleMargin - rightSideGapSize;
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