# BUG_REPORT — Full Phases 1–4 & FolioIDE UI QA Review (`er-code-canvas`)

**Date:** 2026-12-24
**Scope:** End-to-end audit from `REQUIREMENTS.md` Phases 1–4 (`shared-types`, `fixtures/java-ecommerce`, `core-parser` Pass 1 + Pass 2 + `neighborhoodFilter`, and redesigned **FolioIDE** `@er-canvas/canvas-ui`)
**Overall Verdict:** **CONDITIONAL PASS — Pending Live Chrome Check** (`0 CRITICAL`, `1 MAJOR`, `24 MINOR` open — 20 carried over, 4 new)
**Safe to Move to Phase 5 (`elkjs` Auto-Layout & Elastic Expansion):** **After live browser inspection** — Phases 1–3 (`21/21` items) and Phase 4 code/build/tests/bundle (`5/6` items) all pass cleanly. Phase 4 item 4 (`REQUIREMENTS.md:55`) remains `[ ]` because Chrome remote debugging is not active (`DevToolsActivePort` missing). Fix `MAJOR-05` before connecting live bridges (Phase 6/7).

---

## Phase-by-Phase Requirements Audit (`REQUIREMENTS.md`)

| Phase | Checkboxes | Status | Verification Evidence |
| --- | --- | --- | --- |
| **Phase 1:** Monorepo, Shared Types & Fixtures | `9/9` `[x]` | **PASS** | `shared-types` builds (`241ms`); all 8 interfaces (`CodeRange`, `ERField`, `ERMethod`, `ERCompartment`, `ERNode`, `EREdge`, `ERGraphData`, `CanvasBridge`) + `ParseDiagnostic` intact; UTF-16 offsets, 1-based lines, `@Override` slice rule, `expectedCode` + `fileHash?`, unsubscribe, `getInitialGraph()`, and `onError?` all verified; 7 real `.java` fixtures present |
| **Phase 2:** Java AST Parser Pass 1 (`web-tree-sitter` WASM) | `6/6` `[x]` | **PASS** | `core-parser` builds (`393ms`); pure WASM (`web-tree-sitter@0.24.7`, `tree-sitter-wasms@0.1.13`, zero native `node-gyp` deps); `javaParser.test.ts` `8/8` passing; `21/21` field/method slices match disk source exactly |
| **Phase 3:** Symbol Resolution, Compartments & 1-Hop Filter | `6/6` `[x]` | **PASS** | `symbolResolver.test.ts` `5/5` passing; full graph `7` nodes / `6` edges, 1-hop `OrderProcessor` `5` nodes / `4` edges (excludes `BankClient` & `ExpressOrderProcessor`), expand `PaymentGateway` `6` nodes / `5` edges; zero dangling handles |
| **Phase 4:** Canvas UI Shell (**FolioIDE** `@xyflow/react`) | `5/6` `[x]` | **CONDITIONAL PASS** | `canvas-ui` builds (`tsc --noEmit && vite build`, `1.05s`: `dist/index.html` 0.82 kB, CSS 38.26 kB, JS 458.12 kB); `neighborhood.test.ts` `4/4` passing (QA test updated from `w: 320` to `w: 336` matching `ClassERNode.tsx:176`); `mockData.ts` matches live `core-parser` byte-for-byte; zero forbidden libs or anti-patterns; **visual preview check blocked** (`DevToolsActivePort` missing) |

---

## Verification & Anti-Pattern Audit

