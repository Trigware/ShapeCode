import * as Utils from "@Utils";
import { ShapeContent, TextType, TextStylingElement } from "@RenderCore/RendererSharedTypes.js";
import { AddShape, MeasureTextSize } from "@RenderCore/ShapeRenderer.js";
import { TextField } from "@Field/TextFieldOwner.js";
import { collapseButtonRotateBegin } from "./WindowManager.js";
import { WindowElementAttribute, WindowElementData, WindowElementType } from "./VirtualWindowData.js";
const paragraphYOffsetOnMultiline = 10, paragraphYOffsetOnSingleline = 2;
const summaryContentsYOffset = 16;
const summarySectionOffset = 12, summaryTitleYOffset = 15;
const generalSectionAdditionalOffset = 9;
class WindowSectionElements {
    sectionData;
    sectionRoot = null;
    sectionContents = null;
    branchRoot = null;
    titleRootElement = null;
    constructor(sectionData) {
        this.sectionData = sectionData;
    }
}
export class WindowGenerationManager {
    owner = null;
    summaryShape = null;
    summaryContainer = null;
    windowSections = [];
    summarySection = null;
    textFields = [];
    constructor(ownerRef) { this.owner = ownerRef; }
    AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null)
            return;
        this.textFields.length = 0;
        this.owner.windowBody = Utils.CreateDiv("WindowBody", this.owner.windowRoot);
        this.AddSummary();
        for (let sectionElement of this.owner.layoutData.sectionList)
            this.AddSection(sectionElement);
        this.UpdateSectionSizes();
    }
    AddSummary() {
        if (this.owner === null || this.owner.layoutData === null)
            return;
        let windowSection = this.AddSection(WindowElementData.Summary());
        let summaryShapeContents = new ShapeContent(this.owner.layoutData.shapeText, TextType.Bolded);
        if (windowSection.sectionContents === null)
            return;
        this.summaryShape = AddShape(this.owner.layoutData.shapeType, Utils.Vec2.Zero(), summaryShapeContents, false, true, windowSection.sectionContents);
        let summaryShapeWidth = this.summaryShape.GetSize().x;
        let virtualWindowShapeScale = Utils.GetNumberFromRoot("--virtual-window-shape-scale"), summaryLeftPadding = Utils.GetFromRootPX("--summary-paragraph-left-padding");
        let descriptionOffsetX = summaryShapeWidth * virtualWindowShapeScale + summaryLeftPadding;
        this.summaryContainer = this.GetSummaryContentElements(windowSection.sectionContents, descriptionOffsetX);
    }
    AddSection(sectionData) {
        let resultSection = new WindowSectionElements(sectionData);
        this.windowSections.push(resultSection);
        if (sectionData.isSummary)
            this.summarySection = resultSection;
        resultSection.sectionRoot = Utils.CreateDiv("SectionHeader", this.owner?.windowBody ?? null);
        if (this.owner === null)
            return resultSection;
        resultSection.branchRoot = Utils.CreateDiv("SectionBranch", resultSection.sectionRoot);
        resultSection.titleRootElement = Utils.CreateDiv("SectionTitle", resultSection.branchRoot);
        let titleTextElement = Utils.CreateElement("span", "SectionTitleContent", resultSection.titleRootElement);
        titleTextElement.textContent = sectionData.Get(WindowElementAttribute.Title);
        let sectionDropdown = Utils.CreateElement("div", "SectionDropdown", resultSection.titleRootElement);
        sectionDropdown.addEventListener("click", () => { this.owner?.interactionManager.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");
        let sectionClass = sectionData.isSummary ? "SummaryContents" : "SectionContents";
        resultSection.sectionContents = Utils.CreateDiv(sectionClass, resultSection.sectionRoot);
        this.GenerateSectionContents(sectionData);
        return resultSection;
    }
    GenerateSectionContents(sectionData) {
        if (sectionData.subElements.length === 0)
            return;
        let subElementStack = [sectionData];
        while (subElementStack.length > 0) {
            let currentWindowElement = subElementStack.pop();
            let isElementSectionRoot = currentWindowElement === sectionData;
            if (!isElementSectionRoot)
                this.GenerateContentsElement(currentWindowElement);
            if (currentWindowElement instanceof ShapeContent)
                continue;
            for (let i = currentWindowElement.subElements.length - 1; i >= 0; i--) {
                let currentSubElement = currentWindowElement.subElements[i];
                subElementStack.push(currentSubElement);
            }
        }
    }
    GenerateContentsElement(elementData) {
        let latestSectionElements = this.windowSections[this.windowSections.length - 1];
        if (latestSectionElements.sectionContents === null)
            return;
        switch (elementData.elementType) {
            case WindowElementType.Expression:
                this.CreateTextField(elementData, latestSectionElements.sectionContents);
                break;
            case WindowElementType.Text:
                this.CreateTextElement(elementData, latestSectionElements.sectionContents);
                break;
        }
    }
    CreateTextField(elementData, textFieldParent) {
        let isFieldInlined = elementData.Get(WindowElementAttribute.Inline) === "true";
        let textFieldElements = new TextField(elementData, textFieldParent, isFieldInlined);
        this.textFields.push(textFieldElements);
        textFieldElements.OnUpdate();
    }
    CreateTextElement(elementData, textFieldParent) {
        let textElementContainer = Utils.CreateElement("span", "TextElementContainer", textFieldParent);
        this.SetShapeContentsToElement(elementData.textContent, textElementContainer);
    }
    GetSummaryContentElements(sectionContents, offsetX) {
        let resultContainer = Utils.CreateDiv("ShapeDescriptionContainer", sectionContents);
        Utils.SetProperty(resultContainer, "--element-offset-x", offsetX.toString() + "px");
        if (this.owner === null || this.owner.layoutData === null)
            return resultContainer;
        let linesContent = this.GetSummaryLinesContent();
        for (let currentLine of linesContent) {
            let currentParagraphElement = Utils.CreateElement("p", "", resultContainer);
            this.SetShapeContentsToElement(currentLine, currentParagraphElement);
        }
        return resultContainer;
    }
    SetShapeContentsToElement(shapeContents, contentsRoot) {
        for (let currentSection of shapeContents.segments) {
            let sectionWithoutLeadingWhitespace = Utils.RemoveSurroundingWhitespace(currentSection.segmentContent, true);
            let sectionContainsOnlyWhitespace = sectionWithoutLeadingWhitespace.length === 0;
            if (sectionContainsOnlyWhitespace)
                continue;
            let currentLineRoot = contentsRoot;
            let appliedTypesCount = currentSection.appliedTypes.length;
            if (appliedTypesCount === 0) {
                currentSection.appliedTypes.push(TextType.None);
                appliedTypesCount++;
            }
            for (let i = appliedTypesCount - 1; i >= 0; i--) {
                let appliedStyleType = currentSection.appliedTypes[i];
                let stylingElementData = TextStylingElement.GetStylingElement(appliedStyleType);
                let currentStylingElement = Utils.CreateElement(stylingElementData.textType, stylingElementData.elementClass, currentLineRoot);
                currentLineRoot = currentStylingElement;
                let isFirstStylingElement = i === 0;
                if (isFirstStylingElement)
                    currentStylingElement.textContent = currentSection.segmentContent;
            }
        }
        let isRootChildless = contentsRoot.children.length === 0;
        if (isRootChildless)
            contentsRoot.remove();
    }
    AppendLineContent(linesContent, currentContent) {
        linesContent.push(currentContent.Copy());
        currentContent.segments.length = 0;
    }
    GetSummaryLinesContent() {
        if (this.owner === null || this.owner.layoutData === null)
            return [];
        let linesContent = [];
        let currentContent = new ShapeContent();
        let summarySegmentsArr = this.owner.layoutData.summaryContent.segments;
        for (let i = 0; i < summarySegmentsArr.length; i++) {
            let currentSegment = summarySegmentsArr[i];
            let isSegmentNewline = currentSegment.segmentContent === '\n';
            if (!isSegmentNewline) {
                currentContent.segments.push(currentSegment);
                continue;
            }
            this.AppendLineContent(linesContent, currentContent);
        }
        this.AppendLineContent(linesContent, currentContent);
        return linesContent;
    }
    GetMinimumSummaryWidth() {
        if (this.owner === null || this.owner.layoutData === null)
            return 0;
        let minimumSummaryWidth = 0;
        for (let currentSegment of this.owner.layoutData.summaryContent.segments) {
            if (currentSegment.segmentContent === '\n')
                continue;
            let segmentWordArray = currentSegment.segmentContent.split(' ');
            for (let currentWord of segmentWordArray) {
                let wordAsContent = new ShapeContent(currentWord, currentSegment.appliedTypes);
                let currentWordWidth = MeasureTextSize(wordAsContent).x;
                if (currentWordWidth > minimumSummaryWidth)
                    minimumSummaryWidth = currentWordWidth;
            }
        }
        return minimumSummaryWidth;
    }
    UpdateSectionSizes() {
        this.UpdateParagraphSize();
        this.UpdateTextFieldSizes();
        let sectionYPos = 0;
        for (let i = 0; i < this.windowSections.length; i++) {
            let currentSection = this.windowSections[i];
            if (currentSection.titleRootElement === null)
                continue;
            let isSummarySection = i === 0;
            let currentSectionHeight = isSummarySection ? summarySectionOffset : this.GetSectionHeight(this.windowSections[i - 1]);
            Utils.SetPropertyPX(currentSection.branchRoot, "--section-height", currentSectionHeight);
            Utils.SetPropertyPX(currentSection.sectionRoot, "--header-y-pos", sectionYPos);
            let titleElementOffset = new Utils.Vec2(Utils.GetFromRootPX("--default-branch-length"), currentSectionHeight - summaryTitleYOffset);
            Utils.SetVectorPropertyPX(currentSection.titleRootElement, "--offset", titleElementOffset);
            let sectionContentsX = this.GetSectionContentsX();
            let contentsOffset = new Utils.Vec2(sectionContentsX, summaryContentsYOffset);
            Utils.SetVectorPropertyPX(currentSection.sectionContents, "--contents-pos", contentsOffset);
            sectionYPos += currentSectionHeight;
        }
    }
    GetSectionHeight(currentSection) {
        if (currentSection.sectionContents === null)
            return 0;
        let sectionHeight = 0;
        for (let currentElement of currentSection.sectionContents.children) {
            if (!(currentElement instanceof HTMLElement))
                continue;
            let currentElementHeight = Utils.GetElementSize(currentElement).y;
            let elementHeightOffset = Utils.GetPropertyPX(currentElement, "--additional-offset-y");
            let elementBottomMargin = Utils.GetNumericPixels(getComputedStyle(currentElement).marginBottom);
            let elementTotalHeight = currentElementHeight + elementHeightOffset + elementBottomMargin;
            if (currentSection.sectionData.isSummary)
                sectionHeight = Math.max(sectionHeight, elementTotalHeight);
            else
                sectionHeight += elementTotalHeight;
        }
        sectionHeight += summaryContentsYOffset * 2 + generalSectionAdditionalOffset;
        return sectionHeight;
    }
    GetSectionContentsX() {
        let branchLengthPixels = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize = Utils.GetFromRootPX("--branch-to-title-margin");
        return branchLengthPixels + branchToTitleGapSize;
    }
    GetRightSideWindowGapSize() {
        let branchLengthPixels = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize = Utils.GetFromRootPX("--branch-to-title-margin"), windowBodyPadding = Utils.GetFromRootPX("--window-body-padding"), distFromLeftEdge = branchLengthPixels + branchToTitleGapSize + windowBodyPadding;
        return distFromLeftEdge;
    }
    UpdateTextFieldSizes() {
        if (this.owner === null)
            return;
        let windowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let rightSideGapSize = this.GetRightSideWindowGapSize();
        let fieldAdditionGapWidth = Utils.GetFromRootPX("--text-field-padding-x") + Utils.GetFromRootPX("--text-field-border-size"), textFieldWidthOffset = rightSideGapSize * 2 + fieldAdditionGapWidth * 2;
        for (let currentTextField of this.textFields) {
            let textFieldWidth = windowSize.x - textFieldWidthOffset;
            Utils.SetPropertyPX(currentTextField.textFieldParent, "--field-size-x", textFieldWidth);
            currentTextField.SetCaretPositionPX();
            currentTextField.lineSplitter.UpdateTextSplitByLines(currentTextField);
            currentTextField.keyPressManager.UpdateCameraPos();
            currentTextField.UpdateFieldContentElements();
        }
    }
    UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null || this.summarySection === null || this.summarySection.sectionContents === null)
            return;
        let windowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let descriptionXOffset = Utils.GetPropertyPX(this.summaryContainer, "--element-offset-x");
        let summaryContentsPosX = this.GetSectionContentsX();
        let branchToTitleMargin = Utils.GetFromRootPX("--branch-to-title-margin");
        let rightSideGapSize = this.GetRightSideWindowGapSize();
        let maxParagraphWidth = windowSize.x - descriptionXOffset - summaryContentsPosX - branchToTitleMargin - rightSideGapSize;
        Utils.SetProperty(this.summaryContainer, "--appropriate-max-width", maxParagraphWidth.toString() + "px");
        let defaultLineHeight = Utils.GetFromRootPX("--default-summary-line-height");
        let summaryContainerChildren = this.summaryContainer.children;
        for (let i = 0; i < summaryContainerChildren.length - 1; i++) {
            let currentChild = summaryContainerChildren[i], nextChild = summaryContainerChildren[i + 1];
            let hasNextChildMultipleLines = nextChild.clientHeight > defaultLineHeight * 2;
            let paragraphYOffset = hasNextChildMultipleLines ? paragraphYOffsetOnMultiline : paragraphYOffsetOnSingleline;
            Utils.SetProperty(currentChild, "--paragraph-y-offset", paragraphYOffset.toString() + "px");
        }
    }
}
