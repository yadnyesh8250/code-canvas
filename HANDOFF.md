# HANDOFF — Phase 1 MAJOR Fixes & Phase 2: `@er-canvas/core-parser` (Pass 1 — Java AST Parser)

**Status:** Ready for Checkup (QA) Agent verification.
**Checkboxes in `REQUIREMENTS.md`:** Left untouched (Phase 1 checked by QA; Phases 2–10 remain `[ ]`).

---

## Step A: Phase 1 `BUG_REPORT.md` MAJOR Fixes

| Finding | Fix Applied |
| --- | --- |
| **MAJOR-01** (`CodeRange` semantics) | Locked and JSDoc-documented in [`packages/shared-types/src/index.ts`](packages/shared-types/src/index.ts): `startIndex`/`endIndex` are 0-based **UTF-16 code unit offsets** (matching `String.prototype.slice()` and `web-tree-sitter` JS bindings); `startLine`/`endLine` and `openFileInEditor`'s `line` are **1-based**; `ERMethod.range` and `code` **include** leading annotations (e.g. `@Override`) and attached modifiers, excluding unrelated blank lines above and detached comments/Javadoc. Invariant `source.slice(range.startIndex, range.endIndex) === code` is verified by tests including multi-byte chars and emoji surrogate pairs. |
| **MAJOR-02** (`saveNodeEdit` optimistic concurrency) | Updated `CanvasBridge.saveNodeEdit(filePath, range, newCode, expectedCode, fileHash?)` to require `expectedCode: string` (and accept optional `fileHash?: string`), and added optional `fileHash?: string` on `ERNode` so stale writes abort safely without silently overwriting drifted files. |
| **MAJOR-03** (`CanvasBridge` lifecycle) | Updated `onGraphUpdate(cb: (g: ERGraphData) => void): () => void`, added `getInitialGraph(): Promise<ERGraphData>`, and added `onError?(cb: (err: string) => void): () => void`. |
| **MAJOR-04** (`extends` & 2-hop coverage) | Added [`BankClient.java`](fixtures/java-ecommerce/BankClient.java) and [`ExpressOrderProcessor.java`](fixtures/java-ecommerce/ExpressOrderProcessor.java) (`extends OrderProcessor`, non-ASCII Javadoc `—` / `€`, `@Override processPayment`), and added `private BankClient bankClient;` (plus a 2-arg constructor overload preserving the original 1-arg constructor) to [`PaymentGateway.java`](fixtures/java-ecommerce/PaymentGateway.java). This gives a real `extends` relation and a directed 2-hop chain (`OrderProcessor -> PaymentGateway -> BankClient`) so Phase 3 can prove `filterNeighborhood(graph, 'OrderProcessor')` excludes `BankClient`. |
| **MINOR-08** (`tsconfig.tsbuildinfo` cleanup) | Updated `clean` script in [`packages/shared-types/package.json`](packages/shared-types/package.json) to `rm -rf dist tsconfig.tsbuildinfo`. |
| **MINOR-06** (parse diagnostics) | Added `ParseDiagnostic` and optional `diagnostics?: ParseDiagnostic[]` on `ERGraphData` so malformed files are reported cleanly without crashing Pass 1. |

---

## Step B: Phase 2 — `packages/core-parser` (`@er-canvas/core-parser`)

### Files Modified
- [`packages/shared-types/src/index.ts`](packages/shared-types/src/index.ts) — MAJOR-01/02/03 contract updates + `ParseDiagnostic` / `ERGraphData.diagnostics`.
- [`packages/shared-types/package.json`](packages/shared-types/package.json) — `clean` removes `dist` and `tsconfig.tsbuildinfo`.
- [`fixtures/java-ecommerce/PaymentGateway.java`](fixtures/java-ecommerce/PaymentGateway.java) — Added `private BankClient bankClient;` field and 2-arg constructor overload while keeping existing `provider`, 1-arg constructor, `charge(String orderId)`, and `getProvider()`.
- [`pnpm-lock.yaml`](pnpm-lock.yaml) — Added `web-tree-sitter@0.24.7`, `tree-sitter-wasms@0.1.13`, and `@types/node@^22.15.0`.

### Files Created
- **Java fixtures (`fixtures/java-ecommerce/`):**
  - [`fixtures/java-ecommerce/BankClient.java`](fixtures/java-ecommerce/BankClient.java) — 2-hop target class held by `PaymentGateway`.
  - [`fixtures/java-ecommerce/ExpressOrderProcessor.java`](fixtures/java-ecommerce/ExpressOrderProcessor.java) — Subclass `extends OrderProcessor` with non-ASCII Javadoc (`—`, `€`) and `@Override processPayment(String orderId)`.
