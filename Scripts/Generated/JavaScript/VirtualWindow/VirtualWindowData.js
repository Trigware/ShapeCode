import * as Utils from "@Utils";
import { ShapeContent, ShapeType, TextType } from "@RenderCore/RendererSharedTypes.js";
export var WindowElementType;
(function (WindowElementType) {
    WindowElementType[WindowElementType["Unknown"] = -1] = "Unknown";
    WindowElementType[WindowElementType["Section"] = 0] = "Section";
    WindowElementType[WindowElementType["Expression"] = 1] = "Expression";
    WindowElementType[WindowElementType["Multiple"] = 2] = "Multiple";
    WindowElementType[WindowElementType["Line"] = 3] = "Line";
    WindowElementType[WindowElementType["Variable"] = 4] = "Variable";
    WindowElementType[WindowElementType["NewButton"] = 5] = "NewButton";
    WindowElementType[WindowElementType["DropDown"] = 6] = "DropDown";
    WindowElementType[WindowElementType["Note"] = 7] = "Note";
    WindowElementType[WindowElementType["Item"] = 8] = "Item";
    WindowElementType[WindowElementType["Datatype"] = 9] = "Datatype";
    WindowElementType[WindowElementType["Exclusive"] = 10] = "Exclusive";
    WindowElementType[WindowElementType["Text"] = 11] = "Text";
    WindowElementType[WindowElementType["RepeatButtons"] = 12] = "RepeatButtons";
})(WindowElementType || (WindowElementType = {}));
export var WindowElementAttribute;
(function (WindowElementAttribute) {
    WindowElementAttribute[WindowElementAttribute["Unknown"] = -1] = "Unknown";
    WindowElementAttribute[WindowElementAttribute["Title"] = 0] = "Title";
    WindowElementAttribute[WindowElementAttribute["Inline"] = 1] = "Inline";
})(WindowElementAttribute || (WindowElementAttribute = {}));
export class WindowElementData {
    subElements = [];
    elementType = WindowElementType.Unknown;
    attributeMap = new Map();
    textContent = new ShapeContent();
    isSummary = false;
    constructor(type = WindowElementType.Unknown) { this.elementType = type; }
    static Summary() {
        let summaryElement = new WindowElementData(WindowElementType.Section);
        summaryElement.attributeMap.set(WindowElementAttribute.Title, "Summary");
        summaryElement.isSummary = true;
        return summaryElement;
    }
    Parse(currentElement) {
        let isTextElement = this.elementType === WindowElementType.Text;
        if (isTextElement) {
            this.textContent = GetContentFromXMLElement(currentElement);
            return;
        }
        for (let currentAttribute of currentElement.attributes) {
            let currentAttributeType = Utils.GetEnumValueFromLoweredName(WindowElementAttribute, currentAttribute.name);
            if (currentAttributeType === null)
                continue;
            this.attributeMap.set(currentAttributeType, currentAttribute.value);
        }
        for (let currentChild of currentElement.children) {
            let currentElementType = Utils.GetEnumValueFromLoweredName(WindowElementType, currentChild.tagName);
            if (currentElementType === null)
                continue;
            let currentSubElement = new WindowElementData(currentElementType);
            currentSubElement.Parse(currentChild);
            this.subElements.push(currentSubElement);
        }
        let hasNoChildren = currentElement.children.length === 0;
        if (hasNoChildren)
            this.textContent = new ShapeContent(currentElement.textContent);
    }
    Get(attributeType) {
        if (!this.attributeMap.has(attributeType))
            return null;
        return this.attributeMap.get(attributeType);
    }
}
class TextStyleNode {
    associatedContent = new ShapeContent();
    actualNode = null;
    childNodes = [];
    wasVisited = false;
    constructor(node) { this.actualNode = node; }
}
function GetContentFromXMLElement(contentRoot) {
    if (windowsLayoutRoot.documentRoot === null)
        return new ShapeContent();
    let rootStyleNode = new TextStyleNode(contentRoot);
    let nodeStack = [rootStyleNode];
    while (nodeStack.length > 0) {
        let topNode = nodeStack.pop();
        if (topNode.actualNode === null)
            continue;
        let willHandleStylingInfo = topNode.wasVisited && topNode !== rootStyleNode;
        if (willHandleStylingInfo)
            HandleXMLTextStylingNode(topNode);
        if (topNode.wasVisited)
            continue;
        topNode.wasVisited = true;
        nodeStack.push(topNode);
        let childCount = topNode.actualNode.childNodes.length;
        topNode.childNodes = [];
        for (let i = 0; i < childCount; i++) {
            let childNode = topNode.actualNode.childNodes[i];
            let childStyleNode = new TextStyleNode(childNode);
            topNode.childNodes.push(childStyleNode);
            nodeStack.push(childStyleNode);
        }
    }
    let resultContent = new ShapeContent();
    let subnodeCount = rootStyleNode.childNodes.length;
    for (let i = 0; i < subnodeCount; i++) {
        let currentChildNode = rootStyleNode.childNodes[i];
        let isContentEmpty = currentChildNode.associatedContent.segments.length === 0;
        if (isContentEmpty)
            continue;
        resultContent.AppendContent(currentChildNode.associatedContent);
        let isInLastNode = i === subnodeCount - 1;
        if (!isInLastNode)
            continue;
        let childSegmentCount = currentChildNode.associatedContent.segments.length;
        let lastSegmentContent = currentChildNode.associatedContent.segments[childSegmentCount - 1].segmentContent;
        if (lastSegmentContent === '\n')
            resultContent.segments.pop();
    }
    return resultContent;
}
function HandleXMLTextStylingNode(topNode) {
    if (topNode.actualNode === null || topNode.actualNode.textContent === null)
        return;
    let isTextNode = topNode.actualNode.nodeType === Node.TEXT_NODE;
    if (isTextNode) {
        HandleTextNodeForStyledContent(topNode);
        return;
    }
    let stylingTagName = topNode.actualNode.nodeName;
    let isValidTextStyle = xmlTagMap.has(stylingTagName);
    if (!isValidTextStyle)
        throw new Error("Window Layout contains unknown text tags (" + stylingTagName + ")!");
    let currentTextStyle = xmlTagMap.get(stylingTagName);
    for (let currentStyleNode of topNode.childNodes) {
        for (let currentSegment of currentStyleNode.associatedContent.segments) {
            topNode.associatedContent.segments.push(currentSegment);
            let isSegmentVariable = currentTextStyle === TextType.Variable;
            let segmentHasStyling = currentSegment.appliedTypes.length > 0;
            if (segmentHasStyling && isSegmentVariable)
                currentSegment.appliedTypes = [];
            currentSegment.appliedTypes.push(currentTextStyle);
        }
    }
}
function HandleTextNodeForStyledContent(topNode) {
    if (topNode.actualNode === null || topNode.actualNode.textContent === null)
        return;
    let textNodeContent = topNode.actualNode.textContent;
    let contentSplitByLines = textNodeContent.split('\n');
    let lineCount = contentSplitByLines.length;
    for (let i = 0; i < lineCount; i++) {
        let currentLine = contentSplitByLines[i];
        topNode.associatedContent.Append(currentLine);
        let appendNewline = i < lineCount - 1;
        if (appendNewline)
            topNode.associatedContent.Append('\n');
    }
}
const xmlTagMap = new Map([
    ["bold", TextType.Bolded], ["italic", TextType.Italic], ["underline", TextType.Underline], ["lightbold", TextType.LightBold], ["variable", TextType.Variable]
]);
export class EditDialog {
    windowTitle = "";
    shapeText = "";
    shapeType = ShapeType.Unknown;
    sectionList = [];
    summaryContent = new ShapeContent();
    Parse(currentElement) {
        for (let currentChild of currentElement.children) {
            let currentTextContent = Utils.RemoveSurroundingWhitespace(currentChild.textContent);
            switch (currentChild.tagName) {
                case "title":
                    this.windowTitle = currentTextContent;
                    break;
                case "summary":
                    this.summaryContent = GetContentFromXMLElement(currentChild);
                    break;
                case "section":
                    let currentSection = new WindowElementData(WindowElementType.Section);
                    currentSection.Parse(currentChild);
                    this.sectionList.push(currentSection);
                    break;
                case "shapetext":
                    this.shapeText = currentTextContent;
                    break;
            }
        }
    }
}
export class WindowsRoot {
    editDialogMap = new Map();
    documentRoot = null;
    AddLayout(editDialog, shapeType) { this.editDialogMap.set(shapeType, editDialog); editDialog.shapeType = shapeType; }
    GetLayout(shapeType) {
        let hasWindowLayout = this.editDialogMap.has(shapeType);
        if (!hasWindowLayout)
            return null;
        return this.editDialogMap.get(shapeType);
    }
}
export let windowsLayoutRoot = new WindowsRoot();
let parsedEditDialog = new EditDialog();
export function LoadEditDialogData(fileContents) {
    const xmlParser = new DOMParser();
    const xmlDocument = xmlParser.parseFromString(fileContents, "application/xml");
    windowsLayoutRoot.documentRoot = xmlDocument;
    let rootElement = xmlDocument.documentElement;
    ParseAllWindowLayouts(rootElement);
}
function ParseAllWindowLayouts(rootElement) {
    for (let currentElement of rootElement.children) {
        let hasCurrentName = currentElement.hasAttribute("name");
        if (!hasCurrentName)
            continue;
        let currentElementName = currentElement.getAttribute("name");
        let currentShapeType = Utils.GetEnumValueFromName(ShapeType, currentElementName);
        if (currentShapeType === null)
            continue;
        parsedEditDialog = new EditDialog();
        parsedEditDialog.Parse(currentElement);
        windowsLayoutRoot.AddLayout(parsedEditDialog, currentShapeType);
    }
}
