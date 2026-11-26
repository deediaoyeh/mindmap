/**
 * XMind-compatible core data model.
 * Mirrors the structure of XMind's `content.json` (`Sheet` -> `rootTopic` -> `children.attached`)
 * so that future `.xmind` import/export can map directly to these types.
 */

export type LayoutDirection =
  | 'map'
  | 'logic-right'
  | 'org-chart'
  | 'tree-chart'
  | 'timeline'
  | 'brace-map';

export interface TopicNotes {
  plain?: {
    content: string;
  };
  realHTML?: {
    content: string;
  };
}

export interface TopicChildren {
  attached?: Topic[];
}

export interface TopicTask {
  priority?: 'P1' | 'P2' | 'P3';
  progress?: number; // 0..100
}

export interface TopicAttachment {
  name: string;
  size: number;
  mimeType?: string;
  dataUrl?: string;
  driveFileId?: string;
  driveUrl?: string;
}

export interface TopicStyle {
  fill?: string;
  border?: string;
  textColor?: string;
  bold?: boolean;
  italic?: boolean;
}

export interface Topic {
  id: string;
  title: string;
  /** Layout mode on the root topic (e.g., balanced mind map vs right-only logic chart). */
  structureClass?: LayoutDirection;
  children?: TopicChildren;
  collapsed?: boolean;
  notes?: TopicNotes;
  labels?: string[];
  href?: string;
  embedUrl?: string;
  todo?: 'todo' | 'done';
  zoneTitle?: string;
  callout?: string;
  comment?: string;
  task?: TopicTask;
  attachment?: TopicAttachment;
  marker?: string;
  sticker?: string;
  illustration?: string;
  imageDataUrl?: string;
  youtubeVideoId?: string;
  equation?: string;
  style?: TopicStyle;
}

export interface Sheet {
  id: string;
  class: 'sheet';
  title: string;
  rootTopic: Topic;
}

export type NodeSide = 'center' | 'left' | 'right' | 'top' | 'bottom';

export interface PositionedNode {
  topic: Topic;
  parentId: string | null;
  depth: number;
  side: NodeSide;
  branchIndex: number;
  /** Top-left X coordinate in canvas space. */
  x: number;
  /** Top-left Y coordinate in canvas space. */
  y: number;
  width: number;
  height: number;
}

export interface LayoutEdge {
  id: string;
  fromId: string;
  toId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  side: 'left' | 'right' | 'top' | 'bottom';
  depth: number;
  branchIndex: number;
  layoutMode?: LayoutDirection | 'ortho-right';
}

export interface LayoutResult {
  nodes: PositionedNode[];
  edges: LayoutEdge[];
}
