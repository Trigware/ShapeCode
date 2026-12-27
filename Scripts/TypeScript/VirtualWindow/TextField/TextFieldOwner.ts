import * as Utils from "@Utils"
import { WindowElementData } from "@Windows/VirtualWindowData.js"

import { LineSplitter, TextFieldTextStyle } from "./TextFieldLineSplitter.js"
import { TextFieldKeyPressManager } from "./TextFieldKeyPressManager.js"

const caretAnimationDuration: number = 1, durationThresholdForCaretVisiblity: number = 0.35;
const selectedLineSegmentIndex: number = 1;
const minimumScrollBarHeight: number = 0.1;
const secondsUntilScrollBarColorLerpFinished: number = 0.5;
const scrollingMagnitude: number = 0.6;
const textFieldDefaultLineCount: number = 7;
const inlinedTextFieldPadding: number = 1;
const textOffsetYCorrection: number = -1.5;

export class TextField {
    public customTextField: HTMLDivElement | null = null;
    public hiddenTextField: HTMLTextAreaElement | null = null;
    public textScrollBarContainer: HTMLDivElement | null = null;

    public defaultTextContainer: HTMLSpanElement | null = null;
    private regularTextContainer: HTMLDivElement | null = null;
    private textCaretElement: HTMLSpanElement | null = null;
    private textScrollBar: HTMLDivElement | null = null;
    public textFieldParent: HTMLDivElement | null = null;

    public fieldText: string = "";
    public caretPosition: number = 0;
    private timeAtFocused: number = 0;
    private timeAtScrollBarDragStarted: number = 0;
    private timeAtScrollBarDragEnded: number = 0;
    private timeAtLastCaretDragged: number = 0;
    private previousScrollBarInteractionState: boolean = false;
    private isFocused: boolean = false;
    public lineSplitter: LineSplitter = new LineSplitter();
    public keyPressManager: TextFieldKeyPressManager = new TextFieldKeyPressManager(this);

    public isSelecting: boolean = false;
    private isCaretOutOfBounds: boolean = false;
    public selectionStartIndex: number = 0;
    public cameraPos: Utils.Vec2 = Utils.Vec2.Zero();
    public cameraOffset: Utils.Vec2 = Utils.Vec2.Zero();
    private isDisposed: boolean = false;
    private updateCallbackId: number | null = null;
    private startedHoldingScrollBar: boolean = false;
    public isInlined: boolean = false;

    public constructor(fieldElementData: WindowElementData, fieldParent: HTMLDivElement, textFieldPosition: Utils.Vec2, isFieldInlined: boolean) {
        this.isInlined = isFieldInlined;
        this.SetupFieldElements(fieldElementData, fieldParent, textFieldPosition);
        this.SetupTextFieldEvents();
    }

