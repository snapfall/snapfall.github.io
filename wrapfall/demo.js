/* The example, unpacked away from the page: first the masks, then the pictures one by one */
import * as M from './vendor/mediabunny.js';
const at = u => new URL('./demo/' + u, import.meta.url), film = async b => { const i = new M.Input({ source: new M.BlobSource(b), formats: M.ALL_FORMATS }); return new M.VideoSampleSink(await i.getPrimaryVideoTrack()).samples(); };
(async () => {
  const [d, a, b] = await Promise.all([fetch(at('me.json')).then(r => r.json()), fetch(at('mask.mp4')).then(r => r.blob()), fetch(at('me.mp4')).then(r => r.blob())]), n = d.m, o = new OffscreenCanvas(n, n), g = o.getContext('2d', { willReadFrequently: true }), masks = [];
  for await (const s of await film(a)) { if (masks.length >= d.n) { s.close(); break; } s.draw(g, 0, 0); s.close(); const p = g.getImageData(0, 0, n, n).data, m = new Int8Array(n * n); for (let k = 0; k < m.length; k++) m[k] = (p[k * 4] - 128) / 2; masks.push(m); }
  postMessage({ d, masks }, masks.map(m => m.buffer)); const q = new OffscreenCanvas(d.cw, d.ch), h = q.getContext('2d', { willReadFrequently: true }); let i = 0; for await (const s of await film(b)) { if (i >= masks.length) { s.close(); break; } s.draw(h, 0, 0); s.close(); postMessage({ i: i++, b: await q.convertToBlob({ type: 'image/jpeg', quality: .9 }) }); } postMessage({ end: true }); close();
})().catch(e => postMessage({ err: String(e) }));
