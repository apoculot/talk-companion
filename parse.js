// Reads talk outlines and scripts. Plain functions with no page access, so they can be tested on their own.
(function (root) {
'use strict';

// ---------- Scripture references ----------
const FULL = ['Genesis','Exodo','Levitico','Bilang','Deuteronomio','Josue','Hukom','Ruth','1 Samuel','2 Samuel','1 Hari','2 Hari','1 Cronica','2 Cronica','Ezra','Nehemias','Esther','Job','Awit ni Solomon','Awit','Kawikaan','Eclesiastes','Isaias','Jeremias','Panaghoy','Ezekiel','Daniel','Oseas','Joel','Amos','Obadias','Jonas','Mikas','Nahum','Habakuk','Zefanias','Hagai','Zacarias','Malakias','Mateo','Marcos','Lucas','Juan','Gawa','Roma','1 Corinto','2 Corinto','Galacia','Efeso','Filipos','Colosas','1 Tesalonica','2 Tesalonica','1 Timoteo','2 Timoteo','Tito','Filemon','Hebreo','Santiago','1 Pedro','2 Pedro','1 Juan','2 Juan','3 Juan','Judas','Apocalipsis',
'Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','1 Kings','2 Kings','1 Chronicles','2 Chronicles','Nehemiah','Psalms','Psalm','Proverbs','Ecclesiastes','Song of Solomon','Isaiah','Jeremiah','Lamentations','Hosea','Obadiah','Jonah','Micah','Habakkuk','Zephaniah','Haggai','Zechariah','Malachi','Matthew','Mark','Luke','John','Acts','Romans','1 Corinthians','2 Corinthians','Galatians','Ephesians','Philippians','Colossians','1 Thessalonians','2 Thessalonians','1 Timothy','2 Timothy','Titus','Philemon','Hebrews','James','1 Peter','2 Peter','1 John','2 John','3 John','Jude','Revelation'];
const SHORT = ['Gen','Ge','Exo','Exod','Ex','Lev','Le','Bil','Deut','Deu','Jos','Huk','Ru','1 Sam','2 Sam','1 Sa','2 Sa','1 Ha','2 Ha','1 Cro','2 Cro','1 Cr','2 Cr','Ezr','Neh','Ne','Es','Aw','Kaw','Ec','Ecl','Sol','Isa','Jer','Pan','Eze','Dan','Da','Os','Joe','Am','Ob','Jon','Mik','Na','Hab','Zef','Hag','Zac','Mal','Mat','Mar','Luc','Ju','Gaw','Ro','1 Cor','2 Cor','1 Co','2 Co','Gal','Ga','Efe','Fil','Col','1 Tes','2 Tes','1 Te','2 Te','1 Tim','2 Tim','1 Ti','2 Ti','Tit','Flm','Heb','San','1 Ped','2 Ped','1 Pe','2 Pe','1 Ju','2 Ju','3 Ju','Jud','Apo','Ps','Psa','Prov','Pr','Isa','Matt','Mt','Mr','Lu','Joh','Ac','Rom','Eph','Php','1 Th','2 Th','Jas','1 Jo','Re','Rev'];
const BOOKS = FULL.concat(SHORT).sort((a, b) => b.length - a.length).map((b) => b.replace(/ /g, '\\s*')).join('|');
const REF_SRC = '(^|[^\\p{L}\\d])((?:' + BOOKS + ')\\.?\\s*\\d{1,3}\\s*:\\s*\\d{1,3}(?:\\s*[-–]\\s*\\d{1,3}(?::\\d{1,3})?)?(?:\\s*,\\s*\\d{1,3}(?!\\d*\\s*:)(?:\\s*[-–]\\s*\\d{1,3})?)*)';
function tidyRef(r) { return r.replace(/\s+/g, ' ').replace(/\s*:\s*/g, ':').replace(/\s*,\s*/g, ', ').replace(/\s*[-–]\s*/g, '-').replace(/^([123])(?=\p{L})/u, '$1 ').trim(); }
function refsIn(text) {
  const out = [], re = new RegExp(REF_SRC, 'giu');
  let m;
  while ((m = re.exec(text))) {
    if (!/^[\d\p{Lu}]/u.test(m[2])) continue;
    const r = tidyRef(m[2]);
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

// Search by scripture: "Awit 83:18", "Aw 83:18", "Awit 83" and "awit" all find the same place, also inside 83:16-18.
const flat = (b) => b.toLowerCase().replace(/[\s.]+/g, '');
const SAME = { aw: 'awit', awit: 'awit', sol: 'awitnisolomon', flm: 'filemon' };
function bookOf(b) { b = flat(b); return SAME[b] || flat(FULL.find((x) => flat(x) === b) || (b.length > 1 && FULL.slice(0, 66).find((x) => flat(x).startsWith(b))) || ''); }
const refCache = new Map();
function placesIn(text) {
  let r = refCache.get(text);
  if (!r) { r = refsIn(text).map((x) => { const m = x.match(/^(.*?)\s*(\d+):(.+)$/); return m ? { b: bookOf(m[1]), c: +m[2], v: m[3] } : null; }).filter(Boolean); if (refCache.size > 400) refCache.clear(); refCache.set(text, r); }
  return r;
}
function refFinder(q) {
  const m = q.trim().match(/^((?:[123]\s*)?\p{L}[\p{L}\s]*?)\.?\s*(?:(\d{1,3})(?:\s*:\s*(\d{1,3})?.*)?)?$/u), b = m && bookOf(m[1]);
  if (!b || (!m[2] && flat(m[1]).length < 4)) return null;
  const c = +m[2], v = +m[3];
  return (text) => placesIn(text).some((x) => x.b === b && (!c || x.c === c) && (!v || x.v.split(',').some((y) => { const n = y.trim().split(/[-–]/); return v >= +n[0] && v <= (n[1] ? (n[1].includes(':') ? 999 : +n[1]) : +n[0]); })));
}

// Turns a heading in capitals into normal case, keeping names (Berea, Ukraine) the way the text around it writes them.
function headCase(head, text) {
  if (head.includes(' · ')) return head.split(' · ').map((x) => headCase(x, text)).join(' · ');
  return sentenceCase(head).replace(/\p{Ll}{3,}/gu, (w, at, all) => {
    if (at && /\p{L}/u.test(all[at - 1])) return w;
    const up = w[0].toUpperCase() + w.slice(1), edge = '(?![\\p{L}])';
    return new RegExp('[\\p{Ll},][\\s-]' + up + edge, 'u').test(text) && !new RegExp('(^|[^\\p{L}])' + w + edge, 'u').test(text) ? up : w;
  });
}

// ---------- Small helpers ----------
const clean = (t) => String(t || '').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b\ufeff]/g, '').replace(/[\uf700-\uf8ff]/g, ' ').replace(/\((\d) (\d) ?(?=min)/gi, '($1$2 ').replace(/\((\d{1,3})[ \t]*\n[ \t]*(?=min)/gi, '($1 ').replace(/\f/g, '\n\n').replace(/[ \t]+/g, ' ');
const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const letters = (t) => t.replace(/[^\p{L}]/gu, '');
const isCaps = (t) => { const l = letters(t); return l.length >= 3 && l === l.toUpperCase(); };
const words = (t) => { const m = String(t || '').match(/[\p{L}\d]+(?:[-'’][\p{L}\d]+)*/gu); return m ? m.length : 0; };
const NAMES = ['Jehova', 'Diyos', 'Jesus', 'Jesu-Kristo', 'Kristo', 'Bibliya', 'Kaharian', 'Salita', 'Satanas', 'Diyablo', 'Armagedon', 'Memoryal', 'Kristiyano', 'Israel', 'Paraiso', 'God', 'Christ', 'Bible', 'Kingdom', 'Jehovah', 'Abraham', 'Moises', 'David', 'Noe', 'Pablo', 'Pedro', 'Maria', 'Solomon', 'Daniel', 'Job'];
function sentenceCase(t) {
  if (!isCaps(t)) return t;
  let s = t.toLowerCase().replace(/(^|[.?!:]\s+["“‘]?)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/^(["“‘(]?)(\p{L})/u, (m, a, b) => a + b.toUpperCase());
  for (const n of NAMES) s = s.replace(new RegExp('(^|[^\\p{L}])' + n.toLowerCase() + '(?![\\p{L}])', 'gu'), (m, a) => a + n);
  return s;
}
const PAREN_MIN = /[(\[]\s*(\d{1,3})\s*(?:min|minuto|minutos|minutes?|mins)\b\.?[^)\]]{0,12}[)\]]/i;
const TAIL_MIN = /[-–—:,]\s*(\d{1,3})\s*(?:min|minuto|minutes?|mins)\b\.?\s*$/i;
const minOf = (line) => { const m = line.match(PAREN_MIN) || (line.length < 110 && line.match(TAIL_MIN)); return m ? +m[1] : 0; };
const dropMin = (line) => line.replace(PAREN_MIN, ' ').replace(TAIL_MIN, ' ').replace(/\s+/g, ' ').trim();
const bareName = (line) => dropMin(line).replace(/^#{1,6}\s*/, '').replace(/^\*\*(.+?)\*\*:?$/, '$1').replace(/^(?:(?:pambungad|panimula)\s+at\s+)?(?:bahagi|part)\s+\d{1,2}\s*[:.–—-]\s*/i, '').replace(/^(?:[IVX]{1,4}|[A-Z]|\d{1,2})[.)]\s+/, '').replace(/^[•●▪◦*–-]\s+/, '').replace(/[\s:–—-]+$/, '').trim();

// Share out whole minutes so they add up to the limit, at least 1 each.
function spread(limit, weights) {
  const n = weights.length;
  if (!n) return [];
  if (limit <= n) return weights.map(() => 1);
  const sum = weights.reduce((a, b) => a + Math.max(b, 0.01), 0);
  const raw = weights.map((w) => Math.max(b01(w) / sum * limit, 1));
  const out = raw.map(Math.floor);
  let left = limit - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k++, left--) out[order[k % n][1]]++;
  while (left < 0) { const i = out.indexOf(Math.max(...out)); out[i]--; left++; }
  return out;
}
function b01(w) { return Math.max(w, 0.01); }

// ---------- Outline ----------
const NOISE = /^(?:\d{1,3}|pahina \d+.*|page \d+.*|©.*|copyright.*|(?:s-34\S*\s+)?(?:no|blg|num)\.?\s*\d+\s*[-–]\s*[a-z]{1,3}\b.*|s-34\b.*|(?:no|blg|num)\.?\s*(?:\d+|xx)\s.*\s(?:pahina|page)\s+\d{1,2}|(?:sasaklawin|tatalakayin|to be covered)\b.*\bminut\w*|\d+\s*\/\s*\d+)$/i;
const NOTE = /^(?:tandaan|paalaala|paalala|pansinin|tagubilin|note|para sa tagapagsalita|sa tagapagsalita|to the speaker|instructions?|balangkas|outline|pahayag pangmadla|public talk)\b/i;

function points(lines) {
  const out = [];
  let open = false;
  for (const l of lines) {
    if (!l) { open = false; continue; }
    const bullet = /^(?:[•●▪◦*–-]\s+|\(?\d{1,2}[.)]\s+|[a-z][.)]\s+|[\[(](?:huwag lumayo sa|manatili sa outline)\b)/i.test(l);
    const t = l.replace(/^[•●▪◦*–-]\s+/, '');
    const prev = out[out.length - 1];
    if (prev !== undefined && !bullet && (/^[\p{Ll}(]/u.test(t) || (open && (/(?:,|;|[-–]|\b(?:ang|ng|sa|mga|si|ni|at|na|kay|the|of|and|to))$/i.test(prev) || (prev.match(/[(\[]/g) || []).length > (prev.match(/[)\]]/g) || []).length)))) out[out.length - 1] = prev + (/\S-$/.test(prev) ? '' : ' ') + t;
    else out.push(t);
    open = true;
  }
  return out;
}
function makeSection(name, min, lines) {
  const pts = points(lines), all = name + '\n' + pts.join('\n'), reads = [];
  for (const p of pts) if (/\b(?:basahin|read)\b/i.test(p)) {
    const re = /\b(?:basahin|read)\b([^()\n]{0,160})/gi; let m;
    while ((m = re.exec(p))) for (const r of refsIn(' ' + m[1])) if (!reads.includes(r)) reads.push(r);
  }
  return { name: sentenceCase(name) || 'Bahagi', min, points: pts, refs: refsIn(all), reads, script: '' };
}

function parseOutline(text, limit) {
  let lines = clean(text).split('\n').map((l) => l.trim()).filter((l, i, a) => !NOISE.test(l) && !(/\sPahina \d{1,2}$/.test(l) && !a[i - 1]));
  let heads = [];
  lines.forEach((l, i) => { const m = minOf(l); if (m) heads.push({ i, min: m }); });

  // A first "(30 min.)" beside the theme is the length of the whole talk, not a section.
  let total = 0;
  if (heads.length > 2) {
    const rest = heads.slice(1).reduce((a, h) => a + h.min, 0);
    if (heads[0].min >= rest * 0.9 && heads[0].min >= 5) { total = heads[0].min; lines[heads[0].i] = dropMin(lines[heads[0].i]); heads.shift(); }
  }
  const first = lines.findIndex((l) => l);
  let how = 'minutes', cuts = [];

  if (heads.length >= 2 || (heads.length === 1 && lines.length > 3)) {
    let lastEnd = -1;
    for (const h of heads) {
      let from = h.i, name = bareName(lines[h.i]);
      // The heading may be wrapped over two or three lines, with the minutes on the last one.
      for (let k = 0; k < 2; k++) {
        const p = from - 1, prev = lines[p];
        if (p <= lastEnd || p <= first || !prev || minOf(prev)) break;
        if (name && !(isCaps(name) && isCaps(prev)) && !/^\p{Ll}/u.test(name)) break;
        from = p; name = (bareName(prev) + ' ' + name).trim();
      }
      cuts.push({ from, to: h.i, name, min: h.min });
      lastEnd = h.i;
    }
  } else {
    how = 'headings';
    const caps = [];
    lines.forEach((l, i) => {
      if (i === first) return;
      if (/^#{1,3}\s/.test(l) || (isCaps(l) && words(l) >= 1 && l.length < 120 && !NOTE.test(l))) {
        const last = caps[caps.length - 1];
        if (last && last.to === i - 1 && isCaps(l) && isCaps(last.name)) { last.to = i; last.name += ' ' + bareName(l); }
        else caps.push({ from: i, to: i, name: bareName(l), min: 0 });
      }
    });
    // Caps lines sitting right under the first line belong to the theme.
    while (caps.length && caps[0].from === first + 1 && isCaps(lines[first])) { lines[first] += ' ' + caps[0].name; for (let i = caps[0].from; i <= caps[0].to; i++) lines[i] = ''; caps.shift(); }
    if (caps.length >= 2) cuts = caps; else how = 'none';
  }

  const headEnd = cuts.length ? cuts[0].from : (how === 'none' ? first + 1 : lines.length);
  let title = '';
  const notes = [];
  for (let i = Math.max(first, 0); i < headEnd; i++) {
    const l = lines[i];
    if (!l) continue;
    if (title) {
      if (!notes.length && lines[i - 1] && ((isCaps(title) && isCaps(l)) || /^\p{Ll}/u.test(l) || (TOP.test(title) && !NOTE.test(l))) && title.length < 140) title += ' ' + l;
      else notes.push(l);
      continue;
    }
    const t = l.replace(/^(?:ang\s+)?(?:tema|theme|pamagat|title)\s*[:–-]\s*/i, '');
    if (t === l && NOTE.test(l)) { notes.push(l); continue; }
    title = t;
  }
  const no = title.match(TOP);
  if (no) title = no[2];
  title = sentenceCase(bareName(title)).replace(/^["“](.+)["”]$/, '$1');

  let sections = cuts.map((c, k) => makeSection(c.name, c.min, lines.slice(c.to + 1, k + 1 < cuts.length ? cuts[k + 1].from : lines.length)));
  // "Keep to the outline" is advice to the speaker, not a point.
  sections.forEach((s) => { s.points = s.points.filter((p) => !/^[\[(](?:huwag lumayo sa|manatili sa outline)\b/i.test(p) || !notes.push('', p)); });
  const lim = total || (how === 'minutes' ? sections.reduce((a, s) => a + s.min, 0) : 0) || limit || 30;
  if (how === 'headings') spread(limit || 30, sections.map((s) => 1 + s.points.length)).forEach((m, i) => { sections[i].min = m; });
  if (how === 'none') sections = [makeSection('Pahayag', limit || 30, lines.slice(first + 1))];
  const said = clean(text).match(/\bsasaklawin sa (\d{1,3}) minuto/i);
  return { title, notes: points(notes), sections, limit: lim, how, said: said ? +said[1] : 0 };
}

// One PDF can hold a whole set of outlines. Finds where each one starts. Returns [] when there is only one.
// The number may stand before the theme at the top of its first page (Blg. 16 Patuloy na ...), or in small print at the end (No. 16-TG).
const TOP = /^(?:no|blg|num)\.?\s*(\d{1,3})\s+(?!.*\s(?:pahina|page)\s+\d{1,2}$)((?:["“‘¿¡]|\p{Lu}|\d+ \p{L}).*)$/iu;
const MARK = /(?:^|\s)(?:no|blg|num)\.?\s*(\d{1,3})\s*[-–]\s*[a-z]{1,3}\b/i;
function outlineList(text, limit) {
  const lines = clean(text).split('\n').map((l) => l.trim()), mins = lines.map((l) => (l ? minOf(l) : 0)), firstMin = mins.findIndex((m) => m);
  const marks = []; lines.forEach((l, i) => { const m = l.length < 90 && !mins[i] && l.match(MARK); if (m) marks.push({ i, n: +m[1] }); });
  let parts = [];
  const tops = []; lines.forEach((l, i) => { const m = (!i || !lines[i - 1]) && l.length < 160 && !mins[i] && l.match(TOP); if (m && (!tops.length || tops[tops.length - 1].n !== +m[1])) tops.push({ i, n: +m[1] }); });
  if (tops.length > 1) parts = tops.map((m, k) => ({ n: m.n, a: m.i, b: k + 1 < tops.length ? tops[k + 1].i : lines.length }));
  else if (new Set(marks.map((m) => m.n)).size > 1) {
    const atTop = marks[0].i < firstMin;
    if (atTop) { const st = marks.filter((m, k) => !k || marks[k - 1].n !== m.n); parts = st.map((m, k) => ({ n: m.n, a: k ? m.i : 0, b: k + 1 < st.length ? st[k + 1].i : lines.length })); }
    else { let a = 0; marks.forEach((m, k) => { if (k + 1 < marks.length && marks[k + 1].n === m.n) return; let b = m.i + 1; while (b < lines.length && lines[b] && (NOISE.test(lines[b]) || /©|copyright|watch ?tower/i.test(lines[b]))) b++; parts.push({ n: m.n, a, b }); a = b; }); }
  } else {
    // No numbers: an outline ends when its minutes add up to the whole talk, and the next one starts at the next heading without minutes.
    const lim = limit || 30, all = mins.reduce((x, y) => x + y, 0);
    if (all < lim * 1.8) return [];
    let a = 0, sum = 0;
    for (let i = 0; i < lines.length; i++) {
      if (!mins[i]) continue;
      sum += mins[i];
      if (sum < lim) continue;
      let nx = i + 1; while (nx < lines.length && !mins[nx]) nx++;
      if (nx >= lines.length) break;
      let b = -1;
      const pageBreak = (k) => !lines[k - 1] && lines[k] && lines[k].length < 120 && !/[.;,)\]]$/.test(lines[k]);
      for (let k = nx - 1; k > i; k--) if (lines[k] && isCaps(lines[k]) && words(lines[k]) > 1 && !mins[k] && !(k === nx - 1 && !lines[k].includes(' '))) { b = k; while (b - 1 > i && lines[b - 1] && isCaps(lines[b - 1])) b--; }
      if (b < 0) for (let k = i + 2; k < nx; k++) if (pageBreak(k)) { b = k; }
      if (b < 0) return [];
      parts.push({ n: 0, a, b }); a = b; sum = 0; i = nx - 1;
    }
    parts.push({ n: 0, a, b: lines.length });
  }
  parts = parts.map((p) => { const t = lines.slice(p.a, p.b).join('\n'), o = parseOutline(t, limit); return { n: p.n, text: t, title: o.title, sections: o.sections.length, ok: o.how !== 'none' }; }).filter((p) => p.ok && p.title);
  return parts.length > 1 ? parts : [];
}
// A talk saved by version 1.4 can hold a whole booklet. Puts its text back together, so the right outline can be chosen.
const jammed = (t) => t.sections.length > 15 && t.sections.reduce((a, s) => a + s.min, 0) > (t.limit || 30) * 3;
function rescue(t) {
  const out = [], all = t.sections.flatMap((s) => s.points || []), next = all.findIndex((p) => TOP.test(p)), p2 = all.slice(0, next < 0 ? 0 : next).map((p) => p.match(/^(?:no|blg|num)\.?\s*\d{1,3}\s+.*(?=\s(?:Pahina|Page) \d{1,2}$)/i)).find(Boolean);
  out.push(p2 ? p2[0] : 'Blg. 1 Unang balangkas sa PDF', '', ...(t.notes || []));
  t.sections.forEach((s) => { out.push('', `${s.name} (${s.min} min.)`); (s.points || []).forEach((p) => { if (TOP.test(p)) out.push(''); out.push(p); }); });
  return { list: outlineList(out.join('\n'), t.limit), script: t.sections.map((s) => s.script).filter(Boolean).join('\n\n') };
}
// Puts the wrapped lines of a PDF script back into paragraphs.
function unwrap(text) {
  const lines = clean(text).split('\n').map((l) => l.trim()).filter((l) => !/^\d{1,3}(?:\s*\/\s*\d{1,3})?$/.test(l) && !/^(?:page|pahina)\s+\d+/i.test(l));
  const lens = lines.filter((l) => l.length > 25).map((l) => l.length).sort((a, b) => a - b), full = lens[Math.floor(lens.length * 0.8)] || 80;
  const out = [];
  let gap = true, lastLen = 0;
  for (const l of lines) {
    if (!l) { gap = true; continue; }
    const prev = out[out.length - 1], cue = /^(?:[\[(]|[•●▪◦*–-]\s|#|(?:tanong|sagot|basahin|pause|huminto)\b\s*[:\]])/i;
    const cont = prev !== undefined && !looksHead(prev) && !looksHead(l) && !cue.test(l) && !/^[\[(].*[\])]$/.test(prev) &&
      (/^\p{Ll}/u.test(l) || (!gap && lastLen >= full * 0.72 && !(lastLen < full * 0.85 && /[.?!”"]$/.test(prev))) || (gap && /[\p{L},;–-]$/u.test(prev) && lastLen >= full * 0.72));
    if (cont) out[out.length - 1] = /\p{L}-$/u.test(prev) && /^\p{Ll}/u.test(l) ? prev.slice(0, -1) + l : prev + ' ' + l; else out.push(l);
    lastLen = l.length; gap = false;
  }
  return out.join('\n\n');
}

// ---------- Script ----------
const INTRO = /^(?:pambungad|panimula|introduksiyon|introduksyon|introduction|intro)\b/;
const OUTRO = /^(?:konklusyon|konklusiyon|pagtatapos|conclusion|wakas)\b/;
function alike(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (INTRO.test(a) && INTRO.test(b)) return 0.95;
  if (OUTRO.test(a) && OUTRO.test(b)) return 0.95;
  const x = new Set(a.split(' ')), y = new Set(b.split(' '));
  let n = 0;
  x.forEach((w) => { if (y.has(w)) n++; });
  return 2 * n / (x.size + y.size);
}
const looksHead = (l) => !!l && (/^#{1,6}\s/.test(l) || minOf(l) > 0 || /^\*\*[^*]+\*\*:?$/.test(l) || (isCaps(l) && l.length < 120));
const trimBlank = (t) => t.replace(/^\s*\n/, '').replace(/\n{3,}/g, '\n\n').trim();

const GUIDE = /^(?:#{1,6}\s+)?\**(?:bago|paano) gamitin ang (?:script|iskrip)/i;
const HOWTO = /^#{1,6}\s+(?:paano gamitin|tagubilin|paalaala|paalala|(?:mga )?tala\b|notes?\b|how to use)/i;
// What stands before the first section, without the theme, the line about the script, and any "how to use this script" list.
function spokenLead(lines) {
  let skip = false;
  return lines.filter((l, i) => {
    if (GUIDE.test(l)) skip = true;
    if (GUIDE.test(l)) return false;
    if (/^#{1,6}\s/.test(l)) { skip = HOWTO.test(l); return !skip && !/^#\s/.test(l) && i > 0; }
    return !skip && !(l.length < 160 && /·|^(?:blg|no)\.?\s*\d+/i.test(l) && !/[.!?]$/.test(l));
  }).join('\n');
}
// Put a whole script into the sections of the outline. how: titles, headings or time.
function splitScript(text, sections) {
  const lines = clean(text).split('\n').map((l) => l.trim());
  const n = sections.length;
  if (!text.trim()) return { parts: sections.map(() => ''), how: 'empty' };
  if (n < 2) return { parts: [trimBlank(lines.join('\n'))], how: 'titles' };

  // Places of the section titles. A list of the sections at the top (a table of times) has the same titles, so the line
  // with the right minutes counts more, and the last set of titles is used when it fits the planned times better.
  const scoreOf = (i, x) => {
    const b = bareName(lines[i]); if (!b || words(b) > Math.max(16, words(x.name) + 6)) return 0;
    let v = alike(b, x.name);
    if (!looksHead(lines[i]) && /[.!]$/.test(lines[i])) v -= 0.3;
    if (looksHead(lines[i])) v += 0.05;
    if (v > 0.6 && minOf(lines[i]) && minOf(lines[i]) === x.min) v += 0.3;
    return v;
  };
  const S = sections.map((x) => lines.map((l, i) => scoreOf(i, x)));
  let at = Array(n).fill(-1), from = 0;
  sections.forEach((x, k) => { let best = -1, score = 0.6; for (let i = from; i < lines.length; i++) if (S[k][i] > score + 0.001) { score = S[k][i]; best = i; } if (best >= 0) { at[k] = best; from = best + 1; } });
  const late = Array(n).fill(-1); let to = lines.length - 1;
  for (let k = n - 1; k >= 0; k--) { let best = -1, score = 0.6; for (let i = to; i >= 0; i--) if (S[k][i] > score + 0.001) { score = S[k][i]; best = i; } if (best >= 0) { late[k] = best; to = best - 1; } }
  const mint = sections.reduce((a, x) => a + x.min, 0) || 1;
  const offset = (m) => { const w = m.map((p, k) => words(lines.slice(p + 1, k + 1 < n ? m[k + 1] : lines.length).join(' '))), t = w.reduce((a, x) => a + x, 0) || 1; return w.reduce((a, x, k) => a + Math.abs(x / t - sections[k].min / mint), 0); };
  if (late.every((x) => x >= 0) && (at.some((x) => x < 0) || offset(late) < offset(at) - 0.2)) at = late;
  const pack = (marks) => marks.map((m, k) => {
    const end = k + 1 < marks.length ? marks[k + 1] : lines.length;
    let body = lines.slice(m + 1, end).join('\n');
    if (k === 0 && m > 0) { const before = spokenLead(lines.slice(0, m)); if (words(before) > 25) body = before + '\n\n' + body; }
    return trimBlank(body);
  });
  if (at[0] < 0 && at.slice(1).every((x) => x >= 0)) {
    // No heading for the introduction: it is everything before the second section.
    const rest = pack(at.slice(1));
    let lead = lines.slice(0, at[1]);
    const f = lead.findIndex((l) => l);
    if (f >= 0 && looksHead(lead[f])) lead = lead.slice(f + 1);
    rest[0] = trimBlank(lines.slice(at[1] + 1, at[2] === undefined ? lines.length : at[2]).join('\n'));
    return { parts: [trimBlank(lead.join('\n'))].concat(rest), how: 'titles' };
  }
  if (at.every((x) => x >= 0)) return { parts: pack(at), how: 'titles' };

  const heads = lines.map((l, i) => (/^#{1,6}\s/.test(l) || (minOf(l) && !l.includes(' · ')) ? i : -1)).filter((i) => i >= 0);
  if (heads.length === n) return { parts: pack(heads), how: 'headings' };

  // Last resort: cut between paragraphs where the planned time says each section should end.
  const paras = lines.join('\n').split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const total = paras.reduce((a, p) => a + words(p), 0) || 1, mins = sections.reduce((a, s) => a + s.min, 0) || 1;
  const parts = sections.map(() => []);
  let k = 0, used = 0, goal = sections[0].min / mins * total;
  paras.forEach((p) => {
    const w = words(p);
    while (k < n - 1 && used + w / 2 > goal) { k++; goal += sections[k].min / mins * total; }
    parts[k].push(p); used += w;
  });
  return { parts: parts.map((p) => p.join('\n\n')), how: 'time' };
}

// Make sections straight from a script that has its own headings.
function sectionsFromScript(text, limit) {
  let skip = false;
  const lines = clean(text).split('\n').map((l) => l.trim()).filter((l) => { if (/^#{1,6}\s/.test(l) || (skip && minOf(l))) skip = HOWTO.test(l); if (GUIDE.test(l)) skip = true; return !skip; });
  let heads = lines.map((l, i) => (/^#{1,6}\s/.test(l) || (minOf(l) && !l.includes(' · ')) ? i : -1)).filter((i) => i >= 0);
  // "(33 minuto)" above the sections is the length of the whole talk.
  if (heads.length > 2 && minOf(lines[heads[0]]) && minOf(lines[heads[0]]) === heads.slice(1).reduce((a, i) => a + minOf(lines[i]), 0)) { lines[heads[0]] = ''; heads = heads.slice(1); }
  let title = '';
  if (heads.length && /^#\s/.test(lines[heads[0]]) && !minOf(lines[heads[0]]) && heads.slice(1).some((i) => /^##/.test(lines[i]) || minOf(lines[i]))) { title = bareName(lines[heads[0]]); lines[heads[0]] = ''; heads = heads.slice(1); }
  if (heads.length < 2) {
    const body = trimBlank(lines.filter((l, i) => !heads.includes(i)).join('\n'));
    const s = makeSection(heads.length ? bareName(lines[heads[0]]) : 'Script', (heads.length && minOf(lines[heads[0]])) || limit || 10, []);
    s.script = body; s.refs = refsIn(body);
    return { title, sections: [s], limit: limit || s.min };
  }
  const lead = trimBlank(spokenLead(lines.slice(0, heads[0])));
  const sections = heads.map((h, k) => {
    const body = trimBlank(lines.slice(h + 1, k + 1 < heads.length ? heads[k + 1] : lines.length).join('\n'));
    const s = makeSection(bareName(lines[h]), minOf(lines[h]), []);
    s.script = k === 0 && words(lead) > 25 ? lead + '\n\n' + body : body;
    s.refs = refsIn(s.script);
    return s;
  });
  if (!title && lead && words(lead) <= 25) title = bareName(lead.split('\n')[0]);
  if (sections.some((s) => !s.min)) spread(limit || 10, sections.map((s) => words(s.script) + 10)).forEach((m, i) => { sections[i].min = m; });
  return { title, sections, limit: sections.reduce((a, s) => a + s.min, 0) };
}

// ---------- Script text to screen blocks ----------
const PAUSE = /^[\[(*_\s]*(?:pause|paghinto|huminto|hinto|tumigil|sandaling paghinto)\b(?:\s*[:,–-]?\s*(\d{1,3})\s*(?:s|sec|segundo|seconds?)?)?[^\p{L}\d]*$/iu;
const READ = /^(?:[\[(]\s*(?:basahin|read)\b\s*:?|[*_]{0,2}(?:basahin|read)\s*:)\s*(.+?)[\])*_.\s]*$/i;
const ASK = /^[*_]{0,2}(?:tanong|side question|question|q)\s*\d{0,2}\s*[:.)][*_]{0,2}\s*(.+)$/i;
const ANSWER = /^[*_]{0,2}(?:sagot|answer|a)\s*:[*_]{0,2}\s*(.+)$/i;
function blocks(text) {
  const out = [];
  let i = -1;
  for (const raw of clean(text).split('\n')) {
    const l = raw.trim(); i++;
    if (!l || /^[-=_*]{3,}$/.test(l)) continue;
    let m;
    if ((m = l.match(PAUSE))) { out.push({ t: 'pause', secs: +m[1] || 3, i, raw: l }); continue; }
    if ((m = l.match(/^[*_]*\[\s*(?:basahin|read)\b[:\s]+([^\[\]]{3,100})\][*_.]*$/i)) && refsIn(' ' + m[1]).length) { out.push({ t: 'read', text: m[1].replace(/^(?:po\s+)?(?:natin\s+)?(?:ang\s+)?/i, '').trim(), i, raw: l }); continue; }
    if (/^[*_]*\[[^\[\]]+\][*_.]*$/.test(l) && !READ.test(l)) { const c = l.replace(/^[*_]*\[|\][*_.]*$/g, ''); out.push({ t: 'pause', secs: cueSecs(c), text: c, i, raw: l }); continue; }
    if (l.length < 110 && (m = l.match(READ)) && refsIn(' ' + m[1]).length) { out.push({ t: 'read', text: m[1].replace(/^(?:po\s+)?(?:natin\s+)?(?:ang\s+)?/i, '').trim(), i, raw: l }); continue; }
    if ((m = l.match(ASK))) { out.push({ t: 'ask', text: m[1], answer: '', i, raw: l, off: l.length - m[1].length }); continue; }
    if ((m = l.match(ANSWER)) && out.length && out[out.length - 1].t === 'ask') { Object.assign(out[out.length - 1], { answer: m[1], more: l, j: i }); continue; }
    if (/^#{1,6}\s/.test(l)) { out.push({ t: 'sub', text: bareName(l), i, raw: l }); continue; }
    if ((m = l.match(/^[•●▪◦*-]\s+(.+)$/))) { out.push({ t: 'li', text: m[1], i, raw: l, off: l.length - m[1].length }); continue; }
    out.push({ t: 'p', text: l, i, raw: l, off: 0 });
  }
  return out;
}
// Splits a paragraph into pieces: **highlight** or ==highlight==, *italic*, and [stage cues].
function marks(text) {
  return pieces(text).map((p) => (p.k === 'hi' ? { hi: p.s } : p.k === 'cue' ? { cue: p.s } : p.k === 'it' ? { it: p.s } : { tx: p.s }));
}
// The same pieces with the place (o) where each one's words start in the text. m is the mark used for a highlight.
function pieces(text) {
  let at = 0;
  return text.split(/(\*\*[^*]+\*\*|==[^=]+==|\*[^*\s][^*]*\*|\[[^\[\]]{2,120}\])/).filter(Boolean).map((p) => {
    const o = at; at += p.length;
    if (/^(\*\*|==)./.test(p) && p.length > 4) return { k: 'hi', s: p.slice(2, -2), o: o + 2, m: p.slice(0, 2) };
    if (/^\[.+\]$/.test(p)) return { k: 'cue', s: p.slice(1, -1), o: o + 1, raw: p };
    if (/^\*.+\*$/.test(p)) return { k: 'it', s: p.slice(1, -1), o: o + 1, raw: p };
    return { k: 'tx', s: p, o };
  });
}
// Writes runs of [words, mark or ''] back as text. Spaces at the ends stay outside the highlight.
function writeRuns(runs) {
  const out = [];
  runs.forEach(([x, m]) => { if (!x) return; const l = out[out.length - 1]; if (l && l[1] === m) l[0] += x; else out.push([x, m]); });
  return out.map(([x, m]) => {
    if (!m || !x.trim()) return x;
    if (x.includes('=')) m = '**'; if (m === '**' && x.includes('*')) return x;
    const [, a, w, z] = x.match(/^(\s*)([\s\S]*?)(\s*)$/); return a + m + w + m + z;
  }).join('');
}
const wordCh = (c) => !!c && /[\p{L}\p{M}\d'’-]/u.test(c);
// Highlights (on) or clears (off) parts of a paragraph. spans are [from, to] places in the text; they grow to whole words.
function highlight(text, spans, on) {
  const runs = [];
  for (const p of pieces(text)) {
    if (p.k === 'cue') { runs.push([p.raw, '']); continue; }
    const hit = new Array(p.s.length).fill(false); let any = false;
    spans.forEach(([a, b]) => {
      a = Math.max(0, a - p.o); b = Math.min(p.s.length, b - p.o); if (a >= b) return;
      while (a < b && /\s/.test(p.s[a])) a++; while (b > a && /\s/.test(p.s[b - 1])) b--; if (a >= b) { hit.fill(true, Math.max(0, a - 1), b + 1); return; }
      while (a > 0 && wordCh(p.s[a]) && wordCh(p.s[a - 1])) a--; while (b < p.s.length && wordCh(p.s[b - 1]) && wordCh(p.s[b])) b++;
      hit.fill(true, a, b); any = true;
    });
    if (p.k === 'it' && !(on && any)) { runs.push([p.raw, '']); continue; }
    for (let i = 0; i < p.s.length;) { let j = i; while (j < p.s.length && hit[j] === hit[i]) j++; runs.push([p.s.slice(i, j), hit[i] ? (on ? p.m || '==' : '') : p.m || '']); i = j; }
  }
  // Two highlights with only a space between them become one when the space was in the selection.
  if (on) for (let i = 1; i < runs.length - 1; i++) if (!runs[i][1] && /^\s+$/.test(runs[i][0]) && runs[i - 1][1] && runs[i - 1][1] === runs[i + 1][1]) runs[i][1] = runs[i - 1][1];
  return writeRuns(runs);
}
const unmark = (text) => pieces(text).map((p) => (p.k === 'hi' ? p.s : p.raw || p.s)).join('');
// Puts the highlights of the old wording onto the new wording, word by word.
function remark(old, now) {
  const split = (x) => x.match(/[\p{L}\p{M}\d'’-]+|\s+|[^\p{L}\p{M}\d'’\s-]/gu) || [], A = [], B = split(now);
  if (!/\*\*|==/.test(old)) return now;
  pieces(old).forEach((p) => split(p.k === 'hi' ? p.s : p.raw || p.s).forEach((w) => A.push([w, p.k === 'hi' ? p.m : ''])));
  if (!A.some((x) => x[1]) || A.length * B.length > 4e6) return now;
  const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i][0] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const f = new Array(m).fill(null);
  for (let i = 0, j = 0; i < n && j < m;) { if (A[i][0] === B[j]) { f[j] = A[i][1]; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  for (let j = 0; j < m; j++) if (f[j] === null) { const a = j ? f[j - 1] : ''; let k = j; while (k < m && f[k] === null) k++; f[j] = a && k < m && f[k] === a ? a : ''; }
  return writeRuns(B.map((w, j) => [w, f[j]]));
}
// Changes paragraph b (from blocks) of a section's script. text '' takes it out; each new line becomes a paragraph of its own.
const lead = (b) => (b.t === 'li' ? b.raw.slice(0, b.off) : b.t === 'sub' ? b.raw.match(/^#{1,6}\s+/)[0] : '');
function editText(b) { const x = b.raw.slice(lead(b).length); return unmark(x) + (b.more ? '\n' + unmark(b.more) : ''); }
function swapLines(script, b, lines) {
  const all = clean(script).split('\n'); if ((all[b.i] || '').trim() !== b.raw) return null;
  const to = b.more ? b.j : b.i; if (!lines.length && to + 1 < all.length && !all[to + 1].trim()) all.splice(to + 1, 1);
  all.splice(b.i, to - b.i + 1, ...lines); return all.join('\n');
}
function editBlock(script, b, text) {
  if (text.trim() === editText(b).trim()) return script;
  const l = clean(text).split('\n').map((x) => x.trim()).filter(Boolean), pre = lead(b), old = b.raw.slice(pre.length);
  if (b.t === 'ask') return swapLines(script, b, l.map((x, i) => remark(i ? b.more || '' : old, x)));
  // Highlights are found again over the whole paragraph, so splitting it in two keeps them.
  const re = remark(old, l.join(' \u0001 ')).replace(/(\*\*|==)([^*=]*\u0001[^*=]*)\1/g, (m, k, x) => x.split('\u0001').map((y) => (y.trim() ? k + y.trim() + k : '')).join(' \u0001 ')).split('\u0001').map((x) => x.trim()).filter(Boolean), out = [];
  re.forEach((x, i) => { if (i && b.t !== 'li') out.push(''); out.push((b.t === 'li' || !i ? pre : '') + x); });
  return swapLines(script, b, out);
}
function markBlock(script, b, spans, on) { return b.off === undefined ? null : swapLines(script, b, [b.raw.slice(0, b.off) + highlight(b.text, spans, on)].concat(b.more ? clean(script).split('\n').slice(b.i + 1, b.j + 1) : [])); }
// Waiting for people to open their Bibles takes longer than a short pause.
function cueSecs(c) {
  let m;
  if (/^(?:oras\b|\d{1,2}:\d{2}\s*[–—-])/i.test(c)) return 0;
  if (/video|play/i.test(c) && (m = c.match(/\b(\d{1,2}):(\d{2})\b/))) return +m[1] * 60 + +m[2];
  if ((m = c.match(/(\d{1,2})?\s*([¼½¾])?\s*(?:na\s+)?minut/i)) && (m[1] || m[2])) return Math.round(((+m[1] || 0) + ({ '¼': 0.25, '½': 0.5, '¾': 0.75 }[m[2]] || 0)) * 60);
  return /buksan|buklat|makabuklat|bibliya|teksto/i.test(c) ? 15 : 3;
}
// An outline whose points hold as many words as a whole script is a script.
const ptWords = (x) => (x.points || []).reduce((a, p) => a + words(p), 0);
const isProse = (sections) => { const w = sections.reduce((a, x) => a + ptWords(x), 0), m = sections.reduce((a, x) => a + x.min, 0) || 1; return w >= 150 && w / m >= 35; };
// True when the talk's text is under Outline and a good part of it is missing from the script.
const textInOutline = (sections) => isProse(sections) && sections.some((x) => ptWords(x) >= 60 && words(x.script) < ptWords(x) * 0.6);
// Copies the outline's text into the scripts. Highlights that were already in the script are kept.
function outlineToScript(sections) {
  const had = new Map(); sections.forEach((x) => blocks(x.script || '').forEach((b) => { if (/\*\*|==/.test(b.raw)) had.set(unmark(b.text || b.raw), b.raw); }));
  return sections.map((x) => (x.points && x.points.length ? x.points.map((p) => had.get(unmark(p)) || p).join('\n\n') : x.script));
}
// Words that are spoken, and seconds taken by the cues inside a paragraph.
function spoken(text) { let w = 0, x = 0; for (const m of marks(text)) { if (m.cue) x += cueSecs(m.cue); else w += words(m.hi || m.it || m.tx); } return { w, x }; }
// Seconds a section should take at a given pace.
function estimate(text, wpm, readSecs) {
  let w = 0, extra = 0;
  for (const b of blocks(text)) {
    if (b.t === 'pause') extra += b.secs;
    else if (b.t === 'read') extra += readSecs || 30;
    else if (b.t === 'ask') { w += words(b.text); extra += 40; }
    else if (b.t !== 'sub') { const s = spoken(b.text); w += s.w; extra += s.x; }
  }
  return { words: w, extra, secs: Math.round(w / (wpm || 110) * 60 + extra) };
}

// ---------- Parts that Claude leaves in the inbox folder ----------
const KINDS = [['public', /public|pahayag pangmadla|pangmadla/i], ['kayamanan', /kayamanan|treasures/i], ['ministeryo', /ministeryo|ministry/i], ['pamumuhay', /pamumuhay|living|pag-aaral ng kongregasyon|bible study|recap/i]];
function kindOf(t) { const k = KINDS.find((x) => x[1].test(t || '')); return k ? k[0] : 'other'; }
function parseInbox(text, name) {
  const chunks = clean(text).split(/^\s*={3,}.*$/m).map((c) => c.trim()).filter(Boolean);
  return chunks.map((c) => {
    const lines = c.split('\n'), head = {};
    while (lines.length) {
      const m = lines[0].match(/^\s*\**(title|pamagat|kind|uri|date|petsa|minutes|minuto|place|lugar)\**\s*:\**\s*(.*)$/i);
      if (m) { head[{ pamagat: 'title', uri: 'kind', petsa: 'date', minuto: 'minutes', lugar: 'place' }[m[1].toLowerCase()] || m[1].toLowerCase()] = m[2].trim(); lines.shift(); } else if (!lines[0].trim()) lines.shift(); else break;
    }
    const limit = parseInt(head.minutes, 10) || 0;
    const s = sectionsFromScript(lines.join('\n'), limit || 10);
    return { title: head.title || s.title || name || 'Bahagi', kind: kindOf(head.kind || head.title || name), date: /^\d{4}-\d\d-\d\d$/.test(head.date || '') ? head.date : '', place: head.place || '', limit: limit || s.limit, sections: s.sections };
  }).filter((t) => t.sections.some((s) => s.script));
}

// ---------- The weekly prep files made every Monday for the Ministry Tracker ----------
const CLOCK = /\s*[(\[]\s*\d{1,2}:\d\d\s*[–-]\s*\d{1,2}:\d\d\s*[)\]]\s*/g;
const APPROX = /\s*\((?:mga\s+)?\d[^)]*(?:segundo|minuto|min\.?|sec)[^)]*\)\s*$/i;
function tidyMd(md) {
  return clean(md).split('\n').map((l) => {
    let t = l.replace(/\[([^\[\]]+)\]\((?:[^()\s]|\([^()]*\))+\)/g, '$1').trim();
    if (/^\|[\s:|-]+\|$/.test(t)) return '';
    if (/^\|.*\|$/.test(t)) t = t.slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean).join(' – ');
    t = t.replace(/^>\s?/, '').replace(/^\*(\[[^\[\]]+\])\*$/, '$1');
    if (/^[-•]\s/.test(t) && /\?["”*]*(?:\s*\([^)]*\))*\s*$/.test(t)) t = 'Tanong: ' + t.replace(/^[-•]\s+/, '');
    return t;
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function prepItem(it, kind) {
  const all = (it.title || '') + ' ' + (it.sub || ''), m = all.match(/\(?\b(\d{1,2})\s*min\b/i), parts = Array.isArray(it.parts) ? it.parts.filter((p) => p && p.sec > 0) : [];
  const secs = parts.reduce((a, p) => a + p.sec, 0);
  const limit = secs ? Math.max(1, Math.round(secs / 60)) : m ? +m[1] : /recap/i.test(all) ? 3 : 5;
  const title = String(it.title || 'Bahagi').replace(/^\d{1,2}\.\s+/, '').replace(/\s*\(\d+\s*min\.?\)\s*$/i, '').trim();
  const lines = tidyMd(it.md || '').split('\n'), heads = lines.map((l, i) => (/^#{1,6}\s/.test(l) ? i : -1)).filter((i) => i >= 0);
  const name = (i) => lines[i].replace(/^#{1,6}\s*/, '').replace(CLOCK, ' ').replace(APPROX, '').trim();
  let end = lines.length, notes = [];
  const ref = heads.find((i) => /^(?:mga\s+)?reperensiya/i.test(name(i)));
  if (ref !== undefined) { notes = lines.slice(ref + 1).filter(Boolean).map((l) => l.replace(/^(?:[-•]|Tanong:)\s*/, '').replace(/\*/g, '')); end = ref; }
  const hs = heads.filter((i) => i < end), body = (a, b) => trimBlank(lines.slice(a, b).join('\n'));
  let sections;
  if (parts.length > 1 && hs.length === parts.length) {
    const lead = body(0, hs[0]); if (lead) notes.unshift(lead.replace(/\*/g, ''));
    sections = hs.map((h, k) => ({ name: name(h), min: parts[k].sec / 60, script: body(h + 1, k + 1 < hs.length ? hs[k + 1] : end) }));
  } else sections = [{ name: title, min: limit, script: lines.slice(0, end).map((l) => (/^#/.test(l) ? l.replace(CLOCK, ' ') : l)).join('\n').trim() }];
  sections.forEach((s) => { s.points = []; s.refs = refsIn(s.script).slice(0, 12); s.reads = []; });
  return { title, limit, sections, notes, kind: kind === 'talks' ? 'other' : kindOf((it.sub || '') + ' ' + title) };
}
function prepList(files) {
  const out = [];
  files.forEach((f) => { if (f && f.kind !== 'bantayan' && Array.isArray(f.items)) out.push({ kind: f.kind, week: f.week, label: f.label || f.week, items: f.items.filter((i) => i && i.md && i.id !== 'sched' && !/walang ihahanda/i.test(i.md.slice(0, 120))).map((i) => ({ id: f.kind + '-' + f.week + '-' + i.id, tag: (i.tags || []).join(', '), talk: prepItem(i, f.kind) })) }); });
  return out;
}

// The simple markdown of the weekly prep files to safe HTML: everything is escaped first, and only https links are kept.
const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function inline(t) {
  const keep = [];
  t = esc(t).replace(/\[([^\[\]]+)\]\((https:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g, (m, a, u) => { keep.push([a, u]); return '\u0001' + (keep.length - 1) + '\u0002'; });
  const style = (x) => x.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*(\[[^\[\]]+\])\*/g, '$1').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/\[([^\[\]]{2,160})\]/g, '<span class="cue">$1</span>');
  return style(t).replace(/\u0001(\d+)\u0002/g, (m, i) => `<a href="${keep[i][1]}" target="_blank" rel="noopener">${style(keep[i][0])}</a>`);
}
function mdHtml(md) {
  const lines = clean(md).split('\n'), out = [], raw = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  let para = [], list = null, rows = null, ans = false;
  const endPara = () => { if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; };
  const endList = () => { if (list) out.push(`<${list.tag}>` + list.items.map((x) => '<li>' + inline(x.t) + (x.sub.length ? '<ul>' + x.sub.map((y) => '<li>' + inline(y) + '</li>').join('') + '</ul>' : '') + '</li>').join('') + `</${list.tag}>`); list = null; };
  const endRows = () => { if (rows) { const h = rows.head ? rows.r.shift() : null; out.push('<div class="tb"><table>' + (h ? '<thead><tr>' + h.map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead>' : '') + '<tbody>' + rows.r.map((r) => '<tr>' + r.map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'); } rows = null; };
  const end = () => { endPara(); endList(); endRows(); };
  const endAns = () => { if (ans) { end(); out.push('</div>'); ans = false; } };
  lines.forEach((l0, i) => {
    const l = l0.trim(); let m;
    if (!l) { end(); return; }
    if (/^\|.*\|$/.test(l)) {
      endPara(); endList();
      if (/^\|[\s:|-]+\|$/.test(l)) { if (rows) rows.head = true; return; }
      rows = rows || { r: [], head: false }; rows.r.push(l.slice(1, -1).split('|').map((c) => c.trim())); return;
    }
    endRows();
    if ((m = l.match(/^(#{1,6})\s+(.+)$/))) { end(); endAns(); out.push(`<h3 class="${m[1].length > 3 ? 'h4' : ''}">${inline(m[2])}</h3>`); return; }
    if ((m = l.match(/^\*\*([^*]{2,40}):\*\*$/))) { end(); endAns(); if (/^(answer|sagot)$/i.test(m[1])) { out.push('<div class="ans">'); ans = true; } out.push('<h3 class="h4">' + esc(m[1]) + '</h3>'); return; }
    if ((m = l.match(/^(?:[-•]|(\d{1,2})\.)\s+(.+)$/))) {
      endPara(); const tag = m[1] ? 'ol' : 'ul', deep = /^\s{2,}|^\t/.test(raw[i] || '');
      if (list && deep) { list.items[list.items.length - 1].sub.push(m[2]); return; }
      if (!list || list.tag !== tag) { endList(); list = { tag, items: [] }; }
      list.items.push({ t: m[2], sub: [] }); return;
    }
    if (/^&?>\s?/.test(l)) { end(); out.push('<blockquote>' + inline(l.replace(/^>\s?/, '')) + '</blockquote>'); return; }
    if (/^[-_*]{3,}$/.test(l)) { end(); return; }
    endList(); para.push(l);
  });
  end(); endAns();
  return out.join('');
}

const outlineNo = (t) => { const m = (clean(t).split('\n').map((l) => l.trim()).find(Boolean) || '').match(TOP); return m ? +m[1] : 0; };
const api = { isProse, textInOutline, outlineToScript, pieces, highlight, remark, unmark, editText, editBlock, markBlock, refFinder, outlineNo, outlineList, jammed, rescue, unwrap, alike, headCase, mdHtml, prepList, prepItem, refsIn, parseOutline, splitScript, sectionsFromScript, blocks, marks, estimate, parseInbox, kindOf, words, spread, sentenceCase };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Parse = api;
})(this);
