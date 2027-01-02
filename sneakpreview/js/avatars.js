// Avatars that are not built into engine.js. This file shows all that a new one needs: a name, a list of
// curves, what its body can do, where each particle sits (grow) and how the curves move (pose).
{
const { sin, cos, abs, sqrt, max, min, PI } = Math, TAU = PI * 2;
Vox.addForm('manta', {
  name: 'Manta ray', about: 'A second animal, here to test the plug-in point. Wide wings that carry the voice along their edges.',
  curves: [30, 12, 12, 7, 7], tail: 26, // spine, two wings (curves 1 to 6 carry the voice), two face fins
  body: { voice: 'Wing ripple', hands: 'Face fins', head: 'Head and curiosity', smell: 'Smelling', tail: 'Tail' },
  pose(P, K) {
    const { put, at, B, V, K0, bend, reach, lerp, say, lag, LEN, ss } = K, t = P.t, n = 30, ds = LEN / (n - 1); let x = 0, y = 0, z = 0;
    const beat = t * 1.5, heave = .07 * sin(beat - .6);
    for (let i = 0; i < n; i++) { const s = i / (n - 1), b = bend(P, s), th = b[0] * (s < .3 ? .55 : 1) + P.curve * (s - .2) * (.5 + s) + P.wave * .3 * s * s * sin(t * 1.3 - s * 5), ph = b[1] * (s < .3 ? .6 : 1) + .12 * sin(beat - .9 - s * 2) * s, r = P.roll * 1.2 + .06 * sin(t * .6), c = cos(ph), tx = cos(th) * c, ty = sin(ph), tz = -sin(th) * c; put(i, x, y, z, tx, ty, tz, -sin(r) * sin(th), cos(r), -sin(r) * cos(th)); x -= tx * ds; y -= ty * ds; z -= tz * ds; }
    at(.2); const c0 = B[0], c1 = B[1], c2 = B[2]; for (let i = 0; i < n; i++) { V[i * 12] -= c0; V[i * 12 + 1] -= c1 - heave; V[i * 12 + 2] -= c2; }
    for (let k = 0; k < 2; k++) { const sd = k ? -1 : 1; at(.13); const q = B.slice(); let px = q[0] + q[3] * .16 * sd, py = q[1] + q[4] * .16 * sd, pz = q[2] + q[5] * .16 * sd;
      for (let i = 0; i < 12; i++) { const v = i / 11, amp = P.still ? .1 : .42 + .3 * P.wave, el = amp * sin(beat - v * 1.5) * (.35 + v) + .1 + P.voice * (P.voiceAmt ?? 1) * say(P.c - v * lag) * .7 * sin(P.c * 13 - v * 9) * v + P.flare * .15 + sd * (P.hy || 0) * .15, sw = .18 + .75 * v * v - P.flare * .12, o = cos(el) * cos(sw) * sd, u = sin(el), f = -cos(el) * sin(sw), g = [0, 1, 2].map(j => q[3 + j] * o + q[6 + j] * u + q[9 + j] * f); put(K0[1 + k] + i, px, py, pz, ...g, q[6] * cos(el) - q[3] * sin(el) * sd, q[7] * cos(el) - q[4] * sin(el) * sd, q[8] * cos(el) - q[5] * sin(el) * sd); px += g[0] * .098; py += g[1] * .098; pz += g[2] * .098; } }
    for (let k = 0; k < 2; k++) { const sd = k ? -1 : 1; at(.03); const q = B, SD = [q[3] * sd, q[4] * sd, q[5] * sd], N = [q[6], q[7], q[8]], p = (o, u, f) => [0, 1, 2].map(j => q[j] + SD[j] * o + N[j] * u + q[9 + j] * f), a = p(.2, 0, 0), e = p(.24, -.02, .16), h = p(.16 + .03 * sin(t * 1.7 + k), -.06, .3); reach(P, k * 2, a, e, h, sd, SD, N, .42); for (let i = 0; i < 7; i++) { const v = i / 6, g = 1 - v; put(K0[3 + k] + i, ...[0, 1, 2].map(j => a[j] * g * g + 2 * e[j] * v * g + h[j] * v * v), ...[0, 1, 2].map(j => (e[j] - a[j]) * g + (h[j] - e[j]) * v), ...N); } }
  },
  grow(n, rnd, K) {
    const { SKIN, FLESH, GILL, EYE, LINE } = K.kinds, W = K.tab([[0, .2], [.06, .25], [.2, .27], [.34, .17], [.44, .05], [.6, .022], [1, .008]]), H = K.tab([[0, .05], [.1, .12], [.2, .14], [.34, .09], [.44, .04], [.6, .02], [1, .008]]), chord = v => .96 * (1 - v) ** .75 + .04;
    return K.tissue(n, rnd, (p, rnd, o) => { const r = rnd(), r2 = rnd(), th = rnd() * TAU;
      if (p < .5) { const sd = r < .5 ? 1 : -1, v = r2 ** 1.25, q = rnd(), c = chord(v), top = rnd() < .6 ? 1 : -1, spot = sin(v * 19 + q * 7) * sin(q * 13 - v * 5) > .55 && top > 0; o.k = sd > 0 ? 1 : 2; o.u = v; o.a = -sd * (.26 - q) * c; o.b = top * .1 * (1 - v) * sin(PI * min(1, q * .9 + .08)); o.nb = top; o.na = .2 * sd; o.lit = spot ? 1.5 : top > 0 ? .95 : .7; o.deep = top > 0 ? .25 + .3 * q : 0; o.col = spot ? 1.2 : .03; o.size = .85; o.occ = .2; o.soft = .1 + .3 * v; o.ord = .9 - .7 * v; }
      else if (p < .68) { const s = r ** 1.2, c = cos(th), q = sin(th); o.u = s; o.a = W(s) * c; o.b = H(s) * q; o.na = c * .6; o.nb = q; o.lit = s > .42 ? 1.5 : 1.15; o.deep = q > 0 ? .3 : 0; o.size = .85; o.occ = .25; o.soft = .05 + .2 * s; o.ord = 1.05 - s; }
      else if (p < .74) { const s = r * .36; o.kind = FLESH; o.u = s; const d = sqrt(r2) * .8; o.a = W(s) * cos(th) * d; o.b = H(s) * sin(th) * d; o.nb = 1; o.lit = .11; o.deep = .5; o.size = 3.4; o.occ = .3; o.ord = 1; }
      else if (p < .85) { const sd = r < .5 ? 1 : -1, v = r2, halo = rnd() > .72; o.kind = GILL; o.k = sd > 0 ? 1 : 2; o.u = v; o.a = -sd * .27 * chord(v) + (rnd() - .5) * .012; o.b = (rnd() - .5) * .012; o.nb = 1; o.lit = halo ? .07 : 1.3; o.size = halo ? 6 : .9; o.glow = halo ? 1 : 0; o.col = .8 + .2 * v; o.occ = halo ? 0 : .1; o.soft = .25; o.ord = .6 - .5 * v; }
      else if (p < .94) { o.k = r < .5 ? 3 : 4; o.u = r2; const R = .05 * (1 - r2 * .55); o.a = cos(th) * R * .5; o.b = sin(th) * R * 1.5; o.na = cos(th); o.nb = sin(th); o.lit = 1.4; o.col = .1 + .6 * r2; o.size = .8; o.ord = 1.1; }
      else if (p < .955) { const sd = r < .5 ? 1 : -1, rim = r2 > .5, q = (rnd() - .5) * 2; o.kind = EYE; o.u = .05; o.a = sd * (.25 + .012 * (1 - q * q)); o.b = .03 + sin(th) * .03 * (rim ? 1.15 : abs(q)); o.f = cos(th) * .03 * (rim ? 1.15 : abs(q)); o.na = sd * .8; o.nb = .55; o.lit = rim ? .8 : 0; o.col = 1.3; o.size = rim ? .45 : 1.1; o.occ = rim ? .1 : .9; o.ord = 1.4; }
      else { const sd = r < .5 ? 1 : -1, j = Math.floor(r2 * 5); o.kind = LINE; o.u = .16 + j * .035; o.a = sd * (.07 + .13 * rnd()); o.b = -H(o.u) * .95; o.nb = -1; o.lit = 1.2; o.col = .8; o.size = .7; o.ord = .9; }
    });
  }
});
// No avatar: every state is one of the shapes, as in Hermes Vox today. The person can choose which
Vox.addForm('shapes', { name: 'Shapes only', about: 'No creature. Every state is one of the shapes, as in Hermes Vox today.', plain: true, shapes: { rest: 'aura', listen: 'iris', speak: 'soundwave', hatch: 'atom', home: 'bloom' } });
Vox.addForm('none', { name: 'Nothing', about: 'Words and buttons only. Nothing is drawn, which also saves battery.', plain: true, blank: true, shapes: { rest: 'aura', listen: 'iris', speak: 'soundwave', hatch: 'atom', home: 'bloom' } });
}
