'use strict';
const $ = i => document.getElementById(i), el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const TOUCH = matchMedia('(pointer:coarse)').matches, CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const MAXPRINTS = TOUCH ? 90 : 150, MAXPHOTOS = TOUCH ? 30 : 60;

/* ---------- film stocks: p = slider defaults, t = colour science (dye crosstalk, density range, curve per layer) ---------- */
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], film = (name, p, t) => ({ name, p: { amount: 100, exp: 0, con: 0, sat: 0, warm: 0, tint: 0, fade: 0, flash: 0, vig: 0, soft: 0, glow: 0, grain: 0, chem: 0, ...p }, t: { m: I3, blk: [0, 0, 0], wht: [1, 1, 1], mid: [0, 0, 0], gam: [1, 1, 1], sh: [0, 0, 0], hi: [0, 0, 0], ...t } });
const FILMS = {
  original: film('Original', { amount: 0 }),
  seventy: film('Seventy', { sat: 24, warm: 10, vig: 26, soft: 40, glow: 34, grain: 26, chem: 14 },
    { m: [1.07, -.03, -.04, .01, 1.01, -.02, -.02, .12, .9], blk: [.05, .085, .092], wht: [.965, .955, .895], mid: [-.38, -.4, -.26], gam: [.98, 1, .9], sh: [-.02, .022, .034], hi: [.016, .01, -.022] }),
  sixhundred: film('Six Hundred', { sat: 8, vig: 34, soft: 52, glow: 30, grain: 42, flash: 28, chem: 10 },
    { m: [1.08, -.02, -.06, .05, .93, .02, .04, .03, .93], blk: [.095, .06, .092], wht: [.955, .925, .91], mid: [-.52, -.34, -.38], gam: [1.12, 1.16, 1.02], sh: [.026, -.012, .036], hi: [.02, -.004, -.012] }),
  peel: film('Peel', { sat: -6, vig: 16, soft: 28, glow: 16, grain: 22, chem: 18 },
    { m: [.95, .06, -.01, .02, .97, .01, .01, .09, .9], blk: [.065, .11, .128], wht: [.955, .95, .88], mid: [-.42, -.46, -.36], gam: [.92, .86, .78], sh: [-.026, .02, .036], hi: [.02, .014, -.03] }),
  flash: film('Party Flash', { sat: 14, warm: -6, vig: 52, soft: 46, glow: 52, grain: 46, flash: 92, chem: 6 },
    { m: [1.1, -.05, -.05, .02, .97, .01, .02, .04, .94], blk: [.045, .048, .066], wht: [.975, .955, .94], mid: [-.44, -.38, -.36], gam: [1.3, 1.3, 1.2], sh: [.01, .0, .024], hi: [.012, 0, -.006] }),
  mono: film('Mono', { vig: 32, soft: 40, glow: 34, grain: 52, flash: 16, chem: 20 },
    { mono: true, blk: [.074, .069, .064], wht: [.94, .925, .885], mid: [-.42, -.42, -.42], gam: [1.16, 1.16, 1.16], sh: [.006, .002, -.004], hi: [.01, .004, -.012] }),
  expired: film('Expired', { sat: -10, warm: 14, fade: 26, vig: 24, soft: 60, glow: 40, grain: 50, chem: 82 },
    { m: [1.02, .03, -.05, .04, .92, .04, .06, .1, .84], blk: [.15, .085, .115], wht: [.965, .895, .775], mid: [-.45, -.3, -.2], gam: [.88, .84, .74], sh: [.034, -.01, .02], hi: [.02, .0, -.045] })
};
const FILM_SL = [['amount', 'Strength', 0], ['exp', 'Exposure', -100], ['con', 'Contrast', -100], ['sat', 'Colour', -100], ['warm', 'Warmth', -100], ['tint', 'Tint', -100], ['fade', 'Faded blacks', 0], ['flash', 'Flash', 0], ['vig', 'Vignette', 0], ['soft', 'Lens softness', 0], ['glow', 'Glow', 0], ['grain', 'Grain', 0], ['chem', 'Chemistry', 0]];
const FINISH = {
  clean: ['Clean', { color: '#f6f5f1', paper: 22, dust: 0, age: 0, wear: 0, rough: 0 }], scan: ['Scanned', { color: '#f2f0e9', paper: 92, dust: 42, age: 14, wear: 16, rough: 0 }],
  cream: ['Aged', { color: '#f3ecdc', paper: 80, dust: 30, age: 78, wear: 30, rough: 0 }], worn: ['Handled', { color: '#ece7dc', paper: 100, dust: 78, age: 46, wear: 96, rough: 8 }],
  neg: ['Peeled', { color: '#efece2', paper: 90, dust: 40, age: 26, wear: 34, rough: 62 }], black: ['Black', { color: '#171718', paper: 60, dust: 26, age: 0, wear: 14, rough: 0 }],
  pink: ['Rose', { color: '#f2b9c4', paper: 40, dust: 10, age: 0, wear: 6, rough: 0 }], sky: ['Sky', { color: '#a9cbe6', paper: 40, dust: 10, age: 0, wear: 6, rough: 0 }]
};
const FONTS = [['Reenie Beanie', 1.35], ['Nothing You Could Do', .82], ['Caveat', 1.08], ['Marck Script', 1], ['Bad Script', .86], ['Homemade Apple', .72], ['Rock Salt', .66], ['Permanent Marker', .84]];
const PRESETS = {
  photos: {
    slow: ['Slow Swing', 'Calm, back and forth', 'swing', .5, { dur: .8, flex: 55, tumble: 22, gloss: 80 }],
    pop: ['Pop Out', 'Jumps at you, then settles', 'beat', 1.2, { dur: .5, flex: 60, tumble: 28, gloss: 65, jump: 100 }],
    beat: ['On the Beat', 'One print per beat, 100 BPM', 'beat', .6, { dur: .4, flex: 70, tumble: 34, gloss: 60 }],
    double: ['Double Tap', 'Two quick, then a pause', 'double', .42, { dur: .38, flex: 75, tumble: 40, gloss: 70 }],
    deal: ['Deal In', 'Prints land one by one', 'deal', .42, { dur: .62, flex: 65, tumble: 46, gloss: 75 }, { mess: 26 }],
    rush: ['Speed Up', 'Slow start, wild finish', 'rush', .42, { dur: .6, flex: 80, tumble: 40, gloss: 70 }],
    brake: ['Lucky Stop', 'Spins fast, stops on the last', 'brake', .34, { dur: .5, flex: 70, tumble: 36, gloss: 80 }],
    float: ['Float', 'Dreamy, long flight', 'loop', .85, { dur: 1.35, flex: 95, tumble: 14, gloss: 90, recoil: 60 }],
    toss: ['Toss', 'Prints tumble and flip', 'loop', .36, { dur: .85, flex: 60, tumble: 100, gloss: 65 }, { mess: 55 }],
    rewind: ['Rewind', 'Forward, then snaps back', 'rewind', .46, { dur: .55, flex: 70, tumble: 30, gloss: 70 }],
    scratch: ['DJ Scratch', 'Jumpy, for a strong hook', 'scratch', .17, { dur: .42, flex: 80, tumble: 34, gloss: 60 }]
  },
  wheel: {
    shelf: ['Bookshelf', 'Out, a look, back in', 'beat', .95, { dur: .62 }],
    pop: ['Pop Out', 'Jumps at you, then settles', 'beat', 1.35, { dur: .55, recoil: 80, jump: 100 }],
    browse: ['Browse', 'There and back, calm', 'swing', .8, { dur: .75, gloss: 55 }],
    fortune: ['Wheel of Fortune', 'Spins, slows, picks one', 'brake', .42, { dur: .5, recoil: 85 }],
    wave: ['Shock Wave', 'Heavy landings, big ripple', 'beat', 1.1, { dur: .55, recoil: 100, tumble: 20 }, { space: 44 }],
    duo: ['Double Pick', 'Two quick, then a pause', 'double', .62, { dur: .45, recoil: 70 }],
    drum: ['Drum', 'Fast spin, prints flicker', 'loop', .3, { dur: .4, flex: 60, recoil: 50 }],
    back: ['Roll Back', 'Forward, then spins home', 'rewind', .8, { dur: .55 }]
  },
  video: {
    clean: ['Clean Loop', 'Easiest to read', 'loop', 4 / 60, { dur: .42, flex: 45, tumble: 18, gloss: 45, recoil: 25, steady: true }],
    boom: ['Boomerang', 'Forward, then back', 'bounce', 4 / 60, { dur: .42, flex: 45, tumble: 18, gloss: 45, recoil: 25, steady: true }],
    flip: ['Flipbook', 'Slower, more handmade', 'loop', 6 / 60, { dur: .55, flex: 85, tumble: 30, gloss: 60, recoil: 55, steady: true }, { mess: 22 }],
    freeze: ['Freeze Frame', 'Stops in the middle', 'stopgo', 4 / 60, { dur: .5, flex: 55, tumble: 24, gloss: 70, recoil: 40, steady: true }],
    remix: ['Remix', 'Plays like a DJ loop', 'scratch', 4 / 60, { dur: .4, flex: 60, tumble: 26, gloss: 55, recoil: 40, steady: true }],
    throw: ['Card Throw', 'Prints fly over the picture', 'loop', 9 / 60, { dur: .4, flex: 75, tumble: 34, gloss: 60, recoil: 60, steady: false }]
  }
};
const MODES = [['swing', 'Swing', 'Goes to the last print and back, slowing down at both ends.'], ['loop', 'Loop', 'Always forward at one speed. After the last print comes the first.'], ['bounce', 'Back and forth', 'To the end and back at one speed.'], ['beat', 'Beat', 'Each print stands still, then changes quickly.'], ['double', 'Double', 'Two quick changes, then a pause.'], ['once', 'Once', 'One pass, then holds on the last print.'], ['deal', 'Deal in', 'Starts from the last print, the others land on top.'], ['rush', 'Speed up', 'Starts slowly and gets faster.'], ['brake', 'Slow down', 'Starts fast, does one extra lap and slows to a stop.'], ['rewind', 'Rewind', 'Forward, a short pause, then fast back to the start.'], ['stopgo', 'Freeze', 'Plays, freezes for a moment, plays on.'], ['scratch', 'Scratch', 'Jumps back and forth like a DJ on a record.']];
const BACK = [['White', 'solid', '#ffffff', '#ffffff'], ['Chalk', 'paper', '#eceae4', '#ffffff'], ['Butter', 'solid', '#f5dd6b', '#ffffff'], ['Cherry', 'solid', '#b3121d', '#ffffff'], ['Ink', 'solid', '#0f0f10', '#ffffff'], ['Cloud', 'radial', '#ffffff', '#c9ccd0'], ['Dusk', 'linear', '#f7c6a3', '#7f9ed1'], ['Rosy', 'linear', '#ffe3e3', '#e58fa0'],
  ['Notebook', 'dots', '#f6f5f1', '#8e8c86'], ['Grid', 'grid', '#ffffff', '#b9c6d8'], ['Gingham', 'gingham', '#ffffff', '#d23a3a'], ['Checker', 'checker', '#ffffff', '#111111'], ['Deckchair', 'stripes', '#ffffff', '#7fb2dd'], ['Kraft', 'paper', '#c9a982', '#ffffff'], ['Green screen', 'solid', '#00d640', '#ffffff']];
