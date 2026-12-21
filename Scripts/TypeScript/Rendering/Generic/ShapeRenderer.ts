import * as Utils from "@Utils"
import { OpenEditDialog } from "@Windows/WindowManager.js"
import { ShapeType, ShapeContent, TextType, TextSegment } from "./RendererSharedTypes.js"

export let currentPlane: HTMLDivElement;

let measuringCanvas: HTMLCanvasElement = document.createElement("canvas");
let measuringContext: CanvasRenderingContext2D = measuringCanvas.getContext("2d")!;
let bodyElement: HTMLBodyElement = document.getElementById("DocumentBody") as HTMLBodyElement;
let headerSection: HTMLDivElement = document.getElementById("HeaderSection") as HTMLDivElement;

export function SetPlane(plane: HTMLDivElement) { currentPlane = plane; }

export enum ShapeDisplayType { Unknown = -1, Parallelogram, Diamond, Hexagon, Elipse, Rectangle, Octagon, Comment, Circle }
enum ShapeColorType { Unknown = -1, Purple, Blue, Green, Yellow, Red, Orange, LightPurple, LightRed, LightGray }

export class ShapeColorInfo {
    public shapeColor: string = ""; public shadowColor: string = ""; public mergePointColor: string = "";
    public fontColor: string = ""; public outlineColor: string = "";

    public constructor(colorOfShape: string, colorOfShadow: string = "#000000", colorOfMergePoint: string = "#000000",
        colorOfFont: string = "#000000", colorOfOutline: string = "#000000"
    ) {
        this.shapeColor = colorOfShape; this.shadowColor = colorOfShadow; this.mergePointColor = colorOfMergePoint;
        this.fontColor = colorOfFont; this.outlineColor = colorOfOutline;
    }

    public static Default(): ShapeColorInfo {
        return new ShapeColorInfo("#000000", "#000000");
    }
}

export class ShapeDisplayInfo {
    public displayType: ShapeDisplayType = ShapeDisplayType.Unknown;
    public colorType: ShapeColorType = ShapeColorType.Unknown;
    public constructor(type: ShapeDisplayType, displayColorType: ShapeColorType) {
        this.displayType = type; this.colorType = displayColorType;
    }
}

const shapeColorsArr: Map<ShapeColorType, ShapeColorInfo> = new Map([
    [ShapeColorType.Purple, new ShapeColorInfo("#906eb8", "#5b4278")],
    [ShapeColorType.LightPurple, new ShapeColorInfo("#b794e0", "#6e5c82")],
    [ShapeColorType.Blue, new ShapeColorInfo("#62a2de", "#376fa3")],
    [ShapeColorType.Green, new ShapeColorInfo("#4fc26a", "#2f8a5b")],
    [ShapeColorType.Yellow, new ShapeColorInfo("#edd040", "#a08d30")],
    [ShapeColorType.Red, new ShapeColorInfo("#d13434", "#7d1e1e", "#992323")],
    [ShapeColorType.Orange, new ShapeColorInfo("#d67345", "#944c29", "#ba592d")],
    [ShapeColorType.LightRed, new ShapeColorInfo("#ed5c5c", "#c24444")],
    [ShapeColorType.LightGray, new ShapeColorInfo("#cccccc", "", "", "", "#666666")]
]);

export const incompleteShapeColors: ShapeColorInfo = new ShapeColorInfo("#858585", "#404040", "#707070"),
    selectedShapeColors: ShapeColorInfo = new ShapeColorInfo("#2643ab", "#10215e", "#283b7a", "#eeeeee", "#2643ab");

