from pathlib import Path
from bs4 import BeautifulSoup
from bs4.element import Tag, Comment, PageElement
import json

ANSI_CODE_RED: str = "\033[31m"
ANSI_CODE_GREEN: str = "\033[32m"
ANSI_CODE_RESET: str = "\033[0m"
ANSI_CODE_BOLD: str = "\033[1m"
ANSI_CODE_ITALIC: str = "\033[3m"

def print_err(message) -> None: print(f"{ANSI_CODE_RED}{message}{ANSI_CODE_RESET}")
def get_first_tuple_element(tuple: tuple[str, ...]) -> str: return "" if len(tuple) == 0 else tuple[0]
class ImportMapError(Exception): pass

PROJECT_ROOT: Path = Path.cwd()
TS_CONFIG_PATH: Path = PROJECT_ROOT / "tsconfig.json"
TS_CONFIG_PATHS_KEY_LOCATION: Path = Path("compilerOptions") / "paths"
TS_CONFIG_ROOT_DIR_LOCATION: Path = Path("compilerOptions") / "rootDir"
TS_CONFIG_OUT_DIR_LOCATION: Path = Path("compilerOptions") / "outDir"

type ImportMap = dict[str, dict[str, str]]

def main() -> None:
    try:
        generate_import_map_to_html_documents()
    except ImportMapError as exception:
        if (len(exception.args) >= 1): print_err(f"{ANSI_CODE_BOLD}{exception.args[0]}")
        print_err(f"{ANSI_CODE_ITALIC}Unable to generate import map from tsconfig.json!")

def generate_import_map(html_path: Path) -> ImportMap:
    try:
        config_contents: str = TS_CONFIG_PATH.read_text()
        config_json_root: object = json.loads(config_contents)
        if not isinstance(config_json_root, dict): raise ImportMapError("Configuration JSON root must be a dictionary!")        

        paths_json_dict: dict = get_json_object(config_json_root, TS_CONFIG_PATHS_KEY_LOCATION, dict)
        root_dir_str: str = get_json_object(config_json_root, TS_CONFIG_ROOT_DIR_LOCATION, str)
        out_dir_str: str = get_json_object(config_json_root, TS_CONFIG_OUT_DIR_LOCATION, str)
        import_map_json: ImportMap = create_import_map_json(paths_json_dict, root_dir_str, out_dir_str, html_path)
        return import_map_json

    except FileNotFoundError: raise ImportMapError("TypeScript configuration file is not present!")
    except json.JSONDecodeError: raise ImportMapError("Malformed JSON in Typescript configuration file!")
    except ImportMapError as exception: raise ImportMapError(get_first_tuple_element(exception.args))
    except Exception as exception: raise ImportMapError(get_first_tuple_element(exception.args))

def get_json_object[T](config_json_root: dict, json_path: Path, intended_type: type[T]) -> T:
    current_json_dict: dict = config_json_root
    path_segment_count: int = len(json_path.parts)
    current_path_str: str = ""

    for i in range(path_segment_count):
        path_segment: str = json_path.parts[i]
        current_path_str += path_segment + '/'
        has_next_child: bool = path_segment in current_json_dict
        if not has_next_child: raise ImportMapError(f"The JSON object at {current_path_str} doesn't exist!")

        next_json_child: object = current_json_dict[path_segment]
        is_at_last_segment: bool = i == path_segment_count - 1
        if is_at_last_segment:
            if not isinstance(next_json_child, intended_type): raise ImportMapError(f"The JSON object at {current_path_str} doesn't comply with its intended type!")
            return next_json_child
        
        if not isinstance(next_json_child, dict): raise ImportMapError(f"The JSON object at {current_path_str} isn't a dictionary!")
        current_json_dict = next_json_child

    raise ImportMapError("Cannot get the json object based on an empty path!")

def create_import_map_json(paths_object: dict[str, object], root_dir: str, out_dir: str, html_path: Path) -> ImportMap:
    direct_import_map: dict[str, str] = {}
    result_json: ImportMap = {"imports": direct_import_map}
    relative_document_path: Path = html_path.relative_to(PROJECT_ROOT).parent

    for current_key in paths_object.keys():
        current_dict_value = paths_object[current_key]
        if not isinstance(current_dict_value, list) or len(current_dict_value) != 1:
            raise ImportMapError("Each value of a path alias must be an array of size 1!")
        aliased_path = current_dict_value[0]
        if not isinstance(aliased_path, str):
            raise ImportMapError("The value of a path alias must be a string!")

        import_map_alias_path: str = translate_config_alias_path(aliased_path, root_dir, out_dir, relative_document_path)
        does_key_end_in_wildcard: bool = current_key.endswith('*')
        if does_key_end_in_wildcard: current_key = current_key[:len(current_key) - 1]
        direct_import_map[current_key] = import_map_alias_path

    return result_json

