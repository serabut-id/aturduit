  const types = ['Income', 'Expense', 'Savings'];
  function budgetState(spent,limit) {
    if (limit === undefined) return ['none','Belum ada batas'];
    if (spent > limit) return ['over','Lewat batas'];
    if (spent === limit) return ['near','Tepat batas'];
    if (spent >= limit * .8) return ['near','Mendekati batas'];
    return ['within','Dalam batas'];
  }
  function planDetails(plan) {
    const paid = planPayments.get(plan.id) || 0;
    const left = Math.max(0,plan.amount-paid);
    const days = (Date.parse(plan.due)-Date.parse(today))/86400000;
    let timing = '';
    if (left && days < 0) timing = 'Lewat jatuh tempo';
    if (left && days === 0) timing = 'Jatuh tempo hari ini';
    if (left && days > 0 && days <= 3) timing = 'Jatuh tempo '+days+' hari lagi';
    const status = left === 0 ? 'paid' : paid ? 'partial' : 'unpaid';
    return {paid,left,timing,status,overdue:days < 0};
  }
  const repeatLabels = {once:'Sekali',weekly:'Mingguan',biweekly:'2 mingguan',monthly:'Bulanan',yearly:'Tahunan'};
  const annualOccurrences = {weekly:52,biweekly:26,monthly:12,yearly:1};
  const dayMs = 86400000;
  const planRepeat = plan => plan.repeat || (plan.monthly ? 'monthly' : 'once');
  function occurrences(plan,period) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period < plan.due.slice(0,7)) return [];
    const [year,monthNumber] = period.split('-').map(Number);
    const repeat = planRepeat(plan);
    const first = Date.parse(plan.due+'T00:00:00Z');
    const end = plan.end || '9999-12-31';
    function occurrence(due) {
      const key = ['weekly','biweekly'].includes(repeat) ? due : period;
      return due <= end ? {...plan,id:due === plan.due ? plan.id : plan.id+'@'+key,due,seriesId:plan.id} : null;
    }
    if (repeat === 'once') return plan.due.startsWith(period) ? [plan] : [];
    if (repeat === 'weekly' || repeat === 'biweekly') {
      const step = dayMs*(repeat === 'weekly' ? 7 : 14);
      const start = Date.UTC(year,monthNumber-1,1);
      const stop = Date.UTC(year,monthNumber,1);
      const result = [];
      for (let time = first+Math.max(0,Math.ceil((start-first)/step))*step; time < stop; time += step) {
        const item = occurrence(new Date(time).toISOString().slice(0,10));
        if (item) result.push(item);
      }
      return result;
    }
    if (repeat === 'yearly' && period.slice(5) !== plan.due.slice(5,7)) return [];
    const day = Math.min(Number(plan.due.slice(-2)),new Date(Date.UTC(year,monthNumber,0)).getUTCDate());
    const item = occurrence(period+'-'+String(day).padStart(2,'0'));
    return item ? [item] : [];
  }
  function monthlyPlans(period) {
    return plans.filter(plan=>(plan.workspace || 'family')===activeWorkspace).flatMap(plan => occurrences(plan,period)).sort((a,b) => a.due.localeCompare(b.due));
  }
  const businessCashSign = kind => ['income','borrow','collect'].includes(kind) ? 1 : -1;
  const businessCash = (date,exceptId) => businessRows.filter(row=>row.date<=date && row.id!==exceptId)
    .reduce((sum,row)=>sum+(businessCashSign(row.kind)*row.amount),0)
    + (walletEvents.length ? walletSnapshot_({walletEvents},date).business : 0);
  function changeFromPrevious(amount,previous) {
    if (!previous) return amount ? 'Bulan lalu belum ada data pembanding' : 'Belum ada transaksi di kedua bulan';
    const delta = (amount-previous)/previous;
    if (delta === 0) return 'Sama dengan bulan lalu';
    return (delta > 0 ? 'Naik ' : 'Turun ')+percent.format(Math.abs(delta))+' vs bulan lalu';
  }
  function formatAmount(value) {
    return String(value ?? '').replace(/\D/g,'').replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  }
  function readAmount(value) {
    return Number(value.replaceAll('.',''));
  }
  function monthSummary(rows,period) {
    const monthly = rows.filter(row => row.date.startsWith(period)).reverse().sort((a,b) => b.date.localeCompare(a.date));
    const sums = Object.fromEntries(types.map(type => [type,0]));
    const categories = new Map();
    for (const row of monthly) {
      sums[row.kind] += row.amount;
      if (row.kind === 'Expense') categories.set(row.category,(categories.get(row.category) || 0)+row.amount);
    }
    const cash = sums.Income-sums.Expense-sums.Savings;
    return {monthly,sums,categories,cash};
  }
  function businessSummary(period) {
    const items = businessRows.filter(row=>row.date.startsWith(period)).reverse()
      .sort((a,b)=>b.date.localeCompare(a.date));
    const totals = {income:0,expense:0,transfer:0};
    for (const row of items) if (Object.hasOwn(totals,row.kind)) totals[row.kind] += row.amount;
    return {items,totals};
  }
  function annualSummary(fullCashFlow) {
    const [year,currentMonth] = today.slice(0,7).split('-').map(Number);
    const periodLabel = new Intl.DateTimeFormat('id-ID',{month:'short',timeZone:'UTC'});
    const periods = Array.from({length:12},(_,index)=>{
      const date = new Date(Date.UTC(year,currentMonth-12+index,1));
      return {key:date.toISOString().slice(0,7),label:periodLabel.format(date),income:0,expense:0};
    });
    const byMonth = new Map(periods.map(row=>[row.key,row]));
    for (const row of (activeWorkspace === 'business' ? businessRows : rows)) {
      const kind = row.kind.toLowerCase();
      const period = byMonth.get(row.date.slice(0,7));
      if (period && ['income','expense'].includes(kind)) period[kind] += row.amount;
    }
    const months = fullCashFlow ? periods : periods.slice(-3);
    const last = months.length-1;
    const income = periods.reduce((sum,row)=>sum+row.income,0);
    const expense = periods.reduce((sum,row)=>sum+row.expense,0);
    return {periods,months,last,income,expense};
  }
  function planSummary(period,familyCash) {
    const cash = activeWorkspace === 'business' ? businessCash(period+'-31') : familyCash;
    const visible = monthlyPlans(period);
    const average = plans.filter(plan=>(plan.workspace || 'family')===activeWorkspace).reduce((sum,plan) => {
      if (period < plan.due.slice(0,7) || (plan.end && period > plan.end.slice(0,7))) return sum;
      return sum+plan.amount*(annualOccurrences[planRepeat(plan)] || 0)/12;
    },0);
    const totals = visible.reduce((sum,plan) => {
      const detail = planDetails(plan);
      return {paid:sum.paid + detail.paid,left:sum.left + detail.left};
    },{paid:0,left:0});
    const shortfall = Math.max(0,totals.left-Math.max(cash,0));
    return {visible,average,totals,shortfall};
  }
  const budgetStore = ()=>activeWorkspace === 'business' ? businessBudgets : budgets;
  function expenseChoices(period,query) {
    const limitMap = budgets.get(period) || new Map();
    const planned = monthlyPlans(period).filter(plan => planDetails(plan).left > 0 || plan.id === editing?.plan);
    return [
      ...planned.map(plan => ({
        title:plan.name, detail:plan.category+' · '+shortDate.format(new Date(plan.due+'T00:00:00Z')),
        category:plan.category, plan:plan.id, suggestion:planDetails(plan).left
      })),
      ...[...limitMap.keys()].map(category => ({
        title:category, detail:'Anggaran · '+fmt.format(limitMap.get(category)),category,plan:'',
        suggestion:Math.max(0,limitMap.get(category)-rows.filter(row=>row.kind==='Expense' && row.category===category && row.date.startsWith(period) && row.id!==editing?.id).reduce((sum,row)=>sum+row.amount,0))
      })),
      ...options.Expense.filter(category=>!limitMap.has(category)).map(category => ({
        title:category,detail:'Kategori pengeluaran',category,plan:'',suggestion:0
      }))
    ].filter(choice=>(choice.title+' '+choice.category).toLocaleLowerCase('id').includes(query));
  }
  function insights(currentRows,kind,period) {
    const [year,monthNumber] = period.split('-').map(Number);
    const previousMonth = new Date(Date.UTC(year,monthNumber-2,1)).toISOString().slice(0,7);
    const current = currentRows.filter(row => row.kind === kind);
    const previous = rows.filter(row => row.kind === kind && row.date.startsWith(previousMonth));
    const total = current.reduce((sum,row)=>sum+row.amount,0);
    const change = changeFromPrevious(total,previous.reduce((sum,row)=>sum+row.amount,0));
    const groups = new Map();
    for (const row of current) {
      if (!groups.has(row.category)) groups.set(row.category,[]);
      groups.get(row.category).push(row);
    }
    const ranked = [...groups].map(([category,items])=>({category,items,amount:items.reduce((sum,row)=>sum+row.amount,0)}))
      .sort((a,b)=>b.amount-a.amount).slice(0,3);
    return {total,change,ranked,previous};
  }
  function workspaceSpending(categories,period) {
    if (activeWorkspace === 'business') {
      categories.clear();
      for (const row of businessRows) {
        if (row.kind === 'expense' && row.date.startsWith(period)) {
          categories.set(row.category,(categories.get(row.category) || 0)+row.amount);
        }
      }
    }
    return categories;
  }
  const remainingPayments = items => items.reduce((amount,plan)=>amount+planDetails(plan).left,0);
  const categoryTotal = (items,category) => items.filter(row=>row.category===category)
    .reduce((sum,line)=>sum+line.amount,0);
