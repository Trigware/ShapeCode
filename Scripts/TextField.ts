import * as Utils from "./Utils.js"
import { WindowElementAttribute, WindowElementData } from "./VirtualWindowData.js"
import { MeasureTextSize } from "./ShapeRenderer.js";
import { ShapeContent } from "./RendererSharedTypes.js"

const caretVisibilityDuration: number = 1;
const msSinceTypedForVisibleCaret: number = 150;
const clipboardKeysArr: string[] = ["c", "v", "x"];

class TextFieldLineInfo {
    public lineAsStr: string = ""; public lineWidth: number = 0;
    
    public Reset() {
        this.lineAsStr = ""; this.lineWidth = 0;
    }
}

class TextFieldTextDisplayInfo {
    public fontFamily: string = ""; public fontSize: string = "";
    public maximumLineWidth: number = 0; public singleSpaceWidth: number = 0;

    public constructor(textField: TextField) {
        this.fontFamily = Utils.GetFromRoot("--expression-field-font-family");
        this.fontSize = Utils.GetFromRoot("--expression-field-font-size");
        this.maximumLineWidth = textField.GetTextFieldMaximumWidth();
        this.singleSpaceWidth = MeasureTextSize(new ShapeContent(' '), this.fontSize, this.fontFamily).x;
    }
}

