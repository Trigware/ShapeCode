import * as Utils from "@Utils"
import { ShapeType } from "@RenderCore/RendererSharedTypes.js";

import * as WindowLayout from "./VirtualWindowData.js"
import { WindowInteractManager } from "./WindowInteraction.js";
import { WindowGenerationManager } from "./WindowGenerator.js";

let headerSection: HTMLDivElement = document.getElementById("HeaderSection") as HTMLDivElement;
let absolutePlane: HTMLDivElement = document.getElementById("AbsolutePlane") as HTMLDivElement;

export const collapseButtonRotateBegin: number = 180, collapseButtonRotateEnd: number = 90;
export const contentDistFromRightEdge: number = 50;

export class VirtualWindow {
    public interactionManager: WindowInteractManager = new WindowInteractManager(this);
    public generationManager: WindowGenerationManager = new WindowGenerationManager(this);

    public layoutData: WindowLayout.EditDialog | null = null;
    public windowRoot: HTMLDivElement | null = null;
    public windowBody: HTMLDivElement | null = null;
}

export let currentEditDialog: VirtualWindow = new VirtualWindow();

export function OpenEditDialog(shapeType: ShapeType) {
    let currentLayout: WindowLayout.EditDialog | null = WindowLayout.windowsLayoutRoot.GetLayout(shapeType);
    if (currentLayout === null) return;

    currentEditDialog = new VirtualWindow();
    currentEditDialog.interactionManager = new WindowInteractManager(currentEditDialog);
    currentEditDialog.generationManager = new WindowGenerationManager(currentEditDialog);
    currentEditDialog.interactionManager.Open(currentLayout);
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

    if (currentEditDialog !== null) currentEditDialog.interactionManager.HandleEvents();
}

export function GetPlaneSize(): Utils.Vec2 {
    let planeSize: Utils.Vec2 = new Utils.Vec2(absolutePlane.clientWidth, absolutePlane.clientHeight);
    let headerHeight: number = headerSection.clientHeight + Utils.GetFromRootPX("--header-border-size");
    planeSize.y -= headerHeight;

    return planeSize;
}