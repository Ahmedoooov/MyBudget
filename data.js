/* ---------- Loaders: turn Google Sheets ranges into typed rows (each one self-contained) ---------- */
dash.loader('summary', {
  description: 'Reads the label and amount pairs of this cycle\'s totals from the Calc tab; amounts become numbers.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({metric: txt(r[0]), value: toNum(r[1])}));
    return {columns: ['metric', 'value'], rows};
  }
});

dash.loader('today', {
  description: 'Reads the label and amount pairs from the Today block of the Calc tab; amounts become numbers.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({metric: txt(r[0]), value: toNum(r[1])}));
    return {columns: ['metric', 'value'], rows};
  }
});

dash.loader('settings', {
  description: 'Reads the Settings tab; dates (dd/mm/yyyy) become YYYY-MM-DD and amounts become numbers.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const toISO = (v) => { const s = String(v ?? '').trim(); const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (s || null); };
    const txt = (v) => String(v ?? '').trim();
    const parse = (v) => {
      const s = txt(v);
      if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) return toISO(s);
      const n = toNum(s);
      return n !== null ? n : s;
    };
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({setting: txt(r[0]), value: parse(r[1])}));
    return {columns: ['setting', 'value'], rows};
  }
});

dash.loader('categories', {
  description: 'Reads this cycle\'s category totals from the Calc tab; skips the "No expenses yet" placeholder.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.map((r) => ({category: txt(r && r[0]), amount: toNum(r && r[1])})).filter((r) => r.category !== '' && r.amount !== null);
    return {columns: ['category', 'amount'], rows};
  }
});

