// Voxolotl particle prototype, second body. The creature is a posed skeleton (spine, six gill
// stalks, four limbs, eighteen digits) and every particle has a fixed place in the tissue around
// it. Each frame: pose the skeleton, place the particles, light them, sort them by depth, and draw
// far to near. Near particles absorb light from those behind, which is what makes it solid.
// A particle can also leave: into an object (objects.js), a ring of choices, or a hatchling.
// A form (an avatar) is data plus two functions, grow and pose, added with Vox.addForm. The engine
// only tells it where to look, what to touch, when to sniff and how to hold its tail; see avatars.js.
const Vox = (() => {
  const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, sqrt = Math.sqrt, min = Math.min, max = Math.max, hypot = Math.hypot;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, f) => a + (b - a) * f, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const PAL = {
    body: { cyan: [.1, .74, 1], rose: [1, .55, .66], gold: [1, .74, .3], moss: [.5, .76, .42] },
    deep: { cyan: [.05, .16, .62], rose: [.55, .1, .4], gold: [.55, .2, .05], moss: [.1, .22, .2] },
    gill: { coral: [1, .3, .24], violet: [.56, .32, 1], cyan: [.25, .9, 1] }
  };
  const T = { x: 0, y: 0, a: 0, c: 0, s: 1 }; // an emblem target: place, light, 0 body..1 gill..2 white, size

  // ---- anatomy. s runs from snout (0) to tail tip (1); lengths are in units of a 3-long animal ----
  const LEN = 3, tab = t => s => { for (let i = 1; i < t.length; i++) if (s <= t[i][0]) { const a = t[i - 1], b = t[i], f = (s - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], f * f * (3 - 2 * f)); } return t[t.length - 1][1]; };
  const W0 = tab([[0, .27], [.05, .34], [.105, .405], [.16, .385], [.215, .235], [.27, .2], [.38, .235], [.47, .22], [.55, .16], [.64, .105], [.78, .06], [.92, .03], [1, .01]]);
  const H0 = tab([[0, .07], [.05, .11], [.12, .155], [.2, .165], [.28, .175], [.38, .205], [.48, .185], [.56, .16], [.68, .115], [.82, .07], [1, .015]]);
  const round = s => s < .05 ? sqrt(max(0, 1 - (1 - s / .05) ** 2)) : 1, wide = s => W0(s) * round(s), high = s => H0(s) * (.35 + .65 * round(s));
  const finUp = tab([[0, 0], [.24, 0], [.4, .05], [.58, .12], [.74, .19], [.88, .17], [.97, .08], [1, .02]]), finDn = tab([[0, 0], [.54, 0], [.64, .07], [.78, .13], [.9, .11], [.97, .05], [1, .01]]);
  // curves: 0 spine, 1-6 gills, 7-10 limbs, 11-28 digits. Each sample holds place, side, up, forward.
  let KN = [44, ...Array(6).fill(10), ...Array(4).fill(8), ...Array(18).fill(3)], K0 = [], NS = 0, FORM = null; for (const k of KN) { K0.push(NS); NS += k; }
  const DIG = []; for (let l = 0; l < 4; l++) for (let d = 0, n = l % 2 ? 5 : 4; d < n; d++) DIG.push([l, d / (n - 1) * 2 - 1]);
  let V = new Float32Array(NS * 12); // scratch in body space
  function put(i, px, py, pz, tx, ty, tz, ux, uy, uz) { // build side and up around a forward direction
    let n = 1 / (sqrt(tx * tx + ty * ty + tz * tz) || 1); tx *= n; ty *= n; tz *= n;
    let sx = ty * uz - tz * uy, sy = tz * ux - tx * uz, sz = tx * uy - ty * ux; n = 1 / (sqrt(sx * sx + sy * sy + sz * sz) || 1); sx *= n; sy *= n; sz *= n;
    const o = i * 12; V[o] = px; V[o + 1] = py; V[o + 2] = pz; V[o + 3] = sx; V[o + 4] = sy; V[o + 5] = sz;
    V[o + 6] = sy * tz - sz * ty; V[o + 7] = sz * tx - sx * tz; V[o + 8] = sx * ty - sy * tx; V[o + 9] = tx; V[o + 10] = ty; V[o + 11] = tz;
  }
  const B = new Float32Array(12); function at(s) { const g = s * (KN[0] - 1), i = min(KN[0] - 2, g | 0), f = g - i; for (let k = 0; k < 12; k++) B[k] = lerp(V[i * 12 + k], V[i * 12 + 12 + k], f); }
  // the sound the gills carry. This stands in for the real speech level: syllables in phrases, with pauses
  const say = c => { const ph = ss(-.75, -.35, sin(c * .83) + .4 * sin(c * .31)); return ph * clamp(.28 + .62 * abs(sin(c * 6.1) * sin(c * 2.9 + 1)) + .25 * sin(c * 10.7), 0, 1); };
  const BARS = 25, lag = .42; // a bar near the tip shows what was said a moment ago, so the wave travels outwards
  const bar = (k, j, c, speak, hear, rest) => { const u = j / (BARS - 1); let v = 0;
    if (speak > .01) { const a = c - u * lag; v += speak * say(a) * (.16 + .84 * abs(sin(a * (21 + k * 2.3) + k) * sin(a * (9.3 - k * .6) + k * 2)) ** .7) * (.8 + .5 * sin(u * PI_)); }
    if (hear > .01) v += hear * .5 * say(c * .9 + 40 - (1 - u) * lag) * (.5 + .5 * abs(sin(c * 7 + u * 9 + k))); // listening: sound arrives from the tips inwards
    return v + rest * .34 * max(0, sin(c * 1.15 - u * 2.4 + k * .35)) ** 3; };
  const PI_ = Math.PI, GB = new Float32Array(7 * BARS);
  // P.hy, P.hp turn the head. P.trY, P.trP bend the body along the way it came. P.wag, P.tc, P.tu move the
  // tail. P.hand holds a point and a weight for each limb. All of it is in the animal's own space.
  const ZERO = new Float32Array(8), tr = (a, s) => { const g = clamp((s - .16) / .12, 0, 6.999), i = g | 0; return s < .16 ? 0 : lerp(a[i], a[i + 1], g - i); };
  const bend = (P, s) => { const nk = 1 - ss(.08, .3, s), tl = ss(.42, 1, s); return [(P.hy || 0) * nk + tr(P.trY || ZERO, s) + (P.tc || 0) * tl + (P.wag || 0) * tl * .75 * sin(P.c * 9.5 - s * 5), (P.hp || 0) * nk + tr(P.trP || ZERO, s) + (P.tu || 0) * tl]; };
  // a limb: from the shoulder a, by the elbow e, to the hand h. It reaches for P.hand[l] as far as its length allows
  const reach = (P, l, a, e, h, sd, SD, N, far = .62) => { const H = P.hand?.[l]; if (!H || H[3] < .01) return; const d = [H[0] - a[0], H[1] - a[1], H[2] - a[2]], q = hypot(...d) + 1e-4, L = min(q, far), w = H[3]; for (let j = 0; j < 3; j++) { const g = a[j] + d[j] / q * L; h[j] = lerp(h[j], g, w); e[j] = lerp(e[j], (a[j] + g) / 2 + SD[j] * .11 * (1.3 - L / far) + SD[j] * .05 - N[j] * .05, w); } };
  function swim(P) { // P: yaw, elev, pitch, roll, size, x, y, z, t, wave, curve, lift, flare, voice, ctr, still
    const t = P.t, n = KN[0], ds = LEN / (n - 1); let x = 0, y = 0, z = 0;
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1), th = P.curve * (s - .2) * (1 + s) + P.wave * (.03 + .95 * s * s) * sin(t * 2 - s * 5.6) - P.wave * .07 * sin(t * 2 + .6) + bend(P, s)[0], ph = -P.lift * max(0, s - .2) + .05 * sin(t * .7 - s * 3) + bend(P, s)[1];
      const r = P.roll * (1 - s * .6) + .07 * sin(t * .8 - s * 4), c = cos(ph), tx = cos(th) * c, ty = sin(ph), tz = -sin(th) * c;
      put(i, x, y, z, tx, ty, tz, -sin(r) * sin(th), cos(r), -sin(r) * cos(th)); x -= tx * ds; y -= ty * ds; z -= tz * ds;
    }
    at(P.ctr); const cx = B[0], cy = B[1], cz = B[2]; for (let i = 0; i < n; i++) { V[i * 12] -= cx; V[i * 12 + 1] -= cy; V[i * 12 + 2] -= cz; }
    for (let k = 0; k < 6; k++) { // gills: each stalk has its own rhythm, and now and then one flicks
      const sd = k < 3 ? 1 : -1, m = k % 3, own = k * 1.9 + m, fl = max(0, sin(t * (.31 + k * .043) + own * 2.3)) ** 40 * .55;
      at(.172 + m * .013); const bx = [.25, .29, .27][m] * sd, by = [.115, .055, -.02][m], q = B.slice();
      let px = q[0] + q[3] * bx + q[6] * by, py = q[1] + q[4] * bx + q[7] * by, pz = q[2] + q[5] * bx + q[8] * by; const len = (1 + .32 * P.voice) * [.68, .8, .62][m] * (1 + (k * 37 % 5 - 2) * .035), dl = len / 9;
      for (let i = 0; i < 10; i++) {
        const v = i / 9, el = P.voice * [.36, .0, -.42][m] + [.6, .2, -.2][m] + P.flare * [-.02, -.02, -.06][m] + [.05, -.06, .02, -.06, .05, -.03][k] + sin(t * (.9 + m * .13) + own) * .07 + sin(t * 1.35 - v * 2.6 + own) * .16 * v + P.voice * (P.voiceAmt ?? 1) * say(P.c - v * lag) * (sin(P.c * 12 - v * 10 + own) * 1.12 + sin(P.c * 21 - v * 17 + own * 2) * .5) * min(1, v * 2) + (.3 - m * .2) * v - (.3 + P.flare * .2) * v * v - P.slow * .25 * v;
        const sw = lerp(1.02, .36, P.flare) + (k * 29 % 7 - 3) * .03 + [.0, .1, .22][m] + v * lerp(.55, .75, P.flare) + fl * (1 - v * .3) + sin(t * 1.1 - v * 2 + own * 1.7) * .11 * v;
        const o = cos(el) * cos(sw) * sd, u = sin(el), f = -cos(el) * sin(sw), gx = q[3] * o + q[6] * u + q[9] * f, gy = q[4] * o + q[7] * u + q[10] * f, gz = q[5] * o + q[8] * u + q[11] * f;
        put(K0[1 + k] + i, px, py, pz, gx, gy, gz, q[6], q[7], q[8]); px += gx * dl; py += gy * dl; pz += gz * dl;
      }
    }
    for (let l = 0; l < 4; l++) { // limbs: slow paddling, trailing when it glides
      const sd = l < 2 ? 1 : -1, hind = l % 2; at(hind ? .525 : .262); const q = B, w = P.slow * .0, st = sin(t * 1.9 + l * 2.4) * (P.still ? .05 : .22 * (1 + .9 * (P.paddle || 0))), sp = P.flare, tk = (P.tuck || 0) * (hind ? .8 : 1);
      const P3 = (o, u, f) => [q[0] + q[3] * o * sd + q[6] * u + q[9] * f, q[1] + q[4] * o * sd + q[7] * u + q[10] * f, q[2] + q[5] * o * sd + q[8] * u + q[11] * f];
      const a = P3(.14, -.09, 0), e = P3(.36 + sp * .03, -.15 - sp * .03 + st * .1, (hind ? -.05 : -.08) + st * .22), h = P3(.43 + sp * .07 - tk * .19, -.29 + st * .1 - w + tk * .1, (hind ? -.24 : -.16) + sp * .2 + st * .42 - tk * .3), N = [q[6], q[7], q[8]], F = [q[9], q[10], q[11]], SD = [q[3] * sd, q[4] * sd, q[5] * sd]; reach(P, l, a, e, h, sd, SD, N);
      for (let i = 0; i < 8; i++) { const v = i / 7, g = 1 - v, k0 = g * g, k1 = 2 * v * g, k2 = v * v, p = j => a[j] * k0 + e[j] * k1 + h[j] * k2, d = j => (e[j] - a[j]) * g + (h[j] - e[j]) * v; put(K0[7 + l] + i, p(0), p(1), p(2), d(0), d(1), d(2), ...N); }
      const grip = P.hand?.[l]?.[3] || 0; DIG.forEach(([dl, g], j) => { if (dl != l) return; const an = g * (.95 + .3 * grip) + .5 + .5 * grip, L = .165 * (1 - .22 * g * g) * (hind ? 1.08 : 1), d = k => (SD[k] * cos(an) + F[k] * sin(an)) * .95 - N[k] * (.28 + .1 * sin(t * 1.1 + j) + grip * .35 * sin(P.c * 5 + j * 1.3) ** 2); for (let i = 0; i < 3; i++) { const v = i / 2 * L; put(K0[11 + j] + i, h[0] + d(0) * v, h[1] + d(1) * v, h[2] + d(2) * v, d(0), d(1), d(2), ...N); } });
    }
  }
  function pose(out, P) { // the form poses itself, then the engine turns it and puts it in the water
    FORM.pose(P, KIT);
    const cp = cos(P.pitch || 0), sp = sin(P.pitch || 0), cy2 = cos(P.yaw), sy = sin(P.yaw), ce = cos(P.elev), se = sin(P.elev), K = P.size;
    for (let o = 0; o < NS * 12; o += 3) { const x0 = V[o], y0 = V[o + 1], x = x0 * cp - y0 * sp, y = x0 * sp + y0 * cp, z = V[o + 2], X = x * cy2 + z * sy, Z = -x * sy + z * cy2, Y = y * ce - Z * se, Q = y * se + Z * ce; if (o % 12) { out[o] = X; out[o + 1] = Y; out[o + 2] = Q; } else { out[o] = X * K + P.x; out[o + 1] = Y * K + P.y; out[o + 2] = Q * K + P.z; } }
  }

  // ---- tissue: where each particle lives. Written once, never recomputed -------------------------
  // fields: curve, u along it, offsets side/up/forward, normal side/up/forward, light, colour mix,
  // size, absorption, softness (0 held firmly .. 1 trails), order in which it lets go (0 first)
  const SKIN = 0, FLESH = 1, FIN = 2, GILL = 3, EYE = 4, LINE = 5, MOTE = 6;
  const eyeAt = [wide(.07) * cos(.86) ** .78, high(.07) * sin(.86) ** .78];
  // tissue for any form: cell(p, rnd, o) fills in one particle; water specks and the order of letting go are added here
  function tissue(n, rnd, cell) {
    const F = k => new Float32Array(n * k), A = { kind: new Uint8Array(n), k: new Uint8Array(n), glow: new Uint8Array(n), bar: new Uint8Array(n) }, num = ['u', 'a', 'b', 'f', 'na', 'nb', 'nf', 'lit', 'col', 'deep', 'size', 'occ', 'soft', 'ord', 'ph']; for (const q of num) A[q] = F(1);
    for (let i = 0; i < n; i++) { const o = { kind: SKIN, k: 0, u: 0, a: 0, b: 0, f: 0, na: 0, nb: 0, nf: 0, lit: 1, col: 0, deep: 0, size: 1, occ: .2, soft: 0, ord: .5, glow: 0, bar: 0 }; if (i % 28 == 27) { const q = rnd(); Object.assign(o, { kind: MOTE, u: rnd(), a: rnd() * 2 - 1, b: rnd() * 2 - 1, f: rnd() * 2 - 1, lit: .2 + .6 * q ** 4, col: rnd() < .12 ? 1 : 0, size: .6 + rnd() * .8, occ: 0, soft: 1, ord: rnd() }); } else cell((i + .5) / n, rnd, o); o.ord = o.kind == MOTE ? o.ord : clamp(o.ord * .8 + (rnd() - .5) * .34, 0, 1.3); o.ph = rnd(); for (const q in o) A[q][i] = o[q]; }
    const by = [...Array(n).keys()].sort((x, y) => A.ord[x] - A.ord[y]); A.rank = F(1); by.forEach((i, j) => A.rank[i] = j / n); return A;
  }
  function grow(n, rnd) {
    const F = k => new Float32Array(n * k), A = { kind: new Uint8Array(n), k: new Uint8Array(n), u: F(1), a: F(1), b: F(1), f: F(1), na: F(1), nb: F(1), nf: F(1), lit: F(1), col: F(1), deep: F(1), size: F(1), occ: F(1), soft: F(1), ord: F(1), ph: F(1), glow: new Uint8Array(n), bar: new Uint8Array(n) };
    const spots = Array.from({ length: 95 }, () => [rnd() * .95, rnd() * TAU, .018 + rnd() ** 2 * .05, rnd() < .2 ? -1 : 1]);
    const mott = (s, a) => { let d = 0; for (const p of spots) { const x = (s - p[0]) * 2.2, y = (((a - p[1]) % TAU + TAU + Math.PI) % TAU - Math.PI) * .13, r = sqrt(x * x + y * y) / p[2]; if (r < 1.25) d = abs(d) > 1 - r * .7 ? d : p[3] * (1 - r * .7); } return d; };
    const fr = [.385, .48, .555, .575, .6, .623, .675, .875, .964, 1].map(v => v); // shares, cumulative
    const area = s => wide(s) + high(s); let along = (lim, f = area) => { for (;;) { const s = rnd() * lim; if (rnd() * 1.1 < (s < .055 ? 1 : f(s) * (s < .2 ? 1.75 : 1))) return s; } };
    for (let i = 0; i < n; i++) {
      const p = (i + .5) / n; let kind, k = 0, u = 0, a = 0, b = 0, f = 0, na = 0, nb = 0, nf = 0, lit = 1, col = 0, deep = 0, size = 1, occ = .2, soft = 0, ord = .5; const th = rnd() * TAU, r1 = rnd(), r2 = rnd(), r3 = rnd();
      const ring = (s, th, d) => { const c = cos(th), q = sin(th), e = s < .2 ? .78 : .95, w = wide(s), h = high(s) * (q < 0 ? .82 : 1); u = s; a = w * d * Math.sign(c) * abs(c) ** e; b = h * d * Math.sign(q) * abs(q) ** e; na = c / max(w, .02); nb = q / max(h, .02); const g = 1 / sqrt(na * na + nb * nb); na *= g; nb *= g; nf = s < .05 ? 1.9 * (1 - s / .05) + .6 : (wide(s + .01) - wide(s - .01)) / .06 * .8; const m = 1 / sqrt(1 + nf * nf); na *= m; nb *= m; nf *= m; };
      if (p < fr[0]) { // skin, mottled, darker on the back and paler below, faint folds along the flank
        kind = SKIN; const s = along(.985); ring(s, th, 1 - r1 * r1 * .07); const m = mott(s, th), rib = s > .24 && s < .53 ? max(0, cos((s - .24) * TAU * 42)) ** 6 * abs(cos(th)) : 0;
        deep = clamp(.04 + .12 * nb + max(0, m) * .9 + rib * .3, 0, 1); lit = (1.45 - 1.0 * max(0, m) - .4 * rib) * (m < 0 ? 1.7 : 1); col = m < 0 ? 1.55 : s < .24 && s > .15 ? .22 * abs(na) : .02; size = .74 + .5 * r2 * r2; occ = .28; soft = .04 + .16 * s * s; ord = 1.02 - s;
        if (s < .1 && b > 0) { const c0 = eyeAt, dx = abs(a) - c0[0], dy = b - c0[1], dz = (s - .07) * LEN, q = sqrt(dx * dx + dy * dy + dz * dz); if (q < .028) { lit = 0; occ = .05; } else if (q < .06) deep *= .4; }
        if (abs(b + .018) < .011 && s < .125 && abs(na) + nf > .5) lit *= .1;
      } else if (p < fr[1]) { // flesh: crowded at the middle, thinning outwards
        kind = FLESH; const s = along(.94), d = r1 ** .6 * .93; ring(s, th, d); lit = .3 - .1 * d; deep = .3 + .4 * max(0, mott(s, th)); col = s > .26 && s < .31 && d < .3 ? .8 : .05; if (col > .5) lit = .5; size = 3 + r2; occ = .3; soft = .03 + .14 * s * s; ord = 1.05 - s;
      } else if (p < fr[2]) { // fins: a thin clear sheet with rays
        kind = FIN; const up = r1 < .62, fn = up ? finUp : finDn; let s; do s = .24 + rnd() * .76; while (rnd() * .2 > fn(s)); const v = r2, ray = r3 < .45 ? Math.round(s * 90) / 90 : s; u = clamp(ray + v * .012, 0, 1); b = (up ? 1 : -1) * (high(s) * .82 + v * fn(s) * 1.25); a = (rnd() - .5) * .014; na = 1; lit = (.95 - .45 * v) * (v > .94 ? 1.9 : 1); col = .1 + .42 * v * s; deep = .25; size = .68; occ = .05; soft = .25 + .5 * v; ord = .92 - s * .95 - v * .1;
      } else if (p < fr[3]) { // eyes: small black beads with a thin pale rim, no lids, set wide
        kind = EYE; const sd = r1 < .5 ? 1 : -1, s = .07, e = .024, rim = r2 > .55, glint = r2 > .985; ring(s, sd > 0 ? .86 : Math.PI - .86, 1);
        // the eye looks out, a little up and a little ahead; the rim is a circle around that direction
        const ax = .72 * sd, ay = .48, az = .5, ux = -az * sd, uz = .72, ul = 1 / sqrt(ux * ux + uz * uz), vx = ay * uz * ul, vy = (az * ux - ax * uz) * ul, vz = -ay * ux * ul, h = rim ? .25 : r3 * 1.5 - .5, g = sqrt(max(0, 1 - h * h)) * (rim ? 1.12 : .86), c = cos(th) * g, q = sin(th) * g, gx = glint ? .5 * sd : ax * h + ux * ul * c + vx * q, gy = glint ? .6 : ay * h + vy * q, gz = glint ? .3 : az * h + uz * ul * c + vz * q;
        a += (gx + ax * .3) * e; b += (gy + ay * .3) * e; f = (gz + az * .3) * e; na = ax; nb = ay; nf = az; lit = glint ? .7 : rim ? .75 : 0; col = glint ? 2 : rim ? 1.3 : 0; size = glint ? .5 : rim ? .42 : 1.2; occ = rim ? .1 : .95; ord = 1.4;
      } else if (p < fr[4]) { // the mouth: one long level line around the snout
        kind = SKIN; const q = r1 * 2 - 1, s = .128 * q * q; u = s; a = wide(s) * Math.sign(q) * 1.005; if (s < .05) a = wide(.05) * q / .625 * .99; b = -.02 - .07 * q * q + (r2 < .6 ? 0 : .013); a *= (1 - min(.95, (b / (high(max(s, .03)) * .84)) ** 2)) ** .42; na = q; nf = 1 - abs(q); nb = .1; f = s < .004 ? .004 : .002; lit = r2 < .6 ? 0 : 1.5; size = .7; occ = r2 < .6 ? .6 : .1; ord = 1.3; deep = .1; col = .3;
      } else if (p < fr[5]) { // lateral line: a row of sense organs from the head to the tail, and around the eyes
        kind = LINE; const sd = r1 < .5 ? 0 : Math.PI, hd = r2 < .2, j = Math.floor(rnd() * 58) / 58, s = hd ? .03 + Math.floor(rnd() * 12) / 12 * .11 : .2 + j * .74, el = hd ? .42 : .2 + .1 * sin(s * 9); ring(s, sd ? Math.PI - el : el, 1.02); u += (rnd() - .5) * .003; b += (rnd() - .5) * .008; lit = 1.05; col = 1.25; size = .66; occ = .05; soft = .05 + .16 * s * s; ord = 1.04 - s;
      } else if (p < fr[6]) { // gill stalks
        kind = GILL; k = 1 + Math.floor(r1 * 6); u = r2; const R = lerp(.036, .01, u) * sqrt(r3); a = cos(th) * R; b = sin(th) * R; na = cos(th); nb = sin(th); lit = 1.25; col = .35 + .65 * u; deep = .1; size = 1; occ = .26; if (r1 * 6 % 1 > .66) { size = 6.5; lit = .085; occ = 0; col = .95; f = 0; A.glow[i] = 1; } soft = .15 + .45 * u; ord = .95 - .45 * u;
      } else if (p < fr[7]) { // gill filaments, two soft rows behind each stalk
        kind = GILL; k = 1 + Math.floor(r1 * 6); const sd = k < 4 ? 1 : -1, j = Math.floor(rnd() * 25), row = j % 2 ? 1 : -1, v = r2 ** .8, L = .245 * sin(Math.PI * clamp(.14 + (j + .5) / 25 * .8, 0, 1)) ** .75 * (.8 + .4 * sin(j * 12.9 + k) ** 2), ang = .55 + .38 * sin(j * 7.3 + k * 2), fork = v > .5 ? (rnd() < .5 ? -1 : 1) * (v - .5) * .22 : 0;
        u = clamp((j + .5) / 25 + .01, 0, 1); A.bar[i] = j; a = sd * cos(ang) * L * v * .8 + (rnd() - .5) * .006 + fork * L; b = row * sin(ang + .35) * L * v + (rnd() - .5) * .006; f = L * v * (.45 + v * .35) + fork * L; na = sd * .5; nb = row * .7; lit = 1.35 - .6 * v; col = .85 + .2 * v; deep = 0; size = .82 - .18 * v; occ = .09; soft = .45 + .55 * v; ord = .62 - .5 * v - .1 * u;
      } else if (p < fr[8]) { // limbs and digits
        kind = SKIN; if (r1 < .66) { k = 7 + Math.floor(r2 * 4); u = r3; const R = lerp(.078, .05, ss(0, .7, u)) * (u > .85 ? 1.35 : 1) * sqrt(.45 + .55 * rnd()); a = cos(th) * R; b = sin(th) * R; occ = .24; size = .85; } else { k = 11 + Math.floor(r2 * 18); u = r3; const R = lerp(.022, .012, u); a = cos(th) * R; b = sin(th) * R; occ = .12; size = .62; } na = cos(th); nb = sin(th); lit = k > 10 ? 3 : 2.5; col = k > 10 ? .55 : .1 + .3 * u; deep = .3 * r1; soft = .12 + (k > 10 ? .2 : 0); ord = k > 10 ? .28 : .52 - .2 * u; if (r1 * 37 % 1 < .34) { kind = FLESH; a *= .6; b *= .6; size = k > 10 ? 1.5 : 2.5 + .8 * (u > .8); lit = k > 10 ? .8 : .62; col = k > 10 ? .6 : .15 + .35 * u; deep = .05; occ = .26; }
      } else { kind = MOTE; u = rnd(); a = rnd() * 2 - 1; b = rnd() * 2 - 1; f = rnd() * 2 - 1; lit = .2 + .6 * r1 ** 4; col = r2 < .12 ? 1 : 0; size = .6 + r3 * .8; occ = 0; soft = 1; ord = rnd(); }
      A.kind[i] = kind; A.k[i] = k; A.u[i] = u; A.a[i] = a; A.b[i] = b; A.f[i] = f; A.na[i] = na; A.nb[i] = nb; A.nf[i] = nf; A.lit[i] = lit; A.col[i] = col; A.deep[i] = deep; A.size[i] = size; A.occ[i] = occ; A.soft[i] = soft; A.ord[i] = kind == MOTE ? ord : clamp(ord * .8 + (rnd() - .5) * .34 + .05 * sin(u * 40 + a * 30), 0, 1.3); A.ph[i] = rnd();
    }
    // who leaves for an emblem first: the tail and fringe, last of all the face
    const by = [...Array(n).keys()].sort((x, y) => A.ord[x] - A.ord[y]); A.rank = F(1); by.forEach((i, j) => A.rank[i] = j / n); return A;
  }

  // ---- emblems, unit radius --------------------------------------------------------------
  const EMB = {
    choices(r, S) { // three things to pick between; the page puts real buttons over them
      const [p, u, v, w, q] = r, k = Math.floor(u * 3), on = S.pick < 0 || S.pick == k, R = .36 * (S.pick == k ? 1.15 : 1), a = v * TAU, cx = S.wide ? 0 : (k - 1) * .95, cy = S.wide ? (1 - k) * .95 : 0;
      if (p < .6) { T.x = cx + cos(a) * R; T.y = cy + sin(a) * R; T.a = (on ? .75 : .15) * (1 + .7 * max(0, cos(a - S.t * .9 - k * 2)) ** 6); T.c = S.pick == k ? 1 : 0; return; }
      const d = sqrt(w) * R * .9, aa = a + S.t * .25 * (1 - d / R * .6); T.x = cx + cos(aa) * d; T.y = cy + sin(aa) * d; T.a = (on ? .15 : .04) * (1 + 2.2 * max(0, d / R - .55) * max(0, cos(aa - 2.2)) * 2); T.c = S.pick == k ? 1 : 0;
    },
    shield(r, S) { // the still water around a dangerous request
      const [p, u, v] = r, k = 1 + Math.floor(p * 3) * .13, a = u * TAU; T.x = cos(a) * k; T.y = sin(a) * k; T.a = .55 - Math.floor(p * 3) * .14; T.c = 2;
    }
  };

  // ---- forms -------------------------------------------------------------------------------
  // body: what it has, which decides the settings a person sees. plain: no avatar, every state is a shape
  const KIT = { put, at, get V() { return V; }, get K0() { return K0; }, get KN() { return KN; }, B, bend, reach, tab, lerp, clamp, ss, say, lag, tissue, LEN, kinds: { SKIN, FLESH, FIN, GILL, EYE, LINE, MOTE } }, FORMS = {};
  function addForm(id, f) { for (const q of ['name', 'about']) if (!f[q]) throw Error(`form ${id} needs ${q}`); f.id = id; if (!f.plain) { for (const q of ['curves', 'tail', 'body', 'grow', 'pose']) if (!f[q]) throw Error(`form ${id} needs ${q}`); f.K0 = []; f.NS = 0; for (const k of f.curves) { f.K0.push(f.NS); f.NS += k; } f.V = new Float32Array(f.NS * 12); f.made = {}; } return FORMS[id] = f; }
  const use = f => { if (FORM == f) return; FORM = f; KN = f.curves; K0 = f.K0; NS = f.NS; V = f.V; };
  const SETTINGS = { work: 'become', after: 5, loose: 1, hands: 1, head: 1, smell: 1, tail: 1, voice: 1, pace: 1, idle: 1, notice: 1, helpers: 1, glow: 1, size: 1 };
  addForm('axolotl', { name: 'Axolotl', about: 'Six gills that carry the voice, four hands and feet, a finned tail.', curves: KN, tail: 36, body: { voice: 'Gill movement', hands: 'Hands and feet', head: 'Head and curiosity', smell: 'Smelling', tail: 'Tail' }, grow, pose: swim });

  // ---- one body of water -------------------------------------------------------------------
  // view: three-quarter (swim), turned towards the emblem (work), or face on (only to listen or ask)
  const VIEW = {
    swim: { yaw: -.72, elev: .6, roll: .1, curve: .25, lift: .1, ctr: .4, wave: .85, size: 1.34 }, work: { yaw: -.62, elev: .7, roll: .06, curve: -.3, lift: 0, ctr: .27, wave: .5, size: 1.24 },
    talk: { yaw: -1.2, elev: .66, roll: .05, curve: .6, lift: .1, ctr: .2, wave: .34, size: 1.42 }, face: { yaw: -1.4, elev: .3, roll: .06, curve: .95, lift: .22, ctr: .12, wave: .22, size: 1.9 }
  };
  const MODES = {
    rest: { sp: .7, flare: .22 }, listen: { sp: .75, flare: 1, v: 'face', hear: 1 }, speak: { sp: .9, flare: .82, voice: 1, v: 'talk' },
    task: { sp: 1, flare: .2, task: 1 }, ask: { sp: .7, flare: .85, emb: 'choices', v: 'face' }, danger: { sp: .04, flare: .7, emb: 'shield', still: 1, v: 'face' },
    hatch: { sp: .9, flare: .4, hatch: 1 }, home: { sp: .9, flare: .6, v: 'talk' }
  };
  const BK = 768, cnt = new Uint32Array(BK + 1);
  class Water {
    constructor(n, mode = 'rest') {
      let seed = 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const F = k => new Float32Array(n * k);
      this.n = n; this.rnd = rnd; this.set5 = { ...SETTINGS }; this.shapes = {}; this.ges = { hy: 0, hp: 0, vy: 0, vp: 0, h: 0, f: 0, s: 0, tc: 0, tu: 0, wag: 0, pat: 0, tuck: 0, roll: 0, b: [.4, -.1, 0], trY: new Float32Array(8), trP: new Float32Array(8), tail: null, tv: [0, 0, 0], at: [9, 9, 9] }; this.gaze = null; this.form = FORMS.axolotl; use(this.form); this.A = FORMS.axolotl.made[n] ||= grow(n, rnd); this.id = Array.from({ length: n }, () => [rnd(), rnd(), rnd(), rnd(), rnd()]); this.pick2 = Float32Array.from({ length: n }, rnd); this.thin = Float32Array.from({ length: n }, rnd); this.drawn = n; this.grain = Float32Array.from({ length: n }, () => .7 + rnd() ** 4 * .7);
      this.x = F(1); this.y = F(1); this.z = F(1); this.lit = F(1); this.r = F(1); this.g = F(1); this.b = F(1); this.oc = F(1); this.flow = F(1); this.px = F(1); this.py = F(1); this.pz = F(1); this.pk = new Uint8Array(n); this.raw = F(8); this.out = F(8); this.key = new Uint16Array(n); this.sk = Array.from({ length: 4 }, () => new Float32Array(NS * 12));
      this.body = 'cyan'; this.gill = 'coral'; this.emb = 'choices'; this.obj = 'globe'; this.busy = false; this.mixed = false; this.bake = {}; this.bz = 0; this.speak = 0; this.hear = 0; this.calm = 1; this.orbit = 0; this.tilt = 0; this.held = false; this.P = { ...VIEW.swim, flare: .22 }; this.yv = 0; this.mix = 0;
      this.S = { t: 3, amp: 0, found: 0, fill: 0, pick: -1, still: 0, wide: true }; this.e = 0; this.h = 0; this.home = 0; this.sp = .7; this.clock = 0; this.warn = 0; this.ap = 0; this.S.age = 0; this.set(mode);
    }
    // obj: which object a task uses. busy: stay whole and swim around the object instead of becoming it
    // another body, or none. The particles keep their places, so one form flows into the next
    wear(id) { const f = FORMS[id]; if (!f || f == this.form) return; this.form = f; if (!f.plain) { use(f); this.A = f.made[this.n] ||= f.grow(this.n, this.rnd, KIT); this.sk = Array.from({ length: 4 }, () => new Float32Array(f.NS * 12)); this.ges.tail = null; } this.set(this.mode, this.obj); }
    set(mode, obj) { const m = MODES[mode]; this.mode = mode; if (this.form.plain && !m.emb && !m.task) { this.emb = 'task'; this.obj = this.shapes[mode] || this.form.shapes[mode]; this.mixed = false; this.S.age = .15; this.S.fill = .6; this.S.pick = -1; this.pk.fill(0); return; } if (m.emb) this.emb = m.emb; if (m.task) { this.emb = 'task'; this.obj = obj || this.obj; this.mixed = this.busy && !this.form.plain; this.S.age = .15; this.S.fill = .04; this.pk.fill(0); } this.S.pick = -1; }
    extra(v) { return this.ex = (this.ex || 0) + v; } // swims harder when it has somewhere to be
    // the body follows the head along the path, so a turn or a leap runs down it to the tail
    trail(J, S, a, p, h0, p0, L, dt, snap) {
      const g = this.ges, turn = v => ((v + Math.PI) % TAU + TAU) % TAU - Math.PI, k = snap ? 1 : 1 - Math.exp(-dt * 11); let b = p, d = 0, y = 0, q = 0, j = 1;
      for (let i = 1; i <= 16 && j < 8; i++) { const c = J.act(max(0, a - i * .09), S), X = b[0] - c[0], Y = b[1] - c[1], Z = b[2] - c[2], l = hypot(X, Y, Z), fl = hypot(X, Z); if (l > .6) break; if (l > .004) { if (fl > l * .3) y += turn(Math.atan2(-Z, X) - h0 - y) * .8; q += (Math.atan2(Y, fl + .012) - p0 - q) * .8; } d += l; b = c; while (j < 8 && d >= j * .12 * L) { const w = this.set5.loose; g.trY[j] += (clamp(y, -2.1, 2.1) * min(1.15, w) - g.trY[j]) * k; g.trP[j] += (clamp(q, -1.5, 1.5) * min(1.15, w) - g.trP[j]) * k; j++; } }
      for (; j < 8; j++) { g.trY[j] += (g.trY[j - 1] - g.trY[j]) * k; g.trP[j] += (g.trP[j - 1] - g.trP[j]) * k; }
    }
    // where it looks, what it touches, when it smells. The object says so in gestures.js; otherwise it has habits
    gesture(Q, dt, snap, J, bz, see, m) {
      const S = this.S, W = this.set5, g = this.ges, c = this.clock, calm = 1 - this.warn, w0 = W.idle * calm, hs = k => { const v = sin(k * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); }; let d = null, at = null, h = 0, f = 0, s = 0, tc = 0, tu = 0, wag = 0, pat = 0, one = 0, nod = 0, roll = 0, tuck = 0, hy = 0, hp = 0;
      const body = q => { const X = q[0] - Q.x, Y = q[1] - Q.y, Z0 = q[2] - Q.z, ce = cos(Q.elev), se = sin(Q.elev), y0 = Y * ce + Z0 * se, z0 = -Y * se + Z0 * ce, cy = cos(Q.yaw), sy = sin(Q.yaw), x1 = X * cy - z0 * sy, z = X * sy + z0 * cy, cp = cos(Q.pitch || 0), sp = sin(Q.pitch || 0); return [(x1 * cp + y0 * sp) / Q.size, (-x1 * sp + y0 * cp) / Q.size, z / Q.size]; };
      if (bz > .4) { const p = [S.ax, S.ay, S.az]; d = J.do ? J.do(S.age, S, p) : { at: J.act(S.age + .5, S), s: S.age % 4 > 3 ? 1 : 0 }; at = body(see(d.at)); ({ h = 0, f = 0, s = 0, t: tc = 0, u: tu = 0, w: wag = 0, pat = 0, one = 0, nod = 0 } = d); tuck = clamp(this.pace - .55, 0, 1) * (1 - f); wag += .12; }
      else if (this.gaze && W.notice && calm > .5) { at = body([this.gaze[0], this.gaze[1], 1.5]); s = this.gaze[2] > c - .9 ? .8 : 0; h = s * .7; one = 1; if (this.gaze[2] < c - 2.5) this.gaze = null; }
      else if (this.mode == 'ask' && this.place) { const k = S.pick >= 0 ? S.pick : Math.floor(c / 1.1) % 3, q = this.place; at = body(S.wide ? [q.ex, q.ey + (1 - k) * .95 * q.es, .3] : [q.ex + (k - 1) * .95 * q.es, q.ey, .3]); h = S.pick >= 0 ? .9 : .25; one = 1; wag = S.pick >= 0 ? .4 : 0; }
      else { const k = Math.floor(c / 2.3), rest = this.mode == 'rest', wide = rest ? 1 : .35; hy = (hs(k) - .5) * 1.5 * wide * w0; hp = (hs(k + 9) - .45) * .7 * wide * w0; if (rest || m.hatch) { const a = c % 9.4, b = c % 14.3, e = c % 6.3; if (a > 5 && a < 6.3) s = w0; if (b > 8 && b < 10.4) { at = [.5, -.02, .12]; h = w0; one = 1; pat = 1; hy = -.25; hp = -.3; } if (e < .7) tc = sin(e / .7 * TAU) * .9 * w0; }
        if (m.voice) { nod = (.1 - .4 * S.amp) * w0; at = null; h = .75 * S.amp * w0; pat = .6; roll = .12 * sin(c * .9); wag = .25 * w0; } if (m.hear) { roll = .2 * sin(c * .55) * w0; hp += .08; } }
      const dt1 = min(dt, .04), slow = 1 - Math.exp(-dt * 12), K = (q, v, r = slow) => g[q] = snap ? v : g[q] + (v - g[q]) * r; let b = at; if (at && !(one && h && this.mode == 'rest' && !this.gaze)) { const q = hypot(at[0] + .1, at[1], at[2]), w = min(1, q / .35); hy = Math.atan2(-at[2], at[0] + .1); if (abs(hy) > 2.3) hy *= .55; hy *= w; hp = Math.atan2(at[1], hypot(at[0] + .1, at[2])) * w; } if (!b) b = [.62, .02 + .25 * S.amp, 0];
      hy = clamp(hy * W.head, -1.15, 1.15); hp = clamp((hp + nod) * W.head, -.85, .8); const e = bz > .4 ? .45 + .55 * clamp(1.3 - this.pace * .5, .5, 1) : 1;
      if (snap) { g.hy = hy * e; g.hp = hp * e; } else { const k = 95 / (.6 + .4 * W.loose); g.vy += ((hy * e - g.hy) * k - g.vy * 12.5) * dt1; g.hy += g.vy * dt1; g.vp += ((hp * e - g.hp) * k - g.vp * 12.5) * dt1; g.hp += g.vp * dt1; }
      K('h', clamp(h * W.hands, 0, 1)); K('f', clamp(f * W.hands, 0, 1)); K('s', clamp(s * W.smell, 0, 1.6)); K('tc', tc * W.tail); K('tu', tu * W.tail); K('wag', wag * W.tail); K('pat', pat); K('tuck', tuck); K('one', one); K('roll', roll); for (let j = 0; j < 3; j++) g.b[j] = snap ? b[j] : g.b[j] + (b[j] - g.b[j]) * (1 - Math.exp(-dt * 16));
      // a sniff is quick small nods, the head searching from side to side, and the gills fluttering
      Q.hy = g.hy + g.s * .17 * sin(c * 7.3); Q.hp = g.hp + g.s * (.1 * sin(c * 25) + .05); Q.flare += g.s * .5 * (.5 + .5 * sin(c * 25)); Q.tc = g.tc; Q.tu = g.tu; Q.wag = g.wag; Q.tuck = g.tuck; Q.paddle = clamp(1 - this.pace, 0, 1) * bz * W.hands; Q.roll += g.roll; Q.voiceAmt = W.voice; if (bz < .5) Q.wave *= .55 + .45 * W.loose; if (bz > .02) { Q.trY = g.trY.map(v => v * bz); Q.trP = g.trP.map(v => v * bz); }
      const sp = bz > .4 ? .1 : .16; Q.hand = [0, 1, 2, 3].map(l => { const hind = l % 2, sd = l < 2 ? 1 : -1, tap = g.pat * (.5 + .5 * sin(c * 10 + (sd > 0 ? 0 : Math.PI))); return [g.b[0] - (hind ? .25 : 0), g.b[1] + tap * .16 * (hind ? 0 : 1) - (hind ? .05 : 0), g.b[2] + sd * sp, (hind ? g.f : g.h * (sd < 0 && this.mode != 'speak' ? 1 - g.one * .9 : 1)) * (1 - .25 * tap)]; });
      g.at = bz > .3 && d ? see(d.at) : [9, 9, 9];
    }
    swish(dt) { const g = this.ges, o = (this.form.tail || 0) * 12, sk = this.sk[0], q = [sk[o], sk[o + 1], sk[o + 2]]; if (!g.tail) g.tail = q; const k = 1 - Math.exp(-dt * 14); for (let j = 0; j < 3; j++) g.tv[j] += (clamp((q[j] - g.tail[j]) / max(dt, .008), -4, 4) - g.tv[j]) * k; g.tail = q; }
    step(dt, aspect, snap) {
      if (!this.form.plain) use(this.form); else use(FORMS[this.last] || FORMS.axolotl); const W = this.set5, plain = !!this.form.plain; if (!plain) this.last = this.form.id; const S = this.S, m = MODES[this.mode], k = snap ? 1 : 1 - Math.exp(-dt * 3), c = this.clock += dt, A = this.A, n = this.n, P = this.P, still = m.still;
      this.sp = lerp(this.sp, m.sp, k); S.t += dt * this.sp; S.still = still; S.wide = aspect > 1; const t = S.t, wide_ = S.wide;
      S.amp = lerp(S.amp, m.voice ? say(c) : 0, snap ? 1 : 1 - Math.exp(-dt * 18)); this.speak = lerp(this.speak, m.voice ? 1 : 0, k); this.hear = lerp(this.hear, m.hear ? 1 : 0, k); this.calm = lerp(this.calm, m.voice || m.hear || still ? 0 : 1, k);
      for (let q = 1; q < 7; q++) for (let j = 0; j < BARS; j++) GB[q * BARS + j] = bar(q, j, c, this.speak, this.hear, this.calm);
      const task = this.emb == 'task', J = Objects.list[this.obj]; S.age = snap && task ? 5 : S.age + dt * (m.task ? W.pace : 1); S.talk = plain && m.voice; if (m.task && !plain && W.work == 'auto') this.mixed = S.age > W.after; S.busy = this.mixed; if (m.task) S.fill = snap ? .6 : clamp(S.fill + dt * .07, 0, 1);
      // becoming the task takes everything. Busy keeps about half, and asking keeps most of it
      if (task) { [S.ax, S.ay, S.az] = J.act(S.age, S); J.tick?.(S); } const share = plain ? 1 : m.task ? (this.mixed ? .56 : 1) : this.mode == 'ask' ? .3 : still ? .12 : 0, rate = dt * (share > this.e ? .62 : .8);
      this.e = snap ? share : this.e < share ? min(share, this.e + rate) : max(share, this.e - rate); this.h = lerp(this.h, m.hatch && !plain && W.helpers ? .3 : 0, m.hatch ? k : k * .5); this.home = lerp(this.home, m.hatch ? 1 : 0, k * .45); this.warn = lerp(this.warn, still ? 1 : 0, k);
      const e = this.e; this.ap = lerp(this.ap, this.mode == 'ask' ? 1 : 0, k); this.bz = lerp(this.bz, m.task && this.mixed ? 1 : 0, snap ? 1 : 1 - Math.exp(-dt * 1.8)); const apart = this.ap, bz = this.bz, fit = min(1, aspect / 1.38);
      // turning: a heavy body, so the heading is a spring and the spine bends into the turn
      const V0 = VIEW[m.v || (m.task ? 'work' : 'swim')], ks = snap ? 1 : 1 - Math.exp(-dt * 2.1), wander = V0 == VIEW.swim ? .2 * sin(c * .21) : 0; this.turn = lerp(this.turn || 0, 0, 0);
      if (snap) { P.yaw = V0.yaw; this.yv = 0; } else { this.yv += ((V0.yaw + wander - P.yaw) * 5.5 - this.yv * 4.2) * dt; P.yaw += this.yv * dt; } for (const q of ['elev', 'roll', 'curve', 'lift', 'ctr', 'wave', 'size']) P[q] = lerp(P[q], V0[q], ks); P.flare = lerp(P.flare, m.flare, k);
      if (!this.held) { const b = snap ? 1 : 1 - Math.exp(-dt * .9); this.orbit -= this.orbit * b; this.tilt -= this.tilt * b; }
      const ox = wide_ ? min(1.25, aspect * .58) : 0, oy = wide_ ? 0 : .68, small = this.mode == 'ask' ? (wide_ ? .84 : .78) : 1; this.sm = lerp(this.sm ?? small, small, k);
      const fx = -ox * apart * .88 + (wide_ ? 0 : .2 * max(0, P.ctr - .2) / .2), fy = oy * apart * .85 + sin(t * .8) * .05 - .16 * this.speak, size = P.size * fit * this.sm * W.size, orb = this.orbit + .07 * sin(c * .33), tl = this.tilt + .03 * sin(c * .27);
      const Q = { yaw: P.yaw + orb, elev: P.elev + tl, roll: P.roll - this.yv * .28, size, x: fx, y: fy, z: sin(t * .5) * .08, t, wave: P.wave, curve: P.curve - this.yv * .5, lift: P.lift, flare: P.flare, voice: this.speak, c, ctr: P.ctr, still, slow: abs(this.yv) };
      // the object, and the path the creature swims around it
      const jy = (J.yaw || 0) + .16 * sin(c * .37) + orb, je = J.elev + tl, js = min(1.03, aspect * 1.14) * (1 - .12 * bz), cj = cos(jy), sj = sin(jy), ck = cos(je), sk = sin(je); const up0 = wide_ ? .09 : .04; let hx1 = 9, hy1 = 9, hz1 = 9, cs = size;
      if (bz > .002) { const a = S.age, p = J.act(a, S), q = J.act(a + .06, S), o = J.act(a - .12, S);
        const hd = (A, B) => Math.atan2(-(B[2] - A[2]), B[0] - A[0]), turn = v => ((v + Math.PI) % TAU + TAU) % TAU - Math.PI, h1 = hd(p, q), h0 = hd(o, p), len = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) + 1e-4, flat = Math.hypot(q[0] - p[0], q[2] - p[2]), pit = Math.atan2(q[1] - p[1], flat + .012);
        const sz = J.size * 1.58 * js * W.size, go = min(1, flat / .045), kap = turn(h1 - h0) / len * go, X = p[0] * cj + p[2] * sj, Z = -p[0] * sj + p[2] * cj, Y = p[1] * ck - Z * sk, D3 = p[1] * sk + Z * ck; this.hd = this.hd == null || snap ? h1 : this.hd + turn(h1 - this.hd) * (1 - Math.exp(-dt * 8 * go)); this.kap = snap ? kap : lerp(this.kap || 0, kap, 1 - Math.exp(-dt * 4)); this.pit = snap ? pit : lerp(this.pit || 0, pit, 1 - Math.exp(-dt * 5));
        Q.x = lerp(Q.x, X * js, bz); Q.y = lerp(Q.y, Y * js + up0, bz); Q.z = lerp(Q.z, D3 * js, bz); Q.size = cs = lerp(size, sz, bz); Q.yaw += turn(this.hd + jy - Q.yaw) * bz; Q.elev = lerp(Q.elev, je, bz); Q.pitch = clamp(this.pit, -1.25, 1.25) * bz; Q.curve = lerp(Q.curve, 0, bz * min(1, W.loose)); this.trail(J, S, a, p, this.hd, this.pit, J.size * 1.58 * LEN, dt, snap); this.pace = lerp(this.pace || 0, min(1.6, len / .12), 1 - Math.exp(-dt * 6)); Q.roll += clamp(this.kap * .1, -.55, .55) * bz * W.loose; Q.lift = lerp(Q.lift, 0, bz); Q.ctr = lerp(Q.ctr, .16, bz); Q.wave = lerp(Q.wave, .4 + .45 * min(1.4, this.pace) * W.tail, bz); Q.t = t + this.extra(dt * bz * (.5 + 2.4 * this.pace)); if (bz > .5) { hx1 = Q.x; hy1 = Q.y; hz1 = Q.z; } }
      if (bz < .01) Q.t = t + (this.ex || 0);
      const see = q => { const X = q[0] * cj + q[2] * sj, Z = -q[0] * sj + q[2] * cj; return [X * js, (q[1] * ck - Z * sk) * js + up0, (q[1] * sk + Z * ck) * js]; };
      if (!plain) this.gesture(Q, dt, snap, J, bz, see, m);
      pose(this.sk[0], Q); if (!plain) this.swish(dt);
      const gs = this.ges, touch = bz > .3 ? max(gs.h, gs.s * .8) : 0, [gx1, gy1, gz1] = gs.at, [tvx, tvy, tvz] = gs.tv, [tlx, tly, tlz] = gs.tail || [9, 9, 9], sweep = bz > .3 ? 1 : 0;
      const hz = []; if (this.h > .004) for (let j = 0; j < 3; j++) { // hatchlings circle in depth: behind the form, then in front of it
        const a = -(t * .42 + j * TAU / 3 + .5), R = this.home * (wide_ ? 1.55 : 1.02) * min(1, aspect / 1.35 + .28), el = .42 + tl, X = cos(a) * R, Z = sin(a) * R; pose(this.sk[j + 1], { yaw: Math.atan2(cos(a), sin(a)) + 0, elev: .5 + tl, roll: .2, size: .36 * fit + .02, x: X + fx, y: -Z * sin(el) + .1 * sin(t + j), z: Z * cos(el), t: t * 1.7 + j * 2, wave: .8, curve: -.25, lift: 0, flare: .25, voice: 0, ctr: .4, slow: 0 }); hz.push(1); }
      if (this.onplace) this.onplace(); const es = still ? 1.34 * fit : min(1, aspect / 1.02) * (wide_ ? .74 * .98 : .56 * 1.78), ex = plain ? 0 : ox * apart, ey = plain ? 0 : -oy * apart * 1.15; this.place = { ex, ey, es };
      const M = task ? (this.bake[this.obj] ||= Objects.bake(this.obj, this.id)) : null, O = Objects.P;
      const Bo = PAL.body[this.body], De = PAL.deep[this.body], G = PAL.gill[this.gill], emb = EMB[this.emb] || EMB.choices, det = W.detail ?? 1, dens = clamp(sqrt(9000 / (n * det)), .8, 2.2), raw = this.raw, warn = this.warn * .72, lx = -.32, ly = .66, lz = .68, sk0 = this.sk[0];
      const bxw = -sk0[9], byw = -sk0[10], bzw = -sk0[11], hx = sk0[12 * 6], hy = sk0[12 * 6 + 1], tx0 = sk0[12 * (KN[0] >> 1)], ty0 = sk0[12 * (KN[0] >> 1) + 1], co = cos(orb), so = sin(orb), fast = 1 - Math.exp(-dt * 34), xw = max(1.6, aspect * 1.9);
      let cn = 0; for (let i = 0; i < n; i++) {
        if (this.thin[i] > det) continue; const kd = A.kind[i], rk = A.rank[i], soft = A.soft[i]; let x, y, z, lit, col, deep = 0, occ = 0, big = A.size[i], firm = true, jump = false, plump = false;
        if (kd != MOTE && e > 0 && (task && this.mixed ? kd != EYE && A.k[i] < 7 && this.pick2[i] < e : rk < e)) {
          firm = false; if (!task) { const r = this.id[i]; emb(r, S); x = T.x * es + ex; y = T.y * es + ey; z = (r[4] - .5) * .05; lit = T.a * (plain ? .5 : .95); col = T.c; big = T.s * .92; }
          else { // a particle of the object: move its part, turn it to the viewer, light it
            O.x = M.x[i]; O.y = M.y[i]; O.z = M.z[i]; O.nx = M.nx[i]; O.ny = M.ny[i]; O.nz = M.nz[i]; O.lit = M.lit[i]; O.col = M.col[i]; O.g = M.g[i]; O.u = M.u[i]; O.v = M.v[i]; O.occ = M.occ[i]; O.size = M.size[i]; J.move(S.age, S);
            const X = O.x * cj + O.z * sj, Z = -O.x * sj + O.z * cj; x = X * js; y = (O.y * ck - Z * sk) * js + up0; z = (O.y * sk + Z * ck) * js; lit = O.lit; col = O.col; deep = M.deep[i]; occ = O.occ; big = O.size;
            if (O.nx || O.ny || O.nz) { const a = O.nx * cj + O.nz * sj, c0 = -O.nx * sj + O.nz * cj, b = O.ny * ck - c0 * sk, d = O.ny * sk + c0 * ck, df = max(0, .35 + .65 * (a * lx + b * ly + d * lz)); lit *= (.3 + 1.0 * df * df) * (d > 0 ? 1 : .5); if (this.pick2[i] * 97 % 1 > .84) { plump = true; big = 3.3; lit *= .32; occ *= 1.3; deep = min(1, deep + .15); } else lit *= 1.25; } else lit *= 1.12;
            const q = A.ph[i], beat = max(0, sin(c * 2.1 - (O.x + O.y) * 1.6)) ** 12; lit *= 1 + .35 * beat; col += beat * .16; // it is still alive in there
            if (hx1 < 8) { const dx = x - hx1, dy = y - hy1, dz = z - hz1, dd = dx * dx + dy * dy + dz * dz, w = Math.exp(-dd * 16); if (w > .02) { lit *= 1 + 1.3 * w; col += .5 * w * (col < .6 ? 1 : 0); const m = .07 * w / (sqrt(dd) + .08); x += dx * m; y += dy * m; z += dz * m; } }
            if (hx1 < 8) { // hands and nose light what they touch, and the tail sweeps particles along with it
              if (touch > .05) { const dx = x - gx1, dy = y - gy1, dz = z - gz1, dd = dx * dx + dy * dy + dz * dz; if (dd < .05) { const w = Math.exp(-dd * 90) * touch; lit *= 1 + 2.2 * w; col += .9 * w; z += .03 * w * sin(c * 20 + A.ph[i] * 9); } }
              if (sweep) { const dx = x - tlx, dy = y - tly, dz = z - tlz, dd = dx * dx + dy * dy + dz * dz; if (dd < .09) { const w = Math.exp(-dd * 34) * .05 * W.tail; x += tvx * w; y += tvy * w; z += tvz * w; lit *= 1 + 5 * w; } }
            } // it parts and glows where the creature passes
          }
        }
        else if (kd == MOTE) { // the water itself, pushed aside by the body
          const u0 = A.u[i] * TAU, X = A.a[i] * xw + .16 * sin(t * .23 + u0), Z = A.f[i] * 1.9 + .16 * cos(t * .19 + u0); x = X * co + Z * so; z = -X * so + Z * co; y = ((A.b[i] * 1.7 + t * .035 * (1 + A.u[i]) + 1.7) % 3.4 + 3.4) % 3.4 - 1.7;
          for (let j = 0; j < 2; j++) { const dx = x - (j ? tx0 : hx), dy = y - (j ? ty0 : hy), q = dx * dx + dy * dy, w = .3 * Math.exp(-q * 3) / (sqrt(q) + .15); x += dx * w; y += dy * w; } lit = A.lit[i]; col = A.col[i]; jump = abs(y - this.y[i]) > 2;
        } else {
          const p2 = this.pick2[i], baby = hz.length && p2 < this.h, sk = baby ? this.sk[1 + Math.floor(p2 / this.h * 3)] : sk0, sz = baby ? .36 * fit + .02 : cs;
          const kk = A.k[i], g = A.u[i] * (KN[kk] - 1), i0 = min(KN[kk] - 2, g | 0), f = g - i0, o = (K0[kk] + i0) * 12, L = q => sk[o + q] + (sk[o + q + 12] - sk[o + q]) * f;
          let a = A.a[i], b = A.b[i], ff = A.f[i]; const gl_ = kd == GILL && !baby ? GB[kk * BARS + (soft > .44 && !A.glow[i] ? A.bar[i] : Math.round(A.u[i] * 24))] : 0; if (gl_ && soft > .44 && !A.glow[i]) { const sp = this.speak, hr = this.hear, m = 1 + sp * (-.8 + 3.1 * gl_) + hr * (-.3 + 1.1 * gl_); a *= m * (1 - .45 * sp); b *= m * (1 + .3 * sp); ff *= m * (1 - .55 * sp); }
          if (kd == GILL && soft > .44) { const w = (soft - .45) * (1 - .7 * this.speak), ph = A.u[i] * 9 + kk * 2.1; b += w * .05 * sin(t * 2.3 - ph + soft * 3); a += w * .045 * sin(t * 1.7 - ph * 1.3); ff -= w * this.P.flare * .02; } else if (kd == FIN) a += (soft - .25) * .09 * sin(t * 3.1 - A.u[i] * 17);
          const s0 = L(3), s1 = L(4), s2 = L(5), u0 = L(6), u1 = L(7), u2 = L(8), t0 = L(9), t1 = L(10), t2 = L(11);
          x = L(0) + (s0 * a + u0 * b + t0 * ff) * sz; y = L(1) + (s1 * a + u1 * b + t1 * ff) * sz; z = L(2) + (s2 * a + u2 * b + t2 * ff) * sz;
          if (gl_ && soft > .44 && !A.glow[i] && this.speak > .01) { // while it talks the bars turn to face you, mirrored either side of the stalk
            const q = this.speak * .9, w = hypot(t0, t1) + .15, L0 = hypot(A.a[i], A.b[i], A.f[i]) * (.16 + 2.2 * gl_ * W.voice) * sz, sg = A.b[i] > 0 ? 1 : -1, sway = .18 + .42 * sin(c * 8 - A.u[i] * 7 + kk * 1.9); x = lerp(x, L(0) - t1 / w * L0 * sg + t0 * L0 * sway, q); y = lerp(y, L(1) + t0 / w * L0 * sg + t1 * L0 * sway, q); z = lerp(z, L(2), q); }
          const nA = A.na[i], nB = A.nb[i], nF = A.nf[i], nx = s0 * nA + u0 * nB + t0 * nF, ny = s1 * nA + u1 * nB + t1 * nF, nz = s2 * nA + u2 * nB + t2 * nF; lit = A.lit[i]; col = A.col[i]; deep = A.deep[i]; occ = A.occ[i];
          if (kd == SKIN || kd == LINE) { // light from above; skin that turns away thins out instead of drawing an outline
            const df = max(0, .4 + .6 * (nx * lx + ny * ly + nz * lz)), face = nz > 0 ? .3 + .7 * nz : .12; const ca = sin(x * 5.2 + t * .9 + z * 3) + sin(y * 6.1 - t * .7 + x * 2.4); lit *= (.16 + 1.25 * df * df + (ca > 1.1 ? (ca - 1.1) * .55 * df : 0)) * face; occ *= nz > 0 ? 1 : .5; deep = clamp(deep + (1 - df) * .4 - .1, 0, 1); if (kd == LINE && nz < .05) lit *= .25; if (kk == 0 && A.u[i] > .08 && A.u[i] < .32 && !baby) { const q = (A.u[i] - .19) / .06, w = Math.exp(-q * q) * GB[2 * BARS + 2]; col += w * .5; lit *= 1 + w * .8; }
          } else if (kd == FLESH) { const df = .3 + .7 * (nx * lx + ny * ly + nz * lz); lit *= .25 + 1.15 * max(0, df) * (nz > 0 ? 1 : .4); deep = clamp(deep + .35 * (1 - df), 0, 1); } else if (kd == FIN) lit *= .5 + .5 * abs(nz); else if (kd == GILL) lit *= .62 + .5 * max(0, nx * lx + ny * ly + nz * lz) , lit *= A.glow[i] ? .5 + (3 - .5 * this.speak) * gl_ : soft > .44 ? .8 + (2.1 - .35 * this.speak) * gl_ : .7 + 1.3 * gl_, col += gl_ * .4 * (1 - .5 * soft), big *= soft > .44 ? 1 + .45 * this.speak * gl_ : 1; else if (kd == EYE) { if (nz < -.12) { lit = 0; occ = 0; } }
          if (baby) { big *= .62; lit *= 1.25; if (kd == FLESH) big *= .6; }
          else if (bz > .01) { const q = lerp(1, clamp(cs / 1.3, .3, 1), .9); big *= kd == FLESH || A.glow[i] ? q : lerp(1, .74, bz); lit *= 1 + .25 * bz; }
        }
        // colour: pigment to body to gill to white, cooler and dimmer with distance
        const gm = clamp(col, 0, 1), wh = clamp(col - 1, 0, 1), fog = clamp(1 + z * (z < 0 ? .5 : .28), .2, 1.4); let R = lerp(lerp(lerp(Bo[0], De[0], deep), G[0], gm), 1, wh), Gg = lerp(lerp(lerp(Bo[1], De[1], deep), G[1], gm), 1, wh), Bb = lerp(lerp(lerp(Bo[2], De[2], deep), G[2], gm), 1, wh); R = lerp(R, 1, warn); Gg = lerp(Gg, .82, warn); Bb = lerp(Bb, .58, warn); lit *= fog;
        // a grain or raindrop that starts again is moved there, not flown back where you can see it
        let held = false; if (!firm && task) { const x0 = this.px[i], y0 = this.py[i], z0 = this.pz[i]; if (this.pk[i] && (this.x[i] - x0) ** 2 + (this.y[i] - y0) ** 2 + (this.z[i] - z0) ** 2 < .05) { held = true; const lim = .21 + dt * 3; if ((x - x0) ** 2 + (y - y0) ** 2 + (z - z0) ** 2 > lim * lim) jump = true; } this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.pk[i] = 1; } else this.pk[i] = 0;
        if (snap || jump) { this.x[i] = x; this.y[i] = y; this.z[i] = z; if (snap) { this.lit[i] = lit; this.oc[i] = occ; this.r[i] = R; this.g[i] = Gg; this.b[i] = Bb; } else this.lit[i] = 0; }
        else { // firm tissue follows at once, the fringe trails through the water
          const dx = x - this.x[i], dy = y - this.y[i], dz = z - this.z[i], far = !held && dx * dx + dy * dy + dz * dz > .05, sl = 1 - Math.exp(-dt * (2.4 + 5.5 * A.ph[i] + (!firm && task ? max(0, S.age - 1.4) * 9 : 0))), gg = far ? sl : firm ? lerp(fast, 1 - Math.exp(-dt * (kd == GILL ? 9 + 22 * this.speak : 9)), soft) : 1 - Math.exp(-dt * 20), sw = far ? .45 * gg : 0, cg = 1 - Math.exp(-dt * 7);
          this.x[i] += dx * gg - dy * sw; this.y[i] += dy * gg + dx * sw; this.z[i] += dz * gg; this.lit[i] += (lit - this.lit[i]) * (far ? sl : 1 - Math.exp(-dt * (kd == GILL ? 26 : 14))); this.oc[i] += ((far ? 0 : occ) - this.oc[i]) * cg; this.r[i] += (R - this.r[i]) * cg; this.g[i] += (Gg - this.g[i]) * cg; this.b[i] += (Bb - this.b[i]) * cg;
        }
        const o = cn * 8, l = this.lit[i] * lerp(1, dens, .6) * W.glow, pz = this.z[i]; raw[o] = this.x[i]; raw[o + 1] = this.y[i]; raw[o + 2] = pz; raw[o + 3] = big * (plump || firm && (kd == FLESH || A.glow[i]) ? -1 : this.grain[i]) * (kd == EYE ? .78 : plump ? min(dens, 1) : dens); raw[o + 4] = this.r[i] * l; raw[o + 5] = this.g[i] * l; raw[o + 6] = this.b[i] * l; raw[o + 7] = this.oc[i]; this.key[cn++] = clamp((pz + 3) / 6 * BK, 0, BK - 1);
      }
      // depth sort, far to near, by counting: one pass to count, one to place
      this.drawn = cn; cnt.fill(0); for (let i = 0; i < cn; i++) cnt[this.key[i] + 1]++; for (let i = 0; i < BK; i++) cnt[i + 1] += cnt[i]; const out = this.out; for (let i = 0; i < cn; i++) { const j = cnt[this.key[i]]++ * 8, o = i * 8; for (let q = 0; q < 8; q++) out[j + q] = raw[o + q]; }
    }
  }

  // ---- one GL context draws every view, then copies it out -----------------------------------
  const gc = document.createElement('canvas'), gl = gc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  let pr, U = {};
  if (gl) {
    const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; }; pr = gl.createProgram();
    // perspective: the eye is 5 units away, so the plane z=0 keeps its size and emblems line up with real buttons
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec4 p;attribute vec4 c;uniform vec2 k;uniform float z;varying vec4 v;varying float s;void main(){float f=5./(5.-min(p.z,3.5));gl_Position=vec4(p.xy*f*k,0.,1.);gl_PointSize=abs(p.w)*z*f;v=c;s=p.w<0.?4.5:15.;}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec4 v;varying float s;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float e=1.-d;float a=exp(-d*s)*(s<9.?e:1.)+.07*e*e;gl_FragColor=vec4(v.rgb*a,v.a*exp(-d*5.)*e);}'));
    gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [n, a] of [['p', 0], ['c', 16]]) { const l = gl.getAttribLocation(pr, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, a); }
    for (const n of ['k', 'z']) U[n] = gl.getUniformLocation(pr, n); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 1);
  }
  function draw(water, canvas) {
    if (!gl) return; const w = canvas.width, h = canvas.height; if (!w || !h) return; if (gc.width < w) gc.width = w; if (gc.height < h) gc.height = h;
    gl.viewport(0, gc.height - h, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.bufferData(gl.ARRAY_BUFFER, water.out, gl.DYNAMIC_DRAW);
    gl.uniform2f(U.k, h / (w * 1.5), 1 / 1.5); gl.uniform1f(U.z, max(5, h / 640 * 11.5) * (w < h ? .5 + .5 * w / h + .1 : 1)); gl.drawArrays(gl.POINTS, 0, water.drawn); canvas.getContext('2d').drawImage(gc, 0, 0, w, h, 0, 0, w, h);
  }
  return { Water, draw, MODES, FORMS, SETTINGS, addForm, ok: !!gl };
})();
