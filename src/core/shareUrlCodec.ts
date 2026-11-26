import type { Sheet, Topic } from './types';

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
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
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
  if (next.children?.attached) {
    next.children = {
      attached: next.children.attached.map(slimTopicForUrl),
    };
  }
  return next;
}

export async function encodeSharedPackage(pkg: SharedPackage): Promise<string> {
  const slimPkg: SharedPackage = {
    ...pkg,
    sheets: pkg.sheets.map((s) => ({
      ...s,
      rootTopic: slimTopicForUrl(s.rootTopic),
    })),
  };
  const json = JSON.stringify(slimPkg);
  const rawBytes = new TextEncoder().encode(json);

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      await writer.write(rawBytes);
      await writer.close();
      const compressedBuf = await new Response(cs.readable).arrayBuffer();
      return `z.${bytesToBase64Url(new Uint8Array(compressedBuf))}`;
    } catch {
      // Fallback to uncompressed base64url
    }
  }

  return `u.${bytesToBase64Url(rawBytes)}`;
}

export async function decodeSharedPackage(
  token: string,
): Promise<SharedPackage | null> {
  try {
    const trimmed = token.trim().replace(/^#?share=/, '');
    if (!trimmed) return null;

    let jsonBytes: Uint8Array;
    if (trimmed.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
      const compressed = base64UrlToBytes(trimmed.slice(2));
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      await writer.write(compressed);
      await writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      jsonBytes = new Uint8Array(buf);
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
