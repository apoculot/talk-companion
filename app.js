(function () {
'use strict';
const P = window.Parse, $ = (s, r) => (r || document).querySelector(s), app = $('#app'), sheet = $('#sheet'), toastEl = $('#toast');
const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- Saved on the device ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('tc.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('tc.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('tc.' + k); } catch (e) { } }
};
let D = store.get('data', { talks: [], runs: [], rev: '' });
let Q = store.get('queue', []);
let CFG = Object.assign({ wpm: 110, size: 0, readSecs: 30, midday: 4 }, store.get('cfg', {}));
let CODE = store.get('code', '');
let live = store.get('live', null);
let draft = store.get('draft', null);
const saveCfg = () => store.set('cfg', CFG);
function saveData() {
  if (!store.set('data', D)) toast('This phone is out of storage. Free some space, then try again.');
}

// ---------- Icons ----------
const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.8"/><circle cx="8" cy="17" r="2.8"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>', lib: '<path d="M5 4h4v16H5zM9 4h4v16H9zM14.5 5l3.8-1 3.7 15-3.8 1z"/>', clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
  book: '<path d="M12 6.5C10 5 7.5 4.5 4 4.5v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-14c-3.5 0-6 .5-8 2zM12 6.5v14"/>', find: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', pen: '<path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5"/>'
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`;
const PDF = '<svg aria-hidden="true" width="54" height="68" viewBox="0 0 62 78" style="flex:none"><path d="M6 0h36l20 20v52a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" fill="#7A1F3D"/><path d="M42 0l20 20H48a6 6 0 0 1-6-6z" fill="#D9A3B3"/><path d="M12 32h38M12 41h38M12 50h26" stroke="#F3D5DE" stroke-width="3" stroke-linecap="round"/><text x="12" y="69" fill="#fff" font-size="13" font-weight="800">PDF</text></svg>';

// ---------- Dates and times ----------
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = (s) => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const today = () => iso(new Date());
const daysTo = (s) => Math.round((day(s) - day(today())) / 864e5);
const nice = (s, y) => (s ? day(s).toLocaleDateString('en-US', Object.assign({ weekday: 'long', month: 'short', day: 'numeric' }, y ? { weekday: 'short', year: 'numeric' } : {})) : 'No date');
function nextDay(dow) { const d = new Date(); d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7 || 7)); return iso(d); }
const mmss = (s) => { const n = Math.floor(Math.abs(s) + 1e-6); return Math.floor(n / 60) + ':' + pad(n % 60); };
const span = (s) => { const n = Math.round(Math.abs(s)); return n < 60 ? n + ' s' : mmss(n); };

// Minutes as a label: 3, or 2:30 when it is not a whole number.
const ml = (m) => (Math.abs(m - Math.round(m)) < 0.01 ? String(Math.round(m)) : mmss(m * 60));

// ---------- Talks ----------
const KIND = { public: 'Public talk', kayamanan: 'Kayamanan', ministeryo: 'Ministeryo', pamumuhay: 'Pamumuhay', other: 'Other' };
const LIMIT = { public: 30, kayamanan: 10, ministeryo: 3, pamumuhay: 15, other: 10 };
const IDEAS = { kayamanan: ['Espirituwal na Hiyas'], ministeryo: ['Pagpapasimula ng Pakikipag-usap', 'Pagdalaw-Muli', 'Paggawa ng mga Alagad'], pamumuhay: ['Pag-aaral ng Kongregasyon sa Bibliya', 'Recap ng pulong'], public: [], other: [] };
const LONG = { 'Pag-aaral ng Kongregasyon sa Bibliya': 30, 'Recap ng pulong': 3 };
const isMid = (t) => t.kind === 'kayamanan' || t.kind === 'ministeryo' || t.kind === 'pamumuhay';
const talk = (id) => D.talks.find((t) => t.id === id);
const runsOf = (id) => D.runs.filter((r) => r.talkId === id).sort((a, b) => a.at - b.at);
const planOf = (t) => t.sections.map((s) => s.min * 60);
const total = (t) => t.sections.reduce((a, s) => a + s.min, 0);
const hasScript = (t) => t.sections.some((s) => (s.script || '').trim());
const asks = (t) => t.sections.reduce((a, s) => a + P.blocks(s.script).filter((b) => b.t === 'ask').length, 0);
function longest(run) {
  let best = -1, d = 30;
  run.secs.forEach((x, i) => { const o = x - (run.plan[i] || 0); if (o > d) { d = o; best = i; } });
  return best;
}
function putTalk(t, quiet) {
  t.updated = Math.max(Date.now(), (t.updated || 0) + 1);
  const i = D.talks.findIndex((x) => x.id === t.id);
  if (i < 0) D.talks.push(t); else D.talks[i] = t;
  saveData(); queue({ op: 'talk', item: t }, quiet);
}
function dropTalk(id) {
  const t = talk(id); if (!t) return;
  D.talks = D.talks.filter((x) => x.id !== id); saveData();
  queue({ op: 'talk', item: { id, title: t.title, updated: Date.now(), deleted: true, sample: t.sample } });
}
function status(t) {
  const r = runsOf(t.id), last = r[r.length - 1], n = asks(t);
  if (last) return [`Rehearsed at ${mmss(last.total)}`, last.total > t.limit * 60 + 15 ? 'or' : 'blue'];
  if (n > 2) return [n + ' side questions ready', 'blue'];
  if (hasScript(t)) return ['Script added, not rehearsed yet', 'or'];
  if (t.sections.some((s) => s.points && s.points.length)) return ['Outline only, no script yet', 'or'];
  return ['No script yet', 'or'];
}

// ---------- Talking to the private side ----------
let syncing = false, again = false, syncTimer = 0, trouble = '';
const online = () => !!(CODE && window.TC_API);
async function call(action, body, ms) {
  if (!online()) throw new Error('Connect the app first. Open Settings and enter your app code.');
  const ctl = new AbortController(), k = setTimeout(() => ctl.abort(), ms || 60000);
  let res;
  try {
    const r = await fetch(window.TC_API, { method: 'POST', body: JSON.stringify(Object.assign({ code: CODE, action }, body)), signal: ctl.signal, redirect: 'follow' });
    res = await r.json();
  } catch (e) { const x = new Error('No signal, or Google did not answer. Try again in a moment.'); x.net = true; throw x; } finally { clearTimeout(k); }
  if (!res.ok) { const x = new Error(res.error === 'code' ? 'That app code is not right.' : res.error); x.code = res.error === 'code'; throw x; }
  return res;
}
function queue(op, quiet) {
  if (op.item && (op.item.sample || (op.op === 'run' && (talk(op.item.talkId) || {}).sample))) return;
  if (op.op === 'talk') Q = Q.filter((o) => !(o.op === 'talk' && o.item.id === op.item.id));
  Q.push(JSON.parse(JSON.stringify(op)));
  store.set('queue', Q);
  clearTimeout(syncTimer); syncTimer = setTimeout(sync, quiet ? 4000 : 600);
}
async function sync(force) {
  if (!online()) return false;
  if (syncing) { again = true; return false; }
  syncing = true;
  const sent = Q.slice(), n = sent.length;
  let ok = false;
  try {
    const r = await call('sync', { ops: sent, rev: D.rev, force: force === true });
    Q = Q.filter((o) => !sent.includes(o)); store.set('queue', Q);
    trouble = ''; ok = true;
    if (!r.same) {
      const keep = D.talks.filter((t) => t.sample), kr = D.runs.filter((x) => keep.some((t) => t.id === x.talkId));
      const talks = r.talks || [], runs = r.runs || [];
      Q.forEach((o) => {
        const list = o.op === 'talk' ? talks : o.op === 'run' ? runs : null; if (!list) return;
        const i = list.findIndex((x) => x.id === o.item.id);
        if (o.item.deleted) { if (i >= 0) list.splice(i, 1); } else if (i < 0) list.push(o.item); else list[i] = o.item;
      });
      D = { talks: talks.concat(keep), runs: runs.concat(kr), rev: r.rev };
      saveData();
    }
    const got = takeInbox(r.inbox || []);
    if (!r.same || n || got) refresh();
    if (got && view.name !== 'script') toast(got === 1 ? 'A new part from Claude is ready.' : got + ' new parts from Claude are ready.');
  } catch (e) { trouble = e.message; if (e.code) refresh(); }
  syncing = false;
  if (ok) loadPrep();
  if (again) { again = false; setTimeout(sync, 50); }
  return ok;
}
function takeInbox(files) {
  let n = 0;
  files.forEach((f) => {
    P.parseInbox(f.text, f.name).forEach((p, i) => {
      const id = 'in-' + f.id.replace(/[^\w-]/g, '').slice(0, 60) + '-' + i;
      if (talk(id)) return;
      putTalk(Object.assign({ id, created: Date.now(), src: 'claude' }, p, { date: p.date || (p.kind === 'public' ? nextDay(0) : nextDay(CFG.midday)) }), true); n++;
    });
    if (!Q.some((o) => o.op === 'inboxDone' && o.id === f.id)) queue({ op: 'inboxDone', id: f.id }, true);
  });
  return n;
}

// ---------- Screens ----------
// A new version is on the device and takes over at the next quiet moment.
let fresh = false;
function useFresh() {
  if (!fresh || (live && live.on) || !sheet.hidden || !['week', 'prep', 'read', 'library', 'runs', 'run', 'settings', 'talk', 'outline'].includes(view.name)) return;
  fresh = false; store.set('updated', true); location.reload();
}
let view = { name: 'week' }, libQ = '', libTab = 0;
const screens = {};
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')), a = h.split('/');
  view = { name: screens[a[0]] ? a[0] : 'week', id: a[1], n: a[2], k: a[3] };
  closeSheet(); draw(); useFresh();
}
const go = (h, swap) => { if (location.hash === '#' + h) draw(); else if (swap) { history.replaceState(null, '', '#' + h); route(); } else location.hash = h; };
function draw() {
  if (view.name !== 'script') leaveScript();
  app.innerHTML = `<div class="page ${view.name === 'script' ? 'run' : ''}">${screens[view.name](view)}</div>`;
  if (after[view.name]) after[view.name](view);
}
const after = {};
// A background update must not disturb typing, the timer or an open panel.
function refresh() { if (sheet.hidden && ['week', 'prep', 'library', 'runs', 'settings', 'talk'].includes(view.name) && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { const b = $('.body'), y = b ? b.scrollTop : 0; draw(); if ($('.body')) $('.body').scrollTop = y; } }
const back = (title, to, extra) => `<header class="head back"><div><button class="ib" data-go="${esc(to)}" aria-label="Back">${ic('back')}</button><h1>${esc(title)}</h1>${extra || ''}</div></header>`;
const nav = (on) => `<nav class="nav"><div>${[['week', 'cal', 'This week'], ['prep', 'book', 'Weekly prep'], ['library', 'lib', 'Library'], ['runs', 'clock', 'Rehearsals']].map((x) => `<button data-go="${x[0]}" ${x[0] === on ? 'aria-current="page"' : ''}>${ic(x[1])}${x[2]}</button>`).join('')}</div></nav>`;
const gone = () => `${back('Not found', 'week')}<div class="body"><div class="in"><p>This talk was deleted.</p></div></div>`;

function partRow(t) {
  const s = status(t);
  return `<button class="part" data-go="talk/${esc(t.id)}"><span class="m"><b>${t.limit}</b>min</span><span class="t"><b>${esc(t.title)}</b><span class="${s[1]}">${s[0]}</span></span>${ic('next')}</button>`;
}
screens.week = () => {
  const up = D.talks.filter((t) => !t.givenOn && t.date >= today()).sort((a, b) => a.date.localeCompare(b.date) || (a.created || 0) - (b.created || 0));
  const late = D.talks.filter((t) => !t.givenOn && t.date < today()).sort((a, b) => b.date.localeCompare(a.date));
  const top = up.find((t) => t.kind === 'public' && daysTo(t.date) <= 21) || up[0];
  let h = `<header class="head"><div><h1>This week</h1><button class="ib" data-go="settings" aria-label="Settings">${ic('gear')}</button><button class="pill" data-go="add">${ic('plus')}Add talk</button></div></header><div class="body"><div class="in">`;
  if (live && talk(live.id)) h += `<div class="note"><span><b>${esc(talk(live.id).title)}</b> is still open at ${mmss(liveTotal())}.</span><button class="btn main" data-go="script/${esc(live.id)}">Continue</button></div>`;
  if (!installed && !store.get('noinstall', false)) h += `<div class="note"><span><b>Put the app on your home screen.</b> It gets its own icon and opens in full screen.</span><div style="display:flex;gap:16px;align-items:center"><button class="btn main" data-act="install">Show me how</button><button class="lnk s" data-act="noinstall">Hide</button></div></div>`;
  if (!CODE) h += `<div class="note"><span><b>Connect the app</b> to read PDF outlines and keep your talks safe in your Google Drive.</span><button class="btn main" data-act="connect">Enter app code</button></div>`;
  else if (trouble && /code/.test(trouble)) h += `<div class="note warn"><span>${esc(trouble)}</span><button class="btn" data-act="connect">Enter app code</button></div>`;
  if (top) {
    const r = runsOf(top.id), last = r[r.length - 1], hot = last ? longest(last) : -1;
    h += `<section class="hero"><div class="top"><span>${esc(nice(top.date))}</span><span>${KIND[top.kind]}, ${top.limit} min</span></div><h2><button data-go="talk/${esc(top.id)}">${esc(top.title)}</button></h2>
    <div><div class="bars" aria-hidden="true">${top.sections.map((s, i) => `<i class="${i === hot ? 'hot' : ''}" style="flex:${s.min}"></i>`).join('')}</div>
    ${last ? `<button class="last" data-go="run/${esc(last.id)}"><span>Rehearsed at ${mmss(last.total)}.${hot >= 0 ? ` Section ${hot + 1} ran long.` : ''}</span><u>${hot >= 0 ? 'See why' : 'See result'}</u></button>` : `<div class="last"><span>${status(top)[0]}</span></div>`}</div>
    <div class="two"><button class="btn white" data-go="script/${esc(top.id)}">Open script</button><button class="btn ring" data-act="rehearse" data-id="${esc(top.id)}">Rehearse</button></div></section>`;
  }
  const groups = {};
  up.filter((t) => t !== top).forEach((t) => { const k = t.date + '|' + (isMid(t) ? 'Midweek meeting' : KIND[t.kind]); (groups[k] = groups[k] || []).push(t); });
  Object.keys(groups).sort().forEach((k) => { const g = k.split('|'); h += `<div class="group"><h2>${g[1]}</h2><span class="s mute">${esc(nice(g[0]))}</span></div><div class="card rowline">${groups[k].map(partRow).join('')}</div>`; });
  if (late.length) h += `<div class="group"><h2>Date has passed</h2><button class="lnk s" data-act="allgiven">Mark as given</button></div><div class="card rowline">${late.map(partRow).join('')}</div>`;
  if (CODE && prepNew()) h += `<div class="note"><span><b>This week's prep is ready.</b> ${esc(PREPS.list.filter((f) => f.week === monday()).map((f) => PK[f.kind]).join(', '))}.</span><button class="btn main" data-go="prep">Open</button></div>`;
  if (CODE && (up.length || late.length)) h += `<button class="btn white" data-act="prep">Pick from this week's prep</button>`;
  if (!up.length && !late.length) h += `<div class="empty">${PDF}<h2>No talks yet</h2><p>Add your outline and your script, or look around with a practice talk first.</p><button class="btn main" data-go="add">Add a talk</button>${CODE ? '<button class="btn white" data-act="prep">Pick from this week\'s prep</button>' : ''}<button class="lnk" data-act="sample">Try a practice talk</button></div>`;
  h += `<button class="lnk q" data-go="settings" style="align-self:center">Version ${esc(window.TC_VERSION)}</button>`;
  return h + '</div></div>' + nav('week');
};

