import * as Utils from "@Utils";
import { GetPlaneSize, collapseButtonRotateBegin, collapseButtonRotateEnd, contentDistFromRightEdge } from "./WindowManager.js";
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
const windowIconPath = "Assets/Images/SaveFile.png";
const borderInteractSize = 5;
const windowSpawnSizeMultiplier = 0.5, maximumInitAspectRatio = 0.6;
const collapseButtonAnimationDurationMiliseconds = 300;
let headerSection = document.getElementById("HeaderSection");
let absolutePlane = document.getElementById("AbsolutePlane");
export class WindowInteractManager {
    owner = null;
    isOpen = false;
    isClosing = false;
    windowMinimumSize = Utils.Vec2.Zero();
    activeResizeSide = WindowResizeSide.None;
    isDraggingWindow = false;
    dragOffset = Utils.Vec2.Zero();
    mousePosAtResizeStart = Utils.Vec2.Zero();
    windowPosAtResizeStart = Utils.Vec2.Zero();
    windowSizeAtResizeStart = Utils.Vec2.Zero();
    windowHeader = null;
    titleSection = null;
    buttonsContainer = null;
    constructor(ownerRef) { this.owner = ownerRef; }
    Open(windowLayout) {
        if (this.owner === null)
            return;
        this.isOpen = true;
        this.owner.windowRoot = Utils.CreateDiv("VirtualWindow", absolutePlane);
        this.owner.layoutData = windowLayout;
        this.windowHeader = Utils.CreateDiv("WindowHeader", this.owner.windowRoot);
        this.titleSection = Utils.CreateDiv("WindowTitle", this.windowHeader);
        this.buttonsContainer = Utils.CreateDiv("WindowButtons", this.windowHeader);
        let windowIconElement = Utils.CreateElement("img", "", this.titleSection);
        windowIconElement.src = windowIconPath;
        windowIconElement.draggable = false;
        let windowTitleElement = Utils.CreateElement("span", "", this.titleSection);
        windowTitleElement.textContent = this.owner.layoutData.windowTitle;
        let windowExitButton = Utils.CreateDiv("WindowButtonExit", this.buttonsContainer);
        windowExitButton.addEventListener("click", () => { this.Close(); });
        let absolutePlaneSize = GetPlaneSize();
        let initialSize = absolutePlaneSize.Times(windowSpawnSizeMultiplier);
        let maximumInitWidth = initialSize.y * maximumInitAspectRatio;
        initialSize.x = Math.min(initialSize.x, maximumInitWidth);
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--size", initialSize);
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--init-size", initialSize);
        this.owner.generationManager.AddWindowBodyElements();
        this.windowMinimumSize = this.GetMinimumWindowSize();
    }
    Close() {
        if (this.owner === null || this.owner.windowRoot === null)
            return;
        this.isClosing = true;
        Utils.PlayAnimation(this.owner.windowRoot, "WindowShowAnimation", true, () => {
            if (this.owner === null || this.owner.windowRoot === null)
                return;
            this.owner.windowRoot.remove();
            this.isOpen = false;
            document.documentElement.style.cursor = "default";
            this.isClosing = false;
            for (let textField of this.owner.generationManager.textFields) {
                textField.Dispose();
            }
        });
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
    OnSectionDropdownClicked(sectionDropdown) {
        let isCurrentlyRotating = Utils.GetProperty(sectionDropdown, "--is-rotating") === "true";
        if (isCurrentlyRotating)
            return;
        let isDropdownCollapsed = Utils.GetProperty(sectionDropdown, "--is-collapsed") === "true";
        isDropdownCollapsed = !isDropdownCollapsed;
        let animationOptions = { duration: collapseButtonAnimationDurationMiliseconds, easing: "ease-in-out" };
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
    HandleDragging() {
        if (this.owner === null || this.owner.windowRoot === null || this.windowHeader === null)
            return;
        let isHoveringOverHeader = Utils.HoversOverElement(this.windowHeader), isHoveringOverAnyButton = this.IsHoveringOverAnyHeaderButton();
        let isDraggingAllowed = isHoveringOverHeader && !isHoveringOverAnyButton;
        let canResize = cursorModeMap.has(this.activeResizeSide);
        let hasStartedToDrag = Utils.inputManager.IsTapped(Utils.MouseButton.Left) && isDraggingAllowed && !canResize, hasStoppedToDrag = Utils.inputManager.IsReleased(Utils.MouseButton.Left) || canResize;
        if (hasStoppedToDrag)
            this.isDraggingWindow = false;
        if (hasStartedToDrag) {
            this.isDraggingWindow = true;
            this.dragOffset = this.MouseDiffFromOrigin();
        }
        if (!this.isDraggingWindow)
            return;
        let mousePos = Utils.inputManager.GetPosition();
        let headerHeight = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;
        let windowOffset = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--offset"), windowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size"), absolutePlaneSize = GetPlaneSize();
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
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--position", updatedWindowPos);
    }
    HandleResizing() {
        if (this.owner === null || this.owner.windowRoot === null)
            return;
        let mouseDiff = this.MouseDiffFromOrigin(), windowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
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
        let hasTappedMouse = Utils.inputManager.IsTapped(Utils.MouseButton.Left), hasReleasedMouse = Utils.inputManager.IsReleased(Utils.MouseButton.Left);
        let isCurrentResizingAllowed = cursorModeMap.has(currentResizeSide);
        let startedToResize = isCurrentResizingAllowed && hasTappedMouse;
        if (hasReleasedMouse)
            this.activeResizeSide = WindowResizeSide.None;
        if (startedToResize) {
            this.activeResizeSide = currentResizeSide;
            this.mousePosAtResizeStart = Utils.inputManager.GetPosition();
            this.windowPosAtResizeStart = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--position");
            this.windowSizeAtResizeStart = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        }
        let currentMouseMode = this.activeResizeSide;
        if (this.activeResizeSide === WindowResizeSide.None)
            currentMouseMode = currentResizeSide;
        let isMouseModeNonDefault = cursorModeMap.has(currentMouseMode) && !this.isDraggingWindow && !this.isClosing;
        document.documentElement.style.cursor = isMouseModeNonDefault ? cursorModeMap.get(currentMouseMode) : "default";
        let isActiveResizeAllowed = cursorModeMap.has(this.activeResizeSide);
        if (isActiveResizeAllowed)
            this.ResizeWindow();
    }
    MouseDiffFromOrigin() {
        if (this.owner === null || this.owner.windowRoot === null)
            return Utils.Vec2.Zero();
        let mousePos = Utils.inputManager.GetPosition();
        let headerHeight = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;
        let windowPos = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--position"), windowOffset = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--offset"), absolutePlaneWinPos = windowPos.Plus(windowOffset.x, windowOffset.y);
        return mousePos.Minus(absolutePlaneWinPos.x, absolutePlaneWinPos.y);
    }
    ResizeWindow() {
        if (this.owner === null || this.owner.windowRoot === null || this.titleSection === null || this.buttonsContainer === null)
            return;
        let windowPos = this.windowPosAtResizeStart.Copy(), windowSize = this.windowSizeAtResizeStart.Copy();
        let previousWindowSize = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        for (let currentResizeDir of orthogonalResizeSideArr) {
            let isResizingTowardDir = (this.activeResizeSide & currentResizeDir) !== 0;
            if (!isResizingTowardDir)
                continue;
            this.ResizeWindowInDir(currentResizeDir, windowPos, windowSize);
        }
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--size", windowSize);
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--position", windowPos);
        let hasWindowSizeChanged = previousWindowSize.NotEquals(windowSize);
        if (hasWindowSizeChanged)
            this.owner.generationManager.UpdateAllSectionSizes();
    }
    ResizeWindowInDir(direction, windowPos, windowSize) {
        if (this.owner === null || this.owner.windowRoot === null)
            return;
        let currentMousePos = Utils.inputManager.GetPosition(), mouseDiffFromResizeStart = currentMousePos.Minus(this.mousePosAtResizeStart.x, this.mousePosAtResizeStart.y), absolutePlaneSize = GetPlaneSize();
        let isAffectingWidth = direction === WindowResizeSide.Left || direction === WindowResizeSide.Right, willAffectPos = direction === WindowResizeSide.Left || direction === WindowResizeSide.Top;
        let affectedAxisIndex = isAffectingWidth ? 0 : 1;
        let diffFromStartValue = mouseDiffFromResizeStart.GetAxis(affectedAxisIndex);
        let windowSizeAffectedValue = windowSize.GetAxis(affectedAxisIndex);
        let changedSizeValue = diffFromStartValue;
        if (willAffectPos)
            changedSizeValue = -changedSizeValue;
        let updatedWindowSizeValue = windowSizeAffectedValue + changedSizeValue;
        let affectedMinSizeValue = this.windowMinimumSize.GetAxis(affectedAxisIndex);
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
        let windowTotalOffset = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--offset"), windowTopLeftPos = windowPos.Plus(windowTotalOffset.x, windowTotalOffset.y), windowBottomRightPos = windowTopLeftPos.Plus(windowSize.x, windowSize.y);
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
        if (this.owner === null || this.titleSection === null || this.buttonsContainer === null)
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
        let branchToTitleMargin = Utils.GetFromRootPX("--branch-to-title-margin");
        minimumHeaderWidth += Utils.GetFromRootPX("--window-buttons-container-padding") * 2;
        minimumHeaderWidth += this.owner.generationManager.GetMinimumSummaryWidth() + contentDistFromRightEdge;
        minimumHeaderWidth += branchToTitleMargin;
        return new Utils.Vec2(minimumHeaderWidth, windowHeaderHeight);
    }
}
