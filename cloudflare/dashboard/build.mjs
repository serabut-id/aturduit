import { readFile } from 'node:fs/promises';

// Keep one private scope and the original synchronous startup in both builds.
export async function dashboardHtml() {
  const template = await readFile('apps-script/Index.html', 'utf8');
  // Share only the pure accounting functions, never Apps Script configuration.
  const backend = await readFile('apps-script/Code.gs', 'utf8');
  const domain = backend.match(/\/\/ BEGIN WALLET DOMAIN([\s\S]*?)\/\/ END WALLET DOMAIN/);
  if (!domain || !domain[1].includes('function walletSnapshot_(') || /PropertiesService|SpreadsheetApp/.test(domain[1]))
    throw new Error('Wallet domain is missing or invalid');
  const scripts = await Promise.all(['state','domain','commands','session','wallets','controller'].map(name =>
    readFile(new URL('./' + name + '.js', import.meta.url), 'utf8')));
  return template.replace('/* dashboard scripts */\n', () => domain[1] + scripts.join(''));
}
