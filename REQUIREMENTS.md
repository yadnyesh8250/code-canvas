# er-code-canvas — Requirements & Roadmap

> [!NOTE]
> Checkboxes in this document are maintained exclusively by the **Checkup (QA) Agent**.
> The Developer Agent must NOT mark items `[x]`.

---

## Phase 1: Monorepo & Shared Types (`@er-canvas/shared-types` + `/fixtures/java-ecommerce/`)

- [x] `REQUIREMENTS.md` exists at repository root covering all 10 phases with unchecked `[ ]` acceptance criteria.
- [x] `pnpm-workspace.yaml` defines `packages/*`.
- [x] Root `package.json` includes `typescript` and `vitest` devDependencies plus `build` and `test` scripts.
- [x] `tsconfig.base.json` enables `strict: true` and ES module defaults.
- [x] `packages/shared-types` (`@er-canvas/shared-types`) builds cleanly with zero TypeScript errors and emits `.js` and `.d.ts` files.
- [x] `packages/shared-types/src/index.ts` exports exact interfaces: `CodeRange`, `ERField`, `ERMethod`, `ERCompartment`, `ERNode`, `EREdge`, `ERGraphData`, and `CanvasBridge`.
- [x] `fixtures/java-ecommerce/` contains 5 clean `.java` files:
  - `PaymentHandler.java` (interface with `processPayment(String orderId)`)
  - `NotificationService.java` (interface with `sendConfirmation(String user, String msg)`)
  - `AuditLoggable.java` (interface with `logAudit(String action)`)
  - `PaymentGateway.java` (class referenced as a field)
  - `OrderProcessor.java` (implements all 3 interfaces, holds `private PaymentGateway paymentGateway;`, contains own method `validateOrder()`)
- [x] `pnpm install` and `pnpm build` succeed cleanly.
- [x] `HANDOFF.md` documents all created files, verification commands, and notes for the Checkup Agent.

---

## Phase 2: Java AST Parser Pass 1 (`web-tree-sitter` WASM)

- [ ] `packages/core-parser` (`@er-canvas/core-parser`) is scaffolded and wired into the `pnpm` workspace.
- [ ] Uses `web-tree-sitter` (WASM) with the Java grammar and zero native C++ (`node-gyp`) dependencies.
- [ ] Pass 1 parses `.java` source strings/files into raw AST symbol records containing declarations (`class`, `interface`), `extends`, `implements`, fields (name, type, visibility, code, `CodeRange`), and methods (name, signature, code, `CodeRange`).
- [ ] `startIndex`, `endIndex`, `startLine`, and `endLine` accurately slice back to the exact original source substring.
- [ ] Vitest unit tests verify Pass 1 extraction against all 5 files in `fixtures/java-ecommerce/`.
- [ ] Handles parse errors / malformed syntax gracefully without crashing the whole pass.

---

## Phase 3: Symbol Resolution, Compartment Grouping & 1-Hop Filter (Pass 2)

- [ ] Pass 2 resolves cross-file `implements`, `extends`, and field-type references across a parsed project into `ERGraphData`.
- [ ] Methods on a class implementing interfaces are grouped into `ERCompartment` entries with `kind: 'interface'` and matching `interfaceName` / `implementedFrom`.
- [ ] Unmatched methods (e.g., `validateOrder()` on `OrderProcessor`) are grouped into an `Own Methods` compartment (`kind: 'own'`).
- [ ] `EREdge` entries wire interface compartments (`sourceHandle`) to target interface cards (`kind: 'implements'`), class inheritance (`kind: 'extends'`), and typed fields to target class cards (`kind: 'field_dependency'`).
- [ ] 1-hop neighborhood filter returns only the selected `rootClass`, its direct parents/interfaces, and classes referenced in its fields, with support for expanding outward on demand.
- [ ] Vitest tests verify `OrderProcessor` resolution, compartments, edges, and 1-hop filtering on `fixtures/java-ecommerce/`.

---

## Phase 4: Canvas UI Shell & Mock Render (`@xyflow/react`)

- [ ] `packages/canvas-ui` (`@er-canvas/canvas-ui`) renders `ERGraphData` using React and `@xyflow/react`.
- [ ] Custom ER card node renders class/interface header, typed fields section, and collapsible accordion compartments grouped by interface plus `Own Methods`.
- [ ] Visual edges connect interface compartment handles directly to external interface cards and field handles directly to target class cards.
- [ ] Renders a complete mock `ERGraphData` graph representing `fixtures/java-ecommerce/` cleanly in a local dev preview.
- [ ] Supports selecting a node to focus/inspect its 1-hop neighborhood and expanding neighboring nodes on demand.
- [ ] Collapsed compartments render lightweight syntax-styled text without mounting heavy editor instances.

