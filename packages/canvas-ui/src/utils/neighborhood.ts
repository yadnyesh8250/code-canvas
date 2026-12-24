import type { EREdge, ERGraphData, ERNode } from '@er-canvas/shared-types';

export const DEFAULT_NODE_SOURCE_HANDLE = '__node_source__';

export interface NodePosition {
  x: number;
  y: number;
}

const COLUMN_SPACING_X = 436;
const CARD_GAP_Y = 64;
const ESTIMATED_BASE_HEIGHT = 128;
const ESTIMATED_FIELD_HEIGHT = 28;
const ESTIMATED_COMPARTMENT_HEADER_HEIGHT = 42;

/**
 * Resolves a root class identifier by exact node ID or unique simple name.
 */
export function resolveRootNodeId(graph: ERGraphData, target?: string): string | undefined {
  if (graph.nodes.length === 0) {
    return undefined;
  }
  if (!target) {
    return graph.nodes[0]?.id;
  }
  if (graph.nodes.some((node) => node.id === target)) {
    return target;
  }
  const bySimpleName = graph.nodes.filter((node) => node.name === target);
  if (bySimpleName.length === 1) {
    return bySimpleName[0]?.id;
  }
  return graph.nodes[0]?.id;
}

/**
 * Pure browser-side 1-hop neighborhood filter (keeps `canvas-ui` free of
 * Node/WASM `@er-canvas/core-parser` imports).
 */
export function filterClientNeighborhood(
  fullGraph: ERGraphData,
  rootId: string | undefined,
  expandedIds: ReadonlySet<string>,
  showAll: boolean,
): ERGraphData {
  if (showAll || !rootId) {
    return {
      ...fullGraph,
      rootClass: rootId ?? fullGraph.rootClass,
    };
  }

  const resolvedRoot = resolveRootNodeId(fullGraph, rootId);
  if (!resolvedRoot) {
    return { rootClass: rootId, nodes: [], edges: [] };
  }

  const seeds = new Set<string>([resolvedRoot]);
  for (const id of expandedIds) {
    seeds.add(id);
  }

  const visibleIds = new Set<string>(seeds);
  for (const edge of fullGraph.edges) {
    if (seeds.has(edge.sourceNodeId)) {
      visibleIds.add(edge.targetNodeId);
    }
  }

  const nodes = fullGraph.nodes.filter((node) => visibleIds.has(node.id));
  const renderedIds = new Set(nodes.map((node) => node.id));
  const edges = fullGraph.edges.filter(
    (edge) => renderedIds.has(edge.sourceNodeId) && renderedIds.has(edge.targetNodeId),
  );

  const filtered: ERGraphData = {
    rootClass: resolvedRoot,
    nodes,
    edges,
  };
  if (fullGraph.diagnostics && fullGraph.diagnostics.length > 0) {
    filtered.diagnostics = fullGraph.diagnostics;
  }
  return filtered;
}

/**
 * Counts direct outgoing neighbors of `nodeId` that are currently hidden.
 */
export function countHiddenOutgoingNeighbors(
  fullGraph: ERGraphData,
  nodeId: string,
  visibleNodeIds: ReadonlySet<string>,
): number {
  const hiddenTargets = new Set<string>();
  for (const edge of fullGraph.edges) {
    if (edge.sourceNodeId === nodeId && !visibleNodeIds.has(edge.targetNodeId)) {
      hiddenTargets.add(edge.targetNodeId);
    }
  }
  return hiddenTargets.size;
}

function estimateCollapsedHeight(node: ERNode): number {
  return (
    ESTIMATED_BASE_HEIGHT +
    node.fields.length * ESTIMATED_FIELD_HEIGHT +
    node.compartments.length * ESTIMATED_COMPARTMENT_HEADER_HEIGHT
  );
}

/**
 * Deterministic static column layout for Phase 4 so cards never overlap on
 * initial load or when expanding neighbors. (`elkjs` replaces this in Phase 5.)
 */
export function computeStaticLayout(
  nodes: ERNode[],
  edges: EREdge[],
  rootId: string | undefined,
): Map<string, NodePosition> {
  const positions = new Map<string, NodePosition>();
  if (nodes.length === 0) {
    return positions;
  }

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const focusId = rootId && nodeById.has(rootId) ? rootId : nodes[0]!.id;

  const colByNode = new Map<string, number>();
  colByNode.set(focusId, 0);

  // Incoming `extends` subclasses go to the left (-1) of the focus card.
  for (const edge of edges) {
    if (edge.targetNodeId === focusId && !colByNode.has(edge.sourceNodeId)) {
      colByNode.set(edge.sourceNodeId, -1);
    }
  }

  // BFS outward along outgoing edges to assign clean left-to-right layers.
  const queue: string[] = [focusId];
  let head = 0;
  while (head < queue.length) {
    const currentId = queue[head]!;
    head += 1;
    const currentCol = colByNode.get(currentId) ?? 0;

    for (const edge of edges) {
      if (edge.sourceNodeId === currentId && !colByNode.has(edge.targetNodeId)) {
        colByNode.set(edge.targetNodeId, currentCol + 1);
        queue.push(edge.targetNodeId);
      }
    }
  }

  // Place any disconnected nodes in a clean column to the right.
  let maxCol = 0;
  for (const col of colByNode.values()) {
    if (col > maxCol) {
      maxCol = col;
    }
  }
  for (const node of nodes) {
    if (!colByNode.has(node.id)) {
      colByNode.set(node.id, maxCol + 1);
    }
  }

  // Group nodes by column, placing interfaces above classes in each layer.
  const columns = new Map<number, ERNode[]>();
  for (const node of nodes) {
    const col = colByNode.get(node.id) ?? 0;
    const bucket = columns.get(col) ?? [];
    bucket.push(node);
    columns.set(col, bucket);
  }

  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
  const minCol = sortedCols[0] ?? 0;

  // Measure column heights so shorter columns center cleanly around the tallest column.
  const colHeights = new Map<number, number>();
  let maxColHeight = 0;
  for (const col of sortedCols) {
    const bucket = columns.get(col)!;
    bucket.sort((a, b) => {
      if (a.kind !== b.kind) {
        return a.kind === 'interface' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
    const totalHeight =
      bucket.reduce((sum, node) => sum + estimateCollapsedHeight(node), 0) +
      Math.max(0, bucket.length - 1) * CARD_GAP_Y;
    colHeights.set(col, totalHeight);
    if (totalHeight > maxColHeight) {
      maxColHeight = totalHeight;
    }
  }

  for (const col of sortedCols) {
    const bucket = columns.get(col)!;
    const totalHeight = colHeights.get(col) ?? 0;
    let cursorY = (maxColHeight - totalHeight) / 2;
    const x = (col - minCol) * COLUMN_SPACING_X;

    for (const node of bucket) {
      positions.set(node.id, { x, y: Math.round(cursorY) });
      cursorY += estimateCollapsedHeight(node) + CARD_GAP_Y;
    }
  }

  return positions;
}
