import * as Utils from "@Utils"

export enum ShapeType {
    Unknown = -1,
    FunctionSignature, FunctionEnd, Call,
    VariableDeclaration, Assignment,
    Input, Output, Conditional,
    While, For, Do, Breakpoint, Comment
}

export enum TextType { Bolded, Italic, Underline, LightBold, Variable, None }

export class TextSegment {
    public segmentContent: string = "";
    public appliedTypes: TextType[] = [];

    public constructor(content: string = "", type: TextType | TextType[] = []) {
        this.segmentContent = content;
        if (!Array.isArray(type)) { this.appliedTypes = [type]; return; }
        this.appliedTypes = type;
    }

    public Equals(otherSegment: TextSegment) {
        let contentMatches: boolean = this.segmentContent === otherSegment.segmentContent;
        let stylingCountMatches: boolean = this.appliedTypes.length === otherSegment.appliedTypes.length;
        if (!contentMatches || !stylingCountMatches) return false;

        let stylingCount: number = this.appliedTypes.length;
        for (let i: number = 0; i < stylingCount; i++) {
            let firstStyle: TextType = this.appliedTypes[i], otherStyle: TextType = otherSegment.appliedTypes[i];
            if (firstStyle !== otherStyle) return false;
        }

        return true;
    }
}

export class TextStylingElement {
    public textType: Utils.ElementType = "span";
    public elementClass: string = "";

    public constructor(type: Utils.ElementType = "span", cssClass: string = "") {
        this.textType = type; this.elementClass = cssClass;
    }

    public static GetStylingElement(textType: TextType): TextStylingElement {
        switch (textType) {
            case TextType.Bolded: return new TextStylingElement("strong");
            case TextType.Italic: return new TextStylingElement("em");
            case TextType.Underline: return new TextStylingElement("span", "ContentUnderlined");
            case TextType.LightBold: return new TextStylingElement("span", "ContentLightBold");
        }

        return new TextStylingElement("span");
    }
}

function GetElementInfoByTextType(appliedTypes: TextType[]): TextStylingElement[] {
    if (appliedTypes.length === 0) return [new TextStylingElement("span")];
    let stylingElementsArr: TextStylingElement[] = [];

    for (let i: number = 0; i < appliedTypes.length; i++) {
        let currentTextType: TextType = appliedTypes[i];
        let currentStylingElement: TextStylingElement = TextStylingElement.GetStylingElement(currentTextType);
        stylingElementsArr.push(currentStylingElement);
    }

    return stylingElementsArr;
}

export const nonBreakingSpace: string = '\u00A0';

export class ShapeContent {
    public segments: TextSegment[] = [];
    public isIncomplete: boolean = false;

    public constructor(segmentContent: string = "", textTypes: TextType | TextType[] = []) {
        this.Append(segmentContent, textTypes);
    }

    public Append(segmentContent: string, textTypes: TextType | TextType[] = []) {
        if (segmentContent.length === 0) return;
        let appendedSegment: TextSegment = new TextSegment(segmentContent, textTypes);
        this.segments.push(appendedSegment);
    }

    public AppendContent(appendedContent: ShapeContent) {
        for (let currentSegment of appendedContent.segments) {
            this.segments.push(currentSegment);
        }
    }

    public Equals(comparedContent: ShapeContent | null) {
        if (comparedContent === null) return false;

        let segmentCountMatches: boolean = this.segments.length === comparedContent.segments.length;
        if (!segmentCountMatches) return false;

        let segmentCount: number = this.segments.length;
        for (let i: number = 0; i < segmentCount; i++) {
            let firstSegment: TextSegment = this.segments[i], otherSegment: TextSegment = comparedContent.segments[i];
            if (!firstSegment.Equals(otherSegment)) return false;
        }

        return true;
    }

    public ToString(): string {
        let result: string = "";
        for (let currentSegment of this.segments) result += currentSegment.segmentContent;
        return result;
    }

    public SetContent(contentParent: HTMLElement) {
        for (let currentTextSegment of this.segments) {
            let usedSegmentContent: string = Utils.ReplaceSurroundingSpace(currentTextSegment.segmentContent, nonBreakingSpace);
            let isSegmentEmpty: boolean = usedSegmentContent.length === 0;
            if (isSegmentEmpty) continue;

            let stylingElementsArr: TextStylingElement[] = GetElementInfoByTextType(currentTextSegment.appliedTypes);
            let stylingElementsCount: number = stylingElementsArr.length;
            let latestStylingParent: HTMLElement = contentParent;

            for (let i: number = 0; i < stylingElementsArr.length; i++) {
                let currentStylingInfo: TextStylingElement = stylingElementsArr[i];
                let isLastStylingElement: boolean = i === stylingElementsCount - 1;
                let currentStylingElemnt: HTMLElement = Utils.CreateElement(currentStylingInfo.textType, currentStylingInfo.elementClass, latestStylingParent);
                if (isLastStylingElement) currentStylingElemnt.textContent = usedSegmentContent;
                latestStylingParent = currentStylingElemnt;
            }
        }
    }

    public Copy(): ShapeContent {
        let copiedContent: ShapeContent = new ShapeContent();
        for (let currentSegment of this.segments) copiedContent.segments.push(currentSegment);
        copiedContent.isIncomplete = this.isIncomplete;
        return copiedContent;
    }

    public IsEmpty(): boolean { return this.segments.length === 0; }
}