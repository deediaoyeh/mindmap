import type { LayoutResult } from './types';

function computeBounds(layout: LayoutResult) {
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
  if (!Number.isFinite(minX)) {
    return { x: -200, y: -150, width: 400, height: 300 };
  }
  const pad = 48;
  return {
    x: minX - pad,
    y: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };
}

function buildStandaloneSvgMarkup(
  svgElement: SVGSVGElement,
  layout: LayoutResult,
): { markup: string; width: number; height: number } {
  const bounds = computeBounds(layout);
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute(
    'viewBox',
    `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`,
  );
  clone.setAttribute('width', String(Math.ceil(bounds.width)));
  clone.setAttribute('height', String(Math.ceil(bounds.height)));

  // Reset pan/zoom transform on the root <g> so the full map is framed cleanly.
  const rootGroup = clone.querySelector('g');
  if (rootGroup) {
    rootGroup.setAttribute('transform', 'translate(0, 0) scale(1)');
  }

  const serializer = new XMLSerializer();
  return {
    markup: serializer.serializeToString(clone),
    width: Math.ceil(bounds.width),
    height: Math.ceil(bounds.height),
  };
}

export function exportCanvasToSvg(
  svgElement: SVGSVGElement | null,
  layout: LayoutResult,
  fileName: string,
): void {
  if (!svgElement) return;
  const { markup } = buildStandaloneSvgMarkup(svgElement, layout);
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportCanvasToPng(
  svgElement: SVGSVGElement | null,
  layout: LayoutResult,
  fileName: string,
): Promise<void> {
  if (!svgElement) return;
  const { markup, width, height } = buildStandaloneSvgMarkup(
    svgElement,
    layout,
  );
  const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('PNG 轉換失敗'));
      img.src = svgUrl;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!pngBlob) return;

    const pngUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${fileName}.png`;
    a.click();
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
