import * as Utils from "./Utils.js"
import { WindowElementAttribute, WindowElementData } from "./VirtualWindowData.js"
import { MeasureTextSize } from "./ShapeRenderer.js";
import { ShapeContent } from "./RendererSharedTypes.js"

const caretVisibilityDuration: number = 1;
const msSinceTypedForVisibleCaret: number = 150;
const clipboardKeysArr: string[] = ["c", "v", "x"];

export class TextField {
    public expressionTextField: HTMLDivElement | null = null;
    public hiddenTextField: HTMLTextAreaElement | null = null;

    private defaultTextContainer: HTMLSpanElement | null = null;
    private regularTextContainer: HTMLDivElement | null = null;
    private textCaretElement: HTMLSpanElement | null = null;

    private fieldText: string = "";
    private caretPosition: number = 0;
    private timeOnLastType: number = 0;

    private isSelecting: boolean = false;
    private selectionStartIndex: number = 0; private selectionEndIndex: number = 0;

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
        
        this.HandleFieldContentElements();
        this.SetCaretPosition();
        this.timeOnLastType = performance.now();
    }

    private SetupFieldElements(fieldElementData: WindowElementData, fieldParent: HTMLDivElement) {
        this.expressionTextField = Utils.CreateDiv("ExpressionTextField", fieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", fieldParent) as HTMLTextAreaElement;
        this.textCaretElement = Utils.CreateElement("span", "ExpressionFieldCaret", this.expressionTextField) as HTMLSpanElement;

        let defaultFieldText: string = fieldElementData.Get(WindowElementAttribute.Default);
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.expressionTextField) as HTMLSpanElement;
        this.regularTextContainer = Utils.CreateDiv("ExpressionFieldTextContainer", this.expressionTextField);
        this.defaultTextContainer.textContent = defaultFieldText;

        this.OnFocusEvent(false);
    }

    private SetupTextFieldEvents() {
        if (this.hiddenTextField === null) return;

        this.hiddenTextField.addEventListener("keydown", (event: KeyboardEvent) => { this.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("focus", () => { this.OnFocusEvent(true); });
        this.hiddenTextField.addEventListener("blur", () => { this.OnFocusEvent(false); });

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
    }

    private CopySelectedText(event: ClipboardEvent) {
        event.preventDefault();
        let selectedRange: Utils.Vec2 = this.GetSelectingRange();
        let copiedText: string = this.fieldText.slice(selectedRange.x, selectedRange.y);
        if (copiedText.length > 0) event.clipboardData?.setData("text/plain", copiedText);
    }

    public SetCaretPosition() {
        let textUpToCaret: string = this.fieldText.slice(0, this.caretPosition);
        let contentUpToCaret: ShapeContent = new ShapeContent(textUpToCaret);
        let expressionFieldFontFamily: string = Utils.GetFromRoot("--expression-field-font-family"),
            expressionFieldFontSize: string = Utils.GetFromRoot("--expression-field-font-size");
        let fullTextWidth: number = MeasureTextSize(contentUpToCaret, expressionFieldFontSize, expressionFieldFontFamily).x;

        let expressionFieldMaxWidth: number = Utils.GetPropertyPX(this.expressionTextField, "--field-size-x") - Utils.GetFromRootPX("--expression-field-min-dist-from-edge");
        let caretPos: Utils.Vec2 = new Utils.Vec2(fullTextWidth, 0);
        Utils.SetVectorPropertyPX(this.textCaretElement, "--caret-pos", caretPos);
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
            case "Enter": this.fieldText = Utils.InsertStr(this.fieldText, this.caretPosition, '\n'); this.MoveCaret(1); return;
            case "ArrowLeft": this.HandleHorizontalArrowKeyPress(true, keyboardEvent.shiftKey); return;
            case "ArrowRight": this.HandleHorizontalArrowKeyPress(false, keyboardEvent.shiftKey); return;
        }
    }

    private SelectAllText() {
        this.isSelecting = true;
        this.selectionStartIndex = 0; this.selectionEndIndex = this.fieldText.length;
        this.caretPosition = this.selectionEndIndex;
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

    private GetSelectingRange(): Utils.Vec2 {
        let selectingRange: Utils.Vec2 = new Utils.Vec2(
            Math.min(this.selectionStartIndex, this.selectionEndIndex),
            Math.max(this.selectionStartIndex, this.selectionEndIndex)
        );

        if (!this.isSelecting) selectingRange = Utils.Vec2.Zero();
        return selectingRange;
    }

    private HandleFieldContentElements() {
        if (this.regularTextContainer === null) return;
        this.regularTextContainer.replaceChildren();

        let selectingRange: Utils.Vec2 = this.GetSelectingRange();
        let textPrecedingSelection: string = this.fieldText.slice(0, selectingRange.x),
            selectedText: string = this.fieldText.slice(selectingRange.x, selectingRange.y),
            textSucceedingSelection: string = this.fieldText.slice(selectingRange.y);
        
        let isSelectingAnyText: boolean = this.isSelecting && selectedText.length > 0;
        if (textPrecedingSelection.length > 0) Utils.CreateElement("span", "", this.regularTextContainer).textContent = textPrecedingSelection;
        if (isSelectingAnyText) Utils.CreateElement("span", "ExpressionFieldSelectedText", this.regularTextContainer).textContent = selectedText;
        if (textSucceedingSelection.length > 0) Utils.CreateElement("span", "", this.regularTextContainer).textContent = textSucceedingSelection;
    }

    public OnFocusEvent(focusGrabbed: boolean) { Utils.SetProperty(this.textCaretElement, "--caret-visibility", focusGrabbed ? "visible" : "hidden"); }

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
        this.selectionEndIndex = this.caretPosition;
    }

    private ResetSelection() {
        this.isSelecting = false;
        this.selectionStartIndex = this.selectionEndIndex = 0;
    }

    public OnUpdate() {
        let timeSinceStarted: number = Utils.GetTimeSinceStarted();
        let msSinceLastTyped: number = performance.now() - this.timeOnLastType;
        let makeCaretVisible: boolean = timeSinceStarted % caretVisibilityDuration < caretVisibilityDuration / 2 || msSinceLastTyped < msSinceTypedForVisibleCaret;
        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");

        requestAnimationFrame(() => { this.OnUpdate(); });
    }
}