import { transactionRevisions, transactionUpdate } from './transaction-write.mjs';

const config = JSON.parse(document.getElementById('google-config').textContent);
const byId = id => document.getElementById(id);
const drive = 'https://www.googleapis.com/drive/v3';
const sheets = 'https://sheets.googleapis.com/v4/spreadsheets';
const scope = 'https://www.googleapis.com/auth/drive.file';
const spreadsheetMime = 'application/vnd.google-apps.spreadsheet';
const roles = { owner: 'Pemilik', reader: 'Hanya lihat', writer: 'Bisa edit' };
const fileFields = 'id,name,mimeType,trashed,ownedByMe,capabilities(canEdit),appProperties';
let token;
let openCreate = !config.readOnly && new URLSearchParams(location.search).get('buat') === '1';
let existingWorkspace;
let current;
let busy = false;
let pendingTransaction;
let editingTransaction;
let deletingTransaction;
const transactionTypes = ['Pemasukan', 'Pengeluaran', 'Tabungan'];
const revisionsByEntry = new WeakMap();
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const transactionForm = byId('transaction-form');
const deleteDialog = byId('delete-dialog');
const roomNavigation = byId('room-navigation');

function showRoomView(view) {
  byId('family-dashboard').hidden = view === 'settings';
  byId('workspace-tools').hidden = view !== 'settings';
  document.querySelector('.balance').hidden = view !== 'home';
  byId('history-title').textContent = view === 'history' ? 'Riwayat transaksi' : 'Transaksi terbaru';
  for (const button of roomNavigation.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.roomView === view));
  }
}

roomNavigation.addEventListener('click', event => {
  const button = event.target.closest('[data-room-view]');
  if (!button || busy) return;
  closeTransactionForm();
  showRoomView(button.dataset.roomView);
  button.focus();
});

function closeTransactionForm() {
  editingTransaction = undefined;
  transactionForm.hidden = true;
  transactionForm.reset();
  byId('add-transaction').setAttribute('aria-expanded', 'false');
}

function show(screen) {
  const target = byId(screen);
  const entering = target.hidden;
  roomNavigation.hidden = screen !== 'workspace';
  if (screen === 'workspace' && entering) showRoomView('home');
  for (const name of ['login', 'setup', 'workspace']) byId(name).hidden = name !== screen;
  if (entering) {
    const heading = target.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus();
  }
}

