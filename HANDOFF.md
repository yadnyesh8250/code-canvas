# HANDOFF — Phase 4: `@er-canvas/canvas-ui` (Canvas UI Shell & Mock/Fixture Render)

**Status:** Ready for Checkup (QA) Agent verification.
**Checkboxes in `REQUIREMENTS.md`:** Left untouched (Phases 1–3 checked by QA; Phases 4–10 remain `[ ]`).

---

## Summary of Changes

Scaffolded `packages/canvas-ui` (`@er-canvas/canvas-ui`) using Vite 6 + React 19 + TypeScript + Tailwind CSS v4 + `@xyflow/react` v12 + `lucide-react`, styled with the **FolioIDE** warm parchment editorial design system from the user's connected Stitch project (`Modular Visual IDE Canvas` / `FolioIDE — Infinite Nested Canvas`). Depends strictly on `@er-canvas/shared-types` (zero Node/WASM `core-parser`, `vscode`, `elkjs`, or CodeMirror 6 imports).

### FolioIDE Design Tokens Applied
- **Palette:** Warm parchment background (`#F5ECD8`) with 80px grid + 20px dot matrix (`.infinite-paper-grid`), `#FBF6EA` cards, `#EFE4CC` nested `.mini-paper-grid` compartments, `#E6E4FA` lavender focus/interface headers, `#261A12` espresso ink, `#8C705B` outline borders, `#4338CA` royal indigo (`implements` dashed wire), `#2E5A44` botanical green (`extends` solid wire & status badges), and `#7A4B12` bronze (`field_dependency` solid wire & field types).
- **Typography:** `Cormorant` (serif card/HUD titles), `Proza Libre` (labels/body), and `Source Code Pro` (code/paths/line ranges), with local system fallbacks for offline/webview environments.
- **Chrome:** FolioIDE top workspace header with hierarchy breadcrumb + `Fit Canvas` / `Reset Focus` buttons, floating top-left depth/mode switcher (`L1 All Classes` / `L2 1-Hop Focus`), floating top-right zoom HUD with live percentage readout, bottom-left `Connector Key`, bottom-right parchment `MiniMap` (positioned above attribution), and bottom IDE status bar.
- **Handle alignment fix:** Removed inline `transform` overrides on React Flow `<Handle>` dots so `.react-flow__handle-left`/`-right`'s native `translate(±50%, -50%)` centers every handle cleanly on the outer card border (`right: -12` for nested field/compartment rows).

