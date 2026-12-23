import type { CodeRange, ParseDiagnostic } from '@er-canvas/shared-types';

/**
 * Pass 1 raw AST representation of a Java field declaration.
 * `startIndex` / `endIndex` are 0-based UTF-16 code unit offsets and
 * `startLine` / `endLine` are 1-based line numbers.
 */
export interface ParsedJavaField {
  name: string;
  type: string;
  visibility: string;
  modifiers: string[];
  annotations: string[];
  code: string;
  range: CodeRange;
}

/**
 * Pass 1 raw AST representation of a Java method or constructor declaration.
 * `code` and `range` include leading annotations (e.g. `@Override`) and
 * attached modifiers, excluding unrelated blank lines and detached comments.
 */
export interface ParsedJavaMethod {
  name: string;
  kind: 'method' | 'constructor';
  signature: string;
  returnType?: string;
  parameters: string;
  visibility: string;
  modifiers: string[];
  annotations: string[];
  code: string;
  range: CodeRange;
}

/**
 * Pass 1 raw AST representation of a Java class or interface declaration.
 */
export interface ParsedJavaType {
  name: string;
  kind: 'class' | 'interface';
  packageName?: string;
  filePath: string;
  fileHash: string;
  range: CodeRange;
  /** All extended super-types (single class parent or one/more super-interfaces). */
  extends: string[];
  /** All implemented interface names on a class declaration. */
  implements: string[];
  fields: ParsedJavaField[];
  methods: ParsedJavaMethod[];
}

/**
 * Pass 1 output for a single `.java` source file.
 */
export interface ParsedJavaFile {
  filePath: string;
  fileHash: string;
  packageName?: string;
  imports: string[];
  types: ParsedJavaType[];
  diagnostics: ParseDiagnostic[];
  hasSyntaxError: boolean;
}