async function request(url, options = {}) {
  if (config.readOnly && (options.method || options.body)) throw new Error('Versi pratinjau hanya bisa dilihat.');
  const response = await fetch(url, {
    method: options.method || (options.body ? 'POST' : undefined),
    headers: {
      Authorization: 'Bearer ' + token,
      ...(options.body && { 'Content-Type': 'application/json' })
    },
    body: options.body && JSON.stringify(options.body)
  });
  if (response.status === 401) {
    token = undefined;
    current = undefined;
    document.querySelector('dialog[open]')?.close();
    show('login');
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

function run(button, task, message, dialogError) {
  if (busy) return;
  busy = true;
  const controls = dialogError ? [...button.closest('dialog').querySelectorAll('button')] : [button];
  const label = button.textContent;
  if (dialogError) {
    dialogError.textContent = '';
    button.textContent = message;
  }
  for (const control of controls) control.disabled = true;
  button.setAttribute('aria-busy', 'true');
  byId('status').textContent = message;
  Promise.resolve().then(task).then(result => {
    byId('status').textContent = result || '';
  }, error => {
    const errorTarget = dialogError?.closest('dialog').open ? dialogError : byId('status');
    errorTarget.textContent = error.message;
    if (errorTarget === dialogError) byId('status').textContent = '';
  }).finally(() => {
    busy = false;
    for (const control of controls) control.disabled = false;
    if (dialogError) button.textContent = label;
    button.removeAttribute('aria-busy');
  });
}

function permissions(id) {
  return request(drive + '/files/' + encodeURIComponent(id) +
    '/permissions?fields=nextPageToken,permissions(type,role,emailAddress)&pageSize=100');
}

const tabs = {
  Transaksi: ['Tanggal', 'Tipe', 'Kategori', 'Sumber', 'Catatan', 'Nominal', 'ID', 'Jadwal'],
  Pengaturan: ['Pemasukan', 'Pengeluaran', 'Tabungan'],
  Jadwal: ['ID', 'Nama', 'Kategori', 'Jatuh tempo', 'Nominal', 'Ulang bulanan'],
  Anggaran: ['Bulan', 'Kategori', 'Batas']
};

async function initialize(file) {
  const id = encodeURIComponent(file.id);
  const acl = await permissions(file.id);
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

function transactionAction(label, description, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', label + ' transaksi ' + description);
  button.addEventListener('click', handler);
  return button;
}

function renderTransactions(rows) {
  const entries = rows.filter(row => transactionTypes.includes(row[1]) &&
    typeof row[5] === 'number' && Number.isFinite(row[5]) && row[5] > 0);
  const totals = { Pemasukan: 0, Pengeluaran: 0, Tabungan: 0 };
  for (const entry of entries) totals[entry[1]] += entry[5];
  byId('income').textContent = currency.format(totals.Pemasukan);
  byId('expense').textContent = currency.format(totals.Pengeluaran);
  byId('savings').textContent = currency.format(totals.Tabungan);
  byId('balance').textContent = currency.format(totals.Pemasukan - totals.Pengeluaran - totals.Tabungan);
  byId('empty-transactions').hidden = entries.length > 0;
  const ids = new Map();
  for (const row of rows) if (row[6]) ids.set(row[6], (ids.get(row[6]) || 0) + 1);
  byId('transactions').replaceChildren(...entries.reverse().slice(0, 30).map(entry => {
    const [date, type, category, source, note, amount, id] = entry;
    const row = document.createElement('li');
    const description = document.createElement('div');
    const title = document.createElement('b');
    const detail = document.createElement('span');
    const value = document.createElement('strong');
    title.textContent = source || category || type;
    detail.textContent = [date, type, note].filter(Boolean).join(' · ');
    value.textContent = currency.format(amount);
    description.append(title, detail);
    row.append(description, value);
    if (!config.readOnly && current?.capabilities.canEdit && id && ids.get(id) === 1) {
      const actions = document.createElement('div');
      actions.className = 'transaction-actions';
      const edit = transactionAction('Ubah', title.textContent, () => showTransactionForm(entry));
      const remove = transactionAction('Hapus', title.textContent, () => {
        if (busy) return;
        deletingTransaction = entry;
        byId('delete-error').textContent = '';
        byId('delete-description').textContent = title.textContent + ' · ' + currency.format(amount);
        deleteDialog.showModal();
      });
      remove.className = 'danger';
      actions.append(edit, remove);
      row.append(actions);
    }
    return row;
  }));
}

async function open(id) {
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
  if (current?.id !== file.id) {
    pendingTransaction = undefined;
    closeTransactionForm();
    byId('manage').open = false;
  }
  current = file;
  byId('add-transaction').hidden = config.readOnly || !file.capabilities.canEdit;
  if (!file.capabilities.canEdit) closeTransactionForm();
  renderTransactions(rows);
  byId('family-name').textContent = file.name;
  byId('family-access').textContent = file.ownedByMe
    ? 'Akses kamu: Pemilik.'
    : file.capabilities.canEdit ? 'Akses kamu: Bisa edit.' : 'Akses kamu: Hanya lihat.';
  byId('sheet-link').href = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(file.id) + '/edit';
  byId('manage').hidden = config.readOnly || !file.ownedByMe;
  byId('rename-family').elements.name.value = file.name;
  byId('members').replaceChildren(...(acl?.permissions || []).map(permission => {
    const row = document.createElement('li');
    const member = document.createElement('span');
    const role = document.createElement('strong');
    member.textContent = permission.emailAddress || permission.type;
    role.textContent = roles[permission.role] || permission.role;
    row.append(member, role);
    return row;
  }));
  show('workspace');
}

async function loadExistingWorkspace() {
  if (!config.dashboardPath) return null;
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem('aturduit.identitySession'));
  } catch {
    return null;
  }
  if (session?.clientId !== config.clientId || !session.token || session.expiresAt <= Date.now()) return null;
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

function labelWorkspace(control, name, description) {
  const copy = document.createElement('span');
  const label = document.createElement('strong');
  const detail = document.createElement('small');
  label.textContent = name;
  detail.textContent = description;
  copy.append(label, detail);
  control.append(byId('space-icon').content.cloneNode(true), copy);
}

function existingWorkspaceRow() {
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.href = config.dashboardPath;
  labelWorkspace(link, existingWorkspace.name, 'Keuangan keluarga dan usaha');
  row.append(link);
  return row;
}

async function listFamilies() {
  const query = new URLSearchParams({
    q: "trashed = false and (appProperties has { key='aturduitFamily' and value='ready' } or appProperties has { key='aturduitFamily' and value='setup' })",
    fields: 'files(id,name),nextPageToken', pageSize: '100'
  });
  const rows = [];
  if (existingWorkspace) {
    const account = token ? await request(drive + '/about?fields=user(emailAddress)') : null;
    if (!token || account?.user?.emailAddress?.toLowerCase() === existingWorkspace.email) {
      rows.push(existingWorkspaceRow());
    }
  }
  if (token) do {
    const result = await request(drive + '/files?' + query);
    for (const file of result.files) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      labelWorkspace(button, file.name, 'Ruang di Google Drive');
      button.addEventListener('click', () => run(button, () => open(file.id), 'Membuka ruang keluarga…'));
      row.append(button);
      rows.push(row);
    }
    if (!result.nextPageToken) break;
    query.set('pageToken', result.nextPageToken);
  } while (true);
  byId('families').replaceChildren(...rows);
  byId('family-welcome').hidden = rows.length > 0 || config.readOnly;
  const createPanel = byId('create-panel');
  createPanel.hidden = !token || config.readOnly;
  createPanel.open = openCreate || rows.length === 0;
  byId('manage').toggleAttribute('inert', Boolean(config.readOnly));
  pickerButton.hidden = !token || !config.pickerKey;
  byId('connect-drive').hidden = Boolean(token);
  show('setup');
  if (openCreate && token) {
    openCreate = false;
    byId('create').elements.name.focus();
  }
}

const signIn = byId('sign-in');
signIn.disabled = !config.clientId;
if (!config.clientId) byId('status').textContent = 'OAuth Google belum dikonfigurasi untuk preview.';
const existingLogin = byId('open-existing-login');
if (config.dashboardPath) {
  existingLogin.href = config.dashboardPath;
  existingLogin.hidden = false;
}
function connectDrive(button) {
  if (!window.google?.accounts?.oauth2) {
    byId('status').textContent = 'Login Google belum termuat. Coba lagi.';
    return;
  }
  const oauth = google.accounts.oauth2;
  oauth.initTokenClient({
    client_id: config.clientId,
    scope,
    include_granted_scopes: false,
    ...(existingWorkspace?.email && { login_hint: existingWorkspace.email }),
    callback(response) {
      if (!response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
        byId('status').textContent = 'Izin Google Drive diperlukan untuk membuka ruang keluarga.';
        return;
      }
      token = response.access_token;
      run(button, listFamilies, 'Memuat ruang keuangan…');
    },
    error_callback() {
      byId('status').textContent = 'Jendela Google ditutup atau gagal dibuka. Coba lagi.';
    }
  }).requestAccessToken({ prompt: existingWorkspace?.email ? '' : 'select_account' });
}
signIn.addEventListener('click', () => connectDrive(signIn));
byId('connect-drive').addEventListener('click', event => connectDrive(event.currentTarget));

byId('create').addEventListener('submit', event => {
  event.preventDefault();
  const name = new FormData(event.currentTarget).get('name').trim();
  if (!name) return;
  run(event.submitter, async () => {
    const file = await request(drive + '/files?fields=id', {
      body: { name, mimeType: spreadsheetMime, writersCanShare: false, appProperties: { aturduitFamily: 'setup' } }
    });
    await open(file.id);
    byId('create').reset();
    return 'Ruang dibuat. Kamu bisa mengundang anggota dari Pengaturan ruang.';
  }, 'Membuat Google Sheet privat…');
});

byId('invite').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const { email, role } = Object.fromEntries(new FormData(form));
  const id = current?.id;
  if (!current?.ownedByMe || !['reader', 'writer'].includes(role)) return;
  run(event.submitter, async () => {
    await request(drive + '/files/' + encodeURIComponent(id) + '/permissions?sendNotificationEmail=true', {
      body: { type: 'user', role, emailAddress: email }
    });
    form.reset();
    await open(id);
  }, 'Mengirim undangan Google Drive…');
});

