// Reads a PDF, Word or text file on the device itself. Nothing is sent anywhere.
(function () {
'use strict';
let lib = null;
function pdfLib() {
  if (!lib) lib = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'lib/pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = () => { lib = null; no(new Error('The PDF reader could not load. Connect to the internet once, then try again.')); };
    document.head.appendChild(s);
  });
  return lib;
}

// Text of a PDF, line by line. A wider gap between lines becomes an empty line. '' when the pages are only pictures.
async function pdfText(buf, tell) {
  const L = await pdfLib();
  let doc;
  try { doc = await L.getDocument({ data: buf, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise; }
  catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'That PDF has a password. Save a copy without it first.' : 'That PDF could not be opened.'); }
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (tell && doc.numPages > 8 && n % 5 === 1) tell(n, doc.numPages);
    const page = await doc.getPage(n), items = (await page.getTextContent()).items, lines = [];
    let cur = null;
    for (const it of items) {
      if (!it.str || (!it.str.trim() && !cur)) continue;
      const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
      if (!cur || Math.abs(y - cur.y) > Math.max(cur.h, h) * 0.5) { if (!it.str.trim()) continue; cur = { y, h, x, end: x, t: '' }; lines.push(cur); }
      if (cur.t && x - cur.end > h * 0.18 && !/\s$/.test(cur.t) && !/^\s/.test(it.str)) cur.t += ' ';
      cur.t += it.str; if (it.str.trim()) { cur.end = x + it.width; cur.h = Math.max(cur.h, h); }
    }
    const real = lines.filter((l) => l.t.trim());
    const gaps = real.slice(1).map((l, i) => real[i].y - l.y).filter((g) => g > 0).sort((a, b) => a - b), usual = gaps[Math.floor(gaps.length * 0.3)] || 14;
    const right = Math.max(...real.map((l) => l.end)), page1 = out.length;
    const hs = real.map((l) => l.h).sort((a, b) => a - b), mh = hs[Math.floor(hs.length / 2)], isBig = (l) => l.h > mh * 1.25;
    let start = 0, last = null;
    for (const l of real) {
      const t = l.t.trim(), g = last ? last.y - l.y : 0, wide = last && (g > usual * 1.45 || g < -20), first = (l.end - l.x) * t.split(/\s/)[0].length / t.length;
      // A line set in a little from where its point starts, under a line with no room left, is the rest of that point.
      if (last && !wide && l.x - start > 3 && l.x - start < 11 && last.end + first > right - 14 && out.length > page1) out[out.length - 1] += (/\S-$/.test(out[out.length - 1]) ? '' : ' ') + t;
      // A heading in big letters over two or three lines is one heading.
      else if (last && isBig(l) && isBig(last) && Math.abs(l.h - last.h) < 1 && g > 0 && g < l.h * 1.9 && out.length > page1) out[out.length - 1] += ' ' + t;
      else { if (wide) out.push(''); out.push(t); start = l.x; }
      last = l;
    }
    out.push('\f');
    page.cleanup();
  }
  await doc.destroy();
  return out.join('\n');
}

// Word (.docx): a zip file with the text in word/document.xml.
async function unzip(buf, name) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That Word file could not be opened.');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    if (new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)) === name) {
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = u8.subarray(from, from + size);
      if (!method) return new TextDecoder().decode(data);
      if (!window.DecompressionStream) throw new Error('This phone cannot open Word files. Save the script as a PDF instead.');
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error('That Word file has no text in it.');
}
async function docxText(buf) {
  const xml = new DOMParser().parseFromString(await unzip(buf, 'word/document.xml'), 'application/xml'), out = [];
  const kid = (n, t) => n && [...n.children].find((c) => c.localName === t), val = (n) => n && (n.getAttribute('w:val') || n.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'val'));
  for (const p of xml.getElementsByTagName('w:p')) {
    const pr = kid(p, 'pPr'), style = val(kid(pr, 'pStyle')) || '', bits = [];
    for (const r of p.getElementsByTagName('w:r')) {
      if (r.parentNode.localName === 'del') continue;
      const rp = kid(r, 'rPr'), b = kid(rp, 'b'), bold = !!b && !/^(0|false|off)$/.test(val(b) || ''), hl = !!kid(rp, 'highlight');
      let t = '';
      for (const c of r.children) t += c.localName === 't' ? c.textContent : c.localName === 'tab' ? ' ' : c.localName === 'br' || c.localName === 'cr' ? '\n' : '';
      if (!t) continue;
      const last = bits[bits.length - 1];
      if (last && last.b === (bold || hl)) last.t += t; else bits.push({ t, b: bold || hl });
    }
    const plain = bits.map((x) => x.t).join('');
    if (!plain.trim()) { out.push(''); continue; }
    if (/^(title|pamagat)$/i.test(style)) out.push('# ' + plain.trim());
    else if (/^(heading|ulo)\s?1$/i.test(style)) out.push('#1 ' + plain.trim());
    else if (/^(heading|ulo)\s?\d/i.test(style)) out.push('## ' + plain.trim());
    else out.push((kid(pr, 'numPr') ? '- ' : '') + bits.map((x) => (x.b && x.t.trim() && !/[\n*]/.test(x.t) ? x.t.replace(/^(\s*)([\s\S]*?)(\s*)$/, '$1**$2**$3') : x.t)).join(''));
    out.push('');
  }
  // One top heading before everything else is the theme.
  const one = out.map((l, i) => (/^#1 /.test(l) ? i : -1)).filter((i) => i >= 0), alone = one.length === 1 && !out.slice(0, one[0]).some((l) => l);
  return out.map((l) => l.replace(/^#1 /, alone ? '# ' : '## ')).join('\n').replace(/\n{3,}/g, '\n\n');
}

const kindOf = (f) => { const n = (f.name || '').toLowerCase(); return /\.pdf$/.test(n) || f.type === 'application/pdf' ? 'pdf' : /\.docx$/.test(n) ? 'docx' : /\.(txt|md|markdown|text)$/.test(n) || /^text\/(plain|markdown)/.test(f.type) ? 'text' : /\.(doc|pages|odt|rtf)$/.test(n) ? 'old' : 'other'; };
async function read(f, tell) {
  const kind = kindOf(f);
  if (kind === 'old' || kind === 'other') throw new Error(`${f.name} is not a kind of file the app can read. Save it as PDF, Word (.docx) or text, then try again.`);
  if (f.size > 40 * 1024 * 1024) throw new Error('That file is too big. Use one under 40 MB.');
  const buf = await f.arrayBuffer();
  if (kind === 'pdf') return { kind, text: await pdfText(buf, tell) };
  if (kind === 'docx') return { kind, text: await docxText(buf) };
  let t = new TextDecoder('utf-8').decode(buf);
  if (/\ufffd/.test(t)) t = new TextDecoder('windows-1252').decode(buf);
  return { kind, text: t };
}
window.Files = { read, kindOf };
})();
