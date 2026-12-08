import * as Utils from "./Utils.js"
import { ShapeContent, TextType, TextStylingElement, TextSegment } from "./RendererSharedTypes.js"
import type { VirtualWindow } from "./WindowManager.js"
import { collapseButtonRotateBegin, contentDistFromRightEdge } from "./WindowManager.js"
import { RenderedShape, AddShape, MeasureTextSize } from "./ShapeRenderer.js";
import { WindowElementAttribute, WindowElementData, WindowElementType } from "./VirtualWindowData.js";

const paragraphYOffsetOnMultiline: number = 10, paragraphYOffsetOnSingleline: number = 2;
const shapeContentOffsetX: number = 25, summaryContentsYOffset: number = 13;
const summarySectionHeight: number = 12, summaryTitleYOffset = 15, additionalSectionYOffset: number = 16;

class WindowSectionElements {
    public sectionRoot: HTMLDivElement | null = null;
    public sectionContents: HTMLDivElement | null = null;
    public branchRoot: HTMLDivElement | null = null;
    public titleRootElement: HTMLDivElement | null = null;
}

class TextFieldElements {
    public expressionTextField: HTMLDivElement | null = null;
    public hiddenTextField: HTMLTextAreaElement | null = null;
    public contentsParent: HTMLDivElement | null = null;
    public elementData: WindowElementData = new WindowElementData();

    public defaultTextContainer: HTMLSpanElement | null = null;
    public regularTextContainer: HTMLSpanElement | null = null;

    private fieldText: string = "";

    public OnKeyTyped(keyboardEvent: KeyboardEvent) {
        if (this.regularTextContainer === null) return;

        this.HandleKeyboardEvent(keyboardEvent);
        this.regularTextContainer.textContent = this.fieldText;
        let isContentEmpty: boolean = this.fieldText.length === 0;
        Utils.SetProperty(this.defaultTextContainer, "display", isContentEmpty ? "inline" : "none");
    }

    private HandleKeyboardEvent(keyboardEvent: KeyboardEvent) {
        let keyAsStr: string = keyboardEvent.key;
        let isKeyGlyph: boolean = keyAsStr.length === 1 && !keyboardEvent.ctrlKey && !keyboardEvent.altKey && !keyboardEvent.metaKey;
        if (isKeyGlyph) { this.fieldText += keyAsStr; return; }
        
        switch (keyAsStr) {
            case "Backspace": this.fieldText = Utils.RemoveLast(this.fieldText); break;
        }
    }
}

export class WindowGenerationManager {
    private owner: VirtualWindow | null = null;
    private summaryShape: RenderedShape | null = null;
    private summaryContainer: HTMLDivElement | null = null;
    private windowSections: WindowSectionElements[] = [];
    private textFields: TextFieldElements[] = [];

    public constructor(ownerRef: VirtualWindow) { this.owner = ownerRef; }
    
