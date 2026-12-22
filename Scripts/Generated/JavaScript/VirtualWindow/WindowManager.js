import * as Utils from "@Utils";
import * as WindowLayout from "./VirtualWindowData.js";
import { WindowInteractManager } from "./WindowInteraction.js";
import { WindowGenerationManager } from "./WindowGenerator.js";
let headerSection = document.getElementById("HeaderSection");
let absolutePlane = document.getElementById("AbsolutePlane");
export const collapseButtonRotateBegin = 180, collapseButtonRotateEnd = 90;
export const contentDistFromRightEdge = 50;
export class VirtualWindow {
    interactionManager = new WindowInteractManager(this);
    generationManager = new WindowGenerationManager(this);
    layoutData = null;
    windowRoot = null;
    windowBody = null;
}
export let currentEditDialog = new VirtualWindow();
export function OpenEditDialog(shapeType) {
    let currentLayout = WindowLayout.windowsLayoutRoot.GetLayout(shapeType);
    if (currentLayout === null)
        return;
    currentEditDialog = new VirtualWindow();
    currentEditDialog.interactionManager = new WindowInteractManager(currentEditDialog);
    currentEditDialog.generationManager = new WindowGenerationManager(currentEditDialog);
    currentEditDialog.interactionManager.Open(currentLayout);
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
    if (currentEditDialog !== null)
        currentEditDialog.interactionManager.HandleEvents();
}
export function GetPlaneSize() {
    let planeSize = new Utils.Vec2(absolutePlane.clientWidth, absolutePlane.clientHeight);
    let headerHeight = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
    planeSize.y -= headerHeight;
    return planeSize;
}
