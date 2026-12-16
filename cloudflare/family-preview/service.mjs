import { transactionRevisions, transactionUpdate } from './transaction-write.mjs';

const drive = 'https://www.googleapis.com/drive/v3';
const sheets = 'https://sheets.googleapis.com/v4/spreadsheets';
const spreadsheetMime = 'application/vnd.google-apps.spreadsheet';
const fileFields = 'id,name,mimeType,trashed,ownedByMe,capabilities(canEdit),appProperties';
const transactionTypes = ['Pemasukan', 'Pengeluaran', 'Tabungan'];

export function familyService(config,getToken,onExpired,onConflict) {
  const revisionsByEntry = new WeakMap();
  async function request(url, options = {}) {
    if (config.readOnly && (options.method || options.body)) throw new Error('Versi pratinjau hanya bisa dilihat.');
    const response = await fetch(url, {
      method: options.method || (options.body ? 'POST' : undefined),
      headers: {
        Authorization: 'Bearer ' + getToken(),
        ...(options.body && { 'Content-Type': 'application/json' })
      },
      body: options.body && JSON.stringify(options.body)
    });
    if (response.status === 401) {
      onExpired();
      throw new Error('Sesi Google berakhir. Masuk kembali.');
    }
    if (response.status === 403 || response.status === 404) {
      const error = new Error('Google menolak akses. Periksa akun dan izin Sheet.');
      error.status = response.status;
      throw error;
    }
    if (!response.ok) {
      const error = new Error('Google belum bisa memproses permintaan. Coba lagi.');
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  function permissionPage(id,token) {
    return request(drive + '/files/' + encodeURIComponent(id) +
      '/permissions?fields=nextPageToken,permissions(type,role,emailAddress)&pageSize=100' +
      (token ? '&pageToken=' + encodeURIComponent(token) : ''));
  }

  async function permissions(id) {
    const entries = [];
    let token;
    do {
      const page = await permissionPage(id,token);
      entries.push(...page.permissions);
      token = page.nextPageToken;
    } while (token);
    return {permissions:entries};
  }

  const tabs = {
    Transaksi: ['Tanggal', 'Tipe', 'Kategori', 'Sumber', 'Catatan', 'Nominal', 'ID', 'Jadwal'],
    Pengaturan: ['Pemasukan', 'Pengeluaran', 'Tabungan'],
    Jadwal: ['ID', 'Nama', 'Kategori', 'Jatuh tempo', 'Nominal', 'Ulang bulanan'],
    Anggaran: ['Bulan', 'Kategori', 'Batas']
  };

  async function initialize(file) {
    const id = encodeURIComponent(file.id);
    const acl = await permissionPage(file.id);
    if (acl.nextPageToken || acl.permissions.length !== 1 ||
        acl.permissions[0].type !== 'user' || acl.permissions[0].role !== 'owner') {
      throw new Error('Sheet belum privat. Periksa aksesnya di Google Drive sebelum melanjutkan.');
    }
    const sheet = await request(sheets + '/' + id + '?fields=sheets(properties(sheetId,title))');
    const existing = new Map(sheet.sheets.map(item => [item.properties.title, item.properties.sheetId]));
    const updates = [];
    const defaultSheet = sheet.sheets.length === 1 ? sheet.sheets[0].properties : null;
    if (defaultSheet && !existing.has('Transaksi')) {
      existing.set('Transaksi', defaultSheet.sheetId);
      updates.push({ updateSheetProperties: { properties: { sheetId: defaultSheet.sheetId, title: 'Transaksi' }, fields: 'title' } });
    }
    let nextId = Math.max(0, ...sheet.sheets.map(item => item.properties.sheetId)) + 1;
    for (const [title, columns] of Object.entries(tabs)) {
      const sheetId = existing.get(title) ?? nextId++;
      if (!existing.has(title)) {
        updates.push({ addSheet: { properties: { sheetId, title, gridProperties: { frozenRowCount: 1 } } } });
      }
      updates.push({ updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: [{ values: columns.map(stringValue => ({ userEnteredValue: { stringValue } })) }],
        fields: 'userEnteredValue'
      } });
    }
    await request(sheets + '/' + id + ':batchUpdate', { body: { requests: updates } });
    return request(drive + '/files/' + id + '?fields=' + encodeURIComponent(fileFields), {
      method: 'PATCH', body: { appProperties: { aturduitFamily: 'ready' } }
    });
  }

  function transactionPath(file) {
    return sheets + '/' + encodeURIComponent(file.id) + '/values/';
  }

  async function readTransactions(file) {
    const data = await request(transactionPath(file) + 'Transaksi!A2:H?valueRenderOption=UNFORMATTED_VALUE');
    return data.values || [];
  }

  async function readTransactionSnapshot(file) {
    if (config.readOnly || !file.capabilities.canEdit) return { rows: await readTransactions(file) };
    const spreadsheet = await request(sheets + '/' + encodeURIComponent(file.id) +
      '?fields=sheets(properties(sheetId,title)),namedRanges(namedRangeId,name,range)');
    const ledger = spreadsheet.sheets?.find(item => item.properties.title === 'Transaksi');
    if (!ledger) throw new Error('Tab Transaksi tidak ditemukan.');
    const sheetId = ledger.properties.sheetId ?? 0;
    const revisions = transactionRevisions(spreadsheet.namedRanges || [],sheetId);
    const rows = await readTransactions(file);
    rows.forEach((entry,index)=>revisionsByEntry.set(entry,revisions.get(index+1)));
    return {rows,sheetId};
  }

  async function loadExistingWorkspace() {
    if (!config.dashboardPath) return null;
    let session;
    try {
      session = JSON.parse(sessionStorage.getItem('aturduit.identitySession'));
    } catch {
      return null;
    }
    if (typeof session?.token !== 'string' || !session.token || session.clientId !== config.clientId ||
        !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) return null;
    const response = await fetch('/api/aturduit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + session.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'getWorkspaceAccess', args: [] }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) return null;
    const { data } = await response.json();
    if (!data?.email || !data.workspaceNames?.family || !['owner', 'editor', 'viewer'].includes(data.role)) return null;
    return { name: data.workspaceNames.family, email: data.email.toLowerCase() };
  }

  async function updateTransaction(file, original, next) {
    const {rows,sheetId} = await readTransactionSnapshot(file);
    const index = unchangedTransaction(rows,original);
    if (index < 0) {
      onConflict(rows);
      throw new Error('Transaksi sudah berubah. Muat ulang dan pilih transaksi lagi.');
    }
    const requests = await transactionUpdate(sheetId,index+1,original,next,revisionsByEntry.get(original));
    try {
      await request(sheets + '/' + encodeURIComponent(file.id) + ':batchUpdate', {body:{requests}});
    } catch (error) {
      if (error.status === 400) {
        const latest = await readTransactionSnapshot(file);
        if (unchangedTransaction(latest.rows,original) < 0) {
          onConflict(latest.rows);
          throw new Error('Transaksi sudah berubah. Muat ulang dan pilih transaksi lagi.');
        }
      }
      throw error;
    }
  }

  function unchangedTransaction(rows, original) {
    const matches = rows.flatMap((entry,index)=>entry[6] === original[6] ? [index] : []);
    if (matches.length !== 1) return -1;
    const [index] = matches;
    return JSON.stringify(rows[index]) === JSON.stringify(original) &&
      revisionsByEntry.get(rows[index])?.namedRangeId === revisionsByEntry.get(original)?.namedRangeId ? index : -1;
  }

  async function patchOwnedFamily(file, body) {
    const url = drive + '/files/' + encodeURIComponent(file.id) + '?fields=' + encodeURIComponent(fileFields);
    const fresh = await request(url);
    if (!fresh.ownedByMe || fresh.trashed || fresh.appProperties?.aturduitFamily !== 'ready') {
      throw new Error('Hanya pemilik ruang aktif yang bisa mengubah pengaturan ini.');
    }
    return request(url, { method: 'PATCH', body });
  }

  async function openFamily(id) {
    const fileUrl = drive + '/files/' + encodeURIComponent(id) + '?fields=' + encodeURIComponent(fileFields);
    let file = await request(fileUrl);
    if (file.trashed || file.mimeType !== spreadsheetMime || !['setup', 'ready'].includes(file.appProperties?.aturduitFamily)) {
      throw new Error('Pilih Google Sheet ruang keluarga yang masih aktif.');
    }
    if (file.appProperties.aturduitFamily === 'setup') {
      if (!file.ownedByMe) throw new Error('Pemilik belum selesai menyiapkan ruang ini.');
      file = await initialize(file);
    }
    const [acl, rows] = await Promise.all([
      file.ownedByMe ? permissions(file.id) : null,
      readTransactionSnapshot(file).then(snapshot=>snapshot.rows)
    ]);
    return {file,acl,rows};
  }
  const accountInfo = () => request(drive + '/about?fields=user(emailAddress)');
  async function listFiles() {
    const query = new URLSearchParams({
      q: "trashed = false and (appProperties has { key='aturduitFamily' and value='ready' } or appProperties has { key='aturduitFamily' and value='setup' })",
      fields: 'files(id,name),nextPageToken', pageSize: '100'
    });
    const files = [];
    do {
      const result = await request(drive + '/files?' + query);
      files.push(...result.files);
      if (!result.nextPageToken) break;
      query.set('pageToken', result.nextPageToken);
    } while (true);
    return files;
  }
  function createFamily(name) {
      return request(drive + '/files?fields=id', {
        body: { name, mimeType: spreadsheetMime, writersCanShare: false, appProperties: { aturduitFamily: 'setup' } }
      });
  }
  function invite(id,email,role) {
      return request(drive + '/files/' + encodeURIComponent(id) + '/permissions?sendNotificationEmail=true', {
        body: { type: 'user', role, emailAddress: email }
      });
  }
  let pendingTransaction;
  function resetPending() {
    pendingTransaction = undefined;
  }

  async function appendTransaction(file,row) {
    const fingerprint = JSON.stringify([file.id,row]);
    const retry = pendingTransaction?.fingerprint === fingerprint;
    if (!retry) pendingTransaction = { fingerprint, id: crypto.randomUUID() };
    const {id} = pendingTransaction;
    const existing = retry && (await readTransactions(file)).some(item => item[6] === id);
    if (!existing) {
      await request(transactionPath(file) + 'Transaksi!A1:H:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
        body: { values: [[...row,id,'']] }
      });
    }
    resetPending();
  }

  function transactionRow({type,date,category,amount,note}) {
    const amountNumber = Number(amount);
    if (!transactionTypes.includes(type) || !date || !category.trim() ||
        !Number.isSafeInteger(amountNumber) || amountNumber <= 0 || amountNumber > 999999999999) {
      return null;
    }
    const income = type === 'Pemasukan';
    return [date, type, income ? '' : category.trim(), income ? category.trim() : '', note.trim(), amountNumber];
  }
  return { openFamily, loadExistingWorkspace, readTransactionSnapshot, updateTransaction, patchOwnedFamily, createFamily, invite, resetPending, appendTransaction, accountInfo, listFiles, transactionRow };
}

export function transactionSummary(rows) {
  const entries = rows.filter(row => transactionTypes.includes(row[1]) &&
    typeof row[5] === 'number' && Number.isFinite(row[5]) && row[5] > 0);
  const totals = { Pemasukan: 0, Pengeluaran: 0, Tabungan: 0 };
  for (const entry of entries) totals[entry[1]] += entry[5];
  const ids = new Map();
  for (const row of rows) if (row[6]) ids.set(row[6], (ids.get(row[6]) || 0) + 1);
  return {entries,totals,ids,balance:totals.Pemasukan - totals.Pengeluaran - totals.Tabungan};
}