const STACK = { size: 57, space: 40, angle: 66, persp: 13, depth: 5, mess: 14, thick: 55, shadow: 50, px: 5, py: 24, dir: 'right', endless: true }, MOTION = { dur: 0.52, flex: 60, tumble: 28, gloss: 55, recoil: 100, steady: false, jump: 0 };
const WHEEL = { size: 56, space: 30, curve: 62, turn: 77, roll: 0, gap: 45, persp: 46, depth: 10, mess: 0, thick: 85, shadow: 45, px: 0, py: 74, lift: -24, smile: false, endless: true };
const YEAR = new Date(Date.now() - 75 * 864e5).getFullYear();    // recaps are still about last year until mid March
const TITLE = { on: true, text: `My ${YEAR} in photos`, font: 'Geist Thin', size: 92, color: 'auto', look: 'plain', align: 'center', caps: false, behind: false, x: 50, y: 9, tilt: 0, space: 0, line: 105 };
const IDEAS = [`My ${YEAR} in photos`, `${YEAR} recap`, `${YEAR}, month by month`, `Places I met in ${YEAR}`, `Best of ${YEAR}`, `Dear ${YEAR}, thank you`];
const DEF = {
  layout: 'deck', title: { photos: { ...TITLE }, video: { ...TITLE, on: false, text: `Best of ${YEAR}` } },
  mode: 'photos', film: { id: 'sixhundred', ...FILMS.sixhundred.p },
  frame: { fmt: 'square', finish: 'scan', border: 100, radius: 12, ...FINISH.scan[1] },
  cap: { font: 'Reenie Beanie', size: 100, color: '#1d2430', tilt: -2, x: 0, y: 0, dates: true, fmt: 'day' }, vtext: 'may i have this dance?',
  stack: { photos: { ...STACK }, video: { ...STACK, mess: 6 }, wheel: { ...WHEEL } },
  motion: { photos: { ...MOTION }, video: { ...MOTION, dur: .42, tumble: 20, recoil: 30, steady: true }, wheel: { arc: true, dur: .62, flex: 40, tumble: 12, gloss: 42, recoil: 60, jump: 0 } },
  auto: { photos: { preset: 'slow', mode: 'swing', every: .5, jump: 0, edited: false }, video: { preset: 'clean', mode: 'loop', every: 4 / 60, edited: false }, wheel: { preset: 'shelf', mode: 'beat', every: .95, jump: 0, edited: false } },
  bg: { type: 'solid', c1: '#ffffff', c2: '#ffffff', angle: 0, scale: 25, blur: 0, dim: 0 },
  dial: { show: true, style: 'ruler', count: true, finger: false, x: 94, y: 45, len: 44, ink: 'auto' },
  snd: { on: true, click: 80, paper: 80 }, out: { ratio: '9:16', res: 1080, fps: 60, blur: 50, safe: false },
  vid: { start: 0, len: 2.5, fps: 15, crop: { x: .42, y: .42, z: 1.08 } }
};
const merge = (d, s) => { const o = Array.isArray(d) ? [...d] : { ...d }; for (const k in s || {}) if (k in d) o[k] = d[k] && typeof d[k] === 'object' ? merge(d[k], s[k]) : typeof d[k] === typeof s[k] ? s[k] : d[k]; return o; };
const fresh = () => structuredClone(DEF);               // always a copy: editing settings must never touch the defaults
const KEY = 'snapfall-test'; let S; try { S = merge(fresh(), JSON.parse(localStorage.getItem(KEY))); } catch { S = fresh(); }
/* settings group: the two photo layouts and video each keep their own stack, motion and auto play */
const LK = () => S.mode === 'video' ? 'video' : S.layout === 'wheel' ? 'wheel' : 'photos', Ti = () => S.title[S.mode], St = () => S.stack[LK()], Mo = () => S.motion[LK()], view = () => ({ ...S, stack: St(), motion: Mo() });
let clr = null;                                          // set while the whole deck leaves or arrives
if (!FILMS[S.film.id]) S.film = { ...DEF.film }; if (!FORMATS[S.frame.fmt]) S.frame = { ...DEF.frame }; if (S.bg.type === 'image') S.bg = fresh().bg; S.mode = 'photos';
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { if (demoRun) return save(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }, 400); };

/* ---------- media ---------- */
let uid = 1, ver = 1; const deck = { photos: [], video: [] }, demo = { photos: true, video: true };
const items = () => deck[S.mode], cur = () => { const n = items().length; return n ? items()[((sim.idx % n) + n) % n] : null; };
const mkItem = (bmp, o = {}) => ({ id: uid++, bmp, ver: 0, film: null, text: '', crop: { x: .5, y: .36, z: 1 }, ...o });
/* A date found in the photo becomes its caption (it.auto) until the user writes something else. No date: a pale "+ date" on the
   screen only (it.ask), never in the video */
const redate = it => { it.text = it.date && S.cap.dates ? dateText(it.date, S.cap.fmt) : ''; it.auto = true; it.ask = !it.date; };
const asks = it => S.mode === 'photos' && S.cap.dates && it.ask && !it.text && !exporting;
const fver = it => ver + '.' + it.ver + (asks(it) ? 'q' : '');
let toastT; function toast(m, ms = 4200) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); }
function busy(t, v) { $('busy').hidden = t == null; if (t != null) { $('busy').firstElementChild.textContent = t; $('busy').lastElementChild.value = v || 0; } }
const script = u => new Promise((r, j) => document.head.append(el('script', { src: u, onload: r, onerror: () => j(Error('load ' + u)) })));
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
    if (!/heic|heif/i.test(file.type + file.name)) throw e;
    if (!window.HeicTo) await script('vendor/heic-to.js');
    return createImageBitmap(await HeicTo({ blob: file, type: 'image/jpeg', quality: .93 }));
  }
}
function shrink(src, short, w = src.width, h = src.height) {
  const k = Math.min(1, short / Math.min(w, h)), c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); src.close?.(); return c;
}
const thumb = b => { const k = 120 / b.width, c = el('canvas', { width: 120, height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .7); };
async function addPhotos(files) {
  files = [...files].filter(f => /image|^$/.test(f.type) || /\.hei[cf]$/i.test(f.name)); if (!files.length) return;
  settle(); const room = demo.photos ? MAXPHOTOS : MAXPHOTOS - deck.photos.length; if (files.length > room) toast(room ? `The deck holds ${MAXPHOTOS} photos. Added the first ${room}.` : `The deck is full: ${MAXPHOTOS} photos. Remove some first.`); files = files.slice(0, room);
  const got = []; let bad = 0; stopAuto();
  for (let i = 0; i < files.length; i++) { busy(`Loading ${i + 1} of ${files.length}…`, i / files.length); try { const b = shrink(await decode(files[i]), TOUCH ? 900 : 1080), it = mkItem(b, { th: thumb(b), date: await whenTaken(files[i]) }); redate(it); got.push(it); } catch { bad++; } }
  busy(null); if (bad) toast(`${bad} file${bad > 1 ? 's' : ''} couldn’t be opened. Try JPG or PNG.`);
  if (!got.length) return; if (demo.photos) { ex.photos = deck.photos; deck.photos = got; demo.photos = false; } else deck.photos.push(...got); if (S.mode === 'photos') tab = 'media'; ex.tab = undefined;
  resetDeck(); render(); await intro();
  const none = got.filter(x => !x.date).length; if (!bad && S.cap.dates) toast(!none ? 'Dates added from your photos. Change them in Caption.' : none === got.length ? 'These photos have no date inside. Tap “+ date” on a print to add one, or leave it: it won’t be in the video.' : `${none} of ${got.length} photos ${none > 1 ? 'have' : 'has'} no date. Tap “+ date” to add one, or leave it: it won’t be in the video.`, none ? 9000 : 6000);
}
let vfile = null, vdur = 0, cutting = 0;
async function cutVideo(file) {
  settle(); const job = ++cutting; if (file) vfile = file; if (!vfile) return; stopAuto(); busy('Cutting the clip into prints…', 0);
  try {
    let out = []; const short = TOUCH ? 540 : 720;
    const plan = d => { vdur = d; const v = S.vid; v.len = Math.min(v.len, 10, d); v.start = Math.max(0, Math.min(v.start, d - v.len)); const n = Math.max(2, Math.min(MAXPRINTS, Math.round(v.len * v.fps))); return Array.from({ length: n }, (_, i) => v.start + i * v.len / n + .0005); };
    const push = c => { out.push(mkItem(c, { crop: S.vid.crop })); };
    try {
      if (!('VideoDecoder' in window)) throw 0;
      const M = await lib(), inp = new M.Input({ source: new M.BlobSource(vfile), formats: M.ALL_FORMATS }), tr = await inp.getPrimaryVideoTrack(); if (!tr || !await tr.canDecode()) throw 0;
      const t0 = await tr.getFirstTimestamp(), ts = plan(await tr.computeDuration() - t0).map(t => t + t0), dw = await (tr.getDisplayWidth?.() ?? tr.displayWidth), dh = await (tr.getDisplayHeight?.() ?? tr.displayHeight), k = Math.min(1, short / Math.min(dw, dh));
      const sink = new M.CanvasSink(tr, { width: Math.round(dw * k), height: Math.round(dh * k), fit: 'fill' }); let last;
      for await (const w of sink.canvasesAtTimestamps(ts)) { if (job !== cutting) return; if (w) last = w.canvas; if (last) push(last); busy(`Print ${out.length} of ${ts.length}…`, out.length / ts.length); }
      if (!out.length) throw 0;
    } catch (e) {                                       // older browsers: seek a <video>
      out = []; const v = el('video', { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(vfile) });
      await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(Error('video')); setTimeout(() => j(Error('timeout')), 15000); v.load(); });
      const ts = plan(v.duration); for (const t of ts) { if (job !== cutting) return; await new Promise(r => { const to = setTimeout(r, 1500); v.onseeked = () => { clearTimeout(to); r(); }; v.currentTime = t; }); push(shrink(v, short, v.videoWidth, v.videoHeight)); busy(`Print ${out.length} of ${ts.length}…`, out.length / ts.length); }
      URL.revokeObjectURL(v.src);
    }
    if (job !== cutting) return; deck.video = out; busy(null); resetDeck(); render(); if (!CALM && S.mode === 'video') demo.video ? startAuto() : await intro();
  } catch { if (job === cutting) { busy(null); toast('This clip couldn’t be read. Try an MP4 or MOV straight from your phone.'); } }
}
let libP; const lib = () => libP ||= import('./vendor/mediabunny.js');
let demoClip; const loadDemoClip = async () => { demoClip ||= await (await fetch('demo/clip.mp4')).blob(); return new File([demoClip], 'clip.mp4', { type: 'video/mp4' }); };

/* ---------- printing a job for the renderer ---------- */
const filmOf = it => (it && it.film) || S.film, texts = it => S.mode === 'video' ? S.vtext : it.text;
const inkC = el('canvas'), lumOf = h => { const [r, g, b] = hex(h); return .3 * r + .59 * g + .11 * b; };
function inkFor(text, F) {
  if (!text.trim()) return null; const c = S.cap, k = 6.4, W = inkC.width = Math.round(F.w * k), H = inkC.height = Math.round(F.h * k), g = inkC.getContext('2d'), m = FONTS.find(f => f[0] === c.font)?.[1] || 1;
  const lines = text.split('\n').slice(0, 3), bot = F.y + F.ih, chin = F.h - bot; let fs = Math.min(F.w * .115, Math.max(chin, 13) * .52) * c.size / 100 * m * k / (1 + (lines.length - 1) * .42); const lh = 1.02 / m * .86;
  const set = () => g.font = `${c.font === 'Caveat' ? 500 : 400} ${fs}px "${c.font}", cursive`; set(); const w = Math.max(...lines.map(l => g.measureText(l).width)), mx = W * .88; if (w > mx) { fs *= mx / w; set(); }
  g.translate(W / 2 + c.x / 100 * W / 2, (bot + chin / 2) * k - c.y / 100 * H * .9); g.rotate(c.tilt * Math.PI / 180); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000';
  lines.forEach((l, i) => g.fillText(l, 0, fs * (.26 / m + .06) + (i - (lines.length - 1) / 2) * fs * lh)); return inkC;
}
function job(it, o = {}) {
  const fr = { ...S.frame, ...o.frame }, F = FORMATS[fr.fmt], f = o.film || filmOf(it);
  return { bmp: it.bmp, crop: it.crop, fmt: F, film: { ...f, t: FILMS[f.id].t }, frame: fr, ink: o.noInk ? null : inkFor(asks(it) ? '+ date' : texts(it), F), inkColor: asks(it) ? (lumOf(fr.color) < .25 ? '#6f6d66' : '#b4b2aa') : lumOf(fr.color) < .25 && lumOf(S.cap.color) < .4 ? '#f1ede2' : S.cap.color, seed: S.mode === 'video' ? .21 : hash(it.id, 3), seedG: hash(it.id, 3), seedC: S.mode === 'video' ? .37 : hash(it.id, 5) };
}
const face = i => { const it = items()[i]; return R.face(it.id, fver(it), () => job(it)); };

