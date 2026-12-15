import { MeasureTextSize } from "./ShapeRenderer.js";
import * as Utils from "./Utils.js"
import { WindowElementAttribute, WindowElementData } from "./VirtualWindowData.js"
import { ShapeContent } from "./RendererSharedTypes.js"

const caretAnimationDuration: number = 1, durationThresholdForTyping: number = 0.35;
const selectedLineSegmentIndex: number = 1;
const clipboardKeysArr: string[] = ["c", "v", "x"];
const milisecondsInSecond: number = 1000;
const minimumScrollBarHeight: number = 0.2;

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

class TextFieldTextStyle {
    public maximumLineWidth: number = 0;
    public fontSize: string = "";
    public fontFamily: string = "";

    public constructor(expressionField: TextField | null = null) {
        if (expressionField === null) return;
        this.maximumLineWidth = this.GetTextFieldMaximumWidth(expressionField);
        this.fontSize = Utils.GetFromRoot("--expression-field-font-size");
        this.fontFamily = Utils.GetFromRoot("--expression-field-font-family");
    }

    private GetTextFieldMaximumWidth(expressionField: TextField): number {
        let textFieldWidth: number = Utils.GetPropertyPX(expressionField.expressionTextField, "width"),
            maxDistFromRightEdge: number = Utils.GetFromRootPX("--expression-field-min-dist-from-edge"),
            textMaximumWidth: number = textFieldWidth - maxDistFromRightEdge;

        return textMaximumWidth;
    }

    public GetTextWidth(text: string) { return MeasureTextSize(new ShapeContent(text), this.fontSize, this.fontFamily).x; }
}

class LineSplitter {
    public textSplitByLines: string[] = [];
    private latestSplitDetectionLine: string = "";
    private textStyle: TextFieldTextStyle = new TextFieldTextStyle();
    private spaceWidth: number = 0;

