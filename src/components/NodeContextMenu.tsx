import React, { useState } from 'react';

export interface NodeContextMenuProps {
  x: number;
  y: number;
  nodeId: string;
  isRoot: boolean;
  hasChildren: boolean;
  isCollapsed: boolean;
  hasClipboard: boolean;
  onClose: () => void;
  // Insert actions
  onInsertZone: () => void;
  onInsertNote: () => void;
  onInsertLabel: () => void;
  onToggleTodo: () => void;
  onInsertTask: () => void;
  onInsertLink: () => void;
  onInsertEmbedLink: () => void;
  onInsertCallout: () => void;
  onInsertComment: () => void;
  onInsertAttachment: () => void;
  onPickSticker: (sticker: string) => void;
  onPickIllustration: (illustration: string) => void;
  onInsertImage: () => void;
  onInsertYouTube: () => void;
  onInsertEquation: () => void;
  // AI actions
  onGrowIdeas: () => void;
  onWorkBreakdown: () => void;
  onExplainTopic: () => void;
  // Edit & structure actions
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDeleteSingle: () => void;
  onToggleCollapse: () => void;
  onUnfoldAll: () => void;
  onShowBranchOnly: () => void;
  onNewSheetFromTopic: () => void;
}

export const NodeContextMenu: React.FC<NodeContextMenuProps> = ({
  x,
  y,
  isRoot,
  hasChildren,
  isCollapsed,
  hasClipboard,
  onClose,
  onInsertZone,
  onInsertNote,
  onInsertLabel,
  onToggleTodo,
  onInsertTask,
  onInsertLink,
  onInsertEmbedLink,
  onInsertCallout,
  onInsertComment,
  onInsertAttachment,
  onPickSticker,
  onPickIllustration,
  onInsertImage,
  onInsertYouTube,
  onInsertEquation,
  onGrowIdeas,
  onWorkBreakdown,
  onExplainTopic,
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onDelete,
  onDeleteSingle,
  onToggleCollapse,
  onUnfoldAll,
  onShowBranchOnly,
  onNewSheetFromTopic,
}) => {
  const [insertOpen, setInsertOpen] = useState(false);
  const [miniPicker, setMiniPicker] = useState<
    'sticker' | 'illustration' | null
  >(null);

  // Keep menu inside viewport cleanly
  const safeLeft = Math.min(x, window.innerWidth - 250);
  const safeTop = Math.min(y, window.innerHeight - 460);
  const openSubLeft = safeLeft + 230 > window.innerWidth - 210;

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <div
      className="context-menu"
      style={{ left: Math.max(8, safeLeft), top: Math.max(8, safeTop) }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Insert submenu trigger */}
      <div
        className="context-submenu-wrapper"
        onMouseEnter={() => setInsertOpen(true)}
        onMouseLeave={() => setInsertOpen(false)}
      >
        <button
          type="button"
          className={`context-item ${insertOpen ? 'active' : ''}`}
          onClick={() => setInsertOpen((v) => !v)}
        >
          <span>Insert（插入）</span>
          <span className="context-shortcut">›</span>
        </button>

        {insertOpen && (
          <div className={`context-submenu ${openSubLeft ? 'left' : 'right'}`}>
            <button type="button" className="context-item" onClick={() => run(onInsertZone)}>
              <span>🗂 Zone</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertNote)}>
              <span>📝 Note</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertLabel)}>
              <span>🏷 Label</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onToggleTodo)}>
              <span>☑ To-Do</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertTask)}>
              <span>📋 Task</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertLink)}>
              <span>🔗 Webpage / Link</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertEmbedLink)}>
              <span>🌐 Embed Link</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertCallout)}>
              <span>💬 Callout</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertComment)}>
              <span>💭 Comment</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertAttachment)}>
              <span>📎 Attachment</span>
            </button>
            <div className="context-divider" />
            <button
              type="button"
              className="context-item"
              onClick={() =>
                setMiniPicker((p) => (p === 'sticker' ? null : 'sticker'))
              }
            >
              <span>🎯 Sticker ▸</span>
            </button>
            {miniPicker === 'sticker' && (
              <div className="picker-grid">
                {['🔥', '⭐', '💡', '🎯', '✅', '🚀', '📌', '❤️', ''].map(
                  (icon, i) => (
                    <button
                      key={i}
                      type="button"
                      className="picker-chip"
                      onClick={() => run(() => onPickSticker(icon))}
                    >
                      {icon || '清除'}
                    </button>
                  ),
                )}
              </div>
            )}
            <button
              type="button"
              className="context-item"
              onClick={() =>
                setMiniPicker((p) =>
                  p === 'illustration' ? null : 'illustration',
                )
              }
            >
              <span>🎨 Illustration ▸</span>
            </button>
            {miniPicker === 'illustration' && (
              <div className="picker-grid">
                {['📊', '🧠', '📅', '⚙️', '📚', '🏆', '🧭', ''].map(
                  (icon, i) => (
                    <button
                      key={i}
                      type="button"
                      className="picker-chip"
                      onClick={() => run(() => onPickIllustration(icon))}
                    >
                      {icon || '清除'}
                    </button>
                  ),
                )}
              </div>
            )}
            <button type="button" className="context-item" onClick={() => run(onInsertImage)}>
              <span>🖼 Image</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertYouTube)}>
              <span>▶️ YouTube Video</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onInsertEquation)}>
              <span>√x Equation</span>
            </button>
          </div>
        )}
      </div>

      <div className="context-divider" />

      <button type="button" className="context-item" onClick={() => run(onGrowIdeas)}>
        <span>✨ Grow Ideas（AI 延伸）</span>
      </button>
      <button type="button" className="context-item" onClick={() => run(onWorkBreakdown)}>
        <span>📋 Work Breakdown（AI 拆解）</span>
      </button>
      <button type="button" className="context-item" onClick={() => run(onExplainTopic)}>
        <span>🔎 Explain（AI 解釋）</span>
      </button>

      <div className="context-divider" />

      <button type="button" className="context-item" onClick={() => run(onCopy)}>
        <span>Copy</span>
        <span className="context-shortcut">⌘ C</span>
      </button>
      <button
        type="button"
        className="context-item"
        disabled={isRoot}
        onClick={() => run(onCut)}
      >
        <span>Cut</span>
        <span className="context-shortcut">⌘ X</span>
      </button>
      <button
        type="button"
        className="context-item"
        disabled={!hasClipboard}
        onClick={() => run(onPaste)}
      >
        <span>Paste</span>
        <span className="context-shortcut">⌘ V</span>
      </button>
      <button
        type="button"
        className="context-item"
        disabled={isRoot}
        onClick={() => run(onDuplicate)}
      >
        <span>Duplicate</span>
        <span className="context-shortcut">⌘ D</span>
      </button>

      <div className="context-divider" />

      <button
        type="button"
        className="context-item danger"
        disabled={isRoot}
        onClick={() => run(onDelete)}
      >
        <span>Delete</span>
        <span className="context-shortcut">⌫</span>
      </button>
      <button
        type="button"
        className="context-item"
        disabled={isRoot}
        onClick={() => run(onDeleteSingle)}
      >
        <span>Delete Single Topic</span>
        <span className="context-shortcut">⌘ ⌫</span>
      </button>

      <div className="context-divider" />

      <button
        type="button"
        className="context-item"
        disabled={!hasChildren}
        onClick={() => run(onToggleCollapse)}
      >
        <span>{isCollapsed ? 'Unfold Subtopic' : 'Fold Subtopic'}</span>
        <span className="context-shortcut">⌘ /</span>
      </button>
      <button
        type="button"
        className="context-item"
        disabled={!hasChildren}
        onClick={() => run(onUnfoldAll)}
      >
        <span>Unfold All Sub-Branches</span>
        <span className="context-shortcut">⌘ ⌥ /</span>
      </button>

      <div className="context-divider" />

      <button
        type="button"
        className="context-item"
        onClick={() => run(onShowBranchOnly)}
      >
        <span>Show Branch Only</span>
        <span className="context-shortcut">⌘ ;</span>
      </button>
      <button
        type="button"
        className="context-item"
        onClick={() => run(onNewSheetFromTopic)}
      >
        <span>New Sheet From Topic</span>
      </button>
    </div>
  );
};
