import { ShapeType, TextSegment } from "./RendererSharedTypes.js";
import * as WindowLayout from "./VirtualWindowData.js"
import * as Utils from "./Utils.js"
import { AddShape, RenderedShape, MeasureTextSize } from "./ShapeRenderer.js"
import { ShapeContent, TextType, TextStylingElement } from "./RendererSharedTypes.js"

let headerSection: HTMLDivElement = document.getElementById("HeaderSection") as HTMLDivElement;
let absolutePlane: HTMLDivElement = document.getElementById("AbsolutePlane") as HTMLDivElement;

const windowIconPath: string = "Assets/SaveFile.png";
const borderInteractSize: number = 5;
const windowSpawnSizeMultiplier: number = 0.5, maximumInitAspectRatio: number = 1.4;

enum WindowResizeSide {
    None,
    Left = 2**0, Right = 2**1, Top = 2**2, Bottom = 2**3,
    TopLeft = Top | Left, TopRight = Top | Right, BottomLeft = Bottom | Left, BottomRight = Bottom | Right
}

const orthogonalResizeSideArr: WindowResizeSide[] = [
    WindowResizeSide.Left, WindowResizeSide.Right, WindowResizeSide.Top, WindowResizeSide.Bottom
];

let cursorModeMap: Map<WindowResizeSide, string> = new Map([
    [WindowResizeSide.Left, "ew-resize"], [WindowResizeSide.Right, "ew-resize"],
    [WindowResizeSide.Top, "ns-resize"], [WindowResizeSide.Bottom, "ns-resize"],
    [WindowResizeSide.TopLeft, "nwse-resize"], [WindowResizeSide.TopRight, "nesw-resize"],
    [WindowResizeSide.BottomLeft, "nesw-resize"], [WindowResizeSide.BottomRight, "nwse-resize"]
]);

const collapseButtonRotateBegin: number = 180, collapseButtonRotateEnd: number = 90;
const collapseButtonAnimationDurationMS: number = 300;
const summaryContainerOffset: Utils.Vec2 = new Utils.Vec2(7, 20);
const shapeContentOffsetX: number = 20, contentDistFromRightEdge: number = 50;
const paragraphYOffsetOnMultiline: number = 10, paragraphYOffsetOnSingleLine: number = 2;

export class VirtualWindow {
    public isOpen: boolean = false;
    private layoutData: WindowLayout.EditDialog | null = null;
    private isClosing: boolean = false;

    private windowRoot: HTMLDivElement | null = null;
    private windowHeader: HTMLDivElement | null = null;
    private windowBody: HTMLDivElement | null = null;
    private titleSection: HTMLDivElement | null = null;
    private buttonsContainer: HTMLDivElement | null = null;
    private summaryShape: RenderedShape | null = null;
    private summaryContainer: HTMLDivElement | null = null;

    private isDraggingWindow: boolean = false;
    private dragOffset: Utils.Vec2 = Utils.Vec2.Zero();
    private minimumWindowSize: Utils.Vec2 = Utils.Vec2.Zero();

    private activeResizeSide: WindowResizeSide = WindowResizeSide.None;
    private windowSizeAtResizeStart: Utils.Vec2 = Utils.Vec2.Zero();
    private windowPosAtResizeStart: Utils.Vec2 = Utils.Vec2.Zero();
    private mousePosAtResizeStart: Utils.Vec2 = Utils.Vec2.Zero();

    public Open(windowLayout: WindowLayout.EditDialog) {
        this.isOpen = true;
        this.windowRoot = Utils.CreateDiv("VirtualWindow", absolutePlane);
        this.layoutData = windowLayout;

        this.windowHeader = Utils.CreateDiv("WindowHeader", this.windowRoot);
        this.titleSection = Utils.CreateDiv("WindowTitle", this.windowHeader);
        this.buttonsContainer = Utils.CreateDiv("WindowButtons", this.windowHeader);
        
        let windowIconElement: HTMLImageElement = Utils.CreateElement("img", "", this.titleSection) as HTMLImageElement;
        windowIconElement.src = windowIconPath;
        windowIconElement.draggable = false;
        let windowTitleElement: HTMLSpanElement = Utils.CreateElement("span", "", this.titleSection);
        windowTitleElement.textContent = this.layoutData.windowTitle;

        let windowExitButton: HTMLDivElement = Utils.CreateDiv("WindowButtonExit", this.buttonsContainer);
        windowExitButton.addEventListener("click", () => { this.Close(); });

        let absolutePlaneSize: Utils.Vec2 = GetPlaneSize();
        let initialSize: Utils.Vec2 = absolutePlaneSize.Times(windowSpawnSizeMultiplier);
        let maximumInitWidth: number = initialSize.y * maximumInitAspectRatio;
        initialSize.x = Math.min(initialSize.x, maximumInitWidth);

        Utils.SetVectorPropertyPX(this.windowRoot, "--size", initialSize);
        Utils.SetVectorPropertyPX(this.windowRoot, "--init-size", initialSize);
        this.AddWindowBodyElements();
        this.minimumWindowSize = this.GetMinimumWindowSize();
    }

