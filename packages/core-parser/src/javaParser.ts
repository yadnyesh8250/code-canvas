import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import type {
  CodeRange,
  ERCompartment,
  ERField,
  ERGraphData,
  ERMethod,
  ERNode,
  ParseDiagnostic,
} from '@er-canvas/shared-types';
import Parser from 'web-tree-sitter';
import type {
  ParsedJavaField,
  ParsedJavaFile,
  ParsedJavaMethod,
  ParsedJavaType,
} from './types.js';

type SyntaxNode = Parser.SyntaxNode;

const require = createRequire(import.meta.url);

const VISIBILITY_KEYWORDS = new Set(['public', 'private', 'protected']);
const MAX_DIAGNOSTICS_PER_FILE = 50;

let parserInitPromise: Promise<Parser> | undefined;

function computeFileHash(source: string): string {
  return createHash('sha256').update(source, 'utf8').digest('hex');
}

function toCodeRange(node: SyntaxNode): CodeRange {
  return {
    startIndex: node.startIndex,
    endIndex: node.endIndex,
    startLine: node.startPosition.row + 1,
    endLine: node.endPosition.row + 1,
  };
}

function stripTypeArguments(typeName: string): string {
  const genericStart = typeName.indexOf('<');
  const trimmed = (genericStart === -1 ? typeName : typeName.slice(0, genericStart)).trim();
  return trimmed.replace(/\[\]/g, '').trim();
}

function extractModifiers(node: SyntaxNode): {
  visibility: string;
  modifiers: string[];
  annotations: string[];
} {
  let visibility = 'package-private';
  const modifiers: string[] = [];
  const annotations: string[] = [];

  for (const child of node.children) {
    if (child.type !== 'modifiers') {
      continue;
    }
    for (const mod of child.children) {
      if (mod.type === 'marker_annotation' || mod.type === 'annotation') {
        annotations.push(mod.text);
      } else if (VISIBILITY_KEYWORDS.has(mod.text)) {
        visibility = mod.text;
      } else if (mod.text.trim().length > 0) {
        modifiers.push(mod.text);
      }
    }
  }

  return { visibility, modifiers, annotations };
}

function extractTypeList(node: SyntaxNode | null): string[] {
  if (!node) {
    return [];
  }
  const types: string[] = [];
  for (const child of node.namedChildren) {
    if (child.type === 'type_list') {
      for (const typeNode of child.namedChildren) {
        types.push(stripTypeArguments(typeNode.text));
      }
    } else if (
      child.type === 'type_identifier' ||
      child.type === 'scoped_type_identifier' ||
      child.type === 'generic_type'
    ) {
      types.push(stripTypeArguments(child.text));
    }
  }
  return types;
}

function extractPackageName(root: SyntaxNode): string | undefined {
  const pkgNode = root.namedChildren.find((child) => child.type === 'package_declaration');
  if (!pkgNode) {
    return undefined;
  }
  const identifier = pkgNode.namedChildren.find(
    (child) => child.type === 'scoped_identifier' || child.type === 'identifier',
  );
  return identifier?.text;
}

function extractImports(root: SyntaxNode): string[] {
  const imports: string[] = [];
  for (const child of root.namedChildren) {
    if (child.type === 'import_declaration') {
      imports.push(child.text.replace(/^import\s+/, '').replace(/;\s*$/, '').trim());
    }
  }
  return imports;
}

function extractFields(bodyNode: SyntaxNode, source: string): ParsedJavaField[] {
  const fields: ParsedJavaField[] = [];

  for (const member of bodyNode.namedChildren) {
    if (member.type !== 'field_declaration') {
      continue;
    }
    const { visibility, modifiers, annotations } = extractModifiers(member);
    const typeNode = member.childForFieldName('type');
    const type = typeNode?.text ?? '';
    const range = toCodeRange(member);
    const code = source.slice(range.startIndex, range.endIndex);

    for (const child of member.namedChildren) {
      if (child.type !== 'variable_declarator') {
        continue;
      }
      const nameNode = child.childForFieldName('name');
      if (!nameNode) {
        continue;
      }
      fields.push({
        name: nameNode.text,
        type,
        visibility,
        modifiers,
        annotations,
        code,
        range,
      });
    }
  }

  return fields;
}

