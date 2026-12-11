import { Breakpoint } from "./AnnotationElements";

const startPerformance = performance.now();

export class Vec2 {
    public x: number = 0;
    public y: number = 0;

    public constructor(x: number, y: number) { this.x = x; this.y = y; }
    public static Zero() { return new Vec2(0, 0); }

    public Plus(x: number, y: number): Vec2 { return new Vec2(this.x + x, this.y + y); }
    public Minus(x: number, y: number): Vec2 { return new Vec2(this.x - x, this.y - y); }
    public Times(x: number, y: number = x): Vec2 { return new Vec2(this.x * x, this.y * y); }
    public Divide(x: number, y: number = x): Vec2 { return new Vec2(this.x / x, this.y / y); }
    public Negate(): Vec2 { return new Vec2(-this.x, -this.y); }

    public IsInsideOf(x: number, y: number, w: number, h: number): boolean {
        return this.x >= x && this.y >= y && this.x <= w && this.y <= h;
    }
    public static FromAngleDeg(angleDegrees: number): Vec2 { return Vec2.FromAngleRad(DegToRad(angleDegrees)); }
    public static FromAngleRad(angleRadians: number): Vec2 { return new Vec2(Math.cos(angleRadians), Math.sin(angleRadians)); }
    public Sign(): Vec2 { return new Vec2(Math.sign(this.x), Math.sign(this.y)); }
    public AsRadians(): number { return Math.atan2(this.y, this.x) }

    public Equals(other: Vec2): boolean { return this.x === other.x && this.y === other.y; }
    public ToString(): string { return `(x: ${this.x}, y: ${this.y})`; }
    public Copy(): Vec2 {
        let copiedVector: Vec2 = Vec2.Zero();
        copiedVector.x = this.x; copiedVector.y = this.y;
        return copiedVector;
    }

    public Abs(): Vec2 { return new Vec2(Math.abs(this.x), Math.abs(this.y)); }
    public Dist(other: Vec2): number { return Math.sqrt((this.x - other.x) ** 2 + (this.y - other.y) ** 2); }
    public Magnitude(): number { return Math.sqrt(this.x ** 2 + this.y ** 2); }

    private ThrowIfInvalidAxis(axisIndex: number) { if (axisIndex >= 2 || axisIndex < 0) throw new Error("Invalid vector axis index!"); }

    public GetAxis(axisIndex: number): number {
        this.ThrowIfInvalidAxis(axisIndex); return axisIndex === 0 ? this.x : this.y;
    }

    public SetAxis(axisIndex: number, newValue: number) {
        this.ThrowIfInvalidAxis(axisIndex);
        if (axisIndex === 0) this.x = newValue;
        if (axisIndex === 1) this.y = newValue;
    }

    public Normalized(): Vec2 {
        let magnitude: number = this.Magnitude();
        if (magnitude === 0) return Vec2.Zero();
        return this.Divide(magnitude);
    }
}

export function GetTimeSinceStarted(): number {
    return (performance.now() - startPerformance) / 1000.0;
}

export function EaseInOut(t: number, power: number = 2): number {
    if (t < 0.5) return Math.pow(2 * t, power) / 2;
    return 1 - Math.pow(2 * (1 - t), power) / 2;
}

export function EaseIn(t: number, power: number = 2): number {
    return Math.pow(t, power);
}

export function Lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

export async function UseFileContents(fileDir: string, useFunction: (fileContent: string) => void) {
    const usedDirectory: string = "./" + fileDir;
    const response: Response = await fetch(usedDirectory);
    if (!response.ok) return;
    let fileContents: Promise<string> = response.text();
    fileContents.then(useFunction);
}

export function GetPercentage(value: number): string {
    return (value * 100).toString() + "%";
}

export function GetNumericPixels(value: string): number {
    let suffixStartIndex: number = value.indexOf("px");
    let valueWithoutSuffix: string = value.substring(0, suffixStartIndex);
    let numericalValue: number = Number(valueWithoutSuffix);
    return numericalValue;
}