- **Package (`packages/core-parser/`):**
  - [`packages/core-parser/package.json`](packages/core-parser/package.json) — Workspace ESM package depending on `@er-canvas/shared-types`, `tree-sitter-wasms@0.1.13`, `web-tree-sitter@0.24.7`, and `@types/node@^22.15.0` (zero native `node-gyp` addons).
  - [`packages/core-parser/tsconfig.json`](packages/core-parser/tsconfig.json) — Extends `../../tsconfig.base.json`, `composite: true`, references `../shared-types`.
  - [`packages/core-parser/src/types.ts`](packages/core-parser/src/types.ts) — Pass 1 raw AST symbol record interfaces (`ParsedJavaFile`, `ParsedJavaType`, `ParsedJavaField`, `ParsedJavaMethod`).
  - [`packages/core-parser/src/javaParser.ts`](packages/core-parser/src/javaParser.ts) — WASM loader (`initJavaParser`), `parseJavaSource`, `parseJavaFile`, recursive directory scanner `parseJavaDirectory`, and raw graph mapper (`toRawERGraphData`, `parseJavaDirectoryToRawGraph`) placing all methods in an `own` compartment with `edges: []` (Pass 2 grouping & cross-file edge wiring deferred to Phase 3).
  - [`packages/core-parser/src/index.ts`](packages/core-parser/src/index.ts) — Public exports.
  - [`packages/core-parser/tests/javaParser.test.ts`](packages/core-parser/tests/javaParser.test.ts) — 6 Vitest tests verifying all 7 real `.java` fixtures, exact UTF-16 `startIndex`/`endIndex` slices, 1-based `startLine`/`endLine`, `@Override` inclusion / Javadoc exclusion, non-ASCII/emoji offsets, `extends` & 2-hop `BankClient` extraction, overloaded constructors, raw `own` compartment output (`edges: []`), multi-interface `extends`, and malformed Java syntax recovery.

---

## Exact Commands Run & Results

```bash
# 1. Install dependencies (outside sandbox for npx/registry)
npx --yes pnpm@10 install
# Result: exit 0 — "Scope: all 3 workspace projects", "Done in 1.3s using pnpm v10.34.10"

# 2. TypeScript project-reference build & Vitest suite (sandboxed)
./node_modules/.bin/tsc -b packages/shared-types packages/core-parser && ./node_modules/.bin/vitest run
# Result: exit 0 — Test Files 1 passed (1), Tests 6 passed (6) in 30ms (total 266ms)

# 3. Root workspace build (outside sandbox due to npx)
npx --yes pnpm@10 build
# Result: exit 0
#   packages/shared-types build: Done in 225ms
#   packages/core-parser build: Done in 374ms

# 4. Compiled dist/ smoke test + `any` & native-dep audit (sandboxed)
node -e "import('./packages/core-parser/dist/index.js').then(async (m) => { const g = await m.parseJavaDirectoryToRawGraph('./fixtures/java-ecommerce'); console.log('nodes:', g.nodes.length, 'edges:', g.edges.length, 'diagnostics:', g.diagnostics?.length ?? 0); })"
# Result: exit 0 — "nodes: 7 edges: 0 diagnostics: 0"
grep -rn '\bany\b' packages/*/src/ || true
# Result: no matches
grep -nE 'node-gyp|tree-sitter-java|binding\.gyp' pnpm-lock.yaml || echo 'Clean: zero native deps'
# Result: "Clean: zero native deps"
```

---

## Verification Instructions for the Checkup (QA) Agent

1. **Verify exact disk slicing (`startIndex` / `endIndex`):** Confirm that for every `ParsedJavaType`, `ParsedJavaField`, and `ParsedJavaMethod` across all 7 files in `fixtures/java-ecommerce/`, reading the file as UTF-8 and calling `source.slice(item.range.startIndex, item.range.endIndex)` returns the **exact original `.java` text on disk** (including `@Override` annotations and excluding detached Javadoc/blank lines above).
2. **Verify 1-based line numbers:** Check that `startLine` and `endLine` are **1-based** (e.g. `OrderProcessor.processPayment` starts at line `14` on `@Override` and ends at line `25` on `}`).
3. **Verify non-ASCII UTF-16 safety:** Confirm `ExpressOrderProcessor.java` (contains `—` and `€`) and the emoji test (`café 🚀 支付`) in `javaParser.test.ts` slice identically without byte-offset drift.
4. **Verify Phase 2 scope boundary:** `toRawERGraphData` intentionally keeps all methods inside a single `own` compartment (`implementedFrom` unset) and returns `edges: []`. Cross-file `extends`/`implements`/`field_dependency` edge wiring, interface-grouped compartments, and `filterNeighborhood` belong to **Phase 3**.
5. **Verify `BUG_REPORT.md` MAJOR closures:** Inspect `packages/shared-types/src/index.ts` and `fixtures/java-ecommerce/` against `MAJOR-01` through `MAJOR-04` and `MINOR-08`.
6. **Verify `packages/shared-types` & `packages/core-parser` build:** Run `npx --yes pnpm@10 build` and `./node_modules/.bin/vitest run`.
7. **Update `REQUIREMENTS.md` / `BUG_REPORT.md`:** Check off Phase 2 criteria once verified; do NOT advance to Phase 3 until QA signs off.

### Environment Note
- Global `pnpm` is unavailable on this host and Corepack `0.34.0` failed resolving `pnpm@12.30.1`; use `npx --yes pnpm@10`. `pnpm install` continues to print `Ignored build scripts: esbuild@0.28.2.` (pnpm 10 default), while `vitest` runs cleanly.
- `javac` is not installed locally, so Java fixtures were reviewed statically.
