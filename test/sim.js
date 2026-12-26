/* Deck physics. Fixed 240 Hz step and no randomness at run time, so a recorded
   gesture replays exactly the same way when the video is rendered. */
const DT = 1 / 240;

function mkSim() {
  return { f: 0, idx: 0, q: 0, qv: 0, cool: 0, rate: 0, cards: new Map(), h: 0, hv: 0,
    pop: 0, popv: 0, press: 0, sw: 0, swv: 0, arc: new Map(), am: 0, jm: new Map(), still: 1, p: false, fx: -1, fy: -1, ev: [], n: 0 };
}
const cloneSim = s => ({ ...s, cards: new Map([...s.cards].map(([k, c]) => [k, { ...c }])), arc: new Map([...s.arc].map(([k, c]) => [k, { ...c }])), jm: new Map([...s.jm].map(([k, c]) => [k, { ...c }])), ev: [] });

/* The wheel. Prints stand edge-on along an arc. Each one has
   e: 0 in its slot .. 1 lifted out and facing the viewer
   s: which way it leans, +1 right of the centre .. -1 left
   x, r: how far the shock wave pushes it along the arc and outwards.
   Neighbours are joined by springs, so a push at one slot really travels both ways. */
const REACH = 16;
function stepArc(s, m) {
  if (!s.arc.size) for (let k = s.idx - REACH; k <= s.idx + REACH; k++) s.arc.set(k, { e: k === s.idx ? 1 : 0, v: 0, s: k < s.idx ? -1 : 1, x: 0, xv: 0, r: 0, rv: 0, in: true });
  for (const k of s.arc.keys()) if (Math.abs(k - s.idx) > REACH + 2) s.arc.delete(k);
  const soft = Math.min(1, 6 / (s.rate + 1)), A = m.recoil / 100 * soft, ready = Math.abs(s.q - s.idx) < 0.45; let am = 0;
  const kick = (k, a, b) => { for (let i = 1; i < 4; i++) for (const d of [-1, 1]) { const c = s.arc.get(k + d * i); if (c) { c.xv += d * a / i; c.rv += b / i; } } };
  for (let k = s.idx - REACH; k <= s.idx + REACH; k++) {
    let c = s.arc.get(k); if (!c) s.arc.set(k, c = { e: 0, v: 0, s: k < s.idx ? -1 : 1, x: 0, xv: 0, r: 0, rv: 0, in: true });
    const on = k === s.idx && ready, w = Math.max((on ? 5.2 : 6.6) / m.dur, s.rate * (on ? 2.4 : 2.6)), z = on ? 0.64 : 0.95;
    c.v += (w * w * ((on ? 1 : 0) - c.e) - 2 * z * w * c.v) * DT; c.e += c.v * DT;
    if (c.e < 0) { c.e = 0; c.v = 0; }
    if (on && c.in && c.e > 0.25) { c.in = false; kick(k, -9 * A, -2 * A); s.ev.push({ n: s.n, type: 'in', r: s.rate }); }
    if (!on && !c.in && c.v < 0 && c.e < 0.1) { c.in = true; kick(k, 58 * A, 21 * A); s.ev.push({ n: s.n, type: 'land', r: s.rate }); }
    const to = k > s.idx ? 1 : k < s.idx ? -1 : c.s >= 0 ? 1 : -1, d = to - c.s; c.s += d * Math.min(1, Math.max(7 / m.dur, s.rate * 1.8) * DT);
    am = Math.max(am, Math.abs(c.v), Math.abs(c.xv) * 0.5, Math.abs(c.rv) * 0.5, Math.abs(c.x) * 4, Math.abs(d) > 0.004 ? 1 : 0, on ? Math.abs(1 - c.e) * 4 : 0);
  }
  for (const [k, c] of s.arc) { const a = s.arc.get(k - 1) || c, b = s.arc.get(k + 1) || c;
    c.xv += (420 * (a.x + b.x - 2 * c.x) - 70 * c.x - 5.5 * c.xv) * DT; c.rv += (420 * (a.r + b.r - 2 * c.r) - 90 * c.r - 6 * c.rv) * DT; }
  for (const c of s.arc.values()) { c.x += c.xv * DT; c.r += c.rv * DT; }
  s.am = am;
}

/* Bounce. The chosen print jumps at the viewer on a loose spring, overshoots, swings back and stays there,
   a little bigger than the rest. When it has to leave, a stiff spring takes it home first. b: 0 at home .. 1 at rest in front */
