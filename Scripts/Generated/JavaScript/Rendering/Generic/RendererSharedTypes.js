import * as Utils from "@Utils";
export var ShapeType;
(function (ShapeType) {
    ShapeType[ShapeType["Unknown"] = -1] = "Unknown";
    ShapeType[ShapeType["FunctionSignature"] = 0] = "FunctionSignature";
    ShapeType[ShapeType["FunctionEnd"] = 1] = "FunctionEnd";
    ShapeType[ShapeType["Call"] = 2] = "Call";
    ShapeType[ShapeType["VariableDeclaration"] = 3] = "VariableDeclaration";
    ShapeType[ShapeType["Assignment"] = 4] = "Assignment";
    ShapeType[ShapeType["Input"] = 5] = "Input";
    ShapeType[ShapeType["Output"] = 6] = "Output";
    ShapeType[ShapeType["Conditional"] = 7] = "Conditional";
    ShapeType[ShapeType["While"] = 8] = "While";
    ShapeType[ShapeType["For"] = 9] = "For";
    ShapeType[ShapeType["Do"] = 10] = "Do";
    ShapeType[ShapeType["Breakpoint"] = 11] = "Breakpoint";
    ShapeType[ShapeType["Comment"] = 12] = "Comment";
})(ShapeType || (ShapeType = {}));
export var TextType;
(function (TextType) {
    TextType[TextType["Bolded"] = 0] = "Bolded";
    TextType[TextType["Italic"] = 1] = "Italic";
    TextType[TextType["Underline"] = 2] = "Underline";
    TextType[TextType["LightBold"] = 3] = "LightBold";
    TextType[TextType["Variable"] = 4] = "Variable";
    TextType[TextType["None"] = 5] = "None";
})(TextType || (TextType = {}));
export class TextSegment {
    segmentContent = "";
    appliedTypes = [];
    constructor(content = "", type = []) {
        this.segmentContent = content;
        if (!Array.isArray(type)) {
            this.appliedTypes = [type];
            return;
        }
        this.appliedTypes = type;
    }
    Equals(otherSegment) {
        let contentMatches = this.segmentContent === otherSegment.segmentContent;
        let stylingCountMatches = this.appliedTypes.length === otherSegment.appliedTypes.length;
        if (!contentMatches || !stylingCountMatches)
            return false;
        let stylingCount = this.appliedTypes.length;
        for (let i = 0; i < stylingCount; i++) {
            let firstStyle = this.appliedTypes[i], otherStyle = otherSegment.appliedTypes[i];
            if (firstStyle !== otherStyle)
                return false;
        }
        return true;
    }
}
export class TextStylingElement {
    textType = "span";
    elementClass = "";
    constructor(type = "span", cssClass = "") {
        this.textType = type;
        this.elementClass = cssClass;
    }
    static GetStylingElement(textType) {
        switch (textType) {
            case TextType.Bolded: return new TextStylingElement("strong");
            case TextType.Italic: return new TextStylingElement("em");
            case TextType.Underline: return new TextStylingElement("span", "ContentUnderlined");
            case TextType.LightBold: return new TextStylingElement("span", "ContentLightBold");
        }
        return new TextStylingElement("span");
    }
}
function GetElementInfoByTextType(appliedTypes) {
    if (appliedTypes.length === 0)
        return [new TextStylingElement("span")];
    let stylingElementsArr = [];
    for (let i = 0; i < appliedTypes.length; i++) {
        let currentTextType = appliedTypes[i];
        let currentStylingElement = TextStylingElement.GetStylingElement(currentTextType);
        stylingElementsArr.push(currentStylingElement);
    }
    return stylingElementsArr;
}
export const nonBreakingSpace = '\u00A0';
export class ShapeContent {
    segments = [];
    isIncomplete = false;
    constructor(segmentContent = "", textTypes = []) {
        this.Append(segmentContent, textTypes);
    }
    Append(segmentContent, textTypes = []) {
        if (segmentContent.length === 0)
            return;
        let appendedSegment = new TextSegment(segmentContent, textTypes);
        this.segments.push(appendedSegment);
    }
    AppendContent(appendedContent) {
        for (let currentSegment of appendedContent.segments) {
            this.segments.push(currentSegment);
        }
    }
    Equals(comparedContent) {
        if (comparedContent === null)
            return false;
        let segmentCountMatches = this.segments.length === comparedContent.segments.length;
        if (!segmentCountMatches)
            return false;
        let segmentCount = this.segments.length;
        for (let i = 0; i < segmentCount; i++) {
            let firstSegment = this.segments[i], otherSegment = comparedContent.segments[i];
            if (!firstSegment.Equals(otherSegment))
                return false;
        }
        return true;
    }
    ToString() {
        let result = "";
        for (let currentSegment of this.segments)
            result += currentSegment.segmentContent;
        return result;
    }
    SetContent(contentParent) {
        for (let currentTextSegment of this.segments) {
            let usedSegmentContent = Utils.ReplaceSurroundingSpace(currentTextSegment.segmentContent, nonBreakingSpace);
            let isSegmentEmpty = usedSegmentContent.length === 0;
            if (isSegmentEmpty)
                continue;
            let stylingElementsArr = GetElementInfoByTextType(currentTextSegment.appliedTypes);
            let stylingElementsCount = stylingElementsArr.length;
            let latestStylingParent = contentParent;
            for (let i = 0; i < stylingElementsArr.length; i++) {
                let currentStylingInfo = stylingElementsArr[i];
                let isLastStylingElement = i === stylingElementsCount - 1;
                let currentStylingElemnt = Utils.CreateElement(currentStylingInfo.textType, currentStylingInfo.elementClass, latestStylingParent);
                if (isLastStylingElement)
                    currentStylingElemnt.textContent = usedSegmentContent;
                latestStylingParent = currentStylingElemnt;
            }
        }
    }
    Copy() {
        let copiedContent = new ShapeContent();
        for (let currentSegment of this.segments)
            copiedContent.segments.push(currentSegment);
        copiedContent.isIncomplete = this.isIncomplete;
        return copiedContent;
    }
    IsEmpty() { return this.segments.length === 0; }
}
