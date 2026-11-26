import type { Sheet } from './types';

const STORAGE_KEY = 'mindmap.autosave.v1';

export function loadSavedSheet(): Sheet | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Sheet;
    if (
      parsed &&
      parsed.class === 'sheet' &&
      parsed.rootTopic &&
      typeof parsed.rootTopic.id === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSheetToLocal(sheet: Sheet): number {
  const now = Date.now();
  if (typeof window === 'undefined') return now;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sheet));
  } catch {
    // Ignore storage quota errors cleanly.
  }
  return now;
}
