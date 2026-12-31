import * as Utils from "@Utils"

import * as WindowLayout from "./VirtualWindowData.js"
import type { VirtualWindow } from "./WindowManager.js"
import { GetPlaneSize, collapseButtonRotateBegin, collapseButtonRotateEnd, contentDistFromRightEdge } from "./WindowManager.js"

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

const windowIconPath: string = "Assets/Images/SaveFile.png";
const borderInteractSize: number = 5;
const windowSpawnSizeMultiplier: number = 0.5, maximumInitAspectRatio: number = 0.6;

const collapseButtonAnimationDurationMiliseconds: number = 300;

let headerSection: HTMLDivElement = document.getElementById("HeaderSection") as HTMLDivElement;
let absolutePlane: HTMLDivElement = document.getElementById("AbsolutePlane") as HTMLDivElement;

export class WindowInteractManager {
    private owner: VirtualWindow | null = null;

    public isOpen: boolean = false;
    private isClosing: boolean = false;
    
    private windowMinimumSize: Utils.Vec2 = Utils.Vec2.Zero();
    private activeResizeSide: WindowResizeSide = WindowResizeSide.None;
    private isDraggingWindow: boolean = false;
    private dragOffset: Utils.Vec2 = Utils.Vec2.Zero();
    private mousePosAtResizeStart: Utils.Vec2 = Utils.Vec2.Zero();
    private windowPosAtResizeStart: Utils.Vec2 = Utils.Vec2.Zero();
    private windowSizeAtResizeStart: Utils.Vec2 = Utils.Vec2.Zero();

    private windowHeader: HTMLDivElement | null = null;
    private titleSection: HTMLDivElement | null = null;
    private buttonsContainer: HTMLDivElement | null = null;

    public constructor(ownerRef: VirtualWindow | null) { this.owner = ownerRef; }

    public Open(windowLayout: WindowLayout.EditDialog) {
        if (this.owner === null) return;

        this.isOpen = true;
        this.owner.windowRoot = Utils.CreateDiv("VirtualWindow", absolutePlane);
        this.owner.layoutData = windowLayout;

        this.windowHeader = Utils.CreateDiv("WindowHeader", this.owner.windowRoot);
        this.titleSection = Utils.CreateDiv("WindowTitle", this.windowHeader);
        this.buttonsContainer = Utils.CreateDiv("WindowButtons", this.windowHeader);
        
        let windowIconElement: HTMLImageElement = Utils.CreateElement("img", "", this.titleSection) as HTMLImageElement;
        windowIconElement.src = windowIconPath;
        windowIconElement.draggable = false;
        let windowTitleElement: HTMLSpanElement = Utils.CreateElement("span", "", this.titleSection);
        windowTitleElement.textContent = this.owner.layoutData.windowTitle;

        let windowExitButton: HTMLDivElement = Utils.CreateDiv("WindowButtonExit", this.buttonsContainer);
        windowExitButton.addEventListener("click", () => { this.Close(); });

        let absolutePlaneSize: Utils.Vec2 = GetPlaneSize();
        let initialSize: Utils.Vec2 = absolutePlaneSize.Times(windowSpawnSizeMultiplier);
        let maximumInitWidth: number = initialSize.y * maximumInitAspectRatio;
        initialSize.x = Math.min(initialSize.x, maximumInitWidth);

        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--size", initialSize);
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--init-size", initialSize);
        this.owner.generationManager.AddWindowBodyElements();
        this.windowMinimumSize = this.GetMinimumWindowSize();
    }

    public Close() {
        if (this.owner === null || this.owner.windowRoot === null) return;

        this.isClosing = true;
        Utils.PlayAnimation(this.owner.windowRoot, "WindowShowAnimation", true, () => {
            if (this.owner === null || this.owner.windowRoot === null) return;

            this.owner.windowRoot.remove();
            this.isOpen = false;
            document.documentElement.style.cursor = "default";
            this.isClosing = false;

            for (let textField of this.owner.generationManager.textFields) {
                textField.Dispose();
            }
        });
    }

    private IsHoveringOverAnyHeaderButton(): boolean {
        if (this.buttonsContainer === null) return false;

        for (let currentButton of this.buttonsContainer.children) {
            let hoversOverCurrentButton: boolean = Utils.HoversOverElement(currentButton);
            if (hoversOverCurrentButton) return true;
        }

        return false;
    }

