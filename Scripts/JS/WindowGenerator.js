import * as Utils from "./Utils.js";
import { ShapeContent, TextType, TextStylingElement } from "./RendererSharedTypes.js";
import { collapseButtonRotateBegin, contentDistFromRightEdge } from "./WindowManager.js";
import { AddShape, MeasureTextSize } from "./ShapeRenderer.js";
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
class TextFieldElements {
    expressionTextField = null;
    hiddenTextField = null;
    contentsParent = null;
    elementData = new WindowElementData();
    defaultTextContainer = null;
    regularTextContainer = null;
    fieldText = "";
    OnKeyTyped(keyboardEvent) {
        if (this.regularTextContainer === null)
            return;
        this.HandleKeyboardEvent(keyboardEvent);
        this.regularTextContainer.textContent = this.fieldText;
        let isContentEmpty = this.fieldText.length === 0;
        Utils.SetProperty(this.defaultTextContainer, "display", isContentEmpty ? "inline" : "none");
    }
    HandleKeyboardEvent(keyboardEvent) {
        let keyAsStr = keyboardEvent.key;
        let isKeyGlyph = keyAsStr.length === 1 && !keyboardEvent.ctrlKey && !keyboardEvent.altKey && !keyboardEvent.metaKey;
        if (isKeyGlyph) {
            this.fieldText += keyAsStr;
            return;
        }
        switch (keyAsStr) {
            case "Backspace":
                this.fieldText = Utils.RemoveLast(this.fieldText);
                break;
        }
    }
}
export class WindowGenerationManager {
    owner = null;
    summaryShape = null;
    summaryContainer = null;
    windowSections = [];
    textFields = [];
    constructor(ownerRef) { this.owner = ownerRef; }
    AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null)
            return;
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
        let descriptionOffsetX = this.summaryShape.GetSize().x + shapeContentOffsetX;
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
        }
    }
    CreateTextField(elementData, sectionContents) {
        let textFieldElements = new TextFieldElements();
        this.textFields.push(textFieldElements);
        let defaultFieldText = elementData.Get(WindowElementAttribute.Default);
        textFieldElements.expressionTextField = Utils.CreateDiv("ExpressionTextField", sectionContents);
        textFieldElements.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", sectionContents);
        textFieldElements.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", textFieldElements.expressionTextField);
        textFieldElements.regularTextContainer = Utils.CreateElement("span", "", textFieldElements.expressionTextField);
        textFieldElements.defaultTextContainer.textContent = defaultFieldText;
        textFieldElements.contentsParent = sectionContents;
        textFieldElements.elementData = elementData;
        textFieldElements.hiddenTextField.addEventListener("keydown", (event) => { textFieldElements.OnKeyTyped(event); });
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
        let branchLengthPixels = Utils.GetFromRootPX("--default-branch-length"), branchToTitleGapSize = Utils.GetFromRootPX("--branch-to-title-margin"), windowBodyPadding = Utils.GetFromRootPX("--window-body-padding"), fieldAdditionGapWidth = Utils.GetFromRootPX("--text-field-padding-x") + Utils.GetFromRootPX("--text-field-border-width"), distFromLeftEdge = branchLengthPixels + branchToTitleGapSize + windowBodyPadding;
        let textFieldXOffset = -distFromLeftEdge * 2 - fieldAdditionGapWidth * 2;
        for (let currentTextField of this.textFields) {
            let textFieldSize = new Utils.Vec2(windowSize.x + textFieldXOffset, 50);
            Utils.SetVectorPropertyPX(currentTextField.expressionTextField, "--field-size", textFieldSize);
            Utils.SetVectorPropertyPX(currentTextField.hiddenTextField, "--field-size", textFieldSize);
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
