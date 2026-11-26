import React from 'react';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ label: string; keys: string }>;
}> = [
  {
    title: 'General（一般操作）',
    items: [
      { label: 'Save to Local File（儲存本機檔案）', keys: '⌘ S' },
      { label: 'Save As（另存新檔）', keys: '⌘ ⇧ S' },
      { label: 'Undo（復原）', keys: '⌘ Z' },
      { label: 'Redo（重做）', keys: '⌘ ⇧ Z' },
      { label: 'Search Nodes（搜尋節點）', keys: '⌘ F' },
      { label: 'Delete（刪除節點與子樹）', keys: '⌫' },
      { label: 'Delete Single Topic（僅刪除此節點）', keys: '⌘ ⌫' },
    ],
  },
  {
    title: 'Insert Topics & Elements（新增與插入）',
    items: [
      { label: 'Subtopic（新增子主題）', keys: 'Tab' },
      { label: 'Topic After（新增同級主題）', keys: 'Enter' },
      { label: 'Edit Topic Text（編輯節點文字）', keys: '雙擊 / F2' },
      { label: 'Copy / Cut / Paste / Duplicate', keys: '⌘ C / X / V / D' },
      { label: 'Insert Menu（14 種插入項目）', keys: '右鍵 / ＋ ▾' },
    ],
  },
  {
    title: 'Select & Move Topics（選取與搬移）',
    items: [
      { label: 'Go to Central Topic（回到中心主題）', keys: '⌘ R' },
      { label: 'Move Selection（方向鍵導覽）', keys: '← ↑ ↓ →' },
      { label: 'Box-Select（空白處框選多節點）', keys: '空白處左鍵拖曳' },
      { label: 'Multi-Select（點選多節點）', keys: 'Ctrl + 左鍵' },
      { label: 'Move to Parent（拖曳節點成為子節點）', keys: '拖曳節點' },
    ],
  },
  {
    title: 'Adjust Map & View（檢視與縮放）',
    items: [
      { label: 'Fold / Unfold Subtopics（折疊/展開）', keys: '⌘ /' },
      { label: 'Unfold All Sub-branches（全部展開）', keys: '⌘ ⌥ /' },
      { label: 'Show Branch Only（僅顯示此分支）', keys: '⌘ ;' },
      { label: 'Zoom In / Zoom Out（放大 / 縮小）', keys: '⌘ = / ⌘ -' },
      { label: 'Actual Size 100%（重設縮放並置中）', keys: '⌘ 0' },
      { label: 'Pan Canvas（平移畫布）', keys: 'Space + 拖曳 / 右鍵拖曳' },
    ],
  },
];

export const TutorialModal: React.FC<TutorialModalProps> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card shortcut-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="shortcut-modal-title">Shortcut &amp; Tutorial</div>
          <button type="button" className="toolbar-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body shortcut-modal-body">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="shortcut-group">
              <div className="shortcut-group-title">{group.title}</div>
              <div className="shortcut-rows">
                {group.items.map((item) => (
                  <div key={item.label} className="shortcut-row">
                    <span>{item.label}</span>
                    <kbd className="shortcut-keys">{item.keys}</kbd>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
