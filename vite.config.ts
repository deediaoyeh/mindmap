import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' blob: https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "frame-src 'self' data: blob: https://www.youtube.com https://www.youtube-nocookie.com https://accounts.google.com",
  "connect-src 'self' data: blob: https://script.google.com https://script.googleusercontent.com https://www.googleapis.com https://accounts.google.com https://generativelanguage.googleapis.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'inject-security-headers',
      apply: 'build',
      transformIndexHtml(html) {
        const metaTags =
          `    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />\n` +
          `    <meta name="referrer" content="strict-origin-when-cross-origin" />`;
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n${metaTags}`);
      },
    },
  ],
});
