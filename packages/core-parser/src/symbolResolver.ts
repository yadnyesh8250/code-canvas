import type {
  ERCompartment,
  EREdge,
  ERField,
  ERGraphData,
  ERMethod,
  ERNode,
  ParseDiagnostic,
} from '@er-canvas/shared-types';
import { parseJavaDirectory } from './javaParser.js';
import type { ParsedJavaFile, ParsedJavaMethod, ParsedJavaType } from './types.js';

export interface ResolveGraphOptions {
  /** Optional root class FQN or simple name recorded on `ERGraphData.rootClass`. */
  rootClass?: string;
}

interface IndexedType {
  file: ParsedJavaFile;
  type: ParsedJavaType;
  nodeId: string;
}

function toNodeId(type: ParsedJavaType): string {
  return type.packageName ? `${type.packageName}.${type.name}` : type.name;
}

function stripTypeDecorators(rawType: string): string {
  const genericStart = rawType.indexOf('<');
  const withoutGenerics = genericStart === -1 ? rawType : rawType.slice(0, genericStart);
  return withoutGenerics.replace(/\[\]/g, '').replace(/\.\.\./g, '').trim();
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '<') {
      depth += 1;
    } else if (ch === '>') {
      depth = Math.max(0, depth - 1);
    } else if (ch === ',' && depth === 0) {
      const part = input.slice(start, i).trim();
      if (part.length > 0) {
        parts.push(part);
      }
      start = i + 1;
    }
  }

  const tail = input.slice(start).trim();
  if (tail.length > 0) {
    parts.push(tail);
  }
  return parts;
}

/**
 * Extracts base type names referenced by a Java type expression, including
 * nested generic arguments (e.g. `Map<String, List<PaymentGateway>>` yields
 * `['Map', 'String', 'List', 'PaymentGateway']`).
 */
function extractReferencedTypeNames(rawType: string): string[] {
  const trimmed = rawType.trim();
  if (trimmed.length === 0) {
    return [];
  }

  const names: string[] = [];
  const openIdx = trimmed.indexOf('<');
  const closeIdx = trimmed.lastIndexOf('>');

  if (openIdx === -1 || closeIdx <= openIdx) {
    const base = stripTypeDecorators(trimmed);
    if (base.length > 0) {
      names.push(base);
    }
    return names;
  }

  const outer = stripTypeDecorators(trimmed.slice(0, openIdx));
  if (outer.length > 0) {
    names.push(outer);
  }

  const inner = trimmed.slice(openIdx + 1, closeIdx);
  for (const arg of splitTopLevelCommas(inner)) {
    const cleaned = arg.replace(/^\?\s+(?:extends|super)\s+/, '').trim();
    if (cleaned !== '?') {
      names.push(...extractReferencedTypeNames(cleaned));
    }
  }
  return names;
}

function extractParameterType(rawParam: string): string {
  // Remove leading annotations and modifiers (e.g. `@NonNull final String id`).
  const withoutAnnotations = rawParam.replace(/@[\w.]+(?:\([^)]*\))?\s*/g, '').trim();
  const withoutModifiers = withoutAnnotations.replace(/\bfinal\s+/g, '').trim();

  // Split parameter type from trailing variable name at top level (outside generics).
  let depth = 0;
  let lastSpace = -1;
  for (let i = 0; i < withoutModifiers.length; i += 1) {
    const ch = withoutModifiers[i];
    if (ch === '<') {
      depth += 1;
    } else if (ch === '>') {
      depth = Math.max(0, depth - 1);
    } else if (/\s/.test(ch ?? '') && depth === 0) {
      lastSpace = i;
    }
  }

  if (lastSpace === -1) {
    return withoutModifiers;
  }
  const typePart = withoutModifiers.slice(0, lastSpace).trim();
  const namePart = withoutModifiers.slice(lastSpace + 1).trim();
  // Preserve C-style array brackets attached to the parameter name (`String args[]`).
  const trailingBrackets = namePart.match(/(\[\])+$/);
  const normalizedType = trailingBrackets ? `${typePart}${trailingBrackets[0]}` : typePart;
  return normalizedType.replace(/\s+/g, '').replace(/\.\.\./g, '[]');
}

function methodMatchKey(method: ParsedJavaMethod): string {
  const inner = method.parameters.trim().replace(/^\(/, '').replace(/\)$/, '').trim();
  if (inner.length === 0) {
    return `${method.name}()`;
  }
  const paramTypes = splitTopLevelCommas(inner).map(extractParameterType);
  return `${method.name}(${paramTypes.join(',')})`;
}

function simpleNameOf(typeName: string): string {
  const base = stripTypeDecorators(typeName);
  const segments = base.split('.');
  return segments[segments.length - 1] ?? base;
}

