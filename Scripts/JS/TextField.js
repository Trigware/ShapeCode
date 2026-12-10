import * as Utils from "./Utils.js";
import { WindowElementAttribute } from "./VirtualWindowData.js";
import { MeasureTextSize } from "./ShapeRenderer.js";
import { ShapeContent } from "./RendererSharedTypes.js";
const caretVisibilityDuration = 1;
const msSinceTypedForVisibleCaret = 150;
const clipboardKeysArr = ["c", "v", "x"];
export class TextField {
    expressionTextField = null;
    hiddenTextField = null;
    defaultTextContainer = null;
    regularTextContainer = null;
    textCaretElement = null;
    fieldText = "";
    caretPosition = 0;
    timeOnLastType = 0;
    isSelecting = false;
    selectionStartIndex = 0;
    selectionEndIndex = 0;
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
        this.HandleFieldContentElements();
        this.SetCaretPosition();
        this.timeOnLastType = performance.now();
    }
    SetupFieldElements(fieldElementData, fieldParent) {
        this.expressionTextField = Utils.CreateDiv("ExpressionTextField", fieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", fieldParent);
        this.textCaretElement = Utils.CreateElement("span", "ExpressionFieldCaret", this.expressionTextField);
        let defaultFieldText = fieldElementData.Get(WindowElementAttribute.Default);
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.expressionTextField);
        this.regularTextContainer = Utils.CreateDiv("ExpressionFieldTextContainer", this.expressionTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
        this.OnFocusEvent(false);
    }
    SetupTextFieldEvents() {
        if (this.hiddenTextField === null)
            return;
        this.hiddenTextField.addEventListener("keydown", (event) => { this.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("focus", () => { this.OnFocusEvent(true); });
        this.hiddenTextField.addEventListener("blur", () => { this.OnFocusEvent(false); });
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
    }
    CopySelectedText(event) {
        event.preventDefault();
        let selectedRange = this.GetSelectingRange();
        let copiedText = this.fieldText.slice(selectedRange.x, selectedRange.y);
        if (copiedText.length > 0)
            event.clipboardData?.setData("text/plain", copiedText);
    }
    SetCaretPosition() {
        let textUpToCaret = this.fieldText.slice(0, this.caretPosition);
        let contentUpToCaret = new ShapeContent(textUpToCaret);
        let expressionFieldFontFamily = Utils.GetFromRoot("--expression-field-font-family"), expressionFieldFontSize = Utils.GetFromRoot("--expression-field-font-size");
        let fullTextWidth = MeasureTextSize(contentUpToCaret, expressionFieldFontSize, expressionFieldFontFamily).x;
        let expressionFieldMaxWidth = Utils.GetPropertyPX(this.expressionTextField, "--field-size-x") - Utils.GetFromRootPX("--expression-field-min-dist-from-edge");
        let caretPos = new Utils.Vec2(fullTextWidth, 0);
        Utils.SetVectorPropertyPX(this.textCaretElement, "--caret-pos", caretPos);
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
                this.fieldText = Utils.InsertStr(this.fieldText, this.caretPosition, '\n');
                this.MoveCaret(1);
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
        this.selectionEndIndex = this.fieldText.length;
        this.caretPosition = this.selectionEndIndex;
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
    GetSelectingRange() {
        let selectingRange = new Utils.Vec2(Math.min(this.selectionStartIndex, this.selectionEndIndex), Math.max(this.selectionStartIndex, this.selectionEndIndex));
        if (!this.isSelecting)
            selectingRange = Utils.Vec2.Zero();
        return selectingRange;
    }
    HandleFieldContentElements() {
        if (this.regularTextContainer === null)
            return;
        this.regularTextContainer.replaceChildren();
        let selectingRange = this.GetSelectingRange();
        let textPrecedingSelection = this.fieldText.slice(0, selectingRange.x), selectedText = this.fieldText.slice(selectingRange.x, selectingRange.y), textSucceedingSelection = this.fieldText.slice(selectingRange.y);
        let isSelectingAnyText = this.isSelecting && selectedText.length > 0;
        if (textPrecedingSelection.length > 0)
            Utils.CreateElement("span", "", this.regularTextContainer).textContent = textPrecedingSelection;
        if (isSelectingAnyText)
            Utils.CreateElement("span", "ExpressionFieldSelectedText", this.regularTextContainer).textContent = selectedText;
        if (textSucceedingSelection.length > 0)
            Utils.CreateElement("span", "", this.regularTextContainer).textContent = textSucceedingSelection;
    }
    OnFocusEvent(focusGrabbed) { Utils.SetProperty(this.textCaretElement, "--caret-visibility", focusGrabbed ? "visible" : "hidden"); }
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
        this.selectionEndIndex = this.caretPosition;
    }
    ResetSelection() {
        this.isSelecting = false;
        this.selectionStartIndex = this.selectionEndIndex = 0;
    }
    OnUpdate() {
        let timeSinceStarted = Utils.GetTimeSinceStarted();
        let msSinceLastTyped = performance.now() - this.timeOnLastType;
        let makeCaretVisible = timeSinceStarted % caretVisibilityDuration < caretVisibilityDuration / 2 || msSinceLastTyped < msSinceTypedForVisibleCaret;
        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        requestAnimationFrame(() => { this.OnUpdate(); });
    }
}
