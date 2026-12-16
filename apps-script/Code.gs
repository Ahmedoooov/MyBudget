/**
 * MyBudget – sheet API.
 *
 * Paste this into the Apps Script editor of your budget sheet copy
 * (Extensions > Apps Script). It runs only when the app calls it:
 * no triggers, nothing scheduled, nothing in the background.
 *
 * Setup: run setup() once from the editor, copy the access key it prints,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * Optional Gemini logging: in Project Settings > Script properties, add GEMINI_KEY
 * (a Gemini API key from Google AI Studio). The sentence you type or say, the date and your
 * category names are sent to Gemini; when the sentence asks to change or remove something,
 * your 30 latest transactions too. Never balances or totals.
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

/* Connect phone: in the sheet, Extensions > Macros > Connect phone.
   It shows a QR code in the sheet; scanning it opens the app already connected.
   The QR is drawn in your browser; the key is never sent anywhere. */
var APP_PAGE = 'https://ahmedoooov.github.io/MyBudget/';
function connectPhone() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('TOKEN');
  if (!key) { setup(); key = props.getProperty('TOKEN'); }
  var url = props.getProperty('APP_URL') || ScriptApp.getService().getUrl();
  if (!url || !/\/exec$/.test(url)) throw new Error('Add the web app address (ending in /exec) as Script property APP_URL first.');
  var link = APP_PAGE + '#u=' + encodeURIComponent(url) + '&k=' + encodeURIComponent(key);
  var html = '<div style="font-family:Arial,sans-serif;text-align:center">' +
    '<p style="font-size:15px;margin:4px 0 12px">Point your phone camera at this code and open the link.</p>' +
    '<div id="qr" style="display:inline-block;padding:10px;background:#fff"></div>' +
    '<p style="font-size:13px;color:#555;margin-top:12px">Then in Chrome tap \u22EE and Add to Home screen.<br>Keep this code private: it opens your budget.</p></div>' +
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>' +
    '<script>new QRCode(document.getElementById("qr"),{text:' + JSON.stringify(link) + ',width:260,height:260,correctLevel:QRCode.CorrectLevel.M});</script>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(340).setHeight(420), 'Connect your phone');
}