export function Clamp(value: number, min: number, max: number): number {
    if (value < min) return min;
    if (value > max) return max;
    return value;
}

export function GetAnimationProgress(animationDelay: number, animationDuration: number): number {
    let timeSinceStarted: number = GetTimeSinceStarted();
    let timeSinceAnimationStarted: number = Math.max(timeSinceStarted - animationDelay, 0);
    let animationProgress: number = Math.min(timeSinceAnimationStarted / animationDuration, 1);
    return animationProgress;
}

export function InverseLerp(a: number, b: number, v: number): number {
    return (v - a) / b;
}

export function GetMousePos(): Vec2 { return activeMouse.GetPosition(); }

export function IsMouseInBox(box: HTMLElement, offset: Vec2 = Vec2.Zero()) {
    let boxRect: DOMRect = box.getBoundingClientRect();
    boxRect.x += offset.x; boxRect.y += offset.y;
    let mousePos: Vec2 = GetMousePos();
    let mouseBoxOriginDiff: Vec2 = mousePos.Minus(boxRect.left, boxRect.top);
    let isMouseInBox: boolean = mouseBoxOriginDiff.IsInsideOf(0, 0, boxRect.width, boxRect.height);
    return isMouseInBox;
}

export type ElementType = keyof HTMLElementTagNameMap;

export function CreateElement<K extends ElementType>(elementType: K, className: string = "", parent: HTMLElement | null = null): HTMLElement {
    let createdElement: HTMLElement = document.createElement(elementType);
    if (className !== "") createdElement.classList.add(className);
    if (parent !== null) parent.appendChild(createdElement);
    return createdElement;
}

export function CreateDiv(className: string = "", parent: HTMLElement | null = null): HTMLDivElement {
    return CreateElement("div", className, parent) as HTMLDivElement;
}

const fsJSONFileName: string = "fs.json";

class ItemPath {
    public itemPath: string[] = [];
    public metadata: Map<string, string> = new Map();

    public Extend(lastItemName: string) {
        let extendedItemPath: ItemPath = new ItemPath();
        for (let itemName of this.itemPath) { extendedItemPath.itemPath.push(itemName); }
        extendedItemPath.itemPath.push(lastItemName);
        return extendedItemPath;
    }

    public static FromString(pathAsStr: string): ItemPath {
        let result: ItemPath = new ItemPath();
        let splitPath: string[] = pathAsStr.split('/');

        let isLastSlash: boolean = splitPath.length > 0 && splitPath[splitPath.length - 1] === "";
        if (isLastSlash) splitPath.pop();
        result.itemPath = splitPath;

        return result;
    }

    public GetName(): string {
        let pathLength: number = this.itemPath.length;
        if (pathLength === 0) return "";
        return this.itemPath[pathLength - 1];
    }
}

const directoryMetaKey: string = "*.meta";

class Directory {
    public dirPath: ItemPath = new ItemPath();
    public subFiles: ItemPath[] = [];
    public subDirectories: Directory[] = [];

    public constructor(directoryObject: any = null, itemPath: ItemPath | null = null) {
        if (directoryObject === null) return;
        let directoryMap: Map<string, object> = new Map(Object.entries(directoryObject));
        if (itemPath !== null) this.dirPath = itemPath;
        
        for (const itemKey of directoryMap.keys()) {
            if (itemKey === directoryMetaKey) continue;

            let itemObject: object = directoryMap.get(itemKey)!;
            let isDirectory: boolean = itemKey.endsWith("/");
            let subItemPath: ItemPath = this.dirPath.Extend(itemKey);
            let itemValueMap: Map<string, any> = new Map(Object.entries(itemObject));

            if (!isDirectory) {
                this.subFiles.push(subItemPath);
                subItemPath.metadata = itemValueMap;
                continue;
            }

            let nestedDir: Directory = new Directory(itemObject, subItemPath);
            let containsMetadata: boolean = itemValueMap.has(directoryMetaKey);
            if (containsMetadata) nestedDir.dirPath.metadata = itemValueMap.get(directoryMetaKey);
            this.subDirectories.push(nestedDir);
        }
    }
}

