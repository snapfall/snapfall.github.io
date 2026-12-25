/* The clip and its cut-out, as the page sees them: photos of every frame, masks, distances, and the line to the cutter */
import { signed } from './shapes.js?v=aeccf9fe';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const TOUCH = matchMedia('(pointer:coarse)').matches;
let ids = 0; const blank = () => ({ id: ++ids, demo: false, n: 0, fps: 30, w: 1080, h: 1920, crop: [0, 0, 1080, 1920], cw: 0, ch: 0, crops: [], full: [], masks: [], ver: [], box: null, file: null, clear: false, sound: false, hand: new Set() });
export let clip = blank(); const heard = new Set(); export const listen = f => heard.add(f); const tell = (k, d) => { for (const f of heard) f(k, d); };
export const fresh = o => { drop(); clip = Object.assign(blank(), o); tell('clip'); return clip; }, swap = c => { drop(); clip = c; tell('clip'); };

// ---------------------------------------------------------------- the cutter, started when it is needed
let W, no = 0; const wait = {}; export const cutter = { info: null };
export function call(op, ...a) {
  if (!W) { W = new Worker(new URL('./engine.js?v=aeccf9fe', import.meta.url), { type: 'module' }); W.onmessage = e => hear(e.data); W.onerror = e => { console.error('cutter', e.message); for (const k in wait) { wait[k][1](Object.assign(Error('worker'), { user: 'The cutter couldn’t start in this browser. Try the latest Safari or Chrome.' })); delete wait[k]; } W = null; }; }
  return new Promise((r, j) => { const id = ++no; wait[id] = [r, j]; W.postMessage({ id, op, a }); });
}
function hear(d) {
  if (d.id) { const p = wait[d.id]; delete wait[d.id]; if (d.err) { console.warn(d.raw); p?.[1](Object.assign(Error(d.raw), { user: d.err })); } else p?.[0](d.r); return; } if (clip.demo && d.ev !== 'load' && d.ev !== 'ready') return;
  if (d.ev === 'plan') { const keep = { file: clip.file, sound: clip.sound, dur: clip.dur, from: clip.from }; drop(); Object.assign(clip, blank(), keep, { n: d.n, fps: d.fps, w: d.w, h: d.h, crop: d.crop, cw: d.cw, ch: d.ch, clear: d.clear }); tell('plan'); }
  else if (d.ev === 'frame') { clip.crops[d.i] = d.crop; clip.full[d.i] = d.full; tell('frame', d.i); } else if (d.ev === 'mask') { put(d.i, d.m, d.w, d.h); tell('mask', d.i); } else if (d.ev === 'short') { clip.n = d.n; tell('short'); } else tell(d.ev, d);
}
export function put(i, m, w, h) { clip.masks[i] = { m, w, h }; for (let k = Math.max(0, i - 1); k <= i + 1; k++) { clip.ver[k] = (clip.ver[k] || 0) + 1; dist.delete(k); } }

// ---------------------------------------------------------------- pictures, decoded a little ahead of time
const pics = new Map(), busy = new Map(); let head = 0;
function drop() { for (const b of pics.values()) b.close(); pics.clear(); busy.clear(); dist.clear(); }
export function photo(i, full) { const k = (full ? 'f' : 'c') + i, b = pics.get(k); if (b) return Promise.resolve(b); if (busy.has(k)) return busy.get(k); const src = (full ? clip.full : clip.crops)[i]; if (!src) return Promise.resolve(null); const id = clip.id, p = createImageBitmap(src).then(b => { busy.delete(k); if (id !== clip.id) { b.close(); return null; } pics.set(k, b); if (pics.size > (TOUCH ? 16 : 28)) { let far = -1, w; for (const q of pics.keys()) { const d = Math.abs(+q.slice(1) - head); if (d > far && q !== k) { far = d; w = q; } } pics.get(w)?.close(); pics.delete(w); } return b; }, () => { busy.delete(k); return null; }); busy.set(k, p); return p; }
export const ready = (i, full) => pics.get((full ? 'f' : 'c') + i); export const look = i => { head = i; };

