/* Text that flows around the figure. Every line looks at the distance field of this very moment, takes the free stretches left and
   right (and, if asked, the gaps between arm and body) and fills them with the next letters. Letters come from one atlas. */
const REF = 720;                                                        // sizes are given for a frame 720 px wide
export const FONTS = { cabin: ['Humanist', 'Cabin', 500], geist: ['Thin', 'Geist', 300], serif: ['Serif', 'Instrument Serif', 400], italic: ['Italic', 'Playfair Display', 400, 'italic'], narrow: ['Narrow', 'Oswald', 500], mono: ['Typewriter', 'Courier Prime', 400], hand: ['Handwritten', 'Bad Script', 400], heavy: ['Heavy', 'Geist', 600] };
export const fontOf = (f, px) => { const q = f === 'own' ? ['', 'Your font', 400] : FONTS[f] || FONTS.cabin; return `${q[3] || 'normal'} ${q[2]} ${px}px "${q[1]}", "PT Sans", "Helvetica Neue", Arial, sans-serif`; };

class Atlas {
  constructor(font, px) { this.font = font; this.px = px; this.c = document.createElement('canvas'); this.c.width = 1024; this.c.height = 512; this.g = this.c.getContext('2d', { willReadFrequently: true }); this.c.ver = 0; this.m = new Map(); this.k = new Map(); this.x = this.y = 2; this.row = 0; this.set(); }
  set() { const g = this.g; g.font = fontOf(this.font, this.px); g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; }
  get(ch) {
    let q = this.m.get(ch); if (q) return q; const g = this.g, t = g.measureText(ch), l = Math.ceil(t.actualBoundingBoxLeft || 0) + 2, r = Math.ceil(t.actualBoundingBoxRight || t.width) + 2, a = Math.ceil(t.actualBoundingBoxAscent || this.px) + 2, d = Math.ceil(t.actualBoundingBoxDescent || 0) + 2, w = l + r, h = a + d; q = { w: t.width, l, a, cw: w, ch: h, u: 0, v: 0, ink: !/\s/.test(ch) }; this.m.set(ch, q); if (!q.ink) return q;
    if (this.x + w > this.c.width - 2) { this.x = 2; this.y += this.row + 2; this.row = 0; } if (this.y + h > this.c.height - 2) { if (this.c.height >= 4096) return q; const old = document.createElement('canvas'); old.width = this.c.width; old.height = this.c.height; old.getContext('2d').drawImage(this.c, 0, 0); this.c.height *= 2; this.g.drawImage(old, 0, 0); this.set(); } g.fillText(ch, this.x + l, this.y + a); q.u = this.x; q.v = this.y; this.x += w + 2; this.row = Math.max(this.row, h); this.c.ver++; return q;
  }
  kern(a, b) { const k = a + b; let v = this.k.get(k); if (v === undefined) { v = this.g.measureText(k).width - this.get(a).w - this.get(b).w; if (Math.abs(v) < .02) v = 0; this.k.set(k, v); } return v; }
}
export class Flow {
  constructor() { this.out = new Float32Array(9 * 4096); this.raw = new Map(); this.sig = ''; }
  /* o: settings, W, H: picture, key: clip frame, spans(y, reach): blocked stretches of a line in px, at(i): the same for an earlier frame */
  blocked(o, W, H, lines, lh, key, field) {
    const u = W / REF, pad = o.pad * u, sig = [W, H, o.size, o.line, o.top, o.pad, o.gaps, field.sig].join(); if (sig !== this.sig) { this.sig = sig; this.raw.clear(); }
    const raw = i => { let r = this.raw.get(i); if (r) return r; const f = field.at(i); r = lines.map(top => f ? f.row(top + lh * .5, pad + lh * .36, o.gaps) : null); this.raw.set(i, r); if (this.raw.size > 900) this.raw.delete(this.raw.keys().next().value); return r; };
    const now = raw(key), s = o.calm / 100; if (!s || o.gaps) return now; let P = null; for (let k = 10; k >= 0; k--) { const i = field.back(key, k); if (i == null) continue; const r = raw(i); if (!P) { P = r.map(x => x && x.length ? [x[0][0], x[x.length - 1][1]] : null); continue; } P = r.map((x, j) => { if (!x || !x.length) return null; let L = x[0][0], Z = x[x.length - 1][1]; const p = P[j]; if (p) { if (L > p[0]) L = p[0] + (L - p[0]) * (1 - s); if (Z < p[1]) Z = p[1] + (Z - p[1]) * (1 - s); } return [L, Z]; }); } return P.map(x => x ? [x] : null);
  }
  run(o, W, H, key, field, shown = 1e9) {
    const u = W / REF, px = Math.max(4, o.size * u), lh = Math.max(px * .5, o.size * o.line / 100 * u), id = o.font + px.toFixed(2) + (o.fontv || ''); if (!this.at || this.at.id !== id) { this.at = new Atlas(o.font, px); this.at.id = id; } const A = this.at, raw = o.text || '';
    if (raw !== this.src || o.loop !== this.loop) { this.src = raw; this.loop = o.loop; const C = [], M = []; let on = false; for (const c of raw.replace(/\r/g, '').replace(/\t/g, ' ')) { if (c === '*') { on = !on; continue; } C.push(c); M.push(on ? 1 : 0); } this.empty = !C.some(c => c.trim()); if (o.loop) { C.push('\n'); M.push(0); } this.C = C; this.M = M; } if (this.empty) return 0;
    const C = this.C, M = this.M, n = C.length, get = o.loop ? i => C[i % n] : i => i < n ? C[i] : null, cols = Math.max(1, Math.round(o.cols)), mx = o.margin * u, gut = o.gutter * u, cw = (W - 2 * mx - (cols - 1) * gut) / cols, lines = []; for (let y = o.top * u; y < H; y += lh) lines.push(y); const block = field ? this.blocked(o, W, H, lines, lh, key, field) : null, minW = A.get('n').w * .9; let count = 0; this.n = 0;
    const emit = (c, x, y, k, i) => { const q = A.get(c); if (!q.ink || !q.u) return; if (++count > shown) return; if ((this.n + 1) * 9 > this.out.length) { const b = new Float32Array(this.out.length * 2); b.set(this.out); this.out = b; } this.out.set([Math.round(x) - q.l, Math.round(y) - q.a, q.cw, q.ch, q.u, q.v, q.cw, q.ch, M[i % n] ? -.0001 : 1], this.n++ * 9); };
    const column = (from, x0, x1, bl, put) => {
      let i = from, para = i === 0 || get(i - 1) === '\n'; for (let li = 0; li < lines.length; li++) {
        const base = lines[li] + lh * .5 + px * .33, segs = free(x0, x1, bl ? bl[li] : null, minW); for (const [a, b] of segs) {
          if (get(i) === null) return null; if (!para) while (get(i) === ' ') i++; let w = 0, c, last = null; const wide = b - a, start = i, line = [];
          const add = (c, j) => { const g = A.get(c).w + (last ? A.kern(last, c) : 0); line.push(c, a + w + (last ? A.kern(last, c) : 0), j); w += g; last = c; };
          if (o.wrap === 'word') for (; ;) { c = get(i); if (c === null || c === '\n') break; if (c === ' ') { if (w + A.get(' ').w <= wide) add(' ', i); i++; continue; } let j = i, ww = 0, d, p = last; while ((d = get(j)) !== null && d !== '\n' && d !== ' ') { ww += A.get(d).w + (p ? A.kern(p, d) : 0); p = d; j++; } if (w + ww <= wide) { for (; i < j; i++) add(get(i), i); continue; } if (!line.length && ww > cw * .98) while ((d = get(i)) !== null && d !== '\n' && d !== ' ' && w + A.get(d).w <= wide) { add(d, i); i++; } break; }
          else while ((c = get(i)) !== null && c !== '\n' && w + A.get(c).w <= wide) { add(c, i); i++; }
          if (line.length) { let e = line.length; while (e > 0 && line[e - 3] === ' ') e -= 3; if (put && e) { const end = line[e - 2] + A.get(line[e - 3]).w - a, sp = o.just && get(i) !== '\n' && wide - end < px * 4 ? (wide - end) / Math.max(1, e / 3 - 1) : 0; for (let k = 0; k < e; k += 3) emit(line[k], line[k + 1] + sp * k / 3, base, 1, line[k + 2]); } if (e) para = false; } if (get(i) === '\n') { i++; para = true; break; } if (i === start && !line.length) continue;
        }
      } return i;
    };
    let from = 0; for (let k = 0; k < cols; k++) { const x0 = mx + k * (cw + gut); column(from, x0, x0 + cw, block, true); from = column(from, x0, x0 + cw, null, false); if (from === null) break; }   // the next column starts where this one ends on an empty page, so columns stay put
    const w = A.c.width, h = A.c.height, O = this.out; for (let i = 0; i < this.n; i++) { const k = i * 9; O[k + 4] /= w; O[k + 5] /= h; O[k + 6] /= w; O[k + 7] /= h; } this.total = count; return this.n;
  }
}
function free(x0, x1, blocks, minW) { let s = [[x0, x1]]; if (blocks) for (const b of blocks) { const n = []; for (const q of s) { if (b[1] <= q[0] || b[0] >= q[1]) { n.push(q); continue; } if (b[0] > q[0]) n.push([q[0], b[0]]); if (b[1] < q[1]) n.push([b[1], q[1]]); } s = n; } return s.filter(q => q[1] - q[0] >= minW); }
