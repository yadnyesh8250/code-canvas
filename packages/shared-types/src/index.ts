/**
 * Source span inside a UTF-16 JavaScript string.
 *
 * Units & invariants:
 * - `startIndex` / `endIndex` are 0-based **UTF-16 code unit offsets**
 *   (`startIndex` inclusive, `endIndex` exclusive), matching
 *   `String.prototype.slice()` and `web-tree-sitter` JS bindings.
 * - `startLine` / `endLine` are **1-based** inclusive line numbers, matching
 *   editor and VS Code display conventions.
 * - For every parsed item (`ERNode`, `ERField`, `ERMethod`), the invariant
 *   `source.slice(range.startIndex, range.endIndex) === code` must hold.
 */
export interface CodeRange {
  /** 0-based inclusive UTF-16 code unit offset from the start of the file. */
  startIndex: number;
  /** 0-based exclusive UTF-16 code unit offset from the start of the file. */
  endIndex: number;
  /** 1-based inclusive starting line number. */
  startLine: number;
  /** 1-based inclusive ending line number. */
  endLine: number;
}

/**
 * Class or interface field declaration.
 * `range` and `code` include leading annotations and attached modifiers
 * through the terminating semicolon, excluding unrelated blank lines above
 * and detached preceding comments/Javadoc.
 */
export interface ERField {
  id: string;
  name: string;
  type: string;
  visibility: string;
  /** Exact source text equal to `source.slice(range.startIndex, range.endIndex)`. */
  code: string;
  range: CodeRange;
}

/**
 * Class/interface method or constructor declaration.
 * `range` and `code` **include** leading annotations (e.g. `@Override`) and
 * attached modifiers, excluding unrelated blank lines above and detached
 * preceding Javadoc/comments.
 */
export interface ERMethod {
  id: string;
  name: string;
  signature: string;
  /** Exact source text equal to `source.slice(range.startIndex, range.endIndex)`. */
  code: string;
  range: CodeRange;
  implementedFrom?: string;
}

export interface ERCompartment {
  id: string;
  label: string;
  kind: 'interface' | 'own';
  interfaceName?: string;
  methods: ERMethod[];
}

/**
 * Class or interface ER card node.
 * `range` spans from leading annotations/attached modifiers through the
 * closing brace, excluding unrelated blank lines above and detached comments.
 */
export interface ERNode {
  id: string;
  name: string;
  kind: 'class' | 'interface';
  filePath: string;
  range: CodeRange;
  implements: string[];
  extends?: string;
  fields: ERField[];
  compartments: ERCompartment[];
  /** Optional SHA-256 hex digest of the source file content at parse time. */
  fileHash?: string;
}

export interface EREdge {
  id: string;
  sourceNodeId: string;
  sourceHandle?: string;
  targetNodeId: string;
  kind: 'implements' | 'extends' | 'field_dependency';
  label?: string;
}

export interface ParseDiagnostic {
  filePath: string;
  severity: 'error' | 'warning';
  message: string;
  range?: CodeRange;
}

export interface ERGraphData {
  rootClass?: string;
  nodes: ERNode[];
  edges: EREdge[];
  diagnostics?: ParseDiagnostic[];
}

/**
 * Host-agnostic bridge contract separating `@er-canvas/canvas-ui` from
 * shell-specific transports (CLI Express/WebSocket vs VS Code Webview).
 */
export interface CanvasBridge {
  /** Fetches the initial graph snapshot to avoid startup push-before-subscribe races. */
  getInitialGraph(): Promise<ERGraphData>;
  /** Subscribes to graph updates and returns an unsubscribe cleanup function. */
  onGraphUpdate(cb: (g: ERGraphData) => void): () => void;
  /**
   * Applies a range edit using UTF-16 `CodeRange` offsets.
   * Rejects/aborts without modifying the file if the slice at `range` no longer
   * matches `expectedCode` (or if provided `fileHash` does not match current file).
   */
  saveNodeEdit(
    filePath: string,
    range: CodeRange,
    newCode: string,
    expectedCode: string,
    fileHash?: string,
  ): Promise<void>;
  /** Optional error channel for parse diagnostics, conflicts, or transport errors. */
  onError?(cb: (err: string) => void): () => void;
  /** Opens `filePath` in the host editor at 1-based `line` (matching `CodeRange.startLine`). */
  openFileInEditor?(filePath: string, line: number): void;
}
