import type { ERCompartment, ERNode } from '@er-canvas/shared-types';
import { Handle, Position, useUpdateNodeInternals, type Node, type NodeProps } from '@xyflow/react';
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  FileCode2,
  GitBranch,
  Plus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { highlightJava } from '../utils/highlightJava';
import { DEFAULT_NODE_SOURCE_HANDLE } from '../utils/neighborhood';

export interface ClassERNodeData extends Record<string, unknown> {
  erNode: ERNode;
  isRoot: boolean;
  connectedFieldIds: string[];
  connectedCompartmentIds: string[];
  hasDefaultSourceEdge: boolean;
  hiddenNeighborCount: number;
  onFocusNode: (nodeId: string) => void;
  onExpandNode: (nodeId: string) => void;
}

export type ClassERFlowNode = Node<ClassERNodeData, 'classERNode'>;

function visibilitySymbol(visibility: string): { symbol: string; title: string; color: string } {
  switch (visibility) {
    case 'public':
      return { symbol: '+', title: 'public', color: 'text-secondary' };
    case 'private':
      return { symbol: '-', title: 'private', color: 'text-error' };
    case 'protected':
      return { symbol: '#', title: 'protected', color: 'text-tertiary' };
    default:
      return { symbol: '~', title: 'package-private', color: 'text-outline-variant' };
  }
}

function shortFilePath(filePath: string): string {
  const parts = filePath.split('/');
  if (parts.length <= 2) {
    return filePath;
  }
  return parts.slice(-2).join('/');
}

