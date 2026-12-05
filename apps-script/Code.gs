const TRANSACTION_TYPES = {Income:'Pemasukan', Expense:'Pengeluaran', Savings:'Tabungan'};
const SAVINGS_DEFAULTS = ['Dana Darurat', 'Tabungan Pendidikan', 'Tabungan Liburan'];
const TABLES = {
  plans: {name:'Jadwal', headers:['ID','Nama','Kategori','Jatuh tempo','Nominal','Ulang bulanan']},
  budgets: {name:'Anggaran', headers:['Bulan','Kategori','Batas']}
};
const LAST_TRANSACTION_ROW = 2005;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('AturDuit Keluarga')
    .addMetaTag('viewport','width=device-width, initial-scale=1, viewport-fit=cover');
}

function loadAturDuit() {
  return readState_(access_());
}

function saveAturDuit(action, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const access = access_();
    const handlers = {
      transaction:saveTransaction_, plan:savePlan_, budget:saveBudget_,
      option:saveOption_, user:saveUser_
    };
    if (!Object.prototype.hasOwnProperty.call(handlers,action)) throw new Error('Aksi tidak tersedia.');
    if (access.role !== 'owner' && (access.role !== 'editor' || action === 'user')) {
      throw new Error('Akun ini tidak punya izin untuk mengubah data.');
    }
    handlers[action](access,payload || {});
    SpreadsheetApp.flush();
    return readState_(access);
  } finally {
    lock.releaseLock();
  }
}

function access_() {
  const email = Session.getActiveUser().getEmail().toLowerCase();
  if (!email) throw new Error('Masuk dengan akun Google yang diberi akses.');
  const properties = PropertiesService.getScriptProperties();
  const sheetId = properties.getProperty('ATURDUIT_SHEET_ID');
  if (!sheetId) throw new Error('Isi ATURDUIT_SHEET_ID di Script Properties.');
  const users = JSON.parse(properties.getProperty('members') || '[]');
  let sheet;
  try {
    sheet = SpreadsheetApp.openById(sheetId);
  } catch (error) {
    throw new Error('Akun ini belum punya akses ke Google Sheets AturDuit.');
  }
  const owner = sheet.getOwner()?.getEmail().toLowerCase();
  const role = email === owner ? 'owner' : users.find(user => user.email === email)?.role;
  if (!['owner','editor','viewer'].includes(role)) throw new Error('Akun ini belum diberi akses ke AturDuit.');
  return {sheet,email,owner,role,users,properties,tz:sheet.getSpreadsheetTimeZone()};
}

function choices_(access) {
  const saved = JSON.parse(access.properties.getProperty('savingsCategories') || JSON.stringify(SAVINGS_DEFAULTS));
  const rows = access.sheet.getSheetByName('Pengaturan').getRange('A6:C35').getDisplayValues();
  const names = rows.map(row => row[0]).filter(Boolean);
  return {
    Income:rows.map(row => row[2]).filter(Boolean),
    Expense:names.filter(name => !saved.includes(name)),
    Savings:names.filter(name => saved.includes(name))
  };
}

function transactionRows_(access) {
  const tab = access.sheet.getSheetByName('Transaksi');
  const end = Math.min(tab.getLastRow(),LAST_TRANSACTION_ROW);
  return end < 6 ? [] : tab.getRange(6,1,end-5,8).getValues();
}

function readTable_(access,key) {
  const tab = access.sheet.getSheetByName(TABLES[key].name);
  if (!tab || tab.getLastRow() < 2) return [];
  return tab.getRange(2,1,tab.getLastRow()-1,TABLES[key].headers.length).getValues();
}

function getTable_(access,key) {
  const spec = TABLES[key];
  return access.sheet.getSheetByName(spec.name) || createTable_(access.sheet,spec);
}

function createTable_(sheet,spec) {
  const tab = sheet.insertSheet(spec.name);
  tab.getRange(1,1,1,spec.headers.length).setValues([spec.headers]).setFontWeight('bold');
  tab.setFrozenRows(1);
  return tab;
}

function dateString_(value,tz,pattern = 'yyyy-MM-dd') {
  return value instanceof Date ? Utilities.formatDate(value,tz,pattern) : String(value || '');
}

function revision_(record) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(record)));
}