export const shapeDisplayArr: Map<ShapeType, ShapeDisplayInfo> = new Map([
    [ShapeType.FunctionSignature, new ShapeDisplayInfo(ShapeDisplayType.Elipse, ShapeColorType.Purple)],
    [ShapeType.FunctionEnd, new ShapeDisplayInfo(ShapeDisplayType.Elipse, ShapeColorType.Purple)],
    [ShapeType.Call, new ShapeDisplayInfo(ShapeDisplayType.Rectangle, ShapeColorType.LightPurple)],
    [ShapeType.VariableDeclaration, new ShapeDisplayInfo(ShapeDisplayType.Rectangle, ShapeColorType.Yellow)],
    [ShapeType.Assignment, new ShapeDisplayInfo(ShapeDisplayType.Rectangle, ShapeColorType.Yellow)],
    [ShapeType.Input, new ShapeDisplayInfo(ShapeDisplayType.Parallelogram, ShapeColorType.Blue)],
    [ShapeType.Output, new ShapeDisplayInfo(ShapeDisplayType.Parallelogram, ShapeColorType.Green)],
    [ShapeType.Conditional, new ShapeDisplayInfo(ShapeDisplayType.Diamond, ShapeColorType.Red)],
    [ShapeType.While, new ShapeDisplayInfo(ShapeDisplayType.Hexagon, ShapeColorType.Orange)],
    [ShapeType.For, new ShapeDisplayInfo(ShapeDisplayType.Hexagon, ShapeColorType.Orange)],
    [ShapeType.Do, new ShapeDisplayInfo(ShapeDisplayType.Hexagon, ShapeColorType.Orange)],
    [ShapeType.Breakpoint, new ShapeDisplayInfo(ShapeDisplayType.Octagon, ShapeColorType.LightRed)],
    [ShapeType.Comment, new ShapeDisplayInfo(ShapeDisplayType.Comment, ShapeColorType.LightGray)]
]);

const displayTypeToClassMap: Map<ShapeDisplayType, string> = new Map([
    [ShapeDisplayType.Parallelogram, "ParallelogramShape"], [ShapeDisplayType.Diamond, "DiamondShape"],
    [ShapeDisplayType.Hexagon, "HexagonShape"], [ShapeDisplayType.Elipse, "ElipticShape"],
    [ShapeDisplayType.Rectangle, "RectangleShape"], [ShapeDisplayType.Octagon, "OctagonShape"],
    [ShapeDisplayType.Comment, "CommentShape"]
]);

export let displayTypeOffsetsMap: Map<ShapeDisplayType, Utils.Vec2> = new Map();

export function SetShapePosition(currentShape: HTMLDivElement, shapePosition: Utils.Vec2) {
    Utils.SetProperty(currentShape, "--shape-x", shapePosition.x.toString() + "px");
    Utils.SetProperty(currentShape, "--shape-y", shapePosition.y.toString() + "px");
}

export function GetColorInfo(shapeType: ShapeType): ShapeColorInfo {
    let shapeDisplayInfo: ShapeDisplayInfo | undefined = shapeDisplayArr.get(shapeType);
    if (shapeDisplayInfo === undefined) return ShapeColorInfo.Default();
    let shapeColorInfo: ShapeColorInfo | undefined = shapeColorsArr.get(shapeDisplayInfo.colorType);
    if (shapeColorInfo === undefined) return ShapeColorInfo.Default();

    return shapeColorInfo;
}

export function SetShadowOffsets() {
    for (let currentDisplayType of displayTypeToClassMap.keys()) {
        let currentShapeClass: string = displayTypeToClassMap.get(currentDisplayType)!;

        let divWithCurrentClass: HTMLDivElement = document.createElement("div");
        divWithCurrentClass.classList.add("ShapeShadow", currentShapeClass);
        document.body.appendChild(divWithCurrentClass);

        let currentOffset: Utils.Vec2 = new Utils.Vec2(
            Utils.GetPropertyPX(divWithCurrentClass, "--additional-offset-x"),
            Utils.GetPropertyPX(divWithCurrentClass, "--additional-offset-y")
        );

        displayTypeOffsetsMap.set(currentDisplayType, currentOffset);
        divWithCurrentClass.remove();
    }
}

function ConstructShape(shapeType: ShapeType, position: Utils.Vec2, shapeContent: ShapeContent, offsetShape: boolean, isShadow: boolean, shapeParent: HTMLDivElement): HTMLDivElement {
    let shapeDisplayInfo: ShapeDisplayInfo = shapeDisplayArr.get(shapeType)!;
    let shapeColorInfo: ShapeColorInfo = shapeColorsArr.get(shapeDisplayInfo.colorType)!;
    if (shapeContent.isIncomplete) shapeColorInfo = incompleteShapeColors;

    let shapeClass: string = displayTypeToClassMap.get(shapeDisplayInfo.displayType)!;
    let constructedShape: HTMLDivElement = Utils.CreateElement("div", shapeClass, shapeParent) as HTMLDivElement;
    let usedShapeColor: string = isShadow ? shapeColorInfo.shadowColor : shapeColorInfo.shapeColor;

    constructedShape.style.backgroundColor = usedShapeColor;
    let usedFontColor: string = isShadow ? shapeColorInfo.shadowColor : shapeColorInfo.fontColor;
    constructedShape.style.color = usedFontColor;
    if (isShadow) constructedShape.classList.add("ShapeShadow");
    shapeContent.SetContent(constructedShape);

    let offsetPosition: Utils.Vec2 = Utils.Vec2.Zero();
    UpdateShapeProperties(constructedShape);

    let shapeHeight: number = Utils.GetNumericPixels(Utils.GetProperty(constructedShape, "height"));
    if (offsetShape) offsetPosition.y = shapeHeight / 2;
    position = position.Plus(offsetPosition.x, offsetPosition.y);
    let isShapePlaneParent: boolean = shapeParent === currentPlane;
    if (isShapePlaneParent) SetShapePosition(constructedShape, position);

    return constructedShape;
}

