import * as Utils from "@Utils";
import { OpenEditDialog } from "@Windows/WindowManager.js";
import { ShapeType, ShapeContent, TextType } from "./RendererSharedTypes.js";
export let currentPlane;
let measuringCanvas = document.createElement("canvas");
let measuringContext = measuringCanvas.getContext("2d");
let bodyElement = document.getElementById("DocumentBody");
let headerSection = document.getElementById("HeaderSection");
export function SetPlane(plane) { currentPlane = plane; }
export var ShapeDisplayType;
(function (ShapeDisplayType) {
    ShapeDisplayType[ShapeDisplayType["Unknown"] = -1] = "Unknown";
    ShapeDisplayType[ShapeDisplayType["Parallelogram"] = 0] = "Parallelogram";
    ShapeDisplayType[ShapeDisplayType["Diamond"] = 1] = "Diamond";
    ShapeDisplayType[ShapeDisplayType["Hexagon"] = 2] = "Hexagon";
    ShapeDisplayType[ShapeDisplayType["Elipse"] = 3] = "Elipse";
    ShapeDisplayType[ShapeDisplayType["Rectangle"] = 4] = "Rectangle";
    ShapeDisplayType[ShapeDisplayType["Octagon"] = 5] = "Octagon";
    ShapeDisplayType[ShapeDisplayType["Comment"] = 6] = "Comment";
    ShapeDisplayType[ShapeDisplayType["Circle"] = 7] = "Circle";
})(ShapeDisplayType || (ShapeDisplayType = {}));
var ShapeColorType;
(function (ShapeColorType) {
    ShapeColorType[ShapeColorType["Unknown"] = -1] = "Unknown";
    ShapeColorType[ShapeColorType["Purple"] = 0] = "Purple";
    ShapeColorType[ShapeColorType["Blue"] = 1] = "Blue";
    ShapeColorType[ShapeColorType["Green"] = 2] = "Green";
    ShapeColorType[ShapeColorType["Yellow"] = 3] = "Yellow";
    ShapeColorType[ShapeColorType["Red"] = 4] = "Red";
    ShapeColorType[ShapeColorType["Orange"] = 5] = "Orange";
    ShapeColorType[ShapeColorType["LightPurple"] = 6] = "LightPurple";
    ShapeColorType[ShapeColorType["LightRed"] = 7] = "LightRed";
    ShapeColorType[ShapeColorType["LightGray"] = 8] = "LightGray";
})(ShapeColorType || (ShapeColorType = {}));
export class ShapeColorInfo {
    shapeColor = "";
    shadowColor = "";
    mergePointColor = "";
    fontColor = "";
    outlineColor = "";
    constructor(colorOfShape, colorOfShadow = "#000000", colorOfMergePoint = "#000000", colorOfFont = "#000000", colorOfOutline = "#000000") {
        this.shapeColor = colorOfShape;
        this.shadowColor = colorOfShadow;
        this.mergePointColor = colorOfMergePoint;
        this.fontColor = colorOfFont;
        this.outlineColor = colorOfOutline;
    }
    static Default() {
        return new ShapeColorInfo("#000000", "#000000");
    }
}
export class ShapeDisplayInfo {
    displayType = ShapeDisplayType.Unknown;
    colorType = ShapeColorType.Unknown;
    constructor(type, displayColorType) {
        this.displayType = type;
        this.colorType = displayColorType;
    }
}
const shapeColorsArr = new Map([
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
export const incompleteShapeColors = new ShapeColorInfo("#858585", "#404040", "#707070"), selectedShapeColors = new ShapeColorInfo("#2643ab", "#10215e", "#283b7a", "#eeeeee", "#2643ab");
export const shapeDisplayArr = new Map([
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
const displayTypeToClassMap = new Map([
    [ShapeDisplayType.Parallelogram, "ParallelogramShape"], [ShapeDisplayType.Diamond, "DiamondShape"],
    [ShapeDisplayType.Hexagon, "HexagonShape"], [ShapeDisplayType.Elipse, "ElipticShape"],
    [ShapeDisplayType.Rectangle, "RectangleShape"], [ShapeDisplayType.Octagon, "OctagonShape"],
    [ShapeDisplayType.Comment, "CommentShape"]
]);
export let displayTypeOffsetsMap = new Map();
export function SetShapePosition(currentShape, shapePosition) {
    Utils.SetProperty(currentShape, "--shape-x", shapePosition.x.toString() + "px");
    Utils.SetProperty(currentShape, "--shape-y", shapePosition.y.toString() + "px");
}
export function GetColorInfo(shapeType) {
    let shapeDisplayInfo = shapeDisplayArr.get(shapeType);
    if (shapeDisplayInfo === undefined)
        return ShapeColorInfo.Default();
    let shapeColorInfo = shapeColorsArr.get(shapeDisplayInfo.colorType);
    if (shapeColorInfo === undefined)
        return ShapeColorInfo.Default();
    return shapeColorInfo;
}
export function SetShadowOffsets() {
    for (let currentDisplayType of displayTypeToClassMap.keys()) {
        let currentShapeClass = displayTypeToClassMap.get(currentDisplayType);
        let divWithCurrentClass = document.createElement("div");
        divWithCurrentClass.classList.add("ShapeShadow", currentShapeClass);
        document.body.appendChild(divWithCurrentClass);
        let currentOffset = new Utils.Vec2(Utils.GetPropertyPX(divWithCurrentClass, "--additional-offset-x"), Utils.GetPropertyPX(divWithCurrentClass, "--additional-offset-y"));
        displayTypeOffsetsMap.set(currentDisplayType, currentOffset);
        divWithCurrentClass.remove();
    }
}
function ConstructShape(shapeType, position, shapeContent, offsetShape, isShadow, shapeParent) {
    let shapeDisplayInfo = shapeDisplayArr.get(shapeType);
    let shapeColorInfo = shapeColorsArr.get(shapeDisplayInfo.colorType);
    if (shapeContent.isIncomplete)
        shapeColorInfo = incompleteShapeColors;
    let shapeClass = displayTypeToClassMap.get(shapeDisplayInfo.displayType);
    let constructedShape = Utils.CreateElement("div", shapeClass, shapeParent);
    let usedShapeColor = isShadow ? shapeColorInfo.shadowColor : shapeColorInfo.shapeColor;
    constructedShape.style.backgroundColor = usedShapeColor;
    let usedFontColor = isShadow ? shapeColorInfo.shadowColor : shapeColorInfo.fontColor;
    constructedShape.style.color = usedFontColor;
    if (isShadow)
        constructedShape.classList.add("ShapeShadow");
    shapeContent.SetContent(constructedShape);
    let offsetPosition = Utils.Vec2.Zero();
    UpdateShapeProperties(constructedShape);
    let shapeHeight = Utils.GetNumericPixels(Utils.GetProperty(constructedShape, "height"));
    if (offsetShape)
        offsetPosition.y = shapeHeight / 2;
    position = position.Plus(offsetPosition.x, offsetPosition.y);
    let isShapePlaneParent = shapeParent === currentPlane;
    if (isShapePlaneParent)
        SetShapePosition(constructedShape, position);
    return constructedShape;
}
export function UpdateShapeProperties(currentShape) {
    let headerHeight = headerSection.clientHeight + Utils.GetPropertyPX(headerSection, "border-bottom-width");
    let planeSize = new Utils.Vec2(currentPlane.clientWidth, currentPlane.clientHeight - headerHeight);
    let shapeWidth = currentShape.clientWidth, shapeHeight = currentShape.clientHeight;
    let shapeOffset = planeSize.Divide(2).Minus(shapeWidth / 2, shapeHeight / 2);
    let isPlaneAncestor = Utils.HasElementAncestor(currentShape, currentPlane);
    if (isPlaneAncestor)
        Utils.SetVectorPropertyPX(currentShape, "--offset", shapeOffset);
    let defaultWidth = Utils.GetNumericPixels(Utils.GetProperty(currentShape, "--default-shape-width"));
    let widthSizeIncrease = shapeWidth / defaultWidth;
    Utils.SetProperty(currentShape, "--width-size-increase", widthSizeIncrease.toString());
}
export function AddShape(shapeType, position, shapeContent, offsetShape = true, renderShadow = true, shapeParent = currentPlane) {
    let renderedShape = new RenderedShape(shapeContent, shapeType);
    renderedShape.mainShape = ConstructShape(shapeType, position, shapeContent, offsetShape, false, shapeParent);
    if (renderShadow) {
        renderedShape.shadowShape = ConstructShape(shapeType, position, shapeContent, offsetShape, true, shapeParent);
    }
    let shapeHeight = Utils.GetPropertyPX(renderedShape.mainShape, "height");
    renderedShape.renderPosition = position.Copy();
    if (offsetShape)
        renderedShape.renderPosition.y += shapeHeight / 2;
    return renderedShape;
}
export function ClearPlane() { currentPlane.replaceChildren(); }
export var HAlign;
(function (HAlign) {
    HAlign[HAlign["Left"] = -1] = "Left";
    HAlign[HAlign["Center"] = 0] = "Center";
    HAlign[HAlign["Right"] = 1] = "Right";
})(HAlign || (HAlign = {}));
export var VAlign;
(function (VAlign) {
    VAlign[VAlign["Up"] = -1] = "Up";
    VAlign[VAlign["Center"] = 0] = "Center";
    VAlign[VAlign["Down"] = 1] = "Down";
})(VAlign || (VAlign = {}));
export class LabelRenderInfo {
    originalPosition = Utils.Vec2.Zero();
    contents = "";
    horizontalAlignment = HAlign.Center;
    verticalOffset = VAlign.Up;
    containerHeight = 0;
    constructor(pos, text, horizontalAlign = HAlign.Center, verticalOffset = VAlign.Up) {
        this.originalPosition = pos;
        this.contents = text;
        this.horizontalAlignment = horizontalAlign;
        this.verticalOffset = verticalOffset;
    }
    CreateLabel() {
        return ConstructLabel(this.originalPosition, this.contents, this.horizontalAlignment, this.verticalOffset, this.containerHeight);
    }
}
export function ConstructLabel(originalPosition, labelContents, horizontalAlignment = HAlign.Center, verticalOffset = VAlign.Up, containerHeight = 0) {
    let constructedLabel = Utils.CreateElement("div", "LabelObject", currentPlane);
    let labelContent = new ShapeContent(labelContents, TextType.Bolded);
    labelContent.SetContent(constructedLabel);
    let labelSize = new Utils.Vec2(Utils.GetPropertyPX(constructedLabel, "width"), Utils.GetPropertyPX(constructedLabel, "height"));
    let verticalOffsetSpace = Math.max(containerHeight - labelSize.y, 0);
    let offsetX = horizontalAlignment;
    let labelOffset = new Utils.Vec2(labelSize.x * offsetX / 2, verticalOffsetSpace / 2);
    labelOffset.y += labelSize.y / 2 * verticalOffset;
    let renderPosition = originalPosition.Plus(labelOffset.x, labelOffset.y);
    SetShapePosition(constructedLabel, renderPosition);
    return constructedLabel;
}
const maxDurationBetweenClicksForEditDialog = 0.25, milisecondsInSecond = 1000;
export let selectedShapes = new Set();
export var SelectionType;
(function (SelectionType) {
    SelectionType[SelectionType["Reversed"] = 0] = "Reversed";
    SelectionType[SelectionType["Select"] = 1] = "Select";
    SelectionType[SelectionType["Unselect"] = 2] = "Unselect";
})(SelectionType || (SelectionType = {}));
var ShapeSection;
(function (ShapeSection) {
    ShapeSection[ShapeSection["Unknown"] = -1] = "Unknown";
    ShapeSection[ShapeSection["Main"] = 0] = "Main";
    ShapeSection[ShapeSection["Shadow"] = 1] = "Shadow";
    ShapeSection[ShapeSection["MergePoint"] = 2] = "MergePoint";
})(ShapeSection || (ShapeSection = {}));
let mainShapeSectionArr = [ShapeSection.Main, ShapeSection.Shadow, ShapeSection.MergePoint];
export class RenderedShape {
    mainShape = null;
    shadowShape = null;
    mergePoint = null;
    renderPosition = Utils.Vec2.Zero();
    shapeContent = new ShapeContent();
    shapeType = ShapeType.Unknown;
    cachedSize = Utils.Vec2.Zero();
    isSizeCached = false;
    isSelected = false;
    lastClickTime = null;
    constructor(content = new ShapeContent(), type = ShapeType.Unknown) {
        this.shapeContent = content;
        this.shapeType = type;
    }
    GetShapeType() { return this.shapeType; }
    SetProperty(propertyName, propertyValue) {
        if (this.mainShape !== null)
            Utils.SetProperty(this.mainShape, propertyName, propertyValue);
        if (this.shadowShape !== null)
            Utils.SetProperty(this.shadowShape, propertyName, propertyValue);
    }
    GetSize(content = null, type = null) {
        if (type === ShapeType.Unknown)
            return Utils.Vec2.Zero();
        let paramsTypedExplicly = content !== null || type !== null;
        let sizeParamsChanged = paramsTypedExplicly && (this.shapeContent.Equals(content) || this.shapeType === type);
        let willUseCache = !sizeParamsChanged && this.isSizeCached;
        if (willUseCache)
            return this.cachedSize;
        if (content !== null)
            this.shapeContent = content;
        if (type !== null)
            this.shapeType = type;
        let isConditional = this.shapeType === ShapeType.Conditional, isCommentShape = this.shapeType === ShapeType.Comment;
        let textSize = MeasureTextSize(this.shapeContent);
        let defaultShapeWidth = Utils.GetNumericPixels(Utils.GetProperty(document.documentElement, "--default-shape-width"));
        let defaultAspectRatio = Number(Utils.GetProperty(document.documentElement, "--shape-aspect-ratio"));
        let paddingPropertyName = isConditional ? "--diamond-horizonal-padding" : "--shape-horizontal-padding";
        let horizontalPadding = Utils.GetNumericPixels(Utils.GetProperty(document.documentElement, paddingPropertyName));
        let shapeWidth = Math.max(textSize.x, defaultShapeWidth);
        shapeWidth += horizontalPadding * 2;
        if (isCommentShape) {
            let commentBorderSize = Utils.GetFromRootPX("--comment-border-size");
            shapeWidth += commentBorderSize * 2;
        }
        let widthSizeIncrease = shapeWidth / defaultShapeWidth;
        let actualAspectRatio = isConditional ? defaultAspectRatio / widthSizeIncrease : defaultAspectRatio;
        let shapeHeight = defaultShapeWidth / actualAspectRatio;
        let shapeSize = new Utils.Vec2(shapeWidth, shapeHeight);
        this.isSizeCached = true;
        this.cachedSize = shapeSize;
        return shapeSize;
    }
    OnClick(selectionType = SelectionType.Reversed) {
        this.isSelected = !this.isSelected;
        let isReversingSelection = selectionType === SelectionType.Reversed;
        if (!isReversingSelection)
            this.isSelected = selectionType === SelectionType.Select;
        let currentClickTime = performance.now();
        let secondsBetweenLastClick = this.lastClickTime === null ? Infinity : (currentClickTime - this.lastClickTime) / milisecondsInSecond;
        let attemptOpeningEditDialog = secondsBetweenLastClick <= maxDurationBetweenClicksForEditDialog;
        if (attemptOpeningEditDialog)
            OpenEditDialog(this.shapeType);
        let currentColorInfo = selectedShapeColors;
        if (!this.isSelected) {
            let clickedShapeDisplayInfo = shapeDisplayArr.get(this.shapeType);
            currentColorInfo = shapeColorsArr.get(clickedShapeDisplayInfo.colorType);
            if (this.shapeContent.isIncomplete)
                currentColorInfo = incompleteShapeColors;
            selectedShapes.delete(this);
        }
        else
            selectedShapes.add(this);
        for (let currentSectionType of mainShapeSectionArr) {
            this.SetShapeColors(currentColorInfo, currentSectionType);
        }
        this.lastClickTime = currentClickTime;
        if (!this.isSelected)
            this.lastClickTime = null;
    }
    SetShapeColors(colorInfo, currentSectionType) {
        const shapeSectionToDivMap = new Map([
            [ShapeSection.Main, this.mainShape], [ShapeSection.Shadow, this.shadowShape], [ShapeSection.MergePoint, this.mergePoint]
        ]), shapeSectionToColorMap = new Map([
            [ShapeSection.Main, colorInfo.shapeColor], [ShapeSection.Shadow, colorInfo.shadowColor],
            [ShapeSection.MergePoint, colorInfo.mergePointColor]
        ]);
        let currentShape = shapeSectionToDivMap.get(currentSectionType);
        if (currentShape === null)
            return;
        let currentColor = shapeSectionToColorMap.get(currentSectionType);
        currentShape.style.backgroundColor = currentColor;
        let usedFontColor = currentSectionType === ShapeSection.Main ? colorInfo.fontColor : currentColor;
        currentShape.style.color = usedFontColor;
        if (this.shapeType !== ShapeType.Comment)
            return;
        Utils.SetProperty(currentShape, "--comment-decoration-color", colorInfo.outlineColor);
    }
    Delete() {
        if (this.mainShape !== null)
            this.mainShape.remove();
        if (this.shadowShape !== null)
            this.shadowShape.remove();
        this.mainShape = null;
        this.shadowShape = null;
    }
}
export function MeasureTextSize(shapeContent, fontSize = null, fontFamily = null) {
    let shapeSize = Utils.Vec2.Zero();
    for (let currentSegment of shapeContent.segments) {
        let fontValue = GetFontValue(currentSegment, fontSize, fontFamily);
        measuringContext.font = fontValue;
        let segmentMeasurement = measuringContext.measureText(currentSegment.segmentContent);
        shapeSize.x += segmentMeasurement.width;
        let segmentHeight = segmentMeasurement.actualBoundingBoxAscent + segmentMeasurement.actualBoundingBoxDescent;
        shapeSize.y = Math.max(shapeSize.y, segmentHeight);
    }
    return shapeSize;
}
const textStylingMap = new Map([
    [TextType.Bolded, "bold"], [TextType.Italic, "italic"]
]);
function GetFontValue(currentSegment, fontSize = null, fontFamily = null) {
    let fontStylesStr = "";
    let pageFontFamily = fontFamily !== null ? fontFamily : Utils.GetProperty(bodyElement, "font-family");
    let shapeFontSize = fontSize !== null ? fontSize : Utils.GetProperty(document.documentElement, "--shape-font-size");
    for (let appliedStyle of currentSegment.appliedTypes) {
        if (!textStylingMap.has(appliedStyle))
            continue;
        let styleAsStr = textStylingMap.get(appliedStyle);
        if (fontStylesStr !== "")
            fontStylesStr += ' ';
        fontStylesStr += styleAsStr;
    }
    let fontValue = "";
    fontValue += fontStylesStr;
    if (fontValue !== "")
        fontValue += ' ';
    fontValue += shapeFontSize;
    if (fontValue !== "")
        fontValue += ' ';
    fontValue += pageFontFamily;
    return fontValue;
}
