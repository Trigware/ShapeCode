import * as Utils from "@Utils";
import { MeasureTextSize } from "@RenderCore/ShapeRenderer.js";
import { ShapeContent } from "@RenderCore/RendererSharedTypes.js";
class TextFieldSegment {
    segmentContent = "";
    succeedingSpacesCount = 0;
    newlineCount = 0;
    constructor(content = "", spacesCount = 0, newlineCount = 0) {
        this.segmentContent = content;
        this.succeedingSpacesCount = spacesCount;
        this.newlineCount = newlineCount;
    }
    IsEmpty() { return this.succeedingSpacesCount === 0 && this.segmentContent.length === 0 && this.newlineCount === 0; }
    Copy() { return new TextFieldSegment(this.segmentContent, this.succeedingSpacesCount, this.newlineCount); }
    Reset() { this.segmentContent = ""; this.succeedingSpacesCount = 0; this.newlineCount = 0; }
    AddTo(segmentArr) { segmentArr.push(this.Copy()); this.Reset(); }
    static GetSegmentArray(inputStr) {
        let segmentArray = [];
        let currentSegment = new TextFieldSegment();
        for (let ch of inputStr) {
            switch (ch) {
                case ' ':
                    if (currentSegment.newlineCount > 0)
                        currentSegment.AddTo(segmentArray);
                    currentSegment.succeedingSpacesCount++;
                    continue;
                case '\n':
                    if (currentSegment.newlineCount === 0)
                        currentSegment.AddTo(segmentArray);
                    currentSegment.newlineCount++;
                    continue;
            }
            let encounteredSpaceBefore = currentSegment.succeedingSpacesCount > 0, hasAnyNewlines = currentSegment.newlineCount > 0, pushSegmentImmediatly = encounteredSpaceBefore || hasAnyNewlines;
            if (pushSegmentImmediatly)
                currentSegment.AddTo(segmentArray);
            currentSegment.segmentContent += ch;
        }
        if (!currentSegment.IsEmpty())
            currentSegment.AddTo(segmentArray);
        return segmentArray;
    }
}
export class TextFieldTextStyle {
    maximumLineWidth = 0;
    fontSize = "";
    fontFamily = "";
    constructor(textField = null) {
        if (textField === null)
            return;
        this.maximumLineWidth = this.GetTextFieldMaximumWidth(textField);
        this.fontSize = Utils.GetFromRoot("--text-field-font-size");
        this.fontFamily = Utils.GetFromRoot("--text-field-font-family");
    }
    GetTextFieldMaximumWidth(textField) {
        let textFieldWidth = Utils.GetPropertyPX(textField.customTextField, "width"), maxDistFromRightEdge = Utils.GetFromRootPX("--text-field-min-dist-from-edge"), textMaximumWidth = textFieldWidth - maxDistFromRightEdge;
        return textMaximumWidth;
    }
    GetTextWidth(text) { return MeasureTextSize(new ShapeContent(text), this.fontSize, this.fontFamily).x; }
}
export class LineSplitter {
    textSplitByLines = [];
    latestSplitDetectionLine = "";
    textStyle = new TextFieldTextStyle();
    spaceWidth = 0;
    UpdateTextSplitByLines(textField) {
        if (textField.isInlined) {
            this.textSplitByLines = [textField.fieldText];
            return;
        }
        this.textSplitByLines.length = 0;
        this.textStyle = new TextFieldTextStyle(textField);
        this.spaceWidth = this.GetTextWidth(' ');
        let fieldSegments = TextFieldSegment.GetSegmentArray(textField.fieldText);
        this.latestSplitDetectionLine = "";
        for (let currentSegment of fieldSegments) {
            for (let i = 0; i < currentSegment.newlineCount; i++) {
                this.latestSplitDetectionLine += '\n';
                this.AddLine(true);
            }
            this.ParseSegmentContentOnSplitDetection(currentSegment.segmentContent);
            this.ParseSegmentSpacesOnSplitDetection(currentSegment.succeedingSpacesCount);
        }
        let willForceAddLine = fieldSegments.length === 0 || fieldSegments[fieldSegments.length - 1].newlineCount > 0;
        this.AddLine(willForceAddLine);
    }
    AddLine(allowEmptyLines = false) {
        if (this.latestSplitDetectionLine.length === 0 && !allowEmptyLines)
            return;
        this.textSplitByLines.push(this.latestSplitDetectionLine);
        this.latestSplitDetectionLine = "";
    }
    ParseSegmentContentOnSplitDetection(segmentContent) {
        if (segmentContent.length === 0)
            return;
        let lineAfterAppend = this.latestSplitDetectionLine + segmentContent;
        let updatedLineWidth = this.GetTextWidth(lineAfterAppend);
        if (updatedLineWidth <= this.textStyle.maximumLineWidth) {
            this.latestSplitDetectionLine = lineAfterAppend;
            return;
        }
        this.AddLine();
        let segmentWidth = this.GetTextWidth(segmentContent);
        let isSegmentSingleline = segmentWidth <= this.textStyle.maximumLineWidth;
        if (isSegmentSingleline) {
            this.latestSplitDetectionLine = segmentContent;
            return;
        }
        for (let i = 0; i < segmentContent.length; i++) {
            let ch = segmentContent[i];
            this.latestSplitDetectionLine += ch;
            let latestLineWidth = this.GetTextWidth(this.latestSplitDetectionLine);
            let hasLineExceedMaximum = latestLineWidth > this.textStyle.maximumLineWidth;
            if (!hasLineExceedMaximum)
                continue;
            this.latestSplitDetectionLine = this.latestSplitDetectionLine.slice(0, this.latestSplitDetectionLine.length - 1);
            this.AddLine();
            this.latestSplitDetectionLine = ch;
        }
    }
    ParseSegmentSpacesOnSplitDetection(spacesCount) {
        if (spacesCount === 0)
            return;
        let currentLineWidth = this.GetTextWidth(this.latestSplitDetectionLine);
        let remainingWidthToLineEnd = this.textStyle.maximumLineWidth - currentLineWidth;
        let remainingSpacesToLineEnd = Math.floor(remainingWidthToLineEnd / this.spaceWidth);
        let spacesAddedToCurrentLine = Math.min(remainingSpacesToLineEnd, spacesCount);
        this.latestSplitDetectionLine += Utils.MultiplyStr(' ', spacesAddedToCurrentLine);
        let remainingSpaceCount = spacesCount - spacesAddedToCurrentLine;
        let isSpacesSegmentSplit = remainingSpaceCount > 0;
        if (!isSpacesSegmentSplit)
            return;
        this.AddLine();
        let lineMaxSpaceCount = Math.floor(this.textStyle.maximumLineWidth / this.spaceWidth);
        let lastLineSpaceCount = remainingSpaceCount % lineMaxSpaceCount, fullSpaceLineCount = Math.floor(remainingSpaceCount / lineMaxSpaceCount);
        let fullSpaceLineStr = fullSpaceLineCount === 0 ? "" : Utils.MultiplyStr(' ', lineMaxSpaceCount);
        for (let i = 0; i < fullSpaceLineCount; i++) {
            this.latestSplitDetectionLine = fullSpaceLineStr;
            this.AddLine();
        }
        this.latestSplitDetectionLine = Utils.MultiplyStr(' ', lastLineSpaceCount);
    }
    GetTextWidth(text) { return this.textStyle.GetTextWidth(text); }
}