dash.loader('history', {
  description: 'Reads the last six cycles from the Calc tab; cycle dates become YYYY-MM-DD and amounts numbers.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const toISO = (v) => { const s = String(v ?? '').trim(); const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (s || null); };
    const txt = (v) => String(v ?? '').trim();
    const months = {jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12};
    const date = (v) => {
      const s = txt(v);
      const m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/.exec(s);
      if (m && months[m[2].toLowerCase()]) return `${m[3]}-${String(months[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return toISO(s);
    };
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({cycleStart: date(r[0]), income: toNum(r[1]), spent: toNum(r[2]), net: toNum(r[3])}));
    return {columns: ['cycleStart', 'income', 'spent', 'net'], rows};
  }
});

dash.loader('transactions', {
  description: 'Reads the Transactions tab; dates (dd/mm/yyyy) become YYYY-MM-DD, amounts become numbers, empty rows are skipped.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const toISO = (v) => { const s = String(v ?? '').trim(); const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (s || null); };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.filter((r) => r && r.some((c) => txt(c) !== '')).map((r) => ({
      id: txt(r[0]), date: toISO(r[1]), type: txt(r[2]), amount: toNum(r[3]), category: txt(r[4]),
      account: txt(r[5]), toAccount: txt(r[6]), note: txt(r[7]), recurringItem: txt(r[8]), subcategory: txt(r[9])
    }));
    return {columns: ['id', 'date', 'type', 'amount', 'category', 'account', 'toAccount', 'note', 'recurringItem', 'subcategory'], rows};
  }
});

dash.loader('recurring', {
  description: 'Reads the Recurring tab; due dates become YYYY-MM-DD and amounts numbers. Status (Planned, Paid, Overdue, Inactive) is worked out on the sheet.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const toISO = (v) => { const s = String(v ?? '').trim(); const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (s || null); };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({
      name: txt(r[0]), type: txt(r[1]), amount: toNum(r[2]), category: txt(r[3]), account: txt(r[4]),
      day: toNum(r[5]), active: txt(r[6]), due: toISO(r[7]), status: txt(r[8]), month: toNum(r[9])
    }));
    return {columns: ['name', 'type', 'amount', 'category', 'account', 'day', 'active', 'due', 'status', 'month'], rows};
  }
});

dash.loader('accounts', {
  description: 'Reads the Accounts tab; balances become numbers. Current balance is worked out on the sheet from the opening balance and every transaction.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({account: txt(r[0]), opening: toNum(r[1]), balance: toNum(r[2])}));
    return {columns: ['account', 'opening', 'balance'], rows};
  }
});

/* ---------- Calculations ---------- */
dash.calc('pace', {
  title: 'Current daily pace',
  description: 'Average day-to-day spending this cycle: expenses that are not planned payments, from the cycle start to today, divided by the days so far (today included).',
  inputs: ['transactions', 'settings'],
  fn: (transactions, settings) => {
    const get = (name) => { const r = settings.find((d) => d.setting === name); return r ? r.value : null; };
    const p = (s) => Date.parse(String(s) + 'T00:00:00Z');
    const s0 = p(get('Cycle start')), s1 = p(get('Cycle end'));
    const t0 = Math.min(Math.max(p(get('Today')), s0), s1);
    if (isNaN(s0) || isNaN(s1) || isNaN(t0) || s1 < s0) return [];
    const days = Math.round((t0 - s0) / 86400000) + 1;
    let total = 0;
    for (const r of transactions) {
      if (r.type !== 'Expense' || r.recurringItem || typeof r.amount !== 'number' || !r.date) continue;
      const t = p(r.date);
      if (isNaN(t) || t < s0 || t > t0) continue;
      total += r.amount;
    }
    const round = (v) => Math.round(v * 100) / 100;
    return [{everydaySpent: round(total), days, dailyPace: round(total / days), exactPace: total / days}];
  }
});

dash.calc('spendCurve', {
  title: 'Spending curve this cycle',
  description: 'Day by day: the running total of expenses up to today; then planned and overdue payments added on their due dates; and, for the projection, the current daily pace added for every day still to come. Compared with the budget after savings.',
  inputs: ['transactions', 'recurring', 'settings', 'summary', 'pace'],
  fn: (transactions, recurring, settings, summary, pace) => {
    const get = (rows, key, name) => { const r = rows.find((d) => d[key] === name); return r ? r.value : null; };
    const rate = Array.isArray(pace) && pace[0] && typeof pace[0].exactPace === 'number' ? pace[0].exactPace : 0;
    const start = get(settings, 'setting', 'Cycle start');
    const end = get(settings, 'setting', 'Cycle end');
    const today = get(settings, 'setting', 'Today');
    if (!start || !end || !today) return [];
    const bas = get(summary, 'metric', 'Budget after savings');
    const budget = typeof bas === 'number' ? bas : (get(summary, 'metric', 'Total budget') || 0) - (get(summary, 'metric', 'Savings target') || 0);
    const DAY = 86400000;
    const p = (s) => Date.parse(String(s) + 'T00:00:00Z');
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    const s0 = p(start), s1 = p(end);
    if (isNaN(s0) || isNaN(s1) || s1 < s0) return [];
    const t0 = Math.min(Math.max(p(today), s0), s1);
    const spentByDay = new Map();
    for (const r of transactions) {
      if (r.type !== 'Expense' || typeof r.amount !== 'number' || !r.date) continue;
      const t = p(r.date);
      if (isNaN(t) || t < s0 || t > t0) continue;
      spentByDay.set(t, (spentByDay.get(t) || 0) + r.amount);
    }
    const plannedByDay = new Map();
    for (const r of recurring) {
      if (r.type !== 'Expense' || (r.status !== 'Planned' && r.status !== 'Overdue') || typeof r.amount !== 'number') continue;
      let t = r.due ? p(r.due) : NaN;
      if (isNaN(t) || t < t0) t = t0;
      if (t > s1) continue;
      plannedByDay.set(t, (plannedByDay.get(t) || 0) + r.amount);
    }
    const round = (v) => Math.round(v * 100) / 100;
    const rows = [];
    let spent = 0, projected = 0;
    for (let t = s0; t <= s1; t += DAY) {
      if (t <= t0) spent += spentByDay.get(t) || 0;
      if (t === t0) projected = spent;
      if (t >= t0) projected += plannedByDay.get(t) || 0;
      rows.push({date: iso(t), spent: t <= t0 ? round(spent) : null, projected: t >= t0 ? round(projected) : null, atPace: t >= t0 ? round(projected + rate * Math.round((t - t0) / DAY)) : null, budget: round(budget)});
    }
    return rows;
  }
});

dash.calc('overBudget', {
  title: 'Over budget by',
  description: 'How far spending, planned payments and the savings target go past this cycle\'s income (zero when within budget).',
  inputs: ['summary'],
  fn: (summary) => {
    const r = summary.find((d) => d.metric === 'Left after planned');
    const v = r && typeof r.value === 'number' ? r.value : 0;
    return Math.max(0, Math.round(-v * 100) / 100);
  }
});

dash.calc('paceOutlook', {
  title: 'Where your current pace leads',
  description: 'From the spending curve: the projected total on the last day of the cycle (spent so far, planned payments and the current daily pace), how far that is over or under the budget after savings, and the first day the projection passes the budget.',
  inputs: ['spendCurve'],
  fn: (spendCurve) => {
    const rows = (Array.isArray(spendCurve) ? spendCurve : []).filter((d) => d.atPace != null);
    if (!rows.length) return [];
    const last = rows[rows.length - 1];
    const budget = last.budget;
    const cross = budget > 0 ? rows.find((d) => d.atPace > budget) : null;
    const round = (v) => Math.round(v * 100) / 100;
    return [{endDate: last.date, projectedEnd: last.atPace, budget, overBy: round(Math.max(0, last.atPace - budget)), underBy: round(Math.max(0, budget - last.atPace)), crossDate: cross ? cross.date : null}];
  }
});

dash.calc('categoryShares', {
  title: 'Share of spending by category',
  description: "Each category's total this cycle and its percentage of all spending in the cycle, biggest first.",
  inputs: ['categories'],
  fn: (categories) => {
    const rows = categories.filter((d) => typeof d.amount === 'number' && d.amount > 0);
    const total = rows.reduce((s, d) => s + d.amount, 0);
    return rows.map((d) => ({category: d.category, amount: d.amount, share: total > 0 ? Math.round((d.amount / total) * 1000) / 10 : 0}))
      .sort((a, b) => b.amount - a.amount);
  }
});

dash.calc('accountsTotal', {
  title: 'Net across accounts',
  description: 'Sum of the current balances of all accounts.',
  inputs: ['accounts'],
  fn: (accounts) => Math.round(accounts.reduce((s, d) => s + (typeof d.balance === 'number' ? d.balance : 0), 0) * 100) / 100
});

dash.calc('plannedItems', {
  title: 'Planned payments this cycle',
  description: "Each active item on the Recurring tab with its due date and status from the sheet, plus what was logged against it this cycle (transactions whose Recurring item is its name): the amount paid, the latest date, and how far that is under or over the planned amount.",
  inputs: ['recurring', 'transactions', 'settings'],
  fn: (recurring, transactions, settings) => {
    const get = (n) => { const r = settings.find((d) => d.setting === n); return r ? String(r.value || '') : ''; };
    const s0 = get('Cycle start'), s1 = get('Cycle end');
    const round = (v) => Math.round(v * 100) / 100;
    return recurring.filter((r) => r.status !== 'Inactive' && r.status !== 'Later' && r.active !== 'No').map((r) => {
      const hits = transactions.filter((t) => t.recurringItem === r.name && t.date && (!s0 || t.date >= s0) && (!s1 || t.date <= s1));
      const paid = hits.length ? round(hits.reduce((s, t) => s + (typeof t.amount === 'number' ? t.amount : 0), 0)) : null;
      const paidDate = hits.length ? hits.map((t) => t.date).sort().pop() : null;
      const planned = typeof r.amount === 'number' ? r.amount : null;
      const gap = paid !== null && planned !== null ? round(planned - paid) : null;
      return {
        name: r.name, type: r.type, category: r.category, account: r.account, due: r.due, status: r.status,
        planned, paid, paidDate,
        under: gap !== null && gap > 0 ? gap : 0,
        over: gap !== null && gap < 0 ? round(-gap) : 0
      };
    }).sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')) || a.name.localeCompare(b.name));
  }
});

dash.calc('plannedCount', {
  title: 'Planned items paid so far',
  description: "How many of this cycle's active planned items (salary included) the sheet marks as paid, how many there are in all, and how many payments are still unpaid (planned or overdue).",
  inputs: ['plannedItems'],
  fn: (plannedItems) => [{
    paid: plannedItems.filter((d) => d.status === 'Paid').length,
    total: plannedItems.length,
    unpaid: plannedItems.filter((d) => d.type === 'Expense' && (d.status === 'Planned' || d.status === 'Overdue')).length
  }]
});

dash.calc('allocation', {
  title: "Where this cycle's income goes",
  description: "This cycle's total budget (income received plus still expected) split into the savings target, what's spent so far, planned payments still to go and what's left free, each with its share of the budget. When spending goes past the budget, the amount over shows in place of free.",
  inputs: ['summary'],
  fn: (summary) => {
    const v = (n) => { const r = summary.find((d) => d.metric === n); return r && typeof r.value === 'number' ? r.value : 0; };
    const income = v('Total budget');
    const left = v('Left after planned');
    const round = (x) => Math.round(x * 100) / 100;
    const parts = [['Savings', v('Savings target')], ['Spent', v('Spent so far')], ['Planned', v('Planned payments left')], [left >= 0 ? 'Free' : 'Over budget', Math.abs(left)]];
    return parts.map(([part, amount]) => ({part, amount: round(amount), share: income > 0 ? Math.round((amount / income) * 1000) / 10 : 0}));
  }
});

dash.loader('goal', {
  description: 'Reads the Savings goal block of the Calc tab; dates (dd/mm/yyyy) become YYYY-MM-DD, amounts become numbers, the goal name stays text.',
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const txt = (v) => String(v ?? '').trim();
    const parse = (v) => {
      const s = txt(v);
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
      if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      const n = toNum(s);
      return n !== null ? n : s;
    };
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({metric: txt(r[0]), value: parse(r[1])}));
    return {columns: ['metric', 'value'], rows};
  }
});

dash.calc('goalProgress', {
  title: 'Progress toward your savings goal',
  description: 'Your savings balance as a percentage of the goal amount, from the Savings goal block of the Calc tab.',
  inputs: ['goal'],
  fn: (goal) => {
    const v = (n) => { const r = goal.find((d) => d.metric === n); return r && typeof r.value === 'number' ? r.value : 0; };
    const amount = v('Goal amount');
    return [{share: amount > 0 ? Math.round(Math.min(1, v('Saved so far') / amount) * 1000) / 10 : 0}];
  }
});

dash.loader('dayBudgets', {
  description: "Reads the Daily budgets tab: each day's kept budget, what was spent that day outside planned payments, and the fill-in figure for a day with no kept budget yet. Dates (dd/mm/yyyy) become YYYY-MM-DD and amounts become numbers.",
  fn: ({answer}) => {
    const values = (() => { if (typeof answer === 'string') throw new Error(answer); const a = answer && typeof answer === 'object' ? (Array.isArray(answer.values) || answer.range ? answer : (answer.content || answer.result || answer)) : {}; if (a.error) throw new Error(typeof a.error === 'string' ? a.error : (a.error.message || 'Google Sheets returned an error')); return Array.isArray(a.values) ? a.values : []; })();
    const toNum = (v) => { const t = String(v ?? '').replace(/,/g, '').trim(); return t !== '' && !isNaN(Number(t)) ? Number(t) : null; };
    const toISO = (v) => { const s = String(v ?? '').trim(); const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (s || null); };
    const txt = (v) => String(v ?? '').trim();
    const rows = values.filter((r) => r && txt(r[0]) !== '').map((r) => ({date: toISO(r[0]), budget: toNum(r[1]), spent: toNum(r[2]), result: txt(r[3]), ifMissed: toNum(r[4])}));
    return {columns: ['date', 'budget', 'spent', 'result', 'ifMissed'], rows};
  }
});

dash.calc('dailyBudget', {
  title: 'Day-by-day budget this cycle',
  description: "For each day of the cycle up to today: what you spent on everyday things (planned payments left out) and that day's budget. A past day uses the budget kept for it on the sheet's Daily budgets tab, as it was on that day, so nothing logged or changed later moves it. Today uses today's budget from the Today card. A past day with no kept budget yet uses the sheet's fill-in figure, or failing that what was left when the day started divided by the days left. A day is on budget when its spending stayed within its budget. Later days are listed with no numbers.",
  inputs: ['transactions', 'settings', 'summary', 'dayBudgets', 'today'],
  fn: (transactions, settings, summary, dayBudgets, today) => {
    const kept = new Map((Array.isArray(dayBudgets) ? dayBudgets : []).filter((d) => d.date).map((d) => [d.date, d]));
    const tb = (Array.isArray(today) ? today : []).find((d) => d.metric === "Today's budget");
    const liveToday = tb && typeof tb.value === 'number' ? tb.value : null;
    const st = (n) => { const r = settings.find((d) => d.setting === n); return r ? r.value : null; };
    const sm = (n) => { const r = summary.find((d) => d.metric === n); return r && typeof r.value === 'number' ? r.value : 0; };
    const DAY = 86400000;
    const p = (s) => Date.parse(String(s) + 'T00:00:00Z');
    const iso = (t) => new Date(t).toISOString().slice(0, 10);
    const s0 = p(st('Cycle start')), s1 = p(st('Cycle end')), t0 = p(st('Today'));
    if (isNaN(s0) || isNaN(s1) || isNaN(t0) || s1 < s0) return [];
    const byDay = new Map();
    let everydayAll = 0;
    for (const r of transactions) {
      if (r.type !== 'Expense' || r.recurringItem || typeof r.amount !== 'number' || !r.date) continue;
      const t = p(r.date);
      if (isNaN(t) || t < s0 || t > s1) continue;
      byDay.set(t, (byDay.get(t) || 0) + r.amount);
      everydayAll += r.amount;
    }
    const plannedTotal = (sm('Spent so far') - everydayAll) + sm('Planned payments left');
    const pool = sm('Total budget') - sm('Savings target') - plannedTotal;
    const tempDay = sm('Temporary budget from day');
    const tempPool = sm('Budget after savings') - plannedTotal;
    const round = (v) => Math.round(v * 100) / 100;
    const rows = [];
    let before = 0;
    for (let t = s0; t <= s1; t += DAY) {
      if (t > t0) { rows.push({date: iso(t), spent: null, budget: null, status: 'future', kept: false}); continue; }
      const spent = byDay.get(t) || 0;
      const dayPool = tempDay > 0 && Math.round((t - s0) / DAY) + 1 >= tempDay ? tempPool : pool;
      const worked = (dayPool - before) / (Math.round((s1 - t) / DAY) + 1);
      const k = kept.get(iso(t));
      let budget = worked, isKept = false;
      if (t === t0 && liveToday !== null) budget = liveToday;
      else if (t < t0 && k && typeof k.budget === 'number') { budget = k.budget; isKept = true; }
      else if (t < t0 && k && typeof k.ifMissed === 'number') budget = k.ifMissed;
      const status = t === t0 ? 'today' : (spent > budget + 0.004 ? 'over' : 'under');
      rows.push({date: iso(t), spent: round(spent), budget: round(budget), status, kept: isKept});
      before += spent;
    }
    return rows;
  }
});

dash.calc('calendarStats', {
  title: 'Days on budget so far',
  description: 'From the day-by-day budget: how many finished days this cycle (today not counted) stayed within their budget, how many finished days there are, and how many days in a row up to yesterday stayed within budget.',
  inputs: ['dailyBudget'],
  fn: (dailyBudget) => {
    const done = dailyBudget.filter((d) => d.status === 'under' || d.status === 'over');
    let streak = 0;
    for (let i = done.length - 1; i >= 0 && done[i].status === 'under'; i--) streak++;
    return [{onBudget: done.filter((d) => d.status === 'under').length, finished: done.length, streak}];
  }
});

dash.calc('goalWithFund', {
  title: 'Savings goal with the retirement fund',
  description: 'The same goal with your optional retirement fund added: savings plus the fund, what would still be left to find, the projection by the goal date with the fund, and how far that is over or under the goal. Also the shares of the goal covered by savings and by the fund, for the progress bar.',
  inputs: ['goal'],
  fn: (goal) => {
    const v = (n) => { const r = goal.find((d) => d.metric === n); return r && typeof r.value === 'number' ? r.value : 0; };
    const round = (x) => Math.round(x * 100) / 100;
    const amount = v('Goal amount'), saved = v('Saved so far'), fund = v('Retirement fund (optional)');
    const projected = v('Projected by goal date') + fund;
    const pct = (x) => (amount > 0 ? Math.round(Math.min(1, Math.max(0, x / amount)) * 1000) / 10 : 0);
    const shareSaved = pct(saved);
    return [{
      fund: round(fund), savedWith: round(saved + fund), toGoWith: round(Math.max(0, amount - saved - fund)),
      shareSaved, shareFund: Math.round(Math.max(0, Math.min(100 - shareSaved, pct(fund))) * 10) / 10, shareWith: pct(saved + fund),
      projectedWith: round(projected), shortWith: round(Math.max(0, amount - projected)), aheadWith: round(Math.max(0, projected - amount))
    }];
  }
});

dash.calc('whatIf', {
  title: 'What if you save a different amount',
  description: "With the monthly saving set on the slider (your usual amount until you move it), from the next payday on: savings now, plus anything still to move this cycle, plus that amount on each payday left before the goal date, plus the bonus; the same with the retirement fund added; how far each is from the goal; and roughly what a day that leaves for everyday spending in a normal cycle: salary minus that saving minus your monthly planned payments, over 30 days.",
  inputs: ['goal', 'recurring'],
  fn: (goal, recurring) => {
    const v = (n) => { const r = goal.find((d) => d.metric === n); return r && typeof r.value === 'number' ? r.value : 0; };
    const p = dash.params() || {};
    const usual = v('Monthly saving');
    const monthly = typeof p.whatIf === 'number' && p.whatIf >= 0 ? p.whatIf : usual;
    const round = (x) => Math.round(x * 100) / 100;
    const amount = v('Goal amount');
    const projected = v('Saved so far') + v('Still to move this cycle') + v('Paydays left before goal') * monthly + v('Bonus counted');
    const withFund = projected + v('Retirement fund (optional)');
    const live = recurring.filter((r) => r.status !== 'Inactive' && r.active !== 'No' && r.month == null);
    const salary = live.filter((r) => r.type === 'Income').reduce((s, r) => s + (typeof r.amount === 'number' ? r.amount : 0), 0);
    const planned = live.filter((r) => r.type === 'Expense').reduce((s, r) => s + (typeof r.amount === 'number' ? r.amount : 0), 0);
    return [{
      monthly, usual, projected: round(projected), short: round(Math.max(0, amount - projected)), ahead: round(Math.max(0, projected - amount)),
      projectedFund: round(withFund), shortFund: round(Math.max(0, amount - withFund)), aheadFund: round(Math.max(0, withFund - amount)),
      perDay: round((salary - monthly - planned) / 30)
    }];
  }
});

dash.calc('yearlyItems', {
  title: 'Yearly costs',
  description: "Planned payments that come once a year (the ones with a month on the Recurring tab): when each is next due, how many paydays come before it, what it would take each payday to spread it over those paydays, and roughly how much a day it takes out of the cycle it lands in if it isn't spread (its amount over 30 days).",
  inputs: ['recurring', 'settings'],
  fn: (recurring, settings) => {
    const st = (n) => { const r = settings.find((d) => d.setting === n); return r ? r.value : null; };
    const payday = Number(st('Payday (day of month)')) || 28;
    const round = (x) => Math.round(x * 100) / 100;
    const p = (s) => Date.parse(String(s) + 'T00:00:00Z');
    const t0 = p(st('Today'));
    return recurring.filter((r) => r.month != null && r.status !== 'Inactive' && r.active !== 'No').map((r) => {
      const due = p(r.due);
      let paydays = 0;
      if (!isNaN(t0) && !isNaN(due)) {
        const d0 = new Date(t0);
        for (let i = 0; i < 24; i++) {
          const t = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + i, payday);
          if (t > t0 && t <= due) paydays++;
        }
      }
      const amount = typeof r.amount === 'number' ? r.amount : 0;
      return {
        name: r.name, category: r.category, due: r.due, status: r.status, amount, paydays,
        perPayday: round(paydays > 0 ? amount / paydays : amount), perDay: round(amount / 30),
        daysAway: isNaN(due) || isNaN(t0) ? null : Math.round((due - t0) / 86400000)
      };
    }).sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')));
  }
});

dash.calc('yearlySummary', {
  title: 'Spreading your yearly costs',
  description: "What it would take each payday to spread the yearly costs that are more than one payday away over the paydays before each one, and how many there are. A cost due right after the next payday is left out: it simply counts in that cycle's planned payments.",
  inputs: ['yearlyItems'],
  fn: (yearlyItems) => {
    const later = yearlyItems.filter((d) => d.status === 'Later' && d.paydays > 1);
    return [{perPayday: Math.round(later.reduce((s, d) => s + d.perPayday, 0) * 100) / 100, count: later.length}];
  }
});


/* ---------- Lists for the log sheet ---------- */
dash.loader('catList', {
  description: 'Categories tab: name and type.',
  fn: ({answer}) => {
    const values = Array.isArray(answer && answer.values) ? answer.values : [];
    const txt = (v) => String(v ?? '').trim();
    return {columns: ['category', 'type'], rows: values.filter((r) => r && txt(r[0])).map((r) => ({category: txt(r[0]), type: txt(r[1])}))};
  }
});
dash.loader('subList', {
  description: 'Subcategories tab: category and subcategory.',
  fn: ({answer}) => {
    const values = Array.isArray(answer && answer.values) ? answer.values : [];
    const txt = (v) => String(v ?? '').trim();
    return {columns: ['category', 'subcategory'], rows: values.filter((r) => r && txt(r[0]) && txt(r[1])).map((r) => ({category: txt(r[0]), subcategory: txt(r[1])}))};
  }
});