function stepJump(s, m) {
  s.still += DT; const J = (m.jump || 0) / 100, c0 = m.arc ? s.arc.get(s.idx) : null, on = J > 0 && s.rate < 7 && Math.abs(s.f - s.idx) < 0.5 && (c0 ? c0.e > 0.62 : s.still > 0.3 * m.dur);
  if (on && !s.jm.has(s.idx)) s.jm.set(s.idx, { b: 0, v: 0 });
  for (const [k, c] of s.jm) {
    const up = on && k === s.idx, w = up ? 15.5 : 17, z = up ? 0.33 : 1; c.v += (w * w * ((up ? 1 : 0) - c.b) - 2 * z * w * c.v) * DT; c.b += c.v * DT;
    s.am = Math.max(s.am, Math.abs(c.v) * 0.6, up ? Math.abs(1 - c.b) * 4 : c.b); if (!up && c.b < 0.0015 && Math.abs(c.v) < 0.02) s.jm.delete(k);
  }
}

/* m: motion settings, dur in seconds */
function stepSim(s, m) {
  s.n++;
  const gap = s.f - s.idx;
  s.cool -= DT;
  if (Math.abs(gap) > 0.55 && s.cool <= 0) {
    const dir = Math.sign(gap);
    if (m.arc) s.idx += dir;
    else if (dir > 0) {                              // front print leaves
      const c = s.cards.get(s.idx) || { u: 0, v: 0 };
      c.land = false; s.cards.set(s.idx, c); s.idx++;
    } else {                                         // last one comes back
      s.idx--;
      const c = s.cards.get(s.idx) || { u: 1, v: 0 };
      c.land = false; s.cards.set(s.idx, c);
    }
    s.rate += 1 / 0.16; s.still = 0;
    s.cool = 1 / Math.max(40, 11 * Math.abs(gap));
    s.popv += 16;
    const soft = Math.min(1, 5 / (s.rate + 1));
    s.swv += -dir * 1.5 * soft * m.recoil;
    s.ev.push({ n: s.n, type: 'tick', r: s.rate }, { n: s.n, type: dir > 0 || m.arc ? 'out' : 'in', r: s.rate });
  }
  s.rate *= Math.exp(-DT / 0.16);

  for (const [k, c] of s.cards) {
    if (k < s.idx) {
      const w = Math.max(3 / m.dur, s.rate * (m.steady ? 0.75 : 2.3));
      c.v += (w * w * (1.25 - c.u) - 2 * w * c.v) * DT;
      c.u += c.v * DT;
      if (c.u >= 1) s.cards.delete(k);
    } else {
      const w = Math.max(4.6 / m.dur, s.rate * (m.steady ? 1 : 2.5));
      c.v += (-w * w * c.u - 2 * 0.74 * w * c.v) * DT;
      c.u += c.v * DT;
      if (!c.land && c.u < 0.03) {
        c.land = true;
        s.swv += 1.1 * Math.min(1, 5 / (s.rate + 1)) * m.recoil;
        s.ev.push({ n: s.n, type: 'land', r: s.rate });
      }
      if (c.land && Math.abs(c.u) < 0.0006 && Math.abs(c.v) < 0.01) s.cards.delete(k);
    }
  }
  if (m.arc) stepArc(s, m); else s.am = 0;
  stepJump(s, m);
  const wq = Math.max((m.arc ? 5 : 6.5) / m.dur, s.rate * 1.9);
  s.qv += (wq * wq * (s.idx - s.q) - 2 * 0.82 * wq * s.qv) * DT; s.q += s.qv * DT;
  const wh = s.p ? 75 : 24;
  s.hv += (wh * wh * ((s.p ? s.f : s.idx) - s.h) - 2 * 0.8 * wh * s.hv) * DT; s.h += s.hv * DT;
  s.popv += (-1600 * s.pop - 2 * 0.3 * 40 * s.popv) * DT; s.pop += s.popv * DT;
  s.press += ((s.p && s.fx >= 0 ? 1 : 0) - s.press) * 22 * DT;
  s.swv += (-170 * s.sw - 2 * 0.42 * 13 * s.swv) * DT; s.sw += s.swv * DT;
}
const isMoving = s => s.cards.size > 0 || s.am > 0.012 || s.p || Math.abs(s.f - s.idx) > 0.55 || Math.abs(s.qv) > 0.002 || Math.abs(s.idx - s.q) > 0.0005 ||
  Math.abs(s.swv) > 0.002 || Math.abs(s.popv) > 0.01 || Math.abs(s.hv) > 0.002 || s.press > 0.005;

