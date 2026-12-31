export class Vec2 {
    public x: number = 0;
    public y: number = 0;

    public constructor(x: number, y: number = x) { this.x = x; this.y = y; }
    public static Zero() { return new Vec2(0, 0); }

    public Plus(x: number, y: number): Vec2; public Plus(other: Vec2): Vec2; public Plus(x: number | Vec2, y: number | null = null): Vec2 {
        if (x instanceof Vec2) return new Vec2(this.x + x.x, this.y + x.y); return new Vec2(this.x + x, this.y + (y ?? 0));
    }

    public Minus(x: number, y: number): Vec2; public Minus(other: Vec2): Vec2; public Minus(x: number | Vec2, y: number | null = null): Vec2 {
        if (x instanceof Vec2) return new Vec2(this.x - x.x, this.y - x.y); return new Vec2(this.x - x, this.y - (y ?? 0));
    }

    public Times(x: number): Vec2; public Times(x: number, y: number): Vec2;
    public Times(other: Vec2): Vec2; public Times(x: number | Vec2, y: number | null = typeof x === "number" ? x : null): Vec2 {
        if (x instanceof Vec2) return new Vec2(this.x * x.x, this.y * x.y); return new Vec2(this.x * x, this.y * (y ?? 1));
    }

    public Divide(x: number): Vec2; public Divide(x: number, y: number): Vec2;
    public Divide(other: Vec2): Vec2; public Divide(x: number | Vec2, y: number | null = typeof x === "number" ? x : null): Vec2 {
        if (x instanceof Vec2) return new Vec2(this.x / x.x, this.y / x.y); return new Vec2(this.x / x, this.y / (y ?? 1));
    }

    public Negate(): Vec2 { return new Vec2(-this.x, -this.y); }

    public static FromAngleDeg(angleDegrees: number): Vec2 { return Vec2.FromAngleRad(DegToRad(angleDegrees)); }
    public static FromAngleRad(angleRadians: number): Vec2 { return new Vec2(Math.cos(angleRadians), Math.sin(angleRadians)); }
    public Sign(): Vec2 { return new Vec2(Math.sign(this.x), Math.sign(this.y)); }
    public AsRadians(): number { return Math.atan2(this.y, this.x) }

    public Equals(other: Vec2): boolean { return this.x === other.x && this.y === other.y; }
    public NotEquals(other: Vec2): boolean { return !this.Equals(other); }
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

    public Floor(): Vec2 { return new Vec2(Math.floor(this.x), Math.floor(this.y)); }
}

export function IsInsideOf(boxSize: Vec2, point: Vec2, boxPos: Vec2 = Vec2.Zero()): boolean {
    let diffFromTopLeft: Vec2 = point.Minus(boxPos.x, boxPos.y);
    let isBehindTopLeft: boolean = diffFromTopLeft.x < 0 || diffFromTopLeft.y < 0;
    if (isBehindTopLeft) return false;

    let isInsideBox: boolean = diffFromTopLeft.x <= boxSize.x && diffFromTopLeft.y <= boxSize.y;
    return isInsideBox;
}

const startPerformance = performance.now();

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

export function GetMousePos(): Vec2 { return inputManager.GetPosition(); }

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

export enum ResolvedKey {
    Unknown = "",
    KeyA = "a", KeyB = "b", KeyC = "c", KeyD = "d", KeyE = "e", KeyF = "f", KeyG = "g", KeyH = "h", KeyI = "i", KeyJ = "j", KeyK = "k", KeyL = "l", KeyM = "m", KeyN = "n",
    KeyO = "o", KeyP = "p", KeyQ = "q", KeyR = "r", KeyS = "s", KeyT = "t", KeyU = "u", KeyV = "v", KeyW = "w", KeyX = "x", KeyY = "y", KeyZ = "z",
    Key0 = "0", Key1 = "1", Key2 = "2", Key3 = "3", Key4 = "4", Key5 = "5", Key6 = "6", Key7 = "7", Key8 = "8", Key9 = "9",

    Space = " ", Control = "control", Meta = "meta", CapsLock = "capslock", NumLock = "numlock", ContextMenu = "contextmenu",
    Shift = "shift", Tab = "tab", Enter = "enter", Backspace = "backspace", Alt = "alt", 
    ArrowUp = "arrowup", ArrowDown = "arrowdown", ArrowLeft = "arrowleft", ArrowRight = "arrowright",
    Insert = "insert", Home = "home", PageUp = "pageup", Delete = "delete", End = "end", PageDown = "pagedown", 
    Plus = "+", Minus = "-", Times = "*", Divide = "/", Comma = ",", Semicolon = ";",
    F1 = "f1", F2 = "f2", F3 = "f3", F4 = "f4", F5 = "f5", F6 = "f6", F7 = "f7", F8 = "f8", F9 = "f9", F10 = "f10", F11 = "f11", F12 = "f12"
}

