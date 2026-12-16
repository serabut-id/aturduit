  let today = '';
  let options = {Income:[],Expense:[],Savings:[]};
  let rows = [];
  const planPayments = new Map();
  let budgets = new Map();
  let businessBudgets = new Map();
  let activeWorkspace = "family";
  let businessEnabled = true;
  let plans = [];
  let businessRows = [];
  let walletEvents = [];
  let walletReady = false;
  let businessCategories = {};
  let workspaceNames = {family:"Keluarga",business:"Serabut Store"};
  let editingPlan = null;
  let currentBudgetTab = 'limits';
  let editing = null;
  let view = 'summary';
  let returnView = 'summary';
  let group = null;
  let editingOption = null;
  let editingUser = null;
  let users = [];
  let role = 'disabled';
  let busy = false;
  const activeRole = () => role;
  const canEdit = () => ['owner','editor'].includes(activeRole());
  function syncState(state) {
    today = state.today;
    role = state.role;
    users = state.users;
    options = state.options;
    rows = state.rows;
    planPayments.clear();
    for (const row of rows) {
      if (row.kind === 'Expense' && row.plan) {
        planPayments.set(row.plan,(planPayments.get(row.plan) || 0)+row.amount);
      }
    }
    businessRows = state.business || [];
    walletEvents = state.walletEvents || [];
    walletReady = Array.isArray(state.walletEvents) && state.businessEnabled !== false;
    for (const row of businessRows) {
      if (row.kind === 'repay' && row.plan) planPayments.set(row.plan,(planPayments.get(row.plan) || 0)+row.amount);
    }
    businessCategories = state.businessCategories || {};
    workspaceNames = state.workspaceNames || workspaceNames;
    businessEnabled = state.businessEnabled !== false;
    if (!businessEnabled && activeWorkspace === 'business') activeWorkspace = 'family';
    for (const row of rows.filter(row=>row.businessTransfer)) row.category = 'Usaha: '+workspaceNames.business;
    plans = state.plans;
    function budgetMap(entries) {
      const map = new Map();
      for (const [key,category,amount] of entries) {
        if (!map.has(key)) map.set(key,new Map());
        map.get(key).set(category,amount);
      }
      return map;
    }
    budgets = budgetMap(state.budgets);
    businessBudgets = budgetMap(state.businessBudgets || []);
    const current = today.slice(0,7);
    const months = new Set([current,...walletEvents.map(e=>e.date.slice(0,7)),...rows.map(row => row.date.slice(0,7)),...businessRows.map(row=>row.date.slice(0,7)),...plans.map(plan => plan.due.slice(0,7)),...budgets.keys(),...businessBudgets.keys()]);
    const history = [...months].filter(key => key && key <= current).sort().reverse();
    return {current,history};
  }
