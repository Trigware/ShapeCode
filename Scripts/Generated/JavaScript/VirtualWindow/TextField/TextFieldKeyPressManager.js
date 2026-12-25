import * as Utils from "@Utils";
import { TextFieldTextStyle } from "./TextFieldLineSplitter.js";
const keysTiedToShortcutEvents = ['c', 'v', 'x'];
class TextAction {
    textField;
    constructor(textField) {
        this.textField = textField;
    }
    Undo() { this.textField.keyPressManager.undoActionStack.push(this); this.textField.caretPosition = this.UndoAction(); }
    Redo() { this.textField.keyPressManager.takenActions.push(this); this.textField.caretPosition = this.RedoAction(); }
}
class InsertionEvent extends TextAction {
    insertedText;
    replacedText;
    insertionStartIndex;
    constructor(textField, insertedText, replacedText, insertionStartIndex) {
        super(textField);
        this.insertedText = insertedText;
        this.replacedText = replacedText;
        this.insertionStartIndex = insertionStartIndex;
    }
    UndoAction() {
        this.textField.fieldText = Utils.ReplaceStrWith(this.textField.fieldText, this.insertionStartIndex, this.insertedText.length, this.replacedText);
        return this.insertionStartIndex + this.replacedText.length;
    }
    RedoAction() {
        this.textField.fieldText = Utils.ReplaceStrWith(this.textField.fieldText, this.insertionStartIndex, this.replacedText.length, this.insertedText);
        return this.insertionStartIndex + this.insertedText.length;
    }
}
class DeletionEvent extends TextAction {
    deletedText;
    deletionStartIndex;
    constructor(textField, deletedText, deletionStartIndex) {
        super(textField);
        this.deletedText = deletedText;
        this.deletionStartIndex = deletionStartIndex;
    }
    UndoAction() {
        this.textField.fieldText = Utils.InsertStr(this.textField.fieldText, this.deletionStartIndex, this.deletedText);
        return this.deletionStartIndex + this.deletedText.length;
    }
    RedoAction() {
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, this.deletionStartIndex, this.deletedText.length);
        return this.deletionStartIndex;
    }
}
export class TextFieldKeyPressManager {
    textField = null;
    timeAtLastKeyPress = 0;
    takenActions = [];
    undoActionStack = [];
    constructor(textField) { this.textField = textField; }
    OnKeyTyped(keyboardEvent) {
        if (this.textField === null)
            return;
        let caretLineBeforeKeyPress = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.HandleKeyboardEvent(keyboardEvent);
        this.DetectAndHandleCameraChanges(caretLineBeforeKeyPress);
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
                if (!this.textField.isInlined)
                    this.AppendStrToField('\n');
                return;
            case "ArrowLeft":
                this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey);
                return;
            case "ArrowRight":
                this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey);
                return;
        }
        let isUndoing = keyboardEvent.ctrlKey && keyboardEvent.key === 'z', isRedoing = keyboardEvent.ctrlKey && keyboardEvent.key === 'y';
        let isTextActionEvent = isUndoing || isRedoing;
        if (isTextActionEvent)
            this.HandleTextActionEvent(isUndoing);
    }
    HandleTextActionEvent(isUndoing) {
        let actionStack = isUndoing ? this.takenActions : this.undoActionStack;
        if (actionStack.length === 0)
            return;
        let latestAction = actionStack.pop();
        if (isUndoing)
            latestAction.Undo();
        else
            latestAction.Redo();
    }
    AddTextActionEvent(textAction) { this.takenActions.push(textAction); }
    HandlePostKeyTyped() {
        if (this.textField === null)
            return;
        let isContentEmpty = this.textField.fieldText.length === 0;
        Utils.SetProperty(this.textField.defaultTextContainer, "display", isContentEmpty ? "inline-block" : "none");
        this.timeAtLastKeyPress = performance.now();
        this.textField.UpdateFieldContentElements();
        this.textField.SetCaretPositionPX();
    }
    DetectAndHandleCameraChanges(caretLineBeforeKeyPress) {
        if (this.textField === null || this.textField.textFieldParent === null)
            return;
        this.textField.lineSplitter.UpdateTextSplitByLines(this.textField);
        let caretLineAfterKeyPress = this.textField.GetCaretAbsoluteVectorPosition().y;
        let caretLineDiff = caretLineAfterKeyPress - caretLineBeforeKeyPress;
        let horizonzallyOverflownGlyphsCount = this.GetHorizontallyOverflownGlyphsCount();
        this.UpdateCameraHorizontalPos(horizonzallyOverflownGlyphsCount);
        if (caretLineDiff === 0)
            return;
        let relativeCaretYPos = caretLineAfterKeyPress - this.textField.cameraPos.y;
        let maxVisibleLineCount = this.textField.GetMaxLineCount();
        let moveCameraDownwards = Math.sign(caretLineDiff) === 1;
        let willMoveCamera = moveCameraDownwards && relativeCaretYPos >= maxVisibleLineCount || !moveCameraDownwards && relativeCaretYPos < 0;
        if (willMoveCamera)
            this.UpdateCameraVerticalPos(caretLineDiff);
        this.UpdateCameraVerticalPos();
    }
    GetHorizontallyOverflownGlyphsCount() {
        if (this.textField === null || !this.textField.isInlined)
            return 0;
        let cameraXPos = this.textField.cameraPos.x, caretPos = this.textField.caretPosition;
        let caretToCameraDiff = caretPos - cameraXPos;
        let isCaretBeforeField = caretToCameraDiff < 0;
        if (isCaretBeforeField)
            return caretToCameraDiff;
        let textStyle = new TextFieldTextStyle(this.textField);
        let visibleTextUpToCaret = this.textField.fieldText.substring(cameraXPos, caretPos);
        let upToCaretWidth = textStyle.GetTextWidth(visibleTextUpToCaret);
        let textFieldWidth = Utils.GetPropertyPX(this.textField.textFieldParent, "--field-size-x");
        let isCaretAfterField = upToCaretWidth > textFieldWidth;
        if (!isCaretAfterField)
            return 0;
        for (let textEndIndex = 1; textEndIndex <= visibleTextUpToCaret.length; textEndIndex++) {
            let currentSectionText = visibleTextUpToCaret.substring(0, textEndIndex);
            let currentSectionWidth = textStyle.GetTextWidth(currentSectionText);
            let hasCurrentSectionExceededFieldBounds = currentSectionWidth > textFieldWidth;
            if (!hasCurrentSectionExceededFieldBounds)
                continue;
            let textLengthDiff = visibleTextUpToCaret.length - currentSectionText.length;
            return textLengthDiff + 1;
        }
        return 0;
    }
    UpdateCameraPos(cameraDiff = Utils.Vec2.Zero()) {
        this.UpdateCameraHorizontalPos(cameraDiff.x);
        this.UpdateCameraVerticalPos(cameraDiff.y);
    }
    UpdateCameraHorizontalPos(cameraDiff = 0) {
        if (this.textField === null)
            return;
        let updatedCameraX = this.textField.cameraPos.x + cameraDiff;
        let textStyle = new TextFieldTextStyle(this.textField);
        let textFieldWidth = Utils.GetPropertyPX(this.textField.textFieldParent, "--field-size-x");
        let currentSegmentWidth = 0, maximumCameraX = 0;
        for (let i = this.textField.fieldText.length - 1; i >= 0; i--) {
            let ch = this.textField.fieldText[i];
            let currentCharWidth = textStyle.GetTextWidth(ch);
            currentSegmentWidth += currentCharWidth;
            let hasSegmentExceededWidth = currentSegmentWidth > textFieldWidth;
            if (!hasSegmentExceededWidth)
                continue;
            maximumCameraX = i + 1;
            break;
        }
        this.textField.cameraPos.x = Utils.Clamp(updatedCameraX, 0, maximumCameraX);
    }
    UpdateCameraVerticalPos(cameraDiff = 0) {
        if (this.textField === null)
            return;
        let maxCameraYPos = this.GetMaxCameraY();
        let summedCameraY = Utils.Clamp(this.textField.cameraPos.y + this.textField.cameraOffset.y + cameraDiff, 0, maxCameraYPos);
        this.textField.cameraPos.y = Math.floor(summedCameraY);
        this.textField.cameraOffset.y = Utils.Fract(summedCameraY);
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
            let selectionRange = this.textField.GetSelectingRange();
            let deletedText = this.textField.fieldText.substring(selectionRange.x, selectionRange.y);
            let deletionEvent = new DeletionEvent(this.textField, deletedText, selectionRange.x);
            this.AddTextActionEvent(deletionEvent);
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
        if (this.textField.isInlined)
            pastedText = pastedText.replace('\n', "").replace('\r', "");
        let replacedText = "";
        let selectingRange = this.textField.GetSelectingRange();
        if (this.textField.isSelecting)
            replacedText = this.textField.fieldText.substring(selectingRange.x, selectingRange.y);
        let pasteStartIndex = this.textField.isSelecting ? selectingRange.x : this.textField.caretPosition;
        let pasteEvent = new InsertionEvent(this.textField, pastedText, replacedText, pasteStartIndex);
        this.AddTextActionEvent(pasteEvent);
        let caretLineBeforePaste = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.AppendStrToField(pastedText);
        this.DetectAndHandleCameraChanges(caretLineBeforePaste);
        this.HandlePostKeyTyped();
    }
    CutSelectedText(event) {
        if (this.textField === null)
            return;
        let caretLineBeforeCut = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.CopySelectedText(event);
        this.HandleDeletionKeyPress();
        this.DetectAndHandleCameraChanges(caretLineBeforeCut);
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
