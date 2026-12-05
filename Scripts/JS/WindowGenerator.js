import * as Utils from "./Utils.js";
import { ShapeContent, TextType, TextStylingElement } from "./RendererSharedTypes.js";
import { collapseButtonRotateBegin, contentDistFromRightEdge } from "./WindowManager.js";
import { AddShape, MeasureTextSize } from "./ShapeRenderer.js";
import { WindowElementAttribute } from "./VirtualWindowData.js";
const paragraphYOffsetOnMultiline = 10, paragraphYOffsetOnSingleline = 2;
const shapeContentOffsetX = 20, titleTextOffset = 12;
const summaryContentsYOffset = 5, firstSectionHeight = 10;
class WindowSection {
    sectionRoot = null;
    sectionContents = null;
}
export class WindowGenerationManager {
    owner = null;
    summaryShape = null;
    summaryContainer = null;
    windowSections = [];
    constructor(ownerRef) { this.owner = ownerRef; }
    AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null)
            return;
        this.owner.windowBody = Utils.CreateDiv("WindowBody", this.owner.windowRoot);
        this.AddSummary();
        let currentYPos = firstSectionHeight;
        for (let i = 0; i < this.owner.layoutData.sectionList.length; i++) {
            let previousSection = this.windowSections[i];
            let previousSectionHeight = this.GetSectionHeight(previousSection);
            let sectionElement = this.owner.layoutData.sectionList[i];
            let sectionName = sectionElement.Get(WindowElementAttribute.Heading);
            this.AddSection(sectionName, currentYPos, previousSectionHeight);
            currentYPos += previousSectionHeight;
        }
    }
    GetSectionHeight(currentSection) {
        let minimumSectionHeight = Utils.GetFromRootPX("--default-section-height");
        if (currentSection.sectionContents === null)
            return minimumSectionHeight;
        let greatestSubnodeHeight = minimumSectionHeight;
        for (let currentSubnode of currentSection.sectionContents.children) {
            let subnodeHeight = currentSubnode.clientHeight;
            let subnodeAdditionalYOffset = Utils.GetPropertyPX(currentSubnode, "--additional-offset-y");
            let subnodeDistFromTop = subnodeHeight + subnodeAdditionalYOffset;
            greatestSubnodeHeight = Math.max(greatestSubnodeHeight, subnodeDistFromTop);
        }
        let sectionYOffset = Utils.GetPropertyPX(currentSection.sectionContents, "--contents-pos-y");
        greatestSubnodeHeight += sectionYOffset * 2;
        return greatestSubnodeHeight;
    }
    AddSummary() {
        if (this.owner === null || this.owner.layoutData === null)
            return;
        let windowSection = this.AddSection("Summary", 0, firstSectionHeight);
        let summaryShapeContents = new ShapeContent(this.owner.layoutData.shapeText, TextType.Bolded);
        if (windowSection.sectionContents === null)
            return;
        this.summaryShape = AddShape(this.owner.layoutData.shapeType, Utils.Vec2.Zero(), summaryShapeContents, false, true, windowSection.sectionContents);
        let branchLength = Utils.GetFromRootPX("--default-branch-length"), branchThickness = Utils.GetFromRootPX("--section-branch-thickness"), branchToTitleMargin = Utils.GetFromRootPX("--branch-to-title-margin");
        let contentsPos = new Utils.Vec2(branchLength - branchThickness + branchToTitleMargin, summaryContentsYOffset + titleTextOffset / 2);
        Utils.SetVectorPropertyPX(windowSection.sectionContents, "--contents-pos", contentsPos);
        let descriptionOffsetX = this.summaryShape.GetSize().x + shapeContentOffsetX;
        this.summaryContainer = this.GetSummaryContentElements(windowSection.sectionContents, descriptionOffsetX);
        this.UpdateParagraphSize();
    }
    AddSection(sectionTitle, sectionYPos = 0, branchHeight = 0) {
        let resultSection = new WindowSection();
        this.windowSections.push(resultSection);
        resultSection.sectionRoot = Utils.CreateDiv("SectionHeader", this.owner?.windowBody ?? null);
        if (this.owner === null)
            return resultSection;
        let sectionBranch = Utils.CreateDiv("SectionBranch", resultSection.sectionRoot);
        let sectionTitleElement = Utils.CreateDiv("SectionTitle", sectionBranch);
        let titleTextSpan = Utils.CreateElement("span", "SectionTitleContent", sectionTitleElement);
        titleTextSpan.textContent = sectionTitle;
        let defaultBranchThickness = Utils.GetFromRootPX("--section-branch-thickness");
        let titleElementOffset = new Utils.Vec2(Utils.GetFromRootPX("--default-branch-length"), -defaultBranchThickness + branchHeight - titleTextOffset);
        Utils.SetVectorPropertyPX(sectionTitleElement, "--offset", titleElementOffset);
        let sectionDropdown = Utils.CreateElement("div", "SectionDropdown", sectionTitleElement);
        sectionDropdown.addEventListener("click", () => { this.owner?.interactionManager.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");
        resultSection.sectionContents = Utils.CreateDiv("SectionContents", resultSection.sectionRoot);
        sectionYPos--;
        branchHeight++;
        Utils.SetProperty(resultSection.sectionRoot, "--header-y-pos", sectionYPos.toString() + "px");
        Utils.SetProperty(sectionBranch, "--section-height", branchHeight.toString() + "px");
        return resultSection;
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
    UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null)
            return;
        let branchToTitleMargin = Utils.GetFromRootPX("--branch-to-title-margin");
        let maxParagraphWidth = this.owner.windowBody.clientWidth - this.summaryShape.GetSize().x - contentDistFromRightEdge - branchToTitleMargin;
        Utils.SetProperty(this.summaryContainer, "--approprite-max-width", maxParagraphWidth.toString() + "px");
        for (let childElement of this.summaryContainer.childNodes) {
            let isChildParagraph = childElement instanceof HTMLParagraphElement;
            if (!isChildParagraph)
                continue;
            let paragraphElement = childElement;
            let defaultLineHeight = Utils.GetFromRootPX("--default-summary-line-height");
            let hasMoreThanOneLine = paragraphElement.clientHeight > defaultLineHeight * 2;
            let paragraphYOffset = hasMoreThanOneLine ? paragraphYOffsetOnMultiline : paragraphYOffsetOnSingleline;
            Utils.SetProperty(paragraphElement, "--paragraph-y-offset", paragraphYOffset.toString() + "px");
        }
        console.log("PARAGRAPH RESIZED");
    }
}