TYPESCRIPT_FILE_EXTENSION: str = ".ts"
JAVASCRIPT_FILE_EXTENSION: str = ".js"

def translate_config_alias_path(config_alias_path: str, root_dir: str, out_dir: str, relative_document_path: Path) -> str:
    starts_with_current_dir: bool = config_alias_path.startswith(root_dir)
    if not starts_with_current_dir: raise ImportMapError("The path in tsconfig.json must start with the root directory!")

    config_alias_path = config_alias_path.replace(root_dir, out_dir, 1)
    is_path_directory: bool = config_alias_path.endswith("/*")
    is_path_typescript_file: bool = config_alias_path.endswith(TYPESCRIPT_FILE_EXTENSION)

    if is_path_directory: config_alias_path = config_alias_path.removesuffix('*')
    if is_path_typescript_file:
        config_alias_path = config_alias_path[0 : len(config_alias_path) - len(TYPESCRIPT_FILE_EXTENSION)]
        config_alias_path += JAVASCRIPT_FILE_EXTENSION

    path_start_index: int = config_alias_path.find('/')
    actual_path: str = config_alias_path[path_start_index + 1 : len(config_alias_path)]
    config_alias_path = "./" + "../" * len(relative_document_path.parts) + actual_path
    return config_alias_path

def generate_import_map_to_html_documents() -> None:
    html_documents_paths: list[Path] = [html_path for html_path in PROJECT_ROOT.rglob("*.html")]
    for html_path in html_documents_paths:
        html_document_contents: str = html_path.read_text()
        soup: BeautifulSoup = BeautifulSoup(html_document_contents, "html.parser")
        html_head_element = soup.find("head")
        if html_head_element is None: continue

        import_map_json: ImportMap = generate_import_map(html_path)
        head_descendants: list = list(html_head_element.descendants)
        delete_all_import_maps(head_descendants)
        place_import_map_tag(html_head_element, import_map_json, soup)

        formatted_document_text: str = get_formatted_html_document(soup)
        html_path.write_text(formatted_document_text)

def delete_all_import_maps(head_descendants: list):
    descendant_index: int = 0

    while descendant_index < len(head_descendants):
        current_descendant = head_descendants[descendant_index]
        descendant_index += 1
        if not isinstance(current_descendant, Tag): continue

        is_descendant_script: bool = current_descendant.name == "script"
        is_import_map_script_tag: bool = is_descendant_script and current_descendant.attrs.get("type") == "importmap"
        if is_import_map_script_tag: delete_import_map_with_comments(head_descendants, descendant_index - 1)

def delete_import_map_with_comments(head_descendants: list, descendant_index: int) -> None:
    import_map_tag: Tag = head_descendants[descendant_index]
    import_map_tag.extract()

    for i in range(descendant_index - 1, -1, -1):
        current_descendant = head_descendants[i]
        if isinstance(current_descendant, Tag): break
        if isinstance(current_descendant, Comment): current_descendant.extract()

def get_formatted_html_document(soup: BeautifulSoup) -> str:
    document_as_str: str = soup.prettify(formatter="html").removesuffix('\n')
    document_lines_list: list[str] = document_as_str.split('\n')
    document_lines_count: int = len(document_lines_list)
    formatted_html_document: str = ""

    line_index: int = 0
    while line_index < document_lines_count:
        line_indent_info: LineIndentInfo = get_line_indentation_info(document_lines_list, line_index)
        line_without_indent: str = line_indent_info.line_without_indent
        current_line_suffix: str = ""

        is_opening_tag: bool = line_without_indent.startswith('<') and not line_without_indent.startswith("<!") and not line_without_indent.startswith("</")
        starts_multiline_tag: bool = is_opening_tag and not line_without_indent.endswith("/>")
        if (starts_multiline_tag):
            multiline_tag_handle_info: MultilineTagHandleInfo = handle_multiline_tag_for_html_formatting(document_lines_list, line_without_indent, line_index)
            line_index += multiline_tag_handle_info.close_to_start_tag_dist
            current_line_suffix = multiline_tag_handle_info.appended_tag_contents

        indentation_as_tabs: str = '\t' * line_indent_info.indent_level
        current_document_line = indentation_as_tabs + line_without_indent + current_line_suffix
        is_at_last_line: bool = line_index == document_lines_count - 1

        if not is_at_last_line: current_document_line += '\n'
        formatted_html_document += current_document_line
        line_index += 1

    return formatted_html_document

