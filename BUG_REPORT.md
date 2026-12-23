# BUG_REPORT — Phase 1 QA & Architecture Review (`er-code-canvas`)

**Date:** 2026-12-23
**Scope:** Phase 1 — Monorepo scaffold, `@er-canvas/shared-types`, and `fixtures/java-ecommerce/`
**Overall Verdict:** **PASS** (0 `CRITICAL`, 4 `MAJOR`, 10 `MINOR`)
**Safe to Move to Phase 2 (`core-parser`):** **Yes** — no `CRITICAL` blockers or anti-patterns exist; resolve `MAJOR-01` immediately at the start of Phase 2 (and ideally `MAJOR-02`/`MAJOR-03` before `canvas-ui`, `cli-runner`, and `vscode-extension` lock onto `CanvasBridge`).

---

## Verification & Anti-Pattern Audit

| Check | Result | Evidence |
| --- | --- | --- |
| `npx --yes pnpm@10 build` | PASS | Exited `0` — `@er-canvas/shared-types@0.1.0 build: tsc -p tsconfig.json` (ran outside sandbox; sandboxed attempt exited `139` with `ERROR: SecItemCopyMatching failed -50`) |
| `./node_modules/.bin/vitest --version` | PASS | Exited `0` — `vitest/3.2.7 darwin-arm64 node-v24.11.0` |
| `packages/shared-types/dist/` artifacts | PASS | `index.js`, `index.js.map`, `index.d.ts`, `index.d.ts.map` all emitted cleanly |
| Anti-pattern: Hardcoded mock nodes/edges | PASS | None — Phase 1 has no parser or UI code yet |
| Anti-pattern: Missing/fake `CodeRange` | PASS (shape) / **MAJOR-01** (units) | `CodeRange` (`startIndex`, `endIndex`, `startLine`, `endLine`) is present on `ERNode`, `ERField`, `ERMethod`, and `CanvasBridge.saveNodeEdit` |
| Anti-pattern: `any` or duplicated types | PASS | Zero `any`, zero type definitions outside `@er-canvas/shared-types` (`grep` returned no matches) |
| Anti-pattern: `vscode` / Node `fs` leakage | PASS | Zero `vscode` / `fs` imports in `packages/shared-types/src/` |
| Anti-pattern: `TODO` / stub code marked done | PASS | Zero `TODO`/`FIXME`/`STUB`/`placeholder` matches across `packages/shared-types/src/` and `fixtures/` |
| 5 Java fixtures (`fixtures/java-ecommerce/`) | PASS (syntax) / **MAJOR-04** (coverage) | Valid Java 11+ syntax, balanced braces, matching `@Override` signatures, realistic e-commerce domain (manual static review; `javac` not installed) |
| Scope & `REQUIREMENTS.md` | PASS | No Phase 2+ packages scaffolded; Phase 1 criteria verified `[x]`, Phases 2–10 remain `[ ]` |

---

## `CRITICAL` Bugs

None. No anti-patterns, dummy placeholders, missing core range types, loose `any` types, or host-API leaks were found.

---

## `MAJOR` Gaps & Architectural Risks

- **MAJOR-01 — `CodeRange` offset encoding, line base, and annotation boundaries are unspecified (`packages/shared-types/src/index.ts:1-6`, `:22`, `:39`)**
  - **Risk (silent file corruption):** Node `Buffer` slicing uses **UTF-8 byte offsets**, while JS `String.prototype.slice` and VS Code `document.positionAt(offset)` use **UTF-16 code units**. Any non-ASCII character (comments, string literals, Javadoc) will shift offsets and corrupt real `.java` files on save if `core-parser`, `cli-runner`, and `vscode-extension` disagree.
  - **Line-base ambiguity:** Tree-sitter `row` and VS Code `Range` lines are **0-based**, while `CanvasBridge.openFileInEditor(filePath, line)` is commonly **1-based**.
  - **Annotation/Javadoc slice boundary:** For `OrderProcessor.java:14-25`, it is not specified whether `ERMethod.range` and `ERMethod.code` both include leading `@Override` / Javadoc annotations or start at `public`. Mismatching `code` and `range` will duplicate or delete `@Override` on save.
  - **Fix:** Document via JSDoc in `shared-types` (before Phase 2 writes parser code): exact unit (recommend UTF-16 code units for JS/VS Code parity, or explicit UTF-8 bytes converted at boundaries), exact line base (0-based or 1-based), and the invariant `source.slice(range.startIndex, range.endIndex) === item.code` including leading annotations. Optionally add `startColumn`/`endColumn` if helpful for `vscode.Range`.