let projectRootDirectory: Directory = new Directory();
const doesContainFSJson: boolean = false;

export enum MouseButton { Left, Right, Middle, Back, Forward }
const mousePressButtons: MouseButton[] = [MouseButton.Left, MouseButton.Right, MouseButton.Middle, MouseButton.Back, MouseButton.Forward],
    mouseReleaseButtons: MouseButton[] = [MouseButton.Left, MouseButton.Middle, MouseButton.Right, MouseButton.Back, MouseButton.Forward];

const disableContextMenu: boolean = false;
const maximumHeldMousePosCount: number = 10;

export class MouseState {
    private pressedButtonMap: Map<MouseButton, number> = new Map();
    private releasedButtonMap: Map<MouseButton, number> = new Map();
    private heldButtonSet: Set<MouseButton> = new Set();

    private mousePos: Vec2 = Vec2.Zero();
    private mousePosRecord: Vec2[] = [];
    private scrollDirection: Vec2 = Vec2.Zero();
    public framesSinceScrolled: number = 0;

    public constructor() {
        document.addEventListener("mousemove", (event: MouseEvent) => {
            this.mousePos.x = event.clientX;
            this.mousePos.y = event.clientY;
        });

        document.addEventListener("mousedown", (event: MouseEvent) => { this.OnButtonPress(event); });
        document.addEventListener("mouseup", (event: MouseEvent) => { this.OnButtonRelease(event); } );
        document.addEventListener("wheel", (event: WheelEvent) => { this.OnScroll(event); } );
        if (disableContextMenu) document.addEventListener("contextmenu", (event) => { event.preventDefault(); } );

        this.OnDraw();
    }

    public GetPosition(): Vec2 { return this.mousePos.Copy(); }

    public IsHeld(mouseButton: MouseButton = MouseButton.Left): boolean { return this.heldButtonSet.has(mouseButton); }
    public IsTapped(mouseButton: MouseButton = MouseButton.Left): boolean { return this.IsPressStateActiveNow(mouseButton, false); }
    public IsReleased(mouseButton: MouseButton = MouseButton.Left): boolean { return this.IsPressStateActiveNow(mouseButton, true); }

    private IsPressStateActiveNow(mouseButton: MouseButton, releasing: boolean): boolean {
        let usedButtonMap: Map<MouseButton, number> = releasing ? this.releasedButtonMap : this.pressedButtonMap;
        let hasPressedBefore: boolean = usedButtonMap.has(mouseButton);
        if (!hasPressedBefore) return false;

        let framesSinceLastPressed: number = usedButtonMap.get(mouseButton)!;
        return framesSinceLastPressed === 1;
    }

    public GetScrollDir(): Vec2 { return this.scrollDirection; }
    public IsScrolling(): boolean { return this.scrollDirection.y != 0; }

    private OnButtonPress(mouseEvent: MouseEvent) {
        for (let i = 0; i < mousePressButtons.length; i++) {
            let buttonValue: number = 2 ** i;
            let isCurrentButtonPressed: boolean = (mouseEvent.buttons & buttonValue) !== 0;
            if (!isCurrentButtonPressed) continue;

            let currentButton: MouseButton = mousePressButtons[i];
            this.pressedButtonMap.set(currentButton, 0);
            this.heldButtonSet.add(currentButton);
        }
    }

    private OnButtonRelease(mouseEvent: MouseEvent) {
        let releasedButton: MouseButton = mouseReleaseButtons[mouseEvent.button];
        this.releasedButtonMap.set(releasedButton, 0);
        this.heldButtonSet.delete(releasedButton);
    }

    private OnScroll(wheelEvent: WheelEvent) {
        this.scrollDirection = new Vec2(wheelEvent.deltaX, wheelEvent.deltaY);
        this.framesSinceScrolled = 0;
    }

