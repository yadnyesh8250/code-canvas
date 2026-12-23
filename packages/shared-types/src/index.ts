export interface CodeRange {
  startIndex: number;
  endIndex: number;
  startLine: number;
  endLine: number;
}

export interface ERField {
  id: string;
  name: string;
  type: string;
  visibility: string;
  code: string;
  range: CodeRange;
}

export interface ERMethod {
  id: string;
  name: string;
  signature: string;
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
}

export interface EREdge {
  id: string;
  sourceNodeId: string;
  sourceHandle?: string;
  targetNodeId: string;
  kind: 'implements' | 'extends' | 'field_dependency';
  label?: string;
}

export interface ERGraphData {
  rootClass?: string;
  nodes: ERNode[];
  edges: EREdge[];
}

export interface CanvasBridge {
  onGraphUpdate(cb: (g: ERGraphData) => void): void;
  saveNodeEdit(filePath: string, range: CodeRange, newCode: string): Promise<void>;
  openFileInEditor?(filePath: string, line: number): void;
}
