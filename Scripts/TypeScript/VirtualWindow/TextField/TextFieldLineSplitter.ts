import * as Utils from "@Utils"
import { MeasureTextSize } from "@RenderCore/ShapeRenderer.js";
import { ShapeContent } from "@RenderCore/RendererSharedTypes.js"
import type { TextField } from "./TextFieldOwner.js"

class TextFieldSegment {
    public segmentContent: string = "";
    public succeedingSpacesCount: number = 0;
    public newlineCount: number = 0;

    public constructor(content: string = "", spacesCount: number = 0, newlineCount: number = 0) {
        this.segmentContent = content; this.succeedingSpacesCount = spacesCount; this.newlineCount = newlineCount;
    }

    public IsEmpty(): boolean { return this.succeedingSpacesCount === 0 && this.segmentContent.length === 0 && this.newlineCount === 0; }
    public Copy(): TextFieldSegment { return new TextFieldSegment(this.segmentContent, this.succeedingSpacesCount, this.newlineCount); }
    public Reset() { this.segmentContent = ""; this.succeedingSpacesCount = 0; this.newlineCount = 0; }
    public AddTo(segmentArr: TextFieldSegment[]) { segmentArr.push(this.Copy()); this.Reset(); }

    public static GetSegmentArray(inputStr: string): TextFieldSegment[] {
        let segmentArray: TextFieldSegment[] = [];
        let currentSegment: TextFieldSegment = new TextFieldSegment();

        for (let ch of inputStr) {
            switch (ch) {
                case ' ':
                    if (currentSegment.newlineCount > 0) currentSegment.AddTo(segmentArray);
                    currentSegment.succeedingSpacesCount++; continue;
                case '\n':
                    if (currentSegment.newlineCount === 0) currentSegment.AddTo(segmentArray);
                    currentSegment.newlineCount++; continue;
            }

            let encounteredSpaceBefore: boolean = currentSegment.succeedingSpacesCount > 0,
                hasAnyNewlines: boolean = currentSegment.newlineCount > 0,
                pushSegmentImmediatly: boolean = encounteredSpaceBefore || hasAnyNewlines;
            
            if (pushSegmentImmediatly) currentSegment.AddTo(segmentArray);
            currentSegment.segmentContent += ch;
        }
        
        if (!currentSegment.IsEmpty()) currentSegment.AddTo(segmentArray);
        return segmentArray;
    }
}

export class TextFieldTextStyle {
    public maximumLineWidth: number = 0;
    public fontSize: string = "";
    public fontFamily: string = "";

    public constructor(textField: TextField | null = null) {
        if (textField === null) return;
        this.maximumLineWidth = this.GetTextFieldMaximumWidth(textField);
        this.fontSize = Utils.GetFromRoot("--text-field-font-size");
        this.fontFamily = Utils.GetFromRoot("--text-field-font-family");
    }

    private GetTextFieldMaximumWidth(textField: TextField): number {
        let textFieldWidth: number = Utils.GetPropertyPX(textField.customTextField, "width"),
            maxDistFromRightEdge: number = Utils.GetFromRootPX("--text-field-min-dist-from-edge"),
            textMaximumWidth: number = textFieldWidth - maxDistFromRightEdge;

        return textMaximumWidth;
    }

    public GetTextWidth(text: string) { return MeasureTextSize(new ShapeContent(text), this.fontSize, this.fontFamily).x; }
}

export class LineSplitter {
    public textSplitByLines: string[] = [];
    private latestSplitDetectionLine: string = "";
    private textStyle: TextFieldTextStyle = new TextFieldTextStyle();
    private spaceWidth: number = 0;

