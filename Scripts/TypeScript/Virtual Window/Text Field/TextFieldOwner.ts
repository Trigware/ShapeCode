import * as Utils from "@Utils"
import { WindowElementAttribute, WindowElementData } from "@Windows/VirtualWindowData.js"

import { LineSplitter, TextFieldTextStyle } from "./TextFieldLineSplitter.js"
import { TextFieldKeyPressManager } from "./TextFieldKeyPressManager.js"

const caretAnimationDuration: number = 1, durationThresholdForTyping: number = 0.35;
const selectedLineSegmentIndex: number = 1;
const minimumScrollBarHeight: number = 0.1;
const secondsUntilScrollBarColorLerpFinished: number = 0.5;

export class TextField {
    public expressionTextField: HTMLDivElement | null = null;
    public hiddenTextField: HTMLTextAreaElement | null = null;
    public textScrollBarContainer: HTMLDivElement | null = null;

    public defaultTextContainer: HTMLSpanElement | null = null;
    private regularTextContainer: HTMLDivElement | null = null;
    private textCaretElement: HTMLSpanElement | null = null;
    private textScrollBar: HTMLDivElement | null = null;

    public fieldText: string = "";
    public caretPosition: number = 0;
    private timeAtFocused: number = 0;
    private timeAtScrollBarDragStarted: number = 0;
    private timeAtScrollBarDragEnded: number = 0;
    private previousScrollBarInteractionState: boolean = false;
    private isFocused: boolean = false;
    public lineSplitter: LineSplitter = new LineSplitter();
    public keyPressManager: TextFieldKeyPressManager = new TextFieldKeyPressManager(this);

    public isSelecting: boolean = false;
    private isCaretOutOfBounds: boolean = false;
    public selectionStartIndex: number = 0;
    public cameraYPos: number = 0;
    private cameraYOffset: number = 0;
    private isDisposed: boolean = false;
    private updateCallbackId: number | null = null;
    private startedHoldingScrollBar: boolean = false;

    public constructor(fieldElementData: WindowElementData, fieldParent: HTMLDivElement) {
        this.SetupFieldElements(fieldElementData, fieldParent);
        this.SetupTextFieldEvents();
    }

    private SetupFieldElements(fieldElementData: WindowElementData, fieldParent: HTMLDivElement) {
        this.expressionTextField = Utils.CreateDiv("ExpressionTextField", fieldParent);
        this.hiddenTextField = Utils.CreateElement("textarea", "HiddenTextField", fieldParent) as HTMLTextAreaElement;
        this.textScrollBarContainer = Utils.CreateDiv("TextFieldScrollBarContainer", fieldParent);

        this.textScrollBar = Utils.CreateDiv("TextFieldScrollBar", this.textScrollBarContainer);
        this.textCaretElement = Utils.CreateElement("span", "ExpressionFieldCaret", this.expressionTextField) as HTMLSpanElement;

        let defaultFieldText: string = fieldElementData.Get(WindowElementAttribute.Default);
        this.defaultTextContainer = Utils.CreateElement("span", "TextFieldDefault", this.expressionTextField) as HTMLSpanElement;
        this.regularTextContainer = Utils.CreateDiv("ExpressionFieldTextContainer", this.expressionTextField);
        this.defaultTextContainer.textContent = defaultFieldText;
    }

    private SetupTextFieldEvents() {
        if (this.hiddenTextField === null) return;

        this.hiddenTextField.addEventListener("keydown", (event: KeyboardEvent) => { this.keyPressManager.OnKeyTyped(event); });
        this.hiddenTextField.addEventListener("contextmenu", (event: MouseEvent) => { event.preventDefault(); });

        this.hiddenTextField.addEventListener("copy", (event: ClipboardEvent) => { this.keyPressManager.CopySelectedText(event); });
        this.hiddenTextField.addEventListener("paste", (event: ClipboardEvent) => { this.keyPressManager.PasteSelectedText(event); });
        this.hiddenTextField.addEventListener("cut", (event: ClipboardEvent) => { this.keyPressManager.CutSelectedText(event); });

        this.hiddenTextField.addEventListener("focus", () => { this.isFocused = true; this.timeAtFocused = performance.now(); });
        this.hiddenTextField.addEventListener("blur", () => { this.isFocused = false; })
    }

    public OnUpdate() {
        let timeSinceGrabbedFocus: number = Utils.GetSecondsSince(this.timeAtFocused),
            timeSinceLastKeyPress: number = Utils.GetSecondsSince(this.keyPressManager.timeAtLastKeyPress);
        
        let caretAnimationProgress: number = (timeSinceGrabbedFocus % caretAnimationDuration) / caretAnimationDuration;
        let isCurrentlyTyping: boolean = timeSinceLastKeyPress < durationThresholdForTyping, isCaretVisibleForAnimation: boolean = caretAnimationProgress < 0.5;
        let makeCaretVisible: boolean = this.isFocused && !this.isCaretOutOfBounds && (isCaretVisibleForAnimation || isCurrentlyTyping);

        Utils.SetProperty(this.textCaretElement, "visibility", makeCaretVisible ? "visible" : "hidden");
        this.UpdateScrollBar();
        this.updateCallbackId = requestAnimationFrame(() => { this.OnUpdate(); });
    }

    public Dispose() {
        if (this.isDisposed) return;

        this.isDisposed = true;
        if (this.updateCallbackId !== null) cancelAnimationFrame(this.updateCallbackId);
    }