    public OnSectionDropdownClicked(sectionDropdown: HTMLElement) {
        let isCurrentlyRotating: boolean = Utils.GetProperty(sectionDropdown, "--is-rotating") === "true";
        if (isCurrentlyRotating) return;

        let isDropdownCollapsed: boolean = Utils.GetProperty(sectionDropdown, "--is-collapsed") === "true";
        isDropdownCollapsed = !isDropdownCollapsed;

        let animationOptions: KeyframeAnimationOptions = { duration: collapseButtonAnimationDurationMiliseconds, easing: "ease-in-out"};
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

    private HandleDragging() {
        if (this.owner === null || this.owner.windowRoot === null || this.windowHeader === null) return;

        let isHoveringOverHeader: boolean = Utils.HoversOverElement(this.windowHeader), isHoveringOverAnyButton: boolean = this.IsHoveringOverAnyHeaderButton();
        let isDraggingAllowed: boolean = isHoveringOverHeader && !isHoveringOverAnyButton;
        let canResize: boolean = cursorModeMap.has(this.activeResizeSide);

        let hasStartedToDrag: boolean = Utils.inputManager.IsTapped(Utils.MouseButton.Left) && isDraggingAllowed && !canResize,
            hasStoppedToDrag: boolean = Utils.inputManager.IsReleased(Utils.MouseButton.Left) || canResize;
        if (hasStoppedToDrag) this.isDraggingWindow = false;

        if (hasStartedToDrag) { this.isDraggingWindow = true; this.dragOffset = this.MouseDiffFromOrigin(); }
        if (!this.isDraggingWindow) return;
        
        let mousePos: Utils.Vec2 = Utils.inputManager.GetPosition();
        let headerHeight: number = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;

        let windowOffset: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--offset"),
            windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size"),
            absolutePlaneSize: Utils.Vec2 = GetPlaneSize();

        let actualWindowOriginPos: Utils.Vec2 = mousePos.Minus(this.dragOffset.x, this.dragOffset.y),
            windowBottomRightPos: Utils.Vec2 = actualWindowOriginPos.Plus(windowSize.x, windowSize.y);
        let updatedWindowPos: Utils.Vec2 = actualWindowOriginPos.Minus(windowOffset.x, windowOffset.y);
        let distFromBottomRightBounds: Utils.Vec2 = absolutePlaneSize.Minus(windowBottomRightPos.x, windowBottomRightPos.y);

        if (actualWindowOriginPos.x < 0) updatedWindowPos.x -= actualWindowOriginPos.x;
        if (actualWindowOriginPos.y < 0) updatedWindowPos.y -= actualWindowOriginPos.y;
        if (windowBottomRightPos.x > absolutePlaneSize.x) updatedWindowPos.x += distFromBottomRightBounds.x;
        if (windowBottomRightPos.y > absolutePlaneSize.y) updatedWindowPos.y += distFromBottomRightBounds.y;

        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--position", updatedWindowPos);
    }

    private HandleResizing() {
        if (this.owner === null || this.owner.windowRoot === null) return;
        
        let mouseDiff: Utils.Vec2 = this.MouseDiffFromOrigin(), windowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        let vecDistFromTopLeft: Utils.Vec2 = mouseDiff.Abs(), vecDistFromBottomRight: Utils.Vec2 = windowSize.Minus(mouseDiff.x, mouseDiff.y).Abs();

        let currentResizeSide: WindowResizeSide = WindowResizeSide.None;
        if (vecDistFromTopLeft.x <= borderInteractSize) currentResizeSide |= WindowResizeSide.Left;
        if (vecDistFromTopLeft.y <= borderInteractSize) currentResizeSide |= WindowResizeSide.Top;
        if (vecDistFromBottomRight.x <= borderInteractSize) currentResizeSide |= WindowResizeSide.Right;
        if (vecDistFromBottomRight.y <= borderInteractSize) currentResizeSide |= WindowResizeSide.Bottom;

        let hasTappedMouse: boolean = Utils.inputManager.IsTapped(Utils.MouseButton.Left), hasReleasedMouse: boolean = Utils.inputManager.IsReleased(Utils.MouseButton.Left);
        let isCurrentResizingAllowed: boolean = cursorModeMap.has(currentResizeSide);
        let startedToResize: boolean = isCurrentResizingAllowed && hasTappedMouse;

        if (hasReleasedMouse) this.activeResizeSide = WindowResizeSide.None;
        if (startedToResize) {
            this.activeResizeSide = currentResizeSide;
            this.mousePosAtResizeStart = Utils.inputManager.GetPosition();
            this.windowPosAtResizeStart = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--position");
            this.windowSizeAtResizeStart = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");
        }

        let currentMouseMode: WindowResizeSide = this.activeResizeSide;
        if (this.activeResizeSide === WindowResizeSide.None) currentMouseMode = currentResizeSide;
        let isMouseModeNonDefault: boolean = cursorModeMap.has(currentMouseMode) && !this.isDraggingWindow && !this.isClosing;
        document.documentElement.style.cursor = isMouseModeNonDefault ? cursorModeMap.get(currentMouseMode)! : "default";

        let isActiveResizeAllowed: boolean = cursorModeMap.has(this.activeResizeSide);
        if (isActiveResizeAllowed) this.ResizeWindow();
    }

    private MouseDiffFromOrigin(): Utils.Vec2 {
        if (this.owner === null || this.owner.windowRoot === null) return Utils.Vec2.Zero();

        let mousePos: Utils.Vec2 = Utils.inputManager.GetPosition();
        let headerHeight: number = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
        mousePos.y -= headerHeight;

        let windowPos: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--position"),
            windowOffset: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--offset"),
            absolutePlaneWinPos: Utils.Vec2 = windowPos.Plus(windowOffset.x, windowOffset.y);
        
        return mousePos.Minus(absolutePlaneWinPos.x, absolutePlaneWinPos.y);
    }

    private ResizeWindow() {
        if (this.owner === null || this.owner.windowRoot === null || this.titleSection === null || this.buttonsContainer === null) return;

        let windowPos: Utils.Vec2 = this.windowPosAtResizeStart.Copy(), windowSize: Utils.Vec2 = this.windowSizeAtResizeStart.Copy();
        let previousWindowSize: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--size");

        for (let currentResizeDir of orthogonalResizeSideArr) {
            let isResizingTowardDir: boolean = (this.activeResizeSide & currentResizeDir) !== 0;
            if (!isResizingTowardDir) continue;
            this.ResizeWindowInDir(currentResizeDir, windowPos, windowSize);
        }

        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--size", windowSize);
        Utils.SetVectorPropertyPX(this.owner.windowRoot, "--position", windowPos);
        let hasWindowSizeChanged: boolean = previousWindowSize.NotEquals(windowSize);
        if (hasWindowSizeChanged) this.owner.generationManager.UpdateAllSectionSizes();
    }

    private ResizeWindowInDir(direction: WindowResizeSide, windowPos: Utils.Vec2, windowSize: Utils.Vec2) {
        if (this.owner === null || this.owner.windowRoot === null) return;

        let currentMousePos: Utils.Vec2 = Utils.inputManager.GetPosition(),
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

        let affectedMinSizeValue: number = this.windowMinimumSize.GetAxis(affectedAxisIndex);
        let diffFromMinSizeValue: number = updatedWindowSizeValue - affectedMinSizeValue;
        updatedWindowSizeValue = Math.max(updatedWindowSizeValue, affectedMinSizeValue);
        windowSize.SetAxis(affectedAxisIndex, updatedWindowSizeValue);            

        let changedPosValue: number = diffFromStartValue;
        if (diffFromMinSizeValue < 0) changedPosValue += diffFromMinSizeValue;
        if (!willAffectPos) changedPosValue = 0;
        let windowPosAffectedValue: number = windowPos.GetAxis(affectedAxisIndex), updatedPosValue: number = windowPosAffectedValue + changedPosValue;
        windowPos.SetAxis(affectedAxisIndex, updatedPosValue);

        let windowTotalOffset: Utils.Vec2 = Utils.GetVectorPropertyPX(this.owner.windowRoot, "--offset"),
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
        if (this.owner === null || this.titleSection === null || this.buttonsContainer === null) return Utils.Vec2.Zero();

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

        let branchToTitleMargin: number = Utils.GetFromRootPX("--branch-to-title-margin");
        minimumHeaderWidth += Utils.GetFromRootPX("--window-buttons-container-padding") * 2;
        minimumHeaderWidth += this.owner.generationManager.GetMinimumSummaryWidth() + contentDistFromRightEdge;
        minimumHeaderWidth += branchToTitleMargin;
        return new Utils.Vec2(minimumHeaderWidth, windowHeaderHeight);
    }
}