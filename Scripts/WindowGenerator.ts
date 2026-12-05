import * as Utils from "./Utils.js"
import { ShapeContent, TextType, TextStylingElement, TextSegment } from "./RendererSharedTypes.js"
import type { VirtualWindow } from "./WindowManager.js"
import { collapseButtonRotateBegin, contentDistFromRightEdge } from "./WindowManager.js"
import { RenderedShape, AddShape, MeasureTextSize } from "./ShapeRenderer.js";
import { WindowElement, WindowElementAttribute } from "./VirtualWindowData.js";

const paragraphYOffsetOnMultiline: number = 10, paragraphYOffsetOnSingleline: number = 2;
const shapeContentOffsetX: number = 20, titleTextOffset: number = 12;
const summaryContentsYOffset: number = 5, firstSectionHeight: number = 10;

class WindowSection {
    public sectionRoot: HTMLDivElement | null = null;
    public sectionContents: HTMLDivElement | null = null;
}

export class WindowGenerationManager {
    private owner: VirtualWindow | null = null;
    private summaryShape: RenderedShape | null = null;
    private summaryContainer: HTMLDivElement | null = null;
    private windowSections: WindowSection[] = [];

    public constructor(ownerRef: VirtualWindow) { this.owner = ownerRef; }
    
    public AddWindowBodyElements() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.layoutData === null) return;

        this.owner.windowBody = Utils.CreateDiv("WindowBody", this.owner.windowRoot);
        this.AddSummary();
        let currentYPos: number = firstSectionHeight;

        for (let i: number = 0; i < this.owner.layoutData.sectionList.length; i++) {
            let previousSection: WindowSection = this.windowSections[i];
            let previousSectionHeight: number = this.GetSectionHeight(previousSection);

            let sectionElement: WindowElement = this.owner.layoutData.sectionList[i];
            let sectionName: string = sectionElement.Get(WindowElementAttribute.Heading);
            this.AddSection(sectionName, currentYPos, previousSectionHeight);
            currentYPos += previousSectionHeight;
        }
    }

    private GetSectionHeight(currentSection: WindowSection): number {
        let minimumSectionHeight: number = Utils.GetFromRootPX("--default-section-height");
        if (currentSection.sectionContents === null) return minimumSectionHeight;

        let greatestSubnodeHeight: number = minimumSectionHeight;
        for (let currentSubnode of currentSection.sectionContents.children) {
            let subnodeHeight: number = currentSubnode.clientHeight;
            let subnodeAdditionalYOffset: number = Utils.GetPropertyPX(currentSubnode as HTMLElement, "--additional-offset-y");

            let subnodeDistFromTop = subnodeHeight + subnodeAdditionalYOffset;
            greatestSubnodeHeight = Math.max(greatestSubnodeHeight, subnodeDistFromTop);
        }

        let sectionYOffset: number = Utils.GetPropertyPX(currentSection.sectionContents, "--contents-pos-y");
        greatestSubnodeHeight += sectionYOffset * 2;

        return greatestSubnodeHeight;
    }

    private AddSummary() {
        if (this.owner === null || this.owner.layoutData === null) return;

        let windowSection: WindowSection = this.AddSection("Summary", 0, firstSectionHeight);
        let summaryShapeContents: ShapeContent = new ShapeContent(this.owner.layoutData.shapeText, TextType.Bolded);
        if (windowSection.sectionContents === null) return;

        this.summaryShape = AddShape(this.owner.layoutData.shapeType, Utils.Vec2.Zero(), summaryShapeContents, false, true, windowSection.sectionContents);
        let branchLength: number = Utils.GetFromRootPX("--default-branch-length"),
            branchThickness: number = Utils.GetFromRootPX("--section-branch-thickness"),
            branchToTitleMargin: number = Utils.GetFromRootPX("--branch-to-title-margin");
        let contentsPos: Utils.Vec2 = new Utils.Vec2(branchLength - branchThickness + branchToTitleMargin, summaryContentsYOffset + titleTextOffset / 2);
        Utils.SetVectorPropertyPX(windowSection.sectionContents, "--contents-pos", contentsPos);

        let descriptionOffsetX: number = this.summaryShape.GetSize().x + shapeContentOffsetX;
        this.summaryContainer = this.GetSummaryContentElements(windowSection.sectionContents, descriptionOffsetX);
        this.UpdateParagraphSize();
    }

    private AddSection(sectionTitle: string, sectionYPos: number = 0, branchHeight: number = 0): WindowSection {
        let resultSection: WindowSection = new WindowSection(); this.windowSections.push(resultSection);
        resultSection.sectionRoot = Utils.CreateDiv("SectionHeader", this.owner?.windowBody ?? null);
        if (this.owner === null) return resultSection;

        let sectionBranch: HTMLDivElement = Utils.CreateDiv("SectionBranch", resultSection.sectionRoot);
        let sectionTitleElement: HTMLDivElement = Utils.CreateDiv("SectionTitle", sectionBranch);
        let titleTextSpan: HTMLSpanElement = Utils.CreateElement("span", "SectionTitleContent", sectionTitleElement) as HTMLSpanElement;
        titleTextSpan.textContent = sectionTitle;

        let defaultBranchThickness: number = Utils.GetFromRootPX("--section-branch-thickness");
        let titleElementOffset: Utils.Vec2 = new Utils.Vec2(Utils.GetFromRootPX("--default-branch-length"), -defaultBranchThickness + branchHeight - titleTextOffset);
        Utils.SetVectorPropertyPX(sectionTitleElement, "--offset", titleElementOffset);

        let sectionDropdown: HTMLDivElement = Utils.CreateElement("div", "SectionDropdown", sectionTitleElement) as HTMLDivElement;
        sectionDropdown.addEventListener("click", () => { this.owner?.interactionManager.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");

        resultSection.sectionContents = Utils.CreateDiv("SectionContents", resultSection.sectionRoot);
        sectionYPos--; branchHeight++;
        Utils.SetProperty(resultSection.sectionRoot, "--header-y-pos", sectionYPos.toString() + "px");
        Utils.SetProperty(sectionBranch, "--section-height", branchHeight.toString() + "px");
        return resultSection;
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

    public UpdateParagraphSize() {
        if (this.owner === null || this.owner.windowRoot === null || this.owner.windowBody === null || this.summaryShape === null || this.summaryContainer === null) return;

        let branchToTitleMargin: number = Utils.GetFromRootPX("--branch-to-title-margin");
        let maxParagraphWidth: number = this.owner.windowBody.clientWidth - this.summaryShape.GetSize().x - contentDistFromRightEdge - branchToTitleMargin;
        Utils.SetProperty(this.summaryContainer, "--approprite-max-width", maxParagraphWidth.toString() + "px");

        for (let childElement of this.summaryContainer.childNodes) {
            let isChildParagraph: boolean = childElement instanceof HTMLParagraphElement;
            if (!isChildParagraph) continue;

            let paragraphElement: HTMLParagraphElement = childElement as HTMLParagraphElement;
            let defaultLineHeight: number = Utils.GetFromRootPX("--default-summary-line-height");
            let hasMoreThanOneLine: boolean = paragraphElement.clientHeight > defaultLineHeight * 2;
            let paragraphYOffset: number = hasMoreThanOneLine ? paragraphYOffsetOnMultiline : paragraphYOffsetOnSingleline;
            Utils.SetProperty(paragraphElement, "--paragraph-y-offset", paragraphYOffset.toString() + "px");
        }

        console.log("PARAGRAPH RESIZED");
    }
}