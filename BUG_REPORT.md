# BUG_REPORT — Phase 1 QA Checkup (`er-code-canvas`)

**Date:** 2026-12-23
**Scope:** Phase 1 — Monorepo scaffold, `@er-canvas/shared-types`, and `fixtures/java-ecommerce/`
**Overall Verdict:** **PASS** (0 blockers, 0 missing requirements, 5 non-blocking warnings/notes)
**Ready for Phase 2:** **Yes**

## Verification Results

| Check | Result | Evidence |
| --- | --- | --- |
| `npx --yes pnpm@10 build` | PASS | Exited `0` — `@er-canvas/shared-types@0.1.0 build: tsc -p tsconfig.json` (zero errors) |
| `./node_modules/.bin/tsc -p packages/shared-types/tsconfig.json --noEmit` | PASS | Exited `0` (TypeScript `5.9.3`, `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `verbatimModuleSyntax: true`) |
| `./node_modules/.bin/vitest --version` | PASS | Exited `0` — `vitest/3.2.7 darwin-arm64 node-v24.11.0` |
| `pnpm-lock.yaml` & installed dependencies | PASS | `lockfileVersion: '9.0'`; resolved `typescript@5.9.3`, `vitest@3.2.7` (re-running `pnpm install` was skipped; verified via lockfile, installed binaries, and `HANDOFF.md`) |
| Exported types in `packages/shared-types/src/index.ts` & `dist/index.d.ts` | PASS | `CodeRange`, `ERField`, `ERMethod`, `ERCompartment`, `ERNode`, `EREdge`, `ERGraphData`, and `CanvasBridge` all cleanly exported and typed; `dist/index.js`, `dist/index.js.map`, `dist/index.d.ts`, `dist/index.d.ts.map` present |
| Java fixtures (`fixtures/java-ecommerce/`) | PASS (manual review) | All 5 `.java` files have balanced braces, valid package/class/interface/field/constructor/method syntax, matching `@Override` signatures, and accurate inter-type references |
| Workspace config & `REQUIREMENTS.md` | PASS | `pnpm-workspace.yaml` defines `packages/*`; root `package.json` defines `typescript`, `vitest`, `build`, `test`, `test:watch`, `typecheck`, `clean`; `tsconfig.base.json` enables `strict: true` and ES module defaults (`NodeNext`, `ES2022`); `REQUIREMENTS.md` covers all 10 phases; Phase 1 checkboxes checked off by QA |
| Phase scope check | PASS | No Phase 2+ packages scaffolded |

## Blocking Issues

None.

## Non-Blocking Warnings & Notes

- **WARN-01 (Environment / Tooling):** Global `pnpm` is not installed on this host (per `HANDOFF.md`, Corepack `0.34.0` also failed resolving `pnpm@12.30.1`). Use `npx --yes pnpm@10 <cmd>` for workspace commands. Root `package.json` does not set a `packageManager` field.
- **WARN-02 (Environment / Verification Gap):** `javac` / Java runtime is not installed on this host, so the 5 `.java` fixtures could not be compiler-checked and were verified via manual static review. Note that `fixtures/java-ecommerce/PaymentGateway.java:11` uses `String.isBlank()` (Java 11+).
- **WARN-03 (Tooling):** Per `HANDOFF.md`, `pnpm install` emitted `Ignored build scripts: esbuild@0.28.2.` (pnpm 10 default policy). `vitest/3.2.7` starts cleanly; revisit `pnpm approve-builds` only if a future phase fails on `esbuild`.
- **WARN-04 (Low / Build Hygiene):** `packages/shared-types/package.json:20` defines `"clean": "rm -rf dist"` without removing `tsconfig.tsbuildinfo`, while `packages/shared-types/tsconfig.json:6` sets `"composite": true`. Running `clean` then `build` without deleting `tsconfig.tsbuildinfo` may cause incremental `tsc -p tsconfig.json` to skip re-emitting `dist/`. Recommend updating `clean` to remove `tsconfig.tsbuildinfo` in a future change.
- **WARN-05 (Advisory for Phase 2+):**
  - `CodeRange` (`packages/shared-types/src/index.ts:1-6`) does not document whether `startLine`/`endLine` are 0-based or 1-based or whether `startIndex`/`endIndex` are UTF-16 code units vs UTF-8 bytes. Lock this convention down before implementing Phase 2 (`web-tree-sitter`), Phase 7 (disk patching), and Phase 8 (`vscode.Range`).
  - `fixtures/java-ecommerce/*.java` declare `package com.ecommerce;` in a flat folder rather than `com/ecommerce/`. Acceptable for Phase 1 discovery and `javac -d`, though standard `-sourcepath` layouts expect nested package directories.
  - `OrderProcessor.java` and `PaymentGateway.java` include constructors and a `private final` field; Phase 2/3 should specify whether constructors appear in `Own Methods` and how modifiers like `final` map into `ERField.visibility` / `ERField.code`.
- **INFO-01:** No test files exist yet in Phase 1 (expected; Phase 2 adds Vitest parser unit tests), so `vitest run` was not executed.
