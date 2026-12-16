const TRANSACTION_TYPES = {Income:'Pemasukan', Expense:'Pengeluaran', Savings:'Tabungan'};
const SAVINGS_DEFAULTS = ['Dana Darurat', 'Tabungan Pendidikan', 'Tabungan Liburan'];
const BUSINESS_CATEGORIES = {
  income:['Penjualan produk','Komisi','Pemasukan lain'],
  expense:['Stok barang','Operasional','Iklan','Biaya platform','Pengeluaran lain'],
  transfer:['Transfer ke keluarga'],
  borrow:['Pinjaman diterima'], repay:['Bayar pinjaman'],
  lend:['Pinjaman diberikan'], collect:['Pengembalian pinjaman']
};
const BUSINESS_TRANSFER_SOURCE = 'Usaha: Serabut Store';
const TABLES = {
  wallets: {name:'AturDuit Dompet v1', headers:['ID','Tanggal','Jenis','Dompet','Rupiah','Catatan JSON']},
  plans: {name:'Jadwal', headers:['ID','Nama','Kategori','Jatuh tempo','Nominal','Ulang bulanan','Pengulangan','Tanggal selesai']},
  budgets: {name:'Anggaran', headers:['Bulan','Kategori','Batas']},
  businessBudgets: {name:'Anggaran Usaha', headers:['Bulan','Kategori','Batas']},
  business: {name:'Serabut Store', headers:['Tanggal','Jenis','Kategori','Catatan','Nominal (Rp)','ID','ID tagihan']}
};
TABLES.businessPlans = {...TABLES.plans,name:'Jadwal Usaha'};
const LAST_TRANSACTION_ROW = 2005;
const WRITE_VERSION = 'dashboardWriteVersion';

const BACKEND_BOOTSTRAP_HASH = '';

function doGet() {
  return bridgeResult_({ok:false,error:'Gunakan aplikasi AturDuit.'});
}

function bridgeResult_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function bridgeHex_(bytes) {
  return bytes.map(value=>(value & 255).toString(16).padStart(2,'0')).join('');
}

function bridgeEqual_(expected, supplied) {
  if (typeof supplied !== 'string' || supplied.length !== expected.length) return false;
  let difference = 0;
  for (let i=0;i<expected.length;i++) difference |= expected.charCodeAt(i)^supplied.charCodeAt(i);
  return difference === 0;
}

function doPost(event) {
  let input;
  try {
    if (!event?.postData?.contents || event.postData.contents.length>36000) throw new Error();
    input = JSON.parse(event.postData.contents);
    if (!input || typeof input !== 'object') throw new Error();
  } catch (error) {
    return bridgeResult_({ok:false,error:'Permintaan tidak valid.'});
  }
  const properties = PropertiesService.getScriptProperties();
  if (typeof input.setup === 'string' && input.setup.length === 64 && BACKEND_BOOTSTRAP_HASH) {
    const digest = bridgeHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,input.setup,Utilities.Charset.UTF_8));
    if (bridgeEqual_(BACKEND_BOOTSTRAP_HASH,digest)) {
      const lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try {
        if (!properties.getProperty('backendBridgeKey')) properties.setProperty('backendBridgeKey',input.setup);
        return bridgeResult_({ok:true});
      } finally {
        lock.releaseLock();
      }
    }
  }
  const secret = properties.getProperty('backendBridgeKey');
  if (!secret || typeof input.payload !== 'string') return bridgeResult_({ok:false,error:'Permintaan ditolak.'});
  const signature = bridgeHex_(Utilities.computeHmacSha256Signature(input.payload,secret,Utilities.Charset.UTF_8));
  if (!bridgeEqual_(signature,input.signature)) return bridgeResult_({ok:false,error:'Permintaan ditolak.'});
  try {
    const {email,method,args,time} = JSON.parse(input.payload);
    if (!Number.isSafeInteger(time) || Math.abs(Date.now()-time)>60000 ||
        typeof email !== 'string' || !email || !Array.isArray(args)) throw new Error('Permintaan tidak valid.');
    let data;
    if (method === 'loadAturDuit') data = readState_(access_(email));
    else if (method === 'getWorkspaceAccess') {
      const access = access_(email);
      data = {role:access.role,email:access.email,workspaceNames:{family:workspaceSettings_(access).family}};
    }
    else if (method === 'saveAturDuit') data = saveFor_(email,...args);
    else throw new Error('Aksi tidak tersedia.');
    return bridgeResult_({ok:true,data});
  } catch (error) {
    return bridgeResult_({ok:false,error:error.message});
  }
}

