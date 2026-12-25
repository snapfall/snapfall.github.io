/* The cutter. Reads a clip, finds the person, follows them from frame to frame and listens to corrections.
   Everything happens on the device: nothing is uploaded. Runs as a worker; the page talks to it through cut.js.

   Models (Apache 2.0): EdgeTAM by Meta, split into four small graphs, and YOLOX-nano by Megvii for the first guess. */
import * as ort from './vendor/ort.webgpu.min.mjs';

const u = p => new URL(p, import.meta.url).href, V = '2';
const KC = 2, KR = 6, NP = 16, TOK = 512, BANK = (KC + KR) * TOK + 4 * NP;      // memory: 2 anchors, 6 recent frames, 16 pointers
const IN = [0,0,0,1015808,1032192,1032192,2088960,8386560,13499904,31423232,33503488,66074880,66075392,2101248,8384512,16773120,16775168,16775168,16775168,29358080,27260928,2088960,909312,974848,974848,974848,450560,507904,516096,516096,0,0], OUT = [4294967295,4294967295,4294967295,4293951487,4292886527,4292886527,4292874239,4286579199,4278190591,4261413119,4261413119,4227858687,4227859711,4286582783,4286582783,4278194175,4278192127,4278192127,4278192127,4261414911,4267705343,4292872191,4292878335,4292878335,4293926911,4293926911,4294451199,4294459391,4294451199,4294451199,4294967295,4294967295];                       // the known answer for cut/check.jpg, 32 x 32 cells
const SIDE = { s1: 512, s2: 768, s3: 1024 }, LG = 8;                              // LG: masks travel as bytes, logit * 8
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, tick = () => new Promise(r => setTimeout(r));
const fail = (user, e) => Object.assign(Error(user), { user, cause: e });

// ---------------------------------------------------------------- half floats
const F16 = globalThis.Float16Array, dv = new DataView(new ArrayBuffer(4)); let H2F;
function half(v) { dv.setFloat32(0, v); const x = dv.getUint32(0), s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = (x >>> 13) & 0x3ff; if (e <= 0) { if (e < -10) return s; const k = m | 0x400, h = 1 - e; return s | ((k >> h) + ((k >> (h - 1)) & 1)); } return e >= 31 ? s | 0x7bff : (s | (e << 10) | m) + ((x >>> 12) & 1); }
function h2f() { if (H2F) return H2F; H2F = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const s = i & 0x8000 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; H2F[i] = e === 0 ? s * m * 2 ** -24 : e === 31 ? s * 65504 : s * 2 ** (e - 15) * (1 + m / 1024); } return H2F; }
function floats(d) { if (d instanceof Float32Array) return d; if (F16 && d instanceof F16) return Float32Array.from(d); const t = h2f(), o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = t[d[i]]; return o; }

// ---------------------------------------------------------------- downloads, kept on the device after the first time
async function get(path, on) {
  const url = u(path) + '?v=' + V; let c; try { c = await caches.open('wrapfall-' + V); const h = await c.match(url); if (h) { const b = new Uint8Array(await h.arrayBuffer()); on?.(b.length); return b; } } catch { }
  let r; try { r = await fetch(url); if (!r.ok) throw 0; } catch (e) { throw fail('The download stopped. Check the connection and try again.', e); }
  const parts = []; let n = 0; const rd = r.body.getReader(); for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; on?.(n); }
  const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } try { await c?.put(url, new Response(b)); } catch { } return b;
}
const gunzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
/* weights: 8 bits with a scale per channel -> half or full floats */
function unpack(b, bits) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), at = b.byteOffset + 4 + n, buf = at % 4 ? b.slice(4 + n).buffer : b.buffer, z = at % 4 ? 0 : at, out = bits === 16 ? new Uint16Array(J.n) : new Float32Array(J.n), T = h2f();
  for (const [o, len, q, p, a, ch] of J.t) {
    if (!q) { if (a === 4) { const s = new Float32Array(buf, z + p, len); for (let i = 0; i < len; i++) out[o + i] = bits === 16 ? half(s[i]) : s[i]; } else { const s = new Uint16Array(buf, z + p, len); if (bits === 16) out.set(s, o); else for (let i = 0; i < len; i++) out[o + i] = T[s[i]]; } continue; }
    const sc = new Float32Array(buf, z + p, ch), s = new Int8Array(buf, z + p + 4 * ch, len), post = len / a / ch, lut = bits === 16 ? new Uint16Array(256) : new Float32Array(256);
    for (let c = 0; c < ch; c++) { if (post * a >= 128) { for (let k = -128; k < 128; k++) lut[k & 255] = bits === 16 ? half(k * sc[c]) : k * sc[c]; for (let i = 0; i < a; i++) { let k = (i * ch + c) * post; for (let j = 0; j < post; j++, k++) out[o + k] = lut[s[k] & 255]; } } else for (let i = 0; i < a; i++) { let k = (i * ch + c) * post; for (let j = 0; j < post; j++, k++) out[o + k] = bits === 16 ? half(s[k] * sc[c]) : s[k] * sc[c]; } }
  }
  return new Uint8Array(out.buffer);
}

// ---------------------------------------------------------------- small tools for masks (Float32, one number per cell, above 0 is "in")
function parts(on, w, h) {                                       // connected areas
  const lab = new Int32Array(w * h), st = new Int32Array(w * h), out = []; for (let s = 0; s < w * h; s++) { if (!on[s] || lab[s]) continue; const id = out.length + 1; let n = 0, a = 0; st[n++] = s; lab[s] = id; while (n) { const p = st[--n]; a++; const x = p % w; if (x && on[p - 1] && !lab[p - 1]) { lab[p - 1] = id; st[n++] = p - 1; } if (x < w - 1 && on[p + 1] && !lab[p + 1]) { lab[p + 1] = id; st[n++] = p + 1; } if (p >= w && on[p - w] && !lab[p - w]) { lab[p - w] = id; st[n++] = p - w; } if (p < w * h - w && on[p + w] && !lab[p + w]) { lab[p + w] = id; st[n++] = p + w; } } out.push(a); } return { lab, area: out };
}
function deepest(lab, id, w, h) {                                // the point of an area that is furthest from its border
  const d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; d[p] = lab[p] !== id ? 0 : Math.min(x ? d[p - 1] : 0, y ? d[p - w] : 0) + 1; } let best = 0, at = 0; for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const p = y * w + x; if (!d[p]) continue; d[p] = Math.min(d[p], (x < w - 1 ? d[p + 1] : 0) + 1, (y < h - 1 ? d[p + w] : 0) + 1); if (d[p] > best) { best = d[p]; at = p; } } return at;
}
function grow(m, w, h, r) { let a = m; for (let k = 0; k < r; k++) { const b = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; let v = a[p]; if (x) v = Math.max(v, a[p - 1]); if (x < w - 1) v = Math.max(v, a[p + 1]); if (y) v = Math.max(v, a[p - w]); if (y < h - 1) v = Math.max(v, a[p + w]); b[p] = v; } a = b; } return a; }
function dust(m, w, h, share = .004) {                          // crumbs and pinholes left after an edit
  const n = w * h, on = new Uint8Array(n); let all = 0; for (let i = 0; i < n; i++) if (m[i] > 0) { on[i] = 1; all++; } const A = parts(on, w, h), lim = all * share; for (let i = 0; i < n; i++) if (on[i] && A.area[A.lab[i] - 1] < lim) m[i] = -2.5; for (let i = 0; i < n; i++) on[i] = m[i] > 0 ? 0 : 1; const B = parts(on, w, h); for (let i = 0; i < n; i++) if (on[i] && B.area[B.lab[i] - 1] < Math.max(6, lim * .25)) m[i] = 2.5; return m;
}
const pack8 = m => { const o = new Int8Array(m.length); for (let i = 0; i < m.length; i++) o[i] = clamp(Math.round(m[i] * LG), -127, 127); return o; }, open8 = m => { const o = new Float32Array(m.length); for (let i = 0; i < m.length; i++) o[i] = m[i] / LG; return o; };
function same(a, b) { let i = 0, n = 0; for (let k = 0; k < a.length; k++) { const p = a[k] > 0, q = b[k] > 0; if (p && q) i++; if (p || q) n++; } return n ? i / n : 1; }

