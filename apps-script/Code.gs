/**
 * MyBudget – sheet API.
 *
 * Paste this into the Apps Script editor of your budget sheet copy
 * (Extensions > Apps Script). It runs only when the app calls it:
 * no triggers, nothing scheduled, nothing in the background.
 *
 * Setup: run setup() once from the editor, copy the access key it prints,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 */

var TZ = 'Africa/Casablanca';
var ACCOUNTS = ['Current account', 'Savings', 'Cash'];
var TYPES = ['Expense', 'Income', 'Transfer'];

/* Ranges the app reads, the same ones the Claude dashboard reads. */
var READS = {
  summary: ['Calc', 'A5:B16'],
  today: ['Calc', 'Q24:R27'],
  settings: ['Settings', 'A2:B10'],
  accounts: ['Accounts', 'A2:C50'],
  recurring: ['Recurring', 'A2:J100'],
  categories: ['Calc', 'D5:E40'],
  history: ['Calc', 'G5:J10'],
  goal: ['Calc', 'Q31:R44'],
  catList: ['Categories', 'A2:B100'],
  subList: ['Subcategories', 'A2:B200']
};

/* ---------- Setup (run once by hand) ---------- */
function setup() {
  var key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  PropertiesService.getScriptProperties().setProperty('TOKEN', key);
  Logger.log('Your access key (paste it into the app once): ' + key);
}

/* ---------- Entry points ---------- */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!checkToken_(p.token)) return json_({ok: false, error: 'bad_key'});
  try {
    return json_({ok: true, data: readAll_()});
  } catch (err) {
    return json_({ok: false, error: String(err && err.message || err)});
  }
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return json_({ok: false, error: 'bad_request'}); }
  if (!checkToken_(body.token)) return json_({ok: false, error: 'bad_key'});
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ok: false, error: 'busy'});
  try {
    var cache = CacheService.getScriptCache();
    if (body.requestId) {
      var seen = cache.get('req_' + body.requestId);
      if (seen) return json_(JSON.parse(seen));
    }
    var result;
    if (body.action === 'add') result = addTx_(body.tx || {});
    else if (body.action === 'update') result = updateTx_(body.id, body.tx || {});
    else if (body.action === 'delete') result = deleteTx_(body.id);
    else return json_({ok: false, error: 'unknown_action'});
    SpreadsheetApp.flush();
    saveDailyBudget_();
    SpreadsheetApp.flush();
    var out = {ok: true, result: result, data: readAll_()};
    if (body.requestId) {
      var saved = JSON.stringify(out);
      cache.put('req_' + body.requestId, saved.length < 95000 ? saved : JSON.stringify({ok: true, result: result}), 600);
    }
    return json_(out);
  } catch (err) {
    return json_({ok: false, error: String(err && err.message || err)});
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Helpers ---------- */
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function checkToken_(t) {
  var key = PropertiesService.getScriptProperties().getProperty('TOKEN');
  return !!key && typeof t === 'string' && t === key;
}
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) throw new Error('Missing tab: ' + name);
  return s;
}
function todayISO_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function isoToDate_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) throw new Error('Bad date: ' + iso);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
function cellISO_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var s = String(v || '').trim();
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return s;
}
/* Last row with something in column A (array formulas in other columns don't count). */
function lastRowInA_(sh) {
  var n = sh.getLastRow();
  if (n < 2) return 1;
  var vals = sh.getRange(1, 1, n, 1).getValues();
  for (var i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]).trim() !== '') return i + 1;
  return 1;
}

/* ---------- Reads ---------- */
function readAll_() {
  var out = {};
  Object.keys(READS).forEach(function (k) {
    out[k] = sheet_(READS[k][0]).getRange(READS[k][1]).getDisplayValues();
  });
  var tx = sheet_('Transactions');
  var last = lastRowInA_(tx);
  out.transactions = last >= 2 ? tx.getRange(2, 1, last - 1, 10).getDisplayValues() : [];
  var db = sheet_('Daily budgets');
  var lastDb = lastRowInA_(db);
  out.dayBudgets = lastDb >= 2 ? db.getRange(2, 1, lastDb - 1, 5).getDisplayValues() : [];
  out.readAt = new Date().toISOString();
  return out;
}

/* ---------- Writes (Transactions A:J only) ---------- */
function cleanTx_(tx) {
  var type = String(tx.type || '').trim();
  if (TYPES.indexOf(type) < 0) throw new Error('Type must be Expense, Income or Transfer.');
  var amount = Math.round(Number(tx.amount) * 100) / 100;
  if (!(amount > 0)) throw new Error('Amount must be more than 0.');
  var account = String(tx.account || 'Current account').trim();
  if (ACCOUNTS.indexOf(account) < 0) throw new Error('Unknown account: ' + account);
  var toAccount = type === 'Transfer' ? String(tx.toAccount || '').trim() : '';
  if (type === 'Transfer' && (ACCOUNTS.indexOf(toAccount) < 0 || toAccount === account)) throw new Error('Pick a different account to move the money to.');
  var cats = sheet_('Categories').getRange('A2:B100').getDisplayValues();
  var category = type === 'Transfer' ? 'Transfer' : String(tx.category || '').trim();
  var known = cats.some(function (r) { return r[0] === category; });
  if (!known) throw new Error('Unknown category: ' + category);
  var sub = type === 'Expense' ? String(tx.subcategory || '').trim() : '';
  if (sub) {
    var subs = sheet_('Subcategories').getRange('A2:B200').getDisplayValues();
    if (!subs.some(function (r) { return r[0] === category && r[1] === sub; })) throw new Error('Unknown subcategory for ' + category + ': ' + sub);
  }
  var date = tx.date ? String(tx.date) : todayISO_();
  isoToDate_(date);
  return {
    date: date, type: type, amount: amount, category: category, account: account, toAccount: toAccount,
    note: String(tx.note || '').trim().slice(0, 300), recurringItem: String(tx.recurringItem || '').trim(), subcategory: sub
  };
}

