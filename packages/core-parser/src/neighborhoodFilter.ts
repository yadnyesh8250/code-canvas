import type { EREdge, ERGraphData, ERNode } from '@er-canvas/shared-types';

export interface NeighborhoodFilterOptions {
  /** Maximum hop distance from the root (or each expanded seed node). Defaults to `1`. */
  depth?: number;
  /** Additional node IDs or unique simple names expanded outward on demand by `depth` hops. */
  expandedNodeIds?: Iterable<string>;
  /**
   * Edge traversal direction:
   * - `'outgoing'` (default): direct parent (`extends`), implemented interfaces (`implements`),
   *   and classes referenced in fields (`field_dependency`).
   * - `'both'`: also includes incoming dependents/subclasses referencing the focused node.
   */
  direction?: 'outgoing' | 'both';
}

function resolveNodeId(graph: ERGraphData, target: string): string | undefined {
  if (graph.nodes.some((node) => node.id === target)) {
    return target;
  }
  const byName = graph.nodes.filter((node) => node.name === target);
  if (byName.length === 1) {
    return byName[0]?.id;
  }
  return undefined;
}

function collectNeighbors(
  nodeId: string,
  edges: EREdge[],
  direction: 'outgoing' | 'both',
): string[] {
  const neighbors: string[] = [];
  for (const edge of edges) {
    if (edge.sourceNodeId === nodeId) {
      neighbors.push(edge.targetNodeId);
    } else if (direction === 'both' && edge.targetNodeId === nodeId) {
      neighbors.push(edge.sourceNodeId);
    }
  }
  return neighbors;
}

function expandFromSeeds(
  seeds: Iterable<string>,
  edges: EREdge[],
  maxDepth: number,
  direction: 'outgoing' | 'both',
  visibleIds: Set<string>,
): void {
  const visitedAtDepth = new Map<string, number>();
  const queue: Array<{ nodeId: string; depth: number }> = [];

  for (const seed of seeds) {
    visibleIds.add(seed);
    visitedAtDepth.set(seed, 0);
    queue.push({ nodeId: seed, depth: 0 });
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    if (!current || current.depth >= maxDepth) {
      continue;
    }
    const nextDepth = current.depth + 1;
    for (const neighbor of collectNeighbors(current.nodeId, edges, direction)) {
      visibleIds.add(neighbor);
      const prevDepth = visitedAtDepth.get(neighbor);
      if (prevDepth === undefined || nextDepth < prevDepth) {
        visitedAtDepth.set(neighbor, nextDepth);
        queue.push({ nodeId: neighbor, depth: nextDepth });
      }
    }
  }
}

/**
 * Filters a resolved `ERGraphData` down to the 1-hop neighborhood of `rootClass`
 * (or larger radius via `options.depth` / on-demand expansion via `options.expandedNodeIds`).
 *
 * Accepts either a fully qualified node ID (e.g. `com.ecommerce.OrderProcessor`)
 * or a unique simple class/interface name (e.g. `OrderProcessor`).
 */
export function filterNeighborhood(
  graph: ERGraphData,
  rootClass: string,
  options: NeighborhoodFilterOptions = {},
): ERGraphData {
  const rootId = resolveNodeId(graph, rootClass);
  if (!rootId) {
    const empty: ERGraphData = { rootClass, nodes: [], edges: [] };
    if (graph.diagnostics && graph.diagnostics.length > 0) {
      empty.diagnostics = graph.diagnostics;
    }
    return empty;
  }

  const maxDepth = Math.max(0, options.depth ?? 1);
  const direction = options.direction ?? 'outgoing';
  const visibleIds = new Set<string>();

  const seeds: string[] = [rootId];
  if (options.expandedNodeIds) {
    for (const expanded of options.expandedNodeIds) {
      const resolvedExpanded = resolveNodeId(graph, expanded);
      if (resolvedExpanded) {
        seeds.push(resolvedExpanded);
      }
    }
  }

  expandFromSeeds(seeds, graph.edges, maxDepth, direction, visibleIds);

  const nodes: ERNode[] = graph.nodes.filter((node) => visibleIds.has(node.id));
  const renderedNodeIds = new Set(nodes.map((node) => node.id));
  const edges: EREdge[] = graph.edges.filter(
    (edge) => renderedNodeIds.has(edge.sourceNodeId) && renderedNodeIds.has(edge.targetNodeId),
  );

  const filtered: ERGraphData = {
    rootClass: rootId,
    nodes,
    edges,
  };
  if (graph.diagnostics && graph.diagnostics.length > 0) {
    filtered.diagnostics = graph.diagnostics;
  }
  return filtered;
}
