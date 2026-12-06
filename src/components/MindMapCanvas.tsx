import React, { useEffect, useMemo, useRef, useState } from 'react';
import { isImageAssetValue } from '../core/assetCatalog';
import {
  getAttachedChildren,
  getInvalidDropTargetIds,
} from '../core/topicTree';
import type {
  LayoutEdge,
  LayoutResult,
  PositionedNode,
  Topic,
  TopicAttachment,
} from '../core/types';

export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

interface MindMapCanvasProps {
  svgElementRef?: React.RefObject<SVGSVGElement | null>;
  rootTopic: Topic;
  layout: LayoutResult;
  selectedId: string;
  selectedIds: string[];
  editingId: string | null;
  viewport: Viewport;
  onViewportChange: React.Dispatch<React.SetStateAction<Viewport>>;
  onSelect: (id: string, additive: boolean) => void;
  onSelectMany: (ids: string[], additive: boolean) => void;
  onStartEdit: (id: string) => void;
  onCommitEdit: (id: string, nextTitle: string) => void;
  onCancelEdit: () => void;
  onToggleCollapse: (id: string) => void;
  onToggleTodo: (id: string) => void;
  onMoveTopics: (sourceIds: string[], targetParentId: string) => void;
  onNodeContextMenu: (id: string, clientX: number, clientY: number) => void;
  onExternalDrop?: (
    targetNodeId: string | null,
    files: File[],
    urlText: string,
  ) => void;
  onOpenImagePreview?: (title: string, dataUrl: string) => void;
  onOpenAttachmentPreview?: (attachment: TopicAttachment) => void;
  onOpenNoteEditor?: (topicId: string) => void;
}

interface DragState {
  candidateId: string;
  startClientX: number;
  startClientY: number;
  active: boolean;
  draggingIds: string[];
  canvasX: number;
  canvasY: number;
  dropTargetId: string | null;
}

const DRAG_THRESHOLD_PX = 6;

function buildBezierPath(edge: LayoutEdge): string {
  if (edge.layoutMode === 'org-chart') {
    const midY = (edge.fromY + edge.toY) / 2;
    return `M ${edge.fromX} ${edge.fromY} L ${edge.fromX} ${midY} L ${edge.toX} ${midY} L ${edge.toX} ${edge.toY}`;
  }
  if (edge.layoutMode === 'tree-chart') {
    return `M ${edge.fromX} ${edge.fromY} L ${edge.fromX} ${edge.toY} L ${edge.toX} ${edge.toY}`;
  }
  if (edge.layoutMode === 'ortho-right') {
    const midX = (edge.fromX + edge.toX) / 2;
    return `M ${edge.fromX} ${edge.fromY} L ${midX} ${edge.fromY} L ${midX} ${edge.toY} L ${edge.toX} ${edge.toY}`;
  }
  if (edge.layoutMode === 'timeline') {
    return `M ${edge.fromX} ${edge.fromY} L ${edge.toX} ${edge.fromY} L ${edge.toX} ${edge.toY}`;
  }
  if (edge.layoutMode === 'brace-map') {
    const midX = edge.fromX + (edge.toX - edge.fromX) * 0.45;
    return `M ${edge.fromX} ${edge.fromY} Q ${midX} ${edge.fromY}, ${midX} ${(edge.fromY + edge.toY) / 2} T ${edge.toX} ${edge.toY}`;
  }
  const dx = Math.abs(edge.toX - edge.fromX) * 0.5;
  const c1x = edge.side === 'right' ? edge.fromX + dx : edge.fromX - dx;
  const c2x = edge.side === 'right' ? edge.toX - dx : edge.toX + dx;
  return `M ${edge.fromX} ${edge.fromY} C ${c1x} ${edge.fromY}, ${c2x} ${edge.toY}, ${edge.toX} ${edge.toY}`;
}