// ---------- Add a talk ----------
let file = null, sfile = null, form = null;
const freshForm = () => ({ kind: 'public', date: nextDay(0), limit: 30, title: '', src: 'file', script: '', doc: null, ol: '' });
const formOut = (f) => (f.ol ? OUT.find((o) => o.k === f.ol) : null);
const SCR = '<svg aria-hidden="true" width="54" height="68" viewBox="0 0 62 78" style="flex:none"><path d="M6 0h36l20 20v52a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" fill="#1F5FA8"/><path d="M42 0l20 20H48a6 6 0 0 1-6-6z" fill="#B7D2EE"/><path d="M12 30h38M12 39h38M12 48h38M12 57h24" stroke="#DCE9F7" stroke-width="3" stroke-linecap="round"/></svg>';
const drop = (id, art, f, ask, hint, accept) => `<label class="drop ${f ? 'has' : ''}"><input id="${id}" type="file" ${accept} aria-label="${ask}">${art}<span><b>${f ? esc(f.name) : ask}</b><span class="s mute">${f ? 'Ready. Tap to change it.' : hint}</span></span></label>`;
const ANYDOC = 'accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"';
const formScript = (f) => (f.src === 'file' ? !!sfile : f.src === 'paste' ? !!f.script.trim() : !!f.doc);
screens.add = () => {
  if (!form) { form = Object.assign(freshForm(), store.get('form', null) || {}); if (form.src === 'none' || (form.src === 'doc' && !form.doc) || (form.src === 'paste' && !form.script.trim())) form.src = 'file'; }
  const f = form, ol = formOut(f), both = (file || ol) && formScript(f);
  return back('Add a talk', 'week') + `<div class="body"><div class="in">
  <div class="stack"><h2>Outline</h2>${ol ? `<button class="drop has" data-act="pickol" style="width:100%">${PDF}<span><b>${ol.n ? ol.n + '. ' : ''}${esc(ol.title)}</b><span class="s mute">From your library. Tap to change it.</span></span></button><div class="chips"><button class="chip s" data-act="nool">Upload a PDF</button></div>` : drop('pdf', PDF, file, 'Choose the outline', 'PDF, from Files, Messenger or email', 'accept="application/pdf,.pdf"') + (OUT.length ? '<div class="chips"><button class="chip s" data-act="pickol">Choose from my library</button></div>' : '')}</div>
  <div class="stack"><h2>Script</h2>
  ${f.src === 'file' ? drop('sfile', SCR, sfile, 'Choose the script', 'PDF, Word or text file', ANYDOC) : ''}
  ${f.src === 'paste' ? `<textarea class="inp" style="margin:0" id="f-script" data-f="script" rows="7" aria-label="Script" placeholder="Paste the whole script here. The app puts each part under its section.">${esc(f.script)}</textarea>` : ''}
  ${f.src === 'doc' ? `<button class="drop has" data-act="pickdoc" style="width:100%">${SCR}<span><b>${esc(f.doc ? f.doc.name : 'Choose a Google Doc')}</b><span class="s mute">Google Doc. Tap to change it.</span></span></button>` : ''}
  <div class="chips">${[['file', 'Upload a file'], ['paste', 'Paste it'], ['doc', 'Google Doc']].filter((x) => x[0] !== f.src).map((x) => `<button class="chip s" data-act="src" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>
  <p class="s mute">No script yet? Leave it empty and add it later.</p></div>
  <div class="stack"><h2>What kind of part is it?</h2><div class="chips">${Object.keys(KIND).map((k) => `<button class="chip" data-act="kind" data-k="${k}" aria-pressed="${k === f.kind}">${KIND[k]}</button>`).join('')}</div></div>
  <div><label class="f" for="f-title">Title<input id="f-title" data-f="title" value="${esc(f.title)}" placeholder="Leave empty to use the outline's" autocomplete="off"></label>${IDEAS[f.kind].length ? `<div class="chips" style="margin-top:8px">${IDEAS[f.kind].map((t) => `<button class="chip s" data-act="idea" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}</div>
  <div class="two"><label class="f" for="f-date">Date<input id="f-date" type="date" data-f="date" value="${esc(f.date)}"></label><label class="f" for="f-limit">Minutes<input id="f-limit" type="number" inputmode="numeric" min="1" max="120" data-f="limit" value="${f.limit}"></label></div>
  </div></div>
  <div class="foot"><p id="add-err" class="err" role="alert" style="margin-bottom:10px" hidden></p><button class="btn main tall" id="read" data-act="read" style="width:100%">${both ? 'Read the outline and script' : file || ol ? 'Read the outline' : formScript(f) ? 'Read the script' : 'Continue'}</button></div>`;
};
function toB64(f) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('That file could not be opened.')); r.readAsDataURL(f); }); }
// Words of a file. Reads it on the phone; only a PDF made of pictures goes to Google Drive to be read.
async function fileText(f, step, what) {
  const r = await Files.read(f, (n, of) => step(`${what}, page ${n} of ${of}`));
  if (r.kind !== 'pdf' || P.words(r.text) >= 25) return { text: r.text, kind: r.kind };
  if (f.size > 15 * 1024 * 1024) throw new Error(`${f.name} is a scan and too big to read. Use one under 15 MB.`);
  step(what + ' from a scan');
  const g = await call('readPdf', { name: f.name, b64: await toB64(f) }, 150000);
  if (P.words(g.text) < 5) throw new Error(`No words were found in ${f.name}. Try a clearer copy.`);
  return { text: g.text, kind: 'pdf', pdfId: g.pdfId };
}
const scriptText = (r) => (r.kind === 'pdf' ? P.unwrap(r.text) : r.text);
// Several outlines in one PDF: ask which one. The talk that matches the script or the title is listed first.
let pick = null;
function chooseOutline(list, script, title, from) {
  const top = script.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 15).concat(title || []);
  list.forEach((o) => { o.like = Math.max(0, ...top.map((l) => (P.words(l) < 25 ? P.alike(l.replace(/^#+\s*|\*\*/g, ''), o.title) : 0))) > 0.7; });
  return new Promise((ok) => {
    pick = { list, ok };
    openSheet(`<h2>Which talk is it?</h2><p class="mute">${from || 'This PDF has'} ${list.length} ${list.length === 1 ? 'outline' : 'outlines'}.</p><input class="inp" id="olq" type="search" placeholder="Number or words in the title" autocomplete="off" style="margin:0"><div id="ollist" class="card rowline">${outlineRows('')}</div><button class="btn" data-act="closesheet">Cancel</button>`);
  });
}
function outlineRows(q) {
  const w = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const l = pick.list.map((o, i) => ({ o, i })).filter((x) => w.every((k) => (/^\d+$/.test(k) ? String(x.o.n || x.i + 1) === k : x.o.title.toLowerCase().includes(k)))).sort((a, b) => b.o.like - a.o.like || a.i - b.i);
  return l.slice(0, 250).map((x) => `<button class="part" data-act="useoutline" data-i="${x.i}"><span class="m"><b class="num" ${String(x.o.n).length > 2 ? 'style="font-size:18px"' : ''}>${x.o.n || x.i + 1}</b></span><span class="t"><b>${esc(x.o.title)}</b>${x.o.like ? '<span class="blue">Matches your script</span>' : ''}</span>${ic('next')}</button>`).join('') || '<p class="mute" style="padding:14px 0">No outline matches.</p>';
}
async function readAll(btn) {
  const f = form, say = (t) => { const e = $('#add-err'); if (e) { e.textContent = t; e.hidden = !t; } };
  say('');
  let limit = Math.round(+f.limit);
  if (!(limit >= 1 && limit <= 120)) return say('Enter the minutes, from 1 to 120.');
  if (!f.date) return say('Choose the date.');
  const ol = formOut(f);
  if (!file && !ol && !formScript(f) && !f.title.trim()) return say('Add the outline, a script or a title.');
  const label = btn.textContent; btn.disabled = true;
  const step = (t) => { btn.innerHTML = `<span class="spin"></span><span>${esc(t)}</span>`; };
  try {
    let script = '', out = null, pdf = {}, split = '', keep = null;
    if (f.src === 'paste') script = f.script;
    else if (f.src === 'doc' && f.doc) { step('Getting the script'); script = (await call('readDoc', { id: f.doc.id })).text; }
    else if (sfile) { step('Reading the script'); script = scriptText(await fileText(sfile, step, 'Reading the script')); if (P.words(script) < 5) throw new Error(`No words were found in ${sfile.name}.`); }
    if (ol) { out = P.parseOutline(ol.text, limit); pdf = { outlineNo: ol.n || 0 }; if (limit === 30) limit = ol.min || limit; }
    else if (file) {
      step('Reading the outline');
      const r = await fileText(file, step, 'Reading the outline'), many = P.outlineList(r.text, limit);
      let text = r.text;
      if (many.length) saveOutlines(many);
      if (many.length) { const i = await chooseOutline(many, script, f.title); if (i === null) { btn.disabled = false; btn.textContent = label; return; } text = many[i].text; pdf = { pdfName: file.name, outlineNo: many[i].n || 0 }; }
      else { pdf = { pdfName: file.name, pdfId: r.pdfId || '' }; if (!r.pdfId && file.size < 15 * 1024 * 1024) keep = file; }
      out = P.parseOutline(text, limit);
      if (out.said && limit === 30) limit = out.said;
    }
    // The file given as the outline is the whole script: its text goes to both pages.
    const prose = out && P.isProse(out.sections), own = () => { out.sections.forEach((x, i, all) => { if (!i) P.outlineToScript(all).forEach((y, j) => { all[j].script = y; }); }); split = 'titles'; };
    if (prose && !script.trim()) own();
    else if (out && script.trim()) { const s = P.splitScript(script, out.sections); out.sections.forEach((x, i) => { x.script = s.parts[i]; }); split = s.how; if (prose && P.textInOutline(out.sections)) own(); }
    else if (!out && script.trim()) { out = P.sectionsFromScript(script, limit); out.how = 'script'; }
    else if (!out) out = { title: '', sections: [{ name: f.title.trim() || 'Bahagi', min: limit, points: [], refs: [], reads: [], script: '' }], how: 'blank' };
    draft = Object.assign({ id: uid('t'), kind: f.kind, date: f.date, limit, title: f.title.trim() || out.title || KIND[f.kind], notes: out.notes || [], sections: out.sections, how: out.how, split, created: Date.now() }, pdf);
    store.set('draft', draft); keepPdf = keep ? { id: draft.id, file: keep } : null; go('check');
  } catch (e) { say(e.message); }
  btn.disabled = false; btn.textContent = label;
}
// After saving, a copy of a single outline PDF goes to Drive, so "Open the original PDF" works.
let keepPdf = null;
async function storePdf(k) {
  if (!online()) return;
  try { const r = await call('readPdf', { name: k.file.name, b64: await toB64(k.file) }, 150000), t = talk(k.id); if (t && r.pdfId) { t.pdfId = r.pdfId; putTalk(t, true); refresh(); } } catch (e) { }
}

// ---------- Add or replace the script of a talk ----------
let docFor = 'form';
function scriptSheet() {
  const t = talk(view.id), n = t.sections.length;
  openSheet(`<h2>${hasScript(t) ? 'Replace the script' : 'Add the script'}</h2><p class="mute">${n > 1 ? `The app puts it into your ${n} sections by their titles. ` : ''}${hasScript(t) ? 'You can undo this.' : ''}</p>${drop('tfile', SCR, null, 'Choose the script', 'PDF, Word or text file', ANYDOC)}<textarea class="inp" id="wh" rows="5" style="margin:0" aria-label="Whole script" placeholder="Or paste it here"></textarea><p class="err" id="sc-err" role="alert" hidden></p><button class="btn main" data-act="usewhole">Use this script</button><div class="two"><button class="btn" data-act="tdoc">Google Doc</button><button class="btn" data-act="closesheet">Cancel</button></div>`);
}
function applyScript(id, text) {
  const t = talk(id); if (!t || !text.trim()) return;
  const old = t.sections.map((s) => s.script), r = P.splitScript(text, t.sections);
  t.sections.forEach((s, i) => { s.script = r.parts[i]; }); putTalk(t); closeSheet();
  if (view.name === 'talk') draw(); else go('talk/' + id);
  toast(r.how === 'time' ? 'Divided by time, because no section titles matched. Check each section.' : 'Script added. Tap Rehearse to try it.', 'Undo', () => { t.sections.forEach((s, i) => { s.script = old[i]; }); putTalk(t); draw(); });
}
const scErr = (m) => { const e = $('#sc-err'); if (e) { e.textContent = m; e.hidden = !m; } };

// ---------- Check the outline ----------
const secScript = (s) => { if (!draft.sections.some((x) => (x.script || '').trim())) return ''; const e = P.estimate(s.script, CFG.wpm, CFG.readSecs), over = e.secs > s.min * 60 + 30; return `<span class="s ${over ? 'or b' : 'mute'}" style="display:block">${e.words ? `Script: ${e.words} words, about ${mmss(Math.round(e.secs / 10) * 10)}` : 'No script for this section'}</span>`; };
const checkNote = (t) => {
  const n = t.sections.length, a = n === 1 ? '1 section' : n + ' sections';
  const first = { minutes: `${a} found in your PDF.`, headings: `${a} found. The PDF has no minutes, so I shared out the time.`, none: 'No sections were found in this PDF. Add them below.', script: `${a} found in your script.`, blank: 'Add sections if you want a timer for each one.' }[t.how] || `${a}.`;
  return first + ' Fix a title or the minutes if needed.';
};
screens.check = (v) => {
  const t = v.id ? talk(v.id) : draft;
  if (!t) return gone();
  if (v.id && (!draft || draft.id !== v.id || !draft.editing)) { draft = JSON.parse(JSON.stringify(t)); draft.editing = true; draft.how = ''; draft.split = ''; }
  const d = draft;
  return back(d.editing ? 'Edit the outline' : 'Check the outline', d.editing ? 'talk/' + d.id : 'add') + `<div class="body"><div class="in">
  <p class="mute" style="padding:0 4px">${checkNote(d)}</p>
  ${d.split === 'time' ? '<div class="note warn"><span><b>Check where the script was cut.</b> It has no matching headings, so I divided it by the planned minutes. You can move text later with Edit script.</span></div>' : ''}
  ${!d.editing && d.sections.some((s) => (s.script || '').trim()) && d.split !== 'time' ? `<div class="note"><span><b>Script added.</b> ${d.sections.length > 1 ? 'Each part is under its section, with the time it should take.' : 'It is ready to rehearse.'}</span></div>` : ''}
  <label class="f" for="d-title">Title<input id="d-title" value="${esc(d.title)}" autocomplete="off"></label>
  ${d.editing ? `<div class="two"><label class="f" for="d-date">Date<input id="d-date" type="date" value="${esc(d.date)}"></label><label class="f" for="d-limit">Minutes<input id="d-limit" type="number" inputmode="numeric" min="1" max="120" value="${d.limit}"></label></div>` : ''}
  <div class="card rowline">${d.sections.map((s, i) => `<div class="sec"><div class="n"><textarea rows="1" data-sec="${i}" aria-label="Title of section ${i + 1}">${esc(s.name)}</textarea><span class="s ${s.refs.length ? 'blue' : 'mute'}">${s.refs.length ? esc(s.refs.join('; ')) : 'No scripture'}</span>${secScript(s)}</div>
  <div class="step"><button data-act="min" data-i="${i}" data-d="-1" aria-label="One minute less"><span>−</span></button><span><b class="num" id="m${i}">${ml(s.min)}</b>min</span><button data-act="min" data-i="${i}" data-d="1" aria-label="One minute more"><span>+</span></button></div>
  ${d.sections.length > 1 ? `<button class="ib" style="width:32px;color:#8A7B81" data-act="delsec" data-i="${i}" aria-label="Remove section ${i + 1}">${ic('x')}</button>` : ''}</div>`).join('')}</div>
  <button class="lnk" data-act="addsec" style="align-self:flex-start;padding:0 4px">Add a section</button></div></div>
  <div class="foot" style="display:flex;flex-direction:column;gap:12px"><div class="bars" id="cb" style="width:100%"></div><div style="display:flex;justify-content:space-between;align-items:baseline;width:100%"><b style="font-size:20px" id="ct"></b><span class="b" id="cn"></span></div>
  ${d.editing ? '<button class="btn main tall" data-act="savecheck" style="width:100%">Save</button>' : '<div class="two" style="width:100%;grid-template-columns:minmax(0,1fr) minmax(0,1.7fr)"><button class="btn tall" data-act="savecheck" data-to="talk">Save</button><button class="btn main tall" data-act="savecheck" data-to="run">Save and rehearse</button></div>'}</div>`;
};
const grow = (el) => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
after.check = () => { document.querySelectorAll('.sec textarea').forEach(grow); checkSum(); };
function checkSum() {
  const d = draft, sum = Math.round(d.sections.reduce((a, s) => a + s.min, 0) * 100) / 100, gap = Math.round((d.limit - sum) * 100) / 100;
  $('#cb').className = 'bars' + (gap < 0 ? ' over' : ''); $('#cb').innerHTML = d.sections.map((s) => `<i style="flex:${s.min}"></i>`).join('');
  $('#ct').textContent = `${ml(sum)} of ${d.limit} minutes`;
  $('#cn').textContent = gap === 0 ? 'Fits the time' : gap > 0 ? ml(gap) + ' min free' : ml(-gap) + ' min too long';
  $('#cn').className = 'b ' + (gap < 0 ? 'or' : 'blue');
  if (!d.editing) store.set('draft', d);
}

// ---------- One talk ----------
screens.talk = (v) => {
  const t = talk(v.id); if (!t) return gone();
  const r = runsOf(t.id), has = hasScript(t), est = t.sections.reduce((a, s) => a + P.estimate(s.script, CFG.wpm, CFG.readSecs).secs, 0), n = asks(t);
  return back(t.title, t.givenOn ? 'library' : 'week') + `<div class="body"><div class="in">
  <p class="mute" style="padding:0 4px;margin-top:-6px">${KIND[t.kind]}, ${t.limit} minutes. ${t.givenOn ? 'Given ' + esc(nice(t.givenOn, 1)) + (t.givenSecs ? ' in ' + mmss(t.givenSecs) : '') : esc(nice(t.date))}${t.place ? '. ' + esc(t.place) : ''}</p>
  ${P.jammed(t) ? `<div class="note warn"><span><b>This talk has the whole PDF in it.</b> An older version of the app read every outline as one talk. Choose the right one and your script goes under its sections.</span><button class="btn main" data-act="fixtalk">Fix this talk</button></div>` : ''}
  ${!P.jammed(t) && P.textInOutline(t.sections) ? `<div class="note warn"><span><b>Part of your text is only under Outline.</b> The app put your file there and not all of it in the script.</span><button class="btn main" data-act="bothtext">Put the whole text in both</button></div>` : ''}
  <div class="two"><button class="btn ${has ? 'main' : ''}" data-go="script/${esc(t.id)}">${has ? 'Open script' : 'Open outline'}</button><button class="btn" data-act="rehearse" data-id="${esc(t.id)}">Rehearse</button></div>
  ${has && !n ? `<p class="s ${est > t.limit * 60 + 30 ? 'or b' : 'mute'}" style="padding:0 4px">The script should take about ${mmss(Math.round(est / 10) * 10)} at ${CFG.wpm} words a minute.</p>` : ''}
  <div class="card rowline">${t.sections.map((s, i) => { const e = P.estimate(s.script, CFG.wpm, CFG.readSecs); return `<button class="part" data-go="edit/${esc(t.id)}/${i}"><span class="m"><b class="num" ${ml(s.min).length > 3 ? 'style="font-size:18px"' : ""}>${ml(s.min)}</b>min</span><span class="t"><b>${esc(s.name)}</b><span class="mute">${e.words ? e.words + ' words' : s.points && s.points.length ? s.points.length + (s.points.length === 1 ? ' outline point' : ' outline points') + ', no script' : 'No script'}${s.refs && s.refs.length ? '. ' + esc(s.refs.slice(0, 2).join('; ')) : ''}</span></span>${ic('next')}</button>`; }).join('')}</div>
  ${has ? '' : `<button class="btn main" data-act="whole">Add the script</button>`}
  <div class="two"><button class="btn" data-go="edit/${esc(t.id)}/0">Edit script</button><button class="btn" data-go="check/${esc(t.id)}">Edit outline</button></div>
  ${t.pdfId ? `<a class="btn" href="https://drive.google.com/file/d/${encodeURIComponent(t.pdfId)}/view" target="_blank" rel="noopener">Open the original PDF</a>` : ''}
  ${r.length ? `<h2 style="padding:0 4px">Rehearsals</h2><div class="card rowline">${r.slice().reverse().map((x) => runRow(x, r.indexOf(x) + 1)).join('')}</div>` : ''}
  ${t.givenOn ? `<button class="btn" data-act="reuse">Use this talk again</button>` : `<button class="btn" data-act="given">I gave this talk</button>`}
  ${t.notes && t.notes.length ? `<details class="card pad"><summary class="b">Notes and references</summary>${t.notes.map((x) => `<p class="s" style="margin-top:10px;white-space:pre-line;overflow-wrap:anywhere">${esc(x)}</p>`).join('')}</details>` : ''}
  <button class="btn red" data-act="deltalk">Delete</button></div></div>`;
};
const runRow = (x, n) => { const t = talk(x.talkId) || { limit: 0 }, o = x.total - t.limit * 60; return `<button class="part" data-go="run/${esc(x.id)}"><span class="t"><b>${x.kind === 'given' ? 'At the meeting' : 'Rehearsal ' + n}</b><span class="mute">${new Date(x.at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${x.part ? ', stopped early' : ''}</span></span><span class="num" style="text-align:right"><b style="font-size:19px">${mmss(x.total)}</b><br><span class="s ${o > 15 && !x.part ? 'or' : 'mute'}">${x.part ? '' : Math.abs(o) <= 15 ? 'on time' : span(o) + (o > 0 ? ' over' : ' under')}</span></span>${ic('next')}</button>`; };

// ---------- Edit the script ----------
let editTimer = 0;
screens.edit = (v) => {
  const t = talk(v.id); if (!t) return gone();
  const i = Math.min(Math.max(+v.n || 0, 0), t.sections.length - 1), s = t.sections[i];
  return back('Edit script', 'talk/' + t.id, `<button class="lnk s" data-act="whole">${hasScript(t) ? 'Replace script' : 'Add script'}</button>`) + `
  <div class="tabs">${t.sections.map((x, k) => `<button class="chip s" data-act="sec" data-i="${k}" aria-pressed="${k === i}">${k + 1}. ${esc(x.name)}</button>`).join('')}</div>
  <div class="edit"><div style="display:flex;justify-content:space-between;gap:10px" class="s"><span class="mute">${ml(s.min)} minutes planned</span><b id="est"></b></div>
  <textarea class="inp" id="ed" data-i="${i}" aria-label="Script of ${esc(s.name)}" placeholder="Type or paste this section's script">${esc(s.script)}</textarea>
  <div class="tools"><button class="chip s" data-act="ins" data-t="\n[Pause]\n">Pause</button><button class="chip s" data-act="ins" data-t="\nBasahin: |\n">Basahin</button><button class="chip s" data-act="hi">Highlight</button><button class="chip s" data-act="ins" data-t="\nTanong: |\n">Tanong</button></div></div>
  <div class="foot"><button class="btn main" data-act="doneedit" style="width:100%">Done</button></div>`;
};
after.edit = () => { showEst(); const c = $('.tabs [aria-pressed=true]'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'center' }); };
function showEst() {
  const el = $('#ed'), t = talk(view.id); if (!el || !t) return;
  const s = t.sections[+el.dataset.i], e = P.estimate(el.value, CFG.wpm, CFG.readSecs), over = e.secs - s.min * 60;
  $('#est').textContent = e.words ? `About ${mmss(Math.round(e.secs / 5) * 5)}, ${e.words} words` : ''; $('#est').className = over > 20 ? 'or' : 'blue';
}
function saveEdit() {
  clearTimeout(editTimer); editTimer = 0;
  const el = $('#ed'), t = talk(view.id); if (!el || !t) return;
  const s = t.sections[+el.dataset.i]; if (s.script === el.value) return;
  s.script = el.value; putTalk(t, true);
}

// ---------- Script and timer ----------
let tick = 0, lock = null, flashed = -1, showPts = false;
const liveTotal = () => (live ? live.secs.reduce((a, b) => a + b, 0) : 0);
function stamp() { if (live && live.on) { const n = Date.now(); live.secs[live.sec] += Math.max(0, (n - live.last) / 1000); live.last = n; } }
function saveLive() { if (live) store.set('live', live); else store.del('live'); }
function openLive(t, fresh) {
  if (!live || live.id !== t.id || fresh || live.secs.length !== t.sections.length) live = { id: t.id, sec: 0, secs: t.sections.map(() => 0), on: false, last: Date.now(), asked: [] };
}
async function wake(on) {
  try {
    if (on && !lock && navigator.wakeLock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { const l = lock; lock = null; await l.release(); }
  } catch (e) { lock = null; }
}
function leaveScript() {
  penSave(true); pen = null; sel = null;
  clearInterval(tick); tick = 0; wake(false);
  if (live) { stamp(); if (live.on) live.on = false; if (liveTotal() < 1) live = null; saveLive(); }
}
const blockHtml = (text) => {
  let n = 0;
  return P.blocks(text).map((b, x) => {
    const at = `data-b="${x}"`;
    // data-o says where the words start in the paragraph, so a selection can be found again in the script.
    const rich = (t, on = 1) => P.pieces(t).map((m) => { const o = on ? ` data-o="${m.o}"` : ''; return m.k === 'hi' ? `<mark${m.m === '==' ? ' class="own"' : ''}${o}>${esc(m.s)}</mark>` : m.k === 'it' ? `<em${o}>${esc(m.s)}</em>` : m.k === 'cue' ? `<span class="cue">${esc(m.s)}</span>` : `<span${o}>${esc(m.s)}</span>`; }).join('');
    if (b.t === 'pause') return `<span class="ps" ${at}>${b.text ? esc(b.text) : 'Pause' + (b.secs > 3 ? ' ' + b.secs + ' s' : '')}</span>`;
    if (b.t === 'read') return `<div class="rd" ${at}><b>Basahin: ${esc(b.text)}</b><span>${CFG.readSecs} seconds to open and read</span></div>`;
    if (b.t === 'ask') { const k = live.sec + '.' + n++; return `<button class="ask" data-act="asked" data-k="${k}" ${at} aria-pressed="${live.asked.includes(k)}"><span class="ck">${ic('check')}</span><span>${rich(b.text)}${b.answer ? `<small>${rich(b.answer, 0)}</small>` : ''}</span></button>`; }
    if (b.t === 'sub') return `<p class="sub" ${at}>${rich(b.text, 0)}</p>`;
    return `<p ${b.t === 'li' ? 'class="li" ' : ''}${at}>${rich(b.text)}</p>`;
  }).join('');
};

// ---------- Highlight and change the script while rehearsing ----------
// pen: the paragraphs can be tapped and changed; { was: the clock ran, b: paragraph being changed, v: its new words }.
// sel: the words that are selected; { k: section, parts: [[paragraph, [[from, to], ...]], ...], clear }.
let pen = null, sel = null, selTimer = 0;
// The page that shows, Script or Outline, as lines of text. Outline points are written as a list.
const onPts = () => { const s = secNow(); if (!s) return false; const a = !!(s.script || '').trim(), b = !!(s.points && s.points.length); return a && b ? showPts : !a && b; };
const srcText = () => { const s = secNow(); return !s ? '' : onPts() ? s.points.map((p) => '- ' + p.replace(/\s*\n\s*/g, ' ')).join('\n') : s.script || ''; };
const noBullet = (l) => l.trim().replace(/^[•●▪◦*-]\s+/, '');
// The same paragraph on the other page gets the same change.
function mirror(s, pts, before, after) {
  const L = (x) => x.split('\n').map((l) => l.trim()).filter(Boolean), R = L(before), A = L(after), same = (x) => P.unmark(noBullet(x)).replace(/\s+/g, ' ').trim();
  while (R.length && A.length && R[0] === A[0]) { R.shift(); A.shift(); }
  while (R.length && A.length && R[R.length - 1] === A[A.length - 1]) { R.pop(); A.pop(); }
  const pairs = R.length === A.length ? R.map((r, i) => [r, [A[i]]]) : R.length === 1 ? [[R[0], A]] : [];
  let n = 0;
  pairs.forEach(([r, to]) => {
    const k = same(r), now = to.map(noBullet); if (!k || !s.points) return;
    if (pts) { const all = (s.script || '').split('\n'), i = all.findIndex((l) => l.trim() && same(l) === k); if (i < 0) return; const pre = all[i].match(/^\s*[•●▪◦*-]\s+/); all.splice(i, 1, ...(now.length ? now.map((x) => (pre ? pre[0] : '') + x).join(pre ? '\n' : '\n\n').split('\n') : [])); s.script = all.join('\n').replace(/\n{3,}/g, '\n\n'); n++; }
    else { const i = s.points.findIndex((p) => same(p) === k); if (i < 0) return; s.points.splice(i, 1, ...now); n++; }
  });
  return n;
}
const secNow = () => { const t = live && talk(live.id); return t && t.sections[live.sec]; };
function setScript(text, label, quiet) {
  const t = talk(live.id), k = live.sec, s = t && t.sections[k], now = srcText(), pts = onPts(); if (!s || text === null || text === now) return false;
  const old = { script: s.script, points: (s.points || []).slice() };
  if (pts) s.points = text.split('\n').map(noBullet).filter(Boolean); else s.script = text;
  const two = mirror(s, pts, now, text); putTalk(t, true);
  if (quiet) return true;
  redrawText();
  if (label) toast(two ? 'Saved in Script and Outline.' : pts ? 'Saved in Outline.' : 'Saved in Script.', 'Undo', () => { const x = talk(t.id); if (!x || !x.sections[k]) return; Object.assign(x.sections[k], old); putTalk(x, true); if (view.name === 'script' && live && live.id === t.id && live.sec === k) redrawText(); });
  return true;
}
function redrawText() { if (!secNow()) return; const b = $('#sb'), y = b.scrollTop; section(talk(live.id), true); b.scrollTop = y; penBar(); }
function penBar() {
  const c = $('#ctl'); if (!c) return;
  c.classList.toggle('pen', !!pen); $('#txt').classList.toggle('pen', !!pen); $('#pen').setAttribute('aria-pressed', !!pen);
  if (pen && secNow()) { const s = secNow(), e = P.estimate(s.script, CFG.wpm, CFG.readSecs); $('#pinfo').innerHTML = `<b>${pen.was ? 'Clock paused. ' : ''}Tap a paragraph</b>${e.words ? `<span class="${e.secs - s.min * 60 > 20 ? 'or' : ''}">This section: about ${mmss(Math.round(e.secs / 5) * 5)} of ${ml(s.min)} min</span>` : ''}`; }
}
function penOn() { if (pen || !secNow()) return; stamp(); pen = { was: live.on, b: null }; live.on = false; saveLive(); hideSel(); penBar(); clock(); }
function penOff() { penSave(); const was = pen && pen.was; pen = null; penBar(); if (was) { live.on = true; live.last = Date.now(); saveLive(); } clock(); }
function penOpen(i) {
  penSave(); if (!secNow()) return; const b = P.blocks(srcText())[i], el = $(`#txt [data-b="${i}"]`); if (!b || !el) return;
  pen.b = b; pen.v = P.editText(b);
  const d = document.createElement('div'); d.className = 'pe';
  d.innerHTML = `<div class="peb"><button class="btn" data-act="pencancel">Cancel</button><button class="btn main" data-act="pensave">Save</button></div><textarea id="pet" aria-label="Words of this paragraph" spellcheck="false">${esc(pen.v)}</textarea><p class="s mute">A new line starts a new paragraph. Empty it to take the paragraph out.</p>`;
  el.replaceWith(d); const a = $('#pet'); grow(a); d.scrollIntoView({ block: 'start' }); a.focus({ preventScroll: true });
}
function penSave(quiet) {
  if (!pen || !pen.b) return; const b = pen.b, v = pen.v; pen.b = null; if (!secNow()) return;
  const x = P.editBlock(srcText(), b, v);
  if (x === null) { if (!quiet) toast('The script changed in the meantime. Try again.'); }
  else if (setScript(x, true, quiet)) return;
  if (!quiet) redrawText();
}
// What is selected, as places in the script.
function readSel() {
  const g = getSelection(), box = $('#txt'); if (!g || g.isCollapsed || !g.rangeCount || !box || (pen && pen.b)) return null;
  const r = g.getRangeAt(0); if (!r.intersectsNode(box)) return null;
  const parts = new Map(); let clear = true;
  box.querySelectorAll('[data-o]').forEach((e) => {
    const n = e.firstChild, p = e.closest('[data-b]'); if (!n || !r.intersectsNode(n)) return;
    const from = n === r.startContainer ? r.startOffset : 0, to = n === r.endContainer ? r.endOffset : n.length; if (from >= to || !n.data.slice(from, to).trim()) return;
    const o = +e.dataset.o, k = +p.dataset.b; if (!parts.has(k)) parts.set(k, []); parts.get(k).push([o + from, o + to]); if (e.tagName !== 'MARK') clear = false;
  });
  return parts.size ? { k: live.sec, parts: [...parts], clear } : null;
}
function showSel(x) { clearTimeout(selTimer); sel = x; $('#mk').textContent = x.clear ? 'Remove highlight' : 'Highlight'; $('#ctl').classList.add('sel'); }
function hideSel() { clearTimeout(selTimer); sel = null; const c = $('#ctl'); if (c) c.classList.remove('sel'); }
document.addEventListener('selectionchange', () => {
  if (view.name !== 'script' || !live || !$('#txt')) return;
  const x = readSel(); if (x) showSel(x);
  // Tapping the button drops the selection first on a phone, so the bar stays a moment longer.
  else if (sel && !sel.tap) { clearTimeout(selTimer); selTimer = setTimeout(hideSel, 900); }
});
document.addEventListener('mousedown', (e) => { if (e.target.closest('#selbar')) e.preventDefault(); });
function markSel() {
  const x = sel; if (!x || x.k !== live.sec || !secNow()) return hideSel();
  let text = srcText(); const bs = P.blocks(text);
  // Last paragraph first: the places of the ones before it stay right.
  x.parts.slice().sort((p, q) => q[0] - p[0]).forEach(([i, spans]) => { const y = bs[i] && P.markBlock(text, bs[i], spans, !x.clear); if (y) text = y; });
  const g = getSelection(); if (g) g.removeAllRanges();
  setScript(text); hideSel();
}
const ptsHtml = (s) => (s.points || []).map((p) => `<p class="li">${esc(p)}</p>`).join('') || '<p class="mute">No outline points for this section.</p>';
const fontSize = () => CFG.size || (innerWidth >= 760 ? 30 : 22);
screens.script = (v) => {
  const t = talk(v.id); if (!t) return gone();
  openLive(t);
  if (live.on && Date.now() - live.last > 9e5) { live.on = false; }
  return `<div class="rt" id="rt"><div class="r"><button class="ib" style="margin-left:-10px" data-act="leave" aria-label="Close script">${ic('back')}</button><span class="chipx num" id="chip"></span><div style="display:flex;margin-right:-8px"><button class="ib" data-act="size" data-d="-2" aria-label="Smaller text" style="font-weight:700">A</button><button class="ib" data-act="size" data-d="2" aria-label="Bigger text" style="font-weight:700;font-size:25px">A</button></div></div>
  <div class="r num" style="align-items:flex-end"><div><div class="big" id="left"></div><div class="lab" id="leftl"></div></div><div><div class="mid" id="sleft"></div><div class="lab" id="sleftl" style="text-align:right"></div></div></div>
  <div class="track" aria-hidden="true">${t.sections.map((s, i) => `<span style="flex:${s.min}"><i id="b${i}"></i></span>`).join('')}</div></div>
  <div class="sh"><div><div class="shr"><div class="s mute" id="scount"></div><div class="two2" id="sw" role="group" aria-label="Show"><button data-act="pts" data-v="">Script</button><button data-act="pts" data-v="1">Outline</button></div><button class="pen" data-act="pen" id="pen" aria-label="Change the text">${ic('pen')}</button></div><h1 id="sname"></h1></div></div>
  <div class="body" id="sb"><div class="txt" id="txt"></div></div>
  <div class="ctl" id="ctl"><div class="ctlb"><button class="btn" data-act="prev" aria-label="Previous section" id="prev">${ic('back')}</button><button class="btn" data-act="reset" id="reset">Reset</button><button class="btn" data-act="play" id="play"></button><button class="btn main" data-act="next" id="next"></button></div>
  <div class="ctls" id="selbar"><button class="btn main" data-act="mark" id="mk">Highlight</button><button class="btn" data-act="selpen">Change text</button><button class="btn" data-act="selx" aria-label="Close">${ic('x')}</button></div>
  <div class="ctle"><p id="pinfo"></p><button class="btn main" data-act="pendone">Done</button></div></div>`;
};
after.script = (v) => { const t = talk(v.id); if (!t) return; flashed = -1; showPts = !hasScript(t); section(t); clock(); clearInterval(tick); tick = setInterval(clock, 250); wake(true); if (!pen && hasScript(t) && !live.on && !store.get('tipmark', false)) { store.set('tipmark', true); toast('Select words to highlight them. Tap the pencil to change the text.'); } };
function section(t, keep) {
  const s = t.sections[live.sec], n = t.sections.length, both = (s.script || '').trim() && s.points && s.points.length;
  $('#scount').innerHTML = n > 1 ? `<span class="wd">Section </span>${live.sec + 1} of ${n}, ${ml(s.min)} min` : `${ml(s.min)} minutes`;
  $('#sname').textContent = n > 1 ? s.name : t.title;
  const pts = onPts(); hideSel(); $('#pen').hidden = !srcText().trim();
  $('#sw').hidden = !both; $('#sw').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', !!x.dataset.v === pts));
  $('#txt').innerHTML = blockHtml(srcText()) || '<p class="mute">Nothing is written for this section yet.</p>';
  $('#txt').style.fontSize = fontSize() + 'px';
  if (!keep) $('#sb').scrollTop = 0;
  $('#next').textContent = live.sec === n - 1 ? 'Finish' : 'Next';
  $('#next').setAttribute('aria-label', live.sec === n - 1 ? 'Finish' : 'Next section'); $('#prev').disabled = !live.sec;
}
let ticks = 0, wasOn = false;
function undoReset(fn, text) {
  const old = JSON.parse(JSON.stringify(live)), id = live.id, show = () => { flashed = -1; saveLive(); section(talk(id)); clock(); };
  closeSheet(); fn(); show();
  toast(text, 'Undo', () => { if (!live || live.id !== id || view.name !== 'script') return; live = Object.assign(old, { on: false, last: Date.now() }); show(); });
}
function clock() {
  const t = talk(view.id); if (!t || !live || view.name !== 'script') return;
  stamp(); if (live.on && ++ticks % 8 === 0) saveLive();
  const plan = planOf(t), i = live.sec, el = liveTotal(), left = t.limit * 60 - el, sl = plan[i] - live.secs[i];
  const start = plan.slice(0, i).reduce((a, b) => a + b, 0), drift = Math.round(el - start - Math.min(live.secs[i], plan[i])), d = Math.abs(drift);
  const set = (id, x) => { const e = $(id); if (e.textContent !== x) e.textContent = x; };
  set('#left', mmss(left > 0 ? Math.ceil(left - 1e-6) : left)); set('#leftl', left < 0 ? `over ${t.limit} minutes` : `left of ${t.limit} minutes`); $('#left').classList.toggle('hot', left < 0);
  const one = t.sections.length < 2;
  set('#sleft', one ? mmss(el) : mmss(sl > 0 ? Math.ceil(sl - 1e-6) : sl)); set('#sleftl', one ? 'so far' : sl < 0 ? 'over in this section' : 'left in this section'); $('#sleft').classList.toggle('hot', !one && sl < 30);
  set('#chip', el < 1 && !live.on ? 'Ready' : one ? (left < 0 ? span(left) + ' over' : 'On time') : d <= 10 ? 'On time' : span(d) + (drift > 0 ? ' behind' : ' ahead'));
  $('#chip').className = 'chipx num' + (el < 1 ? '' : one ? (left < 0 ? ' late' : '') : d <= 10 ? '' : drift > 0 ? ' late' : ' early');
  plan.forEach((p, k) => { const b = $('#b' + k); b.style.width = (k < i ? 100 : k > i ? 0 : Math.min(100, live.secs[k] / p * 100)) + '%'; b.style.background = k === i ? '#FFB067' : '#fff'; });
  const none = el < 1 && !live.on && !live.sec; if ($('#reset').disabled !== none) $('#reset').disabled = none;
  set('#play', live.on ? 'Pause' : el < 1 ? 'Start' : 'Resume');
  if (live.on && sl <= 0 && flashed !== i && sl > -3) { flashed = i; const r = $('#rt'); r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
}
// Time per section with its total. Used when a rehearsal ends.
const offBy = (d, near) => (Math.abs(d) < near ? 'on time' : span(d) + (d > 0 ? ' over' : ' under'));
function logTable(t, secs) {
  const plan = planOf(t), tot = secs.reduce((a, b) => a + b, 0), cell = (d) => `<td class="num ${d >= 5 ? 'or' : 'mute'}">${Math.abs(d) < 5 ? 'on time' : (d > 0 ? '+' : '−') + mmss(d)}</td>`;
  return `<div class="card log"><table><thead><tr><th scope="col">Section</th><th scope="col">Plan</th><th scope="col">You</th><th scope="col"><span class="vh">Difference</span></th></tr></thead><tbody>${t.sections.map((s, i) => `<tr><th scope="row">${esc(s.name)}</th><td class="num mute">${mmss(plan[i])}</td><td class="num b">${secs[i] ? mmss(secs[i]) : '–'}</td>${secs[i] ? cell(secs[i] - plan[i]) : '<td class="mute">not done</td>'}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th><td class="num">${mmss(t.limit * 60)}</td><td class="num">${mmss(tot)}</td>${cell(tot - t.limit * 60)}</tr></tfoot></table></div>`;
}
function finish() {
  stamp(); wasOn = live.on; live.on = false; saveLive(); clock();
  const t = talk(live.id), end = live.sec === t.sections.length - 1, secs = live.secs.map((x) => Math.round(x)), el = secs.reduce((a, b) => a + b, 0);
  if (el < 5) { live = null; saveLive(); return go('talk/' + t.id); }
  openSheet(`<h2>${mmss(el)} of ${t.limit} minutes</h2>${end ? '' : '<p class="mute">You stopped before the last section.</p>'}
  ${t.sections.length > 1 ? logTable(t, secs) : ''}
  <button class="btn main" data-act="saverun" data-k="rehearsal">Save as a rehearsal</button>
  ${end ? '<button class="btn" data-act="saverun" data-k="given">I gave this talk today</button>' : ''}
  <button class="btn" data-act="keepon">Keep going</button><button class="lnk" style="text-align:center" data-act="droprun">Leave without saving</button>`);
}
function saveRun(kind) {
  const t = talk(live.id), secs = live.secs.map((x) => Math.round(x)), tot = secs.reduce((a, b) => a + b, 0), part = live.sec < t.sections.length - 1;
  const r = { id: uid('r'), talkId: t.id, at: Date.now(), kind, total: tot, secs, plan: planOf(t), part };
  // Learn the reading pace from full runs of a real script.
  const e = t.sections.reduce((a, s) => { const x = P.estimate(s.script, 110, CFG.readSecs); a.w += x.words; a.x += x.extra; return a; }, { w: 0, x: 0 });
  if (!part && !asks(t) && e.w >= 150 && tot > e.x + 30) { const w = e.w / ((tot - e.x) / 60); if (w >= 70 && w <= 190) { r.wpm = Math.round(w); CFG.wpm = Math.round(CFG.paced ? CFG.wpm * 0.5 + w * 0.5 : w); CFG.paced = true; saveCfg(); } }
  D.runs.push(r); saveData(); queue({ op: 'run', item: r });
  if (kind === 'given') { t.givenOn = today(); t.givenSecs = tot; putTalk(t); }
  live = null; saveLive(); go('run/' + r.id, true);
}

// ---------- Rehearsal result ----------
screens.run = (v) => {
  const r = D.runs.find((x) => x.id === v.id), t = r && talk(r.talkId); if (!t) return gone();
  const all = runsOf(t.id), n = all.indexOf(r), over = r.total - t.limit * 60, hot = longest(r), pace = r.wpm || CFG.wpm;
  const max = Math.max.apply(null, r.secs.concat(r.plan)) * 1.02, name = (i) => (t.sections[i] ? t.sections[i].name : 'Section ' + (i + 1));
  let tip = '';
  if (r.part) tip = `<div class="note"><b style="font-size:19px">You stopped early</b><span>Finish every section once to see if the whole talk fits.</span></div>`;
  else if (hot >= 0 && over > 15) { const o = r.secs[hot] - r.plan[hot], cut = Math.max(5, Math.round(Math.min(o, Math.max(over, 30)) * pace / 60 / 5) * 5); tip = `<div class="note warn"><b style="font-size:19px;line-height:1.2">${r.secs.length > 1 ? `Trim “${esc(name(hot))}”` : 'Trim the talk'}</b><span>It ran ${span(o)} long. At your pace of ${pace} words a minute, cut about ${cut} words.</span></div>`; }
  else if (over > 15) tip = `<div class="note warn"><b style="font-size:19px">A little over</b><span>Every section is close to its time. Cut about ${Math.max(5, Math.round(over * pace / 60 / 5) * 5)} words anywhere.</span></div>`;
  else if (over < -t.limit * 6) tip = `<div class="note"><b style="font-size:19px">You have ${span(over)} to spare</b><span>Slow down, or add an illustration or a pause.</span></div>`;
  else tip = `<div class="note"><b style="font-size:19px">It fits the time</b><span>${hot >= 0 ? `“${esc(name(hot))}” ran ${span(r.secs[hot] - r.plan[hot])} long, but the talk still fits.` : 'Every section is close to its plan.'}</span></div>`;
  const was = all.slice(Math.max(0, n - 2), n), before = n > 0 && all[n - 1].secs.length === r.secs.length ? all[n - 1] : null;
  return `<div class="rtop"><div><div style="display:flex;align-items:center;justify-content:space-between"><button class="ib" style="margin-left:-14px" data-go="talk/${esc(t.id)}" aria-label="Back to the talk">${ic('back')}</button><span class="s" style="color:var(--pink)">${r.kind === 'given' ? 'At the meeting' : 'Rehearsal ' + (n + 1)}</span></div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:8px" class="num"><div><div class="big">${mmss(r.total)}</div><div class="s" style="color:var(--pink);margin-top:4px">${Math.abs(over) <= 15 ? 'On time for ' + t.limit + ' minutes' : span(over) + (over > 0 ? ' over ' : ' under ') + t.limit + ' minutes'}</div></div><div class="s" style="text-align:right;color:var(--pink);line-height:1.5">${was.map((x) => `${x.kind === 'given' ? 'Given' : 'Try ' + (all.indexOf(x) + 1)} ${mmss(x.total)}`).join('<br>')}</div></div></div></div>
  <div class="body"><div class="in">${tip}<div class="group"><h2>Time per section</h2></div><div class="card" style="padding:12px 18px 0"><p class="s mute">The black mark is the planned time.</p><div class="rowline">${r.secs.map((x, i) => { const d = x - r.plan[i], h = i === hot, no = !x && r.part; return `<div class="rs"><div class="l"><span style="font-weight:600;line-height:1.25">${esc(name(i))}</span><b class="num tm">${no ? '–' : mmss(x)}</b></div><div class="g"><i class="${h ? 'hot' : ''}" style="width:${x / max * 100}%"></i><u style="left:${r.plan[i] / max * 100}%"></u></div><div class="l s num"><span class="mute">Plan ${mmss(r.plan[i])}${before && before.secs[i] ? `, last time ${mmss(before.secs[i])}` : ''}</span><span class="${h ? 'or b' : 'mute'}" style="flex:none">${no ? 'not done' : offBy(d, 5)}</span></div></div>`; }).join('')}<div class="rs tot"><div class="l"><b>Total</b><b class="num tm">${mmss(r.total)}</b></div><div class="l s num"><span class="mute">Plan ${mmss(t.limit * 60)}${before ? `, last time ${mmss(before.total)}` : ''}</span><span class="${over > 15 ? 'or b' : 'mute'}" style="flex:none">${r.part ? 'not finished' : offBy(over, 5)}</span></div></div></div></div>
  <button class="lnk q" data-act="delrun" style="align-self:center">Delete this result</button></div></div>
  <div class="foot"><div class="two"><button class="btn" data-go="edit/${esc(t.id)}/${Math.max(hot, 0)}">Edit script</button><button class="btn main" data-act="rehearse" data-id="${esc(t.id)}">Rehearse again</button></div></div>`;
};
screens.runs = () => {
  const ts = D.talks.map((t) => ({ t, r: runsOf(t.id) })).filter((x) => x.r.length).sort((a, b) => b.r[b.r.length - 1].at - a.r[a.r.length - 1].at);
  return `<header class="head"><div><h1>Rehearsals</h1></div></header><div class="body"><div class="in">${ts.length ? ts.map((x) => `<div class="group"><h2>${esc(x.t.title)}</h2><span class="s mute" style="white-space:nowrap">${x.t.limit} min</span></div><div class="card rowline">${x.r.slice(-4).reverse().map((r) => runRow(r, x.r.indexOf(r) + 1)).join('')}</div>`).join('') : '<div class="empty"><h2>No rehearsals yet</h2><p>Open a talk, tap Rehearse and go through it once. The app shows which section runs long.</p></div>'}</div></div>` + nav('runs');
};

// ---------- Library ----------
// Outlines from the user's own PDFs, kept on this device: { k: key, n: number, title, min, text }.
let OUT = store.get('outlines', []);
const outKey = (o) => (o.n ? 'n' + o.n : 't' + P.words(o.title) + o.title.toLowerCase().replace(/[^\p{L}\d]+/gu, '').slice(0, 40));
function saveOutlines(list) {
  const had = OUT, m = new Map(OUT.map((o) => [o.k, o]));
  list.forEach((o) => { const p = P.parseOutline(o.text, 30), x = { n: o.n || 0, title: o.title, min: p.said || p.sections.reduce((q, y) => q + y.min, 0), text: o.text }; x.k = outKey(x); m.set(x.k, x); });
  OUT = [...m.values()].sort((x, y) => (x.n || 999) - (y.n || 999) || x.title.localeCompare(y.title));
  if (store.set('outlines', OUT)) return true;
  OUT = had; toast('There is no room on this device to keep the outlines.'); return false;
}
// A talk saved by an old version still has the whole booklet in it: use it, so the PDF is not needed again.
function rescueOutlines() { if (OUT.length) return; const t = D.talks.find((x) => P.jammed(x)); if (t) { const r = P.rescue(t).list; if (r.length) saveOutlines(r); } }
const talksOf = (o) => D.talks.filter((t) => !P.jammed(t) && t.kind === 'public' && ((o.n && t.outlineNo === o.n) || P.alike(t.title, o.title) > 0.85)).sort((x, y) => (y.givenOn || y.date).localeCompare(x.givenOn || x.date));
const when = (t) => (t.givenOn ? 'Given ' + nice(t.givenOn, 1) : t.date < today() ? 'Was set for ' + nice(t.date, 1) : 'Coming up ' + nice(t.date, 1));
const itemRow = (t) => `<button class="item" data-go="talk/${esc(t.id)}"><b>${esc(t.title)}</b><span class="s blue">${esc([...new Set(t.sections.reduce((a, s) => a.concat(s.refs || []), []))].slice(0, 3).join('; ')) || KIND[t.kind]}</span><span class="l"><span>${esc(when(t))}</span><span class="num">${t.givenSecs ? mmss(t.givenSecs) + ' of ' : ''}${t.limit} min</span></span></button>`;
const outNo = (o) => `<span class="m">${o.n ? `<b class="num" ${o.n > 99 ? 'style="font-size:18px"' : ''}>${o.n}</b>` : `<b class="num">${o.min}</b>min`}</span>`;
const outRow = (o) => { const t = talksOf(o)[0]; return `<button class="part" data-go="outline/${esc(encodeURIComponent(o.k))}">${outNo(o)}<span class="t"><b>${esc(o.title)}</b>${t ? `<span class="blue">${esc(when(t))}</span>` : ''}</span>${ic('next')}</button>`; };
const outPdf = (label, cls) => `<label class="btn ${cls || ''}" style="position:relative;overflow:hidden"><input id="lpdf" type="file" accept="application/pdf,.pdf" aria-label="${label}" style="position:absolute;inset:0;opacity:0;width:100%;height:100%"><span id="lpdft">${label}</span></label>`;
function libList() {
  const q = libQ.trim(), find = P.sentenceCase(q).toLowerCase().split(/\s+/).filter(Boolean), byRef = q ? P.refFinder(q) : null, has = (x) => { const y = x.toLowerCase(); return find.every((w) => y.includes(w)) || !!(byRef && byRef(x)); };
  const list = libTab === 3 ? [] : D.talks.filter((t) => !libTab || (libTab === 1 ? t.kind === 'public' : isMid(t))).filter((t) => !find.length || has(t.title + ' ' + nice(t.givenOn || t.date, 1) + ' ' + (t.place || '') + ' ' + t.sections.map((s) => s.name + ' ' + (s.refs || []).join(' ') + ' ' + (s.points || []).join(' ') + ' ' + s.script).join(' ')));
  const soon = list.filter((t) => !t.givenOn && t.date >= today()).sort((a, b) => a.date.localeCompare(b.date)), past = list.filter((t) => !soon.includes(t)).sort((a, b) => (b.givenOn || b.date).localeCompare(a.givenOn || a.date));
  let outs = libTab === 2 ? [] : OUT;
  if (q) outs = /^\d+$/.test(q) ? outs.filter((o) => String(o.n) === q) : outs.filter((o) => has(o.title)).concat(outs.filter((o) => !has(o.title) && has(o.text)));
  const max = libTab === 3 ? 999 : q ? 20 : 5, group = (t, x) => `<div class="group"><h2>${t}</h2>${x || ''}</div>`;
  let h = '';
  if (soon.length) h += group('Coming up') + soon.map(itemRow).join('');
  if (past.length) h += group('Past talks') + past.map(itemRow).join('');
  if (outs.length) h += (libTab === 3 ? `<p class="s mute" style="padding:0 4px">${outs.length} ${outs.length === 1 ? 'outline' : 'outlines'}${q ? ' found' : ', kept on this device'}</p>` : group('Outlines', outs.length > max ? `<button class="lnk s" data-act="libtab" data-i="3">See all ${outs.length}</button>` : '')) + `<div class="card rowline">${outs.slice(0, max).map(outRow).join('')}</div>`;
  if (q && !h) return '<div class="empty"><h2>No talks match</h2><p>Try a book name, like Awit, a talk number, or one word from the script.</p></div>';
  if (!q && !OUT.length && libTab !== 2) h += `<div class="empty">${PDF}<h2>Keep your outlines here</h2><p>Add your PDF of public talk outlines once. Then you can search them and start a talk from any of them.</p>${outPdf('Add outlines from a PDF', 'main')}</div>`;
  else if (!q && libTab === 3) h += outPdf('Add outlines from another PDF', 'white');
  return h || '<div class="empty"><h2>No midweek parts yet</h2><p>Open Weekly prep and tap Add to my talks on a part you have.</p><button class="btn main" data-go="prep">Open Weekly prep</button></div>';
}
screens.library = () => { rescueOutlines(); return `<header class="head"><div><h1>Library</h1></div></header><div class="body"><div class="in"><label class="find" for="lib">${ic('find')}<input id="lib" type="search" value="${esc(libQ)}" placeholder="Topic, scripture, word or number" autocomplete="off" enterkeyhint="search"></label>
<div class="chips fit">${['All', 'Public', 'Midweek', 'Outlines'].map((x, i) => `<button class="chip" data-act="libtab" data-i="${i}" aria-pressed="${i === libTab}">${x}</button>`).join('')}</div><div id="liblist" style="display:flex;flex-direction:column;gap:10px">${libList()}</div></div></div>` + nav('library'); };
screens.outline = (v) => {
  const o = OUT.find((x) => x.k === decodeURIComponent(v.id || '')); if (!o) return `${back('Not found', 'library')}<div class="body"><div class="in"><p>This outline is not on this device.</p></div></div>`;
  const p = P.parseOutline(o.text, o.min), ts = talksOf(o);
  return back(o.title, 'library') + `<div class="body"><div class="in">
  <p class="mute" style="padding:0 4px;margin-top:-6px">${o.n ? 'No. ' + o.n + ', ' : ''}${o.min} minutes</p>
  <button class="btn main" data-act="fromoutline" data-k="${esc(o.k)}">Make a talk from this</button>
  ${ts.length ? `<div class="group"><h2>Your talks</h2></div>${ts.map(itemRow).join('')}` : ''}
  ${p.sections.map((s) => `<div class="card pad pts"><div class="group" style="padding:0;margin:0 0 8px"><h2>${esc(s.name)}</h2><span class="s mute" style="white-space:nowrap">${ml(s.min)} min</span></div>${ptsHtml(s)}</div>`).join('')}
  ${p.notes.length ? `<details class="card pad"><summary class="b">Notes to the speaker</summary>${p.notes.map((x) => `<p class="s" style="margin-top:10px">${esc(x)}</p>`).join('')}</details>` : ''}
  <button class="lnk q" data-act="dropoutline" data-k="${esc(o.k)}" style="align-self:center">Remove from the library</button></div></div>`;
};

// ---------- Weekly prep: what the Monday tasks saved ----------
const PK = { midweek: 'Midweek', bantayan: 'Bantayan', talks: '5-minute talks' };
let PREPS = store.get('preps', { list: [], files: {}, at: 0, seen: '' }), prepBusy = false, prepErr = '';
const monday = () => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const prepWeeks = () => [...new Set(PREPS.list.map((f) => f.week))].sort();
const prepFile = (kind, week) => { const f = PREPS.list.find((x) => x.kind === kind && x.week === week); return f && PREPS.files[f.id]; };
const prepNew = () => PREPS.seen !== monday() && PREPS.list.some((f) => f.week === monday());
function savePreps() {
  // If the phone is short of space, keep only the newest week.
  if (store.set('preps', PREPS)) return;
  const w = prepWeeks().pop(); PREPS.list = PREPS.list.filter((f) => f.week === w);
  Object.keys(PREPS.files).forEach((id) => { if (!PREPS.list.some((f) => f.id === id)) delete PREPS.files[id]; });
  store.set('preps', PREPS);
}
async function loadPrep(force) {
  if (!online() || prepBusy || (!force && Date.now() - PREPS.at < 18e5 && PREPS.list.some((f) => f.week === monday()))) return;
  prepBusy = true; prepErr = '';
  try {
    const r = await call('prep', { have: Object.keys(PREPS.files) }, 90000), files = {};
    (r.files || []).forEach((f) => { if (f.data && Array.isArray(f.data.items)) PREPS.files[f.id] = f.data; });
    PREPS.list = (r.list || []).filter((f) => PREPS.files[f.id]);
    PREPS.list.forEach((f) => { files[f.id] = PREPS.files[f.id]; });
    PREPS.files = files; PREPS.at = Date.now(); savePreps();
  } catch (e) { prepErr = e.message; }
  prepBusy = false;
  if (['week', 'prep'].includes(view.name)) refresh();
}
const range = (w) => { const a = day(w), b = day(w), f = (d, o) => d.toLocaleDateString('en-US', o); b.setDate(b.getDate() + 6); return f(a, { month: 'short', day: 'numeric' }) + ' – ' + (a.getMonth() === b.getMonth() ? b.getDate() : f(b, { month: 'short', day: 'numeric' })); };
const strip = (t) => String(t || '').replace(/\[([^\[\]]+)\]\([^)]*\)/g, '$1').replace(/\*/g, '');
function prepAt(v) {
  const kind = PK[v.id] ? v.id : PK[CFG.prepKind] ? CFG.prepKind : 'midweek', ws = prepWeeks(), week = ws.includes(v.n) ? v.n : ws.includes(monday()) ? monday() : ws[ws.length - 1] || monday();
  return { kind, week, ws, f: prepFile(kind, week) };
}
screens.prep = (v) => {
  const p = prepAt(v), i = p.ws.indexOf(p.week), f = p.f, wk = daysTo(p.week);
  if (CFG.prepKind !== p.kind) { CFG.prepKind = p.kind; saveCfg(); }
  if (PREPS.seen !== monday() && PREPS.list.some((x) => x.week === monday())) { PREPS.seen = monday(); savePreps(); }
  let h = `<header class="head"><div><h1>Weekly prep</h1>${CODE ? `<button class="lnk s" data-act="loadprep" ${prepBusy ? 'disabled' : ''}>${prepBusy ? 'Checking…' : 'Check for new'}</button>` : ''}</div></header><div class="body"><div class="in">
  <div class="seg" role="group" aria-label="Kind of prep">${Object.keys(PK).map((k) => `<button data-go="prep/${k}/${p.week}" aria-pressed="${k === p.kind}">${PK[k]}</button>`).join('')}</div>`;
  if (p.ws.length) h += `<div class="wk"><button class="ib" data-go="prep/${p.kind}/${p.ws[i - 1] || p.week}" ${i > 0 ? '' : 'disabled'} aria-label="Earlier week">${ic('back')}</button><span><b>${range(p.week)}</b><span class="s mute">${wk <= 0 && wk > -7 ? 'This week' : wk <= -7 && wk > -14 ? 'Last week' : wk > 0 ? 'Coming up' : day(p.week).getFullYear()}</span></span><button class="ib" data-go="prep/${p.kind}/${p.ws[i + 1] || p.week}" ${i < p.ws.length - 1 ? '' : 'disabled'} aria-label="Later week">${ic('next')}</button></div>`;
  if (!CODE) return h + '<div class="note"><span><b>Connect the app</b> to see the midweek, Bantayan and 5-minute talks made every Monday.</span><button class="btn main" data-act="connect">Enter app code</button></div></div></div>' + nav('prep');
  if (prepErr) h += `<p class="s mute" style="padding:0 4px">${esc(prepErr)}${PREPS.list.length ? ' Showing the copy on this phone.' : ''}</p>`;
  if (!f) return h + `<div class="empty">${prepBusy ? '<h2>Getting your prep…</h2><p>The first time takes a few seconds.</p>' : `<h2>Nothing for this week yet</h2><p>${{ midweek: 'The midweek meeting parts are', bantayan: 'The Bantayan study answers are', talks: 'The 5-minute talks are' }[p.kind]} made on Monday morning.</p>`}</div></div></div>` + nav('prep');
  h += `<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="md">${P.mdHtml(f.lead || f.title || '')}</div>${(f.links || []).filter((l) => /^https:\/\//.test(l.u)).map((l) => `<a class="s" style="overflow-wrap:anywhere" href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}</a>`).join('')}</div>`;
  let sub = '', open = false;
  const body = f.items.map((x) => x.title + ' ' + x.md).join(' ');
  f.items.forEach((it, k) => {
    const s = String(it.sub || '').trim();
    if (s && s !== sub) { h += (open ? '</div>' : '') + `<div class="group"><h2 class="subh">${esc(P.headCase(s, body))}</h2></div>`; open = false; sub = s; }
    if (!open) { h += '<div class="card rowline">'; open = true; }
    const has = talk('pr-' + f.kind + '-' + f.week + '-' + it.id), par = p.kind === 'bantayan' && String(it.title).match(/^Par\.\s*([\d, –-]+?)\s*[—–-]\s+(.+)$/), min = p.kind === 'midweek' && String(it.title).match(/\((\d+)\s*min/), num = par ? par[1].replace(/\s/g, '') : min ? min[1] : p.kind === 'talks' ? '5' : '';
    const extra = p.kind === 'talks' ? (it.tags || []).join(', ') + (it.fit ? '. ' + it.fit : '') : has ? 'In your talks' : '';
    h += `<button class="part" data-go="read/${p.kind}/${p.week}/${k}"><span class="m">${num ? `<b ${num.length > 2 ? 'style="font-size:17px"' : ''}>${esc(num)}</b>${par ? 'par.' : 'min'}` : `<span style="color:var(--wine)">${ic(it.id === 'sched' ? 'cal' : it.id === 'review' || it.id === 'recap' ? 'check' : 'book')}</span>`}</span><span class="t"><b>${esc(strip(par ? par[2] : it.title).replace(/^\d+\.\s+/, '').replace(/\s*\(\d+\s*min\.?\)\s*$/, ''))}</b>${extra ? `<span class="${has ? 'blue' : 'mute'}">${esc(extra)}${has && p.kind === 'talks' ? '. In your talks' : ''}</span>` : ''}</span>${ic('next')}</button>`;
  });
  h += open ? '</div>' : '';
  if (p.kind !== 'bantayan' && p.week === monday()) h += `<button class="btn white" data-act="prep">Choose parts to rehearse</button>`;
  if (f.notes) h += `<details class="card pad"><summary class="b">What could not be checked</summary><p class="s" style="margin-top:10px">${esc(f.notes)}</p></details>`;
  return h + '</div></div>' + nav('prep');
};
after.prep = () => { if (!prepBusy) loadPrep(); };
screens.read = (v) => {
  const f = prepFile(v.id, v.n), k = +v.k, it = f && f.items[k];
  if (!it) return back('Not found', 'prep') + '<div class="body"><div class="in"><p>This part is no longer on this phone.</p></div></div>';
  const id = 'pr-' + f.kind + '-' + f.week + '-' + it.id, can = v.id !== 'bantayan' && it.id !== 'sched' && !/walang ihahanda/i.test(it.md.slice(0, 120)), par = v.id === 'bantayan' && String(it.title).match(/^(Par\.\s*[\d, –-]+?)\s*[—–-]\s+(.+)$/);
  return back(par ? par[1].trim() : { midweek: 'Midweek', bantayan: 'Bantayan', talks: '5-minute talk' }[v.id], `prep/${v.id}/${v.n}`, `<button class="ib" data-act="rsize" data-d="-1" aria-label="Smaller text" style="font-weight:700">A</button><button class="ib" data-act="rsize" data-d="1" aria-label="Bigger text" style="font-weight:700;font-size:25px">A</button>`) + `<div class="body" id="rb"><div class="in"><div class="md read" id="md" style="font-size:${CFG.rsize || 18}px"><h2 class="ttl">${esc(strip(par ? par[2] : it.title))}</h2>${it.sub || (it.tags || []).length ? `<p class="s mute">${esc([it.sub ? P.headCase(it.sub, f.items.map((x) => x.title + ' ' + x.md).join(' ')) : '', (it.tags || []).join(', '), it.fit || ''].filter(Boolean).join('. '))}</p>` : ''}${P.mdHtml(it.md)}</div>
  ${can ? talk(id) ? `<button class="btn" data-go="talk/${esc(id)}">Open in your talks</button>` : `<button class="btn" data-act="addone" data-id="${esc(id.slice(3))}">Add to my talks, with timer</button>` : ''}</div></div>
  <div class="foot"><div class="two"><button class="btn" data-act="turn" data-d="-1" ${k > 0 ? '' : 'disabled'}>${ic('back')}Previous</button><button class="btn main" data-act="turn" data-d="1" ${k < f.items.length - 1 ? '' : 'disabled'}>Next${ic('next')}</button></div></div>`;
};
function addPart(id) {
  for (const f of P.prepList(PREPS.list.map((x) => PREPS.files[x.id]))) for (const i of f.items) if (i.id === id) {
    let d = dayIn(f.week, f.kind === 'talks' ? 6 : +CFG.midday); if (d < today()) d = today();
    putTalk(Object.assign({ id: 'pr-' + id, created: Date.now(), src: 'prep', date: d }, JSON.parse(JSON.stringify(i.talk))), true); return true;
  }
  return false;
}

// ---------- Settings ----------
screens.settings = () => back('Settings', 'week') + `<div class="body"><div class="in">
<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h2>App version</h2><p class="mute" id="upd" role="status">You have version ${esc(window.TC_VERSION)}.</p><button class="btn" data-act="update">Check for update</button></div>
<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h2>Connection</h2><p class="mute">${!CODE ? 'Not connected. Talks stay on this device only.' : trouble ? esc(trouble) : Q.length ? 'Waiting to send ' + Q.length + (Q.length === 1 ? ' change.' : ' changes.') : 'Connected. Your talks are saved in your Google Drive.'}</p>
<div class="two">${CODE ? '<button class="btn" data-act="syncnow">Check now</button>' : ''}<button class="btn" data-act="connect">${CODE ? 'Change app code' : 'Enter app code'}</button></div><p class="s mute">Check now also looks for scripts Claude left in the Talk Companion inbox in your Drive.</p></div>
<div class="card pad" style="display:flex;flex-direction:column;gap:14px"><h2>Timing</h2>
<label class="f" for="c-wpm">Your pace, words a minute<input id="c-wpm" type="number" inputmode="numeric" min="60" max="200" data-c="wpm" value="${CFG.wpm}"></label><p class="s mute" style="margin-top:-6px">${CFG.paced ? 'Learned from your rehearsals.' : 'The app learns this after your first full rehearsal.'}</p>
<label class="f" for="c-read">Seconds to open and read a text<input id="c-read" type="number" inputmode="numeric" min="5" max="120" data-c="readSecs" value="${CFG.readSecs}"></label>
<label class="f" for="c-mid">Midweek meeting day<select id="c-mid" data-c="midday">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}" ${i === +CFG.midday ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div>
<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><h2>At the stand</h2><p class="mute">Open the script once before you leave home. After that it opens with no signal. ${navigator.wakeLock ? 'The screen stays on while a script is open.' : 'This browser cannot keep the screen on, so set Auto-Lock to Never before a talk.'}</p></div>
<p class="s mute" style="text-align:center">${installed && innerHeight >= innerWidth && Math.max(screen.width, screen.height) - innerHeight > 1 ? `Screen ${Math.max(screen.width, screen.height)}, page ${innerHeight}` : ''}</p></div></div>`;

// ---------- Panels ----------
function openSheet(html) { sheet.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; sheet.hidden = false; const f = $('input,textarea,button', sheet); if (f && !/INPUT|TEXTAREA/.test(f.tagName)) f.focus({ preventScroll: true }); }
function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; if (pick) { const p = pick; pick = null; p.ok(null); } }
let toastTimer = 0;
function toast(t, label, fn) {
  toastEl.innerHTML = `<span>${esc(t)}</span>${label ? `<button>${esc(label)}</button>` : ''}`; toastEl.hidden = false;
  if (label) $('button', toastEl).onclick = () => { toastEl.hidden = true; fn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, label ? 6000 : 3500);
}
function connectSheet(err) {
  openSheet(`<h2>Enter your app code</h2><p class="mute">Five groups of four letters and numbers. It is needed once on each device.</p><input class="inp" id="code" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="ABCD-EFGH-JKMN-PQRS-TUVW" style="text-transform:uppercase"><p class="err" id="code-err" role="alert" ${err ? '' : 'hidden'}>${esc(err || '')}</p><button class="btn main" data-act="trycode">Connect</button><button class="btn" data-act="closesheet">Cancel</button>`);
  $('#code').focus();
}
async function tookDoc(id, name) {
  if (docFor === 'form') { form.doc = { id, name }; form.src = 'doc'; closeSheet(); redrawAdd(); return; }
  const t = docFor; $('#doclist').innerHTML = '<p class="mute" style="padding:14px 0">Getting the script…</p>';
  try { applyScript(t, (await call('readDoc', { id })).text); } catch (e) { if ($('#doclist')) $('#doclist').innerHTML = `<p class="err" style="padding:14px 0">${esc(e.message)}</p>`; }
}
async function docSheet(q) {
  if ($('#doclist')) $('#doclist').innerHTML = '<p class="mute">Looking…</p>';
  else openSheet(`<h2>Choose a Google Doc</h2><input class="inp" id="docq" placeholder="Search by name, or paste a link" autocomplete="off"><div class="two"><button class="btn main" data-act="docfind">Search</button><button class="btn" data-act="closesheet">Cancel</button></div><div id="doclist" class="card rowline"><p class="mute" style="padding:14px 0">Looking for your latest documents…</p></div>`);
  try {
    const r = await call('listDocs', { q }), el = $('#doclist'); if (!el) return;
    el.innerHTML = r.docs.map((d) => `<button class="part" data-act="usedoc" data-id="${esc(d.id)}" data-n="${esc(d.name)}"><span class="t"><b>${esc(d.name)}</b><span class="mute">${new Date(d.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></span>${ic('next')}</button>`).join('') || '<p class="mute" style="padding:14px 0">No documents with that name.</p>';
  } catch (e) { if ($('#doclist')) $('#doclist').innerHTML = `<p class="err" style="padding:14px 0">${esc(e.message)}</p>`; }
}

// ---------- Taps ----------
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
let prep = null;
function dayIn(week, dow) { const d = day(week); d.setDate(d.getDate() + (dow + 6) % 7); return iso(d); }
async function prepSheet() {
  openSheet('<h2>This week\'s prep</h2><p class="mute">Getting the parts made on Monday…</p><button class="btn" data-act="closesheet">Cancel</button>');
  const here = () => PREPS.list.filter((f) => f.week === monday() && f.kind !== 'bantayan').sort((a, b) => a.kind.localeCompare(b.kind)).map((f) => PREPS.files[f.id]);
  if (!here().length) { await loadPrep(true); if (prepErr && !here().length) { if (!sheet.hidden) openSheet(`<h2>This week's prep</h2><p class="err">${esc(prepErr)}</p><button class="btn" data-act="closesheet">Close</button>`); return; } }
  prep = P.prepList(here());
  if (sheet.hidden) return;
  if (!prep.some((f) => f.items.length)) { openSheet('<h2>Nothing yet for this week</h2><p class="mute">The parts show here after the Monday prep has run.</p><button class="btn" data-act="closesheet">Close</button>'); return; }
  openSheet(`<h2>Which parts are yours?</h2>${prep.map((f) => `<div class="group"><h2 style="font-size:18px;font-weight:700">${f.kind === 'talks' ? '5-minute talks' : 'Midweek meeting'}</h2><span class="s mute" style="text-align:right">${esc(f.label.split(' · ')[0])}</span></div><div class="card rowline">${f.items.map((i) => { const has = talk('pr-' + i.id); return `<label class="opt" for="p-${esc(i.id)}"><input type="checkbox" id="p-${esc(i.id)}" class="pk" value="${esc(i.id)}" ${has ? 'checked disabled' : ''}><span style="flex:1;min-width:0"><b>${esc(i.talk.title)}</b><span class="s mute">${i.talk.limit} min${f.kind === 'talks' && i.tag ? ', ' + esc(i.tag) : ''}${has ? '. Already added' : ''}</span></span></label>`; }).join('')}</div>`).join('')}<button class="btn main" data-act="addprep" style="position:sticky;bottom:0">Add the ticked parts</button><button class="btn" data-act="closesheet">Cancel</button>`);
}
const acts = {
  noinstall() { store.set('noinstall', true); draw(); },
  async install() {
    if (installEvent) { const e = installEvent; installEvent = null; e.prompt(); return; }
    openSheet(`<h2>Add the icon</h2><div class="card pad"><b>iPhone or iPad (Safari)</b><ol style="margin:8px 0 0;padding-left:22px"><li>Tap the Share button, the square with an arrow pointing up.</li><li>Tap Add to Home Screen. If you don't see it, scroll down or tap More.</li><li>Keep Open as Web App on, then tap Add.</li></ol></div><div class="card pad"><b>Android (Chrome)</b><ol style="margin:8px 0 0;padding-left:22px"><li>Tap the three dots at the top right.</li><li>Tap Add to Home screen, then Install.</li></ol></div><p class="mute s">Open the app from the new icon, then enter your app code there.</p><button class="btn main" data-act="closesheet">Got it</button>`);
  },
  prep: () => prepSheet(),
  async loadprep(b) { b.disabled = true; b.textContent = 'Checking…'; await loadPrep(true); draw(); toast(prepErr || (PREPS.list.some((f) => f.week === monday()) ? 'This is the newest prep.' : 'Nothing new for this week yet.')); },
  turn(b) { go(`read/${view.id}/${view.n}/${+view.k + +b.dataset.d}`, true); },
  rsize(b) { CFG.rsize = Math.min(30, Math.max(15, (CFG.rsize || 18) + +b.dataset.d * 1.5)); saveCfg(); $('#md').style.fontSize = CFG.rsize + 'px'; },
  addone(b) { if (addPart(b.dataset.id)) { keepScroll(); toast('Added to This week.', 'Open', () => go('talk/pr-' + b.dataset.id)); } },
  addprep() {
    const ids = [...document.querySelectorAll('.pk:checked:not(:disabled)')].map((x) => x.value); if (!ids.length) { toast('Tick at least one part.'); return; }
    let k = 0;
    prep.forEach((f) => f.items.forEach((i) => { if (!ids.includes(i.id)) return; let d = dayIn(f.week, f.kind === 'talks' ? 6 : +CFG.midday); if (d < today()) d = today(); putTalk(Object.assign({ id: 'pr-' + i.id, created: Date.now() + k++, src: 'prep', date: d }, JSON.parse(JSON.stringify(i.talk))), true); }));
    closeSheet(); go('week'); toast(k === 1 ? 'Added.' : k + ' parts added.');
  },
  connect: () => connectSheet(),
  closesheet: closeSheet,
  async trycode(b) {
    const v = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), er = $('#code-err'), was = CODE;
    if (v.length !== 20) { er.textContent = 'The code has 20 letters and numbers. This one has ' + v.length + '.'; er.hidden = false; return; }
    b.disabled = true; b.textContent = 'Connecting…'; CODE = v;
    try { const r = await call('sync', { rev: 'first', ops: [] }, 40000); store.set('code', v); trouble = ''; D.rev = ''; const mine = D.talks.filter((t) => !t.sample && !r.talks.some((x) => x.id === t.id)); mine.forEach((t) => queue({ op: 'talk', item: t })); closeSheet(); toast('Connected.'); draw(); sync(); }
    catch (e) { CODE = was; if (er) { er.textContent = e.message; er.hidden = false; } b.disabled = false; b.textContent = 'Connect'; }
  },
  async update(b) {
    const say = (x) => { const e = $('#upd'); if (e) e.textContent = x; }, was = b.textContent;
    if (navigator.onLine === false) return say('There is no internet right now.');
    if (!canUpdate) return location.reload();
    b.disabled = true; say('Checking…');
    try {
      const v = await lookForUpdate();
      if (v === window.TC_VERSION) say(`You have version ${v}, the newest one.`);
      else {
        say(`Getting version ${v}. The app opens again by itself.`);
        for (let i = 0; i < 40 && !gotBad; i++) await new Promise((r) => setTimeout(r, 500));
        say(gotBad ? `Version ${v} is out, but not all of it has reached your area yet. The app gets it by itself in a few minutes.` : `Version ${v} is ready. Close the app fully and open it again.`);
      }
    } catch (e) { say('Could not check just now. Try again in a minute.'); }
    b.disabled = false; b.textContent = was;
  },
  async syncnow(b) { b.disabled = true; b.textContent = 'Checking…'; const ok = await sync(true); draw(); toast(ok ? 'Everything is up to date.' : trouble || 'Still checking.'); },
  sample() { const s = JSON.parse(JSON.stringify(window.TC_SAMPLE)); s.sections.forEach((x) => { x.points = []; x.refs = P.refsIn(x.script); x.reads = x.refs; }); const t = Object.assign({ id: uid('t'), date: nextDay(0), created: Date.now(), sample: true }, s); putTalk(t); go('talk/' + t.id); },
  allgiven() { D.talks.filter((t) => !t.givenOn && t.date < today()).forEach((t) => { t.givenOn = t.date; putTalk(t); }); draw(); toast('Moved to the Library.'); },
  rehearse(b) { const t = talk(b.dataset.id); if (live && live.id === t.id && liveTotal() > 20) { openSheet(`<h2>Continue or start over?</h2><p class="mute">You stopped at ${mmss(liveTotal())}.</p><button class="btn main" data-act="cont" data-id="${esc(t.id)}">Continue</button><button class="btn" data-act="over" data-id="${esc(t.id)}">Start over</button>`); return; } openLive(t, true); saveLive(); go('script/' + t.id); },
  cont(b) { closeSheet(); go('script/' + b.dataset.id); },
  over(b) { closeSheet(); openLive(talk(b.dataset.id), true); saveLive(); go('script/' + b.dataset.id); },
  kind(b) { const f = form, k = b.dataset.k; f.kind = k; f.limit = LIMIT[k]; f.date = k === 'public' ? nextDay(0) : nextDay(+CFG.midday); redrawAdd(); },
  idea(b) { form.title = b.dataset.t; if (LONG[form.title]) form.limit = LONG[form.title]; redrawAdd(); },
  src(b) { if (b.dataset.v === 'doc') { docFor = 'form'; docSheet(''); return; } form.src = b.dataset.v; redrawAdd(); if (form.src === 'paste') $('#f-script').focus(); },
  pickdoc: () => { docFor = 'form'; docSheet(''); },
  useoutline(b) { const p = pick; pick = null; closeSheet(); p.ok(+b.dataset.i); },
  docfind() { const v = $('#docq').value.trim(); if (/docs\.google\.com|^[-\w]{30,}$/.test(v)) tookDoc(v, 'Google Doc from your link'); else docSheet(v); },
  usedoc: (b) => tookDoc(b.dataset.id, b.dataset.n),
  read: (b) => readAll(b),
  min(b) { const s = draft.sections[+b.dataset.i]; const d = +b.dataset.d, whole = Math.abs(s.min - Math.round(s.min)) < 0.01; s.min = Math.min(120, Math.max(1, whole ? Math.round(s.min) + d : d > 0 ? Math.ceil(s.min) : Math.floor(s.min))); $('#m' + b.dataset.i).textContent = ml(s.min); checkSum(); },
  delsec(b) { const i = +b.dataset.i, s = draft.sections[i]; if (s.script && s.script.trim()) { const to = draft.sections[i ? i - 1 : 1]; to.script = i ? to.script + '\n\n' + s.script : s.script + '\n\n' + to.script; } draft.sections.splice(i, 1); keepScroll(); if (s.script && s.script.trim()) toast('Its script moved to the section beside it.'); },
  addsec() { draft.sections.push({ name: 'Bagong bahagi', min: 1, points: [], refs: [], reads: [], script: '' }); keepScroll(); const l = document.querySelectorAll('.sec textarea'); l[l.length - 1].focus(); l[l.length - 1].select(); },
  savecheck(b) {
    const d = draft; d.title = d.title.trim() || KIND[d.kind]; d.sections.forEach((s, i) => { s.name = s.name.replace(/\s+/g, ' ').trim() || 'Bahagi ' + (i + 1); if (!s.refs.length) s.refs = P.refsIn(s.script); });
    const edit = d.editing; delete d.editing; delete d.how; delete d.split;
    if (edit && live && live.id === d.id) { live = null; saveLive(); }
    putTalk(d); draft = null; store.del('draft'); form = null; store.del('form'); file = sfile = null;
    if (keepPdf && keepPdf.id === d.id) storePdf(keepPdf); keepPdf = null;
    if (edit) go('talk/' + d.id, true); else { history.replaceState(null, '', '#talk/' + d.id); if (b.dataset.to === 'run') { openLive(d, true); saveLive(); go('script/' + d.id); } else route(); }
  },
  given() { const t = talk(view.id); t.givenOn = t.date <= today() ? t.date : today(); const r = runsOf(t.id).filter((x) => x.kind === 'given').pop(); if (r) t.givenSecs = r.total; putTalk(t); draw(); toast('Moved to the Library.', 'Undo', () => { t.givenOn = ''; putTalk(t); refresh(); }); },
  reuse() { const o = talk(view.id), t = JSON.parse(JSON.stringify(o)); Object.assign(t, { id: uid('t'), created: Date.now(), givenOn: '', givenSecs: 0, date: t.kind === 'public' ? nextDay(0) : nextDay(+CFG.midday) }); putTalk(t); go('talk/' + t.id); toast('Copied for ' + nice(t.date) + '. Change the date in Edit outline.'); },
  deltalk() { const t = talk(view.id); dropTalk(t.id); go(t.givenOn ? 'library' : 'week', true); toast('Talk deleted.', 'Undo', () => { putTalk(t); refresh(); }); },
  delrun() { const r = D.runs.find((x) => x.id === view.id); D.runs = D.runs.filter((x) => x !== r); saveData(); queue({ op: 'run', item: { id: r.id, talkId: r.talkId, deleted: true } }); go('talk/' + r.talkId, true); toast('Result deleted.', 'Undo', () => { D.runs.push(r); saveData(); queue({ op: 'run', item: r }); refresh(); }); },
  sec(b) { saveEdit(); go('edit/' + view.id + '/' + b.dataset.i, true); },
  ins(b) { const e = $('#ed'), t = b.dataset.t, at = e.selectionStart; let x = t; if (!at || e.value[at - 1] === '\n') x = x.replace(/^\n/, ''); const c = x.indexOf('|'); x = x.replace('|', ''); e.focus(); e.setRangeText(x, at, e.selectionEnd, 'end'); if (c >= 0) e.setSelectionRange(at + c, at + c); e.dispatchEvent(new Event('input', { bubbles: true })); },
  hi() { const e = $('#ed'), a = e.selectionStart, z = e.selectionEnd, s = e.value.slice(a, z); if (!s.trim() || s.includes('\n')) { toast('Select a few words in one paragraph first.'); return; } e.focus(); e.setRangeText(/^\*\*.*\*\*$/.test(s) ? s.slice(2, -2) : '**' + s.trim() + '**' + (/\s$/.test(s) ? ' ' : ''), a, z, 'end'); e.dispatchEvent(new Event('input', { bubbles: true })); },
  doneedit() { saveEdit(); go('talk/' + view.id); },
  whole() { if (view.name === 'edit') saveEdit(); scriptSheet(); },
  usewhole() { const v = $('#wh').value; if (!v.trim()) return scErr('Choose a file or paste the script first.'); applyScript(view.id, v); },
  async fixtalk() {
    const t = talk(view.id), old = JSON.parse(JSON.stringify(t)), r = P.rescue(t);
    if (r.list.length && !OUT.length) saveOutlines(r.list);
    if (!r.list.length) return toast('That did not work. Delete this talk and add it again.');
    const i = await chooseOutline(r.list, r.script, t.title); if (i === null) return;
    const o = P.parseOutline(r.list[i].text, t.limit); if (o.said && t.limit === 30) t.limit = o.said;
    const s = P.splitScript(r.script, o.sections); o.sections.forEach((x, k) => { x.script = s.parts[k]; });
    t.sections = o.sections; t.notes = o.notes; t.outlineNo = r.list[i].n || 0; t.title = o.title || t.title; putTalk(t); draw(); scrollTo(0, 0);
    toast('Fixed. Tap Rehearse to try it.', 'Undo', () => { putTalk(Object.assign(t, old)); draw(); });
  },
  tdoc() { docFor = view.id; closeSheet(); docSheet(''); },
  play() { stamp(); live.on = !live.on; live.last = Date.now(); saveLive(); wake(true); clock(); },
  next() { const t = talk(view.id); stamp(); if (live.sec === t.sections.length - 1) return finish(); live.sec++; saveLive(); section(t); clock(); },
  pen() { if (pen) penOff(); else penOn(); },
  pendone() { penOff(); },
  pensave() { penSave(); },
  pencancel() { pen.b = null; redrawText(); },
  mark() { markSel(); },
  selx() { const g = getSelection(); if (g) g.removeAllRanges(); hideSel(); },
  selpen() { const i = sel && sel.parts[0][0]; const g = getSelection(); if (g) g.removeAllRanges(); hideSel(); if (i === null || i === undefined) return; penOn(); penOpen(i); },
  reset() {
    stamp(); wasOn = live.on; live.on = false; saveLive(); clock();
    const t = talk(view.id), many = t.sections.length > 1;
    openSheet(`<h2>Reset the timer?</h2><p class="mute">${many ? `This section is at ${mmss(live.secs[live.sec])}, the whole talk at ${mmss(liveTotal())}.` : `It is at ${mmss(liveTotal())}.`}</p>${many ? '<button class="btn main" data-act="resetsec">Reset this section</button><button class="btn" data-act="resetall">Reset the whole talk</button>' : '<button class="btn main" data-act="resetall">Reset to zero</button>'}<button class="btn" data-act="keepon">Cancel</button>`);
  },
  resetsec() { undoReset(() => { live.secs[live.sec] = 0; }, 'Section timer reset.'); },
  resetall() { undoReset(() => { live.secs = live.secs.map(() => 0); live.sec = 0; live.asked = []; }, 'Timer reset.'); },
  prev() { if (!live.sec) return; stamp(); live.sec--; saveLive(); section(talk(view.id)); clock(); },
  size(b) { CFG.size = Math.min(56, Math.max(16, fontSize() + +b.dataset.d)); saveCfg(); $('#txt').style.fontSize = CFG.size + 'px'; },
  pts(b) { const v = !!b.dataset.v; if (v === onPts()) return; penSave(true); showPts = v; section(talk(view.id)); penBar(); },
  bothtext() {
    const t = talk(view.id), old = t.sections.map((s) => s.script); P.outlineToScript(t.sections).forEach((x, i) => { t.sections[i].script = x; });
    putTalk(t); draw(); toast('The whole text is now in Script and Outline.', 'Undo', () => { old.forEach((x, i) => { if (t.sections[i]) t.sections[i].script = x; }); putTalk(t); refresh(); });
  },
  asked(b) { const k = b.dataset.k, i = live.asked.indexOf(k); if (i < 0) live.asked.push(k); else live.asked.splice(i, 1); b.setAttribute('aria-pressed', i < 0); saveLive(); },
  leave() { if (pen) { pen.was = false; penOff(); } stamp(); if (liveTotal() < 5) { live = null; saveLive(); go('talk/' + view.id, true); } else finish(); },
  saverun: (b) => { closeSheet(); saveRun(b.dataset.k); },
  droprun() { const id = view.id; closeSheet(); live = null; saveLive(); go('talk/' + id, true); },
  keepon() { closeSheet(); if (wasOn) { live.on = true; live.last = Date.now(); saveLive(); } clock(); },
  async pickol() { const l = OUT.map((o) => ({ n: o.n, title: o.title })), i = await chooseOutline(l, form.src === 'paste' ? form.script : '', form.title, 'Your library has'); if (i === null) return; form.ol = OUT[i].k; file = null; redrawAdd(); },
  nool() { form.ol = ''; redrawAdd(); },
  fromoutline(b) { if (!form) form = Object.assign(freshForm(), store.get('form', null) || {}); form.ol = b.dataset.k; form.kind = 'public'; form.title = ''; file = null; store.set('form', form); go('add'); },
  dropoutline(b) { const o = OUT.find((x) => x.k === b.dataset.k), i = OUT.indexOf(o); if (!o) return; OUT = OUT.filter((x) => x !== o); store.set('outlines', OUT); go('library', true); toast('Outline removed.', 'Undo', () => { OUT.splice(i, 0, o); store.set('outlines', OUT); refresh(); }); },
  libtab(b) { libTab = +b.dataset.i; draw(); }
};
function redrawAdd() { store.set('form', form); keepScroll(); }
function keepScroll() { const y = ($('.body') || {}).scrollTop; draw(); if ($('.body')) $('.body').scrollTop = y; }

document.addEventListener('click', (e) => {
  if (view.name === 'script' && live) {
    const p = e.target.closest('#txt [data-b]'), g = getSelection();
    if (p && pen && (!g || g.isCollapsed)) { penOpen(+p.dataset.b); return; }
    const m = e.target.closest('#txt mark[data-o]');
    if (m && p && !pen && (!g || g.isCollapsed)) { const o = +m.dataset.o; showSel({ k: live.sec, parts: [[+p.dataset.b, [[o, o + m.textContent.length]]]], clear: true, tap: true }); selTimer = setTimeout(hideSel, 5000); return; }
  }
  const g = e.target.closest('[data-go]'), a = e.target.closest('[data-act]');
  if (a) { const f = acts[a.dataset.act]; if (f) f(a); }
  else if (g) { if (view.name === 'edit') saveEdit(); go(g.dataset.go); }
  else if (e.target === sheet) closeSheet();
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'pdf' && t.files[0]) { file = t.files[0]; redrawAdd(); }
  else if (t.id === 'lpdf' && t.files[0]) {
    const f = t.files[0], say = (x) => { const e = $('#lpdft'); if (e) e.textContent = x; }, was = $('#lpdft').textContent;
    t.disabled = true; say('Reading ' + f.name);
    fileText(f, say, 'Reading').then((r) => {
      let l = P.outlineList(r.text, 30);
      if (!l.length) { const o = P.parseOutline(r.text, 30); if (o.how === 'none' || !o.title) throw new Error(`No outline was found in ${f.name}.`); l = [{ n: P.outlineNo(r.text), title: o.title, text: r.text }]; }
      if (!saveOutlines(l)) return;
      if (view.name === 'library') draw(); toast(l.length === 1 ? 'Outline added.' : l.length + ' outlines added.');
    }).catch((e) => { toast(e.message); }).finally(() => { t.disabled = false; t.value = ''; say(was); });
  }
  else if (t.id === 'sfile' && t.files[0]) { sfile = t.files[0]; redrawAdd(); }
  else if (t.id === 'tfile' && t.files[0]) {
    const f = t.files[0], id = view.id, b = $('[data-act=usewhole]'), step = (x) => { if (b) b.innerHTML = `<span class="spin"></span><span>${esc(x)}</span>`; };
    scErr(''); b.disabled = true; step('Reading ' + f.name);
    fileText(f, step, 'Reading the script').then((r) => { const x = scriptText(r); if (P.words(x) < 5) throw new Error(`No words were found in ${f.name}.`); if (!sheet.hidden) applyScript(id, x); }).catch((e) => { scErr(e.message); b.disabled = false; b.textContent = 'Use this script'; t.value = ''; });
  }
  else if (t.dataset.c) { const r = { wpm: [60, 200], readSecs: [5, 120], midday: [0, 6] }[t.dataset.c], v = Math.round(+t.value); if (v >= r[0] && v <= r[1]) { CFG[t.dataset.c] = v; if (t.dataset.c === 'wpm') CFG.paced = false; saveCfg(); toast('Saved.'); } else { t.value = CFG[t.dataset.c]; toast(`Use a number from ${r[0]} to ${r[1]}.`); } }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f) { form[t.dataset.f] = t.value; store.set('form', form); }
  else if (t.dataset.sec) { draft.sections[+t.dataset.sec].name = t.value; grow(t); if (!draft.editing) store.set('draft', draft); }
  else if (t.id === 'd-title') { draft.title = t.value; if (!draft.editing) store.set('draft', draft); }
  else if (t.id === 'd-date') { if (t.value) draft.date = t.value; }
  else if (t.id === 'd-limit') { const v = Math.round(+t.value); if (v >= 1 && v <= 120) { draft.limit = v; checkSum(); } }
  else if (t.id === 'pet') { if (pen) pen.v = t.value; grow(t); }
  else if (t.id === 'ed') { showEst(); clearTimeout(editTimer); editTimer = setTimeout(saveEdit, 800); }
  else if (t.id === 'olq') { $('#ollist').innerHTML = outlineRows(t.value); }
  else if (t.id === 'lib') { libQ = t.value; $('#liblist').innerHTML = libList(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !sheet.hidden) closeSheet();
  if (e.key === 'Enter' && e.target.id === 'code') { e.preventDefault(); acts.trycode($('[data-act=trycode]')); }
  if (e.key === 'Enter' && e.target.id === 'docq') { e.preventDefault(); acts.docfind(); }
  if (view.name === 'script' && sheet.hidden && !/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)) { if (e.key === ' ') { e.preventDefault(); acts.play(); } if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); acts.next(); } if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); acts.prev(); } }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (view.name === 'script') { wake(true); if (pen && !pen.b && $('#pet')) redrawText(); clock(); } sync(); }
  else { if (view.name === 'edit') saveEdit(); penSave(true); stamp(); saveLive(); }
});
addEventListener('pagehide', () => { if (view.name === 'edit') saveEdit(); penSave(true); stamp(); saveLive(); });
addEventListener('online', () => sync());
addEventListener('hashchange', () => { if (view.name === 'edit') saveEdit(); route(); });

