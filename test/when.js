/* When was this photo taken? Reads the date inside the file (EXIF or XMP), then the file name. Returns 'YYYY-MM-DD' or ''.
   The "last changed" date of the file is never used: it is usually the day of the download, and a wrong date is worse than none. */
const okDate = (y, m, d) => { y = +y; m = +m; d = +d; const t = new Date(y, m - 1, d); return y >= 1900 && t <= new Date(Date.now() + 864e5) && t.getMonth() === m - 1 && t.getDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''; };
function tiffDate(v, o) {                                  // v: DataView, o: start of the TIFF header
  try {
    const le = v.getUint16(o) === 0x4949; if (v.getUint16(o + 2, le) !== 42) return '';
    const dir = (at, want) => { const r = {}, n = v.getUint16(at, le); for (let i = 0; i < n && i < 300; i++) { const e = at + 2 + i * 12, t = v.getUint16(e, le); if (want.includes(t)) r[t] = v.getUint32(e + 8, le); } return r; };
    const sub = dir(o + v.getUint32(o + 4, le), [0x8769])[0x8769]; if (!sub) return ''; const t = dir(o + sub, [0x9003, 0x9004]);
    for (const k of [0x9003, 0x9004]) if (t[k]) { let s = ''; for (let i = 0; i < 10; i++) s += String.fromCharCode(v.getUint8(o + t[k] + i)); const m = /^(\d{4})[:\-./](\d\d)[:\-./](\d\d)/.exec(s), d = m && okDate(m[1], m[2], m[3]); if (d) return d; }
  } catch { } return '';
}
function bytesDate(buf) {
  const a = new Uint8Array(buf), v = new DataView(buf), II = (i) => (a[i] === 0x49 && a[i + 1] === 0x49 && a[i + 2] === 42 && a[i + 3] === 0) || (a[i] === 0x4d && a[i + 1] === 0x4d && a[i + 2] === 0 && a[i + 3] === 42);
  for (let i = a.indexOf(0x45); i >= 0 && i < a.length - 12; i = a.indexOf(0x45, i + 1)) if ((a[i + 1] === 0x78 && a[i + 2] === 0x69 && a[i + 3] === 0x66) || (a[i + 1] === 0x58 && a[i + 2] === 0x49 && a[i + 3] === 0x46)) for (const s of [6, 4, 8, 10, 14]) if (II(i + s)) { const d = tiffDate(v, i + s); if (d) return d; }      // JPEG, HEIC, WebP
  for (let i = a.indexOf(0x65); i >= 0 && i < a.length - 12; i = a.indexOf(0x65, i + 1)) if (a[i + 1] === 0x58 && a[i + 2] === 0x49 && a[i + 3] === 0x66 && II(i + 4)) { const d = tiffDate(v, i + 4); if (d) return d; }                    // PNG
  const s = new TextDecoder('latin1').decode(a), m = /(?:exif:DateTimeOriginal|photoshop:DateCreated|xmp:CreateDate)(?:="|>)\s*(\d{4})-(\d\d)-(\d\d)/.exec(s); return m ? okDate(m[1], m[2], m[3]) : '';
}
function nameDate(n) {
  let m = /(?:^|\D)((?:19|20)\d\d)([-_. ]?)(0[1-9]|1[0-2])\2(0[1-9]|[12]\d|3[01])(?:\D|\d{6}(?:\D|$)|$)/.exec(n); if (m) { const d = okDate(m[1], m[3], m[4]); if (d) return d; }
  m = /(?:^|\D)(1[0-9]{12})(?:\D|$)/.exec(n); if (m) { const t = new Date(+m[1]); return okDate(t.getFullYear(), t.getMonth() + 1, t.getDate()); } return '';
}
async function whenTaken(f) {
  try { const d = bytesDate(await f.slice(0, 393216).arrayBuffer()) || (f.size > 393216 && !/jpe?g$/i.test(f.type || f.name) && f.size < 8e7 ? bytesDate(await f.arrayBuffer()) : ''); if (d) return d; } catch { } return nameDate(f.name || '');
}
const MON = ['jan', 'feb', 'march', 'april', 'may', 'june', 'july', 'august', 'sept', 'oct', 'nov', 'dec'];
const DATES = { day: '11 june', year: '11 june 2026', month: 'june 2026', num: '11.06.26' };
function dateText(iso, f) { const [y, m, d] = iso.split('-'), M = MON[m - 1]; return f === 'year' ? `${+d} ${M} ${y}` : f === 'month' ? `${M} ${y}` : f === 'num' ? `${d}.${m}.${y.slice(2)}` : `${+d} ${M}`; }
