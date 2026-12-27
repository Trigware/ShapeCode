import * as Utils from "@Utils";
import { TextFieldTextStyle } from "./TextFieldLineSplitter.js";
const keysTiedToShortcutEvents = ['c', 'v', 'x'];
class TextAction {
    textField;
    actionStartIndex;
    wasSelecting;
    constructor(textField, actionStartIndex, wasSelecting) {
        this.textField = textField;
        this.actionStartIndex = actionStartIndex;
        this.wasSelecting = wasSelecting;
    }
    Undo() { this.textField.keyPressManager.undoneActionsStack.push(this); this.textField.caretPosition = this.UndoAction(); }
    Redo() { this.textField.keyPressManager.takenActions.push(this); this.textField.caretPosition = this.RedoAction(); }
}
class InsertionEvent extends TextAction {
    insertedText;
    replacedText;
    constructor(textField, insertedText = "", replacedText = "", insertionStartIndex = 0, isSelected = false) {
        super(textField, insertionStartIndex, isSelected);
        this.insertedText = insertedText;
        this.replacedText = replacedText;
    }
    UndoAction() {
        this.textField.fieldText = Utils.ReplaceStrWith(this.textField.fieldText, this.actionStartIndex, this.insertedText.length, this.replacedText);
        return this.actionStartIndex + this.replacedText.length;
    }
    RedoAction() {
        this.textField.fieldText = Utils.ReplaceStrWith(this.textField.fieldText, this.actionStartIndex, this.replacedText.length, this.insertedText);
        return this.actionStartIndex + this.insertedText.length;
    }
}
class DeletionEvent extends TextAction {
    deletedText;
    constructor(textField, deletedText = "", deletionStartIndex = 0, isSelected = false) {
        super(textField, deletionStartIndex, isSelected);
        this.deletedText = deletedText;
    }
    UndoAction() {
        this.textField.fieldText = Utils.InsertStr(this.textField.fieldText, this.actionStartIndex, this.deletedText);
        return this.actionStartIndex + this.deletedText.length;
    }
    RedoAction() {
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, this.actionStartIndex, this.deletedText.length);
        return this.actionStartIndex;
    }
}
const textActionSplitKeys = [Utils.ResolvedKey.Space, Utils.ResolvedKey.Enter];
export class TextFieldKeyPressManager {
    textField = null;
    timeAtLastKeyPress = 0;
    takenActions = [];
    undoneActionsStack = [];
    currentTextAction = null;
    previousKeyPress = Utils.ResolvedKey.Unknown;
    constructor(textField) { this.textField = textField; }
    OnKeyTyped(keyboardEvent) {
        if (this.textField === null)
            return;
        let caretLineBeforeKeyPress = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.HandleKeyboardEvent(keyboardEvent);
        this.DetectAndHandleCameraChanges(caretLineBeforeKeyPress);
        this.HandlePostKeyTyped();
        this.previousKeyPress = Utils.GetResolvedKeyFromKeyboardEvent(keyboardEvent);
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
            this.OnRegularKeyPress(keyboardEvent);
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
                    this.OnRegularKeyPress(keyboardEvent);
                return;
            case "ArrowLeft":
                this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey);
                return;
            case "ArrowRight":
                this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey);
                return;
        }
        let isUndoing = keyboardEvent.ctrlKey && keyboardEvent.key === 'z', isRedoing = keyboardEvent.ctrlKey && keyboardEvent.key === 'y';
        let isTextHistoryEvent = isUndoing || isRedoing;
        if (isTextHistoryEvent)
            this.HandleTextHistoryEvent(isUndoing);
    }
    OnRegularKeyPress(keyboardEvent) {
        if (this.textField === null)
            return;
        if (!(this.currentTextAction instanceof InsertionEvent))
            this.AddCurrentTextAction();
        if (this.currentTextAction === null)
            this.CreateNewInsertionEvent();
        if (!(this.currentTextAction instanceof InsertionEvent))
            return;
        let currentPressedKey = Utils.GetResolvedKeyFromKeyboardEvent(keyboardEvent);
        let keyAsStr = keyboardEvent.key;
        if (keyAsStr.length > 1)
            keyAsStr = Utils.GetPrintedChar(currentPressedKey);
        let pressedActionSplittingKey = textActionSplitKeys.includes(currentPressedKey);
        let hasPressedKeyChanged = currentPressedKey !== this.previousKeyPress;
        let currentInsertedText = this.currentTextAction.insertedText;
        let splitTextAction = pressedActionSplittingKey && hasPressedKeyChanged && currentInsertedText.length > 0;
        if (splitTextAction) {
            this.AddCurrentTextAction();
            this.CreateNewInsertionEvent();
        }
        this.currentTextAction.insertedText += keyAsStr;
        this.AppendStrToField(keyAsStr);
    }
    CreateNewInsertionEvent() {
        if (this.textField === null)
            return;
        this.currentTextAction = new InsertionEvent(this.textField);
        this.currentTextAction.actionStartIndex = this.textField.caretPosition;
    }
    HandleDeletionKeyPress(pressedBackspace) {
        if (this.textField === null)
            return;
        if (this.textField.isSelecting) {
            this.DeleteSelectedText();
            return;
        }
        if (!(this.currentTextAction instanceof DeletionEvent))
            this.AddCurrentTextAction();
        if (this.currentTextAction === null) {
            this.currentTextAction = new DeletionEvent(this.textField);
            this.currentTextAction.actionStartIndex = this.textField.caretPosition;
        }
        if (!(this.currentTextAction instanceof DeletionEvent))
            return;
        let caretOffset = pressedBackspace ? -1 : 0, deletionOffset = caretOffset;
        let deletedCharacterIndex = this.textField.caretPosition + deletionOffset;
        let isIndexOutOfBounds = deletedCharacterIndex < 0 || deletedCharacterIndex >= this.textField.fieldText.length;
        if (isIndexOutOfBounds)
            return;
        let deletedCharacter = this.textField.fieldText[deletedCharacterIndex];
        if (pressedBackspace) {
            this.currentTextAction.deletedText = deletedCharacter + this.currentTextAction.deletedText;
            this.currentTextAction.actionStartIndex--;
        }
        else
            this.currentTextAction.deletedText += deletedCharacter;
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, deletedCharacterIndex);
        this.MoveCaret(caretOffset, false);
    }
    HandleTextHistoryEvent(isUndoing) {
        if (this.textField === null)
            return;
        this.AddCurrentTextAction();
        let actionStack = isUndoing ? this.takenActions : this.undoneActionsStack;
        if (actionStack.length === 0)
            return;
        let latestAction = actionStack.pop();
        if (isUndoing)
            latestAction.Undo();
        else
            latestAction.Redo();
        this.textField.isSelecting = latestAction.wasSelecting;
        this.textField.selectionStartIndex = latestAction.actionStartIndex;
    }
    AddTextActionEvent(textAction) {
        let previousActionsCount = this.takenActions.length;
        if (this.currentTextAction !== null)
            this.takenActions.push(this.currentTextAction);
        if (textAction !== null)
            this.takenActions.push(textAction);
        let hasActionsCountChanged = previousActionsCount !== this.takenActions.length;
        if (hasActionsCountChanged)
            this.undoneActionsStack = [];
        this.currentTextAction = null;
    }
    AddCurrentTextAction() { this.AddTextActionEvent(null); }
    HandlePostKeyTyped() {
        if (this.textField === null)
            return;
        let isContentEmpty = this.textField.fieldText.length === 0;
        Utils.SetProperty(this.textField.defaultTextContainer, "display", isContentEmpty ? "inline-block" : "none");
        this.timeAtLastKeyPress = performance.now();
        this.textField.UpdateFieldContentElements();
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
        if (cameraDiff !== 0)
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
        this.AddCurrentTextAction();
        let latestSelectionRange = this.textField.GetSelectingRange();
        let caretOffset = isLeftArrow ? -1 : 1;
        this.MoveCaret(caretOffset, isShiftPressed);
        let hasStoppedSelecting = !isShiftPressed && this.textField.isSelecting;
        if (!hasStoppedSelecting)
            return;
        this.ResetSelection();
        this.textField.caretPosition = isLeftArrow ? latestSelectionRange.x : latestSelectionRange.y;
    }
    DeleteSelectedText() {
        if (this.textField === null || !this.textField.isSelecting)
            return;
        let selectionRange = this.textField.GetSelectingRange();
        let deletedText = this.GetSelectedText();
        let deletionEvent = new DeletionEvent(this.textField, deletedText, selectionRange.x, this.textField.isSelecting);
        this.AddTextActionEvent(deletionEvent);
        this.RemoveSelectedText();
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
        let copiedText = this.GetSelectedText();
        if (copiedText.length > 0)
            event.clipboardData?.setData("text/plain", copiedText);
    }
    GetSelectedText() {
        if (this.textField === null)
            return "";
        if (!this.textField.isSelecting)
            return "";
        let selectedRange = this.textField.GetSelectingRange();
        let copiedText = this.textField.fieldText.slice(selectedRange.x, selectedRange.y);
        return copiedText;
    }
    PasteSelectedText(event) {
        if (this.textField === null)
            return;
        event.preventDefault();
        let pastedText = event.clipboardData?.getData("text/plain") ?? "";
        if (this.textField.isInlined)
            pastedText = pastedText.replace('\n', "").replace('\r', "");
        let replacedText = this.GetSelectedText();
        let selectingRange = this.textField.GetSelectingRange();
        let pasteStartIndex = this.textField.isSelecting ? selectingRange.x : this.textField.caretPosition;
        let pasteEvent = new InsertionEvent(this.textField, pastedText, replacedText, pasteStartIndex, this.textField.isSelecting);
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
        this.DeleteSelectedText();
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