const pickerButton = byId('open-shared');
pickerButton.hidden = !config.pickerKey;
pickerButton.addEventListener('click', () => {
  if (busy) return;
  if (!window.gapi || !token) {
    byId('status').textContent = 'Pemilih file Google belum siap. Coba lagi.';
    return;
  }
  gapi.load('picker', () => {
    const picker = google.picker;
    const view = new picker.DocsView(picker.ViewId.SPREADSHEETS).setOwnedByMe(false);
    new picker.PickerBuilder()
      .setAppId(config.projectNumber)
      .setDeveloperKey(config.pickerKey)
      .setOAuthToken(token)
      .setOrigin(location.origin)
      .addView(view)
      .setCallback(result => {
        if (result.action === picker.Action.PICKED) {
          run(pickerButton, () => open(result.docs[0].id), 'Membuka Sheet undangan…');
        }
      })
      .build().setVisible(true);
  });
});

function showTransactionForm(entry) {
  if (busy || !current?.capabilities.canEdit) return;
  transactionForm.reset();
  editingTransaction = entry;
  byId('transaction-title').textContent = entry ? 'Ubah transaksi' : 'Tambah transaksi';
  const fields = transactionForm.elements;
  if (entry) {
    const [date, type, category, source, note, amount] = entry;
    fields.type.value = type;
    fields.date.value = typeof date === 'number'
      ? new Date(Date.UTC(1899, 11, 30) + date * 86400000).toISOString().slice(0, 10)
      : date;
    fields.category.value = source || category || '';
    fields.note.value = note || '';
    fields.amount.value = amount;
  } else {
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    fields.date.value = today.toISOString().slice(0, 10);
  }
  byId('category-label').textContent = fields.type.value === 'Pemasukan' ? 'Sumber dana' : 'Kategori';
  transactionForm.hidden = false;
  byId('add-transaction').setAttribute('aria-expanded', 'true');
  fields.type.focus();
}
byId('add-transaction').addEventListener('click', () => showTransactionForm());
transactionForm.elements.type.addEventListener('change', event => {
  byId('category-label').textContent = event.target.value === 'Pemasukan' ? 'Sumber dana' : 'Kategori';
});
byId('cancel-transaction').addEventListener('click', () => {
  if (busy) return;
  closeTransactionForm();
  byId('add-transaction').focus();
});