/* ---------- playback ---------- */
let R, sim = mkSim(), acc = 0, last = 0, dirty = true, prev, mode = 'live', recOn = null, take = null, rp = 0, autoOn = false, ph = 0, abase = 0, N = 4, slow = 0, exporting = false;
const motion = Mo, touch = f => { if ($('toast').querySelector('button')) $('toast').classList.remove('on'); if (f) ver++; dirty = true; save(); };
function resetDeck() { if (autoOn && items().length < 2) stopAuto(); sim = mkSim(); prev = null; dirty = true; dropTake(); aria(); }
function dropTake() { take = null; if (mode === 'replay') { mode = 'live'; sim.p = false; } label(); }
const A = () => S.auto[LK()];
function startAuto() { const n = items().length; if (n < 2 || clr) return; stopDemo(); if (mode === 'replay') { dropTake(); sim.f = sim.idx; } mode = 'live'; autoOn = true; ph = 0; abase = Math.floor(sim.idx / n) * n; if (A().mode === 'loop') ph = sim.idx - abase; $('auto').setAttribute('aria-pressed', true); label(); }
function stopAuto() { autoOn = false; sim.p = ptr != null; $('auto').setAttribute('aria-pressed', false); sim.f = sim.idx; label(); }
let ptr = null, grab = null;
function tick1() {
  const n = items().length;
  if (mode === 'replay') {
    if (rp === 0) { sim = cloneSim(take.init); prev = null; take.i = 0; }
    while (take.i < take.track.length && take.track[take.i][0] <= rp) { const e = take.track[take.i++];[, sim.f, sim.p, sim.fx, sim.fy] = e; }
    if (++rp > take.steps + 150) rp = 0;
  } else {
    if (autoOn) { const C = cycleOf(A().mode, n), hold = 1.5 / A().every; ph += DT / A().every; if (C.shot && ph > C.len + hold) { if (recOn) { stopRec(); return; } ph = 0; abase = Math.floor(sim.idx / n) * n; } else if (recOn && !C.shot && ph >= C.len && recOn.steps * DT > 5) { stopRec(); return; } sim.f = abase + autoPos(A().mode, ph, n); sim.p = true; sim.fx = -1; }
    if (recOn) { const l = recOn.track[recOn.track.length - 1], e = [recOn.steps, sim.f, sim.p, sim.fx, sim.fy]; if (!l || e.some((v, i) => i && v !== l[i])) recOn.track.push(e); recOn.steps++; if (recOn.steps * DT >= 60) stopRec(); }
  }
  stepSim(sim, motion());
}
const inkOf = () => { if (S.dial.ink !== 'auto') return S.dial.ink; const l = h => { const [r, g, b] = hex(h); return .3 * r + .59 * g + .11 * b; }; const b = S.bg, v = b.type === 'image' ? bgLum * (1 - b.dim / 100) : b.type === 'solid' || b.type === 'paper' ? l(b.c1) : b.type === 'dots' || b.type === 'grid' ? l(b.c1) : (l(b.c1) + l(b.c2)) / 2; return v > .42 ? '#0b0b0b' : '#ffffff'; };
let bgLum = 1, lastIdx = -1, panT;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (exporting || !R || !R.W) return;
  slow = slow * .93 + (dt > .024 ? 1 : 0) * .07; if (slow > .55 && N > 1) { N = N > 2 ? 2 : 1; slow = .2; }
  { const L = items(); if (L.length && L.length <= (R.max || 30) - 2) for (let i = 0; i < L.length; i++) { const e = R.pool.get(L[i].id); if (!e || e.ver !== fver(L[i])) { face(i); break; } } }   // print ahead, one per frame, so nothing hitches in flight
  const mv = clr || mode === 'replay' || recOn || isMoving(sim); if (!mv && !dirty) { acc = 0; return; }
  if (clr) { acc = 0; dirty = false; return showStep(t); }
  const a = prev || poseOf(sim); acc += dt; while (acc >= DT) { tick1(); acc -= DT; }
  if (sim.ev.length) { Sound.fire(sim.ev.splice(0).slice(-6), S.snd); }
  const b = poseOf(sim); prev = b; const n = items().length, ink = inkOf(); syncTitle(R.W, R.H, ink); R.draw(a, b, (sim.cards.size || sim.am > .3) && !dirty ? N : 1, view(), face, n); dirty = false;
  over.g.clearRect(0, 0, over.c.width, over.c.height); layText(over.g, over.c.width, over.c.height, ink, true); drawDial(over.g, over.c.width, over.c.height, b, S, n, ink);
  if (recOn) $('rec').lastElementChild.textContent = (recOn.steps * DT).toFixed(1) + ' s';
  if (sim.idx !== lastIdx) { lastIdx = sim.idx; aria(); clearTimeout(panT); panT = setTimeout(() => { if (['media', 'film', 'caption'].includes(tab) && S.mode === 'photos' && !recOn && !autoOn && mode === 'live' && !clr && ptr == null && !$('panel').matches(':active')) render(); }, 260); }
}
const titleC = el('canvas'); let titleKey = '', tbox = null, tdrag = null;
/* text behind the prints is a texture in the scene, text in front is drawn over the picture */
function syncTitle(W, H, ink) { const t = Ti(), k = t.on && t.behind && t.text.trim() ? JSON.stringify(t) + W + H + ink + document.fonts.size + fontTick : ''; if (k === titleKey) return; titleKey = k; if (!k) return R.setText(null); titleC.width = W; titleC.height = H; drawTitle(titleC.getContext('2d'), W, H, t, ink); R.setText(titleC); }
let fontTick = 0; document.fonts.addEventListener('loadingdone', () => { fontTick++; dirty = true; });
function layText(g, W, H, ink, live) {
  const t = Ti(); tbox = live ? null : tbox; if (!t.on || !t.text.trim()) return; const b = t.behind ? (live ? drawTitle(document.createElement('canvas').getContext('2d'), W, H, t, ink) : null) : drawTitle(g, W, H, t, ink); if (!live) return; tbox = b;
  if (tab !== 'text' || recOn || mode === 'replay') return; g.save(); g.strokeStyle = g.fillStyle = ink; g.lineWidth = Math.max(1, W / 540); if (tdrag && t.x === 50) g.fillRect(W / 2, 0, g.lineWidth, H); g.translate(b.x, b.y); g.rotate(b.a); g.setLineDash([W / 90, W / 90]); g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); g.setLineDash([]); const k = W / 34; g.fillRect(b.w / 2 - k / 2, b.h / 2 - k / 2, k, k); g.restore();
}
const inTitle = (x, y) => { const b = tbox, W = over.c.width, H = over.c.height; if (!b) return null; const dx = x * W - b.x, dy = y * H - b.y, c = Math.cos(-b.a), s = Math.sin(-b.a), u = dx * c - dy * s, v = dx * s + dy * c, p = W / 22; return Math.abs(u - b.w / 2) < p && Math.abs(v - b.h / 2) < p ? 'size' : Math.abs(u) < b.w / 2 + p / 2 && Math.abs(v) < b.h / 2 + p / 2 ? 'move' : null; };
const over = { c: $('over') }; over.g = over.c.getContext('2d');
function aria() { const n = items().length, o = over.c; o.setAttribute('aria-valuemax', n); o.setAttribute('aria-valuenow', n ? ((sim.idx % n) + n) % n + 1 : 0); $('empty').hidden = n > 0; $('empty').lastElementChild.textContent = S.mode === 'video' ? 'Choose a clip' : 'Choose photos'; $('hint').hidden = !n; }
const RATIO = { '9:16': 16 / 9, '4:5': 1.25, '1:1': 1, '4:3': .75 };
/* On a phone these sections zoom in on the print. All others show the whole frame, exactly as it will be exported */
const CLOSE = new Set(['media', 'film', 'frame', 'caption']);
function fit() {
  if (!R || exporting) return; const v = $('view'), cs = getComputedStyle(v), w = v.clientWidth - parseFloat(cs.paddingLeft) * 2, h = v.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), r = RATIO[S.out.ratio], peek = CLOSE.has(tab) && matchMedia('(max-width:820px) and (min-height:521px), (max-width:559px)').matches ? 1.36 : 1, W = Math.max(60, Math.floor(Math.min(w, h * peek / r))), H = Math.floor(W * r), st = $('stage').style; st.width = W + 'px'; st.height = H + 'px'; let dy = 0; if (peek > 1 && H > h) { const T0 = Ti(), room = (H - h) / 2; dy = H * .05; if (T0.on && T0.text.trim() && tbox && over.c.height) { const y = tbox.y / over.c.height * H, k = Math.abs(tbox.h * Math.cos(tbox.a) / over.c.height * H / 2) + Math.abs(tbox.w * Math.sin(tbox.a) / over.c.height * H / 2) + 14; if (y < H * .5) dy = Math.max(dy, room - (y - k)); else dy = Math.min(dy, H - room - (y + k)); } dy = Math.max(-room, Math.min(room, dy)); }
  st.transform = dy ? `translateY(${Math.round(dy)}px)` : '';
  const d = Math.min(window.devicePixelRatio || 1, 1080 / W, TOUCH ? 2.5 : 2); R.size(Math.round(W * d), Math.round(H * d)); over.c.width = R.W; over.c.height = R.H; $('stage').classList.toggle('wide', r < 1); $('safe').hidden = !(S.out.safe && S.out.ratio === '9:16'); dirty = true;
}

/* ---------- dial input ---------- */
const span = () => { const n = items().length; return { n, base: Math.floor(sim.idx / n) * n, L: S.dial.len / 100, y0: (S.dial.y - S.dial.len / 2) / 100 }; };
function handOver() { if (autoOn) stopAuto(); if (mode === 'replay') { mode = 'live'; sim.p = false; sim.f = Math.round(sim.idx); $('rec').classList.remove('on'); label(); } $('hint').classList.add('off'); }
function dragText(e) { const r = over.c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, t = Ti(), d = tdrag; if (d.hit === 'size') t.size = Math.round(Math.max(20, Math.min(400, d.os * Math.hypot((x - t.x / 100) * r.width, (y - t.y / 100) * r.height) / d.d0))); else { t.x = Math.round(Math.max(0, Math.min(100, d.ox + (x - d.x) * 100)) * 10) / 10; t.y = Math.round(Math.max(0, Math.min(100, d.oy + (y - d.y) * 100)) * 10) / 10; if (Math.abs(t.x - 50) < 1.6) t.x = 50; } touch(false); }
function moveTo(e) {
  const b = over.c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height, s = span(); if (!s.n) return; sim.fx = Math.max(0, Math.min(1, x)); sim.fy = Math.max(0, Math.min(1, y));
  const m = s.n - 1; let v = grab.abs ? grab.base + (y - s.y0) / s.L * m : LK() === 'wheel' ? grab.f - (x - grab.x) * 5.5 : grab.f + (y - grab.y) / s.L * m; if (!grab.abs && LK() === 'wheel' && St().endless) { sim.f = v; return; } sim.f = Math.max(grab.base, Math.min(grab.base + m, v));
}
over.c.addEventListener('pointerdown', e => {
  Sound.unlock(); if (ptr != null || exporting || clr) return; { const r = over.c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, hit = inTitle(x, y); if (hit && !recOn && tab === 'text') { ptr = e.pointerId; over.c.setPointerCapture(ptr); const t = Ti(); tdrag = { hit, x, y, ox: t.x, oy: t.y, os: t.size, d0: Math.hypot((x - t.x / 100) * r.width, (y - t.y / 100) * r.height) || 1 }; dirty = true; return; } } if (!items().length) return; handOver(); ptr = e.pointerId; over.c.setPointerCapture(ptr); const b = over.c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height, s = span(), dx = Math.abs(x - S.dial.x / 100 + .03) * b.width;
  grab = { abs: S.dial.show && dx < Math.max(40, b.width * .11), x, y, f: sim.idx, base: s.base, text: !recOn && inTitle(x, y), chin: !recOn && onChin(x, y), px: e.clientX, py: e.clientY }; sim.p = true; moveTo(e);
});
over.c.addEventListener('pointermove', e => { if (ptr == null && tab === 'text') over.c.style.cursor = { move: 'move', size: 'nwse-resize' }[inTitle((e.offsetX) / over.c.clientWidth, e.offsetY / over.c.clientHeight)] || ''; else if (tdrag && e.pointerId === ptr) dragText(e); else if (e.pointerId === ptr) moveTo((e.getCoalescedEvents?.() || []).pop() || e); });
// panels open a moment after the tap, or its click would land in the panel that has just opened
const up = e => { if (e.pointerId !== ptr) return; ptr = null; if (tdrag) { tdrag = null; dirty = true; render(true); return; } sim.p = false; if (grab.text && Math.hypot(e.clientX - grab.px, e.clientY - grab.py) < 7) { sim.f = grab.f; setTimeout(() => { tab = 'text'; render(); }, 60); return; } if (grab.chin && !grab.abs && Math.hypot(e.clientX - grab.px, e.clientY - grab.py) < 7) { sim.f = sim.idx; dirty = true; setTimeout(() => { tab = 'caption'; render(); }, 60); return; } if (!grab.abs && LK() === 'wheel' && St().endless) { sim.f = Math.round(sim.f); return; } sim.f = Math.round(Math.max(grab.base, Math.min(grab.base + items().length - 1, sim.f))); }; over.c.addEventListener('pointerup', up); over.c.addEventListener('pointercancel', up);
let wh = 0; over.c.addEventListener('wheel', e => { e.preventDefault(); handOver(); wh += e.deltaY * (e.deltaMode ? 16 : 1); while (Math.abs(wh) > 46) { nudge(Math.sign(wh)); wh -= Math.sign(wh) * 46; } }, { passive: false });
function nudge(d) { const n = items().length; if (!n) return; const v = Math.round(sim.f) + d; sim.f = St().endless ? v : Math.max(0, Math.min(n - 1, v)); }
function goTo(i) { handOver(); const n = items().length; sim.f = Math.floor(sim.idx / n) * n + i; }
over.c.addEventListener('keydown', e => { const n = items().length, k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 5, PageUp: -5 }[e.key]; if (k) { Sound.unlock(); handOver(); nudge(k); } else if (e.key === 'Home') goTo(0); else if (e.key === 'End') goTo(n - 1); else return; e.preventDefault(); });
addEventListener('keydown', e => { if (e.target.closest('input,textarea,button,dialog') || e.metaKey || e.ctrlKey) return; if (e.key === 'r') $('rec').click(); if (e.key === ' ') { e.preventDefault(); $('auto').click(); } });