function resolveType(
  rawName: string,
  source: IndexedType,
  byId: Map<string, IndexedType>,
  bySimpleName: Map<string, IndexedType[]>,
): IndexedType | undefined {
  const baseName = stripTypeDecorators(rawName);
  if (baseName.length === 0) {
    return undefined;
  }

  // 1. Exact FQN match.
  const exactMatch = byId.get(baseName);
  if (exactMatch) {
    return exactMatch;
  }

  const simple = simpleNameOf(baseName);

  // 2. Explicit import match (e.g. `import com.other.PaymentGateway`).
  for (const imp of source.file.imports) {
    if (imp.startsWith('static ') || imp.endsWith('.*')) {
      continue;
    }
    if (imp.endsWith(`.${simple}`)) {
      const imported = byId.get(imp);
      if (imported) {
        return imported;
      }
    }
  }

  // 3. Same-package match.
  if (source.type.packageName) {
    const samePkg = byId.get(`${source.type.packageName}.${simple}`);
    if (samePkg) {
      return samePkg;
    }
  }

  // 4. Wildcard import match (e.g. `import com.other.*`).
  for (const imp of source.file.imports) {
    if (imp.startsWith('static ') || !imp.endsWith('.*')) {
      continue;
    }
    const pkg = imp.slice(0, -2);
    const wildcardMatch = byId.get(`${pkg}.${simple}`);
    if (wildcardMatch) {
      return wildcardMatch;
    }
  }

  // 5. Unique simple-name fallback across all parsed files.
  const candidates = bySimpleName.get(simple);
  if (candidates && candidates.length === 1) {
    return candidates[0];
  }

  return undefined;
}

function collectInterfaceMethodKeys(
  iface: IndexedType,
  byId: Map<string, IndexedType>,
  bySimpleName: Map<string, IndexedType[]>,
  visited = new Set<string>(),
): Set<string> {
  const keys = new Set<string>();
  if (visited.has(iface.nodeId)) {
    return keys;
  }
  visited.add(iface.nodeId);

  for (const method of iface.type.methods) {
    if (method.kind === 'method') {
      keys.add(methodMatchKey(method));
    }
  }

  // Include methods inherited via `interface Sub extends Super`.
  for (const superName of iface.type.extends) {
    const superIface = resolveType(superName, iface, byId, bySimpleName);
    if (superIface && superIface.type.kind === 'interface') {
      for (const key of collectInterfaceMethodKeys(superIface, byId, bySimpleName, visited)) {
        keys.add(key);
      }
    }
  }

  return keys;
}

function toERMethod(nodeId: string, method: ParsedJavaMethod, implementedFrom?: string): ERMethod {
  const erMethod: ERMethod = {
    id: `${nodeId}#method:${method.name}${method.parameters}`,
    name: method.name,
    signature: method.signature,
    code: method.code,
    range: method.range,
  };
  if (implementedFrom !== undefined) {
    erMethod.implementedFrom = implementedFrom;
  }
  return erMethod;
}

