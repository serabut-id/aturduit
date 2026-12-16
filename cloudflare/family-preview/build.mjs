import { dashboardHtml } from '../dashboard/build.mjs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const live = process.argv.includes('--live');
const migrationPreview = process.argv.includes('--migration-preview');
const output = migrationPreview ? 'dist-workspace-preview/workspace-preview'
  : live ? 'dist-family-live/keluarga' : 'dist-family-preview';
const dashboardPath = migrationPreview ? '/workspace-preview/dashboard/' : live ? '/' : '';
const directory = 'cloudflare/family-preview';
const { ATURDUIT_GOOGLE_CLIENT_ID: clientId = '', ATURDUIT_GOOGLE_PICKER_KEY: pickerKey = '' } = process.env;
if (clientId && !/^[0-9]+-[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('Invalid Google OAuth client ID.');
if (pickerKey && !/^[\w-]+$/.test(pickerKey)) throw new Error('Invalid Google Picker API key.');
await mkdir(output, { recursive: true });
const template = await readFile(directory + '/index.html', 'utf8');
const markup = dashboardPath
  ? template.replace('<small>Pratinjau</small><!-- dashboard-link -->',
      '<a href="' + dashboardPath + '">‹ Beranda</a>')
  : template;
const app = await dashboardHtml();
const googleMark = app.match(/<svg\b[^>]*class="ad-google-mark"[^>]*>[\s\S]*?<\/svg>/)?.[0] || '';
await writeFile(output + '/index.html', markup.replace('<!-- google-config -->', JSON.stringify({
  clientId, pickerKey, projectNumber: clientId.split('-')[0], dashboardPath, readOnly: migrationPreview
})).replace('<!-- google-mark -->', googleMark));
await cp(directory + '/app.mjs', output + '/app.mjs');
await cp(directory + '/transaction-write.mjs', output + '/transaction-write.mjs');
await cp('cloudflare/icons/aturduit-192.png', output + '/logo.png');

if (migrationPreview) {
  const dashboard = output + '/dashboard';
  const dashboardConfig = JSON.stringify({ clientId, readOnly: true, workspaceManagerPath: '/workspace-preview/' });
  await mkdir(dashboard, { recursive: true });
  await writeFile(dashboard + '/index.html', app
    .replace('href="/keluarga/?onboarding=1"', 'href="/workspace-preview/?onboarding=1"')
    .replace('</head>', [
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      `<script type="application/json" id="ad-google-config">${dashboardConfig}</script>`,
      '<script src="https://accounts.google.com/gsi/client" async></script>',
      '</head>'
    ].join('\n')));
}
await cp(directory + '/service.mjs', output + '/service.mjs');
await cp('cloudflare/pages/teras', output + '/teras', { recursive: true });
if (migrationPreview) await cp('cloudflare/pages/teras', output + '/dashboard/teras', { recursive: true });