- **MAJOR-02 — `CanvasBridge.saveNodeEdit` has no optimistic-concurrency / stale-offset guard (`packages/shared-types/src/index.ts:34-44`, `:63`)**
  - **Risk (destructive overwrites):** `saveNodeEdit(filePath, range, newCode)` sends no `expectedOriginalCode` (or file `version` / content hash), and neither `ERNode` nor `ERGraphData` carries a file hash/revision. `REQUIREMENTS.md:88` explicitly requires guarding against stale offsets on disk; without an expected slice or hash, an edit made in an external IDE right before clicking Save on the canvas can silently overwrite unrelated lines in the real `.java` file.
  - **Fix:** Extend `saveNodeEdit` with an `expectedCode` or `fileHash` (or a request object `{ filePath, range, newCode, expectedCode?, fileHash? }`) and add optional `fileHash` / `version` on `ERNode` (or per-file metadata). Also document conflict/error rejection behavior.

- **MAJOR-03 — `CanvasBridge` lacks listener unsubscribe, initial-graph pull, and error/status lifecycle (`packages/shared-types/src/index.ts:61-65`)**
  - **Risk (React StrictMode leaks, startup race, silent errors):**
    - `onGraphUpdate(cb: (g: ERGraphData) => void): void` returns `void`, so `canvas-ui` `useEffect` hooks cannot unsubscribe on unmount (duplicate callbacks under React StrictMode or reconnects).
    - No `getInitialGraph()` / `requestGraph()` method means if the host pushes the initial graph before the UI subscribes, the canvas renders blank unless every host buffers state implicitly.
    - No error/connection-status channel (e.g., `onError?` or typed save result) to surface parse errors, stale-write conflicts, or WebSocket disconnects.
  - **Fix:** Return `() => void` from `onGraphUpdate`, define initial-graph delivery semantics (either replay-last-graph guarantee or `getInitialGraph(): Promise<ERGraphData>`), and add optional status/error callbacks or a typed save result before Phase 6/7.

- **MAJOR-04 — `fixtures/java-ecommerce/` has zero `extends` (inheritance) coverage**
  - **Risk (untested core relation):** Both `shared-types` (`ERNode.extends`, `EREdge.kind: 'extends'`) and `REQUIREMENTS.md:32,41,44` require parsing and resolving inheritance (`extends`). None of the 5 `.java` files use `extends` (neither class inheritance nor interface-extends-interface). The fixtures verify multi-interface `implements`, field dependency (`PaymentGateway`), constructors, `@Override` matching, and own methods (`validateOrder()`), but cannot test inheritance against real fixture files.
  - **Fix:** Keep the 5 required Phase 1 files intact; in Phase 2/3 either add a subclass/superclass fixture (e.g., `BaseProcessor.java` or `StripePaymentGateway extends PaymentGateway`) or dedicated inheritance unit-test fixtures so Pass 1 and Pass 2 both verify `extends`.

---

## `MINOR` Findings, Edge Cases & Environment Notes

