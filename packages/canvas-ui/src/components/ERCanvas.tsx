import type { EREdge, ERGraphData } from '@er-canvas/shared-types';
import {
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
  type Edge,
  type NodeTypes,
} from '@xyflow/react';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import {
  computeStaticLayout,
  countHiddenOutgoingNeighbors,
  DEFAULT_NODE_SOURCE_HANDLE,
} from '../utils/neighborhood';
import { ClassERNode, type ClassERFlowNode, type ClassERNodeData } from './ClassERNode';

const nodeTypes: NodeTypes = {
  classERNode: ClassERNode,
};

function edgeStyleForKind(kind: EREdge['kind']): Pick<
  Edge,
  'style' | 'labelStyle' | 'labelBgStyle' | 'markerEnd' | 'type'
> {
  switch (kind) {
    case 'implements':
      return {
        type: 'smoothstep',
        style: {
          stroke: '#4338CA',
          strokeWidth: 2,
          strokeDasharray: '6 4',
        },
        labelStyle: {
          fill: '#3730A3',
          fontSize: 10,
          fontWeight: 600,
          fontFamily: '"Source Code Pro", monospace',
        },
        labelBgStyle: {
          fill: '#E6E4FA',
          stroke: '#4338CA',
          strokeWidth: 0.9,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#4338CA', width: 15, height: 15 },
      };
    case 'extends':
      return {
        type: 'smoothstep',
        style: {
          stroke: '#2E5A44',
          strokeWidth: 2.3,
        },
        labelStyle: {
          fill: '#123021',
          fontSize: 10,
          fontWeight: 600,
          fontFamily: '"Source Code Pro", monospace',
        },
        labelBgStyle: {
          fill: '#CFE8D9',
          stroke: '#2E5A44',
          strokeWidth: 0.9,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#2E5A44', width: 15, height: 15 },
      };
    case 'field_dependency':
      return {
        type: 'smoothstep',
        style: {
          stroke: '#7A4B12',
          strokeWidth: 1.9,
        },
        labelStyle: {
          fill: '#7A4B12',
          fontSize: 10,
          fontWeight: 600,
          fontFamily: '"Source Code Pro", monospace',
        },
        labelBgStyle: {
          fill: '#FBF6EA',
          stroke: '#7A4B12',
          strokeWidth: 0.9,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#7A4B12', width: 14, height: 14 },
      };
  }
}

export interface ERCanvasProps {
  visibleGraph: ERGraphData;
  fullGraph: ERGraphData;
  activeRootId?: string;
  activeRootName: string;
  showAll: boolean;
  onToggleShowAll: (showAll: boolean) => void;
  onFocusNode: (nodeId: string) => void;
  onExpandNode: (nodeId: string) => void;
}

function ZoomHUD({ fitSignal }: { fitSignal: number }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();

  useEffect(() => {
    if (fitSignal === 0) {
      return;
    }
    void fitView({ padding: 0.22, duration: 240 });
  }, [fitSignal, fitView]);

  return (
    <div className="absolute top-4 right-4 z-30 flex items-center gap-1">
      <button
        type="button"
        onClick={() => void fitView({ padding: 0.22, duration: 240 })}
        aria-label="Center infinite canvas"
        title="Fit & center canvas"
        className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface-variant paper-card-shadow transition-colors hover:bg-surface-container-high hover:text-on-surface"
      >
        <Crosshair className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => void zoomOut({ duration: 150 })}
        aria-label="Zoom out"
        title="Zoom out"
        className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface-variant paper-card-shadow transition-colors hover:bg-surface-container-high hover:text-on-surface"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1 font-mono text-[12px] tabular-nums text-on-surface paper-card-shadow">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        onClick={() => void zoomIn({ duration: 150 })}
        aria-label="Zoom in"
        title="Zoom in"
        className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface-variant paper-card-shadow transition-colors hover:bg-surface-container-high hover:text-on-surface"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function ERCanvasInner({
  visibleGraph,
  fullGraph,
  activeRootId,
  activeRootName,
  showAll,
  onToggleShowAll,
  onFocusNode,
  onExpandNode,
  fitSignal,
}: ERCanvasProps & { fitSignal: number }) {
  const { fitView } = useReactFlow();

  const { computedNodes, computedEdges } = useMemo(() => {
    const positions = computeStaticLayout(visibleGraph.nodes, visibleGraph.edges, activeRootId);
    const visibleIds = new Set(visibleGraph.nodes.map((node) => node.id));

    const connectedFieldsByNode = new Map<string, Set<string>>();
    const connectedCompartmentsByNode = new Map<string, Set<string>>();
    const hasDefaultSourceByNode = new Set<string>();

    for (const edge of visibleGraph.edges) {
      if (!edge.sourceHandle) {
        hasDefaultSourceByNode.add(edge.sourceNodeId);
        continue;
      }
      if (edge.kind === 'field_dependency') {
        const set = connectedFieldsByNode.get(edge.sourceNodeId) ?? new Set<string>();
        set.add(edge.sourceHandle);
        connectedFieldsByNode.set(edge.sourceNodeId, set);
      } else if (edge.kind === 'implements') {
        const set = connectedCompartmentsByNode.get(edge.sourceNodeId) ?? new Set<string>();
        set.add(edge.sourceHandle);
        connectedCompartmentsByNode.set(edge.sourceNodeId, set);
      }
    }

    const flowNodes: ClassERFlowNode[] = visibleGraph.nodes.map((erNode) => ({
      id: erNode.id,
      type: 'classERNode',
      position: positions.get(erNode.id) ?? { x: 0, y: 0 },
      data: {
        erNode,
        isRoot: erNode.id === activeRootId,
        connectedFieldIds: Array.from(connectedFieldsByNode.get(erNode.id) ?? []),
        connectedCompartmentIds: Array.from(connectedCompartmentsByNode.get(erNode.id) ?? []),
        hasDefaultSourceEdge: hasDefaultSourceByNode.has(erNode.id),
        hiddenNeighborCount: countHiddenOutgoingNeighbors(fullGraph, erNode.id, visibleIds),
        onFocusNode,
        onExpandNode,
      },
    }));

    const flowEdges: Edge[] = visibleGraph.edges.map((erEdge) => ({
      id: erEdge.id,
      source: erEdge.sourceNodeId,
      sourceHandle: erEdge.sourceHandle ?? DEFAULT_NODE_SOURCE_HANDLE,
      target: erEdge.targetNodeId,
      label: erEdge.label ?? erEdge.kind,
      labelBgPadding: [6, 3],
      ...edgeStyleForKind(erEdge.kind),
    }));

    return { computedNodes: flowNodes, computedEdges: flowEdges };
  }, [visibleGraph, fullGraph, activeRootId, onFocusNode, onExpandNode]);

  const [nodes, setNodes, onNodesChange] = useNodesState<ClassERFlowNode>(computedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(computedEdges);

  useEffect(() => {
    setNodes(computedNodes);
    setEdges(computedEdges);
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: 0.22, duration: 240 });
    });
    return () => cancelAnimationFrame(frame);
  }, [computedNodes, computedEdges, setNodes, setEdges, fitView]);

  return (
    <div className="infinite-paper-grid relative h-full w-full">
      {/* Floating Top-Left HUD — FolioIDE Depth & Mode Controls */}
      <div className="pointer-events-auto absolute top-4 left-4 z-30 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 paper-card-shadow">
          <span className="rounded-sm border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
            {showAll ? 'L1 · ATLAS' : 'L2 · 1-HOP'}
          </span>
          <span className="font-title text-[17px] font-bold leading-none text-on-surface">
            {showAll ? 'Full Module Atlas' : `${activeRootName} Focus`}
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-1 paper-card-shadow">
          <button
            type="button"
            onClick={() => onToggleShowAll(true)}
            className={`rounded-sm px-2 py-0.5 font-label text-[11px] font-semibold transition-colors ${
              showAll
                ? 'border border-outline-variant bg-surface-variant text-primary'
                : 'border border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            L1 All Classes
          </button>
          <button
            type="button"
            onClick={() => onToggleShowAll(false)}
            className={`rounded-sm px-2 py-0.5 font-label text-[11px] font-semibold transition-colors ${
              !showAll
                ? 'border border-outline-variant bg-surface-variant text-primary'
                : 'border border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            L2 1-Hop Focus
          </button>
        </div>
      </div>

      {/* Floating Top-Right HUD — FolioIDE Zoom Controls */}
      <ZoomHUD fitSignal={fitSignal} />

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        fitView
        fitViewOptions={{ padding: 0.22 }}
        minZoom={0.25}
        maxZoom={2}
        proOptions={{ hideAttribution: false }}
      >
        <MiniMap
          pannable
          zoomable
          style={{ width: 168, height: 100, right: 16, bottom: 28 }}
          nodeStrokeWidth={2}
          nodeStrokeColor={(node) => {
            const data = node.data as ClassERNodeData | undefined;
            if (data?.isRoot || data?.erNode.kind === 'interface') {
              return '#4338CA';
            }
            if (data?.erNode.extends) {
              return '#2E5A44';
            }
            return '#7A4B12';
          }}
          nodeColor={(node) => {
            const data = node.data as ClassERNodeData | undefined;
            if (data?.isRoot || data?.erNode.kind === 'interface') {
              return 'rgba(67, 56, 202, 0.24)';
            }
            if (data?.erNode.extends) {
              return 'rgba(46, 90, 68, 0.24)';
            }
            return 'rgba(122, 75, 18, 0.20)';
          }}
          maskColor="rgba(245, 236, 216, 0.55)"
        />
      </ReactFlow>

      {/* Editorial Connector Key */}
      <aside
        aria-label="Connector Legend"
        className="absolute bottom-4 left-4 z-30 flex items-center gap-4 rounded-[6px] border border-outline-variant bg-surface-container-lowest/95 px-3 py-1.5 paper-card-shadow backdrop-blur-sm"
      >
        <span className="font-title text-[14px] font-bold text-on-surface">Connector Key</span>
        <span className="h-3.5 w-px bg-outline-variant/60" />
        <div className="flex items-center gap-1.5 font-label text-[11px] font-medium text-on-surface-variant">
          <span className="inline-block w-5 border-t-2 border-dashed border-primary" />
          <span>implements</span>
        </div>
        <div className="flex items-center gap-1.5 font-label text-[11px] font-medium text-on-surface-variant">
          <span className="inline-block w-5 h-0.5 bg-secondary" />
          <span>extends</span>
        </div>
        <div className="flex items-center gap-1.5 font-label text-[11px] font-medium text-on-surface-variant">
          <span className="inline-block w-5 h-0.5 bg-tertiary" />
          <span>field_dependency</span>
        </div>
      </aside>
    </div>
  );
}

export function ERCanvas(props: ERCanvasProps & { fitSignal?: number }) {
  return (
    <ReactFlowProvider>
      <ERCanvasInner {...props} fitSignal={props.fitSignal ?? 0} />
    </ReactFlowProvider>
  );
}
