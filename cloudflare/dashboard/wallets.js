  let walletTab = 'all';
  const walletLabels = {
    expense:'Uang keluar',income:'Uang masuk',transfer:'Pindah uang',capital:'Tambah modal',
    save:'Sisihkan tabungan',withdraw:'Tarik tabungan',loan:'Pinjamkan ke dompet lain',
    return:'Kembalikan ke dompet lain',borrow:'Terima pinjaman dari luar',repay:'Bayar pokok utang ke luar',
    lend:'Pinjamkan ke pihak luar',collect:'Terima pelunasan dari luar'
  };
  const opposite = w => w === 'family' ? 'business' : 'family';
  const isBetween = kind => ['transfer','capital','loan','return'].includes(kind);
  const walletData = () => ({rows,business:businessRows,walletEvents});
  const walletBalances = () => walletSnapshot_(walletData(),month.value+'-31');

  function updateWalletVisibility() {
    const overview = ['summary','business'].includes(view);
    const combined = walletReady && walletTab === 'all';
    get('wallet-panel').hidden = !walletReady || !(overview || view==='history');
    root.classList.toggle('has-wallets',walletReady);
    if (!walletReady) return;
    get('wallet-overview').hidden = !combined || !overview;
    get('wallet-breakdown').hidden = !overview;
    get('wallet-log').hidden = !combined;
    get('wallet-log').querySelector('h2').textContent = view==='history'?'Riwayat dua dompet':'Aktivitas dua dompet';
    get('record-wallet').hidden = !canEdit() || googleConfig?.readOnly;
    if (combined && (overview || view==='history')) {
      get('summary').hidden = get('business').hidden = get('history').hidden = true;
      get('history-find').hidden = get('history-search').hidden = true;
    }
    if (overview || view==='history') {
      get('workspaces').hidden = true;
      get('active-workspace').hidden = false;
      get('active-workspace').textContent = combined ? 'Dua dompet' : workspaceNames[walletTab];
    }
    for (const b of root.querySelectorAll('.wallet-tabs button'))
      b.setAttribute('aria-pressed',String(walletTab===b.dataset.wallet));
  }

  function renderWallets() {
    if (!walletReady) return;
    const s=walletBalances();
    const write=(id,v)=>get(id).textContent=v;
    write('wallet-total',fmt.format(s.family+s.business));
    write('wallet-in',fmt.format(s.income));
    write('wallet-out',fmt.format(s.expense));
    write('family-cash',fmt.format(s.family));
    write('company-cash',fmt.format(s.business));
    write('wallet-family',workspaceNames.family);
    write('wallet-business',workspaceNames.business);
    write('wallet-available',walletTab==='business'?'Saldo siap pakai · '+fmt.format(s.business):'');
    write('wallet-details','Tabungan '+fmt.format(s.saved)+' · Modal & pinjaman');
    const accounts=get('wallet-accounts');
    accounts.replaceChildren();
    for(const [label,amount] of [
      ['Tabungan bersama',s.saved],['Modal disetor',s.capital],
      ...['family','business'].flatMap(w=>[
        [workspaceNames[w]+' meminjam dari '+workspaceNames[opposite(w)],s.owed[w]],
        ['Utang ke luar · '+workspaceNames[w],s.debt[w]],['Piutang ke luar · '+workspaceNames[w],s.receivable[w]]])
    ]) accounts.append(el('dt',label),el('dd',fmt.format(amount)));
    const events=walletEvents.map(e=>({...e,category:walletLabels[e.kind]}));
    const items=[
      ...rows.filter(r=>!r.businessTransfer).map(r=>({...r,wallet:'family',kind:r.kind==='Savings'?'save':r.kind.toLowerCase()})),
      ...businessRows.map(r=>({...r,wallet:'business'})),...events
    ].filter(e=>e.date.startsWith(month.value)).reverse().sort((a,b)=>b.date.localeCompare(a.date));
    const list=get('wallet-list');
    list.replaceChildren();
    for (const e of (view==='history'?items:items.slice(0,5))) {
      const line=el('li',''),desc=el('span','');
      const direction=workspaceNames[e.wallet]+(isBetween(e.kind)?' → '+workspaceNames[opposite(e.wallet)]:'');
      desc.append(el('strong',e.note || e.category || walletLabels[e.kind]),
        el('small',e.date.slice(8)+' · '+direction+' · '+walletLabels[e.kind]));
      const sign=e.kind==='income'?'+':e.kind==='expense'?'−':'';
      line.append(desc,el('b',sign+fmt.format(e.amount)));
      list.append(line);
    }
    if (items.length>5 && view!=='history') {
      const more=el('button','Lihat semua transaksi');
      more.type='button';
      more.onclick=()=>show('history');
      list.append(more);
    }
    if (!items.length) list.append(el('li','Belum ada catatan bulan ini.'));
    for(const w of ['family','business']) {
      const target=get(w==='family'?'rows':'business-activity');
      for(const e of events.filter(e=>e.date.startsWith(month.value) && (isBetween(e.kind)||e.wallet===w))) {
        const incoming=e.wallet!==w || ['withdraw','borrow','collect'].includes(e.kind);
        const row=activityRow({...e,category:walletLabels[e.kind]},walletLabels[e.kind],incoming);
        if(!target.querySelector('.ad-activity-item')) target.replaceChildren();
        target.prepend(row);
      }
      const children=[...target.children];
      if(children.length>1) target.replaceChildren(...children.sort((a,b)=>b.dataset.date.localeCompare(a.dataset.date)));
    }
  }

  function bindWallets() {
    const dialog=get('wallet-sheet'),form=get('wallet-form'),fields=form.elements;
    const menu=get('wallet-menu'),error=get('wallet-error');
    let pending;
    function select(tab) {
      walletTab=tab;
      activeWorkspace=tab==='business'?'business':'family';
      limitFilter='all';
      root.querySelectorAll('[data-limit-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.limitFilter==='all')));
      show(view==='history'?'history':'summary');
    }
    root.querySelectorAll('[data-wallet]').forEach(b=>b.addEventListener('click',()=>select(b.dataset.wallet)));
    function choose() {
      menu.hidden=false;
      form.hidden=true;
      get('wallet-title').textContent='Apa yang mau dicatat?';
    }
    get('record-wallet').onclick=()=>{choose();dialog.showModal()};
    get('wallet-close').onclick=()=>dialog.close();
    get('wallet-back').onclick=choose;
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
    const regular=kind=>['income','expense'].includes(kind);
    function payload() {
      return {kind:fields.operation.value,wallet:fields.wallet.value,date:fields.date.value,
        amount:readAmount(fields.amount.value),note:fields.note.value.trim()};
    }
    function preview() {
      const e=payload(),impact=get('wallet-impact');
      error.textContent='';
      fields.wallet.disabled=e.kind==='capital';
      if (regular(e.kind)) return;
      const into=['withdraw','borrow','collect'].includes(e.kind);
      get('wallet-source').textContent=into?'Masuk ke':'Dari dompet';
      get('wallet-destination').textContent=isBetween(e.kind)?'Ke '+workspaceNames[opposite(e.wallet)]:
        e.kind==='save'?'Ke tabungan bersama':e.kind==='withdraw'?'Dari tabungan bersama':'Pokok saja. Catat bunga secara terpisah.';
      const before=walletSnapshot_(walletData(),e.date);
      impact.replaceChildren();
      if (!e.amount) {
        impact.textContent='Saldo '+workspaceNames[e.wallet]+' · '+fmt.format(before[e.wallet]);
        return;
      }
      try {
        checkWalletEvent_(walletData(),e);
        const after=walletSnapshot_({...walletData(),walletEvents:[...walletEvents,e]},e.date);
        for(const key of ['family','business','saved']) if(before[key]!==after[key])
          impact.append(el('div',(workspaceNames[key]||'Tabungan')+' · '+fmt.format(before[key])+' → '+fmt.format(after[key])));
        if(isBetween(e.kind)) impact.append(el('small','Total tetap '+fmt.format(before.family+before.business)));
      } catch(err){error.textContent=err.message}
    }
    for(const btn of menu.querySelectorAll('[data-operation]')) btn.onclick=()=>{
      form.reset();
      const kind=btn.dataset.operation;
      const kinds=kind==='loan'?['loan','return','borrow','repay','lend','collect']:kind==='save'?['save','withdraw']:[kind];
      fields.operation.replaceChildren(...kinds.map(k=>new Option(walletLabels[k],k)));
      get('wallet-kind-label').hidden=kinds.length===1;
      fields.wallet.replaceChildren(...['family','business'].map(w=>new Option(workspaceNames[w],w)));
      fields.wallet.value=kind==='capital'?'family':walletTab==='all'?(kind==='transfer'?'business':'family'):walletTab;
      fields.date.max=today;
      fields.date.value=today.startsWith(month.value)?today:month.value+'-01';
      get('wallet-source').textContent=kind==='income'?'Masuk ke':'Dari dompet';
      get('wallet-fields').hidden=get('wallet-fields').disabled=regular(kind);
      get('wallet-destination').hidden=regular(kind);
      get('wallet-title').textContent=btn.firstChild.textContent;
      get('wallet-save').textContent=regular(kind)?'Lanjut':'Simpan catatan';
      menu.hidden=true;
      form.hidden=false;
      preview();
      fields.wallet.disabled?fields.amount.focus():fields.wallet.focus();
    };
    form.oninput=()=>{fields.amount.value=formatAmount(fields.amount.value);preview()};
    form.onchange=preview;
    form.onsubmit=event=>{
      event.preventDefault();
      if (busy || !canEdit() || !walletReady) return;
      const e=payload();
      if(regular(e.kind)) {
        dialog.close();
        select(e.wallet);
        if(e.wallet==='business') openBusinessForm(e.kind);
        else {open();root.querySelector('[data-kind="'+(e.kind==='income'?'Income':'Expense')+'"]').click()}
        return;
      }
      preview();
      if(error.textContent) return;
      if(!validAmount(e.amount)){error.textContent='Isi nominal lebih dari Rp0.';return}
      const fingerprint=JSON.stringify(e);
      if(pending?.fingerprint!==fingerprint) pending={fingerprint,id:crypto.randomUUID()};
      remote('saveAturDuit',['wallet',{...e,id:pending.id}],state=>{
        pending=null;
        dialog.close();
        applyState(state,e.date.slice(0,7));
        select('all');
        get('status').textContent='Catatan tersimpan.';
      },get('wallet-save'),error);
    };
  }