export function UpdateShapeProperties(currentShape: HTMLDivElement) {
    let headerHeight: number = headerSection.clientHeight + Utils.GetPropertyPX(headerSection, "border-bottom-width");
    let planeSize: Utils.Vec2 = new Utils.Vec2(currentPlane.clientWidth, currentPlane.clientHeight - headerHeight);
    let shapeWidth: number = currentShape.clientWidth, shapeHeight: number = currentShape.clientHeight;
    let shapeOffset: Utils.Vec2 = planeSize.Divide(2).Minus(shapeWidth / 2, shapeHeight / 2);
    
    let isPlaneAncestor: boolean = Utils.HasElementAncestor(currentShape, currentPlane);
    if (isPlaneAncestor) Utils.SetVectorPropertyPX(currentShape, "--offset", shapeOffset);

    let defaultWidth: number = Utils.GetNumericPixels(Utils.GetProperty(currentShape, "--default-shape-width"));
    let widthSizeIncrease: number = shapeWidth / defaultWidth;
    Utils.SetProperty(currentShape, "--width-size-increase", widthSizeIncrease.toString());
}

export function AddShape(shapeType: ShapeType, position: Utils.Vec2, shapeContent: ShapeContent,
    offsetShape: boolean = true, renderShadow: boolean = true, shapeParent: HTMLDivElement = currentPlane
): RenderedShape {
    let renderedShape: RenderedShape = new RenderedShape(shapeContent, shapeType);
    renderedShape.mainShape = ConstructShape(shapeType, position, shapeContent, offsetShape, false, shapeParent);
    if (renderShadow) {
        renderedShape.shadowShape = ConstructShape(shapeType, position, shapeContent, offsetShape, true, shapeParent);
    }

    let shapeHeight: number = Utils.GetPropertyPX(renderedShape.mainShape, "height");
    renderedShape.renderPosition = position.Copy();
    if (offsetShape) renderedShape.renderPosition.y += shapeHeight / 2;
    
    return renderedShape;
}

export function ClearPlane() { currentPlane.replaceChildren(); }

export enum HAlign { Left = -1, Center, Right }
export enum VAlign { Up = -1, Center, Down }

export class LabelRenderInfo {
    public originalPosition: Utils.Vec2 = Utils.Vec2.Zero();
    public contents: string = "";
    public horizontalAlignment: HAlign = HAlign.Center; public verticalOffset: number = VAlign.Up;
    public containerHeight: number = 0;

    public constructor(pos: Utils.Vec2, text: string, horizontalAlign: HAlign = HAlign.Center, verticalOffset: number = VAlign.Up) {
        this.originalPosition = pos; this.contents = text;
        this.horizontalAlignment = horizontalAlign; this.verticalOffset = verticalOffset;
    }

    public CreateLabel(): HTMLDivElement {
        return ConstructLabel(
            this.originalPosition, this.contents,
            this.horizontalAlignment, this.verticalOffset,
            this.containerHeight
        );
    }
}

export function ConstructLabel(originalPosition: Utils.Vec2, labelContents: string,
    horizontalAlignment: HAlign = HAlign.Center, verticalOffset: number = VAlign.Up,
    containerHeight: number = 0
) {
    let constructedLabel: HTMLDivElement = Utils.CreateElement("div", "LabelObject", currentPlane) as HTMLDivElement;
    let labelContent: ShapeContent = new ShapeContent(labelContents, TextType.Bolded);
    labelContent.SetContent(constructedLabel);

    let labelSize: Utils.Vec2 = new Utils.Vec2(
        Utils.GetPropertyPX(constructedLabel, "width"), Utils.GetPropertyPX(constructedLabel, "height")
    );
    let verticalOffsetSpace: number = Math.max(containerHeight - labelSize.y, 0);

    let offsetX: number = horizontalAlignment;
    let labelOffset: Utils.Vec2 = new Utils.Vec2(labelSize.x * offsetX / 2, verticalOffsetSpace / 2);

    labelOffset.y += labelSize.y / 2 * verticalOffset;
    let renderPosition: Utils.Vec2 = originalPosition.Plus(labelOffset.x, labelOffset.y);
    SetShapePosition(constructedLabel, renderPosition);

    return constructedLabel;
}

