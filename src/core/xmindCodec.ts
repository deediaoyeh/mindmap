import JSZip from 'jszip';
import { sanitizeNoteHtml } from './noteSanitizer';
import { createId } from './topicTree';
import type { LayoutDirection, Sheet, Topic } from './types';

interface RawXMindTopic {
  id?: string;
  title?: string;
  structureClass?: string;
  children?: {
    attached?: RawXMindTopic[];
  };
  notes?: {
    plain?: {
      content?: string;
    };
    realHTML?: {
      content?: string;
    };
  };
  labels?: string[];
}

interface RawXMindSheet {
  id?: string;
  class?: string;
  title?: string;
  rootTopic?: RawXMindTopic;
}

function toInternalDirection(structureClass?: string): LayoutDirection {
  if (structureClass && structureClass.includes('logic.right')) {
    return 'logic-right';
  }
  return 'map';
}

function toXMindStructureClass(direction?: LayoutDirection): string {
  return direction === 'logic-right'
    ? 'org.xmind.ui.logic.right'
    : 'org.xmind.ui.map.unbalanced';
}

function normalizeTopic(raw: RawXMindTopic, isRoot = false): Topic {
  const attached = raw.children?.attached?.map((c) => normalizeTopic(c, false));
  const topic: Topic = {
    id: isRoot ? 'root' : raw.id || createId(),
    title: raw.title ?? '未命名主題',
  };
  if (isRoot) {
    topic.structureClass = toInternalDirection(raw.structureClass);
  }
  if (attached && attached.length > 0) {
    topic.children = { attached };
  }
  if (raw.notes?.plain?.content || raw.notes?.realHTML?.content) {
    const cleanHtml = raw.notes?.realHTML?.content
      ? sanitizeNoteHtml(raw.notes.realHTML.content)
      : undefined;
    topic.notes = {
      ...(raw.notes?.plain?.content
        ? { plain: { content: raw.notes.plain.content } }
        : {}),
      ...(cleanHtml ? { realHTML: { content: cleanHtml } } : {}),
    };
  }
  if (raw.labels && raw.labels.length > 0) {
    topic.labels = raw.labels;
  }
  return topic;
}

function serializeTopic(topic: Topic, isRoot = false): RawXMindTopic {
  const attached = topic.children?.attached?.map((c) =>
    serializeTopic(c, false),
  );
  const out: RawXMindTopic = {
    id: topic.id,
    title: topic.title,
  };
  if (isRoot) {
    out.structureClass = toXMindStructureClass(topic.structureClass);
  }
  if (attached && attached.length > 0) {
    out.children = { attached };
  }
  if (topic.notes?.plain?.content || topic.notes?.realHTML?.content) {
    out.notes = topic.notes;
  }
  if (topic.labels && topic.labels.length > 0) {
    out.labels = topic.labels;
  }
  return out;
}

/**
 * Lightweight parser for XMind 8 legacy `content.xml` (`<sheet>` / `<topic>` / `<title>`).
 * Works in both browser and Node test environments without external XML dependencies.
 */
