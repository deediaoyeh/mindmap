import type { Sheet, Topic } from './types';

export const PUBLIC_ONLINE_SHARE_BASE =
  'https://deediaoyeh.github.io/mindmap-pro/';

export interface ShareSettings {
  allowEdit: boolean;
  allowDownload: boolean;
  password?: string;
}

export interface SharedPackage {
  v: 1;
  title: string;
  settings: ShareSettings;
  sheets: Sheet[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function slimTopicForUrl(topic: Topic): Topic {
  const next: Topic = { ...topic };
  // Omit huge base64 local blobs (>24KB) so URL stays compact; Drive URLs & SVG badges remain intact.
  if (next.imageDataUrl && next.imageDataUrl.length > 24000) {
    delete next.imageDataUrl;
  }
  if (next.attachment?.dataUrl && next.attachment.dataUrl.length > 24000) {
    next.attachment = { ...next.attachment, dataUrl: undefined };
  }
  if (
    next.notes?.realHTML?.content &&
    next.notes.realHTML.content.length > 32000
  ) {
    next.notes = next.notes.plain ? { plain: next.notes.plain } : undefined;
  }
  if (next.children?.attached) {
    next.children = {
      attached: next.children.attached.map(slimTopicForUrl),
    };
  }
  return next;
}

function prepareSlimBytes(pkg: SharedPackage): Uint8Array {
  const slimPkg: SharedPackage = {
    ...pkg,
    sheets: pkg.sheets.map((s) => ({
      ...s,
      rootTopic: slimTopicForUrl(s.rootTopic),
    })),
  };
  return new TextEncoder().encode(JSON.stringify(slimPkg));
}

export function resolveShareBaseUrl(loc?: {
  protocol?: string;
  hostname?: string;
  origin?: string;
  pathname?: string;
}): string {
  if (!loc) return PUBLIC_ONLINE_SHARE_BASE;
  const proto = loc.protocol ?? '';
  const host = loc.hostname ?? '';
  if (
    proto === 'file:' ||
    !loc.origin ||
    loc.origin === 'null' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1'
  ) {
    return PUBLIC_ONLINE_SHARE_BASE;
  }
  return `${loc.origin}${loc.pathname ?? '/'}`;
}

/**
 * Synchronous non-blocking encoder (`u.<base64url>`) so UI immediately has a valid share URL
 * without waiting on async stream compression.
 */
export function encodeSharedPackageSync(pkg: SharedPackage): string {
  return `u.${bytesToBase64Url(prepareSlimBytes(pkg))}`;
}

export function buildShareUrlSync(baseUrl: string, pkg: SharedPackage): string {
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}#share=${encodeSharedPackageSync(pkg)}`;
}

async function pipeWithTimeout(
  stream: ReadableStream<Uint8Array>,
  timeoutMs = 1500,
): Promise<Uint8Array> {
  const bufPromise = new Response(stream).arrayBuffer();
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('stream timeout')), timeoutMs);
  });
  const buf = await Promise.race([bufPromise, timeoutPromise]);
  return new Uint8Array(buf);
}

export async function encodeSharedPackage(pkg: SharedPackage): Promise<string> {
  const rawBytes = prepareSlimBytes(pkg);

  if (typeof CompressionStream !== 'undefined') {
    try {
      // Pipe readable -> CompressionStream concurrently so internal backpressure NEVER deadlocks!
      const compressedStream = new Blob([rawBytes])
        .stream()
        .pipeThrough(
          new CompressionStream('deflate-raw') as unknown as ReadableWritablePair<
            Uint8Array,
            Uint8Array
          >,
        );
      const compressedBytes = await pipeWithTimeout(compressedStream, 1500);
      if (compressedBytes.length > 0 && compressedBytes.length < rawBytes.length) {
        return `z.${bytesToBase64Url(compressedBytes)}`;
      }
    } catch {
      // Fallback cleanly to uncompressed base64url
    }
  }

  return `u.${bytesToBase64Url(rawBytes)}`;
}

export async function decodeSharedPackage(
  token: string,
): Promise<SharedPackage | null> {
  try {
    const hashIdx = token.indexOf('#share=');
    const rawPart = hashIdx >= 0 ? token.slice(hashIdx) : token;
    const trimmed = rawPart.trim().replace(/^#?share=/, '');
    if (!trimmed) return null;

    let jsonBytes: Uint8Array;
    if (trimmed.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
      const compressed = base64UrlToBytes(trimmed.slice(2));
      const decompressedStream = new Blob([compressed])
        .stream()
        .pipeThrough(
          new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<
            Uint8Array,
            Uint8Array
          >,
        );
      jsonBytes = await pipeWithTimeout(decompressedStream, 2500);
    } else if (trimmed.startsWith('u.')) {
      jsonBytes = base64UrlToBytes(trimmed.slice(2));
    } else {
      return null;
    }

    const parsed = JSON.parse(
      new TextDecoder().decode(jsonBytes),
    ) as SharedPackage;
    if (parsed && parsed.v === 1 && Array.isArray(parsed.sheets)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function buildShareUrl(
  baseUrl: string,
  pkg: SharedPackage,
): Promise<string> {
  const encoded = await encodeSharedPackage(pkg);
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}#share=${encoded}`;
}
