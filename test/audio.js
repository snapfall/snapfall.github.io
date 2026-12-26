/* All sounds are synthesised, nothing is sampled. The same buffers feed live playback and the video export. */
const Sound = (() => {
  const SR = 48000;
  let bank, live, out;
  const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  function buf(len, fn) { const a = new Float32Array(len * SR | 0); fn(a); return a; }
  function make() {
    const tick = [0, 1, 2].map(i => buf(0.05, a => {
      const r = rng(11 + i), f = 2350 + i * 170;
      for (let n = 0; n < a.length; n++) { const t = n / SR;
        a[n] = (r() * 2 - 1) * Math.exp(-t * 1500) * 0.55 + Math.sin(6.283 * f * t) * Math.exp(-t * 330) * 0.3 +
          Math.sin(6.283 * 760 * t) * Math.exp(-t * 190) * 0.3; } }));
    const paper = (len, seed, up) => buf(len, a => {
      const r = rng(seed); let lo = 0, bp = 0, cr = 0;
      for (let n = 0; n < a.length; n++) {
        const x = n / a.length, t = n / SR, env = up ? Math.pow(x, 1.6) * Math.min(1, (1 - x) * 14) : Math.min(1, x * 22) * Math.pow(1 - x, 2.1);
        const fc = 700 + 4200 * (up ? x : 1 - x) , g = 2 * Math.sin(Math.PI * fc / SR), w = r() * 2 - 1;
        lo += g * bp; const hi = w - lo - 0.75 * bp; bp += g * hi;
        if (r() < 0.0032) cr = (r() * 2 - 1) * 1.5;                   // crackle of the plastic sleeve
        cr *= 0.965;
        const flap = 0.72 + 0.28 * Math.sin(6.283 * (34 + 20 * x) * t);
        a[n] = (bp * 0.42 * flap + cr * w * 0.5) * env;
      } });
    const land = [0, 1, 2].map(i => buf(0.16, a => {
      const r = rng(71 + i); let lp = 0;
      for (let n = 0; n < a.length; n++) { const t = n / SR, w = r() * 2 - 1; lp += 0.28 * (w - lp);
        a[n] = Math.sin(6.283 * (128 - 260 * t + i * 9) * t) * Math.exp(-t * 42) * 0.5 + lp * Math.exp(-t * 95) * 1.1 + w * Math.exp(-t * 420) * 0.25; } }));
    bank = { tick, out: [1, 2, 3].map(i => paper(0.26, i * 7, false)), in: [4, 5, 6].map(i => paper(0.2, i * 7, true)), land };
  }
  const cache = new WeakMap();
  function node(ctx, type, i) {
    if (!bank) make();
    let c = cache.get(ctx); if (!c) cache.set(ctx, c = {});
    const key = type + i;
    if (!c[key]) { const d = bank[type][i]; c[key] = ctx.createBuffer(1, d.length, SR); c[key].copyToChannel(d, 0); }
    return c[key];
  }
  const PAN = { tick: 0.35, out: 0.3, in: 0.15, land: -0.05 }, GAIN = { tick: 0.6, out: 0.85, in: 0.5, land: 0.7 };
  function play(ctx, dst, e, when, set) {
    const vol = e.type === 'tick' ? set.click : set.paper;
    if (!vol) return;
    const i = e.n % 3, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = node(ctx, e.type, i);
    s.playbackRate.value = (e.type === 'tick' ? 1 : 1 + Math.min(0.9, e.r / 32)) * (0.95 + ((e.n * 37) % 11) / 100);
    g.gain.value = GAIN[e.type] * vol / 100 * (e.type === 'tick' ? 1 : 1 / (1 + e.r / 14));
    s.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = PAN[e.type]; g.connect(p); p.connect(dst); } else g.connect(dst);
    s.start(when);
  }
  function master(ctx) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; c.ratio.value = 5; c.attack.value = 0.002; c.release.value = 0.08; c.connect(ctx.destination); return c; }
  return {
    unlock() {
      if (!live) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; live = new A({ sampleRate: SR }); out = master(live); }
      if (live.state !== 'running') live.resume().catch(() => {});
    },
    fire(evs, set) { if (live && live.state === 'running' && set.on) for (const e of evs) play(live, out, e, live.currentTime, set); },
    async render(evs, seconds, set) {
      const o = new OfflineAudioContext(2, Math.max(1, Math.ceil(seconds * SR)), SR), m = master(o);
      for (const e of evs) play(o, m, e, e.n * DT, set);
      return o.startRendering();
    }
  };
})();
