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
class LayoutElementInfo {
    cssClass;
    htmlElementType;
    constructor(cssClass, htmlElementType = "div") {
        this.cssClass = cssClass;
        this.htmlElementType = htmlElementType;
    }
    static Default() { return new LayoutElementInfo("CLASS_PLACEHOLDER"); }
}
class LineSubElement {
    underlyingElement;
    isLast;
    constructor(underlyingElement, isLast) {
        this.underlyingElement = underlyingElement;
        this.isLast = isLast;
    }
}
class LineLayoutElement {
    subTextFields = [];
    subElements = [];
}
class WindowLayoutElement {
    elementData;
    layoutParent;
    isRoot = false;
    lineLayoutElement = null;
    isLine = false;
    isLast = false;
    constructor(elementData, layoutParent) {
        this.elementData = elementData;
        this.layoutParent = layoutParent;
    }
}
class LayoutElementGenerationResult {
    elementRoot;
    associatedTextField = null;
    constructor(elementRoot) {
        this.elementRoot = elementRoot;
    }
}
var LineLayoutSubElementType;
(function (LineLayoutSubElementType) {
    LineLayoutSubElementType[LineLayoutSubElementType["Unknown"] = 0] = "Unknown";
    LineLayoutSubElementType[LineLayoutSubElementType["Regular"] = 1] = "Regular";
    LineLayoutSubElementType[LineLayoutSubElementType["TextField"] = 2] = "TextField";
})(LineLayoutSubElementType || (LineLayoutSubElementType = {}));
const layoutElementClasses = new Map([
    [WindowElementType.Text, new LayoutElementInfo("TextElementContainer", "span")], [WindowElementType.Line, new LayoutElementInfo("LineElementContainer")],
]);
export class WindowGenerationManager {
    owner = null;
    summaryShape = null;
    summaryContainer = null;
    windowSections = [];
    summarySection = null;
    textFields = [];
    lineLayoutElementsArr = [];
    constructor(ownerRef) { this.owner = ownerRef; }
    AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null)
            return;
        this.textFields.length = 0;
        this.owner.windowBody = Utils.CreateDiv("WindowBody", this.owner.windowRoot);
        this.AddSummary();
        for (let sectionElement of this.owner.layoutData.sectionList)
            this.AddSection(sectionElement);
        this.UpdateAllSectionSizes();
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
        this.GenerateSectionContents(sectionData, resultSection.sectionContents);
        return resultSection;
    }
    GenerateSectionContents(sectionData, contentsParent) {
        if (sectionData.subElements.length === 0)
            return;
        let rootLayoutElement = new WindowLayoutElement(sectionData, contentsParent);
        rootLayoutElement.isRoot = true;
        let layoutElementStack = [rootLayoutElement];
        while (layoutElementStack.length > 0) {
            let currentWindowElement = layoutElementStack.pop();
            let elementGenerationResult = new LayoutElementGenerationResult(contentsParent);
            if (!currentWindowElement.isRoot)
                elementGenerationResult = this.GenerateContentsElement(currentWindowElement);
            let layoutElementParent = currentWindowElement.isRoot ? contentsParent : elementGenerationResult.elementRoot;
            let currentElementType = currentWindowElement.elementData.elementType;
            switch (currentElementType) {
                case WindowElementType.Line:
                    let lineLayoutElement = new LineLayoutElement();
                    currentWindowElement.lineLayoutElement = lineLayoutElement;
                    this.lineLayoutElementsArr.push(lineLayoutElement);
                    break;
                case WindowElementType.Expression:
                    if (currentWindowElement.lineLayoutElement === null || elementGenerationResult.associatedTextField === null)
                        break;
                    this.AddElementToLineLayout(currentWindowElement.lineLayoutElement, elementGenerationResult.associatedTextField, currentWindowElement.isLast);
                    break;
                default:
                    if (currentWindowElement.lineLayoutElement === null)
                        break;
                    this.AddElementToLineLayout(currentWindowElement.lineLayoutElement, elementGenerationResult.elementRoot, currentWindowElement.isLast);
                    break;
            }
            let subElementCount = currentWindowElement.elementData.subElements.length;
            for (let i = subElementCount - 1; i >= 0; i--) {
                let currentSubElementData = currentWindowElement.elementData.subElements[i];
                let currentLayoutSubElement = new WindowLayoutElement(currentSubElementData, layoutElementParent);
                currentLayoutSubElement.isLast = i === subElementCount - 1;
                currentLayoutSubElement.lineLayoutElement = currentWindowElement.lineLayoutElement;
                layoutElementStack.push(currentLayoutSubElement);
            }
        }
    }
    AddElementToLineLayout(lineLayout, subElementObject, isLast) {
        let lineSubElement = new LineSubElement(subElementObject, isLast);
        if (subElementObject instanceof TextField) {
            lineLayout.subTextFields.push(lineSubElement);
            return;
        }
        if (subElementObject instanceof HTMLElement) {
            lineLayout.subElements.push(lineSubElement);
            return;
        }
    }
    GenerateContentsElement(layoutElement) {
        switch (layoutElement.elementData.elementType) {
            case WindowElementType.Expression: return this.CreateTextField(layoutElement);
            default: return this.CreateGenericLayoutElement(layoutElement);
        }
    }
    CreateTextField(layoutElement) {
        let isFieldInlined = layoutElement.elementData.Get(WindowElementAttribute.Inline) === "true";
        let textField = new TextField(layoutElement.elementData, layoutElement.layoutParent, isFieldInlined);
        this.textFields.push(textField);
        textField.OnUpdate();
        let generationResult = new LayoutElementGenerationResult(textField.textFieldParent);
        generationResult.associatedTextField = textField;
        return generationResult;
    }
    CreateGenericLayoutElement(layoutElement) {
        let genericElementInfo = layoutElementClasses.get(layoutElement.elementData.elementType) ?? LayoutElementInfo.Default();
        let genericElementContainer = Utils.CreateElement(genericElementInfo.htmlElementType, genericElementInfo.cssClass, layoutElement.layoutParent);
        let hasAnyFormattedContent = !layoutElement.elementData.textContent.IsEmpty();
        if (hasAnyFormattedContent)
            this.SetShapeContentsToElement(layoutElement.elementData.textContent, genericElementContainer);
        if (layoutElement.elementData.elementType === WindowElementType.Note)
            genericElementContainer.textContent = "";
        let generationResult = new LayoutElementGenerationResult(genericElementContainer);
        return generationResult;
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
                let isSectionVariable = appliedStyleType === TextType.Variable;
                let stylingElementData = TextStylingElement.GetStylingElement(appliedStyleType);
                let currentStylingElement = currentLineRoot;
                if (!isSectionVariable)
                    currentStylingElement = Utils.CreateElement(stylingElementData.textType, stylingElementData.elementClass, currentLineRoot);
                currentLineRoot = currentStylingElement;
                let isFirstStylingElement = i === 0;
                if (!isFirstStylingElement)
                    continue;
                let sectionContent = currentSection.segmentContent;
                let contentDisplayed = isSectionVariable ? `{{${sectionContent} is undefined}}` : sectionContent;
                currentStylingElement.textContent = contentDisplayed;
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
    UpdateAllSectionSizes() {
        this.UpdateParagraphSize();
        this.UpdateLineElementPortions();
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
    UpdateLineElementPortions() {
        if (this.owner === null)
            return;
        let availableContentSpace = this.GetAvailableContentWidth();
        let gapBetweenElementsSize = Utils.GetFromRootPX("--gap-between-line-elements"), textFieldBorderSize = Utils.GetFromRootPX("--text-field-border-size"), textFieldHorizontalPadding = Utils.GetFromRootPX("--text-field-padding-x"), textFieldAdditionalWidth = (textFieldHorizontalPadding + textFieldBorderSize) * 2;
        for (let lineLayout of this.lineLayoutElementsArr) {
            let knownOccupiedSpace = 0;
            let typeOfLastLineSubElement = this.GetTypeOfLastLineSubElement(lineLayout);
            for (let currentElement of lineLayout.subElements) {
                let elementWidth = Utils.GetElementSize(currentElement.underlyingElement).x;
                if (!currentElement.isLast)
                    elementWidth += gapBetweenElementsSize;
                knownOccupiedSpace += elementWidth;
            }
            let textFieldCount = lineLayout.subTextFields.length;
            let widthAvailableForTextFields = availableContentSpace - knownOccupiedSpace;
            let isTextFieldLastElement = typeOfLastLineSubElement === LineLayoutSubElementType.TextField;
            let textFieldWithGapCount = isTextFieldLastElement ? textFieldCount - 1 : textFieldCount;
            widthAvailableForTextFields -= gapBetweenElementsSize * textFieldWithGapCount;
            let textFieldWidth = widthAvailableForTextFields / textFieldCount - textFieldAdditionalWidth, textFieldWidthPortion = textFieldWidth / availableContentSpace;
            for (let currentTextField of lineLayout.subTextFields) {
                Utils.SetPropertyPX(currentTextField.underlyingElement.textFieldParent, "--width-portion", textFieldWidthPortion);
            }
        }
    }
    GetTypeOfLastLineSubElement(lineLayout) {
        let elementArrToLineSubElementTypeMap = [
            [lineLayout.subTextFields, LineLayoutSubElementType.TextField], [lineLayout.subElements, LineLayoutSubElementType.Regular]
        ];
        for (let [currentSubElementArr, lineSubElementType] of elementArrToLineSubElementTypeMap) {
            let hasLastElement = currentSubElementArr.some(element => element.isLast);
            if (hasLastElement)
                return lineSubElementType;
        }
        return LineLayoutSubElementType.Unknown;
    }
    UpdateTextFieldSizes() {
        let availableContentWidth = this.GetAvailableContentWidth();
        for (let currentTextField of this.textFields) {
            let fieldWidthPortion = Utils.GetPropertyPX(currentTextField.textFieldParent, "--width-portion", 1);
            let actualTextFieldWidth = availableContentWidth * fieldWidthPortion;
            Utils.SetPropertyPX(currentTextField.textFieldParent, "--field-size-x", actualTextFieldWidth);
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
    GetWindowContentGapSize() {
        let windowBodyPadding = Utils.GetFromRootPX("--window-body-padding"), sectionBranchLength = Utils.GetFromRootPX("--default-branch-length"), branchToTitleDist = Utils.GetFromRootPX("--branch-to-title-margin");
        let contentGapSize = windowBodyPadding + sectionBranchLength + branchToTitleDist;
        return contentGapSize;
    }
    GetAvailableContentWidth() {
        if (this.owner === null)
            return 0;
        let windowWidth = Utils.GetPropertyPX(this.owner.windowRoot, "--size-x");
        let contentHorizontalGapSize = this.GetWindowContentGapSize();
        let availableContentWidth = windowWidth - contentHorizontalGapSize * 2;
        return availableContentWidth;
    }
    UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null || this.summarySection === null || this.summarySection.sectionContents === null)
            return;
        let windowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let descriptionXOffset = Utils.GetPropertyPX(this.summaryContainer, "--element-offset-x");
        let summaryContentsPosX = this.GetSectionContentsX();
        let windowBorderSize = Utils.GetFromRootPX("--window-border-size");
        let maxParagraphWidth = windowSize.x - descriptionXOffset - summaryContentsPosX - windowBorderSize * 2 - this.GetWindowContentGapSize();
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