    private SetupFieldElements(fieldElementData: WindowElementData, fieldParent: HTMLDivElement, textFieldPosition: Utils.Vec2) {
        this.textFieldParent = Utils.CreateDiv("TextFieldContainer", fieldParent);
        this.textFieldParent.addEventListener("click", (event: PointerEvent) => { event.preventDefault(); });
        Utils.SetVectorPropertyPX(this.textFieldParent, "--additional-offset", textFieldPosition);
        this.SetFieldSize();

        this.customTextField = Utils.CreateDiv("CustomTextField", this.textFieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", this.textFieldParent) as HTMLTextAreaElement;
        this.textScrollBarContainer = Utils.CreateDiv("TextFieldScrollBarContainer", this.textFieldParent);

        this.textScrollBar = Utils.CreateDiv("TextFieldScrollBar", this.textScrollBarContainer);
        this.textCaretElement = Utils.CreateElement("span", "TextFieldCaret", this.customTextField) as HTMLSpanElement;

        let defaultFieldText: string = fieldElementData.textContent.ToString();
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.customTextField) as HTMLSpanElement;
        this.regularTextContainer = Utils.CreateDiv("CustomFieldLinesContainer", this.customTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
    }

    private SetFieldSize() {
        let textFieldLineHeight: number = Utils.GetFromRootPX("--text-field-line-height");
        let textFieldLineCount: number = this.isInlined ? 1 : textFieldDefaultLineCount;
        let textFieldMainHeight: number = textFieldLineCount * textFieldLineHeight;
        let textFieldActualHeight: number = textFieldMainHeight;

        let fieldUsedInlinePadding: number = this.isInlined ? inlinedTextFieldPadding : 0;
        Utils.SetPropertyPX(this.textFieldParent, "--inline-field-padding-y", fieldUsedInlinePadding);
        let textFieldPaddingSize: number = Utils.GetFromRootPX("--text-field-padding-y"),
            textFieldBorderSize: number = Utils.GetFromRootPX("--text-field-border-size");
        textFieldActualHeight += textFieldPaddingSize + textFieldBorderSize + fieldUsedInlinePadding * 2;

        let textOffsetForVerticalCenter: number = (textFieldActualHeight - textFieldMainHeight) / 2;
        textOffsetForVerticalCenter += textOffsetYCorrection;
        if (!this.isInlined) textOffsetForVerticalCenter = 0;
        Utils.SetPropertyPX(this.textFieldParent, "--text-y-offset", textOffsetForVerticalCenter);
        Utils.SetPropertyPX(this.textFieldParent, "--field-size-y", textFieldActualHeight);
    }

    private SetupTextFieldEvents() {
        if (this.hiddenTextField === null) return;

        this.hiddenTextField.addEventListener("keydown", (event: KeyboardEvent) => { this.keyPressManager.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("contextmenu", (event: MouseEvent) => { event.preventDefault(); });

        this.hiddenTextField.addEventListener("copy", (event: ClipboardEvent) => { this.keyPressManager.CopySelectedText(event); });
        this.hiddenTextField.addEventListener("paste", (event: ClipboardEvent) => { this.keyPressManager.PasteSelectedText(event); });
        this.hiddenTextField.addEventListener("cut", (event: ClipboardEvent) => { this.keyPressManager.CutSelectedText(event); });

        this.hiddenTextField.addEventListener("focus", () => { this.isFocused = true; this.timeAtFocused = performance.now(); });
        this.hiddenTextField.addEventListener("blur", () => { this.isFocused = false; this.isSelecting = false; this.UpdateFieldContentElements(); })
    }

    public OnUpdate() {
        let timeSinceGrabbedFocus: number = Utils.GetSecondsSince(this.timeAtFocused),
            timeSinceLastKeyPress: number = Utils.GetSecondsSince(this.keyPressManager.timeAtLastKeyPress),
            timeSinceLastCaretDragged: number = Utils.GetSecondsSince(this.timeAtLastCaretDragged);
        
        let caretAnimationProgress: number = (timeSinceGrabbedFocus % caretAnimationDuration) / caretAnimationDuration;
        let isCurrentlyTyping: boolean = timeSinceLastKeyPress < durationThresholdForCaretVisiblity,
            hasCaretBeenDraggedRecently: boolean = timeSinceLastCaretDragged < durationThresholdForCaretVisiblity,
            isCaretVisibleForAnimation: boolean = caretAnimationProgress < 0.5;
        
        let isCaretInRegularState: boolean = this.isFocused && !this.isCaretOutOfBounds,
            shouldCaretBeSeen: boolean = isCaretVisibleForAnimation || isCurrentlyTyping || hasCaretBeenDraggedRecently;
        let makeCaretVisible: boolean = isCaretInRegularState && shouldCaretBeSeen;

        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        this.UpdateScrollBar();
        this.HandleMouseWheelScrolling();
        if (Utils.inputManager.IsHeld(Utils.MouseButton.Left)) this.HandleMouseInteraction();
        this.updateCallbackId = requestAnimationFrame(() => { this.OnUpdate(); });
    }

    public Dispose() {
        if (this.isDisposed) return;

        this.isDisposed = true;
        if (this.updateCallbackId !== null) cancelAnimationFrame(this.updateCallbackId);
    }

    public GetSize(): Utils.Vec2 {
        if (this.textFieldParent === null) return Utils.Vec2.Zero();

        let textFieldSize: Utils.Vec2 = Utils.Vec2.Zero();
        let textFieldHeight: number = Utils.GetPropertyPX(this.textFieldParent, "--field-size-y"),
            textFieldVerticalPadding: number = Utils.GetFromRootPX("--text-field-padding-y"),
            textFieldBorderSize: number = Utils.GetFromRootPX("--text-field-border-size"),
            textFieldBottomMargin: number = Utils.GetFromRootPX("--text-field-bottom-margin-size");
        
        let fieldUsedInlinePadding: number = this.isInlined ? inlinedTextFieldPadding : 0;
        textFieldSize.y = textFieldHeight + (textFieldVerticalPadding + textFieldBorderSize) * 2 + textFieldBottomMargin;
        textFieldSize.y += fieldUsedInlinePadding * 2;
        return textFieldSize;
    }

    public UpdateFieldContentElements() {
        if (this.regularTextContainer === null) return;

        this.regularTextContainer.replaceChildren();
        let maxLineCountInField: number = this.GetMaxLineCount();
        let summedCameraY: number = this.cameraPos.y + this.cameraOffset.y;
        let roundedLastLineIndex: number = Math.ceil(summedCameraY + maxLineCountInField);
        let usedLastLineIndex: number = Math.min(roundedLastLineIndex, this.lineSplitter.textSplitByLines.length);

        let selectionRange: Utils.Vec2 = this.GetSelectingRange();
        let lineBeginIndex: number = this.GetLineCharIndex(this.cameraPos.y);

        for (let i: number = this.cameraPos.y; i < usedLastLineIndex; i++) {
            let currentLine: string = this.lineSplitter.textSplitByLines[i];
            currentLine = currentLine.replace('\n', ' ');
            let lineSinceFieldBegin: string = currentLine.substring(this.cameraPos.x);

            let customTextFieldLine: HTMLDivElement = Utils.CreateDiv("CustomTextFieldLine", this.regularTextContainer);
            let lineSelectStart: number = Utils.Clamp(selectionRange.x - lineBeginIndex - this.cameraPos.x, 0, lineSinceFieldBegin.length),
                lineSelectEnd: number = Utils.Clamp(selectionRange.y - lineBeginIndex - this.cameraPos.x, 0, lineSinceFieldBegin.length);
            
            let lineSegmentsArray: string[] = [
                lineSinceFieldBegin.slice(0, lineSelectStart),
                lineSinceFieldBegin.slice(lineSelectStart, lineSelectEnd),
                lineSinceFieldBegin.slice(lineSelectEnd)
            ]

            if (!this.isSelecting) lineSegmentsArray = [lineSinceFieldBegin];

            for (let i: number = 0; i < lineSegmentsArray.length; i++) {
                let lineSegmentAsStr: string = lineSegmentsArray[i];
                if (lineSegmentAsStr.length === 0) continue;

                let currentSegmentClass: string = i === selectedLineSegmentIndex ? "CustomTextFieldSelectedText" : "";
                let currentSegmentSpan: HTMLSpanElement = Utils.CreateElement("span", currentSegmentClass, customTextFieldLine);
                currentSegmentSpan.textContent = lineSegmentAsStr;
            }

            lineBeginIndex += lineSinceFieldBegin.length;
        }

        Utils.SetProperty(this.regularTextContainer, "--camera-y-offset", this.cameraOffset.y.toString());
        this.SetCaretPositionPX();
    }

    public GetSelectingRange(): Utils.Vec2 {
        let selectingRange: Utils.Vec2 = new Utils.Vec2(
            Math.min(this.selectionStartIndex, this.caretPosition),
            Math.max(this.selectionStartIndex, this.caretPosition)
        );

        if (!this.isSelecting) selectingRange = Utils.Vec2.Zero();
        return selectingRange;
    }

    public GetMaxLineCount() {
        let lineHeight: number = Utils.GetFromRootPX("--text-field-line-height");
        let textFieldHeight: number = Utils.GetPropertyPX(this.customTextField, "--field-size-y");
        let maxLineCountInField: number = Math.floor(textFieldHeight / lineHeight);
        return maxLineCountInField;
    }

    private UpdateScrollBar() {
        if (this.textScrollBar === null || this.textScrollBarContainer === null) return;

        let maxDisplayedLineCount: number = this.GetMaxLineCount(), currentLineCount: number = this.lineSplitter.textSplitByLines.length;
        let displayedPortion: number = currentLineCount === 0 ? 1 : maxDisplayedLineCount / currentLineCount;
        displayedPortion = Utils.Clamp(displayedPortion, minimumScrollBarHeight, 1);

        let areLinesPartiallyHidden: boolean = currentLineCount > maxDisplayedLineCount;
        let scrollBarContainerVisibilityStatus: string = areLinesPartiallyHidden ? "visible" : "hidden";
        Utils.SetProperty(this.textScrollBarContainer, "visibility", scrollBarContainerVisibilityStatus);
        if (!areLinesPartiallyHidden) return;
        Utils.SetProperty(this.textScrollBar, "--visible-text-portion", displayedPortion.toString())

        let isMouseInsideScrollBar: boolean = Utils.IsMouseInsideElement(this.textScrollBarContainer);
        let isHoldingLeftMouseButton: boolean = Utils.inputManager.IsHeld(Utils.MouseButton.Left);
        let willHandleScrollBarInteraction: boolean = isHoldingLeftMouseButton && (isMouseInsideScrollBar || this.startedHoldingScrollBar);
        if (!isHoldingLeftMouseButton) this.startedHoldingScrollBar = false;
        if (willHandleScrollBarInteraction) this.HandleScrollBarInteraction();

        let maxCameraYPos: number = this.keyPressManager.GetMaxCameraY();
        let summedCameraY: number = this.cameraPos.y + this.cameraOffset.y;
        let scrollBarPos: number = Utils.Clamp(summedCameraY / maxCameraYPos, 0, 1);
        Utils.SetProperty(this.textScrollBar, "--scroll-bar-pos", scrollBarPos.toString());
        let timeSinceScrollBarDragStarted: number = Utils.GetSecondsSince(this.timeAtScrollBarDragStarted);
        if (!willHandleScrollBarInteraction) timeSinceScrollBarDragStarted = 0;

        let hasEndedScrollBarInteraction: boolean = !willHandleScrollBarInteraction && this.previousScrollBarInteractionState;
        if (hasEndedScrollBarInteraction) this.timeAtScrollBarDragEnded = performance.now();
        let timeSinceScrollBarDragEnded: number = Utils.GetSecondsSince(this.timeAtScrollBarDragEnded);

        let scrollBarTransitionValue: number = timeSinceScrollBarDragStarted / secondsUntilScrollBarColorLerpFinished;
        if (!willHandleScrollBarInteraction) scrollBarTransitionValue = 1 - timeSinceScrollBarDragEnded / secondsUntilScrollBarColorLerpFinished;
        scrollBarTransitionValue = Utils.Clamp(scrollBarTransitionValue, 0, 1);
        Utils.SetProperty(this.textScrollBar, "--color-transition-value", scrollBarTransitionValue.toString());
        this.previousScrollBarInteractionState = willHandleScrollBarInteraction;
    }

    private HandleMouseWheelScrolling() {
        if (!this.isFocused) return;
        let scrollDir: number = Utils.inputManager.GetScrollDir().y * scrollingMagnitude;
        this.keyPressManager.UpdateCameraPos(new Utils.Vec2(0, scrollDir));
    }

    private HandleMouseInteraction() {
        if (this.customTextField === null || !this.isFocused) return;
        let relativeMousePos: Utils.Vec2 = Utils.GetRelativeMouseElementPos(this.customTextField);
        this.MoveCameraWithMouse(relativeMousePos);

        let clickedCaretPosVec: Utils.Vec2 = this.GetClickedVecCaretPos(relativeMousePos);
        let clickedCaretLinearPos: number = this.ConvertVecCaretPosToLinear(clickedCaretPosVec);
        if (!this.isSelecting) this.selectionStartIndex = this.caretPosition;

        let hasCaretMoved: boolean = clickedCaretLinearPos !== this.caretPosition;
        this.caretPosition = clickedCaretLinearPos;
        let hasTappedWithMouse: boolean = Utils.inputManager.IsTapped(Utils.MouseButton.Left),
            isHoldingShiftButton: boolean = Utils.inputManager.IsHeld(Utils.ResolvedKey.Shift);
        
        let resetSelectionStart: boolean = hasTappedWithMouse && !isHoldingShiftButton;
        if (hasTappedWithMouse) this.isSelecting = true;
        if (resetSelectionStart) this.selectionStartIndex = this.caretPosition;

        let hasTextFieldUpdated: boolean = hasCaretMoved || resetSelectionStart;
        if (hasCaretMoved) this.keyPressManager.AddCurrentTextAction();
        if (hasTextFieldUpdated) { this.timeAtLastCaretDragged = performance.now(); this.UpdateFieldContentElements(); }
    }

    private MoveCameraWithMouse(mousePos: Utils.Vec2) {
        if (this.customTextField === null) return;

        let containerSize: Utils.Vec2 = Utils.GetElementSize(this.customTextField);
        let isInsideContainerX: boolean = mousePos.x >= 0 && mousePos.x <= containerSize.x,
            isInsideContainerY: boolean = mousePos.y >= 0 && mousePos.y <= containerSize.y;
        
        let cameraDiffDirection: Utils.Vec2 = Utils.Vec2.Zero();
        if (!isInsideContainerX) cameraDiffDirection.x = mousePos.x < 0 ? -1 : 1;
        if (!isInsideContainerY) cameraDiffDirection.y = mousePos.y < 0 ? -1 : 1;

        let actualCameraDiff: Utils.Vec2 = cameraDiffDirection.Times(scrollingMagnitude);
        this.keyPressManager.UpdateCameraPos(actualCameraDiff);
    }

    private GetClickedVecCaretPos(mousePos: Utils.Vec2): Utils.Vec2 {
        let textLineHeight: number = Utils.GetFromRootPX("--text-field-line-height");
        let totalLineCount: number = this.lineSplitter.textSplitByLines.length;
        let clickedCaretPosition: Utils.Vec2 = Utils.Vec2.Zero();

        let mouseYOffset: number = this.cameraPos.y * textLineHeight;
        let offsetedMousePosY: number = mousePos.y + mouseYOffset;
        let actualClickedLineIndex: number = Math.floor(offsetedMousePosY / textLineHeight);
        clickedCaretPosition.y = Utils.Clamp(actualClickedLineIndex, 0, totalLineCount - 1);

        let clickedLineText: string = this.GetLineText(clickedCaretPosition.y);
        let textFieldStyle: TextFieldTextStyle = new TextFieldTextStyle(this);
        clickedCaretPosition.x = clickedLineText.length;
        let cameraXPos: number = this.cameraPos.x;

        for (let i: number = cameraXPos; i <= clickedLineText.length; i++) {
            let currentSubstr: string = clickedLineText.slice(cameraXPos, i);
            let currentSubstrWidth: number = textFieldStyle.GetTextWidth(currentSubstr);
            let cursorIsAfterSubstr: boolean = currentSubstrWidth - mousePos.x > 0;
            if (!cursorIsAfterSubstr) continue;

            let isCursorBehindLine: boolean = i <= cameraXPos;
            if (isCursorBehindLine) { clickedCaretPosition.x = cameraXPos; break; }

            let currentGlyph: string = clickedLineText[i - 1];
            let currentGlyphWidth: number = textFieldStyle.GetTextWidth(currentGlyph);
            let lineUpToMidpointWidth: number = currentSubstrWidth - currentGlyphWidth / 2;
            let mouseDiffFromMidpoint: number = mousePos.x - lineUpToMidpointWidth;

            clickedCaretPosition.x = i;
            let isCloserToPreviousGlyph: boolean = mouseDiffFromMidpoint < 0;
            if (isCloserToPreviousGlyph) clickedCaretPosition.x--;
            break;
        }

        return clickedCaretPosition;
    }

    private ConvertVecCaretPosToLinear(caretVecPos: Utils.Vec2): number {
        let currentCharacterCount: number = 0;
        let totalLineCount: number = this.lineSplitter.textSplitByLines.length;
        
        for (let i: number = 0; i <= caretVecPos.y; i++) {
            let currentLine: string = this.GetLineText(i);
            let isAtLastCaretLine: boolean = i === caretVecPos.y, isAtLastTotalLine: boolean = i === totalLineCount - 1;
            let currentLineLength: number = currentLine.length;

            if (!isAtLastCaretLine) { currentCharacterCount += currentLineLength; continue; }
            let maximumAppendedCharCount: number = isAtLastTotalLine ? currentLineLength : currentLineLength - 1;
            let appendedCharCount: number = Math.min(caretVecPos.x, maximumAppendedCharCount);
            currentCharacterCount += appendedCharCount; break;
        }

        return currentCharacterCount;
    }

    private HandleScrollBarInteraction() {
        if (this.textScrollBarContainer === null || this.textScrollBar === null) return;

        if (!this.startedHoldingScrollBar) this.timeAtScrollBarDragStarted = performance.now();
        this.startedHoldingScrollBar = true;
        let scrollBarContainerHeight: number = Utils.GetElementSize(this.textScrollBarContainer).y;
        let mouseToContainerRelativeY: number = Utils.GetRelativeMouseElementPos(this.textScrollBarContainer).y;
        let scrollBarMargin: number = Utils.GetPropertyPX(this.textScrollBar, "--margin-size");
        mouseToContainerRelativeY -= scrollBarMargin; scrollBarContainerHeight -= scrollBarMargin * 2;

        let visibleTextPortion: number = Utils.GetNumericProperty(this.textScrollBar, "--visible-text-portion"),
            mouseContainerPortion: number = mouseToContainerRelativeY / scrollBarContainerHeight,
            halfVisiblePortion: number = visibleTextPortion / 2;
        let distToScrollBegin: number = Math.max(mouseContainerPortion - halfVisiblePortion, 0)

        let scrollBarPos: number = distToScrollBegin / (1 - visibleTextPortion);
        scrollBarPos = Utils.Clamp(scrollBarPos, 0, 1);
        let maxCameraYPos: number = this.keyPressManager.GetMaxCameraY();

        let calculateCameraY: number = maxCameraYPos * scrollBarPos;
        this.cameraPos.y = Math.floor(calculateCameraY);
        this.cameraOffset.y = calculateCameraY - this.cameraPos.y;
        this.UpdateFieldContentElements();
    }

    public GetCaretAbsoluteVectorPosition(): Utils.Vec2 {
        let currentCharacterCount: number = 0;
        let textLinesArr: string[] = this.lineSplitter.textSplitByLines;
        let lineCount: number = textLinesArr.length;

        for (let i: number = 0; i < lineCount; i++) {
            let currentLine: string = textLinesArr[i];
            let lineLength: number = currentLine.length;
            let charCountAfterLine: number = currentCharacterCount + lineLength;
            let relativeCaretPos: number = this.caretPosition - currentCharacterCount;

            let isCaretAtCurrentLine: boolean = relativeCaretPos >= 0 && relativeCaretPos <= lineLength;
            if (!isCaretAtCurrentLine) { currentCharacterCount = charCountAfterLine; continue; }

            let isAtLastCharInLine: boolean = relativeCaretPos === lineLength, isCaretLineLast: boolean = i === lineCount - 1;
            let forceNewline: boolean = isAtLastCharInLine && !isCaretLineLast;
            let newLineCaretPos: Utils.Vec2 = new Utils.Vec2(0, i + 1);
            if (forceNewline) return newLineCaretPos;
            
            let regularCaretPos: Utils.Vec2 = new Utils.Vec2(relativeCaretPos, i);
            return regularCaretPos;
        }

        return Utils.Vec2.Zero();
    }

    public SetCaretPositionPX() {
        let textStyle: TextFieldTextStyle = new TextFieldTextStyle(this);
        let absoluteCaretVecPos: Utils.Vec2 = this.GetCaretAbsoluteVectorPosition(),
            relativeCaretVecPos: Utils.Vec2 = absoluteCaretVecPos.Minus(0, this.cameraPos.y + this.cameraOffset.y);
        
        let maxLineCountInField: number = this.GetMaxLineCount();
        this.isCaretOutOfBounds = relativeCaretVecPos.y >= maxLineCountInField || relativeCaretVecPos.y < 0; 

        let lineHeight: number = Utils.GetFromRootPX("--text-field-line-height");
        let caretPosPX: Utils.Vec2 = new Utils.Vec2(0, relativeCaretVecPos.y * lineHeight);
        let lineCount: number = this.lineSplitter.textSplitByLines.length;

        let affectedLineContents: string = absoluteCaretVecPos.y < lineCount ? this.lineSplitter.textSplitByLines[absoluteCaretVecPos.y] : "";
        let visibleTextUpToCaret: string = affectedLineContents.slice(this.cameraPos.x, absoluteCaretVecPos.x);
        
        caretPosPX.x = textStyle.GetTextWidth(visibleTextUpToCaret);
        Utils.SetVectorPropertyPX(this.textCaretElement, "--caret-pos", caretPosPX);
    }

    public GetLineText(lineNumber: number): string {
        let textLinesArr: string[] = this.lineSplitter.textSplitByLines;
        let isLineOutOfBounds: boolean = lineNumber < 0 || lineNumber >= textLinesArr.length;
        return isLineOutOfBounds ? "" : textLinesArr[lineNumber];
    }

    public GetLineCharIndex(lineNumber: number): number {
        let currentCharacterCount: number = 0;
        let textLinesArr: string[] = this.lineSplitter.textSplitByLines;

        for (let i: number = 0; i < lineNumber; i++) {
            let isLineOutOfBounds: boolean = i >= textLinesArr.length;
            if (isLineOutOfBounds) break;
            let currentLine: string = textLinesArr[i];
            currentCharacterCount += currentLine.length;
        }

        return currentCharacterCount;
    }
}