const maxDurationBetweenClicksForEditDialog: number = 0.25, milisecondsInSecond = 1000;

export let selectedShapes: Set<RenderedShape> = new Set();

export enum SelectionType { Reversed, Select, Unselect }
enum ShapeSection { Unknown = -1, Main, Shadow, MergePoint }

let mainShapeSectionArr: ShapeSection[] = [ShapeSection.Main, ShapeSection.Shadow, ShapeSection.MergePoint];

type OptionalDiv = HTMLDivElement | null;

export class RenderedShape {
    public mainShape: OptionalDiv = null;
    public shadowShape: OptionalDiv = null;
    public mergePoint: OptionalDiv = null;
    public renderPosition: Utils.Vec2 = Utils.Vec2.Zero();
    public shapeContent: ShapeContent = new ShapeContent();
    
    private shapeType: ShapeType = ShapeType.Unknown;
    private cachedSize: Utils.Vec2 = Utils.Vec2.Zero();
    private isSizeCached: boolean = false;
    private isSelected: boolean = false;
    private lastClickTime: number | null = null;

    public constructor(content: ShapeContent = new ShapeContent(), type: ShapeType = ShapeType.Unknown) {
        this.shapeContent = content; this.shapeType = type;
    }

    public GetShapeType(): ShapeType { return this.shapeType; }

    public SetProperty(propertyName: string, propertyValue: string) {
        if (this.mainShape !== null) Utils.SetProperty(this.mainShape, propertyName, propertyValue);
        if (this.shadowShape !== null) Utils.SetProperty(this.shadowShape, propertyName, propertyValue);
    }

    public GetSize(content: ShapeContent | null = null, type: ShapeType | null = null): Utils.Vec2 {
        if (type === ShapeType.Unknown) return Utils.Vec2.Zero();
        let paramsTypedExplicly: boolean = content !== null || type !== null;
        let sizeParamsChanged: boolean = paramsTypedExplicly && (this.shapeContent.Equals(content) || this.shapeType === type);
        let willUseCache: boolean = !sizeParamsChanged && this.isSizeCached;
        if (willUseCache) return this.cachedSize;

        if (content !== null) this.shapeContent = content;
        if (type !== null) this.shapeType = type;

        let isConditional: boolean = this.shapeType === ShapeType.Conditional,
            isCommentShape: boolean = this.shapeType === ShapeType.Comment;
        let textSize: Utils.Vec2 = MeasureTextSize(this.shapeContent);
        let defaultShapeWidth: number = Utils.GetNumericPixels(Utils.GetProperty(document.documentElement, "--default-shape-width"));
        let defaultAspectRatio: number = Number(Utils.GetProperty(document.documentElement, "--shape-aspect-ratio"));

        let paddingPropertyName: string = isConditional ? "--diamond-horizonal-padding" : "--shape-horizontal-padding";
        let horizontalPadding: number = Utils.GetNumericPixels(Utils.GetProperty(document.documentElement, paddingPropertyName));
        let shapeWidth: number = Math.max(textSize.x, defaultShapeWidth);
        shapeWidth += horizontalPadding * 2;

        if (isCommentShape) {
            let commentBorderSize: number = Utils.GetFromRootPX("--comment-border-size");
            shapeWidth += commentBorderSize * 2;
        }

        let widthSizeIncrease: number = shapeWidth / defaultShapeWidth;
        let actualAspectRatio: number = isConditional ? defaultAspectRatio / widthSizeIncrease : defaultAspectRatio;
        let shapeHeight: number = defaultShapeWidth / actualAspectRatio;

        let shapeSize: Utils.Vec2 = new Utils.Vec2(shapeWidth, shapeHeight);
        this.isSizeCached = true;
        this.cachedSize = shapeSize;
        return shapeSize;
    }