    public Close() {
        if (this.windowRoot === null) return;

        this.isClosing = true;
        Utils.PlayAnimation(this.windowRoot, "WindowShowAnimation", true, () => {
            this.windowRoot?.remove();
            this.isOpen = false;
            document.documentElement.style.cursor = "default";
            this.isClosing = false;
        });
    }

    public AddWindowBodyElements() {
        if (this.layoutData === null) return;

        this.windowBody = Utils.CreateDiv("WindowBody", this.windowRoot);
        this.AddSummary();
    }

    private AddSummary() {
        if (this.layoutData === null) return;
        let sectionContents: HTMLDivElement = this.AddSection("Summary");

        let summaryShapeContents: ShapeContent = new ShapeContent(this.layoutData.shapeText, TextType.Bolded);
        this.summaryShape = AddShape(this.layoutData.shapeType, Utils.Vec2.Zero(), summaryShapeContents, false, true, sectionContents);
        let descriptionOffsetX: number = this.summaryShape.GetSize().x + shapeContentOffsetX;
        this.summaryContainer = this.GetSummaryContentElements(sectionContents, descriptionOffsetX);
    }

    private GetSummaryContentElements(sectionContents: HTMLDivElement, offsetX: number): HTMLDivElement {
        let summaryContainer: HTMLDivElement = Utils.CreateDiv("ShapeDescriptionContainer", sectionContents);
        Utils.SetProperty(summaryContainer, "--content-pos-x", offsetX.toString() + "px");
        if (this.layoutData === null || this.windowBody === null || this.summaryShape === null) return summaryContainer;

        let linesContent: ShapeContent[] = this.GetLinesContent();
        for (let currentLine of linesContent) {
            let currentParagraphElement: HTMLParagraphElement = Utils.CreateElement("p", "", summaryContainer) as HTMLParagraphElement;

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
        
        return summaryContainer;
    }

    private AppendLineContent(linesContent: ShapeContent[], currentContent: ShapeContent) {
        linesContent.push(currentContent.Copy());
        currentContent.segments.length = 0;
    }

    private GetLinesContent(): ShapeContent[] {
        if (this.layoutData === null) return [];

        let linesContent: ShapeContent[] = []; let currentContent: ShapeContent = new ShapeContent();
        let summarySegmentsArr: TextSegment[] = this.layoutData.summaryContent.segments;

        for (let i: number = 0; i < summarySegmentsArr.length; i++) {
            let currentSegment: TextSegment = summarySegmentsArr[i];
            let isSegmentNewline: boolean = currentSegment.segmentContent === '\n';
            if (!isSegmentNewline) { currentContent.segments.push(currentSegment); continue; }

            this.AppendLineContent(linesContent, currentContent);
        }

        this.AppendLineContent(linesContent, currentContent);
        return linesContent;        
    }

    private UpdateParagraphSize() {
        if (this.windowRoot === null || this.windowBody === null || this.summaryShape === null || this.summaryContainer === null) return;

        let maxParagraphWidth: number = this.windowBody.clientWidth - this.summaryShape.GetSize().x - contentDistFromRightEdge;
        Utils.SetProperty(this.summaryContainer, "--approprite-max-width", maxParagraphWidth.toString() + "px");
        for (let childElement of this.summaryContainer.childNodes) {
            let isChildParagraph: boolean = childElement instanceof HTMLParagraphElement;
            if (!isChildParagraph) continue;

            let paragraphElement: HTMLParagraphElement = childElement as HTMLParagraphElement;
            let defaultLineHeight: number = Utils.GetFromRootPX("--default-summary-line-height");
            let hasMoreThanOneLine: boolean = paragraphElement.clientHeight > defaultLineHeight * 2;
            let paragraphYOffset: number = hasMoreThanOneLine ? paragraphYOffsetOnMultiline : paragraphYOffsetOnSingleLine;
            Utils.SetProperty(paragraphElement, "--paragraph-y-offset", paragraphYOffset.toString() + "px");
        }
    }

    private AddSection(sectionTitle: string): HTMLDivElement {
        let sectionContainer: HTMLDivElement = Utils.CreateDiv("SectionHeader", this.windowBody);

        Utils.CreateDiv("SectionBranch", sectionContainer);
        Utils.CreateDiv("SectionTitle", sectionContainer).textContent = sectionTitle;

        let sectionDropdown: HTMLDivElement = Utils.CreateDiv("SectionDropdown", sectionContainer);
        sectionDropdown.addEventListener("click", () => { this.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");

        let sectionContents: HTMLDivElement = Utils.CreateDiv("SectionContents", sectionContainer);
        let branchHorizontalLength: number = Utils.GetFromRootPX("--default-branch-length");
        let sectionContainerTotalOffset: Utils.Vec2 = new Utils.Vec2(-sectionContainer.clientWidth + branchHorizontalLength + summaryContainerOffset.x, summaryContainerOffset.y);
        Utils.SetProperty(sectionContents, "--x-offset", sectionContainerTotalOffset.x.toString() + "px");
        Utils.SetProperty(sectionContents, "--y-offset", sectionContainerTotalOffset.y.toString() + "px");

        return sectionContents;
    }

    private OnSectionDropdownClicked(sectionDropdown: HTMLDivElement) {
        let isCurrentlyRotating: boolean = Utils.GetProperty(sectionDropdown, "--is-rotating") === "true";
        if (isCurrentlyRotating) return;

        let isDropdownCollapsed: boolean = Utils.GetProperty(sectionDropdown, "--is-collapsed") === "true";
        isDropdownCollapsed = !isDropdownCollapsed;

        let animationOptions: KeyframeAnimationOptions = { duration: collapseButtonAnimationDurationMS, easing: "ease-in-out"};
        let animationStartRotation: number = isDropdownCollapsed ? collapseButtonRotateBegin : collapseButtonRotateEnd,
            animationEndRotation: number = isDropdownCollapsed ? collapseButtonRotateEnd : collapseButtonRotateBegin;
        
        Utils.SetProperty(sectionDropdown, "--is-rotating", "true");
        sectionDropdown.animate([{
            rotate: animationStartRotation.toString() + "deg"}, {rotate: animationEndRotation.toString() + "deg"}], animationOptions
        ).finished.then(() => {
            Utils.SetProperty(sectionDropdown, "--is-rotating", "false");   
            Utils.SetProperty(sectionDropdown, "rotate", animationEndRotation.toString() + "deg");
        });

        let isCollapsedValue: string = isDropdownCollapsed ? "true" : "false";
        Utils.SetProperty(sectionDropdown, "--is-collapsed", isCollapsedValue);
    }

    public HandleEvents() {
        if (!this.isOpen) return;

        this.HandleResizing();
        this.HandleDragging();
    }

    private IsHoveringOverAnyHeaderButton(): boolean {
        if (this.buttonsContainer === null) return false;

        for (let currentButton of this.buttonsContainer.children) {
            let hoversOverCurrentButton: boolean = Utils.HoversOverElement(currentButton);
            if (hoversOverCurrentButton) return true;
        }

        return false;
    }

    private HandleDragging() {
        if (this.windowRoot === null || this.windowHeader === null) return;

        let isHoveringOverHeader: boolean = Utils.HoversOverElement(this.windowHeader), isHoveringOverAnyButton: boolean = this.IsHoveringOverAnyHeaderButton();
        let isDraggingAllowed: boolean = isHoveringOverHeader && !isHoveringOverAnyButton;
        let canResize: boolean = cursorModeMap.has(this.activeResizeSide);

        let hasStartedToDrag: boolean = Utils.activeMouse.IsTapped() && isDraggingAllowed && !canResize, hasStoppedToDrag: boolean = Utils.activeMouse.IsReleased() || canResize;
        if (hasStoppedToDrag) this.isDraggingWindow = false;

        if (hasStartedToDrag) { this.isDraggingWindow = true; this.dragOffset = this.MouseDiffFromOrigin(); }
        if (!this.isDraggingWindow) return;
        
        let mousePos: Utils.Vec2 = Utils.activeMouse.GetPosition();
        let headerHeight: number = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;

        let windowOffset: Utils.Vec2 = Utils.GetVectorPropertyPX(this.windowRoot, "--offset"),
            windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.windowRoot, "--size"),
            absolutePlaneSize: Utils.Vec2 = GetPlaneSize();

        let actualWindowOriginPos: Utils.Vec2 = mousePos.Minus(this.dragOffset.x, this.dragOffset.y),
            windowBottomRightPos: Utils.Vec2 = actualWindowOriginPos.Plus(windowSize.x, windowSize.y);
        let updatedWindowPos: Utils.Vec2 = actualWindowOriginPos.Minus(windowOffset.x, windowOffset.y);
        let distFromBottomRightBounds: Utils.Vec2 = absolutePlaneSize.Minus(windowBottomRightPos.x, windowBottomRightPos.y);

        if (actualWindowOriginPos.x < 0) updatedWindowPos.x -= actualWindowOriginPos.x;
        if (actualWindowOriginPos.y < 0) updatedWindowPos.y -= actualWindowOriginPos.y;
        if (windowBottomRightPos.x > absolutePlaneSize.x) updatedWindowPos.x += distFromBottomRightBounds.x;
        if (windowBottomRightPos.y > absolutePlaneSize.y) updatedWindowPos.y += distFromBottomRightBounds.y;

        Utils.SetVectorPropertyPX(this.windowRoot, "--position", updatedWindowPos);
    }

    private HandleResizing() {
        if (this.windowRoot === null) return;
        
        let mouseDiff: Utils.Vec2 = this.MouseDiffFromOrigin(), windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.windowRoot, "--size");
        let vecDistFromTopLeft: Utils.Vec2 = mouseDiff.Abs(), vecDistFromBottomRight: Utils.Vec2 = windowSize.Minus(mouseDiff.x, mouseDiff.y).Abs();

        let currentResizeSide: WindowResizeSide = WindowResizeSide.None;
        if (vecDistFromTopLeft.x <= borderInteractSize) currentResizeSide |= WindowResizeSide.Left;
        if (vecDistFromTopLeft.y <= borderInteractSize) currentResizeSide |= WindowResizeSide.Top;
        if (vecDistFromBottomRight.x <= borderInteractSize) currentResizeSide |= WindowResizeSide.Right;
        if (vecDistFromBottomRight.y <= borderInteractSize) currentResizeSide |= WindowResizeSide.Bottom;

        let hasTappedMouse: boolean = Utils.activeMouse.IsTapped(), hasReleasedMouse: boolean = Utils.activeMouse.IsReleased();
        let isCurrentResizingAllowed: boolean = cursorModeMap.has(currentResizeSide);
        let startedToResize: boolean = isCurrentResizingAllowed && hasTappedMouse;

        if (hasReleasedMouse) this.activeResizeSide = WindowResizeSide.None;
        if (startedToResize) {
            this.activeResizeSide = currentResizeSide;
            this.mousePosAtResizeStart = Utils.activeMouse.GetPosition();
            this.windowPosAtResizeStart = Utils.GetVectorPropertyPX(this.windowRoot, "--position");
            this.windowSizeAtResizeStart = Utils.GetVectorPropertyPX(this.windowRoot, "--size");
        }

        let currentMouseMode: WindowResizeSide = this.activeResizeSide;
        if (this.activeResizeSide === WindowResizeSide.None) currentMouseMode = currentResizeSide;
        let isMouseModeNonDefault: boolean = cursorModeMap.has(currentMouseMode) && !this.isDraggingWindow && !this.isClosing;
        document.documentElement.style.cursor = isMouseModeNonDefault ? cursorModeMap.get(currentMouseMode)! : "default";

        let isActiveResizeAllowed: boolean = cursorModeMap.has(this.activeResizeSide);
        if (isActiveResizeAllowed) this.ResizeWindow();
        this.UpdateParagraphSize();
    }

    private MouseDiffFromOrigin(): Utils.Vec2 {
        if (this.windowRoot === null) return Utils.Vec2.Zero();

        let mousePos: Utils.Vec2 = Utils.activeMouse.GetPosition();
        let headerHeight: number = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;

        let windowPos: Utils.Vec2 = Utils.GetVectorPropertyPX(this.windowRoot, "--position"),
            windowOffset: Utils.Vec2 = Utils.GetVectorPropertyPX(this.windowRoot, "--offset"),
            absolutePlaneWinPos: Utils.Vec2 = windowPos.Plus(windowOffset.x, windowOffset.y);
        
        return mousePos.Minus(absolutePlaneWinPos.x, absolutePlaneWinPos.y);
    }

    private ResizeWindow() {
        if (this.windowRoot === null || this.titleSection === null || this.buttonsContainer === null) return;

        let windowPos: Utils.Vec2 = this.windowPosAtResizeStart.Copy(), windowSize: Utils.Vec2 = this.windowSizeAtResizeStart.Copy();

        for (let currentResizeDir of orthogonalResizeSideArr) {
            let isResizingTowardDir: boolean = (this.activeResizeSide & currentResizeDir) !== 0;
            if (!isResizingTowardDir) continue;
            this.ResizeWindowInDir(currentResizeDir, windowPos, windowSize);
        }

        Utils.SetVectorPropertyPX(this.windowRoot, "--size", windowSize);
        Utils.SetVectorPropertyPX(this.windowRoot, "--position", windowPos);
    }

    private ResizeWindowInDir(direction: WindowResizeSide, windowPos: Utils.Vec2, windowSize: Utils.Vec2) {
        if (this.windowRoot === null) return;

        let currentMousePos: Utils.Vec2 = Utils.activeMouse.GetPosition(),
            mouseDiffFromResizeStart: Utils.Vec2 = currentMousePos.Minus(this.mousePosAtResizeStart.x, this.mousePosAtResizeStart.y),
            absolutePlaneSize: Utils.Vec2 = GetPlaneSize();
        
        let isAffectingWidth: boolean = direction === WindowResizeSide.Left || direction === WindowResizeSide.Right,
            willAffectPos: boolean = direction === WindowResizeSide.Left || direction === WindowResizeSide.Top;
        let affectedAxisIndex: number = isAffectingWidth ? 0 : 1;

        let diffFromStartValue: number = mouseDiffFromResizeStart.GetAxis(affectedAxisIndex);
        let windowSizeAffectedValue: number = windowSize.GetAxis(affectedAxisIndex);
        let changedSizeValue: number = diffFromStartValue;
        if (willAffectPos) changedSizeValue = -changedSizeValue;
        let updatedWindowSizeValue: number = windowSizeAffectedValue + changedSizeValue;

        let affectedMinSizeValue: number = this.minimumWindowSize.GetAxis(affectedAxisIndex);
        let diffFromMinSizeValue: number = updatedWindowSizeValue - affectedMinSizeValue;
        updatedWindowSizeValue = Math.max(updatedWindowSizeValue, affectedMinSizeValue);
        windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue);            

        let changedPosValue: number = diffFromStartValue;
        if (diffFromMinSizeValue < 0) changedPosValue += diffFromMinSizeValue;
        if (!willAffectPos) changedPosValue = 0;
        let windowPosAffectedValue: number = windowPos.GetAxis(affectedAxisIndex), updatedPosValue: number = windowPosAffectedValue + changedPosValue;
        windowPos.SetAxis(affectedAxisIndex, updatedPosValue);

        let windowTotalOffset: Utils.Vec2 = Utils.GetVectorPropertyPX(this.windowRoot, "--offset"),
            windowTopLeftPos: Utils.Vec2 = windowPos.Plus(windowTotalOffset.x, windowTotalOffset.y),
            windowBottomRightPos: Utils.Vec2 = windowTopLeftPos.Plus(windowSize.x, windowSize.y);
        
        let windowStartPosValue: number = windowTopLeftPos.GetAxis(affectedAxisIndex), windowEndPosValue: number = windowBottomRightPos.GetAxis(affectedAxisIndex),
            affectedPlaneSizeValue: number = absolutePlaneSize.GetAxis(affectedAxisIndex);
        let diffFromEndBounds: number = affectedPlaneSizeValue - windowEndPosValue;
        let isOverlappingWithStartBounds: boolean = windowStartPosValue < 0, isOverlappingWithEndBounds: boolean = diffFromEndBounds < 0;
        let isOverlappingWithAnyBounds: boolean = isOverlappingWithStartBounds || isOverlappingWithEndBounds;
        if (!isOverlappingWithAnyBounds) return;

        if (isOverlappingWithStartBounds) {
            windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue + windowStartPosValue);
            windowPos.SetAxis(affectedAxisIndex, updatedPosValue - windowStartPosValue);
        }
        if (isOverlappingWithEndBounds) windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue + diffFromEndBounds);
    }

    private GetMinimumWindowSize(): Utils.Vec2 {
        if (this.titleSection === null || this.buttonsContainer === null) return Utils.Vec2.Zero();

        let windowHeaderHeight: number = Utils.GetFromRootPX("--window-header-height") + Utils.GetFromRootPX("--window-header-border-size"),
            minimumHeaderWidth: number = this.titleSection.clientWidth, hoveredButtonWidthMultiplier: number = Number(Utils.GetFromRoot("--button-max-width-multiplier"));
        
        for (let i: number = 0; i < this.buttonsContainer.children.length; i++) {
            let windowButton: HTMLElement = this.buttonsContainer.children[i] as HTMLElement;
            let currentButtonWidth: number = windowButton.clientWidth;
            if (i === 0) currentButtonWidth *= hoveredButtonWidthMultiplier;
            let widthPaddingAndMargin: number = (Utils.GetPropertyPX(windowButton, "--button-border-size") + Utils.GetPropertyPX(windowButton, "--button-margin-width")) * 2;

            let totalButtonWidth: number = currentButtonWidth + widthPaddingAndMargin;
            minimumHeaderWidth += totalButtonWidth;
        }

        minimumHeaderWidth += Utils.GetFromRootPX("--window-buttons-container-padding") * 2;
        minimumHeaderWidth += this.GetMinimumSummaryWidth() + contentDistFromRightEdge;
        return new Utils.Vec2(minimumHeaderWidth, windowHeaderHeight);
    }

    private GetMinimumSummaryWidth(): number {
        if (this.layoutData === null) return 0;

        let minimumSummaryWidth: number = 0;
        for (let currentSegment of this.layoutData.summaryContent.segments) {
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
}

export let currentEditDialog: VirtualWindow = new VirtualWindow();

export function OpenEditDialog(shapeType: ShapeType) {
    let currentLayout: WindowLayout.EditDialog | null = WindowLayout.windowsLayoutRoot.GetLayout(shapeType);
    if (currentLayout === null) return;

    currentEditDialog.Open(currentLayout);
    UpdateAbsolutePlaneElements();
}

export function UpdateAbsolutePlaneElements() {
    let planeSize: Utils.Vec2 = GetPlaneSize();

    for (let i: number = 0; i < absolutePlane.children.length; i++) {
        let currentElement: HTMLElement = absolutePlane.children[i] as HTMLElement;
        let offsetIgnoreValue: string = Utils.GetProperty(currentElement, "--offset-ignore");
        let ignoreOffsetInElement: boolean = offsetIgnoreValue === "true";
        if (ignoreOffsetInElement) continue;

        let elementScale: number = Number(Utils.GetProperty(currentElement, "scale"));
        if (Number.isNaN(elementScale)) elementScale = 1;

        let initialSizeScaled: Utils.Vec2 = Utils.GetVectorPropertyPX(currentElement, "--init-size").Times(elementScale);
        let elementOffset: Utils.Vec2 = planeSize.Minus(initialSizeScaled.x, initialSizeScaled.y).Divide(2);
        Utils.SetProperty(currentElement, "--offset-x", elementOffset.x.toString() + "px");
        Utils.SetProperty(currentElement, "--offset-y", elementOffset.y.toString() + "px");
    }

    currentEditDialog.HandleEvents();
}

function GetPlaneSize(): Utils.Vec2 {
    let planeSize: Utils.Vec2 = new Utils.Vec2(absolutePlane.clientWidth, absolutePlane.clientHeight);
    let headerHeight: number = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
    planeSize.y -= headerHeight;

    return planeSize;
}