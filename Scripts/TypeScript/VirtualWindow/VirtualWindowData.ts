import * as Utils from "@Utils"
import { ShapeContent, ShapeType, TextType } from "@RenderCore/RendererSharedTypes.js" 

export enum WindowElementType {
    Unknown = -1,
    Section, Expression, Multiple, Line, Variable, NewButton, DropDown, Note, Item, Datatype, Exclusive, Text, RepeatButtons
}

export enum WindowElementAttribute {
    Unknown = -1, Title, Inline
}

export class WindowElementData {
    public subElements: WindowElementData[] = [];
    public elementType: WindowElementType = WindowElementType.Unknown;
    public attributeMap: Map<WindowElementAttribute, string> = new Map();
    public textContent: ShapeContent = new ShapeContent();
    public isSummary: boolean = false;

    public constructor(type: WindowElementType = WindowElementType.Unknown) { this.elementType = type; }
    
    public static Summary(): WindowElementData {
        let summaryElement: WindowElementData = new WindowElementData(WindowElementType.Section);
        summaryElement.attributeMap.set(WindowElementAttribute.Title, "Summary");
        summaryElement.isSummary = true;
        return summaryElement;
    }

    public Parse(currentElement: Element) {
        let isTextElement: boolean = this.elementType === WindowElementType.Text;
        if (isTextElement) { this.textContent = GetContentFromXMLElement(currentElement); return; }

        for (let currentAttribute of currentElement.attributes) {
            let currentAttributeType: WindowElementAttribute | null = Utils.GetEnumValueFromLoweredName(WindowElementAttribute, currentAttribute.name);
            if (currentAttributeType === null) continue;
            this.attributeMap.set(currentAttributeType, currentAttribute.value);
        }

        for (let currentChild of currentElement.children) {
            let currentElementType: WindowElementType | null = Utils.GetEnumValueFromLoweredName(WindowElementType, currentChild.tagName);
            if (currentElementType === null) continue;

            let currentSubElement: WindowElementData = new WindowElementData(currentElementType);
            currentSubElement.Parse(currentChild);
            this.subElements.push(currentSubElement);
        }

        let hasNoChildren: boolean = currentElement.children.length === 0;
        if (hasNoChildren) this.textContent = new ShapeContent(currentElement.textContent);
    }

    public Get(attributeType: WindowElementAttribute): string | null {
        if (!this.attributeMap.has(attributeType)) return null;
        return this.attributeMap.get(attributeType)!;
    }
}

class TextStyleNode {
    public associatedContent: ShapeContent = new ShapeContent();
    public actualNode: Node | null = null;
    public childNodes: TextStyleNode[] = [];
    public wasVisited: boolean = false;

    public constructor(node: Node) { this.actualNode = node; }
}

function GetContentFromXMLElement(contentRoot: Element): ShapeContent {
    if (windowsLayoutRoot.documentRoot === null) return new ShapeContent();

    let rootStyleNode: TextStyleNode = new TextStyleNode(contentRoot);
    let nodeStack: TextStyleNode[] = [rootStyleNode];

    while (nodeStack.length > 0) {
        let topNode: TextStyleNode = nodeStack.pop()!;
        if (topNode.actualNode === null) continue;

        let willHandleStylingInfo: boolean = topNode.wasVisited && topNode !== rootStyleNode;
        if (willHandleStylingInfo) HandleXMLTextStylingNode(topNode);
        if (topNode.wasVisited) continue;

        topNode.wasVisited = true;
        nodeStack.push(topNode);

        let childCount: number = topNode.actualNode.childNodes.length;
        topNode.childNodes = [];

        for (let i: number = 0; i < childCount; i++) {
            let childNode: Node = topNode.actualNode.childNodes[i];
            let childStyleNode: TextStyleNode = new TextStyleNode(childNode);
            topNode.childNodes.push(childStyleNode);
            nodeStack.push(childStyleNode);
        }
    }

    let resultContent: ShapeContent = new ShapeContent();
    let subnodeCount: number = rootStyleNode.childNodes.length;

    for (let i: number = 0; i < subnodeCount; i++) {
        let currentChildNode: TextStyleNode = rootStyleNode.childNodes[i];
        let isContentEmpty: boolean = currentChildNode.associatedContent.segments.length === 0;
        if (isContentEmpty) continue;

        resultContent.AppendContent(currentChildNode.associatedContent);
        let isInLastNode: boolean = i === subnodeCount - 1;
        if (!isInLastNode) continue;

        let childSegmentCount: number = currentChildNode.associatedContent.segments.length;
        let lastSegmentContent: string = currentChildNode.associatedContent.segments[childSegmentCount - 1].segmentContent;
        if (lastSegmentContent === '\n') resultContent.segments.pop();
    }

    return resultContent;
}

