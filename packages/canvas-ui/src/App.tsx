import type { CanvasBridge, ERGraphData } from '@er-canvas/shared-types';
import {
  AlertCircle,
  BookOpen,
  Maximize2,
  RotateCcw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ERCanvas } from './components/ERCanvas';
import { MOCK_ECOMMERCE_GRAPH } from './mockData';
import { filterClientNeighborhood, resolveRootNodeId } from './utils/neighborhood';

export interface AppProps {
  /** Optional host bridge (CLI WebSocket or VS Code Webview). Falls back to offline fixture preview. */
  bridge?: CanvasBridge;
  /** Optional initial graph override when running without a bridge. */
  initialGraph?: ERGraphData;
}

export function App({ bridge, initialGraph }: AppProps) {
  const fallbackGraph = initialGraph ?? MOCK_ECOMMERCE_GRAPH;
  const [fullGraph, setFullGraph] = useState<ERGraphData>(fallbackGraph);
  const [rootId, setRootId] = useState<string | undefined>(() =>
    resolveRootNodeId(fallbackGraph, fallbackGraph.rootClass),
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!bridge) {
      return;
    }

    let cancelled = false;

    bridge
      .getInitialGraph()
      .then((graph) => {
        if (cancelled) {
          return;
        }
        setFullGraph(graph);
        setRootId((prev) => {
          if (prev && graph.nodes.some((node) => node.id === prev)) {
            return prev;
          }
          return resolveRootNodeId(graph, graph.rootClass);
        });
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        setErrorMessage(error instanceof Error ? error.message : String(error));
      });

    const unsubscribeGraph = bridge.onGraphUpdate((graph) => {
      setFullGraph(graph);
      setRootId((prev) => {
        if (prev && graph.nodes.some((node) => node.id === prev)) {
          return prev;
        }
        return resolveRootNodeId(graph, graph.rootClass);
      });
    });

    const unsubscribeError = bridge.onError?.((err) => {
      setErrorMessage(err);
    });

    return () => {
      cancelled = true;
      unsubscribeGraph();
      unsubscribeError?.();
    };
  }, [bridge]);

  const activeRootId = useMemo(
    () => resolveRootNodeId(fullGraph, rootId ?? fullGraph.rootClass),
    [fullGraph, rootId],
  );

  const visibleGraph = useMemo(
    () => filterClientNeighborhood(fullGraph, activeRootId, expandedIds, showAll),
    [fullGraph, activeRootId, expandedIds, showAll],
  );

  const activeRootName = useMemo(() => {
    const rootNode = fullGraph.nodes.find((node) => node.id === activeRootId);
    return rootNode?.name ?? activeRootId ?? 'None';
  }, [fullGraph, activeRootId]);

  const workspaceLabel = useMemo(() => {
    const firstPath = fullGraph.nodes[0]?.filePath ?? '';
    const parts = firstPath.split('/').filter(Boolean);
    return parts.length >= 2 ? parts[parts.length - 2]! : 'workspace';
  }, [fullGraph]);

  const handleFocusNode = useCallback((nodeId: string) => {
    setRootId(nodeId);
    setExpandedIds(new Set());
    setShowAll(false);
  }, []);

  const handleExpandNode = useCallback((nodeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(nodeId);
      return next;
    });
  }, []);

  const handleResetFocus = useCallback(() => {
    setRootId(resolveRootNodeId(fullGraph, fullGraph.rootClass));
    setExpandedIds(new Set());
    setShowAll(false);
  }, [fullGraph]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-surface text-on-surface">
      {/* Top Workspace Header — FolioIDE */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant bg-surface-container-low px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-sm bg-primary text-on-primary">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-headline text-[21px] font-bold leading-none text-on-surface">
              FolioIDE
            </span>
          </div>

          <span className="text-outline-variant" aria-hidden="true">
            /
          </span>

          <div className="flex items-center gap-1.5">
            <span className="font-label text-[12px] font-semibold text-on-surface-variant">
              {workspaceLabel}
            </span>
            <span className="rounded-sm border border-outline-variant bg-surface-container-high px-1.5 py-0.5 font-mono text-[11px] text-on-surface-variant">
              er-canvas
            </span>
          </div>

          <span className="hidden text-outline-variant md:inline" aria-hidden="true">
            ·
          </span>

          {/* Hierarchical Depth Breadcrumb */}
          <nav
            aria-label="Hierarchy depth breadcrumb"
            className="hidden items-center gap-1.5 md:flex"
          >
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className={`font-mono text-[12px] hover:underline ${
                showAll ? 'font-semibold text-primary' : 'text-on-surface-variant hover:text-primary'
              }`}
            >
              System
            </button>
            {!showAll && (
              <>
                <span className="font-mono text-[12px] text-on-surface-variant">›</span>
                <button
                  type="button"
                  onClick={() => handleFocusNode(activeRootId ?? '')}
                  className="font-mono text-[12px] font-semibold text-primary hover:underline"
                >
                  {activeRootName}
                </button>
              </>
            )}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Status badge */}
          <span
            role="status"
            className="inline-flex items-center gap-1.5 rounded-sm border border-outline-variant bg-secondary-container px-2.5 py-1 text-on-secondary-container"
          >
            <span className="h-2 w-2 rounded-full bg-secondary" />
            <span className="font-label text-[11px] font-semibold tabular-nums">
              {bridge ? 'Live Bridge' : 'Fixture Ready'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => setFitSignal((count) => count + 1)}
            className="inline-flex items-center gap-1.5 rounded-sm border border-outline-variant bg-surface-container-lowest px-2.5 py-1 font-label text-[12px] font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <Maximize2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Fit Canvas</span>
          </button>

          <button
            type="button"
            onClick={handleResetFocus}
            title="Reset focus to default root class"
            className="inline-flex items-center gap-1.5 rounded-sm border border-primary bg-primary px-2.5 py-1 font-label text-[12px] font-semibold text-on-primary transition-colors hover:bg-primary-container"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Focus</span>
          </button>
        </div>
      </header>

      {/* Optional bridge error banner */}
      {errorMessage && (
        <div className="flex items-center justify-between gap-2 border-b border-error/40 bg-error/10 px-4 py-1.5 text-[12px] text-error">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="rounded-sm p-0.5 hover:bg-error/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Infinite Canvas */}
      <main className="min-h-0 flex-1">
        <ERCanvas
          visibleGraph={visibleGraph}
          fullGraph={fullGraph}
          activeRootId={activeRootId}
          activeRootName={activeRootName}
          showAll={showAll}
          onToggleShowAll={setShowAll}
          onFocusNode={handleFocusNode}
          onExpandNode={handleExpandNode}
          fitSignal={fitSignal}
        />
      </main>

      {/* Bottom IDE Status Bar — FolioIDE */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant bg-surface-container px-4 py-1">
        <div className="flex items-center gap-4">
          <span className="font-mono text-[11px] tabular-nums text-on-surface-variant">
            {visibleGraph.nodes.length}/{fullGraph.nodes.length} nodes ·{' '}
            {visibleGraph.edges.length}/{fullGraph.edges.length} edges
          </span>
          <span className="font-label text-[11px] font-medium text-on-surface-variant">
            Java · Read-only Preview (Phase 4)
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden font-mono text-[11px] text-on-surface-variant sm:inline">
            Drag canvas to pan · Scroll to zoom · Click ↳ compartment to inspect
          </span>
          <span className="font-label text-[11px] font-semibold text-secondary">
            Paper Map Synced
          </span>
        </div>
      </footer>
    </div>
  );
}