function readState_(access) {
  const kinds = Object.fromEntries(Object.entries(TRANSACTION_TYPES).map(([key,value]) => [value,key]));
  const rows = transactionRows_(access).flatMap((record,i) => {
    const [date,type,category,source,note,amount,id,plan] = record;
    if (!date || !kinds[type] || !Number.isFinite(amount)) return [];
    return [{id:id || 'row-'+(i+6),rev:revision_(record),date:dateString_(date,access.tz),kind:kinds[type],
      category:type === 'Pemasukan' ? source : category,note:String(note || ''),amount,plan:plan || ''}];
  });
  return {
    today:dateString_(new Date(),access.tz),
    role:access.role,
    email:access.email,
    options:choices_(access),
    rows,
    plans:readTable_(access,'plans').filter(row => row[0]).map(row => ({
      id:row[0],name:row[1],category:row[2],due:dateString_(row[3],access.tz),amount:row[4],monthly:row[5] === true,rev:revision_(row)
    })),
    budgets:readTable_(access,'budgets').filter(row => row[0]).map(row => [
      dateString_(row[0],access.tz,'yyyy-MM'),row[1],row[2]
    ]),
    users:access.role === 'owner' ? [{email:access.owner,name:'Saya',role:'owner'},...access.users] : []
  };
}

function amount_(value) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Masukkan nominal lebih dari Rp0.');
  return value;
}

function date_(value,tz) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Tanggal tidak valid.');
  const result = Utilities.parseDate(value,tz,'yyyy-MM-dd');
  if (dateString_(result,tz) !== value) throw new Error('Tanggal tidak valid.');
  return result;
}

function name_(value,length) {
  const result = String(value ?? '').trim();
  if (!result || result.length > length || /^[=+\-@]/.test(result)) throw new Error('Nama tidak valid.');
  return result;
}

function checkRevision_(record,expected) {
  if (!record || revision_(record) !== expected) throw new Error('Data sudah berubah. Segarkan halaman lalu coba lagi.');
}

function validPlanLink_(row,id,category,tz) {
  if (!row[0] || row[2] !== category) return false;
  if (row[0] === id) return true;
  const period = id.slice(-7);
  return row[5] === true && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) &&
    id === row[0]+'@'+period && period > dateString_(row[3],tz,'yyyy-MM');
}

function linkedToPlan_(link,id) {
  return link === id || String(link).startsWith(id+'@');
}

function saveTransaction_(access,payload) {
  const type = Object.prototype.hasOwnProperty.call(TRANSACTION_TYPES,payload.kind) && TRANSACTION_TYPES[payload.kind];
  if (!type) throw new Error('Pilih jenis transaksi.');
  const date = date_(payload.date,access.tz);
  const amount = amount_(payload.amount);
  const records = transactionRows_(access);
  const index = payload.id ? records.findIndex((row,i) => (row[6] || 'row-'+(i+6)) === payload.id) : -1;
  if (payload.id) checkRevision_(records[index],payload.rev);
  const category = name_(payload.category,100);
  const existing = records[index];
  const unchangedCategory = existing && existing[1] === type && existing[type === 'Pemasukan' ? 3 : 2] === category;
  if (!unchangedCategory && !choices_(access)[payload.kind].includes(category)) throw new Error('Pilih kategori atau sumber dana dari daftar.');
  const plan = payload.plan || '';
  if (plan && (typeof plan !== 'string' || type !== 'Pengeluaran' ||
    !readTable_(access,'plans').some(row => validPlanLink_(row,plan,category,access.tz)))) {
    throw new Error('Tagihan yang dipilih tidak cocok dengan kategori transaksi.');
  }
  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0,100) : '';
  const tab = access.sheet.getSheetByName('Transaksi');
  const row = index >= 0 ? index+6 : Math.max(6,tab.getLastRow()+1);
  if (row > LAST_TRANSACTION_ROW) throw new Error('Tab Transaksi sudah mencapai kapasitas 2.000 baris.');
  if (!tab.getRange('G5').getValue()) tab.getRange('G5:H5').setValues([['ID transaksi','ID tagihan']]);
  tab.getRange(row,1,1,8).setValues([[date,type,type === 'Pemasukan' ? '' : category,type === 'Pemasukan' ? category : '',
    /^[=+\-@]/.test(note) ? "'"+note : note,amount,existing?.[6] || Utilities.getUuid(),plan]]);
}