    public UpdateTextSplitByLines(textField: TextField): void {        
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

export class TextField {
    public expressionTextField: HTMLDivElement | null = null;
    public hiddenTextField: HTMLTextAreaElement | null = null;
    public textScrollBarContainer: HTMLDivElement | null = null;

    private defaultTextContainer: HTMLSpanElement | null = null;
    private regularTextContainer: HTMLDivElement | null = null;
    private textCaretElement: HTMLSpanElement | null = null;
    private textScrollBar: HTMLDivElement | null = null;

    public fieldText: string = "";
    private caretPosition: number = 0;
    private timeAtFocused: number = 0;
    private timeAtLastKeyPress: number = 0;
    private isFocused: boolean = false;
    private lineSplitter: LineSplitter = new LineSplitter();

    private isSelecting: boolean = false;
    private isCaretOutOfBounds: boolean = false;
    private selectionStartIndex: number = 0;
    private cameraYPos: number = 0;

    public constructor(fieldElementData: WindowElementData, fieldParent: HTMLDivElement) {
        this.SetupFieldElements(fieldElementData, fieldParent);
        this.SetupTextFieldEvents();
    }

    private async OnKeyTyped(keyboardEvent: KeyboardEvent) {
        if (this.regularTextContainer === null || this.hiddenTextField === null || this.textCaretElement === null) return;

        await this.HandleKeyboardEvent(keyboardEvent);
        this.HandlePostKeyTyped();
    }

    private HandlePostKeyTyped() {
        if (this.regularTextContainer === null) return;

        let isContentEmpty: boolean = this.fieldText.length === 0;
        Utils.SetProperty(this.defaultTextContainer, "display", isContentEmpty ? "inline" : "none");
        this.timeAtLastKeyPress = performance.now();

        this.UpdateFieldContentElements();
        this.SetCaretPositionPX();
    }

    private UpdateScrollBar() {
        if (this.textScrollBar === null) return;

        let maxDisplayedLineCount: number = this.GetMaxLineCount(), currentLineCount: number = this.lineSplitter.textSplitByLines.length;
        let displayedPortion: number = currentLineCount === 0 ? 1 : maxDisplayedLineCount / currentLineCount;
        displayedPortion = Utils.Clamp(displayedPortion, minimumScrollBarHeight, 1);

        let areLinesPartiallyHidden: boolean = currentLineCount > maxDisplayedLineCount;
        let scrollBarContainerVisibilityStatus: string = areLinesPartiallyHidden ? "visible" : "hidden";
        Utils.SetProperty(this.textScrollBarContainer, "visibility", scrollBarContainerVisibilityStatus);
        Utils.SetProperty(this.textScrollBar, "--visible-text-portion", displayedPortion.toString())

        let relativeMousePos: Utils.Vec2 = Utils.GetRelativeMousePos(this.textScrollBar);
        console.log(relativeMousePos.ToString());
    }

    private SetupFieldElements(fieldElementData: WindowElementData, fieldParent: HTMLDivElement) {
        this.expressionTextField = Utils.CreateDiv("ExpressionTextField", fieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", fieldParent) as HTMLTextAreaElement;
        this.textCaretElement = Utils.CreateElement("span", "ExpressionFieldCaret", this.expressionTextField) as HTMLSpanElement;
        this.textScrollBarContainer = Utils.CreateDiv("TextFieldScrollBarContainer", fieldParent);
        this.textScrollBar = Utils.CreateDiv("TextFieldScrollBar", this.textScrollBarContainer);

        let defaultFieldText: string = fieldElementData.Get(WindowElementAttribute.Default);
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.expressionTextField) as HTMLSpanElement;
        this.regularTextContainer = Utils.CreateDiv("ExpressionFieldTextContainer", this.expressionTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
    }

    private SetupTextFieldEvents() {
        if (this.hiddenTextField === null) return;

        this.hiddenTextField.addEventListener("keydown", (event: KeyboardEvent) => { this.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("contextmenu", (event: MouseEvent) => {
            event.preventDefault();
        })

        this.hiddenTextField.addEventListener("paste", (event: ClipboardEvent) => {
            event.preventDefault();
            let pastedText: string = event.clipboardData?.getData("text/plain") ?? "";
            this.AppendStrToField(pastedText);
            this.HandlePostKeyTyped();
        }, true);

        this.hiddenTextField.addEventListener("copy", (event: ClipboardEvent) => { this.CopySelectedText(event); });
        this.hiddenTextField.addEventListener("cut", (event: ClipboardEvent) => {
            this.CopySelectedText(event);
            this.HandleDeletionKeyPress();
            this.HandlePostKeyTyped();
        });


        this.hiddenTextField.addEventListener("focus", () => { this.isFocused = true; this.timeAtFocused = performance.now(); });
        this.hiddenTextField.addEventListener("blur", () => { this.isFocused = false; })
    }

    private CopySelectedText(event: ClipboardEvent) {
        event.preventDefault();
        let selectedRange: Utils.Vec2 = this.GetSelectingRange();
        let copiedText: string = this.fieldText.slice(selectedRange.x, selectedRange.y);
        if (copiedText.length > 0) event.clipboardData?.setData("text/plain", copiedText);
    }

    private GetCaretVectorPosition(): Utils.Vec2 {
        let caretVecPos: Utils.Vec2 = Utils.Vec2.Zero();
        let currentCharacterCount: number = 0;

        for (let i: number = 0; i < this.lineSplitter.textSplitByLines.length; i++) {
            let currentLine: string = this.lineSplitter.textSplitByLines[i];
            let lineLength: number = currentLine.length;
            let charCountAfterLine: number = currentCharacterCount + lineLength;
            let relativeCaretPos: number = this.caretPosition - currentCharacterCount;

            let isCaretAtCurrentLine: boolean = relativeCaretPos >= 0 && relativeCaretPos <= lineLength,
                isCaretAtLastLineChar: boolean = relativeCaretPos === lineLength,
                isCaretAtNewline: boolean = isCaretAtLastLineChar && lineLength > 0 && currentLine[lineLength - 1] === '\n';
            
            if (!isCaretAtCurrentLine) { currentCharacterCount = charCountAfterLine; continue; }
            if (isCaretAtNewline) { caretVecPos = new Utils.Vec2(0, i + 1); break; }

            caretVecPos = new Utils.Vec2(relativeCaretPos, i);
            break;
        }

        return caretVecPos;
    }

    public SetCaretPositionPX() {
        let textStyle: TextFieldTextStyle = new TextFieldTextStyle(this);
        let caretVecPos: Utils.Vec2 = this.GetCaretVectorPosition();
        let maxLineCountInField: number = this.GetMaxLineCount();
        this.isCaretOutOfBounds = caretVecPos.y - this.cameraYPos >= maxLineCountInField;        

        let lineHeight: number = Utils.GetFromRootPX("--expression-field-line-height");
        let caretPosPX: Utils.Vec2 = new Utils.Vec2(0, caretVecPos.y * lineHeight);
        let lineCount: number = this.lineSplitter.textSplitByLines.length;
        let affectedLineContents: string = caretVecPos.y < lineCount ? this.lineSplitter.textSplitByLines[caretVecPos.y] : "",
            lineUpToCaret: string = affectedLineContents.slice(0, caretVecPos.x);
        
        caretPosPX.x = textStyle.GetTextWidth(lineUpToCaret);
        Utils.SetVectorPropertyPX(this.textCaretElement, "--caret-pos", caretPosPX);
    }

    private async HandleKeyboardEvent(keyboardEvent: KeyboardEvent) {
        let keyAsStr: string = keyboardEvent.key;
        let isKeyGlyph: boolean = keyAsStr.length === 1 && !keyboardEvent.ctrlKey && !keyboardEvent.altKey && !keyboardEvent.metaKey;
        let isClipboardEvent: boolean = keyboardEvent.ctrlKey && clipboardKeysArr.includes(keyboardEvent.key);

        if (!isClipboardEvent) keyboardEvent.preventDefault();
        if (isKeyGlyph) { this.AppendStrToField(keyAsStr); return; }
        
        switch (keyAsStr) {
            case "a": if (keyboardEvent.ctrlKey) { this.SelectAllText(); } return;
            case "Escape": this.ResetSelection(); return;
            case "Backspace": this.HandleDeletionKeyPress(true); return;
            case "Delete": this.HandleDeletionKeyPress(false); return;
            case "Enter": this.AppendStrToField('\n'); return;
            case "Home": this.HandleLineNavigationKeyPressed(true, keyboardEvent.shiftKey); return;
            case "End": this.HandleLineNavigationKeyPressed(false, keyboardEvent.shiftKey); return;
            case "ArrowLeft": this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey); return;
            case "ArrowRight": this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey); return;
        }
    }

    private SelectAllText() {
        this.isSelecting = true;
        this.selectionStartIndex = 0;
        this.caretPosition = this.fieldText.length;
    }

    private AppendStrToField(appendedStr: string) {
        if (this.isSelecting) this.RemoveSelectedText();
        this.fieldText = Utils.InsertStr(this.fieldText, this.caretPosition, appendedStr);
        this.MoveCaret(appendedStr.length);
    }

    private RemoveSelectedText() {
        let selectingRange: Utils.Vec2 = this.GetSelectingRange();
        let selectionLength: number = selectingRange.y - selectingRange.x;
        this.fieldText = Utils.RemoveStr(this.fieldText, selectingRange.x, selectionLength);
        this.caretPosition = selectingRange.x;
        this.ResetSelection();
    }

    private HandleDeletionKeyPress(pressedBackspace: boolean = true) {
        if (this.isSelecting) { this.RemoveSelectedText(); return; }
        let deletionOffset: number = pressedBackspace ? -1 : 0;
        this.fieldText = Utils.RemoveStr(this.fieldText, this.caretPosition + deletionOffset);
        this.MoveCaret(deletionOffset);
    }

    private HandleLineNavigationKeyPressed(pressedHome: boolean, pressedShift: boolean) {
        let caretLineIndex: number = this.GetCaretVectorPosition().y,
            lineCount: number = this.lineSplitter.textSplitByLines.length,
            lineCountUpToCaret: number = pressedHome ? caretLineIndex : caretLineIndex + 1;
        
        let currentLineCharacterIndex: number = 0;
        for (let i: number = 0; i < lineCountUpToCaret; i++) {
            let isLineOutBounds: boolean = i >= lineCount;
            let currentLine: string = isLineOutBounds ? "" : this.lineSplitter.textSplitByLines[i];
            currentLineCharacterIndex += currentLine.length;
        }

        let caretLineContent: string = caretLineIndex < lineCount ? this.lineSplitter.textSplitByLines[caretLineIndex] : "";
        let doesCaretLineEndInLineFeed: boolean = caretLineContent.length > 0 && caretLineContent[caretLineContent.length - 1] === '\n';
        if (!pressedHome && doesCaretLineEndInLineFeed) currentLineCharacterIndex--;

        if (pressedShift && !this.isSelecting) this.selectionStartIndex = this.caretPosition;
        this.caretPosition = currentLineCharacterIndex;
        this.isSelecting = pressedShift;
    }

    private GetSelectingRange(): Utils.Vec2 {
        let selectingRange: Utils.Vec2 = new Utils.Vec2(
            Math.min(this.selectionStartIndex, this.caretPosition),
            Math.max(this.selectionStartIndex, this.caretPosition)
        );

        if (!this.isSelecting) selectingRange = Utils.Vec2.Zero();
        return selectingRange;
    }

    private GetMaxLineCount() {
        let lineHeight: number = Utils.GetFromRootPX("--expression-field-line-height");
        let textFieldHeight: number = Utils.GetPropertyPX(this.expressionTextField, "--field-size-y");
        let maxLineCountInField: number = Math.floor(textFieldHeight / lineHeight);
        return maxLineCountInField;
    }

    public UpdateFieldContentElements() {
        if (this.regularTextContainer === null) return;

        this.regularTextContainer.replaceChildren();
        this.lineSplitter.UpdateTextSplitByLines(this);
        let maxLineCountInField: number = this.GetMaxLineCount();
        let lastLineIndex: number = Math.min(this.cameraYPos + maxLineCountInField, this.lineSplitter.textSplitByLines.length);

        let selectionRange: Utils.Vec2 = this.GetSelectingRange();
        let lineBeginIndex: number = 0;

        for (let i: number = this.cameraYPos; i < lastLineIndex; i++) {
            let currentLine: string = this.lineSplitter.textSplitByLines[i];
            currentLine = currentLine.replace('\n', ' ');
            let expressionFieldLine: HTMLDivElement = Utils.CreateDiv("ExpressionFieldLine", this.regularTextContainer);
            let lineSelectStart: number = Utils.Clamp(selectionRange.x - lineBeginIndex, 0, currentLine.length),
                lineSelectEnd: number = Utils.Clamp(selectionRange.y - lineBeginIndex, 0, currentLine.length);
            
            let lineSegmentsArray: string[] = [
                currentLine.slice(0, lineSelectStart),
                currentLine.slice(lineSelectStart, lineSelectEnd),
                currentLine.slice(lineSelectEnd)
            ]

            if (!this.isSelecting) lineSegmentsArray = [currentLine];

            for (let i: number = 0; i < lineSegmentsArray.length; i++) {
                let lineSegmentAsStr: string = lineSegmentsArray[i];
                if (lineSegmentAsStr.length === 0) continue;

                let currentSegmentClass: string = i === selectedLineSegmentIndex ? "ExpressionFieldSelectedText" : "";
                let currentSegmentSpan: HTMLSpanElement = Utils.CreateElement("span", currentSegmentClass, expressionFieldLine);
                currentSegmentSpan.textContent = lineSegmentAsStr;
            }

            lineBeginIndex += currentLine.length;
        }
    }

    private HandleHorizontalArrowKeyPress(isLeftArrow: boolean, isShiftPressed: boolean) {
        let latestSelectionRange: Utils.Vec2 = this.GetSelectingRange();
        let caretOffset: number = isLeftArrow ? -1 : 1;
        this.MoveCaret(caretOffset, isShiftPressed);

        let hasStoppedSelecting: boolean = !isShiftPressed && this.isSelecting;
        if (!hasStoppedSelecting) return;
        
        this.ResetSelection();
        this.caretPosition = isLeftArrow ? latestSelectionRange.x : latestSelectionRange.y;
    }

    private MoveCaret(positionOffset: number, isShiftPressed: boolean = false) {
        let prevCaretPos: number = this.caretPosition;
        this.caretPosition = Utils.Clamp(this.caretPosition + positionOffset, 0, this.fieldText.length);

        if (!isShiftPressed) return;
        if (!this.isSelecting) { this.selectionStartIndex = prevCaretPos; this.isSelecting = true; }
    }

    private ResetSelection() {
        this.isSelecting = false; 
        this.selectionStartIndex = 0;
    }

    public OnUpdate() {
        let currentTime: number = performance.now();
        let timeSinceGrabbedFocus: number = (currentTime - this.timeAtFocused) / milisecondsInSecond,
            timeSinceLastKeyPress: number = (currentTime - this.timeAtLastKeyPress) / milisecondsInSecond;
        
        let caretAnimationProgress: number = (timeSinceGrabbedFocus % caretAnimationDuration) / caretAnimationDuration;
        let isCurrentlyTyping: boolean = timeSinceLastKeyPress < durationThresholdForTyping, isCaretVisibleForAnimation: boolean = caretAnimationProgress < 0.5;
        let makeCaretVisible: boolean = this.isFocused && !this.isCaretOutOfBounds && (isCaretVisibleForAnimation || isCurrentlyTyping);

        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        this.UpdateScrollBar();
        requestAnimationFrame(() => { this.OnUpdate(); });
    }
}