/**
 * Talk and Meeting Companion: the private side.
 * The app itself is on GitHub Pages. It sends every request here with the app code (Script property APP_CODE).
 * Without the right code nothing is read, saved or shown.
 *
 * Run setup() once. It makes the data sheet, the Drive folders and the app code.
 * The app code is also in the App code tab of the data sheet. Run newCode() to replace it (every device must then be connected again).
 */
var SHEET_NAME = 'Talk Companion Data';
var ROOT_FOLDER = 'Talk Companion';
var TALK_HEAD = ['id', 'title', 'kind', 'date', 'updated', 'deleted', 'data'];
var RUN_HEAD = ['id', 'talkId', 'at', 'kind', 'total', 'deleted', 'data'];
var CHUNK = 45000;           // a cell holds at most 50,000 characters
var MAX_PDF = 20 * 1024 * 1024;

function props_() { return PropertiesService.getScriptProperties(); }

function setup() {
  var p = props_();
  if (!p.getProperty('SS_ID')) {
    var ss = SpreadsheetApp.create(SHEET_NAME);
    var t = ss.getSheets()[0].setName('Talks');
    t.getRange(1, 1, 1, TALK_HEAD.length).setValues([TALK_HEAD]).setFontWeight('bold');
    t.setFrozenRows(1);
    var r = ss.insertSheet('Rehearsals');
    r.getRange(1, 1, 1, RUN_HEAD.length).setValues([RUN_HEAD]).setFontWeight('bold');
    r.setFrozenRows(1);
    ss.getSheets().forEach(function (s) { s.getRange('A:Z').setNumberFormat('@'); });
    p.setProperty('SS_ID', ss.getId());
  }
  folder_('OUTLINES_ID', 'Outlines');
  folder_('INBOX_ID', 'Inbox');
  folder_('DONE_ID', 'Inbox done');
  if (!p.getProperty('APP_CODE')) p.setProperty('APP_CODE', makeCode_());
  showCode();
}

// Writes the app code in its own tab of the data sheet, easy to copy on a phone.
function showCode() {
  var ss = SpreadsheetApp.openById(props_().getProperty('SS_ID')), sh = ss.getSheetByName('App code') || ss.insertSheet('App code');
  sh.getRange('A1:A3').setNumberFormat('@').setValues([['Your app code. Enter it once on each device. Do not share it.'], [props_().getProperty('APP_CODE')], ['Lost a phone? Run newCode in the Talk Companion script.']]);
  sh.getRange('A2').setFontSize(18).setFontWeight('bold'); sh.setColumnWidth(1, 420);
  console.log('The app code is in the App code tab of ' + ss.getName() + ': ' + ss.getUrl());
}
function newCode() { props_().setProperty('APP_CODE', makeCode_()); showCode(); }