def place_import_map_tag(html_head_element: Tag, import_map_json: ImportMap, soup: BeautifulSoup) -> None:
    for current_tag in html_head_element.find_all():
        is_script_tag: bool = current_tag.name == "script"
        if not is_script_tag: continue

        import_map_element: Tag = soup.new_tag("script")
        import_map_element.attrs["type"] = "importmap"
        import_map_element.string = json.dumps(import_map_json)

        import_map_associated_elements: list[PageElement] = [
            import_map_element,
            Comment(" This import map was generated by ImportMapGen.py! "),
            Comment(" To edit the import map change paths in tsconfig.json! ")
        ]
        
        for i in range(len(import_map_associated_elements) - 1, -1, -1):
            current_import_element: PageElement = import_map_associated_elements[i]
            current_tag.insert_before(current_import_element)
        break

def find_matching_end_tag_line(document_lines_list: list[str], tag_line: str, line_index: int) -> int:
    starting_tag_name: str = get_tag_name(tag_line)
    tags_opened: int = 0

    for i in range(line_index + 1, len(document_lines_list)):
        current_line_indent_info: LineIndentInfo = get_line_indentation_info(document_lines_list, i)
        current_line_without_indent: str = current_line_indent_info.line_without_indent
        has_reached_same_tag: bool = starting_tag_name == get_tag_name(current_line_without_indent)
        is_closing_tag: bool = current_line_without_indent.startswith("</")
        if not has_reached_same_tag: continue

        if not is_closing_tag:
            tags_opened += 1
            continue

        if tags_opened == 0: return i
        tags_opened -= 1

    return -1

MAXIMUM_INLINE_TAG_DIST: int = 2

def handle_multiline_tag_for_html_formatting(document_lines_list: list[str], line_without_indent: str, start_index: int) -> MultilineTagHandleInfo:
    closing_tag_line_index: int = find_matching_end_tag_line(document_lines_list, line_without_indent, start_index)
    if closing_tag_line_index == -1: return MultilineTagHandleInfo()

    start_to_close_index_dist: int = closing_tag_line_index - start_index
    if start_to_close_index_dist > MAXIMUM_INLINE_TAG_DIST: return MultilineTagHandleInfo()

    starting_tag_name: str = get_tag_name(line_without_indent)
    inlined_tag_contents: str = ""
    for i in range(1, start_to_close_index_dist):
        inlined_tag_contents = get_line_indentation_info(document_lines_list, start_index + i).line_without_indent
    
    closing_inline_tag: str = f"</{starting_tag_name}>"
    str_appended_to_formatted_document: str = inlined_tag_contents + closing_inline_tag
    return MultilineTagHandleInfo(start_to_close_index_dist, str_appended_to_formatted_document)

class LineIndentInfo:
    line_without_indent: str = ""
    indent_level: int = 0

    def __init__(self, indentless_line: str, indentation_level: int) -> None:
        self.line_without_indent = indentless_line
        self.indent_level = indentation_level

class MultilineTagHandleInfo:
    close_to_start_tag_dist: int = 0
    appended_tag_contents: str = ""

    def __init__(self, close_to_start_dist: int = 0, appended_str: str = "") -> None:
        self.close_to_start_tag_dist = close_to_start_dist
        self.appended_tag_contents = appended_str

def get_line_indentation_info(document_lines_list: list[str], line_index: int) -> LineIndentInfo:
    current_document_line: str = document_lines_list[line_index]
    current_indent_level: int = 0
    for ch in current_document_line:
        if ch != ' ': break
        current_indent_level += 1

    line_without_indent: str = current_document_line[current_indent_level:]
    return LineIndentInfo(line_without_indent, current_indent_level)

def get_tag_name(tag_line: str) -> str:
    is_closing_tag: bool = tag_line.startswith("</")
    tag_name_begin_index: int = 2 if is_closing_tag else 1
    line_without_brackets: str = tag_line[tag_name_begin_index : len(tag_line) - 1]

    first_space_index: int = line_without_brackets.find(' ')
    if first_space_index == -1: return line_without_brackets
    return line_without_brackets[0 : first_space_index]

if __name__ == "__main__":
    main()