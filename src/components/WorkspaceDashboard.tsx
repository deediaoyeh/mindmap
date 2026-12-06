import React, { useMemo, useState } from 'react';
import type { AuthenticatedUser } from '../core/auth';
import { computeMindMapLayout } from '../core/layout';
import type { LayoutDirection, Topic } from '../core/types';
import {
  getFolderBreadcrumbs,
  type WorkspaceData,
  type WorkspaceFolder,
  type WorkspaceMapItem,
} from '../core/workspaceStore';
import { APP_VERSION } from '../version';

export type DashboardSection = 'recents' | 'all' | 'starred' | 'trash';

interface DragPayload {
  kind: 'map' | 'folder';
  id: string;
}

interface WorkspaceDashboardProps {
  workspace: WorkspaceData;
  authUser?: AuthenticatedUser | null;
  hasDriveToken?: boolean;
  driveSyncState?: 'idle' | 'syncing' | 'synced' | 'error';
  driveSyncMsg?: string;
  onSyncDriveNow?: () => void;
  onConnectDrive?: () => void;
  onLogout?: () => void;
  onOpenMap: (mapId: string) => void;
  onCreateMap: (direction: LayoutDirection, folderId: string | null) => void;
  onImportClick: () => void;
  onCreateFolder: (name: string, parentId: string | null) => void;
  onDeleteFolder: (folderId: string) => void;
  onMoveFolder: (folderId: string, targetParentId: string | null) => void;
  onToggleStar: (mapId: string) => void;
  onTrashMap: (mapId: string, trashed: boolean) => void;
  onPermanentDelete: (mapId: string) => void;
  onMoveToFolder: (mapId: string, folderId: string | null) => void;
  onExportWorkspaceBackup: () => void;
  onImportWorkspaceBackup: (jsonText: string) => void;
}