    private OnDraw() {
        if (this.framesSinceScrolled > 0) this.scrollDirection = Vec2.Zero();

        this.framesSinceScrolled++;
        this.IncrementMapTimer(this.pressedButtonMap);
        this.IncrementMapTimer(this.releasedButtonMap);

        let hasExceededMouseEntryLimit: boolean = this.mousePosRecord.length >= maximumHeldMousePosCount;
        if (hasExceededMouseEntryLimit) {
            let prevMousePos: Vec2 = this.mousePosRecord[this.mousePosRecord.length - 1];
            this.mousePosRecord.length = 0;
            this.mousePosRecord.push(prevMousePos);
        }

        this.mousePosRecord.push(this.mousePos.Copy());
        requestAnimationFrame(() => this.OnDraw());
    }

    public GetMousePosDiff(): Vec2 {
        if (this.mousePosRecord.length === 0) return Vec2.Zero();
        if (this.mousePosRecord.length === 1) return this.mousePosRecord[0];

        let prevMousePos: Vec2 = this.mousePosRecord[this.mousePosRecord.length - 2],
            currentMousePos: Vec2 = this.mousePosRecord[this.mousePosRecord.length - 1];
        let mousePosDiff: Vec2 = currentMousePos.Minus(prevMousePos.x, prevMousePos.y);

        return mousePosDiff;
    }

    private IncrementMapTimer(buttonMap: Map<MouseButton, number>) {
        for (let currentButton of buttonMap.keys()) {
            let prevButtonTimer: number = buttonMap.get(currentButton)!;
            buttonMap.set(currentButton, prevButtonTimer + 1);
        }
    }
}

export let activeMouse: MouseState = new MouseState();

function OnStart() {
    if (!doesContainFSJson) return;
    UseFileContents(fsJSONFileName, (jsonContents: string) => {
        let projectObject: any = JSON.parse(jsonContents);
        projectRootDirectory = new Directory(projectObject);
    });
}

export function GetFilesInDir(directoryPath: string): ItemPath[] {
    let dirPath: ItemPath = ItemPath.FromString(directoryPath);
    let currentDirectory: Directory = projectRootDirectory;

    for (let itemName of dirPath.itemPath) {
        itemName += '/';
        let foundDirectory: boolean = false;

        for (let subDir of currentDirectory.subDirectories) {
            let dirPath: ItemPath = subDir.dirPath;
            let dirName: string = dirPath.GetName();

            let isSearchedDir: boolean = itemName === dirName;
            if (!isSearchedDir) continue;
            currentDirectory = subDir;
            foundDirectory = true;
            break;
        }

        if (!foundDirectory) throw new Error("Attempting to access invalid project file path!");
    }

    return currentDirectory.subFiles;
}

const localhostNames: string[] = ["localhost", "127.0.0.1", "::1"];
export function IsLocalHost(): boolean {
    return localhostNames.includes(window.location.hostname);
}

type EnumObject = Record<string, string | number>;

export function GetEnumValueFromName<T extends EnumObject>(enumObject: T, identifierName: string): T[keyof T] | null {
    if (!(identifierName in enumObject)) return null;
    return enumObject[identifierName as keyof T];
}

export function GetEnumValueFromLoweredName<T extends EnumObject>(enumObject: T, identifierName: string): T[keyof T] | null {
    let possibleEnumValues: (string | number)[] = Object.values(enumObject);
    for (let currentEnumMember of possibleEnumValues) {
        if (typeof currentEnumMember === "number") continue;

        let memberNameLowered: string = currentEnumMember.toLowerCase();
        let namesMatch: boolean = identifierName === memberNameLowered;
        if (!namesMatch) continue;

        return GetEnumValueFromName(enumObject, currentEnumMember);
    }

    return null;
}

const whitespaceCharacters: string = "\t \n\r";