### Files Created (`packages/canvas-ui/`)
- [`packages/canvas-ui/package.json`](packages/canvas-ui/package.json) — Workspace package with `dev`, `build` (`tsc --noEmit && vite build`), `typecheck`, `preview`, and `clean` scripts.
- [`packages/canvas-ui/tsconfig.json`](packages/canvas-ui/tsconfig.json) — Extends `../../tsconfig.base.json` with `module: "ESNext"`, `moduleResolution: "Bundler"`, `jsx: "react-jsx"`, `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `noEmit: true`.
- [`packages/canvas-ui/vite.config.ts`](packages/canvas-ui/vite.config.ts) — Configures `@vitejs/plugin-react`, `@tailwindcss/vite`, and `base: './'` (ready for future Express/Webview asset serving).
- [`packages/canvas-ui/index.html`](packages/canvas-ui/index.html) — HTML entry shell.
- [`packages/canvas-ui/src/index.css`](packages/canvas-ui/src/index.css) — Tailwind v4 + `@xyflow/react/dist/style.css` import with dark theme overrides for controls, minimap, attribution, and code scrollbars.
- [`packages/canvas-ui/src/utils/highlightJava.tsx`](packages/canvas-ui/src/utils/highlightJava.tsx) — Pure React JSX lightweight read-only Java syntax highlighter (zero `dangerouslySetInnerHTML`, zero CodeMirror 6).
- [`packages/canvas-ui/src/utils/neighborhood.ts`](packages/canvas-ui/src/utils/neighborhood.ts) — Browser-safe 1-hop neighborhood filter (`filterClientNeighborhood`), hidden outgoing neighbor counter (`countHiddenOutgoingNeighbors`), root resolver (`resolveRootNodeId`), and deterministic non-overlapping column layout (`computeStaticLayout`).
- [`packages/canvas-ui/src/components/ClassERNode.tsx`](packages/canvas-ui/src/components/ClassERNode.tsx) — Custom React Flow node rendering:
  - Header with `kind` badge (`class` / `interface`), `name`, `filePath` subtitle, optional `extends <Name>` chip, **Focus** (1-hop) button, and **+N** expand button when hidden outgoing neighbors exist.
  - Target `<Handle type="target" />` (left header) and fallback default source `<Handle id="__node_source__" type="source" />` (right header) for `extends` or marker `implements` edges.
  - Typed fields list (visibility symbol, field name, type) with per-field right-side source `<Handle id={field.id} />`.
  - Collapsible accordion compartments (`implements PaymentHandler`, `implements NotificationService`, `implements AuditLoggable`, `Own Methods`), **collapsed by default**, each with a right-side source `<Handle id={compartment.id} />`. Calls `useUpdateNodeInternals(erNode.id)` on toggle so connected wires reposition accurately. Expanded methods render read-only syntax-formatted `<pre><code>` previews with signature and 1-based line range (`L14–L25`).
- [`packages/canvas-ui/src/components/ERCanvas.tsx`](packages/canvas-ui/src/components/ERCanvas.tsx) — `@xyflow/react` canvas with `<Background />`, `<Controls />`, `<MiniMap />`, edge-kind legend, and distinct edge styles:
  - `implements`: dashed indigo (`#818cf8`, `strokeDasharray: '6 4'`) with label & arrowhead
  - `extends`: solid emerald (`#34d399`, `strokeWidth: 2.2`) with label & arrowhead
  - `field_dependency`: solid amber (`#fbbf24`, `strokeWidth: 1.8`) with field-name label & arrowhead
- [`packages/canvas-ui/src/mockData.ts`](packages/canvas-ui/src/mockData.ts) — Real parsed snapshot generated directly from `/fixtures/java-ecommerce/` via `@er-canvas/core-parser` (`7` nodes, `6` edges, `rootClass: 'com.ecommerce.OrderProcessor'`, real UTF-16 `CodeRange`s and SHA-256 `fileHash`es).
- [`packages/canvas-ui/src/App.tsx`](packages/canvas-ui/src/App.tsx) — Accepts optional `bridge?: CanvasBridge` and `initialGraph?: ERGraphData` props (subscribing to `getInitialGraph()`, `onGraphUpdate()` with unsubscribe cleanup, and `onError?()` with dismissible banner), falling back to `MOCK_ECOMMERCE_GRAPH`. Toolbar displays app name, mode badge (`Fixture Preview` / `Live Bridge`), active root class, visible/total node & edge counts, `Show All` / `1-Hop Focus` toggle, and `Reset`.
- [`packages/canvas-ui/src/main.tsx`](packages/canvas-ui/src/main.tsx) — React 19 root mount with `StrictMode`.
- [`packages/canvas-ui/src/index.ts`](packages/canvas-ui/src/index.ts) — Public package exports.
- [`packages/canvas-ui/tests/neighborhood.test.ts`](packages/canvas-ui/tests/neighborhood.test.ts) — 2 Vitest tests verifying default `OrderProcessor` 1-hop filtering, `PaymentGateway` expand-to-`BankClient`, `Show All`, and non-overlapping static coordinates for both 1-hop and full graphs.

### Files Modified
- [`pnpm-lock.yaml`](pnpm-lock.yaml) — Added React 19, `@xyflow/react@^12.6.0`, `lucide-react@^0.511.0`, Tailwind CSS v4 + `@tailwindcss/vite`, Vite 6, and `@vitejs/plugin-react@^4.5.0`.