function loadAturDuit() {
  return readState_(access_());
}

function saveAturDuit(action, payload) {
  return saveFor_(Session.getActiveUser().getEmail(),action,payload);
}

function saveFor_(email,action,payload) {
  const handlers = {
    wallet:saveWallet_, transaction:saveTransaction_, deleteTransaction:deleteTransaction_, plan:savePlan_, budget:saveBudget_,
    option:saveOption_, deleteOption:deleteOption_, user:saveUser_, business:saveBusiness_, deleteBusiness:deleteBusiness_, workspaces:saveWorkspaces_
  };
  if (typeof action !== 'string' || !Object.prototype.hasOwnProperty.call(handlers,action)) {
    throw new Error('Aksi tidak tersedia.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let access;
  try {
    access = access_(email);
    if (access.role !== 'owner' && (access.role !== 'editor' || action === 'user')) {
      throw new Error('Akun ini tidak punya izin untuk mengubah data.');
    }
    try {
      handlers[action](access,payload || {});
    } finally {
      try {
        SpreadsheetApp.flush();
      } finally {
        access.properties.setProperty(WRITE_VERSION,Utilities.getUuid());
      }
    }
  } finally {
    lock.releaseLock();
  }
  const {properties} = access;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const version = properties.getProperty(WRITE_VERSION);
      const state = readState_(access_(email));
      // A writer may have started while reading. Validate after it releases the lock.
      if (!lock.tryLock(1000)) continue;
      try {
        if (version === properties.getProperty(WRITE_VERSION)) return state;
      } finally {
        lock.releaseLock();
      }
    }
  } catch (error) {
    console.warn('Gagal memuat ulang dashboard setelah perubahan tersimpan.',error);
  }
  return {refreshRequired:true};
}