/* ---------- record & export ---------- */
function label() { const r = $('rec'); r.classList.toggle('on', !!recOn); if (!recOn) r.lastElementChild.textContent = take ? 'Record again' : 'Record'; $('exp').disabled = !!recOn || items().length < 2; }
$('auto').onclick = () => { skip(); if (clr) return; Sound.unlock(); $('hint').classList.add('off'); if (autoOn) stopAuto(); else { startAuto(); if (tab !== 'auto') { tab = 'auto'; render(); fit(); } } };
$('rec').onclick = () => {
  skip(); Sound.unlock(); stopDemo(); if (exporting || clr) return; if (recOn) return stopRec(); if (items().length < 2) return toast('Add at least 2 photos first.');
  const wasAuto = autoOn; $('hint').classList.add('off'); mode = 'live'; const i = sim.idx, n = items().length; take = null; sim = mkSim(); if (!wasAuto) { const k = ((i % n) + n) % n; sim.idx = sim.f = sim.q = sim.h = k; } prev = null; autoOn = false; if (wasAuto) startAuto();
  recOn = { init: cloneSim(sim), track: [], steps: 0 }; label();
};
function stopRec() {
  const t = recOn; recOn = null; if (t.steps < 60) { label(); return; }
  if (autoOn) stopAuto(); t.steps += Math.round((Mo().dur * .9 + .15) / DT);                  // let the last print land
  const l = t.track[t.track.length - 1]; if (l && l[2]) t.track.push([t.steps - Math.round((Mo().dur * .9 + .1) / DT), Math.round(l[1]), false, -1, -1]);
  take = t; mode = 'replay'; rp = 0; label(); toast('Take saved. You can still change film, frame and backdrop.');
}
/* A take without a hand: one full pass of the chosen move, warmed up so that loops are seamless */
function autoTake() {
  const n = items().length, { mode: md, every } = A(), C = cycleOf(md, n), T = C.len * every, reps = C.shot ? 1 : Math.max(1, Math.min(Math.ceil(5 / T), Math.floor(58 / T) || 1)), s = mkSim(), at = p => autoPos(md, p, n);
  s.f = s.idx = s.q = s.h = Math.round(at(0)); const run = (steps, from, rec) => { for (let i = 0; i < steps; i++) { s.f = at(from + i * DT / every); s.p = true; s.fx = -1; if (rec) rec.push([i, s.f, true, -1, -1]); stepSim(s, Mo()); s.ev.length = 0; } };
  const len = Math.round(T * reps / DT); let from = 0; if (!C.shot) { run(Math.round(T / DT), 0); if (/loop|beat|double|stopgo/.test(md)) from = C.len; } const init = cloneSim(s), track = []; run(Math.min(len + (C.shot ? Math.round(1.5 / DT) : 0), 60 / DT), from, track);
  return { init, track, steps: track.length, auto: true };
}
const autoSecs = () => { const n = items().length, C = cycleOf(A().mode, n), T = C.len * A().every; return C.shot ? T + 1.5 : T * Math.max(1, Math.min(Math.ceil(5 / T), Math.floor(58 / T) || 1)); };
let liked = false, asked = false; try { liked = localStorage.getItem(KEY + '-liked') === '1'; } catch { }
$('exp').onclick = () => { skip(); stopDemo(); if (exporting || clr || recOn || items().length < 2) return; Sound.unlock(); if (liked || asked) return go(); asked = true; $('follow').classList.remove('on'); $('ltext').textContent = 'This tool is free. If you like it, a follow would make my day.'; $('love').showModal(); };
const pop = () => { const f = $('follow'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); Sound.fire([{ n: 1, type: 'tick', r: 0 }, { n: 2, type: 'land', r: 0 }], S.snd); };
$('follow').onclick = () => { liked = true; try { localStorage.setItem(KEY + '-liked', '1'); } catch { } pop(); $('ltext').textContent = 'Thank you! Your video is waiting for you here.'; const back = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', back); if ($('love').open) setTimeout(pop, 250); } }; document.addEventListener('visibilitychange', back); };
$('lgo').onclick = () => { $('love').close(); go(); }; $('lclose').onclick = () => $('love').close();
const go = () => exportTake().catch(e => { console.error(e); endExport(); if (take?.auto) dropTake(); toast(e.user || 'The export stopped. Close other tabs and try again.', 7000); });
let blobOut, urlOut; const endExport = () => { exporting = false; for (const i of ['panel', 'tabs', 'bar']) $(i).inert = false; busy(null); $('blank').hidden = true; fit(); prev = null; };
async function exportTake(o = {}) {
  if (exporting) return; const own = take; if (!take) take = autoTake(); const wasAuto = !own; stopAuto(); if (tab && getComputedStyle($('full')).display !== 'none') { tab = null; render(); fit(); } $('toast').classList.remove('on'); $('blank').hidden = !items().some(asks); exporting = true; for (const i of ['panel', 'tabs', 'bar']) $(i).inert = true; busy('Preparing…', 0); const M = await lib(), rt = RATIO[S.out.ratio], W = Math.round(S.out.res / Math.min(1, rt) / 2) * 2, H = Math.round(W * rt / 2) * 2, fps = S.out.fps, spf = 240 / fps, frames = o.frames || Math.ceil(take.steps / spf), evs = [];
  const q = new M.Quality({ bitrate: Math.round(W * H * fps * .17) }), codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, quality: q });
  if (!codec) throw Object.assign(Error('codec'), { user: 'This browser can’t make video files. Open the page in Safari 16.4+ or Chrome.' });
  const feed = (s, n, from, i) => { while (i.v < take.track.length && take.track[i.v][0] <= n) { const e = take.track[i.v++];[, s.f, s.p, s.fx, s.fy] = e; } stepSim(s, V.motion); }, V = view();
  let s = cloneSim(take.init), i = { v: 0 }; s.n = 0; for (let n = 0; n < frames * spf; n++) feed(s, n, 0, i); evs.push(...s.ev);
  const out = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() }), cv = el('canvas', { width: W, height: H }), g = cv.getContext('2d', { alpha: false }), vs = new M.CanvasSource(cv, { codec, quality: q, keyFrameInterval: 1 }); out.addVideoTrack(vs, { frameRate: fps });
  let as = null; if (S.snd.on) { try { if (!await M.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 })) (await import('./vendor/aac-encoder.js')).registerAacEncoder(); as = new M.AudioBufferSource({ codec: 'aac', quality: new M.Quality({ bitrate: 192000 }) }); out.addAudioTrack(as); } catch (e) { console.warn(e); as = null; } }
  await out.start(); if (as) { await as.add(await Sound.render(evs, frames / fps, S.snd)); as.close(); }
  await document.fonts.ready; R.size(W, H); syncTitle(W, H, inkOf()); s = cloneSim(take.init); s.n = 0; i = { v: 0 }; const ink = inkOf(), sh = S.out.blur / 100, blurN = p => { let v = 0; for (const c of p.cards.values()) v = Math.max(v, Math.abs(c[1])); for (const c of p.jm.values()) v = Math.max(v, Math.abs(c[1]) * .3); if (V.motion.arc) v = Math.max(p.am * .5, Math.abs(p.qv) * .12); return sh ? Math.max(4, Math.min(26, Math.ceil(v * sh * 260 / fps))) : 1; }; let t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    const a = poseOf(s); for (let k = 0; k < spf; k++) feed(s, f * spf + k, 0, i); const b = poseOf(s); s.ev.length = 0;
    R.draw(a, sh ? mixPose(a, b, sh) : b, b.cards.size || b.am > .05 || Math.abs(b.qv) > .05 ? blurN(b) : 1, V, face, items().length); g.drawImage(R.c, 0, 0); layText(g, W, H, ink, false); drawDial(g, W, H, b, S, items().length, ink);
    await vs.add(f / fps, 1 / fps); if (performance.now() - t0 > 80) { t0 = performance.now(); busy(`Rendering ${Math.round(f / frames * 100)}%`, f / frames); await new Promise(r => setTimeout(r)); }
  }
  vs.close(); busy('Finishing…', 1); await out.finalize(); blobOut = new Blob([out.target.buffer], { type: 'video/mp4' }); endExport(); if (wasAuto) { take = null; mode = 'live'; resetDeck(); startAuto(); } else { mode = 'replay'; rp = 0; } label();
  if (urlOut) URL.revokeObjectURL(urlOut); $('dv').src = urlOut = URL.createObjectURL(blobOut); $('dinfo').textContent = `${W} × ${H}, ${fps} fps, ${(frames / fps).toFixed(1)} s, ${(blobOut.size / 1e6).toFixed(1)} MB${codec !== 'avc' ? '. This browser has no H.264: use Safari or Chrome for Instagram' : ''}`;
  if (!o.quiet) { $('done').showModal(); $('dv').play().catch(() => { }); } return blobOut;
}
$('dcopy').onclick = async () => { const e = $('dcopy').lastChild, t = 'Inspired by @ansyva'; let ok = true; try { await navigator.clipboard.writeText(t); } catch { const a = el('textarea', { value: t, readOnly: true }); a.style.cssText = 'position:fixed;opacity:0'; $('done').append(a); a.select(); ok = document.execCommand('copy'); a.remove(); $('dcopy').focus(); } e.textContent = ok ? 'Copied' : 'Not copied'; clearTimeout(e.t); e.t = setTimeout(() => e.textContent = 'Copy', 2200); };
$('dclose').onclick = () => $('done').close(); $('done').addEventListener('close', () => $('dv').pause());
$('dsave').onclick = async () => {
  const d = new Date(), p = v => String(v).padStart(2, '0'), name = `snapfall-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.mp4`;
  try {
    if (window.claude?.use) { const dl = await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(r, 8000, null))]); if (!dl) throw Error('Saving isn’t available in this view.'); await dl.save({ filename: name, data: blobOut }); return; }
    const f = new File([blobOut], name, { type: 'video/mp4' }); if (TOUCH && navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
    const a = el('a', { href: urlOut, download: name }); document.body.append(a); a.click(); a.remove();
  } catch (e) { if (e.name !== 'AbortError') toast(e.message || 'The video wasn’t saved. Try again.'); }
};