// ----------------------------------------------------------------
class Cutter {
  constructor(say) { this.say = say; this.q = Promise.resolve(); this.gen = 0; this.rg = 0; this.S = {}; this.past = []; this.full = []; this.crops = []; this.masks = []; this.edits = {}; this.fc = new Map(); }
  one(f) { const r = this.q.then(f, f); this.q = r.then(() => { }, () => { }); return r; }              // sessions take turns

  // -------------------------------------------- models
  load(size, only) { const r = (this.lq || Promise.resolve()).then(() => this.fetchAll(size, only)); this.lq = r.catch(() => { }); return r; }              // one at a time
  async fetchAll(size, only) {
    if (this.size === size && this.S.enc) return this.about(); const idx = await (this.idx ||= get('cut/index.json').then(b => JSON.parse(new TextDecoder().decode(b)))), files = []; let done = 0;
    if (!this.rt) { let g; if (only !== 'wasm') try { g = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); } catch { } this.ep = g ? 'webgpu' : 'wasm'; this.bits = g?.features.has('shader-f16') && only !== 'full' ? 16 : 32; files.push('vendor/ort-webgpu.wasm.bin', 'cut/cut.bin'); }
    const G = ['enc', 'track', 'ask', 'seed'], gf = k => `cut/${k}-${size}.${this.bits}.onnx`; files.push(`cut/cut-${size}.bin`, ...G.map(gf)); const tot = files.reduce((a, f) => a + (idx[f] || 0), 0), part = {}, B = {};
    await Promise.all(files.map(async f => { B[f] = await get(f, n => { part[f] = n; let s = 0; for (const k in part) s += part[k]; this.say('load', { p: Math.min(.98, s / tot), mb: tot / 1e6 }); }); })); this.say('load', { p: 1, mb: tot / 1e6, warm: true });
    if (!this.rt) { ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; ort.env.wasm.wasmPaths = { mjs: u('vendor/ort-wasm-simd-threaded.asyncify.mjs') }; ort.env.wasm.wasmBinary = await gunzip(B['vendor/ort-webgpu.wasm.bin']); this.wts = unpack(B['cut/cut.bin'], this.bits); this.rt = true; }
    const w2 = unpack(B[`cut/cut-${size}.bin`], this.bits), old = this.S; this.S = {}; for (const k in old) if (k !== 'find') await old[k].release(); this.forget(); this.S.find = old.find;
    for (const k of G) this.S[k] = await ort.InferenceSession.create(B[gf(k)], { executionProviders: [this.ep], graphOptimizationLevel: 'all', logSeverityLevel: 3, externalData: [{ path: 'cut', data: this.wts }, { path: `cut-${size}`, data: w2 }], ...(k === 'enc' && this.ep === 'webgpu' ? { preferredOutputLocation: 'gpu-buffer' } : {}) });
    this.size = size; this.n = SIDE[size]; this.m = this.n / 4; this.cv = new OffscreenCanvas(this.n, this.n); this.cx = this.cv.getContext('2d', { willReadFrequently: true }); const A = this.bits === 16 ? (F16 || Uint16Array) : Float32Array; this.bm = new A(BANK * 64); this.bv = new A(BANK);
    const mean = [.485, .456, .406], sd = [.229, .224, .225]; this.lut = mean.map((m, c) => { const t = this.bits === 16 ? new Uint16Array(256) : new Float32Array(256); for (let i = 0; i < 256; i++) { const v = (i / 255 - m) / sd[c]; t[i] = this.bits === 16 ? half(v) : v; } return t; });
    if (this.ep === 'webgpu' && !await this.selfTest()) { console.warn('GPU results look wrong, using the processor'); for (const k in this.S) if (this.S[k]) await this.S[k].release(); this.S = {}; this.size = null; this.rt = false; this.fell = [this.bits, this.why]; return this.bits === 16 ? this.fetchAll(size, 'full') : this.fetchAll('s1', 'wasm'); }
    return this.about();
  }
  about() { return { ep: this.ep, bits: this.bits, size: this.size, m: this.m, ms: this.ms, why: this.why, fell: this.fell }; }
  /* The same photo with the same question on every device: the answer has to match the one we know */
  async selfTest() {
    try {
      const b = await createImageBitmap(new Blob([this.photo ||= await get('cut/check.jpg')])), n = this.n; this.cx.drawImage(b, 0, 0, n, n); b.close(); const t = performance.now(), f = await this.encode(), r = await this.ask(f, [[.08, .04, 2], [.8, .97, 3]]); this.drop(f); this.ms = performance.now() - t;
      const M = r.m[0], w = this.m, g = 32, k = w / g; let hit = 0, ins = 0, bad = 0, outs = 0; for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { let s = 0; for (let v = 0; v < k; v++) for (let q = 0; q < k; q++) s += M[(y * k + v) * w + x * k + q] > 0; const on = s > k * k / 2; if (IN[y] >>> x & 1) { ins++; if (on) hit++; } if (OUT[y] >>> x & 1) { outs++; if (on) bad++; } }
      this.why = { iou: r.iou.map(v => +v.toFixed(3)), hit: +(hit / ins).toFixed(3), bad: +(bad / outs).toFixed(3), finite: M.every(Number.isFinite) }; return this.why.finite && this.why.hit > .88 && this.why.bad < .06;
    } catch (e) { console.warn(e); this.why = { err: String(e) }; return false; }
  }
  t(d, dims) { return new ort.Tensor(this.bits === 16 ? 'float16' : 'float32', this.bits === 16 && F16 && !(d instanceof F16) ? new F16(d.buffer, d.byteOffset, d.length) : d, dims); }
  num(a) { if (this.bits !== 16) return Float32Array.from(a); if (F16) return F16.from(a); return Uint16Array.from(a, half); }
  async encode() {                                               // this.cv -> features
    const n = this.n, N = n * n, d = this.cx.getImageData(0, 0, n, n).data, A = this.bits === 16 ? new Uint16Array(3 * N) : new Float32Array(3 * N), [a, b, c] = this.lut; for (let i = 0, p = 0; i < N; i++, p += 4) { A[i] = a[d[p]]; A[N + i] = b[d[p + 1]]; A[2 * N + i] = c[d[p + 2]]; }
    return this.one(() => this.S.enc.run({ image: this.t(A, [1, 3, n, n]) }));
  }
  drop(f) { for (const k in f) f[k].dispose?.(); }
  forget() { for (const f of this.fc.values()) f.then(v => this.drop(v), () => { }); this.fc.clear(); }
  /* features of frame i, the last few are kept */
  feats(i) {
    if (this.fc.has(i)) return this.fc.get(i); const p = (async () => { const b = await createImageBitmap(await this.have(i)); this.cx.drawImage(b, 0, 0, this.n, this.n); b.close(); return this.encode(); })(); this.fc.set(i, p); if (this.fc.size > 3) { const [k, f] = this.fc.entries().next().value; this.fc.delete(k); f.then(v => this.one(() => this.drop(v)), () => { }); } return p;
  }
  /* pts: [x, y, 1 in | 0 out | 2 and 3 corners of a box], 0..1. Four answers: the first is best with several hints, the others with one */
  async ask(f, pts, prev) {
    const P = new Float32Array(20), L = new Float32Array(10).fill(-1), w = this.m; pts.slice(0, 10).forEach(([x, y, l], i) => { P[2 * i] = x + .5 / this.n; P[2 * i + 1] = y + .5 / this.n; L[i] = l; });
    const r = await this.one(() => this.S.ask.run({ feat: f.feat, s1: f.s1, s0: f.s0, pts: this.t(this.num(P), [1, 10, 2]), lab: this.t(this.num(L), [1, 10]), prev: this.t(this.num(prev ? prev.map(v => clamp(v, -32, 32)) : new Float32Array(w * w)), [1, 1, w, w]), has: this.t(this.num([prev ? 1 : 0]), []) })), a = floats(r.masks.data), o = { m: [0, 1, 2, 3].map(k => a.slice(k * w * w, (k + 1) * w * w)), iou: [...floats(r.iou.data)] }; this.drop(r); return o;
  }
  async seed(i, m, loose) { const f = await this.feats(i), w = this.m, r = await this.one(() => this.S.seed.run({ feat: f.feat, mask: this.t(this.num(m.map(v => v > 0 ? 1 : 0)), [1, 1, w, w]) })); this.ptr[i] = r.ptr.data.slice(); this.mem[i] = r.newmem.data.slice(); this.drop(r); if (!loose && !this.cond.includes(i)) this.cond.push(i); }
  async step(i, dr) {
    const f = await this.feats(i), M = this.bm, E = this.bv, no = this.bits === 16 && !F16 ? half(-1e4) : -1e4, near = [...this.cond].sort((a, b) => Math.abs(a - i) - Math.abs(b - i)).slice(0, KC); M.fill(0); E.fill(no);
    near.forEach((c, j) => { M.set(this.mem[c], j * TOK * 64); E.fill(0, j * TOK, (j + 1) * TOK); }); for (let t = 1; t <= KR; t++) { const q = i - dr * (KR + 1 - t); if (this.mem[q] && !near.includes(q)) { const a = KC + t - 1; M.set(this.mem[q], a * TOK * 64); E.fill(0, a * TOK, (a + 1) * TOK); } }
    const b = (KC + KR) * TOK, L = near.filter(c => (i - c) * dr >= 0); for (let d = 1; d < NP; d++) { const q = i - dr * d; if (this.ptr[q] && !near.includes(q)) L.push(q); } L.slice(0, NP).forEach((q, j) => { M.set(this.ptr[q], (b + 4 * j) * 64); E.fill(0, b + 4 * j, b + 4 * j + 4); });
    const r = await this.one(() => this.S.track.run({ feat: f.feat, s1: f.s1, s0: f.s0, mem: this.t(M, [1, BANK, 64]), valid: this.t(E, [1, 1, BANK]) })), m = Float32Array.from(floats(r.mask.data)); this.ptr[i] = r.ptr.data.slice(); this.mem[i] = r.newmem.data.slice(); this.drop(r); return m;
  }

  // -------------------------------------------- the clip
  lib() { return this.M ||= import('./vendor/mediabunny.js'); }
  async open(file) {
    this.stop(); this.file = file; this.zip = null; this.full = []; this.crops = []; this.masks = []; this.edits = {}; this.crop = null; this.box = null; this.wait = []; this.forget();
    if (Array.isArray(file) || /\.zip$/i.test(file.name || '')) return this.openStills(file);
    const M = await this.lib(); let inp, tr; try { inp = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }); tr = await inp.getPrimaryVideoTrack(); } catch (e) { throw fail('This file couldn’t be read. Try an MP4 or MOV straight from your phone.', e); }
    if (!tr) throw fail('There is no video in this file.'); if (!await tr.canDecode()) throw fail(/prores|ap4/i.test(await (tr.getCodecParameterString?.() ?? '') || '') || tr.codec == null ? 'This browser can’t open ProRes. Export the clip as H.264 or HEVC, or as a PNG sequence with transparency.' : 'This browser can’t open this video format. Try an MP4 with H.264.');
    this.tr = tr; this.t0 = await tr.getFirstTimestamp(); this.dur = await tr.computeDuration() - this.t0; this.w = await (tr.getDisplayWidth?.() ?? tr.displayWidth); this.h = await (tr.getDisplayHeight?.() ?? tr.displayHeight); let fps = 30; try { fps = (await tr.computePacketStats(90)).averagePacketRate || 30; } catch { } let clear = false; try { clear = await tr.canBeTransparent(); } catch { } this.clear = clear;
    return { w: this.w, h: this.h, dur: this.dur, fps, clear, sound: !!await inp.getPrimaryAudioTrack() };
  }
  /* PNG sequence, loose files or a ZIP, already cut out */
  async openStills(x) {
    let L; if (Array.isArray(x)) L = x.map(f => ({ name: f.name, get: async () => f })); else { const b = new Uint8Array(await x.arrayBuffer()), v = new DataView(b.buffer); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw fail('This ZIP couldn’t be opened.'); let p = v.getUint32(e + 16, true); L = []; for (let n = v.getUint16(e + 10, true); n--;) { const meth = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl; L.push({ name, get: async () => { const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), d = b.subarray(s, s + cs); return meth ? new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : new Blob([d]); } }); } }
    L = L.filter(f => /\.(png|webp)$/i.test(f.name) && !/(^|\/)(__MACOSX|\.)/.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); if (!L.length) throw fail('No PNG frames in there.'); let b; try { b = await createImageBitmap(await L[0].get()); } catch (e) { throw fail('These frames couldn’t be read.', e); }
    this.zip = L; this.w = b.width; this.h = b.height; b.close(); this.clear = true; this.dur = L.length / 30; return { w: this.w, h: this.h, dur: this.dur, fps: 30, clear: true, stills: L.length, sound: false };
  }
  /* frames at the given times: draw(ctx, sx, sy, sw, sh, dw, dh) */
  async *frames(ts, idx) {
    if (this.zip) { for (const i of idx) { const b = await createImageBitmap(await this.zip[Math.min(i, this.zip.length - 1)].get()); yield (c, ...a) => c.drawImage(b, a[0], a[1], a[2], a[3], 0, 0, a[4], a[5]); b.close(); } return; }
    const M = await this.lib(); if (this.clear) { const sink = new M.CanvasSink(this.tr, { alpha: true }); let last; for await (const w of sink.canvasesAtTimestamps(ts)) { if (w) last = w.canvas; if (last) yield (c, ...a) => c.drawImage(last, a[0], a[1], a[2], a[3], 0, 0, a[4], a[5]); } return; }
    const sink = new M.VideoSampleSink(this.tr); let last; try { for await (const s of sink.samplesAtTimestamps(ts)) { if (s) { last?.close(); last = s; } if (last) yield (c, ...a) => last.draw(c, a[0], a[1], a[2], a[3], 0, 0, a[4], a[5]); } } finally { last?.close(); }
  }
  plan({ start = 0, len, fps }) { this.fps = fps; this.N = Math.max(2, Math.round(len * fps)); this.ts = Array.from({ length: this.N }, (_, i) => this.t0 + start + i / fps + .0004); if (this.zip) { this.i0 = Math.round(start * 30); this.ts = null; } this.full = []; this.crops = []; this.masks = []; this.edits = {}; this.wait = []; this.looks = null; this.past = []; this.rg++; this.forget(); }
  at(i) { return this.zip ? this.i0 + Math.round(i * 30 / this.fps) : i; }
  /* A few frames from the whole clip: who is in it, and where */
  async find(pick) {
    const g = this.gen, k = Math.min(this.N, 9), I = [...new Set(Array.from({ length: k }, (_, j) => Math.round(j * (this.N - 1) / Math.max(1, k - 1))))], z = Math.min(1, 1100 / Math.max(this.w, this.h)), W = Math.round(this.w * z), H = Math.round(this.h * z);
    if (!this.looks) { this.looks = []; let j = 0; for await (const d of this.frames(this.ts && I.map(i => this.ts[i]), I.map(i => this.at(i)))) { if (g !== this.gen) return null; const c = new OffscreenCanvas(W, H); d(c.getContext('2d'), 0, 0, this.w, this.h, W, H); this.looks.push({ i: I[j++], c, boxes: null }); this.say('find', { p: j / I.length * .5 }); } }
    if (this.clear) { this.crop = [0, 0, this.w, this.h]; return { crop: this.crop, people: 0 }; }
    if (!this.S.find) { const b = await get('cut/find.bin'), m = await get('cut/find.32.onnx'); if (!this.rt) await this.load(this.want || 's2'); this.S.find = await ort.InferenceSession.create(m, { executionProviders: ['wasm'], logSeverityLevel: 3, externalData: [{ path: 'find', data: unpack(b, 32) }] }); }
    for (const [j, l] of this.looks.entries()) { if (g !== this.gen) return null; l.boxes ||= await this.people(l.c); this.say('find', { p: .5 + (j + 1) / this.looks.length * .5 }); }
    // the main person: big, sure, in the middle; then the same one in the other frames
    const score = b => b.p * Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0)) * (1 - .6 * Math.abs((b.x0 + b.x1) / 2 - .5)), over = (a, b) => { const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return x > 0 && y > 0 ? x * y / Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)) : 0; };
    let best; for (const l of this.looks) for (const b of l.boxes) if (!best || score(b) > score(best.b)) best = { l, b }; if (!best) return { crop: null, people: 0 };
    const j0 = this.looks.indexOf(best.l); for (const dr of [1, -1]) { let last = best.b; for (let j = j0 + dr; j >= 0 && j < this.looks.length; j += dr) { const l = this.looks[j]; let c; for (const b of l.boxes) { const s = over(b, last) * score(b); if (s > 0 && (!c || s > c.s)) c = { b, s }; } l.me = c?.b; if (c) last = c.b; } } best.l.me = best.b;
    const U = { x0: 1, y0: 1, x1: 0, y1: 0 }; for (const l of this.looks) if (l.me) { U.x0 = Math.min(U.x0, l.me.x0); U.y0 = Math.min(U.y0, l.me.y0); U.x1 = Math.max(U.x1, l.me.x1); U.y1 = Math.max(U.y1, l.me.y1); } this.setCrop(U, .2, .08); return { crop: this.crop, people: Math.max(...this.looks.map(l => l.boxes.length)) };
  }
  setCrop(U, mx, my) { let w = (U.x1 - U.x0) * this.w, h = (U.y1 - U.y0) * this.h, x0 = U.x0 * this.w - w * mx - h * .04, x1 = U.x1 * this.w + w * mx + h * .04, y0 = U.y0 * this.h - h * my, y1 = U.y1 * this.h + h * my; const need = (y1 - y0) * .5 - (x1 - x0); if (need > 0) { x0 -= need / 2; x1 += need / 2; } x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); this.crop = [x0, y0, Math.min(this.w, Math.ceil(x1)) - x0, Math.min(this.h, Math.ceil(y1)) - y0]; }
  async people(c) {
    const n = 416, k = Math.min(n / c.width, n / c.height), o = new OffscreenCanvas(n, n), g = o.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#727272'; g.fillRect(0, 0, n, n); g.drawImage(c, 0, 0, Math.round(c.width * k), Math.round(c.height * k)); const d = g.getImageData(0, 0, n, n).data, N = n * n, A = new Float32Array(3 * N); for (let i = 0, p = 0; i < N; i++, p += 4) { A[i] = d[p + 2]; A[N + i] = d[p + 1]; A[2 * N + i] = d[p]; }
    const r = await this.one(() => this.S.find.run({ images: new ort.Tensor('float32', A, [1, 3, n, n]) })), v = r.output.data, B = []; let q = 0; for (const s of [8, 16, 32]) for (let y = 0; y < n / s; y++) for (let x = 0; x < n / s; x++, q += 85) { const p = v[q + 4] * v[q + 5]; if (p < .3) continue; const cx = (v[q] + x) * s, cy = (v[q + 1] + y) * s, w = Math.exp(v[q + 2]) * s, h = Math.exp(v[q + 3]) * s, f = a => clamp(a, 0, 1); B.push({ p, x0: f((cx - w / 2) / k / c.width), x1: f((cx + w / 2) / k / c.width), y0: f((cy - h / 2) / k / c.height), y1: f((cy + h / 2) / k / c.height) }); }
    B.sort((a, b) => b.p - a.p); const out = []; for (const b of B) { const a = (b.x1 - b.x0) * (b.y1 - b.y0); if (!out.some(c => { const x = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0), y = Math.min(b.y1, c.y1) - Math.max(b.y0, c.y0), i = x > 0 && y > 0 ? x * y : 0; return i / (a + (c.x1 - c.x0) * (c.y1 - c.y0) - i) > .45; })) out.push(b); } return out;
  }
  /* Read the clip once: a small full frame and a sharper piece around the person */
  async read() {
    const g = ++this.rg, [x, y, w, h] = this.crop, z = Math.min(1, 1280 / Math.max(w, h)), W = Math.max(2, Math.round(w * z)), H = Math.max(2, Math.round(h * z)), zf = Math.min(1, 540 / Math.min(this.w, this.h)), FW = Math.round(this.w * zf), FH = Math.round(this.h * zf), a = new OffscreenCanvas(W, H), b = new OffscreenCanvas(FW, FH), ca = a.getContext('2d', { willReadFrequently: true }), cb = b.getContext('2d', { willReadFrequently: true }); this.cw = W; this.ch = H; this.say('plan', { n: this.N, fps: this.fps, w: this.w, h: this.h, crop: this.crop, cw: W, ch: H, fw: FW, fh: FH, clear: this.clear }); let i = 0;
    for await (const d of this.frames(this.ts, Array.from({ length: this.N }, (_, k) => this.at(k)))) {
      if (g !== this.rg) return; ca.clearRect(0, 0, W, H); d(ca, x, y, w, h, W, H); cb.clearRect(0, 0, FW, FH); d(cb, 0, 0, this.w, this.h, FW, FH); let m; if (this.clear) m = this.alpha(ca, W, H);
      const [p, q] = await Promise.all([a.convertToBlob({ type: 'image/jpeg', quality: .9 }), b.convertToBlob({ type: 'image/jpeg', quality: .82 })]); if (g !== this.rg) return; this.crops[i] = p; this.full[i] = q; for (const f of (this.wait[i] || [])) f(p); this.wait[i] = null; this.say('frame', { i, crop: p, full: q }); if (m) { this.masks[i] = m.m; this.say('mask', { i, m: m.m, w: m.w, h: m.h }); } i++; if (i % 4 === 0) await tick();
    }
    if (!i) throw fail('No frames could be read from this clip.'); if (i < this.N) { this.N = i; this.say('short', { n: i }); for (let k = i; k < this.wait.length; k++) for (const f of (this.wait[k] || [])) f(null); }
  }
  /* a clip that is already transparent brings its own mask */
  alpha(c, W, H) { const z = Math.min(1, 640 / Math.max(W, H)), w = Math.round(W * z), h = Math.round(H * z), o = this.ac ||= new OffscreenCanvas(1, 1); o.width = w; o.height = h; const k = o.getContext('2d', { willReadFrequently: true }); k.imageSmoothingQuality = 'high'; k.drawImage(c.canvas, 0, 0, w, h); const d = k.getImageData(0, 0, w, h).data, m = new Int8Array(w * h); for (let i = 0; i < m.length; i++) { const a = clamp(d[i * 4 + 3] / 255, .002, .998); m[i] = clamp(Math.round(Math.log(a / (1 - a)) / 1.6 * LG), -127, 127); } return { m, w, h }; }
  have(i) { return this.crops[i] || new Promise(r => (this.wait[i] ||= []).push(r)); }

  // -------------------------------------------- finding and following
  /* The best frame to start from is the one where the model is most sure of what it sees */
  async first() {
    const g = this.gen, [x, y, w, h] = this.crop, L = this.looks.filter(l => l.me); let best; const N = this.ep === 'webgpu' ? 9 : 3, step = Math.max(1, Math.ceil(L.length / N));
    for (let j = 0; j < L.length; j += step) {
      const l = L[j], kx = l.c.width / this.w, ky = l.c.height / this.h; if (g !== this.gen) return; this.cx.drawImage(l.c, x * kx, y * ky, w * kx, h * ky, 0, 0, this.n, this.n); const f = await this.encode(), b = l.me, q = [(b.x0 * this.w - x) / w, (b.y0 * this.h - y) / h, (b.x1 * this.w - x) / w, (b.y1 * this.h - y) / h], r = await this.ask(f, [[q[0], q[1], 2], [q[2], q[3], 3]]); this.one(() => this.drop(f)); if (!best || r.iou[0] > best.iou) best = { iou: r.iou[0], i: l.i, q }; this.say('find', { p: 1, look: (j + step) / L.length });
    }
    return best;
  }
  async guess(i, q) {                                            // person in the box q, plus what they hold
    const f = await this.feats(i), w = this.m, box = [[q[0], q[1], 2], [q[2], q[3], 3]], hints = [...box], r = await this.ask(f, box); let m = r.m[0]; const inb = p => { const x = (p % w + .5) / w, y = ((p / w | 0) + .5) / w; return x > q[0] + .02 && x < q[2] - .02 && y > q[1] + .01 && y < q[3] - .01; }, wide = p => { const x = (p % w + .5) / w, y = ((p / w | 0) + .5) / w; return x > q[0] - .03 && x < q[2] + .03 && y > q[1] - .03 && y < q[3] + .03; };
    const on = new Uint8Array(w * w); let core = 0; for (let p = 0; p < on.length; p++) if (inb(p)) { core++; on[p] = m[p] <= 0 && m[p] > -3 ? 1 : 0; } const thin = new Uint8Array(w * w); for (let p = w + 1; p < w * w - w - 1; p++) thin[p] = on[p] && on[p - 1] && on[p + 1] && on[p - w] && on[p + w] ? 1 : 0;
    const A = parts(thin, w, w), order = A.area.map((a, k) => [a, k + 1]).sort((a, b) => b[0] - a[0]).slice(0, 7);
    for (const [a, id] of order) { if (a < Math.max(3, core * .0005)) break; const own = new Float32Array(w * w); for (let k = 0; k < own.length; k++) own[k] = A.lab[k] === id ? 1 : 0; const near = grow(own, w, w, 2), far = grow(near, w, w, 1); let ring = 0, held = 0; for (let k = 0; k < own.length; k++) if (far[k] && !near[k]) { ring++; if (m[k] > 0) held++; } if (held < ring * .55) continue; const p = deepest(A.lab, id, w, w), x = (p % w) / w, y = (p / w | 0) / w, t = (await this.ask(f, [...hints, [x, y, 1]], m)).m[0]; let add = 0, leak = 0, lost = 0, all = 0, s = 0; for (let k = 0; k < t.length; k++) { if (t[k] > 0 && m[k] <= 0) { add++; if (!wide(k)) leak++; } if (m[k] > 0) { all++; if (t[k] <= 0) lost++; } if (A.lab[k] === id) s += t[k]; } if (s / a > .4 && leak < add * .05 && lost < all * .05) { for (let k = 0; k < t.length; k++) if (t[k] > m[k]) m[k] = t[k]; hints.push([x, y, 1]); } }
    dust(m, w, w); this.firm(m); return m;
  }
  /* a thing in the arms that was in the figure a moment ago and has now become doubtful, not gone: keep it. p: the mask one frame earlier */
  hold(m, p) {
    const w = this.m, n = w * w, e = Math.round(w / 128), dim = new Uint8Array(n); let on = new Uint8Array(n); for (let k = 0; k < n; k++) on[k] = dim[k] = m[k] <= 0 && m[k] > -4.5 ? 1 : 0; for (let q = 0; q < e; q++) { const o = new Uint8Array(n); for (let k = w + 1; k < n - w - 1; k++) o[k] = on[k] && on[k - 1] && on[k + 1] && on[k - w] && on[k + w] ? 1 : 0; on = o; } const A = parts(on, w, w); let put = 0;
    A.area.forEach((a, j) => { if (a < 3 * e * e) return; const own = new Float32Array(n); let was = 0; for (let k = 0; k < n; k++) if (A.lab[k] === j + 1) { own[k] = 1; if (p[k] > 0) was++; } if (was < a * .5) return; const near = grow(own, w, w, e + 1), far = grow(near, w, w, 1); let ring = 0, held = 0; for (let k = 0; k < n; k++) if (far[k] && !near[k]) { ring++; if (m[k] > 0 || p[k] > 0) held++; } if (held < ring * .6) return; for (let k = 0; k < n; k++) if (near[k] && dim[k] && (own[k] || p[k] > 0)) { m[k] = own[k] ? 4 : 2; put++; } });
    return put;
  }
  /* The model is often unsure in the middle of things (a page, a sleeve): such places would come out half transparent. Small doubtful
     holes are closed, the inside becomes solid, the outside empty, and only a narrow band along the edge stays soft */
  firm(m, p) {
    const w = this.m, n = w * w, u = w / 128, on = new Uint8Array(n); let all = 0, moved = 0; for (let k = 0; k < n; k++) if (m[k] > 0) all++; else on[k] = 1; const A = parts(on, w, w), sum = new Float32Array(A.area.length), was = new Float32Array(A.area.length), open = new Uint8Array(A.area.length); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const l = A.lab[y * w + x]; if (l) { sum[l - 1] += m[y * w + x]; if (p && p[y * w + x] > 0) was[l - 1]++; if (!x || !y || x === w - 1 || y === w - 1) open[l - 1] = 1; } }
    for (let k = 0; k < n; k++) { const l = A.lab[k] - 1; if (l >= 0 && !open[l] && A.area[l] < all * .02 && (p ? was[l] > A.area[l] * .5 && sum[l] / A.area[l] > -4 : A.area[l] < all * .008 && sum[l] / A.area[l] > -1.3)) { m[k] = 2.5; moved++; } }
    const D = s => { const d = new Float32Array(n); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const k = y * w + x; d[k] = (m[k] > 0) !== s ? 0 : Math.min(x ? d[k - 1] : 99, y ? d[k - w] : 99) + 1; } for (let y = w - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const k = y * w + x; if (d[k]) d[k] = Math.min(d[k], (x < w - 1 ? d[k + 1] : 99) + 1, (y < w - 1 ? d[k + w] : 99) + 1); } return d; }, I = D(true), O = D(false);
    for (let k = 0; k < n; k++) { if (I[k]) { const a = I[k] / u, f = a >= 3.4 ? 6 : a >= 2.4 ? 3 : a >= 1.6 ? 1.6 : 0; if (m[k] < f) { if (a >= 3.4 && m[k] < 1.4) moved++; m[k] = f; } } else { const a = O[k] / u, f = a >= 6 ? -6 : a >= 4 ? -3.4 : 0; if (f && m[k] > f) m[k] = f; } } return moved;
  }
  put(i, m) { const b = pack8(m); this.masks[i] = b; this.say('mask', { i, m: b, w: this.m, h: this.m }); }
  /* follow the figure from frame i to both ends. With "old" masks around, stop as soon as nothing changes any more */
  async follow(i, m, calm) {
    const g = this.gen, N = this.N; this.mem = {}; this.ptr = {}; this.cond = []; await this.seed(i, m); { const s = [this.mem[i], this.ptr[i]], r = await this.step(i, 1); [this.mem[i], this.ptr[i]] = s; for (let p = 0; p < r.length; p++) if ((r[p] > 0) !== (m[p] > 0)) r[p] = m[p] > 0 ? Math.max(m[p], 1.5) : Math.min(m[p], -1.5); this.firm(r, m); m = r; } this.put(i, m); let done = 1; const t0 = performance.now();
    for (const dr of [1, -1]) {
      let quiet = 0, old1; for (let k = i + dr; k >= 0 && k < this.N; k += dr) {
        if (g !== this.gen) return false; if (!await this.have(k)) break; let r = await this.step(k, dr); if (g !== this.gen) return false; const e = this.edits[k]; if (!e && (old1 = open8(this.masks[k - dr]), this.hold(r, old1) + this.firm(r, old1)) > this.m / 6) await this.seed(k, r, true); if (e) { for (let p = 0; p < r.length; p++) if (e[p]) r[p] = e[p] > 0 ? Math.max(r[p], e[p] / LG) : Math.min(r[p], e[p] / LG); await this.seed(k, r); }
        const old = this.masks[k]; this.put(k, r); done++; const far = k - dr * (KR + 2); if (!this.cond.includes(far)) delete this.mem[far]; const old2 = k - dr * (NP + 2); if (!this.cond.includes(old2)) delete this.ptr[old2]; this.say('cut', { p: done / N, i: k, left: (performance.now() - t0) / done * (N - done) / 1000 });
        if (calm && old) { quiet = same(old, this.masks[k]) > .9965 ? quiet + 1 : 0; if (quiet >= 10) { done += dr > 0 ? this.N - 1 - k : k; break; } }
      } if (dr > 0) { const keep = this.cond.includes(i) ? { m: this.mem[i], p: this.ptr[i] } : null; this.mem = {}; this.ptr = {}; this.cond = [i]; this.mem[i] = keep.m; this.ptr[i] = keep.p; }
    }
    return true;
  }
  boxAt(i) { const l = this.looks.filter(l => l.me).reduce((a, b) => Math.abs(b.i - i) < Math.abs(a.i - i) ? b : a), b = l.me, [x, y, w, h] = this.crop; return [(b.x0 * this.w - x) / w, (b.y0 * this.h - y) / h, (b.x1 * this.w - x) / w, (b.y1 * this.h - y) / h]; }
  /* the whole automatic run */
  async auto() {
    const g = this.gen, rd = this.read(); rd.catch(() => { }); if (this.clear) { await rd; return { ok: true }; } const b = await this.first(); if (g !== this.gen) return null; if (!b) { await rd; return { ok: false }; } const m = await this.guess(b.i, b.q); if (g !== this.gen) return null; this.edits = {}; this.past = []; this.start = b.i; const ok = await this.follow(b.i, m); await rd; return ok ? { ok: true, i: b.i } : null;
  }
  // -------------------------------------------- corrections
  /* what is under the finger on its own */
  async alone(f, x, y, box) { const r = await this.ask(f, box ? [[box[0], box[1], 2], [box[2], box[3], 3]] : [[x, y, 1]]), w = this.m, p = clamp(y * w | 0, 0, w - 1) * w + clamp(x * w | 0, 0, w - 1); if (box) return r.m[0]; let b = -1; for (let k = 1; k < 4; k++) if (r.m[k][p] > 0 && (b < 0 || r.iou[k] > r.iou[b])) b = k; return b < 0 ? (r.m[0][p] > 0 ? r.m[0] : null) : r.iou[b] > .55 || r.m[0][p] <= 0 ? r.m[b] : r.m[0]; }
  async peek(i, x, y) { const f = await this.feats(i), m = await this.alone(f, x, y); return m ? { m: pack8(m) } : null; }
  /* one touch: add or remove what is there. The answer is the new mask of this frame */
  async tap(i, x, y, add, box) {
    const f = await this.feats(i), w = this.m, cur = this.masks[i] ? open8(this.masks[i]) : new Float32Array(w * w).fill(-8), at = clamp(y * w | 0, 0, w - 1) * w + clamp(x * w | 0, 0, w - 1); let out = null; const size = a => a.reduce((s, v) => s + (v > 0), 0), was = size(cur);
    if (add) {
      if (was && !box) { const r = (await this.ask(f, [[x, y, 1]], cur)).m[0]; let lost = 0, plus = 0; for (let k = 0; k < r.length; k++) { if (cur[k] > 0 && r[k] <= 0) lost++; if (cur[k] <= 0 && r[k] > 0) plus++; } if (r[at] > 0 && lost < was * .1 && plus > 3 && plus < Math.max(was * .8, w * w * .02)) out = cur.map((v, k) => Math.max(v, r[k])); }
      if (!out) { const o = await this.alone(f, x, y, box); if (o) out = cur.map((v, k) => Math.max(v, o[k])); }
    } else {
      const o = await this.alone(f, x, y, box); let inside = 0, all = 0; if (o) for (let k = 0; k < o.length; k++) if (o[k] > 0) { all++; if (cur[k] > 0) inside++; }
      if (o && inside && inside < was * .6) { const b = grow(o, w, w, 1); out = cur.map((v, k) => b[k] > 0 ? Math.min(v, -Math.max(b[k], 2)) : v); }
      else { const r = (await this.ask(f, [[x, y, 0]], cur)).m[0], on = new Uint8Array(w * w); for (let k = 0; k < on.length; k++) on[k] = cur[k] > 0 && r[k] <= 0 ? 1 : 0; const A = parts(on, w, w), id = A.lab[at]; if (id && A.area[id - 1] < was * .6) out = cur.map((v, k) => A.lab[k] === id ? Math.min(v, r[k], -2) : v); }
    }
    if (!out) return null; dust(out, w, w); this.firm(out, out); this.edit(i, cur, out); this.put(i, out); return { m: this.masks[i] };
  }
  edit(i, a, b) { const e = this.edits[i] ? this.edits[i].slice() : new Int8Array(a.length); for (let k = 0; k < a.length; k++) if ((a[k] > 0) !== (b[k] > 0)) e[k] = clamp(Math.round(b[k] * LG), -127, 127) || (b[k] > 0 ? 8 : -8); this.edits = { ...this.edits, [i]: e }; }
  /* painted by hand: e is a map, above 0 in, below 0 out */
  async paint(i, e, spread) { for (let k = Math.max(0, i - spread); k <= Math.min(this.N - 1, i + spread); k++) { const c = this.masks[k]; if (!c) continue; const cur = open8(c), out = cur.slice(); for (let p = 0; p < out.length; p++) if (e[p]) out[p] = e[p] > 0 ? Math.max(out[p], e[p] / LG) : Math.min(out[p], e[p] / LG); if (this.S.enc && !this.clear) this.edit(k, cur, out); const b = pack8(out); this.masks[k] = b; this.say('mask', { i: k, m: b, w: this.dims(b)[0], h: this.dims(b)[1] }); } }
  /* carry the correction of frame i through the clip */
  async carry(i) { const m = open8(this.masks[i]), old = this.edits; this.edits = {}; for (const k in old) if (+k !== i) this.edits[k] = old[k]; const ok = await this.follow(i, m, true); this.edits = old; return ok; }
  /* start again with another person or thing */
  async pick(i, x, y, box) {
    const g = this.gen, full = await createImageBitmap(this.full[i]); this.cx.drawImage(full, 0, 0, this.n, this.n); const f = await this.encode(), w = this.m, at = clamp(y * w | 0, 0, w - 1) * w + clamp(x * w | 0, 0, w - 1); let r, who, k = 0;
    // a touch on a person means the whole person, with what they hold
    if (!box && this.S.find) { const c = new OffscreenCanvas(full.width, full.height); c.getContext('2d').drawImage(full, 0, 0); const A = b => (b.x1 - b.x0) * (b.y1 - b.y0), b = (await this.people(c)).filter(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1).sort((a, b) => A(a) - A(b))[0]; if (b) { r = await this.ask(f, [[b.x0, b.y0, 2], [b.x1, b.y1, 3]]); if (r.m[0][at] > -1) who = b; } } full.close();
    if (!who) r = await this.ask(f, box ? [[box[0], box[1], 2], [box[2], box[3], 3]] : [[x, y, 1]]); this.one(() => this.drop(f)); if (!box && !who) { k = 1; for (let j = 1; j < 4; j++) if (r.m[j][at] > 0 && r.m[j].reduce((a, v) => a + (v > 0), 0) > (r.m[k][at] > 0 ? r.m[k].reduce((a, v) => a + (v > 0), 0) : 0) && r.iou[j] > .5) k = j; if (r.iou[0] > r.iou[k] && r.m[0][at] > 0) k = 0; }
    const M = r.m[k], U = who ? { x0: who.x0, y0: who.y0, x1: who.x1, y1: who.y1 } : { x0: 1, y0: 1, x1: 0, y1: 0 }; if (!who) for (let p = 0; p < M.length; p++) if (M[p] > 0) { const X = p % w / w, Y = (p / w | 0) / w; U.x0 = Math.min(U.x0, X); U.x1 = Math.max(U.x1, X + 1 / w); U.y0 = Math.min(U.y0, Y); U.y1 = Math.max(U.y1, Y + 1 / w); } if (U.x1 <= U.x0) return null;
    let L = { ...U }; for (const l of this.looks || []) { let c; for (const b of l.boxes || []) { const ix = Math.min(b.x1, L.x1) - Math.max(b.x0, L.x0), iy = Math.min(b.y1, L.y1) - Math.max(b.y0, L.y0), s = ix > 0 && iy > 0 ? ix * iy / ((b.x1 - b.x0) * (b.y1 - b.y0)) : 0; if (s > .5 && (!c || s > c.s)) c = { b, s }; } if (c) { L.x0 = Math.min(L.x0, c.b.x0); L.y0 = Math.min(L.y0, c.b.y0); L.x1 = Math.max(L.x1, c.b.x1); L.y1 = Math.max(L.y1, c.b.y1); } }
    this.setCrop(L, .45, .2); this.crops = []; this.wait = []; this.masks = []; this.edits = {}; this.past = []; this.start = i; this.forget(); const rd = this.read(); rd.catch(() => { }); const [cx, cy, cw, ch] = this.crop, q = [(U.x0 * this.w - cx) / cw, (U.y0 * this.h - cy) / ch, (U.x1 * this.w - cx) / cw, (U.y1 * this.h - cy) / ch], tx = (x * this.w - cx) / cw, ty = (y * this.h - cy) / ch, F = await this.feats(i); if (g !== this.gen) return null; const s = who ? null : await this.ask(F, box ? [[q[0], q[1], 2], [q[2], q[3], 3]] : [[q[0], q[1], 2], [q[2], q[3], 3], [tx, ty, 1]]), ok = await this.follow(i, who ? await this.guess(i, q) : dust(s.m[0], w, w)); await rd; return ok ? { ok: true, i } : null;
  }
  /* steps back: masks are never changed in place, so a step is only a list of references */
  mark() { this.past.push({ m: this.masks.slice(), e: this.edits }); if (this.past.length > 30) this.past.shift(); return this.past.length; }
  undo() { const s = this.past.pop(); if (!s) return 0; this.edits = s.e; s.m.forEach((m, i) => { if (m && m !== this.masks[i]) { this.masks[i] = m; const [w, h] = this.dims(m); this.say('mask', { i, m, w, h }); } }); this.masks = s.m; return this.past.length; }
  dims(m) { if (this.clear) { const z = Math.min(1, 640 / Math.max(this.cw, this.ch)); return [Math.round(this.cw * z), Math.round(this.ch * z)]; } const n = Math.round(Math.sqrt(m.length)); return [n, n]; }
  /* the same cut with a finer or a quicker model, corrections included */
  async again(size) {
    const g = this.gen, old = this.m, M = this.masks, E = this.edits; await this.load(size); if (g !== this.gen) return null; const n = this.m, fit = (a, hard) => { const o = new Int8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = Math.max(0, Math.min(old - 1.001, (x + .5) / n * old - .5)), Y = Math.max(0, Math.min(old - 1.001, (y + .5) / n * old - .5)); if (hard) { o[y * n + x] = a[Math.round(Y) * old + Math.round(X)]; continue; } const i = X | 0, j = Y | 0, p = j * old + i, u = X - i, v = Y - j; o[y * n + x] = (a[p] * (1 - u) + a[p + 1] * u) * (1 - v) + (a[p + old] * (1 - u) + a[p + old + 1] * u) * v; } return o; };
    if (old !== n) { this.masks = M.map(m => m && fit(m)); this.edits = {}; for (const k in E) this.edits[k] = fit(E[k], true); } this.past = []; const s = this.start || 0, m = open8(this.masks[s]), B = [1, 1, 0, 0]; for (let p = 0; p < m.length; p++) if (m[p] > 0) { const x = p % n / n, y = (p / n | 0) / n; B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.max(B[2], x + 1 / n); B[3] = Math.max(B[3], y + 1 / n); }
    if (B[2] > B[0]) { const r = (await this.ask(await this.feats(s), [[B[0], B[1], 2], [B[2], B[3], 3]], m)).m[0], keep = same(r, m) > .85, e = this.edits[s]; for (let p = 0; p < m.length; p++) { if (keep && !(m[p] > 0 && r[p] < 0 && r[p] > -2)) m[p] = r[p]; if (e?.[p]) m[p] = e[p] / LG; } dust(m, n, n); } const ok = await this.follow(s, m); return ok ? this.about() : null;
  }
  stop() { this.gen++; this.rg++; }
}

// ---------------------------------------------------------------- messages
export function connect(post) {
  const C = new Cutter((ev, d) => post({ ev, ...d }));
  return async ({ id, op, a = [] }) => { try { if (op === 'stop') { C.stop(); return post({ id, r: true }); } if (['auto', 'carry', 'pick', 'find', 'tap', 'paint', 'undo', 'again', 'halt'].includes(op)) C.gen++; if (op === 'halt') return post({ id, r: true }); if (op === 'want') { C.want = a[0]; return post({ id, r: true }); } const r = await C[op](...a); post({ id, r: r === undefined ? null : r }); } catch (e) { console.error(e); post({ id, err: e.user || 'Something went wrong while cutting. Try again.', raw: String(e?.cause || e) }); } };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { const f = connect(m => self.postMessage(m)); self.onmessage = e => f(e.data); self.postMessage({ ev: 'ready', gpu: !!navigator.gpu }); }
