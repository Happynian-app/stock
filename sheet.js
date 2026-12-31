'use strict';
/* 엑셀 파일 읽기: xlsx, csv, 그리고 확장자만 xls인 표(HTML). 파일은 폰 밖으로 나가지 않는다. 결과는 [{name, rows: [[칸, …], …]}] */
async function readBook(file) {
  if (file.size > 30e6) throw new Error('BIG');
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(b);
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('OLD');   // 예전 방식 xls, 또는 비밀번호가 걸린 파일
  const s = readText(b), html = /<t(able|r)[\s>]/i.test(s);
  return html ? readHtml(s) : [{ name: '', rows: readCsv(s) }];
}
/** 한글이 euc-kr로 저장된 파일이 많다 */
function readText(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('euc-kr').decode(b); }
}
function readCsv(s) {
  const head = s.slice(0, 4000), sep = ['\t', ',', ';'].sort((a, b) => head.split(b).length - head.split(a).length)[0], rows = [[]];
  let v = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') v += c; else if (s[i + 1] === '"') { v += c; i++; } else q = false; }
    else if (c === '"' && !v) q = true;
    else if (c === sep) { rows[rows.length - 1].push(v.trim()); v = ''; }
    else if (c === '\n') { rows[rows.length - 1].push(v.trim()); v = ''; rows.push([]); }
    else if (c !== '\r') v += c;
  }
  rows[rows.length - 1].push(v.trim());
  return rows;
}
function readHtml(s) {
  const d = new DOMParser().parseFromString(s, 'text/html');   // 그림이나 스크립트는 실행되지 않는다
  return [...d.querySelectorAll('table')].filter(t => !t.querySelector('table')).map((t, i) => {
    const rows = [];
    [...t.rows].forEach((tr, y) => {
      rows[y] ||= []; let x = 0;
      [...tr.cells].forEach(c => {
        while (rows[y][x] !== undefined) x++;
        const v = c.textContent.replace(/\s+/g, ' ').trim(), w = Math.min(c.colSpan || 1, 200), h = Math.min(c.rowSpan || 1, 5000);
        for (let k = 0; k < h; k++) for (let j = 0; j < w; j++) (rows[y + k] ||= [])[x + j] = j ? '' : v;   // 세로로 합친 칸은 줄마다 같은 값
        x += w;
      });
    });
    return { name: `표 ${i + 1}`, rows: rows.map(r => Array.from(r, v => v ?? '')) };
  });
}
async function readXlsx(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), files = {};
  let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('BAD');
  for (let i = 0, n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); i < n; i++) {
    const nl = v.getUint16(p + 28, true);
    files[new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/')] = { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const text = async name => {
    const f = files[name]; if (!f) return '';
    const at = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = b.subarray(at, at + f.size);
    return f.how ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
  };
  const xml = async name => new DOMParser().parseFromString(await text(name) || '<x/>', 'text/xml'), all = (d, t) => [...d.getElementsByTagNameNS('*', t)];
  const words = c => all(c, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const shared = all(await xml('xl/sharedStrings.xml'), 'si').map(words), rel = {};
  all(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').forEach(r => { rel[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'); });
  const col = a => [...a.replace(/\d+/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, out = [];
  for (const s of all(await xml('xl/workbook.xml'), 'sheet')) {
    if (/hidden/i.test(s.getAttribute('state') || '')) continue;   // 숨긴 시트
    const d = await xml(rel[[...s.attributes].find(a => a.localName === 'id' && a.name !== 'id')?.value]), rows = [];
    all(d, 'row').forEach((r, i) => {
      const y = (+r.getAttribute('r') || i + 1) - 1; if (y > 200000) return;
      const row = rows[y] = [];
      all(r, 'c').forEach((c, j) => {
        const t = c.getAttribute('t'), x = c.getAttribute('r') ? col(c.getAttribute('r')) : j, w = all(c, 'v')[0]?.textContent ?? '';
        row[x] = (t === 's' ? shared[+w] ?? '' : t === 'inlineStr' ? words(c) : t === 'e' ? '' : w).trim();
      });
    });
    all(d, 'mergeCell').forEach(m => {
      const [f, t] = m.getAttribute('ref').split(':'), x = col(f), y = parseInt(f.replace(/\D/g, '')) - 1, y2 = Math.min(parseInt((t || f).replace(/\D/g, '')) - 1, rows.length - 1);
      for (let k = y + 1; k <= y2; k++) (rows[k] ||= [])[x] = rows[y]?.[x] ?? '';
    });
    out.push({ name: s.getAttribute('name') || '', rows: Array.from(rows, r => Array.from(r || [], c => c ?? '')) });
  }
  return out;
}