    public UpdateFieldContentElements() {
        if (this.regularTextContainer === null) return;

        this.regularTextContainer.replaceChildren();
        let maxLineCountInField: number = this.GetMaxLineCount();
        let lastLineIndex: number = Math.min(Math.ceil(this.cameraYPos + this.cameraYOffset + maxLineCountInField), this.lineSplitter.textSplitByLines.length);

        let selectionRange: Utils.Vec2 = this.GetSelectingRange();
        let lineBeginIndex: number = this.GetLineCharIndex(this.cameraYPos);

        for (let i: number = this.cameraYPos; i < lastLineIndex; i++) {
            let currentLine: string = this.lineSplitter.textSplitByLines[i];
            currentLine = currentLine.replace('\n', ' ');
            let expressionFieldLine: HTMLDivElement = Utils.CreateDiv("ExpressionFieldLine", this.regularTextContainer);
            let lineSelectStart: number = Utils.Clamp(selectionRange.x - lineBeginIndex, 0, currentLine.length),
                lineSelectEnd: number = Utils.Clamp(selectionRange.y - lineBeginIndex, 0, currentLine.length);
            
            let lineSegmentsArray: string[] = [
                currentLine.slice(0, lineSelectStart),
                currentLine.slice(lineSelectStart, lineSelectEnd),
                currentLine.slice(lineSelectEnd)
            ]

            if (!this.isSelecting) lineSegmentsArray = [currentLine];

            for (let i: number = 0; i < lineSegmentsArray.length; i++) {
                let lineSegmentAsStr: string = lineSegmentsArray[i];
                if (lineSegmentAsStr.length === 0) continue;

                let currentSegmentClass: string = i === selectedLineSegmentIndex ? "ExpressionFieldSelectedText" : "";
                let currentSegmentSpan: HTMLSpanElement = Utils.CreateElement("span", currentSegmentClass, expressionFieldLine);
                currentSegmentSpan.textContent = lineSegmentAsStr;
            }

            lineBeginIndex += currentLine.length;
        }

        Utils.SetProperty(this.regularTextContainer, "--text-offset", this.cameraYOffset.toString());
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
        let lineHeight: number = Utils.GetFromRootPX("--expression-field-line-height");
        let textFieldHeight: number = Utils.GetPropertyPX(this.expressionTextField, "--field-size-y");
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
        Utils.SetProperty(this.textScrollBar, "--visible-text-portion", displayedPortion.toString())

        let isMouseInsideScrollBar: boolean = Utils.IsMouseInsideElement(this.textScrollBarContainer);
        let isHoldingLeftMouseButton: boolean = Utils.activeMouse.IsHeld(Utils.MouseButton.Left);
        let willHandleScrollBarInteraction: boolean = isHoldingLeftMouseButton && (isMouseInsideScrollBar || this.startedHoldingScrollBar);
        if (!isHoldingLeftMouseButton) this.startedHoldingScrollBar = false;
        if (willHandleScrollBarInteraction) this.HandleScrollBarInteraction();

        let maxCameraYPos: number = this.keyPressManager.GetMaxCameraY();
        let scrollBarPos: number = Utils.Clamp((this.cameraYPos + this.cameraYOffset) / maxCameraYPos, 0, 1);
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

    private HandleScrollBarInteraction() {
        if (this.textScrollBarContainer === null || this.textScrollBar === null) return;

        if (!this.startedHoldingScrollBar) this.timeAtScrollBarDragStarted = performance.now();
        this.startedHoldingScrollBar = true;
        let scrollBarContainerHeight: number = Utils.GetElementSize(this.textScrollBarContainer).y;
        let mouseToContainerRelativeY: number = Utils.GetRelativeMouseElementPos(this.textScrollBarContainer).y;
        let scrollBarMargin: number = Utils.GetPropertyPX(this.textScrollBar, "--margin-size");
        mouseToContainerRelativeY -= scrollBarMargin; scrollBarContainerHeight -= scrollBarMargin;

        let visibleTextPortion: number = Utils.GetNumericProperty(this.textScrollBar, "--visible-text-portion");
        let scrollBarDraggableHeight: number = scrollBarContainerHeight * (1 - visibleTextPortion / 2);
        let mouseContainerPortion: number = Math.max(mouseToContainerRelativeY / scrollBarDraggableHeight, 0);
        let scrollBarPos: number = mouseContainerPortion;
        scrollBarPos = Utils.Clamp(scrollBarPos, 0, 1);
        let maxCameraYPos: number = this.keyPressManager.GetMaxCameraY();

        let calculateCameraY: number = maxCameraYPos * scrollBarPos;
        this.cameraYPos = Math.floor(calculateCameraY);
        this.cameraYOffset = calculateCameraY - this.cameraYPos;
        this.keyPressManager.HandlePostKeyTyped();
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
            relativeCaretVecPos: Utils.Vec2 = absoluteCaretVecPos.Minus(0, this.cameraYPos);
        
        let maxLineCountInField: number = this.GetMaxLineCount();
        this.isCaretOutOfBounds = relativeCaretVecPos.y >= maxLineCountInField || relativeCaretVecPos.y < 0; 

        let lineHeight: number = Utils.GetFromRootPX("--expression-field-line-height");
        let caretPosPX: Utils.Vec2 = new Utils.Vec2(0, relativeCaretVecPos.y * lineHeight);
        let lineCount: number = this.lineSplitter.textSplitByLines.length;

        let affectedLineContents: string = absoluteCaretVecPos.y < lineCount ? this.lineSplitter.textSplitByLines[absoluteCaretVecPos.y] : "";
        let lineUpToCaret: string = affectedLineContents.slice(0, absoluteCaretVecPos.x);
        
        caretPosPX.x = textStyle.GetTextWidth(lineUpToCaret);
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