---

## Phase 5: `elkjs` Auto-Layout & Elastic Expansion

- [ ] Integrates `elkjs` to compute an initial non-overlapping layered layout for nodes and edges.
- [ ] Expanding or collapsing a compartment smoothly updates node heights and edge handle positions.
- [ ] Elastic expansion prevents overlapping cards when a compartment grows (adjusts sibling/neighbor positions or triggers incremental re-layout).
- [ ] Preserves user-dragged node positions appropriately while still supporting an explicit "Re-layout" action.
- [ ] Layout logic is unit-tested against multi-node graphs including `OrderProcessor` and its 4 connected types.

---

## Phase 6: Lazy CodeMirror 6 Editing & `CanvasBridge`

- [ ] Clicking a collapsed compartment/method lazy-mounts `@uiw/react-codemirror` (CodeMirror 6) with Java syntax highlighting.
- [ ] Collapsing unmounts the CodeMirror 6 instance to keep large canvases lightweight.
- [ ] Saving an edit calls `CanvasBridge.saveNodeEdit(filePath, range, newCode)` with exact `CodeRange` offsets.
- [ ] UI subscribes to updates exclusively through `CanvasBridge.onGraphUpdate(cb)` with zero direct filesystem or VS Code API imports.
- [ ] Optional jump-to-source invokes `CanvasBridge.openFileInEditor?(filePath, line)` when provided by the host shell.
- [ ] Includes an in-memory mock `CanvasBridge` verifying round-trip byte-range patching and graph refresh.

---

## Phase 7: CLI Runner (`npx er-code-canvas`), WebSocket & `chokidar`

- [ ] `packages/cli-runner` (`@er-canvas/cli-runner`) exposes the `er-code-canvas` binary (e.g., `npx er-code-canvas ./fixtures/java-ecommerce`).
- [ ] Serves the compiled `@er-canvas/canvas-ui` bundle over a local Express server (default `localhost:3000`).
- [ ] Runs `@er-canvas/core-parser` on the target directory and streams `ERGraphData` updates over WebSocket.
- [ ] Uses `chokidar` to watch source files and push incremental re-parse updates on external changes.
- [ ] Applies incoming `saveNodeEdit` requests using exact byte-range replacement (`startIndex`, `endIndex`) safely on disk, guarding against stale offsets / path traversal.
- [ ] CLI-side `CanvasBridge` implementation keeps `@er-canvas/canvas-ui` unchanged.

---

## Phase 8: VS Code Webview Extension & `WorkspaceEdit`

- [ ] `packages/vscode-extension` (`@er-canvas/vscode-extension`) loads the identical compiled `@er-canvas/canvas-ui` bundle inside a VS Code `WebviewPanel` with strict CSP.
- [ ] Implements the `CanvasBridge` protocol over `postMessage` / `onDidReceiveMessage`.
- [ ] Applies edits directly to open editor buffers via `vscode.WorkspaceEdit` (mapping `CodeRange` offsets cleanly to `vscode.Range`).
- [ ] Listens to workspace document changes to push live `ERGraphData` updates back to the webview.
- [ ] Implements `openFileInEditor(filePath, line)` to reveal the exact file and line in VS Code.

---

## Phase 9: JS/TS Functional Module Mode

- [ ] Extends `@er-canvas/core-parser` with `web-tree-sitter` JS/TS grammar support (zero native `node-gyp` dependencies).
- [ ] Maps ES modules into module cards with collapsed function pills and import/call/hook dependency edges.
- [ ] Reuses the same `@er-canvas/canvas-ui` and `CanvasBridge` architecture with mode-appropriate card rendering.
- [ ] Adds a JS/TS fixture project and Vitest coverage verifying parsing, edge resolution, and byte-range editing.

---

## Phase 10: Hardening, Packaging & Docs

- [ ] End-to-end automated tests cover parse -> render -> edit -> re-parse cycles for both Java and JS/TS fixtures.
- [ ] Performance benchmarks validate lazy editor mounting and 1-hop filtering on larger synthetic repos.
- [ ] Handles edge cases cleanly: overloaded methods, generic/array field types, missing/external types, concurrent file saves, and malformed files.
- [ ] Packaging and release configs are ready for both `@er-canvas/cli-runner` (`npx`) and `@er-canvas/vscode-extension` (`.vsix`).
- [ ] Top-level `README.md` documents architecture, quickstart for CLI and VS Code extension, and development workflow.
