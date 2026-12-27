import * as Utils from "@Utils";
import { LineSplitter, TextFieldTextStyle } from "./TextFieldLineSplitter.js";
import { TextFieldKeyPressManager } from "./TextFieldKeyPressManager.js";
const caretAnimationDuration = 1, durationThresholdForCaretVisiblity = 0.35;
const selectedLineSegmentIndex = 1;
const minimumScrollBarHeight = 0.1;
const secondsUntilScrollBarColorLerpFinished = 0.5;
const scrollingMagnitude = 0.6;
const textFieldDefaultLineCount = 7;
const inlinedTextFieldPadding = 1;
const textOffsetYCorrection = -1.5;
export class TextField {
    customTextField = null;
    hiddenTextField = null;
    textScrollBarContainer = null;
    defaultTextContainer = null;
    regularTextContainer = null;
    textCaretElement = null;
    textScrollBar = null;
    textFieldParent = null;
    fieldText = "";
    caretPosition = 0;
    timeAtFocused = 0;
    timeAtScrollBarDragStarted = 0;
    timeAtScrollBarDragEnded = 0;
    timeAtLastCaretDragged = 0;
    previousScrollBarInteractionState = false;
    isFocused = false;
    lineSplitter = new LineSplitter();
    keyPressManager = new TextFieldKeyPressManager(this);
    isSelecting = false;
    isCaretOutOfBounds = false;
    selectionStartIndex = 0;
    cameraPos = Utils.Vec2.Zero();
    cameraOffset = Utils.Vec2.Zero();
    isDisposed = false;
    updateCallbackId = null;
    startedHoldingScrollBar = false;
    isInlined = false;
    constructor(fieldElementData, fieldParent, textFieldPosition, isFieldInlined) {
        this.isInlined = isFieldInlined;
        this.SetupFieldElements(fieldElementData, fieldParent, textFieldPosition);
        this.SetupTextFieldEvents();
    }
    SetupFieldElements(fieldElementData, fieldParent, textFieldPosition) {
        this.textFieldParent = Utils.CreateDiv("TextFieldContainer", fieldParent);
        this.textFieldParent.addEventListener("click", (event) => { event.preventDefault(); });
        Utils.SetVectorPropertyPX(this.textFieldParent, "--additional-offset", textFieldPosition);
        this.SetFieldSize();
        this.customTextField = Utils.CreateDiv("CustomTextField", this.textFieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", this.textFieldParent);
        this.textScrollBarContainer = Utils.CreateDiv("TextFieldScrollBarContainer", this.textFieldParent);
        this.textScrollBar = Utils.CreateDiv("TextFieldScrollBar", this.textScrollBarContainer);
        this.textCaretElement = Utils.CreateElement("span", "TextFieldCaret", this.customTextField);
        let defaultFieldText = fieldElementData.textContent.ToString();
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.customTextField);
        this.regularTextContainer = Utils.CreateDiv("CustomFieldLinesContainer", this.customTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
    }
    SetFieldSize() {
        let textFieldLineHeight = Utils.GetFromRootPX("--text-field-line-height");
        let textFieldLineCount = this.isInlined ? 1 : textFieldDefaultLineCount;
        let textFieldMainHeight = textFieldLineCount * textFieldLineHeight;
        let textFieldActualHeight = textFieldMainHeight;
        let fieldUsedInlinePadding = this.isInlined ? inlinedTextFieldPadding : 0;
        Utils.SetPropertyPX(this.textFieldParent, "--inline-field-padding-y", fieldUsedInlinePadding);
        let textFieldPaddingSize = Utils.GetFromRootPX("--text-field-padding-y"), textFieldBorderSize = Utils.GetFromRootPX("--text-field-border-size");
        textFieldActualHeight += textFieldPaddingSize + textFieldBorderSize + fieldUsedInlinePadding * 2;
        let textOffsetForVerticalCenter = (textFieldActualHeight - textFieldMainHeight) / 2;
        textOffsetForVerticalCenter += textOffsetYCorrection;
        if (!this.isInlined)
            textOffsetForVerticalCenter = 0;
        Utils.SetPropertyPX(this.textFieldParent, "--text-y-offset", textOffsetForVerticalCenter);
        Utils.SetPropertyPX(this.textFieldParent, "--field-size-y", textFieldActualHeight);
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
        this.hiddenTextField.addEventListener("blur", () => { this.isFocused = false; this.isSelecting = false; this.UpdateFieldContentElements(); });
    }
    OnUpdate() {
        let timeSinceGrabbedFocus = Utils.GetSecondsSince(this.timeAtFocused), timeSinceLastKeyPress = Utils.GetSecondsSince(this.keyPressManager.timeAtLastKeyPress), timeSinceLastCaretDragged = Utils.GetSecondsSince(this.timeAtLastCaretDragged);
        let caretAnimationProgress = (timeSinceGrabbedFocus % caretAnimationDuration) / caretAnimationDuration;
        let isCurrentlyTyping = timeSinceLastKeyPress < durationThresholdForCaretVisiblity, hasCaretBeenDraggedRecently = timeSinceLastCaretDragged < durationThresholdForCaretVisiblity, isCaretVisibleForAnimation = caretAnimationProgress < 0.5;
        let isCaretInRegularState = this.isFocused && !this.isCaretOutOfBounds, shouldCaretBeSeen = isCaretVisibleForAnimation || isCurrentlyTyping || hasCaretBeenDraggedRecently;
        let makeCaretVisible = isCaretInRegularState && shouldCaretBeSeen;
        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        this.UpdateScrollBar();
        this.HandleMouseWheelScrolling();
        if (Utils.inputManager.IsHeld(Utils.MouseButton.Left))
            this.HandleMouseInteraction();
        this.updateCallbackId = requestAnimationFrame(() => { this.OnUpdate(); });
    }
    Dispose() {
        if (this.isDisposed)
            return;
        this.isDisposed = true;
        if (this.updateCallbackId !== null)
            cancelAnimationFrame(this.updateCallbackId);
    }
    GetSize() {
        if (this.textFieldParent === null)
            return Utils.Vec2.Zero();
        let textFieldSize = Utils.Vec2.Zero();
        let textFieldHeight = Utils.GetPropertyPX(this.textFieldParent, "--field-size-y"), textFieldVerticalPadding = Utils.GetFromRootPX("--text-field-padding-y"), textFieldBorderSize = Utils.GetFromRootPX("--text-field-border-size"), textFieldBottomMargin = Utils.GetFromRootPX("--text-field-bottom-margin-size");
        let fieldUsedInlinePadding = this.isInlined ? inlinedTextFieldPadding : 0;
        textFieldSize.y = textFieldHeight + (textFieldVerticalPadding + textFieldBorderSize) * 2 + textFieldBottomMargin;
        textFieldSize.y += fieldUsedInlinePadding * 2;
        return textFieldSize;
    }
    UpdateFieldContentElements() {
        if (this.regularTextContainer === null)
            return;
        this.regularTextContainer.replaceChildren();
        let maxLineCountInField = this.GetMaxLineCount();
        let summedCameraY = this.cameraPos.y + this.cameraOffset.y;
        let roundedLastLineIndex = Math.ceil(summedCameraY + maxLineCountInField);
        let usedLastLineIndex = Math.min(roundedLastLineIndex, this.lineSplitter.textSplitByLines.length);
        let selectionRange = this.GetSelectingRange();
        let lineBeginIndex = this.GetLineCharIndex(this.cameraPos.y);
        for (let i = this.cameraPos.y; i < usedLastLineIndex; i++) {
            let currentLine = this.lineSplitter.textSplitByLines[i];
            currentLine = currentLine.replace('\n', ' ');
            let lineSinceFieldBegin = currentLine.substring(this.cameraPos.x);
            let customTextFieldLine = Utils.CreateDiv("CustomTextFieldLine", this.regularTextContainer);
            let lineSelectStart = Utils.Clamp(selectionRange.x - lineBeginIndex - this.cameraPos.x, 0, lineSinceFieldBegin.length), lineSelectEnd = Utils.Clamp(selectionRange.y - lineBeginIndex - this.cameraPos.x, 0, lineSinceFieldBegin.length);
            let lineSegmentsArray = [
                lineSinceFieldBegin.slice(0, lineSelectStart),
                lineSinceFieldBegin.slice(lineSelectStart, lineSelectEnd),
                lineSinceFieldBegin.slice(lineSelectEnd)
            ];
            if (!this.isSelecting)
                lineSegmentsArray = [lineSinceFieldBegin];
            for (let i = 0; i < lineSegmentsArray.length; i++) {
                let lineSegmentAsStr = lineSegmentsArray[i];
                if (lineSegmentAsStr.length === 0)
                    continue;
                let currentSegmentClass = i === selectedLineSegmentIndex ? "CustomTextFieldSelectedText" : "";
                let currentSegmentSpan = Utils.CreateElement("span", currentSegmentClass, customTextFieldLine);
                currentSegmentSpan.textContent = lineSegmentAsStr;
            }
            lineBeginIndex += lineSinceFieldBegin.length;
        }
        Utils.SetProperty(this.regularTextContainer, "--camera-y-offset", this.cameraOffset.y.toString());
        this.SetCaretPositionPX();
    }
    GetSelectingRange() {
        let selectingRange = new Utils.Vec2(Math.min(this.selectionStartIndex, this.caretPosition), Math.max(this.selectionStartIndex, this.caretPosition));
        if (!this.isSelecting)
            selectingRange = Utils.Vec2.Zero();
        return selectingRange;
    }
    GetMaxLineCount() {
        let lineHeight = Utils.GetFromRootPX("--text-field-line-height");
        let textFieldHeight = Utils.GetPropertyPX(this.customTextField, "--field-size-y");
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
        if (!areLinesPartiallyHidden)
            return;
        Utils.SetProperty(this.textScrollBar, "--visible-text-portion", displayedPortion.toString());
        let isMouseInsideScrollBar = Utils.IsMouseInsideElement(this.textScrollBarContainer);
        let isHoldingLeftMouseButton = Utils.inputManager.IsHeld(Utils.MouseButton.Left);
        let willHandleScrollBarInteraction = isHoldingLeftMouseButton && (isMouseInsideScrollBar || this.startedHoldingScrollBar);
        if (!isHoldingLeftMouseButton)
            this.startedHoldingScrollBar = false;
        if (willHandleScrollBarInteraction)
            this.HandleScrollBarInteraction();
        let maxCameraYPos = this.keyPressManager.GetMaxCameraY();
        let summedCameraY = this.cameraPos.y + this.cameraOffset.y;
        let scrollBarPos = Utils.Clamp(summedCameraY / maxCameraYPos, 0, 1);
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
    HandleMouseWheelScrolling() {
        if (!this.isFocused)
            return;
        let scrollDir = Utils.inputManager.GetScrollDir().y * scrollingMagnitude;
        this.keyPressManager.UpdateCameraPos(new Utils.Vec2(0, scrollDir));
    }
    HandleMouseInteraction() {
        if (this.customTextField === null || !this.isFocused)
            return;
        let relativeMousePos = Utils.GetRelativeMouseElementPos(this.customTextField);
        this.MoveCameraWithMouse(relativeMousePos);
        let clickedCaretPosVec = this.GetClickedVecCaretPos(relativeMousePos);
        let clickedCaretLinearPos = this.ConvertVecCaretPosToLinear(clickedCaretPosVec);
        if (!this.isSelecting)
            this.selectionStartIndex = this.caretPosition;
        let hasCaretMoved = clickedCaretLinearPos !== this.caretPosition;
        this.caretPosition = clickedCaretLinearPos;
        let hasTappedWithMouse = Utils.inputManager.IsTapped(Utils.MouseButton.Left), isHoldingShiftButton = Utils.inputManager.IsHeld(Utils.ResolvedKey.Shift);
        let resetSelectionStart = hasTappedWithMouse && !isHoldingShiftButton;
        if (hasTappedWithMouse)
            this.isSelecting = true;
        if (resetSelectionStart)
            this.selectionStartIndex = this.caretPosition;
        let hasTextFieldUpdated = hasCaretMoved || resetSelectionStart;
        if (hasCaretMoved)
            this.keyPressManager.AddCurrentTextAction();
        if (hasTextFieldUpdated) {
            this.timeAtLastCaretDragged = performance.now();
            this.UpdateFieldContentElements();
        }
    }
    MoveCameraWithMouse(mousePos) {
        if (this.customTextField === null)
            return;
        let containerSize = Utils.GetElementSize(this.customTextField);
        let isInsideContainerX = mousePos.x >= 0 && mousePos.x <= containerSize.x, isInsideContainerY = mousePos.y >= 0 && mousePos.y <= containerSize.y;
        let cameraDiffDirection = Utils.Vec2.Zero();
        if (!isInsideContainerX)
            cameraDiffDirection.x = mousePos.x < 0 ? -1 : 1;
        if (!isInsideContainerY)
            cameraDiffDirection.y = mousePos.y < 0 ? -1 : 1;
        let actualCameraDiff = cameraDiffDirection.Times(scrollingMagnitude);
        this.keyPressManager.UpdateCameraPos(actualCameraDiff);
    }
    GetClickedVecCaretPos(mousePos) {
        let textLineHeight = Utils.GetFromRootPX("--text-field-line-height");
        let totalLineCount = this.lineSplitter.textSplitByLines.length;
        let clickedCaretPosition = Utils.Vec2.Zero();
        let mouseYOffset = this.cameraPos.y * textLineHeight;
        let offsetedMousePosY = mousePos.y + mouseYOffset;
        let actualClickedLineIndex = Math.floor(offsetedMousePosY / textLineHeight);
        clickedCaretPosition.y = Utils.Clamp(actualClickedLineIndex, 0, totalLineCount - 1);
        let clickedLineText = this.GetLineText(clickedCaretPosition.y);
        let textFieldStyle = new TextFieldTextStyle(this);
        clickedCaretPosition.x = clickedLineText.length;
        let cameraXPos = this.cameraPos.x;
        for (let i = cameraXPos; i <= clickedLineText.length; i++) {
            let currentSubstr = clickedLineText.slice(cameraXPos, i);
            let currentSubstrWidth = textFieldStyle.GetTextWidth(currentSubstr);
            let cursorIsAfterSubstr = currentSubstrWidth - mousePos.x > 0;
            if (!cursorIsAfterSubstr)
                continue;
            let isCursorBehindLine = i <= cameraXPos;
            if (isCursorBehindLine) {
                clickedCaretPosition.x = cameraXPos;
                break;
            }
            let currentGlyph = clickedLineText[i - 1];
            let currentGlyphWidth = textFieldStyle.GetTextWidth(currentGlyph);
            let lineUpToMidpointWidth = currentSubstrWidth - currentGlyphWidth / 2;
            let mouseDiffFromMidpoint = mousePos.x - lineUpToMidpointWidth;
            clickedCaretPosition.x = i;
            let isCloserToPreviousGlyph = mouseDiffFromMidpoint < 0;
            if (isCloserToPreviousGlyph)
                clickedCaretPosition.x--;
            break;
        }
        return clickedCaretPosition;
    }
    ConvertVecCaretPosToLinear(caretVecPos) {
        let currentCharacterCount = 0;
        let totalLineCount = this.lineSplitter.textSplitByLines.length;
        for (let i = 0; i <= caretVecPos.y; i++) {
            let currentLine = this.GetLineText(i);
            let isAtLastCaretLine = i === caretVecPos.y, isAtLastTotalLine = i === totalLineCount - 1;
            let currentLineLength = currentLine.length;
            if (!isAtLastCaretLine) {
                currentCharacterCount += currentLineLength;
                continue;
            }
            let maximumAppendedCharCount = isAtLastTotalLine ? currentLineLength : currentLineLength - 1;
            let appendedCharCount = Math.min(caretVecPos.x, maximumAppendedCharCount);
            currentCharacterCount += appendedCharCount;
            break;
        }
        return currentCharacterCount;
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
        scrollBarContainerHeight -= scrollBarMargin * 2;
        let visibleTextPortion = Utils.GetNumericProperty(this.textScrollBar, "--visible-text-portion"), mouseContainerPortion = mouseToContainerRelativeY / scrollBarContainerHeight, halfVisiblePortion = visibleTextPortion / 2;
        let distToScrollBegin = Math.max(mouseContainerPortion - halfVisiblePortion, 0);
        let scrollBarPos = distToScrollBegin / (1 - visibleTextPortion);
        scrollBarPos = Utils.Clamp(scrollBarPos, 0, 1);
        let maxCameraYPos = this.keyPressManager.GetMaxCameraY();
        let calculateCameraY = maxCameraYPos * scrollBarPos;
        this.cameraPos.y = Math.floor(calculateCameraY);
        this.cameraOffset.y = calculateCameraY - this.cameraPos.y;
        this.UpdateFieldContentElements();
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
        let absoluteCaretVecPos = this.GetCaretAbsoluteVectorPosition(), relativeCaretVecPos = absoluteCaretVecPos.Minus(0, this.cameraPos.y + this.cameraOffset.y);
        let maxLineCountInField = this.GetMaxLineCount();
        this.isCaretOutOfBounds = relativeCaretVecPos.y >= maxLineCountInField || relativeCaretVecPos.y < 0;
        let lineHeight = Utils.GetFromRootPX("--text-field-line-height");
        let caretPosPX = new Utils.Vec2(0, relativeCaretVecPos.y * lineHeight);
        let lineCount = this.lineSplitter.textSplitByLines.length;
        let affectedLineContents = absoluteCaretVecPos.y < lineCount ? this.lineSplitter.textSplitByLines[absoluteCaretVecPos.y] : "";
        let visibleTextUpToCaret = affectedLineContents.slice(this.cameraPos.x, absoluteCaretVecPos.x);
        caretPosPX.x = textStyle.GetTextWidth(visibleTextUpToCaret);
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
