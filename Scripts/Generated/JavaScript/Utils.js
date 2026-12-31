export class Vec2 {
    x = 0;
    y = 0;
    constructor(x, y = x) { this.x = x; this.y = y; }
    static Zero() { return new Vec2(0, 0); }
    Plus(x, y = null) {
        if (x instanceof Vec2)
            return new Vec2(this.x + x.x, this.y + x.y);
        return new Vec2(this.x + x, this.y + (y ?? 0));
    }
    Minus(x, y = null) {
        if (x instanceof Vec2)
            return new Vec2(this.x - x.x, this.y - x.y);
        return new Vec2(this.x - x, this.y - (y ?? 0));
    }
    Times(x, y = typeof x === "number" ? x : null) {
        if (x instanceof Vec2)
            return new Vec2(this.x * x.x, this.y * x.y);
        return new Vec2(this.x * x, this.y * (y ?? 1));
    }
    Divide(x, y = typeof x === "number" ? x : null) {
        if (x instanceof Vec2)
            return new Vec2(this.x / x.x, this.y / x.y);
        return new Vec2(this.x / x, this.y / (y ?? 1));
    }
    Negate() { return new Vec2(-this.x, -this.y); }
    static FromAngleDeg(angleDegrees) { return Vec2.FromAngleRad(DegToRad(angleDegrees)); }
    static FromAngleRad(angleRadians) { return new Vec2(Math.cos(angleRadians), Math.sin(angleRadians)); }
    Sign() { return new Vec2(Math.sign(this.x), Math.sign(this.y)); }
    AsRadians() { return Math.atan2(this.y, this.x); }
    Equals(other) { return this.x === other.x && this.y === other.y; }
    NotEquals(other) { return !this.Equals(other); }
    ToString() { return `(x: ${this.x}, y: ${this.y})`; }
    Copy() {
        let copiedVector = Vec2.Zero();
        copiedVector.x = this.x;
        copiedVector.y = this.y;
        return copiedVector;
    }
    Abs() { return new Vec2(Math.abs(this.x), Math.abs(this.y)); }
    Dist(other) { return Math.sqrt((this.x - other.x) ** 2 + (this.y - other.y) ** 2); }
    Magnitude() { return Math.sqrt(this.x ** 2 + this.y ** 2); }
    ThrowIfInvalidAxis(axisIndex) { if (axisIndex >= 2 || axisIndex < 0)
        throw new Error("Invalid vector axis index!"); }
    GetAxis(axisIndex) {
        this.ThrowIfInvalidAxis(axisIndex);
        return axisIndex === 0 ? this.x : this.y;
    }
    SetAxis(axisIndex, newValue) {
        this.ThrowIfInvalidAxis(axisIndex);
        if (axisIndex === 0)
            this.x = newValue;
        if (axisIndex === 1)
            this.y = newValue;
    }
    Normalized() {
        let magnitude = this.Magnitude();
        if (magnitude === 0)
            return Vec2.Zero();
        return this.Divide(magnitude);
    }
    Floor() { return new Vec2(Math.floor(this.x), Math.floor(this.y)); }
}
export function IsInsideOf(boxSize, point, boxPos = Vec2.Zero()) {
    let diffFromTopLeft = point.Minus(boxPos.x, boxPos.y);
    let isBehindTopLeft = diffFromTopLeft.x < 0 || diffFromTopLeft.y < 0;
    if (isBehindTopLeft)
        return false;
    let isInsideBox = diffFromTopLeft.x <= boxSize.x && diffFromTopLeft.y <= boxSize.y;
    return isInsideBox;
}
const startPerformance = performance.now();
export function GetTimeSinceStarted() {
    return (performance.now() - startPerformance) / 1000.0;
}
export function EaseInOut(t, power = 2) {
    if (t < 0.5)
        return Math.pow(2 * t, power) / 2;
    return 1 - Math.pow(2 * (1 - t), power) / 2;
}
export function EaseIn(t, power = 2) {
    return Math.pow(t, power);
}
export function Lerp(a, b, t) {
    return a + (b - a) * t;
}
export async function UseFileContents(fileDir, useFunction) {
    const usedDirectory = "./" + fileDir;
    const response = await fetch(usedDirectory);
    if (!response.ok)
        return;
    let fileContents = response.text();
    fileContents.then(useFunction);
}
export function GetPercentage(value) {
    return (value * 100).toString() + "%";
}
export function GetNumericPixels(value) {
    let suffixStartIndex = value.indexOf("px");
    let valueWithoutSuffix = value.substring(0, suffixStartIndex);
    let numericalValue = Number(valueWithoutSuffix);
    return numericalValue;
}
export function Clamp(value, min, max) {
    if (value < min)
        return min;
    if (value > max)
        return max;
    return value;
}
export function GetAnimationProgress(animationDelay, animationDuration) {
    let timeSinceStarted = GetTimeSinceStarted();
    let timeSinceAnimationStarted = Math.max(timeSinceStarted - animationDelay, 0);
    let animationProgress = Math.min(timeSinceAnimationStarted / animationDuration, 1);
    return animationProgress;
}
export function InverseLerp(a, b, v) {
    return (v - a) / b;
}
export function GetMousePos() { return inputManager.GetPosition(); }
export function CreateElement(elementType, className = "", parent = null) {
    let createdElement = document.createElement(elementType);
    if (className !== "")
        createdElement.classList.add(className);
    if (parent !== null)
        parent.appendChild(createdElement);
    return createdElement;
}
export function CreateDiv(className = "", parent = null) {
    return CreateElement("div", className, parent);
}
const fsJSONFileName = "fs.json";
class ItemPath {
    itemPath = [];
    metadata = new Map();
    Extend(lastItemName) {
        let extendedItemPath = new ItemPath();
        for (let itemName of this.itemPath) {
            extendedItemPath.itemPath.push(itemName);
        }
        extendedItemPath.itemPath.push(lastItemName);
        return extendedItemPath;
    }
    static FromString(pathAsStr) {
        let result = new ItemPath();
        let splitPath = pathAsStr.split('/');
        let isLastSlash = splitPath.length > 0 && splitPath[splitPath.length - 1] === "";
        if (isLastSlash)
            splitPath.pop();
        result.itemPath = splitPath;
        return result;
    }
    GetName() {
        let pathLength = this.itemPath.length;
        if (pathLength === 0)
            return "";
        return this.itemPath[pathLength - 1];
    }
}
const directoryMetaKey = "*.meta";
class Directory {
    dirPath = new ItemPath();
    subFiles = [];
    subDirectories = [];
    constructor(directoryObject = null, itemPath = null) {
        if (directoryObject === null)
            return;
        let directoryMap = new Map(Object.entries(directoryObject));
        if (itemPath !== null)
            this.dirPath = itemPath;
        for (const itemKey of directoryMap.keys()) {
            if (itemKey === directoryMetaKey)
                continue;
            let itemObject = directoryMap.get(itemKey);
            let isDirectory = itemKey.endsWith("/");
            let subItemPath = this.dirPath.Extend(itemKey);
            let itemValueMap = new Map(Object.entries(itemObject));
            if (!isDirectory) {
                this.subFiles.push(subItemPath);
                subItemPath.metadata = itemValueMap;
                continue;
            }
            let nestedDir = new Directory(itemObject, subItemPath);
            let containsMetadata = itemValueMap.has(directoryMetaKey);
            if (containsMetadata)
                nestedDir.dirPath.metadata = itemValueMap.get(directoryMetaKey);
            this.subDirectories.push(nestedDir);
        }
    }
}
let projectRootDirectory = new Directory();
const doesContainFSJson = false;
export var MouseButton;
(function (MouseButton) {
    MouseButton[MouseButton["Left"] = 0] = "Left";
    MouseButton[MouseButton["Right"] = 1] = "Right";
    MouseButton[MouseButton["Middle"] = 2] = "Middle";
    MouseButton[MouseButton["Back"] = 3] = "Back";
    MouseButton[MouseButton["Forward"] = 4] = "Forward";
})(MouseButton || (MouseButton = {}));
export var ResolvedKey;
(function (ResolvedKey) {
    ResolvedKey["Unknown"] = "";
    ResolvedKey["KeyA"] = "a";
    ResolvedKey["KeyB"] = "b";
    ResolvedKey["KeyC"] = "c";
    ResolvedKey["KeyD"] = "d";
    ResolvedKey["KeyE"] = "e";
    ResolvedKey["KeyF"] = "f";
    ResolvedKey["KeyG"] = "g";
    ResolvedKey["KeyH"] = "h";
    ResolvedKey["KeyI"] = "i";
    ResolvedKey["KeyJ"] = "j";
    ResolvedKey["KeyK"] = "k";
    ResolvedKey["KeyL"] = "l";
    ResolvedKey["KeyM"] = "m";
    ResolvedKey["KeyN"] = "n";
    ResolvedKey["KeyO"] = "o";
    ResolvedKey["KeyP"] = "p";
    ResolvedKey["KeyQ"] = "q";
    ResolvedKey["KeyR"] = "r";
    ResolvedKey["KeyS"] = "s";
    ResolvedKey["KeyT"] = "t";
    ResolvedKey["KeyU"] = "u";
    ResolvedKey["KeyV"] = "v";
    ResolvedKey["KeyW"] = "w";
    ResolvedKey["KeyX"] = "x";
    ResolvedKey["KeyY"] = "y";
    ResolvedKey["KeyZ"] = "z";
    ResolvedKey["Key0"] = "0";
    ResolvedKey["Key1"] = "1";
    ResolvedKey["Key2"] = "2";
    ResolvedKey["Key3"] = "3";
    ResolvedKey["Key4"] = "4";
    ResolvedKey["Key5"] = "5";
    ResolvedKey["Key6"] = "6";
    ResolvedKey["Key7"] = "7";
    ResolvedKey["Key8"] = "8";
    ResolvedKey["Key9"] = "9";
    ResolvedKey["Space"] = " ";
    ResolvedKey["Control"] = "control";
    ResolvedKey["Meta"] = "meta";
    ResolvedKey["CapsLock"] = "capslock";
    ResolvedKey["NumLock"] = "numlock";
    ResolvedKey["ContextMenu"] = "contextmenu";
    ResolvedKey["Shift"] = "shift";
    ResolvedKey["Tab"] = "tab";
    ResolvedKey["Enter"] = "enter";
    ResolvedKey["Backspace"] = "backspace";
    ResolvedKey["Alt"] = "alt";
    ResolvedKey["ArrowUp"] = "arrowup";
    ResolvedKey["ArrowDown"] = "arrowdown";
    ResolvedKey["ArrowLeft"] = "arrowleft";
    ResolvedKey["ArrowRight"] = "arrowright";
    ResolvedKey["Insert"] = "insert";
    ResolvedKey["Home"] = "home";
    ResolvedKey["PageUp"] = "pageup";
    ResolvedKey["Delete"] = "delete";
    ResolvedKey["End"] = "end";
    ResolvedKey["PageDown"] = "pagedown";
    ResolvedKey["Plus"] = "+";
    ResolvedKey["Minus"] = "-";
    ResolvedKey["Times"] = "*";
    ResolvedKey["Divide"] = "/";
    ResolvedKey["Comma"] = ",";
    ResolvedKey["Semicolon"] = ";";
    ResolvedKey["F1"] = "f1";
    ResolvedKey["F2"] = "f2";
    ResolvedKey["F3"] = "f3";
    ResolvedKey["F4"] = "f4";
    ResolvedKey["F5"] = "f5";
    ResolvedKey["F6"] = "f6";
    ResolvedKey["F7"] = "f7";
    ResolvedKey["F8"] = "f8";
    ResolvedKey["F9"] = "f9";
    ResolvedKey["F10"] = "f10";
    ResolvedKey["F11"] = "f11";
    ResolvedKey["F12"] = "f12";
})(ResolvedKey || (ResolvedKey = {}));
export function GetPrintedChar(resolvedKey) {
    let resolvedKeyStr = resolvedKey;
    let keyAsStrLength = resolvedKeyStr.length;
    if (keyAsStrLength <= 1)
        return resolvedKeyStr;
    switch (resolvedKey) {
        case ResolvedKey.Enter: return '\n';
        case ResolvedKey.Tab: return '\t';
        default: return "";
    }
}
export function GetResolvedKeyFromKeyboardEvent(keyboardEvent) {
    let resolvedKeyEnum = new Map(Object.entries(ResolvedKey)), reversedEnumMap = ReverseMap(resolvedKeyEnum);
    let pressedKeyAsStr = keyboardEvent.key.toLowerCase();
    let keyWasRecognized = reversedEnumMap.has(pressedKeyAsStr);
    if (!keyWasRecognized)
        return ResolvedKey.Unknown;
    let pressedMemberAsStr = reversedEnumMap.get(pressedKeyAsStr);
    let currentKeyMember = GetEnumValueFromName(ResolvedKey, pressedMemberAsStr);
    return currentKeyMember;
}
const mousePressButtons = [MouseButton.Left, MouseButton.Right, MouseButton.Middle, MouseButton.Back, MouseButton.Forward], mouseReleaseButtons = [MouseButton.Left, MouseButton.Middle, MouseButton.Right, MouseButton.Back, MouseButton.Forward];
const maximumHeldMousePosCount = 10;
export class InputDeviceManager {
    pressedButtonMap = new Map();
    releasedButtonMap = new Map();
    heldButtonSet = new Set();
    mousePos = Vec2.Zero();
    mousePosRecord = [];
    scrollDirection = Vec2.Zero();
    framesSinceScrolled = 0;
    constructor() {
        document.addEventListener("mousemove", (event) => {
            this.mousePos.x = event.clientX;
            this.mousePos.y = event.clientY;
        });
        document.addEventListener("mousedown", (event) => { this.OnMouseButtonPress(event); });
        document.addEventListener("mouseup", (event) => { this.OnMouseButtonRelease(event); });
        document.addEventListener("wheel", (event) => { this.OnScroll(event); });
        document.addEventListener("keydown", (event) => { this.OnKeyButtonEvent(event, true); });
        document.addEventListener("keyup", (event) => { this.OnKeyButtonEvent(event, false); });
        this.OnDraw();
    }
    GetPosition() { return this.mousePos.Copy(); }
    IsHeld(mouseButton) { return this.heldButtonSet.has(mouseButton); }
    IsTapped(mouseButton) { return this.IsPressStateActiveNow(mouseButton, false); }
    IsReleased(mouseButton) { return this.IsPressStateActiveNow(mouseButton, true); }
    IsPressStateActiveNow(checkedButton, releasing) {
        let usedButtonMap = releasing ? this.releasedButtonMap : this.pressedButtonMap;
        let hasPressedBefore = usedButtonMap.has(checkedButton);
        if (!hasPressedBefore)
            return false;
        let framesSinceLastPressed = usedButtonMap.get(checkedButton);
        return framesSinceLastPressed === 1;
    }
    GetScrollDir() { return this.scrollDirection; }
    IsScrolling() { return this.scrollDirection.y != 0; }
    OnMouseButtonPress(mouseEvent) {
        for (let i = 0; i < mousePressButtons.length; i++) {
            let buttonValue = 2 ** i;
            let isCurrentButtonPressed = (mouseEvent.buttons & buttonValue) !== 0;
            if (!isCurrentButtonPressed)
                continue;
            let currentButton = mousePressButtons[i];
            this.pressedButtonMap.set(currentButton, 0);
            this.heldButtonSet.add(currentButton);
        }
    }
    OnMouseButtonRelease(mouseEvent) {
        let releasedButton = mouseReleaseButtons[mouseEvent.button];
        this.releasedButtonMap.set(releasedButton, 0);
        this.heldButtonSet.delete(releasedButton);
    }
    OnScroll(wheelEvent) {
        this.scrollDirection = new Vec2(wheelEvent.deltaX, wheelEvent.deltaY).Sign();
        this.framesSinceScrolled = 0;
    }
    OnKeyButtonEvent(keyboardEvent, isPress) {
        let affectedKey = GetResolvedKeyFromKeyboardEvent(keyboardEvent);
        if (isPress) {
            this.pressedButtonMap.set(affectedKey, 0);
            this.heldButtonSet.add(affectedKey);
            return;
        }
        this.releasedButtonMap.set(affectedKey, 0);
        this.heldButtonSet.delete(affectedKey);
    }
    OnDraw() {
        if (this.framesSinceScrolled > 0)
            this.scrollDirection = Vec2.Zero();
        this.framesSinceScrolled++;
        this.IncrementMapTimer(this.pressedButtonMap);
        this.IncrementMapTimer(this.releasedButtonMap);
        let hasExceededMouseEntryLimit = this.mousePosRecord.length >= maximumHeldMousePosCount;
        if (hasExceededMouseEntryLimit) {
            let prevMousePos = this.mousePosRecord[this.mousePosRecord.length - 1];
            this.mousePosRecord.length = 0;
            this.mousePosRecord.push(prevMousePos);
        }
        this.mousePosRecord.push(this.mousePos.Copy());
        requestAnimationFrame(() => this.OnDraw());
    }
    GetMousePosDiff() {
        if (this.mousePosRecord.length === 0)
            return Vec2.Zero();
        if (this.mousePosRecord.length === 1)
            return this.mousePosRecord[0];
        let prevMousePos = this.mousePosRecord[this.mousePosRecord.length - 2], currentMousePos = this.mousePosRecord[this.mousePosRecord.length - 1];
        let mousePosDiff = currentMousePos.Minus(prevMousePos.x, prevMousePos.y);
        return mousePosDiff;
    }
    IncrementMapTimer(buttonMap) {
        for (let currentButton of buttonMap.keys()) {
            let prevButtonTimer = buttonMap.get(currentButton);
            buttonMap.set(currentButton, prevButtonTimer + 1);
        }
    }
}
export let inputManager = new InputDeviceManager();
function OnStart() {
    if (!doesContainFSJson)
        return;
    UseFileContents(fsJSONFileName, (jsonContents) => {
        let projectObject = JSON.parse(jsonContents);
        projectRootDirectory = new Directory(projectObject);
    });
}
export function GetFilesInDir(directoryPath) {
    let dirPath = ItemPath.FromString(directoryPath);
    let currentDirectory = projectRootDirectory;
    for (let itemName of dirPath.itemPath) {
        itemName += '/';
        let foundDirectory = false;
        for (let subDir of currentDirectory.subDirectories) {
            let dirPath = subDir.dirPath;
            let dirName = dirPath.GetName();
            let isSearchedDir = itemName === dirName;
            if (!isSearchedDir)
                continue;
            currentDirectory = subDir;
            foundDirectory = true;
            break;
        }
        if (!foundDirectory)
            throw new Error("Attempting to access invalid project file path!");
    }
    return currentDirectory.subFiles;
}
const localhostNames = ["localhost", "127.0.0.1", "::1"];
export function IsLocalHost() {
    return localhostNames.includes(window.location.hostname);
}
export function GetEnumValueFromName(enumObject, identifierName) {
    if (!(identifierName in enumObject))
        return null;
    return enumObject[identifierName];
}
export function GetEnumValueFromLoweredName(enumObject, identifierName) {
    let possibleEnumValues = Object.values(enumObject);
    for (let currentEnumMember of possibleEnumValues) {
        if (typeof currentEnumMember === "number")
            continue;
        let memberNameLowered = currentEnumMember.toLowerCase();
        let namesMatch = identifierName === memberNameLowered;
        if (!namesMatch)
            continue;
        return GetEnumValueFromName(enumObject, currentEnumMember);
    }
    return null;
}
const whitespaceCharacters = "\t \n\r";
function RemoveSurroundingWhitespaceByType(originalStr, removeLeading) {
    let modifiedStr = originalStr;
    let hasFoundNonWhitespace = false;
    let startIndex = removeLeading ? 0 : originalStr.length - 1, stepSize = removeLeading ? 1 : -1;
    for (let i = startIndex;; i += stepSize) {
        let isIndexOutOfBounds = i < 0 || i >= originalStr.length;
        if (isIndexOutOfBounds)
            break;
        let ch = originalStr[i];
        let isCurrentWhitespace = whitespaceCharacters.includes(ch);
        if (isCurrentWhitespace)
            continue;
        modifiedStr = removeLeading ? modifiedStr.substring(i) : modifiedStr.substring(0, i + 1);
        hasFoundNonWhitespace = true;
        break;
    }
    return hasFoundNonWhitespace ? modifiedStr : "";
}
export function RemoveSurroundingWhitespace(originalStr, onlyLeading = false) {
    let modifiedStr = RemoveSurroundingWhitespaceByType(originalStr, true);
    if (onlyLeading || modifiedStr === "")
        return modifiedStr;
    return RemoveSurroundingWhitespaceByType(modifiedStr, false);
}
function ReplaceSurroundingSpaceByType(originalStr, newChar, replaceLeading) {
    let modifiedStr = "";
    let startIndex = replaceLeading ? 0 : originalStr.length - 1, stepSize = replaceLeading ? 1 : -1;
    for (let i = startIndex;; i += stepSize) {
        let isIndexOutOfBounds = i < 0 || i >= originalStr.length;
        if (isIndexOutOfBounds)
            break;
        let currentChar = originalStr[i], appendedChar = currentChar === ' ' ? newChar : currentChar;
        if (replaceLeading)
            modifiedStr += appendedChar;
        else
            modifiedStr = appendedChar + modifiedStr;
    }
    return modifiedStr;
}
export function ReplaceSurroundingSpace(originalStr, newChar) {
    let modifiedStr = ReplaceSurroundingSpaceByType(originalStr, newChar, true);
    modifiedStr = ReplaceSurroundingSpaceByType(originalStr, newChar, false);
    return modifiedStr;
}
export function IsLetter(ch) {
    let letterRegex = /^\p{L}$/u;
    return letterRegex.test(ch);
}
export function IsNumber(ch) {
    return ch.length === 1 && ch >= '0' && ch <= '9';
}
export function IsSymbol(ch) {
    return ch.length === 1 && !IsLetter(ch) && !IsNumber(ch);
}
export function ReverseMap(sampleMap) {
    let reversedMap = new Map();
    let mapKeyEntries = [...sampleMap.keys()], mapValueEntries = [...sampleMap.values()];
    for (let i = 0; i < sampleMap.size; i++) {
        let currentMapKey = mapKeyEntries[i], currentMapValue = mapValueEntries[i];
        reversedMap.set(currentMapValue, currentMapKey);
    }
    return reversedMap;
}
export function Log(base, result) { return Math.log(result) / Math.log(base); }
export function GetProperty(element, propertyStr) {
    let computedPlaneStyle = getComputedStyle(element);
    let propertyValue = computedPlaneStyle.getPropertyValue(propertyStr);
    return propertyValue;
}
export function GetNumericProperty(element, propertyStr) { return Number(GetProperty(element, propertyStr)); }
export function GetPropertyPX(element, propertyStr, fallback = 0) {
    if (element === null)
        return 0;
    let propertyValueStr = GetProperty(element, propertyStr);
    let propertyValueNum = GetNumericPixels(propertyValueStr);
    let isValueInvalid = Number.isNaN(propertyValueNum);
    return isValueInvalid ? fallback : propertyValueNum;
}
export function GetVectorPropertyPX(element, propertyStr) {
    return new Vec2(GetPropertyPX(element, propertyStr + "-x"), GetPropertyPX(element, propertyStr + "-y"));
}
export function GetFromRoot(propertyStr) { return GetProperty(document.documentElement, propertyStr); }
export function GetFromRootPX(propertyStr) { return GetNumericPixels(GetFromRoot(propertyStr)); }
export function GetNumberFromRoot(propertyStr) { return Number(GetFromRoot(propertyStr)); }
export function SetProperty(element, propertyStr, propertyValue) {
    if (element === null)
        return;
    element.style.setProperty(propertyStr, propertyValue);
}
export function SetPropertyPX(element, propertyStr, propertyValue) {
    if (element === null)
        return;
    SetProperty(element, propertyStr, propertyValue.toString() + "px");
}
export function SetVectorPropertyPX(element, propertyStr, propertyValue) {
    if (element === null)
        return;
    SetPropertyPX(element, propertyStr + "-x", propertyValue.x);
    SetPropertyPX(element, propertyStr + "-y", propertyValue.y);
}
const degreesInPIRad = 180;
export function DegToRad(angleDegrees) { return angleDegrees * Math.PI / degreesInPIRad; }
export function GetFirstChildTag(parentElement, tagName) {
    for (let childElement of parentElement.children) {
        let isMatchingTag = childElement.tagName === tagName;
        if (isMatchingTag)
            return childElement;
    }
    return null;
}
export function PlayAnimation(element, animationName, isReversed = false, onFinished = null) {
    let elementAnimationList = element.getAnimations();
    let selectedAnimation = null;
    for (let currentAnimation of elementAnimationList) {
        if (!(currentAnimation instanceof CSSAnimation))
            continue;
        let hasFoundAnimation = currentAnimation.animationName === animationName;
        if (hasFoundAnimation) {
            selectedAnimation = currentAnimation;
            break;
        }
    }
    if (selectedAnimation === null) {
        throw new Error("Attempted to play an animation that doesn't exist");
    }
    if (isReversed)
        selectedAnimation.reverse();
    else
        selectedAnimation.play();
    if (onFinished === null)
        return;
    selectedAnimation.finished.then(onFinished);
}
export function HoversOverElement(element) { return element.matches(":hover"); }
export function HasElementAncestor(element, ancestor) {
    let comparedElement = element;
    while (true) {
        comparedElement = comparedElement.parentElement;
        if (comparedElement === null)
            return false;
        let hasComparedAncestor = comparedElement === ancestor;
        if (hasComparedAncestor)
            return true;
    }
}
export function RemoveStr(inputStr, charIndex, removedLength = 1) {
    if (charIndex < 0 || charIndex >= inputStr.length)
        return inputStr;
    return inputStr.slice(0, charIndex) + inputStr.slice(charIndex + removedLength);
}
export function InsertStr(inputStr, charIndex, replacementStr) {
    return inputStr.slice(0, charIndex) + replacementStr + inputStr.slice(charIndex);
}
export function MultiplyStr(inputStr, timesMultipled) {
    let resultStr = "";
    for (let i = 0; i < timesMultipled; i++)
        resultStr += inputStr;
    return resultStr;
}
export function ReplaceStrWith(inputStr, replaceStart, replacedLength, replacementStr) {
    let resultStr = RemoveStr(inputStr, replaceStart, replacedLength);
    resultStr = InsertStr(resultStr, replaceStart, replacementStr);
    return resultStr;
}
export function GetElementPos(element) {
    let elementRect = element.getBoundingClientRect();
    return new Vec2(elementRect.x, elementRect.y).Floor();
}
export function GetElementSize(element) {
    let elementRect = element.getBoundingClientRect();
    return new Vec2(elementRect.width, elementRect.height);
}
export function GetRelativeMouseElementPos(element) {
    let mousePos = GetMousePos(), elementPos = GetElementPos(element);
    let relativePos = mousePos.Minus(elementPos.x, elementPos.y);
    return relativePos;
}
export function IsMouseInsideElement(element) {
    let relativeElementPos = GetRelativeMouseElementPos(element);
    let isBehindTopLeftPoint = relativeElementPos.x < 0 || relativeElementPos.y < 0;
    if (isBehindTopLeftPoint)
        return false;
    let elementSize = GetElementSize(element);
    let isInsideElementBox = relativeElementPos.x <= elementSize.x && relativeElementPos.y <= elementSize.y;
    return isInsideElementBox;
}
export const milisecondsInSecond = 1000;
export function GetSecondsSince(timePoint) { return (performance.now() - timePoint) / milisecondsInSecond; }
export function Fract(number) { return number - Math.floor(number); }
OnStart();
