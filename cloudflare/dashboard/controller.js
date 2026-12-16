  const root = document.getElementById('aturduit-preview');
  const get = (id) => root.querySelector('#ad-' + id);
  const form = get('form');
  const optionForm = get('option-form');
  const budgetForm = get('budget-form');
  const budgetCategory = get('budget-category');
  const budgetAmount = get('budget-amount');
  const userForm = get('user-form');
  const userEmail = get('user-email');
  const userRole = get('user-role');
  const planForm = get('plan-form');
  const field = (name) => form.elements.namedItem(name);
  const month = get('month');
  const nav = [...root.querySelectorAll('[data-view]')];
  root.querySelectorAll('[data-quick-nav]').forEach(button=>button.addEventListener('click',()=>{
    nav.find(item=>item.dataset.view===button.dataset.quickNav).click();
    window.scrollTo(0,0);
  }));
  const roles = {
    owner: {label:'Pemilik',description:'Bisa atur data dan akses pengguna.'},
    editor: {label:'Editor',description:'Bisa catat transaksi, atur anggaran, kategori, dan sumber dana.'},
    viewer: {label:'Lihat saja',description:'Bisa lihat ringkasan, transaksi, dan anggaran.'},
    disabled: {label:'Nonaktif',description:'Akses ke data keluarga ditutup.'}
  };
  const groupLabels = {Income:'Sumber dana',Expense:'Kategori pengeluaran',Savings:'Kategori tabungan'};
  const fmt = new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
  const shortDate = new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',timeZone:'UTC'});
  const typeLabels = {Income:'Pemasukan',Expense:'Pengeluaran',Savings:'Tabungan'};
  const el = (tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  };
  function show(next) {
    root.querySelector('.ad-save-error')?.remove();
    document.getElementById('ad-splash').hidden = true;
    root.hidden = false;
    if (activeRole() === 'disabled') next = 'locked';
    get('profile-sheet').close();
    get('refresh').hidden = next === 'locked';
    get('profile').hidden = next === 'locked' || !get('profile-email').textContent;
    if ((!canEdit() && ['form','business-form','settings','about','workspace-settings','donation','donation-payment'].includes(next)) || (activeRole() !== 'owner' && next === 'access')) next = 'summary';
    if (next === 'summary' && activeWorkspace === 'business') next = 'business';
    view = next;
    const backButtons = {donation:'donation','donation-payment':'donation',about:'about',access:'access',settings:group ? 'setting' : '', 'workspace-settings':'workspace'};
    const subpage = backButtons[next];
    const editingTransaction = next === 'form' || next === 'business-form';
    get('transaction-back').hidden = !editingTransaction;
    for (const key of ['workspace','about','access','setting','donation']) get(key+'-back').hidden = subpage !== key;
    root.classList.toggle('ad-workspace-page',Boolean(subpage) || editingTransaction);
    const workspaceSettings = next === 'workspace-settings';
    get('workspace-settings').hidden = !workspaceSettings;
    if (subpage || editingTransaction) {
      get('profile').hidden = true;
      get('refresh').hidden = true;
    }
    const title = get('header-title');
    title.textContent = {history:'Riwayat',budget:'Anggaran',settings:group ? groupLabels[group] : 'Pengaturan','workspace-settings':'Pengaturan ruang',access:'Akses pengguna',about:'Tentang AturDuit',donation:'Donasi','donation-payment':'Donasi via QRIS',form:get('form-title').textContent,'business-form':workspaceNames.business}[next] || '';
    title.hidden = !title.textContent;
    root.querySelector('.ad-header .ad-brand').hidden = !title.hidden;
    root.querySelector('.ad-header').classList.toggle('ad-header-compact',!title.hidden);
    if (next !== 'budget' || !canEdit()) closePlanForm();
    form.hidden = next !== 'form';
    get('content').hidden = !['summary','business','history','budget'].includes(next);
    const business = activeWorkspace === 'business';
    const overview = next === 'summary' || next === 'business';
    const workspaceName = business ? workspaceNames.business : workspaceNames.family;
    get('workspaces').hidden = !overview;
    get('workspace-name').textContent = workspaceName;
    get('active-workspace').hidden = overview;
    get('active-workspace').textContent = workspaceName;
    get('rows').hidden = business;
    get('business-activity').hidden = !business;
    get('limit-add').hidden = !canEdit();
    if (next !== 'budget') setLimitForm(false);
    (next === 'history' && business ? get('business-activity') : get('business-history')).before(get('business-actions'));
    (business ? get('business-history-title') : get('rank-heading')).before(get('yearly'));
    get('workspace-sheet').close();
    syncPlanFind();
    get('business').hidden = next !== 'business';
    get('business-loan').hidden = !canEdit();
    get('business-form').hidden = next !== 'business-form';
    root.querySelectorAll('[data-workspace]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.workspace===(business?'business':'summary'))));
    root.querySelectorAll('[data-business-add]').forEach(button=>button.hidden=!canEdit());
    get('settings').hidden = !['settings','access','about'].includes(next);
    get('access').hidden = next !== 'access';
    get('about').hidden = next !== 'about';
    get('donation').hidden = subpage !== 'donation';
    get('donation-form').hidden = next !== 'donation';
    get('donation-payment').hidden = next !== 'donation-payment';
    get('donation-back').setAttribute('aria-label',next === 'donation-payment' ? 'Kembali ke nominal donasi' : 'Kembali ke pengaturan');
    get('locked').hidden = next !== 'locked';
    root.classList.toggle('ad-cloud-locked', Boolean(googleConfig && next === 'locked'));
    get('retry').hidden = Boolean(googleConfig && !googleToken);
    root.querySelector('nav').hidden = next === 'locked' || editingTransaction;
    get('access-open').hidden = activeRole() !== 'owner';
    root.querySelectorAll('[data-add]').forEach(button => {button.hidden = !canEdit() || (Boolean(business && button.closest("#ad-history")));});
    budgetForm.hidden = !canEdit();
    get('summary').hidden = next !== 'summary';
    get('history').hidden = next !== 'history';
    get('history-find').hidden = next !== 'history';
    get('history-search').hidden = next !== 'history' || get('history-find').getAttribute('aria-expanded') !== 'true';
    get('budget').hidden = next !== 'budget';
    nav.forEach(button => {
      button.hidden = button.dataset.view === 'settings' && !canEdit();
      button.setAttribute('aria-pressed',String(button.dataset.view === (['access','about','workspace-settings','donation','donation-payment'].includes(next) ? 'settings' : next.startsWith('business') ? 'summary' : next)));
    });
    root.querySelector('nav').classList.toggle('ad-readonly-nav',!canEdit());
    renderOptions();
    if (['summary','business','history','budget'].includes(next)) render();
    updateWalletVisibility();
    positionPlanFind();
    get('status').textContent = '';
  }
  function syncPlanFind() {
    const available = view === 'budget' && currentBudgetTab === 'plans';
    positionPlanFind();
    if (!available) {
      for (const id of ['plan-find','plan-find-inline']) get(id).setAttribute('aria-expanded','false');
      get('plan-search').hidden = true;
      if (get('plan-search').value) {
        get('plan-search').value = '';
        render();
      }
    }
  }
  function selectBudgetTab(tab) {
    currentBudgetTab = tab;
    get('limits').hidden = tab !== 'limits';
    get('plans').hidden = tab !== 'plans';
    syncPlanFind();
    root.querySelectorAll('[data-budget-tab]').forEach(button => {
      button.setAttribute('aria-pressed',String(button.dataset.budgetTab === tab));
    });
  }
  const planStatusLabels = {paid:'Sudah dibayar',partial:'Dibayar sebagian',unpaid:'Belum dibayar'};
  let allOverviewBills = false;
  let planFilter = 'all';
  let limitFilter = 'all';
  function selectFilter(button, selector) {
    root.querySelectorAll(selector).forEach(control=>control.setAttribute('aria-pressed',String(control===button)));
    button.scrollIntoView({block:'nearest',inline:'nearest'});
    render();
  }
  root.querySelectorAll('[data-plan-filter]').forEach(button=>button.onclick=()=>{
    planFilter = button.dataset.planFilter;
    selectFilter(button,'[data-plan-filter]');
  });
  root.querySelectorAll('[data-limit-filter]').forEach(button=>button.onclick=()=>{
    limitFilter = button.dataset.limitFilter;
    selectFilter(button,'[data-limit-filter]');
  });
  function setLimitForm(open) {
    budgetForm.dataset.open = String(open);
    get('limit-add').setAttribute('aria-expanded',String(open));
  }
  get('limit-add').onclick=()=>{
    const open = budgetForm.dataset.open !== 'true';
    setLimitForm(open);
    if (open) budgetCategory.focus();
  };
  function planCards(matches) {
    const groups = new Map();
    for (const plan of matches) {
      const {left,status,overdue} = planDetails(plan);
      if ((planFilter === 'paid' && left) || (planFilter === 'unpaid' && !left) ||
          (planFilter === 'partial' && status !== 'partial') ||
          (planFilter === 'overdue' && (!left || !overdue))) continue;
      const category = plan.category || 'Tanpa kategori';
      if (!groups.has(category)) groups.set(category,[]);
      groups.get(category).push(plan);
    }
    return [...groups].map(([category,items])=>{
      const card = el('li','');
      card.className = 'ad-budget-category-card';
      const header = el('div','');
      header.className='ad-category-header';
      const remaining = remainingPayments(items);
      header.append(el('h3',category),el('small',remaining ? fmt.format(remaining)+' tersisa' : 'Sudah dibayar'));
      const list = el('ul','');
      list.append(...items.map(compactPlanRow));
      card.append(header,list);
      return card;
    });
  }
  function renderPlans(cash) {
    const {visible,average,totals,shortfall} = planSummary(month.value,cash);
    get('plan-average').textContent = average ? fmt.format(average)+'/bulan · tagihan berulang' : '';
    get('plan-totals').replaceChildren(...[['Sudah dibayar',totals.paid,'paid'],['Belum dibayar',totals.left,'unpaid'],['Dana kurang',shortfall,'unpaid']].map(([label,amount,status]) => {
      const cell = document.createElement('div');
      if (amount > 0) cell.dataset.status = status;
      cell.append(el('dt',label),el('dd',fmt.format(amount)));
      return cell;
    }));
    const more = get('overview-plans');
    more.hidden = visible.length <= 3;
    more.textContent = allOverviewBills ? 'Ringkas' : 'Lihat semua';
    more.setAttribute('aria-expanded',String(allOverviewBills && !more.hidden));
    for (const [target,editable] of [[get('overview-bills'),false],[get('plan-list'),true]]) {
      const query = editable ? get('plan-search').value.trim().toLocaleLowerCase('id') : '';
      const matches = editable
        ? visible.filter(plan => (plan.name+' '+plan.category).toLocaleLowerCase('id').includes(query))
        : visible.slice(0,allOverviewBills ? visible.length : 3);
      if (editable) {
        const cards = planCards(matches);
        const empty = query || planFilter !== 'all' ? 'Tidak ada tagihan yang cocok.' : 'Belum ada tagihan atau rencana bulan ini.';
        target.replaceChildren(...(cards.length ? cards : [el('li',empty)]));
        continue;
      }
      target.replaceChildren(...matches.map(plan => {
        const {paid,left,timing,status,overdue} = planDetails(plan);
        const date = shortDate.format(new Date(plan.due+'T00:00:00Z'));
        const item = document.createElement('li');
        const identity = el('span','');
        identity.append(el('strong',plan.name));
        const repeat = planRepeat(plan);
        identity.append(el('small','Jatuh tempo '+date+(repeat === 'once' ? '' : ' · '+repeatLabels[repeat])));
        if (plan.end) identity.append(el('small','Selesai '+new Date(plan.end+'T00:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC'})));
        const amountText = status === 'partial'
          ? 'Kurang '+fmt.format(left)+' dari '+fmt.format(plan.amount)
          : fmt.format(status === 'paid' ? paid : plan.amount);
        identity.append(el('small',amountText));
        const right = document.createElement('span');
        right.className = 'ad-plan-state';
        const state = el('small',planStatusLabels[status]);
        state.className = 'ad-bill-state';
        state.dataset.status = status;
        right.append(state);
        if (timing) {
          const reminder = el('small',timing);
          reminder.className = 'ad-bill-timing';
          reminder.dataset.warn = String(overdue);
          right.append(reminder);
        }
        item.prepend(identity,right);
        return item;
      }));
      if (!matches.length) target.append(el('li',query ? 'Tagihan tidak ditemukan.' : 'Belum ada tagihan atau rencana bulan ini.'));
    }
    get('plan-add').hidden = !canEdit() || !planForm.hidden;
  }
  function compactPlanRow(plan) {
    const item = el('li','');
    item.className = 'ad-plan-row';
    const button = el('button','');
    button.type = 'button';
    const {left,status,overdue} = planDetails(plan);
    const series = plans.find(item=>item.id===(plan.seriesId || plan.id)) || plan;
    const date = shortDate.format(new Date(plan.due+'T00:00:00Z'));
    const name = el('span','');
    name.append(el('strong',plan.name));
    name.append(el('small',date+' · '+planStatusLabels[status]));
    if (overdue && left) {
      const timing = el('small','Terlambat');
      timing.dataset.overdue = 'true';
      name.append(timing);
    }
    const amount = el('span','');
    amount.className = 'ad-plan-amount';
    amount.append(el('b',fmt.format(plan.amount)));
    if (status === 'partial') {
      const remaining = el('small','Kurang '+fmt.format(left));
      remaining.className = 'ad-plan-shortfall';
      amount.append(remaining);
    }
    const chevron = el('span','');
    chevron.className='ad-plan-chevron';
    chevron.setAttribute('aria-hidden','true');
    button.append(name,amount,chevron);
    const detail = planBreakdown(plan,series);
    connectBreakdown(button,detail,'plan-'+plan.id);
    item.append(button,detail);
    return item;
  }
  function connectBreakdown(button,detail,id) {
    detail.id = 'ad-breakdown-'+id;
    detail.hidden = true;
    button.setAttribute('aria-controls',detail.id);
    button.setAttribute('aria-expanded','false');
    button.addEventListener('click',()=>{
      detail.hidden = !detail.hidden;
      button.setAttribute('aria-expanded',String(!detail.hidden));
    });
  }
  function breakdown(entries) {
    const detail = el('div','');
    detail.className = 'ad-activity-detail';
    const list = el('dl','');
    for (const [label,value] of entries) {
      const item = el('div','');
      item.append(el('dt',label),el('dd',value));
      list.append(item);
    }
    detail.append(list);
    return detail;
  }
  function planBreakdown(plan,series) {
    const {paid,left,status,timing} = planDetails(plan);
    const repeat = planRepeat(plan);
    const detail = breakdown([
      ['Total tagihan',fmt.format(plan.amount)],
      ['Sudah dibayar',fmt.format(paid)],
      ['Sisa tagihan',fmt.format(left)],
      ['Pengulangan',repeatLabels[repeat]],
      ...(plan.end ? [['Tanggal selesai',shortDate.format(new Date(plan.end+'T00:00:00Z'))]] : [])
    ]);
    const state = el('span',planStatusLabels[status]);
    state.className = 'ad-bill-state';
    state.dataset.status = status;
    const statusLine = el('p','');
    statusLine.append(state);
    if (timing) statusLine.append(document.createTextNode(' · '+timing));
    detail.append(statusLine);
    if (repeat === 'weekly' || repeat === 'biweekly') {
      const nextDue = new Date(Date.parse(plan.due)+(repeat === 'weekly' ? 7 : 14)*dayMs);
      const nextDate = nextDue.toISOString().slice(0,10);
      const upcoming = occurrences(series,nextDate.slice(0,7)).find(entry=>entry.due===nextDate);
      if (upcoming) {
        const next = planDetails(upcoming);
        detail.append(el('p','Jadwal berikutnya '+shortDate.format(nextDue)+' · '+planStatusLabels[next.status]+
          (next.status === 'partial' ? ' · Kurang '+fmt.format(next.left) : '')));
      }
    }
    if (canEdit()) {
      const actions = el('div','');
      actions.className = 'ad-inline-actions';
      const edit = el('button','Ubah tagihan');
      edit.type = 'button';
      edit.addEventListener('click',()=>openPlanForm(series));
      actions.append(edit);
      if (left>0) {
        const pay = el('button','Catat pembayaran');
        pay.type = 'button';
        pay.className = 'ad-primary';
        pay.addEventListener('click',()=>{
          if (plan.workspace === 'business') openBusinessForm('repay',null,plan);
          else open(null,plan);
        });
        actions.append(pay);
      }
      detail.append(actions);
    }
    return detail;
  }
  function syncBudgetAmount() {
    budgetAmount.value = formatAmount(budgetStore().get(month.value)?.get(budgetCategory.value));
    budgetAmount.setCustomValidity('');
  }
  function renderBudget(categories) {
    const selection = budgetCategory.value;
    const placeholder = new Option('Pilih kategori','');
    placeholder.disabled = true;
    const choices = activeWorkspace === 'business' ? businessCategories.expense || [] : options.Expense;
    budgetCategory.replaceChildren(placeholder,...choices.map(name => new Option(name,name)));
    budgetCategory.value = choices.includes(selection) ? selection : '';
    syncBudgetAmount();
    const limits = budgetStore().get(month.value) ?? new Map();
    const names = [...new Set([...limits.keys(),...categories.keys()])];
    const list = get('budget-list');
    const cards = names.flatMap(name => {
      const spent = categories.get(name) ?? 0;
      const limit = limits.get(name);
      const [state,label] = budgetState(spent,limit);
      if (limitFilter !== 'all' && limitFilter !== state && !(limitFilter==='within' && state==='near')) return [];
      const li = document.createElement('li');
      li.className = 'ad-budget-category-card ad-limit-card';
      const line = document.createElement('div');
      line.className = 'ad-limit-copy';
      const edit = el('button',limit === undefined ? 'Atur batas' : 'Ubah batas');
      edit.type = 'button';
      edit.setAttribute('aria-label',edit.textContent+' '+name);
      edit.addEventListener('click',() => {
        setLimitForm(true);
        budgetCategory.value = name;
        syncBudgetAmount();
        budgetAmount.focus();
      });
      const status = el('div',label);
      status.className = 'ad-budget-state';
      status.dataset.status = state;
      line.append(el('strong',name),status,el('small',limit === undefined ? fmt.format(spent)+' terpakai' : fmt.format(spent)+' / '+fmt.format(limit)));
      const toggle = el('button','');
      toggle.type = 'button';
      toggle.className = 'ad-activity-edit ad-activity-toggle';
      toggle.setAttribute('aria-label','Rincian '+name);
      toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      const detail = breakdown([
        ['Pengeluaran',fmt.format(spent)],
        ['Batas bulanan',limit === undefined ? 'Belum diatur' : fmt.format(limit)],
        ...(limit === undefined ? [] : [[spent > limit ? 'Lewat batas' : 'Sisa anggaran',fmt.format(Math.abs(limit-spent))]])
      ]);
      if (canEdit() && choices.includes(name)) detail.append(edit);
      connectBreakdown(toggle,detail,'limit-'+encodeURIComponent(name));
      li.append(line,toggle);
      if (limit !== undefined) {
        const track = document.createElement('div');
        track.className = 'ad-budget-track';
        track.dataset.status = state;
        track.setAttribute('aria-hidden','true');
        const bar = document.createElement('span');
        bar.style.width = Math.min(100,spent/limit*100)+'%';
        track.append(bar);
        li.append(track);
      }
      li.append(detail);
      return li;
    });
    list.replaceChildren(...(cards.length ? cards : [el('li','Tidak ada kategori yang cocok.')]));
  }
  function activityRow(row,label,incoming,edit,remove) {
    const item = el('li','');
    item.className = 'ad-activity-item';
    item.dataset.date = row.date;
    const identity = el('span','');
    const bill = linkedPlan(row.plan);
    const title = bill?.name || row.note || row.category || label;
    identity.append(el('strong',title));
    const metadata = [shortDate.format(new Date(row.date+'T00:00:00Z')),label];
    if (bill) {
      metadata.push('Tagihan '+shortDate.format(new Date(bill.due+'T00:00:00Z')));
      if (row.note && row.note !== title) metadata.push(row.note);
    } else if (row.note && row.category && row.category !== label) metadata.push(row.category);
    identity.append(el('small',metadata.join(' · ')));
    const amount = el('b',(incoming?'+':'−')+fmt.format(row.amount));
    amount.dataset.incoming = String(incoming);
    item.append(identity,amount);
    let detail;
    if (edit) {
      const button = el('button','');
      button.type = 'button';
      button.className = 'ad-activity-edit ad-activity-toggle';
      button.setAttribute('aria-label','Rincian '+title);
      button.setAttribute('aria-expanded','false');
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      item.append(button);
      detail = el('div','');
      detail.className = 'ad-activity-detail';
      detail.id = 'ad-activity-detail-'+row.id;
      detail.hidden = true;
      button.setAttribute('aria-controls',detail.id);
      const fields = el('dl','');
      const entries = [
        ['Tanggal transaksi',new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'UTC'}).format(new Date(row.date+'T00:00:00Z'))],
        ['Jenis',label],
        ['Kategori',row.category],
        ['Tagihan',bill && bill.name+' · '+shortDate.format(new Date(bill.due+'T00:00:00Z'))],
        ['Catatan',row.note]
      ];
      for (const [name,value] of entries) {
        if (!value) continue;
        const field = el('div','');
        field.append(el('dt',name),el('dd',value));
        fields.append(field);
      }
      const change = el('button','Ubah transaksi');
      change.type = 'button';
      change.addEventListener('click',edit);
      detail.append(fields,change);
      button.addEventListener('click',()=>{
        detail.hidden = !detail.hidden;
        button.setAttribute('aria-expanded',String(!detail.hidden));
      });
    }
    if (remove) {
      const button = el('button','');
      button.type = 'button';
      button.className = 'ad-activity-edit ad-activity-delete';
      button.setAttribute('aria-label','Hapus '+title);
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16m-10 4v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
      button.addEventListener('click',()=>remove(row));
      item.append(button);
    }
    if (detail) item.append(detail);
    return item;
  }
  function render() {
    const {monthly,sums,categories,cash} = monthSummary(rows,month.value);
    const list = get('rows');
    list.replaceChildren();
    for (const row of monthly) {
      list.append(activityRow(row,typeLabels[row.kind],row.kind === 'Income',
        canEdit() && !row.businessTransfer ? ()=>open(row) : null,
        canEdit() && !row.businessTransfer ? confirmTransactionDelete : null));
    }
    if (!monthly.length) list.append(el('li','Belum ada transaksi bulan ini.'));
    get('balance').textContent = fmt.format(walletReady ? walletBalances().family : cash);
    get('balance').previousElementSibling.textContent = walletReady ? 'Saldo keluarga sampai akhir bulan' : 'Sisa setelah tabungan';
    get('totals').replaceChildren(...types.map(type => {
      const cell = document.createElement('div');
      cell.append(el('dt',typeLabels[type]),el('dd',fmt.format(sums[type])));
      return cell;
    }));
    renderInsights(monthly);
    renderYearly();
    renderBudget(workspaceSpending(categories,month.value));
    renderPlans(walletReady ? walletBalances().family : cash);
    renderBusiness();
    renderWallets();
    updateWalletVisibility();
    filterHistory();
  }
  function filterHistory() {
    const query = get('history-search').value.trim().toLocaleLowerCase('id');
    const list = get(activeWorkspace === 'business' ? 'business-activity' : 'rows');
    let found = false;
    for (const item of list.children) {
      item.hidden = Boolean(query) && (!item.classList.contains('ad-activity-item') ||
        !item.textContent.toLocaleLowerCase('id').includes(query));
      if (!item.hidden) found = true;
    }
    get('history-empty').hidden = !query || found;
  }
  const businessForm = get('business-form');
  const businessField = name => businessForm.elements.namedItem(name);
  const businessLabels = {
    income:'Pemasukan usaha',expense:'Pengeluaran usaha',transfer:'Transfer ke keluarga',
    borrow:'Terima pinjaman',repay:'Bayar pinjaman',lend:'Beri pinjaman',collect:'Terima pengembalian'
  };
  let businessReturnView = 'business';
  let businessKind;
  let businessEntryId;
  let editingBusiness;
  function renderBusiness() {
    const {items,totals} = businessSummary(month.value);
    get('business-profit').textContent = fmt.format(totals.income-totals.expense);
    for (const [id,pairs] of [
      ['business-flow',[[businessLabels.income,totals.income],[businessLabels.expense,totals.expense]]],
      ['business-totals',[['Saldo hingga akhir bulan',businessCash(month.value+'-31')],['Ditransfer bulan ini',totals.transfer+walletEvents.filter(e=>e.kind==='transfer' && e.wallet==='business' && e.date.startsWith(month.value)).reduce((sum,e)=>sum+e.amount,0)]]]
    ]) {
      get(id).replaceChildren(...pairs.map(([label,value])=>{
        const item = document.createElement('div');
        item.append(el('dt',label),el('dd',fmt.format(value)));
        return item;
      }));
    }
    const history = items.map(row=>activityRow(row,businessLabels[row.kind],businessCashSign(row.kind)>0));
    if (!history.length) history.push(el('li','Belum ada transaksi usaha bulan ini.'));
    get('business-history').replaceChildren(...history);
    const activity = items.map(row=>activityRow(row,businessLabels[row.kind],businessCashSign(row.kind)>0,
      canEdit() ? ()=>openBusinessForm(row.kind,row) : null));
    if (!activity.length) activity.push(el('li','Belum ada transaksi usaha bulan ini.'));
    get('business-activity').replaceChildren(...activity);
  }
  function businessHint() {
    const hint = get('business-hint');
    hint.hidden = businessKind !== 'transfer';
    hint.textContent = 'Saldo usaha pada tanggal ini: '+fmt.format(businessCash(businessField('date').value,editingBusiness?.id))+'. Catat setelah uang benar-benar ditransfer.';
  }
  function updateBusinessPlan(selected = businessField('plan').value) {
    const select = businessField('plan');
    const category = businessField('category').value;
    const linked = linkedPlan(selected);
    const matches = monthlyPlans(businessField('date').value.slice(0,7)).filter(plan=>plan.category===category);
    if (linked?.category===category && !matches.some(plan=>plan.id===selected)) matches.push(linked);
    select.disabled = businessKind !== 'repay' || !matches.length;
    get('business-plan-label').hidden = select.disabled;
    select.replaceChildren(new Option('Tanpa jadwal',''),...matches.map(plan=>new Option(
      plan.name+' · '+shortDate.format(new Date(plan.due+'T00:00:00Z')),plan.id)));
    if (matches.some(plan=>plan.id===selected)) select.value = selected;
  }
  businessField('date').addEventListener('change',()=>updateBusinessPlan());
  businessField('category').addEventListener('change',()=>updateBusinessPlan());
  get('business-schedule').addEventListener('click',()=>{
    show('budget');
    selectBudgetTab('plans');
    openPlanForm();
  });
  function openBusinessForm(kind,row,plan) {
    get('loan-sheet').close();
    businessReturnView = ['history','budget'].includes(view) ? view : 'business';
    businessKind = kind;
    editingBusiness = row;
    businessEntryId = row?.id || crypto.randomUUID();
    businessForm.reset();
    const category = businessField('category');
    category.disabled = kind==='transfer';
    get('business-category-label').hidden = category.disabled;
    const values = new Set(businessCategories[kind] || []);
    if (row?.category || plan?.category) values.add(row?.category || plan.category);
    category.replaceChildren(new Option('Pilih kategori',''),...[...values].map(value=>new Option(value,value)));
    category.value = row?.category || plan?.category || '';
    businessField('amount').value = formatAmount(row?.amount ?? (plan ? planDetails(plan).left : ''));
    businessField('note').value = row?.note || '';
    get('business-delete').hidden = !row;
    businessField('date').value = row?.date || (today.startsWith(month.value) ? today : month.value+'-01');
    updateBusinessPlan(row?.plan || plan?.id || '');
    get('business-schedule').hidden = kind !== 'repay' || Boolean(row || plan);
    businessField('amount').setCustomValidity('');
    get('business-form-title').textContent = row ? 'Ubah '+businessLabels[kind].toLowerCase() : businessLabels[kind];
    businessHint();
    show('business-form');
    businessField('amount').focus();
  }
  get('workspaces').addEventListener('click',()=>get('workspace-sheet').showModal());
  root.querySelectorAll('[data-workspace]').forEach(button=>button.addEventListener('click',()=>{
    walletTab = button.dataset.workspace === 'business' ? 'business' : 'family';
    activeWorkspace = businessEnabled && button.dataset.workspace === 'business' ? 'business' : 'family';
    limitFilter = 'all';
    root.querySelectorAll('[data-limit-filter]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.limitFilter==='all')));
    show('summary');
    if (!get('workspaces').hidden) get('workspaces').focus();
  }));
  root.querySelectorAll('[data-business-add]').forEach(button=>button.addEventListener('click',()=>openBusinessForm(button.dataset.businessAdd)));
  get('business-loan').addEventListener('click',()=>get('loan-sheet').showModal());
  const workspaceForm = get('workspace-form');
  const workspaceBusinessToggle = workspaceForm.elements.businessEnabled;
  function updateWorkspaceBusinessFields() {
    get('workspace-business-fields').hidden = !workspaceBusinessToggle.checked;
  }
  workspaceBusinessToggle.addEventListener('change',updateWorkspaceBusinessFields);
  get('workspace-edit').addEventListener('click',()=>{
    workspaceForm.elements.family.value = workspaceNames.family;
    workspaceForm.elements.business.value = workspaceNames.business;
    workspaceBusinessToggle.checked = businessEnabled;
    updateWorkspaceBusinessFields();
    for (const key of ['income','expense','borrow','repay','lend','collect']) {
      workspaceForm.elements[key].value = (businessCategories[key] || []).join('\n');
    }
    get('workspace-error').textContent = '';
    show('workspace-settings');
    window.scrollTo(0,0);
    get('workspace-back').focus();
  });
  function closeWorkspaceSettings() {
    show('settings');
    window.scrollTo(0,0);
    get('workspace-edit').focus();
  }
  get('workspace-back').addEventListener('click',closeWorkspaceSettings);
  onSave(workspaceForm,()=>{
    save('workspaces',{
      ...Object.fromEntries(new FormData(workspaceForm)),businessEnabled:workspaceBusinessToggle.checked
    },()=>{
      closeWorkspaceSettings();
      get('status').textContent = 'Pengaturan disimpan.';
    });
  });
  get('business-cancel').addEventListener('click',()=>show(businessReturnView));
  businessField('date').addEventListener('change',()=>{
    businessField('amount').setCustomValidity('');
    businessHint();
  });
  const percent = new Intl.NumberFormat('id-ID',{style:'percent',maximumFractionDigits:1});
  root.querySelectorAll('[data-rank]').forEach(button=>button.addEventListener('click',()=>{
    root.querySelectorAll('[data-rank]').forEach(tab=>tab.setAttribute('aria-pressed',String(tab===button)));
    get('expense-change').hidden = get('categories').hidden = button.dataset.rank !== 'expense';
    get('income-change').hidden = get('income-categories').hidden = button.dataset.rank !== 'income';
  }));
  let fullCashFlow = false;
  get('year-expand').addEventListener('click',()=>{
    fullCashFlow = !fullCashFlow;
    renderYearly();
  });
  function renderYearly() {
    const {periods,months,last,income,expense} = annualSummary(fullCashFlow);
    const range = (first,end)=>first.label+' '+first.key.slice(0,4)+' – '+end.label+' '+end.key.slice(0,4);
    get('year-period').textContent = range(periods[0],periods[11]);
    get('year-window').textContent = fullCashFlow ? '12 bulan' : range(months[0],months[last]);
    get('year-expand').textContent = fullCashFlow ? '3 bulan terakhir' : 'Setahun penuh';
    get('year-expand').setAttribute('aria-expanded',String(fullCashFlow));
    get('year-totals').replaceChildren(...[
      ['Pemasukan',income],['Pengeluaran',expense],['Selisih',income-expense]
    ].map(([label,amount])=>{
      const cell = el('div','');
      cell.append(el('dt',label),el('dd',fmt.format(amount)));
      return cell;
    }));
    const ratio = (numerator,denominator)=>denominator ? percent.format(numerator/denominator) : '—';
    get('year-totals').children[1].append(el('small',ratio(expense,income)+' dari pemasukan'));
    get('year-totals').children[2].append(el('small',ratio(income-expense,income)+' dari pemasukan'));
    const plot = root.querySelector('#ad-trend');
    const control = root.querySelector('#ad-trend-control');
    const detail = get('year-chart-detail');
    const max = Math.max(1,...months.flatMap(row=>[row.income,row.expense]));
    control.setAttribute("aria-valuemax",String(months.length));
    const point = (i,amount)=>[12+i*(316/last),107-amount/max*84];
    const graphic = (tag,attributes)=>{
      const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      return node;
    };
    plot.replaceChildren(...[23,44,65,86,107].map(y=>graphic('line',{x1:12,y1:y,x2:328,y2:y,stroke:'#eee3ea'})));
    for (const [key,color,dash] of [['income','#344c70',''],['expense','#ac2337','5 4']]) {
      plot.append(graphic('polyline',{points:months.map((row,i)=>point(i,row[key]).join(',')).join(' '),fill:'none',stroke:color,'stroke-width':2.7,'stroke-dasharray':dash,'stroke-linejoin':'round'}));
    }
    const marker = graphic('line',{y1:15,y2:110,stroke:'#a9909e','stroke-dasharray':'2 3'});
    const points = ['#344c70','#ac2337'].map(fill=>graphic('circle',{r:4.5,fill,stroke:'#fff','stroke-width':1.5}));
    plot.append(marker,...points);
    for (const index of (fullCashFlow ? [0,2,4,6,8,11] : [0,1,2])) {
      const [x] = point(index,0);
      const label = graphic('text',{x,y:128,'text-anchor':index===0?'start':index===last?'end':'middle',fill:'#665c66','font-size':11});
      label.textContent = months[index].label;
      plot.append(label);
    }
    let active = -1;
    function select(index) {
      if (index === active) return;
      active = index;
      const row = months[index];
      const [x,iy] = point(index,row.income);
      marker.setAttribute('x1',x);
      marker.setAttribute('x2',x);
      for (const [dot,y] of [[points[0],iy],[points[1],point(index,row.expense)[1]]]) {
        dot.setAttribute('cx',x);
        dot.setAttribute('cy',y);
      }
      const readout = row.label+' · Pemasukan '+fmt.format(row.income)+' · Pengeluaran '+fmt.format(row.expense)+' · '+ratio(row.expense,row.income)+' pemasukan terpakai';
      control.setAttribute('aria-valuenow',String(index+1));
      control.setAttribute('aria-valuetext',readout);
      detail.textContent = readout;
    }
    function selectAt(event) {
      const rect = plot.getBoundingClientRect();
      const x = (event.clientX-rect.left)*340/rect.width;
      select(Math.max(0,Math.min(last,Math.round((x-12)*last/316))));
    }
    control.onpointerdown = event=>{
      if (!event.isPrimary || event.button !== 0) return;
      control.setPointerCapture(event.pointerId);
      selectAt(event);
    };
    control.onpointermove = event=>{
      if (control.hasPointerCapture(event.pointerId)) selectAt(event);
    };
    control.onkeydown = event=>{
      const step = {ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[event.key];
      if (step === undefined && !['Home','End'].includes(event.key)) return;
      event.preventDefault();
      select(event.key==='Home'?0:event.key==='End'?last:Math.max(0,Math.min(last,active+step)));
    };
    select(last);
  }
  function renderInsights(currentRows) {
    for (const [kind,listId,changeId] of [['Expense','categories','expense-change'],['Income','income-categories','income-change']]) {
      const {total,change,ranked,previous} = insights(currentRows,kind,month.value);
      get(changeId).textContent = change;
      const list = get(listId);
      list.replaceChildren(...ranked.map(({category,items,amount})=>{
        const row=el('li','');
        const button=el('button','');
        button.type='button';
        button.className='ad-insight-row';
        const name=el('span',category || 'Tanpa kategori');
        const limit=kind === 'Expense' ? budgets.get(month.value)?.get(category) : undefined;
        if (limit !== undefined) {
          const [state,label]=budgetState(amount,limit);
          const status=el('small',label);
          status.className='ad-budget-state';
          status.dataset.status=state;
          name.append(status);
        }
        const share=total ? percent.format(amount/total) : '0%';
        const readout=el('span',fmt.format(amount));
        readout.append(el('small',share+' dari total'));
        button.append(name,readout);
        button.addEventListener('click',()=>{
          get('insight-title').textContent=category || 'Tanpa kategori';
          const prior=categoryTotal(previous,category);
          get('insight-summary').textContent=fmt.format(amount)+' · '+share+' dari total · '+changeFromPrevious(amount,prior);
          get('insight-details').replaceChildren(...items.map(item=>{
            const entry=el('li','');
            const identity=el('span',item.note || 'Transaksi');
            identity.append(el('small',shortDate.format(new Date(item.date+'T00:00:00Z'))));
            entry.append(identity,el('strong',fmt.format(item.amount)));
            return entry;
          }));
          get('insight-sheet').showModal();
        });
        row.append(button);
        return row;
      }));
      if (!ranked.length) list.append(el('li',kind==='Expense'?'Belum ada pengeluaran bulan ini.':'Belum ada pemasukan bulan ini.'));
    }
  }
  function linkedPlan(selected = '') {
    if (!selected) return;
    const series = plans.find(plan => selected === plan.id || selected.startsWith(plan.id+'@'));
    return series && occurrences(series,selected === series.id ? series.due.slice(0,7) : selected.split('@')[1].slice(0,7)).find(plan => plan.id === selected);
  }
  function updateLinkedPlan(selected = '') {
    const expense = field('kind').value === 'Expense';
    const period = field('date').value.slice(0,7);
    const linked = linkedPlan(selected);
    const matches = monthlyPlans(period).filter(plan => plan.category === field('category').value);
    if (linked?.category === field('category').value && !matches.some(plan => plan.id === linked.id)) matches.push(linked);
    field('plan').disabled = !expense || !matches.length;
    field('plan').replaceChildren(new Option('Tanpa tagihan',''),...matches.map(plan => new Option(plan.name+' · '+shortDate.format(new Date(plan.due+'T00:00:00Z')),plan.id)));
    field('plan').value = matches.some(plan => plan.id === selected) ? selected : '';
    get('expense-selected').textContent = expense && field('category').value ?
      (matches.find(plan=>plan.id === field('plan').value)?.name || field('category').value) : '';
  }
  function updateOptions(selected) {
    const kind = field('kind').value;
    const expense = kind === 'Expense';
    get('category-picker').hidden = expense;
    get('expense-picker').hidden = !expense;
    get('label').textContent = kind === 'Income' ? 'Sumber dana' : 'Kategori';
    const names = selected && !options[kind].includes(selected) ? [...options[kind],selected] : options[kind];
    get('category-cards').replaceChildren(...(expense ? [] : names).map(name => {
      const card = document.createElement('label');
      card.className = 'ad-category-card';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'categoryChoice';
      radio.value = name;
      radio.checked = name === selected;
      radio.required = true;
      card.append(radio,el('span',name));
      return card;
    }));
    const hint = get('category-hint');
    hint.hidden = names.length > 0;
    hint.textContent = 'Belum ada pilihan. Tambahkan lewat Pengaturan.';
    field('category').value = selected ?? '';
    root.querySelectorAll('[data-kind]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.kind === kind)));
  }
  function renderExpenseSearch() {
    const period = field('date').value.slice(0,7);
    const query = get('expense-search').value.trim().toLocaleLowerCase('id');
    const choices = expenseChoices(period,query);
    get('expense-results').replaceChildren(...choices.map(choice=>{
      const item=el('li','');
      const button=el('button','');
      button.type='button';
      const text=el('span',choice.title);
      text.append(el('small',choice.detail));
      button.append(text);
      if (choice.suggestion) button.append(el('strong',fmt.format(choice.suggestion)));
      button.addEventListener('click',()=>{
        const same = field('category').value === choice.category && field('plan').value === choice.plan;
        field('category').value = choice.category;
        updateLinkedPlan(choice.plan);
        if (!same && choice.suggestion) field('amount').value = formatAmount(choice.suggestion);
        get('expense-sheet').close();
        field('amount').focus();
      });
      item.append(button);
      return item;
    }));
    if (!choices.length) get('expense-results').append(el('li','Pengeluaran tidak ditemukan.'));
  }
  function fitExpenseSearch() {
    const viewport = window.visualViewport;
    const sheet = get('expense-sheet');
    if (!viewport || !sheet.open) return;
    const bottom = document.documentElement.clientHeight-viewport.height-viewport.offsetTop;
    sheet.style.setProperty('--expense-keyboard-inset',Math.max(0,bottom)+'px');
    sheet.style.setProperty('--expense-viewport-height',viewport.height+'px');
  }
  window.visualViewport?.addEventListener('resize',fitExpenseSearch);
  window.visualViewport?.addEventListener('scroll',fitExpenseSearch);
  get('expense-open').addEventListener('click',()=>{
    get('expense-search').value='';
    renderExpenseSearch();
    get('expense-sheet').showModal();
    fitExpenseSearch();
  });
  get('expense-search').addEventListener('input',renderExpenseSearch);
  function open(row,plan) {
    if (!canEdit()) return;
    returnView = view;
    editing = row ?? null;
    form.reset();
    get('form-title').textContent = row ? 'Ubah transaksi' : 'Tambah transaksi';
    field('kind').value = row?.kind ?? 'Expense';
    field('date').value = row?.date ?? (plan || today.startsWith(month.value) ? today : month.value+'-01');
    field('amount').value = formatAmount(row?.amount ?? (plan ? planDetails(plan).left : ''));
    field('note').value = row?.note ?? '';
    updateOptions(row?.category ?? plan?.category);
    updateLinkedPlan(row?.plan ?? plan?.id);
    show('form');
    field('amount').focus();
  }
  function closePlanForm() {
    editingPlan = null;
    planForm.hidden = true;
    get('plan-add').hidden = !canEdit();
  }
  function openPlanForm(plan) {
    if (!canEdit()) return;
    editingPlan = plan ?? null;
    const category = get('plan-category');
    const placeholder = new Option('Pilih kategori','');
    placeholder.disabled = true;
    const choices = activeWorkspace === 'business' ? businessCategories.repay || [] : options.Expense;
    const names = plan && !choices.includes(plan.category) ? [...choices,plan.category] : choices;
    category.replaceChildren(placeholder,...names.map(name => new Option(name,name)));
    category.value = plan?.category ?? '';
    // A plan with payments keeps its category so past transactions stay linked correctly.
    category.disabled = Boolean(plan && (activeWorkspace === 'business' ? businessRows : rows).some(row => row.plan === plan.id || row.plan?.startsWith(plan.id+'@')));
    get('plan-name').value = plan?.name ?? '';
    get('plan-amount').value = formatAmount(plan?.amount);
    get('plan-amount').setCustomValidity('');
    get('plan-date').value = plan?.due ?? (today.startsWith(month.value) ? today : month.value+'-01');
    get('plan-repeat').value = plan ? planRepeat(plan) : activeWorkspace === 'business' ? 'monthly' : 'once';
    get('plan-end').value = plan?.end || '';
    updateRepeatNote();
    planForm.hidden = false;
    get('plan-add').hidden = true;
    get('plan-name').focus();
  }
  function updateRepeatNote() {
    const note = get('repeat-note');
    const repeat = get('plan-repeat').value;
    note.hidden = repeat === 'once';
    get('plan-end-label').hidden = note.hidden;
    get('plan-end').disabled = note.hidden;
    get('plan-end').min = get('plan-date').value;
    note.textContent = 'Jadwal tampil di Beranda hingga tanggal selesai. Kosongkan tanggal selesai untuk terus mengulang.';
  }
  get('plan-repeat').addEventListener('change',updateRepeatNote);
  get('plan-date').addEventListener('change',updateRepeatNote);
  get('plan-search').addEventListener('input',()=>render());
  get('overview-plans').addEventListener('click',()=>{
    allOverviewBills = !allOverviewBills;
    render();
  });
  function positionPlanFind() {
    const available = view === 'budget' && currentBudgetTab === 'plans';
    const searchOpen = !get('plan-search').hidden;
    const headerBottom = root.querySelector('.ad-header').getBoundingClientRect().bottom;
    const headingBottom = get('plans-heading').getBoundingClientRect().bottom;
    const inHeader = searchOpen || headingBottom <= headerBottom;
    get('plan-find').hidden = !available || !inHeader;
    get('plan-find-inline').hidden = !available || inHeader;
  }
  get('plan-find-inline').append(get('plan-find').firstElementChild.cloneNode(true));
  get('history-find').append(get('plan-find').firstElementChild.cloneNode(true));
  get('history-find').addEventListener('click',()=>{
    const button = get('history-find');
    const search = get('history-search');
    search.hidden = !search.hidden;
    button.setAttribute('aria-expanded',String(!search.hidden));
    if (!search.hidden) search.focus();
    else {
      search.value = '';
      filterHistory();
      button.focus();
    }
  });
  get('history-search').addEventListener('input',filterHistory);
  window.addEventListener('scroll',positionPlanFind,{passive:true});
  window.addEventListener('resize',positionPlanFind);
  for (const id of ['plan-find','plan-find-inline']) get(id).addEventListener('click',()=>{
    const search = get('plan-search');
    search.hidden = !search.hidden;
    for (const button of ['plan-find','plan-find-inline']) get(button).setAttribute('aria-expanded',String(!search.hidden));
    positionPlanFind();
    if (!search.hidden) search.focus();
    else {
      search.value = '';
      render();
      get(get('plan-find').hidden ? 'plan-find-inline' : 'plan-find').focus({preventScroll:true});
    }
  });
  month.addEventListener('change',()=>{allOverviewBills = false;},true);
  get('plan-add').addEventListener('click',() => openPlanForm());
  get('plan-cancel').addEventListener('click',closePlanForm);
  get('plan-amount').addEventListener('input',() => get('plan-amount').setCustomValidity(''));
  root.querySelectorAll('[data-budget-tab]').forEach(button => button.addEventListener('click',() => {
    if (currentBudgetTab !== button.dataset.budgetTab) closePlanForm();
    selectBudgetTab(button.dataset.budgetTab);
  }));
  function resetOptionForm() {
    editingOption = null;
    optionForm.reset();
    get('option').setCustomValidity('');
    get('option-label').textContent = 'Nama';
    get('option-save').textContent = 'Tambah';
    get('option-cancel').hidden = true;
    get('option-delete').hidden = true;
  }
  function renderOptions() {
    const details = Boolean(group);
    const settings = view === 'settings';
    root.classList.toggle('ad-settings-home', settings && !details);
    get('setting-menu').hidden = !settings || details;
    get('shortcuts').hidden = !settings || details;
    get('setting-detail').hidden = !settings || !details;
    if (!settings || !group) return;
    get('option-list').replaceChildren(...options[group].map(name => {
      const item = document.createElement('li');
      const button = el('button','Ubah');
      button.type = 'button';
      button.setAttribute('aria-label','Ubah '+name);
      button.addEventListener('click',() => {
        resetOptionForm();
        editingOption = name;
        get('option').value = name;
        get('option-label').textContent = 'Nama';
        get('option-save').textContent = 'Simpan';
        get('option-cancel').hidden = false;
        get('option-delete').hidden = false;
        get('option').focus();
      });
      item.append(el('span',name),button);
      return item;
    }));
  }
  nav.forEach(button => button.addEventListener('click',() => {
    if (button.dataset.view === 'settings') {
      group = null;
      resetOptionForm();
      renderOptions();
    }
    show(button.dataset.view);
  }));
  function describeRole() {
    get('role-description').textContent = roles[userRole.value].description;
  }
  function renderUsers() {
    get('users').replaceChildren(...users.map(user => {
      const li = document.createElement('li');
      const identity = el('span',user.name || user.email);
      if (user.name) identity.append(el('small',user.email));
      identity.append(el('small',roles[user.role].label));
      li.append(identity);
      if (user.role !== 'owner') {
        const actions = document.createElement('div');
        actions.className = 'ad-user-actions';
        const edit = el('button','Ubah akses');
        edit.type = 'button';
        edit.setAttribute('aria-label','Ubah akses '+(user.name || user.email));
        edit.addEventListener('click',() => openUserForm(user));
        actions.append(edit);
        li.append(actions);
      }
      return li;
    }));
  }
  function openUserForm(user) {
    editingUser = user ?? null;
    userForm.reset();
    userEmail.setCustomValidity('');
    userEmail.value = user?.email ?? '';
    userEmail.readOnly = Boolean(user);
    userRole.value = user?.role ?? 'editor';
    get('user-title').textContent = user ? 'Ubah akses' : 'Tambah pengguna';
    describeRole();
    userForm.hidden = false;
    get('user-add').hidden = true;
    (user ? userRole : userEmail).focus();
  }
  function closeUserForm() {
    editingUser = null;
    userForm.hidden = true;
    get('user-add').hidden = false;
  }
  get('access-open').addEventListener('click',() => {
    closeUserForm();
    renderUsers();
    show('access');
    get('access-back').focus();
  });
  get('access-back').addEventListener('click',() => {
    show('settings');
    get('access-open').focus();
  });
  get('user-add').addEventListener('click',() => openUserForm());
  get('user-cancel').addEventListener('click',() => {
    closeUserForm();
    get('user-add').focus();
  });
  userEmail.addEventListener('input',() => userEmail.setCustomValidity(''));
  userRole.addEventListener('change',describeRole);
  root.querySelectorAll('[data-kind]').forEach(button => button.addEventListener('click',() => {
    if (field('kind').value === button.dataset.kind) return;
    field('kind').value = button.dataset.kind;
    updateOptions();
    updateLinkedPlan();
  }));
  get('category-cards').addEventListener('change',event => {
    field('category').value = event.target.value;
    updateLinkedPlan();
  });
  field('date').addEventListener('change',() => updateLinkedPlan(field('plan').value));
  root.querySelectorAll('[data-group]').forEach(button => button.addEventListener('click',() => {
    group = button.dataset.group;
    get('status').textContent = '';
    resetOptionForm();
    show('settings');
    get('setting-back').focus();
  }));
  get('setting-back').addEventListener('click',() => {
    const last = group;
    group = null;
    show('settings');
    root.querySelector('[data-group="'+last+'"]').focus();
  });
  get('option-cancel').addEventListener('click',() => {
    resetOptionForm();
    get('option').focus();
  });
  get('option').addEventListener('input',() => get('option').setCustomValidity(''));
  function onSave(target, action) {
    target.querySelector('button[type="submit"]').addEventListener('click',event => {
      event.preventDefault();
      if (target.reportValidity()) action();
    });
    target.addEventListener('keydown',event => {
      if (event.key !== 'Enter' || event.target.tagName !== 'INPUT' || event.isComposing) return;
      event.preventDefault();
      if (target.reportValidity()) action();
    });
    target.addEventListener('submit',event => event.preventDefault());
  }
  for (const input of [field('amount'),get('plan-amount'),budgetAmount,businessField('amount')]) {
    input.addEventListener('input',() => {
      input.setCustomValidity('');
      const digitsBeforeCaret = input.value.slice(0,input.selectionStart).replace(/\D/g,'').length;
      input.value = formatAmount(input.value);
      let caret = 0;
      let digits = 0;
      while (caret < input.value.length && digits < digitsBeforeCaret) {
        if (input.value[caret] !== '.') digits++;
        caret++;
      }
      input.setSelectionRange(caret,caret);
    });
  }
  function applyState(state, period) {
    if (state.refreshRequired) return;
    const {current,history} = syncState(state);
    if (!walletReady) walletTab = 'all';
    const profileName = state.profileName || state.email || '';
    get('profile-email').textContent = profileName;
    get('profile-initial').textContent = Array.from(profileName)[0]?.toUpperCase() || '';
    get('profile-avatar').textContent = get('profile-initial').textContent;
    get('profile-role').textContent = roles[role].label;
    get('settings-profile').hidden = !state.email;
    get('settings-email').textContent = profileName;
    get('settings-initial').textContent = get('profile-initial').textContent;
    get('settings-role').textContent = roles[role].label;
    get('profile').hidden = !state.email;
    root.querySelector('[data-workspace="summary"] strong').textContent = workspaceNames.family;
    const businessOption = root.querySelector('[data-workspace="business"]');
    businessOption.querySelector('strong').textContent = workspaceNames.business;
    businessOption.hidden = !businessEnabled;
    month.replaceChildren();
    history.forEach(selectMonth);
    month.value = history.includes(period) ? period : current;
    render();
  }
  const cloudConfig = document.getElementById('ad-google-config');
  const googleConfig = cloudConfig ? JSON.parse(cloudConfig.textContent) : null;

  function showLastSignIn(timestamp) {
    if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > Date.now()) return;
    const card = get('last-sign-in');
    const time = card.querySelector('time');
    const date = new Date(timestamp);
    time.dateTime = date.toISOString();
    time.textContent = new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short'}).format(date);
    card.title = time.textContent;
    card.hidden = false;
  }

  function setGoogleLoading(label = '') {
    get('google-login').hidden = !label;
    get('google-button').hidden = Boolean(label);
    get('google-login').setAttribute('aria-busy',String(Boolean(label)));
    get('google-label').textContent = label;
  }
  function startGoogleLogin() {
    const message = get('locked-message');
    const logo = root.querySelector('.ad-brand-icon').cloneNode();
    logo.className = 'ad-login-logo';
    logo.alt = '';
    root.querySelector('.ad-login-brand').prepend(logo);
    get('login-intro').hidden = false;
    get('locked-title').hidden = true;
    root.querySelector('.ad-login-legal').hidden = false;
    role = 'disabled';
    show('locked');
    if (!googleConfig.clientId) {
      message.textContent = 'Login Google belum dikonfigurasi untuk alamat ini.';
      return;
    }
    message.textContent = 'Gunakan akun Google yang sudah diberi akses.';
    try {
      showLastSignIn(Number(localStorage.getItem(lastSignInKey)));
    } catch {
      // Login still works when the browser blocks local storage.
    }
    const button = get('google-button');
    const modes = get('auth-modes');
    let renderedWidth;
    let renderedMode;
    function renderGoogle() {
      const width = modes.clientWidth;
      const mode = modes.querySelector('[aria-pressed="true"]').dataset.authMode;
      if (!width || (width === renderedWidth && mode === renderedMode)) return;
      button.replaceChildren();
      google.accounts.id.renderButton(button,{
        type:'standard',theme:'outline',size:'large',shape:'pill',text:mode,
        width,locale:'id'
      });
      renderedWidth = width;
      renderedMode = mode;
    }
    const library = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    function setupGoogle() {
      google.accounts.id.initialize({
        client_id:googleConfig.clientId,
        use_fedcm_for_button:true,
        button_auto_select:true,
        callback: response=>{
          if (!response.credential) return;
          get('onboarding').hidden = true;
          rememberGoogleSession(response);
          setGoogleLoading('Memuat AturDuit…');
          message.textContent = 'Memeriksa izin akses akun.';
          load('',undefined,true);
        }
      });
      modes.hidden = false;
      modes.querySelectorAll('[data-auth-mode]').forEach(control=>control.addEventListener('click',()=>{
        if (busy) return;
        modes.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===control)));
        renderGoogle();
      }));
      new ResizeObserver(renderGoogle).observe(modes);
      renderGoogle();
    }
    if (window.google?.accounts?.id) setupGoogle();
    else {
      library?.addEventListener('load',setupGoogle,{once:true});
      library?.addEventListener('error',()=>{message.textContent='Login Google gagal dimuat. Muat ulang halaman.';},{once:true});
    }
    setGoogleLoading();
    restoreGoogleSession();
    if (googleToken) {
      setGoogleLoading('Memuat AturDuit…');
      message.textContent = 'Memeriksa sesi Google.';
      load('');
    }
  }
  function remote(method, args, onSuccess, button, dialogError) {
    if (busy) return;
    if (googleConfig?.readOnly && method !== 'loadAturDuit') {
      (dialogError || get('status')).textContent = 'Versi pratinjau hanya bisa dilihat.';
      return;
    }
    busy = true;
    root.querySelector('.ad-save-error')?.remove();
    root.inert = true;
    const deleteControls = dialogError ? [...button.closest('dialog').querySelectorAll('button')] : [];
    for (const control of deleteControls) control.disabled = true;
    if (dialogError) dialogError.textContent = '';
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy','true');
    }
    get('status').textContent = method === 'loadAturDuit' && view !== 'locked' ? 'Memuat…' : '';
    function finish() {
      busy = false;
      root.inert = false;
      for (const control of deleteControls) control.disabled = false;
      if (googleConfig && method === 'loadAturDuit') setGoogleLoading();
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
    rpc(method, args).then(state => {
      finish();
      onSuccess(state);
      if (state.refreshRequired) {
        get('status').textContent = 'Perubahan tersimpan. Tekan Muat ulang untuk melihat data terbaru.';
      }
    }, error => {
      finish();
      if (method === 'loadAturDuit' || (googleConfig && !googleToken)) {
        if (dialogError) button.closest('dialog').close();
        role = 'disabled';
        show('locked');
        const newAccount = Boolean(googleConfig && method === 'loadAturDuit' &&
          error.message === 'Akun ini belum diberi akses ke AturDuit.');
        get('onboarding').hidden = !newAccount;
        get('locked-message').textContent = newAccount
          ? 'Akun Google ini belum terhubung ke dashboard utama. Kalau ini akun baru, buat ruang keluarga dan pilih siapa yang boleh mengaksesnya.'
          : error.message || 'Data gagal dimuat.';
      } else {
        if (!dialogError && button?.matches('form button[type="submit"]')) {
          const notice = el('div','');
          notice.className = 'ad-save-error';
          const message = el('p',error.rejected
            ? error.message || 'Data gagal disimpan.'
            : 'Hasil penyimpanan belum bisa dikonfirmasi. Periksa data terbaru sebelum mencoba lagi agar tidak tercatat dua kali.');
          message.setAttribute('role','alert');
          notice.append(message);
          if (error.rejected) {
            const retry = el('button','Coba lagi');
            retry.type = 'button';
            retry.addEventListener('click',()=>button.click());
            notice.append(retry);
          }
          button.before(notice);
          (notice.querySelector('button') || button).focus();
          return;
        }
        const errorTarget = dialogError || (view === 'workspace-settings' ? get('workspace-error') : get('status'));
        errorTarget.textContent = error.message || 'Data gagal disimpan.';
        button?.focus();
      }
    });
  }
  function save(action,payload,callback,period = month.value) {
    const target = {transaction:form,plan:planForm,budget:budgetForm,option:optionForm,user:userForm,business:get('business-form'),workspaces:workspaceForm}[action];
    remote('saveAturDuit',[action,payload],state => {
      applyState(state,period);
      callback();
    },action === 'deleteOption' ? get('option-delete') : target.querySelector('button[type="submit"]'));
  }
  onSave(userForm,() => {
    if (activeRole() !== 'owner') return;
    const email = userEmail.value.trim().toLowerCase();
    if (duplicateEmail(email)) {
      userEmail.setCustomValidity('Email ini sudah terdaftar.');
      userEmail.reportValidity();
      return;
    }
    save('user',{email,role:userRole.value,edit:Boolean(editingUser)},() => {
      closeUserForm();
      renderUsers();
      get('status').textContent = 'Akses disimpan.';
      get('user-add').focus();
    });
  });
  onSave(planForm,() => {
    if (!canEdit()) return;
    const amountField = get('plan-amount');
    const amount = readAmount(amountField.value);
    if (!validAmount(amount)) {
      amountField.setCustomValidity('Isi nominal lebih dari Rp0.');
      amountField.reportValidity();
      return;
    }
    const due = get('plan-date').value;
    const repeat = get('plan-repeat').value;
    const end = get('plan-end').value;
    const details = {name:get('plan-name').value.trim(),category:get('plan-category').value,due,amount,repeat,end};
    if (!details.name) {
      get('plan-name').focus();
      return;
    }
    const {payload,period} = planCommand(details,month.value);
    save('plan',payload,() => {
      closePlanForm();
      get('status').textContent = 'Jadwal disimpan.';
    },period);
  });
  get('option-delete').addEventListener('click',()=>{
    if (!editingOption || !confirm('Hapus “'+editingOption+'” dari daftar pilihan? Catatan yang sudah ada tetap tersimpan.')) return;
    save('deleteOption',{group,name:editingOption},()=>{
      resetOptionForm();
      renderOptions();
      get('status').textContent='Pilihan dihapus dari daftar.';
    });
  });
  onSave(optionForm,() => {
    const input = get('option');
    const name = input.value.trim();
    if (!validOption(name)) {
      input.setCustomValidity(name ? 'Nama ini sudah dipakai.' : 'Isi nama dulu.');
      input.reportValidity();
      return;
    }
    save('option',{group,oldName:editingOption,name},() => {
      resetOptionForm();
      renderOptions();
      get('status').textContent = 'Pilihan disimpan.';
      input.focus();
    });
  });
  budgetCategory.addEventListener('change',syncBudgetAmount);
  onSave(budgetForm,() => {
    const limit = readAmount(budgetAmount.value);
    if (!validAmount(limit)) {
      budgetAmount.setCustomValidity('Isi batas lebih dari Rp0.');
      budgetAmount.reportValidity();
      return;
    }
    save('budget',{workspace:activeWorkspace,month:month.value,category:budgetCategory.value,limit},() => {
      setLimitForm(false);
      get('limit-add').focus({preventScroll:true});
      get('status').textContent = 'Batas disimpan.';
    });
  });
  month.addEventListener('change',() => {
    closePlanForm();
    render();
  });
  root.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click',() => open()));
  get('cancel').addEventListener('click',() => {
    show(returnView);
    nav.find(button => button.dataset.view === returnView)?.focus();
  });
  function selectMonth(period) {
    if (![...month.options].some(option => option.value === period)) {
      const label = new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(period+'-01T00:00:00Z'));
      month.add(new Option(label,period));
    }
    month.value = period;
  }
  onSave(form,() => {
    const data = Object.fromEntries(new FormData(form));
    if (!data.category) {
      if (data.kind === 'Expense') {
        get('expense-selected').textContent = 'Pilih pengeluaran dulu.';
        get('expense-open').focus();
        return;
      }
      get('category-hint').hidden = false;
      get('category-hint').textContent = 'Pilih kategori atau sumber dana dulu.';
      return;
    }
    const entry = transactionCommand(data);
    if (!entry) {
      field('amount').setCustomValidity('Isi nominal lebih dari Rp0.');
      field('amount').reportValidity();
      return;
    }
    const fromBills = returnView === 'budget' && Boolean(entry.plan);
    save('transaction',entry,() => {
      show(fromBills ? 'budget' : 'history');
      get('status').textContent = 'Transaksi disimpan.';
    },fromBills ? month.value : entry.date.slice(0,7));
  });
  onSave(businessForm,()=>{
    const data = Object.fromEntries(new FormData(businessForm));
    const payload = businessCommand(data,businessKind,businessEntryId,editingBusiness);
    if (!payload) {
      const field = businessField('amount');
      field.setCustomValidity(businessKind==='transfer'?'Isi nominal sesuai saldo usaha pada tanggal itu.':'Isi nominal lebih dari Rp0.');
      field.reportValidity();
      return;
    }
    save('business',payload,()=>{
      show(businessReturnView);
      get('status').textContent = businessKind==='transfer' ? 'Transfer tercatat di usaha dan pemasukan keluarga.' : 'Transaksi usaha disimpan.';
    },businessReturnView === 'budget' ? month.value : data.date.slice(0,7));
  });
  const deleteTransactionSheet = get('transaction-delete-sheet');
  let transactionToDelete;
  function confirmTransactionDelete(row) {
    if (!canEdit() || row.businessTransfer) return;
    transactionToDelete = row;
    get('transaction-delete-copy').textContent = (row.note || row.category || typeLabels[row.kind])+' · '+fmt.format(row.amount);
    get('transaction-delete-error').textContent = '';
    deleteTransactionSheet.showModal();
  }
  get('transaction-delete-cancel').addEventListener('click',()=>deleteTransactionSheet.close());
  get('transaction-delete-confirm').addEventListener('click',()=>{
    if (!canEdit() || !transactionToDelete || busy) return;
    const {id,rev} = transactionToDelete;
    remote('saveAturDuit',['deleteTransaction',{id,rev}],state=>{
      deleteTransactionSheet.close();
      applyState(state,month.value);
      show('history');
      get('status').textContent = 'Transaksi dihapus.';
    },get('transaction-delete-confirm'),get('transaction-delete-error'));
  });
  const deleteBusinessSheet = get('business-delete-sheet');
  get('business-delete').addEventListener('click',()=>{
    if (!editingBusiness) return;
    get('business-delete-copy').textContent = businessKind === 'transfer'
      ? 'Pemasukan keluarga yang terhubung juga akan dihapus.'
      : 'Transaksi akan dihapus dari riwayat usaha.';
    get('business-delete-error').textContent = '';
    deleteBusinessSheet.showModal();
  });
  get('business-delete-cancel').addEventListener('click',()=>deleteBusinessSheet.close());
  get('business-delete-confirm').addEventListener('click',()=>{
    if (!editingBusiness || busy) return;
    const {id,rev} = editingBusiness;
    remote('saveAturDuit',['deleteBusiness',{id,rev}],state=>{
      deleteBusinessSheet.close();
      applyState(state,month.value);
      show(businessReturnView);
      get('status').textContent = 'Transaksi dihapus.';
    },get('business-delete-confirm'),get('business-delete-error'));
  });
  function load(period,button,newSignIn = false) {
    const next = ['history','budget'].includes(view) ? view : 'summary';
    remote('loadAturDuit',[],state => {
      applyState(state,period);
      if (newSignIn && activeRole() !== 'disabled') {
        const timestamp = Date.now();
        showLastSignIn(timestamp);
        try {
          localStorage.setItem(lastSignInKey,String(timestamp));
        } catch {
          // The time remains available until the page closes.
        }
      }
      show(next);
      if (googleConfig?.readOnly) get('status').textContent = 'Pratinjau · Hanya lihat';
    },button);
  }
  function backAction() {
    if (view === 'form') return get('cancel');
    if (view === 'business-form') return get('business-cancel');
    if (view === 'workspace-settings') return get('workspace-back');
    if (view === 'about') return get('about-back');
    if (view === 'donation' || view === 'donation-payment') return get('donation-back');
    if (view === 'access') return get(userForm.hidden ? 'access-back' : 'user-cancel');
    if (view === 'settings' && group) return get(get('option-cancel').hidden ? 'setting-back' : 'option-cancel');
    if (view === 'budget' && !planForm.hidden) return get('plan-cancel');
    return null;
  }
  get('transaction-back').addEventListener('click',()=>backAction()?.click());
  let swipeStart = null;
  root.addEventListener('touchstart',event => {
    swipeStart = null;
    const action = backAction();
    if (busy || !action || event.touches.length !== 1 ||
        event.target.closest('input, select, textarea, [contenteditable], dialog')) return;
    const touch = event.touches[0];
    const edge = touch.clientX - root.getBoundingClientRect().left;
    if (edge < 0 || edge > 44) return;
    swipeStart = {id:touch.identifier,x:touch.clientX,y:touch.clientY,action};
  },{passive:true});
  root.addEventListener('touchmove',event => {
    if (!swipeStart) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || Math.abs(touch.clientY - swipeStart.y) > 28) swipeStart = null;
  },{passive:true});
  root.addEventListener('touchcancel',() => {swipeStart = null;},{passive:true});
  root.addEventListener('touchend',event => {
    const start = swipeStart;
    swipeStart = null;
    if (!start || busy || start.action !== backAction()) return;
    const touch = Array.from(event.changedTouches).find(point => point.identifier === start.id);
    if (touch && touch.clientX - start.x >= 72 && Math.abs(touch.clientY - start.y) <= 28) start.action.click();
  },{passive:true});
  get('refresh').addEventListener('click',() => load(month.value,get('refresh')));
  get('about-open').addEventListener('click',() => {
    show('about');
    get('about-back').focus();
  });
  get('about-back').addEventListener('click',() => {
    show('settings');
    get('about-open').focus();
  });
  const donationAmount = get('donation-amount');
  const donationPresets = root.querySelectorAll('[data-donation-amount]');
  const donationFormat = new Intl.NumberFormat('id-ID');
  function syncDonationAmount() {
    const input = donationAmount.value.trim();
    const value = /^(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(input) ? Number(input.replace(/\./g,'')) : NaN;
    donationAmount.setCustomValidity('');
    get('donation-error').textContent = '';
    donationPresets.forEach(button => button.setAttribute('aria-pressed',Number(button.dataset.donationAmount) === value));
    return value;
  }
  function showDonation(next, focus) {
    show(next);
    window.scrollTo(0,0);
    get(focus).focus();
  }
  get('donation-open').addEventListener('click',() => showDonation('donation','donation-back'));
  get('donation-back').addEventListener('click',() => {
    if (view === 'donation-payment') showDonation('donation','donation-amount');
    else showDonation('settings','donation-open');
  });
  get('donation-edit').addEventListener('click',() => showDonation('donation','donation-amount'));
  donationPresets.forEach(button => button.addEventListener('click',() => {
    donationAmount.value = donationFormat.format(Number(button.dataset.donationAmount));
    syncDonationAmount();
  }));
  donationAmount.addEventListener('input',syncDonationAmount);
  get('donation-form').addEventListener('submit',async event => {
    event.preventDefault();
    const submit = get('donation-submit');
    if (submit.disabled) return;
    const amount = syncDonationAmount();
    if (!validDonation(amount)) {
      donationAmount.setCustomValidity('Masukkan nominal Rp1 hingga Rp10.000.000.');
      donationAmount.reportValidity();
      return;
    }
    submit.disabled = true;
    submit.setAttribute('aria-busy','true');
    donationAmount.readOnly = true;
    donationPresets.forEach(button => { button.disabled = true; });
    submit.textContent = 'Membuat QRIS…';
    try {
      const {qrString} = await rpc('createDonationQris',[amount]);
      if (view !== 'donation') return;
      const qr = qrcode(0,'M');
      qr.addData(qrString);
      qr.make();
      get('donation-qr').src = qr.createDataURL(6);
      get('donation-total').textContent = fmt.format(amount);
      showDonation('donation-payment','donation-back');
    } catch (error) {
      get('donation-error').textContent = error.message || 'QRIS belum bisa dibuat. Coba lagi.';
    } finally {
      donationAmount.readOnly = false;
      donationPresets.forEach(button => { button.disabled = false; });
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
      submit.textContent = 'Buat QRIS';
    }
  });
  const aboutLogo = root.querySelector('.ad-brand-icon').cloneNode();
  root.querySelector('.ad-about-brand').prepend(aboutLogo);
  get('retry').addEventListener('click',() => load(''));
  if (googleConfig) {
    root.querySelectorAll('[data-cloud-family]').forEach(button => {
      const create = button.dataset.cloudFamily === 'create';
      button.hidden = create && Boolean(googleConfig.readOnly);
      button.addEventListener('click', () => {
        const destination = new URL(googleConfig.workspaceManagerPath || '/keluarga/',location.href);
        if (create) destination.searchParams.set('buat','1');
        location.assign(destination);
      });
    });
    root.querySelectorAll('[data-logout]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => get('logout-sheet').showModal());
    });
  }
  get('logout-confirm').addEventListener('click',()=>{
    clearGoogleSession();
    location.reload();
  });
  const profileSheet = get('profile-sheet');
  get('profile').addEventListener('click',() => profileSheet.showModal());
  get('profile-close').addEventListener('click',() => profileSheet.close());
  profileSheet.addEventListener('click',event => {
    if (event.target !== profileSheet) return;
    const rect = profileSheet.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top) profileSheet.close();
  });
  root.querySelectorAll('a[href="/privacy"],a[href="/terms"]').forEach(link=>{
    link.addEventListener('click',event=>{
      if (!googleConfig) return;
      event.preventDefault();
      const dialog = get('legal-sheet');
      get('legal-title').textContent = link.textContent;
      const frame = dialog.querySelector('iframe');
      frame.title = link.textContent;
      frame.src = link.getAttribute('href');
      dialog.showModal();
    });
  });
  const closeIcon = get('profile-close').firstElementChild;
  root.querySelectorAll('.ad-dialog-close').forEach(button=>button.append(closeIcon.cloneNode(true)));
  root.querySelectorAll('.ad-bottom-sheet').forEach(dialog=>{
    dialog.querySelector('[data-close-dialog]').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('cancel',event=>{
      if (dialog.querySelector('[aria-busy="true"]')) event.preventDefault();
    });
    dialog.addEventListener('click',event=>{
      if (event.target !== dialog || dialog.querySelector('[aria-busy="true"]')) return;
      const rect=dialog.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) dialog.close();
    });
  });
  bindWallets();
  get('content').hidden = true;
  root.querySelector('nav').hidden = true;
  if (googleConfig) startGoogleLogin();
  else load('');