function RemoveSurroundingWhitespaceByType(originalStr: string, removeLeading: boolean): string {
    let modifiedStr: string = originalStr;
    let hasFoundNonWhitespace: boolean = false;
    let startIndex = removeLeading ? 0 : originalStr.length - 1, stepSize: number = removeLeading ? 1 : -1;

    for (let i = startIndex;; i += stepSize) {
        let isIndexOutOfBounds: boolean = i < 0 || i >= originalStr.length;
        if (isIndexOutOfBounds) break;

        let ch: string = originalStr[i];
        let isCurrentWhitespace: boolean = whitespaceCharacters.includes(ch);
        if (isCurrentWhitespace) continue;

        modifiedStr = removeLeading ? modifiedStr.substring(i) : modifiedStr.substring(0, i + 1);
        hasFoundNonWhitespace = true;
        break;
    }

    return hasFoundNonWhitespace ? modifiedStr : "";
}

export function RemoveSurroundingWhitespace(originalStr: string, onlyLeading: boolean = false): string {
    let modifiedStr: string = RemoveSurroundingWhitespaceByType(originalStr, true);
    if (onlyLeading || modifiedStr === "") return modifiedStr;
    return RemoveSurroundingWhitespaceByType(modifiedStr, false);
}

function ReplaceSurroundingSpaceByType(originalStr: string, newChar: string, replaceLeading: boolean): string {
    let modifiedStr: string = "";
    let startIndex: number = replaceLeading ? 0 : originalStr.length - 1, stepSize: number = replaceLeading ? 1 : -1;

    for (let i: number = startIndex;; i += stepSize) {
        let isIndexOutOfBounds: boolean = i < 0 || i >= originalStr.length;
        if (isIndexOutOfBounds) break;

        let currentChar: string = originalStr[i], appendedChar: string = currentChar === ' ' ? newChar : currentChar;
        if (replaceLeading) modifiedStr += appendedChar;
        else modifiedStr = appendedChar + modifiedStr;
    }

    return modifiedStr;
}

export function ReplaceSurroundingSpace(originalStr: string, newChar: string): string {
    let modifiedStr: string = ReplaceSurroundingSpaceByType(originalStr, newChar, true);
    modifiedStr = ReplaceSurroundingSpaceByType(originalStr, newChar, false);
    return modifiedStr;
}

export function IsLetter(ch: string): boolean {
    let letterRegex: RegExp = /^\p{L}$/u;
    return letterRegex.test(ch);
}

export function IsNumber(ch: string): boolean {
    return ch.length === 1 && ch >= '0' && ch <= '9';
}

export function IsSymbol(ch: string): boolean {
    return ch.length === 1 && !IsLetter(ch) && !IsNumber(ch);
}

export function Log(base: number, result: number): number { return Math.log(result) / Math.log(base); }

export function GetProperty(element: HTMLElement, propertyStr: string): string {
    let computedPlaneStyle: CSSStyleDeclaration = getComputedStyle(element);
    let propertyValue: string = computedPlaneStyle.getPropertyValue(propertyStr);
    return propertyValue;
}

export function GetPropertyPX(element: HTMLElement | null, propertyStr: string): number {
    if (element === null) return 0;
    let propertyValueStr: string = GetProperty(element, propertyStr);
    return GetNumericPixels(propertyValueStr);
}

export function GetVectorPropertyPX(element: HTMLElement | null, propertyStr: string): Vec2 {
    return new Vec2(GetPropertyPX(element, propertyStr + "-x"), GetPropertyPX(element, propertyStr + "-y"));
}

export function GetFromRoot(propertyStr: string): string { return GetProperty(document.documentElement, propertyStr); }
export function GetFromRootPX(propertyStr: string): number { return GetNumericPixels(GetFromRoot(propertyStr)); }

export function SetProperty(element: HTMLElement | null, propertyStr: string, propertyValue: string) {
    if (element === null) return;
    element.style.setProperty(propertyStr, propertyValue);
}

export function SetPropertyPX(element: HTMLElement | null, propertyStr: string, propertyValue: number) {
    if (element === null) return;
    SetProperty(element, propertyStr, propertyValue.toString() + "px");
}

export function SetVectorPropertyPX(element: HTMLElement | null, propertyStr: string, propertyValue: Vec2) {
    if (element === null) return;
    SetPropertyPX(element, propertyStr + "-x", propertyValue.x);
    SetPropertyPX(element, propertyStr + "-y", propertyValue.y);
}