const poseOf = s => ({ q: s.q, idx: s.idx, h: s.h, pop: s.pop, press: s.press, sw: s.sw, jm: new Map([...s.jm].map(([k, c]) => [k, [c.b, c.v]])), fx: s.fx, fy: s.fy, am: s.am, qv: s.qv, arc: new Map([...s.arc].map(([k, c]) => [k, [c.e, c.v, c.s, c.x, c.r]])),
  cards: new Map([...s.cards].map(([k, c]) => [k, [c.u, c.v]])) });
function mixPose(a, b, t) {
  const l = (x, y) => x + (y - x) * t, cards = new Map();
  for (const [k, c] of b.cards) { const o = a.cards.get(k); cards.set(k, o ? [l(o[0], c[0]), l(o[1], c[1])] : [c[0], c[1]]); }
  for (const [k, c] of a.cards) if (!b.cards.has(k)) cards.set(k, k < b.idx ? [l(c[0], 1), c[1]] : [l(c[0], 0), 0]);
  return { ...b, out: a.out != null && b.out != null ? l(a.out, b.out) : b.out, q: l(a.q, b.q), h: l(a.h, b.h), pop: l(a.pop, b.pop), sw: l(a.sw, b.sw), cards, jm: new Map([...b.jm || []].map(([k, c]) => { const o = a.jm?.get(k); return [k, o ? [l(o[0], c[0]), l(o[1], c[1])] : c]; })), arc: new Map([...b.arc].map(([k, c]) => { const o = a.arc.get(k); return [k, o ? c.map((v, i) => l(o[i], v)) : c]; })) };
}

/* Auto play. ph is time measured in prints (seconds / "every"), the result is a dial position.
   cycleOf() says how long one full pass is and whether it ends with a hold (shot) or loops. */
const STOPGO = 14, sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function cycleOf(mode, n) {
  const m = Math.max(1, n - 1);
  return { loop: { len: n }, beat: { len: n }, double: { len: n % 2 ? 2 * n : n }, bounce: { len: 2 * m }, swing: { len: 2 * m }, scratch: { len: 3.6 * m }, rewind: { len: m * 1.3 + 3 }, stopgo: { len: n + STOPGO },
    once: { len: m, shot: true }, deal: { len: m, shot: true }, rush: { len: m, shot: true }, brake: { len: (m + n) * 0.8, shot: true } }[mode] || { len: n };
}
function autoPos(mode, ph, n) {
  const m = Math.max(1, n - 1), C = cycleOf(mode, n).len, x = ph / C, T = 2 * Math.PI;
  switch (mode) {
    case 'once': return Math.min(ph, m);
    case 'deal': return m - Math.min(ph, m);
    case 'rush': return m * Math.pow(Math.min(1, x), 2.3);
    case 'brake': return (m + n) * (1 - Math.pow(1 - Math.min(1, x), 2.6));
    case 'beat': return Math.floor(ph) + sm((ph - Math.floor(ph) - 0.72) / 0.28);
    case 'double': { const k = Math.floor(ph / 2), r = ph - 2 * k; return 2 * k + sm((r - 0.1) / 0.25) + sm((r - 0.6) / 0.25); }
    case 'bounce': { const y = ph % (2 * m); return y < m ? y : 2 * m - y; }
    case 'swing': return m * (0.5 - 0.5 * Math.cos(ph / m * Math.PI));
    case 'scratch': { const s = m * (0.5 - 0.5 * Math.cos(T * x)), a = Math.sin(T * Math.round(C * 0.18) * x) * Math.pow(Math.sin(T * 1.5 * x), 2); return Math.max(0, Math.min(m, s + Math.min(2.6, m * 0.3) * a)); }
    case 'rewind': { const y = ph % C; return y < m ? y : y < m + 1.5 ? m : y < m * 1.3 + 1.5 ? m * (1 - sm((y - m - 1.5) / (m * 0.3))) : 0; }
    case 'stopgo': { const l = Math.floor(ph / C), y = ph - l * C, a = Math.round(n * 0.45); return l * n + (y < a ? y : y < a + STOPGO ? a : y - STOPGO); }
    default: return ph;
  }
}