function buildNodeAndEdges(
  entry: IndexedType,
  byId: Map<string, IndexedType>,
  bySimpleName: Map<string, IndexedType[]>,
  addEdge: (edge: EREdge) => void,
): ERNode {
  const { type, nodeId } = entry;

  const fields: ERField[] = type.fields.map((field) => ({
    id: `${nodeId}#field:${field.name}`,
    name: field.name,
    type: field.type,
    visibility: field.visibility,
    code: field.code,
    range: field.range,
  }));

  // Resolve implemented interfaces (preserving declaration order) and collect their method keys.
  const interfaceBuckets: Array<{
    interfaceName: string;
    targetNodeId?: string;
    methodKeys: Set<string>;
    methods: ERMethod[];
  }> = [];

  for (const rawIfaceName of type.implements) {
    const resolved = resolveType(rawIfaceName, entry, byId, bySimpleName);
    const interfaceName = resolved ? resolved.type.name : simpleNameOf(rawIfaceName);
    const methodKeys =
      resolved && resolved.type.kind === 'interface'
        ? collectInterfaceMethodKeys(resolved, byId, bySimpleName)
        : new Set<string>();

    const bucket: (typeof interfaceBuckets)[number] = {
      interfaceName,
      methodKeys,
      methods: [],
    };
    if (resolved) {
      bucket.targetNodeId = resolved.nodeId;
    }
    interfaceBuckets.push(bucket);
  }

  // Group class/interface methods into matching interface compartments or `Own Methods`.
  const ownMethods: ERMethod[] = [];
  for (const method of type.methods) {
    if (method.kind === 'method' && interfaceBuckets.length > 0) {
      const key = methodMatchKey(method);
      const matchedBucket = interfaceBuckets.find((bucket) => bucket.methodKeys.has(key));
      if (matchedBucket) {
        matchedBucket.methods.push(toERMethod(nodeId, method, matchedBucket.interfaceName));
        continue;
      }
    }
    ownMethods.push(toERMethod(nodeId, method));
  }

  const compartments: ERCompartment[] = [];
  const compartmentIdByTarget = new Map<string, string>();

  for (const bucket of interfaceBuckets) {
    if (bucket.methods.length === 0) {
      continue;
    }
    const handleSuffix = bucket.targetNodeId ?? bucket.interfaceName;
    const compartmentId = `${nodeId}#compartment:interface:${handleSuffix}`;
    compartments.push({
      id: compartmentId,
      label: `implements ${bucket.interfaceName}`,
      kind: 'interface',
      interfaceName: bucket.interfaceName,
      methods: bucket.methods,
    });
    if (bucket.targetNodeId) {
      compartmentIdByTarget.set(bucket.targetNodeId, compartmentId);
    }
  }

  if (ownMethods.length > 0) {
    compartments.push({
      id: `${nodeId}#compartment:own`,
      label: 'Own Methods',
      kind: 'own',
      methods: ownMethods,
    });
  }

  // Wire `extends` edges for every entry in `type.extends` (handles multi-interface extends).
  for (const superName of type.extends) {
    const resolvedSuper = resolveType(superName, entry, byId, bySimpleName);
    if (!resolvedSuper || resolvedSuper.nodeId === nodeId) {
      continue;
    }
    addEdge({
      id: `${nodeId}-extends-${resolvedSuper.nodeId}`,
      sourceNodeId: nodeId,
      targetNodeId: resolvedSuper.nodeId,
      kind: 'extends',
      label: 'extends',
    });
  }

  // Wire `implements` edges from each interface compartment handle (when present) to the target interface card.
  for (const bucket of interfaceBuckets) {
    if (!bucket.targetNodeId || bucket.targetNodeId === nodeId) {
      continue;
    }
    const edge: EREdge = {
      id: `${nodeId}-implements-${bucket.targetNodeId}`,
      sourceNodeId: nodeId,
      targetNodeId: bucket.targetNodeId,
      kind: 'implements',
      label: 'implements',
    };
    const sourceHandle = compartmentIdByTarget.get(bucket.targetNodeId);
    if (sourceHandle !== undefined) {
      edge.sourceHandle = sourceHandle;
    }
    addEdge(edge);
  }

  // Wire `field_dependency` edges from each field handle to resolved target type cards.
  for (const field of type.fields) {
    const fieldId = `${nodeId}#field:${field.name}`;
    const referencedNames = new Set(extractReferencedTypeNames(field.type));
    for (const refName of referencedNames) {
      const resolvedFieldType = resolveType(refName, entry, byId, bySimpleName);
      if (!resolvedFieldType) {
        continue;
      }
      addEdge({
        id: `${fieldId}-field_dependency-${resolvedFieldType.nodeId}`,
        sourceNodeId: nodeId,
        sourceHandle: fieldId,
        targetNodeId: resolvedFieldType.nodeId,
        kind: 'field_dependency',
        label: field.name,
      });
    }
  }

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
  return node;
}

/**
 * Pass 2: Resolves cross-file `implements`, `extends`, and field-type references
 * across Pass 1 `ParsedJavaFile[]` results, groups interface methods into
 * `ERCompartment` entries (`kind: 'interface'`), leaves constructors and
 * unmatched methods in `Own Methods` (`kind: 'own'`), and wires `EREdge`s.
 */
export function resolveGraph(
  parsedFiles: ParsedJavaFile[],
  options: ResolveGraphOptions = {},
): ERGraphData {
  const indexedTypes: IndexedType[] = [];
  const byId = new Map<string, IndexedType>();
  const bySimpleName = new Map<string, IndexedType[]>();
  const diagnostics: ParseDiagnostic[] = [];

  for (const file of parsedFiles) {
    diagnostics.push(...file.diagnostics);
    for (const type of file.types) {
      const nodeId = toNodeId(type);
      const entry: IndexedType = { file, type, nodeId };
      indexedTypes.push(entry);
      byId.set(nodeId, entry);
      const bucket = bySimpleName.get(type.name) ?? [];
      bucket.push(entry);
      bySimpleName.set(type.name, bucket);
    }
  }

  const edges: EREdge[] = [];
  const seenEdgeIds = new Set<string>();
  const addEdge = (edge: EREdge): void => {
    if (seenEdgeIds.has(edge.id)) {
      return;
    }
    seenEdgeIds.add(edge.id);
    edges.push(edge);
  };

  const nodes = indexedTypes.map((entry) => buildNodeAndEdges(entry, byId, bySimpleName, addEdge));

  const graph: ERGraphData = { nodes, edges };
  if (options.rootClass !== undefined) {
    const rootEntry =
      byId.get(options.rootClass) ??
      (() => {
        const matches = bySimpleName.get(options.rootClass);
        return matches && matches.length === 1 ? matches[0] : undefined;
      })();
    graph.rootClass = rootEntry ? rootEntry.nodeId : options.rootClass;
  }
  if (diagnostics.length > 0) {
    graph.diagnostics = diagnostics;
  }
  return graph;
}

/**
 * Convenience helper running Pass 1 + Pass 2 on a directory of `.java` files.
 */
export async function parseJavaDirectoryToGraph(
  dirPath: string,
  options?: ResolveGraphOptions,
): Promise<ERGraphData> {
  const parsedFiles = await parseJavaDirectory(dirPath);
  return resolveGraph(parsedFiles, options);
}