function access_(email = Session.getActiveUser().getEmail()) {
  email = email.toLowerCase();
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
  const memberRole = users.find(user => user.email === email)?.role;
  const role = owner && email === owner ? 'owner' : memberRole === 'owner' ? undefined : memberRole;
  if (role === 'disabled') throw new Error('Akses akun ini dinonaktifkan oleh pemilik.');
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

function workspaceSettings_(access) {
  const saved = JSON.parse(access.properties.getProperty('workspaceSettings') || '{}');
  return {
    family:saved.family || 'Keluarga',
    business:saved.business || 'Serabut Store',
    businessEnabled:saved.businessEnabled !== false,
    categories:{...BUSINESS_CATEGORIES,...saved.categories}
  };
}

function saveWorkspaces_(access,payload) {
  const current = workspaceSettings_(access);
  const family = name_(payload.family,40);
  const business = name_(payload.business,40);
  const businessEnabled = typeof payload.businessEnabled === 'boolean' ? payload.businessEnabled : current.businessEnabled;
  if (access.role !== 'owner' && (access.role !== 'editor' || family !== current.family ||
      business !== current.business || businessEnabled !== current.businessEnabled)) {
    throw new Error('Hanya pemilik yang bisa mengganti nama atau mengaktifkan dan menonaktifkan ruang.');
  }
  const categories = {};
  for (const kind of ['income','expense','borrow','repay','lend','collect']) {
    const values = String(payload[kind] || '').split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
    if (!values.length || values.length>25) throw new Error('Isi 1–25 kategori untuk setiap jenis transaksi.');
    categories[kind] = [...new Set(values.map(value=>name_(value,60)))];
  }
  access.properties.setProperty('workspaceSettings',JSON.stringify({
    family,business,categories,businessEnabled
  }));
}

function businessCashSign_(kind) {
  return ['income','borrow','collect'].includes(kind) ? 1 : -1;
}

function transactionRows_(access) {
  const tab = access.sheet.getSheetByName('Transaksi');
  const end = Math.min(tab.getLastRow(),LAST_TRANSACTION_ROW);
  return end < 6 ? [] : tab.getRange(6,1,end-5,8).getValues();
}

function readTable_(access,key) {
  const tab = access.sheet.getSheetByName(TABLES[key].name);
  const end = tab?.getLastRow() || 0;
  if (end < 2) return [];
  return tab.getRange(2,1,end-1,TABLES[key].headers.length).getValues();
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
  const workspaces = workspaceSettings_(access);
  const kinds = Object.fromEntries(Object.entries(TRANSACTION_TYPES).map(([key,value]) => [value,key]));
  const rows = transactionRows_(access).flatMap((record,i) => {
    const [date,type,category,source,note,amount,id,plan] = record;
    if (!date || !kinds[type] || !Number.isFinite(amount) || String(id).startsWith('usaha-')) return [];
    return [{id:id || 'row-'+(i+6),rev:revision_(record),date:dateString_(date,access.tz),kind:kinds[type],
      category:type === 'Pemasukan' ? source : category,note:String(note || ''),amount,plan:plan || '',
      businessTransfer:false}];
  });
  const business = readTable_(access,'business').flatMap(record => {
    const [date,kind,category,note,amount,id,plan] = record;
    if (!date || !id || !Number.isFinite(amount) || !Object.prototype.hasOwnProperty.call(BUSINESS_CATEGORIES,kind)) return [];
    return [{id,rev:revision_(record),date:dateString_(date,access.tz),kind,category,note:String(note || ''),amount,plan:plan || ''}];
  });
  for (const transfer of business.filter(row=>row.kind==='transfer')) {
    const id = 'usaha-'+transfer.id;
    rows.push({
      id,date:transfer.date,kind:'Income',category:BUSINESS_TRANSFER_SOURCE,note:transfer.note,
      amount:transfer.amount,plan:'',businessTransfer:true
    });
  }
  return {
    today:dateString_(new Date(),access.tz),
    role:access.role,
    email:access.email,
    options:choices_(access),
    rows,
    business,
    walletEvents:readWallets_(access),
    businessCategories:workspaces.categories,
    workspaceNames:{family:workspaces.family,business:workspaces.business},
    businessEnabled:workspaces.businessEnabled,
    plans:['plans','businessPlans'].flatMap(key=>readTable_(access,key).filter(row => row[0]).map(row => ({
      workspace:key === 'businessPlans' ? 'business' : 'family',
      id:row[0],name:row[1],category:row[2],due:dateString_(row[3],access.tz),amount:row[4],
      monthly:row[5] === true,repeat:planRepeat_(row),end:dateString_(row[7],access.tz),rev:revision_(row)
    }))),
    budgets:budgetRows_(access,'budgets'),
    businessBudgets:budgetRows_(access,'businessBudgets'),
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

function planRepeat_(row) {
  return row[6] || (row[5] === true ? 'monthly' : 'once');
}

function validPlanLink_(row,id,category,tz) {
  if (!row[0] || row[2] !== category) return false;
  if (row[0] === id) return true;
  if (!id.startsWith(row[0]+'@')) return false;
  const key = id.slice(String(row[0]).length+1);
  const due = dateString_(row[3],tz);
  const end = dateString_(row[7],tz);
  const repeat = planRepeat_(row);
  if (repeat === 'weekly' || repeat === 'biweekly') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key <= due || (end && key > end)) return false;
    const time = Date.parse(key+'T00:00:00Z');
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== key) return false;
    return (time-Date.parse(due+'T00:00:00Z')) % (86400000*(repeat === 'weekly' ? 7 : 14)) === 0;
  }
  if (!['monthly','yearly'].includes(repeat) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || key <= due.slice(0,7)) return false;
  if (repeat === 'yearly' && key.slice(5) !== due.slice(5,7)) return false;
  const [year,month] = key.split('-').map(Number);
  const day = Math.min(Number(due.slice(-2)),new Date(Date.UTC(year,month,0)).getUTCDate());
  return !end || key+'-'+String(day).padStart(2,'0') <= end;
}