/* ---------- panel ---------- */
const TABS = [['media', () => S.mode === 'video' ? 'Clip' : 'Photos'], ['auto', () => 'Auto'], ['film', () => 'Film'], ['frame', () => 'Frame'], ['caption', () => 'Caption'], ['text', () => 'Text'], ['stack', () => LK() === 'wheel' ? 'Wheel' : 'Stack'], ['motion', () => 'Motion'], ['back', () => 'Backdrop'], ['dial', () => 'Dial'], ['sound', () => 'Sound'], ['output', () => 'Output']];
let tab = matchMedia('(max-width:820px) and (min-height:521px), (max-width:559px)').matches ? null : 'media', scope = 'all', sid = 0;
const P = $('panel'), add = (...n) => P.append(...n), h2 = t => add(el('h2', { textContent: t })), note = t => add(el('p', { textContent: t }));
const TIP = {
  dur: ['How long one print stays in the air. Lower is snappy, higher is slow and dreamy.', .25, 1.3], flex: ['How much the print bends in the air, like real photo paper. 0 is a stiff card.', 0, 100],
  tumble: ['How much the print turns in the air. On the deck, high values show its black back.', 0, 100], wave: ['When a print goes back in, it pushes its neighbours and the push runs both ways through the wheel.', 0, 100], curve: ['0 is a straight shelf, 100 is a small round wheel.', 0, 100], turn: ['0 shows the pictures, 90 shows only the edges.', 5, 88], gap: ['Free space around the place where a print comes out.', 0, 100], gloss: ['The streak of light that runs over the print when it tilts. 0 is matte.', 0, 100],
  jump: ['The print jumps at the viewer, springs back a little and stays there, bigger than the rest. Then it goes back.', 0, 100], recoil: ['How much the rest of the deck shakes when a print leaves or lands.', 0, 100], every: ['Time per print. Lower is faster.'],
  persp: ['How quickly the prints get smaller towards the back.', 2, 90], mess: ['How untidy the pile is. 0 is a perfect stack.', 0, 100], thick: ['Thickness of the paper edge. Easiest to see when a print turns.', 5, 100], depth: ['How many prints you can see behind the front one.', 1, 12],
  flash: ['Camera flash: a bright centre and dark corners, like a photo at a party.'], fade: ['Lifts the black tones to grey, like an old print.'], glow: ['Soft light that spreads around the bright parts.'], chem: ['Stains and uneven colour from the developing chemicals.'], tint: ['Left is greener, right is pinker.'], soft: ['Blurs small details, like a cheap plastic lens.'],
  rough: ['A ragged edge around the picture, as if the film was peeled by hand.'], blur: ['Smears fast movement, like a real camera. It is added in the export, the preview shows less of it.'], fps: ['How many prints are made from each second of video. More is smoother, fewer looks like a flipbook.']
};
/* "See it": plays the lowest and the highest value on the stage, then puts the user's value back */
let demoRun = null; const badge = s => { $('badge').textContent = s || ''; $('badge').classList.toggle('on', !!s); };
function stopDemo() { if (!demoRun) return; demoRun.t.forEach(clearTimeout); demoRun.o[demoRun.k] = demoRun.v; if (sim.f !== sim.idx && !autoOn) sim.f = Math.round(sim.f); demoRun = null; badge(); dirty = true; }
function seeIt(o, k, label) {
  stopDemo(); if (mode === 'replay') handOver(); stopAuto(); const [, lo, hi] = TIP[k === 'recoil' && LK() === 'wheel' ? 'wave' : k], v = o[k], t = [], moves = o === Mo(), T = Math.max(900, (k === 'dur' ? 1.3 : Mo().dur) * 1000 + 500), at = (ms, f) => t.push(setTimeout(f, ms)); demoRun = { o, k, v, t }; let d = 1;
  const show = (ms, x, s) => at(ms, () => { o[k] = x; dirty = true; badge(`${label}: ${s}`); if (moves || k === 'thick') { t.push(setTimeout(() => nudge(d), 260)); t.push(setTimeout(() => nudge(-d), 260 + T)); } });
  const span = moves || k === 'thick' ? T * 2 + 260 : 1300; show(0, lo, 'lowest'); show(span, hi, 'highest'); at(span * 2, () => { o[k] = v; dirty = true; badge(`${label}: yours`); }); at(span * 2 + 1100, stopDemo);
}
let tipFor = null, tipT; const tipBox = () => $('tip');
function hideTip() { clearTimeout(tipT); tipBox().classList.remove('on'); tipFor?.setAttribute('aria-expanded', false); tipFor = null; }
function showTip(b, o, k, label) {
  clearTimeout(tipT); if (tipFor && tipFor !== b) tipFor.setAttribute('aria-expanded', false); tipFor = b; b.setAttribute('aria-expanded', true); const x = tipBox(), [s, lo] = TIP[k === 'recoil' && LK() === 'wheel' ? 'wave' : k]; x.replaceChildren(el('p', { textContent: s })); if (lo != null) x.append(el('button', { textContent: 'See the difference', onclick: () => { if (TOUCH) hideTip(); seeIt(o, k, label); } }));
  const r = b.getBoundingClientRect(), w = Math.min(264, innerWidth - 24); x.style.width = w + 'px'; x.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px'; const h = x.offsetHeight, up = r.top - h - 8 > 60; x.style.top = (up ? r.top - h - 6 : r.bottom + 6) + 'px'; x.classList.add('on');
}
function info(o, k, label) {
  const b = el('button', { className: 'i', type: 'button', ariaLabel: `About ${label}` }, el('i', { textContent: 'i', ariaHidden: 'true' })); b.setAttribute('aria-expanded', false); let pin = false;
  b.onclick = () => { if (tipFor === b && pin) { hideTip(); pin = false; } else { showTip(b, o, k, label); pin = true; } };
  b.onpointerenter = e => { if (e.pointerType === 'mouse') { pin = false; clearTimeout(tipT); tipT = setTimeout(() => showTip(b, o, k, label), tipFor ? 0 : 220); } }; b.onpointerleave = e => { if (e.pointerType === 'mouse' && !pin) { clearTimeout(tipT); tipT = setTimeout(hideTip, 220); } }; return b;
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('#tip,.i')) hideTip(); if (demoRun && !e.target.closest('#tip')) stopDemo(); }, true); addEventListener('keydown', e => { if (e.key === 'Escape') { hideTip(); stopDemo(); } });
$('tip').onpointerenter = () => clearTimeout(tipT); $('tip').onpointerleave = e => { if (e.pointerType === 'mouse') tipT = setTimeout(hideTip, 220); }; P.addEventListener('scroll', hideTip, { passive: true });
function resetBtn(label, f) { btns([`Reset ${label}`, () => { stopDemo(); const was = JSON.stringify(S); f(); F1(); fit(); render(true); toastBtn(`${label[0].toUpperCase() + label.slice(1)} is back to default.`, 'Undo', () => { S = JSON.parse(was); deck.video.forEach(x => x.crop = S.vid.crop); F1(); fit(); render(true); }); }]); }
const moved = () => { F0(); if (autoOn || mode === 'replay') return; const gap = Mo().dur * 1000 + 160, n = performance.now(); clearTimeout(moved.t); const go = () => { moved.at = performance.now(); nudge(moved.d = -(moved.d || -1)); }; if (n - (moved.at || 0) > gap) go(); else moved.t = setTimeout(go, gap - (n - moved.at)); };
function sl(label, o, k, min, max, { step = 1, fmt = v => v, on, def, tip } = {}) {
  const id = 's' + sid++, out = el('output', { textContent: fmt(o[k]) }), r = el('input', { type: 'range', id, min, max, step }); r.value = o[k]; const set = v => { o[k] = +v; out.textContent = fmt(o[k]); on(o[k]); }; r.oninput = () => set(r.value);
  const l = el('label', { htmlFor: id, textContent: label }); if (def != null) { l.title = 'Double-click to reset'; l.ondblclick = () => { r.value = def; set(def); }; } add(el('div', { className: 'sl' }, tip ? el('div', { className: 'lb' }, l, info(o, k, label)) : l, r, out)); return r;
}
function seg(label, opts, val, on, tip) { const d = el('div', { className: 'seg', role: 'group', ariaLabel: label }); for (const [v, t] of opts) { const b = el('button', { textContent: t }); b.setAttribute('aria-pressed', v === val); b.onclick = () => { for (const x of d.children) x.setAttribute('aria-pressed', x === b); on(v); }; d.append(b); } add(label ? el('div', { className: 'row' }, tip ? el('div', { className: 'lb' }, el('span', { textContent: label }), info({}, tip, label)) : el('span', { textContent: label }), d) : d); }
function ck(label, o, k, on) { const i = el('input', { type: 'checkbox', checked: o[k], id: 's' + sid++ }); i.onchange = () => { o[k] = i.checked; on(); }; add(el('label', { className: 'ck' }, i, label)); }
function btns(...a) { add(el('div', { className: 'btns' }, ...a.filter(Boolean).map(([t, f, off]) => el('button', { textContent: t, onclick: f, disabled: !!off })))); }
function color(label, o, k, on, list = []) { const w = el('div', { className: 'cols' }); const inp = el('input', { type: 'color', value: /^#/.test(o[k]) ? o[k] : '#0b0b0b', ariaLabel: label }); const mark = () => [...w.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', b.dataset.c === o[k])); for (const c of list) { const b = el('button', { ariaLabel: c }); b.dataset.c = c; b.style.background = c; b.onclick = () => { o[k] = inp.value = c; mark(); on(); }; w.append(b); } inp.oninput = () => { o[k] = inp.value; mark(); on(); }; w.append(inp); mark(); add(el('div', { className: 'row' }, el('span', { textContent: label }), w)); }
function tiles(list, val, draw, on, cls = '') { const g = el('div', { className: 'tiles ' + cls }); for (const [v, t] of list) { const b = el('button', { className: 'tile' }); draw(b, v, t); b.setAttribute('aria-pressed', v === val); b.onclick = () => { for (const x of g.children) x.setAttribute('aria-pressed', x === b); on(v); }; g.append(b); } add(g); return g; }
const F1 = () => touch(true), F0 = () => touch(false), sgn = v => v > 0 ? '+' + v : v;
const oneRef = () => { const it = cur(); return it ? `Photo ${items().indexOf(it) + 1}` : ''; };
const printTile = o => (b, v, t) => { const it = cur(); if (it) { const j = o(v), F = FORMATS[j.frame?.fmt || S.frame.fmt], c = el('canvas', { width: 150, height: Math.round(150 * F.h / F.w) }); R.preview(c, job(it, { noInk: true, ...j })); dirty = true; b.append(c); } b.append(t); };

/* Everything that matters for the chosen move on one page. The move keeps playing while it is adjusted */
let tune = null;
function tuneUI(p) {
  const a = A(), w = LK() === 'wheel', s = St(), m = Mo(), S0 = { ...DEF.stack[LK()], ...p?.[5] }, M0 = { ...DEF.motion[LK()], ...p?.[4] }, d = S.dial, D = DEF.dial, sn = S.snd, key = a.preset, name = p?.[0] || 'Your move';
  const ed = f => () => { a.edited = true; f?.(); save(); if (!autoOn) startAuto(); dirty = true; }, f0 = ed(F0), quiet = ed(() => { }), sec = v => v.toFixed(2) + ' s';
  const bk = el('button', { className: 'backto', onclick: () => { tune = null; render(true); P.scrollTop = 0; } }); bk.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'; bk.append('All moves'); add(bk);
  h2(name); const len = el('p'), upd = () => len.textContent = items().length > 1 ? `The video will be ${autoSecs().toFixed(1)} s long.` : ''; upd(); add(len);
  sl('Speed', a, 'every', 2 / 60, 1.5, { step: 1 / 60, tip: true, on: ed(upd), def: p ? (p[3] < .09 && S.mode === 'video' ? 1 / S.vid.fps : p[3]) : undefined, fmt: sec }); sl('Flight time', m, 'dur', .2, 1.4, { step: .02, on: quiet, def: M0.dur, tip: true, fmt: sec });
  sl('Bend', m, 'flex', 0, 100, { on: quiet, def: M0.flex, tip: true }); sl('Tumble', m, 'tumble', 0, 100, { on: quiet, def: M0.tumble, tip: true }); sl(w ? 'Shock wave' : 'Deck shake', m, 'recoil', 0, 100, { on: quiet, def: M0.recoil, tip: true }); sl('Gloss', m, 'gloss', 0, 100, { on: quiet, def: M0.gloss, tip: true });
  if (S.mode !== 'video') sl('Bounce', m, 'jump', 0, 100, { on: ed(() => a.jump = m.jump), def: M0.jump, tip: true });
  h2('Layout'); sl('Print size', s, 'size', 35, w ? 85 : 95, { on: f0, def: S0.size }); sl('Spacing', s, 'space', w ? 4 : 0, 100, { on: f0, def: S0.space }); if (w) { sl('Curve', s, 'curve', 0, 100, { on: f0, def: S0.curve }); sl('Wheel height', s, 'py', -100, 120, { on: f0, def: S0.py }); } else { sl('Angle', s, 'angle', 0, 90, { on: f0, def: S0.angle, fmt: v => v + '°' }); sl('Up / down', s, 'py', -50, 50, { on: f0, def: S0.py }); } sl('Mess', s, 'mess', 0, 100, { on: f0, def: S0.mess });
  h2('Sound'); ck('Sound on, included in the video', sn, 'on', ed(() => Sound.unlock())); sl('Dial clicks', sn, 'click', 0, 100, { on: ed(() => Sound.unlock()), def: 80 }); sl('Paper', sn, 'paper', 0, 100, { on: ed(() => Sound.unlock()), def: 80 });
  h2('Dial'); ck('Show the dial in the video', d, 'show', f0); ck('Print counter', d, 'count', f0); seg('Style', [['ruler', 'Ruler'], ['ladder', 'Ladder'], ['dots', 'Dots']], d.style, v => { d.style = v; f0(); }); color('Colour', d, 'ink', f0, ['#0b0b0b', '#ffffff', '#e2331f']); btns(['Match the backdrop', () => { d.ink = 'auto'; f0(); render(true); }, d.ink === 'auto']);
  sl('Length', d, 'len', 20, 90, { on: f0, def: D.len }); sl('Left / right', d, 'x', 14, 99, { on: f0, def: D.x }); sl('Up / down', d, 'y', 20, 80, { on: f0, def: D.y });
  resetBtn(p ? name : 'your move', () => { const f = fresh(), k = LK(); S.stack[k] = { ...f.stack[k], endless: S.stack[k].endless }; S.snd = f.snd; S.dial = f.dial; a.jump = 0; usePreset(key || DEF.auto[k].preset); });
}
function dateUI(it, t) {
  const c = S.cap, all = () => { deck.photos.forEach(x => { if (x.auto) redate(x); }); F1(); render(true); }, id = 's' + sid++, inp = el('input', { type: 'date', id, value: it.date || '', max: new Date().toISOString().slice(0, 10) });
  inp.onchange = () => { it.date = inp.value; redate(it); t.value = it.text; it.ver++; F0(); }; add(el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: 'Date' }), inp));
  if (!demo.photos && !it.date) note('This photo has no date inside. Pick one here or write anything you like. The pale “+ date” on the print is only a reminder, it is never in the video.');
  seg('Date style', Object.entries(DATES), c.fmt, v => { c.fmt = v; all(); }); if (!demo.photos) ck('Use dates from new photos', c, 'dates', all);
}
/* Is the finger on the bottom margin of the front print, where the caption is? */
function onChin(x, y) {
  if (S.mode !== 'photos' || !items().length) return false; const P0 = poseOf(sim), V = view(), n = items().length, c = LK() === 'wheel' ? R.placeArc(sim.idx, P0, V, n) : R.place(sim.idx, P0, V, n), s = R.D / (R.D - c.z), H = R.H / (R.W * R.k), X = .5 + c.x * s * R.k, Y = .5 - c.y * s / H, w = c.cw * s / 2 * R.k, h = c.ch * s / 2 / H;
  return Math.abs(x - X) < w && y < Y + h && y > Y + h * .56;
}
const PANELS = {
  media() {
    if (S.mode === 'video') {
      const none = !deck.video.length; add(drop(none ? 'Choose a clip' : demo.video ? 'Upload your clip' : 'Upload another clip')); note('Best results: 2 to 5 seconds, 1080p, 30 or 60 fps, bright light. Hold the camera still and make one clear move that ends where it begins, so it loops both ways.');
      if (none) return back(); if (demo.video) note('This is an example clip. It clears when you upload yours.'); h2('Cut'); const re = () => { save(); clearTimeout(re.t); re.t = setTimeout(() => cutVideo(), 450); }, v = S.vid;
      const D = Math.max(.5, vdur || v.len); sl('Start', v, 'start', 0, +Math.max(0, D - .3).toFixed(2), { step: .05, fmt: x => x.toFixed(1) + ' s', on: re }); sl('Length', v, 'len', .3, +Math.min(10, D).toFixed(2), { step: .05, fmt: x => x.toFixed(1) + ' s', on: re });
      seg('Prints per second', [[10, '10'], [12, '12'], [15, '15'], [20, '20'], [30, '30']], v.fps, x => { v.fps = x; const a = S.auto.video; if (a.every < .09) a.every = 1 / x; re(); }, 'fps'); note(`${deck.video.length} prints in the deck.`); h2('Crop'); cropUI(v.crop); resetBtn('crop', () => Object.assign(S.vid.crop, demo.video ? DEF.vid.crop : { x: .5, y: .36, z: 1 })); return;
    }
    const L0 = items(), n = L0.length, own = !demo.photos; add(drop(!n ? 'Choose photos' : own ? 'Add more photos' : 'Upload your photos'));
    note(!n ? `Up to ${MAXPHOTOS} photos, 10 to 20 look best. JPG, PNG or HEIC. Nothing leaves your device.` : own ? `${n} of ${MAXPHOTOS} photos. Tap one to edit it.` : `These are examples. They clear when you upload yours. Up to ${MAXPHOTOS} photos, 10 to 20 look best. Nothing leaves your device.`);
    if (!n) return back();
    const g = el('div', { className: 'thumbs' }), c = cur(); L0.forEach((it, i) => { const b = el('button', { className: 'th' + (it.film ? ' own' : ''), ariaLabel: `Photo ${i + 1}`, onclick: () => goTo(i) }); b.style.backgroundImage = `url(${it.th})`; b.setAttribute('aria-pressed', it === c); const w = el('div', {}, b); if (own) { const x = el('button', { className: 'x', ariaLabel: `Remove photo ${i + 1}`, onclick: () => removeAt(i) }); x.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.500 1.500l7 7M8.500 1.500l-7 7"/></svg>'; w.append(x); } g.append(w); }); add(g);
    if (own && n > 1) btns(L0.some(x => x.date) && L0.some((x, i) => i && (L0[i - 1].date || '9') > (x.date || '9')) ? ['Sort by date', () => { const was = [...L0], put = L => { deck.photos = L; resetDeck(); render(true); }; put([...L0].sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : 0)); toastBtn('Sorted from the oldest to the newest.', 'Undo', () => put(was)); }] : null, ['Remove all', () => { const all = [...L0]; deck.photos = []; resetDeck(); render(); toastBtn(`${n} photos removed.`, 'Undo', () => { deck.photos = all; resetDeck(); render(); }); }]);
    if (!c) return; const L = items(), i = L.indexOf(c), mv = d => { L.splice(i, 1); L.splice(i + d, 0, c); dropTake(); sim = mkSim(); sim.idx = sim.f = sim.q = sim.h = i + d; prev = null; dirty = true; render(); };
    btns(['Move earlier', () => mv(-1), i === 0], ['Move later', () => mv(1), i === L.length - 1], own ? null : null);
    h2(`Crop, photo ${i + 1}`); cropUI(c.crop, () => c.ver++); btns(['Reset crop', () => { Object.assign(c.crop, c.crop0 || { x: .5, y: .36, z: 1 }); c.ver++; F0(); render(true); }]);
  },
  auto() {
    const a = A(), set = PRESETS[LK()], n = items().length, open = () => { tune = LK(); render(true); P.scrollTop = 0; }; if (tune === LK()) return tuneUI(set[a.preset]);
    { const nm = set[a.preset]?.[0] || 'your move', b = el('button', { className: 'adjust', onclick: open }, el('b', { textContent: `Adjust ${nm}` }), el('span', { textContent: 'Speed, flight, layout, sound, dial' })); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'); add(b); } h2(S.mode === 'video' ? 'Ready-made moves for video' : 'Ready-made moves');
    if (S.mode !== 'video') { const o = { on: Mo().jump > 0 }; ck('Bounce: each print jumps at the viewer', o, 'on', () => { Mo().jump = a.jump = o.on ? 80 : 0; F0(); if (!autoOn) startAuto(); }); }
    const g = el('div', { className: 'pre' }); for (const [k, p] of Object.entries(set)) { const b = el('button', {}, el('b', { textContent: p[0] }), el('span', { textContent: a.preset === k && a.edited ? 'Adjusted by you' : p[1] })); b.setAttribute('aria-pressed', a.preset === k); b.onclick = () => { if (a.preset === k) return open(); usePreset(k); render(true); }; g.append(b); } add(g);
    const len = el('p'); const upd = () => { len.textContent = n > 1 ? `The video will be ${autoSecs().toFixed(1)} s long. Press Export, no recording needed.` : ''; }; upd(); add(len);
    h2('Your own'); seg('', MODES.filter(m => S.mode === 'video' || m[0] !== 'stopgo').map(m => [m[0], m[1]]), a.mode, v => { a.mode = v; a.preset = null; save(); stopAuto(); startAuto(); render(true); }); note(MODES.find(m => m[0] === a.mode)[2]);
    sl('Speed', a, 'every', 2 / 60, 1.5, { step: 1 / 60, tip: true, on: () => { a.preset = null; [...g.children].forEach(x => x.setAttribute('aria-pressed', false)); upd(); save(); if (!autoOn) startAuto(); }, fmt: v => v.toFixed(2) + ' s' });
    resetBtn('auto play', () => usePreset(DEF.auto[LK()].preset));
  },
  film() {
    const ph = S.mode === 'photos', it = cur(); if (!it) return note('Add photos to see the film looks.'); if (ph) seg('Apply to', [['all', 'All photos'], ['one', oneRef()]], scope, v => { scope = v; if (v === 'one') handOver(); render(); });
    const one = ph && scope === 'one', get = () => one ? it.film || S.film : S.film, edit = () => { if (one && !it.film) it.film = { ...S.film }; return get(); }, on = () => { if (one) { it.ver++; touch(false); } else F1(); };
    tiles(Object.entries(FILMS).map(([k, f]) => [k, f.name]), get().id, printTile(v => ({ film: { id: v, ...FILMS[v].p } })), v => { Object.assign(edit(), { id: v }, FILMS[v].p); on(); render(true); });
    const f = get(); if (f.id === 'original') note('Your photos stay exactly as you edited them. Only the frame is added.'); else {
      h2('Advanced'); const D = FILMS[f.id].p, w = { ...f }; for (const [k, t, mn] of FILM_SL) sl(t, w, k, mn, 100, { fmt: mn ? sgn : undefined, def: D[k], tip: !!TIP[k], on: v => { edit()[k] = v; on(); } });
      btns(['Reset film', () => { const was = { ...get() }; Object.assign(edit(), D); on(); render(true); toastBtn('Film is back to default.', 'Undo', () => { Object.assign(edit(), was); on(); render(true); }); }]);
    }
    const own = deck.photos.filter(x => x.film).length; if (ph && one && it.film) btns([`Match photo to the deck`, () => { it.film = null; it.ver++; F0(); render(true); }]); else if (ph && !one && own) { note(`${own} photo${own > 1 ? 's have' : ' has'} an individual look and won’t follow these changes.`); btns(['Use one look for all', () => { deck.photos.forEach(x => x.film = null); F1(); render(true); }]); }
  },
  frame() {
    const f = S.frame; if (!cur()) return note('Add photos to see the frames.'); h2('Format'); tiles(Object.entries(FORMATS).map(([k, v]) => [k, v.name]), f.fmt, printTile(v => ({ frame: { fmt: v } })), v => { f.fmt = v; F1(); render(true); });
    h2('Finish'); tiles(Object.entries(FINISH).map(([k, v]) => [k, v[0]]), f.finish, printTile(v => ({ frame: FINISH[v][1] })), v => { f.finish = v; Object.assign(f, FINISH[v][1]); F1(); render(true); });
    h2('Advanced'); color('Colour', f, 'color', F1); for (const [k, t] of [['paper', 'Paper texture'], ['dust', 'Dust, scratches'], ['age', 'Yellowing'], ['wear', 'Wear'], ['rough', 'Torn edge']]) sl(t, f, k, 0, 100, { on: F1, tip: !!TIP[k], def: (FINISH[f.finish] || FINISH.scan)[1][k] });
    sl('Border', f, 'border', 40, 150, { on: F1, def: 100, fmt: v => v + '%' }); sl('Corners', f, 'radius', 0, 100, { on: F1, def: 12 }); resetBtn('frame', () => S.frame = fresh().frame);
  },
  caption() {
    const it = cur(), c = S.cap, vid = S.mode === 'video'; if (!it) return note('Add photos first.'); const t = el('textarea', { id: 'captxt', value: vid ? S.vtext : it.text, placeholder: 'Write something…', maxLength: 90, spellcheck: false, ariaLabel: vid ? 'Caption' : `Caption for photo ${items().indexOf(it) + 1}` });
    t.oninput = () => { if (vid) { S.vtext = t.value; F1(); } else { it.text = t.value; it.auto = it.ask = false; it.ver++; F0(); } }; if (!vid) h2(oneRef()); add(t);
    if (!vid) dateUI(it, t);
    if (!vid) { const fill = fn => () => { deck.photos.forEach((x, i) => { x.text = fn(i); x.auto = x.ask = false; }); F1(); render(true); }, mon = i => new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2026, i % 12, 1)).toLowerCase(); btns(['Dates', () => { deck.photos.forEach(redate); c.dates = true; F1(); render(true); }, !deck.photos.some(x => x.date)], ['Same on all', fill(() => it.text)], ['Months', fill(mon)], ['Numbers', fill(i => `${i + 1}/${deck.photos.length}`)], ['Clear all', fill(() => '')]); }
    h2('Handwriting'); tiles(FONTS.map(f => [f[0], f[0]]), c.font, (b, v) => { b.style.fontFamily = `"${v}"`; b.style.fontSize = 25 * FONTS.find(f => f[0] === v)[1] + 'px'; b.textContent = 'hello, sunday'; b.ariaLabel = v; }, async v => { c.font = v; try { await document.fonts.load(`${v === 'Caveat' ? 500 : 400} 40px "${v}"`, 'a\u044f'); } catch { } F1(); }, 'fonts');
    color('Ink', c, 'color', F1, ['#1d2430', '#1f3fae', '#b3121d', '#16603f', '#ffffff']); sl('Size', c, 'size', 40, 220, { on: F1, def: 100 }); sl('Tilt', c, 'tilt', -20, 20, { on: F1, def: -2, fmt: v => v + '°' }); sl('Left / right', c, 'x', -70, 70, { on: F1, def: 0 }); sl('Up / down', c, 'y', -10, 95, { on: F1, def: 0 }); resetBtn('caption style', () => { S.cap = { ...fresh().cap, dates: S.cap.dates, fmt: S.cap.fmt }; });
  },
  text() {
    const t = Ti(), D = DEF.title[S.mode], on = () => { t.on = true; const c = $('panel').querySelector('input[type=checkbox]'); if (c) c.checked = true; F0(); }; ck('Show text on the screen', t, 'on', () => { F0(); });
    const a = el('textarea', { id: 'scrtxt', value: t.text, maxLength: 160, placeholder: 'My year in 10 photos…', spellcheck: false, ariaLabel: 'Text on the screen' }); a.oninput = () => { t.text = a.value; on(); }; add(a); add(el('div', { className: 'chips' }, ...IDEAS.map(s => el('button', { textContent: s, onclick: () => { t.text = a.value = s; on(); } })))); note('Drag the text on the picture to place it. Pull the black corner to resize. Enter starts a new line.');
    h2('Font'); tiles(TFONTS.map(f => [f[0], f[0]]), t.font, (b, v) => { const f = TFONTS.find(x => x[0] === v); b.style.font = `${f[1]} ${v === 'Homemade Apple' ? 17 : 23}px/1.4 "${f[2]}", sans-serif`; b.textContent = 'My year'; b.ariaLabel = v; }, async v => { t.font = v; on(); const f = TFONTS.find(x => x[0] === v); try { await document.fonts.load(`${f[1]} 40px "${f[2]}"`, 'a\u044f'); } catch { } fontTick++; F0(); }, 'fonts');
    seg('Style', [['plain', 'Plain'], ['outline', 'Outline'], ['label', 'Label']], t.look, v => { t.look = v; on(); }); seg('Align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], t.align, v => { t.align = v; on(); }); seg('Layer', [[false, 'In front'], [true, 'Behind prints']], t.behind, v => { t.behind = v; on(); }); ck('Capital letters', t, 'caps', on);
    color('Colour', t, 'color', on, ['#0b0b0b', '#ffffff', '#e2331f', '#f5dd6b', '#1f3fae']); btns(['Match the backdrop', () => { t.color = 'auto'; on(); render(true); }, t.color === 'auto'], ['Centre on screen', () => { t.x = 50; on(); render(true); }]);
    sl('Size', t, 'size', 20, 400, { on, def: D.size }); sl('Tilt', t, 'tilt', -90, 90, { on, def: 0, fmt: v => v + '°' }); sl('Letter spacing', t, 'space', -10, 100, { on, def: 0 }); sl('Line spacing', t, 'line', 70, 200, { on, def: D.line }); sl('Left / right', t, 'x', 0, 100, { step: .1, on, def: 50, fmt: v => Math.round(v) }); sl('Up / down', t, 'y', 0, 100, { step: .1, on, def: D.y, fmt: v => Math.round(v) }); resetBtn('text', () => { const w = Ti().text, o = Ti().on; S.title[S.mode] = { ...fresh().title[S.mode], text: w, on: o }; });
  },
  stack() {
    if (LK() === 'wheel') { const s = St(), D = DEF.stack.wheel, L = (l, k, a, b, x = {}) => sl(l, s, k, a, b, { on: F0, def: D[k], tip: !!TIP[k] && k !== 'depth' && k !== 'persp' && k !== 'mess', ...x }), deg = { fmt: v => v + '°' };
      seg('Shape', [[false, 'Rainbow'], [true, 'Smile']], s.smile, v => { s.smile = v; F0(); }); L('Print size', 'size', 35, 85); L('Spacing', 'space', 4, 100); L('Curve', 'curve', 0, 100); L('Turn', 'turn', 0, 90, deg); L('Lean', 'roll', -45, 45, deg); L('Gap', 'gap', 0, 100); L('Prints in view', 'depth', 2, 15); L('Distance', 'persp', 0, 100); L('Wheel height', 'py', -100, 120); L('Print height', 'lift', -80, 80); L('Left / right', 'px', -50, 50); L('Mess', 'mess', 0, 100); L('Thickness', 'thick', 5, 100); L('Shadow', 'shadow', 0, 100); ck('Endless wheel, the first print follows the last', s, 'endless', F0); return resetBtn('wheel', () => { S.stack.wheel = fresh().stack.wheel; }); }
    const s = St(), D = DEF.stack[LK()]; sl('Print size', s, 'size', 35, 95, { on: F0, def: D.size }); sl('Spacing', s, 'space', 0, 100, { on: F0, def: D.space }); sl('Angle', s, 'angle', 0, 90, { on: F0, def: D.angle, fmt: v => v + '°' }); sl('Perspective', s, 'persp', 2, 100, { on: F0, def: D.persp, tip: true }); sl('Prints behind', s, 'depth', 1, 14, { on: F0, def: D.depth, tip: true });
    sl('Mess', s, 'mess', 0, 100, { on: F0, def: D.mess, tip: true }); sl('Thickness', s, 'thick', 5, 100, { on: moved, def: D.thick, tip: true }); sl('Shadow', s, 'shadow', 0, 100, { on: F0, def: D.shadow }); sl('Left / right', s, 'px', -50, 50, { on: F0, def: D.px }); sl('Up / down', s, 'py', -50, 50, { on: F0, def: D.py });
    ck('Endless deck, the first print follows the last', s, 'endless', F0); resetBtn('stack', () => { S.stack[LK()] = fresh().stack[LK()]; S.dial.x = DEF.dial.x; });
  },
  motion() {
    if (LK() === 'wheel') { const m = Mo(), D = DEF.motion.wheel; sl('Flight time', m, 'dur', .2, 1.4, { step: .02, on: moved, def: D.dur, tip: true, fmt: v => v.toFixed(2) + ' s' }); sl('Bounce', m, 'jump', 0, 100, { on: () => { A().jump = m.jump; moved(); }, def: 0, tip: true }); sl('Shock wave', m, 'recoil', 0, 100, { on: moved, def: D.recoil, tip: true }); sl('Bend', m, 'flex', 0, 100, { on: moved, def: D.flex, tip: true }); sl('Tumble', m, 'tumble', 0, 100, { on: moved, def: D.tumble, tip: true }); sl('Gloss', m, 'gloss', 0, 100, { on: moved, def: D.gloss, tip: true }); return resetBtn('motion', () => { S.motion.wheel = fresh().motion.wheel; }); }
    const m = Mo(), D = DEF.motion[LK()], s = St();
    seg('Prints leave', [[true, 'Under'], [false, 'Over']], m.steady, v => { m.steady = v; moved(); }); note(S.mode === 'video' ? 'Under: the picture in the middle is never covered, so your clip reads clearly. Over: prints fly in front of it.' : 'Over: prints fly towards the viewer. Under: the front photo is never covered, good for very fast decks.');
    sl('Flight time', m, 'dur', .2, 1.4, { step: .02, on: moved, def: D.dur, tip: true, fmt: v => v.toFixed(2) + ' s' }); if (S.mode !== 'video') sl('Bounce', m, 'jump', 0, 100, { on: () => { A().jump = m.jump; moved(); }, def: 0, tip: true }); sl('Bend', m, 'flex', 0, 100, { on: moved, def: D.flex, tip: true }); sl('Tumble', m, 'tumble', 0, 100, { on: moved, def: D.tumble, tip: true }); sl('Gloss', m, 'gloss', 0, 100, { on: moved, def: D.gloss, tip: true }); sl('Deck shake', m, 'recoil', 0, 100, { on: moved, def: D.recoil, tip: true });
    seg('Exit side', [['right', 'Bottom right'], ['left', 'Bottom left']], s.dir, v => { if (v !== s.dir) { s.px *= -1; S.dial.x = v === 'left' ? 15 : 94; } s.dir = v; moved(); }); resetBtn('motion', () => { if (s.dir === 'left') { s.dir = 'right'; s.px *= -1; S.dial.x = DEF.dial.x; } S.motion[LK()] = fresh().motion[LK()]; });
  },
  back() {
    const b = S.bg, css = (t, x, y) => ({ solid: x, paper: x, linear: `linear-gradient(${x},${y})`, radial: `radial-gradient(${x},${y})`, dots: `radial-gradient(${y} 1px,transparent 1.4px) 0 0/9px 9px ${x}`, grid: `linear-gradient(${y} 1px,transparent 1px) 0 0/11px 11px,linear-gradient(90deg,${y} 1px,transparent 1px) 0 0/11px 11px ${x}`, checker: `repeating-conic-gradient(${x} 0 25%,${y} 0 50%) 0 0/24px 24px`, gingham: `linear-gradient(90deg,${y}80 50%,transparent 0) 0 0/20px 20px,linear-gradient(${y}80 50%,transparent 0) 0 0/20px 20px ${x}`, stripes: `repeating-linear-gradient(90deg,${x} 0 9px,${y} 0 18px)` })[t];
    tiles(BACK.map((x, i) => [i, x[0]]), BACK.findIndex(x => x[1] === b.type && x[2] === b.c1 && x[3] === b.c2), (e, v, t) => { const s = el('span', { className: 'sw' }); s.style.background = css(...BACK[v].slice(1)); e.append(s, t); }, v => { const x = BACK[v]; Object.assign(b, { type: x[1], c1: x[2], c2: x[3] }); if (x[1] === 'stripes') b.angle = 90; else if (x[1] === 'linear') b.angle = 0; F0(); render(true); });
    h2('Your image'); btns(['Upload an image', () => $('bfile').click()]); if (b.type === 'image') { sl('Blur', b, 'blur', 0, 100, { on: F0 }); sl('Darken', b, 'dim', 0, 90, { on: F0 }); resetBtn('backdrop', () => S.bg = fresh().bg); return; }
    h2('Adjust'); const two = !/solid|paper/.test(b.type); color(two ? 'Colour one' : 'Colour', b, 'c1', F0); if (two) color('Colour two', b, 'c2', F0); if (/linear|stripes/.test(b.type)) sl('Angle', b, 'angle', 0, 180, { on: F0, fmt: v => v + '°' }); if (/dots|grid|checker|gingham|stripes/.test(b.type)) sl('Scale', b, 'scale', 2, 100, { on: F0, def: 25 }); resetBtn('backdrop', () => S.bg = fresh().bg);
  },
  dial() {
    const d = S.dial, D = DEF.dial; ck('Show the dial in the video', d, 'show', F0); seg('Style', [['ruler', 'Ruler'], ['ladder', 'Ladder'], ['dots', 'Dots']], d.style, v => { d.style = v; F0(); }); ck('Print counter', d, 'count', F0); ck('Show a finger mark while dragging', d, 'finger', F0);
    color('Colour', d, 'ink', F0, ['#0b0b0b', '#ffffff', '#e2331f']); btns(['Match the backdrop', () => { d.ink = 'auto'; F0(); render(true); }, d.ink === 'auto']); sl('Length', d, 'len', 20, 90, { on: F0, def: D.len }); sl('Left / right', d, 'x', 14, 99, { on: F0, def: D.x }); sl('Up / down', d, 'y', 20, 80, { on: F0, def: D.y }); resetBtn('dial', () => { S.dial = fresh().dial; if (St().dir === 'left') S.dial.x = 15; });
  },
  sound() { const s = S.snd, t = () => { save(); Sound.unlock(); if (mode === 'live' && !autoOn) { clearTimeout(t.t); t.t = setTimeout(() => nudge(t.d = -(t.d || -1)), 160); } }; ck('Sound on, included in the video', s, 'on', save); sl('Dial clicks', s, 'click', 0, 100, { on: t, def: 80 }); sl('Paper', s, 'paper', 0, 100, { on: t, def: 80 }); note('Every tick of the dial clicks, every print crackles on its way out and lands on the deck on its way back.'); resetBtn('sound', () => S.snd = fresh().snd); },
  output() {
    const o = S.out; seg('Size', [['9:16', 'Reels 9:16'], ['4:5', 'Post 4:5'], ['1:1', 'Square'], ['4:3', 'Wide 4:3']], o.ratio, v => { o.ratio = v; save(); fit(); }); seg('Quality', [[1080, '1080p'], [1440, '1440p'], [2160, '4K']], o.res, v => { o.res = v; save(); }); seg('Frame rate', [[60, '60 fps'], [30, '30 fps']], o.fps, v => { o.fps = v; save(); });
    sl('Motion blur', o, 'blur', 0, 100, { on: save, def: 50, tip: true }); ck('Show Reels safe zones (never exported)', o, 'safe', () => { save(); fit(); }); note('Video is rendered frame by frame from your gesture, so it stays smooth even if the preview stutters. Instagram plays 1080p.');
    resetBtn('everything', () => { const m = S.mode, v = S.vid, l = S.layout; S = fresh(); S.mode = m; S.layout = l; S.vid = v; deck.photos.forEach(x => x.film = null); });
  }
};
function cropUI(c, on = () => { }) { const w = { x: Math.round(c.x * 100), y: Math.round(c.y * 100), z: c.z }, f = k => v => { c[k] = k === 'z' ? v : v / 100; on(); S.mode === 'video' ? F1() : F0(); }; sl('Zoom', w, 'z', 1, 4, { step: .01, on: f('z'), def: 1, fmt: v => v.toFixed(1) + '×' }); sl('Left / right', w, 'x', 0, 100, { on: f('x'), def: 50 }); sl('Up / down', w, 'y', 0, 100, { on: f('y'), def: 36 }); }
function drop(t) { return el('button', { className: 'drop', textContent: t, onclick: upload }); }
const back = () => { if (!items().length && ex[S.mode]?.length) btns(['Bring back the examples', examples]); };
function toastBtn(m, l, f) { toast(m, 6000); $('toast').append(el('button', { textContent: l, onclick: () => { $('toast').classList.remove('on'); f(); } })); }
function removeAt(i) { const L = deck.photos, now = cur(), it = L.splice(i, 1)[0], k = Math.max(0, now === it ? Math.min(i, L.length - 1) : L.indexOf(now)); stopAuto(); resetDeck(); sim.idx = sim.f = sim.q = sim.h = k; render(true); toastUndo(it, i); }
function toastUndo(it, i) { toastBtn('Photo removed.', 'Undo', () => { deck.photos.splice(i, 0, it); resetDeck(); render(); }); }
function usePreset(k) {
  const p = PRESETS[LK()][k], a = A(), s = St(), D = DEF.stack[LK()]; stopDemo(); a.preset = k; a.edited = false; a.mode = p[2]; a.every = p[3] < .09 && S.mode === 'video' ? 1 / S.vid.fps : p[3]; Object.assign(Mo(), DEF.motion[LK()], p[4]); Mo().jump = p[4].jump ?? a.jump ?? 0; for (const x of ['mess', 'space', 'depth', 'persp']) if (x in D) s[x] = D[x]; Object.assign(s, p[5]); s.endless = true; F0(); stopAuto(); startAuto();
}
/* Upload while the examples are on show: they fly off the deck (or the wheel spins away) and out of the list,
   then the picker opens on an empty deck. The examples are kept, so they can come back. */
const ex = { photos: null, video: null }, outLen = () => LK() === 'wheel' ? OUT.len : OUT.deck;
/* showPicker() keeps the permission of the tap for about 5 s in every browser, click() only for 1 s in Safari */
function pickFile() {
  const f = $(S.mode === 'video' ? 'vfile' : 'file'); try { if (f.showPicker) return f.showPicker(); } catch (e) { if (e.name === 'NotAllowedError' && !items().length) { tab = 'media'; render(); } } f.click();
}
/* The picker was closed without a choice: never leave an empty, dead screen behind */
for (const i of ['file', 'vfile']) $(i).addEventListener('cancel', () => { if (clr || items().length || !ex[S.mode]?.length || i !== (S.mode === 'video' ? 'vfile' : 'file')) return; if (ex.tab !== undefined) { tab = ex.tab; ex.tab = undefined; } examples(); });
/* One frame of the show. Runs on the clock, so a slow phone skips frames instead of falling behind */
function showStep(t) {
  const c = clr, n = items().length, ink = inkOf(); c.t0 ??= t; const e = Math.min(1, (t - c.t0) / c.ms), len = outLen(), deckly = len !== OUT.len, at = (c.dir > 0 ? e : 1 - e) * len, p = poseOf(sim), was = c.at ?? at; c.at = at;
  if (S.snd.on) { const ev = [], hit = (x, type, r) => { if (c.dir > 0 ? was < x && at >= x : was > x && at <= x) ev.push({ n: Math.round(x), type, r }); }; for (let i = 0; i < 9; i++) hit(20 + i * (deckly ? 52 : 26), 'tick', 2); for (let i = 0; i < 6; i++) hit(deckly ? 700 + i * 220 : OUT.open + 30 + i * 38, c.dir > 0 ? 'out' : 'in', 9); if (c.dir < 0) hit(8, 'land', 1); Sound.fire(ev, S.snd); }
  syncTitle(R.W, R.H, ink); R.draw({ ...p, out: was }, { ...p, out: at }, N, view(), face, n); over.g.clearRect(0, 0, over.c.width, over.c.height); layText(over.g, over.c.width, over.c.height, ink, true); { over.g.globalAlpha = Math.max(0, 1 - at / 300); drawDial(over.g, over.c.width, over.c.height, p, S, n, ink); over.g.globalAlpha = 1; }
  if (e >= 1) c.dir > 0 ? endClear() : endIntro();
}
function endClear() {
  if (!clr) return; if (clr.dir < 0) return endIntro(); const pick = clr.pick; clearTimeout(clr.a); clr = null; deck[S.mode] = []; demo[S.mode] = false; if (S.mode === 'video') { cutting++; vfile = null; } ex.tab = tab; resetDeck(); render(); if (pick) setTimeout(pickFile, 60);
}
const settle = () => { if (clr) { if (clr.hold) busy(null); clr.pick = false; endClear(); } };          // files arrived in the middle of a show: finish it now, without the picker
const skip = () => { if (clr?.dir < 0) settle(); };                                  // a tap while prints arrive: land them and go on
function endIntro() { if (!clr) return; clearTimeout(clr.a); clr = null; prev = null; dirty = true; render(true); if (!CALM) startAuto(); }
/* New prints arrive: the same show backwards. Everything is printed first, so nothing hitches */
async function intro() {
  const L = items(); if (CALM || L.length < 2) return; stopAuto(); const m = S.mode, K = [...outSet(sim.idx, L.length, LK() === 'wheel')], k = K.length; const c = clr = { dir: -1, ms: 1e9, hold: true }; for (let i = 0; i < k && clr === c; i++) { face(K[i]); if (i % 2) { busy('Printing…', i / k); await new Promise(r => setTimeout(r)); } } if (clr !== c) return; busy(null); if (S.mode !== m || items() !== L) { clr = null; return; }
  const ms = LK() === 'wheel' ? 1250 : 1900; clr = { dir: -1, ms, a: setTimeout(endIntro, ms + 1600) }; $('up').hidden = true;
}
function upload() {
  skip();
  if (clr || recOn || exporting) return; Sound.unlock(); stopDemo(); stopAuto(); $('hint').classList.add('off'); const L = items();
  if (!demo[S.mode] || !L.length) { if (tab !== 'media') { tab = 'media'; render(); } return pickFile(); }
  dropTake(); mode = 'live'; const at = ((sim.idx % L.length) + L.length) % L.length; ex[S.mode] = [...L]; clr = { dir: 1, ms: LK() === 'wheel' ? 1250 : OUT.deck, pick: true };
  if (CALM) return endClear();
  // the page itself stays still until the show is over: no resize, no redraw of the panel
  if (LK() !== 'wheel') { L.push(...L.splice(0, at)); L.length = Math.min(L.length, OUT.max); } sim = mkSim(); if (LK() === 'wheel') sim.idx = sim.f = sim.q = sim.h = at; for (let i = 0; i < 4; i++) stepSim(sim, Mo()); prev = null; $('up').hidden = true;
  [...P.querySelectorAll('.th')].forEach((b, i) => { b.style.transitionDelay = 120 + i * 26 + 'ms'; b.classList.add('out'); }); clr.a = setTimeout(endClear, clr.ms + 900);          // always well inside the 5 s in which the picker may open
}
function examples() { const m = S.mode; if (!ex[m]?.length || clr) return; deck[m] = [...ex[m]]; demo[m] = true; if (m === 'video') { S.vid = fresh().vid; loadDemoClip().then(f => vfile = f).catch(() => { }); } resetDeck(); render(); intro(); }
$('up').onclick = upload;
$('full').onclick = () => { tab = null; render(); };
/* The section bar scrolls sideways on phones: arrows show there is more, and it nudges itself until someone has scrolled it */
const T = $('tabs'), ends = () => { const m = T.scrollWidth - T.clientWidth; $('tl').hidden = m < 4 || T.scrollLeft < 6; $('tr').hidden = m < 4 || T.scrollLeft > m - 6; };
T.addEventListener('scroll', ends, { passive: true }); new ResizeObserver(ends).observe(T);
for (const [i, d] of [['tl', -1], ['tr', 1]]) $(i).onclick = () => { knowTabs(); T.scrollBy({ left: d * T.clientWidth * .7, behavior: CALM ? 'auto' : 'smooth' }); };
const knowTabs = () => { try { localStorage.setItem(KEY + '-tabs', '1'); } catch { } }; T.addEventListener('pointerdown', knowTabs);
function nudgeTabs() { let k = false; try { k = localStorage.getItem(KEY + '-tabs'); } catch { } if (k || CALM || T.scrollWidth - T.clientWidth < 4) return; T.scrollTo({ left: 110, behavior: 'smooth' }); setTimeout(() => { if (T.scrollLeft > 60 && T.scrollLeft < 125) T.scrollTo({ left: 0, behavior: 'smooth' }); }, 750); }
function render(keep) {
  if (!R) return; hideTip(); const y = keep ? P.scrollTop : tab === render.t ? P.scrollTop : 0; if (render.t !== tab) { dirty = true; tune = null; setTimeout(fit); } render.t = tab;
  $('tabs').replaceChildren(...TABS.map(([k, n]) => { const b = el('button', { textContent: n(), onclick: () => { tab = tab === k && matchMedia('(max-width:820px) and (min-height:521px), (max-width:559px)').matches ? null : k; render(); b.isConnected || $('tabs').querySelector('[aria-expanded=true]')?.focus({ preventScroll: true }); } }); b.setAttribute('aria-expanded', tab === k); return b; }));
  P.classList.toggle('shut', !tab); document.body.classList.toggle('open', !!tab); document.body.classList.toggle('whole', !!tab && !CLOSE.has(tab)); const f = document.activeElement?.id; if (f === 'captxt' && tab === 'caption' && keep !== undefined) return; P.replaceChildren(); sid = 0; if (tab) { PANELS[tab](); P.scrollTop = y; }
  $('up').hidden = !demo[S.mode] || !items().length || !!clr; $('up').lastElementChild.textContent = S.mode === 'video' ? 'Upload your clip' : 'Upload your photos'; ends(); if (render.a !== tab) { render.a = tab; const b = T.querySelector('[aria-expanded=true]'); if (b && T.scrollWidth > T.clientWidth) { const l = b.offsetLeft - T.offsetLeft; if (l < T.scrollLeft + 50 || l + b.offsetWidth > T.scrollLeft + T.clientWidth - 60) T.scrollTo({ left: l - T.clientWidth / 2 + b.offsetWidth / 2, behavior: CALM ? 'auto' : 'smooth' }); } }
  $('mPhotos').setAttribute('aria-pressed', LK() === 'photos'); $('mWheel').setAttribute('aria-pressed', LK() === 'wheel'); $('hint').textContent = LK() === 'wheel' ? 'Swipe left or right' : 'Drag up or down'; $('mVideo').setAttribute('aria-pressed', S.mode === 'video');
}
const pick = (i, f) => $(i).onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) f(l); };
pick('file', addPhotos); pick('vfile', l => { demo.video = false; S.vid.start = 0; S.vid.len = 3; S.vid.crop = { x: .5, y: .36, z: 1 }; cutVideo(l[0]); });
pick('bfile', async l => { try { const c = shrink(await decode(l[0]), 1440), t = shrink(c, 8), d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; bgLum = s / (d.length / 4) / 255; R.setImage(c); S.bg.type = 'image'; F0(); render(true); } catch { toast('This image couldn’t be opened. Try JPG or PNG.'); } });
$('empty').onclick = upload;
async function setMode(m) { skip(); if (S.mode === m || recOn || exporting || clr) return; stopAuto(); S.mode = m; scope = 'all'; ver++; resetDeck(); render(); save(); if (m === 'photos' && !CALM) startAuto(); if (m === 'video' && deck.video.length && !CALM) startAuto(); if (m === 'video' && !deck.video.length && demo.video) { try { await cutVideo(await loadDemoClip()); } catch { busy(null); toast('The example clip didn’t load. Upload your own.'); } } }
/* Deck and Wheel are two layouts of the same photos: the print in front stays the same */
async function setLayout(l) {
  skip();
  if (recOn || exporting || clr || (S.mode === 'photos' && S.layout === l)) return; stopDemo(); const was = S.mode === 'photos' ? ((sim.idx % items().length) + items().length) % items().length || 0 : 0; S.layout = l; if (S.mode !== 'photos') await setMode('photos'); else { stopAuto(); resetDeck(); sim.idx = sim.f = sim.q = sim.h = was; render(); if (!CALM) startAuto(); } save();
}
$('mPhotos').onclick = () => setLayout('deck'); $('mWheel').onclick = () => setLayout('wheel'); $('mVideo').onclick = () => setMode('video');
addEventListener('dragover', e => { e.preventDefault(); document.querySelector('.drop')?.classList.add('hot'); }); addEventListener('dragleave', () => document.querySelector('.drop')?.classList.remove('hot'));
addEventListener('drop', async e => { e.preventDefault(); document.querySelector('.drop')?.classList.remove('hot'); if (recOn || exporting) return; settle(); const f = [...e.dataTransfer.files], v = f.find(x => /^video/.test(x.type) || /\.(mov|mp4)$/i.test(x.name)); if (v) { demo.video = false; if (S.mode !== 'video') { S.mode = 'video'; ver++; } S.vid.start = 0; S.vid.len = 3; cutVideo(v); } else if (f.length) { if (S.mode !== 'photos') { S.mode = 'photos'; ver++; } addPhotos(f); } });
if (/Instagram|FBAN|FBAV|musical_ly|TikTok/i.test(navigator.userAgent)) { $('inapp').hidden = false; $('copyLink').onclick = async e => { const b = e.target; try { await navigator.clipboard.writeText(location.href); b.textContent = 'Copied'; } catch { b.textContent = 'Tap ⋯ and choose “Open in browser”'; } }; }
addEventListener('beforeunload', e => { if (!demo.photos || !demo.video) e.preventDefault(); });

