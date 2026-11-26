import React from 'react';
import { isImageAssetValue } from '../core/assetCatalog';
import { getAttachedChildren } from '../core/topicTree';
import type { Topic } from '../core/types';

interface OutlinerViewProps {
  rootTopic: Topic;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onToggleCollapse: (id: string) => void;
  onToggleTodo: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onAddSibling: (targetId: string) => void;
  onDelete: (targetId: string) => void;
}

interface OutlineRowProps {
  topic: Topic;
  depth: number;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onToggleCollapse: (id: string) => void;
  onToggleTodo: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onAddSibling: (targetId: string) => void;
  onDelete: (targetId: string) => void;
}

const OutlineRow: React.FC<OutlineRowProps> = ({
  topic,
  depth,
  selectedId,
  onSelect,
  onUpdateTitle,
  onToggleCollapse,
  onToggleTodo,
  onAddChild,
  onAddSibling,
  onDelete,
}) => {
  const children = getAttachedChildren(topic);
  const hasChildren = children.length > 0;
  const isSelected = topic.id === selectedId;

  return (
    <div className="outliner-branch">
      <div
        className={`outliner-row ${isSelected ? 'selected' : ''}`}
        style={{ paddingLeft: `${depth * 24 + 8}px` }}
        onClick={() => onSelect(topic.id)}
      >
        {hasChildren ? (
          <button
            type="button"
            className="outliner-fold-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(topic.id);
            }}
          >
            {topic.collapsed ? '▸' : '▾'}
          </button>
        ) : (
          <span className="outliner-bullet">•</span>
        )}

        {topic.todo && (
          <input
            type="checkbox"
            checked={topic.todo === 'done'}
            onChange={() => onToggleTodo(topic.id)}
          />
        )}

        {[topic.marker, topic.sticker, topic.illustration]
          .filter((b): b is string => Boolean(b))
          .map((b, i) =>
            isImageAssetValue(b) ? (
              <img key={i} src={b} alt="" width={18} height={18} />
            ) : (
              <span key={i} className="outliner-icon">
                {b}
              </span>
            ),
          )}

        <input
          className={`outliner-input ${topic.todo === 'done' ? 'done' : ''}`}
          value={topic.title}
          onFocus={() => onSelect(topic.id)}
          onChange={(e) => onUpdateTitle(topic.id, e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              onAddSibling(topic.id);
            } else if (e.key === 'Tab') {
              e.preventDefault();
              onAddChild(topic.id);
            }
          }}
        />

        <div className="outliner-row-actions">
          <button
            type="button"
            className="outliner-mini-btn"
            data-tooltip="新增子項 (Tab)"
            onClick={(e) => {
              e.stopPropagation();
              onAddChild(topic.id);
            }}
          >
            +子項
          </button>
          <button
            type="button"
            className="outliner-mini-btn danger"
            data-tooltip="刪除"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(topic.id);
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {hasChildren && !topic.collapsed && (
        <div className="outliner-children">
          {children.map((c) => (
            <OutlineRow
              key={c.id}
              topic={c}
              depth={depth + 1}
              selectedId={selectedId}
              onSelect={onSelect}
              onUpdateTitle={onUpdateTitle}
              onToggleCollapse={onToggleCollapse}
              onToggleTodo={onToggleTodo}
              onAddChild={onAddChild}
              onAddSibling={onAddSibling}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const OutlinerView: React.FC<OutlinerViewProps> = ({
  rootTopic,
  selectedId,
  onSelect,
  onUpdateTitle,
  onToggleCollapse,
  onToggleTodo,
  onAddChild,
  onAddSibling,
  onDelete,
}) => {
  const topChildren = getAttachedChildren(rootTopic);

  return (
    <div className="outliner-container">
      <div className="outliner-paper">
        <div className="outliner-root-row">
          <input
            className="outliner-root-input"
            value={rootTopic.title}
            onChange={(e) => onUpdateTitle(rootTopic.id, e.target.value)}
          />
          <button
            type="button"
            className="toolbar-btn"
            onClick={() => onAddChild(rootTopic.id)}
          >
            + 新增主分支
          </button>
        </div>

        <div className="outliner-tree">
          {topChildren.length === 0 ? (
            <div className="field-hint">
              尚無分支主題，點擊右上「+ 新增主分支」開始撰寫大綱。
            </div>
          ) : (
            topChildren.map((child) => (
              <OutlineRow
                key={child.id}
                topic={child}
                depth={0}
                selectedId={selectedId}
                onSelect={onSelect}
                onUpdateTitle={onUpdateTitle}
                onToggleCollapse={onToggleCollapse}
                onToggleTodo={onToggleTodo}
                onAddChild={onAddChild}
                onAddSibling={onAddSibling}
                onDelete={onDelete}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};
