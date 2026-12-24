import { describe, expect, it } from 'vitest';
import { isValidElement, type ReactNode } from 'react';
import { MOCK_ECOMMERCE_GRAPH } from '../src/mockData';
import { highlightJava } from '../src/utils/highlightJava';
import {
  computeStaticLayout,
  countHiddenOutgoingNeighbors,
  DEFAULT_NODE_SOURCE_HANDLE,
  filterClientNeighborhood,
  resolveRootNodeId,
} from '../src/utils/neighborhood';

function flattenReactText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(flattenReactText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return flattenReactText(node.props.children);
  }
  return '';
}

describe('Phase 4: canvas-ui client neighborhood & static layout', () => {
  it('defaults to OrderProcessor 1-hop neighborhood and expands PaymentGateway -> BankClient on demand', () => {
    const rootId = resolveRootNodeId(MOCK_ECOMMERCE_GRAPH, MOCK_ECOMMERCE_GRAPH.rootClass);
    expect(rootId).toBe('com.ecommerce.OrderProcessor');

    const oneHop = filterClientNeighborhood(MOCK_ECOMMERCE_GRAPH, rootId, new Set(), false);
    expect(oneHop.nodes.map((n) => n.name).sort()).toEqual([
      'AuditLoggable',
      'NotificationService',
      'OrderProcessor',
      'PaymentGateway',
      'PaymentHandler',
    ]);
    expect(oneHop.edges).toHaveLength(4);

    const visibleIds = new Set(oneHop.nodes.map((n) => n.id));
    expect(
      countHiddenOutgoingNeighbors(MOCK_ECOMMERCE_GRAPH, 'com.ecommerce.PaymentGateway', visibleIds),
    ).toBe(1);
    expect(
      countHiddenOutgoingNeighbors(MOCK_ECOMMERCE_GRAPH, 'com.ecommerce.OrderProcessor', visibleIds),
    ).toBe(0);

    const expanded = filterClientNeighborhood(
      MOCK_ECOMMERCE_GRAPH,
      rootId,
      new Set(['com.ecommerce.PaymentGateway']),
      false,
    );
    expect(expanded.nodes.some((n) => n.name === 'BankClient')).toBe(true);
    expect(expanded.edges).toHaveLength(5);

    const all = filterClientNeighborhood(MOCK_ECOMMERCE_GRAPH, rootId, new Set(), true);
    expect(all.nodes).toHaveLength(7);
    expect(all.edges).toHaveLength(6);
  });

  it('computes non-overlapping deterministic static positions for both 1-hop and full graphs', () => {
    const cardWidth = 336;
    const minCardHeight = 140;

    for (const showAll of [false, true]) {
      const graph = filterClientNeighborhood(
        MOCK_ECOMMERCE_GRAPH,
        'com.ecommerce.OrderProcessor',
        new Set(),
        showAll,
      );
      const positions = computeStaticLayout(graph.nodes, graph.edges, graph.rootClass);
      expect(positions.size).toBe(graph.nodes.length);

      const rects = graph.nodes.map((node) => {
        const pos = positions.get(node.id)!;
        return { id: node.id, x: pos.x, y: pos.y, w: cardWidth, h: minCardHeight };
      });

      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i]!;
          const b = rects[j]!;
          const overlaps =
            a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlaps, `cards ${a.id} and ${b.id} overlap`).toBe(false);
        }
      }
    }
  });

  it('QA: validates non-overlap using realistic collapsed card heights, handle parity, and focus edge cases', () => {
    const estimateHeight = (fieldCount: number, compCount: number) =>
      128 + fieldCount * 28 + compCount * 42;

    for (const showAll of [false, true]) {
      const graph = filterClientNeighborhood(
        MOCK_ECOMMERCE_GRAPH,
        'com.ecommerce.OrderProcessor',
        new Set(),
        showAll,
      );
      const positions = computeStaticLayout(graph.nodes, graph.edges, graph.rootClass);
      const rects = graph.nodes.map((node) => {
        const pos = positions.get(node.id)!;
        return {
          id: node.id,
          x: pos.x,
          y: pos.y,
          w: 336,
          h: estimateHeight(node.fields.length, node.compartments.length),
        };
      });

      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i]!;
          const b = rects[j]!;
          const overlaps =
            a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlaps, `estimated rects ${a.id} and ${b.id} overlap`).toBe(false);
        }
      }
    }

    // Every edge sourceHandle maps to a field ID, compartment ID, or DEFAULT_NODE_SOURCE_HANDLE.
    const nodeById = new Map(MOCK_ECOMMERCE_GRAPH.nodes.map((n) => [n.id, n]));
    for (const edge of MOCK_ECOMMERCE_GRAPH.edges) {
      const src = nodeById.get(edge.sourceNodeId);
      expect(src).toBeDefined();
      expect(nodeById.has(edge.targetNodeId)).toBe(true);
      const effectiveHandle = edge.sourceHandle ?? DEFAULT_NODE_SOURCE_HANDLE;
      const validHandles = new Set([
        DEFAULT_NODE_SOURCE_HANDLE,
        ...src!.fields.map((f) => f.id),
        ...src!.compartments.map((c) => c.id),
      ]);
      expect(validHandles.has(effectiveHandle), `invalid handle ${effectiveHandle}`).toBe(true);
    }

    // ExpressOrderProcessor 1-hop shows parent OrderProcessor only; diagnostics preserved.
    const expressHop = filterClientNeighborhood(
      {
        ...MOCK_ECOMMERCE_GRAPH,
        diagnostics: [{ filePath: 'Broken.java', severity: 'error', message: 'Syntax error' }],
      },
      'com.ecommerce.ExpressOrderProcessor',
      new Set(),
      false,
    );
    expect(expressHop.nodes.map((n) => n.name).sort()).toEqual([
      'ExpressOrderProcessor',
      'OrderProcessor',
    ]);
    expect(expressHop.edges).toHaveLength(1);
    expect(expressHop.diagnostics).toHaveLength(1);

    // Empty graph and unknown root handling.
    expect(resolveRootNodeId({ nodes: [], edges: [] }, 'Missing')).toBeUndefined();
    expect(resolveRootNodeId(MOCK_ECOMMERCE_GRAPH, 'DoesNotExist')).toBe(
      MOCK_ECOMMERCE_GRAPH.nodes[0]?.id,
    );
  });

  it('QA: highlightJava preserves exact source text losslessly without HTML injection', () => {
    const sample = [
      '/* comment € */',
      '@Override',
      'public String greet(String name) {',
      '    // line comment',
      '    return "<script>alert(1)</script>" + name + 42;',
      '}',
    ].join('\n');

    const tokens = highlightJava(sample);
    expect(flattenReactText(tokens)).toBe(sample);
    expect(tokens.some((t) => isValidElement(t))).toBe(true);
  });
});