function linkedToPlan_(link,id) {
  return link === id || String(link).startsWith(id+'@');
}

function availableTransactionRow_(tab,records) {
  let vacant = records.findIndex(record=>record.every(value=>value === ''));
  if (vacant >= 0) {
    const formulas = tab.getRange(vacant+6,1,records.length-vacant,8).getFormulas();
    const offset = formulas.findIndex((row,i)=>row.every(value=>value === '') &&
      records[vacant+i].every(value=>value === ''));
    vacant = offset < 0 ? -1 : vacant+offset;
  }
  const row = vacant >= 0 ? vacant+6 : Math.max(6,tab.getLastRow()+1);
  if (row > LAST_TRANSACTION_ROW) throw new Error('Tab Transaksi sudah mencapai kapasitas 2.000 baris.');
  const maxRows = tab.getMaxRows();
  if (row > maxRows) tab.insertRowsAfter(maxRows,row-maxRows);
  return row;
}

function saveTransaction_(access,payload) {
  const type = Object.prototype.hasOwnProperty.call(TRANSACTION_TYPES,payload.kind) && TRANSACTION_TYPES[payload.kind];
  if (!type) throw new Error('Pilih jenis transaksi.');
  const date = date_(payload.date,access.tz);
  const amount = amount_(payload.amount);
  const records = transactionRows_(access);
  if (typeof payload.id === 'string' && payload.id.startsWith('usaha-')) {
    throw new Error('Transfer ini tercatat dari Serabut Store.');
  }
  const index = payload.id ? records.findIndex((row,i) => (row[6] || 'row-'+(i+6)) === payload.id) : -1;
  if (payload.id) checkRevision_(records[index],payload.rev);
  const category = name_(payload.category,100);
  const existing = records[index];
  const unchangedCategory = existing && existing[1] === type && existing[type === 'Pemasukan' ? 3 : 2] === category;
  const plan = payload.plan || '';
  if (plan && (typeof plan !== 'string' || type !== 'Pengeluaran' ||
    !readTable_(access,'plans').some(row => validPlanLink_(row,plan,category,access.tz)))) {
    throw new Error('Tagihan yang dipilih tidak cocok dengan kategori transaksi.');
  }
  if (!plan && !unchangedCategory && !choices_(access)[payload.kind].includes(category)) throw new Error('Pilih kategori atau sumber dana dari daftar.');
  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0,100) : '';
  const tab = access.sheet.getSheetByName('Transaksi');
  const row = index >= 0 ? index+6 : availableTransactionRow_(tab,records);
  if (!tab.getRange('G5').getValue()) tab.getRange('G5:H5').setValues([['ID transaksi','ID tagihan']]);
  tab.getRange(row,1,1,8).setValues([[date,type,type === 'Pemasukan' ? '' : category,type === 'Pemasukan' ? category : '',
    /^[=+\-@]/.test(note) ? "'"+note : note,amount,existing?.[6] || Utilities.getUuid(),plan]]);
}

function deleteTransaction_(access,payload) {
  const id = payload.id;
  if (typeof id !== 'string' || !id || id.startsWith('usaha-')) {
    throw new Error('Transaksi transfer dikelola dari ruang usaha.');
  }
  const records = transactionRows_(access);
  const index = records.findIndex((row,i) => (row[6] || 'row-'+(i+6)) === id);
  checkRevision_(records[index],payload.rev);
  access.sheet.getSheetByName('Transaksi').getRange(index+6,1,1,8).clearContent();
}