function CompartmentAccordion({
  compartment,
  isOpen,
  isConnected,
  onToggle,
}: {
  compartment: ERCompartment;
  isOpen: boolean;
  isConnected: boolean;
  onToggle: () => void;
}) {
  const isInterface = compartment.kind === 'interface';

  return (
    <div
      className={`rounded-sm border transition-colors ${
        isInterface
          ? 'border-primary/40 bg-surface-container-low mini-paper-grid'
          : 'border-outline-variant/80 bg-surface-container-low mini-paper-grid'
      }`}
    >
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={onToggle}
          className="nodrag flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left transition-colors hover:bg-surface-container-high/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          aria-expanded={isOpen}
        >
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
          )}
          <span
            className={`truncate font-mono text-[11px] font-medium ${
              isInterface ? 'text-primary' : 'text-on-surface'
            }`}
          >
            {isInterface ? `↳ ${compartment.label}` : `↳ ${compartment.label}`}
          </span>
          <span
            className={`ml-auto shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
              isInterface
                ? 'border-primary/30 bg-surface-variant text-primary'
                : 'border-outline-variant/70 bg-surface-container-lowest text-on-surface-variant'
            }`}
          >
            {compartment.methods.length}
          </span>
        </button>

        {/* Source handle positioned on the outer card edge for clean edge attachment */}
        <Handle
          id={compartment.id}
          type="source"
          position={Position.Right}
          className={`!h-2.5 !w-2.5 !border-2 !border-surface-container-lowest ${
            isConnected ? '!bg-primary' : '!bg-outline-variant/60 opacity-45'
          }`}
          style={{ right: -12 }}
        />
      </div>

      {isOpen && (
        <div className="space-y-1.5 border-t border-outline-variant/60 p-2">
          {compartment.methods.map((method) => (
            <div
              key={method.id}
              className="nodrag nopan rounded-sm border border-outline-variant/80 bg-surface-container-lowest"
            >
              <div className="flex items-center justify-between gap-2 border-b border-outline-variant/50 bg-surface-container-low/60 px-2 py-1">
                <span
                  className="truncate font-mono text-[11px] font-medium text-on-surface"
                  title={method.signature}
                >
                  {method.signature}
                </span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-on-surface-variant">
                  L{method.range.startLine}
                  {method.range.endLine > method.range.startLine
                    ? `–L${method.range.endLine}`
                    : ''}
                </span>
              </div>
              <pre className="er-code-scroll max-h-56 overflow-auto px-2.5 py-2 font-mono text-[11px] leading-[1.45] text-on-surface select-text">
                <code>{highlightJava(method.code)}</code>
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClassERNode({ data }: NodeProps<ClassERFlowNode>) {
  const {
    erNode,
    isRoot,
    connectedFieldIds,
    connectedCompartmentIds,
    hasDefaultSourceEdge,
    hiddenNeighborCount,
    onFocusNode,
    onExpandNode,
  } = data;

  const [expandedCompartments, setExpandedCompartments] = useState<Record<string, boolean>>({});
  const updateNodeInternals = useUpdateNodeInternals();

  useEffect(() => {
    updateNodeInternals(erNode.id);
  }, [erNode.id, expandedCompartments, updateNodeInternals]);

  const isInterface = erNode.kind === 'interface';
  const connectedFields = new Set(connectedFieldIds);
  const connectedCompartments = new Set(connectedCompartmentIds);

  const toggleCompartment = (compartmentId: string) => {
    setExpandedCompartments((prev) => ({
      ...prev,
      [compartmentId]: !prev[compartmentId],
    }));
  };

  return (
    <article
      className={`w-[336px] rounded-[6px] bg-surface-container-lowest paper-card-shadow transition-colors ${
        isRoot
          ? 'border-2 border-primary'
          : isInterface
            ? 'border border-primary/60 hover:border-primary'
            : 'border border-outline-variant hover:border-outline'
      }`}
    >
      {/* Editorial Card Header */}
      <header
        className={`relative rounded-t-[5px] border-b border-outline-variant px-3 py-2.5 ${
          isRoot || isInterface ? 'bg-surface-variant' : 'bg-surface-container-low'
        }`}
      >
        <Handle
          type="target"
          position={Position.Left}
          className="!h-2.5 !w-2.5 !border-2 !border-surface-container-lowest !bg-outline"
        />

        <Handle
          id={DEFAULT_NODE_SOURCE_HANDLE}
          type="source"
          position={Position.Right}
          className={`!h-2.5 !w-2.5 !border-2 !border-surface-container-lowest ${
            hasDefaultSourceEdge ? '!bg-secondary' : '!bg-outline-variant/60 opacity-45'
          }`}
        />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  isInterface ? 'bg-primary' : erNode.extends ? 'bg-secondary' : 'bg-tertiary'
                }`}
              />
              <span
                className={`rounded-sm border px-1.5 py-0.5 font-label text-[10px] font-semibold uppercase tracking-wider ${
                  isInterface
                    ? 'border-primary/35 bg-primary/10 text-primary'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant'
                }`}
              >
                {erNode.kind}
              </span>
              {isRoot && (
                <span className="rounded-sm border border-primary/40 bg-primary text-on-primary px-1.5 py-0.5 font-mono text-[10px] font-medium">
                  focus
                </span>
              )}
            </div>
            <h3
              className="mt-1 truncate font-title text-[20px] font-bold leading-tight text-on-surface"
              title={erNode.id}
            >
              {erNode.name}
            </h3>
          </div>

          <div className="nodrag flex shrink-0 items-center gap-1">
            {hiddenNeighborCount > 0 && (
              <button
                type="button"
                onClick={() => onExpandNode(erNode.id)}
                title={`Expand ${hiddenNeighborCount} hidden neighbor(s)`}
                className="inline-flex items-center gap-0.5 rounded-sm border border-tertiary/50 bg-tertiary-container px-1.5 py-1 font-mono text-[10px] font-semibold text-tertiary transition-colors hover:bg-surface-container-high"
              >
                <Plus className="h-3 w-3" />
                {hiddenNeighborCount}
              </button>
            )}
            <button
              type="button"
              onClick={() => onFocusNode(erNode.id)}
              title={`Focus 1-hop neighborhood on ${erNode.name}`}
              className={`rounded-sm border p-1 transition-colors ${
                isRoot
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-primary hover:text-primary'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant">
          <FileCode2 className="h-3 w-3 shrink-0 text-outline-variant" />
          <span className="truncate" title={erNode.filePath}>
            {shortFilePath(erNode.filePath)}
          </span>
        </div>

        {erNode.extends && (
          <div className="mt-1.5 inline-flex items-center gap-1 rounded-sm border border-secondary/35 bg-secondary-container px-1.5 py-0.5 font-mono text-[11px] font-medium text-on-secondary-container">
            <GitBranch className="h-3 w-3 shrink-0 text-secondary" />
            <span>extends {erNode.extends}</span>
          </div>
        )}
      </header>

      {/* Body: Fields & Nested Method Compartments */}
      <div className="flex flex-col gap-2 p-2.5">
        {erNode.fields.length > 0 && (
          <div className="rounded-sm border border-outline-variant/80 bg-surface-container-low/70 py-1">
            <div className="px-2.5 pb-1 font-label text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Fields
            </div>
            <div>
              {erNode.fields.map((field) => {
                const vis = visibilitySymbol(field.visibility);
                const isConnected = connectedFields.has(field.id);
                return (
                  <div
                    key={field.id}
                    className="relative flex items-center gap-2 px-2.5 py-1 font-mono text-[11px] transition-colors hover:bg-surface-container-high/55"
                  >
                    <span className={`w-2.5 text-center font-bold ${vis.color}`} title={vis.title}>
                      {vis.symbol}
                    </span>
                    <span className="truncate font-medium text-on-surface" title={field.name}>
                      {field.name}
                    </span>
                    <span className="ml-auto truncate font-medium text-tertiary" title={field.type}>
                      {field.type}
                    </span>
                    <Handle
                      id={field.id}
                      type="source"
                      position={Position.Right}
                      className={`!h-2.5 !w-2.5 !border-2 !border-surface-container-lowest ${
                        isConnected ? '!bg-tertiary' : '!bg-outline-variant/60 opacity-45'
                      }`}
                      style={{ right: -12 }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Nested Compartments */}
        {erNode.compartments.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            {erNode.compartments.map((compartment) => (
              <CompartmentAccordion
                key={compartment.id}
                compartment={compartment}
                isOpen={Boolean(expandedCompartments[compartment.id])}
                isConnected={connectedCompartments.has(compartment.id)}
                onToggle={() => toggleCompartment(compartment.id)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-sm border border-dashed border-outline-variant/70 px-2.5 py-2 font-body text-[11px] italic text-on-surface-variant">
            No declared methods
          </div>
        )}
      </div>
    </article>
  );
}
