import * as WindowLayout from "./VirtualWindowData.js";
import * as Utils from "./Utils.js";
import { AddShape, MeasureTextSize } from "./ShapeRenderer.js";
import { ShapeContent, TextType, TextStylingElement } from "./RendererSharedTypes.js";
let headerSection = document.getElementById("HeaderSection");
let absolutePlane = document.getElementById("AbsolutePlane");
const windowIconPath = "Assets/SaveFile.png";
const borderInteractSize = 5;
const windowSpawnSizeMultiplier = 0.5, maximumInitAspectRatio = 1.4;
var WindowResizeSide;
(function (WindowResizeSide) {
    WindowResizeSide[WindowResizeSide["None"] = 0] = "None";
    WindowResizeSide[WindowResizeSide["Left"] = 1] = "Left";
    WindowResizeSide[WindowResizeSide["Right"] = 2] = "Right";
    WindowResizeSide[WindowResizeSide["Top"] = 4] = "Top";
    WindowResizeSide[WindowResizeSide["Bottom"] = 8] = "Bottom";
    WindowResizeSide[WindowResizeSide["TopLeft"] = 5] = "TopLeft";
    WindowResizeSide[WindowResizeSide["TopRight"] = 6] = "TopRight";
    WindowResizeSide[WindowResizeSide["BottomLeft"] = 9] = "BottomLeft";
    WindowResizeSide[WindowResizeSide["BottomRight"] = 10] = "BottomRight";
})(WindowResizeSide || (WindowResizeSide = {}));
const orthogonalResizeSideArr = [
    WindowResizeSide.Left, WindowResizeSide.Right, WindowResizeSide.Top, WindowResizeSide.Bottom
];
let cursorModeMap = new Map([
    [WindowResizeSide.Left, "ew-resize"], [WindowResizeSide.Right, "ew-resize"],
    [WindowResizeSide.Top, "ns-resize"], [WindowResizeSide.Bottom, "ns-resize"],
    [WindowResizeSide.TopLeft, "nwse-resize"], [WindowResizeSide.TopRight, "nesw-resize"],
    [WindowResizeSide.BottomLeft, "nesw-resize"], [WindowResizeSide.BottomRight, "nwse-resize"]
]);
const collapseButtonRotateBegin = 180, collapseButtonRotateEnd = 90;
const collapseButtonAnimationDurationMS = 300;
const summaryContainerOffset = new Utils.Vec2(7, 20);
const shapeContentOffsetX = 20, contentDistFromRightEdge = 50;
const paragraphYOffsetOnMultiline = 10, paragraphYOffsetOnSingleLine = 2;
export class VirtualWindow {
    isOpen = false;
    layoutData = null;
    isClosing = false;
    windowRoot = null;
    windowHeader = null;
    windowBody = null;
    titleSection = null;
    buttonsContainer = null;
    summaryShape = null;
    summaryContainer = null;
    isDraggingWindow = false;
    dragOffset = Utils.Vec2.Zero();
    minimumWindowSize = Utils.Vec2.Zero();
    activeResizeSide = WindowResizeSide.None;
    windowSizeAtResizeStart = Utils.Vec2.Zero();
    windowPosAtResizeStart = Utils.Vec2.Zero();
    mousePosAtResizeStart = Utils.Vec2.Zero();
    Open(windowLayout) {
        this.isOpen = true;
        this.windowRoot = Utils.CreateDiv("VirtualWindow", absolutePlane);
        this.layoutData = windowLayout;
        this.windowHeader = Utils.CreateDiv("WindowHeader", this.windowRoot);
        this.titleSection = Utils.CreateDiv("WindowTitle", this.windowHeader);
        this.buttonsContainer = Utils.CreateDiv("WindowButtons", this.windowHeader);
        let windowIconElement = Utils.CreateElement("img", "", this.titleSection);
        windowIconElement.src = windowIconPath;
        windowIconElement.draggable = false;
        let windowTitleElement = Utils.CreateElement("span", "", this.titleSection);
        windowTitleElement.textContent = this.layoutData.windowTitle;
        let windowExitButton = Utils.CreateDiv("WindowButtonExit", this.buttonsContainer);
        windowExitButton.addEventListener("click", () => { this.Close(); });
        let absolutePlaneSize = GetPlaneSize();
        let initialSize = absolutePlaneSize.Times(windowSpawnSizeMultiplier);
        let maximumInitWidth = initialSize.y * maximumInitAspectRatio;
        initialSize.x = Math.min(initialSize.x, maximumInitWidth);
        Utils.SetVectorPropertyPX(this.windowRoot, "--size", initialSize);
        Utils.SetVectorPropertyPX(this.windowRoot, "--init-size", initialSize);
        this.AddWindowBodyElements();
        this.minimumWindowSize = this.GetMinimumWindowSize();
    }
    Close() {
        if (this.windowRoot === null)
            return;
        this.isClosing = true;
        Utils.PlayAnimation(this.windowRoot, "WindowShowAnimation", true, () => {
            this.windowRoot?.remove();
            this.isOpen = false;
            document.documentElement.style.cursor = "default";
            this.isClosing = false;
        });
    }
    AddWindowBodyElements() {
        if (this.layoutData === null)
            return;
        this.windowBody = Utils.CreateDiv("WindowBody", this.windowRoot);
        this.AddSummary();
    }
    AddSummary() {
        if (this.layoutData === null)
            return;
        let sectionContents = this.AddSection("Summary");
        let summaryShapeContents = new ShapeContent(this.layoutData.shapeText, TextType.Bolded);
        this.summaryShape = AddShape(this.layoutData.shapeType, Utils.Vec2.Zero(), summaryShapeContents, false, true, sectionContents);
        let descriptionOffsetX = this.summaryShape.GetSize().x + shapeContentOffsetX;
        this.summaryContainer = this.GetSummaryContentElements(sectionContents, descriptionOffsetX);
    }
    GetSummaryContentElements(sectionContents, offsetX) {
        let summaryContainer = Utils.CreateDiv("ShapeDescriptionContainer", sectionContents);
        Utils.SetProperty(summaryContainer, "--content-pos-x", offsetX.toString() + "px");
        if (this.layoutData === null || this.windowBody === null || this.summaryShape === null)
            return summaryContainer;
        let linesContent = this.GetLinesContent();
        for (let currentLine of linesContent) {
            let currentParagraphElement = Utils.CreateElement("p", "", summaryContainer);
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
        return summaryContainer;
    }
    AppendLineContent(linesContent, currentContent) {
        linesContent.push(currentContent.Copy());
        currentContent.segments.length = 0;
    }
    GetLinesContent() {
        if (this.layoutData === null)
            return [];
        let linesContent = [];
        let currentContent = new ShapeContent();
        let summarySegmentsArr = this.layoutData.summaryContent.segments;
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
    UpdateParagraphSize() {
        if (this.windowRoot === null || this.windowBody === null || this.summaryShape === null || this.summaryContainer === null)
            return;
        let maxParagraphWidth = this.windowBody.clientWidth - this.summaryShape.GetSize().x - contentDistFromRightEdge;
        Utils.SetProperty(this.summaryContainer, "--approprite-max-width", maxParagraphWidth.toString() + "px");
        for (let childElement of this.summaryContainer.childNodes) {
            let isChildParagraph = childElement instanceof HTMLParagraphElement;
            if (!isChildParagraph)
                continue;
            let paragraphElement = childElement;
            let defaultLineHeight = Utils.GetFromRootPX("--default-summary-line-height");
            let hasMoreThanOneLine = paragraphElement.clientHeight > defaultLineHeight * 2;
            let paragraphYOffset = hasMoreThanOneLine ? paragraphYOffsetOnMultiline : paragraphYOffsetOnSingleLine;
            Utils.SetProperty(paragraphElement, "--paragraph-y-offset", paragraphYOffset.toString() + "px");
        }
    }
    AddSection(sectionTitle) {
        let sectionContainer = Utils.CreateDiv("SectionHeader", this.windowBody);
        Utils.CreateDiv("SectionBranch", sectionContainer);
        Utils.CreateDiv("SectionTitle", sectionContainer).textContent = sectionTitle;
        let sectionDropdown = Utils.CreateDiv("SectionDropdown", sectionContainer);
        sectionDropdown.addEventListener("click", () => { this.OnSectionDropdownClicked(sectionDropdown); });
        Utils.SetProperty(sectionDropdown, "rotate", collapseButtonRotateBegin.toString() + "deg");
        let sectionContents = Utils.CreateDiv("SectionContents", sectionContainer);
        let branchHorizontalLength = Utils.GetFromRootPX("--default-branch-length");
        let sectionContainerTotalOffset = new Utils.Vec2(-sectionContainer.clientWidth + branchHorizontalLength + summaryContainerOffset.x, summaryContainerOffset.y);
        Utils.SetProperty(sectionContents, "--x-offset", sectionContainerTotalOffset.x.toString() + "px");
        Utils.SetProperty(sectionContents, "--y-offset", sectionContainerTotalOffset.y.toString() + "px");
        return sectionContents;
    }
    OnSectionDropdownClicked(sectionDropdown) {
        let isCurrentlyRotating = Utils.GetProperty(sectionDropdown, "--is-rotating") === "true";
        if (isCurrentlyRotating)
            return;
        let isDropdownCollapsed = Utils.GetProperty(sectionDropdown, "--is-collapsed") === "true";
        isDropdownCollapsed = !isDropdownCollapsed;
        let animationOptions = { duration: collapseButtonAnimationDurationMS, easing: "ease-in-out" };
        let animationStartRotation = isDropdownCollapsed ? collapseButtonRotateBegin : collapseButtonRotateEnd, animationEndRotation = isDropdownCollapsed ? collapseButtonRotateEnd : collapseButtonRotateBegin;
        Utils.SetProperty(sectionDropdown, "--is-rotating", "true");
        sectionDropdown.animate([{
                rotate: animationStartRotation.toString() + "deg"
            }, { rotate: animationEndRotation.toString() + "deg" }], animationOptions).finished.then(() => {
            Utils.SetProperty(sectionDropdown, "--is-rotating", "false");
            Utils.SetProperty(sectionDropdown, "rotate", animationEndRotation.toString() + "deg");
        });
        let isCollapsedValue = isDropdownCollapsed ? "true" : "false";
        Utils.SetProperty(sectionDropdown, "--is-collapsed", isCollapsedValue);
    }
    HandleEvents() {
        if (!this.isOpen)
            return;
        this.HandleResizing();
        this.HandleDragging();
    }
    IsHoveringOverAnyHeaderButton() {
        if (this.buttonsContainer === null)
            return false;
        for (let currentButton of this.buttonsContainer.children) {
            let hoversOverCurrentButton = Utils.HoversOverElement(currentButton);
            if (hoversOverCurrentButton)
                return true;
        }
        return false;
    }
    HandleDragging() {
        if (this.windowRoot === null || this.windowHeader === null)
            return;
        let isHoveringOverHeader = Utils.HoversOverElement(this.windowHeader), isHoveringOverAnyButton = this.IsHoveringOverAnyHeaderButton();
        let isDraggingAllowed = isHoveringOverHeader && !isHoveringOverAnyButton;
        let canResize = cursorModeMap.has(this.activeResizeSide);
        let hasStartedToDrag = Utils.activeMouse.IsTapped() && isDraggingAllowed && !canResize, hasStoppedToDrag = Utils.activeMouse.IsReleased() || canResize;
        if (hasStoppedToDrag)
            this.isDraggingWindow = false;
        if (hasStartedToDrag) {
            this.isDraggingWindow = true;
            this.dragOffset = this.MouseDiffFromOrigin();
        }
        if (!this.isDraggingWindow)
            return;
        let mousePos = Utils.activeMouse.GetPosition();
        let headerHeight = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;
        let windowOffset = Utils.GetVectorPropertyPX(this.windowRoot, "--offset"), windowSize = Utils.GetVectorPropertyPX(this.windowRoot, "--size"), absolutePlaneSize = GetPlaneSize();
        let actualWindowOriginPos = mousePos.Minus(this.dragOffset.x, this.dragOffset.y), windowBottomRightPos = actualWindowOriginPos.Plus(windowSize.x, windowSize.y);
        let updatedWindowPos = actualWindowOriginPos.Minus(windowOffset.x, windowOffset.y);
        let distFromBottomRightBounds = absolutePlaneSize.Minus(windowBottomRightPos.x, windowBottomRightPos.y);
        if (actualWindowOriginPos.x < 0)
            updatedWindowPos.x -= actualWindowOriginPos.x;
        if (actualWindowOriginPos.y < 0)
            updatedWindowPos.y -= actualWindowOriginPos.y;
        if (windowBottomRightPos.x > absolutePlaneSize.x)
            updatedWindowPos.x += distFromBottomRightBounds.x;
        if (windowBottomRightPos.y > absolutePlaneSize.y)
            updatedWindowPos.y += distFromBottomRightBounds.y;
        Utils.SetVectorPropertyPX(this.windowRoot, "--position", updatedWindowPos);
    }
    HandleResizing() {
        if (this.windowRoot === null)
            return;
        let mouseDiff = this.MouseDiffFromOrigin(), windowSize = Utils.GetVectorPropertyPX(this.windowRoot, "--size");
        let vecDistFromTopLeft = mouseDiff.Abs(), vecDistFromBottomRight = windowSize.Minus(mouseDiff.x, mouseDiff.y).Abs();
        let currentResizeSide = WindowResizeSide.None;
        if (vecDistFromTopLeft.x <= borderInteractSize)
            currentResizeSide |= WindowResizeSide.Left;
        if (vecDistFromTopLeft.y <= borderInteractSize)
            currentResizeSide |= WindowResizeSide.Top;
        if (vecDistFromBottomRight.x <= borderInteractSize)
            currentResizeSide |= WindowResizeSide.Right;
        if (vecDistFromBottomRight.y <= borderInteractSize)
            currentResizeSide |= WindowResizeSide.Bottom;
        let hasTappedMouse = Utils.activeMouse.IsTapped(), hasReleasedMouse = Utils.activeMouse.IsReleased();
        let isCurrentResizingAllowed = cursorModeMap.has(currentResizeSide);
        let startedToResize = isCurrentResizingAllowed && hasTappedMouse;
        if (hasReleasedMouse)
            this.activeResizeSide = WindowResizeSide.None;
        if (startedToResize) {
            this.activeResizeSide = currentResizeSide;
            this.mousePosAtResizeStart = Utils.activeMouse.GetPosition();
            this.windowPosAtResizeStart = Utils.GetVectorPropertyPX(this.windowRoot, "--position");
            this.windowSizeAtResizeStart = Utils.GetVectorPropertyPX(this.windowRoot, "--size");
        }
        let currentMouseMode = this.activeResizeSide;
        if (this.activeResizeSide === WindowResizeSide.None)
            currentMouseMode = currentResizeSide;
        let isMouseModeNonDefault = cursorModeMap.has(currentMouseMode) && !this.isDraggingWindow && !this.isClosing;
        document.documentElement.style.cursor = isMouseModeNonDefault ? cursorModeMap.get(currentMouseMode) : "default";
        let isActiveResizeAllowed = cursorModeMap.has(this.activeResizeSide);
        if (isActiveResizeAllowed)
            this.ResizeWindow();
        this.UpdateParagraphSize();
    }
    MouseDiffFromOrigin() {
        if (this.windowRoot === null)
            return Utils.Vec2.Zero();
        let mousePos = Utils.activeMouse.GetPosition();
        let headerHeight = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;
        let windowPos = Utils.GetVectorPropertyPX(this.windowRoot, "--position"), windowOffset = Utils.GetVectorPropertyPX(this.windowRoot, "--offset"), absolutePlaneWinPos = windowPos.Plus(windowOffset.x, windowOffset.y);
        return mousePos.Minus(absolutePlaneWinPos.x, absolutePlaneWinPos.y);
    }
    ResizeWindow() {
        if (this.windowRoot === null || this.titleSection === null || this.buttonsContainer === null)
            return;
        let windowPos = this.windowPosAtResizeStart.Copy(), windowSize = this.windowSizeAtResizeStart.Copy();
        for (let currentResizeDir of orthogonalResizeSideArr) {
            let isResizingTowardDir = (this.activeResizeSide & currentResizeDir) !== 0;
            if (!isResizingTowardDir)
                continue;
            this.ResizeWindowInDir(currentResizeDir, windowPos, windowSize);
        }
        Utils.SetVectorPropertyPX(this.windowRoot, "--size", windowSize);
        Utils.SetVectorPropertyPX(this.windowRoot, "--position", windowPos);
    }
    ResizeWindowInDir(direction, windowPos, windowSize) {
        if (this.windowRoot === null)
            return;
        let currentMousePos = Utils.activeMouse.GetPosition(), mouseDiffFromResizeStart = currentMousePos.Minus(this.mousePosAtResizeStart.x, this.mousePosAtResizeStart.y), absolutePlaneSize = GetPlaneSize();
        let isAffectingWidth = direction === WindowResizeSide.Left || direction === WindowResizeSide.Right, willAffectPos = direction === WindowResizeSide.Left || direction === WindowResizeSide.Top;
        let affectedAxisIndex = isAffectingWidth ? 0 : 1;
        let diffFromStartValue = mouseDiffFromResizeStart.GetAxis(affectedAxisIndex);
        let windowSizeAffectedValue = windowSize.GetAxis(affectedAxisIndex);
        let changedSizeValue = diffFromStartValue;
        if (willAffectPos)
            changedSizeValue = -changedSizeValue;
        let updatedWindowSizeValue = windowSizeAffectedValue + changedSizeValue;
        let affectedMinSizeValue = this.minimumWindowSize.GetAxis(affectedAxisIndex);
        let diffFromMinSizeValue = updatedWindowSizeValue - affectedMinSizeValue;
        updatedWindowSizeValue = Math.max(updatedWindowSizeValue, affectedMinSizeValue);
        windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue);
        let changedPosValue = diffFromStartValue;
        if (diffFromMinSizeValue < 0)
            changedPosValue += diffFromMinSizeValue;
        if (!willAffectPos)
            changedPosValue = 0;
        let windowPosAffectedValue = windowPos.GetAxis(affectedAxisIndex), updatedPosValue = windowPosAffectedValue + changedPosValue;
        windowPos.SetAxis(affectedAxisIndex, updatedPosValue);
        let windowTotalOffset = Utils.GetVectorPropertyPX(this.windowRoot, "--offset"), windowTopLeftPos = windowPos.Plus(windowTotalOffset.x, windowTotalOffset.y), windowBottomRightPos = windowTopLeftPos.Plus(windowSize.x, windowSize.y);
        let windowStartPosValue = windowTopLeftPos.GetAxis(affectedAxisIndex), windowEndPosValue = windowBottomRightPos.GetAxis(affectedAxisIndex), affectedPlaneSizeValue = absolutePlaneSize.GetAxis(affectedAxisIndex);
        let diffFromEndBounds = affectedPlaneSizeValue - windowEndPosValue;
        let isOverlappingWithStartBounds = windowStartPosValue < 0, isOverlappingWithEndBounds = diffFromEndBounds < 0;
        let isOverlappingWithAnyBounds = isOverlappingWithStartBounds || isOverlappingWithEndBounds;
        if (!isOverlappingWithAnyBounds)
            return;
        if (isOverlappingWithStartBounds) {
            windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue + windowStartPosValue);
            windowPos.SetAxis(affectedAxisIndex, updatedPosValue - windowStartPosValue);
        }
        if (isOverlappingWithEndBounds)
            windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue + diffFromEndBounds);
    }
    GetMinimumWindowSize() {
        if (this.titleSection === null || this.buttonsContainer === null)
            return Utils.Vec2.Zero();
        let windowHeaderHeight = Utils.GetFromRootPX("--window-header-height") + Utils.GetFromRootPX("--window-header-border-size"), minimumHeaderWidth = this.titleSection.clientWidth, hoveredButtonWidthMultiplier = Number(Utils.GetFromRoot("--button-max-width-multiplier"));
        for (let i = 0; i < this.buttonsContainer.children.length; i++) {
            let windowButton = this.buttonsContainer.children[i];
            let currentButtonWidth = windowButton.clientWidth;
            if (i === 0)
                currentButtonWidth *= hoveredButtonWidthMultiplier;
            let widthPaddingAndMargin = (Utils.GetPropertyPX(windowButton, "--button-border-size") + Utils.GetPropertyPX(windowButton, "--button-margin-width")) * 2;
            let totalButtonWidth = currentButtonWidth + widthPaddingAndMargin;
            minimumHeaderWidth += totalButtonWidth;
        }
        minimumHeaderWidth += Utils.GetFromRootPX("--window-buttons-container-padding") * 2;
        minimumHeaderWidth += this.GetMinimumSummaryWidth() + contentDistFromRightEdge;
        return new Utils.Vec2(minimumHeaderWidth, windowHeaderHeight);
    }
    GetMinimumSummaryWidth() {
        if (this.layoutData === null)
            return 0;
        let minimumSummaryWidth = 0;
        for (let currentSegment of this.layoutData.summaryContent.segments) {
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
}
export let currentEditDialog = new VirtualWindow();
export function OpenEditDialog(shapeType) {
    let currentLayout = WindowLayout.windowsLayoutRoot.GetLayout(shapeType);
    if (currentLayout === null)
        return;
    currentEditDialog.Open(currentLayout);
    UpdateAbsolutePlaneElements();
}
export function UpdateAbsolutePlaneElements() {
    let planeSize = GetPlaneSize();
    for (let i = 0; i < absolutePlane.children.length; i++) {
        let currentElement = absolutePlane.children[i];
        let offsetIgnoreValue = Utils.GetProperty(currentElement, "--offset-ignore");
        let ignoreOffsetInElement = offsetIgnoreValue === "true";
        if (ignoreOffsetInElement)
            continue;
        let elementScale = Number(Utils.GetProperty(currentElement, "scale"));
        if (Number.isNaN(elementScale))
            elementScale = 1;
        let initialSizeScaled = Utils.GetVectorPropertyPX(currentElement, "--init-size").Times(elementScale);
        let elementOffset = planeSize.Minus(initialSizeScaled.x, initialSizeScaled.y).Divide(2);
        Utils.SetProperty(currentElement, "--offset-x", elementOffset.x.toString() + "px");
        Utils.SetProperty(currentElement, "--offset-y", elementOffset.y.toString() + "px");
    }
    currentEditDialog.HandleEvents();
}
function GetPlaneSize() {
    let planeSize = new Utils.Vec2(absolutePlane.clientWidth, absolutePlane.clientHeight);
    let headerHeight = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
    planeSize.y -= headerHeight;
    return planeSize;
}
