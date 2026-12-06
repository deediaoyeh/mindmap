import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' blob: https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "frame-src 'self' data: blob: https://accounts.google.com https://www.youtube.com https://www.youtube-nocookie.com",
  "connect-src 'self' data: blob: https://accounts.google.com https://www.googleapis.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function readCurrentAppVersion(): string {
  try {
    const raw = fs.readFileSync(
      path.resolve(__dirname, 'src/version.ts'),
      'utf-8',
    );
    return raw.match(/v\d{4}\.\d{2}\.\d{2}-\d{4}/)?.[0] ?? 'v1.0.0';
  } catch {
    return 'v1.0.0';
  }
}

export default defineConfig({
  base: './',
  server: {
    port: 5188,
    host: true,
  },
  plugins: [
    react(),
    {
      name: 'inject-security-headers-and-version',
      apply: 'build',
      transformIndexHtml(html) {
        const metaTags =
          `    <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />\n` +
          `    <meta http-equiv="Pragma" content="no-cache" />\n` +
          `    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />\n` +
          `    <meta name="referrer" content="strict-origin-when-cross-origin" />`;
        return html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n${metaTags}`,
        );
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify(
            {
              version: readCurrentAppVersion(),
              builtAt: new Date().toISOString(),
            },
            null,
            2,
          ),
        });
      },
    },
  ],
});
