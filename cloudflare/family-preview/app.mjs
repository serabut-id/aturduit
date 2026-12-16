import {familyService, transactionSummary} from './service.mjs';

const config = JSON.parse(document.getElementById('google-config').textContent);
const byId = id => document.getElementById(id);
const scope = 'https://www.googleapis.com/auth/drive.file';
const roles = { owner: 'Pemilik', reader: 'Hanya lihat', writer: 'Bisa edit' };
let token;
let openCreate = !config.readOnly && new URLSearchParams(location.search).get('buat') === '1';
let existingWorkspace;
let current;
let busy = false;
let editingTransaction;
let deletingTransaction;
const { openFamily, loadExistingWorkspace, readTransactionSnapshot, updateTransaction, patchOwnedFamily, createFamily, invite, resetPending, appendTransaction, accountInfo, listFiles, transactionRow } =
  familyService(config, () => token, () => {
    token = undefined;
    current = undefined;
    document.querySelector('dialog[open]')?.close();
    show('login');
  }, renderTransactions);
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

function transactionAction(label, description, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', label + ' transaksi ' + description);
  button.addEventListener('click', handler);
  return button;
}

function renderTransactions(rows) {
  const {entries,totals,ids,balance} = transactionSummary(rows);
  byId('income').textContent = currency.format(totals.Pemasukan);
  byId('expense').textContent = currency.format(totals.Pengeluaran);
  byId('savings').textContent = currency.format(totals.Tabungan);
  byId('balance').textContent = currency.format(balance);
  byId('empty-transactions').hidden = entries.length > 0;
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
  const {file,acl,rows} = await openFamily(id);
  if (current?.id !== file.id) {
    resetPending();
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
  const rows = [];
  if (existingWorkspace) {
    const account = token ? await accountInfo() : null;
    if (!token || account?.user?.emailAddress?.toLowerCase() === existingWorkspace.email) {
      rows.push(existingWorkspaceRow());
    }
  }
  if (token) {
    for (const file of await listFiles()) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      labelWorkspace(button, file.name, 'Ruang di Google Drive');
      button.addEventListener('click', () => run(button, () => open(file.id), 'Membuka ruang keluarga…'));
      row.append(button);
      rows.push(row);
    }
  }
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
    const file = await createFamily(name);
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
    await invite(id,email,role);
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
  resetPending();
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
  const row = transactionRow(Object.fromEntries(new FormData(transactionForm)));
  if (!row) {
    byId('status').textContent = 'Lengkapi transaksi dengan nominal bulat yang valid.';
    return;
  }
  const original = editingTransaction;
  run(event.submitter, async () => {
    try {
      if (original) {
        await updateTransaction(file, original, [...row, original[6], original[7] || '']);
        closeTransactionForm();
        return await reloadAfterWrite(file, 'Transaksi diperbarui.');
      }
      await appendTransaction(file,row);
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
  resetPending();
  closeTransactionForm();
}, 'Memuat ruang keluarga…'));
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
    resetPending();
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