    public UpdateTextSplitByLines(textField: TextField): void {
        if (textField.isInlined) {
            this.textSplitByLines = [textField.fieldText];
            return;
        }

        this.textSplitByLines.length = 0;
        this.textStyle = new TextFieldTextStyle(textField);
        this.spaceWidth = this.GetTextWidth(' ');

        let fieldSegments: TextFieldSegment[] = TextFieldSegment.GetSegmentArray(textField.fieldText);
        this.latestSplitDetectionLine = "";

        for (let currentSegment of fieldSegments) {
            for (let i: number = 0; i < currentSegment.newlineCount; i++) { this.latestSplitDetectionLine += '\n'; this.AddLine(true); }
            this.ParseSegmentContentOnSplitDetection(currentSegment.segmentContent);
            this.ParseSegmentSpacesOnSplitDetection(currentSegment.succeedingSpacesCount);
        }

        let willForceAddLine: boolean = fieldSegments.length === 0 || fieldSegments[fieldSegments.length - 1].newlineCount > 0;
        this.AddLine(willForceAddLine);
    }

    private AddLine(allowEmptyLines: boolean = false) {
        if (this.latestSplitDetectionLine.length === 0 && !allowEmptyLines) return;
        this.textSplitByLines.push(this.latestSplitDetectionLine);
        this.latestSplitDetectionLine = "";
    }

    private ParseSegmentContentOnSplitDetection(segmentContent: string) {
        if (segmentContent.length === 0) return;
        let lineAfterAppend: string = this.latestSplitDetectionLine + segmentContent;

        let updatedLineWidth: number = this.GetTextWidth(lineAfterAppend);
        if (updatedLineWidth <= this.textStyle.maximumLineWidth) { this.latestSplitDetectionLine = lineAfterAppend; return; }

        this.AddLine();
        let segmentWidth: number = this.GetTextWidth(segmentContent);
        let isSegmentSingleline: boolean = segmentWidth <= this.textStyle.maximumLineWidth;
        if (isSegmentSingleline) { this.latestSplitDetectionLine = segmentContent; return; }

        for (let i = 0; i < segmentContent.length; i++) {
            let ch: string = segmentContent[i];
            this.latestSplitDetectionLine += ch;

            let latestLineWidth: number = this.GetTextWidth(this.latestSplitDetectionLine);
            let hasLineExceedMaximum: boolean = latestLineWidth > this.textStyle.maximumLineWidth;
            if (!hasLineExceedMaximum) continue;

            this.latestSplitDetectionLine = this.latestSplitDetectionLine.slice(0, this.latestSplitDetectionLine.length - 1);
            this.AddLine();
            this.latestSplitDetectionLine = ch;
        }
    }

    private ParseSegmentSpacesOnSplitDetection(spacesCount: number) {
        if (spacesCount === 0) return;

        let currentLineWidth: number = this.GetTextWidth(this.latestSplitDetectionLine);
        let remainingWidthToLineEnd: number = this.textStyle.maximumLineWidth - currentLineWidth;
        let remainingSpacesToLineEnd: number = Math.floor(remainingWidthToLineEnd / this.spaceWidth);
        
        let spacesAddedToCurrentLine: number = Math.min(remainingSpacesToLineEnd, spacesCount);
        this.latestSplitDetectionLine += Utils.MultiplyStr(' ', spacesAddedToCurrentLine);
        let remainingSpaceCount: number = spacesCount - spacesAddedToCurrentLine;
        let isSpacesSegmentSplit: boolean = remainingSpaceCount > 0;
        if (!isSpacesSegmentSplit) return;

        this.AddLine();
        let lineMaxSpaceCount: number = Math.floor(this.textStyle.maximumLineWidth / this.spaceWidth);
        let lastLineSpaceCount: number = remainingSpaceCount % lineMaxSpaceCount,
            fullSpaceLineCount: number = Math.floor(remainingSpaceCount / lineMaxSpaceCount);
        let fullSpaceLineStr: string = fullSpaceLineCount === 0 ? "" : Utils.MultiplyStr(' ', lineMaxSpaceCount);

        for (let i: number = 0; i < fullSpaceLineCount; i++) {
            this.latestSplitDetectionLine = fullSpaceLineStr;
            this.AddLine();
        }
        
        this.latestSplitDetectionLine = Utils.MultiplyStr(' ', lastLineSpaceCount);
    }

    private GetTextWidth(text: string) { return this.textStyle.GetTextWidth(text); }
}