function extractMethods(bodyNode: SyntaxNode, source: string): ParsedJavaMethod[] {
  const methods: ParsedJavaMethod[] = [];

  for (const member of bodyNode.namedChildren) {
    if (member.type !== 'method_declaration' && member.type !== 'constructor_declaration') {
      continue;
    }
    const isConstructor = member.type === 'constructor_declaration';
    const nameNode = member.childForFieldName('name');
    if (!nameNode) {
      continue;
    }
    const { visibility, modifiers, annotations } = extractModifiers(member);
    const returnTypeNode = isConstructor ? null : member.childForFieldName('type');
    const paramsNode = member.childForFieldName('parameters');
    const name = nameNode.text;
    const returnType = returnTypeNode?.text;
    const parameters = paramsNode?.text ?? '()';
    const signature = returnType ? `${returnType} ${name}${parameters}` : `${name}${parameters}`;
    const range = toCodeRange(member);
    const code = source.slice(range.startIndex, range.endIndex);

    const parsed: ParsedJavaMethod = {
      name,
      kind: isConstructor ? 'constructor' : 'method',
      signature,
      parameters,
      visibility,
      modifiers,
      annotations,
      code,
      range,
    };
    if (returnType !== undefined) {
      parsed.returnType = returnType;
    }
    methods.push(parsed);
  }

  return methods;
}

function extractTypeDeclaration(
  node: SyntaxNode,
  source: string,
  filePath: string,
  fileHash: string,
  packageName: string | undefined,
): ParsedJavaType | undefined {
  if (node.type !== 'class_declaration' && node.type !== 'interface_declaration') {
    return undefined;
  }

  const nameNode = node.childForFieldName('name');
  if (!nameNode) {
    return undefined;
  }

  const isInterface = node.type === 'interface_declaration';
  const extendsList = isInterface
    ? extractTypeList(node.namedChildren.find((child) => child.type === 'extends_interfaces') ?? null)
    : extractTypeList(node.childForFieldName('superclass'));
  const implementsList = isInterface
    ? []
    : extractTypeList(node.childForFieldName('interfaces'));

  const bodyNode = node.childForFieldName('body');
  const fields = bodyNode ? extractFields(bodyNode, source) : [];
  const methods = bodyNode ? extractMethods(bodyNode, source) : [];

  const parsed: ParsedJavaType = {
    name: nameNode.text,
    kind: isInterface ? 'interface' : 'class',
    filePath,
    fileHash,
    range: toCodeRange(node),
    extends: extendsList,
    implements: implementsList,
    fields,
    methods,
  };
  if (packageName !== undefined) {
    parsed.packageName = packageName;
  }
  return parsed;
}

function collectSyntaxDiagnostics(root: SyntaxNode, filePath: string): ParseDiagnostic[] {
  const diagnostics: ParseDiagnostic[] = [];
  if (!root.hasError) {
    return diagnostics;
  }

  const stack: SyntaxNode[] = [root];
  while (stack.length > 0 && diagnostics.length < MAX_DIAGNOSTICS_PER_FILE) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    if (current.type === 'ERROR') {
      diagnostics.push({
        filePath,
        severity: 'error',
        message: `Syntax error near "${current.text.slice(0, 40).replace(/\s+/g, ' ').trim()}"`,
        range: toCodeRange(current),
      });
      continue;
    }
    if (current.isMissing) {
      diagnostics.push({
        filePath,
        severity: 'error',
        message: `Missing expected syntax token: ${current.type}`,
        range: toCodeRange(current),
      });
      continue;
    }
    if (!current.hasError) {
      continue;
    }
    for (let i = current.children.length - 1; i >= 0; i -= 1) {
      const child = current.children[i];
      if (child) {
        stack.push(child);
      }
    }
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      filePath,
      severity: 'error',
      message: 'Syntax error detected in Java source file',
      range: toCodeRange(root),
    });
  }

  return diagnostics;
}

/**
 * Initializes (once) and returns a `web-tree-sitter` parser configured with
 * the prebuilt `tree-sitter-java.wasm` grammar from `tree-sitter-wasms`.
 */
export async function initJavaParser(): Promise<Parser> {
  if (!parserInitPromise) {
    parserInitPromise = (async () => {
      await Parser.init();
      const wasmPath = require.resolve('tree-sitter-wasms/out/tree-sitter-java.wasm');
      const javaLanguage = await Parser.Language.load(wasmPath);
      const parser = new Parser();
      parser.setLanguage(javaLanguage);
      return parser;
    })();
  }
  return parserInitPromise;
}

/**
 * Pass 1: Parses raw Java source text into AST symbol records with UTF-16
 * `startIndex`/`endIndex` offsets, 1-based line numbers, and non-fatal syntax
 * error diagnostics.
 */