| Check | Result | Evidence |
| --- | --- | --- |
| `npx --yes pnpm@10 build` | PASS | Exited `0` — `shared-types` (241ms), `core-parser` (393ms), `canvas-ui` (1.05s Vite build) |
| `./node_modules/.bin/vitest run` | PASS | Exited `0` — `Test Files 3 passed (3)`, `Tests 17 passed (17)` (116ms); `neighborhood.test.ts` re-verified after `w: 336` update |
| End-to-end Phase 1 → 4 data check | PASS | `{ totalNodes: 7, totalEdges: 6, oneHopNodes: 5, oneHopEdges: 4, expandedNodes: 6, expandedEdges: 5, slicesOk: 21, mockParity: true }` |
| Anti-pattern & boundary scan (`shared-types`, `canvas-ui`) | PASS | Zero `any`, `TODO`/`FIXME`/`STUB`/`placeholder`, `dangerouslySetInnerHTML`, `elkjs`, `codemirror`, `vscode`, `node:fs`, or `@er-canvas/core-parser` runtime imports (only comments at `neighborhood.ts:114,155`) |
| `dist/` & `pnpm-lock.yaml` audit | PASS | `dist/index.html` uses relative `./assets/...` paths (`base: './'`); zero `web-tree-sitter`, `tree-sitter-wasms`, `node:fs`, `vscode`, `elkjs`, `codemirror`, or `node-gyp` in `dist/` (only pure WASM `tree-sitter-wasms@0.1.13` & `web-tree-sitter@0.24.7` in `pnpm-lock.yaml`, empty transitive dep maps) |
| FolioIDE Chrome visual inspection (`http://localhost:5173`) | **BLOCKED** | `chrome_devtools` MCP returned `ENOENT` opening `/Users/yadnyesh8250/Library/Application Support/Google/Chrome/DevToolsActivePort`. Enable remote debugging via `chrome://inspect/#remote-debugging` and re-run to inspect warm parchment theme, `right: -12` outer-border handle alignment, `Connector Key`/`MiniMap` spacing, expanded `<pre><code>` previews, and console logs |

---

## `CRITICAL` Bugs

None.

---

## `MAJOR` Findings (`1` open)

- **`MAJOR-05` (`packages/canvas-ui/src/App.tsx:32-79` — `getInitialGraph` vs `onGraphUpdate` async race):**
  - `bridge.getInitialGraph().then(...)` runs asynchronously while `bridge.onGraphUpdate(...)` subscribes synchronously below it. If a live update arrives before `getInitialGraph()` resolves, the older initial snapshot overwrites the newer graph state.
  - **Fix:** Guard `getInitialGraph().then(...)` with `let receivedUpdate = false;` set inside `onGraphUpdate` (or snapshot versioning) before connecting live bridges in Phase 6/7.

---

## Open `MINOR` Findings (`24` total)

### Carried Over from Phases 1–3 (`15`)
- **`MINOR-02`:** `fixtures/java-ecommerce/` still lacks `import`/multi-package layout, generic/array fields, overloaded non-constructor methods, and `static`/`protected`/package-private visibility.
- **`MINOR-03`:** `ERNode.extends?: string` retains only `type.extends[0]` (edge level resolved in Pass 2); `ClassERNode.tsx:270-275` renders only the single `erNode.extends` chip.
- **`MINOR-04`:** `ERNode` does not expose `packageName` directly (encoded in `nodeId`).
- **`MINOR-05`:** `ERField.visibility` is untyped `string`; `ERField`/`ERMethod` omit `modifiers`/`kind`.
- **`MINOR-07`:** `EREdge` lacks optional `targetHandle?`; Phase 9 will extend node/compartment/edge kind unions for JS/TS.
- **`MINOR-09`:** Environment — global `pnpm` and `javac` unavailable; use `npx --yes pnpm@10`. `pnpm install` logs benign `Ignored build scripts: esbuild@0.25.12, esbuild@0.28.2.`.
- **`MINOR-11`:** Multi-declarator fields (`private int x = 1, y = 2;`) share the full `field_declaration` `range`/`code` in `javaParser.ts`.
- **`MINOR-12`:** C-style array field (`private String names[];`) reports `type: "String"` instead of `"String[]"`.
- **`MINOR-13`:** Nested types, `enum`, and `record` declarations are skipped by `parseJavaSource`.
- **`MINOR-14`:** `initJavaParser` caches a rejected promise if WASM initialization fails once.
- **`MINOR-15`:** Unspaced varargs (`String...y`) fails to match `String... b` in `methodMatchKey` (`symbolResolver.ts:99-127`).
- **`MINOR-16`:** Unimported cross-package simple-name fallback (`symbolResolver.ts:196-200`) can falsely match an external type with the same simple name.
- **`MINOR-17`:** Ambiguous simple names in `filterNeighborhood` (`neighborhoodFilter.ts:17-26`) return empty without a diagnostic; `ExpressOrderProcessor.processPayment` stays in `Own Methods`.
- **`MINOR-18`:** Qualified external types (`com.ext.B`) fall through from step 1 into steps 2–5 (`symbolResolver.ts:156-200`) and falsely wire to `com.b.B`.
- **`MINOR-19`:** `collectInterfaceMethodKeys` (`symbolResolver.ts:217-221`) does not exclude `static` (or `private`) interface methods.

