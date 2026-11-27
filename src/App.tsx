import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppHamburgerMenu } from './components/AppHamburgerMenu';
import {
  BottomStatusBar,
  type EditorDisplayMode,
} from './components/BottomStatusBar';
import {
  MediaViewerModal,
  type ViewerTarget,
} from './components/MediaViewerModal';
import { IntegrationsModal } from './components/IntegrationsModal';
import { MindMapCanvas, type Viewport } from './components/MindMapCanvas';
import { NodeContextMenu } from './components/NodeContextMenu';
import { NoteEditorModal } from './components/NoteEditorModal';
import { OutlinerView } from './components/OutlinerView';
import {
  RightSidePanels,
  type RightPanelMode,
} from './components/RightSidePanels';
import {
  SecurityGateOverlay,
  SecuritySettingsModal,
} from './components/SecurityGate';
import {
  GanttDrawer,
  PitchOverlay,
  ShareModal,
} from './components/ShareAndOverlays';
import { TutorialModal } from './components/TutorialModal';
import { WorkspaceDashboard } from './components/WorkspaceDashboard';
import { exportCanvasToPng, exportCanvasToSvg } from './core/exportImage';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
} from './core/history';
import { computeMindMapLayout } from './core/layout';
import {
  exportSheetToMarkdown,
  importMarkdownToSheet,
} from './core/markdownCodec';
import {
  findNextSelectedNode,
  type ArrowDirection,
} from './core/navigation';
import {
  decodeSharedPackage,
  type SharedPackage,
} from './core/shareUrlCodec';
import {
  addChildTopic,
  addSiblingTopic,
  cloneTopicWithNewIds,
  createId,
  createInitialSheet,
  deleteSingleTopic,
  deleteTopic,
  duplicateTopic,
  extractBranchAsSheet,
  findTopic,
  getAttachedChildren,
  moveTopicsToParent,
  pasteTopicAsChild,
  toggleCollapse,
  toggleTopicTodo,
  unfoldAllSubBranches,
  updateTopicMeta,
  updateTopicTitle,
} from './core/topicTree';
import type { LayoutDirection, Sheet, Topic } from './core/types';
import {
  addFolder,
  createMapItemFromSheet,
  createTemplateSheet,
  deleteFolder,
  getMapSheets,
  loadWorkspace,
  moveFolder,
  moveMapToFolder,
  permanentlyDeleteMap,
  saveWorkspace,
  setMapSheets,
  setMapTrashed,
  toggleMapStar,
  updateMapSheet,
  type WorkspaceData,
} from './core/workspaceStore';
import {
  exportSheetsToXMindBlob,
  importXMindSheetsFromBuffer,
} from './core/xmindCodec';
import { extractYouTubeVideoId } from './core/youtube';
import {
  downloadDriveFileBuffer,
  getDriveAutoSyncEnabled,
  getSavedGoogleClientId,
  pushWorkspaceToGoogleDrive,
  requestDriveAccessToken,
  saveXMindToGoogleDrive,
  setDriveAutoSyncEnabled,
  uploadAttachmentToGoogleDrive,
} from './integrations/googleDrive';
import {
  expandTopicWithGemini,
  getSavedGeminiApiKey,
} from './integrations/geminiNotebook';
import {
  openLocalXMindWithPicker,
  saveAsLocalXMindFile,
  supportsNativeFilePicker,
  writeBlobToHandle,
  type LocalFileHandleLike,
} from './integrations/localFile';
import {
  isCloudEnvironment,
  logoutStudioSession,
  readValidSession,
  shouldRequireWorkspaceAuth,
  touchSessionActivity,
  type StudioSession,
} from './security/studioAuth';
import { APP_VERSION } from './version';

function getInitialViewport(): Viewport {
  if (typeof window === 'undefined') {
    return { x: 480, y: 320, scale: 1 };
  }
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
    scale: 1,
  };
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