function HandleXMLTextStylingNode(topNode: TextStyleNode) {
    if (topNode.actualNode === null || topNode.actualNode.textContent === null) return;

    let isTextNode: boolean = topNode.actualNode.nodeType === Node.TEXT_NODE;
    if (isTextNode) { HandleTextNodeForStyledContent(topNode); return; }

    let stylingTagName: string = topNode.actualNode.nodeName;
    let isValidTextStyle: boolean = xmlTagMap.has(stylingTagName);
    if (!isValidTextStyle) throw new Error("Window Layout contains unknown text tags (" + stylingTagName + ")!");

    let currentTextStyle: TextType = xmlTagMap.get(stylingTagName)!;

    for (let currentStyleNode of topNode.childNodes) {
        for (let currentSegment of currentStyleNode.associatedContent.segments) {
            topNode.associatedContent.segments.push(currentSegment);

            let isSegmentVariable: boolean = currentTextStyle === TextType.Variable;
            let segmentHasStyling: boolean = currentSegment.appliedTypes.length > 0;
            if (segmentHasStyling && isSegmentVariable) currentSegment.appliedTypes = [];
            currentSegment.appliedTypes.push(currentTextStyle);
        }
    }
}

function HandleTextNodeForStyledContent(topNode: TextStyleNode) {
    if (topNode.actualNode === null || topNode.actualNode.textContent === null) return;

    let textNodeContent: string = topNode.actualNode.textContent;
    let contentSplitByLines: string[] = textNodeContent.split('\n');
    let lineCount: number = contentSplitByLines.length;

    for (let i: number = 0; i < lineCount; i++) {
        let currentLine: string = contentSplitByLines[i];
        topNode.associatedContent.Append(currentLine);
        let appendNewline: boolean = i < lineCount - 1;
        if (appendNewline) topNode.associatedContent.Append('\n');
    }
}

const xmlTagMap: Map<string, TextType> = new Map([
    ["bold", TextType.Bolded], ["italic", TextType.Italic], ["underline", TextType.Underline], ["lightbold", TextType.LightBold], ["variable", TextType.Variable]
]);

export class EditDialog {
    public windowTitle: string = "";
    public shapeText: string = "";
    
    public shapeType: ShapeType = ShapeType.Unknown;
    public sectionList: WindowElementData[] = [];
    public summaryContent: ShapeContent = new ShapeContent();

    public Parse(currentElement: Element) {
        for (let currentChild of currentElement.children) {
            let currentTextContent: string = Utils.RemoveSurroundingWhitespace(currentChild.textContent);

            switch (currentChild.tagName) {
                case "title": this.windowTitle = currentTextContent; break;
                case "summary": this.summaryContent = GetContentFromXMLElement(currentChild); break;
                case "section":
                    let currentSection: WindowElementData = new WindowElementData(WindowElementType.Section);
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
    private editDialogMap: Map<ShapeType, EditDialog> = new Map();
    public documentRoot: XMLDocument | null = null;

    public AddLayout(editDialog: EditDialog, shapeType: ShapeType) { this.editDialogMap.set(shapeType, editDialog); editDialog.shapeType = shapeType; }

    public GetLayout(shapeType: ShapeType): EditDialog | null {
        let hasWindowLayout: boolean = this.editDialogMap.has(shapeType);
        if (!hasWindowLayout) return null;
        return this.editDialogMap.get(shapeType)!;
    }
}

export let windowsLayoutRoot: WindowsRoot = new WindowsRoot();
let parsedEditDialog: EditDialog = new EditDialog();

export function LoadEditDialogData(fileContents: string) {
    const xmlParser: DOMParser = new DOMParser();
    const xmlDocument: XMLDocument = xmlParser.parseFromString(fileContents, "application/xml") as XMLDocument;
    windowsLayoutRoot.documentRoot = xmlDocument;
    let rootElement: Element = xmlDocument.documentElement;
    ParseAllWindowLayouts(rootElement);
}

function ParseAllWindowLayouts(rootElement: Element) {
    for (let currentElement of rootElement.children) {
        let hasCurrentName: boolean = currentElement.hasAttribute("name");
        if (!hasCurrentName) continue;

        let currentElementName: string = currentElement.getAttribute("name")!;
        let currentShapeType: ShapeType | null = Utils.GetEnumValueFromName(ShapeType, currentElementName);
        if (currentShapeType === null) continue;

        parsedEditDialog = new EditDialog();
        parsedEditDialog.Parse(currentElement);
        windowsLayoutRoot.AddLayout(parsedEditDialog, currentShapeType);
    }
}