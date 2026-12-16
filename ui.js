/* ---------- Helpers ---------- */
const ACCOUNTS = ['Current account', 'Cash', 'Savings'];
const fmt2 = d3.format(',.2f');
const fpct = d3.format('.1f');
const parseISO = d3.utcParse('%Y-%m-%d');
const fday = (s) => { const d = parseISO(s); return d ? d3.utcFormat('%-d %b')(d) : String(s ?? '—'); };
const fdayY = (s) => { const d = parseISO(s); return d ? d3.utcFormat('%-d %b %Y')(d) : String(s ?? '—'); };
const fwday = (s) => { const d = parseISO(s); return d ? d3.utcFormat('%a %-d %b')(d) : String(s ?? '—'); };
const enc = (s) => String(s).replace(/[%&=,]/g, (c) => encodeURIComponent(c));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const mark = (e, source, field, where) => { e.dataset.source = source; e.dataset.field = field; if (where != null) e.dataset.where = where; return e; };
const failText = (status, what) => status === 'error' ? `${what} couldn't load.` : '—';
const mix = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
const ink = (color) => `color-mix(in srgb, ${color} 72%, var(--color-fg))`;
const todayISO = () => {
  try { return new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date()); }
  catch { return new Date().toISOString().slice(0, 10); }
};

