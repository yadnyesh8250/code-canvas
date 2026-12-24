import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  filterNeighborhood,
  parseJavaDirectoryToGraph,
  parseJavaDirectoryToRawGraph,
  parseJavaSource,
  resolveGraph,
} from '../src/index.js';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(testDir, '../../../fixtures/java-ecommerce');

const tempDirs: string[] = [];

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('Phase 3: Symbol resolution, compartment grouping & 1-hop filter (Pass 2)', () => {
  it('resolves OrderProcessor interface compartments, own methods, edges, and handles on real fixtures', async () => {
    const graph = await parseJavaDirectoryToGraph(fixtureDir, { rootClass: 'OrderProcessor' });

    expect(graph.rootClass).toBe('com.ecommerce.OrderProcessor');
    expect(graph.diagnostics).toBeUndefined();
    expect(graph.nodes.map((n) => n.name).sort()).toEqual([
      'AuditLoggable',
      'BankClient',
      'ExpressOrderProcessor',
      'NotificationService',
      'OrderProcessor',
      'PaymentGateway',
      'PaymentHandler',
    ]);

    const orderProcessor = graph.nodes.find((n) => n.name === 'OrderProcessor')!;
    expect(orderProcessor.compartments.map((c) => ({ label: c.label, kind: c.kind, interfaceName: c.interfaceName }))).toEqual([
      { label: 'implements PaymentHandler', kind: 'interface', interfaceName: 'PaymentHandler' },
      { label: 'implements NotificationService', kind: 'interface', interfaceName: 'NotificationService' },
      { label: 'implements AuditLoggable', kind: 'interface', interfaceName: 'AuditLoggable' },
      { label: 'Own Methods', kind: 'own', interfaceName: undefined },
    ]);

    const paymentComp = orderProcessor.compartments[0]!;
    expect(paymentComp.methods.map((m) => ({ name: m.name, implementedFrom: m.implementedFrom }))).toEqual([
      { name: 'processPayment', implementedFrom: 'PaymentHandler' },
    ]);

    const notifyComp = orderProcessor.compartments[1]!;
    expect(notifyComp.methods.map((m) => ({ name: m.name, implementedFrom: m.implementedFrom }))).toEqual([
      { name: 'sendConfirmation', implementedFrom: 'NotificationService' },
    ]);

    const auditComp = orderProcessor.compartments[2]!;
    expect(auditComp.methods.map((m) => ({ name: m.name, implementedFrom: m.implementedFrom }))).toEqual([
      { name: 'logAudit', implementedFrom: 'AuditLoggable' },
    ]);

    const ownComp = orderProcessor.compartments[3]!;
    expect(ownComp.methods.map((m) => ({ name: m.name, implementedFrom: m.implementedFrom }))).toEqual([
      { name: 'OrderProcessor', implementedFrom: undefined },
      { name: 'validateOrder', implementedFrom: undefined },
    ]);

    // Verify every `implements` edge uses the exact compartment ID as `sourceHandle`.
    expect(graph.edges).toContainEqual({
      id: 'com.ecommerce.OrderProcessor-implements-com.ecommerce.PaymentHandler',
      sourceNodeId: 'com.ecommerce.OrderProcessor',
      sourceHandle: paymentComp.id,
      targetNodeId: 'com.ecommerce.PaymentHandler',
      kind: 'implements',
      label: 'implements',
    });
    expect(graph.edges).toContainEqual({
      id: 'com.ecommerce.OrderProcessor-implements-com.ecommerce.NotificationService',
      sourceNodeId: 'com.ecommerce.OrderProcessor',
      sourceHandle: notifyComp.id,
      targetNodeId: 'com.ecommerce.NotificationService',
      kind: 'implements',
      label: 'implements',
    });
    expect(graph.edges).toContainEqual({
      id: 'com.ecommerce.OrderProcessor-implements-com.ecommerce.AuditLoggable',
      sourceNodeId: 'com.ecommerce.OrderProcessor',
      sourceHandle: auditComp.id,
      targetNodeId: 'com.ecommerce.AuditLoggable',
      kind: 'implements',
      label: 'implements',
    });

    // Verify `field_dependency` and `extends` edges.
    expect(graph.edges).toContainEqual({
      id: 'com.ecommerce.OrderProcessor#field:paymentGateway-field_dependency-com.ecommerce.PaymentGateway',
      sourceNodeId: 'com.ecommerce.OrderProcessor',
      sourceHandle: 'com.ecommerce.OrderProcessor#field:paymentGateway',
      targetNodeId: 'com.ecommerce.PaymentGateway',
      kind: 'field_dependency',
      label: 'paymentGateway',
    });
    expect(graph.edges).toContainEqual({
      id: 'com.ecommerce.PaymentGateway#field:bankClient-field_dependency-com.ecommerce.BankClient',
      sourceNodeId: 'com.ecommerce.PaymentGateway',
      sourceHandle: 'com.ecommerce.PaymentGateway#field:bankClient',
      targetNodeId: 'com.ecommerce.BankClient',
      kind: 'field_dependency',
      label: 'bankClient',
    });
    expect(graph.edges).toContainEqual({
      id: 'com.ecommerce.ExpressOrderProcessor-extends-com.ecommerce.OrderProcessor',
      sourceNodeId: 'com.ecommerce.ExpressOrderProcessor',
      targetNodeId: 'com.ecommerce.OrderProcessor',
      kind: 'extends',
      label: 'extends',
    });

    // Verify every `sourceHandle` references an actual compartment or field on its source node.
    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
    for (const edge of graph.edges) {
      if (!edge.sourceHandle) {
        continue;
      }
      const source = nodeById.get(edge.sourceNodeId)!;
      const validHandles = new Set([
        ...source.fields.map((f) => f.id),
        ...source.compartments.map((c) => c.id),
      ]);
      expect(validHandles.has(edge.sourceHandle), `dangling handle ${edge.sourceHandle}`).toBe(true);
    }

    // Verify exact UTF-16 slice invariant is preserved across all resolved methods.
    for (const node of graph.nodes) {
      const source = await readFile(node.filePath, 'utf8');
      for (const comp of node.compartments) {
        for (const method of comp.methods) {
          expect(source.slice(method.range.startIndex, method.range.endIndex)).toBe(method.code);
        }
      }
    }
  });

  it('filters 1-hop neighborhood around OrderProcessor, excludes BankClient, and expands on demand', async () => {
    const graph = await parseJavaDirectoryToGraph(fixtureDir);

    // Default 1-hop outgoing focus on OrderProcessor.
    const oneHop = filterNeighborhood(graph, 'OrderProcessor');
    expect(oneHop.rootClass).toBe('com.ecommerce.OrderProcessor');
    expect(oneHop.nodes.map((n) => n.name).sort()).toEqual([
      'AuditLoggable',
      'NotificationService',
      'OrderProcessor',
      'PaymentGateway',
      'PaymentHandler',
    ]);
    expect(oneHop.nodes.some((n) => n.name === 'BankClient')).toBe(false);
    expect(oneHop.nodes.some((n) => n.name === 'ExpressOrderProcessor')).toBe(false);
    expect(oneHop.edges).toHaveLength(4);

    // Expanding PaymentGateway on demand pulls in BankClient (2nd hop) and its connecting edge.
    const expanded = filterNeighborhood(graph, 'OrderProcessor', {
      expandedNodeIds: ['PaymentGateway'],
    });
    expect(expanded.nodes.map((n) => n.name).sort()).toEqual([
      'AuditLoggable',
      'BankClient',
      'NotificationService',
      'OrderProcessor',
      'PaymentGateway',
      'PaymentHandler',
    ]);
    expect(
      expanded.edges.some(
        (e) =>
          e.sourceNodeId === 'com.ecommerce.PaymentGateway' &&
          e.targetNodeId === 'com.ecommerce.BankClient',
      ),
    ).toBe(true);

    // Depth 2 outgoing also pulls in BankClient while keeping incoming subclass excluded.
    const twoHop = filterNeighborhood(graph, 'OrderProcessor', { depth: 2 });
    expect(twoHop.nodes.some((n) => n.name === 'BankClient')).toBe(true);
    expect(twoHop.nodes.some((n) => n.name === 'ExpressOrderProcessor')).toBe(false);

    // Bidirectional 1-hop includes incoming subclass ExpressOrderProcessor, still excluding BankClient.
    const bidirectional = filterNeighborhood(graph, 'OrderProcessor', { direction: 'both' });
    expect(bidirectional.nodes.some((n) => n.name === 'ExpressOrderProcessor')).toBe(true);
    expect(bidirectional.nodes.some((n) => n.name === 'BankClient')).toBe(false);

    // 1-hop outgoing on ExpressOrderProcessor shows its parent OrderProcessor only.
    const expressHop = filterNeighborhood(graph, 'ExpressOrderProcessor');
    expect(expressHop.nodes.map((n) => n.name).sort()).toEqual([
      'ExpressOrderProcessor',
      'OrderProcessor',
    ]);
    expect(expressHop.edges).toEqual([
      {
        id: 'com.ecommerce.ExpressOrderProcessor-extends-com.ecommerce.OrderProcessor',
        sourceNodeId: 'com.ecommerce.ExpressOrderProcessor',
        targetNodeId: 'com.ecommerce.OrderProcessor',
        kind: 'extends',
        label: 'extends',
      },
    ]);

    // Unknown root returns empty graph cleanly.
    expect(filterNeighborhood(graph, 'DoesNotExist')).toEqual({
      rootClass: 'DoesNotExist',
      nodes: [],
      edges: [],
    });
  });

  it('resolves cross-package imports, generic fields, multi-interface extends, and param-name differences', async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'er-canvas-pass2-'));
    tempDirs.push(tempDir);

    await writeFile(
      path.join(tempDir, 'Helper.java'),
      'package com.other;\npublic class Helper {}\n',
      'utf8',
    );
    await writeFile(
      path.join(tempDir, 'Base.java'),
      'package com.contracts;\npublic interface Base { void ping(String originalName); }\n',
      'utf8',
    );
    await writeFile(
      path.join(tempDir, 'Marker.java'),
      'package com.contracts;\npublic interface Marker {}\n',
      'utf8',
    );
    await writeFile(
      path.join(tempDir, 'Sub.java'),
      [
        'package com.contracts;',
        'import java.util.Map;',
        'public interface Sub extends Base, Marker {',
        '    void pong(Map<String, Integer> scores);',
        '}',
      ].join('\n'),
      'utf8',
    );
    await writeFile(
      path.join(tempDir, 'Service.java'),
      [
        'package com.app;',
        'import com.contracts.Marker;',
        'import com.contracts.Sub;',
        'import com.other.Helper;',
        'import java.io.Serializable;',
        'import java.util.List;',
        'import java.util.Map;',
        'public class Service implements Sub, Marker, Serializable {',
        '    private List<Helper> helpers;',
        '    @Override',
        '    public void ping(String renamedArg) {}',
        '    @Override',
        '    public void pong(Map<String, Integer> s) {}',
        '    public void localHelper() {}',
        '}',
      ].join('\n'),
      'utf8',
    );

    const graph = await parseJavaDirectoryToGraph(tempDir);

    // MINOR-03: Both `extends` edges emitted for `Sub extends Base, Marker`.
    const subExtends = graph.edges
      .filter((e) => e.sourceNodeId === 'com.contracts.Sub' && e.kind === 'extends')
      .map((e) => e.targetNodeId)
      .sort();
    expect(subExtends).toEqual(['com.contracts.Base', 'com.contracts.Marker']);

    const service = graph.nodes.find((n) => n.id === 'com.app.Service')!;
    expect(service.compartments.map((c) => ({ label: c.label, kind: c.kind }))).toEqual([
      { label: 'implements Sub', kind: 'interface' },
      { label: 'Own Methods', kind: 'own' },
    ]);
    // Both inherited `ping` and direct `pong` match despite different parameter names.
    expect(service.compartments[0]?.methods.map((m) => [m.name, m.implementedFrom])).toEqual([
      ['ping', 'Sub'],
      ['pong', 'Sub'],
    ]);
    expect(service.compartments[1]?.methods.map((m) => m.name)).toEqual(['localHelper']);

    // Generic field `List<Helper>` wires directly to `com.other.Helper`.
    expect(graph.edges).toContainEqual({
      id: 'com.app.Service#field:helpers-field_dependency-com.other.Helper',
      sourceNodeId: 'com.app.Service',
      sourceHandle: 'com.app.Service#field:helpers',
      targetNodeId: 'com.other.Helper',
      kind: 'field_dependency',
      label: 'helpers',
    });

    // Empty marker interface `Marker` gets an `implements` edge with no dangling `sourceHandle`.
    const markerEdge = graph.edges.find(
      (e) => e.sourceNodeId === 'com.app.Service' && e.targetNodeId === 'com.contracts.Marker',
    );
    expect(markerEdge).toEqual({
      id: 'com.app.Service-implements-com.contracts.Marker',
      sourceNodeId: 'com.app.Service',
      targetNodeId: 'com.contracts.Marker',
      kind: 'implements',
      label: 'implements',
    });

    // Unresolved external interface `Serializable` emits no edge.
    expect(graph.edges.some((e) => e.targetNodeId.includes('Serializable'))).toBe(false);
  });

  it('QA: guarantees Pass 1 -> Pass 2 method parity, zero duplicate methods, and zero dangling node/handle refs', async () => {
    const rawGraph = await parseJavaDirectoryToRawGraph(fixtureDir);
    const fullGraph = await parseJavaDirectoryToGraph(fixtureDir);
    const oneHop = filterNeighborhood(fullGraph, 'OrderProcessor');

    const rawMethodById = new Map<string, { name: string; signature: string; code: string; range: unknown }>();
    for (const node of rawGraph.nodes) {
      for (const comp of node.compartments) {
        for (const method of comp.methods) {
          rawMethodById.set(method.id, {
            name: method.name,
            signature: method.signature,
            code: method.code,
            range: method.range,
          });
        }
      }
    }

    // Every node keeps identical method count, zero duplicates across compartments, and exact Pass 1 code/range.
    for (const node of fullGraph.nodes) {
      const seenMethodIds = new Set<string>();
      for (const comp of node.compartments) {
        for (const method of comp.methods) {
          expect(seenMethodIds.has(method.id), `duplicate method ${method.id} on ${node.id}`).toBe(
            false,
          );
          seenMethodIds.add(method.id);
          expect(rawMethodById.get(method.id), `missing Pass 1 parity for ${method.id}`).toEqual({
            name: method.name,
            signature: method.signature,
            code: method.code,
            range: method.range,
          });
        }
      }
      const rawNode = rawGraph.nodes.find((n) => n.id === node.id)!;
      const rawCount = rawNode.compartments.reduce((sum, c) => sum + c.methods.length, 0);
      expect(seenMethodIds.size).toBe(rawCount);
    }

    // No dangling node IDs or handles in either full graph or 1-hop filtered graph.
    for (const g of [fullGraph, oneHop]) {
      const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
      for (const edge of g.edges) {
        const source = nodeById.get(edge.sourceNodeId);
        expect(source, `dangling sourceNodeId ${edge.sourceNodeId}`).toBeDefined();
        expect(nodeById.has(edge.targetNodeId), `dangling targetNodeId ${edge.targetNodeId}`).toBe(
          true,
        );
        if (edge.sourceHandle) {
          const validHandles = new Set([
            ...source!.fields.map((f) => f.id),
            ...source!.compartments.map((c) => c.id),
          ]);
          expect(validHandles.has(edge.sourceHandle), `dangling sourceHandle ${edge.sourceHandle}`).toBe(
            true,
          );
        }
      }
    }

    // No spurious edges for primitives or JDK String fields.
    expect(fullGraph.edges.some((e) => ['provider', 'endpoint', 'priorityShipping'].includes(e.label ?? ''))).toBe(
      false,
    );
  });

  it('QA: terminates cleanly on cyclic graphs, duplicate implements, negative depth, and ambiguous roots', async () => {
    const cyc = await parseJavaSource(
      'package t; interface A extends B { void a(); } interface B extends A { void b(); } class X { Y y; } class Y { X x; }',
      '/t/Cyc.java',
    );
    const cycGraph = resolveGraph([cyc]);
    expect(cycGraph.edges).toHaveLength(4);
    expect(
      filterNeighborhood(cycGraph, 'X', { depth: 3, direction: 'both' }).nodes.map((n) => n.name).sort(),
    ).toEqual(['X', 'Y']);
    expect(filterNeighborhood(cycGraph, 'X', { depth: -1 }).nodes.map((n) => n.name)).toEqual(['X']);

    const dup = await parseJavaSource(
      'package t; interface Foo { void a(); } class Bar implements Foo, Foo { public void a() {} }',
      '/t/Dup.java',
    );
    const dupGraph = resolveGraph([dup]);
    const bar = dupGraph.nodes.find((n) => n.name === 'Bar')!;
    expect(bar.compartments.map((c) => c.id)).toEqual(['t.Bar#compartment:interface:t.Foo']);

    const h1 = await parseJavaSource('package com.a; public class Handler {}', '/a/Handler.java');
    const h2 = await parseJavaSource('package com.b; public class Handler {}', '/b/Handler.java');
    const ambiguous = resolveGraph([h1, h2]);
    expect(filterNeighborhood(ambiguous, 'Handler')).toEqual({
      rootClass: 'Handler',
      nodes: [],
      edges: [],
    });
  });
});