function familyTransferRow_(access,id) {
  const records = transactionRows_(access);
  const index = records.findIndex(row=>row[6]==='usaha-'+id);
  if (index >= 0) return index+6;
  return availableTransactionRow_(access.sheet.getSheetByName('Transaksi'),records);
}

function saveBusiness_(access,payload) {
  const {kind,id} = payload;
  if (!/^[a-f0-9-]{36}$/i.test(id || '') || !Object.prototype.hasOwnProperty.call(BUSINESS_CATEGORIES,kind)) {
    throw new Error('Transaksi usaha tidak valid.');
  }
  const date = date_(payload.date,access.tz);
  const amount = amount_(payload.amount);
  const category = name_(payload.category,60);
  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0,80) : '';
  const safeNote = /^[=+\-@]/.test(note) ? "'"+note : note;
  const rows = readTable_(access,'business');
  const index = rows.findIndex(row=>row[5]===id);
  const existing = rows[index];
  const plan = payload.plan ?? existing?.[6] ?? '';
  if (plan && (typeof plan !== 'string' || kind !== 'repay' ||
    !readTable_(access,'businessPlans').some(row=>validPlanLink_(row,plan,category,access.tz)))) {
    throw new Error('Jadwal pinjaman tidak cocok dengan pembayaran ini.');
  }
  const same = existing && (existing[6] || '')===plan && existing[1]===kind && existing[2]===category && existing[4]===amount &&
    dateString_(existing[0],access.tz)===payload.date && String(existing[3] || '')===note;
  if (payload.rev && !same) checkRevision_(existing,payload.rev);
  if (existing && (existing[1]!==kind || (!payload.rev && !same))) {
    throw new Error('Transaksi ini sudah berubah. Segarkan halaman.');
  }
  if (!same && existing?.[2] !== category && !workspaceSettings_(access).categories[kind].includes(category)) {
    throw new Error('Pilih kategori usaha yang valid.');
  }
  if (kind === 'transfer' && !same) {
    const cash = rows.filter(row=>row[5]!==id && row[0] && dateString_(row[0],access.tz)<=payload.date)
      .reduce((sum,row)=>sum+(businessCashSign_(row[1])*Number(row[4] || 0)),0);
    if (amount > cash + walletSnapshot_({walletEvents:readWallets_(access)},payload.date).business) throw new Error('Nominal transfer melebihi saldo usaha pada tanggal itu.');
  }
  const familyRow = kind === 'transfer' ? familyTransferRow_(access,id) : 0;
  const ledger = familyRow ? access.sheet.getSheetByName('Transaksi') : null;
  if (ledger && !ledger.getRange('G5').getValue()) ledger.getRange('G5:H5').setValues([['ID transaksi','ID tagihan']]);
  const tab = getTable_(access,'business');
  const row = existing ? index+2 : tab.getLastRow()+1;
  if (row > tab.getMaxRows()) tab.insertRowsAfter(tab.getMaxRows(),1);
  const range = tab.getRange(row,1,1,7);
  if (!tab.getRange('G1').getValue()) tab.getRange('G1').setValue('ID tagihan');
  if (!same) range.setValues([[date,kind,category,safeNote,amount,id,plan]]);
  if (!ledger) return;
  try {
    ledger.getRange(familyRow,1,1,8).setValues([[date,'Pemasukan','',BUSINESS_TRANSFER_SOURCE,safeNote,amount,'usaha-'+id,'']]);
    SpreadsheetApp.flush();
  } catch (error) {
    if (!same) {
      if (existing) range.setValues([businessLiteralRow_(existing)]);
      else range.clearContent();
    }
    throw error;
  }
}

function businessLiteralRow_(record) {
  const restored = [...record];
  if (/^[=+\-@]/.test(restored[3])) restored[3] = "'"+restored[3];
  return restored;
}