const ACTIVE_MAP_STORAGE_KEY = 'mindmap.activeMapId';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceData>(() =>
    loadWorkspace(),
  );
  const [activeMapId, setActiveMapId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACTIVE_MAP_STORAGE_KEY);
  });

  const activeMap = useMemo(
    () =>
      workspace.maps.find((m) => m.id === activeMapId && !m.trashed) ?? null,
    [workspace.maps, activeMapId],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeMapId) {
      window.localStorage.setItem(ACTIVE_MAP_STORAGE_KEY, activeMapId);
    } else {
      window.localStorage.removeItem(ACTIVE_MAP_STORAGE_KEY);
    }
  }, [activeMapId]);

  const [history, setHistory] = useState<HistoryState<Sheet>>(() =>
    createHistory(activeMap?.sheet ?? workspace.maps[0]?.sheet ?? createInitialSheet()),
  );
  const sheet = history.present;

  const [selectedId, setSelectedId] = useState<string>('root');
  const [selectedIds, setSelectedIds] = useState<string[]>(['root']);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<Viewport>(getInitialViewport);
  const [savedAt, setSavedAt] = useState<number>(() => Date.now());
  const [modalOpen, setModalOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'insert' | 'file' | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(
    getDriveAutoSyncEnabled,
  );
  const [driveSyncState, setDriveSyncState] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');
  const [localFileHandle, setLocalFileHandle] =
    useState<LocalFileHandleLike | null>(null);
  const [localSaveState, setLocalSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const canvasSvgRef = useRef<SVGSVGElement | null>(null);
  const [subPicker, setSubPicker] = useState<'sticker' | 'illustration' | null>(
    null,
  );
  const [hamburgerOpen, setHamburgerOpen] = useState(false);
  const [showCenterToolbar, setShowCenterToolbar] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingTitle, setRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    nodeId: string;
    x: number;
    y: number;
  } | null>(null);
  const [clipboardTopic, setClipboardTopic] = useState<Topic | null>(null);
  const [focusBranchId, setFocusBranchId] = useState<string | null>(null);
  const [activeSheetIndex, setActiveSheetIndex] = useState<number>(0);
  const [displayMode, setDisplayMode] = useState<EditorDisplayMode>('mindmap');
  const [rightPanel, setRightPanel] = useState<RightPanelMode>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [ganttOpen, setGanttOpen] = useState(false);
  const [pitchOpen, setPitchOpen] = useState(false);
  const [viewerTarget, setViewerTarget] = useState<ViewerTarget | null>(null);
  const [sharedPkg, setSharedPkg] = useState<SharedPackage | null>(null);
  const [shareUnlocked, setShareUnlocked] = useState(false);
  const [sharePwInput, setSharePwInput] = useState('');
  const [sharedSheetIdx, setSharedSheetIdx] = useState(0);
  const [authSession, setAuthSession] = useState<StudioSession | null>(() =>
    readValidSession(),
  );
  const [manualLocked, setManualLocked] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [noteEditorTarget, setNoteEditorTarget] = useState<{
    nodeId: string;
    readOnly?: boolean;
  } | null>(null);

  const handleLockWorkspace = useCallback(() => {
    logoutStudioSession();
    setAuthSession(null);
    setManualLocked(true);
  }, []);

  // Auto-detect newly deployed GitHub Pages version on tab focus so browser never stays on stale cached build.
  useEffect(() => {
    if (!isCloudEnvironment()) return;
    const checkLatestVersion = async () => {
      try {
        const resp = await fetch(`./version.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as { version?: string };
        if (data.version && data.version !== APP_VERSION) {
          const url = new URL(window.location.href);
          url.searchParams.set('v', data.version);
          window.location.replace(url.toString());
        }
      } catch {
        // Ignore offline/network errors
      }
    };
    void checkLatestVersion();
    const onFocus = () => void checkLatestVersion();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // Periodic 2FA session validity & idle timeout enforcement (2-hour lifetime & idle lock).
  useEffect(() => {
    if (!authSession) return;
    let lastTouch = Date.now();
    const onActivity = () => {
      const now = Date.now();
      if (now - lastTouch > 30_000) {
        lastTouch = now;
        const refreshed = touchSessionActivity(now);
        if (!refreshed) {
          setAuthSession(null);
        }
      }
    };
    const timer = window.setInterval(() => {
      const valid = readValidSession();
      if (!valid) {
        setAuthSession(null);
      }
    }, 30_000);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [authSession]);

  // Detect `#share=...` URL hash on initial load and hashchange so shared links open in Viewer Mode!
  useEffect(() => {
    const checkHash = async () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash;
      if (!hash.startsWith('#share=')) {
        setSharedPkg(null);
        return;
      }
      const pkg = await decodeSharedPackage(hash);
      if (pkg) {
        setSharedPkg(pkg);
        setSharedSheetIdx(0);
        setShareUnlocked(!pkg.settings.password);
        setSharePwInput('');
      }
    };
    void checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  const activeSheets = useMemo(
    () => (activeMap ? getMapSheets(activeMap) : [sheet]),
    [activeMap, sheet],
  );

  const displayedRoot = useMemo(() => {
    if (!focusBranchId) return sheet.rootTopic;
    return findTopic(sheet.rootTopic, focusBranchId) ?? sheet.rootTopic;
  }, [sheet.rootTopic, focusBranchId]);

  const layout = useMemo(
    () => computeMindMapLayout(displayedRoot),
    [displayedRoot],
  );

  // Persist workspace to localStorage whenever it changes.
  useEffect(() => {
    const ts = saveWorkspace(workspace);
    setSavedAt(ts);
  }, [workspace]);

  // Sync editor sheet changes back into active workspace map item.
  useEffect(() => {
    if (!activeMapId) return;
    setWorkspace((prev) =>
      updateMapSheet(prev, activeMapId, sheet, activeSheetIndex),
    );
  }, [activeMapId, sheet, activeSheetIndex]);

  // Debounced Google Drive auto-sync when enabled & signed in.
  useEffect(() => {
    if (!activeMapId || !autoSyncEnabled || !driveToken) return;
    const targetMap = workspace.maps.find((m) => m.id === activeMapId);
    if (!targetMap) return;

    const timer = window.setTimeout(async () => {
      setDriveSyncState('syncing');
      try {
        const blob = await exportSheetsToXMindBlob(
          getMapSheets(targetMap),
          APP_VERSION,
        );
        const saved = await saveXMindToGoogleDrive(
          driveToken,
          targetMap.title,
          blob,
          targetMap.driveFileId,
        );
        if (saved.id !== targetMap.driveFileId) {
          setWorkspace((prev) => ({
            ...prev,
            maps: prev.maps.map((m) =>
              m.id === activeMapId ? { ...m, driveFileId: saved.id } : m,
            ),
          }));
        }
        await pushWorkspaceToGoogleDrive(
          driveToken,
          JSON.stringify(workspace),
        );
        setDriveSyncState('synced');
      } catch {
        setDriveSyncState('error');
      }
    }, 1800);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMapId, sheet, autoSyncEnabled, driveToken]);

  // Debounced auto-save to linked local disk .xmind file when opened/saved via native picker.
  useEffect(() => {
    if (!activeMapId || !localFileHandle) return;
    const targetMap = workspace.maps.find((m) => m.id === activeMapId);
    if (!targetMap) return;
    const timer = window.setTimeout(async () => {
      setLocalSaveState('saving');
      try {
        const blob = await exportSheetsToXMindBlob(
          getMapSheets(targetMap),
          APP_VERSION,
        );
        await writeBlobToHandle(localFileHandle, blob);
        setLocalSaveState('saved');
      } catch {
        setLocalSaveState('error');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeMapId, sheet, localFileHandle, workspace.maps]);

  const openMapInEditor = useCallback(
    (mapId: string) => {
      const target = workspace.maps.find((m) => m.id === mapId);
      if (!target) return;

      const sheets = getMapSheets(target);
      setWorkspace((prev) => ({
        ...prev,
        maps: prev.maps.map((m) =>
          m.id === mapId ? { ...m, lastOpenedAt: Date.now() } : m,
        ),
      }));
      setActiveSheetIndex(0);
      setHistory(createHistory(sheets[0]));
      setSelectedId('root');
      setSelectedIds(['root']);
      setEditingId(null);
      setLocalFileHandle(null);
      setLocalSaveState('idle');
      setDisplayMode('mindmap');
      setViewport(getInitialViewport());
      setActiveMapId(mapId);
    },
    [workspace.maps],
  );

  const handleCreateMap = useCallback(
    (direction: LayoutDirection, folderId: string | null) => {
      const newSheet = createTemplateSheet(direction);
      const item = createMapItemFromSheet(newSheet, folderId);
      setWorkspace((prev) => ({
        ...prev,
        maps: [item, ...prev.maps],
      }));
      setActiveSheetIndex(0);
      setHistory(createHistory(item.sheet));
      setSelectedId('root');
      setSelectedIds(['root']);
      setEditingId(null);
      setDisplayMode('mindmap');
      setViewport(getInitialViewport());
      setActiveMapId(item.id);
    },
    [],
  );

  const commitSheet = useCallback((updater: (prev: Sheet) => Sheet) => {
    setHistory((prevHistory) => {
      const nextSheet = updater(prevHistory.present);
      return pushHistory(prevHistory, nextSheet);
    });
  }, []);

  const handleUndo = useCallback(() => {
    setEditingId(null);
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setEditingId(null);
    setHistory((prev) => redoHistory(prev));
  }, []);

  const handleSelect = useCallback((id: string, additive: boolean) => {
    if (!additive) {
      setSelectedId(id);
      setSelectedIds([id]);
      return;
    }

    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((item) => item !== id);
        setSelectedId(next[next.length - 1]);
        return next;
      }
      setSelectedId(id);
      return [...prev, id];
    });
  }, []);

  const handleSelectMany = useCallback((ids: string[], additive: boolean) => {
    if (ids.length === 0) return;
    if (!additive) {
      setSelectedIds(ids);
      setSelectedId(ids[ids.length - 1]);
      return;
    }
    setSelectedIds((prev) => {
      const merged = Array.from(new Set([...prev, ...ids]));
      setSelectedId(merged[merged.length - 1]);
      return merged;
    });
  }, []);

  const handleMoveTopics = useCallback(
    (sourceIds: string[], targetParentId: string) => {
      commitSheet((prev) => ({
        ...prev,
        rootTopic: moveTopicsToParent(prev.rootTopic, sourceIds, targetParentId),
      }));
      setSelectedIds(sourceIds);
      setSelectedId(sourceIds[sourceIds.length - 1]);
    },
    [commitSheet],
  );

  const handleAddChild = useCallback(() => {
    let createdId = '';
    commitSheet((prev) => {
      const { root, newTopicId } = addChildTopic(prev.rootTopic, selectedId);
      createdId = newTopicId;
      return { ...prev, rootTopic: root };
    });
    if (createdId) {
      setSelectedId(createdId);
      setSelectedIds([createdId]);
      setEditingId(createdId);
    }
  }, [commitSheet, selectedId]);

  const handleAddSibling = useCallback(() => {
    let createdId = '';
    commitSheet((prev) => {
      const result = addSiblingTopic(prev.rootTopic, selectedId);
      if (!result) return prev;
      createdId = result.newTopicId;
      return { ...prev, rootTopic: result.root };
    });
    if (createdId) {
      setSelectedId(createdId);
      setSelectedIds([createdId]);
      setEditingId(createdId);
    }
  }, [commitSheet, selectedId]);

  const handleDeleteSelected = useCallback(() => {
    const deletableIds = selectedIds.filter((id) => id !== 'root');
    if (deletableIds.length === 0) return;
    let nextId = 'root';
    commitSheet((prev) => {
      let currentRoot = prev.rootTopic;
      for (const id of deletableIds) {
        const result = deleteTopic(currentRoot, id);
        if (result) {
          currentRoot = result.root;
          nextId = result.nextSelectedId;
        }
      }
      return { ...prev, rootTopic: currentRoot };
    });
    setSelectedId(nextId);
    setSelectedIds([nextId]);
    setEditingId(null);
  }, [commitSheet, selectedIds]);

  const handleCommitEdit = useCallback(
    (id: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (trimmed.length > 0) {
        commitSheet((prev) => ({
          ...prev,
          rootTopic: updateTopicTitle(prev.rootTopic, id, trimmed),
        }));
      }
      setEditingId(null);
    },
    [commitSheet],
  );

  const handleToggleCollapse = useCallback(
    (id: string) => {
      commitSheet((prev) => ({
        ...prev,
        rootTopic: toggleCollapse(prev.rootTopic, id),
      }));
    },
    [commitSheet],
  );

  const handleToggleTodo = useCallback(
    (id: string) => {
      commitSheet((prev) => ({
        ...prev,
        rootTopic: toggleTopicTodo(prev.rootTopic, id),
      }));
    },
    [commitSheet],
  );

  const handleInsertNote = useCallback(
    (targetId?: string) => {
      setOpenMenu(null);
      setNoteEditorTarget({
        nodeId: typeof targetId === 'string' ? targetId : selectedId,
        readOnly: false,
      });
    },
    [selectedId],
  );

  const handleInsertLabel = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入標籤（多個可用逗號分隔，留空清除）：',
      current?.labels?.join(', ') ?? '',
    );
    if (next === null) return;
    const labels = next
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        labels: labels.length > 0 ? labels : undefined,
      }),
    }));
  };

  const handleInsertLink = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入超連結 URL（留空清除）：',
      current?.href ?? 'https://',
    );
    if (next === null) return;
    const clean = next.trim();
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        href: clean && clean !== 'https://' ? clean : undefined,
      }),
    }));
  };

  const handleInsertZone = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入 Zone / 外框名稱（留空可移除外框）：',
      current?.zoneTitle ?? '分區',
    );
    if (next === null) return;
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        zoneTitle: next.trim() || undefined,
      }),
    }));
  };

  const handleInsertCallout = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入 Callout 標註氣泡（留空清除）：',
      current?.callout ?? '',
    );
    if (next === null) return;
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        callout: next.trim() || undefined,
      }),
    }));
  };

  const handleInsertComment = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入評論內容（留空清除）：',
      current?.comment ?? '',
    );
    if (next === null) return;
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        comment: next.trim() || undefined,
      }),
    }));
  };

  const handleInsertTask = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入任務優先級與進度（格式例如：P1 60，留空清除）：',
      current?.task
        ? `${current.task.priority ?? 'P2'} ${current.task.progress ?? 0}`
        : 'P1 50',
    );
    if (next === null) return;
    const trimmed = next.trim();
    if (!trimmed) {
      commitSheet((prev) => ({
        ...prev,
        rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
          task: undefined,
        }),
      }));
      return;
    }
    const prioMatch = trimmed.match(/\b(P1|P2|P3)\b/i);
    const progMatch = trimmed.match(/\b(\d{1,3})\b/);
    const priority = (prioMatch?.[1]?.toUpperCase() ?? 'P2') as
      | 'P1'
      | 'P2'
      | 'P3';
    const progress = progMatch
      ? Math.min(100, Math.max(0, Number(progMatch[1])))
      : 0;
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        task: { priority, progress },
      }),
    }));
  };

  const handleInsertEmbedLink = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入嵌入網站 URL（留空清除）：',
      current?.embedUrl ?? 'https://',
    );
    if (next === null) return;
    const clean = next.trim();
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        embedUrl: clean && clean !== 'https://' ? clean : undefined,
      }),
    }));
  };

  const handleInsertEquation = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入數學公式（例如 E = mc^2 或 ∑ x_i，留空清除）：',
      current?.equation ?? '',
    );
    if (next === null) return;
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        equation: next.trim() || undefined,
      }),
    }));
  };

  const handleInsertYouTube = () => {
    setOpenMenu(null);
    const current = findTopic(sheet.rootTopic, selectedId);
    const next = window.prompt(
      '輸入 YouTube 影片網址（留空可移除影片）：',
      current?.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${current.youtubeVideoId}`
        : '',
    );
    if (next === null) return;
    const trimmed = next.trim();
    if (!trimmed) {
      commitSheet((prev) => ({
        ...prev,
        rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
          youtubeVideoId: undefined,
        }),
      }));
      return;
    }
    const vid = extractYouTubeVideoId(trimmed);
    if (!vid) {
      window.alert('無法辨識此 YouTube 網址，請確認格式（例如 youtube.com/watch?v=... 或 youtu.be/...）');
      return;
    }
    commitSheet((prev) => ({
      ...prev,
      rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
        youtubeVideoId: vid,
      }),
    }));
  };

  const attachFileToTopic = useCallback(
    async (targetId: string, file: File) => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl =
            typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          commitSheet((prev) => ({
            ...prev,
            rootTopic: updateTopicMeta(prev.rootTopic, targetId, {
              imageDataUrl: dataUrl,
            }),
          }));
        };
        reader.readAsDataURL(file);
        return;
      }

      const readAsDataUrl = (f: File) =>
        new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onload = () =>
            resolve(typeof r.result === 'string' ? r.result : '');
          r.onerror = () => resolve('');
          r.readAsDataURL(f);
        });

      const inlineDataUrl =
        file.size <= 8 * 1024 * 1024 ? await readAsDataUrl(file) : undefined;

      // Non-image attachment: upload to Google Drive when available, else fallback to local dataUrl.
      const savedClientId = getSavedGoogleClientId();
      if (driveToken || savedClientId) {
        try {
          const token =
            driveToken ?? (await requestDriveAccessToken(savedClientId));
          if (!driveToken) setDriveToken(token);
          const uploaded = await uploadAttachmentToGoogleDrive(token, file);
          commitSheet((prev) => ({
            ...prev,
            rootTopic: updateTopicMeta(prev.rootTopic, targetId, {
              attachment: {
                name: file.name,
                size: file.size,
                mimeType: file.type || undefined,
                dataUrl: inlineDataUrl,
                driveFileId: uploaded.id,
                driveUrl:
                  uploaded.webViewLink ??
                  `https://drive.google.com/file/d/${uploaded.id}/view`,
              },
            }),
          }));
          return;
        } catch {
          // Fallback to local embedded attachment if Drive auth/upload fails.
        }
      }

      const fallbackUrl = inlineDataUrl ?? (await readAsDataUrl(file));
      commitSheet((prev) => ({
        ...prev,
        rootTopic: updateTopicMeta(prev.rootTopic, targetId, {
          attachment: {
            name: file.name,
            size: file.size,
            mimeType: file.type || undefined,
            dataUrl: fallbackUrl,
          },
        }),
      }));
    },
    [commitSheet, driveToken],
  );

  const handleExternalDrop = useCallback(
    async (targetNodeId: string | null, files: File[], urlText: string) => {
      // 1. Dropped files (images or attachments)
      if (files.length > 0) {
        for (const file of files) {
          let destId = targetNodeId;
          if (!destId) {
            commitSheet((prev) => {
              const res = addChildTopic(prev.rootTopic, selectedId, file.name);
              destId = res.newTopicId;
              return { ...prev, rootTopic: res.root };
            });
          }
          if (destId) {
            await attachFileToTopic(destId, file);
          }
        }
        return;
      }

      // 2. Dropped browser tab or URL text
      const firstUrlLine = urlText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => /^https?:\/\//i.test(l));
      if (!firstUrlLine) return;

      const ytId = extractYouTubeVideoId(firstUrlLine);
      if (targetNodeId) {
        commitSheet((prev) => ({
          ...prev,
          rootTopic: updateTopicMeta(prev.rootTopic, targetNodeId, {
            ...(ytId
              ? { youtubeVideoId: ytId, href: firstUrlLine }
              : { href: firstUrlLine }),
          }),
        }));
      } else {
        let hostname = firstUrlLine;
        try {
          hostname = new URL(firstUrlLine).hostname;
        } catch {
          // Keep raw string
        }
        commitSheet((prev) => {
          const res = addChildTopic(
            prev.rootTopic,
            selectedId,
            ytId ? 'YouTube 影片' : hostname,
          );
          const updated = updateTopicMeta(res.root, res.newTopicId, {
            ...(ytId
              ? { youtubeVideoId: ytId, href: firstUrlLine }
              : { href: firstUrlLine }),
          });
          return { ...prev, rootTopic: updated };
        });
      }
    },
    [attachFileToTopic, commitSheet, selectedId],
  );

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void attachFileToTopic(selectedId, file);
  };

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void attachFileToTopic(selectedId, file);
  };

  const handleDirectionChange = (direction: LayoutDirection) => {
    commitSheet((prev) => ({
      ...prev,
      rootTopic: {
        ...prev.rootTopic,
        structureClass: direction,
      },
    }));
  };

  const handleCenter = useCallback(() => {
    setViewport({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      scale: 1,
    });
  }, []);

  const handleFitMap = useCallback(() => {
    if (layout.nodes.length === 0) return;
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
    const mapW = Math.max(100, maxX - minX + 120);
    const mapH = Math.max(100, maxY - minY + 140);
    const scale = Math.min(
      1.6,
      Math.max(0.25, Math.min(window.innerWidth / mapW, window.innerHeight / mapH)),
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setViewport({
      scale,
      x: window.innerWidth / 2 - cx * scale,
      y: window.innerHeight / 2 - cy * scale,
    });
  }, [layout.nodes]);

  const startInlineRename = useCallback(() => {
    setTitleDraft(sheet.title);
    setRenamingTitle(true);
  }, [sheet.title]);

  const commitInlineRename = useCallback(() => {
    const trimmed = titleDraft.trim();
    if (trimmed.length > 0 && trimmed !== sheet.title) {
      commitSheet((prev) => ({
        ...prev,
        title: trimmed,
        rootTopic: { ...prev.rootTopic, title: trimmed },
      }));
    }
    setRenamingTitle(false);
  }, [titleDraft, sheet.title, commitSheet]);

  const handleExportXMind = async () => {
    const blob = await exportSheetsToXMindBlob(activeSheets, APP_VERSION);
    downloadBlob(blob, `${activeMap?.title ?? sheet.title}.xmind`);
  };

  const handleSaveLocalFile = useCallback(
    async (forceSaveAs = false) => {
      try {
        setLocalSaveState('saving');
        const blob = await exportSheetsToXMindBlob(activeSheets, APP_VERSION);
        if (!forceSaveAs && localFileHandle) {
          await writeBlobToHandle(localFileHandle, blob);
          setLocalSaveState('saved');
          return;
        }
        const handle = await saveAsLocalXMindFile(
          activeMap?.title ?? sheet.title,
          blob,
        );
        if (handle) {
          setLocalFileHandle(handle);
        }
        setLocalSaveState('saved');
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          setLocalSaveState('idle');
          return;
        }
        setLocalSaveState('error');
        window.alert(err instanceof Error ? err.message : '儲存本機檔案失敗');
      }
    },
    [activeSheets, activeMap?.title, sheet.title, localFileHandle],
  );

  const openImportedSheets = useCallback(
    (importedSheets: Sheet[]) => {
      if (importedSheets.length === 0) return;
      if (activeMapId) {
        setWorkspace((prev) => setMapSheets(prev, activeMapId, importedSheets));
        setActiveSheetIndex(0);
        setHistory(createHistory(importedSheets[0]));
        setSelectedId('root');
        setSelectedIds(['root']);
        return;
      }
      const item = createMapItemFromSheet(
        importedSheets[0],
        null,
        importedSheets,
      );
      setWorkspace((prev) => ({
        ...prev,
        maps: [item, ...prev.maps],
      }));
      setActiveSheetIndex(0);
      setHistory(createHistory(importedSheets[0]));
      setSelectedId('root');
      setSelectedIds(['root']);
      setEditingId(null);
      setViewport(getInitialViewport());
      setActiveMapId(item.id);
    },
    [activeMapId],
  );

  const handleOpenLocalFile = useCallback(async () => {
    if (!supportsNativeFilePicker()) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const picked = await openLocalXMindWithPicker();
      if (!picked) return;
      const { handle, file } = picked;
      if (file.name.endsWith('.xmind')) {
        const buf = await file.arrayBuffer();
        const sheets = await importXMindSheetsFromBuffer(buf);
        setLocalFileHandle(handle);
        setLocalSaveState('saved');
        openImportedSheets(sheets);
      } else if (file.name.endsWith('.md') || file.name.endsWith('.markdown')) {
        const text = await file.text();
        const imported = importMarkdownToSheet(
          text,
          file.name.replace(/\.(md|markdown)$/i, ''),
        );
        setLocalFileHandle(null);
        openImportedSheets([imported]);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      window.alert(err instanceof Error ? err.message : '開啟本機檔案失敗');
    }
  }, [openImportedSheets]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      if (file.name.endsWith('.xmind')) {
        const buf = await file.arrayBuffer();
        const sheets = await importXMindSheetsFromBuffer(buf);
        openImportedSheets(sheets);
      } else if (file.name.endsWith('.md') || file.name.endsWith('.markdown')) {
        const text = await file.text();
        const imported = importMarkdownToSheet(
          text,
          file.name.replace(/\.(md|markdown)$/i, ''),
        );
        openImportedSheets([imported]);
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '匯入檔案失敗');
    }
  };

  // Multi-sheet tab management
  const handleSelectSheetTab = useCallback(
    (index: number) => {
      if (!activeMap || index === activeSheetIndex) return;
      const sheets = getMapSheets(activeMap);
      const target = sheets[index];
      if (!target) return;
      setActiveSheetIndex(index);
      setHistory(createHistory(target));
      setSelectedId('root');
      setSelectedIds(['root']);
      setFocusBranchId(null);
      setEditingId(null);
    },
    [activeMap, activeSheetIndex],
  );

  const handleAddSheetTab = useCallback(() => {
    if (!activeMapId || !activeMap) return;
    const sheets = getMapSheets(activeMap);
    const newTitle = `Map ${sheets.length + 1}`;
    const newSheet = createTemplateSheet('map', newTitle);
    const nextSheets = [...sheets, newSheet];
    setWorkspace((prev) => setMapSheets(prev, activeMapId, nextSheets));
    setActiveSheetIndex(nextSheets.length - 1);
    setHistory(createHistory(newSheet));
    setSelectedId('root');
    setSelectedIds(['root']);
  }, [activeMapId, activeMap]);

  const handleRenameSheetTab = useCallback(
    (index: number) => {
      if (!activeMapId || !activeMap) return;
      const sheets = getMapSheets(activeMap);
      const target = sheets[index];
      if (!target) return;
      const nextName = window.prompt('輸入分頁名稱：', target.title);
      if (!nextName || !nextName.trim()) return;
      const trimmed = nextName.trim();
      const updated: Sheet = { ...target, title: trimmed };
      const nextSheets = sheets.map((s, i) => (i === index ? updated : s));
      setWorkspace((prev) => setMapSheets(prev, activeMapId, nextSheets));
      if (index === activeSheetIndex) {
        commitSheet((prev) => ({ ...prev, title: trimmed }));
      }
    },
    [activeMapId, activeMap, activeSheetIndex, commitSheet],
  );

  const handleDuplicateSheetTab = useCallback(
    (index: number) => {
      if (!activeMapId || !activeMap) return;
      const sheets = getMapSheets(activeMap);
      const target = sheets[index];
      if (!target) return;
      const cloned: Sheet = {
        id: createId(),
        class: 'sheet',
        title: `${target.title} 複本`,
        rootTopic: cloneTopicWithNewIds(target.rootTopic, true),
      };
      const nextSheets = [
        ...sheets.slice(0, index + 1),
        cloned,
        ...sheets.slice(index + 1),
      ];
      setWorkspace((prev) => setMapSheets(prev, activeMapId, nextSheets));
      setActiveSheetIndex(index + 1);
      setHistory(createHistory(cloned));
      setSelectedId('root');
      setSelectedIds(['root']);
    },
    [activeMapId, activeMap],
  );

  const handleDeleteSheetTab = useCallback(
    (index: number) => {
      if (!activeMapId || !activeMap) return;
      const sheets = getMapSheets(activeMap);
      if (sheets.length <= 1) return;
      const nextSheets = sheets.filter((_, i) => i !== index);
      const nextIndex = Math.min(index, nextSheets.length - 1);
      setWorkspace((prev) => setMapSheets(prev, activeMapId, nextSheets));
      setActiveSheetIndex(nextIndex);
      setHistory(createHistory(nextSheets[nextIndex]));
      setSelectedId('root');
      setSelectedIds(['root']);
    },
    [activeMapId, activeMap],
  );

  const handleSaveSheetAsStandaloneMap = useCallback(
    (index: number) => {
      if (!activeMap) return;
      const sheets = getMapSheets(activeMap);
      const target = sheets[index];
      if (!target) return;
      const cloned: Sheet = {
        id: createId(),
        class: 'sheet',
        title: target.title,
        rootTopic: cloneTopicWithNewIds(target.rootTopic, true),
      };
      const newItem = createMapItemFromSheet(
        cloned,
        activeMap.folderId ?? null,
      );
      setWorkspace((prev) => ({ ...prev, maps: [newItem, ...prev.maps] }));
      window.alert(`已將「${target.title}」另存為獨立心智圖！`);
    },
    [activeMap],
  );

  const handleAddGeminiSubtopics = useCallback(
    (titles: string[]) => {
      commitSheet((prev) => {
        let root = prev.rootTopic;
        for (const title of titles) {
          root = addChildTopic(root, selectedId, title).root;
        }
        return { ...prev, rootTopic: root };
      });
    },
    [commitSheet, selectedId],
  );

  const handleCopySelected = useCallback(() => {
    const target = findTopic(sheet.rootTopic, selectedId);
    if (target) setClipboardTopic(cloneTopicWithNewIds(target, false));
  }, [sheet.rootTopic, selectedId]);

  const handleCutSelected = useCallback(() => {
    if (selectedId === 'root') return;
    const target = findTopic(sheet.rootTopic, selectedId);
    if (!target) return;
    setClipboardTopic(cloneTopicWithNewIds(target, false));
    handleDeleteSelected();
  }, [sheet.rootTopic, selectedId, handleDeleteSelected]);

  const handlePasteAsChild = useCallback(() => {
    if (!clipboardTopic) return;
    let newId = '';
    commitSheet((prev) => {
      const res = pasteTopicAsChild(prev.rootTopic, selectedId, clipboardTopic);
      newId = res.newTopicId;
      return { ...prev, rootTopic: res.root };
    });
    if (newId) {
      setSelectedId(newId);
      setSelectedIds([newId]);
    }
  }, [clipboardTopic, commitSheet, selectedId]);

  const handleDuplicateSelected = useCallback(() => {
    let newId = '';
    commitSheet((prev) => {
      const res = duplicateTopic(prev.rootTopic, selectedId);
      if (!res) return prev;
      newId = res.newTopicId;
      return { ...prev, rootTopic: res.root };
    });
    if (newId) {
      setSelectedId(newId);
      setSelectedIds([newId]);
    }
  }, [commitSheet, selectedId]);

  const handleDeleteSingleTopic = useCallback(() => {
    let nextId = selectedId;
    commitSheet((prev) => {
      const res = deleteSingleTopic(prev.rootTopic, selectedId);
      if (!res) return prev;
      nextId = res.nextSelectedId;
      return { ...prev, rootTopic: res.root };
    });
    setSelectedId(nextId);
    setSelectedIds([nextId]);
  }, [commitSheet, selectedId]);

  const handleUnfoldAll = useCallback(
    (id: string) => {
      commitSheet((prev) => ({
        ...prev,
        rootTopic: unfoldAllSubBranches(prev.rootTopic, id),
      }));
    },
    [commitSheet],
  );

  const handleNewSheetFromTopic = useCallback(
    (id: string) => {
      const target = findTopic(sheet.rootTopic, id);
      if (!target) return;
      const extracted = extractBranchAsSheet(target);
      const item = createMapItemFromSheet(extracted, activeMap?.folderId ?? null);
      setWorkspace((prev) => ({ ...prev, maps: [item, ...prev.maps] }));
      setHistory(createHistory(item.sheet));
      setSelectedId('root');
      setSelectedIds(['root']);
      setFocusBranchId(null);
      setActiveMapId(item.id);
    },
    [sheet.rootTopic, activeMap?.folderId],
  );

  const runGeminiPreset = useCallback(
    async (id: string, mode: 'ideas' | 'breakdown' | 'explain') => {
      const apiKey = getSavedGeminiApiKey();
      if (!apiKey) {
        setModalOpen(true);
        return;
      }
      const target = findTopic(sheet.rootTopic, id);
      if (!target) return;
      const prefix =
        mode === 'breakdown'
          ? '請拆解成具體執行步驟：'
          : mode === 'explain'
            ? '請用繁體中文簡潔說明核心概念與重點：'
            : '';
      try {
        const items = await expandTopicWithGemini(
          apiKey,
          `${prefix}${target.title}`,
          [],
        );
        if (mode === 'explain') {
          commitSheet((prev) => ({
            ...prev,
            rootTopic: updateTopicMeta(prev.rootTopic, id, {
              notes: { plain: { content: items.join('；') } },
            }),
          }));
        } else {
          commitSheet((prev) => {
            let root = prev.rootTopic;
            for (const title of items) {
              root = addChildTopic(root, id, title).root;
            }
            return { ...prev, rootTopic: root };
          });
        }
      } catch (err) {
        window.alert(err instanceof Error ? err.message : 'Gemini 呼叫失敗');
      }
    },
    [sheet.rootTopic, commitSheet],
  );

  const isWorkspaceLocked =
    manualLocked || (shouldRequireWorkspaceAuth() && !authSession);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const inEditableElement = Boolean(
        targetEl &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.tagName === 'SELECT' ||
            targetEl.isContentEditable),
      );
      if (
        inEditableElement ||
        isWorkspaceLocked ||
        Boolean(sharedPkg) ||
        !activeMapId ||
        editingId ||
        modalOpen ||
        shareOpen ||
        tutorialOpen ||
        pitchOpen ||
        securityOpen ||
        Boolean(noteEditorTarget) ||
        renamingTitle ||
        searchOpen ||
        Boolean(viewerTarget)
      )
        return;

      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (isMod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopySelected();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleCutSelected();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePasteAsChild();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (isMod && e.key === '/') {
        e.preventDefault();
        if (e.altKey) {
          handleUnfoldAll(selectedId);
        } else {
          handleToggleCollapse(selectedId);
        }
        return;
      }
      if (isMod && e.key === ';') {
        e.preventDefault();
        setFocusBranchId((prev) => (prev === selectedId ? null : selectedId));
        return;
      }
      if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveLocalFile(e.shiftKey);
        return;
      }
      if (isMod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (isMod && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setSelectedId('root');
        setSelectedIds(['root']);
        handleCenter();
        return;
      }
      if (isMod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setViewport((v) => ({ ...v, scale: Math.min(2.5, v.scale + 0.15) }));
        return;
      }
      if (isMod && e.key === '-') {
        e.preventDefault();
        setViewport((v) => ({ ...v, scale: Math.max(0.25, v.scale - 0.15) }));
        return;
      }
      if (isMod && e.key === '0') {
        e.preventDefault();
        handleCenter();
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        const nextId = findNextSelectedNode(
          layout.nodes,
          selectedId,
          e.key as ArrowDirection,
        );
        if (nextId) {
          setSelectedId(nextId);
          setSelectedIds([nextId]);
        }
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        handleAddChild();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleAddSibling();
      } else if (e.key === 'F2') {
        e.preventDefault();
        setEditingId(selectedId);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeMapId,
    isWorkspaceLocked,
    sharedPkg,
    editingId,
    modalOpen,
    shareOpen,
    tutorialOpen,
    pitchOpen,
    securityOpen,
    noteEditorTarget,
    renamingTitle,
    searchOpen,
    viewerTarget,
    selectedId,
    layout.nodes,
    handleUndo,
    handleRedo,
    handleAddChild,
    handleAddSibling,
    handleDeleteSelected,
  ]);

  const currentDirection = sheet.rootTopic.structureClass ?? 'map';
  const selectedTopicTitle =
    findTopic(sheet.rootTopic, selectedId)?.title ?? sheet.rootTopic.title;
  const savedTimeText = new Date(savedAt).toLocaleTimeString('zh-TW', {
    hour12: false,
  });

  // Shared URL Viewer Mode (`#share=...`): honors Password, Allow Download, and Allow Editing settings!
  if (sharedPkg) {
    const exitSharedView = () => {
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`,
        );
      }
      setSharedPkg(null);
    };

    if (!shareUnlocked && sharedPkg.settings.password) {
      return (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <div className="shortcut-modal-title">🔒 受密碼保護的心智圖</div>
            </div>
            <div className="modal-body">
              <div className="modal-section">
                <p className="field-hint">
                  「{sharedPkg.title}」需要輸入密碼才能觀看：
                </p>
                <input
                  autoFocus
                  type="password"
                  className="field-input"
                  placeholder="輸入密碼..."
                  value={sharePwInput}
                  onChange={(e) => setSharePwInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      sharePwInput === sharedPkg.settings.password
                    ) {
                      setShareUnlocked(true);
                    }
                  }}
                />
                <div className="modal-actions">
                  <button
                    type="button"
                    className="toolbar-btn primary"
                    onClick={() => {
                      if (sharePwInput === sharedPkg.settings.password) {
                        setShareUnlocked(true);
                      } else {
                        window.alert('密碼不正確');
                      }
                    }}
                  >
                    解鎖觀看
                  </button>
                  <button
                    type="button"
                    className="toolbar-btn"
                    onClick={exitSharedView}
                  >
                    返回我的工作區
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    const sharedSheets = sharedPkg.sheets;
    const curSharedSheet =
      sharedSheets[Math.min(sharedSheetIdx, sharedSheets.length - 1)] ??
      sharedSheets[0];
    const sharedLayout = computeMindMapLayout(curSharedSheet.rootTopic);

    return (
      <div className="app-shell zen-editor">
        <header className="zen-hud">
          <div className="zen-pill zen-pill-left">
            <span className="shared-viewer-banner">👁 分享檢視</span>
            <span className="zen-title">{curSharedSheet.title}</span>
          </div>

          <div className="zen-pill zen-pill-right">
            {sharedPkg.settings.allowDownload ? (
              <>
                <button
                  type="button"
                  className="share-pill-btn"
                  onClick={async () => {
                    const blob = await exportSheetsToXMindBlob(
                      sharedSheets,
                      APP_VERSION,
                    );
                    downloadBlob(blob, `${sharedPkg.title}.xmind`);
                  }}
                >
                  ⬇ 下載 .xmind
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  data-tooltip="下載 PNG 圖片"
                  onClick={() =>
                    exportCanvasToPng(
                      canvasSvgRef.current,
                      sharedLayout,
                      curSharedSheet.title,
                    )
                  }
                >
                  🖼
                </button>
              </>
            ) : (
              <span className="shared-lock-pill">🔒 僅供觀看（未開放下載）</span>
            )}

            {sharedPkg.settings.allowEdit && (
              <button
                type="button"
                className="share-pill-btn"
                onClick={() => {
                  const clonedSheets = sharedSheets.map((s) => ({
                    id: createId(),
                    class: 'sheet' as const,
                    title: s.title,
                    rootTopic: cloneTopicWithNewIds(s.rootTopic, true),
                  }));
                  const item = createMapItemFromSheet(
                    clonedSheets[0],
                    null,
                    clonedSheets,
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    maps: [item, ...prev.maps],
                  }));
                  exitSharedView();
                  setActiveSheetIndex(0);
                  setHistory(createHistory(clonedSheets[0]));
                  setActiveMapId(item.id);
                }}
              >
                ＋ 儲存副本並編輯
              </button>
            )}

            <button
              type="button"
              className="pill-btn"
              data-tooltip="簡報模式 (Pitch)"
              onClick={() => setPitchOpen(true)}
            >
              ▶
            </button>

            <button
              type="button"
              className="pill-btn"
              onClick={exitSharedView}
              data-tooltip="離開分享檢視"
            >
              ✕
            </button>
          </div>
        </header>

        <main className="canvas-container">
          <MindMapCanvas
            svgElementRef={canvasSvgRef}
            rootTopic={curSharedSheet.rootTopic}
            layout={sharedLayout}
            selectedId={selectedId}
            selectedIds={[selectedId]}
            editingId={null}
            viewport={viewport}
            onViewportChange={setViewport}
            onSelect={(id) => setSelectedId(id)}
            onSelectMany={() => {}}
            onStartEdit={() => {}}
            onCommitEdit={() => {}}
            onCancelEdit={() => {}}
            onToggleCollapse={(id) => {
              setSharedPkg((prev) =>
                prev
                  ? {
                      ...prev,
                      sheets: prev.sheets.map((s, idx) =>
                        idx === sharedSheetIdx
                          ? { ...s, rootTopic: toggleCollapse(s.rootTopic, id) }
                          : s,
                      ),
                    }
                  : null,
              );
            }}
            onToggleTodo={() => {}}
            onMoveTopics={() => {}}
            onNodeContextMenu={() => {}}
            onOpenImagePreview={(title, dataUrl) =>
              setViewerTarget({ kind: 'image', title, dataUrl })
            }
            onOpenAttachmentPreview={(attachment) =>
              setViewerTarget({ kind: 'attachment', attachment })
            }
            onOpenNoteEditor={(id) =>
              setNoteEditorTarget({ nodeId: id, readOnly: true })
            }
          />
        </main>

        <footer className="bottom-status-bar">
          <div className="sheet-tabs-group">
            {sharedSheets.map((s, idx) => (
              <div
                key={s.id}
                className={`sheet-tab ${idx === sharedSheetIdx ? 'active' : ''}`}
                onClick={() => setSharedSheetIdx(idx)}
              >
                <span className="sheet-tab-label">{s.title}</span>
              </div>
            ))}
          </div>
          <div className="status-right-group">
            <button
              type="button"
              className="zoom-preset-btn"
              onClick={handleCenter}
            >
              {Math.round(viewport.scale * 100)}%（置中）
            </button>
          </div>
        </footer>

        <PitchOverlay
          open={pitchOpen}
          rootTopic={curSharedSheet.rootTopic}
          onClose={() => setPitchOpen(false)}
        />
        <MediaViewerModal
          target={viewerTarget}
          onClose={() => setViewerTarget(null)}
        />
        {noteEditorTarget && (
          <NoteEditorModal
            open={Boolean(noteEditorTarget)}
            topicTitle={
              findTopic(curSharedSheet.rootTopic, noteEditorTarget.nodeId)
                ?.title ?? curSharedSheet.title
            }
            notes={
              findTopic(curSharedSheet.rootTopic, noteEditorTarget.nodeId)
                ?.notes
            }
            readOnly
            onClose={() => setNoteEditorTarget(null)}
            onSave={() => {}}
          />
        )}
      </div>
    );
  }

  // Cloud Security Gate (Fail-Closed on public online version before exposing workspace/editor)
  if (isWorkspaceLocked) {
    return (
      <SecurityGateOverlay
        onAuthenticated={(sess) => {
          setAuthSession(sess);
          setManualLocked(false);
        }}
      />
    );
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xmind,.md,.markdown"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleImageUpload}
      />
      <input
        ref={attachmentInputRef}
        type="file"
        style={{ display: 'none' }}
        onChange={handleAttachmentUpload}
      />

      {!activeMap ? (
        <WorkspaceDashboard
          workspace={workspace}
          onOpenMap={openMapInEditor}
          onCreateMap={handleCreateMap}
          onImportClick={() => fileInputRef.current?.click()}
          onOpenIntegrations={() => setModalOpen(true)}
          onCreateFolder={(name, parentId) =>
            setWorkspace((prev) => addFolder(prev, name, parentId).data)
          }
          onDeleteFolder={(folderId) =>
            setWorkspace((prev) => deleteFolder(prev, folderId))
          }
          onMoveFolder={(folderId, targetParentId) =>
            setWorkspace((prev) => moveFolder(prev, folderId, targetParentId))
          }
          onToggleStar={(mapId) =>
            setWorkspace((prev) => toggleMapStar(prev, mapId))
          }
          onTrashMap={(mapId, trashed) =>
            setWorkspace((prev) => setMapTrashed(prev, mapId, trashed))
          }
          onPermanentDelete={(mapId) =>
            setWorkspace((prev) => permanentlyDeleteMap(prev, mapId))
          }
          onMoveToFolder={(mapId, folderId) =>
            setWorkspace((prev) => moveMapToFolder(prev, mapId, folderId))
          }
          onExportWorkspaceBackup={() => {
            const blob = new Blob([JSON.stringify(workspace, null, 2)], {
              type: 'application/json;charset=utf-8',
            });
            downloadBlob(blob, `MindMap-Workspace-${APP_VERSION}.json`);
          }}
          onImportWorkspaceBackup={(jsonText) => {
            try {
              const parsed = JSON.parse(jsonText) as WorkspaceData;
              if (Array.isArray(parsed.folders) && Array.isArray(parsed.maps)) {
                setWorkspace(parsed);
              } else {
                window.alert('工作區檔案格式不正確');
              }
            } catch {
              window.alert('無法解析工作區 JSON 檔案');
            }
          }}
          onOpenSecurity={() => setSecurityOpen(true)}
          onLockWorkspace={handleLockWorkspace}
        />
      ) : (
        <div
          className="app-shell zen-editor"
          onClick={() => {
            setOpenMenu(null);
            setContextMenu(null);
            setHamburgerOpen(false);
          }}
        >
          <header className="zen-hud">
            <div
              className="zen-pill zen-pill-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="popover-anchor">
                <button
                  type="button"
                  className={`pill-btn ${hamburgerOpen ? 'active' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    setHamburgerOpen((v) => !v);
                  }}
                  data-tooltip="主選單 (檔案 / 編輯 / 檢視 / 匯出)"
                >
                  ☰
                </button>
                <AppHamburgerMenu
                  open={hamburgerOpen}
                  isStarred={Boolean(activeMap.starred)}
                  canUndo={canUndo(history)}
                  canRedo={canRedo(history)}
                  showCenterToolbar={showCenterToolbar}
                  localFileName={localFileHandle?.name}
                  onClose={() => setHamburgerOpen(false)}
                  onBackToFiles={() => setActiveMapId(null)}
                  onNewMap={() =>
                    handleCreateMap('map', activeMap.folderId ?? null)
                  }
                  onNewSheet={handleAddSheetTab}
                  onRenameMap={startInlineRename}
                  onToggleStar={() =>
                    setWorkspace((prev) => toggleMapStar(prev, activeMap.id))
                  }
                  onOpenLocal={handleOpenLocalFile}
                  onSaveLocal={() => handleSaveLocalFile(false)}
                  onSaveAsLocal={() => handleSaveLocalFile(true)}
                  onImportFile={() => fileInputRef.current?.click()}
                  onDownloadXMind={handleExportXMind}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onOpenSearch={() => setSearchOpen(true)}
                  onActualSize={handleCenter}
                  onFitMap={handleFitMap}
                  onShowBranchOnly={() =>
                    setFocusBranchId((prev) =>
                      prev === selectedId ? null : selectedId,
                    )
                  }
                  onToggleCenterToolbar={() =>
                    setShowCenterToolbar((v) => !v)
                  }
                  onOpenCloudAI={() => setModalOpen(true)}
                  onExportPng={() =>
                    exportCanvasToPng(canvasSvgRef.current, layout, sheet.title)
                  }
                  onExportSvg={() =>
                    exportCanvasToSvg(canvasSvgRef.current, layout, sheet.title)
                  }
                  onExportMarkdown={() => {
                    const md = exportSheetToMarkdown(sheet);
                    downloadBlob(
                      new Blob([md], { type: 'text/markdown;charset=utf-8' }),
                      `${sheet.title}.md`,
                    );
                  }}
                  onExportNotebookLM={() => {
                    const md = exportSheetToMarkdown(sheet, {
                      forNotebookLM: true,
                    });
                    downloadBlob(
                      new Blob([md], { type: 'text/markdown;charset=utf-8' }),
                      `${sheet.title}-NotebookLM.md`,
                    );
                  }}
                  onOpenShortcuts={() => setTutorialOpen(true)}
                  onPrint={() => window.print()}
                />
              </div>

              {renamingTitle ? (
                <input
                  autoFocus
                  className="zen-title-input"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitInlineRename}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') commitInlineRename();
                    if (e.key === 'Escape') setRenamingTitle(false);
                  }}
                />
              ) : (
                <span
                  className="zen-title"
                  onDoubleClick={startInlineRename}
                  data-tooltip="雙擊修改檔名"
                >
                  {sheet.title}
                </span>
              )}

              <button
                type="button"
                className={`pill-btn star-inline ${activeMap.starred ? 'starred' : ''}`}
                onClick={() =>
                  setWorkspace((prev) => toggleMapStar(prev, activeMap.id))
                }
                data-tooltip={activeMap.starred ? '取消星號' : '加入星號'}
              >
                {activeMap.starred ? '★' : '☆'}
              </button>
              <span
                className="zen-dot"
                data-tooltip={`已自動儲存 ${savedTimeText} · ${APP_VERSION}`}
              />
              {localFileHandle && (
                <span
                  className="zen-sync-dot"
                  data-tooltip={
                    localSaveState === 'saving'
                      ? `正在寫入本機：${localFileHandle.name}`
                      : `已連結本機檔案：${localFileHandle.name}`
                  }
                >
                  {localSaveState === 'saving' ? '↻' : '💾'}
                </span>
              )}
              {autoSyncEnabled && (
                <span
                  className="zen-sync-dot"
                  data-tooltip={
                    driveSyncState === 'syncing'
                      ? 'Google Drive 同步中...'
                      : driveSyncState === 'synced'
                        ? 'Google Drive 已同步'
                        : 'Google Drive 自動同步'
                  }
                >
                  {driveSyncState === 'syncing' ? '↻' : '☁'}
                </span>
              )}
            </div>

            {showCenterToolbar && (
              <div
                className="zen-pill zen-pill-center"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="pill-btn"
                  onClick={handleAddChild}
                  data-tooltip="新增子主題 (Tab)"
                >
                  ↳
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={handleAddSibling}
                  disabled={selectedId === 'root'}
                  data-tooltip="新增同級主題 (Enter)"
                >
                  ┼
                </button>
                <span className="pill-sep" />
                <button
                  type="button"
                  className="pill-btn"
                  onClick={handleUndo}
                  disabled={!canUndo(history)}
                  data-tooltip="復原 (⌘Z)"
                >
                  ↶
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={handleRedo}
                  disabled={!canRedo(history)}
                  data-tooltip="重做 (⌘⇧Z)"
                >
                  ↷
                </button>
                <span className="pill-sep" />
                <div className="popover-anchor">
                  <button
                    type="button"
                    className={`pill-btn ${openMenu === 'insert' ? 'active' : ''}`}
                    onClick={() =>
                      setOpenMenu((m) => (m === 'insert' ? null : 'insert'))
                    }
                    data-tooltip="插入筆記、標籤、圖片、公式"
                  >
                    ＋ ▾
                  </button>
                {openMenu === 'insert' && (
                  <div className="popover-menu insert-menu">
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertZone}
                    >
                      <span>🗂</span>
                      <span>Zone（外框分區）</span>
                    </button>
                    <div className="popover-divider" />
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() => handleInsertNote(selectedId)}
                    >
                      <span>📝</span>
                      <span>Note（HTML 筆記）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertLabel}
                    >
                      <span>🏷</span>
                      <span>Label（標籤）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertCallout}
                    >
                      <span>💬</span>
                      <span>Callout（標註氣泡）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertComment}
                    >
                      <span>💭</span>
                      <span>Comment（評論）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() => {
                        setOpenMenu(null);
                        handleToggleTodo(selectedId);
                      }}
                    >
                      <span>☑</span>
                      <span>To-Do（待辦核取方塊）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertTask}
                    >
                      <span>📋</span>
                      <span>Task（任務進度）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertLink}
                    >
                      <span>🔗</span>
                      <span>Link（超連結）</span>
                    </button>
                    <div className="popover-divider" />
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertEmbedLink}
                    >
                      <span>🌐</span>
                      <span>Embed Link（嵌入連結）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() => {
                        setOpenMenu(null);
                        attachmentInputRef.current?.click();
                      }}
                    >
                      <span>📎</span>
                      <span>Attachment（附件）</span>
                    </button>
                    <div className="popover-divider" />
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() =>
                        setSubPicker((p) =>
                          p === 'sticker' ? null : 'sticker',
                        )
                      }
                    >
                      <span>🎯</span>
                      <span>Sticker（貼紙） ▸</span>
                    </button>
                    {subPicker === 'sticker' && (
                      <div className="picker-grid">
                        {['🔥', '⭐', '💡', '🎯', '✅', '🚀', '📌', '❤️', ''].map(
                          (icon, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className="picker-chip"
                              onClick={() => {
                                commitSheet((prev) => ({
                                  ...prev,
                                  rootTopic: updateTopicMeta(
                                    prev.rootTopic,
                                    selectedId,
                                    { sticker: icon || undefined },
                                  ),
                                }));
                                setSubPicker(null);
                                setOpenMenu(null);
                              }}
                            >
                              {icon || '清除'}
                            </button>
                          ),
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() =>
                        setSubPicker((p) =>
                          p === 'illustration' ? null : 'illustration',
                        )
                      }
                    >
                      <span>🎨</span>
                      <span>Illustration（插圖） ▸</span>
                    </button>
                    {subPicker === 'illustration' && (
                      <div className="picker-grid">
                        {['📊', '🧠', '📅', '⚙️', '📚', '🏆', '🧭', ''].map(
                          (icon, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className="picker-chip"
                              onClick={() => {
                                commitSheet((prev) => ({
                                  ...prev,
                                  rootTopic: updateTopicMeta(
                                    prev.rootTopic,
                                    selectedId,
                                    { illustration: icon || undefined },
                                  ),
                                }));
                                setSubPicker(null);
                                setOpenMenu(null);
                              }}
                            >
                              {icon || '清除'}
                            </button>
                          ),
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() => {
                        setOpenMenu(null);
                        imageInputRef.current?.click();
                      }}
                    >
                      <span>🖼</span>
                      <span>Local Image（本機圖片）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertYouTube}
                    >
                      <span>▶️</span>
                      <span>YouTube Video（YouTube 影片）</span>
                    </button>
                    <button
                      type="button"
                      className="popover-item"
                      onClick={handleInsertEquation}
                    >
                      <span>√x</span>
                      <span>Equation（數學公式）</span>
                    </button>
                    <div className="popover-divider" />
                    <button
                      type="button"
                      className="popover-item"
                      onClick={() => {
                        setOpenMenu(null);
                        setModalOpen(true);
                      }}
                    >
                      <span>✨</span>
                      <span>Gemini AI 延伸子主題</span>
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="pill-btn danger"
                onClick={handleDeleteSelected}
                disabled={selectedId === 'root'}
                data-tooltip="刪除選取節點 (Delete)"
              >
                🗑
              </button>
              </div>
            )}

            <div
              className="zen-pill zen-pill-right"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="share-pill-btn"
                onClick={() => setShareOpen(true)}
                data-tooltip="分享與匯出 (Share / Export)"
              >
                Share
              </button>
              <button
                type="button"
                className={`pill-btn ${ganttOpen ? 'active' : ''}`}
                onClick={() => setGanttOpen((v) => !v)}
                data-tooltip="甘特圖 / 任務進度 (Gantt)"
              >
                📊
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => setPitchOpen(true)}
                data-tooltip="簡報模式 (Pitch Mode)"
              >
                ▶
              </button>
              <button
                type="button"
                className={`pill-btn ${rightPanel === 'comments' ? 'active' : ''}`}
                onClick={() =>
                  setRightPanel((p) => (p === 'comments' ? null : 'comments'))
                }
                data-tooltip="評論與筆記 (Comments)"
              >
                💬
              </button>
              <button
                type="button"
                className={`pill-btn ${rightPanel === 'marker' ? 'active' : ''}`}
                onClick={() =>
                  setRightPanel((p) => (p === 'marker' ? null : 'marker'))
                }
                data-tooltip="標記 / 貼紙 / 插圖 (Marker)"
              >
                😊
              </button>
              <button
                type="button"
                className={`pill-btn ${rightPanel === 'format' ? 'active' : ''}`}
                onClick={() =>
                  setRightPanel((p) => (p === 'format' ? null : 'format'))
                }
                data-tooltip="樣式與圖表結構 (Format)"
              >
                ◫
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => setSecurityOpen(true)}
                data-tooltip="安全規範與雙重驗證設定"
              >
                🛡
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={handleLockWorkspace}
                data-tooltip="鎖定工作區並登出"
              >
                🔒
              </button>
            </div>
          </header>

          <main className="canvas-container">
            {displayMode === 'mindmap' ? (
              <MindMapCanvas
                svgElementRef={canvasSvgRef}
                rootTopic={displayedRoot}
                layout={layout}
                selectedId={selectedId}
                selectedIds={selectedIds}
                editingId={editingId}
                viewport={viewport}
                onViewportChange={setViewport}
                onSelect={handleSelect}
                onSelectMany={handleSelectMany}
                onStartEdit={setEditingId}
                onCommitEdit={handleCommitEdit}
                onCancelEdit={() => setEditingId(null)}
                onToggleCollapse={handleToggleCollapse}
                onToggleTodo={handleToggleTodo}
                onMoveTopics={handleMoveTopics}
                onNodeContextMenu={(id, x, y) =>
                  setContextMenu({ nodeId: id, x, y })
                }
                onExternalDrop={handleExternalDrop}
                onOpenImagePreview={(title, dataUrl) =>
                  setViewerTarget({ kind: 'image', title, dataUrl })
                }
                onOpenAttachmentPreview={(attachment) =>
                  setViewerTarget({ kind: 'attachment', attachment })
                }
                onOpenNoteEditor={(id) =>
                  setNoteEditorTarget({ nodeId: id, readOnly: false })
                }
              />
            ) : (
              <OutlinerView
                rootTopic={sheet.rootTopic}
                selectedId={selectedId}
                onSelect={(id) => {
                  setSelectedId(id);
                  setSelectedIds([id]);
                }}
                onUpdateTitle={(id, title) =>
                  commitSheet((prev) => ({
                    ...prev,
                    rootTopic: updateTopicTitle(prev.rootTopic, id, title),
                  }))
                }
                onToggleCollapse={handleToggleCollapse}
                onToggleTodo={handleToggleTodo}
                onAddChild={(parentId) => {
                  let newId = '';
                  commitSheet((prev) => {
                    const res = addChildTopic(prev.rootTopic, parentId);
                    newId = res.newTopicId;
                    return { ...prev, rootTopic: res.root };
                  });
                  if (newId) {
                    setSelectedId(newId);
                    setSelectedIds([newId]);
                  }
                }}
                onAddSibling={(targetId) => {
                  let newId = '';
                  commitSheet((prev) => {
                    const res = addSiblingTopic(prev.rootTopic, targetId);
                    if (!res) return prev;
                    newId = res.newTopicId;
                    return { ...prev, rootTopic: res.root };
                  });
                  if (newId) {
                    setSelectedId(newId);
                    setSelectedIds([newId]);
                  }
                }}
                onDelete={(targetId) => {
                  commitSheet((prev) => {
                    const res = deleteTopic(prev.rootTopic, targetId);
                    return res ? { ...prev, rootTopic: res.root } : prev;
                  });
                }}
              />
            )}

            {searchOpen && (
              <div
                className="search-bar-pill"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  autoFocus
                  className="search-bar-input"
                  placeholder="搜尋節點文字..."
                  value={searchQuery}
                  onChange={(e) => {
                    const q = e.target.value;
                    setSearchQuery(q);
                    const trimmed = q.trim().toLowerCase();
                    if (!trimmed) return;
                    const match = layout.nodes.find((n) =>
                      n.topic.title.toLowerCase().includes(trimmed),
                    );
                    if (match) {
                      setSelectedId(match.topic.id);
                      setSelectedIds([match.topic.id]);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchOpen(false);
                  }}
                />
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => setSearchOpen(false)}
                >
                  ✕
                </button>
              </div>
            )}

            {focusBranchId && (
              <div className="branch-focus-banner">
                <span>僅顯示分支：{displayedRoot.title}</span>
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => setFocusBranchId(null)}
                >
                  顯示全部主題
                </button>
              </div>
            )}

            {contextMenu && (
              <NodeContextMenu
                x={contextMenu.x}
                y={contextMenu.y}
                nodeId={contextMenu.nodeId}
                isRoot={contextMenu.nodeId === sheet.rootTopic.id}
                hasChildren={
                  getAttachedChildren(
                    findTopic(sheet.rootTopic, contextMenu.nodeId) ??
                      sheet.rootTopic,
                  ).length > 0
                }
                isCollapsed={Boolean(
                  findTopic(sheet.rootTopic, contextMenu.nodeId)?.collapsed,
                )}
                hasClipboard={Boolean(clipboardTopic)}
                onClose={() => setContextMenu(null)}
                onInsertZone={handleInsertZone}
                onInsertNote={() => handleInsertNote(contextMenu.nodeId)}
                onInsertLabel={handleInsertLabel}
                onToggleTodo={() => handleToggleTodo(contextMenu.nodeId)}
                onInsertTask={handleInsertTask}
                onInsertLink={handleInsertLink}
                onInsertEmbedLink={handleInsertEmbedLink}
                onInsertCallout={handleInsertCallout}
                onInsertComment={handleInsertComment}
                onInsertAttachment={() => attachmentInputRef.current?.click()}
                onPickSticker={(sticker) =>
                  commitSheet((prev) => ({
                    ...prev,
                    rootTopic: updateTopicMeta(
                      prev.rootTopic,
                      contextMenu.nodeId,
                      { sticker: sticker || undefined },
                    ),
                  }))
                }
                onPickIllustration={(illustration) =>
                  commitSheet((prev) => ({
                    ...prev,
                    rootTopic: updateTopicMeta(
                      prev.rootTopic,
                      contextMenu.nodeId,
                      { illustration: illustration || undefined },
                    ),
                  }))
                }
                onInsertImage={() => imageInputRef.current?.click()}
                onInsertYouTube={handleInsertYouTube}
                onInsertEquation={handleInsertEquation}
                onGrowIdeas={() => runGeminiPreset(contextMenu.nodeId, 'ideas')}
                onWorkBreakdown={() =>
                  runGeminiPreset(contextMenu.nodeId, 'breakdown')
                }
                onExplainTopic={() =>
                  runGeminiPreset(contextMenu.nodeId, 'explain')
                }
                onCopy={handleCopySelected}
                onCut={handleCutSelected}
                onPaste={handlePasteAsChild}
                onDuplicate={handleDuplicateSelected}
                onDelete={handleDeleteSelected}
                onDeleteSingle={handleDeleteSingleTopic}
                onToggleCollapse={() => handleToggleCollapse(contextMenu.nodeId)}
                onUnfoldAll={() => handleUnfoldAll(contextMenu.nodeId)}
                onShowBranchOnly={() =>
                  setFocusBranchId((prev) =>
                    prev === contextMenu.nodeId ? null : contextMenu.nodeId,
                  )
                }
                onNewSheetFromTopic={() =>
                  handleNewSheetFromTopic(contextMenu.nodeId)
                }
              />
            )}

            {selectedIds.length > 1 && (
              <div className="floating-hints">
                已選取 {selectedIds.length} 個節點（可直接拖曳或按 Delete 刪除）
              </div>
            )}

            <RightSidePanels
              mode={rightPanel}
              rootTopic={sheet.rootTopic}
              selectedTopic={
                findTopic(sheet.rootTopic, selectedId) ?? sheet.rootTopic
              }
              currentDirection={currentDirection}
              onClose={() => setRightPanel(null)}
              onSelectTopic={(id) => {
                setSelectedId(id);
                setSelectedIds([id]);
              }}
              onUpdateStyle={(style) =>
                commitSheet((prev) => ({
                  ...prev,
                  rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
                    style,
                  }),
                }))
              }
              onSetMarker={(marker) =>
                commitSheet((prev) => ({
                  ...prev,
                  rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
                    marker,
                  }),
                }))
              }
              onSetSticker={(sticker) =>
                commitSheet((prev) => ({
                  ...prev,
                  rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
                    sticker,
                  }),
                }))
              }
              onSetIllustration={(illustration) =>
                commitSheet((prev) => ({
                  ...prev,
                  rootTopic: updateTopicMeta(prev.rootTopic, selectedId, {
                    illustration,
                  }),
                }))
              }
              onSetComment={(id, comment) =>
                commitSheet((prev) => ({
                  ...prev,
                  rootTopic: updateTopicMeta(prev.rootTopic, id, { comment }),
                }))
              }
              onChangeDirection={handleDirectionChange}
              onOpenNoteEditor={(id) =>
                setNoteEditorTarget({ nodeId: id, readOnly: false })
              }
            />

            <GanttDrawer
              open={ganttOpen}
              rootTopic={sheet.rootTopic}
              onClose={() => setGanttOpen(false)}
              onSelectTopic={(id) => {
                setSelectedId(id);
                setSelectedIds([id]);
              }}
              onUpdateTask={(id, task) =>
                commitSheet((prev) => ({
                  ...prev,
                  rootTopic: updateTopicMeta(prev.rootTopic, id, { task }),
                }))
              }
            />
          </main>

          <BottomStatusBar
            sheets={activeSheets}
            activeSheetIndex={activeSheetIndex}
            scale={viewport.scale}
            displayMode={displayMode}
            onSelectSheet={handleSelectSheetTab}
            onAddSheet={handleAddSheetTab}
            onRenameSheet={handleRenameSheetTab}
            onDuplicateSheet={handleDuplicateSheetTab}
            onDeleteSheet={handleDeleteSheetTab}
            onSaveSheetAsMap={handleSaveSheetAsStandaloneMap}
            onCopySheetLink={async (idx) => {
              const target = activeSheets[idx] ?? sheet;
              const md = exportSheetToMarkdown(target);
              await navigator.clipboard.writeText(md);
            }}
            onSetZoomPercent={(pct) =>
              setViewport((v) => ({ ...v, scale: pct / 100 }))
            }
            onFitMap={handleFitMap}
            onToggleDisplayMode={() =>
              setDisplayMode((m) => (m === 'mindmap' ? 'outliner' : 'mindmap'))
            }
          />
        </div>
      )}

      <ShareModal
        open={shareOpen}
        sheetTitle={sheet.title}
        sheets={activeSheets}
        onClose={() => setShareOpen(false)}
        onExportXMind={handleExportXMind}
        onExportPng={() =>
          exportCanvasToPng(canvasSvgRef.current, layout, sheet.title)
        }
        onExportSvg={() =>
          exportCanvasToSvg(canvasSvgRef.current, layout, sheet.title)
        }
        onExportMarkdown={() => {
          const md = exportSheetToMarkdown(sheet);
          downloadBlob(
            new Blob([md], { type: 'text/markdown;charset=utf-8' }),
            `${sheet.title}.md`,
          );
        }}
        onExportNotebookLM={() => {
          const md = exportSheetToMarkdown(sheet, { forNotebookLM: true });
          downloadBlob(
            new Blob([md], { type: 'text/markdown;charset=utf-8' }),
            `${sheet.title}-NotebookLM.md`,
          );
        }}
        onPrintPdf={() => window.print()}
        onOpenCloudAI={() => setModalOpen(true)}
        onCopyMarkdownOutline={async () => {
          const md = exportSheetToMarkdown(sheet);
          await navigator.clipboard.writeText(md);
        }}
        onPreviewSharedUrl={async (url) => {
          const hashIdx = url.indexOf('#share=');
          if (hashIdx >= 0) {
            const hashSlice = url.slice(hashIdx);
            window.location.hash = hashSlice;
            const pkg = await decodeSharedPackage(hashSlice);
            if (pkg) {
              setSharedPkg(pkg);
              setSharedSheetIdx(0);
              setShareUnlocked(!pkg.settings.password);
              setSharePwInput('');
            }
          }
        }}
      />

      <PitchOverlay
        open={pitchOpen}
        rootTopic={sheet.rootTopic}
        onClose={() => setPitchOpen(false)}
      />

      <IntegrationsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        sheetTitle={sheet.title}
        selectedTopicTitle={selectedTopicTitle}
        driveToken={driveToken}
        onDriveTokenChange={setDriveToken}
        autoSyncEnabled={autoSyncEnabled}
        onAutoSyncChange={(enabled) => {
          setAutoSyncEnabled(enabled);
          setDriveAutoSyncEnabled(enabled);
        }}
        activeDriveFileId={activeMap?.driveFileId}
        onDriveFileLinked={(fileId) => {
          if (!activeMapId) return;
          setWorkspace((prev) => ({
            ...prev,
            maps: prev.maps.map((m) =>
              m.id === activeMapId ? { ...m, driveFileId: fileId } : m,
            ),
          }));
        }}
        workspaceJson={JSON.stringify(workspace)}
        onRestoreWorkspaceJson={(jsonText) => {
          try {
            const parsed = JSON.parse(jsonText) as WorkspaceData;
            if (Array.isArray(parsed.folders) && Array.isArray(parsed.maps)) {
              setWorkspace(parsed);
              if (activeMapId) {
                const updatedMap = parsed.maps.find((m) => m.id === activeMapId);
                if (updatedMap) {
                  setHistory(createHistory(getMapSheets(updatedMap)[0]));
                }
              }
            }
          } catch {
            window.alert('雲端工作區資料解析失敗');
          }
        }}
        onExportXMindBlob={() =>
          exportSheetsToXMindBlob(activeSheets, APP_VERSION)
        }
        onImportXMindBuffer={async (buf) => {
          const sheets = await importXMindSheetsFromBuffer(buf);
          openImportedSheets(sheets);
        }}
        onExportNotebookLMMarkdown={() => {
          const md = exportSheetToMarkdown(sheet, { forNotebookLM: true });
          downloadBlob(
            new Blob([md], { type: 'text/markdown;charset=utf-8' }),
            `${sheet.title}-NotebookLM.md`,
          );
        }}
        onCopyNotebookLMMarkdown={async () => {
          const md = exportSheetToMarkdown(sheet, { forNotebookLM: true });
          await navigator.clipboard.writeText(md);
        }}
        onImportMarkdownText={(md) => {
          const imported = importMarkdownToSheet(md, 'NotebookLM 匯入');
          openImportedSheets([imported]);
        }}
        onAddGeminiSubtopics={handleAddGeminiSubtopics}
      />

      <TutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
      />

      <MediaViewerModal
        target={viewerTarget}
        onClose={() => setViewerTarget(null)}
        onDownloadDriveFile={
          driveToken
            ? (fileId) => downloadDriveFileBuffer(driveToken, fileId)
            : undefined
        }
      />

      {noteEditorTarget && (
        <NoteEditorModal
          open={Boolean(noteEditorTarget)}
          topicTitle={
            findTopic(sheet.rootTopic, noteEditorTarget.nodeId)?.title ??
            sheet.rootTopic.title
          }
          notes={findTopic(sheet.rootTopic, noteEditorTarget.nodeId)?.notes}
          readOnly={noteEditorTarget.readOnly}
          onClose={() => setNoteEditorTarget(null)}
          onSave={(nextNotes) => {
            const tid = noteEditorTarget.nodeId;
            commitSheet((prev) => ({
              ...prev,
              rootTopic: updateTopicMeta(prev.rootTopic, tid, {
                notes: nextNotes,
              }),
            }));
          }}
        />
      )}

      <SecuritySettingsModal
        open={securityOpen}
        session={authSession}
        onClose={() => setSecurityOpen(false)}
        onLockNow={handleLockWorkspace}
        onSessionChange={(sess) => {
          setAuthSession(sess);
          setManualLocked(false);
        }}
      />
    </>
  );
}

export default App;
