import { MeasureTextSize } from "./ShapeRenderer.js";
import * as Utils from "./Utils.js";
import { WindowElementAttribute } from "./VirtualWindowData.js";
import { ShapeContent } from "./RendererSharedTypes.js";
const caretAnimationDuration = 1, durationThresholdForTyping = 0.35;
const selectedLineSegmentIndex = 1;
const clipboardKeysArr = ["c", "v", "x"];
const milisecondsInSecond = 1000;
const minimumScrollBarHeight = 0.2;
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
class TextFieldTextStyle {
    maximumLineWidth = 0;
    fontSize = "";
    fontFamily = "";
    constructor(expressionField = null) {
        if (expressionField === null)
            return;
        this.maximumLineWidth = this.GetTextFieldMaximumWidth(expressionField);
        this.fontSize = Utils.GetFromRoot("--expression-field-font-size");
        this.fontFamily = Utils.GetFromRoot("--expression-field-font-family");
    }
    GetTextFieldMaximumWidth(expressionField) {
        let textFieldWidth = Utils.GetPropertyPX(expressionField.expressionTextField, "width"), maxDistFromRightEdge = Utils.GetFromRootPX("--expression-field-min-dist-from-edge"), textMaximumWidth = textFieldWidth - maxDistFromRightEdge;
        return textMaximumWidth;
    }
    GetTextWidth(text) { return MeasureTextSize(new ShapeContent(text), this.fontSize, this.fontFamily).x; }
}
class LineSplitter {
    textSplitByLines = [];
    latestSplitDetectionLine = "";
    textStyle = new TextFieldTextStyle();
    spaceWidth = 0;
    UpdateTextSplitByLines(textField) {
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
export class TextField {
    expressionTextField = null;
    hiddenTextField = null;
    textScrollBarContainer = null;
    defaultTextContainer = null;
    regularTextContainer = null;
    textCaretElement = null;
    textScrollBar = null;
    fieldText = "";
    caretPosition = 0;
    timeAtFocused = 0;
    timeAtLastKeyPress = 0;
    isFocused = false;
    lineSplitter = new LineSplitter();
    isSelecting = false;
    isCaretOutOfBounds = false;
    selectionStartIndex = 0;
    cameraYPos = 0;
    constructor(fieldElementData, fieldParent) {
        this.SetupFieldElements(fieldElementData, fieldParent);
        this.SetupTextFieldEvents();
    }
    async OnKeyTyped(keyboardEvent) {
        if (this.regularTextContainer === null || this.hiddenTextField === null || this.textCaretElement === null)
            return;
        await this.HandleKeyboardEvent(keyboardEvent);
        this.HandlePostKeyTyped();
    }
    HandlePostKeyTyped() {
        if (this.regularTextContainer === null)
            return;
        let isContentEmpty = this.fieldText.length === 0;
        Utils.SetProperty(this.defaultTextContainer, "display", isContentEmpty ? "inline" : "none");
        this.timeAtLastKeyPress = performance.now();
        this.UpdateFieldContentElements();
        this.SetCaretPositionPX();
    }
    UpdateScrollBar() {
        if (this.textScrollBar === null)
            return;
        let maxDisplayedLineCount = this.GetMaxLineCount(), currentLineCount = this.lineSplitter.textSplitByLines.length;
        let displayedPortion = currentLineCount === 0 ? 1 : maxDisplayedLineCount / currentLineCount;
        displayedPortion = Utils.Clamp(displayedPortion, minimumScrollBarHeight, 1);
        let areLinesPartiallyHidden = currentLineCount > maxDisplayedLineCount;
        let scrollBarContainerVisibilityStatus = areLinesPartiallyHidden ? "visible" : "hidden";
        Utils.SetProperty(this.textScrollBarContainer, "visibility", scrollBarContainerVisibilityStatus);
        Utils.SetProperty(this.textScrollBar, "--visible-text-portion", displayedPortion.toString());
        let relativeMousePos = Utils.GetRelativeMousePos(this.textScrollBar);
        console.log(relativeMousePos.ToString());
    }
    SetupFieldElements(fieldElementData, fieldParent) {
        this.expressionTextField = Utils.CreateDiv("ExpressionTextField", fieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", fieldParent);
        this.textCaretElement = Utils.CreateElement("span", "ExpressionFieldCaret", this.expressionTextField);
        this.textScrollBarContainer = Utils.CreateDiv("TextFieldScrollBarContainer", fieldParent);
        this.textScrollBar = Utils.CreateDiv("TextFieldScrollBar", this.textScrollBarContainer);
        let defaultFieldText = fieldElementData.Get(WindowElementAttribute.Default);
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.expressionTextField);
        this.regularTextContainer = Utils.CreateDiv("ExpressionFieldTextContainer", this.expressionTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
    }
    SetupTextFieldEvents() {
        if (this.hiddenTextField === null)
            return;
        this.hiddenTextField.addEventListener("keydown", (event) => { this.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("contextmenu", (event) => {
            event.preventDefault();
        });
        this.hiddenTextField.addEventListener("paste", (event) => {
            event.preventDefault();
            let pastedText = event.clipboardData?.getData("text/plain") ?? "";
            this.AppendStrToField(pastedText);
            this.HandlePostKeyTyped();
        }, true);
        this.hiddenTextField.addEventListener("copy", (event) => { this.CopySelectedText(event); });
        this.hiddenTextField.addEventListener("cut", (event) => {
            this.CopySelectedText(event);
            this.HandleDeletionKeyPress();
            this.HandlePostKeyTyped();
        });
        this.hiddenTextField.addEventListener("focus", () => { this.isFocused = true; this.timeAtFocused = performance.now(); });
        this.hiddenTextField.addEventListener("blur", () => { this.isFocused = false; });
    }
    CopySelectedText(event) {
        event.preventDefault();
        let selectedRange = this.GetSelectingRange();
        let copiedText = this.fieldText.slice(selectedRange.x, selectedRange.y);
        if (copiedText.length > 0)
            event.clipboardData?.setData("text/plain", copiedText);
    }
    GetCaretVectorPosition() {
        let caretVecPos = Utils.Vec2.Zero();
        let currentCharacterCount = 0;
        for (let i = 0; i < this.lineSplitter.textSplitByLines.length; i++) {
            let currentLine = this.lineSplitter.textSplitByLines[i];
            let lineLength = currentLine.length;
            let charCountAfterLine = currentCharacterCount + lineLength;
            let relativeCaretPos = this.caretPosition - currentCharacterCount;
            let isCaretAtCurrentLine = relativeCaretPos >= 0 && relativeCaretPos <= lineLength, isCaretAtLastLineChar = relativeCaretPos === lineLength, isCaretAtNewline = isCaretAtLastLineChar && lineLength > 0 && currentLine[lineLength - 1] === '\n';
            if (!isCaretAtCurrentLine) {
                currentCharacterCount = charCountAfterLine;
                continue;
            }
            if (isCaretAtNewline) {
                caretVecPos = new Utils.Vec2(0, i + 1);
                break;
            }
            caretVecPos = new Utils.Vec2(relativeCaretPos, i);
            break;
        }
        return caretVecPos;
    }
    SetCaretPositionPX() {
        let textStyle = new TextFieldTextStyle(this);
        let caretVecPos = this.GetCaretVectorPosition();
        let maxLineCountInField = this.GetMaxLineCount();
        this.isCaretOutOfBounds = caretVecPos.y - this.cameraYPos >= maxLineCountInField;
        let lineHeight = Utils.GetFromRootPX("--expression-field-line-height");
        let caretPosPX = new Utils.Vec2(0, caretVecPos.y * lineHeight);
        let lineCount = this.lineSplitter.textSplitByLines.length;
        let affectedLineContents = caretVecPos.y < lineCount ? this.lineSplitter.textSplitByLines[caretVecPos.y] : "", lineUpToCaret = affectedLineContents.slice(0, caretVecPos.x);
        caretPosPX.x = textStyle.GetTextWidth(lineUpToCaret);
        Utils.SetVectorPropertyPX(this.textCaretElement, "--caret-pos", caretPosPX);
    }
    async HandleKeyboardEvent(keyboardEvent) {
        let keyAsStr = keyboardEvent.key;
        let isKeyGlyph = keyAsStr.length === 1 && !keyboardEvent.ctrlKey && !keyboardEvent.altKey && !keyboardEvent.metaKey;
        let isClipboardEvent = keyboardEvent.ctrlKey && clipboardKeysArr.includes(keyboardEvent.key);
        if (!isClipboardEvent)
            keyboardEvent.preventDefault();
        if (isKeyGlyph) {
            this.AppendStrToField(keyAsStr);
            return;
        }
        switch (keyAsStr) {
            case "a":
                if (keyboardEvent.ctrlKey) {
                    this.SelectAllText();
                }
                return;
            case "Escape":
                this.ResetSelection();
                return;
            case "Backspace":
                this.HandleDeletionKeyPress(true);
                return;
            case "Delete":
                this.HandleDeletionKeyPress(false);
                return;
            case "Enter":
                this.AppendStrToField('\n');
                return;
            case "Home":
                this.HandleLineNavigationKeyPressed(true, keyboardEvent.shiftKey);
                return;
            case "End":
                this.HandleLineNavigationKeyPressed(false, keyboardEvent.shiftKey);
                return;
            case "ArrowLeft":
                this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey);
                return;
            case "ArrowRight":
                this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey);
                return;
        }
    }
    SelectAllText() {
        this.isSelecting = true;
        this.selectionStartIndex = 0;
        this.caretPosition = this.fieldText.length;
    }
    AppendStrToField(appendedStr) {
        if (this.isSelecting)
            this.RemoveSelectedText();
        this.fieldText = Utils.InsertStr(this.fieldText, this.caretPosition, appendedStr);
        this.MoveCaret(appendedStr.length);
    }
    RemoveSelectedText() {
        let selectingRange = this.GetSelectingRange();
        let selectionLength = selectingRange.y - selectingRange.x;
        this.fieldText = Utils.RemoveStr(this.fieldText, selectingRange.x, selectionLength);
        this.caretPosition = selectingRange.x;
        this.ResetSelection();
    }
    HandleDeletionKeyPress(pressedBackspace = true) {
        if (this.isSelecting) {
            this.RemoveSelectedText();
            return;
        }
        let deletionOffset = pressedBackspace ? -1 : 0;
        this.fieldText = Utils.RemoveStr(this.fieldText, this.caretPosition + deletionOffset);
        this.MoveCaret(deletionOffset);
    }
    HandleLineNavigationKeyPressed(pressedHome, pressedShift) {
        let caretLineIndex = this.GetCaretVectorPosition().y, lineCount = this.lineSplitter.textSplitByLines.length, lineCountUpToCaret = pressedHome ? caretLineIndex : caretLineIndex + 1;
        let currentLineCharacterIndex = 0;
        for (let i = 0; i < lineCountUpToCaret; i++) {
            let isLineOutBounds = i >= lineCount;
            let currentLine = isLineOutBounds ? "" : this.lineSplitter.textSplitByLines[i];
            currentLineCharacterIndex += currentLine.length;
        }
        let caretLineContent = caretLineIndex < lineCount ? this.lineSplitter.textSplitByLines[caretLineIndex] : "";
        let doesCaretLineEndInLineFeed = caretLineContent.length > 0 && caretLineContent[caretLineContent.length - 1] === '\n';
        if (!pressedHome && doesCaretLineEndInLineFeed)
            currentLineCharacterIndex--;
        if (pressedShift && !this.isSelecting)
            this.selectionStartIndex = this.caretPosition;
        this.caretPosition = currentLineCharacterIndex;
        this.isSelecting = pressedShift;
    }
    GetSelectingRange() {
        let selectingRange = new Utils.Vec2(Math.min(this.selectionStartIndex, this.caretPosition), Math.max(this.selectionStartIndex, this.caretPosition));
        if (!this.isSelecting)
            selectingRange = Utils.Vec2.Zero();
        return selectingRange;
    }
    GetMaxLineCount() {
        let lineHeight = Utils.GetFromRootPX("--expression-field-line-height");
        let textFieldHeight = Utils.GetPropertyPX(this.expressionTextField, "--field-size-y");
        let maxLineCountInField = Math.floor(textFieldHeight / lineHeight);
        return maxLineCountInField;
    }
    UpdateFieldContentElements() {
        if (this.regularTextContainer === null)
            return;
        this.regularTextContainer.replaceChildren();
        this.lineSplitter.UpdateTextSplitByLines(this);
        let maxLineCountInField = this.GetMaxLineCount();
        let lastLineIndex = Math.min(this.cameraYPos + maxLineCountInField, this.lineSplitter.textSplitByLines.length);
        let selectionRange = this.GetSelectingRange();
        let lineBeginIndex = 0;
        for (let i = this.cameraYPos; i < lastLineIndex; i++) {
            let currentLine = this.lineSplitter.textSplitByLines[i];
            currentLine = currentLine.replace('\n', ' ');
            let expressionFieldLine = Utils.CreateDiv("ExpressionFieldLine", this.regularTextContainer);
            let lineSelectStart = Utils.Clamp(selectionRange.x - lineBeginIndex, 0, currentLine.length), lineSelectEnd = Utils.Clamp(selectionRange.y - lineBeginIndex, 0, currentLine.length);
            let lineSegmentsArray = [
                currentLine.slice(0, lineSelectStart),
                currentLine.slice(lineSelectStart, lineSelectEnd),
                currentLine.slice(lineSelectEnd)
            ];
            if (!this.isSelecting)
                lineSegmentsArray = [currentLine];
            for (let i = 0; i < lineSegmentsArray.length; i++) {
                let lineSegmentAsStr = lineSegmentsArray[i];
                if (lineSegmentAsStr.length === 0)
                    continue;
                let currentSegmentClass = i === selectedLineSegmentIndex ? "ExpressionFieldSelectedText" : "";
                let currentSegmentSpan = Utils.CreateElement("span", currentSegmentClass, expressionFieldLine);
                currentSegmentSpan.textContent = lineSegmentAsStr;
            }
            lineBeginIndex += currentLine.length;
        }
    }
    HandleHorizontalArrowKeyPress(isLeftArrow, isShiftPressed) {
        let latestSelectionRange = this.GetSelectingRange();
        let caretOffset = isLeftArrow ? -1 : 1;
        this.MoveCaret(caretOffset, isShiftPressed);
        let hasStoppedSelecting = !isShiftPressed && this.isSelecting;
        if (!hasStoppedSelecting)
            return;
        this.ResetSelection();
        this.caretPosition = isLeftArrow ? latestSelectionRange.x : latestSelectionRange.y;
    }
    MoveCaret(positionOffset, isShiftPressed = false) {
        let prevCaretPos = this.caretPosition;
        this.caretPosition = Utils.Clamp(this.caretPosition + positionOffset, 0, this.fieldText.length);
        if (!isShiftPressed)
            return;
        if (!this.isSelecting) {
            this.selectionStartIndex = prevCaretPos;
            this.isSelecting = true;
        }
    }
    ResetSelection() {
        this.isSelecting = false;
        this.selectionStartIndex = 0;
    }
    OnUpdate() {
        let currentTime = performance.now();
        let timeSinceGrabbedFocus = (currentTime - this.timeAtFocused) / milisecondsInSecond, timeSinceLastKeyPress = (currentTime - this.timeAtLastKeyPress) / milisecondsInSecond;
        let caretAnimationProgress = (timeSinceGrabbedFocus % caretAnimationDuration) / caretAnimationDuration;
        let isCurrentlyTyping = timeSinceLastKeyPress < durationThresholdForTyping, isCaretVisibleForAnimation = caretAnimationProgress < 0.5;
        let makeCaretVisible = this.isFocused && !this.isCaretOutOfBounds && (isCaretVisibleForAnimation || isCurrentlyTyping);
        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        this.UpdateScrollBar();
        requestAnimationFrame(() => { this.OnUpdate(); });
    }
}
