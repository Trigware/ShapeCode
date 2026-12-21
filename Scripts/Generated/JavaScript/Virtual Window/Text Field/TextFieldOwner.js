import * as Utils from "@Utils";
import { WindowElementAttribute } from "@Windows/VirtualWindowData.js";
import { LineSplitter, TextFieldTextStyle } from "./TextFieldLineSplitter.js";
import { TextFieldKeyPressManager } from "./TextFieldKeyPressManager.js";
const caretAnimationDuration = 1, durationThresholdForTyping = 0.35;
const selectedLineSegmentIndex = 1;
const minimumScrollBarHeight = 0.1;
const secondsUntilScrollBarColorLerpFinished = 0.5;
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
    timeAtScrollBarDragStarted = 0;
    timeAtScrollBarDragEnded = 0;
    previousScrollBarInteractionState = false;
    isFocused = false;
    lineSplitter = new LineSplitter();
    keyPressManager = new TextFieldKeyPressManager(this);
    isSelecting = false;
    isCaretOutOfBounds = false;
    selectionStartIndex = 0;
    cameraYPos = 0;
    cameraYOffset = 0;
    isDisposed = false;
    updateCallbackId = null;
    startedHoldingScrollBar = false;
    constructor(fieldElementData, fieldParent) {
        this.SetupFieldElements(fieldElementData, fieldParent);
        this.SetupTextFieldEvents();
    }
    SetupFieldElements(fieldElementData, fieldParent) {
        this.expressionTextField = Utils.CreateDiv("ExpressionTextField", fieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", fieldParent);
        this.textScrollBarContainer = Utils.CreateDiv("TextFieldScrollBarContainer", fieldParent);
        this.textScrollBar = Utils.CreateDiv("TextFieldScrollBar", this.textScrollBarContainer);
        this.textCaretElement = Utils.CreateElement("span", "ExpressionFieldCaret", this.expressionTextField);
        let defaultFieldText = fieldElementData.Get(WindowElementAttribute.Default);
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.expressionTextField);
        this.regularTextContainer = Utils.CreateDiv("ExpressionFieldTextContainer", this.expressionTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
    }
    SetupTextFieldEvents() {
        if (this.hiddenTextField === null)
            return;
        this.hiddenTextField.addEventListener("keydown", (event) => { this.keyPressManager.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("contextmenu", (event) => { event.preventDefault(); });
        this.hiddenTextField.addEventListener("copy", (event) => { this.keyPressManager.CopySelectedText(event); });
        this.hiddenTextField.addEventListener("paste", (event) => { this.keyPressManager.PasteSelectedText(event); });
        this.hiddenTextField.addEventListener("cut", (event) => { this.keyPressManager.CutSelectedText(event); });
        this.hiddenTextField.addEventListener("focus", () => { this.isFocused = true; this.timeAtFocused = performance.now(); });
        this.hiddenTextField.addEventListener("blur", () => { this.isFocused = false; });
    }
    OnUpdate() {
        let timeSinceGrabbedFocus = Utils.GetSecondsSince(this.timeAtFocused), timeSinceLastKeyPress = Utils.GetSecondsSince(this.keyPressManager.timeAtLastKeyPress);
        let caretAnimationProgress = (timeSinceGrabbedFocus % caretAnimationDuration) / caretAnimationDuration;
        let isCurrentlyTyping = timeSinceLastKeyPress < durationThresholdForTyping, isCaretVisibleForAnimation = caretAnimationProgress < 0.5;
        let makeCaretVisible = this.isFocused && !this.isCaretOutOfBounds && (isCaretVisibleForAnimation || isCurrentlyTyping);
        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        this.UpdateScrollBar();
        this.updateCallbackId = requestAnimationFrame(() => { this.OnUpdate(); });
    }
    Dispose() {
        if (this.isDisposed)
            return;
        this.isDisposed = true;
        if (this.updateCallbackId !== null)
            cancelAnimationFrame(this.updateCallbackId);
    }
    UpdateFieldContentElements() {
        if (this.regularTextContainer === null)
            return;
        this.regularTextContainer.replaceChildren();
        let maxLineCountInField = this.GetMaxLineCount();
        let lastLineIndex = Math.min(Math.ceil(this.cameraYPos + this.cameraYOffset + maxLineCountInField), this.lineSplitter.textSplitByLines.length);
        let selectionRange = this.GetSelectingRange();
        let lineBeginIndex = this.GetLineCharIndex(this.cameraYPos);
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
        Utils.SetProperty(this.regularTextContainer, "--text-offset", this.cameraYOffset.toString());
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
    UpdateScrollBar() {
        if (this.textScrollBar === null || this.textScrollBarContainer === null)
            return;
        let maxDisplayedLineCount = this.GetMaxLineCount(), currentLineCount = this.lineSplitter.textSplitByLines.length;
        let displayedPortion = currentLineCount === 0 ? 1 : maxDisplayedLineCount / currentLineCount;
        displayedPortion = Utils.Clamp(displayedPortion, minimumScrollBarHeight, 1);
        let areLinesPartiallyHidden = currentLineCount > maxDisplayedLineCount;
        let scrollBarContainerVisibilityStatus = areLinesPartiallyHidden ? "visible" : "hidden";
        Utils.SetProperty(this.textScrollBarContainer, "visibility", scrollBarContainerVisibilityStatus);
        Utils.SetProperty(this.textScrollBar, "--visible-text-portion", displayedPortion.toString());
        let isMouseInsideScrollBar = Utils.IsMouseInsideElement(this.textScrollBarContainer);
        let isHoldingLeftMouseButton = Utils.activeMouse.IsHeld(Utils.MouseButton.Left);
        let willHandleScrollBarInteraction = isHoldingLeftMouseButton && (isMouseInsideScrollBar || this.startedHoldingScrollBar);
        if (!isHoldingLeftMouseButton)
            this.startedHoldingScrollBar = false;
        if (willHandleScrollBarInteraction)
            this.HandleScrollBarInteraction();
        let maxCameraYPos = this.keyPressManager.GetMaxCameraY();
        let scrollBarPos = Utils.Clamp((this.cameraYPos + this.cameraYOffset) / maxCameraYPos, 0, 1);
        Utils.SetProperty(this.textScrollBar, "--scroll-bar-pos", scrollBarPos.toString());
        let timeSinceScrollBarDragStarted = Utils.GetSecondsSince(this.timeAtScrollBarDragStarted);
        if (!willHandleScrollBarInteraction)
            timeSinceScrollBarDragStarted = 0;
        let hasEndedScrollBarInteraction = !willHandleScrollBarInteraction && this.previousScrollBarInteractionState;
        if (hasEndedScrollBarInteraction)
            this.timeAtScrollBarDragEnded = performance.now();
        let timeSinceScrollBarDragEnded = Utils.GetSecondsSince(this.timeAtScrollBarDragEnded);
        let scrollBarTransitionValue = timeSinceScrollBarDragStarted / secondsUntilScrollBarColorLerpFinished;
        if (!willHandleScrollBarInteraction)
            scrollBarTransitionValue = 1 - timeSinceScrollBarDragEnded / secondsUntilScrollBarColorLerpFinished;
        scrollBarTransitionValue = Utils.Clamp(scrollBarTransitionValue, 0, 1);
        Utils.SetProperty(this.textScrollBar, "--color-transition-value", scrollBarTransitionValue.toString());
        this.previousScrollBarInteractionState = willHandleScrollBarInteraction;
    }
    HandleScrollBarInteraction() {
        if (this.textScrollBarContainer === null || this.textScrollBar === null)
            return;
        if (!this.startedHoldingScrollBar)
            this.timeAtScrollBarDragStarted = performance.now();
        this.startedHoldingScrollBar = true;
        let scrollBarContainerHeight = Utils.GetElementSize(this.textScrollBarContainer).y;
        let mouseToContainerRelativeY = Utils.GetRelativeMouseElementPos(this.textScrollBarContainer).y;
        let scrollBarMargin = Utils.GetPropertyPX(this.textScrollBar, "--margin-size");
        mouseToContainerRelativeY -= scrollBarMargin;
        scrollBarContainerHeight -= scrollBarMargin;
        let visibleTextPortion = Utils.GetNumericProperty(this.textScrollBar, "--visible-text-portion");
        let scrollBarDraggableHeight = scrollBarContainerHeight * (1 - visibleTextPortion / 2);
        let mouseContainerPortion = Math.max(mouseToContainerRelativeY / scrollBarDraggableHeight, 0);
        let scrollBarPos = mouseContainerPortion;
        scrollBarPos = Utils.Clamp(scrollBarPos, 0, 1);
        let maxCameraYPos = this.keyPressManager.GetMaxCameraY();
        let calculateCameraY = maxCameraYPos * scrollBarPos;
        this.cameraYPos = Math.floor(calculateCameraY);
        this.cameraYOffset = calculateCameraY - this.cameraYPos;
        this.keyPressManager.HandlePostKeyTyped();
    }
    GetCaretAbsoluteVectorPosition() {
        let currentCharacterCount = 0;
        let textLinesArr = this.lineSplitter.textSplitByLines;
        let lineCount = textLinesArr.length;
        for (let i = 0; i < lineCount; i++) {
            let currentLine = textLinesArr[i];
            let lineLength = currentLine.length;
            let charCountAfterLine = currentCharacterCount + lineLength;
            let relativeCaretPos = this.caretPosition - currentCharacterCount;
            let isCaretAtCurrentLine = relativeCaretPos >= 0 && relativeCaretPos <= lineLength;
            if (!isCaretAtCurrentLine) {
                currentCharacterCount = charCountAfterLine;
                continue;
            }
            let isAtLastCharInLine = relativeCaretPos === lineLength, isCaretLineLast = i === lineCount - 1;
            let forceNewline = isAtLastCharInLine && !isCaretLineLast;
            let newLineCaretPos = new Utils.Vec2(0, i + 1);
            if (forceNewline)
                return newLineCaretPos;
            let regularCaretPos = new Utils.Vec2(relativeCaretPos, i);
            return regularCaretPos;
        }
        return Utils.Vec2.Zero();
    }
    SetCaretPositionPX() {
        let textStyle = new TextFieldTextStyle(this);
        let absoluteCaretVecPos = this.GetCaretAbsoluteVectorPosition(), relativeCaretVecPos = absoluteCaretVecPos.Minus(0, this.cameraYPos);
        let maxLineCountInField = this.GetMaxLineCount();
        this.isCaretOutOfBounds = relativeCaretVecPos.y >= maxLineCountInField || relativeCaretVecPos.y < 0;
        let lineHeight = Utils.GetFromRootPX("--expression-field-line-height");
        let caretPosPX = new Utils.Vec2(0, relativeCaretVecPos.y * lineHeight);
        let lineCount = this.lineSplitter.textSplitByLines.length;
        let affectedLineContents = absoluteCaretVecPos.y < lineCount ? this.lineSplitter.textSplitByLines[absoluteCaretVecPos.y] : "";
        let lineUpToCaret = affectedLineContents.slice(0, absoluteCaretVecPos.x);
        caretPosPX.x = textStyle.GetTextWidth(lineUpToCaret);
        Utils.SetVectorPropertyPX(this.textCaretElement, "--caret-pos", caretPosPX);
    }
    GetLineText(lineNumber) {
        let textLinesArr = this.lineSplitter.textSplitByLines;
        let isLineOutOfBounds = lineNumber < 0 || lineNumber >= textLinesArr.length;
        return isLineOutOfBounds ? "" : textLinesArr[lineNumber];
    }
    GetLineCharIndex(lineNumber) {
        let currentCharacterCount = 0;
        let textLinesArr = this.lineSplitter.textSplitByLines;
        for (let i = 0; i < lineNumber; i++) {
            let isLineOutOfBounds = i >= textLinesArr.length;
            if (isLineOutOfBounds)
                break;
            let currentLine = textLinesArr[i];
            currentCharacterCount += currentLine.length;
        }
        return currentCharacterCount;
    }
}