function deleteBusiness_(access,payload) {
  const {id,rev} = payload;
  if (!/^[a-f0-9-]{36}$/i.test(id || '') || !rev) throw new Error('Transaksi usaha tidak valid.');
  const rows = readTable_(access,'business');
  const index = rows.findIndex(row=>row[5]===id);
  if (index < 0) return;
  const existing = rows[index];
  checkRevision_(existing,rev);
  const mirror = existing[1] === 'transfer' ? transactionRows_(access).findIndex(row=>row[6]==='usaha-'+id) : -1;
  const range = getTable_(access,'business').getRange(index+2,1,1,7);
  range.clearContent();
  if (mirror < 0) return;
  try {
    access.sheet.getSheetByName('Transaksi').getRange(mirror+6,1,1,8).clearContent();
    SpreadsheetApp.flush();
  } catch (error) {
    range.setValues([businessLiteralRow_(existing)]);
    throw error;
  }
}

function savePlan_(access,payload) {
  const name = name_(payload.name,60);
  const category = name_(payload.category,100);
  const due = date_(payload.due,access.tz);
  const amount = amount_(payload.amount);
  const repeat = payload.repeat ?? (payload.monthly === true ? 'monthly' : 'once');
  if (!['once','weekly','biweekly','monthly','yearly'].includes(repeat)) throw new Error('Pilih pengulangan yang valid.');
  const end = repeat !== 'once' && payload.end ? date_(payload.end,access.tz) : '';
  if (end && end < due) throw new Error('Tanggal selesai harus sama atau setelah jatuh tempo pertama.');
  const workspace = payload.workspace ?? 'family';
  if (!['family','business'].includes(workspace)) throw new Error('Ruang keuangan tidak valid.');
  const business = workspace === 'business';
  const key = business ? 'businessPlans' : 'plans';
  const choices = business ? workspaceSettings_(access).categories.repay : choices_(access).Expense;
  const rows = readTable_(access,key);
  const index = payload.id ? rows.findIndex(row => row[0] === payload.id) : -1;
  if (payload.id) checkRevision_(rows[index],payload.rev);
  if (!choices.includes(category) && rows[index]?.[2] !== category) throw new Error('Pilih kategori pengeluaran.');
  const record = [payload.id || Utilities.getUuid(),name,category,due,amount,repeat === 'monthly',repeat,end];
  if (index >= 0) {
    const payments = (business ? readTable_(access,'business').map(row=>row[6]) : transactionRows_(access).map(row=>row[7]))
      .filter(link=>linkedToPlan_(link,payload.id));
    if (rows[index][2] !== category && payments.length) {
      throw new Error('Kategori tagihan yang sudah punya pembayaran tidak bisa diganti.');
    }
    const previousRepeat = planRepeat_(rows[index]);
    const moved = dateString_(rows[index][3],access.tz) !== payload.due;
    if (payments.length && ((previousRepeat !== 'once' && (previousRepeat !== repeat || moved)) ||
      payments.some(link => !validPlanLink_(record,link,category,access.tz)))) {
      throw new Error('Jadwal ini sudah punya pembayaran. Pilih tanggal selesai setelah pembayaran terakhir.');
    }
  }
  const table = getTable_(access,key);
  if (!table.getRange('G1').getValue()) table.getRange('F1:H1').setValues([TABLES.plans.headers.slice(5)]).setFontWeight('bold');
  table.getRange(index < 0 ? table.getLastRow()+1 : index+2,1,1,record.length).setValues([record]);
}

function budgetRows_(access,key) {
  return readTable_(access,key).filter(row=>row[0]).map(row=>[
    dateString_(row[0],access.tz,'yyyy-MM'),row[1],row[2]
  ]);
}

