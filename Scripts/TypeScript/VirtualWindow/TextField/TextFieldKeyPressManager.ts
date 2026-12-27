import * as Utils from "@Utils"
import type { TextField } from "./TextFieldOwner.js"
import { TextFieldTextStyle } from "./TextFieldLineSplitter.js";

const keysTiedToShortcutEvents: string[] = ['c', 'v', 'x'];

abstract class TextAction {
    public constructor(public textField: TextField, public actionStartIndex: number, public wasSelecting: boolean) {}

    public Undo(): void { this.textField.keyPressManager.undoneActionsStack.push(this); this.textField.caretPosition = this.UndoAction(); }
    public Redo(): void { this.textField.keyPressManager.takenActions.push(this); this.textField.caretPosition = this.RedoAction(); }

    protected abstract UndoAction(): number;
    protected abstract RedoAction(): number;
}

class InsertionEvent extends TextAction {
    public constructor(textField: TextField, public insertedText: string = "", public replacedText: string = "", insertionStartIndex: number = 0, isSelected: boolean = false) { super(textField, insertionStartIndex, isSelected); }

    protected UndoAction(): number {
        this.textField.fieldText = Utils.ReplaceStrWith(this.textField.fieldText, this.actionStartIndex, this.insertedText.length, this.replacedText);
        return this.actionStartIndex + this.replacedText.length;
    }

    protected RedoAction(): number {
        this.textField.fieldText = Utils.ReplaceStrWith(this.textField.fieldText, this.actionStartIndex, this.replacedText.length, this.insertedText);
        return this.actionStartIndex + this.insertedText.length;
    }
}

class DeletionEvent extends TextAction {
    public constructor(textField: TextField, public deletedText: string = "", deletionStartIndex: number = 0, isSelected: boolean = false) { super(textField, deletionStartIndex, isSelected); }

    protected UndoAction(): number {
        this.textField.fieldText = Utils.InsertStr(this.textField.fieldText, this.actionStartIndex, this.deletedText);
        return this.actionStartIndex + this.deletedText.length;
    }

    protected RedoAction(): number {
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, this.actionStartIndex, this.deletedText.length);
        return this.actionStartIndex;
    }
}

const textActionSplitKeys: Utils.ResolvedKey[] = [Utils.ResolvedKey.Space, Utils.ResolvedKey.Enter];

export class TextFieldKeyPressManager {
    private textField: TextField | null = null;
    public timeAtLastKeyPress: number = 0;
    public takenActions: TextAction[] = [];
    public undoneActionsStack: TextAction[] = [];
    private currentTextAction: TextAction | null = null;
    private previousKeyPress: Utils.ResolvedKey = Utils.ResolvedKey.Unknown;

    public constructor(textField: TextField) { this.textField = textField; }

    public OnKeyTyped(keyboardEvent: KeyboardEvent) {
        if (this.textField === null) return;

        let caretLineBeforeKeyPress: number = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.HandleKeyboardEvent(keyboardEvent);
        this.DetectAndHandleCameraChanges(caretLineBeforeKeyPress);
        this.HandlePostKeyTyped();
        this.previousKeyPress = Utils.GetResolvedKeyFromKeyboardEvent(keyboardEvent);
    }

