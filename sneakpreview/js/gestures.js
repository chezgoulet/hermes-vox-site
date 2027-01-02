// What the body does with each object, on the same clock as its path. An entry returns
//   at: the point it attends to      h, f: how far hands and feet reach for it, 0 to 1
//   s: smelling   t, u: tail curled sideways or up   w: tail wag   pat: hands take turns
//   one: one hand only   nod: a jerk of the head
// An object without an entry still works: the animal looks ahead and sniffs now and then.
{
const { turnP, ease, clamp, lerp, fr, HOP, BEAT, PEN, HAND, DAY, cell, wayAt, TT, WH, orbit, VX, fly, ballAt, hit, lev, BL, ND, PIN, WAY } = Objects.kit, L = Objects.list, { sin, cos, abs, hypot, floor, min, max, PI, exp } = Math;
const near = (x, c, w) => exp(-(((x - c) / w) ** 2)), on = (c, a, b) => c > a && c < b ? 1 : 0, mul = (p, k) => [p[0] * k, p[1] * k, p[2] * k], add = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
const G = {
  globe: (a, S, p) => { const c = fr(a / 1.5), m = hypot(...p); return { at: mul(p, 1 / m), h: on(c, .6, .98), f: c < .2 || c > .75 ? 1 : 0, s: on(c, .84, 1), u: c < .15 ? .5 : 0, w: near(c, .2, .15) }; },
  radar: (a, S, p) => { const n = a / 1.5, c = fr(n); return { at: BL[(floor(n) + 1) % 5], h: on(c, .45, 1), f: c < .15 || c > .8 ? 1 : 0, w: near(c, .02, .16) * 1.6, s: on(c, .9, 1), u: near(c, .05, .12) * .7 }; },
  terminal: (a, S, p) => { const q = TT(a); return q.p < 8 ? { at: [p[0] + .16, p[1], .02], h: q.f < .7 ? 1 : 0, pat: 1, w: q.f > .7 ? 1.2 : .1, u: q.f > .7 ? .5 : 0 } : { at: [0, 0, 0], s: 1, w: .4 }; },
  constellation: (a, S, p) => { const n = a / BEAT, c = fr(n), i = floor(n) + (c > .4 ? 1 : 0); return { at: turnP(ND[HOP[i % 10]], a * .16), h: on(c, .55, .97), f: c < .22 || c > .8 ? 1 : 0, u: near(c, .5, .2) * .8, w: near(c, .12, .12) * 1.2 }; },
  tank: (a, S, p) => { const f = fr(a / 4.6); return f < .3 ? { at: [p[0] * .7, -.94, p[2] * .7], s: on(f, .08, .28), h: on(f, .08, .28) * .6, pat: 1 } : { at: [p[0] * .5, p[1] + .6, p[2] * .5], w: on(f, .42, .66) * 1.7, h: on(f, .72, .9), u: near(f, .75, .08) * .8 }; },
  hourglass: (a, S, p) => { const c = a % 15; if (c > 12.4 && c < 14.6) return { at: mul(p, .72), h: 1, f: 1, w: 1, pat: on(c, 12.4, 13) }; if (c > 11.6) return { at: [0, .05, 0], s: 1 }; const k = c % 3.8; return { at: [0, lerp(.1, -.6, c / 12), 0], h: on(k, 1.1, 2.2), pat: 1, s: on(k, 2.4, 3.2), t: .5 * sin(c * 1.4) }; },
  vortex: (a, S, p) => { const c = a % WH; return c < 4.6 ? { at: [p[0] * 1.35, p[1] - .1, p[2] * 1.35], h: .9, f: .7, t: .5 * sin(a * 5), one: 1 } : { at: [0, 1.1, 0], w: on(c, 4.6, 5.6) * 1.6, h: on(c, 5.5, 6.3), u: near(c, 5.9, .3) * .8 }; },
  book: (a, S, p) => { const c = a % 11; if (c < 7.6) { const k = c % 3.8; return { at: [p[0] + .2, .1, p[2] - .03], h: 1, one: 1, s: on(k, .1, .6), t: .4 * sin(c * 1.7), nod: -.08 * sin(c * 9) }; } const q = ease((c - 8.3) / 1.7) * PI; return { at: c < 10 ? [cos(q) * .95, .08 + sin(q) * .93, .25] : [-.7, .1, .1], h: on(c, 7.7, 10.05), f: on(c, 8.2, 9), w: on(c, 8.3, 9.6) * 1.2, pat: on(c, 10, 11) }; },
  write: (a, S, p) => { const n = PEN(a); return { at: [n.x + .13, n.y + .2, .14 + n.up], h: 1, t: .45 * sin(a * 2.1), s: on(n.p, 6.2, 7), w: n.up * 3 }; },
  envelope: (a, S, p) => { const c = a % 7; return c < 2.15 ? { at: [0, max(.35, p[1] - .28), .02], h: on(c, .7, 2.1), f: on(c, 1.5, 2.1), pat: on(c, .6, 2), w: on(c, 1, 2), s: on(c, .1, .6) } : c < 3.9 ? { at: [0, .0, .12], h: on(c, 2.6, 3.7), pat: on(c, 3.1, 3.7), f: on(c, 2.9, 3.4), w: .8 } : { at: [0, 0, 0], s: on(c, 4, 4.8), t: .8 * sin(c * 4) }; },
  calendar: (a, S, p) => { const c = a % 9, n = c / .58, i = floor(n), f = n - i; if (i < 9) { const q = cell(DAY[i + (f > .35 ? 1 : 0)]); return { at: [q[0], q[1], 0], h: on(f, .5, .97), f: f < .2 || f > .8 ? 1 : 0, s: i > 6 ? 1 : 0, u: near(f, .45, .2) * .7, w: .3 }; } return { at: [.28, -.07, 0], h: on(c, 5.2, 5.9), pat: 1, w: 1 }; },
  clock: (a, S, p) => { const q = HAND(a), c = fr(a / 1.25); return { at: [-sin(q + .07) * .6, cos(q + .07) * .6, .06], h: 1, f: c < .6 ? 1 : 0, w: c < .65 ? 1 : 0, s: on(c, .75, .95) }; },
  picture: (a, S, p) => { const c = a % 11; return c < 7 ? { at: [p[0] * .8, p[1], 0], t: 1.25 * sin(a * 7), u: .25, w: .6, h: .5, one: 1 } : { at: [.3, .25, 0], s: on(c, 7.3, 8.2), t: .5 * sin(a * 2) }; },
  cloud: (a, S, p) => { const c = a % 8; return c < 2.4 ? { at: [p[0], p[1] + .45, p[2] - .1], h: 1, pat: 1, t: .7 * sin(a * 3), s: on(c, 1.5, 2.2) } : c < 4 ? { at: [.05, .55, 0], h: 1, f: 1, pat: 1, w: 1.4 } : { at: [.5, .55, 0], s: on(c, 4.4, 5.1), u: .3 }; },
  checklist: (a, S, p) => { const n = a * .8 % 8, r = min(4, floor(n)), f = n - r, y = r => .68 - r * .34; return n < 4.4 ? { at: [-.66, y(f > .5 ? min(4, r + 1) : r), .03], h: f < .28 || f > .75 ? 1 : 0, one: 1, s: on(f, .6, .8), t: near(f, .1, .12), w: near(f, .12, .15) } : { at: [0, 0, 0], w: .9 }; },
  gears: (a, S, p) => { const T1 = 2 * PI / 1.15, c = a % (T1 * 5 / 3), k = c < T1 ? [-.42, -.12] : [.55, .24]; return { at: [lerp(p[0], k[0], .32), lerp(p[1], k[1], .32), 0], h: 1, f: 1, pat: .7, t: .5 * sin(a * 2.3), s: near(fr(a / 3), .5, .12) }; },
  record: (a, S, p) => { const air = clamp((p[1] - .2) * 4, 0, 1); return { at: [p[0] * .95, 0, p[2] * .95], h: .9 * (1 - air), f: 1 - air, t: .7 * sin(a * 3.1), u: air * .9, w: air, nod: .22 * sin(a * 6.2) }; },
  map: (a, S, p) => { const c = a % 9; if (c < 3.6) { const q = wayAt((c + .35) / 3.6); return { at: q, s: 1, h: .5, pat: 1, t: .5 * sin(a * 3) }; } const f = fr((c - 3.6) / .83), b = on(c, 4.4, 6.1); return { at: [PIN[0], PIN[1] + .45, PIN[2]], f: b * (f < .2 || f > .7 ? 1 : 0), h: b * on(f, .25, .7) * .5, u: b * near(f, .5, .2), w: .4 + b * .6, s: on(c, 7, 8) }; },
  house: (a, S, p) => { const c = a % 8.6; return c < 1.3 ? { at: [.31, -.55, .5], h: 1, pat: on(c, 0, 1), s: on(c, 0, .4), w: .5 } : c < 3 ? { at: [.36, .9, -.2], h: on(c, 2.1, 3), f: on(c, 2, 2.7), pat: 1, w: on(c, 2, 3) * 1.3 } : { at: [-.3, 0, .3], s: on(c, 5, 6), h: on(c, 4, 4.8) * .7, one: 1 }; },
  lock: (a, S, p) => { const c = a % 8; return c < 1.9 ? { at: [0, .35, 0], h: .9, f: on(c, .8, 1.5), t: .6 } : c < 3.4 ? { at: [0, -.33, .28], h: on(c, 2.3, 2.95), s: on(c, 2, 2.5), pat: on(c, 2.6, 2.9), nod: near(c, 2.66, .1) * -.5, w: on(c, 2.8, 3.4) * 1.4 } : { at: [0, .5, 0], t: .5 * sin(c * 2), w: .5 }; },
  aura: (a, S, p) => ({ at: [-p[0] * .8, p[1], -p[2] * .8], h: fr(a / 3) > .6 ? 1 : 0, t: 1.1, w: .7, s: on(fr(a / 5), .7, .9) }),
  iris: (a, S, p) => { const c = a % 7; return c > 5.9 || c < .5 ? { at: [0, 0, .1], s: on(c, 6.1, 7), h: c < .5 ? 1 : .4, f: 0, w: c < .5 ? 1.3 : 0 } : { at: [0, 0, 0], h: on(c, 2.7, 4) * .9, one: 1, t: .6 * sin(a * 2) }; },
  eye: (a, S, p) => { const c = a % 6.5; return { at: [0, .03, .22], h: on(c, 3, 3.5) + on(c, .8, 1.5) * .8, one: on(c, 3, 3.5) ? 0 : 1, pat: on(c, .8, 1.5), s: on(c, 2.3, 3.1), w: on(c, 3.3, 4.5) * 1.3, nod: near(c, 3.6, .15) * .5 }; },
  flame: (a, S, p) => { const c = a % 5; return c < 3 ? { at: [0, p[1] - .1, 0], h: 1, f: .5, pat: .5, u: .3, t: .4 * sin(a * 3), nod: near(c, 1.6, .12) * .6 } : { at: [0, -.7, 0], w: 1.2, s: on(c, 4.2, 4.9) }; },
  galaxy: (a, S, p) => ({ at: mul(p, .72), h: .9, f: .4, one: 1, t: .6 * sin(a * 2.6), s: on(fr(a / 7), .45, .6), w: .3 }),
  jellyfish: (a, S, p) => { const f = fr(a / 1.45); return { at: [p[0] * .8, .5, p[2] * .8], f: f < .15 || f > .75 ? 1 : 0, h: f > .82 || f < .1 ? 1 : 0, u: near(f, .45, .2), w: near(f, .08, .1) * 1.5, s: on(f, .9, 1) }; },
  burst: (a, S, p) => { const c = a % 4; return c < 1 ? { at: [0, 0, 0], s: on(c, .2, .85), h: on(c, .7, 1), one: 1, w: .3 } : { at: c < 2.5 ? add(p, -.2, .1, .25) : [0, 0, 0], h: on(c, 1, 2.3), nod: near(c, 1.2, .15) * .8, t: near(c, 1.5, .4) * 1.2, w: on(c, 1, 1.8) * 1.5, s: on(c, 3, 4) }; },
  ribbon: (a, S, p) => { const q = a * 1.25, r = .8; return { at: [cos(q + .18) * r, 0, sin(q + .18) * r], h: .9, f: 1, t: .6 * sin(a * 2.4), s: on(fr(a / 4), .6, .8) }; },
  blackhole: (a, S, p) => { const r = hypot(...p); return { at: [0, 0, 0], h: r < .75 ? 1 : 0, one: 1, w: r < .8 ? 1.5 : .3, s: on(r, .95, 1.4), t: .4 }; },
  bloom: (a, S, p) => { const c = a % 7; return { at: [0, .2, 0], s: on(c, 3.4, 4.75) + near(fr(c), .9, .12) * on(c, 0, 3), h: on(c, 3.9, 4.9), f: on(c, 4.2, 4.9), nod: near(c, 4.85, .12) * .9 - near(c, 5.08, .12) * 1.3, u: near(c, 5.1, .2) * .9, w: on(c, 4, 5) * .6 }; },
  soundwave: (a, S, p) => ({ at: [p[0], p[1] - .2, p[2]], f: 1, h: .35, t: .8 * sin(a * 2.7), u: .2, nod: .12 * sin(a * 6) }),
  lightning: (a, S, p) => { const n = floor(a / 1.6), f = fr(a / 1.6), H = hit(n + (f > .4 ? 1 : 0)); return { at: f < .4 ? [H[0], -.9, H[2]] : [H[0] * .4, .95, 0], f: on(f, .3, .55), h: f < .25 ? 1 : 0, w: on(f, .4, .95) * 1.6, nod: near(f, .05, .05) * .8, s: on(f, .25, .4) }; },
  atom: (a, S, p) => { const q = orbit(1, a * 1.95 + 2.1, a); return { at: q, h: hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < .7 ? 1 : .2, one: 1, w: .9, s: on(fr(a / 5), .5, .65) }; },
  ripples: (a, S, p) => { const g = clamp((fr(a / 2.1) - .3) / .6, 0, 1); return { at: add(p, 0, g > .5 ? -.6 : .6, 0), h: g > .55 ? 1 : 0, w: g < .35 ? 1.6 : .2, u: near(g, .5, .2) * .9, s: g == 0 ? .7 : 0 }; },
  octopus: (a, S, p) => { const k = Math.round(Math.atan2(p[2], p[0]) / (PI / 4)) * PI / 4; return { at: [cos(k) * .62, -.3, sin(k) * .62], h: 1, pat: .8, one: fr(a / 6) > .5 ? 1 : 0, s: on(fr(a / 4), .3, .5), t: .8 * sin(a * 2), w: .4 }; },
  sphere: (a, S, p) => { const f = fr(a / 1.25); return { at: [0, ballAt() - .3, 0], h: f < .1 || f > .86 ? 1 : 0, w: near(f, .5, .2), nod: near(f, .04, .07) * .7, f: 0, t: .5 * sin(a * 1.7) }; },
  helix: (a, S, p) => { const c = a % 5.4; return c < 3.9 ? { at: [p[0] * .6, p[1] - .1, p[2] * .6], h: 1, f: 1, pat: .8, t: .6, s: on(c, 1.5, 2.1) } : { at: [0, 1, 0], w: 1.5 }; },
  knot: (a, S, p) => ({ at: mul(p, 1.12), h: .9, f: .9, pat: 1, w: .8, s: on(fr(a / 3.9), .2, .35) }),
  aurora: (a, S, p) => ({ at: [p[0] + .28 * Math.sign(cos(a * .6)), p[1] - .05, p[2] * 1.2], h: 1, pat: 1, t: .9 * sin(a * 1.8), s: on(fr(a / 6), .4, .55) }),
  harmonograph: (a, S, p) => ({ at: [p[0], p[1] - .02, p[2] + .1], h: 1, one: 1, t: .5 * sin(a * 2), w: .2 }),
  tesseract: (a, S, p) => { let b = [0, 0, 0], m = 9; for (const v of VX()) { const d = hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]); if (d < m) { m = d; b = v; } } return { at: b, h: m < .55 ? 1 : 0, f: m < .3 ? 1 : 0, s: on(m, .55, .8), w: .5, t: .5 * sin(a * 2) }; },
  mandala: (a, S, p) => ({ at: [p[0] * .95 - p[1] * .2, p[1] * .95 + p[0] * .2, 0], h: 1, pat: 1, t: .7 * sin(a * 6.8), s: on(fr(a / 7.4), .3, .4) }),
  butterfly: (a, S, p) => { const c = fr(a / 4); return { at: fly(a), h: on(c, .3, .75), pat: 1, s: on(c, .8, 1), w: on(c, .1, .6) * 1.4, u: near(c, .5, .15) * .5 }; },
  flask: (a, S, p) => ({ at: [-p[0] * .5, p[1] + .3, -p[2] * .5], t: 1.3, w: .9, u: -.3, h: .5, s: on(fr(a / 5.7), .1, .3) }),
  rocket: (a, S, p) => ({ at: [0, p[1] + .35, 0], h: fr(a / 3.14) < .35 ? 1 : 0, w: 1.3, s: on(fr(a / 6.3), .6, .7) }),
  parcel: (a, S, p) => { const c = a % 6; return c < 1.6 ? { at: [.1, .22, .05], h: on(c, .5, 1.5), pat: on(c, .4, 1), f: on(c, 1, 1.6), s: on(c, 0, .5), w: on(c, 1, 2) } : c < 3 ? { at: [.5, -.2, .6], t: .8 * sin(a * 5) } : { at: [0, .1, 0], s: on(c, 3.3, 4.6), h: on(c, 4.1, 5), w: on(c, 4.4, 5.4) * 1.3 }; },
  bell: (a, S, p) => { const c = fr(a * 1.9 / PI); return { at: [0, -.52, 0], h: on(c, .1, .3), t: 1.5 * near(c, .6, .1) - .5 * near(c, .4, .1), w: .4, s: on(fr(a / 5), .8, .9) }; },
  camera: (a, S, p) => { const c = a % 5.5; return c > 1.3 && c < 3.1 ? { at: [.0, -.0, 1.7], h: on(c, 1.5, 2.9), one: 1, pat: 1, t: .9, u: .5, w: on(c, 2.3, 3) } : { at: [0, -.08, .45], s: on(c, .2, 1.2), nod: near(c, 3.2, .2) * .5, w: on(c, 3.2, 4) }; },
  plane: (a, S, p) => { const q = a * 2.2; return { at: [p[0], 0, sin(q) * .25], h: abs(p[0]) < .55 ? 1 : 0, f: abs(p[0]) < .5 ? .8 : 0, t: .6 * sin(a * 3), w: .5, s: on(fr(a / 7.8), .7, .8) }; },
  chart: (a, S, p) => { const n = a / .62 % 9, f = fr(n); return n < 5 ? { at: [p[0] + (f < .5 ? -.02 : .05), p[1] - .3, 0], h: on(f, .5, .97), f: f < .25 || f > .7 ? 1 : 0, u: near(f, .5, .2) * .7, w: near(f, .1, .12) } : { at: [.87, .8, 0], s: on(n, 5, 6), h: on(n, 5, 5.8), pat: 1, w: 1 }; },
  bulb: (a, S, p) => ({ at: [0, .25, 0], h: a % 6 < 2 ? 1 : 0, pat: 1, w: a % 6 < 2 ? 1.5 : .5, s: on(a % 6, 2.4, 3.1) }),
  puzzle: (a, S, p) => { const c = a % 7; return { at: [p[0] - .3, p[1] - .06, p[2] - .04], h: c < 3.3 ? 1 : 0, f: on(c, .5, 3) * .8, w: on(c, .5, 2.9), pat: on(c, 2.8, 3.3), s: on(c, 4, 4.8), nod: near(c, 2.85, .12) * -.4, t: on(c, 5, 6) * sin(c * 7) * .7 }; },
  branch: (a, S, p) => ({ at: [p[0], p[1] + .12, p[2] - .2], h: 1, f: 1, pat: 1, t: .5 * sin(a * 2.6), s: near(fr(a / .85), 0, .15) }),
  heart: (a, S, p) => { const f = fr(a); return { at: [0, .25, 0], h: f < .2 || f > .7 ? 1 : 0, f: f < .2 || f > .8 ? 1 : 0, u: near(f, .5, .2) * .7, w: near(f, .1, .12) * 1.2 }; }
};
for (const id in G) L[id].do = G[id];
}
