import { mkdir, readFile, writeFile } from 'node:fs/promises';

const clientId = process.env.ATURDUIT_GOOGLE_CLIENT_ID || '';
const deploymentId = process.env.ATURDUIT_API_DEPLOYMENT_ID || '';
if (Boolean(clientId) !== Boolean(deploymentId)) {
  throw new Error('Set both the Google OAuth client ID and the Apps Script API deployment ID.');
}
if (clientId && (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId) || !/^[\w-]+$/.test(deploymentId))) {
  throw new Error('Invalid Google OAuth client ID or Apps Script API deployment ID.');
}

const config = JSON.stringify({ clientId, deploymentId });
const source = await readFile('apps-script/Index.html', 'utf8');
const html = source.replace('</head>', [
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  `<script type="application/json" id="ad-google-config">${config}</script>`,
  '<script src="https://accounts.google.com/gsi/client" async></script>',
  '</head>'
].join('\n'));
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