export function GetPrintedChar(resolvedKey: ResolvedKey): string {
    let resolvedKeyStr: string = resolvedKey as string;
    let keyAsStrLength: number = resolvedKeyStr.length;
    if (keyAsStrLength <= 1) return resolvedKeyStr;

    switch (resolvedKey) {
        case ResolvedKey.Enter: return '\n';
        case ResolvedKey.Tab: return '\t';
        default: return "";
    }
}

export function GetResolvedKeyFromKeyboardEvent(keyboardEvent: KeyboardEvent): ResolvedKey {
    let resolvedKeyEnum: Map<string, string> = new Map(Object.entries(ResolvedKey)),
        reversedEnumMap: Map<string, string> = ReverseMap(resolvedKeyEnum);
    let pressedKeyAsStr: string = keyboardEvent.key.toLowerCase();

    let keyWasRecognized: boolean = reversedEnumMap.has(pressedKeyAsStr);
    if (!keyWasRecognized) return ResolvedKey.Unknown;

    let pressedMemberAsStr: string = reversedEnumMap.get(pressedKeyAsStr)!;
    let currentKeyMember: ResolvedKey = GetEnumValueFromName(ResolvedKey, pressedMemberAsStr)!;
    return currentKeyMember;
}

const mousePressButtons: MouseButton[] = [MouseButton.Left, MouseButton.Right, MouseButton.Middle, MouseButton.Back, MouseButton.Forward],
    mouseReleaseButtons: MouseButton[] = [MouseButton.Left, MouseButton.Middle, MouseButton.Right, MouseButton.Back, MouseButton.Forward];

const maximumHeldMousePosCount: number = 10;
export type InputIdentifier = MouseButton | ResolvedKey;

export class InputDeviceManager {
    private pressedButtonMap: Map<InputIdentifier, number> = new Map();
    private releasedButtonMap: Map<InputIdentifier, number> = new Map();
    private heldButtonSet: Set<InputIdentifier> = new Set();

    private mousePos: Vec2 = Vec2.Zero();
    private mousePosRecord: Vec2[] = [];
    private scrollDirection: Vec2 = Vec2.Zero();
    public framesSinceScrolled: number = 0;

    public constructor() {
        document.addEventListener("mousemove", (event: MouseEvent) => {
            this.mousePos.x = event.clientX;
            this.mousePos.y = event.clientY;
        });

        document.addEventListener("mousedown", (event: MouseEvent) => { this.OnMouseButtonPress(event); });
        document.addEventListener("mouseup", (event: MouseEvent) => { this.OnMouseButtonRelease(event); } );
        document.addEventListener("wheel", (event: WheelEvent) => { this.OnScroll(event); } );
        document.addEventListener("keydown", (event: KeyboardEvent) => { this.OnKeyButtonEvent(event, true); });
        document.addEventListener("keyup", (event: KeyboardEvent) => { this.OnKeyButtonEvent(event, false); });

        this.OnDraw();
    }

    public GetPosition(): Vec2 { return this.mousePos.Copy(); }

    public IsHeld(mouseButton: InputIdentifier): boolean { return this.heldButtonSet.has(mouseButton); }
    public IsTapped(mouseButton: InputIdentifier): boolean { return this.IsPressStateActiveNow(mouseButton, false); }
    public IsReleased(mouseButton: InputIdentifier): boolean { return this.IsPressStateActiveNow(mouseButton, true); }

    private IsPressStateActiveNow(checkedButton: InputIdentifier, releasing: boolean): boolean {
        let usedButtonMap: Map<InputIdentifier, number> = releasing ? this.releasedButtonMap : this.pressedButtonMap;
        let hasPressedBefore: boolean = usedButtonMap.has(checkedButton);
        if (!hasPressedBefore) return false;

        let framesSinceLastPressed: number = usedButtonMap.get(checkedButton)!;
        return framesSinceLastPressed === 1;
    }

    public GetScrollDir(): Vec2 { return this.scrollDirection; }
    public IsScrolling(): boolean { return this.scrollDirection.y != 0; }

    private OnMouseButtonPress(mouseEvent: MouseEvent) {
        for (let i = 0; i < mousePressButtons.length; i++) {
            let buttonValue: number = 2 ** i;
            let isCurrentButtonPressed: boolean = (mouseEvent.buttons & buttonValue) !== 0;
            if (!isCurrentButtonPressed) continue;

            let currentButton: MouseButton = mousePressButtons[i];
            this.pressedButtonMap.set(currentButton, 0); this.heldButtonSet.add(currentButton);
        }
    }

    private OnMouseButtonRelease(mouseEvent: MouseEvent) {
        let releasedButton: MouseButton = mouseReleaseButtons[mouseEvent.button];
        this.releasedButtonMap.set(releasedButton, 0); this.heldButtonSet.delete(releasedButton);
    }

    private OnScroll(wheelEvent: WheelEvent) {
        this.scrollDirection = new Vec2(wheelEvent.deltaX, wheelEvent.deltaY).Sign();
        this.framesSinceScrolled = 0;
    }