export function parseLegacyContentXml(xml: string): Sheet {
  const decodeXml = (s: string) =>
    s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');

  const sheetTitleMatch = xml.match(
    /<sheet[^>]*>[\s\S]*?<title[^>]*>([\s\S]*?)<\/title>/,
  );
  const tokenRegex =
    /<(\/topics|topics|\/topic|topic|\/title|title)([^>]*)>([^<]*)/g;

  interface Frame {
    topic: Topic;
    inAttachedTopics: boolean;
  }

  const stack: Frame[] = [];
  let rootTopic: Topic | null = null;
  let readingTitle = false;
  let titleBuffer = '';

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(xml)) !== null) {
    const [, tag, attrs, textAfter] = match;

    if (tag === 'topic') {
      const idMatch = attrs.match(/\bid="([^"]*)"/);
      const structMatch = attrs.match(/\bstructure-class="([^"]*)"/);
      const isRoot = rootTopic === null;
      const newTopic: Topic = {
        id: isRoot ? 'root' : idMatch?.[1] || createId(),
        title: '未命名主題',
        ...(isRoot
          ? { structureClass: toInternalDirection(structMatch?.[1]) }
          : {}),
      };

      if (isRoot) {
        rootTopic = newTopic;
      } else if (stack.length > 0) {
        const parentFrame = stack[stack.length - 1];
        if (parentFrame.inAttachedTopics) {
          parentFrame.topic.children = parentFrame.topic.children ?? {};
          parentFrame.topic.children.attached =
            parentFrame.topic.children.attached ?? [];
          parentFrame.topic.children.attached.push(newTopic);
        }
      }

      stack.push({ topic: newTopic, inAttachedTopics: false });
    } else if (tag === '/topic') {
      stack.pop();
    } else if (tag === 'topics') {
      const typeMatch = attrs.match(/\btype="([^"]*)"/);
      if (stack.length > 0 && (!typeMatch || typeMatch[1] === 'attached')) {
        stack[stack.length - 1].inAttachedTopics = true;
      }
    } else if (tag === '/topics') {
      if (stack.length > 0) {
        stack[stack.length - 1].inAttachedTopics = false;
      }
    } else if (tag === 'title') {
      readingTitle = true;
      titleBuffer = textAfter;
    } else if (tag === '/title') {
      if (readingTitle && stack.length > 0) {
        const clean = decodeXml(titleBuffer).trim();
        if (clean) {
          stack[stack.length - 1].topic.title = clean;
        }
      }
      readingTitle = false;
      titleBuffer = '';
    }
  }

  return {
    id: createId(),
    class: 'sheet',
    title: sheetTitleMatch ? decodeXml(sheetTitleMatch[1]).trim() : '匯入的心智圖',
    rootTopic: rootTopic ?? { id: 'root', title: '中心主題', structureClass: 'map' },
  };
}

export async function importXMindSheetsFromBuffer(
  data: ArrayBuffer | Uint8Array,
): Promise<Sheet[]> {
  const zip = await JSZip.loadAsync(data);

  const jsonFile = zip.file('content.json');
  if (jsonFile) {
    const text = await jsonFile.async('string');
    const parsed = JSON.parse(text) as RawXMindSheet[] | RawXMindSheet;
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const valid = list.filter((s) => s && s.rootTopic);
    if (valid.length === 0) {
      throw new Error('content.json 缺少有效的 rootTopic');
    }
    return valid.map((item, idx) => ({
      id: item.id || createId(),
      class: 'sheet',
      title: item.title || `心智圖 ${idx + 1}`,
      rootTopic: normalizeTopic(item.rootTopic!, true),
    }));
  }

  const xmlFile = zip.file('content.xml');
  if (xmlFile) {
    const xml = await xmlFile.async('string');
    return [parseLegacyContentXml(xml)];
  }

  throw new Error('此 .xmind 檔案中找不到 content.json 或 content.xml');
}

export async function importXMindFromBuffer(
  data: ArrayBuffer | Uint8Array,
): Promise<Sheet> {
  const sheets = await importXMindSheetsFromBuffer(data);
  return sheets[0];
}

export async function exportSheetsToXMindBlob(
  sheets: Sheet[],
  appVersion = '1.0.0',
): Promise<Blob> {
  const zip = new JSZip();

  const xmindSheets: RawXMindSheet[] = sheets.map((sheet) => ({
    id: sheet.id,
    class: 'sheet',
    title: sheet.title,
    rootTopic: serializeTopic(sheet.rootTopic, true),
  }));

  zip.file('content.json', JSON.stringify(xmindSheets, null, 2));
  zip.file(
    'metadata.json',
    JSON.stringify(
      {
        creator: {
          name: 'MindMap Web',
          version: appVersion,
        },
      },
      null,
      2,
    ),
  );
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        'file-entries': {
          'content.json': {},
          'metadata.json': {},
        },
      },
      null,
      2,
    ),
  );

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function exportSheetToXMindBlob(
  sheet: Sheet,
  appVersion = '1.0.0',
): Promise<Blob> {
  return exportSheetsToXMindBlob([sheet], appVersion);
}