### Phase 4 Findings (`9`: `5` prior + `4` new from FolioIDE audit)
- **`MINOR-20` (`App.tsx:216-231` ignores `ERGraphData.diagnostics`):** Parse diagnostics on `fullGraph.diagnostics` are not surfaced in the UI banner yet (only `bridge.onError` / rejected `getInitialGraph()` appear).
- **`MINOR-21` (`neighborhood.test.ts:65` hardcoded `minCardHeight = 140`):** Original overlap test did not account for realistic collapsed card heights (covered now by added QA test using `w: 336` and `128 + fields*28 + compartments*42`; real DOM heights still need visual check / Phase 5 `elkjs`).
- **`MINOR-22` (`ClassERNode.tsx:41-47`, `highlightJava.tsx:3-53`):** `shortFilePath` splits only on `'/'` (not `'\\'`); `highlightJava` omits Java text blocks (`"""..."""`), hex literals, and newer keywords (`var`, `record`, `sealed`).
- **`MINOR-23` (`ERCanvas.tsx:223-230`, `App.tsx:22-26`):** `setNodes(computedNodes)` resets user-dragged positions on every expand/update (expected for Phase 4; handled in Phase 5), and `App` ignores post-mount `initialGraph` prop updates.
- **`MINOR-24` (`packages/canvas-ui/package.json:6-7`):** `main`/`types` point to `./src/index.ts` instead of compiled JS/d.ts. Fine for Vite SPA serving (`base: './'`); note for any Node/TS `NodeNext` workspace consumer.
- **`MINOR-25` (New — `packages/canvas-ui/index.html:7-12` external Google Fonts CDN):** Loads `fonts.googleapis.com` / `fonts.gstatic.com`. Falls back safely offline, but strict-CSP VS Code `WebviewPanel` (Phase 8) will block external requests unless self-hosted or removed.
- **`MINOR-26` (New — `ClassERNode.tsx:87,108,310`, `App.tsx:172`):** Redundant ternary `{isInterface ? \`↳ ${compartment.label}\` : \`↳ ${compartment.label}\`}` in `ClassERNode.tsx:87`; `App.tsx:172` passes `''` to `handleFocusNode` if `activeRootId` is `undefined`; `isRoot` `border-2` creates a 1px outer-border difference vs `right: -12` handles (check visually in Chrome).
- **`MINOR-27` (New — `App.tsx:256` hardcoded footer text):** Always renders `Java · Read-only Preview (Phase 4)` (update in Phases 6 & 9).
- **`MINOR-28` (New — `HANDOFF.md:23,32-34,39,81-84` stale doc text):** Still references dark-theme CSS overrides, `#818cf8`/`#34d399`/`#fbbf24`, `Fixture Preview`, `Show All`, `Reset`, and `2` Vitest tests, while the live code uses FolioIDE (`#4338CA`/`#2E5A44`/`#7A4B12`, `Fixture Ready`, `L1 All Classes`, `Reset Focus`, and `4` tests in `neighborhood.test.ts`).