    private OnKeyButtonEvent(keyboardEvent: KeyboardEvent, isPress: boolean) {
        let affectedKey: ResolvedKey = GetResolvedKeyFromKeyboardEvent(keyboardEvent);
        if (isPress) { this.pressedButtonMap.set(affectedKey, 0); this.heldButtonSet.add(affectedKey); return; }
        this.releasedButtonMap.set(affectedKey, 0); this.heldButtonSet.delete(affectedKey);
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

    private IncrementMapTimer(buttonMap: Map<InputIdentifier, number>) {
        for (let currentButton of buttonMap.keys()) {
            let prevButtonTimer: number = buttonMap.get(currentButton)!;
            buttonMap.set(currentButton, prevButtonTimer + 1);
        }
    }
}

export let inputManager: InputDeviceManager = new InputDeviceManager();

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

export function ReverseMap<TKey, TValue>(sampleMap: Map<TKey, TValue>): Map<TValue, TKey> {
    let reversedMap: Map<TValue, TKey> = new Map();
    let mapKeyEntries: TKey[] = [...sampleMap.keys()], mapValueEntries: TValue[] = [...sampleMap.values()];

    for (let i: number = 0; i < sampleMap.size; i++) {
        let currentMapKey: TKey = mapKeyEntries[i], currentMapValue: TValue = mapValueEntries[i];
        reversedMap.set(currentMapValue, currentMapKey);
    }

    return reversedMap;
}

export function Log(base: number, result: number): number { return Math.log(result) / Math.log(base); }

export function GetProperty(element: HTMLElement, propertyStr: string): string {
    let computedPlaneStyle: CSSStyleDeclaration = getComputedStyle(element);
    let propertyValue: string = computedPlaneStyle.getPropertyValue(propertyStr);
    return propertyValue;
}

export function GetNumericProperty(element: HTMLElement, propertyStr: string): number { return Number(GetProperty(element, propertyStr)); }

export function GetPropertyPX(element: HTMLElement | null, propertyStr: string, fallback: number = 0): number {
    if (element === null) return 0;

    let propertyValueStr: string = GetProperty(element, propertyStr);
    let propertyValueNum: number = GetNumericPixels(propertyValueStr);
    let isValueInvalid: boolean = Number.isNaN(propertyValueNum);
    return isValueInvalid ? fallback : propertyValueNum;
}

export function GetVectorPropertyPX(element: HTMLElement | null, propertyStr: string): Vec2 {
    return new Vec2(GetPropertyPX(element, propertyStr + "-x"), GetPropertyPX(element, propertyStr + "-y"));
}

export function GetFromRoot(propertyStr: string): string { return GetProperty(document.documentElement, propertyStr); }
export function GetFromRootPX(propertyStr: string): number { return GetNumericPixels(GetFromRoot(propertyStr)); }
export function GetNumberFromRoot(propertyStr: string): number { return Number(GetFromRoot(propertyStr)); }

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

export function MultiplyStr(inputStr: string, timesMultipled: number): string {
    let resultStr: string = "";
    for (let i: number = 0; i < timesMultipled; i++) resultStr += inputStr;
    return resultStr;
}

export function ReplaceStrWith(inputStr: string, replaceStart: number, replacedLength: number, replacementStr: string): string {
    let resultStr: string = RemoveStr(inputStr, replaceStart, replacedLength);
    resultStr = InsertStr(resultStr, replaceStart, replacementStr);
    return resultStr;
}

export function GetElementPos(element: HTMLElement): Vec2 {
    let elementRect: DOMRect = element.getBoundingClientRect();
    return new Vec2(elementRect.x, elementRect.y).Floor();
}

export function GetElementSize(element: HTMLElement): Vec2 {
    let elementRect: DOMRect = element.getBoundingClientRect();
    return new Vec2(elementRect.width, elementRect.height);
}

export function GetRelativeMouseElementPos(element: HTMLElement): Vec2 {
    let mousePos: Vec2 = GetMousePos(), elementPos: Vec2 = GetElementPos(element);
    let relativePos: Vec2 = mousePos.Minus(elementPos.x, elementPos.y);
    return relativePos;
}

export function IsMouseInsideElement(element: HTMLElement): boolean {
    let relativeElementPos: Vec2 = GetRelativeMouseElementPos(element);
    let isBehindTopLeftPoint: boolean = relativeElementPos.x < 0 || relativeElementPos.y < 0;
    if (isBehindTopLeftPoint) return false;

    let elementSize: Vec2 = GetElementSize(element);
    let isInsideElementBox: boolean = relativeElementPos.x <= elementSize.x && relativeElementPos.y <= elementSize.y;
    return isInsideElementBox;
}

export const milisecondsInSecond = 1000;
export function GetSecondsSince(timePoint: number): number { return (performance.now() - timePoint) / milisecondsInSecond; }

export function Fract(number: number): number { return number - Math.floor(number) }

OnStart();