    public AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null) return;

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
        let descriptionOffsetX: number = this.summaryShape.GetSize().x + shapeContentOffsetX;
        this.summaryContainer = this.GetSummaryContentElements(windowSection.sectionContents, descriptionOffsetX);
    }

    private AddSection(sectionData: WindowElementData): WindowSectionElements {
        let resultSection: WindowSectionElements = new WindowSectionElements(); this.windowSections.push(resultSection);
        resultSection.sectionRoot = Utils.CreateDiv("SectionHeader", this.owner?.windowBody ?? null);
        if (this.owner === null) return resultSection;

        resultSection.branchRoot = Utils.CreateDiv("SectionBranch", resultSection.sectionRoot);
        resultSection.titleRootElement = Utils.CreateDiv("SectionTitle", resultSection.branchRoot);
        let titleTextElement: HTMLSpanElement = Utils.CreateElement("span", "SectionTitleContent", resultSection.titleRootElement) as HTMLSpanElement;
        titleTextElement.textContent = sectionData.Get(WindowElementAttribute.Title);

        let sectionDropdown: HTMLDivElement = Utils.CreateElement("div", "SectionDropdown", resultSection.titleRootElement) as HTMLDivElement;
        sectionDropdown.addEventListener("click", () => { this.owner?.interactionManager.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");

        resultSection.sectionContents = Utils.CreateDiv("SectionContents", resultSection.sectionRoot);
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
        }
    }

    private CreateTextField(elementData: WindowElementData, sectionContents: HTMLDivElement) {
        let textFieldElements: TextFieldElements = new TextFieldElements();
        this.textFields.push(textFieldElements);
        let defaultFieldText: string = elementData.Get(WindowElementAttribute.Default);

        textFieldElements.expressionTextField = Utils.CreateDiv("ExpressionTextField", sectionContents);
        textFieldElements.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", sectionContents) as HTMLTextAreaElement;
        textFieldElements.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", textFieldElements.expressionTextField) as HTMLSpanElement;
        textFieldElements.regularTextContainer = Utils.CreateElement("span", "", textFieldElements.expressionTextField) as HTMLSpanElement;
        textFieldElements.defaultTextContainer.textContent = defaultFieldText;

        textFieldElements.contentsParent = sectionContents;
        textFieldElements.elementData = elementData;

        textFieldElements.hiddenTextField.addEventListener("keydown", (event: KeyboardEvent) => { textFieldElements.OnKeyTyped(event); });
    }

    private GetSummaryContentElements(sectionContents: HTMLDivElement, offsetX: number): HTMLDivElement {
        let resultContainer: HTMLDivElement = Utils.CreateDiv("ShapeDescriptionContainer", sectionContents);
        Utils.SetProperty(resultContainer, "--content-pos-x", offsetX.toString() + "px");
        if (this.owner === null || this.owner.layoutData === null) return resultContainer;

        let linesContent: ShapeContent[] = this.GetLinesContent();
        for (let currentLine of linesContent) {
            let currentParagraphElement: HTMLParagraphElement = Utils.CreateElement("p", "", resultContainer) as HTMLParagraphElement;

            for (let currentSection of currentLine.segments) {
                let sectionWithoutLeadingWhitespace: string = Utils.RemoveSurroundingWhitespace(currentSection.segmentContent, true);
                let sectionContainsOnlyWhitespace: boolean = sectionWithoutLeadingWhitespace.length === 0;
                if (sectionContainsOnlyWhitespace) continue;

                let currentLineRoot: HTMLElement = currentParagraphElement;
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

            let isParagraphChildless: boolean = currentParagraphElement.children.length === 0;
            if (isParagraphChildless) currentParagraphElement.remove();
        }
        
        return resultContainer;
    }

    private AppendLineContent(linesContent: ShapeContent[], currentContent: ShapeContent) {
        linesContent.push(currentContent.Copy());
        currentContent.segments.length = 0;
    }

    private GetLinesContent(): ShapeContent[] {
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
            let currentSectionHeight: number = isSummarySection ? summarySectionHeight : this.GetSectionHeight(this.windowSections[i - 1]);
            Utils.SetPropertyPX(currentSection.branchRoot, "--section-height", currentSectionHeight);
            Utils.SetPropertyPX(currentSection.sectionRoot, "--header-y-pos", sectionYPos);

            let titleElementOffset: Utils.Vec2 = new Utils.Vec2(Utils.GetFromRootPX("--default-branch-length"), currentSectionHeight - summaryTitleYOffset);
            Utils.SetVectorPropertyPX(currentSection.titleRootElement, "--offset", titleElementOffset);

            let branchLengthPixels: number = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize: number = Utils.GetFromRootPX("--branch-to-title-margin");
            let contentsOffset: Utils.Vec2 = new Utils.Vec2(branchLengthPixels + branchToTitleGapSize, summaryContentsYOffset);
            Utils.SetVectorPropertyPX(currentSection.sectionContents, "--contents-pos", contentsOffset);
            sectionYPos += currentSectionHeight;
        }
    }

    private UpdateTextFieldSizes() {
        if (this.owner === null) return;

        let windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let branchLengthPixels: number = Utils.GetFromRootPX("--default-branch-length"),
            branchToTitleGapSize: number = Utils.GetFromRootPX("--branch-to-title-margin"),
            windowBodyPadding: number = Utils.GetFromRootPX("--window-body-padding"),
            fieldAdditionGapWidth: number = Utils.GetFromRootPX("--text-field-padding-x") + Utils.GetFromRootPX("--text-field-border-width"),
            distFromLeftEdge: number = branchLengthPixels + branchToTitleGapSize + windowBodyPadding;

        let textFieldXOffset: number = -distFromLeftEdge * 2 - fieldAdditionGapWidth * 2;

        for (let currentTextField of this.textFields) {
            let textFieldSize: Utils.Vec2 = new Utils.Vec2(windowSize.x + textFieldXOffset, 50);
            Utils.SetVectorPropertyPX(currentTextField.expressionTextField, "--field-size", textFieldSize);
            Utils.SetVectorPropertyPX(currentTextField.hiddenTextField, "--field-size", textFieldSize);
        }
    }

    private GetSectionHeight(currentSection: WindowSectionElements): number {
        if (currentSection.sectionContents === null) return 0;

        let greatestSubnodeHeight: number = 0;
        for (let currentSubnode of currentSection.sectionContents.children) {
            let subnodeHeight: number = currentSubnode.clientHeight;
            let subnodeAdditionalYOffset: number = Utils.GetPropertyPX(currentSubnode as HTMLElement, "--additional-offset-y");

            let subnodeDistFromTop = subnodeHeight + subnodeAdditionalYOffset;
            let foundGreaterSubnodeHeight: boolean = subnodeDistFromTop > greatestSubnodeHeight;
            if (foundGreaterSubnodeHeight) greatestSubnodeHeight = subnodeDistFromTop; 
        }

        greatestSubnodeHeight += summaryContentsYOffset + additionalSectionYOffset;
        return greatestSubnodeHeight;
    }

    private UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null) return;

        let branchToTitleMargin: number = Utils.GetFromRootPX("--branch-to-title-margin");
        let maxParagraphWidth: number = this.owner.windowBody.clientWidth - this.summaryShape.GetSize().x - contentDistFromRightEdge - branchToTitleMargin;
        Utils.SetProperty(this.summaryContainer, "--approprite-max-width", maxParagraphWidth.toString() + "px");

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