function saveBudget_(access,payload) {
  if (typeof payload.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(payload.month)) throw new Error('Pilih bulan yang valid.');
  const category = name_(payload.category,100);
  const workspace = payload.workspace ?? 'family';
  if (!['family','business'].includes(workspace)) throw new Error('Ruang keuangan tidak valid.');
  const key = workspace === 'business' ? 'businessBudgets' : 'budgets';
  const choices = workspace === 'business' ? workspaceSettings_(access).categories.expense : choices_(access).Expense;
  if (!choices.includes(category)) throw new Error('Pilih kategori pengeluaran.');
  const limit = amount_(payload.limit);
  const index = readTable_(access,key).findIndex(row => dateString_(row[0],access.tz,'yyyy-MM') === payload.month && row[1] === category);
  const table = getTable_(access,key);
  const row = index < 0 ? table.getLastRow()+1 : index+2;
  if (row > table.getMaxRows()) table.insertRowsAfter(table.getMaxRows(),1);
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
  const categoryColumn = group === 'Income' ? 'D' : 'C';
  const ledgerCells = [];
  transactionRows_(access).forEach((record,index) => {
    if (record[1] === TRANSACTION_TYPES[group] && record[group === 'Income' ? 3 : 2] === oldName) {
      ledgerCells.push(categoryColumn+(index+6));
    }
  });
  if (ledgerCells.length) ledger.getRangeList(ledgerCells).setValue(name);
  if (group !== 'Expense') return;
  for (const [key,column,indexInRow] of [['plans','C',2],['budgets','B',1]]) {
    const cells = [];
    readTable_(access,key).forEach((record,index) => {
      if (record[indexInRow] === oldName) cells.push(column+(index+2));
    });
    if (cells.length) access.sheet.getSheetByName(TABLES[key].name).getRangeList(cells).setValue(name);
  }
}

