  // Form data enters here as plain values. Keep DOM and feedback in the controller.
  const validAmount = value => Number.isSafeInteger(value) && value > 0;
  const validDonation = value => validAmount(value) && value <= 10000000;
  const duplicateEmail = email => !editingUser && users.some(user => user.email === email);
  const validOption = name => Boolean(name) && !options[group].some(value =>
    value !== editingOption && value.toLowerCase() === name.toLowerCase());

  function planCommand(details,selectedMonth) {
    const {due,repeat} = details;
    const period = repeat !== 'once' && editingPlan?.due.slice(0,7) === due.slice(0,7)
      ? selectedMonth : due.slice(0,7);
    const payload = {...details,end:repeat === 'once' ? '' : details.end,
      workspace:activeWorkspace,id:editingPlan?.id ?? '',rev:editingPlan?.rev ?? ''};
    return {payload,period};
  }

  function transactionCommand(data) {
    const fields = {...data};
    delete fields.categoryChoice;
    const amount = readAmount(fields.amount);
    if (!validAmount(amount)) return null;
    return {...fields,amount,id:editing?.id ?? '',rev:editing?.rev ?? ''};
  }

  function businessCommand(data,kind,id,original) {
    const amount = readAmount(data.amount);
    if (!validAmount(amount) || (kind === 'transfer' && amount > businessCash(data.date,original?.id))) return null;
    const category = kind === 'transfer' ? 'Transfer ke keluarga' : data.category;
    return {...data,id,kind,category,amount,rev:original?.rev};
  }