// ---------------------------------------------------------------- distance to the outline, positive inside, in heights of the crop
const dist = new Map(); let steady = .6; export const setSteady = v => { if (v !== steady) { steady = v; dist.clear(); clip.ver = clip.ver.map(x => (x || 0) + 1); } };
export function near(i) { const M = clip.masks, c = M[i]; if (!c) return null; if (clip.hand.has(i)) return [c.m, c.m, c.m]; const ok = m => m && m.w === c.w && m.h === c.h ? m.m : c.m; return [ok(M[i - 1]), c.m, ok(M[i + 1])]; }
export function sdf(i) {
  let r = dist.get(i); if (r) return r; const m = near(i); if (!m) return null; const { w, h } = clip.masks[i], gh = 160, gw = Math.max(12, Math.min(320, Math.round(gh * clip.cw / clip.ch))), cov = new Float32Array(gw * gh), [a, b, c] = m;
  const at = p => { const x = a[p], y = b[p], z = c[p], q = Math.max(Math.min(x, y), Math.min(Math.max(x, y), z)); return y + (q - y) * steady; };
  for (let y = 0; y < gh; y++) { const Y = clamp((y + .5) / gh * h - .5, 0, h - 1.001), j = Y | 0, v = Y - j; for (let x = 0; x < gw; x++) { const X = clamp((x + .5) / gw * w - .5, 0, w - 1.001), k = X | 0, u = X - k, p = j * w + k; cov[y * gw + x] = 1 / (1 + Math.exp(-(((at(p) * (1 - u) + at(p + 1) * u) * (1 - v) + (at(p + w) * (1 - u) + at(p + w + 1) * u) * v) / 8 - .35) * 1.6)); } }
  const d = signed(cov, gw, gh); for (let k = 0; k < d.length; k++) d[k] /= gh; r = { d, w: gw, h: gh }; dist.set(i, r); return r;
}
/* the figure's own box over the whole clip, 0..1 of the crop */
export function measure() { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (let i = 0; i < clip.n; i += Math.max(1, clip.n >> 5)) { const q = clip.masks[i]; if (!q) continue; const { m, w, h } = q, row = new Int32Array(h), col = new Int32Array(w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > 3) { row[y]++; col[x]++; } const min = 2; for (let y = 0; y < h; y++) if (row[y] >= min) { y0 = Math.min(y0, y / h); y1 = Math.max(y1, (y + 1) / h); } for (let x = 0; x < w; x++) if (col[x] >= min) { x0 = Math.min(x0, x / w); x1 = Math.max(x1, (x + 1) / w); } } clip.box = x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : [0, 0, 1, 1]; return clip.box; }

// ---------------------------------------------------------------- the example: my own clip, already cut
export async function demo(first) {
  const d = await (await fetch(new URL('./demo/me.json', import.meta.url))).json(), M = await import('./vendor/mediabunny.js'), get = async u => (await fetch(new URL('./demo/' + u, import.meta.url))).blob(), c = Object.assign(blank(), d, { demo: true }), open = async b => { const i = new M.Input({ source: new M.BlobSource(b), formats: M.ALL_FORMATS }); return new M.VideoSampleSink(await i.getPrimaryVideoTrack()); };
  const [a, b] = [get('mask.mp4'), get('me.mp4')], o = new OffscreenCanvas(d.m, d.m), g = o.getContext('2d', { willReadFrequently: true }); let i = 0; for await (const s of (await open(await a)).samples()) { if (i >= d.n) { s.close(); break; } s.draw(g, 0, 0); s.close(); const p = g.getImageData(0, 0, d.m, d.m).data, m = new Int8Array(d.m * d.m); for (let k = 0; k < m.length; k++) m[k] = clamp(Math.round((p[k * 4] - 128) / 2), -64, 63); c.masks[i] = { m, w: d.m, h: d.m }; c.ver[i] = 1; i++; } c.n = i;
  const film = (async () => { const q = new OffscreenCanvas(c.cw, c.ch), h = q.getContext('2d', { willReadFrequently: true }); let i = 0; for await (const s of (await open(await b)).samples()) { if (i >= c.n) { s.close(); break; } s.draw(h, 0, 0); s.close(); c.crops[i] = await q.convertToBlob({ type: 'image/jpeg', quality: .9 }); if (clip === c) tell('frame', i); i++; if (i === 1) first?.(c); } })(); film.catch(e => console.error(e)); return c;
}
