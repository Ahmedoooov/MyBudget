/* Quick log (voice or text), edit and delete, and the sheet connection screen. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ACCS = ['Current account', 'Cash', 'Savings'];
  const tz = 'Africa/Casablanca';
  const isoDay = (offset) => {
    const d = new Date(Date.now() + (offset || 0) * 86400000);
    try { return new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  };
  const money = (v) => (typeof v === 'number' ? d3.format(',.2f')(v) : '—');

  /* ---------- Toast ---------- */
  let toastTimer = 0;
  const toast = (text, ms) => {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || 4500);
  };
  const metric = (src, key, name) => {
    const d = dash.data(src);
    const r = d.status === 'ok' ? d.data.find((x) => x[key] === name) : null;
    return r && typeof r.value === 'number' ? r.value : null;
  };
  /* After every log, edit or delete: what's left for today out of today's budget, then the cycle */
  const confirmToast = (lead) => {
    const left = metric('today', 'metric', 'Left for today');
    const budget = metric('today', 'metric', "Today's budget");
    const daily = metric('summary', 'metric', 'Daily allowance');
    const parts = [lead + '.'];
    if (left !== null && budget !== null) parts.push(`Left for today: ${money(left)} of ${money(budget)} MAD.`);
    if (daily !== null) parts.push(`Daily allowance: ${money(daily)} MAD.`);
    toast(parts.join(' '));
  };

  /* ---------- Lists from the sheet ---------- */
  const catList = () => { const d = dash.data('catList'); return d.status === 'ok' ? d.data : []; };
  const subList = () => { const d = dash.data('subList'); return d.status === 'ok' ? d.data : []; };

  /* ---------- Parser: "45 coffee cash", "spent 120 on groceries yesterday", "withdrew 500" ---------- */
  const SYN = [
    ['coffee', 'Restaurants & cafés', 'Coffee'], ['café', 'Restaurants & cafés', 'Coffee'], ['cafe', 'Restaurants & cafés', 'Coffee'],
    ['lunch', 'Restaurants & cafés', 'Work lunch'], ['dinner', 'Restaurants & cafés', 'Eating out'], ['restaurant', 'Restaurants & cafés', 'Eating out'],
    ['eating out', 'Restaurants & cafés', 'Eating out'], ['delivery', 'Restaurants & cafés', 'Delivery'], ['glovo', 'Restaurants & cafés', 'Delivery'],
    ['groceries', 'Groceries', 'Food'], ['grocery', 'Groceries', 'Food'], ['marjane', 'Groceries', 'Food'], ['carrefour', 'Groceries', 'Food'],
    ['bim', 'Groceries', 'Food'], ['market', 'Groceries', 'Food'], ['cleaning', 'Groceries', 'Household & cleaning'],
    ['fuel', 'Car', 'Fuel'], ['petrol', 'Car', 'Fuel'], ['gasoline', 'Car', 'Fuel'], ['diesel', 'Car', 'Fuel'], ['essence', 'Car', 'Fuel'],
    ['toll', 'Car', 'Tolls'], ['tolls', 'Car', 'Tolls'], ['highway', 'Car', 'Tolls'], ['autoroute', 'Car', 'Tolls'], ['jawaz', 'Car', 'Tolls'],
    ['parking', 'Car', 'Parking'], ['car wash', 'Car', 'Car wash'], ['mechanic', 'Car', 'Mechanic & repairs'], ['fine', 'Car', 'Fines'],
    ['taxi', 'Transport', 'Taxi'], ['train', 'Transport', 'Train'], ['oncf', 'Transport', 'Train'], ['bus', 'Transport', 'Bus & tram'], ['tram', 'Transport', 'Bus & tram'],
    ['pharmacy', 'Health', 'Pharmacy'], ['medicine', 'Health', 'Pharmacy'], ['doctor', 'Health', 'Doctor'], ['dentist', 'Health', 'Dental & optical'],
    ['internet', 'Phone & internet', 'Internet'], ['top-up', 'Phone & internet', 'Mobile & top-ups'], ['top up', 'Phone & internet', 'Mobile & top-ups'],
    ['recharge', 'Phone & internet', 'Mobile & top-ups'], ['phone credit', 'Phone & internet', 'Mobile & top-ups'],
    ['electricity', 'Utilities', 'Electricity & water'], ['water bill', 'Utilities', 'Electricity & water'], ['butane', 'Utilities', 'Gas (butane)'],
    ['rent', 'Rent & housing', 'Rent'], ['clothes', 'Shopping', 'Clothes & shoes'], ['shoes', 'Shopping', 'Clothes & shoes'],
    ['haircut', 'Shopping', 'Personal care'], ['barber', 'Shopping', 'Personal care'], ['gym', 'Entertainment', 'Sport'], ['cinema', 'Entertainment', 'Outings'],
    ['wife', 'Family', 'Wife'], ['parents', 'Family', 'Parents'], ['dad', 'Family', 'Parents'], ['mom', 'Family', 'Parents'],
    ['mother', 'Family', 'Parents'], ['father', 'Family', 'Parents'], ['brother', 'Family', 'Siblings'], ['sister', 'Family', 'Siblings'],
    ['gift', 'Gifts & charity', 'Gifts'], ['charity', 'Gifts & charity', 'Charity'], ['book', 'Education', 'Books'], ['course', 'Education', 'Courses & certifications'],
    ['fee', 'Fees & loans', 'Bank & card fees'], ['hotel', 'Travel', 'Accommodation'], ['flight', 'Travel', 'Flights & long trips'],
    ['subscription', 'Subscriptions', 'Apps & software'], ['netflix', 'Subscriptions', 'Streaming']
  ];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hasWord = (text, w) => new RegExp('(^|[^a-z])' + norm(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(text);

  const parse = (input) => {
    const raw = String(input || '').trim();
    const t = norm(raw);
    const out = {};
    const num = /(\d[\d\s]*(?:[.,]\d{1,2})?)/.exec(raw.replace(/(\d)\s+(\d{3})(?!\d)/g, '$1$2'));
    if (num) out.amount = Number(num[1].replace(/\s/g, '').replace(',', '.'));
    if (/\b(salary|income|received|got paid|bonus|refund|reimburs)/.test(t)) out.type = 'Income';
    if (/\b(transfer|withdr[ae]w|withdrawal|atm|moved?|put)\b/.test(t) || /\bto savings\b/.test(t)) out.type = 'Transfer';
    if (!out.type) out.type = 'Expense';
    if (hasWord(t, 'yesterday')) out.date = isoDay(-1);

    const accIn = (w) => (w === 'cash' ? 'Cash' : w === 'savings' ? 'Savings' : 'Current account');
    if (out.type === 'Transfer') {
      const from = /from (?:my )?(cash|savings|current|card|bank)/.exec(t);
      const to = /(?:to|into) (?:my )?(cash|savings|current|card|bank)/.exec(t);
      if (/withdr|atm/.test(t)) { out.account = 'Current account'; out.toAccount = 'Cash'; }
      if (from) out.account = accIn(from[1]);
      if (to) out.toAccount = accIn(to[1]);
      if (!out.account) out.account = out.toAccount === 'Current account' ? 'Savings' : 'Current account';
      if (!out.toAccount) out.toAccount = out.account === 'Current account' ? 'Savings' : 'Current account';
      out.category = 'Transfer';
    } else {
      if (hasWord(t, 'cash')) out.account = 'Cash';
      else if (hasWord(t, 'savings')) out.account = 'Savings';
      else out.account = 'Current account';
    }

    if (out.type === 'Income') {
      out.category = /bonus/.test(t) ? 'Bonus' : /salary|got paid/.test(t) ? 'Salary' : 'Other income';
    } else if (out.type === 'Expense') {
      const subs = subList();
      let best = null;
      const consider = (word, cat, sub) => {
        if (!word || !hasWord(t, word)) return;
        if (!best || norm(word).length > norm(best.word).length) best = {word, cat, sub};
      };
      subs.forEach((s) => consider(s.subcategory, s.category, s.subcategory));
      SYN.forEach(([w, c, s]) => consider(w, c, s));
      catList().filter((c) => c.type === 'Expense').forEach((c) => consider(c.category, c.category, ''));
      if (best && !best.sub) {
        const inCat = subs.find((s) => s.category === best.cat && hasWord(t, s.subcategory));
        if (inCat) best.sub = inCat.subcategory;
      }
      if (best) { out.category = best.cat; out.subcategory = best.sub; }
    }

    let note = raw
      .replace(num ? num[1] : '', ' ')
      .replace(/\b(mad|dh|dhs|dirhams?|spent|paid|for|on|from|my|the|in|with|yesterday|today|cash|by card|card|current account|log|logged|i)\b/gi, ' ')
      .replace(/\s+/g, ' ').trim();
    if (out.type === 'Transfer') note = '';
    if (note) out.note = note.charAt(0).toUpperCase() + note.slice(1);
    return out;
  };

  /* ---------- The sheet ---------- */
  const S = {mode: 'add', id: null, type: 'Expense', date: isoDay(0), busy: false, armDelete: false, typedNote: false};

  const fillCats = (keep) => {
    const sel = $('log-cat');
    const want = S.type === 'Income' ? 'Income' : 'Expense';
    const list = catList().filter((c) => c.type === want).map((c) => c.category);
    const cur = keep || sel.value;
    sel.replaceChildren(...list.map((c) => new Option(c, c)));
    if (cur && list.includes(cur)) sel.value = cur;
    else if (cur) { sel.append(new Option(cur, cur)); sel.value = cur; }
    fillSubs();
  };
  const fillSubs = (keep) => {
    const sel = $('log-sub');
    const cur = keep !== undefined ? keep : sel.value;
    const list = subList().filter((s) => s.category === $('log-cat').value).map((s) => s.subcategory);
    sel.replaceChildren(new Option('—', ''), ...list.map((s) => new Option(s, s)));
    sel.value = list.includes(cur) ? cur : '';
    $('log-sub-f').hidden = S.type !== 'Expense' || !list.length;
  };
  const setType = (type) => {
    S.type = type;
    document.querySelectorAll('#log-type button').forEach((b) => b.classList.toggle('is-on', b.dataset.v === type));
    $('log-to-f').hidden = type !== 'Transfer';
    $('log-cat-f').hidden = type === 'Transfer';
    $('log-acc-k').textContent = type === 'Transfer' ? 'From account' : type === 'Income' ? 'Into account' : 'Paid from';
    fillCats();
  };
  const setDate = (iso) => {
    S.date = iso;
    $('log-date').value = iso;
    document.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('is-on', isoDay(Number(b.dataset.day)) === iso));
  };
  const msg = (text, bad) => { const m = $('log-msg'); m.textContent = text || ''; m.classList.toggle('is-bad', !!bad); };
  const busy = (on) => {
    S.busy = on;
    $('log-save').disabled = on;
    $('log-delete').disabled = on;
    $('log-save').textContent = on ? 'Saving…' : 'Save';
  };

  const apply = (p) => {
    if (p.type) setType(p.type);
    if (typeof p.amount === 'number' && p.amount > 0) $('log-amount').value = String(p.amount);
    if (p.account) $('log-account').value = p.account;
    if (p.toAccount) $('log-to').value = p.toAccount;
    if (p.category && p.type !== 'Transfer') { fillCats(p.category); fillSubs(p.subcategory || ''); }
    if (p.date) setDate(p.date);
    if (p.note !== undefined && !S.typedNote) $('log-note').value = p.note || '';
  };

  const open = () => {
    $('log-sheet').hidden = false;
    document.body.style.overflow = 'hidden';
  };
  const close = () => {
    stopMic();
    $('log-sheet').hidden = true;
    document.body.style.overflow = '';
  };

  const openAdd = () => {
    if (!MB.api.configured()) { showSetup(); return; }
    S.mode = 'add'; S.id = null; S.armDelete = false; S.typedNote = false;
    $('log-title').textContent = 'Log a transaction';
    $('log-say').hidden = false;
    aiSeq++;
    $('log-delete').hidden = true;
    $('log-form').reset();
    setType('Expense');
    $('log-account').value = 'Current account';
    $('log-to').value = 'Savings';
    setDate(isoDay(0));
    msg('');
    busy(false);
    showAi();
    open();
    requestAnimationFrame(() => $('log-text').focus());
  };

  const openEdit = (d) => {
    if (!MB.api.configured()) { showSetup(); return; }
    S.mode = 'edit'; S.id = d.id; S.armDelete = false; S.typedNote = true;
    $('log-title').textContent = 'Change transaction';
    $('log-say').hidden = true;
    $('log-delete').hidden = false;
    $('log-delete').textContent = 'Delete';
    setType(d.type || 'Expense');
    $('log-amount').value = d.amount != null ? String(d.amount) : '';
    $('log-account').value = ACCS.includes(d.account) ? d.account : 'Current account';
    $('log-to').value = ACCS.includes(d.toAccount) ? d.toAccount : 'Savings';
    if (d.type !== 'Transfer') { fillCats(d.category); fillSubs(d.subcategory || ''); }
    $('log-note').value = d.note || '';
    setDate(d.date || isoDay(0));
    S.recurringItem = d.recurringItem || '';
    msg(d.recurringItem ? `Linked to the planned payment "${d.recurringItem}".` : '');
    busy(false);
    open();
  };

  const collect = () => {
    const amount = Math.round(Number(String($('log-amount').value).replace(/\s/g, '').replace(',', '.')) * 100) / 100;
    if (!(amount > 0)) throw new Error('Enter an amount.');
    const tx = {
      type: S.type, amount, account: $('log-account').value, date: $('log-date').value || S.date,
      note: $('log-note').value.trim()
    };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) throw new Error('Pick a date.');
    if (S.type === 'Transfer') {
      tx.toAccount = $('log-to').value;
      tx.category = 'Transfer';
      if (tx.toAccount === tx.account) throw new Error('Pick a different account to move the money to.');
    } else {
      tx.category = $('log-cat').value;
      if (!tx.category) throw new Error('Pick a category.');
      if (S.type === 'Expense') tx.subcategory = $('log-sub').value;
    }
    if (S.mode === 'edit' && S.recurringItem) tx.recurringItem = S.recurringItem;
    return tx;
  };

  const save = async () => {
    if (S.busy) return;
    let tx;
    try { tx = collect(); } catch (e) { msg(e.message, true); return; }
    busy(true); msg('');
    try {
      if (S.mode === 'edit') await MB.api.write('update', {id: S.id, tx});
      else await MB.api.write('add', {tx});
      close();
      confirmToast(S.mode === 'edit' ? 'Changed' : `Logged ${money(tx.amount)} MAD`);
    } catch (e) {
      msg(e.message, true);
    } finally { busy(false); }
  };

  const del = async () => {
    if (S.busy || S.mode !== 'edit') return;
    if (!S.armDelete) { S.armDelete = true; $('log-delete').textContent = 'Tap again to delete'; return; }
    busy(true); msg('');
    try {
      await MB.api.write('delete', {id: S.id});
      close();
      confirmToast('Deleted');
    } catch (e) { msg(e.message, true); }
    finally { busy(false); }
  };

  /* ---------- Voice ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  const stopMic = () => { if (rec) { try { rec.stop(); } catch (e) { /* ignore */ } } };
  const startMic = () => {
    if (!SR) { msg('Voice isn\'t available in this browser. Use the keyboard\'s mic instead.', true); $('log-text').focus(); return; }
    if (rec) { stopMic(); return; }
    rec = new SR();
    rec.lang = localStorage.getItem('mb.voiceLang') || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    $('log-mic').classList.add('is-live');
    msg('Listening…');
    rec.onresult = (ev) => {
      const text = Array.from(ev.results).map((r) => r[0].transcript).join(' ');
      $('log-text').value = text;
      apply(parse(text));
    };
    rec.onerror = (ev) => { msg(ev.error === 'not-allowed' ? 'Allow the microphone for this app to use voice.' : 'Didn\'t catch that. Try again or type it.', true); };
    rec.onend = () => {
      rec = null; $('log-mic').classList.remove('is-live');
      if ($('log-msg').textContent === 'Listening…') msg('');
      if (geminiOn() && $('log-text').value.trim() && !$('log-sheet').hidden) askGemini();
    };
    try { rec.start(); } catch (e) { rec = null; $('log-mic').classList.remove('is-live'); }
  };

  /* ---------- Gemini (optional, set up in the sheet script) ---------- */
  const geminiOn = () => { const r = MB.api.raw(); return !!(r && r.gemini && r.gemini[0] && r.gemini[0][0] === 'on'); };
  const showAi = () => { $('log-ai').hidden = !geminiOn() || S.mode !== 'add'; };
  let aiSeq = 0;
  const askGemini = async () => {
    const text = $('log-text').value.trim();
    if (!text) { msg('Type or say what you spent first.', true); $('log-text').focus(); return; }
    const seq = ++aiSeq;
    $('log-ai').classList.add('is-busy');
    msg('Asking Gemini…');
    try {
      const r = await MB.api.write('parse', {text});
      if (seq !== aiSeq) return;
      S.typedNote = false;
      apply(r.tx || {});
      msg(r.tx && r.tx.amount ? 'Check the details, then tap Save.' : 'Gemini found no amount. Add it, then tap Save.', !(r.tx && r.tx.amount));
    } catch (e) {
      if (seq !== aiSeq) return;
      const m = String(e && e.message || '');
      msg(m === 'gemini_off' ? 'Gemini isn\'t set up in the sheet script.' : /^Couldn't reach|offline/i.test(m) ? 'Couldn\'t reach Gemini. Fill the form by hand.' : m, true);
    } finally {
      if (seq === aiSeq) $('log-ai').classList.remove('is-busy');
    }
  };

  /* ---------- Talk-to-log: say it, Gemini understands it, the sheet gets it ---------- */
  const T = {pending: null, missing: [], qa: [], chat: [], hist: [], legacy: false, busy: false, rec: null, listening: false, finish: '', done: '', part: '', quiet: 0, blocked: false};
  const chat = $('talk-chat');
  const bub = (who, text, cls) => {
    const b = document.createElement('div');
    b.className = 'mb-bub ' + (who === 'me' ? 'is-me' : 'is-app') + (cls ? ' ' + cls : '');
    b.textContent = text;
    chat.appendChild(b);
    chat.scrollTop = chat.scrollHeight;
    return b;
  };
  const acts = (b, list) => {
    const row = document.createElement('div');
    row.className = 'mb-bub-acts';
    list.forEach(([label, fn]) => {
      const c = document.createElement('button');
      c.type = 'button'; c.className = 'mb-chip'; c.textContent = label;
      c.addEventListener('click', () => { if (!T.busy) fn(); });
      row.appendChild(c);
    });
    b.appendChild(row);
    chat.scrollTop = chat.scrollHeight;
  };
  const dayLabel = (iso) => iso === isoDay(0) ? 'today' : iso === isoDay(-1) ? 'yesterday' : iso;
  /* The name (note) is shown when it says more than the category does. */
  const noteShows = (tx) => { const n = norm(tx.note).trim(); return !!n && n !== norm(tx.category).trim() && n !== norm(tx.subcategory).trim(); };
  const describe = (tx) => {
    const when = dayLabel(tx.date || isoDay(0));
    if (tx.type === 'Transfer') return `${money(tx.amount)} MAD moved from ${tx.account} to ${tx.toAccount}, ${when}`;
    const cat = tx.category + (tx.subcategory ? ' › ' + tx.subcategory : '');
    const name = noteShows(tx) ? `${tx.note} (${cat})` : cat;
    return `${tx.type === 'Income' ? 'Income' : 'Expense'} of ${money(tx.amount)} MAD, ${name}, ${tx.account}, ${when}`;
  };
  const leftLine = () => {
    const left = metric('today', 'metric', 'Left for today');
    const budget = metric('today', 'metric', "Today's budget");
    return left !== null && budget !== null ? ` Left for today: ${money(left)} of ${money(budget)} MAD.` : '';
  };
  const talkBusy = (on) => {
    T.busy = on;
    $('talk-mic').disabled = on;
    $('talk-send').disabled = on;
  };

  /* ---------- Tips after a log, change or removal (from the fresh sheet figures, no extra call) ---------- */
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/,/g, '').replace('%', '')); return isFinite(n) && String(v).trim() !== '' ? n : null; };
  const rawPairs = (key) => {
    const raw = MB.api.raw && MB.api.raw();
    const out = {};
    ((raw && raw[key]) || []).forEach((r) => { if (r && r[0]) out[String(r[0]).trim()] = r[1]; });
    return out;
  };
  const cycleLine = () => {
    const sum = rawPairs('summary');
    const left = num(sum['Left after planned']);
    const daily = num(sum['Daily allowance']);
    if (left === null) return '';
    if (left < 0) return ` You're ${money(-left)} MAD over for this cycle.`;
    return ` Cycle: ${money(left)} left` + (daily !== null ? `, ${money(daily)} a day until payday.` : '.');
  };
  const PACE_KEY = 'mb.paceTip';
  const tipsFor = (tx, kind, also) => {
    const tips = [];
    const today = rawPairs('today');
    const sum = rawPairs('summary');
    const leftToday = num(today['Left for today']);
    const daysLeft = num(sum['Days left']);
    const daily = num(sum['Daily allowance']);
    (also || []).forEach((a) => {
      if (a && a.tx && a.tx.subcategory === 'Top-up fees') tips.push(`I also logged the ${money(a.tx.amount)} MAD university card fee (1%).`);
    });
    if (kind === 'add' && tx && tx.subcategory === 'Top-up fees' && /university card/i.test(tx.note || '')) tips.push('That\'s the 1% university card fee. Log the lunches as you pay them.');
    if (kind === 'add' && tx && tx.recurringItem) tips.push(`That covers your planned payment "${tx.recurringItem}", so it doesn't come out of your everyday budget.`);
    if (kind === 'add' && tx && tx.subcategory === 'To be reimbursed') tips.push('It counts as spending until it\'s paid back. Tell me when it is.');
    if (kind === 'add' && tx && tx.type === 'Expense' && !tx.recurringItem && tx.amount >= 300 && daysLeft && daysLeft > 1 && daily !== null) {
      tips.push(`That's about ${money(tx.amount / daysLeft)} MAD a day less for the ${daysLeft} days to payday.`);
    }
    if (leftToday !== null && leftToday < 0 && kind !== 'delete') tips.push(`You're ${money(-leftToday)} MAD over today's budget.`);
    /* The pace warning from the sheet, once a day at most */
    const pace = rawPairs('pace');
    const overOn = String(pace['Goes over budget around'] || '').trim();
    if (overOn && !/^(#|never|-|—)/i.test(overOn) && kind === 'add' && localStorage.getItem(PACE_KEY) !== isoDay(0)) {
      tips.push(`At this pace you'd go over budget around ${overOn}.`);
      try { localStorage.setItem(PACE_KEY, isoDay(0)); } catch (e) { /* ignore */ }
    }
    return tips.slice(0, 2).join(' ');
  };
  const tipBubble = (tx, kind, also) => {
    const t = tipsFor(tx, kind, also);
    if (t) bub('app', t, 'is-tip');
  };

  const doneBubble = (tx, id, also) => {
    const b = bub('app', `Logged. ${describe(tx)}.` + leftLine() + cycleLine(), 'is-ok');
    acts(b, [
      ['Undo', () => undo(id, b)],
      ['Change', () => { closeTalk(); openEdit(Object.assign({}, tx, {id})); }],
      ['Log another', () => { bub('app', 'What else did you spend or receive?'); $('talk-hint').textContent = 'Tap the mic and say it, or type it below.'; }]
    ]);
    tipBubble(Object.assign({}, tx, {id}), 'add', also);
    $('talk-hint').textContent = 'Tap the mic to log another one, or ask a question.';
  };
  const undo = async (id, b) => {
    if (!id) return;
    b.querySelector('.mb-bub-acts').remove();
    const w = bub('app', 'Removing it…', 'is-wait');
    talkBusy(true);
    try { await MB.api.write('delete', {id}); w.className = 'mb-bub is-app'; w.textContent = 'Removed from the sheet.'; chatNote(`(They tapped Undo: #${id} removed from the sheet)`); }
    catch (e) { w.className = 'mb-bub is-app is-bad'; w.textContent = e.message; }
    finally { talkBusy(false); }
  };
  const fallback = (b, text) => {
    acts(b, [['Use the form', () => { closeTalk(); openAdd(); $('log-text').value = text; apply(parse(text)); }]]);
  };

  /* Voice edit and delete: show what was found, change nothing until a tap */
  const plainTx = (c) => {
    const t = {type: c.type, amount: c.amount, account: c.account, category: c.category, subcategory: c.subcategory || '',
      date: c.date, note: c.note || '', recurringItem: c.recurringItem || ''};
    if (c.type === 'Transfer') t.toAccount = c.toAccount;
    return t;
  };
  const shortTx = (c) => `${money(c.amount)} MAD ${c.type === 'Transfer' ? 'transfer' : c.category}${c.subcategory ? ' › ' + c.subcategory : ''}, ${c.account}, ${dayLabel(c.date)}`;
  const withNote = (c) => describe(c) + (c.note ? ` ("${c.note}")` : '');
  const handleChange = (r) => {
    const cands = r.candidates || [];
    if (!cands.length) {
      bub('app', 'I couldn\'t find that one among your latest transactions. You can change it from the Activity tab.');
      return;
    }
    if (cands.length === 1) { confirmChange(r.intent, cands[0], r.change || {}); return; }
    const b = bub('app', r.intent === 'delete' ? 'Which one should I remove?' : 'Which one should I change?');
    acts(b, cands.map((c) => [shortTx(c), () => { b.querySelector('.mb-bub-acts').remove(); bub('me', shortTx(c)); confirmChange(r.intent, c, r.change || {}); }]));
  };
  const confirmChange = (intent, c, change) => {
    const old = plainTx(c);
    if (intent === 'delete') {
      const b = bub('app', `Remove this one? ${withNote(c)}.`);
      acts(b, [['Remove it', () => { b.querySelector('.mb-bub-acts').remove(); runChange('delete', c.id, old, null); }],
        ['Keep it', () => { b.querySelector('.mb-bub-acts').remove(); bub('app', 'Kept. Nothing changed.'); chatNote(`(They tapped Keep it: #${c.id} not removed)`); }]]);
      return;
    }
    const keys = Object.keys(change);
    if (!keys.length) {
      const b = bub('app', `I found ${withNote(c)}, but didn't catch what should change.`);
      acts(b, [['Open it', () => { closeTalk(); openEdit(Object.assign({}, c)); }]]);
      return;
    }
    const next = Object.assign({}, old, change);
    if (change.category && change.subcategory === undefined) next.subcategory = '';
    const b = bub('app', `Change this one? ${withNote(c)}. It becomes: ${describe(next)}.`);
    acts(b, [['Change it', () => { b.querySelector('.mb-bub-acts').remove(); runChange('update', c.id, old, next); }],
      ['Cancel', () => { b.querySelector('.mb-bub-acts').remove(); bub('app', 'Cancelled. Nothing changed.'); chatNote(`(They tapped Cancel: #${c.id} not changed)`); }]]);
  };
  const runChange = async (action, id, old, next) => {
    const w = bub('app', action === 'delete' ? 'Removing it…' : 'Changing it…', 'is-wait');
    talkBusy(true);
    try {
      if (action === 'delete') await MB.api.write('delete', {id});
      else await MB.api.write('update', {id, tx: next});
      w.remove();
      chatNote(action === 'delete' ? `(They tapped Remove it: #${id} removed)` : `(They tapped Change it: #${id} is now ${shortTx(next)})`);
      const done = bub('app', (action === 'delete' ? `Removed. ${describe(old)}.` : `Changed. Now: ${describe(next)}.`) + leftLine() + cycleLine(), 'is-ok');
      acts(done, [['Undo', async () => {
        done.querySelector('.mb-bub-acts').remove();
        const u = bub('app', 'Putting it back…', 'is-wait');
        talkBusy(true);
        try {
          if (action === 'delete') await MB.api.write('add', {tx: old});
          else await MB.api.write('update', {id, tx: old});
          u.className = 'mb-bub is-app'; u.textContent = 'Put back as it was.';
        } catch (e) { u.className = 'mb-bub is-app is-bad'; u.textContent = e.message; }
        finally { talkBusy(false); }
      }]]);
      tipBubble(action === 'delete' ? old : next, action === 'delete' ? 'delete' : 'update');
    } catch (e) {
      w.className = 'mb-bub is-app is-bad'; w.textContent = e.message;
    } finally { talkBusy(false); }
  };

  const ASK = {
    account: 'Was it cash or the current account?',
    amount: 'How much was it?',
    category: 'Which category?'
  };
  /* Several prices in one message: show each item and the total, and save only after a tap. */
  const listText = (tx) => {
    const items = Array.isArray(tx.items) ? tx.items : [];
    const lines = items.map((i) => `• ${i.name || 'Item'}: ${money(i.amount)}`);
    const cat = tx.category ? tx.category + (tx.subcategory ? ' › ' + tx.subcategory : '') : '';
    const head = items.length ? 'Here\'s what I got:\n' + lines.join('\n') + '\n' : '';
    const heard = tx.heardTotal && Math.abs(tx.heardTotal - tx.amount) > 0.001 ? `\nBut the prices I heard add up to ${money(tx.heardTotal)} MAD.` : '';
    const name = noteShows(tx) && !items.length ? `${tx.note}, ` : '';
    const acc = tx.type === 'Transfer' ? `${tx.account} to ${tx.toAccount}` : tx.account;
    return `${head}${items.length ? 'Total' : 'Amount'}: ${money(tx.amount)} MAD, ${name}${cat || ''}${cat ? ', ' : ''}${acc}.${heard}\nSave it, or tell me what to change (the name, the amount or the account).`;
  };
  /* Same check as the sheet script: every number said with dirhams, or what speech typing makes of it. */
  const heardAmounts = (text) => {
    const out = [], rx = /(\d+(?:[.,]\d{1,2})?)\s*(?:dirhams?|dirham|derhams?|dear\s*hams?|dhs?|mad|grams?|gs?)(?![a-z])/gi;
    let m;
    while ((m = rx.exec(String(text || ''))) !== null) { const n = Number(m[1].replace(',', '.')); if (n > 0) out.push(n); }
    return out;
  };
  /* Money from a card or account the app doesn't track. */
  const OTHER_CARD_RX = /\b(another|other|different|second|separate)\s+(card|account|bank)\b|\b(not|isn'?t|aren'?t)\s+(in|on)\s+(the|this|my)\s+app\b|\bdon'?t\s+have\s+(it\s+)?(on|in)\b|\bautre\s+(carte|compte)\b/i;
  const ASK_OTHER = 'The app only tracks your Current account, Cash and Savings, not other cards. Which one should this come out of?';
  /* Tidy what the script sent back before showing it. */
  const tidyPending = (tx, missing, text) => {
    const items = Array.isArray(tx.items) ? tx.items : [];
    /* "5 dirhams… so 5, 5, 5 dirhams": the same price said again is one price, not three. */
    if (items.length < 2 && tx.heardTotal && tx.amount > 0) {
      const heard = heardAmounts(text);
      if (heard.length && heard.every((n) => Math.abs(n - tx.amount) < 0.001)) delete tx.heardTotal;
    }
    /* Paid from a card the app doesn't track: never guess the account. */
    if (tx.type === 'Expense' && OTHER_CARD_RX.test(text)) {
      tx.accountSaid = false; T.otherCard = true;
      if (missing.indexOf('account') < 0) missing.splice(missing[0] === 'amount' ? 1 : 0, 0, 'account');
    }
    return missing;
  };
  /* "Name it Spotify", "call it…", "should be named…": the name goes in the note. */
  const NAME_RX = /\b(?:name|call|label|title)\s+it\s+(?:as\s+)?["“']?([^,.;!?"”]+)|\b(?:named|called)\s+["“']?([^,.;!?"”]+)/i;
  const nameFrom = (text) => {
    const m = NAME_RX.exec(String(text || ''));
    if (!m) return '';
    let n = (m[1] || m[2] || '').replace(/\s+(not|instead|please|rather|and not)\b.*$/i, '').trim().split(/\s+/).slice(0, 5).join(' ');
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
  };
  /* A short no or an explicit cancel drops the entry; a longer "no, it's…" is a correction. */
  const isCancel = (t) => /\b(cancel|don'?t save|do not save|forget it|never ?mind|annule|laisse tomber)\b/.test(t) ||
    (/^(no|nope|non|la|stop)\b/.test(t) && t.split(/\s+/).filter(Boolean).length <= 3);
  const isYes = (t) => /^(yes|yeah|yep|ok|okay|save|save it|sure|correct|right|oui|iyeh|ah|wakha|good|fine|perfect)\b/.test(t) && t.split(/\s+/).filter(Boolean).length <= 4;
  const cancelTalk = () => { if (T.cardEl) { const a = T.cardEl.querySelector('.mb-bub-acts'); if (a) a.remove(); T.cardEl = null; } T.pending = null; T.missing = []; T.also = []; T.otherCard = false; T.accChosen = false; bub('app', 'Nothing saved.'); $('talk-hint').textContent = 'Tap the mic and say it.'; };
  const askNext = () => {
    const field = T.missing[0];
    if (field === 'confirm') {
      const c = bub('app', listText(T.pending), 'is-list');
      const ht = T.pending.heardTotal && Math.abs(T.pending.heardTotal - T.pending.amount) > 0.001 ? T.pending.heardTotal : 0;
      acts(c, [
        ['Save it', () => { if (T.missing[0] !== 'confirm') return; bub('me', 'Save it'); T.missing.shift(); saveTalk(); }]
      ].concat(ht ? [[`Save ${money(ht)} instead`, () => { if (T.missing[0] !== 'confirm') return; bub('me', `Save ${money(ht)}`); T.pending.amount = ht; T.missing.shift(); saveTalk(); }]] : []).concat([
        ['Change amount', () => { if (T.missing[0] !== 'confirm') return; bub('me', 'Change amount'); T.pending.amount = 0; T.missing = ['amount', 'confirm']; delete T.pending.items; delete T.pending.heardTotal; askNext(); }],
        ['Cancel', () => { if (T.missing[0] !== 'confirm') return; bub('me', 'Cancel'); cancelTalk(); }]
      ]));
      $('talk-hint').textContent = 'Tap Save it, or say the right total.';
      return;
    }
    const b = bub('app', field === 'account' && T.otherCard ? ASK_OTHER : ASK[field]);
    if (field === 'account') acts(b, ACCS.map((a) => [a, () => answer(a)]));
    if (field === 'category') {
      const want = T.pending.type === 'Income' ? 'Income' : 'Expense';
      acts(b, catList().filter((c) => c.type === want).map((c) => [c.category, () => answer(c.category)]));
    }
    $('talk-hint').textContent = 'Tap an answer, or tap the mic and say it.';
  };
  const answer = (text) => {
    const field = T.missing[0];
    if (!field || !T.pending) return;
    bub('me', text);
    const t = norm(text).trim();
    const tx = T.pending;
    let ok = false;
    /* A new name for the entry, at any step: change it and show the entry again. */
    const newName = nameFrom(text);
    if (newName) {
      tx.note = newName;
      bub('app', `Got it, I'll name it ${newName}.`);
      if (T.missing.indexOf('confirm') < 0) T.missing.push('confirm');
      askNext();
      return;
    }
    if (field === 'confirm' && isCancel(t)) { cancelTalk(); return; }
    if (field === 'account' && OTHER_CARD_RX.test(text) && !/\b(cash|savings?|current)\b/.test(t)) { T.otherCard = true; askNext(); return; }
    if (field === 'account') {
      const a = ACCS.find((x) => norm(x) === t) ||
        (/\b(cash|especes|liquide|espece|kash)\b/.test(t) ? 'Cash' : /\b(savings?|epargne)\b/.test(t) ? 'Savings' : /\b(current|card|carte|bank|banque|compte|account)\b/.test(t) ? 'Current account' : '');
      if (a) { tx.account = a; ok = true; }
    } else if (field === 'amount') {
      const p = parse(text);
      if (p.amount > 0) { tx.amount = p.amount; ok = true; }
    } else if (field === 'confirm') {
      if (isYes(t)) ok = true;
      else if (/^\d+(?:[.,]\d{1,2})?(\s*(dirhams?|dh|mad|grams?))?$/.test(t)) { const p = parse(text); tx.amount = p.amount; delete tx.items; delete tx.heardTotal; ok = true; }
    } else if (field === 'category') {
      const want = tx.type === 'Income' ? 'Income' : 'Expense';
      const cats = catList().filter((c) => c.type === want);
      const exact = cats.find((c) => norm(c.category) === t || hasWord(t, c.category));
      const p = parse(text);
      if (exact) { tx.category = exact.category; tx.subcategory = ''; ok = true; }
      else if (p.category && cats.some((c) => c.category === p.category)) { tx.category = p.category; tx.subcategory = p.subcategory || ''; ok = true; }
    }
    if (!ok && t.split(/\s+/).filter(Boolean).length >= 2) { correctTalk(text); return; }
    if (!ok) { askNext(); return; }
    if (field === 'account') T.accChosen = true;
    T.missing.shift();
    if (T.missing.length) askNext();
    else saveTalk();
  };
  /* Anything else said while an entry waits is a correction: Gemini reads the first message and the correction together,
     nothing is written, and the entry is shown again with Save it. */
  const correctTalk = async (text) => {
    const old = T.pending;
    const w = bub('app', 'Changing it…', 'is-wait');
    talkBusy(true);
    try {
      const combined = `${T.text || ''}\nCorrection from me, this wins over the sentence above: ${text}`;
      const r = await MB.api.write('parse', {text: combined});
      w.remove();
      const n = (r && r.tx) || {};
      if (r && r.intent === 'question') { bub('app', 'I kept the entry as it was. Tell me what to change, or tap a button.'); askNext(); return; }
      const next = Object.assign({}, old);
      ['type', 'category', 'subcategory', 'date', 'note', 'toAccount'].forEach((k) => { if (n[k]) next[k] = n[k]; });
      if (n.amount > 0) next.amount = n.amount;
      if (Array.isArray(n.items) && n.items.length >= 2) next.items = n.items; else delete next.items;
      /* The prices check only holds for the first message: a correction that names a figure, or changes it, replaces it. */
      if (old.heardTotal && !heardAmounts(text).length && next.amount === old.amount) next.heardTotal = old.heardTotal; else delete next.heardTotal;
      if (n.accountSaid && !T.accChosen && !(T.otherCard && !/\b(cash|savings?|current|compte courant)\b/i.test(text))) { next.account = n.account; next.accountSaid = true; }
      let missing = [];
      if (!(next.amount > 0)) missing.push('amount');
      if (next.type !== 'Transfer' && !next.category) missing.push('category');
      if (next.type === 'Expense' && !next.accountSaid && !T.accChosen) missing.push('account');
      missing.push('confirm');
      missing = tidyPending(next, missing, T.text || '');
      if (missing.indexOf('confirm') < 0) missing.push('confirm');
      if (T.accChosen) missing = missing.filter((m) => m !== 'account');
      T.pending = next; T.missing = missing;
      askNext();
    } catch (e) {
      w.className = 'mb-bub is-app is-bad';
      w.textContent = `I couldn't change it (${String(e && e.message || 'no answer')}). The entry is still waiting.`;
      askNext();
    } finally { talkBusy(false); }
  };
  const saveTalk = async () => {
    const tx = Object.assign({}, T.pending);
    delete tx.accountSaid; delete tx.items; delete tx.heardTotal; delete tx.cardTopUp;
    const also = (T.also || []).map((a) => { const c = Object.assign({}, a); delete c.accountSaid; return c; });
    T.pending = null; T.also = []; T.missing = [];
    if (T.cardEl) { const a = T.cardEl.querySelector('.mb-bub-acts'); if (a) a.remove(); T.cardEl = null; }
    const w = bub('app', 'Saving to your sheet…', 'is-wait');
    talkBusy(true);
    try {
      const r = await MB.api.write('add', {tx, also});
      w.remove();
      doneBubble(tx, r.id, r.also);
      hist('app', `Saved #${r.id}: ${describe(tx)}. Nothing is waiting now.`);
    } catch (e) {
      w.className = 'mb-bub is-app is-bad'; w.textContent = e.message;
    } finally { talkBusy(false); }
  };
  /* Same question test as the sheet script: a question is never logged, even with an older script. */
  const QUESTION_RX = /^(how|what|when|where|which|who|why|can i|could i|do i|did i|am i|is there|are there|will i|should i|have i|combien|est-ce|est ce|quand|quel|quelle|qu'est|pourquoi|ai-je|puis-je|je peux|wach|wash|ch7al|chhal|sh7al|chno|chnou|imta|fin|kifach|3lach)\b|\?\s*$/i;
  const CHANGE_RX = /(remove|delete|cancel|undo|erase|wrong|mistake|actually|change|edit|correct|fix|instead|should be|supprim|annul|efface|enl[eè]v|modifi|corrig|en fait|plut[oô]t|au lieu|tromp)/i;
  /* A figure in digits or words. Without one there is nothing to log, so the sentence is treated as a question. */
  const AMOUNT_RX = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|quarante|cinquante|soixante|cent|mille|wa7ed|jouj|tlata|reb3a|khamsa|setta|sb3a|tmanya|tes3a|3achra|3echrin|khamsin|mya|alf)\b/i;
  const hasAmount = (text) => AMOUNT_RX.test(text);
  const logIt = async (text) => {
    const w = bub('app', 'Working on it…', 'is-wait');
    talkBusy(true);
    try {
      const change = CHANGE_RX.test(text) && !/\b(meant|mean|only|not on)\b/i.test(text);
      const isQ = !change && (QUESTION_RX.test(text) || !hasAmount(text));
      let r;
      /* Paid from a card the app doesn't track: read it without writing, so nothing is saved to the wrong account. */
      const other = !isQ && !change && OTHER_CARD_RX.test(text);
      try {
        r = await MB.api.write(isQ ? 'ask' : other ? 'parse' : 'log', isQ ? {text, history: T.qa.slice(-3)} : other ? {text} : {text, canConfirm: 1});
        if (other && r && r.intent !== 'question') {
          const tx = r.tx || {};
          const missing = [];
          if (!(tx.amount > 0)) missing.push('amount');
          if (tx.type !== 'Transfer' && !tx.category) missing.push('category');
          if (tx.type !== 'Transfer') missing.push('account');
          missing.push('confirm');
          r = {saved: false, tx, missing, also: []};
        }
      }
      catch (e) {
        if (isQ && String(e && e.message) === 'unknown_action') {
          w.className = 'mb-bub is-app is-bad';
          w.textContent = 'Questions need a small update to the sheet script first. Nothing was logged.';
          return;
        }
        throw e;
      }
      w.remove();
      if (r.intent === 'question') {
        if (/^LOG\.?$/i.test(String(r.answer || '').trim())) {
          bub('app', 'Tell me the amount too, for example "20 dirhams coffee cash".');
          $('talk-hint').textContent = 'Tap the mic and say it with the amount.';
          return;
        }
        bub('app', r.answer || 'I couldn\'t find an answer to that.');
        if (r.answer) { T.qa.push({q: text, a: r.answer}); T.qa = T.qa.slice(-3); }
        $('talk-hint').textContent = 'Ask another question, or tap the mic to log something.';
        return;
      }
      if (r.saved) { doneBubble(r.tx, r.id, r.also); return; }
      if (r.intent === 'edit' || r.intent === 'delete') { handleChange(r); return; }
      T.pending = r.tx || {};
      T.also = r.also || [];
      T.text = text; T.otherCard = false; T.accChosen = false;
      T.missing = tidyPending(T.pending, (r.missing || []).slice(), text);
      if (!T.missing.length) { saveTalk(); return; }
      askNext();
    } catch (e) {
      const m = String(e && e.message || '');
      w.className = 'mb-bub is-app is-bad';
      w.textContent = m === 'gemini_off' ? 'Gemini isn\'t set up in the sheet yet, so use the form for now.'
        : m === 'unknown_action' ? 'The sheet script needs updating before voice logging works. Use the form for now.'
        : m;
      fallback(w, text);
      MB.api.refresh();
    } finally { talkBusy(false); }
  };
  /* ---------- Chat mode (Settings switch): Gemini keeps the whole conversation and works the sheet through the script ---------- */
  const CHAT_KEY = 'mb.chatMode';
  const chatOn = () => { try { return localStorage.getItem(CHAT_KEY) === '1'; } catch (e) { return false; } };
  const chatNote = (text) => { if (chatOn()) { T.chat.push({role: 'model', text}); T.chat = T.chat.slice(-16); } };
  const savedBubble = (tx, id) => {
    const b = bub('app', `Saved. ${describe(tx)}.`, 'is-ok');
    acts(b, [
      ['Undo', () => undo(id, b)],
      ['Change', () => { closeTalk(); openEdit(Object.assign({}, tx, {id})); }]
    ]);
  };
  const chatIt = async (text) => {
    const w = bub('app', 'Thinking…', 'is-wait');
    talkBusy(true);
    const history = T.chat.slice(-14);
    T.chat.push({role: 'user', text});
    try {
      const r = await MB.api.write('chat', {text, history});
      w.remove();
      const added = r.added || [];
      const props = r.proposals || [];
      let note = r.reply || '';
      bub('app', r.reply || 'Done.');
      added.forEach((a) => { savedBubble(a.tx, a.id); note += ` (Saved #${a.id}: ${shortTx(a.tx)})`; });
      if (added.length) {
        const left = (leftLine() + cycleLine()).trim();
        if (left) bub('app', left, 'is-tip');
        const last = added[added.length - 1];
        tipBubble(Object.assign({}, last.tx, {id: last.id}), 'add', []);
      }
      props.forEach((p) => {
        confirmChange(p.intent, p.candidate, p.change || {});
        note += ` (Shown with a button, waiting for their tap: ${p.intent === 'delete' ? 'remove' : 'change'} #${p.candidate.id})`;
      });
      T.chat.push({role: 'model', text: note || 'Done.'});
      T.chat = T.chat.slice(-16);
      $('talk-hint').textContent = props.length ? 'Tap a button to confirm, or keep talking.' : 'Keep talking, or tap the mic.';
    } catch (e) {
      T.chat.pop();
      const m = String(e && e.message || '');
      w.className = 'mb-bub is-app is-bad';
      w.textContent = m === 'gemini_off' ? 'Gemini isn\'t set up in the sheet yet, so use the form for now.'
        : m === 'unknown_action' ? 'Chat mode needs the newest sheet script. Turn it off in Settings for now.'
        : m;
      fallback(w, text);
      MB.api.refresh();
    } finally { talkBusy(false); }
  };

  /* ---------- Understand (newer sheet script): Gemini reads every message, the app only shows what comes back ----------
     The app sends the words as said, the last few turns and the entry waiting for an OK. Gemini decides what was meant;
     the script checks it. The app has no word rules here: buttons are taps, and anything said goes to Gemini. */
  const hist = (role, text) => { T.hist.push({role, text: String(text || '').slice(0, 500)}); T.hist = T.hist.slice(-12); };
  const pendingOut = (tx) => {
    const o = {};
    ['type', 'amount', 'items', 'note', 'category', 'subcategory', 'account', 'toAccount', 'date', 'cardTopUp'].forEach((k) => { if (tx[k] !== undefined && tx[k] !== '') o[k] = tx[k]; });
    return o;
  };
  const ASK2 = {amount: 'How much was it?', account: 'Which account did it come from: Current account, Cash or Savings?', category: 'Which category is it?', toAccount: 'Which account did the money go to?'};
  const showEntry = () => {
    const text = listText(T.pending);
    /* Only the newest card can save: an older one loses its buttons. */
    if (T.cardEl) { const old = T.cardEl.querySelector('.mb-bub-acts'); if (old) old.remove(); }
    const c = bub('app', text, 'is-list');
    T.cardEl = c;
    hist('app', text.split('\n').filter((l) => !/^Save it/.test(l)).join(' ') + ' (waiting for their OK)');
    acts(c, [
      ['Save it', () => { if (!T.pending || T.missing.length || T.cardEl !== c) return; c.querySelector('.mb-bub-acts').remove(); bub('me', 'Save it'); hist('user', 'Save it'); saveTalk(); }],
      ['Cancel', () => { if (!T.pending || T.cardEl !== c) return; c.querySelector('.mb-bub-acts').remove(); bub('me', 'Cancel'); hist('user', 'Cancel'); cancelTalk(); }]
    ]);
    $('talk-hint').textContent = 'Tap Save it, or tap the mic and say what to change.';
  };
  /* Something is still missing: Gemini's own question, with buttons where a tap can answer it. */
  const askFor = (question) => {
    const field = T.missing[0];
    const text = question || ASK2[field] || 'What should I change?';
    const b = bub('app', text);
    hist('app', text);
    const pick = (label, set) => [label, () => {
      if (!T.pending || T.missing[0] !== field) return;
      b.querySelector('.mb-bub-acts').remove();
      bub('me', label); hist('user', label);
      set(); T.missing.shift();
      if (T.missing.length) askFor(''); else showEntry();
    }];
    if (field === 'account') acts(b, ACCS.map((a) => pick(a, () => { T.pending.account = a; })));
    if (field === 'toAccount') acts(b, ACCS.filter((a) => a !== T.pending.account).map((a) => pick(a, () => { T.pending.toAccount = a; })));
    if (field === 'category') {
      const want = T.pending.type === 'Income' ? 'Income' : 'Expense';
      acts(b, catList().filter((c) => c.type === want).map((c) => pick(c.category, () => { T.pending.category = c.category; T.pending.subcategory = ''; })));
    }
    $('talk-hint').textContent = field === 'amount' ? 'Tap the mic and say it, or type it.' : 'Tap an answer, or tap the mic and say it.';
  };
  const understandIt = async (text) => {
    const w = bub('app', 'Working on it…', 'is-wait');
    talkBusy(true);
    const history = T.hist.slice(-10);
    hist('user', text);
    let legacy = false;
    try {
      const r = await MB.api.write('understand', {text, history, pending: T.pending ? pendingOut(T.pending) : null, qa: T.qa.slice(-3)});
      w.remove();
      const a = r.action;
      if (a === 'question') {
        const ans = r.answer || 'I couldn\'t find an answer to that.';
        bub('app', ans); hist('app', ans);
        if (r.answer) { T.qa.push({q: text, a: r.answer}); T.qa = T.qa.slice(-3); }
        $('talk-hint').textContent = T.pending ? 'Your entry is still waiting above. Tap Save it, or keep talking.' : 'Ask another question, or tap the mic to log something.';
        return;
      }
      if (a === 'entry' || a === 'save') {
        T.pending = r.tx || {};
        T.also = r.also || [];
        T.missing = (r.missing || []).slice();
        if (T.missing.length) { askFor(r.question); return; }
        if (a === 'save') { saveTalk(); return; }
        showEntry();
        return;
      }
      if (a === 'cancel') { cancelTalk(); hist('app', 'Nothing saved.'); return; }
      if (a === 'edit' || a === 'delete') { handleChange(r); hist('app', `(Showed a ${a === 'delete' ? 'remove' : 'change'} button for #${(r.candidates && r.candidates[0] && r.candidates[0].id) || '?'})`); return; }
      const rep = r.reply || 'Tell me what you spent, or ask me a question.';
      bub('app', rep); hist('app', rep);
      $('talk-hint').textContent = T.pending ? 'Your entry is still waiting above. Tap Save it, or keep talking.' : 'Tap the mic and say it.';
    } catch (e) {
      const m = String(e && e.message || '');
      if (m === 'unknown_action') { w.remove(); T.hist.pop(); legacy = true; return; }
      w.className = 'mb-bub is-app is-bad';
      w.textContent = m === 'gemini_off' ? 'Gemini isn\'t set up in the sheet yet, so use the form for now.' : m;
      fallback(w, text);
      MB.api.refresh();
    } finally {
      talkBusy(false);
      /* An older sheet script doesn't know this step yet: use the older way for the rest of this session. */
      if (legacy) { T.legacy = true; logIt(text); }
    }
  };

  const sendTalk = (text) => {
    text = String(text || '').trim();
    if (!text || T.busy) return;
    if (chatOn()) { bub('me', text); chatIt(text); return; }
    if (!T.legacy) { bub('me', text); understandIt(text); return; }
    /* Older sheet script only, below. */
    if (T.pending && T.missing.length) {
      /* A question, or no figure when the amount is what's missing: drop the half-finished log and answer it instead.
         A new name ("can you name it Spotify?") is never a question. */
      if (nameFrom(text)) { answer(text); return; }
      if (QUESTION_RX.test(text) || (T.missing[0] === 'amount' && !hasAmount(text))) { T.pending = null; T.missing = []; }
      else { answer(text); return; }
    }
    bub('me', text);
    logIt(text);
  };

  /* The mic keeps listening until you tap it again (or tap Send), however long you pause.
     Phones end each listening session after a short silence, so a new one starts at once
     and the words add up in the text box. Nothing is sent until you tap. */
  const HINT_LISTEN = 'Listening… take your time. Tap the mic when you\'re done.';
  const setLive = (on) => {
    $('talk-mic').classList.toggle('is-live', on);
    $('talk-mic').setAttribute('aria-label', on ? 'Done, send it' : 'Tap to speak');
    $('talk-cancel').hidden = !on;
  };
  const shownText = () => (T.done + ' ' + T.part).replace(/\s+/g, ' ').trim();
  const finishTalk = () => {
    const how = T.finish; T.finish = ''; T.listening = false;
    setLive(false);
    const text = $('talk-text').value.trim();
    T.done = ''; T.part = '';
    if (how === 'send' && text && !$('talk-sheet').hidden) { $('talk-text').value = ''; sendTalk(text); }
    else if (how === 'cancel') { $('talk-text').value = ''; $('talk-hint').textContent = 'Tap the mic and say it.'; }
    else if (text) $('talk-hint').textContent = 'Paused. Tap the arrow to send it, or the mic to keep talking.';
    else $('talk-hint').textContent = 'Tap the mic and say it.';
  };
  const stopTalkMic = (how) => {
    if (!T.listening) return;
    T.finish = how || 'cancel'; T.listening = false;
    if (T.rec) { try { T.rec.stop(); } catch (e) { T.rec = null; finishTalk(); } }
    else finishTalk();
  };
  const listenOnce = () => {
    const r = new SR();
    T.rec = r; T.part = '';
    r.lang = localStorage.getItem('mb.voiceLang') || 'en-US';
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (ev) => {
      if (T.rec !== r) return;
      T.part = Array.from(ev.results).map((x) => x[0].transcript).join(' ').trim();
      if (T.part) T.quiet = 0;
      $('talk-text').value = shownText();
    };
    r.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
        T.blocked = true;
        $('talk-hint').textContent = 'Allow the microphone for this app, then tap the mic again.';
      }
    };
    r.onend = () => {
      if (T.rec !== r) return;
      T.rec = null;
      T.done = shownText(); T.part = '';
      $('talk-text').value = T.done;
      if (!T.listening) { finishTalk(); return; }
      if (T.blocked || $('talk-sheet').hidden) { T.listening = false; finishTalk(); return; }
      /* About half a minute of silence in a row: pause, keep the words, send nothing. */
      if (++T.quiet > 4) { T.listening = false; finishTalk(); return; }
      setTimeout(() => { if (T.listening && !T.rec) { try { listenOnce(); } catch (e) { T.listening = false; finishTalk(); } } }, 150);
    };
    r.start();
  };
  /* Gemini listens: the app records the voice itself (16 kHz WAV), the sheet script sends it to Gemini,
     and the words come back in English. The phone's own speech typing stays as the fallback. */
  const A = {on: false, off: false, ctx: null, stream: null, src: null, node: null, chunks: [], len: 0, rate: 16000, peak: 0, t0: 0, timer: null, last: null};
  const MAX_SEC = 90;
  /* Gemini listening is always tried first; an older sheet script answers unknown_action and the phone's speech typing takes over. */
  const canRecord = () => !A.off && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  const recTick = () => {
    const sec = Math.floor((Date.now() - A.t0) / 1000);
    $('talk-hint').textContent = `Listening… ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}. Take your time, then tap the mic.`;
  };
  const toWav = () => {
    const out = 16000, ratio = A.rate / out, n = Math.floor(A.len / ratio);
    const all = new Float32Array(A.len);
    let o = 0;
    A.chunks.forEach((c) => { all.set(c, o); o += c.length; });
    const gain = A.peak > 0.02 && A.peak < 0.6 ? 0.85 / A.peak : 1;
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (at, str) => { for (let i = 0; i < str.length; i++) v.setUint8(at + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, out, true); v.setUint32(28, out * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * ratio), b = Math.min(A.len, Math.max(a + 1, Math.floor((i + 1) * ratio)));
      let x = 0;
      for (let k = a; k < b; k++) x += all[k];
      x = Math.max(-1, Math.min(1, (x / (b - a)) * gain));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    const u = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const recStop = (how) => {
    if (!A.on) return;
    A.on = false;
    clearInterval(A.timer);
    try { A.src.disconnect(); A.node.disconnect(); } catch (e) { /* ignore */ }
    try { A.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ }
    try { A.ctx.close(); } catch (e) { /* ignore */ }
    setLive(false);
    if (how !== 'send' || $('talk-sheet').hidden) { A.chunks = []; $('talk-hint').textContent = 'Tap the mic and say it.'; return; }
    if (A.len / A.rate < 0.7 || A.peak < 0.01) { A.chunks = []; $('talk-hint').textContent = 'I didn\'t hear anything. Tap the mic and try again.'; return; }
    A.last = toWav();
    A.chunks = [];
    hear(A.last);
  };
  const hear = async (audio) => {
    const w = bub('app', 'Listening back to what you said…', 'is-wait');
    talkBusy(true);
    let text = '';
    try {
      const r = await MB.api.write('hear', {audio, mime: 'audio/wav'});
      text = String(r.text || '').trim();
      w.remove();
    } catch (e) {
      const m = String(e && e.message || '');
      if (m === 'unknown_action') {
        A.off = true; w.remove();
        $('talk-hint').textContent = 'The sheet script needs its update before Gemini can listen. Tap the mic to use the phone\'s speech typing for now.';
        return;
      }
      w.className = 'mb-bub is-app is-bad';
      w.textContent = m === 'gemini_off' ? 'Gemini isn\'t set up in the sheet yet, so type it or use the form.' : m;
      acts(w, [['Try again', () => { w.remove(); hear(audio); }], ['Use the form', () => { closeTalk(); openAdd(); }]]);
      return;
    } finally { talkBusy(false); }
    if (!text) { $('talk-hint').textContent = 'I couldn\'t make out any words. Tap the mic and try again, or type it.'; return; }
    const typed = $('talk-text').value.trim();
    $('talk-text').value = '';
    sendTalk(typed ? typed + ' ' + text : text);
  };
  const recStart = async () => {
    A.on = true; A.chunks = []; A.len = 0; A.peak = 0;
    setLive(true);
    $('talk-hint').textContent = 'Starting the mic…';
    try {
      A.stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
    } catch (e) {
      A.on = false; setLive(false);
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { $('talk-hint').textContent = 'Allow the microphone for this app, then tap the mic again.'; return; }
      A.off = true; startTalkMic(); return;
    }
    if (!A.on) { A.stream.getTracks().forEach((t) => t.stop()); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    try { A.ctx = new AC({sampleRate: 16000}); } catch (e) { A.ctx = new AC(); }
    A.rate = A.ctx.sampleRate;
    A.src = A.ctx.createMediaStreamSource(A.stream);
    A.node = A.ctx.createScriptProcessor(4096, 1, 1);
    A.node.onaudioprocess = (ev) => {
      if (!A.on) return;
      const d = new Float32Array(ev.inputBuffer.getChannelData(0));
      for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > A.peak) A.peak = x; }
      A.chunks.push(d); A.len += d.length;
      if (A.len / A.rate > MAX_SEC) recStop('send');
    };
    A.src.connect(A.node); A.node.connect(A.ctx.destination);
    if (A.ctx.state === 'suspended') { try { await A.ctx.resume(); } catch (e) { /* ignore */ } }
    A.t0 = Date.now(); recTick();
    A.timer = setInterval(recTick, 1000);
  };
  const startTalkMic = () => {
    if (T.busy) return;
    if (A.on) { recStop('send'); return; }
    if (!T.listening && canRecord()) { recStart(); return; }
    if (!SR) { $('talk-hint').textContent = 'Voice isn\'t available here. Type it, or use the keyboard\'s mic.'; $('talk-text').focus(); return; }
    if (T.listening) { stopTalkMic('send'); return; }
    T.listening = true; T.finish = ''; T.blocked = false; T.quiet = 0;
    T.done = $('talk-text').value.trim(); T.part = '';
    setLive(true);
    $('talk-hint').textContent = HINT_LISTEN;
    try { listenOnce(); } catch (e) { T.rec = null; T.listening = false; finishTalk(); }
  };
  const closeTalk = () => {
    recStop('cancel');
    stopTalkMic('cancel');
    $('talk-text').value = '';
    $('talk-sheet').hidden = true;
    document.body.style.overflow = '';
  };
  const openTalk = (withMic) => {
    if (!MB.api.configured()) { showSetup(); return; }
    const r = MB.api.raw();
    if (r && !geminiOn()) { openAdd(); return; }
    chat.replaceChildren();
    T.pending = null; T.missing = []; T.qa = []; T.chat = []; T.hist = []; talkBusy(false);
    if (chatOn()) {
      bub('app', 'Hi! Tell me what you spent, ask anything about your money, or ask me to fix something.');
      $('talk-hint').textContent = 'Tap the mic and talk normally, or type below.';
    } else {
      bub('app', 'What did you spend or receive?');
      $('talk-hint').textContent = 'Tap the mic and say it, or type it below. For example "50 dirhams groceries cash".';
    }
    $('talk-text').value = '';
    $('talk-sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    /* Opens idle: type, or tap the mic to start listening. */
    if (withMic === true) startTalkMic();
  };

  $('talk-mic').addEventListener('click', startTalkMic);
  $('talk-close').addEventListener('click', closeTalk);
  $('talk-sheet').addEventListener('click', (ev) => { if (ev.target === $('talk-sheet')) closeTalk(); });
  $('talk-form').addEventListener('submit', (ev) => { ev.preventDefault(); if (A.on) { recStop('send'); return; } if (T.listening) { stopTalkMic('send'); return; } const v = $('talk-text').value; $('talk-text').value = ''; sendTalk(v); });
  $('talk-cancel').addEventListener('click', () => { if (A.on) recStop('cancel'); else stopTalkMic('cancel'); });
  $('talk-form-open').addEventListener('click', () => { closeTalk(); openAdd(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('talk-sheet').hidden) closeTalk(); });

  /* ---------- Wiring ---------- */
  $('log-open').addEventListener('click', () => openTalk());
  $('log-close').addEventListener('click', close);
  $('log-sheet').addEventListener('click', (ev) => { if (ev.target === $('log-sheet')) close(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('log-sheet').hidden) close(); });
  $('log-text').addEventListener('input', () => apply(parse($('log-text').value)));
  $('log-text').addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    if (geminiOn() && $('log-text').value.trim()) askGemini();
    else if ($('log-amount').value) save();
    else $('log-amount').focus();
  });
  $('log-ai').addEventListener('click', askGemini);
  $('log-note').addEventListener('input', () => { S.typedNote = true; });
  $('log-mic').addEventListener('click', startMic);
  document.querySelectorAll('#log-type button').forEach((b) => b.addEventListener('click', () => setType(b.dataset.v)));
  $('log-cat').addEventListener('change', () => fillSubs(''));
  document.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => setDate(isoDay(Number(b.dataset.day)))));
  $('log-date').addEventListener('change', () => setDate($('log-date').value));
  $('log-form').addEventListener('submit', (ev) => { ev.preventDefault(); save(); });
  $('log-delete').addEventListener('click', del);
  dash.onData(() => { if (!$('log-sheet').hidden && !catList().length) fillCats(); });

  /* ---------- Sheet connection ---------- */
  function showSetup() {
    const c = MB.getConfig();
    $('cfg-url').value = c ? c.url : '';
    $('cfg-key').value = c ? c.key : '';
    $('cfg-cancel').hidden = !c;
    $('cfg-chat-row').hidden = !c;
    $('cfg-chat').checked = chatOn();
    $('cfg-chat').setAttribute('aria-checked', String(chatOn()));
    $('cfg-msg').textContent = '';
    $('setup').hidden = false;
    if ($('setup').scrollIntoView) $('setup').scrollIntoView({block: 'start'});
  }
  MB.showSetup = showSetup;
  $('open-settings').addEventListener('click', () => { if ($('setup').hidden) showSetup(); else $('setup').hidden = true; });
  $('cfg-cancel').addEventListener('click', () => { $('setup').hidden = true; });
  $('cfg-chat').addEventListener('change', () => {
    const on = $('cfg-chat').checked;
    try { if (on) localStorage.setItem(CHAT_KEY, '1'); else localStorage.removeItem(CHAT_KEY); } catch (e) { /* ignore */ }
    $('cfg-chat').setAttribute('aria-checked', String(on));
    toast(on ? 'Chat mode is on. Tap the mic and talk normally.' : 'Chat mode is off. Back to the usual way.');
  });
  async function connectWith(c, m) {
    m.classList.remove('is-bad');
    m.textContent = 'Connecting…';
    await MB.setConfig(c);
    if (MB.hasData()) { m.textContent = ''; $('setup').hidden = true; toast('Connected to your sheet.'); return true; }
    m.textContent = MB.lastError() || 'Couldn\'t connect.'; m.classList.add('is-bad');
    return false;
  }
  $('cfg-save').addEventListener('click', async () => {
    const m = $('cfg-msg');
    const fromLink = MB.parseConnectLink($('cfg-url').value);
    if (fromLink) { await connectWith(fromLink, m); return; }
    const url = $('cfg-url').value.trim();
    const key = $('cfg-key').value.trim();
    m.classList.remove('is-bad');
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) { m.textContent = 'Paste the web app URL from Apps Script (it starts with https://script.google.com/).'; m.classList.add('is-bad'); return; }
    if (!key) { m.textContent = 'Paste the access key.'; m.classList.add('is-bad'); return; }
    await connectWith({url, key}, m);
  });
  $('cfg-url').addEventListener('input', () => { const c = MB.parseConnectLink($('cfg-url').value); if (c) connectWith(c, $('cfg-msg')); });

  /* Scan the sheet's "Connect phone" code with the camera, inside the app itself */
  let scanStream = null, scanTimer = 0;
  const loadJsQR = () => window.jsQR ? Promise.resolve(window.jsQR) : new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = () => ok(window.jsQR); s.onerror = bad; document.head.appendChild(s);
  });
  function stopScan() {
    clearTimeout(scanTimer); scanTimer = 0;
    if (scanStream) scanStream.getTracks().forEach((t) => t.stop());
    scanStream = null;
    $('cfg-video').srcObject = null;
    $('cfg-scanbox').hidden = true;
    $('cfg-scan').hidden = false;
  }
  async function startScan() {
    const m = $('cfg-msg');
    m.classList.remove('is-bad');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { m.textContent = 'This phone can\'t open the camera here. Use "Type it in instead".'; m.classList.add('is-bad'); return; }
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false});
    } catch (e) {
      m.textContent = 'The camera didn\'t open. Allow the camera for this app, then tap Scan the code again.'; m.classList.add('is-bad'); return;
    }
    const v = $('cfg-video');
    v.srcObject = scanStream;
    $('cfg-scan').hidden = true;
    $('cfg-scanbox').hidden = false;
    try { await v.play(); } catch (e) { /* ignore */ }
    m.textContent = 'Point the camera at the code on your computer.';
    let detector = null;
    try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({formats: ['qr_code']}); } catch (e) { detector = null; }
    let decode = null;
    if (!detector) { try { decode = await loadJsQR(); } catch (e) { stopScan(); m.textContent = 'The scanner didn\'t load. Check the connection and try again.'; m.classList.add('is-bad'); return; } }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    const tick = async () => {
      if (!scanStream) return;
      let text = '';
      try {
        if (v.readyState >= 2 && v.videoWidth) {
          if (detector) {
            const codes = await detector.detect(v);
            text = codes.length ? codes[0].rawValue : '';
          } else {
            const w = Math.min(v.videoWidth, 800), h = Math.round(v.videoHeight * w / v.videoWidth);
            canvas.width = w; canvas.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const r = decode(ctx.getImageData(0, 0, w, h).data, w, h, {inversionAttempts: 'dontInvert'});
            text = r ? r.data : '';
          }
        }
      } catch (e) { text = ''; }
      if (text) {
        const c = MB.parseConnectLink(text);
        if (c) { stopScan(); await connectWith(c, m); return; }
        m.textContent = 'That code isn\'t the Connect phone code. Open Extensions > Macros > Connect phone in your sheet.';
      }
      scanTimer = setTimeout(tick, 250);
    };
    tick();
  }
  $('cfg-scan').addEventListener('click', startScan);
  $('cfg-scanstop').addEventListener('click', () => { stopScan(); $('cfg-msg').textContent = ''; });
  $('cfg-cancel').addEventListener('click', stopScan);
  $('open-settings').addEventListener('click', () => { if ($('setup').hidden) stopScan(); });

  window.MBLog = {openAdd, openEdit, openTalk, confirmToast, parse};
})();
/* Home-screen shortcut "Log a transaction" opens straight into the log sheet */
if (location.hash === '#log') { history.replaceState(null, '', location.pathname); setTimeout(() => window.MBLog.openTalk(false), 0); }