const selectedSectionIndex: number = 1;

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
    private textSplitByLines: string[] = [];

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
        
        this.UpdateFieldContentElements();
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
        let textDisplayInfo: TextFieldTextDisplayInfo = new TextFieldTextDisplayInfo(this);
        let parsedCharacterCount: number = 0;
        let caretPosPX: Utils.Vec2 = new Utils.Vec2(0, 0);
        let textLineHeight: number = Utils.GetFromRootPX("--expression-field-line-height");

        for (let i: number = 0; i < this.textSplitByLines.length; i++) {
            let currentLine: string = this.textSplitByLines[i];
            let charCountAfterCurrentLine: number = parsedCharacterCount + currentLine.length;
            let isCaretInCurrentLine: boolean = this.caretPosition >= parsedCharacterCount && this.caretPosition <= charCountAfterCurrentLine;
            if (!isCaretInCurrentLine) { parsedCharacterCount = charCountAfterCurrentLine; continue; }

            let relativeSelectedIndex: number = this.caretPosition - parsedCharacterCount;
            let lineSectionUpToSelectedChar: string = currentLine.slice(0, relativeSelectedIndex);
            let sectionUpToSelectedAsContent: ShapeContent = new ShapeContent(lineSectionUpToSelectedChar);
            caretPosPX.x = MeasureTextSize(sectionUpToSelectedAsContent, textDisplayInfo.fontSize, textDisplayInfo.fontFamily).x;
            caretPosPX.y = textLineHeight * i;
            break;
        }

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
            //case "Enter": this.fieldText = Utils.InsertStr(this.fieldText, this.caretPosition, '\n'); this.MoveCaret(1); return;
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

    public UpdateFieldContentElements() {
        if (this.regularTextContainer === null) return;
        this.regularTextContainer.replaceChildren();

        this.UpdateTextSplitByLines();
        let selectionRange: Utils.Vec2 = this.GetSelectingRange();
        let charactersAppended: number = 0;

        for (let currentLineStr of this.textSplitByLines) {
            let currentLineElement: HTMLDivElement = Utils.CreateDiv("ExpressionFieldLine", this.regularTextContainer);
            let relativeStartIndex: number = selectionRange.x - charactersAppended, relativeEndIndex: number = selectionRange.y - charactersAppended;
            let boundedStartIndex: number = Utils.Clamp(relativeStartIndex, 0, currentLineStr.length),
                boundedEndIndex: number = Utils.Clamp(relativeEndIndex, 0, currentLineStr.length);
            
            let currentLineSections: string[] = [
                currentLineStr.slice(0, boundedStartIndex),
                currentLineStr.slice(boundedStartIndex, boundedEndIndex),
                currentLineStr.slice(boundedEndIndex)
            ];

            if (!this.isSelecting) currentLineSections = [currentLineStr];

            for (let i: number = 0; i < currentLineSections.length; i++) {
                let currentSectionStr: string = currentLineSections[i];
                if (currentSectionStr.length === 0) continue;

                let isSelectedSection: boolean = i === selectedSectionIndex;
                let currentSectionClass: string = isSelectedSection ? "ExpressionFieldSelectedText" : "";
                let currentSectionElement: HTMLSpanElement = Utils.CreateElement("span", currentSectionClass, currentLineElement);
                currentSectionElement.textContent = currentSectionStr;
            }

            charactersAppended += currentLineStr.length;
        }
    }

    private UpdateTextSplitByLines(): void {
        if (this.expressionTextField === null) return;
        
        this.textSplitByLines.length = 0;
        let textSplitBySpacesArr: Utils.SpaceSplitSegment[] = Utils.SplitBySpace(this.fieldText);
        let latestLineInfo: TextFieldLineInfo = new TextFieldLineInfo();

        for (let currentSegment of textSplitBySpacesArr) {
            if (currentSegment.isNewline) {
                this.textSplitByLines.push(latestLineInfo.lineAsStr);
                latestLineInfo = new TextFieldLineInfo();
                continue;
            }

            this.ParseSegmentContentOnLineSplitUpdate(currentSegment.segmentContents, latestLineInfo);
            this.ParseSegmentSpacesOnLineSplitUpdate(currentSegment.succedingSpaceCount, latestLineInfo);
        }

        let appendLastLine: boolean =
            latestLineInfo.lineAsStr.length > 0 || textSplitBySpacesArr.length > 0 && textSplitBySpacesArr[textSplitBySpacesArr.length - 1].isNewline;
        if (appendLastLine) this.textSplitByLines.push(latestLineInfo.lineAsStr);
    }

    private ParseSegmentContentOnLineSplitUpdate(segmentContents: string, latestLineInfo: TextFieldLineInfo){
        let textDisplayInfo: TextFieldTextDisplayInfo = new TextFieldTextDisplayInfo(this);

        let textAsShapeContent: ShapeContent = new ShapeContent(segmentContents);
        let currentSegmentWidth: number = MeasureTextSize(textAsShapeContent, textDisplayInfo.fontSize, textDisplayInfo.fontFamily).x;
        let lineWidthAfterAppendingContents: number = latestLineInfo.lineWidth + currentSegmentWidth;

        let hasExceededLineWidth: boolean = lineWidthAfterAppendingContents > textDisplayInfo.maximumLineWidth;

        if (!hasExceededLineWidth) {
            latestLineInfo.lineAsStr += segmentContents;
            latestLineInfo.lineWidth = lineWidthAfterAppendingContents;
            return;
        }

        let isMultilineSegment: boolean = currentSegmentWidth >= textDisplayInfo.maximumLineWidth;
        if (!isMultilineSegment) {
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
            latestLineInfo.lineWidth = 0; latestLineInfo.lineAsStr = segmentContents;
            return;
        }

        if (isMultilineSegment) this.ParseMultilineSegmentOnLineSplitUpdate(segmentContents, latestLineInfo);
    }

    private ParseMultilineSegmentOnLineSplitUpdate(segmentContents: string, latestLineInfo: TextFieldLineInfo) {
        let textDisplayInfo: TextFieldTextDisplayInfo = new TextFieldTextDisplayInfo(this);

        let appendPreviousLine: boolean = latestLineInfo.lineAsStr.length > 0;
        if (appendPreviousLine) { this.textSplitByLines.push(latestLineInfo.lineAsStr); }
        latestLineInfo.Reset();

        for (let ch of segmentContents) {
            latestLineInfo.lineAsStr += ch;
            latestLineInfo.lineWidth = MeasureTextSize(new ShapeContent(latestLineInfo.lineAsStr), textDisplayInfo.fontSize, textDisplayInfo.fontFamily).x;
            let exceededLineBounds: boolean = latestLineInfo.lineWidth > textDisplayInfo.maximumLineWidth;
            if (!exceededLineBounds) continue;

            this.textSplitByLines.push(latestLineInfo.lineAsStr);
            latestLineInfo.Reset();
        }
    }

    private ParseSegmentSpacesOnLineSplitUpdate(segmentSpaceCount: number, latestLineInfo: TextFieldLineInfo) {
        let textDisplayInfo: TextFieldTextDisplayInfo = new TextFieldTextDisplayInfo(this);

        let remainingWidthToLineEnd: number = textDisplayInfo.maximumLineWidth - latestLineInfo.lineWidth;
        let maxSpacesInCurrentLine: number = Math.floor(remainingWidthToLineEnd / textDisplayInfo.singleSpaceWidth),
            maxSpacesInAnyLine: number = Math.floor(textDisplayInfo.maximumLineWidth / textDisplayInfo.singleSpaceWidth);
        
        let addedSpacesCountToCurrentLine: number = Math.min(segmentSpaceCount, maxSpacesInCurrentLine);
        latestLineInfo.lineAsStr += Utils.MultiplyStr(' ', addedSpacesCountToCurrentLine);
        let laterAddedSpacesCount: number = segmentSpaceCount - addedSpacesCountToCurrentLine;

        while (laterAddedSpacesCount > 0) {
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
            let spacesAddedThisLine: number = Math.min(laterAddedSpacesCount, maxSpacesInAnyLine);

            latestLineInfo.lineAsStr = Utils.MultiplyStr(' ', spacesAddedThisLine);
            latestLineInfo.lineWidth = textDisplayInfo.singleSpaceWidth * spacesAddedThisLine;
            laterAddedSpacesCount -= spacesAddedThisLine;
        }
    }

    public GetTextFieldMaximumWidth(): number {
        let textFieldWidth: number = Utils.GetPropertyPX(this.expressionTextField, "width"),
            maxDistFromRightEdge: number = Utils.GetFromRootPX("--expression-field-min-dist-from-edge"),
            textMaximumWidth: number = textFieldWidth - maxDistFromRightEdge;

        return textMaximumWidth;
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