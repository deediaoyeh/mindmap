import { describe, expect, it } from 'vitest';
import {
  buildShareUrl,
  buildShareUrlSync,
  decodeSharedPackage,
  encodeSharedPackage,
  PUBLIC_ONLINE_SHARE_BASE,
  resolveShareBaseUrl,
} from './shareUrlCodec';
import { addChildTopic, createInitialSheet } from './topicTree';

describe('shareUrlCodec', () => {
  it('encodes and decodes sheets synchronously and asynchronously without stream deadlock', async () => {
    let root = createInitialSheet().rootTopic;
    // Create a large tree (>64KB JSON) to verify CompressionStream/DecompressionStream never deadlocks on backpressure
    for (let i = 0; i < 180; i += 1) {
      root = addChildTopic(
        root,
        'root',
        `大型心智圖測試節點 #${i} — 包含完整中文說明與分類資訊`,
      ).root;
    }
    const largeSheet = { ...createInitialSheet(), rootTopic: root };

    const syncUrl = buildShareUrlSync(PUBLIC_ONLINE_SHARE_BASE, {
      v: 1,
      title: largeSheet.title,
      settings: { allowEdit: true, allowDownload: true },
      sheets: [largeSheet],
    });
    expect(syncUrl.startsWith(`${PUBLIC_ONLINE_SHARE_BASE}#share=u.`)).toBe(true);
    const decodedSync = await decodeSharedPackage(syncUrl);
    expect(decodedSync?.sheets[0].rootTopic.children?.attached?.length).toBe(183);

    const token = await encodeSharedPackage({
      v: 1,
      title: largeSheet.title,
      settings: {
        allowEdit: false,
        allowDownload: true,
        password: '1234',
      },
      sheets: [largeSheet],
    });

    const decoded = await decodeSharedPackage(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.title).toBe(largeSheet.title);
    expect(decoded?.settings.allowEdit).toBe(false);
    expect(decoded?.settings.allowDownload).toBe(true);
    expect(decoded?.settings.password).toBe('1234');
    expect(decoded?.sheets[0].rootTopic.children?.attached?.length).toBe(183);

    const fullUrl = await buildShareUrl('https://mindmap.example.com/', {
      v: 1,
      title: largeSheet.title,
      settings: { allowEdit: false, allowDownload: false },
      sheets: [largeSheet],
    });
    const fromFullUrl = await decodeSharedPackage(fullUrl);
    expect(fromFullUrl?.settings.allowDownload).toBe(false);
  });

  it('resolves localhost and file:// origins to public GitHub Pages URL', () => {
    expect(
      resolveShareBaseUrl({
        protocol: 'file:',
        origin: 'null',
        pathname: '/Users/test/MindMap.html',
      }),
    ).toBe(PUBLIC_ONLINE_SHARE_BASE);
    expect(
      resolveShareBaseUrl({
        protocol: 'http:',
        hostname: 'localhost',
        origin: 'http://localhost:5173',
        pathname: '/',
      }),
    ).toBe(PUBLIC_ONLINE_SHARE_BASE);
    expect(
      resolveShareBaseUrl({
        protocol: 'https:',
        hostname: 'deediaoyeh.github.io',
        origin: 'https://deediaoyeh.github.io',
        pathname: '/mindmap-pro/',
      }),
    ).toBe('https://deediaoyeh.github.io/mindmap-pro/');
  });
});