async function updateTransaction(file, original, next) {
  const {rows,sheetId} = await readTransactionSnapshot(file);
  const index = unchangedTransaction(rows,original);
  if (index < 0) {
    renderTransactions(rows);
    throw new Error('Transaksi sudah berubah. Muat ulang dan pilih transaksi lagi.');
  }
  const requests = await transactionUpdate(sheetId,index+1,original,next,revisionsByEntry.get(original));
  try {
    await request(sheets + '/' + encodeURIComponent(file.id) + ':batchUpdate', {body:{requests}});
  } catch (error) {
    if (error.status === 400) {
      const latest = await readTransactionSnapshot(file);
      if (unchangedTransaction(latest.rows,original) < 0) {
        renderTransactions(latest.rows);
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

async function reloadAfterWrite(file, message) {
  try {
    renderTransactions((await readTransactionSnapshot(file)).rows);
    return message;
  } catch {
    return message + ' Muat ulang Aktivitas untuk melihat hasilnya.';
  }
}

async function recoverWriteAccess(file, error) {
  if (error.status !== 403 && error.status !== 404) return;
  pendingTransaction = undefined;
  closeTransactionForm();
  try {
    await open(file.id);
  } catch {
    current = undefined;
    if (token) show('setup');
  }
}

transactionForm.addEventListener('submit', event => {
  event.preventDefault();
  const file = current;
  if (busy || !file?.capabilities.canEdit) return;
  const { type, date, category, amount, note } = Object.fromEntries(new FormData(transactionForm));
  const amountNumber = Number(amount);
  if (!transactionTypes.includes(type) || !date || !category.trim() ||
      !Number.isSafeInteger(amountNumber) || amountNumber <= 0 || amountNumber > 999999999999) {
    byId('status').textContent = 'Lengkapi transaksi dengan nominal bulat yang valid.';
    return;
  }
  const income = type === 'Pemasukan';
  const row = [date, type, income ? '' : category.trim(), income ? category.trim() : '', note.trim(), amountNumber];
  const original = editingTransaction;
  const fingerprint = JSON.stringify(row);
  run(event.submitter, async () => {
    try {
      if (original) {
        await updateTransaction(file, original, [...row, original[6], original[7] || '']);
        closeTransactionForm();
        return await reloadAfterWrite(file, 'Transaksi diperbarui.');
      }
      let existing;
      if (pendingTransaction?.fingerprint === fingerprint) {
        existing = (await readTransactions(file)).find(item => item[6] === pendingTransaction.id);
      } else {
        pendingTransaction = { fingerprint, id: crypto.randomUUID() };
      }
      if (!existing) {
        await request(transactionPath(file) + 'Transaksi!A1:H:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
          body: { values: [[...row, pendingTransaction.id, '']] }
        });
      }
      pendingTransaction = undefined;
    } catch (error) {
      await recoverWriteAccess(file, error);
      throw error;
    }
    closeTransactionForm();
    byId('add-transaction').focus();
    return reloadAfterWrite(file, 'Transaksi tersimpan.');
  }, 'Menyimpan transaksi…');
});

byId('cancel-delete').addEventListener('click', () => {
  if (!busy) deleteDialog.close();
});
deleteDialog.addEventListener('close', () => { deletingTransaction = undefined; });
byId('delete-form').addEventListener('submit', event => {
  event.preventDefault();
  const file = current;
  const original = deletingTransaction;
  if (!file?.capabilities.canEdit || !original) return;
  run(event.submitter, async () => {
    try {
      // Keep the ID and a marker so deleting never shifts other transaction rows.
      await updateTransaction(file, original, ['', 'Dihapus', '', '', '', '', original[6], '']);
      deleteDialog.close();
      if (editingTransaction?.[6] === original[6]) closeTransactionForm();
      return await reloadAfterWrite(file, 'Transaksi dihapus.');
    } catch (error) {
      await recoverWriteAccess(file, error);
      throw error;
    }
  }, 'Menghapus transaksi…', byId('delete-error'));
});

byId('refresh-transactions').addEventListener('click', event =>
  run(event.currentTarget, () => open(current.id), 'Memuat transaksi…'));

byId('back').addEventListener('click', event => run(event.currentTarget, async () => {
  await listFamilies();
  current = undefined;
  pendingTransaction = undefined;
  closeTransactionForm();
}, 'Memuat ruang keluarga…'));
async function patchOwnedFamily(file, body) {
  const url = drive + '/files/' + encodeURIComponent(file.id) + '?fields=' + encodeURIComponent(fileFields);
  const fresh = await request(url);
  if (!fresh.ownedByMe || fresh.trashed || fresh.appProperties?.aturduitFamily !== 'ready') {
    throw new Error('Hanya pemilik ruang aktif yang bisa mengubah pengaturan ini.');
  }
  return request(url, { method: 'PATCH', body });
}
byId('rename-family').addEventListener('submit', event => {
  event.preventDefault();
  const file = current;
  const name = String(new FormData(event.currentTarget).get('name')).trim();
  if (!file?.ownedByMe || !name) return;
  run(event.submitter, async () => {
    const updated = await patchOwnedFamily(file, { name });
    current = updated;
    byId('family-name').textContent = updated.name;
    byId('rename-family').elements.name.value = updated.name;
    return 'Nama ruang diperbarui.';
  }, 'Menyimpan nama ruang…');
});

const deleteFamilyDialog = byId('delete-family-dialog');
byId('delete-family').addEventListener('click', () => {
  if (busy || !current?.ownedByMe) return;
  byId('delete-family-error').textContent = '';
  byId('delete-family-description').textContent =
    'Sheet “' + current.name + '” akan dipindahkan ke Sampah Google Drive. Pemilik dapat memulihkannya dari Drive.';
  deleteFamilyDialog.showModal();
});
byId('cancel-delete-family').addEventListener('click', () => deleteFamilyDialog.close());
byId('delete-family-form').addEventListener('submit', event => {
  event.preventDefault();
  const file = current;
  if (!file?.ownedByMe || busy) return;
  run(event.submitter, async () => {
    await patchOwnedFamily(file, { trashed: true });
    deleteFamilyDialog.close();
    current = undefined;
    pendingTransaction = undefined;
    closeTransactionForm();
    show('setup');
    byId('families').replaceChildren();
    await listFamilies();
    return 'Ruang keluarga dipindahkan ke Sampah Google Drive.';
  }, 'Memindahkan ruang ke Sampah…', byId('delete-family-error'));
});
for (const dialog of [deleteDialog, deleteFamilyDialog]) {
  dialog.addEventListener('cancel', event => {
    if (busy) event.preventDefault();
  });
}
byId('sign-out').addEventListener('click', () => {
  try {
    sessionStorage.removeItem('aturduit.identitySession');
  } catch {
    // Google sign-in remains available if session storage is blocked.
  }
  location.reload();
});
loadExistingWorkspace().then(workspace => {
  existingWorkspace = workspace;
  if (workspace && !token) return listFamilies();
}).catch(() => {
  byId('status').textContent = 'Ruang yang sudah ada gagal diperiksa. Buka dashboard utama untuk mencoba lagi.';
});