const BRANCH_PALETTE = [
  { main: '#fb7185', soft: '#fff1f2', text: '#ffffff' }, // Coral Red
  { main: '#fb923c', soft: '#fff7ed', text: '#ffffff' }, // Warm Orange
  { main: '#34d399', soft: '#ecfdf5', text: '#064e3b' }, // Fresh Green
  { main: '#2dd4bf', soft: '#f0fdfa', text: '#134e4a' }, // Teal
  { main: '#60a5fa', soft: '#eff6ff', text: '#ffffff' }, // Sky Blue
  { main: '#a78bfa', soft: '#f5f3ff', text: '#ffffff' }, // Violet
];

function getBranchColor(branchIndex: number) {
  return BRANCH_PALETTE[Math.abs(branchIndex) % BRANCH_PALETTE.length];
}

function getNodeColors(
  node: PositionedNode,
  isSelected: boolean,
  isDropTarget: boolean,
  rootTopic?: Topic,
) {
  const palette = getBranchColor(node.branchIndex);

  if (isDropTarget) {
    return {
      fill: '#ecfdf5',
      stroke: '#10b981',
      text: '#065f46',
      strokeWidth: 3,
    };
  }
  const custom = node.topic.style;
  if (custom && (custom.fill || custom.border || custom.textColor)) {
    return {
      fill: custom.fill ?? '#ffffff',
      stroke: isSelected ? '#2563eb' : (custom.border ?? palette.main),
      text: custom.textColor ?? '#1e293b',
      strokeWidth: isSelected ? 2.5 : 1.5,
    };
  }
  if (node.depth === 0) {
    return {
      fill: '#ffffff',
      stroke: isSelected ? '#0ea5e9' : '#38bdf8',
      text: '#0f172a',
      strokeWidth: isSelected ? 3 : 2,
    };
  }
  if (node.depth === 1) {
    return {
      fill: palette.main,
      stroke: isSelected ? '#0f172a' : palette.main,
      text: palette.text,
      strokeWidth: isSelected ? 2.5 : 1.5,
    };
  }
  if (rootTopic?.structureClass === 'timeline' && node.depth >= 2) {
    return {
      fill: isSelected ? palette.soft : 'transparent',
      stroke: isSelected ? '#2563eb' : 'transparent',
      text: '#1e293b',
      strokeWidth: isSelected ? 2 : 1,
    };
  }
  return {
    fill: isSelected ? palette.soft : '#ffffff',
    stroke: isSelected ? '#2563eb' : palette.main,
    text: '#1e293b',
    strokeWidth: isSelected ? 2.2 : 1.2,
  };
}