/* ---------- start ---------- */
const DEMO = [['18 feb', .44, .42, 1.75], ['13 march', .5, .12, 1.3], ['18 april', .42, .16, 1.25], ['27 may', .3, .24, 1.18], ['11 july', .42, .47, 1.7], ['16 july', .2, .32, 1.05], ['27 august', .58, .2, 1.4], ['15 sept', .45, .14, 1.12], ['9 nov', .46, .38, 1.75], ['8 dec', .5, .3, 1.35]];
(async () => {
  try { R = new Renderer($('gl')); R.max = TOUCH ? 32 : 40; } catch (e) { console.error(e); return toast('This browser has no WebGL 2. Open the page in an up-to-date Safari or Chrome.', 60000); }
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); toast('The graphics memory ran out. Reload the page and use fewer prints.', 60000); });
  busy('Loading the example deck…', 0); fit(); render(); requestAnimationFrame(loop); let done = 0;
  const got = await Promise.all(DEMO.map(async ([t, x, y, z], i) => { try { const b = await decode(await (await fetch(`demo/p${String(i + 1).padStart(2, '0')}.jpg`)).blob()), c = shrink(b, 900); busy('Loading the example deck…', ++done / DEMO.length); return mkItem(c, { th: thumb(c), text: t, date: `${YEAR}-${String(MON.indexOf(t.split(' ')[1]) + 1).padStart(2, '0')}-${t.split(' ')[0].padStart(2, '0')}`, auto: true, crop: { x, y, z }, crop0: { x, y, z } }); } catch { return null; } }));
  try { await Promise.race([Promise.all(FONTS.map(f => document.fonts.load(`${f[0] === 'Caveat' ? 500 : 400} 40px "${f[0]}"`, 'a\u044f'))), new Promise(r => setTimeout(r, 3500))]); } catch { }
  if (demo.photos && !deck.photos.length) deck.photos = got.filter(Boolean); busy(null); aria(); ver++; dirty = true; render();
  if (!CALM && S.mode === 'photos') startAuto(); new ResizeObserver(fit).observe($('view')); window.ready = true; setTimeout(nudgeTabs, 1400);
})();