---

## Exact Commands Run & Results

```bash
# 1. Install dependencies (outside sandbox for registry access)
npx --yes pnpm@10 install
# Result: exit 0 — "Scope: all 4 workspace projects", "Done in 13.3s using pnpm v10.34.10"
# Warning: Ignored build scripts: esbuild@0.25.12, esbuild@0.28.2. (pre-existing pnpm 10 default)

# 2. Build all 3 workspace packages (outside sandbox due to npx)
npx --yes pnpm@10 build
# Result: exit 0
#   packages/shared-types build: Done in 230ms
#   packages/core-parser build: Done in 436ms
#   packages/canvas-ui build: tsc --noEmit && vite build -> Done in 2.2s
#     dist/index.html                 0.82 kB
#     dist/assets/index-CnCFCWtZ.css 38.26 kB
#     dist/assets/index-C29QdI1B.js 458.12 kB

# 3. Run full Vitest suite (sandboxed)
./node_modules/.bin/vitest run
# Result: exit 0 — Test Files 3 passed (3), Tests 17 passed (17) in 116ms
#   packages/canvas-ui/tests/neighborhood.test.ts: 4/4 passed
#   packages/core-parser/tests/symbolResolver.test.ts: 5/5 passed
#   packages/core-parser/tests/javaParser.test.ts: 8/8 passed

# 4. Run local dev preview server
npx --yes pnpm@10 --filter @er-canvas/canvas-ui dev
# Serves on http://localhost:5173 (renders OrderProcessor 1-hop neighborhood immediately)
```

---

## Browser Inspection Checklist for the Checkup (QA) Agent

1. Run `npx --yes pnpm@10 --filter @er-canvas/canvas-ui dev` and open `http://localhost:5173`.
2. **Initial load (1-hop `OrderProcessor`):** Confirm toolbar shows `Fixture Preview`, `Root: OrderProcessor`, and `5/7 nodes · 4/6 edges`, with zero overlapping cards (`OrderProcessor` on the left; `AuditLoggable`, `NotificationService`, `PaymentHandler`, and `PaymentGateway` stacked on the right).
3. **Edge styles & handles:**
   - Dashed indigo `implements` wires originate from each interface compartment row on `OrderProcessor` (`implements PaymentHandler`, `implements NotificationService`, `implements AuditLoggable`) and terminate at the corresponding interface card's left handle.
   - Solid amber `field_dependency` wire (`paymentGateway`) originates from the `paymentGateway` field row on `OrderProcessor` and terminates at `PaymentGateway`'s left handle.
4. **Accordion compartments & lightweight preview:** Confirm compartments start collapsed; click `implements PaymentHandler` and `Own Methods` on `OrderProcessor` to confirm they expand cleanly showing syntax-highlighted `<pre><code>` previews with line ranges (`L14–L25`, `L6–L8`, `L10–L12`), and connected wires remain attached to the compartment header handles.
5. **On-demand expand & focus:**
   - Click `+1` on `PaymentGateway` to confirm `BankClient` appears along with the amber `bankClient` wire (`6/7 nodes · 5/6 edges`).
   - Click `Show All` to confirm `ExpressOrderProcessor` appears on the left with a solid emerald `extends` wire pointing to `OrderProcessor` (`7/7 nodes · 6/6 edges`).
   - Click the crosshair **Focus** button on `ExpressOrderProcessor` and confirm it refocuses to `ExpressOrderProcessor` + `OrderProcessor` (`2/7 nodes · 1/6 edges`), then click `Reset` to return to `OrderProcessor` 1-hop.
6. **Chrome & controls:** Confirm `<Background />` dots, `<Controls />` zoom/fit buttons, `<MiniMap />`, and edge legend render cleanly with zero console errors.
7. **Scope check:** Confirm no `elkjs` layout or CodeMirror 6 editing exists yet (Phases 5 and 6).