export const MindMapCanvas: React.FC<MindMapCanvasProps> = ({
  svgElementRef,
  rootTopic,
  layout,
  selectedId,
  selectedIds,
  editingId,
  viewport,
  onViewportChange,
  onSelect,
  onSelectMany,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onToggleCollapse,
  onToggleTodo,
  onMoveTopics,
  onNodeContextMenu,
  onExternalDrop,
  onOpenImagePreview,
  onOpenAttachmentPreview,
  onOpenNoteEditor,
}) => {
  const internalSvgRef = useRef<SVGSVGElement | null>(null);
  const svgRef = svgElementRef ?? internalSvgRef;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [externalHoverId, setExternalHoverId] = useState<string | null>(null);
  const [playingYoutubeId, setPlayingYoutubeId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    additive: boolean;
  } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const panOriginRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
  } | null>(null);
  const touchPointsRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const pinchRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    scale: number;
    vx: number;
    vy: number;
  } | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const invalidDropSet = useMemo(() => {
    if (!dragState?.active) return new Set<string>();
    return getInvalidDropTargetIds(rootTopic, dragState.draggingIds);
  }, [dragState?.active, dragState?.draggingIds, rootTopic]);

  const nodesRef = useRef(layout.nodes);
  nodesRef.current = layout.nodes;

  useEffect(() => {
    if (!editingId) return;
    const target = nodesRef.current.find((n) => n.topic.id === editingId);
    if (target) {
      setDraftTitle(target.topic.title);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [editingId]);

  const clientToCanvas = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - viewport.x) / viewport.scale,
      y: (clientY - rect.top - viewport.y) / viewport.scale,
    };
  };

  const findDropTarget = (
    canvasX: number,
    canvasY: number,
    invalidIds: Set<string>,
  ): string | null => {
    for (const node of layout.nodes) {
      if (invalidIds.has(node.topic.id)) continue;
      if (
        canvasX >= node.x - 6 &&
        canvasX <= node.x + node.width + 6 &&
        canvasY >= node.y - 6 &&
        canvasY <= node.y + node.height + 6
      ) {
        return node.topic.id;
      }
    }
    return null;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const beginPinchIfTwoTouches = () => {
    if (touchPointsRef.current.size !== 2 || !svgRef.current) return false;
    const pts = Array.from(touchPointsRef.current.values());
    const rect = svgRef.current.getBoundingClientRect();
    const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
    const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
    const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
    pinchRef.current = {
      dist,
      midX,
      midY,
      scale: viewport.scale,
      vx: viewport.x,
      vy: viewport.y,
    };
    setIsPanning(false);
    setMarquee(null);
    setDragState(null);
    return true;
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (beginPinchIfTwoTouches()) return;
    }

    if (e.target !== svgRef.current) return;
    if (editingId) {
      onCommitEdit(editingId, draftTitle);
    }

    // Touch single-finger drag, Space+Left, Middle-click, or Right-click on background pans the canvas.
    if (
      e.pointerType === 'touch' ||
      spacePressed ||
      e.button === 1 ||
      e.button === 2
    ) {
      setIsPanning(true);
      panOriginRef.current = {
        x: e.clientX,
        y: e.clientY,
        vx: viewport.x,
        vy: viewport.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Desktop Left-click drag on empty space starts marquee box-selection.
    if (e.button === 0) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      setMarquee({
        startX: pt.x,
        startY: pt.y,
        endX: pt.x,
        endY: pt.y,
        additive: e.ctrlKey || e.metaKey || e.shiftKey,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleNodePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    node: PositionedNode,
  ) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (beginPinchIfTwoTouches()) {
        e.stopPropagation();
        return;
      }
    }
    if (e.button !== 0 || editingId === node.topic.id) return;
    e.stopPropagation();

    if (node.depth === 0) return;

    const canvasPt = clientToCanvas(e.clientX, e.clientY);
    const draggableIds = selectedSet.has(node.topic.id)
      ? selectedIds.filter((id) => id !== 'root')
      : [node.topic.id];

    setDragState({
      candidateId: node.topic.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      active: false,
      draggingIds: draggableIds.length > 0 ? draggableIds : [node.topic.id],
      canvasX: canvasPt.x,
      canvasY: canvasPt.y,
      dropTargetId: null,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch' && touchPointsRef.current.has(e.pointerId)) {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (
        touchPointsRef.current.size === 2 &&
        pinchRef.current &&
        svgRef.current
      ) {
        const pts = Array.from(touchPointsRef.current.values());
        const rect = svgRef.current.getBoundingClientRect();
        const newDist = Math.max(
          10,
          Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
        );
        const newMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const newMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const p = pinchRef.current;
        const nextScale = Math.min(
          5.0,
          Math.max(0.2, p.scale * (newDist / p.dist)),
        );
        const ratio = nextScale / p.scale;
        onViewportChange({
          scale: nextScale,
          x: newMidX - (p.midX - p.vx) * ratio,
          y: newMidY - (p.midY - p.vy) * ratio,
        });
        return;
      }
    }

    if (isPanning && panOriginRef.current) {
      const dx = e.clientX - panOriginRef.current.x;
      const dy = e.clientY - panOriginRef.current.y;
      onViewportChange((prev) => ({
        ...prev,
        x: panOriginRef.current!.vx + dx,
        y: panOriginRef.current!.vy + dy,
      }));
      return;
    }

    if (marquee) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      setMarquee((prev) =>
        prev ? { ...prev, endX: pt.x, endY: pt.y } : null,
      );
      return;
    }

    if (!dragState) return;

    const dist = Math.hypot(
      e.clientX - dragState.startClientX,
      e.clientY - dragState.startClientY,
    );
    const active = dragState.active || dist > DRAG_THRESHOLD_PX;
    if (!active) return;

    if (!dragState.active) {
      try {
        svgRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released.
      }
    }

    const canvasPt = clientToCanvas(e.clientX, e.clientY);
    const invalid = getInvalidDropTargetIds(rootTopic, dragState.draggingIds);
    const dropTargetId = findDropTarget(canvasPt.x, canvasPt.y, invalid);

    setDragState((prev) =>
      prev
        ? {
            ...prev,
            active: true,
            canvasX: canvasPt.x,
            canvasY: canvasPt.y,
            dropTargetId,
          }
        : null,
    );
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.delete(e.pointerId);
      if (touchPointsRef.current.size < 2) {
        pinchRef.current = null;
      }
    }
    if (isPanning) {
      setIsPanning(false);
      panOriginRef.current = null;
    }

    if (marquee) {
      const minX = Math.min(marquee.startX, marquee.endX);
      const maxX = Math.max(marquee.startX, marquee.endX);
      const minY = Math.min(marquee.startY, marquee.endY);
      const maxY = Math.max(marquee.startY, marquee.endY);

      if (maxX - minX > 6 || maxY - minY > 6) {
        const hitIds = layout.nodes
          .filter(
            (n) =>
              n.depth > 0 &&
              n.x + n.width >= minX &&
              n.x <= maxX &&
              n.y + n.height >= minY &&
              n.y <= maxY,
          )
          .map((n) => n.topic.id);

        if (hitIds.length > 0) {
          onSelectMany(hitIds, marquee.additive);
        }
      }
      setMarquee(null);
    }

    if (dragState) {
      if (dragState.active && dragState.dropTargetId) {
        onMoveTopics(dragState.draggingIds, dragState.dropTargetId);
      }
      setDragState(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;

    const rect = svg.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    onViewportChange((prev) => {
      const nextScale = Math.min(5.0, Math.max(0.2, prev.scale * zoomFactor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cursorX - (cursorX - prev.x) * ratio,
        y: cursorY - (cursorY - prev.y) * ratio,
      };
    });
  };

  const draggingSet = useMemo(
    () =>
      dragState?.active ? new Set(dragState.draggingIds) : new Set<string>(),
    [dragState?.active, dragState?.draggingIds],
  );

  // Compute bounding boxes for any node that has a Zone / Boundary (`zoneTitle`).
  const zones = useMemo(() => {
    const nodeById = new Map(layout.nodes.map((n) => [n.topic.id, n]));
    const childrenByParent = new Map<string, string[]>();
    for (const n of layout.nodes) {
      if (!n.parentId) continue;
      const list = childrenByParent.get(n.parentId) ?? [];
      list.push(n.topic.id);
      childrenByParent.set(n.parentId, list);
    }

    const collectSubtreeNodes = (rootId: string): PositionedNode[] => {
      const result: PositionedNode[] = [];
      const queue = [rootId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const node = nodeById.get(cur);
        if (node) result.push(node);
        for (const cid of childrenByParent.get(cur) ?? []) {
          queue.push(cid);
        }
      }
      return result;
    };

    return layout.nodes
      .filter((n) => Boolean(n.topic.zoneTitle))
      .map((n) => {
        const subtree = collectSubtreeNodes(n.topic.id);
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const s of subtree) {
          minX = Math.min(minX, s.x);
          minY = Math.min(minY, s.y);
          maxX = Math.max(maxX, s.x + s.width);
          maxY = Math.max(maxY, s.y + s.height);
        }
        return {
          id: n.topic.id,
          title: n.topic.zoneTitle!,
          x: minX - 14,
          y: minY - 24,
          width: maxX - minX + 28,
          height: maxY - minY + 38,
        };
      });
  }, [layout.nodes]);

  const dragGhostLabel = useMemo(() => {
    if (!dragState?.active) return '';
    if (dragState.draggingIds.length > 1) {
      return `移動 ${dragState.draggingIds.length} 個節點`;
    }
    const found = layout.nodes.find(
      (n) => n.topic.id === dragState.draggingIds[0],
    );
    return found?.topic.title ?? '移動節點';
  }, [dragState, layout.nodes]);

  return (
    <svg
      ref={svgRef}
      className={`mindmap-canvas ${spacePressed ? 'is-space-panning' : ''} ${isPanning ? 'is-panning' : ''} ${marquee ? 'is-marquee' : ''} ${dragState?.active ? 'is-dragging-node' : ''}`}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onDragOver={(e) => {
        if (!onExternalDrop) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        const pt = clientToCanvas(e.clientX, e.clientY);
        const hit = findDropTarget(pt.x, pt.y, new Set());
        setExternalHoverId(hit);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setExternalHoverId(null);
        }
      }}
      onDrop={(e) => {
        if (!onExternalDrop) return;
        e.preventDefault();
        const pt = clientToCanvas(e.clientX, e.clientY);
        const hit = findDropTarget(pt.x, pt.y, new Set());
        setExternalHoverId(null);
        const files = Array.from(e.dataTransfer.files ?? []);
        const uriList =
          e.dataTransfer.getData('text/uri-list') ||
          e.dataTransfer.getData('text/plain') ||
          '';
        onExternalDrop(hit, files, uriList);
      }}
      onContextMenu={(e) => {
        if (e.target === svgRef.current) e.preventDefault();
      }}
    >
      <g
        transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.scale})`}
      >
        {/* Zones / Boundaries */}
        <g className="mindmap-zones">
          {zones.map((z) => (
            <g key={`zone-${z.id}`}>
              <rect
                x={z.x}
                y={z.y}
                width={z.width}
                height={z.height}
                rx={14}
                fill="rgba(59, 130, 246, 0.06)"
                stroke="#3b82f6"
                strokeWidth={1.6}
                strokeDasharray="6 4"
              />
              <rect
                x={z.x + 10}
                y={z.y - 10}
                width={Math.max(52, z.title.length * 12 + 16)}
                height={20}
                rx={6}
                fill="#3b82f6"
              />
              <text
                x={z.x + 18}
                y={z.y}
                dominantBaseline="central"
                fill="#ffffff"
                fontSize={11}
                fontWeight={600}
              >
                {z.title}
              </text>
            </g>
          ))}
        </g>

        {/* Edges */}
        <g className="mindmap-edges">
          {layout.edges.map((edge) => (
            <path
              key={edge.id}
              d={buildBezierPath(edge)}
              fill="none"
              stroke={getBranchColor(edge.branchIndex).main}
              strokeWidth={edge.depth === 1 ? 2.4 : 1.6}
              strokeLinecap="round"
              opacity={draggingSet.has(edge.toId) ? 0.3 : 0.85}
            />
          ))}
        </g>

        {/* Nodes */}
        <g className="mindmap-nodes">
          {layout.nodes.map((node) => {
            const isSelected =
              node.topic.id === selectedId || selectedSet.has(node.topic.id);
            const isEditing = node.topic.id === editingId;
            const isDropTarget =
              (dragState?.active === true &&
                dragState.dropTargetId === node.topic.id &&
                !invalidDropSet.has(node.topic.id)) ||
              externalHoverId === node.topic.id;
            const isBeingDragged = draggingSet.has(node.topic.id);

            const colors = getNodeColors(node, isSelected, isDropTarget, rootTopic);
            const hasChildren = getAttachedChildren(node.topic).length > 0;
            const fontSize = node.depth === 0 ? 16 : node.depth === 1 ? 14 : 13;

            const toggleX =
              node.side === 'left' ? node.x - 10 : node.x + node.width + 10;
            const toggleY = node.y + node.height / 2;

            return (
              <g
                key={node.topic.id}
                className="mindmap-node"
                opacity={isBeingDragged ? 0.4 : 1}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                onContextMenu={(e) => {
                  // On macOS, Ctrl+Left-Click triggers contextmenu; prevent it and toggle selection instead.
                  if (e.ctrlKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelect(node.topic.id, true);
                    return;
                  }
                  e.preventDefault();
                  e.stopPropagation();
                  onSelect(node.topic.id, false);
                  onNodeContextMenu(node.topic.id, e.clientX, e.clientY);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(node.topic.id, e.ctrlKey || e.metaKey);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onStartEdit(node.topic.id);
                }}
              >
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.width}
                  height={node.height}
                  rx={node.depth === 0 ? 12 : 8}
                  fill={colors.fill}
                  stroke={colors.stroke}
                  strokeWidth={colors.strokeWidth}
                  strokeDasharray={isDropTarget ? '5 3' : undefined}
                />

                {isEditing ? (
                  <foreignObject
                    x={node.x + 4}
                    y={node.y + 4}
                    width={node.width - 8}
                    height={node.height - 8}
                  >
                    <input
                      ref={inputRef}
                      className="node-inline-input"
                      value={draftTitle}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onBlur={() => onCommitEdit(node.topic.id, draftTitle)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          onCommitEdit(node.topic.id, draftTitle);
                        } else if (e.key === 'Escape') {
                          onCancelEdit();
                        }
                      }}
                    />
                  </foreignObject>
                ) : (
                  <>
                    {/* Local Image thumbnail above node (double-click for 1:1 original size) */}
                    {node.topic.imageDataUrl && (
                      <g
                        transform={`translate(${node.x}, ${node.y - 68})`}
                        style={{ cursor: 'zoom-in' }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onOpenImagePreview?.(
                            node.topic.title,
                            node.topic.imageDataUrl!,
                          );
                        }}
                      >
                        <title>雙擊放大至原始尺寸（支援複製與下載）</title>
                        <rect
                          x={0}
                          y={0}
                          width={108}
                          height={62}
                          rx={8}
                          fill="#ffffff"
                          stroke="#cbd5e1"
                          strokeWidth={1.2}
                        />
                        <image
                          href={node.topic.imageDataUrl}
                          x={2}
                          y={2}
                          width={104}
                          height={58}
                          preserveAspectRatio="xMidYMid slice"
                        />
                      </g>
                    )}

                    {/* YouTube Video Card / Inline Player */}
                    {node.topic.youtubeVideoId && (
                      <g
                        transform={`translate(${node.x + (node.topic.imageDataUrl ? 114 : 0)}, ${playingYoutubeId === node.topic.id ? node.y - 144 : node.y - 68})`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {playingYoutubeId === node.topic.id ? (
                          <foreignObject x={0} y={0} width={240} height={138}>
                            <div className="youtube-player-box">
                              <iframe
                                width="240"
                                height="135"
                                src={`https://www.youtube-nocookie.com/embed/${node.topic.youtubeVideoId}?autoplay=1`}
                                title="YouTube video"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                style={{ border: 'none', borderRadius: 8 }}
                              />
                              <button
                                type="button"
                                className="youtube-close-btn"
                                onClick={() => setPlayingYoutubeId(null)}
                              >
                                ✕
                              </button>
                            </div>
                          </foreignObject>
                        ) : (
                          <g
                            style={{ cursor: 'pointer' }}
                            onClick={() => setPlayingYoutubeId(node.topic.id)}
                          >
                            <rect
                              x={0}
                              y={0}
                              width={112}
                              height={62}
                              rx={8}
                              fill="#0f172a"
                              stroke="#cbd5e1"
                              strokeWidth={1.2}
                            />
                            <image
                              href={`https://i.ytimg.com/vi/${node.topic.youtubeVideoId}/hqdefault.jpg`}
                              x={2}
                              y={2}
                              width={108}
                              height={58}
                              preserveAspectRatio="xMidYMid slice"
                            />
                            <circle cx={56} cy={31} r={13} fill="rgba(220, 38, 38, 0.92)" />
                            <polygon points="53,25 53,37 63,31" fill="#ffffff" />
                          </g>
                        )}
                      </g>
                    )}

                    {/* Callout bubble above-right of node */}
                    {node.topic.callout && (
                      <g
                        transform={`translate(${node.x + node.width - 16}, ${node.y - 28})`}
                        style={{ pointerEvents: 'none' }}
                      >
                        <rect
                          x={0}
                          y={0}
                          width={Math.max(64, node.topic.callout.length * 12 + 16)}
                          height={22}
                          rx={8}
                          fill="#fef08a"
                          stroke="#eab308"
                          strokeWidth={1.2}
                        />
                        <text
                          x={8}
                          y={11}
                          dominantBaseline="central"
                          fill="#854d0e"
                          fontSize={11}
                          fontWeight={500}
                        >
                          {node.topic.callout}
                        </text>
                      </g>
                    )}

                    {/* Todo checkbox */}
                    {node.topic.todo && (
                      <g
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTodo(node.topic.id);
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={node.x + 10}
                          y={node.y + node.height / 2 - 7}
                          width={14}
                          height={14}
                          rx={3}
                          fill={
                            node.topic.todo === 'done' ? '#10b981' : '#ffffff'
                          }
                          stroke={
                            node.topic.todo === 'done' ? '#10b981' : '#64748b'
                          }
                          strokeWidth={1.5}
                        />
                        {node.topic.todo === 'done' && (
                          <text
                            x={node.x + 17}
                            y={node.y + node.height / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontSize={10}
                            fontWeight={700}
                            style={{ pointerEvents: 'none' }}
                          >
                            ✓
                          </text>
                        )}
                      </g>
                    )}

                    {/* Marker / Sticker / Illustration icons (supports SVG data URLs & emojis) */}
                    {(() => {
                      const badges = [
                        node.topic.marker,
                        node.topic.sticker,
                        node.topic.illustration,
                      ].filter((b): b is string => Boolean(b));
                      const baseX = node.x + (node.topic.todo ? 30 : 10);
                      return (
                        <>
                          {badges.map((b, bIdx) => {
                            const bx = baseX + bIdx * 22;
                            return isImageAssetValue(b) ? (
                              <image
                                key={bIdx}
                                href={b}
                                x={bx}
                                y={node.y + node.height / 2 - 10}
                                width={20}
                                height={20}
                                style={{ pointerEvents: 'none' }}
                              />
                            ) : (
                              <text
                                key={bIdx}
                                x={bx + 2}
                                y={node.y + node.height / 2}
                                dominantBaseline="central"
                                fontSize={14}
                                style={{
                                  userSelect: 'none',
                                  pointerEvents: 'none',
                                }}
                              >
                                {b}
                              </text>
                            );
                          })}

                          <text
                            x={
                              node.x +
                              node.width / 2 +
                              (node.topic.todo ? 8 : 0) +
                              badges.length * 10
                            }
                            y={node.y + node.height / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={colors.text}
                            fontSize={fontSize}
                            fontWeight={
                              node.topic.style?.bold
                                ? 700
                                : node.depth === 0
                                  ? 700
                                  : node.depth === 1
                                    ? 600
                                    : 400
                            }
                            fontStyle={
                              node.topic.style?.italic ? 'italic' : 'normal'
                            }
                            textDecoration={
                              node.topic.todo === 'done'
                                ? 'line-through'
                                : undefined
                            }
                            style={{ userSelect: 'none', pointerEvents: 'none' }}
                          >
                            {node.topic.title}
                          </text>
                        </>
                      );
                    })()}

                    {/* Compact metadata strip below node */}
                    {(node.topic.notes?.plain?.content ||
                      node.topic.notes?.realHTML?.content ||
                      node.topic.comment ||
                      node.topic.task ||
                      node.topic.href ||
                      node.topic.embedUrl ||
                      node.topic.attachment ||
                      node.topic.equation ||
                      (node.topic.labels && node.topic.labels.length > 0)) && (
                      <g transform={`translate(${node.x}, ${node.y + node.height + 4})`}>
                        <foreignObject x={0} y={0} width={280} height={54}>
                          <div className="node-meta-strip">
                            {node.topic.task && (
                              <span className="node-meta-pill task">
                                {node.topic.task.priority ?? 'P2'}{' '}
                                {node.topic.task.progress ?? 0}%
                              </span>
                            )}
                            {(node.topic.notes?.plain?.content ||
                              node.topic.notes?.realHTML?.content) && (
                              <button
                                type="button"
                                className="node-meta-pill link"
                                style={{ cursor: 'pointer' }}
                                title="點擊開啟 HTML 筆記檢視 / 編輯器"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenNoteEditor?.(node.topic.id);
                                }}
                              >
                                📝{' '}
                                {(
                                  node.topic.notes?.plain?.content ?? 'HTML 筆記'
                                ).slice(0, 22)}
                              </button>
                            )}
                            {node.topic.comment && (
                              <span
                                className="node-meta-pill"
                                title={node.topic.comment}
                              >
                                💬 {node.topic.comment}
                              </span>
                            )}
                            {node.topic.href && (
                              <a
                                className="node-meta-pill link"
                                href={node.topic.href}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                              >
                                🔗 連結
                              </a>
                            )}
                            {node.topic.embedUrl && (
                              <a
                                className="node-meta-pill embed"
                                href={node.topic.embedUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                              >
                                🌐{' '}
                                {(() => {
                                  try {
                                    return new URL(node.topic.embedUrl).hostname;
                                  } catch {
                                    return node.topic.embedUrl;
                                  }
                                })()}
                              </a>
                            )}
                            {node.topic.attachment && (
                              <button
                                type="button"
                                className="node-meta-pill link"
                                style={{ cursor: 'pointer' }}
                                title="點擊開啟預覽或下載檔案"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenAttachmentPreview?.(
                                    node.topic.attachment!,
                                  );
                                }}
                              >
                                {node.topic.attachment.driveUrl ? '☁️📎' : '📎'}{' '}
                                {node.topic.attachment.name}
                              </button>
                            )}
                            {node.topic.equation && (
                              <span className="node-meta-pill equation">
                                √x {node.topic.equation}
                              </span>
                            )}
                            {node.topic.labels &&
                              node.topic.labels.map((lbl) => (
                                <span key={lbl} className="node-meta-pill label">
                                  🏷 {lbl}
                                </span>
                              ))}
                          </div>
                        </foreignObject>
                      </g>
                    )}
                  </>
                )}

                {hasChildren && node.depth > 0 && (
                  <g
                    className="collapse-badge"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCollapse(node.topic.id);
                    }}
                  >
                    <circle
                      cx={toggleX}
                      cy={toggleY}
                      r={8}
                      fill="#ffffff"
                      stroke="#94a3b8"
                      strokeWidth={1.2}
                    />
                    <text
                      x={toggleX}
                      y={toggleY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={11}
                      fill="#475569"
                      style={{ userSelect: 'none', pointerEvents: 'none' }}
                    >
                      {node.topic.collapsed
                        ? getAttachedChildren(node.topic).length
                        : '−'}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Marquee Box-Selection Rectangle */}
        {marquee && (
          <rect
            x={Math.min(marquee.startX, marquee.endX)}
            y={Math.min(marquee.startY, marquee.endY)}
            width={Math.abs(marquee.endX - marquee.startX)}
            height={Math.abs(marquee.endY - marquee.startY)}
            fill="rgba(37, 99, 235, 0.08)"
            stroke="#2563eb"
            strokeWidth={1.5 / viewport.scale}
            strokeDasharray={`${5 / viewport.scale} ${3 / viewport.scale}`}
            rx={4}
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* Floating drag ghost */}
        {dragState?.active && (
          <g
            transform={`translate(${dragState.canvasX + 12}, ${dragState.canvasY - 16})`}
            style={{ pointerEvents: 'none' }}
          >
            <rect
              x={0}
              y={0}
              width={Math.max(110, dragGhostLabel.length * 13 + 24)}
              height={32}
              rx={8}
              fill={dragState.dropTargetId ? '#10b981' : '#2563eb'}
              opacity={0.92}
            />
            <text
              x={12}
              y={16}
              dominantBaseline="central"
              fill="#ffffff"
              fontSize={13}
              fontWeight={500}
            >
              {dragGhostLabel}
            </text>
          </g>
        )}
      </g>
    </svg>
  );
};
