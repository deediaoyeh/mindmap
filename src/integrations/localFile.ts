/**
 * Local disk file read/write helper using the browser File System Access API
 * (`showOpenFilePicker` / `showSaveFilePicker`) with clean download fallback.
 */

export interface LocalFileHandleLike {
  name: string;
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
  getFile: () => Promise<File>;
}

declare global {
  interface Window {
    showOpenFilePicker?: (options?: {
      multiple?: boolean;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<LocalFileHandleLike[]>;
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<LocalFileHandleLike>;
  }
}

export function supportsNativeFilePicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.showSaveFilePicker === 'function'
  );
}

export async function writeBlobToHandle(
  handle: LocalFileHandleLike,
  blob: Blob,
): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

export async function saveAsLocalXMindFile(
  suggestedTitle: string,
  blob: Blob,
): Promise<LocalFileHandleLike | null> {
  const safeName = suggestedTitle.endsWith('.xmind')
    ? suggestedTitle
    : `${suggestedTitle}.xmind`;

  if (typeof window !== 'undefined' && window.showSaveFilePicker) {
    const handle = await window.showSaveFilePicker({
      suggestedName: safeName,
      types: [
        {
          description: 'XMind Workbook (.xmind)',
          accept: { 'application/octet-stream': ['.xmind'] },
        },
      ],
    });
    await writeBlobToHandle(handle, blob);
    return handle;
  }

  // Fallback for browsers without File System Access API (e.g. Safari/Firefox)
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  URL.revokeObjectURL(url);
  return null;
}

export async function openLocalXMindWithPicker(): Promise<{
  handle: LocalFileHandleLike;
  file: File;
} | null> {
  if (typeof window === 'undefined' || !window.showOpenFilePicker) {
    return null;
  }
  const [handle] = await window.showOpenFilePicker({
    multiple: false,
    types: [
      {
        description: 'MindMap / Markdown',
        accept: {
          'application/octet-stream': ['.xmind'],
          'text/markdown': ['.md', '.markdown'],
        },
      },
    ],
  });
  if (!handle) return null;
  const file = await handle.getFile();
  return { handle, file };
}