// 20 characters from 31, about 99 bits, with no look-alike letters.
function makeCode_() {
  var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', out = '';
  while (out.length < 20) {
    var hex = Utilities.getUuid().replace(/-/g, '');
    [0, 2, 4, 6, 8, 10, 20, 22, 24, 26].forEach(function (i) {
      var n = parseInt(hex.substr(i, 2), 16);
      if (n < 248 && out.length < 20) out += abc.charAt(n % 31);
    });
  }
  return out.replace(/(.{4})(?=.)/g, '$1-');
}
function plain_(code) { return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

function folder_(prop, name) {
  var p = props_(), id = p.getProperty(prop);
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  var rootId = p.getProperty('ROOT_ID'), root = null;
  if (rootId) { try { root = DriveApp.getFolderById(rootId); if (root.isTrashed()) root = null; } catch (e) { } }
  if (!root) { root = DriveApp.createFolder(ROOT_FOLDER); p.setProperty('ROOT_ID', root.getId()); }
  var made = root.createFolder(name);
  p.setProperty(prop, made.getId());
  return made;
}

// ---------- Web requests ----------
function doGet() {
  return HtmlService.createHtmlOutput('<p style="font:17px system-ui;padding:24px">Talk Companion is running. Open the app from its home screen icon.</p>').setTitle('Talk Companion');
}

function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents), code = plain_(props_().getProperty('APP_CODE'));
    if (!code || plain_(req.code) !== code) out = { ok: false, error: 'code' };
    else {
      var run = { sync: sync_, readPdf: readPdf_, readDoc: readDoc_, listDocs: listDocs_, prep: prep_ }[req.action];
      out = run ? run(req) : { ok: false, error: 'Unknown request' };
      if (out.ok === undefined) out.ok = true;
    }
  } catch (err) {
    console.error(err && err.stack || err);
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Saving ----------
// ops: [{ op: 'talk', item }, { op: 'run', item }, { op: 'inboxDone', id }]. The newest "updated" wins.
function sync_(req) {
  var ops = req.ops || [], p = props_();
  if (ops.length) {
    var lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      var ss = SpreadsheetApp.openById(p.getProperty('SS_ID'));
      saveRows_(ss.getSheetByName('Talks'), ops.filter(function (o) { return o.op === 'talk'; }).map(function (o) { return o.item; }),
        function (t) { return [t.id, text_(t.title), t.kind || '', t.date || '', String(t.updated || 0), t.deleted ? 'yes' : '']; });
      saveRows_(ss.getSheetByName('Rehearsals'), ops.filter(function (o) { return o.op === 'run'; }).map(function (o) { return o.item; }),
        function (r) { return [r.id, r.talkId || '', String(r.at || ''), r.kind || '', String(r.total || 0), r.deleted ? 'yes' : '']; });
      SpreadsheetApp.flush();
      p.setProperty('REV', String(Date.now()));
    } finally { lock.releaseLock(); }
    ops.filter(function (o) { return o.op === 'inboxDone'; }).forEach(function (o) { inboxDone_(o.id); });
  }
  var rev = p.getProperty('REV') || '0', out = { rev: rev, inbox: inbox_(req.force) };
  if (req.rev === rev) { out.same = true; return out; }
  var book = SpreadsheetApp.openById(p.getProperty('SS_ID'));
  out.talks = readRows_(book.getSheetByName('Talks'));
  out.runs = readRows_(book.getSheetByName('Rehearsals'));
  return out;
}