// A page closed in the middle of a talk keeps counting for a short while, so a slip of the finger loses nothing.
if (live && !talk(live.id)) { live = null; saveLive(); }
if (live && live.on && Date.now() - live.last > 9e5) { live.on = false; saveLive(); }
// Opened again in the middle of a talk: go straight back to it, with the clock still running.
if (live && live.on) history.replaceState(null, '', '#script/' + live.id);
route(); sync();
if (store.get('updated', false)) { store.set('updated', false); toast(`Updated to version ${window.TC_VERSION}.`); }
// Updates install by themselves: looked for when the app opens, comes to the front, and every few minutes; used as soon as nothing is being typed or timed.
const canUpdate = 'serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
let lastLook = 0;
let gotBad = false;
const swAt = (v) => navigator.serviceWorker.register('sw.js?v=' + v, { updateViaCache: 'none' });
// Gives the newest version number, and starts getting it when it is not this one.
async function lookForUpdate() {
  lastLook = Date.now();
  const r = await fetch('version.json?t=' + lastLook, { cache: 'no-store' }); if (!r.ok) throw new Error('No answer');
  const v = String((await r.json()).v || ''); if (v && v !== window.TC_VERSION) {
    const g = await swAt(v), w = g.installing; gotBad = false;
    if (w) w.addEventListener('statechange', () => { if (w.state === 'redundant') { gotBad = true; lastLook = Date.now() - 180000; } });
  }
  return v;
}
if (canUpdate) {
  const sw = navigator.serviceWorker, had = !!sw.controller, look = () => { if (navigator.onLine !== false) lookForUpdate().catch(() => { }); };
  swAt(window.TC_VERSION).catch(() => { }).then(look);
  sw.addEventListener('controllerchange', async () => {
    if (!had) return;
    try { if ((await (await fetch('config.js')).text()).includes(`'${window.TC_VERSION}'`)) return; } catch (e) { }
    fresh = true; useFresh();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); });
  setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - lastLook > 240000) look(); }, 30000);
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
})();