/* Add Gemini key: Extensions > Macros > Add Gemini key, paste the key from AI Studio, OK. */
function addGeminiKey() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Add Gemini key', 'Paste the API key you created in Google AI Studio, then press OK.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var k = String(r.getResponseText() || '').replace(/[\s"'`\u200B-\u200D\uFEFF]/g, '');
  if (k.length < 20 || k.length > 200 || /[^\x21-\x7E]/.test(k)) { ui.alert('That doesn\'t look like a Gemini API key (it should be one long line with no spaces). Nothing was saved.'); return; }
  PropertiesService.getScriptProperties().setProperty('GEMINI_KEY', k);
  ui.alert('Saved. Reopen the app on your phone and the star button next to the mic will appear.');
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
  if (body.action === 'parse') {
    try { return json_({ok: true, result: geminiParse_(body.text)}); } catch (err) { return json_({ok: false, error: String(err && err.message || err)}); }
  }
  if (body.action === 'log') {
    /* Talk-to-log: Gemini reads the sentence; if amount, category and (for an expense) the account are clear,
       the row is written straight away. Otherwise the app gets back what is missing and asks. */
    var parsed;
    try { parsed = geminiParse_(body.text); } catch (err) { return json_({ok: false, error: String(err && err.message || err)}); }
    if (parsed.intent === 'edit' || parsed.intent === 'delete') {
      return json_({ok: true, result: {saved: false, intent: parsed.intent, candidates: parsed.candidates, change: parsed.change}});
    }
    var tx = parsed.tx || {};
    var missing = [];
    if (!(tx.amount > 0)) missing.push('amount');
    if (tx.type !== 'Transfer' && !tx.category) missing.push('category');
    if (tx.type === 'Expense' && !tx.accountSaid) missing.push('account');
    if (missing.length) return json_({ok: true, result: {saved: false, tx: tx, missing: missing}});
    var w = writeLocked_(body, 'add', {tx: tx});
    if (w.ok) w.result = {saved: true, tx: tx, id: w.result && w.result.id};
    return json_(w);
  }
  return json_(writeLocked_(body, body.action, body));
}

/* Writes one change under the script lock, saves the daily budget row, and sends back fresh data.
   The same requestId never writes twice. */
function writeLocked_(body, action, args) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return {ok: false, error: 'busy'};
  try {
    var cache = CacheService.getScriptCache();
    if (body.requestId) {
      var seen = cache.get('req_' + body.requestId);
      if (seen) return JSON.parse(seen);
    }
    var result;
    if (action === 'add') result = addTx_(args.tx || {});
    else if (action === 'update') result = updateTx_(args.id, args.tx || {});
    else if (action === 'delete') result = deleteTx_(args.id);
    else return {ok: false, error: 'unknown_action'};
    SpreadsheetApp.flush();
    saveDailyBudget_();
    SpreadsheetApp.flush();
    var out = {ok: true, result: result, data: readAll_()};
    if (body.requestId) {
      var saved = JSON.stringify(out);
      cache.put('req_' + body.requestId, saved.length < 95000 ? saved : JSON.stringify({ok: true, result: result}), 600);
    }
    return out;
  } catch (err) {
    return {ok: false, error: String(err && err.message || err)};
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
  out.gemini = [[geminiKey_() ? 'on' : 'off']];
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

/* ---------- Gemini (optional): turns one sentence into a form to check. It never writes. ---------- */
/* Words that suggest the person wants to change or remove something already logged. Only then are recent rows sent to Gemini. */
var CHANGE_WORDS = /(remove|delete|cancel|undo|erase|wrong|mistake|actually|change|edit|correct|fix|instead|should be|supprim|annul|efface|enl[eè]v|modifi|corrig|en fait|plut[oô]t|au lieu|tromp)/i;

/* The latest transactions as app objects, newest (highest id) first. */
function recentTx_(n) {
  var sh = sheet_('Transactions');
  var last = lastRowInA_(sh);
  if (last < 2) return [];
  var start = Math.max(2, last - 199);
  var rows = sh.getRange(start, 1, last - start + 1, 10).getValues();
  return rows.filter(function (r) { return String(r[0]).trim() !== ''; }).map(function (r) {
    return {
      id: Number(r[0]), date: cellISO_(r[1]), type: String(r[2]), amount: Math.round(Number(r[3]) * 100) / 100,
      category: String(r[4]), account: String(r[5]), toAccount: String(r[6] || ''), note: String(r[7] || ''),
      recurringItem: String(r[8] || ''), subcategory: String(r[9] || '')
    };
  }).sort(function (a, b) { return b.id - a.id; }).slice(0, n);
}

function geminiKey_() { return PropertiesService.getScriptProperties().getProperty('GEMINI_KEY') || ''; }

function geminiParse_(text) {
  var key = geminiKey_();
  if (!key) throw new Error('gemini_off');
  text = String(text || '').trim().slice(0, 500);
  if (!text) throw new Error('Type or say what you spent first.');
  var model = PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || 'gemini-flash-lite-latest';
  var cats = sheet_('Categories').getRange('A2:B100').getDisplayValues().filter(function (r) { return r[0]; });
  var subs = sheet_('Subcategories').getRange('A2:B200').getDisplayValues().filter(function (r) { return r[0] && r[1]; });
  var today = todayISO_();
  var catLines = cats.filter(function (r) { return r[1] !== 'Transfer'; }).map(function (r) {
    var s = subs.filter(function (x) { return x[0] === r[0]; }).map(function (x) { return x[1]; });
    return '- ' + r[0] + ' (' + r[1] + ')' + (s.length ? ': ' + s.join(', ') : '');
  }).join('\n');
  var mayChange = CHANGE_WORDS.test(text);
  var recent = mayChange ? recentTx_(30) : [];
  var instruction = [
    'You turn one sentence about money into one budget transaction. The sentence may be in English, French or Moroccan Darija.',
    'Today is ' + today + ' (' + Utilities.formatDate(new Date(), TZ, 'EEEE') + '). Currency is MAD (dirhams).',
    'type: Expense, Income or Transfer. A cash withdrawal or ATM is a Transfer from Current account to Cash. Moving money to savings is a Transfer to Savings.',
    'account: Current account, Savings or Cash. Card or bank means Current account. If nothing is said, use Current account.',
    'accountSaid: true only if the sentence itself says how it was paid or which account (cash, card, bank, current account, savings, or the same in French or Darija); otherwise false.',
    'toAccount: only for a Transfer.',
    'category and subcategory: copy exactly from this list; leave subcategory empty if none fits. Use Transfer as category for a Transfer.',
    catLines,
    'date: YYYY-MM-DD. Yesterday, a weekday or a date in the sentence counts; otherwise today.',
    'note: 1 to 4 words in the language of the sentence, without the amount or the account.',
    'If no amount is given, set amount to 0.'
  ].concat(mayChange ? [
    'intent: add for a new transaction. delete if the person asks to remove, delete or cancel a transaction already logged. edit if they say a transaction already logged was wrong or should change.',
    'targetIds: for edit or delete, the ids from the list below that match what they describe, best match first. "The last one" or "the previous one" means the first row of the list. Give several ids only when several fit equally well. Empty for add.',
    'For edit, put only what changes in changeAmount (0 if the amount stays), changeAccount, changeCategory, changeSubcategory, changeDate and changeNote; leave the others empty.',
    'Recent transactions, newest first (id | date | type | amount | category > subcategory | account -> to account | note):',
    recent.map(function (r) { return r.id + ' | ' + r.date + ' | ' + r.type + ' | ' + r.amount + ' | ' + r.category + (r.subcategory ? ' > ' + r.subcategory : '') + ' | ' + r.account + (r.toAccount ? ' -> ' + r.toAccount : '') + ' | ' + r.note; }).join('\n') || '(none)'
  ] : []).join('\n');
  var schema = {
    type: 'OBJECT',
    properties: {
      type: {type: 'STRING', enum: TYPES},
      amount: {type: 'NUMBER'},
      account: {type: 'STRING', enum: ACCOUNTS},
      toAccount: {type: 'STRING', enum: ACCOUNTS},
      category: {type: 'STRING'},
      subcategory: {type: 'STRING'},
      date: {type: 'STRING'},
      note: {type: 'STRING'},
      accountSaid: {type: 'BOOLEAN'}
    },
    required: ['type', 'amount', 'account', 'category', 'date', 'accountSaid']
  };
  if (mayChange) {
    schema.properties.intent = {type: 'STRING', enum: ['add', 'edit', 'delete']};
    schema.properties.targetIds = {type: 'ARRAY', items: {type: 'INTEGER'}};
    ['changeAccount', 'changeCategory', 'changeSubcategory', 'changeDate', 'changeNote'].forEach(function (k) { schema.properties[k] = {type: 'STRING'}; });
    schema.properties.changeAmount = {type: 'NUMBER'};
    schema.required = schema.required.concat(['intent', 'targetIds']);
  }
  var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'post',
    contentType: 'application/json',
    headers: {'x-goog-api-key': key},
    muteHttpExceptions: true,
    payload: JSON.stringify({
      systemInstruction: {parts: [{text: instruction}]},
      contents: [{role: 'user', parts: [{text: text}]}],
      generationConfig: {temperature: 0, responseMimeType: 'application/json', responseSchema: schema}
    })
  });
  var code = res.getResponseCode();
  if (code === 429) throw new Error('Gemini is busy or out of free requests for now. Fill the form by hand.');
  if (code === 400 || code === 403) throw new Error('Gemini refused the request. Check the GEMINI_KEY in the script.');
  if (code !== 200) throw new Error('Gemini didn\'t answer (' + code + '). Fill the form by hand.');
  var j = JSON.parse(res.getContentText());
  var part = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0];
  if (!part || !part.text) throw new Error('Gemini didn\'t understand that. Fill the form by hand.');
  var g = JSON.parse(part.text);
  var out = {type: TYPES.indexOf(g.type) >= 0 ? g.type : 'Expense'};
  var amt = Math.round(Number(g.amount) * 100) / 100;
  if (amt > 0) out.amount = amt;
  out.account = ACCOUNTS.indexOf(g.account) >= 0 ? g.account : 'Current account';
  out.accountSaid = g.accountSaid === true;
  if (out.type === 'Transfer') {
    out.category = 'Transfer';
    out.toAccount = ACCOUNTS.indexOf(g.toAccount) >= 0 && g.toAccount !== out.account ? g.toAccount : (out.account === 'Current account' ? 'Savings' : 'Current account');
  } else {
    var want = out.type;
    var cat = cats.filter(function (r) { return r[0] === g.category && r[1] === want; })[0];
    if (cat) {
      out.category = cat[0];
      out.subcategory = out.type === 'Expense' && subs.some(function (x) { return x[0] === cat[0] && x[1] === g.subcategory; }) ? g.subcategory : '';
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(g.date || '')) && g.date <= today) out.date = g.date;
  if (g.note) out.note = String(g.note).slice(0, 80);
  var intent = mayChange && (g.intent === 'edit' || g.intent === 'delete') ? g.intent : 'add';
  if (intent === 'add') return {tx: out, model: model, intent: 'add'};
  /* Edit or delete: never written here. The app shows the matching rows and waits for a tap. */
  var byId = {};
  recent.forEach(function (r) { byId[r.id] = r; });
  var candidates = (g.targetIds || []).map(function (id) { return byId[id]; }).filter(Boolean).slice(0, 4);
  var change = {};
  if (intent === 'edit') {
    var ca = Math.round(Number(g.changeAmount) * 100) / 100;
    if (ca > 0) change.amount = ca;
    if (ACCOUNTS.indexOf(g.changeAccount) >= 0) change.account = g.changeAccount;
    var cc = cats.filter(function (r) { return r[0] === g.changeCategory && r[1] !== 'Transfer'; })[0];
    if (cc) {
      change.category = cc[0];
      change.subcategory = subs.some(function (x) { return x[0] === cc[0] && x[1] === g.changeSubcategory; }) ? g.changeSubcategory : '';
    } else if (g.changeSubcategory) {
      var sc = subs.filter(function (x) { return x[1] === g.changeSubcategory; })[0];
      if (sc) { change.category = sc[0]; change.subcategory = sc[1]; }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(g.changeDate || '')) && g.changeDate <= today) change.date = g.changeDate;
    if (g.changeNote) change.note = String(g.changeNote).slice(0, 80);
  }
  return {intent: intent, candidates: candidates, change: change, model: model};
}