const degreesInPIRad: number = 180;
export function DegToRad(angleDegrees: number) { return angleDegrees * Math.PI / degreesInPIRad; }

export function GetFirstChildTag(parentElement: Element, tagName: string): Element | null {
    for (let childElement of parentElement.children) {
        let isMatchingTag: boolean = childElement.tagName === tagName;
        if (isMatchingTag) return childElement;
    }
    return null;
}

type AnimationCallback = (() => void) | null;

export function PlayAnimation(element: HTMLElement, animationName: string, isReversed: boolean = false, onFinished: AnimationCallback = null) {
    let elementAnimationList: Animation[] = element.getAnimations();

    let selectedAnimation: CSSAnimation | null = null;

    for (let currentAnimation of elementAnimationList) {
        if (!(currentAnimation instanceof CSSAnimation)) continue;

        let hasFoundAnimation: boolean = currentAnimation.animationName === animationName;
        if (hasFoundAnimation) { selectedAnimation = currentAnimation; break; }
    }

    if (selectedAnimation === null) { throw new Error("Attempted to play an animation that doesn't exist"); }

    if (isReversed) selectedAnimation.reverse();
    else selectedAnimation.play();

    if (onFinished === null) return;
    selectedAnimation.finished.then(onFinished);
}

export function HoversOverElement(element: Element): boolean { return element.matches(":hover"); }

export function HasElementAncestor(element: Element, ancestor: Element): boolean {
    let comparedElement: Element | null = element;   
    while (true) {
        comparedElement = comparedElement.parentElement;
        if (comparedElement === null) return false;

        let hasComparedAncestor: boolean = comparedElement === ancestor;
        if (hasComparedAncestor) return true;
    }
}

export function RemoveStr(inputStr: string, charIndex: number, removedLength: number = 1): string {
    if (charIndex < 0 || charIndex >= inputStr.length) return inputStr;
    return inputStr.slice(0, charIndex) + inputStr.slice(charIndex + removedLength);
}

export function InsertStr(inputStr: string, charIndex: number, replacementStr: string): string {
    return inputStr.slice(0, charIndex) + replacementStr + inputStr.slice(charIndex);
}

export class SpaceSplitSegment {
    public succedingSpaceCount: number = 0;
    public segmentContents: string = "";
    public isNewline: boolean = false;

    public static NewlineSegment(): SpaceSplitSegment {
        let resultSegment: SpaceSplitSegment = new SpaceSplitSegment();
        resultSegment.isNewline = true;
        return resultSegment;
    }

    public IsEmpty(): boolean {
        return !this.isNewline && this.segmentContents.length === 0 && this.succedingSpaceCount === 0;
    }
}

export function SplitBySpace(inputStr: string): SpaceSplitSegment[] {
    let splitSegmentArr: SpaceSplitSegment[] = [];
    let currentSplitSegment: SpaceSplitSegment = new SpaceSplitSegment();

    for (let ch of inputStr) {
        let isSpace: boolean = ch === ' ', isNewline: boolean = ch === '\n';
        if (isSpace) { currentSplitSegment.succedingSpaceCount++; continue; }
        
        let addSplitSegment: boolean = currentSplitSegment.succedingSpaceCount > 0 || isNewline;
        if (addSplitSegment) { splitSegmentArr.push(currentSplitSegment); currentSplitSegment = new SpaceSplitSegment(); }
        if (isNewline) { splitSegmentArr.push(SpaceSplitSegment.NewlineSegment()); continue; }

        currentSplitSegment.segmentContents += ch;
    }

    if (!currentSplitSegment.IsEmpty()) splitSegmentArr.push(currentSplitSegment);
    return splitSegmentArr;
}

export function MultiplyStr(inputStr: string, timesMultipled: number): string {
    let resultStr: string = "";
    for (let i: number = 0; i < timesMultipled; i++) resultStr += inputStr;
    return resultStr;
}

OnStart();