/* Line icons, drawn here (constant markup, never data) */
const ICON_PATHS = {
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
  piggy: '<path d="M19 9.5c.5-.9.6-2.2.3-3.5-1.4.1-2.6.7-3.3 1.6A9 9 0 0 0 12 7c-4.4 0-8 2.7-8 6 0 1.8 1 3.4 2.6 4.5V20h3v-1.6a10 10 0 0 0 4.8 0V20h3v-2.4c1-.7 1.8-1.5 2.2-2.6H21v-4h-1.6c-.1-.5-.2-1-.4-1.5z"/><path d="M15.5 11.5h.01"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v3"/><path d="M3 5v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 12h-4a2 2 0 0 0 0 4h4z"/>',
  out: '<path d="M7 17 17 7M8.5 7H17v8.5"/>',
  in: '<path d="M17 7 7 17M15.5 17H7V8.5"/>',
  transfer: '<path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>'
};
const icon = (name) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.wallet}</svg>`;
  return t.content.firstChild;
};

/* One fixed color per category, the same as the Categories tab in the sheet, so a category keeps its color everywhere */
const CAT_COLORS = {
  'Groceries': '#22C55E', 'Restaurants & cafés': '#FB923C', 'Rent & housing': '#854D0E', 'Utilities': '#38BDF8',
  'Phone & internet': '#0E7490', 'Transport': '#FACC15', 'Car': '#292524', 'Health': '#DC2626',
  'Shopping': '#EC4899', 'Entertainment': '#A3E635', 'Subscriptions': '#166534', 'Family': '#831843',
  'Education': '#134E4A', 'Travel': '#0D9488', 'Gifts & charity': '#FDA4AF', 'Fees & loans': '#57534E',
  'Other': '#A8A29E', 'Untracked spending': '#D6D3D1',
  'Salary': '#15803D', 'Bonus': '#15803D', 'Other income': '#15803D', 'Transfer': '#78716C'
};
/* Account colors, the same as the sheet's account chips */
const ACC_META = {
  'Current account': {color: '#0284C7', icon: 'card'},
  'Savings': {color: '#059669', icon: 'piggy'},
  'Cash': {color: '#F59E0B', icon: 'cash'}
};
/* Car's near-black would vanish on a dark theme, so it shows as warm grey there */
const DARK_THEME_SWAP = {'Car': '#78716C'};
const isDarkTheme = () => {
  let n = document.querySelector('.ba-card') || document.getElementById('dash-root');
  while (n && n.nodeType === 1) {
    const c = d3.color(getComputedStyle(n).backgroundColor);
    if (c && c.opacity > 0) { const k = c.rgb(); return 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b < 110; }
    n = n.parentElement;
  }
  return false;
};
const catColor = (name, i) => (DARK_THEME_SWAP[name] && isDarkTheme() ? DARK_THEME_SWAP[name] : CAT_COLORS[name]) || dash.colors[(i || 0) % dash.colors.length] || dash.colors[0];
const catChip = (name) => {
  const c = catColor(name, 0);
  const chip = el('span', 'ba-chipcat', name);
  chip.style.background = mix(c, 15);
  chip.style.color = ink(c);
  return chip;
};

/* ---------- Tabs ---------- */
const TABS = ['overview', 'activity', 'planned', 'compare'];
let currentTab = 'overview';
const showTab = (name, opts = {}) => {
  if (!TABS.includes(name)) name = 'overview';
  currentTab = name;
  document.querySelectorAll('[data-tab-section]').forEach((s) => { s.hidden = s.dataset.tabSection !== name; });
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle('is-on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('#goal').forEach((g) => { g.open = false; });
  if (opts.link !== false) dash.setLink(name);
  if (opts.scroll) { const top = document.getElementById('app'); if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({block: 'start'}); }
};
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab, {scroll: true})));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.goto, {scroll: true})));
{ const h = (location.hash || '').slice(1); if (TABS.includes(h) && h !== 'overview') showTab(h, {link: false}); }
window.addEventListener('beforeprint', () => { document.querySelectorAll('[data-tab-section]').forEach((s) => { s.hidden = false; }); });
window.addEventListener('afterprint', () => showTab(currentTab, {link: false}));
document.addEventListener('visibilitychange', () => { if (document.hidden) document.querySelectorAll('#goal').forEach((g) => { g.open = false; }); });

/* ---------- Private amounts: hidden every time the app opens or comes back, shown with the eye button ---------- */
try { if (window.CSS && CSS.registerProperty) CSS.registerProperty({name: '--ba-pfs', syntax: '<length>', inherits: true, initialValue: '16px'}); } catch { /* already registered by the stylesheet */ }
const isMasked = () => { const a = document.getElementById('app'); return !a || a.classList.contains('is-masked'); };
const setMasked = (on) => {
  document.querySelectorAll('#app').forEach((a) => { a.classList.toggle('is-masked', on); });
  document.querySelectorAll('#privacy-toggle').forEach((b) => { b.setAttribute('aria-pressed', on ? 'false' : 'true'); });
};
document.querySelectorAll('#privacy-toggle').forEach((b) => b.addEventListener('click', () => setMasked(!isMasked())));
document.addEventListener('visibilitychange', () => { if (document.hidden) setMasked(true); });
window.addEventListener('pagehide', () => setMasked(true));
setMasked(true);

/* ---------- Refresh everything ---------- */
const BASE_SOURCES = ['today', 'summary', 'settings', 'accounts', 'recurring', 'transactions', 'categories', 'history', 'dayBudgets'];
const AFTER_WRITE = ['transactions', 'recurring', 'summary', 'today', 'accounts', 'categories', 'history'];
document.querySelectorAll('#refresh-all').forEach((b) => b.addEventListener('click', () => { BASE_SOURCES.forEach((id) => dash.refresh(id)); }));

/* ---------- Page-level switches ---------- */
dash.onData(() => {
  document.querySelectorAll('[data-wait]').forEach((e) => { e.classList.toggle('dash-skeleton', dash.data(e.dataset.wait).status === 'loading'); });
  const busy = ['today', 'summary', 'accounts', 'recurring', 'transactions'].some((id) => { const d = dash.data(id); return d.status === 'loading' || d.refreshing; });
  document.querySelectorAll('#refresh-all').forEach((b) => { b.classList.toggle('is-busy', busy); });

  const po = dash.data('paceOutlook');
  const outlook = po.status === 'ok' && Array.isArray(po.data) ? po.data[0] : null;
  const paceOver = !!(outlook && outlook.overBy > 0);
  document.querySelectorAll('#pace-under').forEach((e) => { e.hidden = !outlook || paceOver; });
  document.querySelectorAll('#pace-over').forEach((e) => { e.hidden = !paceOver; });

  const td = dash.data('today');
  const tval = (name) => { const r = td.status === 'ok' ? td.data.find((d) => d.metric === name) : null; return r && typeof r.value === 'number' ? r.value : 0; };
  document.querySelectorAll('#today-over').forEach((e) => { e.hidden = !(td.status === 'ok' && tval('Left for today') < 0); });
  document.querySelectorAll('#today-planned').forEach((e) => { e.hidden = !(td.status === 'ok' && tval('Planned paid today') > 0); });

  const hs = dash.data('history');
  const cycles = hs.status === 'ok' ? hs.data.filter((d) => (d.income || 0) !== 0 || (d.spent || 0) !== 0).length : 0;
  document.querySelectorAll('#history-hint').forEach((e) => { e.hidden = !(hs.status === 'ok' && cycles <= 1); });

  const gl = dash.data('goal');
  const gval = (name) => { const r = gl.status === 'ok' ? gl.data.find((d) => d.metric === name) : null; return r && typeof r.value === 'number' ? r.value : 0; };
  document.querySelectorAll('#goal-short').forEach((e) => { e.hidden = !(gl.status === 'ok' && gval('Short by') > 0); });
  document.querySelectorAll('#goal-ahead').forEach((e) => { e.hidden = !(gl.status === 'ok' && gval('Short by') <= 0); });
  document.querySelectorAll('.goal-bonus-part').forEach((e) => { e.hidden = !(gval('Bonus counted') > 0); });
  const gf = dash.data('goalWithFund');
  const gfr = gf.status === 'ok' && Array.isArray(gf.data) ? gf.data[0] : null;
  document.querySelectorAll('#goalf-short').forEach((e) => { e.hidden = !(gfr && gfr.shortWith > 0); });
  document.querySelectorAll('#goalf-ahead').forEach((e) => { e.hidden = !(gfr && gfr.shortWith <= 0); });

  const cs = dash.data('calendarStats');
  const csr = cs.status === 'ok' && Array.isArray(cs.data) ? cs.data[0] : null;
  document.querySelectorAll('#cal-stats').forEach((e) => { e.hidden = !(csr && csr.finished > 0); });

  const wi = dash.data('whatIf');
  const wir = wi.status === 'ok' && Array.isArray(wi.data) ? wi.data[0] : null;
  document.querySelectorAll('.wi-short').forEach((e) => { e.hidden = !(wir && wir.short > 0); });
  document.querySelectorAll('.wi-ahead').forEach((e) => { e.hidden = !(wir && wir.short <= 0); });
  document.querySelectorAll('.wi-shortf').forEach((e) => { e.hidden = !(wir && wir.shortFund > 0); });
  document.querySelectorAll('.wi-aheadf').forEach((e) => { e.hidden = !(wir && wir.shortFund <= 0); });
  if (!(WI && WI.touched)) document.querySelectorAll('#whatif-range').forEach((i) => { if (document.activeElement !== i) i.value = String(wiUsual()); });
  const ys = dash.data('yearlySummary');
  const ysr = ys.status === 'ok' && Array.isArray(ys.data) ? ys.data[0] : null;
  document.querySelectorAll('#yearly-sum').forEach((e) => { e.hidden = !(ysr && ysr.count > 0); });

  const s = dash.data('summary');
  if (s.status !== 'ok') return;
  const val = (name) => { const r = s.data.find((d) => d.metric === name); return r && typeof r.value === 'number' ? r.value : 0; };
  document.querySelectorAll('#take-over').forEach((e) => { e.hidden = !(val('Left after planned') < 0); });
  const tempOn = val('Temporary budget from day') > 0;
  document.querySelectorAll('#today-temp, #take-temp').forEach((e) => { e.hidden = !tempOn; });
  document.querySelectorAll('.ba-expected').forEach((e) => { e.hidden = !(val('Income still expected') > 0); });
});

/* ---------- Single values ---------- */
const valueDraw = (drawName, source, key, name, format, onValue) => {
  dash.draw(drawName, (e) => {
    const s = dash.data(source);
    if (s.status === 'loading') { e.textContent = '—'; e.classList.add('dash-skeleton'); return; }
    e.classList.remove('dash-skeleton');
    const r = s.status === 'ok' ? s.data.find((d) => d[key] === name) : null;
    const v = r && r.value != null && r.value !== '' ? r.value : null;
    e.textContent = v === null ? '—' : format(v);
    if (onValue) onValue(e, v);
  });
};
const money = (v) => typeof v === 'number' ? fmt2(v) : '—';
const whole = (v) => typeof v === 'number' ? String(Math.round(v)) : '—';
const badIfNeg = (e, v) => e.classList.toggle('is-bad', typeof v === 'number' && v < 0);

valueDraw('t-left', 'today', 'metric', 'Left for today', money, badIfNeg);
valueDraw('t-spent', 'today', 'metric', 'Spent today', money);
valueDraw('t-budget', 'today', 'metric', "Today's budget", money);
valueDraw('t-planned', 'today', 'metric', 'Planned paid today', money);
valueDraw('h-days', 'summary', 'metric', 'Days left', whole);
valueDraw('h-date', 'settings', 'setting', 'Today', (v) => fwday(v));
valueDraw('cycle-start', 'settings', 'setting', 'Cycle start', (v) => fday(v));
valueDraw('cycle-end', 'settings', 'setting', 'Cycle end', (v) => fdayY(v));
valueDraw('m-left', 'summary', 'metric', 'Left after planned', money, badIfNeg);
valueDraw('m-income', 'summary', 'metric', 'Income received', money);
valueDraw('m-expected', 'summary', 'metric', 'Income still expected', money);
valueDraw('m-budget', 'summary', 'metric', 'Total budget', money);
valueDraw('m-savings', 'summary', 'metric', 'Savings target', money);
valueDraw('m-spent', 'summary', 'metric', 'Spent so far', money);
valueDraw('m-planned', 'summary', 'metric', 'Planned payments left', money);
valueDraw('m-daily', 'summary', 'metric', 'Daily allowance', money);

dash.draw('t-bar', (e) => {
  const t = dash.data('today');
  if (t.status === 'loading') { e.replaceChildren(); e.classList.add('dash-skeleton'); return; }
  e.classList.remove('dash-skeleton');
  const get = (n) => { const r = t.status === 'ok' ? t.data.find((d) => d.metric === n) : null; return r && typeof r.value === 'number' ? r.value : null; };
  const spent = get('Spent today'), budget = get("Today's budget");
  if (spent === null || budget === null) { e.replaceChildren(); return; }
  const share = budget > 0 ? Math.min(1, Math.max(0, spent / budget)) : (spent > 0 ? 1 : 0);
  const fill = el('div', 'ba-hero-fill' + (spent > budget ? ' is-over' : ''));
  fill.style.width = `${share * 100}%`;
  e.replaceChildren(fill);
});

const calcValue = (drawName, source, field, format) => {
  dash.draw(drawName, (e) => {
    const c = dash.data(source);
    if (c.status === 'loading') { e.textContent = '—'; e.classList.add('dash-skeleton'); return; }
    e.classList.remove('dash-skeleton');
    const r = c.status === 'ok' && Array.isArray(c.data) ? c.data[0] : (c.status === 'ok' ? c.data : null);
    const v = field ? (r ? r[field] : null) : r;
    e.textContent = v == null ? '—' : format(v);
  });
};
calcValue('acc-total', 'accountsTotal', null, money);
calcValue('over', 'overBudget', null, money);
calcValue('pace-rate', 'pace', 'dailyPace', money);
calcValue('pace-end', 'paceOutlook', 'projectedEnd', money);
calcValue('pace-over', 'paceOutlook', 'overBy', money);
calcValue('pace-under', 'paceOutlook', 'underBy', money);
calcValue('pace-enddate', 'paceOutlook', 'endDate', fday);
calcValue('pace-cross', 'paceOutlook', 'crossDate', fday);
calcValue('unpaid-n', 'plannedCount', 'unpaid', whole);
calcValue('paid-n', 'plannedCount', 'paid', whole);
calcValue('total-n', 'plannedCount', 'total', whole);

/* ---------- Accounts ---------- */
dash.draw('acc-cards', (box) => {
  const r = dash.data('accounts');
  if (r.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (r.status !== 'ok') { box.replaceChildren(el('p', 'ba-empty', failText(r.status, 'Balances'))); return; }
  if (!r.data.length) { box.replaceChildren(el('p', 'ba-empty', 'No accounts yet.')); return; }
  box.replaceChildren(...r.data.map((d) => {
    const meta = ACC_META[d.account] || {color: '#57534E', icon: 'wallet'};
    const card = el('div', 'ba-acc');
    const ic = el('span', 'ba-acc-icon');
    ic.style.color = meta.color;
    ic.style.background = mix(meta.color, 15);
    ic.append(icon(meta.icon));
    const bal = el('p', 'ba-acc-bal' + (typeof d.balance === 'number' && d.balance < 0 ? ' is-bad' : ''));
    bal.append(mark(el('span', 'ba-sens', d.balance === null ? '—' : fmt2(d.balance)), 'accounts', 'balance', `account=${enc(d.account)}`));
    card.append(ic, el('p', 'ba-acc-name', d.account), bal);
    return card;
  }));
});

/* ---------- Planned payments, with Mark paid ---------- */
const PAY = {open: null, amount: '', account: 'Current account', focus: false, state: {}};
const redrawBills = () => { dash.draw('next-bills'); dash.draw('planned-list'); dash.draw('write-note'); };

let WRITE = 'on';

async function logPayment(d) {
  const name = d.name;
  const amount = Math.round(Number(String(PAY.amount).replace(/\s/g, '').replace(',', '.')) * 100) / 100;
  if (!(amount > 0)) { PAY.state[name] = {kind: 'error', msg: 'Enter the amount you paid.'}; redrawBills(); return; }
  const account = ACCOUNTS.includes(PAY.account) ? PAY.account : 'Current account';
  PAY.state[name] = {kind: 'saving'};
  redrawBills();
  /* Reuse the subcategory used the last time this payment was logged */
  const tx = dash.data('transactions');
  const prev = tx.status === 'ok' ? tx.data.filter((t) => t.recurringItem === name && t.subcategory).sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))[0] : null;
  try {
    const res = await MB.api.write('add', {tx: {type: 'Expense', amount, category: d.category || 'Other', account, note: name, recurringItem: name, subcategory: prev ? prev.subcategory : ''}});
    PAY.open = null;
    PAY.state[name] = res.duplicate
      ? {kind: 'done', msg: `Already logged on ${fday(res.date)}, so nothing was added.`}
      : {kind: 'done', msg: `Logged ${fmt2(amount)} MAD from ${account}.`};
    if (!res.duplicate && window.MBLog) MBLog.confirmToast('Logged');
  } catch (e) {
    PAY.state[name] = {kind: 'error', msg: e.message};
  }
  redrawBills();
}

const payForm = (d) => {
  const st = PAY.state[d.name];
  const saving = !!(st && st.kind === 'saving');
  const f = el('form', 'ba-payform');
  f.setAttribute('aria-label', `Log the payment for ${d.name}`);
  const amtField = el('label', 'ba-field');
  const amt = el('input', 'ba-input');
  amt.type = 'number'; amt.inputMode = 'decimal'; amt.step = '0.01'; amt.min = '0'; amt.value = PAY.amount; amt.disabled = saving;
  amt.addEventListener('input', () => { PAY.amount = amt.value; });
  amtField.append(el('span', 'ba-field-k', 'Amount paid (MAD)'), amt);
  const accField = el('label', 'ba-field');
  const sel = el('select', 'dash-select ba-select');
  ACCOUNTS.forEach((a) => sel.append(new Option(a, a)));
  sel.value = PAY.account; sel.disabled = saving;
  sel.addEventListener('change', () => { PAY.account = sel.value; });
  accField.append(el('span', 'ba-field-k', 'Paid from'), sel);
  const note = el('p', 'ba-payform-note', `Adds an expense dated today (${fday(todayISO())}) to your Transactions tab, linked to "${d.name}".`);
  const msg = el('p', 'ba-payform-msg' + (st && st.kind === 'error' ? ' is-bad' : ''), st && st.msg ? st.msg : '');
  msg.hidden = !(st && st.msg);
  msg.setAttribute('role', 'status');
  const actions = el('div', 'ba-payform-actions');
  const cancel = el('button', 'ba-btn ba-btn-ghost', 'Cancel');
  cancel.type = 'button'; cancel.disabled = saving;
  cancel.addEventListener('click', () => { PAY.open = null; delete PAY.state[d.name]; redrawBills(); });
  const ok = el('button', 'ba-btn ba-btn-primary', saving ? 'Saving…' : 'Log payment');
  ok.type = 'submit'; ok.disabled = saving;
  actions.append(cancel, ok);
  f.addEventListener('submit', (ev) => { ev.preventDefault(); if (!PAY.state[d.name] || PAY.state[d.name].kind !== 'saving') logPayment(d); });
  f.append(amtField, accField, note, msg, actions);
  if (PAY.focus) { PAY.focus = false; requestAnimationFrame(() => { amt.focus(); amt.select(); }); }
  return f;
};

const payButton = (d) => {
  if (WRITE === 'off') return el('span', 'ba-pill', d.status === 'Overdue' ? 'Unpaid' : 'Planned');
  const b = el('button', 'ba-btn ba-btn-paid', 'Mark paid');
  b.type = 'button';
  b.disabled = PAY.open === d.name;
  b.setAttribute('aria-expanded', PAY.open === d.name ? 'true' : 'false');
  b.addEventListener('click', () => {
    PAY.open = d.name;
    PAY.amount = d.planned != null ? String(d.planned) : '';
    PAY.account = ACCOUNTS.includes(d.account) ? d.account : 'Current account';
    PAY.focus = true;
    delete PAY.state[d.name];
    redrawBills();
  });
  return b;
};

const billItem = (d, full) => {
  const wrap = el('div', 'ba-billwrap');
  const row = el('div', 'ba-bill');
  const isIncome = d.type === 'Income';
  const paid = d.status === 'Paid';
  const overdue = d.status === 'Overdue';
  const where = `name=${enc(d.name)}`;
  let lead;
  if (full) {
    lead = el('span', 'ba-check' + (paid ? ' is-paid' : overdue ? ' is-overdue' : ''));
    if (paid) lead.append(icon('check'));
  } else {
    lead = el('span', 'ba-bill-dot');
    lead.style.background = catColor(d.category, 0);
  }
  const mid = el('div', 'ba-bill-mid');
  const top = el('div', 'ba-bill-top');
  top.append(el('span', 'ba-bill-name' + (paid ? ' is-done' : ''), d.name));
  if (full && d.category) top.append(catChip(d.category));
  const sub = el('p', 'ba-bill-sub');
  sub.append(`${isIncome ? 'Payday' : 'Due'} ${d.due ? fday(d.due) : '—'}`);
  if (!full) {
    const a = mark(el('span', null, d.planned === null ? '—' : fmt2(d.planned)), 'plannedItems', 'planned', where);
    sub.append(' · ', a, ' MAD');
  } else if (d.account) sub.append(` · ${d.account}`);
  if (overdue) sub.append(' ', el('span', 'ba-tag is-bad', 'Overdue'));
  mid.append(top, sub);
  if (full && paid && !isIncome && d.paid !== null && (d.under > 0 || d.over > 0)) {
    const v = el('p', 'ba-bill-var ' + (d.under > 0 ? 'is-ok' : 'is-warn'));
    const n = mark(el('span', null, fmt2(d.under > 0 ? d.under : d.over)), 'plannedItems', d.under > 0 ? 'under' : 'over', where);
    const est = mark(el('span', null, d.planned === null ? '—' : fmt2(d.planned)), 'plannedItems', 'planned', where);
    v.append(d.under > 0 ? 'Saved ' : '', n, d.under > 0 ? ' MAD vs the ' : ' MAD over the ', est, ' estimate');
    mid.append(v);
  }
  const right = el('div', 'ba-bill-right');
  if (full) {
    const showPaid = paid && d.paid !== null;
    const amt = el('span', 'ba-bill-amt' + (isIncome ? ' is-ok' : ''));
    const n = mark(el('span', isIncome ? 'ba-sens' : null, (showPaid ? d.paid : d.planned) === null ? '—' : fmt2(showPaid ? d.paid : d.planned)), 'plannedItems', showPaid ? 'paid' : 'planned', where);
    amt.append(isIncome ? '+' : '', n);
    right.append(amt);
  }
  if (paid) right.append(el('span', 'ba-pill is-good', `${isIncome ? 'Received' : 'Paid'}${d.paidDate ? ' ' + fday(d.paidDate) : ''}`));
  else if (isIncome) right.append(el('span', 'ba-pill', 'Expected'));
  else right.append(payButton(d));
  row.append(lead, mid, right);
  wrap.append(row);

  const st = PAY.state[d.name];
  if (st && st.kind === 'done') {
    if (paid) delete PAY.state[d.name];
    else wrap.append(el('p', 'ba-status is-ok', st.msg));
  }
  if (!paid && !isIncome && PAY.open === d.name && WRITE !== 'off') wrap.append(payForm(d));
  else if (st && st.kind === 'error' && PAY.open !== d.name) wrap.append(el('p', 'ba-status is-bad', st.msg));
  return wrap;
};

dash.draw('next-bills', (box) => {
  const c = dash.data('plannedItems');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok') { box.replaceChildren(el('p', 'ba-empty', failText(c.status, 'Planned payments'))); return; }
  const items = c.data.filter((d) => d.type === 'Expense' && (d.status === 'Planned' || d.status === 'Overdue' || (PAY.state[d.name] && PAY.state[d.name].kind === 'done'))).slice(0, 3);
  if (!items.length) { box.replaceChildren(el('p', 'ba-empty', 'Everything planned for this cycle is paid.')); return; }
  box.replaceChildren(...items.map((d) => billItem(d, false)));
});

dash.draw('planned-list', (box) => {
  const c = dash.data('plannedItems');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok') { box.replaceChildren(el('p', 'ba-empty', failText(c.status, 'Planned payments'))); return; }
  if (!c.data.length) { box.replaceChildren(el('p', 'ba-empty', 'No planned payments yet. Add them on the Recurring tab of your sheet.')); return; }
  box.replaceChildren(...c.data.map((d) => billItem(d, true)));
});

dash.draw('write-note', (p) => {
  p.textContent = 'Mark paid adds an expense dated today to the Transactions tab, linked to that payment, so the sheet and this page both show it as paid. You can change the amount and account first.';
});

/* ---------- Activity ---------- */
const ACT = {q: '', acc: '', type: '', date: ''};
const actRows = () => {
  const r = dash.data('transactions');
  if (r.status !== 'ok') return null;
  const q = ACT.q.trim().toLowerCase();
  return r.data.filter((d) => d.date
    && (!ACT.acc || d.account === ACT.acc || d.toAccount === ACT.acc)
    && (!ACT.type || d.type === ACT.type)
    && (!ACT.date || d.date === ACT.date)
    && (!q || [d.note, d.category, d.subcategory, d.account, d.toAccount, d.recurringItem, d.type].some((s) => String(s || '').toLowerCase().includes(q))))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (Number(b.id) || 0) - (Number(a.id) || 0));
};
const redrawActivity = () => { dash.draw('activity'); dash.draw('act-count'); };
document.querySelectorAll('#act-q').forEach((inp) => inp.addEventListener('input', () => { ACT.q = inp.value; redrawActivity(); }));
const chipGroup = (attr, key) => {
  document.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', () => {
    ACT[key] = b.getAttribute(attr);
    document.querySelectorAll(`[${attr}]`).forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    redrawActivity();
  }));
};
chipGroup('data-acc', 'acc');
chipGroup('data-type', 'type');

dash.draw('act-count', (e) => {
  const rows = actRows();
  e.textContent = rows === null ? '' : `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`;
});

const txRow = (d) => {
  const row = el('div', 'ba-tx');
  const isT = d.type === 'Transfer', isI = d.type === 'Income';
  const color = isT ? '#78716C' : catColor(d.category, 0);
  const ic = el('span', 'ba-tx-icon');
  ic.style.color = ink(color);
  ic.style.background = mix(color, 15);
  ic.append(icon(isT ? 'transfer' : isI ? 'in' : 'out'));
  const mid = el('div', 'ba-tx-mid');
  mid.append(el('p', 'ba-tx-title', d.note || d.category || d.type || '—'));
  const meta = el('div', 'ba-tx-meta');
  if (!isT && d.category) meta.append(catChip(d.category));
  meta.append(el('span', null, isT ? `${d.account} → ${d.toAccount || '—'}` : d.account));
  if (d.recurringItem) { const rc = el('span', 'ba-chiprec'); rc.append(icon('repeat'), d.recurringItem); meta.append(rc); }
  mid.append(meta);
  const amt = el('p', 'ba-tx-amt' + (isI ? ' is-ok' : isT ? ' is-muted' : ''));
  const n = mark(el('span', isI ? 'ba-sens' : null, d.amount === null ? '—' : fmt2(d.amount)), 'transactions', 'amount', `id=${enc(d.id)}`);
  amt.append(isI ? '+' : isT ? '' : '−', n);
  row.append(ic, mid, amt);
  row.classList.add('is-tap');
  row.tabIndex = 0;
  row.setAttribute('role', 'button');
  row.setAttribute('aria-label', `Change ${d.note || d.category || d.type}`);
  const open = () => { if (window.MBLog) MBLog.openEdit(d); };
  row.addEventListener('click', open);
  row.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') open(); });
  return row;
};

dash.draw('activity', (box) => {
  const r = dash.data('transactions');
  if (r.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (r.status !== 'ok') { box.replaceChildren(el('p', 'ba-empty', failText(r.status, 'Transactions'))); return; }
  const rows = actRows() || [];
  if (!rows.length) { box.replaceChildren(el('p', 'ba-empty', r.data.length ? 'Nothing matches these filters.' : 'No transactions yet. Tap + to log one.')); return; }
  const today = todayISO();
  const yest = d3.utcFormat('%Y-%m-%d')(d3.utcDay.offset(parseISO(today) || new Date(), -1));
  const groups = d3.groups(rows, (d) => d.date);
  box.replaceChildren(...groups.map(([date, items]) => {
    const day = el('div', 'ba-day');
    const h = el('h3', 'ba-day-head');
    h.append(el('span', null, date === today ? 'Today' : date === yest ? 'Yesterday' : fwday(date)), el('span', 'ba-day-sub', fdayY(date)));
    const card = el('div', 'ba-txcard');
    card.append(...items.map(txRow));
    day.append(h, card);
    return day;
  }));
});

/* ---------- Spending chart ---------- */
dash.draw('spend-chart', (box) => {
  const c = dash.data('spendCurve');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  const note = (text) => box.replaceChildren(el('p', 'ba-empty', text));
  if (c.status !== 'ok') { note(failText(c.status, 'The spending chart')); return; }
  const rows = Array.isArray(c.data) ? c.data : [];
  if (!rows.length) { note('Nothing to chart yet for this cycle.'); return; }

  const pts = rows.map((r) => ({date: parseISO(r.date), spent: r.spent, projected: r.projected, atPace: r.atPace, budget: r.budget})).filter((d) => d.date);
  const W = Math.max(260, box.clientWidth);
  const H = 240;
  const m = {top: 18, right: 18, bottom: 26, left: 40};
  const x = d3.scaleUtc().domain(d3.extent(pts, (d) => d.date)).range([m.left, W - m.right]);
  const ymax = d3.max(pts, (d) => Math.max(d.budget || 0, d.spent || 0, d.projected || 0, d.atPace || 0)) || 1;
  const paceColor = dash.colors[2] || dash.colors[0];
  const y = d3.scaleLinear().domain([0, ymax * 1.08]).nice().range([H - m.bottom, m.top]);
  const kfmt = (v) => (v >= 1000 ? d3.format('.3~g')(v / 1000) + 'k' : String(v));
  const fd = d3.utcFormat('%a %-d %b');

  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Running total of spending this cycle, then planned payments ahead and a projection at the current daily pace, compared with the budget after savings');
  const yt = y.ticks(4);
  svg.append('g').selectAll('line').data(yt).join('line')
    .attr('x1', m.left).attr('x2', W - m.right).attr('y1', (d) => y(d)).attr('y2', (d) => y(d))
    .style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').attr('class', 'ba-axis').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).tickValues(yt).tickFormat(kfmt).tickSize(0).tickPadding(6))
    .call((g) => g.select('.domain').remove());
  const nx = Math.max(2, Math.min(6, Math.floor((W - m.left - m.right) / 85)));
  svg.append('g').attr('class', 'ba-axis').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).ticks(nx).tickFormat(d3.utcFormat('%-d %b')).tickSizeOuter(0))
    .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)'))
    .call((g) => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-axis)'));

  const budget = pts[0].budget;
  if (budget > 0) {
    svg.append('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', y(budget)).attr('y2', y(budget))
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-width', 1.5).style('stroke-dasharray', '2 3');
  }
  const last = pts.filter((d) => d.spent != null).pop();
  if (last) {
    const tx = x(last.date);
    svg.append('line').attr('x1', tx).attr('x2', tx).attr('y1', m.top).attr('y2', H - m.bottom).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('class', 'ba-ctext').attr('x', tx).attr('y', m.top - 6).attr('text-anchor', 'middle').text('Today');
  }
  const line = (key) => d3.line().defined((d) => d[key] != null).x((d) => x(d.date)).y((d) => y(d[key]));
  svg.append('path').datum(pts).attr('fill', 'none').style('stroke', dash.colors[1]).style('stroke-width', 2).style('stroke-dasharray', '5 4').attr('d', line('projected'));

  /* Projection at the current daily pace: its normal color under the budget line, critical above it */
  const paceD = line('atPace')(pts);
  const paceLine = (sel) => sel.attr('fill', 'none').style('stroke-width', 2.5).style('stroke-dasharray', '0.5 5').style('stroke-linecap', 'round').attr('d', paceD);
  if (paceD && budget > 0) {
    const yb = y(budget);
    const uid = 'ba-pace-' + Math.random().toString(36).slice(2, 8);
    const defs = svg.append('defs');
    defs.append('clipPath').attr('id', uid + '-in').append('rect').attr('x', 0).attr('y', yb).attr('width', W).attr('height', Math.max(0, H - yb));
    defs.append('clipPath').attr('id', uid + '-out').append('rect').attr('x', 0).attr('y', -H).attr('width', W).attr('height', Math.max(0, yb + H));
    svg.append('path').call(paceLine).attr('clip-path', `url(#${uid}-in)`).style('stroke', paceColor);
    svg.append('path').call(paceLine).attr('clip-path', `url(#${uid}-out)`).style('stroke', 'var(--cds-chart-status-critical)');
    const paceRows = pts.filter((d) => d.atPace != null);
    const ci = paceRows.findIndex((d) => d.atPace > budget);
    if (ci >= 0) {
      const c1 = paceRows[ci], c0 = ci > 0 ? paceRows[ci - 1] : null;
      let cx = x(c1.date), cy = y(c1.atPace);
      if (c0 && c1.atPace !== c0.atPace) {
        const f = (budget - c0.atPace) / (c1.atPace - c0.atPace);
        cx = x(c0.date) + f * (x(c1.date) - x(c0.date));
        cy = yb;
      }
      svg.append('circle').attr('cx', cx).attr('cy', cy).attr('r', 4.5).style('fill', 'var(--cds-chart-status-critical)').style('stroke', 'var(--color-panel)').style('stroke-width', 2);
      const label = `Over budget ~${fday(d3.utcFormat('%Y-%m-%d')(c1.date))}`;
      const fitsLeft = cx - 8 - label.length * 6.3 >= m.left;
      svg.append('text').attr('class', 'ba-ctext').attr('x', fitsLeft ? cx - 8 : cx + 8).attr('y', cy - 8).attr('text-anchor', fitsLeft ? 'end' : 'start').text(label);
    }
  } else if (paceD) {
    svg.append('path').call(paceLine).style('stroke', paceColor);
  }
  const endPt = pts[pts.length - 1];
  if (endPt && endPt.atPace != null) {
    const endOver = budget > 0 && endPt.atPace > budget;
    svg.append('circle').attr('cx', x(endPt.date)).attr('cy', y(endPt.atPace)).attr('r', 4).style('fill', endOver ? 'var(--cds-chart-status-critical)' : paceColor);
    svg.append('text').attr('class', 'ba-ctext').attr('x', x(endPt.date) - 8).attr('y', y(endPt.atPace) - 8).attr('text-anchor', 'end').text(`≈ ${kfmt(Math.round(endPt.atPace))}`);
  }
  svg.append('path').datum(pts).attr('fill', 'none').style('stroke', dash.colors[0]).style('stroke-width', 2.5).attr('d', line('spent'));
  if (last) svg.append('circle').attr('cx', x(last.date)).attr('cy', y(last.spent)).attr('r', 3.5).style('fill', dash.colors[0]);

  const guide = svg.append('line').attr('y1', m.top).attr('y2', H - m.bottom).style('stroke', 'var(--cds-chart-axis)').style('opacity', 0);
  const dotA = svg.append('circle').attr('r', 4).style('fill', dash.colors[0]).style('opacity', 0);
  const dotB = svg.append('circle').attr('r', 4).style('fill', dash.colors[1]).style('opacity', 0);
  const dotC = svg.append('circle').attr('r', 4).style('fill', paceColor).style('opacity', 0);
  const tip = el('div', 'ba-tip');
  tip.hidden = true;
  const hide = () => { tip.hidden = true; guide.style('opacity', 0); dotA.style('opacity', 0); dotB.style('opacity', 0); dotC.style('opacity', 0); };
  const show = (ev) => {
    const [px] = d3.pointer(ev, svg.node());
    const i = d3.bisector((d) => d.date).center(pts, x.invert(px));
    const d = pts[i];
    if (!d) return;
    const cx = x(d.date);
    guide.attr('x1', cx).attr('x2', cx).style('opacity', 1);
    if (d.spent != null) dotA.attr('cx', cx).attr('cy', y(d.spent)).style('opacity', 1); else dotA.style('opacity', 0);
    if (d.projected != null) dotB.attr('cx', cx).attr('cy', y(d.projected)).style('opacity', 1); else dotB.style('opacity', 0);
    if (d.atPace != null) dotC.attr('cx', cx).attr('cy', y(d.atPace)).style('opacity', 1).style('fill', d.budget > 0 && d.atPace > d.budget ? 'var(--cds-chart-status-critical)' : paceColor); else dotC.style('opacity', 0);
    const lines = [[fd(d.date), 'ba-tip-date']];
    if (d.spent != null) lines.push([`Spent: ${fmt2(d.spent)} MAD`]);
    if (d.projected != null) lines.push([`With planned: ${fmt2(d.projected)} MAD`]);
    if (d.atPace != null) lines.push([`At current pace: ${fmt2(d.atPace)} MAD`]);
    if (!isMasked()) lines.push([`Budget: ${fmt2(d.budget)} MAD`]);
    tip.replaceChildren(...lines.map(([t, cls]) => el('div', cls || null, t)));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    let left = cx + 12;
    if (left + tw > W) left = cx - tw - 12;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${m.top}px`;
  };
  svg.append('rect').attr('x', m.left).attr('y', m.top).attr('width', Math.max(0, W - m.left - m.right)).attr('height', H - m.top - m.bottom)
    .style('fill', 'transparent').style('touch-action', 'pan-y')
    .on('pointermove', show).on('pointerdown', show).on('pointerleave', hide);
  box.replaceChildren(svg.node(), tip);
});
document.querySelectorAll('[data-swatch]').forEach((e) => { e.style.borderTopColor = dash.colors[Number(e.dataset.swatch)] || dash.colors[0]; });

/* ---------- Compare: allocation ---------- */
const ALLOC_COLORS = {'Savings': '#0284C7', 'Spent': '#F43F5E', 'Planned': '#F59E0B', 'Free': '#10B981', 'Over budget': 'var(--cds-chart-status-critical)'};
dash.draw('alloc-bar', (box) => {
  const c = dash.data('allocation');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok' || !Array.isArray(c.data)) { box.replaceChildren(); return; }
  const total = d3.sum(c.data, (d) => d.amount) || 1;
  box.setAttribute('aria-label', c.data.map((d) => `${d.part} ${fpct(d.share)}%`).join(', '));
  box.replaceChildren(...c.data.filter((d) => d.amount > 0).map((d) => {
    const seg = el('span');
    seg.style.width = `${(d.amount / total) * 100}%`;
    seg.style.background = ALLOC_COLORS[d.part] || dash.colors[0];
    return seg;
  }));
});
dash.draw('alloc-legend', (box) => {
  const c = dash.data('allocation');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok' || !Array.isArray(c.data)) { box.replaceChildren(el('p', 'ba-empty', failText(c.status, 'The breakdown'))); return; }
  box.replaceChildren(...c.data.map((d) => {
    const where = `part=${enc(d.part)}`;
    const tile = el('div', 'ba-alloc');
    const dot = el('span', 'ba-dot');
    dot.style.background = ALLOC_COLORS[d.part] || dash.colors[0];
    const name = el('span', 'ba-alloc-name');
    name.append(el('span', null, d.part));
    const amt = el('span', 'ba-alloc-amt');
    amt.append(mark(el('span', 'ba-sens', fmt2(d.amount)), 'allocation', 'amount', where), ' MAD');
    name.append(amt);
    const pct = el('span', 'ba-alloc-pct');
    pct.append(mark(el('span', null, fpct(d.share)), 'allocation', 'share', where), '%');
    tile.append(dot, name, pct);
    return tile;
  }));
});

/* ---------- Compare: categories ---------- */
dash.draw('cat-bars', (box) => {
  const c = dash.data('categoryShares');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok') { box.replaceChildren(el('p', 'ba-empty', failText(c.status, 'Category totals'))); return; }
  const rows = Array.isArray(c.data) ? c.data : [];
  if (!rows.length) { box.replaceChildren(el('p', 'ba-empty', 'No spending logged yet this cycle. Tap + to log what you spend.')); return; }
  const max = d3.max(rows, (d) => d.amount) || 1;
  box.replaceChildren(...rows.map((d, i) => {
    const color = catColor(d.category, i);
    const where = `category=${enc(d.category)}`;
    const row = el('div');
    const top = el('div', 'ba-bar-top');
    const label = el('span', 'ba-bar-name');
    const dot = el('span', 'ba-dot');
    dot.style.background = color;
    label.append(dot, el('span', null, d.category));
    const val = el('span', 'ba-bar-val');
    const pct = el('span', 'ba-bar-pct');
    pct.append(mark(el('span', null, fpct(d.share)), 'categoryShares', 'share', where), '%');
    val.append(mark(el('span', null, fmt2(d.amount)), 'categoryShares', 'amount', where), pct);
    top.append(label, val);
    const track = el('div', 'ba-bar-track');
    const fill = el('div', 'ba-bar-fill');
    fill.style.width = `${Math.max(2, (d.amount / max) * 100)}%`;
    fill.style.background = color;
    track.append(fill);
    row.append(top, track);
    return row;
  }));
});

dash.draw('cat-donut', (box) => {
  const c = dash.data('categoryShares');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok') { box.replaceChildren(); return; }
  const rows = Array.isArray(c.data) ? c.data : [];
  const S = 180, R = S / 2, r0 = R - 28;
  const total = d3.sum(rows, (d) => d.amount);
  const svg = d3.create('svg').attr('width', S).attr('height', S).attr('viewBox', `${-R} ${-R} ${S} ${S}`).attr('role', 'img')
    .attr('aria-label', rows.length ? `Donut chart of this cycle's spending by category: ${rows.map((d) => `${d.category} ${fpct(d.share)}%`).join(', ')}` : 'No spending logged yet this cycle');
  svg.append('circle').attr('r', (R + r0) / 2).attr('fill', 'none').style('stroke', 'var(--cds-chart-grid)').style('stroke-width', R - r0);
  const arcs = d3.pie().sort(null).value((d) => d.amount).padAngle(rows.length > 1 ? 0.02 : 0)(rows);
  const arc = d3.arc().innerRadius(r0).outerRadius(R).cornerRadius(3);
  const arcOn = d3.arc().innerRadius(r0 - 2).outerRadius(R + 4).cornerRadius(3);
  const slices = svg.append('g').selectAll('path').data(arcs).join('path')
    .attr('d', arc).style('fill', (d, i) => catColor(d.data.category, i)).style('cursor', 'default');
  svg.append('text').attr('class', 'ba-dtotal').attr('text-anchor', 'middle').attr('y', 2).text(fmt2(total));
  svg.append('text').attr('class', 'ba-dlabel').attr('text-anchor', 'middle').attr('y', 20).text('MAD spent');
  const tip = el('div', 'ba-tip');
  tip.hidden = true;
  const hide = () => { tip.hidden = true; slices.attr('d', arc); };
  const show = (ev, d) => {
    slices.attr('d', (s) => (s === d ? arcOn(s) : arc(s)));
    tip.replaceChildren(el('div', null, d.data.category), el('div', 'ba-tip-date', `${fmt2(d.data.amount)} MAD · ${fpct(d.data.share)}%`));
    tip.hidden = false;
    const [px, py] = d3.pointer(ev, box);
    const tw = tip.offsetWidth;
    let left = px + 12;
    if (left + tw > box.clientWidth + 60) left = px - tw - 12;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(0, py - 10)}px`;
  };
  slices.on('pointermove', show).on('pointerdown', show).on('pointerleave', hide);
  box.replaceChildren(svg.node(), tip);
});

/* ---------- Compare: month over month ---------- */
dash.draw('history', (tb) => {
  const r = dash.data('history');
  const msgRow = (text) => { const tr = el('tr'); const td = el('td', 'is-muted', text); td.colSpan = 4; tr.append(td); return tr; };
  if (r.status === 'loading') { tb.replaceChildren(); return; }
  if (r.status !== 'ok') { tb.replaceChildren(msgRow(failText(r.status, 'Past cycles'))); return; }
  const rows = r.data.filter((d) => (d.income || 0) !== 0 || (d.spent || 0) !== 0);
  if (!rows.length) { tb.replaceChildren(msgRow('Your first cycle is in progress.')); return; }
  tb.replaceChildren(...rows.map((d) => {
    const tr = el('tr');
    tr.dataset.key = enc(d.cycleStart);
    const netCls = 'num' + (d.net === null ? '' : d.net < 0 ? ' is-bad' : ' is-ok');
    const privCell = (cls, v) => { const td = el('td', cls); td.append(el('span', 'ba-sens', v === null ? '—' : fmt2(v))); return td; };
    tr.append(el('td', 'nowrap', fday(d.cycleStart)), privCell('num', d.income), el('td', 'num', d.spent === null ? '—' : fmt2(d.spent)), privCell(netCls, d.net));
    return tr;
  }));
});

/* ---------- Savings goal ---------- */
const textValue = (v) => String(v);
valueDraw('g-name', 'goal', 'metric', 'Goal name', textValue);
valueDraw('g-date', 'goal', 'metric', 'Goal date', (v) => fdayY(v));
valueDraw('g-saved', 'goal', 'metric', 'Saved so far', money);
valueDraw('g-amount', 'goal', 'metric', 'Goal amount', money);
valueDraw('g-togo', 'goal', 'metric', 'Still to go', money);
valueDraw('g-paydays', 'goal', 'metric', 'Paydays left before goal', whole);
valueDraw('g-monthly', 'goal', 'metric', 'Monthly saving', money);
valueDraw('g-bonus', 'goal', 'metric', 'Bonus counted', money);
valueDraw('g-proj', 'goal', 'metric', 'Projected by goal date', money);
valueDraw('g-short', 'goal', 'metric', 'Short by', money);
valueDraw('g-ahead', 'goal', 'metric', 'Ahead by', money);
calcValue('g-pct', 'goalProgress', 'share', fpct);
/* Optional retirement fund: off every time the goal opens, switched on by hand */
let GOAL_FUND = false;
const applyFundMode = () => {
  document.querySelectorAll('[data-mode="base"]').forEach((e) => { e.hidden = GOAL_FUND; });
  document.querySelectorAll('[data-mode="fund"]').forEach((e) => { e.hidden = !GOAL_FUND; });
  document.querySelectorAll('#goal-fund-toggle').forEach((c) => { c.checked = GOAL_FUND; c.setAttribute('aria-checked', GOAL_FUND ? 'true' : 'false'); });
  dash.draw('g-bar');
};
document.querySelectorAll('#goal-fund-toggle').forEach((c) => c.addEventListener('change', () => { GOAL_FUND = c.checked; applyFundMode(); }));
document.querySelectorAll('#goal').forEach((g) => g.addEventListener('toggle', () => { if (!g.open && GOAL_FUND) { GOAL_FUND = false; applyFundMode(); } }));

dash.draw('g-bar', (e) => {
  const c = dash.data('goalProgress');
  const f = GOAL_FUND ? dash.data('goalWithFund') : null;
  if (c.status === 'loading' || (f && f.status === 'loading')) { e.replaceChildren(); e.classList.add('dash-skeleton'); return; }
  e.classList.remove('dash-skeleton');
  const r = c.status === 'ok' && Array.isArray(c.data) ? c.data[0] : null;
  if (!r) { e.replaceChildren(); return; }
  const fill = el('div', 'ba-goal-fill');
  fill.style.width = `${Math.max(0, Math.min(100, r.share))}%`;
  const parts = [fill];
  const fr = f && f.status === 'ok' && Array.isArray(f.data) ? f.data[0] : null;
  if (fr && fr.shareFund > 0) {
    const fund = el('div', 'ba-goal-fill is-fund');
    fund.style.width = `${Math.max(0, Math.min(100 - r.share, fr.shareFund))}%`;
    parts.push(fund);
  }
  e.replaceChildren(...parts);
});
valueDraw('g-fund', 'goal', 'metric', 'Retirement fund (optional)', money);
calcValue('g-pct2', 'goalWithFund', 'shareWith', fpct);
calcValue('gf-saved', 'goalWithFund', 'savedWith', money);
calcValue('gf-togo', 'goalWithFund', 'toGoWith', money);
calcValue('gf-proj', 'goalWithFund', 'projectedWith', money);
calcValue('gf-short', 'goalWithFund', 'shortWith', money);
calcValue('gf-ahead', 'goalWithFund', 'aheadWith', money);

/* ---------- Day-by-day calendar (Activity tab) ---------- */
const compact = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(Math.round(v)));
const pickDay = (date) => { ACT.date = date; dash.draw('cal-grid'); dash.draw('cal-detail'); redrawActivity(); };
calcValue('c-on', 'calendarStats', 'onBudget', whole);
calcValue('c-fin', 'calendarStats', 'finished', whole);
calcValue('c-streak', 'calendarStats', 'streak', whole);
dash.draw('c-streak-unit', (e) => {
  const c = dash.data('calendarStats');
  const r = c.status === 'ok' && Array.isArray(c.data) ? c.data[0] : null;
  e.textContent = r && r.streak === 1 ? 'day' : 'days';
});

dash.draw('cal-grid', (box) => {
  const c = dash.data('dailyBudget');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  const rows = c.status === 'ok' && Array.isArray(c.data) ? c.data : [];
  if (!rows.length) { box.replaceChildren(el('p', 'ba-empty', c.status === 'ok' ? 'No days to show yet.' : failText(c.status, 'The calendar'))); return; }
  const first = parseISO(rows[0].date);
  const lead = first ? (first.getUTCDay() + 6) % 7 : 0;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(el('span', 'ba-daycell is-blank'));
  rows.forEach((d, i) => {
    const dt = parseISO(d.date);
    const label = dt ? (i === 0 || dt.getUTCDate() === 1 ? d3.utcFormat('%-d %b')(dt) : String(dt.getUTCDate())) : '';
    const future = d.status === 'future';
    const cell = el(future ? 'span' : 'button', 'ba-daycell');
    const over = !future && d.spent > d.budget + 0.004;
    cell.classList.add(future ? 'is-future' : over ? 'is-over' : 'is-under');
    if (d.status === 'today') cell.classList.add('is-today');
    if (ACT.date === d.date) cell.classList.add('is-selected');
    cell.append(el('span', 'ba-daycell-n', label));
    if (!future) {
      cell.type = 'button';
      cell.append(el('span', 'ba-daycell-a', compact(d.spent)));
      cell.setAttribute('aria-label', `${fwday(d.date)}: spent ${fmt2(d.spent)} of ${fmt2(d.budget)} MAD`);
      cell.setAttribute('aria-pressed', ACT.date === d.date ? 'true' : 'false');
      cell.addEventListener('click', () => pickDay(ACT.date === d.date ? '' : d.date));
    }
    cells.push(cell);
  });
  box.replaceChildren(...cells);
});

dash.draw('cal-detail', (p) => {
  const c = dash.data('dailyBudget');
  const rows = c.status === 'ok' && Array.isArray(c.data) ? c.data : [];
  const sel = ACT.date ? rows.find((d) => d.date === ACT.date) : null;
  const d = sel || rows.find((x) => x.status === 'today');
  if (!d || d.spent === null) { p.replaceChildren(); return; }
  const where = `date=${enc(d.date)}`;
  const over = d.spent > d.budget + 0.004;
  const line = el('span', 'ba-cal-line');
  line.append(
    d.status === 'today' ? 'Today so far: ' : `${fwday(d.date)}: `,
    mark(el('b', null, fmt2(d.spent)), 'dailyBudget', 'spent', where), ' of ',
    mark(el('b', null, fmt2(d.budget)), 'dailyBudget', 'budget', where), ' MAD',
    el('span', over ? 'is-bad' : 'is-ok', over ? ' · over budget' : d.status === 'today' ? ' · on track' : ' · on budget')
  );
  const nodes = [line];
  if (sel) {
    const clear = el('button', 'ba-link ba-cal-clear', 'Show all days');
    clear.type = 'button';
    clear.addEventListener('click', () => pickDay(''));
    nodes.push(clear);
  } else {
    nodes.push(el('span', 'ba-cal-tip', 'Tap a day to see what you spent that day.'));
  }
  p.replaceChildren(...nodes);
});

/* ---------- Yearly costs (Planned tab) ---------- */
dash.draw('yearly-list', (box) => {
  const c = dash.data('yearlyItems');
  if (c.status === 'loading') { box.replaceChildren(); box.classList.add('dash-skeleton'); return; }
  box.classList.remove('dash-skeleton');
  if (c.status !== 'ok') { box.replaceChildren(el('p', 'ba-empty', failText(c.status, 'Yearly costs'))); return; }
  if (!c.data.length) { box.replaceChildren(el('p', 'ba-empty', 'No yearly costs yet. Add them on the Recurring tab of your sheet, with a month.')); return; }
  box.replaceChildren(...c.data.map((d) => {
    const where = `name=${enc(d.name)}`;
    const wrap = el('div', 'ba-billwrap');
    const row = el('div', 'ba-bill');
    const dot = el('span', 'ba-bill-dot');
    dot.style.background = catColor(d.category, 0);
    const mid = el('div', 'ba-bill-mid');
    const top = el('div', 'ba-bill-top');
    top.append(el('span', 'ba-bill-name' + (d.status === 'Paid' ? ' is-done' : ''), d.name));
    if (d.status === 'Planned') top.append(el('span', 'ba-tag is-now', 'This cycle'));
    if (d.status === 'Overdue') top.append(el('span', 'ba-tag is-bad', 'Overdue'));
    const sub = el('p', 'ba-bill-sub');
    sub.append(d.due ? fdayY(d.due) : '—');
    if (d.status === 'Later') sub.append(d.paydays === 1 ? ' · after the next payday' : ` · in ${d.paydays} paydays`);
    mid.append(top, sub);
    if (d.status === 'Later' && d.paydays > 1) {
      const tip = el('p', 'ba-bill-var is-muted');
      tip.append('Spread it: about ', mark(el('b', null, fmt2(d.perPayday)), 'yearlyItems', 'perPayday', where), ' a payday, or about ',
        mark(el('b', null, fmt2(d.perDay)), 'yearlyItems', 'perDay', where), ' a day less in its cycle');
      mid.append(tip);
    } else if (d.status === 'Later' && d.paydays === 1) {
      mid.append(el('p', 'ba-bill-var is-muted', 'It will count as a planned payment in the next cycle.'));
    }
    const right = el('div', 'ba-bill-right');
    right.append(mark(el('span', 'ba-bill-amt', fmt2(d.amount)), 'yearlyItems', 'amount', where));
    if (d.status === 'Paid') right.append(el('span', 'ba-pill is-good', 'Paid'));
    row.append(dot, mid, right);
    wrap.append(row);
    return wrap;
  }));
});
calcValue('y-per', 'yearlySummary', 'perPayday', money);

/* ---------- What-if slider (inside the private goal section) ---------- */
var WI = {value: null, touched: false, raf: 0};
function wiUsual() { const g = dash.data('goal'); const r = g.status === 'ok' ? g.data.find((d) => d.metric === 'Monthly saving') : null; return r && typeof r.value === 'number' ? r.value : 4000; }
document.querySelectorAll('#whatif-range').forEach((inp) => inp.addEventListener('input', () => {
  WI.value = Number(inp.value);
  WI.touched = true;
  dash.draw('wi-val');
  cancelAnimationFrame(WI.raf);
  WI.raf = requestAnimationFrame(() => dash.setParams({whatIf: WI.value}));
}));
document.querySelectorAll('#goal').forEach((g) => g.addEventListener('toggle', () => {
  if (g.open || !WI.touched) return;
  WI.touched = false; WI.value = null;
  dash.resetParams();
  document.querySelectorAll('#whatif-range').forEach((i) => { i.value = String(wiUsual()); });
  dash.draw('wi-val');
}));
dash.draw('wi-val', (e) => {
  const v = WI.touched && WI.value != null ? WI.value : wiUsual();
  e.textContent = `${d3.format(',.0f')(v)} MAD a month`;
});
calcValue('wi-proj', 'whatIf', 'projected', money);
calcValue('wi-short', 'whatIf', 'short', money);
calcValue('wi-ahead', 'whatIf', 'ahead', money);
calcValue('wi-projf', 'whatIf', 'projectedFund', money);
calcValue('wi-shortf', 'whatIf', 'shortFund', money);
calcValue('wi-aheadf', 'whatIf', 'aheadFund', money);
calcValue('wi-day', 'whatIf', 'perDay', money);