- **MINOR-01 (Fixture gap — 1-hop filter cannot prove exclusion):** `OrderProcessor` directly references all 4 other fixture files (`PaymentHandler`, `NotificationService`, `AuditLoggable`, `PaymentGateway`), so a 1-hop neighborhood centered on `OrderProcessor` returns 5/5 nodes (the whole graph). Add at least one 2-hop dependency (e.g., a class referenced only by `PaymentGateway`) in Phase 3 to prove 1-hop filtering actually excludes distant nodes.
- **MINOR-02 (Fixture gap — Java real-world syntax edge cases):** The 5 fixtures omit `import` statements, multi-package layouts, generic/array/collection fields (e.g., `List<Item>`), overloaded methods, `static`/`protected`/package-private visibility, Javadoc comments, and non-ASCII characters (for UTF-16 vs UTF-8 range testing). Also, all 5 files declare `package com.ecommerce;` in a flat folder rather than `com/ecommerce/` (fine for file scans and `javac -d`, though standard `-sourcepath` tooling expects nested dirs). Covered partially under Phase 10 (`REQUIREMENTS.md:116`).
- **MINOR-03 (`ERNode.extends?: string` single-parent limit):** Java classes are single-inheritance, but Java interfaces can extend multiple interfaces (`interface A extends B, C`). Consider `extends?: string[]` before Phase 3 locks the schema. (`packages/shared-types/src/index.ts:41`)
- **MINOR-04 (`ERNode` lacks `packageName` / `qualifiedName`):** `implements: string[]`, `extends?: string`, and `ERField.type: string` carry raw names with no package field on `ERNode`, creating collision risk across packages with identically named types unless `id` encodes FQN by convention. (`packages/shared-types/src/index.ts:34-44`)
- **MINOR-05 (Missing `modifiers` / `visibility` typing / constructor modeling):**
  - `ERField.visibility` is an untyped `string` rather than a union, and there is no `modifiers` field even though `PaymentGateway.java:4` has `private final String provider;`. (`packages/shared-types/src/index.ts:12`)
  - `ERMethod` has no `visibility`, `modifiers`, or `kind: 'method' | 'constructor'` flag even though `OrderProcessor.java:6-8` and `PaymentGateway.java:6-8` both declare constructors. Phase 2/3 must specify whether constructors appear in `Own Methods` (so users can edit them) or are excluded. (`packages/shared-types/src/index.ts:17-24`)
- **MINOR-06 (`ERGraphData` lacks `diagnostics` / parse-error reporting):** Phase 2 must handle malformed `.java` files gracefully (`REQUIREMENTS.md:35`). Without an optional `diagnostics` array (filePath, message, range?), broken files silently disappear or render stale cards without notifying the user. (`packages/shared-types/src/index.ts:55-59`)
- **MINOR-07 (`EREdge` lacks optional `targetHandle` and Phase 9 extensibility notes):** `EREdge` defines `sourceHandle?` without `targetHandle?` (`packages/shared-types/src/index.ts:49`). Additionally, `ERNode.kind` (`'class' | 'interface'`), `ERCompartment.kind` (`'interface' | 'own'`), and `EREdge.kind` (`'implements' | 'extends' | 'field_dependency'`) cover Java OOP cleanly for Phases 2–8, but will need union extensions in Phase 9 (JS/TS module/function/import/call/hook modes).
- **MINOR-08 (Build hygiene — `clean` leaves `tsconfig.tsbuildinfo`):** `packages/shared-types/package.json:20` runs `"clean": "rm -rf dist"` while `packages/shared-types/tsconfig.json:6` enables `"composite": true`. Deleting `dist/` without `tsconfig.tsbuildinfo` may cause incremental `tsc -p tsconfig.json` to skip re-emitting outputs. Update `clean` to `rm -rf dist tsconfig.tsbuildinfo`.
- **MINOR-09 (Environment — no global `pnpm` / no `javac` / `esbuild` script notice):**
  - Global `pnpm` is absent (per `HANDOFF.md`, Corepack `0.34.0` failed resolving `pnpm@12.30.1`), and root `package.json` has no `packageManager` pin. Use `npx --yes pnpm@10`.
  - `javac` / Java runtime is not installed on this host, so fixtures were statically reviewed rather than compiled (`PaymentGateway.java:11` uses Java 11 `String.isBlank()`).
  - Per `HANDOFF.md`, `pnpm install` emitted `Ignored build scripts: esbuild@0.28.2.`; `vitest/3.2.7` runs cleanly.
- **MINOR-10 (No test files yet — expected for Phase 1):** `vitest run` was not executed because Phase 1 defines types and fixtures only; Phase 2 introduces Vitest unit tests.