export async function parseJavaSource(
  source: string,
  filePath: string,
): Promise<ParsedJavaFile> {
  const parser = await initJavaParser();
  const fileHash = computeFileHash(source);
  const tree = parser.parse(source);

  try {
    const root = tree.rootNode;
    const packageName = extractPackageName(root);
    const imports = extractImports(root);
    const types: ParsedJavaType[] = [];

    for (const child of root.namedChildren) {
      const parsedType = extractTypeDeclaration(child, source, filePath, fileHash, packageName);
      if (parsedType) {
        types.push(parsedType);
      }
    }

    const diagnostics = collectSyntaxDiagnostics(root, filePath);

    const parsedFile: ParsedJavaFile = {
      filePath,
      fileHash,
      imports,
      types,
      diagnostics,
      hasSyntaxError: root.hasError,
    };
    if (packageName !== undefined) {
      parsedFile.packageName = packageName;
    }
    return parsedFile;
  } finally {
    tree.delete();
  }
}

/**
 * Pass 1: Reads a `.java` file from disk and parses it.
 */
export async function parseJavaFile(filePath: string): Promise<ParsedJavaFile> {
  const source = await readFile(filePath, 'utf8');
  return parseJavaSource(source, filePath);
}

async function listJavaFiles(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = await listJavaFiles(fullPath);
      results.push(...nested);
    } else if (entry.isFile() && entry.name.endsWith('.java')) {
      results.push(fullPath);
    }
  }

  return results.sort();
}

/**
 * Pass 1: Recursively scans `dirPath` for `.java` files and parses each into
 * raw AST symbol records. Individual read failures are recorded as diagnostics
 * without aborting the scan.
 */
export async function parseJavaDirectory(dirPath: string): Promise<ParsedJavaFile[]> {
  const files = await listJavaFiles(dirPath);
  const parsedFiles: ParsedJavaFile[] = [];

  for (const filePath of files) {
    try {
      const source = await readFile(filePath, 'utf8');
      parsedFiles.push(await parseJavaSource(source, filePath));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      parsedFiles.push({
        filePath,
        fileHash: '',
        imports: [],
        types: [],
        diagnostics: [
          {
            filePath,
            severity: 'error',
            message: `Failed to read Java file: ${message}`,
          },
        ],
        hasSyntaxError: false,
      });
    }
  }

  return parsedFiles;
}

/**
 * Converts Pass 1 `ParsedJavaFile[]` output into raw `ERGraphData` where every
 * method sits inside an `own` compartment and `edges` is intentionally empty
 * (Pass 2 interface-compartment grouping and cross-file edge wiring happen in Phase 3).
 */
export function toRawERGraphData(parsedFiles: ParsedJavaFile[]): ERGraphData {
  const nodes: ERNode[] = [];
  const diagnostics: ParseDiagnostic[] = [];

  for (const file of parsedFiles) {
    diagnostics.push(...file.diagnostics);

    for (const type of file.types) {
      const nodeId = type.packageName ? `${type.packageName}.${type.name}` : type.name;

      const fields: ERField[] = type.fields.map((field) => ({
        id: `${nodeId}#field:${field.name}`,
        name: field.name,
        type: field.type,
        visibility: field.visibility,
        code: field.code,
        range: field.range,
      }));

      const methods: ERMethod[] = type.methods.map((method) => ({
        id: `${nodeId}#method:${method.name}${method.parameters}`,
        name: method.name,
        signature: method.signature,
        code: method.code,
        range: method.range,
      }));

      const compartments: ERCompartment[] =
        methods.length > 0
          ? [
              {
                id: `${nodeId}#compartment:own`,
                label: 'Own Methods',
                kind: 'own',
                methods,
              },
            ]
          : [];

      const node: ERNode = {
        id: nodeId,
        name: type.name,
        kind: type.kind,
        filePath: type.filePath,
        range: type.range,
        implements: [...type.implements],
        fields,
        compartments,
        fileHash: type.fileHash,
      };
      if (type.extends[0] !== undefined) {
        node.extends = type.extends[0];
      }

      nodes.push(node);
    }
  }

  const graph: ERGraphData = { nodes, edges: [] };
  if (diagnostics.length > 0) {
    graph.diagnostics = diagnostics;
  }
  return graph;
}

/**
 * Convenience helper for Pass 1: scans `dirPath` recursively and returns raw
 * `ERGraphData` (methods in `own` compartment, `edges: []`).
 */
export async function parseJavaDirectoryToRawGraph(dirPath: string): Promise<ERGraphData> {
  const parsedFiles = await parseJavaDirectory(dirPath);
  return toRawERGraphData(parsedFiles);
}
