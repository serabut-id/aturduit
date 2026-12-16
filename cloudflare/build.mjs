import { dashboardHtml } from './dashboard/build.mjs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const clientId = process.env.ATURDUIT_GOOGLE_CLIENT_ID || '';
if (clientId && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
  throw new Error('Invalid Google OAuth client ID.');
}
const config = JSON.stringify({ clientId });
const source = await dashboardHtml();
const html = source.replace('</head>', [
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<meta name="theme-color" content="#f7f8f2">',
  '<link rel="manifest" href="/aturduit.webmanifest">',
  '<link rel="apple-touch-icon" href="/icons/aturduit-192.png?v=3">',
  `<script type="application/json" id="ad-google-config">${config}</script>`,
  '<script src="https://accounts.google.com/gsi/client" async></script>',
  '</head>'
].join('\n'));

await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
await cp('cloudflare/pages', 'dist', { recursive: true });
await cp('cloudflare/icons', 'dist/icons', { recursive: true });
await cp('cloudflare/aturduit.webmanifest', 'dist/aturduit.webmanifest');
