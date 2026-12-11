import * as Utils from "./Utils.js";
import { WindowElementAttribute } from "./VirtualWindowData.js";
import { MeasureTextSize } from "./ShapeRenderer.js";
import { ShapeContent } from "./RendererSharedTypes.js";
const caretVisibilityDuration = 1;
const msSinceTypedForVisibleCaret = 150;
const clipboardKeysArr = ["c", "v", "x"];
class TextFieldLineInfo {
    lineAsStr = "";
    lineWidth = 0;
    Reset() {
        this.lineAsStr = "";
        this.lineWidth = 0;
    }
}
class TextFieldTextDisplayInfo {
    fontFamily = "";
    fontSize = "";
    maximumLineWidth = 0;
    singleSpaceWidth = 0;
    constructor(textField) {
        this.fontFamily = Utils.GetFromRoot("--expression-field-font-family");
        this.fontSize = Utils.GetFromRoot("--expression-field-font-size");
        this.maximumLineWidth = textField.GetTextFieldMaximumWidth();
        this.singleSpaceWidth = MeasureTextSize(new ShapeContent(' '), this.fontSize, this.fontFamily).x;
    }
}
const selectedSectionIndex = 1;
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
    textSplitByLines = [];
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
        this.UpdateFieldContentElements();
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
        let textDisplayInfo = new TextFieldTextDisplayInfo(this);
        let parsedCharacterCount = 0;
        let caretPosPX = new Utils.Vec2(0, 0);
        let textLineHeight = Utils.GetFromRootPX("--expression-field-line-height");
        for (let i = 0; i < this.textSplitByLines.length; i++) {
            let currentLine = this.textSplitByLines[i];
            let charCountAfterCurrentLine = parsedCharacterCount + currentLine.length;
            let isCaretInCurrentLine = this.caretPosition >= parsedCharacterCount && this.caretPosition <= charCountAfterCurrentLine;
            if (!isCaretInCurrentLine) {
                parsedCharacterCount = charCountAfterCurrentLine;
                continue;
            }
            let relativeSelectedIndex = this.caretPosition - parsedCharacterCount;
            let lineSectionUpToSelectedChar = currentLine.slice(0, relativeSelectedIndex);
            let sectionUpToSelectedAsContent = new ShapeContent(lineSectionUpToSelectedChar);
            caretPosPX.x = MeasureTextSize(sectionUpToSelectedAsContent, textDisplayInfo.fontSize, textDisplayInfo.fontFamily).x;
            caretPosPX.y = textLineHeight * i;
            break;
        }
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
            //case "Enter": this.fieldText = Utils.InsertStr(this.fieldText, this.caretPosition, '\n'); this.MoveCaret(1); return;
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
    UpdateFieldContentElements() {
        if (this.regularTextContainer === null)
            return;
        this.regularTextContainer.replaceChildren();
        this.UpdateTextSplitByLines();
        let selectionRange = this.GetSelectingRange();
        let charactersAppended = 0;
        for (let currentLineStr of this.textSplitByLines) {
            let currentLineElement = Utils.CreateDiv("ExpressionFieldLine", this.regularTextContainer);
            let relativeStartIndex = selectionRange.x - charactersAppended, relativeEndIndex = selectionRange.y - charactersAppended;
            let boundedStartIndex = Utils.Clamp(relativeStartIndex, 0, currentLineStr.length), boundedEndIndex = Utils.Clamp(relativeEndIndex, 0, currentLineStr.length);
            let currentLineSections = [
                currentLineStr.slice(0, boundedStartIndex),
                currentLineStr.slice(boundedStartIndex, boundedEndIndex),
                currentLineStr.slice(boundedEndIndex)
            ];
            if (!this.isSelecting)
                currentLineSections = [currentLineStr];
            for (let i = 0; i < currentLineSections.length; i++) {
                let currentSectionStr = currentLineSections[i];
                if (currentSectionStr.length === 0)
                    continue;
                let isSelectedSection = i === selectedSectionIndex;
                let currentSectionClass = isSelectedSection ? "ExpressionFieldSelectedText" : "";
                let currentSectionElement = Utils.CreateElement("span", currentSectionClass, currentLineElement);
                currentSectionElement.textContent = currentSectionStr;
            }
            charactersAppended += currentLineStr.length;
        }
    }
    UpdateTextSplitByLines() {
        if (this.expressionTextField === null)
            return;
        this.textSplitByLines.length = 0;
        let textSplitBySpacesArr = Utils.SplitBySpace(this.fieldText);
        let latestLineInfo = new TextFieldLineInfo();
        for (let currentSegment of textSplitBySpacesArr) {
            if (currentSegment.isNewline) {
                this.textSplitByLines.push(latestLineInfo.lineAsStr);
                latestLineInfo = new TextFieldLineInfo();
                continue;
            }
            this.ParseSegmentContentOnLineSplitUpdate(currentSegment.segmentContents, latestLineInfo);
            this.ParseSegmentSpacesOnLineSplitUpdate(currentSegment.succedingSpaceCount, latestLineInfo);
        }
        let appendLastLine = latestLineInfo.lineAsStr.length > 0 || textSplitBySpacesArr.length > 0 && textSplitBySpacesArr[textSplitBySpacesArr.length - 1].isNewline;
        if (appendLastLine)
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
    }
    ParseSegmentContentOnLineSplitUpdate(segmentContents, latestLineInfo) {
        let textDisplayInfo = new TextFieldTextDisplayInfo(this);
        let textAsShapeContent = new ShapeContent(segmentContents);
        let currentSegmentWidth = MeasureTextSize(textAsShapeContent, textDisplayInfo.fontSize, textDisplayInfo.fontFamily).x;
        let lineWidthAfterAppendingContents = latestLineInfo.lineWidth + currentSegmentWidth;
        let hasExceededLineWidth = lineWidthAfterAppendingContents > textDisplayInfo.maximumLineWidth;
        if (!hasExceededLineWidth) {
            latestLineInfo.lineAsStr += segmentContents;
            latestLineInfo.lineWidth = lineWidthAfterAppendingContents;
            return;
        }
        let isMultilineSegment = currentSegmentWidth >= textDisplayInfo.maximumLineWidth;
        if (!isMultilineSegment) {
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
            latestLineInfo.lineWidth = 0;
            latestLineInfo.lineAsStr = segmentContents;
            return;
        }
        if (isMultilineSegment)
            this.ParseMultilineSegmentOnLineSplitUpdate(segmentContents, latestLineInfo);
    }
    ParseMultilineSegmentOnLineSplitUpdate(segmentContents, latestLineInfo) {
        let textDisplayInfo = new TextFieldTextDisplayInfo(this);
        let appendPreviousLine = latestLineInfo.lineAsStr.length > 0;
        if (appendPreviousLine) {
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
        }
        latestLineInfo.Reset();
        for (let ch of segmentContents) {
            latestLineInfo.lineAsStr += ch;
            latestLineInfo.lineWidth = MeasureTextSize(new ShapeContent(latestLineInfo.lineAsStr), textDisplayInfo.fontSize, textDisplayInfo.fontFamily).x;
            let exceededLineBounds = latestLineInfo.lineWidth > textDisplayInfo.maximumLineWidth;
            if (!exceededLineBounds)
                continue;
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
            latestLineInfo.Reset();
        }
    }
    ParseSegmentSpacesOnLineSplitUpdate(segmentSpaceCount, latestLineInfo) {
        let textDisplayInfo = new TextFieldTextDisplayInfo(this);
        let remainingWidthToLineEnd = textDisplayInfo.maximumLineWidth - latestLineInfo.lineWidth;
        let maxSpacesInCurrentLine = Math.floor(remainingWidthToLineEnd / textDisplayInfo.singleSpaceWidth), maxSpacesInAnyLine = Math.floor(textDisplayInfo.maximumLineWidth / textDisplayInfo.singleSpaceWidth);
        let addedSpacesCountToCurrentLine = Math.min(segmentSpaceCount, maxSpacesInCurrentLine);
        latestLineInfo.lineAsStr += Utils.MultiplyStr(' ', addedSpacesCountToCurrentLine);
        let laterAddedSpacesCount = segmentSpaceCount - addedSpacesCountToCurrentLine;
        while (laterAddedSpacesCount > 0) {
            this.textSplitByLines.push(latestLineInfo.lineAsStr);
            let spacesAddedThisLine = Math.min(laterAddedSpacesCount, maxSpacesInAnyLine);
            latestLineInfo.lineAsStr = Utils.MultiplyStr(' ', spacesAddedThisLine);
            latestLineInfo.lineWidth = textDisplayInfo.singleSpaceWidth * spacesAddedThisLine;
            laterAddedSpacesCount -= spacesAddedThisLine;
        }
    }
    GetTextFieldMaximumWidth() {
        let textFieldWidth = Utils.GetPropertyPX(this.expressionTextField, "width"), maxDistFromRightEdge = Utils.GetFromRootPX("--expression-field-min-dist-from-edge"), textMaximumWidth = textFieldWidth - maxDistFromRightEdge;
        return textMaximumWidth;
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
