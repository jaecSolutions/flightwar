// Relief des cartes (16 km de côté), dessiné à partir d'un axe d'eau, de bruit et d'érosion.
// Aucun accès au DOM ici : le module tourne aussi hors du navigateur.
import { hasard } from './hasard.js';

export const COTE = 16384, DEMI = COTE / 2, N = 1024, PAS = COTE / N;
// Lieux fixes de chaque carte (x vers l'est, z vers le sud, y l'altitude du terrain aplani)
export const CARTES = {
  ville: {
    nom: 'Ville en ruines', soleil: [-.93, .13, .34], erosion: [5, 12000],
    base: { x: 620, z: 3420, y: 9, a: .07, l: 1420, h: 300, sens: -1 },
    pistes: [{ x: 600, z: -2200, y: 8, a: .52, sens: -1 }, { x: 1600, z: 1600, y: 8, a: -.79, sens: 1 }, { x: -1600, z: 2800, y: 9, a: .26, sens: -1 }, { x: -2400, z: -2400, y: 8, a: -.52, sens: -1 }], // sens : côté dégagé, vers lequel on décolle
    centre: { x: -1050, z: 60, rx: 2650, rz: 2330, y: 6 },
    axe: [[9800, -3500, 110], [7000, -2750, 115], [5000, -2300, 120], [3300, -1250, 125], [1700, -350, 130], [200, -250, 135], [-1200, 150, 140], [-2600, 100, 155], [-3900, -250, 200], [-5200, -500, 460], [-6900, -600, 1000]],
  },
  fjord: {
    nom: 'Fjord d’automne', soleil: [-.62, .4, -.68], erosion: [8, 17000],
    base: { x: 1550, z: 3250, y: 24, a: .4, l: 1420, h: 300, sens: -1 }, village: { x: -2050, z: 1780, y: 15, a: 1.0, l: 420, h: 260 }, pont: { x: -3800, z: -2380, a: 2.094, demi: 560, tablier: 62 },
    pistes: [{ x: 3400, z: -400, y: 58, a: .52, sens: 1 }, { x: -600, z: 3500, y: 96, a: .30, sens: 1 }, { x: -2100, z: -3300, y: 88, a: .40, sens: -1 }, { x: 5500, z: 1250, y: 52, a: .62, sens: -1 }],
    axe: [[-9800, -5900, 900], [-6900, -4700, 820], [-5000, -3500, 560], [-3950, -2660, 400], [-2700, -1700, 760], [-1200, -500, 1500], [300, 150, 1750], [2000, 700, 1500], [3700, 1500, 900], [5300, 2400, 640], [7200, 3700, 760], [9800, 5400, 1000]],
    iles: [[-900, -250, 330, 120], [450, -650, 210, 60], [1250, 950, 160, 34], [-250, 900, 120, 26]],
  },
};

const pas01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mel = (a, b, t) => a + (b - a) * t;

function faireBruit(graine) {
  const r = hasard(graine), p = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
  const q = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [q[i], q[j]] = [q[j], q[i]]; }
  for (let i = 0; i < 512; i++) p[i] = q[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, X = i & 255, Y = j & 255;
    const A = p[p[X] + Y], B = p[p[X + 1] + Y], C = p[p[X] + Y + 1], D = p[p[X + 1] + Y + 1];
    const u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
    const h0 = gx[A] * a + gy[A] * b, h1 = gx[B] * (a - 1) + gy[B] * b, h2 = gx[C] * a + gy[C] * (b - 1), h3 = gx[D] * (a - 1) + gy[D] * (b - 1);
    return 1.45 * ((h0 + (h1 - h0) * u) * (1 - v) + (h2 + (h3 - h2) * u) * v);
  };
}

