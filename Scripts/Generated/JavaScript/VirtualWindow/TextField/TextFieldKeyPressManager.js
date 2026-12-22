import * as Utils from "@Utils";
const keysTiedToShortcutEvents = ['c', 'v', 'x'];
export class TextFieldKeyPressManager {
    textField = null;
    timeAtLastKeyPress = 0;
    constructor(textField) { this.textField = textField; }
    OnKeyTyped(keyboardEvent) {
        if (this.textField === null)
            return;
        let caretLineBeforeKeyPress = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.HandleKeyboardEvent(keyboardEvent);
        this.HandleCaretLineBehaviour(caretLineBeforeKeyPress);
        this.HandlePostKeyTyped();
    }
    HandleKeyboardEvent(keyboardEvent) {
        if (this.textField === null)
            return;
        let keyAsStr = keyboardEvent.key;
        let isKeyGlyph = keyAsStr.length === 1 && !keyboardEvent.ctrlKey && !keyboardEvent.altKey && !keyboardEvent.metaKey;
        let isShortcutKeyPressed = keyboardEvent.ctrlKey || keyboardEvent.metaKey;
        let isKeyEventHandledEvent = keysTiedToShortcutEvents.includes(keyAsStr) && isShortcutKeyPressed;
        if (!isKeyEventHandledEvent)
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
            case "ArrowLeft":
                this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey);
                return;
            case "ArrowRight":
                this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey);
                return;
        }
    }
    HandlePostKeyTyped() {
        if (this.textField === null)
            return;
        let isContentEmpty = this.textField.fieldText.length === 0;
        Utils.SetProperty(this.textField.defaultTextContainer, "display", isContentEmpty ? "inline" : "none");
        this.timeAtLastKeyPress = performance.now();
        this.textField.UpdateFieldContentElements();
        this.textField.SetCaretPositionPX();
    }
    HandleCaretLineBehaviour(caretLineBeforeKeyPress) {
        if (this.textField === null)
            return;
        this.textField.lineSplitter.UpdateTextSplitByLines(this.textField);
        let caretLineAfterKeyPress = this.textField.GetCaretAbsoluteVectorPosition().y;
        let caretLineDiff = caretLineAfterKeyPress - caretLineBeforeKeyPress;
        if (caretLineDiff === 0)
            return;
        let relativeCaretYPos = caretLineAfterKeyPress - this.textField.cameraYPos;
        let maxVisibleLineCount = this.textField.GetMaxLineCount();
        let moveCameraDownwards = Math.sign(caretLineDiff) === 1;
        let willMoveCamera = moveCameraDownwards && relativeCaretYPos >= maxVisibleLineCount || !moveCameraDownwards && relativeCaretYPos < 0;
        if (willMoveCamera)
            this.UpdateCameraYPos(caretLineDiff);
        this.UpdateCameraYPos();
    }
    UpdateCameraYPos(cameraDiff = 0) {
        if (this.textField === null)
            return;
        let maxCameraYPos = this.GetMaxCameraY();
        let summedCameraY = Utils.Clamp(this.textField.cameraYPos + this.textField.cameraYOffset + cameraDiff, 0, maxCameraYPos);
        this.textField.cameraYPos = Math.floor(summedCameraY);
        this.textField.cameraYOffset = Utils.Fract(summedCameraY);
        this.HandlePostKeyTyped();
    }
    GetMaxCameraY() {
        if (this.textField === null)
            return 0;
        let maxVisibleLineCount = this.textField.GetMaxLineCount();
        let totalLineCount = this.textField.lineSplitter.textSplitByLines.length;
        let maxCameraYPos = Math.max(totalLineCount - maxVisibleLineCount, 0);
        return maxCameraYPos;
    }
    HandleHorizontalArrowKeyPress(isLeftArrow, isShiftPressed) {
        if (this.textField === null)
            return;
        let latestSelectionRange = this.textField.GetSelectingRange();
        let caretOffset = isLeftArrow ? -1 : 1;
        this.MoveCaret(caretOffset, isShiftPressed);
        let hasStoppedSelecting = !isShiftPressed && this.textField.isSelecting;
        if (!hasStoppedSelecting)
            return;
        this.ResetSelection();
        this.textField.caretPosition = isLeftArrow ? latestSelectionRange.x : latestSelectionRange.y;
    }
    HandleDeletionKeyPress(pressedBackspace = true) {
        if (this.textField === null)
            return;
        if (this.textField.isSelecting) {
            this.RemoveSelectedText();
            return;
        }
        let caretOffset = pressedBackspace ? -1 : 0, deletionOffset = caretOffset;
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, this.textField.caretPosition + deletionOffset);
        this.MoveCaret(caretOffset, false);
    }
    MoveCaret(positionOffset, isShiftPressed = false) {
        if (this.textField === null)
            return;
        let prevCaretPos = this.textField.caretPosition;
        this.textField.caretPosition = Utils.Clamp(this.textField.caretPosition + positionOffset, 0, this.textField.fieldText.length);
        let hasSelectionStarted = isShiftPressed && !this.textField.isSelecting;
        if (!hasSelectionStarted)
            return;
        this.textField.selectionStartIndex = prevCaretPos;
        this.textField.isSelecting = true;
    }
    ResetSelection() {
        if (this.textField === null)
            return;
        this.textField.isSelecting = false;
        this.textField.selectionStartIndex = 0;
    }
    CopySelectedText(event) {
        if (this.textField === null)
            return;
        event.preventDefault();
        let selectedRange = this.textField.GetSelectingRange();
        let copiedText = this.textField.fieldText.slice(selectedRange.x, selectedRange.y);
        if (copiedText.length > 0)
            event.clipboardData?.setData("text/plain", copiedText);
    }
    PasteSelectedText(event) {
        if (this.textField === null)
            return;
        event.preventDefault();
        let pastedText = event.clipboardData?.getData("text/plain") ?? "";
        let caretLineBeforePaste = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.AppendStrToField(pastedText);
        this.HandleCaretLineBehaviour(caretLineBeforePaste);
        this.HandlePostKeyTyped();
    }
    CutSelectedText(event) {
        if (this.textField === null)
            return;
        let caretLineBeforeCut = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.CopySelectedText(event);
        this.HandleDeletionKeyPress();
        this.HandleCaretLineBehaviour(caretLineBeforeCut);
        this.HandlePostKeyTyped();
    }
    SelectAllText() {
        if (this.textField === null)
            return;
        this.textField.isSelecting = true;
        this.textField.selectionStartIndex = 0;
        this.textField.caretPosition = this.textField.fieldText.length;
    }
    AppendStrToField(appendedStr) {
        if (this.textField === null)
            return;
        if (this.textField.isSelecting)
            this.RemoveSelectedText();
        this.textField.fieldText = Utils.InsertStr(this.textField.fieldText, this.textField.caretPosition, appendedStr);
        this.MoveCaret(appendedStr.length);
    }
    RemoveSelectedText() {
        if (this.textField === null)
            return;
        let selectingRange = this.textField.GetSelectingRange();
        let selectionLength = selectingRange.y - selectingRange.x;
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, selectingRange.x, selectionLength);
        this.textField.caretPosition = selectingRange.x;
        this.ResetSelection();
    }
}