// A leading ' keeps text such as "=5" or "-2" from turning into a formula.
function text_(s) { s = String(s || ''); return /^[=+\-@']/.test(s) ? "'" + s : s; }

function saveRows_(sh, items, head) {
  if (!items.length) return;
  var last = sh.getLastRow(), at = {}, stamp = {};
  if (last > 1) sh.getRange(2, 1, last - 1, 5).getDisplayValues().forEach(function (r, i) { at[r[0]] = i + 2; stamp[r[0]] = Number(r[4]) || 0; });
  var talks = sh.getName() === 'Talks', newest = {};
  items.forEach(function (x) { if (x && /^[\w-]{3,80}$/.test(x.id)) newest[x.id] = x; });
  Object.keys(newest).forEach(function (id) {
    var x = newest[id], row = at[id];
    if (row && talks && stamp[id] > Number(x.updated || 0)) return;
    var json = JSON.stringify(x), cells = head(x);
    for (var i = 0; i < json.length; i += CHUNK) cells.push('~' + json.substr(i, CHUNK));
    if (!row) row = sh.getLastRow() + 1;
    if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
    if (cells.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), cells.length - sh.getMaxColumns());
    var wide = Math.max(sh.getLastColumn(), cells.length);
    while (cells.length < wide) cells.push('');
    sh.getRange(row, 1, 1, wide).setNumberFormat('@').setValues([cells]);
    at[id] = row;
  });
}

function readRows_(sh) {
  var last = sh.getLastRow(), wide = sh.getLastColumn();
  if (last < 2) return [];
  var out = [];
  sh.getRange(2, 1, last - 1, wide).getValues().forEach(function (r) {
    if (!r[0] || String(r[5]) === 'yes') return;
    var json = '';
    for (var c = 6; c < wide && r[c] !== ''; c++) json += String(r[c]).slice(1);
    try { out.push(JSON.parse(json)); } catch (e) { console.warn('Skipped a row that could not be read: ' + r[0]); }
  });
  return out;
}

// ---------- PDF outline ----------
function readPdf_(req) {
  if (!req.b64 || req.b64.length > MAX_PDF * 1.4) throw new Error('That file is too big. Use one under 20 MB.');
  var name = String(req.name || 'Outline.pdf').slice(0, 120);
  var blob = Utilities.newBlob(Utilities.base64Decode(req.b64), 'application/pdf', name);
  if (blob.getBytes().slice(0, 4).map(function (b) { return String.fromCharCode(b); }).join('') !== '%PDF') throw new Error('That file is not a PDF.');
  var file = folder_('OUTLINES_ID', 'Outlines').createFile(blob);
  return { text: ocr_(blob), pdfId: file.getId(), pdfName: name };
}

// Drive turns the PDF into a temporary Google Doc (reading scans too). The Doc goes to the trash right away.
function ocr_(blob) {
  var meta = { name: 'Talk Companion temporary', mimeType: 'application/vnd.google-apps.document' }, doc;
  try { doc = Drive.Files.create(meta, blob, { ocrLanguage: 'tl', fields: 'id' }); }
  catch (e) { doc = Drive.Files.create(meta, blob, { fields: 'id' }); }
  try { return docText_(doc.id, false); }
  finally { try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { } }
}

// ---------- Google Docs ----------
function listDocs_(req) {
  var q = "mimeType='application/vnd.google-apps.document' and trashed=false";
  var find = String(req.q || '').replace(/[\\']/g, ' ').trim();
  if (find) q += " and name contains '" + find + "'";
  var r = Drive.Files.list({ q: q, orderBy: 'modifiedTime desc', pageSize: 25, fields: 'files(id,name,modifiedTime)' });
  return { docs: (r.files || []).map(function (f) { return { id: f.id, name: f.name, at: f.modifiedTime }; }) };
}
function readDoc_(req) {
  var m = String(req.id || '').match(/[-\w]{25,}/);
  if (!m) throw new Error('That does not look like a Google Docs link.');
  try { return { text: docText_(m[0], true), name: DriveApp.getFileById(m[0]).getName() }; }
  catch (e) { throw new Error('That Google Doc could not be opened. Share it with the Google account this app uses, then try again.'); }
}

// Text of a Doc. With marks on, headings start with # and bold words are wrapped in ** **.
function docText_(id, marked) {
  var body = DocumentApp.openById(id).getBody(), out = [];
  walk_(body, out, marked);
  return out.join('\n').replace(/\n{4,}/g, '\n\n\n');
}
function walk_(el, out, marked) {
  var T = DocumentApp.ElementType, H = DocumentApp.ParagraphHeading;
  for (var i = 0; i < el.getNumChildren(); i++) {
    var c = el.getChild(i), type = c.getType();
    if (type === T.PARAGRAPH || type === T.LIST_ITEM) {
      var p = type === T.PARAGRAPH ? c.asParagraph() : c.asListItem(), text = p.getText().replace(/[\r\u000b]/g, '\n');
      if (marked && text.trim()) {
        var h = p.getHeading();
        if (h !== H.NORMAL && h !== H.SUBTITLE) text = (h === H.TITLE ? '# ' : '## ') + text.trim();
        else text = (type === T.LIST_ITEM ? '- ' : '') + bold_(p, text);
      }
      out.push(text);
    } else if (type === T.TABLE) {
      for (var r = 0; r < c.asTable().getNumRows(); r++) for (var k = 0; k < c.asTable().getRow(r).getNumCells(); k++) walk_(c.asTable().getCell(r, k), out, marked);
    }
  }
}
function bold_(p, plain) {
  var t = p.editAsText(), at = t.getTextAttributeIndices(), out = '';
  if (plain.indexOf('**') >= 0 || !at.length) return plain;
  for (var i = 0; i < at.length; i++) {
    var end = i + 1 < at.length ? at[i + 1] : plain.length, s = plain.slice(at[i], end);
    var m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    out += t.isBold(at[i]) && m[2] && m[2].indexOf('\n') < 0 ? m[1] + '**' + m[2] + '**' + m[3] : s;
  }
  return out.replace(/\*\*(\s*)\*\*/g, '$1');
}

// ---------- Inbox: scripts Claude leaves in Drive ----------
function inbox_(force) {
  var cache = CacheService.getScriptCache();
  if (!force && cache.get('INBOX_EMPTY')) return [];
  var out = [], files = folder_('INBOX_ID', 'Inbox').getFiles();
  while (files.hasNext() && out.length < 12) {
    var f = files.next(), type = f.getMimeType(), text = '';
    try {
      if (type === 'application/vnd.google-apps.document') text = docText_(f.getId(), true);
      else if (/^text\//.test(type)) text = f.getBlob().getDataAsString('UTF-8');
    } catch (e) { console.warn('Inbox file not read: ' + f.getName()); }
    if (text) out.push({ id: f.getId(), name: f.getName().replace(/\.\w{2,4}$/, ''), text: text });
  }
  if (!out.length) cache.put('INBOX_EMPTY', '1', 300);
  return out;
}
function inboxDone_(id) {
  try {
    var f = DriveApp.getFileById(id), inbox = props_().getProperty('INBOX_ID'), par = f.getParents();
    while (par.hasNext()) if (par.next().getId() === inbox) { f.moveTo(folder_('DONE_ID', 'Inbox done')); return; }
  } catch (e) { console.warn('Inbox file not moved: ' + id); }
}

// ---------- Weekly prep: the files the Monday tasks save for the Ministry Tracker (read only) ----------
// The app sends the ids it already keeps (have). It gets the list of the last five weeks, and only the files it is missing.
function prep_(req) {
  var name = 'Ministry Tracker \u2013 Weekly prep', p = props_(), id = p.getProperty('PREP_ID');
  if (!id) {
    var fs = DriveApp.getFoldersByName(name);
    if (!fs.hasNext()) return { list: [], files: [] };
    id = fs.next().getId(); p.setProperty('PREP_ID', id);
  }
  var old = !req || !req.have, have = {}, seen = {}, list = [], out = [];   // versions before 1.3 send no list
  if (!old) req.have.forEach(function (x) { have[x] = 1; });
  var from = Utilities.formatDate(new Date(Date.now() - (old ? 6 : 34) * 864e5), 'Asia/Manila', 'yyyy-MM-dd');
  var r = Drive.Files.list({ q: "'" + id + "' in parents and trashed=false and mimeType='application/json'", orderBy: 'createdTime desc', pageSize: 60, fields: 'files(id,name)' });
  (r.files || []).forEach(function (f) {
    var m = f.name.match(/^(midweek|talks|bantayan)-(\d{4}-\d\d-\d\d)\.json$/);
    if (!m || m[2] < from || seen[f.name] || (old && m[1] === 'bantayan')) return;
    try {
      if (!have[f.id]) {
        var data = JSON.parse(DriveApp.getFileById(f.id).getBlob().getDataAsString('UTF-8'));
        out.push(old ? data : { id: f.id, data: data });
      }
      seen[f.name] = 1; list.push({ id: f.id, kind: m[1], week: m[2] });
    } catch (e) { console.warn('Prep file not read: ' + f.name); }
  });
  return { list: list, files: out };
}

// ---------- Run in the editor after changes ----------
// Shows what Drive reads from an outline laid out like a real one, and which weekly prep files are found.
function testReading() {
  var html = '<h2 style="text-align:center">MAGTIWALA KAY JEHOVA SA PANAHON NG PAGSUBOK</h2><p><i>Tandaan sa tagapagsalita: Halimbawang balangkas ito.</i></p>' +
    '<p><b>MAY MGA PAGSUBOK ANG LAHAT (3 min.)</b></p><p style="margin-left:20px">Lahat ay napapaharap sa problema</p><p style="margin-left:20px">Halimbawa: pagkawala ng trabaho, pagkakasakit</p>' +
    '<p><b>BAKIT NATIN MAPAGKAKATIWALAAN SI JEHOVA KAHIT MATINDI ANG MGA PROBLEMANG NARARANASAN NATIN? (7 min.)</b></p><p style="margin-left:20px">Nangako siyang tutulong sa atin [Basahin ang Isaias 41:10]</p>' +
    '<p><b>KUNG PAANO NATIN ITO IPAPAKITA (8 min.)</b></p><p style="margin-left:20px">Huwag umasa sa sariling unawa [Basahin ang Kawikaan 3:5, 6]</p><p style="margin-left:20px">Ihagis ang pasanin sa kaniya (Aw 55:22; 1Pe 5:6, 7)</p>' +
    '<p><b>PATULOY NA MAGTIWALA SA DIYOS (4 min.)</b></p><p style="margin-left:20px">Repasuhin ang mga punto</p><p>No. 99-TG 1/27</p>';
  console.log('OUTLINE>>' + ocr_(HtmlService.createHtmlOutput(html).getAs('application/pdf')) + '<<');
  var all = prep_({ have: [] });
  console.log('PREP>>' + all.files.map(function (f) { return f.data.kind + ' ' + f.data.week + ': ' + f.data.items.length + ' items'; }).join(', ') + '<< again: ' + prep_({ have: all.list.map(function (x) { return x.id; }) }).files.length + ' files, old way: ' + prep_().files.length);
}
function selfTest() {
  var id = 'selftest-' + Date.now(), long = new Array(9001).join('Magandang umaga po. ');
  var t = { id: id, title: '=1+1', kind: 'other', date: '2027-01-01', updated: Date.now(), sections: [{ name: 'A', min: 1, script: long }] };
  sync_({ ops: [{ op: 'talk', item: t }] });
  var got = sync_({}).talks.filter(function (x) { return x.id === id; })[0];
  if (!got || got.sections[0].script !== long || got.title !== '=1+1') throw new Error('A saved talk did not come back the same');
  sync_({ ops: [{ op: 'talk', item: { id: id, title: 'old', updated: 5 } }] });
  if (sync_({}).talks.filter(function (x) { return x.id === id; })[0].title !== '=1+1') throw new Error('An older copy replaced a newer one');
  sync_({ ops: [{ op: 'talk', item: { id: id, title: 'x', updated: Date.now() + 1, deleted: true } }] });
  if (sync_({}).talks.some(function (x) { return x.id === id; })) throw new Error('A deleted talk is still listed');
  var sh = SpreadsheetApp.openById(props_().getProperty('SS_ID')).getSheetByName('Talks');
  sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().map(function (r, i) { return r[0] === id ? i + 2 : 0; }).filter(Boolean).reverse().forEach(function (r) { sh.deleteRow(r); });
  var html = '<h2>ANG TEMA</h2><p>UNANG PUNTO (5 min.)</p><p>Basahin ang Kawikaan 3:5, 6</p>';
  var text = ocr_(HtmlService.createHtmlOutput(html).getAs('application/pdf'));
  if (!/PUNTO/.test(text) || !/3:5/.test(text)) throw new Error('PDF reading gave: ' + text);
  if (JSON.parse(doPost({ postData: { contents: '{"code":"WRONG","action":"sync"}' } }).getContent()).error !== 'code') throw new Error('A wrong code was let in');
  console.log('Self test passed');
}