// Érosion par gouttes d'eau : chaque goutte creuse en descendant et dépose quand elle ralentit.
function eroder(H, T, gouttes, r) {
  const w = [], R = 3; let som = 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < R) { w.push([j * T + i, R - d]); som += R - d; } }
  const dec = Int32Array.from(w, q => q[0]), poi = Float32Array.from(w, q => q[1] / som), nb = dec.length;
  for (let g = 0; g < gouttes; g++) {
    let x = 4 + r() * (T - 9), y = 4 + r() * (T - 9), dx = 0, dy = 0, vit = 1, eau = 1, sed = 0;
    for (let k = 0; k < 42; k++) {
      const i = x | 0, j = y | 0, o = j * T + i, u = x - i, v = y - j, a = H[o], b = H[o + 1], c = H[o + T], d = H[o + T + 1];
      const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u, h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      dx = dx * .22 - gx * .78; dy = dy * .22 - gy * .78;
      const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l;
      x += dx; y += dy;
      if (x < 4 || y < 4 || x > T - 5 || y > T - 5) break;
      const i2 = x | 0, j2 = y | 0, o2 = j2 * T + i2, u2 = x - i2, v2 = y - j2;
      const h2 = (H[o2] * (1 - u2) + H[o2 + 1] * u2) * (1 - v2) + (H[o2 + T] * (1 - u2) + H[o2 + T + 1] * u2) * v2, dh = h2 - h;
      if (h2 < -8) break;
      const cap = Math.max(-dh, .3) * vit * eau * 5;
      if (sed > cap || dh > 0) {
        const q = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .1; sed -= q;
        H[o] += q * (1 - u) * (1 - v); H[o + 1] += q * u * (1 - v); H[o + T] += q * (1 - u) * v; H[o + T + 1] += q * u * v;
      } else {
        const q = Math.min((cap - sed) * .2, -dh); sed += q;
        for (let n = 0; n < nb; n++) H[o + dec[n]] -= q * poi[n];
      }
      vit = Math.sqrt(Math.max(.05, vit * vit - dh * .35)); if (vit > 6) vit = 6; eau *= .975;
    }
  }
}

// Axe d'eau lissé : échantillons [x, z, demi-largeur]
export function lisserAxe(A, n = 14) {
  const E = [];
  for (let i = 0; i < A.length - 1; i++) for (let k = 0; k < n; k++) {
    const P = [A[Math.max(0, i - 1)], A[i], A[i + 1], A[Math.min(A.length - 1, i + 2)]], t = k / n;
    E.push([0, 1, 2].map(c => .5 * (2 * P[1][c] + (P[2][c] - P[0][c]) * t + (2 * P[0][c] - 5 * P[1][c] + 4 * P[2][c] - P[3][c]) * t * t + (3 * P[1][c] - P[0][c] - 3 * P[2][c] + P[3][c]) * t * t * t)));
  }
  return E;
}
// Distance signée à la rive : négative dans l'eau
export const rive = (E, x, z) => { let e = 1e9; for (let k = 0; k < E.length; k++) { const q = E[k], d = Math.hypot(x - q[0], z - q[1]) - q[2]; if (d < e) e = d; } return e; };
// La même, mesurée au tracé continu du fleuve : c'est la ligne que suivent les quais
export const berge = (E, x, z) => { let e = 1e9; for (let k = 1; k < E.length; k++) { const p = E[k - 1], q = E[k], ux = q[0] - p[0], uz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * ux + (z - p[1]) * uz) / (ux * ux + uz * uz))), d = Math.hypot(x - p[0] - ux * t, z - p[1] - uz * t) - p[2] - (q[2] - p[2]) * t; if (d < e) e = d; } return e; };
// 1 en plein quartier, 0 à la campagne
export const urbain = (C, x, z) => { const c = C.centre; return c ? 1 - pas01(.93, 1.08, Math.hypot((x - c.x) / c.rx, (z - c.z) / c.rz) + .06 * Math.sin(x / 310) * Math.cos(z / 270)) : 0; };

const local = (L, x, z) => { const c = Math.cos(L.a), s = Math.sin(L.a), dx = x - L.x, dz = z - L.z; return [dx * c + dz * s, -dx * s + dz * c]; };
export const versMonde = (L, u, v) => { const c = Math.cos(L.a), s = Math.sin(L.a); return [L.x + u * c - v * s, L.z + u * s + v * c]; };
// 0 sur le plateau aplani, puis croît avec la distance (en mètres)
export const horsPlateau = (L, x, z) => { const [u, v] = local(L, x, z); return Math.hypot(Math.max(0, Math.abs(u) - L.l), Math.max(0, Math.abs(v) - L.h)); };

// Pistes secondaires, au nombre de quatre par carte : avec celle de la base, chaque manche en compte cinq
export const horsPistes = (C, x, z) => { let d = 1e9; for (const p of C.pistes) { const e = horsPlateau(p.l ? p : Object.assign(p, { l: 930, h: 62 }), x, z); if (e < d) d = e; } return d; };