    private HandleKeyboardEvent(keyboardEvent: KeyboardEvent) {
        if (this.textField === null) return;

        let keyAsStr: string = keyboardEvent.key;
        let isKeyGlyph: boolean = keyAsStr.length === 1 && !keyboardEvent.ctrlKey && !keyboardEvent.altKey && !keyboardEvent.metaKey;
        let isShortcutKeyPressed: boolean = keyboardEvent.ctrlKey || keyboardEvent.metaKey;
        let isKeyEventHandledEvent: boolean = keysTiedToShortcutEvents.includes(keyAsStr) && isShortcutKeyPressed;

        if (!isKeyEventHandledEvent) keyboardEvent.preventDefault();
        if (isKeyGlyph) { this.OnRegularKeyPress(keyboardEvent); return; }
        
        switch (keyAsStr) {
            case "a": if (keyboardEvent.ctrlKey) { this.SelectAllText(); } return;
            case "Escape": this.ResetSelection(); return;
            case "Backspace": this.HandleDeletionKeyPress(true); return;
            case "Delete": this.HandleDeletionKeyPress(false); return;
            case "Enter": if (!this.textField.isInlined) this.OnRegularKeyPress(keyboardEvent); return;
            case "ArrowLeft": this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey); return;
            case "ArrowRight": this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey); return;
        }

        let isUndoing: boolean = keyboardEvent.ctrlKey && keyboardEvent.key === 'z', isRedoing: boolean = keyboardEvent.ctrlKey && keyboardEvent.key === 'y';
        let isTextHistoryEvent: boolean = isUndoing || isRedoing;
        if (isTextHistoryEvent) this.HandleTextHistoryEvent(isUndoing);
    }

    private OnRegularKeyPress(keyboardEvent: KeyboardEvent) {
        if (this.textField === null) return;
        if (!(this.currentTextAction instanceof InsertionEvent)) this.AddCurrentTextAction();
        if (this.currentTextAction === null) this.CreateNewInsertionEvent();
        if (!(this.currentTextAction instanceof InsertionEvent)) return;

        let currentPressedKey: Utils.ResolvedKey = Utils.GetResolvedKeyFromKeyboardEvent(keyboardEvent);
        let keyAsStr: string = keyboardEvent.key;
        if (keyAsStr.length > 1) keyAsStr = Utils.GetPrintedChar(currentPressedKey);

        let pressedActionSplittingKey: boolean = textActionSplitKeys.includes(currentPressedKey);
        let hasPressedKeyChanged: boolean = currentPressedKey !== this.previousKeyPress;
        let currentInsertedText: string = this.currentTextAction.insertedText;
        let splitTextAction: boolean = pressedActionSplittingKey && hasPressedKeyChanged && currentInsertedText.length > 0;

        if (splitTextAction) {
            this.AddCurrentTextAction();
            this.CreateNewInsertionEvent();
        }

        this.currentTextAction.insertedText += keyAsStr;
        this.AppendStrToField(keyAsStr);
    }

    private CreateNewInsertionEvent() {
        if (this.textField === null) return;

        this.currentTextAction = new InsertionEvent(this.textField);
        this.currentTextAction.actionStartIndex = this.textField.caretPosition;
    }

    private HandleDeletionKeyPress(pressedBackspace: boolean) {
        if (this.textField === null) return;
        if (this.textField.isSelecting) { this.DeleteSelectedText(); return; }
        if (!(this.currentTextAction instanceof DeletionEvent)) this.AddCurrentTextAction();

        if (this.currentTextAction === null) {
            this.currentTextAction = new DeletionEvent(this.textField);
            this.currentTextAction.actionStartIndex = this.textField.caretPosition;
        }

        if (!(this.currentTextAction instanceof DeletionEvent)) return;

        let caretOffset: number = pressedBackspace ? -1 : 0, deletionOffset: number = caretOffset;
        let deletedCharacterIndex: number = this.textField.caretPosition + deletionOffset;
        let isIndexOutOfBounds: boolean = deletedCharacterIndex < 0 || deletedCharacterIndex >= this.textField.fieldText.length;
        if (isIndexOutOfBounds) return;

        let deletedCharacter: string = this.textField.fieldText[deletedCharacterIndex];
        if (pressedBackspace) {
            this.currentTextAction.deletedText = deletedCharacter + this.currentTextAction.deletedText;
            this.currentTextAction.actionStartIndex--;
        } else this.currentTextAction.deletedText += deletedCharacter;

        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, deletedCharacterIndex);
        this.MoveCaret(caretOffset, false);
    }

    public HandleTextHistoryEvent(isUndoing: boolean) {
        if (this.textField === null) return;
        this.AddCurrentTextAction();
        let actionStack: TextAction[] = isUndoing ? this.takenActions : this.undoneActionsStack;
        if (actionStack.length === 0) return;

        let latestAction: TextAction = actionStack.pop()!;
        if (isUndoing) latestAction.Undo();
        else latestAction.Redo();

        this.textField.isSelecting = latestAction.wasSelecting;
        this.textField.selectionStartIndex = latestAction.actionStartIndex;
    }

    private AddTextActionEvent(textAction: TextAction | null) {
        let previousActionsCount: number = this.takenActions.length;
        if (this.currentTextAction !== null) this.takenActions.push(this.currentTextAction);
        if (textAction !== null) this.takenActions.push(textAction);

        let hasActionsCountChanged: boolean = previousActionsCount !== this.takenActions.length;
        if (hasActionsCountChanged) this.undoneActionsStack = [];
        this.currentTextAction = null;
    }

    public AddCurrentTextAction() { this.AddTextActionEvent(null); }

    public HandlePostKeyTyped() {
        if (this.textField === null) return;

        let isContentEmpty: boolean = this.textField.fieldText.length === 0;
        Utils.SetProperty(this.textField.defaultTextContainer, "display", isContentEmpty ? "inline-block" : "none");
        this.timeAtLastKeyPress = performance.now();
        this.textField.UpdateFieldContentElements();
    }

    private DetectAndHandleCameraChanges(caretLineBeforeKeyPress: number) {
        if (this.textField === null || this.textField.textFieldParent === null) return;

        this.textField.lineSplitter.UpdateTextSplitByLines(this.textField);
        let caretLineAfterKeyPress: number = this.textField.GetCaretAbsoluteVectorPosition().y;
        let caretLineDiff: number = caretLineAfterKeyPress - caretLineBeforeKeyPress;
        let horizonzallyOverflownGlyphsCount: number = this.GetHorizontallyOverflownGlyphsCount();
        this.UpdateCameraHorizontalPos(horizonzallyOverflownGlyphsCount);
        if (caretLineDiff === 0) return;

        let relativeCaretYPos: number = caretLineAfterKeyPress - this.textField.cameraPos.y;
        let maxVisibleLineCount: number = this.textField.GetMaxLineCount();
        let moveCameraDownwards: boolean = Math.sign(caretLineDiff) === 1;
        let willMoveCamera: boolean = moveCameraDownwards && relativeCaretYPos >= maxVisibleLineCount || !moveCameraDownwards && relativeCaretYPos < 0;

        if (willMoveCamera) this.UpdateCameraVerticalPos(caretLineDiff);
        this.UpdateCameraVerticalPos();
    }

    public GetHorizontallyOverflownGlyphsCount(): number {
        if (this.textField === null || !this.textField.isInlined) return 0;

        let cameraXPos: number = this.textField.cameraPos.x, caretPos: number = this.textField.caretPosition;
        let caretToCameraDiff: number = caretPos - cameraXPos;
        let isCaretBeforeField: boolean = caretToCameraDiff < 0;
        if (isCaretBeforeField) return caretToCameraDiff;

        let textStyle: TextFieldTextStyle = new TextFieldTextStyle(this.textField);
        let visibleTextUpToCaret: string = this.textField.fieldText.substring(cameraXPos, caretPos);
        let upToCaretWidth: number = textStyle.GetTextWidth(visibleTextUpToCaret);
        let textFieldWidth: number = Utils.GetPropertyPX(this.textField.textFieldParent, "--field-size-x");
        let isCaretAfterField: boolean = upToCaretWidth > textFieldWidth;
        if (!isCaretAfterField) return 0;

        for (let textEndIndex: number = 1; textEndIndex <= visibleTextUpToCaret.length; textEndIndex++) {
            let currentSectionText: string = visibleTextUpToCaret.substring(0, textEndIndex);
            let currentSectionWidth: number = textStyle.GetTextWidth(currentSectionText);
            let hasCurrentSectionExceededFieldBounds: boolean = currentSectionWidth > textFieldWidth;
            if (!hasCurrentSectionExceededFieldBounds) continue;

            let textLengthDiff: number = visibleTextUpToCaret.length - currentSectionText.length;
            return textLengthDiff + 1;
        }

        return 0;
    }

    public UpdateCameraPos(cameraDiff: Utils.Vec2 = Utils.Vec2.Zero()) {
        this.UpdateCameraHorizontalPos(cameraDiff.x);
        this.UpdateCameraVerticalPos(cameraDiff.y);
    }

    private UpdateCameraHorizontalPos(cameraDiff: number = 0) {
        if (this.textField === null) return;

        let updatedCameraX: number = this.textField.cameraPos.x + cameraDiff;
        let textStyle: TextFieldTextStyle = new TextFieldTextStyle(this.textField);
        let textFieldWidth: number = Utils.GetPropertyPX(this.textField.textFieldParent, "--field-size-x");
        let currentSegmentWidth: number = 0, maximumCameraX: number = 0;

        for (let i: number = this.textField.fieldText.length - 1; i >= 0; i--) {
            let ch: string = this.textField.fieldText[i];
            let currentCharWidth: number = textStyle.GetTextWidth(ch);
            currentSegmentWidth += currentCharWidth;

            let hasSegmentExceededWidth: boolean = currentSegmentWidth > textFieldWidth;
            if (!hasSegmentExceededWidth) continue;

            maximumCameraX = i + 1;
            break;
        }

        this.textField.cameraPos.x = Utils.Clamp(updatedCameraX, 0, maximumCameraX);
    }

    private UpdateCameraVerticalPos(cameraDiff: number = 0) {
        if (this.textField === null) return;

        let maxCameraYPos: number = this.GetMaxCameraY();
        let summedCameraY: number = Utils.Clamp(this.textField.cameraPos.y + this.textField.cameraOffset.y + cameraDiff, 0, maxCameraYPos);
        this.textField.cameraPos.y = Math.floor(summedCameraY);
        this.textField.cameraOffset.y = Utils.Fract(summedCameraY);
        if (cameraDiff !== 0) this.HandlePostKeyTyped();
    }

    public GetMaxCameraY(): number {
        if (this.textField === null) return 0;

        let maxVisibleLineCount: number = this.textField.GetMaxLineCount();
        let totalLineCount: number = this.textField.lineSplitter.textSplitByLines.length;
        let maxCameraYPos: number = Math.max(totalLineCount - maxVisibleLineCount, 0);
        return maxCameraYPos;
    }

    private HandleHorizontalArrowKeyPress(isLeftArrow: boolean, isShiftPressed: boolean) {
        if (this.textField === null) return;

        this.AddCurrentTextAction();
        let latestSelectionRange: Utils.Vec2 = this.textField.GetSelectingRange();
        let caretOffset: number = isLeftArrow ? -1 : 1;

        this.MoveCaret(caretOffset, isShiftPressed);
        let hasStoppedSelecting: boolean = !isShiftPressed && this.textField.isSelecting;
        if (!hasStoppedSelecting) return;
        
        this.ResetSelection();
        this.textField.caretPosition = isLeftArrow ? latestSelectionRange.x : latestSelectionRange.y;
    }

    private DeleteSelectedText() {
        if (this.textField === null || !this.textField.isSelecting) return;

        let selectionRange: Utils.Vec2 = this.textField.GetSelectingRange();
        let deletedText: string = this.GetSelectedText();
        let deletionEvent: DeletionEvent = new DeletionEvent(this.textField, deletedText, selectionRange.x, this.textField.isSelecting);

        this.AddTextActionEvent(deletionEvent);
        this.RemoveSelectedText();
    }

    private MoveCaret(positionOffset: number, isShiftPressed: boolean = false) {
        if (this.textField === null) return;

        let prevCaretPos: number = this.textField.caretPosition;
        this.textField.caretPosition = Utils.Clamp(this.textField.caretPosition + positionOffset, 0, this.textField.fieldText.length);
        let hasSelectionStarted: boolean = isShiftPressed && !this.textField.isSelecting;
        if (!hasSelectionStarted) return;
        
        this.textField.selectionStartIndex = prevCaretPos;
        this.textField.isSelecting = true;
    }

    private ResetSelection() {
        if (this.textField === null) return;
        this.textField.isSelecting = false; 
        this.textField.selectionStartIndex = 0;
    }

    public CopySelectedText(event: ClipboardEvent) {
        if (this.textField === null) return;

        event.preventDefault();
        let copiedText: string = this.GetSelectedText();
        if (copiedText.length > 0) event.clipboardData?.setData("text/plain", copiedText);
    }

    private GetSelectedText(): string {
        if (this.textField === null) return "";
        if (!this.textField.isSelecting) return "";

        let selectedRange: Utils.Vec2 = this.textField.GetSelectingRange();
        let copiedText: string = this.textField.fieldText.slice(selectedRange.x, selectedRange.y);
        return copiedText;
    }

    public PasteSelectedText(event: ClipboardEvent) {
        if (this.textField === null) return;

        event.preventDefault();
        let pastedText: string = event.clipboardData?.getData("text/plain") ?? "";
        if (this.textField.isInlined) pastedText = pastedText.replace('\n', "").replace('\r', "");

        let replacedText: string = this.GetSelectedText();
        let selectingRange: Utils.Vec2 = this.textField.GetSelectingRange();
        let pasteStartIndex: number = this.textField.isSelecting ? selectingRange.x : this.textField.caretPosition;
        let pasteEvent: InsertionEvent = new InsertionEvent(this.textField, pastedText, replacedText, pasteStartIndex, this.textField.isSelecting);

        this.AddTextActionEvent(pasteEvent);
        let caretLineBeforePaste: number = this.textField.GetCaretAbsoluteVectorPosition().y;
        this.AppendStrToField(pastedText);
        this.DetectAndHandleCameraChanges(caretLineBeforePaste);
        this.HandlePostKeyTyped();
    }

    public CutSelectedText(event: ClipboardEvent) {
        if (this.textField === null) return;
        let caretLineBeforeCut: number = this.textField.GetCaretAbsoluteVectorPosition().y;

        this.CopySelectedText(event);
        this.DeleteSelectedText();
        this.DetectAndHandleCameraChanges(caretLineBeforeCut);
        this.HandlePostKeyTyped();
    }

    private SelectAllText() {
        if (this.textField === null) return;

        this.textField.isSelecting = true;
        this.textField.selectionStartIndex = 0;
        this.textField.caretPosition = this.textField.fieldText.length;
    }

    private AppendStrToField(appendedStr: string) {
        if (this.textField === null) return;

        if (this.textField.isSelecting) this.RemoveSelectedText();
        this.textField.fieldText = Utils.InsertStr(this.textField.fieldText, this.textField.caretPosition, appendedStr);
        this.MoveCaret(appendedStr.length);
    }

    private RemoveSelectedText() {
        if (this.textField === null) return;

        let selectingRange: Utils.Vec2 = this.textField.GetSelectingRange();
        let selectionLength: number = selectingRange.y - selectingRange.x;
        this.textField.fieldText = Utils.RemoveStr(this.textField.fieldText, selectingRange.x, selectionLength);
        this.textField.caretPosition = selectingRange.x;
        this.ResetSelection();
    }
}