function rowFor_(id, t) {
  return [id, isoToDate_(t.date), t.type, t.amount, t.category, t.account, t.toAccount, t.note, t.recurringItem, t.subcategory];
}

function writeRow_(sh, row, values) {
  sh.getRange(row, 1, 1, 10).setValues([values]);
  sh.getRange(row, 2).setNumberFormat('dd/mm/yyyy');
  sh.getRange(row, 4).setNumberFormat('#,##0.00');
}

function findRowById_(sh, id) {
  var last = lastRowInA_(sh);
  if (last < 2) return -1;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === String(id).trim()) return i + 2;
  return -1;
}

function addTx_(tx) {
  var t = cleanTx_(tx);
  var sh = sheet_('Transactions');
  var last = lastRowInA_(sh);
  var rows = last >= 2 ? sh.getRange(2, 1, last - 1, 10).getValues() : [];
  if (t.recurringItem && t.type === 'Expense') {
    var st = sheet_('Settings').getRange('B6:B7').getValues();
    var c0 = cellISO_(st[0][0]), c1 = cellISO_(st[1][0]);
    for (var i = 0; i < rows.length; i++) {
      var d = cellISO_(rows[i][1]);
      if (String(rows[i][8]).trim() === t.recurringItem && rows[i][2] === 'Expense' && d >= c0 && d <= c1) {
        return {duplicate: true, id: rows[i][0], date: d};
      }
    }
  }
  var maxId = 0;
  rows.forEach(function (r) { var n = Number(r[0]); if (isFinite(n) && n > maxId) maxId = n; });
  var id = maxId + 1;
  writeRow_(sh, last + 1, rowFor_(id, t));
  return {id: id};
}

function updateTx_(id, tx) {
  var sh = sheet_('Transactions');
  var row = findRowById_(sh, id);
  if (row < 0) throw new Error('Transaction ' + id + ' not found.');
  var t = cleanTx_(tx);
  writeRow_(sh, row, rowFor_(sh.getRange(row, 1).getValue(), t));
  return {id: id};
}

function deleteTx_(id) {
  var sh = sheet_('Transactions');
  var row = findRowById_(sh, id);
  if (row < 0) throw new Error('Transaction ' + id + ' not found.');
  sh.deleteRow(row);
  return {id: id, deleted: true};
}

/* ---------- Daily budgets (A:B only; C:E are formulas) ----------
 * Today's budget (Calc!R26) is saved as today's row, added or overwritten.
 * An earlier day of this cycle with no row gets one, once, from its "If missed" figure (column E).
 * Earlier days' rows are never changed. */
function saveDailyBudget_() {
  var db = sheet_('Daily budgets');
  var today = todayISO_();
  var st = sheet_('Settings').getRange('B6').getValue();
  var cycleStart = cellISO_(st);
  var last = lastRowInA_(db);
  var dates = last >= 2 ? db.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return cellISO_(r[0]); }) : [];
  var have = {};
  dates.forEach(function (d, i) { have[d] = i + 2; });

  // Earlier days of this cycle with no row yet
  var missing = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(cycleStart)) {
    var d = isoToDate_(cycleStart);
    var t = isoToDate_(today);
    while (d < t) {
      var iso = Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
      if (!have[iso]) missing.push(iso);
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
  }
  if (missing.length) {
    var start = last + 1;
    db.getRange(start, 1, missing.length, 1).setValues(missing.map(function (m) { return [isoToDate_(m)]; })).setNumberFormat('dd/mm/yyyy');
    SpreadsheetApp.flush();
    var e = db.getRange(start, 5, missing.length, 1).getValues();
    db.getRange(start, 2, missing.length, 1).setValues(e.map(function (r) { return [typeof r[0] === 'number' ? Math.round(r[0] * 100) / 100 : '']; })).setNumberFormat('#,##0.00');
    last = start + missing.length - 1;
    // Keep the tab in date order if a gap was filled before an existing row (C:E follow A:B, so only A:B move).
    var maxHave = dates.filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }).sort().pop() || '';
    if (missing[0] < maxHave) {
      db.getRange(2, 1, last - 1, 2).sort({column: 1, ascending: true});
      SpreadsheetApp.flush();
    }
    have = {};
    db.getRange(2, 1, last - 1, 1).getValues().forEach(function (r, i) { have[cellISO_(r[0])] = i + 2; });
  }

  var budget = sheet_('Calc').getRange('R26').getValue();
  if (typeof budget !== 'number') return;
  budget = Math.round(budget * 100) / 100;
  var row = have[today];
  if (row) {
    db.getRange(row, 2).setValue(budget);
  } else {
    db.getRange(last + 1, 1).setValue(isoToDate_(today)).setNumberFormat('dd/mm/yyyy');
    db.getRange(last + 1, 2).setValue(budget).setNumberFormat('#,##0.00');
  }
}
