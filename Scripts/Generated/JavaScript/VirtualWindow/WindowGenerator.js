import * as Utils from "@Utils";
import { ShapeContent, TextType, TextStylingElement } from "@RenderCore/RendererSharedTypes.js";
import { AddShape, MeasureTextSize } from "@RenderCore/ShapeRenderer.js";
import { TextField } from "@Field/TextFieldOwner.js";
import { collapseButtonRotateBegin, contentDistFromRightEdge } from "./WindowManager.js";
import { WindowElementAttribute, WindowElementData, WindowElementType } from "./VirtualWindowData.js";
const paragraphYOffsetOnMultiline = 10, paragraphYOffsetOnSingleline = 2;
const shapeContentOffsetX = 25, summaryContentsYOffset = 13;
const summarySectionHeight = 12, summaryTitleYOffset = 15, additionalSectionYOffset = 16;
class WindowSectionElements {
    sectionRoot = null;
    sectionContents = null;
    branchRoot = null;
    titleRootElement = null;
}
export class WindowGenerationManager {
    owner = null;
    summaryShape = null;
    summaryContainer = null;
    windowSections = [];
    textFields = [];
    currentPositionAnchor = Utils.Vec2.Zero();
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
        let virtualWindowShapeScale = Utils.GetNumberFromRoot("--virtual-window-shape-scale");
        let descriptionOffsetX = summaryShapeWidth * virtualWindowShapeScale + shapeContentOffsetX;
        this.summaryContainer = this.GetSummaryContentElements(windowSection.sectionContents, descriptionOffsetX);
    }
    AddSection(sectionData) {
        let resultSection = new WindowSectionElements();
        this.windowSections.push(resultSection);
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
        resultSection.sectionContents = Utils.CreateDiv("SectionContents", resultSection.sectionRoot);
        this.GenerateSectionContents(sectionData);
        return resultSection;
    }
    GenerateSectionContents(sectionData) {
        if (sectionData.subElements.length === 0)
            return;
        this.currentPositionAnchor = Utils.Vec2.Zero();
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
        let generatedElementSize = Utils.Vec2.Zero();
        switch (elementData.elementType) {
            case WindowElementType.Expression:
                generatedElementSize = this.CreateTextField(elementData, latestSectionElements.sectionContents);
                break;
        }
        this.currentPositionAnchor.y += generatedElementSize.y;
    }
    CreateTextField(elementData, textFieldParent) {
        let isFieldInlined = elementData.Get(WindowElementAttribute.Inline) === "true";
        let textFieldElements = new TextField(elementData, textFieldParent, this.currentPositionAnchor, isFieldInlined);
        this.textFields.push(textFieldElements);
        textFieldElements.OnUpdate();
        return textFieldElements.GetSize();
    }
    GetSummaryContentElements(sectionContents, offsetX) {
        let resultContainer = Utils.CreateDiv("ShapeDescriptionContainer", sectionContents);
        Utils.SetProperty(resultContainer, "--content-pos-x", offsetX.toString() + "px");
        if (this.owner === null || this.owner.layoutData === null)
            return resultContainer;
        let linesContent = this.GetLinesContent();
        for (let currentLine of linesContent) {
            let currentParagraphElement = Utils.CreateElement("p", "", resultContainer);
            for (let currentSection of currentLine.segments) {
                let sectionWithoutLeadingWhitespace = Utils.RemoveSurroundingWhitespace(currentSection.segmentContent, true);
                let sectionContainsOnlyWhitespace = sectionWithoutLeadingWhitespace.length === 0;
                if (sectionContainsOnlyWhitespace)
                    continue;
                let currentLineRoot = currentParagraphElement;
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
            let isParagraphChildless = currentParagraphElement.children.length === 0;
            if (isParagraphChildless)
                currentParagraphElement.remove();
        }
        return resultContainer;
    }
    AppendLineContent(linesContent, currentContent) {
        linesContent.push(currentContent.Copy());
        currentContent.segments.length = 0;
    }
    GetLinesContent() {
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
            let currentSectionHeight = isSummarySection ? summarySectionHeight : this.GetSectionHeight(this.windowSections[i - 1]);
            Utils.SetPropertyPX(currentSection.branchRoot, "--section-height", currentSectionHeight);
            Utils.SetPropertyPX(currentSection.sectionRoot, "--header-y-pos", sectionYPos);
            let titleElementOffset = new Utils.Vec2(Utils.GetFromRootPX("--default-branch-length"), currentSectionHeight - summaryTitleYOffset);
            Utils.SetVectorPropertyPX(currentSection.titleRootElement, "--offset", titleElementOffset);
            let branchLengthPixels = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize = Utils.GetFromRootPX("--branch-to-title-margin");
            let contentsOffset = new Utils.Vec2(branchLengthPixels + branchToTitleGapSize, summaryContentsYOffset);
            Utils.SetVectorPropertyPX(currentSection.sectionContents, "--contents-pos", contentsOffset);
            sectionYPos += currentSectionHeight;
        }
    }
    UpdateTextFieldSizes() {
        if (this.owner === null)
            return;
        let windowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let branchLengthPixels = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize = Utils.GetFromRootPX("--branch-to-title-margin"), windowBodyPadding = Utils.GetFromRootPX("--window-body-padding"), fieldAdditionGapWidth = Utils.GetFromRootPX("--text-field-padding-x") + Utils.GetFromRootPX("--text-field-border-size"), distFromLeftEdge = branchLengthPixels + branchToTitleGapSize + windowBodyPadding;
        let textFieldXOffset = -distFromLeftEdge * 2 - fieldAdditionGapWidth * 2;
        for (let currentTextField of this.textFields) {
            let textFieldWidth = windowSize.x + textFieldXOffset;
            Utils.SetPropertyPX(currentTextField.textFieldParent, "--field-size-x", textFieldWidth);
            currentTextField.SetCaretPositionPX();
            currentTextField.lineSplitter.UpdateTextSplitByLines(currentTextField);
            currentTextField.keyPressManager.UpdateCameraPos();
            currentTextField.UpdateFieldContentElements();
        }
    }
    GetSectionHeight(currentSection) {
        if (currentSection.sectionContents === null)
            return 0;
        let greatestSubnodeHeight = 0;
        for (let currentSubnode of currentSection.sectionContents.children) {
            let subnodeHeight = currentSubnode.clientHeight;
            let subnodeAdditionalYOffset = Utils.GetPropertyPX(currentSubnode, "--additional-offset-y");
            let subnodeDistFromTop = subnodeHeight + subnodeAdditionalYOffset;
            let foundGreaterSubnodeHeight = subnodeDistFromTop > greatestSubnodeHeight;
            if (foundGreaterSubnodeHeight)
                greatestSubnodeHeight = subnodeDistFromTop;
        }
        greatestSubnodeHeight += summaryContentsYOffset + additionalSectionYOffset;
        return greatestSubnodeHeight;
    }
    UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null)
            return;
        let branchToTitleMargin = Utils.GetFromRootPX("--branch-to-title-margin");
        let maxParagraphWidth = this.owner.windowBody.clientWidth - this.summaryShape.GetSize().x - contentDistFromRightEdge - branchToTitleMargin;
        Utils.SetProperty(this.summaryContainer, "--approprite-max-width", maxParagraphWidth.toString() + "px");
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
