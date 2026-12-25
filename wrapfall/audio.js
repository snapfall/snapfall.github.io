/* Sounds of the fall. Everything is synthesised, nothing is sampled. The same buffers feed the preview and the exported video. */
const SR = 48000, rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let bank, live, out, clipNode;
const buf = (len, fn) => { const a = new Float32Array(len * SR | 0); fn(a); let m = 1e-4; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; i++) a[i] *= .9 / m; return a; };
/* a small body: a few ringing modes and a grain of noise at the moment of the touch */
const knock = (seed, modes, noise, len = .22) => buf(len, a => { const r = rng(seed); let lp = 0; const M = modes.map(([f, d, g]) => [f * (.97 + r() * .06), d * (.9 + r() * .2), g, r() * 6.28]); for (let n = 0; n < a.length; n++) { const t = n / SR, w = r() * 2 - 1; lp += noise[1] * (w - lp); let v = lp * Math.exp(-t * noise[2]) * noise[0]; for (const [f, d, g, p] of M) v += Math.sin(6.2832 * f * t * (1 + .04 * Math.exp(-t * 90)) + p * .1) * Math.exp(-t * d) * g; a[n] = v * Math.min(1, t * 2600); } });
function make() {
  const five = f => [1, 2, 3, 4, 5].map(f);
  bank = {
    matte: five(i => knock(i * 7, [[190, 62, .8], [420, 95, .35]], [.9, .16, 120])), satin: five(i => knock(i * 11, [[560, 70, .7], [1180, 110, .4], [2300, 190, .16]], [.6, .4, 260])),
    candy: five(i => knock(i * 13, [[1250, 90, .6], [2680, 140, .4], [4300, 240, .2]], [.5, .7, 520])), jelly: five(i => knock(i * 17, [[240, 34, 1], [130, 40, .5]], [.18, .1, 90], .26)),
    pearl: five(i => knock(i * 19, [[1750, 60, .6], [3300, 90, .35], [5200, 150, .18]], [.35, .8, 700])), chrome: five(i => knock(i * 23, [[2100, 17, .5], [3370, 22, .4], [5480, 34, .25], [7900, 60, .1]], [.3, .9, 800], .42)),
    soft: five(i => knock(i * 29, [[150, 75, .7]], [1, .09, 85]))                                         // on hair, skin and clothes
  };
}
const cache = new WeakMap(), node = (ctx, type, i) => { if (!bank) make(); let c = cache.get(ctx); if (!c) cache.set(ctx, c = {}); const k = type + i; if (!c[k]) { const d = bank[type][i]; c[k] = ctx.createBuffer(1, d.length, SR); c[k].copyToChannel(d, 0); } return c[k]; };
/* e: { v: strength 0..1, s: size 0..1, x: -1..1, on: touched the figure, n: number } */
function play(ctx, dst, e, when, set) {
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = node(ctx, e.on ? 'soft' : set.type in (bank || (make(), bank)) ? set.type : 'satin', e.n * 7 % 5); s.playbackRate.value = (1.35 - .6 * e.s) * (.93 + (e.n * 37 % 13) / 90); g.gain.value = Math.pow(e.v, 1.4) * set.drops / 100 * .5; s.connect(g);
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = e.x * .6; g.connect(p); p.connect(dst); } else g.connect(dst); s.start(when);
}
const master = ctx => { const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 6; c.attack.value = .002; c.release.value = .1; c.connect(ctx.destination); return c; };
export const Sound = {
  unlock() { if (!live) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; live = new A({ sampleRate: SR }); out = master(live); } if (live.state !== 'running') live.resume().catch(() => { }); },
  get on() { return !!live && live.state === 'running'; },
  fire(e, set) { if (this.on) play(live, out, e, live.currentTime, set); },
  tick() { if (this.on) play(live, out, { v: .5, s: .4, x: 0, n: 3 }, live.currentTime, { type: 'candy', drops: 70 }); },
  /* the clip's own sound during the preview */
  clip(buffer, at, vol) { this.hush(); if (!this.on || !buffer || !vol) return; const s = live.createBufferSource(), g = live.createGain(); s.buffer = buffer; s.loop = true; g.gain.value = vol / 100; s.connect(g); g.connect(out); s.start(0, at % buffer.duration); clipNode = s; },
  hush() { try { clipNode?.stop(); } catch { } clipNode = null; },
  async decode(file, from, len) {                                                                // the wanted piece of the clip's sound
    const M = await import('./vendor/mediabunny.js'), inp = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }), tr = await inp.getPrimaryAudioTrack(); if (!tr || !await tr.canDecode()) return null; const t0 = from + await tr.getFirstTimestamp(), o = new AudioBuffer({ length: Math.ceil(len * SR), numberOfChannels: 2, sampleRate: SR }); let any = false;
    const oc = new OfflineAudioContext(2, o.length, SR); for await (const w of new M.AudioBufferSink(tr).buffers(t0, t0 + len)) { const s = oc.createBufferSource(); s.buffer = w.buffer; s.connect(oc.destination); const at = w.timestamp - t0; s.start(Math.max(0, at), Math.max(0, -at)); any = true; } return any ? await oc.startRendering() : null;
  },
  async render(evs, seconds, set, clip) { const o = new OfflineAudioContext(2, Math.max(1, Math.ceil(seconds * SR)), SR), m = master(o); if (set.on) for (const e of evs) play(o, m, e, e.t, set); if (clip && set.clip) { const s = o.createBufferSource(), g = o.createGain(); s.buffer = clip; s.loop = true; g.gain.value = set.clip / 100; s.connect(g); g.connect(m); s.start(0); } return o.startRendering(); }
};