function savePlan_(access,payload) {
  const name = name_(payload.name,60);
  const category = name_(payload.category,100);
  const due = date_(payload.due,access.tz);
  const amount = amount_(payload.amount);
  const monthly = payload.monthly === true;
  const rows = readTable_(access,'plans');
  const index = payload.id ? rows.findIndex(row => row[0] === payload.id) : -1;
  if (payload.id) checkRevision_(rows[index],payload.rev);
  if (!choices_(access).Expense.includes(category) && rows[index]?.[2] !== category) throw new Error('Pilih kategori pengeluaran.');
  if (index >= 0) {
    const payments = transactionRows_(access).filter(row => linkedToPlan_(row[7],payload.id));
    if (rows[index][2] !== category && payments.length) {
      throw new Error('Kategori tagihan yang sudah punya pembayaran tidak bisa diganti.');
    }
    const firstMonth = dateString_(rows[index][3],access.tz,'yyyy-MM');
    const changingPaidSeries = (rows[index][5] === true || monthly) && payments.length &&
      (dateString_(due,access.tz,'yyyy-MM') !== firstMonth || (!monthly && payments.some(row => row[7] !== payload.id)));
    if (changingPaidSeries) {
      throw new Error('Bulan mulai dan pengulangan tidak bisa diubah karena sudah ada pembayaran yang terkait.');
    }
  }
  const table = getTable_(access,'plans');
  if (!table.getRange('F1').getValue()) table.getRange('F1').setValue(TABLES.plans.headers[5]).setFontWeight('bold');
  table.getRange(index < 0 ? table.getLastRow()+1 : index+2,1,1,6)
    .setValues([[payload.id || Utilities.getUuid(),name,category,due,amount,monthly]]);
}

function saveBudget_(access,payload) {
  if (typeof payload.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(payload.month)) throw new Error('Pilih bulan yang valid.');
  const category = name_(payload.category,100);
  if (!choices_(access).Expense.includes(category)) throw new Error('Pilih kategori pengeluaran.');
  const limit = amount_(payload.limit);
  const index = readTable_(access,'budgets').findIndex(row => dateString_(row[0],access.tz,'yyyy-MM') === payload.month && row[1] === category);
  const table = getTable_(access,'budgets');
  const row = index < 0 ? table.getLastRow()+1 : index+2;
  table.getRange(row,1).setNumberFormat('@');
  table.getRange(row,1,1,3).setValues([[payload.month,category,limit]]);
}

function saveOption_(access,payload) {
  const {group,oldName} = payload;
  if (!Object.prototype.hasOwnProperty.call(TRANSACTION_TYPES,group)) throw new Error('Jenis daftar tidak tersedia.');
  const name = name_(payload.name,45);
  const options = choices_(access);
  const groupChoices = group === 'Income' ? options.Income : [...options.Expense,...options.Savings];
  if (oldName && !options[group].includes(oldName)) throw new Error('Pilihan sudah berubah. Segarkan halaman.');
  if (groupChoices.some(item => item !== oldName && item.toLowerCase() === name.toLowerCase())) throw new Error('Nama ini sudah dipakai.');
  const tab = access.sheet.getSheetByName('Pengaturan');
  const column = group === 'Income' ? 3 : 1;
  const values = tab.getRange(6,column,30,1).getValues();
  const index = values.findIndex(row => row[0] === (oldName || ''));
  if (index < 0) throw new Error('Daftar sudah penuh.');
  tab.getRange(index+6,column).setValue(name);
  if (group === 'Savings') {
    access.properties.setProperty('savingsCategories',JSON.stringify([...options.Savings.filter(item => item !== oldName),name]));
  }
  if (!oldName || oldName === name) return;
  const ledger = access.sheet.getSheetByName('Transaksi');
  transactionRows_(access).forEach((record,index) => {
    const categoryColumn = group === 'Income' ? 4 : 3;
    if (record[1] === TRANSACTION_TYPES[group] && record[categoryColumn-1] === oldName) ledger.getRange(index+6,categoryColumn).setValue(name);
  });
  if (group !== 'Expense') return;
  for (const [key,column] of [['plans',3],['budgets',2]]) {
    const table = access.sheet.getSheetByName(TABLES[key].name);
    readTable_(access,key).forEach((record,index) => {
      if (record[column-1] === oldName) table.getRange(index+2,column).setValue(name);
    });
  }
}

function saveUser_(access,payload) {
  const email = String(payload.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100 || email === access.owner) throw new Error('Masukkan email akun Google selain pemilik.');
  if (!['editor','viewer','disabled'].includes(payload.role)) throw new Error('Pilih izin yang tersedia.');
  const existing = access.users.find(user => user.email === email);
  if (Boolean(existing) !== Boolean(payload.edit)) throw new Error('Daftar pengguna sudah berubah. Segarkan halaman.');
  if (existing) existing.role = payload.role;
  else access.users.push({email,role:payload.role});
  access.properties.setProperty('members',JSON.stringify(access.users));
}