const MiniMapPreview: React.FC<{ rootTopic: Topic }> = React.memo(
  ({ rootTopic }) => {
    const layout = useMemo(() => computeMindMapLayout(rootTopic), [rootTopic]);

    const viewBox = useMemo(() => {
      if (layout.nodes.length === 0) return '-120 -80 240 160';
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of layout.nodes) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.width);
        maxY = Math.max(maxY, n.y + n.height);
      }
      const pad = 28;
      return `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;
    }, [layout.nodes]);

    return (
      <svg
        className="mini-map-svg"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
      >
        {layout.edges.map((edge) => {
          const dx = Math.abs(edge.toX - edge.fromX) * 0.5;
          const c1x = edge.side === 'right' ? edge.fromX + dx : edge.fromX - dx;
          const c2x = edge.side === 'right' ? edge.toX - dx : edge.toX + dx;
          return (
            <path
              key={edge.id}
              d={`M ${edge.fromX} ${edge.fromY} C ${c1x} ${edge.fromY}, ${c2x} ${edge.toY}, ${edge.toX} ${edge.toY}`}
              fill="none"
              stroke="#94a3b8"
              strokeWidth={3}
            />
          );
        })}
        {layout.nodes.map((node) => (
          <rect
            key={node.topic.id}
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx={node.depth === 0 ? 10 : 6}
            fill={node.depth === 0 ? '#2563eb' : '#e2e8f0'}
            stroke={node.depth === 0 ? '#1d4ed8' : '#cbd5e1'}
            strokeWidth={2}
          />
        ))}
      </svg>
    );
  },
);

export const WorkspaceDashboard: React.FC<WorkspaceDashboardProps> = ({
  workspace,
  authUser,
  hasDriveToken = false,
  driveSyncState = 'idle',
  driveSyncMsg = '',
  onSyncDriveNow,
  onConnectDrive,
  onLogout,
  onOpenMap,
  onCreateMap,
  onImportClick,
  onCreateFolder,
  onDeleteFolder,
  onMoveFolder,
  onToggleStar,
  onTrashMap,
  onPermanentDelete,
  onMoveToFolder,
  onExportWorkspaceBackup,
  onImportWorkspaceBackup,
}) => {
  const wsInputRef = React.useRef<HTMLInputElement | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [section, setSection] = useState<DashboardSection>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  const activeMaps = useMemo(
    () => workspace.maps.filter((m) => !m.trashed),
    [workspace.maps],
  );
  const trashedMaps = useMemo(
    () => workspace.maps.filter((m) => m.trashed),
    [workspace.maps],
  );

  const breadcrumbs = useMemo(
    () => getFolderBreadcrumbs(workspace.folders, activeFolderId),
    [workspace.folders, activeFolderId],
  );

  const childFolders = useMemo(() => {
    if (section !== 'all') return [];
    const q = search.trim().toLowerCase();
    return workspace.folders
      .filter((f) => (f.parentId ?? null) === activeFolderId)
      .filter((f) => (!q ? true : f.name.toLowerCase().includes(q)));
  }, [workspace.folders, section, activeFolderId, search]);

  const visibleMaps = useMemo(() => {
    let list: WorkspaceMapItem[] = [];
    if (section === 'trash') {
      list = trashedMaps;
    } else if (section === 'starred') {
      list = activeMaps.filter((m) => m.starred);
    } else if (section === 'recents') {
      list = [...activeMaps].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    } else {
      list = activeMaps.filter(
        (m) => (m.folderId ?? null) === activeFolderId,
      );
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((m) => m.title.toLowerCase().includes(q));
    }

    if (section !== 'recents') {
      list = [...list].sort((a, b) =>
        sortBy === 'title'
          ? a.title.localeCompare(b.title, 'zh-Hant')
          : b.updatedAt - a.updatedAt,
      );
    }

    return list;
  }, [activeMaps, trashedMaps, section, activeFolderId, search, sortBy]);

  const folderItemCount = (folder: WorkspaceFolder) => {
    const subCount = workspace.folders.filter(
      (f) => f.parentId === folder.id,
    ).length;
    const mapCount = activeMaps.filter((m) => m.folderId === folder.id).length;
    return subCount + mapCount;
  };

  const handleFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFolderName.trim()) {
      onCreateFolder(newFolderName.trim(), activeFolderId);
    }
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const startDrag = (e: React.DragEvent, payload: DragPayload) => {
    e.dataTransfer.setData('application/x-mindmap-item', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnFolder = (
    e: React.DragEvent,
    targetFolderId: string | null,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTarget(null);
    const raw = e.dataTransfer.getData('application/x-mindmap-item');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as DragPayload;
      if (payload.kind === 'map') {
        onMoveToFolder(payload.id, targetFolderId);
      } else if (payload.kind === 'folder') {
        onMoveFolder(payload.id, targetFolderId);
      }
    } catch {
      // Ignore invalid drag payload.
    }
  };

  const sectionTitle =
    section === 'trash'
      ? 'Trash（垃圾桶）'
      : section === 'starred'
        ? 'Starred（已加星號）'
        : section === 'recents'
          ? 'Recents（最近開啟）'
          : 'All Maps';

  return (
    <div className="dashboard-shell">
      {mobileNavOpen && (
        <div
          className="dashboard-drawer-backdrop"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      {/* Left Sidebar */}
      <aside className={`dashboard-sidebar ${mobileNavOpen ? 'is-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-title">mindmap</div>
          <span className="version-badge dark">{APP_VERSION}</span>
        </div>

        <nav className="sidebar-nav">
          <button
            type="button"
            className={`sidebar-item ${section === 'recents' ? 'active' : ''}`}
            onClick={() => {
              setSection('recents');
              setActiveFolderId(null);
            }}
          >
            <span>🕒</span>
            <span>Recents</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${section === 'all' ? 'active' : ''} ${dragOverTarget === 'root' ? 'drag-over' : ''}`}
            onClick={() => {
              setSection('all');
              setActiveFolderId(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverTarget('root');
            }}
            onDragLeave={() => setDragOverTarget(null)}
            onDrop={(e) => handleDropOnFolder(e, null)}
          >
            <span>🗂</span>
            <span>All Maps</span>
            <span className="sidebar-count">{activeMaps.length}</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${section === 'starred' ? 'active' : ''}`}
            onClick={() => {
              setSection('starred');
              setActiveFolderId(null);
            }}
          >
            <span>⭐</span>
            <span>Starred</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${section === 'trash' ? 'active' : ''}`}
            onClick={() => {
              setSection('trash');
              setActiveFolderId(null);
            }}
          >
            <span>🗑</span>
            <span>垃圾桶 (Trash)</span>
            {trashedMaps.length > 0 && (
              <span className="sidebar-count">{trashedMaps.length}</span>
            )}
          </button>
        </nav>

        <div className="sidebar-footer">
          <input
            ref={wsInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const txt = await f.text();
              onImportWorkspaceBackup(txt);
            }}
          />
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={onImportClick}
          >
            📂 匯入 .xmind / .md
          </button>
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={onExportWorkspaceBackup}
          >
            🔄 匯出同步工作區 (.json)
          </button>
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={() => wsInputRef.current?.click()}
          >
            📥 載入同步工作區 (.json)
          </button>
          {hasDriveToken && onSyncDriveNow ? (
            <button
              type="button"
              className="sidebar-action-btn"
              onClick={onSyncDriveNow}
              title={driveSyncMsg || '同步至 Google Drive (XMind_Studio)'}
            >
              {driveSyncState === 'syncing'
                ? '↻ Google Drive 雙向同步中...'
                : driveSyncState === 'error'
                  ? `⚠ 同步失敗（點擊重試）`
                  : `☁ 立即雙向同步${driveSyncMsg ? ` (${driveSyncMsg})` : ''}`}
            </button>
          ) : (
            onConnectDrive && (
              <button
                type="button"
                className="sidebar-action-btn"
                onClick={onConnectDrive}
                title={driveSyncMsg || '連結 Google Drive 以跨裝置同步'}
              >
                🔗 連結 Google Drive 同步
              </button>
            )
          )}
          {driveSyncState === 'error' && driveSyncMsg && (
            <div className="sidebar-sync-err">{driveSyncMsg}</div>
          )}
          {authUser && onLogout && (
            <div className="sidebar-auth-bar">
              <span className="sidebar-auth-email" title={authUser.email}>
                👤 {authUser.email}
              </span>
              <button
                type="button"
                className="sidebar-logout-btn"
                onClick={onLogout}
              >
                登出
              </button>
            </div>
          )}
          <a
            className="sidebar-action-btn"
            style={{ textAlign: 'center', textDecoration: 'none' }}
            href="https://deediao.tw/mindmap/"
            target="_blank"
            rel="noreferrer"
          >
            🌐 遠端網頁版 (deediao.tw/mindmap) ↗
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-title-row">
            <button
              type="button"
              className="mobile-drawer-btn"
              aria-label="開啟工作區選單"
              onClick={() => setMobileNavOpen((v) => !v)}
            >
              ☰
            </button>
            {section === 'all' ? (
              <nav className="breadcrumbs" aria-label="資料夾路徑">
                <button
                  type="button"
                  className={`breadcrumb-btn ${activeFolderId === null ? 'current' : ''} ${dragOverTarget === 'crumb-root' ? 'drag-over' : ''}`}
                  onClick={() => setActiveFolderId(null)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverTarget('crumb-root');
                  }}
                  onDragLeave={() => setDragOverTarget(null)}
                  onDrop={(e) => handleDropOnFolder(e, null)}
                >
                  All Maps
                </button>
                {breadcrumbs.map((folder) => (
                  <React.Fragment key={folder.id}>
                    <span className="breadcrumb-sep">/</span>
                    <button
                      type="button"
                      className={`breadcrumb-btn ${folder.id === activeFolderId ? 'current' : ''} ${dragOverTarget === `crumb-${folder.id}` ? 'drag-over' : ''}`}
                      onClick={() => setActiveFolderId(folder.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverTarget(`crumb-${folder.id}`);
                      }}
                      onDragLeave={() => setDragOverTarget(null)}
                      onDrop={(e) => handleDropOnFolder(e, folder.id)}
                    >
                      {folder.name}
                    </button>
                  </React.Fragment>
                ))}
              </nav>
            ) : (
              <h1>{sectionTitle}</h1>
            )}
          </div>
          <span className="drag-hint">提示：可直接拖曳心智圖或資料夾進行分類</span>
        </header>

        {/* Template Strip */}
        {section !== 'trash' && (
          <section className="template-strip">
            <button
              type="button"
              className="template-card create-blank"
              onClick={() => onCreateMap('map', activeFolderId)}
            >
              <div className="template-thumb plus">+</div>
              <div className="template-label">Create New</div>
            </button>

            <button
              type="button"
              className="template-card"
              onClick={() => onCreateMap('map', activeFolderId)}
            >
              <div className="template-thumb light">
                <svg viewBox="-90 -45 180 90" className="template-svg">
                  <path d="M 0 0 C 25 0, 25 -22, 50 -22" stroke="#64748b" fill="none" strokeWidth="2" />
                  <path d="M 0 0 C 25 0, 25 22, 50 22" stroke="#64748b" fill="none" strokeWidth="2" />
                  <path d="M 0 0 C -25 0, -25 0, -50 0" stroke="#64748b" fill="none" strokeWidth="2" />
                  <rect x="-26" y="-12" width="52" height="24" rx="6" fill="#2563eb" />
                  <rect x="46" y="-30" width="36" height="16" rx="4" fill="#e2e8f0" />
                  <rect x="46" y="14" width="36" height="16" rx="4" fill="#e2e8f0" />
                  <rect x="-82" y="-8" width="36" height="16" rx="4" fill="#e2e8f0" />
                </svg>
              </div>
              <div className="template-label">Mind Map（平衡）</div>
            </button>

            <button
              type="button"
              className="template-card"
              onClick={() => onCreateMap('logic-right', activeFolderId)}
            >
              <div className="template-thumb light">
                <svg viewBox="-80 -45 180 90" className="template-svg">
                  <path d="M -24 0 C 5 0, 5 -24, 30 -24" stroke="#64748b" fill="none" strokeWidth="2" />
                  <path d="M -24 0 C 5 0, 5 0, 30 0" stroke="#64748b" fill="none" strokeWidth="2" />
                  <path d="M -24 0 C 5 0, 5 24, 30 24" stroke="#64748b" fill="none" strokeWidth="2" />
                  <rect x="-68" y="-12" width="46" height="24" rx="6" fill="#0f172a" />
                  <rect x="30" y="-32" width="52" height="16" rx="4" fill="#dbeafe" />
                  <rect x="30" y="-8" width="52" height="16" rx="4" fill="#dbeafe" />
                  <rect x="30" y="16" width="52" height="16" rx="4" fill="#dbeafe" />
                </svg>
              </div>
              <div className="template-label">Logic Chart</div>
            </button>

            <button
              type="button"
              className="template-card"
              onClick={() => onCreateMap('brace-map', activeFolderId)}
            >
              <div className="template-thumb light">
                <svg viewBox="-80 -45 180 90" className="template-svg">
                  <path d="M -22 0 Q 6 0 6 -12 T 30 -24" stroke="#f59e0b" fill="none" strokeWidth="2" />
                  <path d="M -22 0 L 30 0" stroke="#f59e0b" fill="none" strokeWidth="2" />
                  <path d="M -22 0 Q 6 0 6 12 T 30 24" stroke="#f59e0b" fill="none" strokeWidth="2" />
                  <rect x="-68" y="-12" width="46" height="24" rx="6" fill="#ffffff" stroke="#3b82f6" strokeWidth="2" />
                  <rect x="30" y="-32" width="52" height="16" rx="4" fill="#fef3c7" />
                  <rect x="30" y="-8" width="52" height="16" rx="4" fill="#fef3c7" />
                  <rect x="30" y="16" width="52" height="16" rx="4" fill="#fef3c7" />
                </svg>
              </div>
              <div className="template-label">Brace Map</div>
            </button>

            <button
              type="button"
              className="template-card"
              onClick={() => onCreateMap('org-chart', activeFolderId)}
            >
              <div className="template-thumb light">
                <svg viewBox="-90 -45 180 90" className="template-svg">
                  <path d="M 0 -10 L 0 4 L -48 4 L -48 16 M 0 4 L 0 16 M 0 4 L 48 4 L 48 16" stroke="#0ea5e9" fill="none" strokeWidth="2" />
                  <rect x="-26" y="-32" width="52" height="22" rx="5" fill="#0284c7" />
                  <rect x="-70" y="16" width="44" height="18" rx="4" fill="#bae6fd" />
                  <rect x="-22" y="16" width="44" height="18" rx="4" fill="#bae6fd" />
                  <rect x="26" y="16" width="44" height="18" rx="4" fill="#bae6fd" />
                </svg>
              </div>
              <div className="template-label">Org Chart</div>
            </button>

            <button
              type="button"
              className="template-card"
              onClick={() => onCreateMap('tree-chart', activeFolderId)}
            >
              <div className="template-thumb light">
                <svg viewBox="-80 -45 180 90" className="template-svg">
                  <path d="M -40 -14 L -40 24 M -40 4 L -12 4 M -40 24 L -12 24" stroke="#64748b" fill="none" strokeWidth="2" />
                  <rect x="-64" y="-34" width="60" height="20" rx="5" fill="#f59e0b" />
                  <rect x="-12" y="-4" width="58" height="16" rx="4" fill="#e2e8f0" />
                  <rect x="-12" y="16" width="58" height="16" rx="4" fill="#e2e8f0" />
                </svg>
              </div>
              <div className="template-label">Tree Chart</div>
            </button>

            <button
              type="button"
              className="template-card"
              onClick={() => onCreateMap('timeline', activeFolderId)}
            >
              <div className="template-thumb light">
                <svg viewBox="-90 -45 180 90" className="template-svg">
                  <line x1="-68" y1="0" x2="68" y2="0" stroke="#475569" strokeWidth="2.5" />
                  <line x1="-18" y1="0" x2="-18" y2="-16" stroke="#475569" strokeWidth="2" />
                  <line x1="24" y1="0" x2="24" y2="16" stroke="#475569" strokeWidth="2" />
                  <circle cx="-68" cy="0" r="14" fill="#cbd5e1" />
                  <rect x="-42" y="-34" width="48" height="18" rx="4" fill="#dbeafe" />
                  <rect x="0" y="16" width="48" height="18" rx="4" fill="#dcfce7" />
                </svg>
              </div>
              <div className="template-label">Timeline</div>
            </button>
          </section>
        )}

        {/* Controls Bar */}
        <div className="dashboard-controls">
          <div className="controls-left">
            <span className="section-caption">
              {breadcrumbs.length > 0
                ? breadcrumbs[breadcrumbs.length - 1].name
                : 'All'}
            </span>
          </div>
          <div className="controls-right">
            <input
              type="search"
              className="dash-search"
              placeholder="Search file..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {section === 'all' && (
              <button
                type="button"
                className="dash-btn"
                onClick={() => setCreatingFolder(true)}
              >
                {activeFolderId ? '+ 新增子資料夾' : '+ 新增資料夾'}
              </button>
            )}
            {section !== 'trash' && (
              <button
                type="button"
                className="dash-btn primary"
                onClick={() => onCreateMap('map', activeFolderId)}
              >
                + Create New
              </button>
            )}
            <button
              type="button"
              className="dash-btn"
              onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
              title="切換檢視模式"
            >
              {viewMode === 'grid' ? '☰ 列表' : '⊞ 格狀'}
            </button>
            <button
              type="button"
              className="dash-btn"
              onClick={() =>
                setSortBy((s) => (s === 'updated' ? 'title' : 'updated'))
              }
              title="切換排序"
            >
              ⇅ {sortBy === 'updated' ? '最近修改' : '名稱'}
            </button>
          </div>
        </div>

        {/* Inline Create Folder Form */}
        {creatingFolder && (
          <form className="new-folder-bar" onSubmit={handleFolderSubmit}>
            <input
              autoFocus
              className="dash-search"
              placeholder={
                activeFolderId ? '輸入子資料夾名稱...' : '輸入資料夾名稱...'
              }
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
            />
            <button type="submit" className="dash-btn primary">
              建立
            </button>
            <button
              type="button"
              className="dash-btn"
              onClick={() => setCreatingFolder(false)}
            >
              取消
            </button>
          </form>
        )}

        {/* Folders Grid */}
        {section === 'all' && childFolders.length > 0 && (
          <section className="dash-section">
            <div className="dash-section-label">
              Folders ({childFolders.length})
            </div>
            <div className="folders-grid">
              {childFolders.map((folder) => (
                <div
                  key={folder.id}
                  draggable
                  onDragStart={(e) =>
                    startDrag(e, { kind: 'folder', id: folder.id })
                  }
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverTarget(`folder-${folder.id}`);
                  }}
                  onDragLeave={() => setDragOverTarget(null)}
                  onDrop={(e) => handleDropOnFolder(e, folder.id)}
                  className={`folder-card ${dragOverTarget === `folder-${folder.id}` ? 'drag-over' : ''}`}
                  onClick={() => setActiveFolderId(folder.id)}
                >
                  <div className="folder-preview">
                    <div className="folder-tab" />
                    <div className="folder-sheet">
                      <span>📁</span>
                    </div>
                  </div>
                  <div className="folder-meta">
                    <div>
                      <div className="folder-name">{folder.name}</div>
                      <div className="folder-count">
                        {folderItemCount(folder)} items
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="刪除資料夾（內容會移回上一層）"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFolder(folder.id);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Maps Grid / List */}
        <section className="dash-section">
          <div className="dash-section-label">
            Maps ({visibleMaps.length})
          </div>
          {visibleMaps.length === 0 ? (
            <div className="empty-state">
              {activeFolderId
                ? '此資料夾目前沒有心智圖，可點擊「+ Create New」建立，或直接將其他心智圖拖曳進來。'
                : '目前沒有符合條件的心智圖。點擊「+ Create New」建立一張吧！'}
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'maps-grid' : 'maps-list'}>
              {visibleMaps.map((item) => (
                <div
                  key={item.id}
                  draggable={!item.trashed}
                  onDragStart={(e) =>
                    startDrag(e, { kind: 'map', id: item.id })
                  }
                  className={`map-card ${viewMode}`}
                  onClick={() => {
                    if (!item.trashed) onOpenMap(item.id);
                  }}
                >
                  {viewMode === 'grid' && (
                    <div className="map-card-preview">
                      <MiniMapPreview rootTopic={item.sheet.rootTopic} />
                    </div>
                  )}

                  <div className="map-card-footer">
                    <div className="map-card-info">
                      <div className="map-card-title">{item.title}</div>
                      <div className="map-card-time">
                        {new Date(item.updatedAt).toLocaleString('zh-TW', {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                      </div>
                    </div>

                    <div
                      className="map-card-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!item.trashed ? (
                        <>
                          <button
                            type="button"
                            className={`icon-btn ${item.starred ? 'starred' : ''}`}
                            title={item.starred ? '取消星號' : '加入星號'}
                            onClick={() => onToggleStar(item.id)}
                          >
                            {item.starred ? '★' : '☆'}
                          </button>
                          {workspace.folders.length > 0 && (
                            <select
                              className="folder-move-select"
                              value={item.folderId ?? ''}
                              title="移動到資料夾"
                              onChange={(e) =>
                                onMoveToFolder(
                                  item.id,
                                  e.target.value || null,
                                )
                              }
                            >
                              <option value="">All Maps</option>
                              {workspace.folders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            title="移到垃圾桶"
                            onClick={() => onTrashMap(item.id, true)}
                          >
                            🗑
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="dash-btn"
                            onClick={() => onTrashMap(item.id, false)}
                          >
                            還原
                          </button>
                          <button
                            type="button"
                            className="dash-btn danger"
                            onClick={() => onPermanentDelete(item.id)}
                          >
                            永久刪除
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