export async function creerRelief(nom = 'fjord', progres = async () => {}) {
  const C = CARTES[nom], BASE = C.base, VILLAGE = C.village ?? { x: 1e6, z: 1e6, y: 0, a: 0, l: 0, h: 0 }, PONT = C.pont, ILES = C.iles ?? [], ville = nom === 'ville';
  const b = faireBruit(ville ? 23 : 11), M = 512, T = M + 1, p = COTE / M;
  const fbm = (x, y, n) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * b(x + i * 17.3, y - i * 9.1); x *= 2.03; y *= 2.03; a *= .5; } return s; };
  const crete = (x, y, n) => { let s = 0, a = .55, w = 1; for (let i = 0; i < n; i++) { let v = 1 - Math.abs(b(x + i * 31.7, y + i * 12.9)); v *= v * w; w = Math.min(1, Math.max(0, v * 1.7)); s += v * a; x *= 2.07; y *= 2.07; a *= .5; } return s; };
  const E = lisserAxe(C.axe);
  let H = new Float32Array(T * T);
  for (let j = 0; j < T; j++) {
    if (j % 128 === 0) await progres(.05 + .25 * j / T);
    for (let i = 0; i < T; i++) {
      const x = i * p - DEMI, z = j * p - DEMI;
      if (ville) { // plaine côtière, fleuve, collines au loin
        const rv = rive(E, x, z), cote = x + 4350 + 620 * fbm(z / 1700, 3.3, 3) + 170 * fbm(x / 420, z / 420, 3), dB = Math.min(horsPlateau(BASE, x, z), horsPistes(C, x, z)), r = Math.hypot((x + 900) / 1.15, z);
        const mont = pas01(3700, 6900, r) * pas01(40, 1300, rv) * pas01(150, 1700, cote) * pas01(150, 1900, dB), c = crete(x / 3300 + 8.1, z / 3300 + 2.7, 6);
        let h = 7 + 16 * (.5 + fbm(x / 800, z / 800, 4)) * pas01(2300, 3900, r) + mont * (70 + 520 * Math.pow(c, 1.35) + 130 * fbm(x / 1500, z / 1500, 5));
        h = mel(-34, h, pas01(-460, 20, cote)); h = mel(-9, h, pas01(-4, 22, rv));
        const bord = (Math.abs(x / DEMI) ** 5 + Math.abs(z / DEMI) ** 5) ** .2 * DEMI + 900 * fbm(x / 2300 + 7, z / 2300 + 7, 4);
        H[j * T + i] = mel(-40, h, 1 - pas01(6900, 8000, bord)); continue;
      }
      const wx = x + 760 * fbm(x / 1900, z / 1900, 4), wz = z + 760 * fbm(x / 1900 + 50, z / 1900 + 50, 4);
      let e = 1e9; for (let k = 0; k < E.length; k++) { const q = E[k], d = Math.hypot(wx - q[0], wz - q[1]) - q[2]; if (d < e) e = d; }
      for (const [ix, iz, r] of ILES) e = Math.max(e, r - Math.hypot(wx - ix, wz - iz) * 1.0);
      let h;
      if (e < 0) h = -4 - 60 * pas01(0, 520, -e) - 3 * pas01(0, 60, -e);
      else {
        const ile = ILES.reduce((m, [ix, iz, r, a]) => Math.max(m, a * pas01(0, r * .9, r - Math.hypot(wx - ix, wz - iz))), 0);
        const dB = horsPlateau(BASE, x, z), dV = horsPlateau(VILLAGE, x, z), doux = pas01(100, 2400, dB) * pas01(50, 1500, dV) * pas01(60, 1500, horsPistes(C, x, z));
        // les parois se resserrent et se redressent autour du pont
        const gorge = Math.exp(-((x - PONT.x) ** 2 + (z - PONT.z) ** 2) / 1.1e7);
        const mont = pas01(30, 2500 - 1250 * gorge, e * (.7 + .9 * pas01(-.25, .5, b(x / 2300 + 9, z / 2300)))) * (.12 + .88 * doux);
        const c = crete(x / 3300 + 3.1, z / 3300 + 1.7, 6), masse = .5 + .8 * fbm(x / 5200 + 21, z / 5200 + 4, 3);
        h = 3 + 34 * pas01(0, 260, e) + 70 * (.45 + fbm(x / 900, z / 900, 4)) * pas01(0, 700, e) + mont * (90 + 620 * masse + 1050 * Math.pow(c, 1.35) * (.45 + .75 * masse) + 150 * fbm(x / 1300, z / 1300, 5)) + ile;
        if (ile > 0) h = 3 + ile * (1 + .8 * fbm(x / 160, z / 160, 3));
      }
      const bord = (Math.abs(x / DEMI) ** 5 + Math.abs(z / DEMI) ** 5) ** .2 * DEMI + 1100 * fbm(x / 2300 + 7, z / 2300 + 7, 4);
      H[j * T + i] = mel(-60, h, 1 - pas01(6500, 7900, bord));
    }
  }
  await progres(.32);
  const r = hasard(3), tours = C.erosion[0];
  for (let k = 0; k < tours; k++) { eroder(H, T, C.erosion[1], r); await progres(.32 + .3 * (k + 1) / tours); }
  // léger lissage : enlève le grain laissé par les gouttes dans les plaines, garde les crêtes
  const S = H.slice();
  for (let j = 1; j < M; j++) for (let i = 1; i < M; i++) {
    const o = j * T + i, m = (4 * S[o] + 2 * (S[o - 1] + S[o + 1] + S[o - T] + S[o + T]) + S[o - T - 1] + S[o - T + 1] + S[o + T - 1] + S[o + T + 1]) / 16;
    const pente = Math.hypot(S[o + 1] - S[o - 1], S[o + T] - S[o - T]) / (2 * p); H[o] = mel(m, S[o], pas01(.15, .7, pente) * .7);
  }
  // plateaux de la base et du village
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const x = i * p - DEMI, z = j * p - DEMI, o = j * T + i;
    for (const L of [BASE, VILLAGE, ...C.pistes]) { const d = horsPlateau(L, x, z); if (d < 700 && H[o] > -3) H[o] = mel(L.y, H[o], pas01(24, L === VILLAGE ? 420 : 700, d)); }
    if (ville) { const u = urbain(C, x, z); if (u > 0) { const d = rive(E, x, z); if (H[o] > -2 || d > 26) H[o] = mel(H[o], C.centre.y, u * pas01(0, 26, d)); } }
  }
  // agrandissement bicubique vers la grille finale, avec du grain rocheux
  const F = new Float32Array((N + 1) * (N + 1)), k = M / N, cub = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  for (let j = 0; j <= N; j++) {
    if (j % 256 === 0) await progres(.64 + .16 * j / N);
    const v = j * k, j0 = Math.min(M - 1, v | 0), tv = v - j0, L = [-1, 0, 1, 2].map(d => Math.min(M, Math.max(0, j0 + d)) * T);
    for (let i = 0; i <= N; i++) {
      const u = i * k, i0 = Math.min(M - 1, u | 0), tu = u - i0, K = [-1, 0, 1, 2].map(d => Math.min(M, Math.max(0, i0 + d)));
      const q = L.map(l => cub(H[l + K[0]], H[l + K[1]], H[l + K[2]], H[l + K[3]], tu));
      let h = cub(q[0], q[1], q[2], q[3], tv);
      const x = i * PAS - DEMI, z = j * PAS - DEMI;
      if (h > 6) {
        const plat = ville && urbain(C, x, z) > 0 ? 0 : Math.min(horsPlateau(BASE, x, z), horsPlateau(VILLAGE, x, z), horsPistes(C, x, z));
        if (plat > 30) { // arêtes et ravines sur les parois, simples ondulations ailleurs
          const pente = Math.hypot(q[2] - q[1], (cub(H[L[1] + K[0]], H[L[1] + K[1]], H[L[1] + K[2]], H[L[1] + K[3]], Math.min(1, tu + .5)) - cub(H[L[1] + K[0]], H[L[1] + K[1]], H[L[1] + K[2]], H[L[1] + K[3]], Math.max(0, tu - .5)))) / p, raide = pas01(.28, .85, pente) * pas01(40, 160, h);
          h += pas01(6, 40, h) * pas01(30, 300, plat) * ((6 + Math.min(14, h * .02)) * fbm(x / 130, z / 130, 3) + raide * (74 * (crete(x / 430 + 5, z / 430, 4) - .62) + 20 * fbm(x / 70, z / 70, 2)));
        }
      }
      if (ville && x > -4300) { const w = pas01(.05, .3, urbain(C, x, z)); if (w > 0 && rive(E, x, z) < 90) h = mel(h, berge(E, x, z) < 20 ? Math.min(h, -7) : C.centre.y, w); } // le mur de quai tombe droit dans l'eau
      F[j * (N + 1) + i] = h;
    }
  }
  const hauteur = (x, z) => {
    const u = Math.min(N - 1e-3, Math.max(0, (x + DEMI) / PAS)), v = Math.min(N - 1e-3, Math.max(0, (z + DEMI) / PAS)), i = u | 0, j = v | 0, a = u - i, b2 = v - j, o = j * (N + 1) + i;
    return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b2) + (F[o + N + 1] * (1 - a) + F[o + N + 2] * a) * b2;
  };
  return { F, hauteur, C, E };
}