function deleteOption_(access,payload) {
  const {group,name} = payload;
  if (!Object.prototype.hasOwnProperty.call(TRANSACTION_TYPES,group)) throw new Error('Jenis daftar tidak tersedia.');
  const options = choices_(access);
  if (!options[group].includes(name)) throw new Error('Pilihan sudah berubah. Segarkan halaman.');
  const tab = access.sheet.getSheetByName('Pengaturan');
  const column = group === 'Income' ? 3 : 1;
  const index = tab.getRange(6,column,30,1).getValues().findIndex(row => row[0] === name);
  if (index < 0) throw new Error('Pilihan sudah berubah. Segarkan halaman.');
  tab.getRange(index+6,column).clearContent();
  if (group === 'Savings') {
    access.properties.setProperty('savingsCategories',JSON.stringify(options.Savings.filter(item => item !== name)));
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

// BEGIN WALLET DOMAIN
// One event represents both legs. Legacy mirror rows are projections only.
function walletSnapshot_(state, through) {
  const s = {family:0,business:0,saved:0,capital:0,income:0,expense:0,
    owed:{family:0,business:0}, debt:{family:0,business:0}, receivable:{family:0,business:0}};
  const period = through.slice(0,7);
  function apply(wallet,kind,amount,date) {
    if (date > through) return;
    const other = wallet === 'family' ? 'business' : 'family';
    switch (kind) {
      case 'income': s[wallet]+=amount; if(date.startsWith(period)) s.income+=amount; break;
      case 'expense': s[wallet]-=amount; if(date.startsWith(period)) s.expense+=amount; break;
      case 'withdraw': s.saved-=amount; s[wallet]+=amount; break;
      case 'save': s.saved+=amount; s[wallet]-=amount; break;
      case 'borrow': s.debt[wallet]+=amount; s[wallet]+=amount; break;
      case 'repay': s.debt[wallet]-=amount; s[wallet]-=amount; break;
      case 'lend': s.receivable[wallet]+=amount; s[wallet]-=amount; break;
      case 'collect': s.receivable[wallet]-=amount; s[wallet]+=amount; break;
      case 'transfer': case 'capital': case 'loan': case 'return':
        s[wallet]-=amount;
        s[other]+=amount;
        if(kind==='capital') s.capital+=amount;
        if(kind==='loan') s.owed[other]+=amount;
        if(kind==='return') s.owed[wallet]-=amount;
        break;
      default: throw new Error('Jenis catatan dompet tidak dikenal.');
    }
  }
  for (const r of state.rows || []) {
    if (!r.businessTransfer) apply('family',r.kind==='Savings'?'save':r.kind.toLowerCase(),r.amount,r.date);
  }
  for (const r of state.business || []) apply('business',r.kind,r.amount,r.date);
  for (const r of state.walletEvents || []) apply(r.wallet,r.kind,r.amount,r.date);
  return s;
}

function checkWalletEvent_(state,event) {
  const {wallet,kind,amount,date}=event;
  if (!['family','business'].includes(wallet) ||
      !['capital','transfer','save','withdraw','loan','return','borrow','repay','lend','collect'].includes(kind) ||
      (kind==='capital' && wallet!=='family') || !Number.isSafeInteger(amount) || amount<=0)
    throw new Error('Periksa jenis, dompet, dan nominal.');
  const s=walletSnapshot_(state,date);
  if (kind==='withdraw' && amount>s.saved) throw new Error('Tabungan tidak cukup.');
  if (kind==='return' && amount>s.owed[wallet]) throw new Error('Melebihi pinjaman antardompet yang tersisa.');
  if (kind==='repay' && amount>s.debt[wallet]) throw new Error('Melebihi sisa utang.');
  if (kind==='collect' && amount>s.receivable[wallet]) throw new Error('Melebihi sisa piutang.');
  if (!['withdraw','borrow','collect'].includes(kind) && amount>s[wallet])
    throw new Error('Saldo dompet tidak cukup pada tanggal tersebut.');
}
// END WALLET DOMAIN

function readWallets_(access) {
  const spec=TABLES.wallets;
  const tab=access.sheet.getSheetByName(spec.name);
  if (!tab) return [];
  const headers=tab.getRange(1,1,1,spec.headers.length).getValues()[0];
  if (JSON.stringify(headers)!==JSON.stringify(spec.headers)) throw new Error('Header tabel dompet tidak sesuai. Periksa Sheet.');
  const seen=new Set();
  return readTable_(access,'wallets').filter(row=>row.some(v=>v!=='')).map(([id,day,kind,wallet,amount,note])=>{
    if (!id || seen.has(id) || !Number.isSafeInteger(amount) || amount<=0 || !['family','business'].includes(wallet))
      throw new Error('Catatan dompet ganda atau tidak lengkap. Periksa Sheet.');
    seen.add(id);
    return {id,date:dateString_(day,access.tz),kind,wallet,amount,note:JSON.parse(note)};
  });
}

// Called inside saveFor_'s existing role check and script lock. Never rewrite legacy rows.
function saveWallet_(access,payload) {
  const {id,date,kind,wallet,amount}=payload;
  if (typeof id!=='string' || !/^[a-f0-9-]{36}$/i.test(id)) throw new Error('ID catatan tidak valid.');
  const day=date_(date,access.tz);
  const note=String(payload.note || '').trim().slice(0,100);
  const state=readState_(access);
  const event={id,date,kind,wallet,amount,note};
  const existing=state.walletEvents.find(row=>row.id===id);
  if (existing) {
    if (JSON.stringify(existing)===JSON.stringify(event)) return;
    throw new Error('ID sudah dipakai. Muat ulang catatan.');
  }
  if (!state.businessEnabled || date>state.today) throw new Error('Periksa ruang usaha dan tanggal catatan.');
  checkWalletEvent_(state,event);
  // Backdated entries must not consume funds reserved by later wallet operations.
  const prior={...state,walletEvents:state.walletEvents.filter(e=>e.date<=date).concat(event)};
  for (const later of state.walletEvents.filter(e=>e.date>date).sort((a,b)=>a.date.localeCompare(b.date))) {
    checkWalletEvent_(prior,later);
    prior.walletEvents.push(later);
  }
  const tab=getTable_(access,'wallets');
  tab.getRange(tab.getLastRow()+1,1,1,6).setValues([[id,day,kind,wallet,amount,JSON.stringify(note)]]);
}
