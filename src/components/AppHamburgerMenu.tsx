import React, { useState } from 'react';

interface AppHamburgerMenuProps {
  open: boolean;
  isStarred: boolean;
  canUndo: boolean;
  canRedo: boolean;
  showCenterToolbar: boolean;
  localFileName?: string;
  onClose: () => void;
  onBackToFiles: () => void;
  // File
  onNewMap: () => void;
  onNewSheet: () => void;
  onRenameMap: () => void;
  onToggleStar: () => void;
  onOpenLocal: () => void;
  onSaveLocal: () => void;
  onSaveAsLocal: () => void;
  onImportFile: () => void;
  onDownloadXMind: () => void;
  // Edit
  onUndo: () => void;
  onRedo: () => void;
  onOpenSearch: () => void;
  // View
  onActualSize: () => void;
  onFitMap: () => void;
  onShowBranchOnly: () => void;
  onToggleCenterToolbar: () => void;
  // Cloud / Export / Other
  onOpenCloudAI: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportMarkdown: () => void;
  onExportNotebookLM: () => void;
  onOpenShortcuts: () => void;
  onPrint: () => void;
}

type SubMenuKey = 'file' | 'edit' | 'view' | 'export' | null;

export const AppHamburgerMenu: React.FC<AppHamburgerMenuProps> = ({
  open,
  isStarred,
  canUndo,
  canRedo,
  showCenterToolbar,
  localFileName,
  onClose,
  onBackToFiles,
  onNewMap,
  onNewSheet,
  onRenameMap,
  onToggleStar,
  onOpenLocal,
  onSaveLocal,
  onSaveAsLocal,
  onImportFile,
  onDownloadXMind,
  onUndo,
  onRedo,
  onOpenSearch,
  onActualSize,
  onFitMap,
  onShowBranchOnly,
  onToggleCenterToolbar,
  onOpenCloudAI,
  onExportPng,
  onExportSvg,
  onExportMarkdown,
  onExportNotebookLM,
  onOpenShortcuts,
  onPrint,
}) => {
  const [subMenu, setSubMenu] = useState<SubMenuKey>(null);

  if (!open) return null;

  const run = (fn: () => void) => {
    setSubMenu(null);
    onClose();
    fn();
  };

  return (
    <div
      className="app-hamburger-menu"
      onClick={(e) => e.stopPropagation()}
      onMouseLeave={() => setSubMenu(null)}
    >
      <button
        type="button"
        className="context-item"
        onClick={() => run(onBackToFiles)}
      >
        <span>← Back to Files（返回檔案列表）</span>
      </button>

      <div className="context-divider" />

      {/* File */}
      <div
        className="context-submenu-wrapper"
        onMouseEnter={() => setSubMenu('file')}
      >
        <button
          type="button"
          className={`context-item ${subMenu === 'file' ? 'active' : ''}`}
          onClick={() => setSubMenu((s) => (s === 'file' ? null : 'file'))}
        >
          <span>📄 File（檔案）</span>
          <span className="context-shortcut">›</span>
        </button>
        {subMenu === 'file' && (
          <div className="context-submenu right">
            <button type="button" className="context-item" onClick={() => run(onNewMap)}>
              <span>New Map（新增心智圖）</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onNewSheet)}>
              <span>New Sheet（新增分頁）</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onRenameMap)}>
              <span>Rename（重新命名）</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onToggleStar)}>
              <span>{isStarred ? 'Remove Star（取消星號）' : 'Add to Starred（加入星號）'}</span>
            </button>
            <div className="context-divider" />
            <button type="button" className="context-item" onClick={() => run(onOpenLocal)}>
              <span>開啟本機 .xmind / .md</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onSaveLocal)}>
              <span>
                {localFileName ? `儲存到 ${localFileName}` : '儲存到本機 .xmind'}
              </span>
              <span className="context-shortcut">⌘ S</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onSaveAsLocal)}>
              <span>另存新檔 (.xmind)</span>
            </button>
            <div className="context-divider" />
            <button type="button" className="context-item" onClick={() => run(onImportFile)}>
              <span>Import File（匯入）</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onDownloadXMind)}>
              <span>Download (.xmind)</span>
            </button>
          </div>
        )}
      </div>

      {/* Edit */}
      <div
        className="context-submenu-wrapper"
        onMouseEnter={() => setSubMenu('edit')}
      >
        <button
          type="button"
          className={`context-item ${subMenu === 'edit' ? 'active' : ''}`}
          onClick={() => setSubMenu((s) => (s === 'edit' ? null : 'edit'))}
        >
          <span>✏️ Edit（編輯）</span>
          <span className="context-shortcut">›</span>
        </button>
        {subMenu === 'edit' && (
          <div className="context-submenu right">
            <button
              type="button"
              className="context-item"
              disabled={!canUndo}
              onClick={() => run(onUndo)}
            >
              <span>Undo（復原）</span>
              <span className="context-shortcut">⌘ Z</span>
            </button>
            <button
              type="button"
              className="context-item"
              disabled={!canRedo}
              onClick={() => run(onRedo)}
            >
              <span>Redo（重做）</span>
              <span className="context-shortcut">⌘ ⇧ Z</span>
            </button>
            <div className="context-divider" />
            <button
              type="button"
              className="context-item"
              onClick={() => run(onOpenSearch)}
            >
              <span>Search（搜尋節點）</span>
              <span className="context-shortcut">⌘ F</span>
            </button>
          </div>
        )}
      </div>

      {/* View */}
      <div
        className="context-submenu-wrapper"
        onMouseEnter={() => setSubMenu('view')}
      >
        <button
          type="button"
          className={`context-item ${subMenu === 'view' ? 'active' : ''}`}
          onClick={() => setSubMenu((s) => (s === 'view' ? null : 'view'))}
        >
          <span>👁 View（檢視）</span>
          <span className="context-shortcut">›</span>
        </button>
        {subMenu === 'view' && (
          <div className="context-submenu right">
            <button type="button" className="context-item" onClick={() => run(onActualSize)}>
              <span>100% Actual Size</span>
              <span className="context-shortcut">⌘ 0</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onFitMap)}>
              <span>Fit Map（適應畫布）</span>
            </button>
            <div className="context-divider" />
            <button type="button" className="context-item" onClick={() => run(onShowBranchOnly)}>
              <span>Show Branch Only</span>
              <span className="context-shortcut">⌘ ;</span>
            </button>
            <button
              type="button"
              className="context-item"
              onClick={() => run(onToggleCenterToolbar)}
            >
              <span>{showCenterToolbar ? '隱藏中央工具列' : '顯示中央工具列'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="context-divider" />

      <button
        type="button"
        className="context-item"
        onMouseEnter={() => setSubMenu(null)}
        onClick={() => run(onOpenCloudAI)}
      >
        <span>☁️ Drive / Gemini / NotebookLM</span>
      </button>

      {/* Export As */}
      <div
        className="context-submenu-wrapper"
        onMouseEnter={() => setSubMenu('export')}
      >
        <button
          type="button"
          className={`context-item ${subMenu === 'export' ? 'active' : ''}`}
          onClick={() => setSubMenu((s) => (s === 'export' ? null : 'export'))}
        >
          <span>📤 Export As（匯出格式）</span>
          <span className="context-shortcut">›</span>
        </button>
        {subMenu === 'export' && (
          <div className="context-submenu right">
            <button type="button" className="context-item" onClick={() => run(onExportPng)}>
              <span>PNG 圖片</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onExportSvg)}>
              <span>SVG 向量圖</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onExportMarkdown)}>
              <span>Markdown (.md)</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onExportNotebookLM)}>
              <span>NotebookLM 來源 (.md)</span>
            </button>
            <button type="button" className="context-item" onClick={() => run(onDownloadXMind)}>
              <span>XMind (.xmind)</span>
            </button>
          </div>
        )}
      </div>

      <div className="context-divider" />

      <button
        type="button"
        className="context-item"
        onMouseEnter={() => setSubMenu(null)}
        onClick={() => run(onOpenShortcuts)}
      >
        <span>⌨️ Shortcuts &amp; Tutorial</span>
      </button>
      <button
        type="button"
        className="context-item"
        onMouseEnter={() => setSubMenu(null)}
        onClick={() => run(onPrint)}
      >
        <span>🖨 Print / PDF</span>
      </button>
    </div>
  );
};