// Cuisson de la lumière : normales, ombres portées des montagnes, occlusion, profondeur près des rives.
export async function cuire({ F, C, E }, progres = async () => {}) {
  const soleil = C.soleil, BASE = C.base, VILLAGE = C.village;
  const T = N, A = new Uint8Array(T * T * 4), B = new Uint8Array(T * T * 4), L = N + 1;
  const h = (i, j) => F[Math.min(N, Math.max(0, j)) * L + Math.min(N, Math.max(0, i))];
  const hb = (u, v) => { const i = Math.min(N - 1, Math.max(0, u | 0)), j = Math.min(N - 1, Math.max(0, v | 0)), a = u - i, b = v - j, o = j * L + i; return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + L] * (1 - a) + F[o + L + 1] * a) * b; };
  const sh = Math.hypot(soleil[0], soleil[2]), sx = soleil[0] / sh, sz = soleil[2] / sh, pente = soleil[1] / sh;
  for (let j = 0; j < T; j++) {
    if (j % 128 === 0) await progres(j / T);
    for (let i = 0; i < T; i++) {
      const o = (j * T + i) * 4, y = h(i, j);
      const nx = h(i - 1, j) - h(i + 1, j), nz = h(i, j - 1) - h(i, j + 1), l = Math.hypot(nx, 2 * PAS, nz);
      A[o] = 127.5 + 127.5 * nx / l; A[o + 1] = 127.5 + 127.5 * nz / l;
      // ombre portée douce, en suivant le rayon vers le soleil
      let lum = 1; const y0 = Math.max(0, y) + 1;
      for (let d = 1.5; d < 260; d *= 1.09) { // pas croissant : précis de près, rapide au loin
        const u = i + sx * d, v = j + sz * d; if (u < 0 || v < 0 || u > N || v > N) break;
        const r = y0 + pente * d * PAS; if (r > 1500) break;
        const q = (r - hb(u, v)) / (d * PAS); if (q < .02) { lum = Math.min(lum, Math.max(0, .5 + q * 25)); if (lum <= 0) break; }
      }
      A[o + 3] = 255 * lum;
      let oc = 0; for (const [d, w] of [[2, 1], [5, 1], [12, 1.2]]) oc += w * Math.min(1, Math.max(0, ((h(i - d, j) + h(i + d, j) + h(i, j - d) + h(i, j + d)) / 4 - y) / (d * PAS * .55)));
      A[o + 2] = 255 * (1 - .62 * oc / 3.2);
      const x = i * PAS - DEMI, z = j * PAS - DEMI, quai = !VILLAGE && x > -4300 && y > -12 && urbain(C, x, z) > .1 && berge(E, x, z) < 42;
      B[o] = Math.min(255, Math.max(0, ((quai ? -12 : y) + 30) * 6)); // -30 m à +12 m ; l'eau reste profonde jusqu'au mur de quai
      B[o + 1] = 255 * (1 - pas01(10, 120, Math.min(horsPlateau(BASE, x, z), horsPistes(C, x, z)))); B[o + 2] = 255 * (VILLAGE ? 1 - pas01(-60, 60, horsPlateau(VILLAGE, x, z)) : urbain(C, x, z)); B[o + 3] = 255;
    }
  }
  return { A, B };
}
