import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CodeRange } from '@er-canvas/shared-types';
import { afterAll, describe, expect, it } from 'vitest';
import {
  parseJavaDirectory,
  parseJavaDirectoryToRawGraph,
  parseJavaSource,
} from '../src/index.js';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(testDir, '../../../fixtures/java-ecommerce');

function oneBasedLineAtOffset(source: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset; i += 1) {
    if (source.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function assertExactCodeRange(source: string, code: string, range: CodeRange, label: string): void {
  expect(source.slice(range.startIndex, range.endIndex), `${label} slice mismatch`).toBe(code);
  expect(range.startLine, `${label} startLine mismatch`).toBe(
    oneBasedLineAtOffset(source, range.startIndex),
  );
  const lastCharOffset = range.endIndex > range.startIndex ? range.endIndex - 1 : range.startIndex;
  expect(range.endLine, `${label} endLine mismatch`).toBe(
    oneBasedLineAtOffset(source, lastCharOffset),
  );
}

const tempDirs: string[] = [];

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('Phase 2: @er-canvas/core-parser Pass 1 (javaParser)', () => {
  it('recursively parses all 7 real fixture files with exact UTF-16 slices and 1-based line numbers', async () => {
    const parsedFiles = await parseJavaDirectory(fixtureDir);

    const fileNames = parsedFiles.map((file) => path.basename(file.filePath)).sort();
    expect(fileNames).toEqual([
      'AuditLoggable.java',
      'BankClient.java',
      'ExpressOrderProcessor.java',
      'NotificationService.java',
      'OrderProcessor.java',
      'PaymentGateway.java',
      'PaymentHandler.java',
    ]);

    for (const file of parsedFiles) {
      const source = await readFile(file.filePath, 'utf8');
      const expectedHash = createHash('sha256').update(source, 'utf8').digest('hex');

      expect(file.hasSyntaxError, `unexpected syntax error in ${file.filePath}`).toBe(false);
      expect(file.diagnostics, `unexpected diagnostics in ${file.filePath}`).toEqual([]);
      expect(file.packageName).toBe('com.ecommerce');
      expect(file.fileHash).toBe(expectedHash);
      expect(file.types.length).toBeGreaterThanOrEqual(1);

      for (const type of file.types) {
        assertExactCodeRange(
          source,
          source.slice(type.range.startIndex, type.range.endIndex),
          type.range,
          `type ${type.name}`,
        );
        expect(source.slice(type.range.startIndex, type.range.endIndex)).toContain(type.name);

        for (const field of type.fields) {
          assertExactCodeRange(source, field.code, field.range, `field ${type.name}.${field.name}`);
        }
        for (const method of type.methods) {
          assertExactCodeRange(
            source,
            method.code,
            method.range,
            `method ${type.name}.${method.name}`,
          );
        }
      }
    }
  });

  it('extracts OrderProcessor implements, field, constructor, @Override methods, and own method', async () => {
    const orderProcessorPath = path.join(fixtureDir, 'OrderProcessor.java');
    const source = await readFile(orderProcessorPath, 'utf8');
    const parsed = await parseJavaSource(source, orderProcessorPath);

    const orderProcessor = parsed.types[0]!;
    expect(orderProcessor.name).toBe('OrderProcessor');
    expect(orderProcessor.kind).toBe('class');
    expect(orderProcessor.implements).toEqual([
      'PaymentHandler',
      'NotificationService',
      'AuditLoggable',
    ]);
    expect(orderProcessor.extends).toEqual([]);
    expect(orderProcessor.fields).toEqual([
      expect.objectContaining({
        name: 'paymentGateway',
        type: 'PaymentGateway',
        visibility: 'private',
        code: 'private PaymentGateway paymentGateway;',
      }),
    ]);

    const processPayment = orderProcessor.methods.find((m) => m.name === 'processPayment')!;
    expect(processPayment.annotations).toEqual(['@Override']);
    expect(processPayment.code.startsWith('@Override')).toBe(true);
    expect(processPayment.range.startLine).toBe(14);
    expect(processPayment.range.endLine).toBe(25);
    assertExactCodeRange(source, processPayment.code, processPayment.range, 'processPayment');

    const validateOrder = orderProcessor.methods.find((m) => m.name === 'validateOrder')!;
    expect(validateOrder.signature).toBe('boolean validateOrder()');
    expect(validateOrder.range.startLine).toBe(10);
  });

  it('extracts extends (ExpressOrderProcessor) and 2-hop field (PaymentGateway.bankClient)', async () => {
    const parsedFiles = await parseJavaDirectory(fixtureDir);
    const byName = new Map(parsedFiles.flatMap((file) => file.types.map((t) => [t.name, t])));

    const express = byName.get('ExpressOrderProcessor')!;
    expect(express.kind).toBe('class');
    expect(express.extends).toEqual(['OrderProcessor']);
    expect(express.fields[0]).toMatchObject({
      name: 'priorityShipping',
      type: 'boolean',
      visibility: 'private',
      modifiers: ['final'],
    });
    const expressSource = await readFile(express.filePath, 'utf8');
    const expressClassText = expressSource.slice(express.range.startIndex, express.range.endIndex);
    expect(expressClassText.startsWith('public class ExpressOrderProcessor')).toBe(true);
    expect(expressClassText).not.toContain('priority (€) fulfillment');
    const expressProcess = express.methods.find((m) => m.name === 'processPayment')!;
    expect(expressProcess.code.startsWith('@Override')).toBe(true);
    expect(expressProcess.code).not.toContain('Processes payment with priority handling.');

    const gateway = byName.get('PaymentGateway')!;
    expect(gateway.fields.map((f) => ({ name: f.name, type: f.type }))).toEqual([
      { name: 'provider', type: 'String' },
      { name: 'bankClient', type: 'BankClient' },
    ]);
    // Overloaded constructors present
    const ctors = gateway.methods.filter((m) => m.kind === 'constructor');
    expect(ctors).toHaveLength(2);

    const bankClient = byName.get('BankClient')!;
    expect(bankClient.kind).toBe('class');
    expect(bankClient.methods.some((m) => m.name === 'authorize')).toBe(true);
  });

  it('keeps Pass 1 ERGraphData raw with methods in own compartment and zero edges', async () => {
    const graph = await parseJavaDirectoryToRawGraph(fixtureDir);

    expect(graph.edges).toEqual([]);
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
    expect(orderProcessor.fileHash).toMatch(/^[a-f0-9]{64}$/);
    expect(orderProcessor.compartments).toHaveLength(1);
    expect(orderProcessor.compartments[0]?.kind).toBe('own');
    expect(orderProcessor.compartments[0]?.methods).toHaveLength(5);
    expect(orderProcessor.compartments[0]?.methods.every((m) => m.implementedFrom === undefined)).toBe(
      true,
    );

    const express = graph.nodes.find((n) => n.name === 'ExpressOrderProcessor')!;
    expect(express.extends).toBe('OrderProcessor');
  });

  it('maintains exact UTF-16 offsets and 1-based lines with multi-byte chars and emoji', async () => {
    const source = [
      'package com.unicode;',
      '/** Résumé — €100 🚀 支付 */',
      'public class UnicodeService {',
      '    private final String label = "café 🚀 支付";',
      '',
      '    /** Handles € charges 🚀 */',
      '    @Override',
      '    public String format(String name) {',
      '        return "€ " + name + " 🚀";',
      '    }',
      '}',
      '',
    ].join('\n');

    const parsed = await parseJavaSource(source, '/virtual/UnicodeService.java');
    expect(parsed.hasSyntaxError).toBe(false);

    const type = parsed.types[0]!;
    assertExactCodeRange(
      source,
      source.slice(type.range.startIndex, type.range.endIndex),
      type.range,
      'UnicodeService',
    );
    const field = type.fields[0]!;
    assertExactCodeRange(source, field.code, field.range, 'UnicodeService.label');

    const method = type.methods[0]!;
    assertExactCodeRange(source, method.code, method.range, 'UnicodeService.format');
    expect(method.code.startsWith('@Override')).toBe(true);
    expect(method.range.startLine).toBe(7);
    expect(method.range.endLine).toBe(10);
  });

  it('extracts multi-interface extends lists and handles malformed files without crashing', async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'er-canvas-pass1-'));
    tempDirs.push(tempDir);

    await writeFile(
      path.join(tempDir, 'Combined.java'),
      'package com.test;\npublic interface Combined extends Alpha, Beta {}\n',
      'utf8',
    );
    await writeFile(
      path.join(tempDir, 'Broken.java'),
      'package com.test;\npublic class Broken {\n    private int count = ;\n    public void ok() {}\n',
      'utf8',
    );

    const parsedFiles = await parseJavaDirectory(tempDir);
    const combinedFile = parsedFiles.find((f) => f.filePath.endsWith('Combined.java'))!;
    expect(combinedFile.types[0]?.extends).toEqual(['Alpha', 'Beta']);

    const brokenFile = parsedFiles.find((f) => f.filePath.endsWith('Broken.java'))!;
    expect(brokenFile.hasSyntaxError).toBe(true);
    expect(brokenFile.diagnostics.length).toBeGreaterThan(0);
    expect(brokenFile.diagnostics[0]?.severity).toBe('error');
    expect(brokenFile.diagnostics[0]?.range?.startLine).toBeGreaterThanOrEqual(1);
  });

  it('QA: verifies completeness of all 7 fixtures, PaymentGateway & OrderProcessor 1-based lines, and ERGraphData round-trip slices', async () => {
    const parsedFiles = await parseJavaDirectory(fixtureDir);
    const byName = new Map(parsedFiles.flatMap((file) => file.types.map((t) => [t.name, t])));

    // All 3 interfaces
    expect(byName.get('AuditLoggable')).toMatchObject({
      name: 'AuditLoggable',
      kind: 'interface',
      implements: [],
      extends: [],
      fields: [],
    });
    expect(byName.get('AuditLoggable')!.methods.map((m) => m.signature)).toEqual([
      'void logAudit(String action)',
    ]);

    expect(byName.get('NotificationService')).toMatchObject({
      name: 'NotificationService',
      kind: 'interface',
      implements: [],
      extends: [],
      fields: [],
    });
    expect(byName.get('NotificationService')!.methods.map((m) => m.signature)).toEqual([
      'void sendConfirmation(String user, String msg)',
    ]);

    expect(byName.get('PaymentHandler')).toMatchObject({
      name: 'PaymentHandler',
      kind: 'interface',
      implements: [],
      extends: [],
      fields: [],
    });
    expect(byName.get('PaymentHandler')!.methods.map((m) => m.signature)).toEqual([
      'boolean processPayment(String orderId)',
    ]);

    // OrderProcessor exact 1-based lines
    const op = byName.get('OrderProcessor')!;
    expect([op.range.startLine, op.range.endLine]).toEqual([3, 36]);
    expect(op.fields.map((f) => [f.name, f.range.startLine, f.range.endLine])).toEqual([
      ['paymentGateway', 4, 4],
    ]);
    expect(op.methods.map((m) => [m.name, m.kind, m.range.startLine, m.range.endLine])).toEqual([
      ['OrderProcessor', 'constructor', 6, 8],
      ['validateOrder', 'method', 10, 12],
      ['processPayment', 'method', 14, 25],
      ['sendConfirmation', 'method', 27, 30],
      ['logAudit', 'method', 32, 35],
    ]);

    // PaymentGateway exact 1-based lines + 2-hop field + overloaded ctors
    const pg = byName.get('PaymentGateway')!;
    expect([pg.range.startLine, pg.range.endLine]).toEqual([3, 24]);
    expect(pg.fields.map((f) => [f.name, f.type, f.range.startLine, f.range.endLine])).toEqual([
      ['provider', 'String', 4, 4],
      ['bankClient', 'BankClient', 5, 5],
    ]);
    expect(pg.methods.map((m) => [m.name, m.kind, m.range.startLine, m.range.endLine])).toEqual([
      ['PaymentGateway', 'constructor', 7, 9],
      ['PaymentGateway', 'constructor', 11, 14],
      ['charge', 'method', 16, 19],
      ['getProvider', 'method', 21, 23],
    ]);

    // ExpressOrderProcessor & BankClient completeness
    const express = byName.get('ExpressOrderProcessor')!;
    expect([express.range.startLine, express.range.endLine]).toEqual([6, 24]);
    expect(express.methods.map((m) => [m.name, m.kind, m.range.startLine, m.range.endLine])).toEqual([
      ['ExpressOrderProcessor', 'constructor', 9, 12],
      ['processPayment', 'method', 17, 23],
    ]);
    const bank = byName.get('BankClient')!;
    expect([bank.range.startLine, bank.range.endLine]).toEqual([3, 13]);
    expect(bank.fields.map((f) => [f.name, f.type])).toEqual([['endpoint', 'String']]);
    expect(bank.methods.map((m) => [m.name, m.kind])).toEqual([
      ['BankClient', 'constructor'],
      ['authorize', 'method'],
    ]);

    // Direct ERGraphData round-trip slicing across all 7 nodes/fields/methods from disk
    const graph = await parseJavaDirectoryToRawGraph(fixtureDir);
    expect(graph.nodes).toHaveLength(7);
    for (const node of graph.nodes) {
      const source = await readFile(node.filePath, 'utf8');
      assertExactCodeRange(
        source,
        source.slice(node.range.startIndex, node.range.endIndex),
        node.range,
        `ERNode ${node.id}`,
      );
      for (const field of node.fields) {
        assertExactCodeRange(source, field.code, field.range, `ERField ${field.id}`);
      }
      for (const compartment of node.compartments) {
        for (const method of compartment.methods) {
          assertExactCodeRange(source, method.code, method.range, `ERMethod ${method.id}`);
        }
      }
    }
  });

  it('QA: preserves UTF-16 slice accuracy and 1-based line numbers under CRLF line endings', async () => {
    const source = [
      'package com.crlf;',
      '/** € — 🚀 */',
      'public class CrlfService {',
      '    private final String icon = "🚀";',
      '',
      '    @Override',
      '    public String ping() {',
      '        return icon;',
      '    }',
      '}',
      '',
    ].join('\r\n');

    const parsed = await parseJavaSource(source, '/virtual/CrlfService.java');
    expect(parsed.hasSyntaxError).toBe(false);
    const type = parsed.types[0]!;
    assertExactCodeRange(
      source,
      source.slice(type.range.startIndex, type.range.endIndex),
      type.range,
      'CrlfService',
    );
    assertExactCodeRange(source, type.fields[0]!.code, type.fields[0]!.range, 'CrlfService.icon');
    assertExactCodeRange(source, type.methods[0]!.code, type.methods[0]!.range, 'CrlfService.ping');
    expect(type.methods[0]!.range.startLine).toBe(6);
    expect(type.methods[0]!.range.endLine).toBe(9);
  });
});