    public OnClick(selectionType: SelectionType = SelectionType.Reversed) {
        this.isSelected = !this.isSelected;
        let isReversingSelection: boolean = selectionType === SelectionType.Reversed;
        if (!isReversingSelection) this.isSelected = selectionType === SelectionType.Select;

        let currentClickTime: number = performance.now();
        let secondsBetweenLastClick: number = this.lastClickTime === null ? Infinity : (currentClickTime - this.lastClickTime) / milisecondsInSecond;
        let attemptOpeningEditDialog: boolean = secondsBetweenLastClick <= maxDurationBetweenClicksForEditDialog;
        if (attemptOpeningEditDialog) OpenEditDialog(this.shapeType);

        let currentColorInfo: ShapeColorInfo = selectedShapeColors;
        if (!this.isSelected) {
            let clickedShapeDisplayInfo: ShapeDisplayInfo = shapeDisplayArr.get(this.shapeType)!;
            currentColorInfo = shapeColorsArr.get(clickedShapeDisplayInfo.colorType)!;
            if (this.shapeContent.isIncomplete) currentColorInfo = incompleteShapeColors;
            selectedShapes.delete(this);
        } else selectedShapes.add(this);

        for (let currentSectionType of mainShapeSectionArr) {
            this.SetShapeColors(currentColorInfo, currentSectionType);
        }
        this.lastClickTime = currentClickTime;
        if (!this.isSelected) this.lastClickTime = null;
    }

    private SetShapeColors(colorInfo: ShapeColorInfo, currentSectionType: ShapeSection) {
        const shapeSectionToDivMap: Map<ShapeSection, OptionalDiv> = new Map([
            [ShapeSection.Main, this.mainShape], [ShapeSection.Shadow, this.shadowShape], [ShapeSection.MergePoint, this.mergePoint]
        ]), shapeSectionToColorMap: Map<ShapeSection, string> = new Map([
            [ShapeSection.Main, colorInfo.shapeColor], [ShapeSection.Shadow, colorInfo.shadowColor],
            [ShapeSection.MergePoint, colorInfo.mergePointColor]
        ]);

        let currentShape: OptionalDiv = shapeSectionToDivMap.get(currentSectionType)!;
        if (currentShape === null) return;

        let currentColor: string = shapeSectionToColorMap.get(currentSectionType)!;
        currentShape.style.backgroundColor = currentColor;
        let usedFontColor: string = currentSectionType === ShapeSection.Main ? colorInfo.fontColor : currentColor;
        currentShape.style.color = usedFontColor;
        if (this.shapeType !== ShapeType.Comment) return;

        Utils.SetProperty(currentShape, "--comment-decoration-color", colorInfo.outlineColor);
    }

    public Delete() {
        if (this.mainShape !== null) this.mainShape.remove();
        if (this.shadowShape !== null) this.shadowShape.remove();
        this.mainShape = null; this.shadowShape = null;
    }
}

export function MeasureTextSize(shapeContent: ShapeContent, fontSize: string | null = null, fontFamily: string | null = null): Utils.Vec2 {
    let shapeSize: Utils.Vec2 = Utils.Vec2.Zero();

    for (let currentSegment of shapeContent.segments) {
        let fontValue: string = GetFontValue(currentSegment, fontSize, fontFamily);
        measuringContext.font = fontValue;
        let segmentMeasurement: TextMetrics = measuringContext.measureText(currentSegment.segmentContent);

        shapeSize.x += segmentMeasurement.width;
        let segmentHeight: number = segmentMeasurement.actualBoundingBoxAscent + segmentMeasurement.actualBoundingBoxDescent;
        shapeSize.y = Math.max(shapeSize.y, segmentHeight);
    }

    return shapeSize;
}

const textStylingMap: Map<TextType, string> = new Map([
    [TextType.Bolded, "bold"], [TextType.Italic, "italic"]
]);

function GetFontValue(currentSegment: TextSegment, fontSize: string | null = null, fontFamily: string | null = null): string {
    let fontStylesStr: string = "";
    let pageFontFamily: string = fontFamily !== null ? fontFamily : Utils.GetProperty(bodyElement, "font-family");
    let shapeFontSize: string = fontSize !== null ? fontSize : Utils.GetProperty(document.documentElement, "--shape-font-size");

    for (let appliedStyle of currentSegment.appliedTypes) {
        if (!textStylingMap.has(appliedStyle)) continue;

        let styleAsStr: string = textStylingMap.get(appliedStyle)!;
        if (fontStylesStr !== "") fontStylesStr += ' ';
        fontStylesStr += styleAsStr;
    }

    let fontValue: string = "";
    fontValue += fontStylesStr;
    if (fontValue !== "") fontValue += ' ';
    fontValue += shapeFontSize;

    if (fontValue !== "") fontValue += ' ';
    fontValue += pageFontFamily;

    return fontValue;
}