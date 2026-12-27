// Petite boîte à outils de modélisation : tout le décor et les appareils sont construits par code.
// Un « morceau » est une liste de triangles avec normales, couleurs et finis, prête à être fusionnée.
import * as THREE from './three.js';
import { hasard } from './hasard.js';

export const TAU = Math.PI * 2;
const tmpC = new THREE.Color();

// P : points [x,y,z], I : indices de triangles. Les arêtes plus fermées que `angle` restent vives.
export function morceau(P, I, { angle = 38, c = '#777', camo = 0, metal = 0, rug = .62, libre = false, inverse = false } = {}) {
  if (!libre) {
    let v = 0;
    for (let i = 0; i < I.length; i += 3) {
      const a = P[I[i]], b = P[I[i + 1]], d = P[I[i + 2]];
      v += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
    }
    inverse = v < 0;
  }
  if (inverse) for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
  const nt = I.length / 3, N = [], voisins = new Map();
  const cle = p => Math.round(p[0] * 1e3) + ',' + Math.round(p[1] * 1e3) + ',' + Math.round(p[2] * 1e3);
  const K = P.map(cle);
  for (let t = 0; t < nt; t++) {
    const a = P[I[t * 3]], b = P[I[t * 3 + 1]], d = P[I[t * 3 + 2]];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N.push([x, y, z, Math.hypot(x, y, z)]);
    for (let k = 0; k < 3; k++) {
      const q = K[I[t * 3 + k]];
      if (!voisins.has(q)) voisins.set(q, []);
      voisins.get(q).push(t);
    }
  }
  const lim = Math.cos(angle * Math.PI / 180), p = [], n = [], col = [], f = [];
  tmpC.set(c);
  for (let t = 0; t < nt; t++) {
    const m0 = N[t];
    if (m0[3] < 1e-9) continue;
    for (let k = 0; k < 3; k++) {
      const i = I[t * 3 + k];
      let x = 0, y = 0, z = 0;
      for (const u of voisins.get(K[i])) {
        const m = N[u];
        if (m[3] > 1e-9 && (m0[0] * m[0] + m0[1] * m[1] + m0[2] * m[2]) / (m0[3] * m[3]) >= lim) { x += m[0]; y += m[1]; z += m[2]; }
      }
      const l = Math.hypot(x, y, z) || 1;
      p.push(P[i][0], P[i][1], P[i][2]); n.push(x / l, y / l, z / l);
      col.push(tmpC.r, tmpC.g, tmpC.b); f.push(camo, metal, rug);
    }
  }
  return { p, n, c: col, f };
}

const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpN = new THREE.Matrix3(), tmpE = new THREE.Euler(), tmpQ = new THREE.Quaternion();
export function applique(m, M) {
  tmpN.getNormalMatrix(M);
  const p = [], n = [];
  for (let i = 0; i < m.p.length; i += 3) {
    tmpV.set(m.p[i], m.p[i + 1], m.p[i + 2]).applyMatrix4(M); p.push(tmpV.x, tmpV.y, tmpV.z);
    tmpV.set(m.n[i], m.n[i + 1], m.n[i + 2]).applyMatrix3(tmpN).normalize(); n.push(tmpV.x, tmpV.y, tmpV.z);
  }
  return { ...m, p, n };
}
export const bouge = (m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, e = 1) =>
  Array.isArray(m) ? m.map(q => bouge(q, x, y, z, rx, ry, rz, e))
    : applique(m, tmpM.compose(new THREE.Vector3(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), new THREE.Vector3(e, e, e)).clone());

// Symétrie gauche-droite
export function miroir(m) {
  if (Array.isArray(m)) return m.map(miroir);
  const r = { p: m.p.slice(), n: m.n.slice(), c: m.c.slice(), f: m.f.slice() };
  for (let i = 0; i < r.p.length; i += 3) { r.p[i] *= -1; r.n[i] *= -1; }
  for (const k of ['p', 'n', 'c', 'f']) for (let i = 0; i < r[k].length; i += 9) for (let j = 0; j < 3; j++) {
    const t = r[k][i + j]; r[k][i + j] = r[k][i + 3 + j]; r[k][i + 3 + j] = t;
  }
  return r;
}
export const deux = m => [m, miroir(m)];

export function geometrie(liste) {
  const plat = [liste].flat(Infinity), nb = plat.reduce((s, m) => s + m.p.length, 0);
  const g = new THREE.BufferGeometry();
  for (const [nom, k] of [['position', 'p'], ['normal', 'n'], ['color', 'c'], ['fini', 'f']]) {
    const a = new Float32Array(nb); let o = 0;
    for (const m of plat) { a.set(m[k], o); o += m[k].length; }
    g.setAttribute(nom, new THREE.BufferAttribute(a, 3));
  }
  return g;
}
export function maille(liste, materiau, nom = '') {
  const m = new THREE.Mesh(geometrie(liste), materiau);
  m.name = nom; m.castShadow = m.receiveShadow = true;
  return m;
}

/* ---------- Volumes ---------- */

// Tend une peau entre des contours fermés (même nombre de points), avec bouchons au besoin.
export function peau(R, o = {}) {
  const P = R.flat(), n = R[0].length, I = [];
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
    I.push(a, b, c, b, d, c);
  }
  if (!o.sansBouchon) for (const r of [0, R.length - 1]) {
    const m = [0, 0, 0]; for (const q of R[r]) for (let k = 0; k < 3; k++) m[k] += q[k] / n;
    const ic = P.push(m) - 1;
    for (let j = 0; j < n; j++) { const a = r * n + j, b = r * n + (j + 1) % n; r ? I.push(a, b, ic) : I.push(b, a, ic); }
  }
  return morceau(P, I, o);
}

// Interpolation lisse (Hermite monotone) entre sections de contrôle [z, y, demi-largeur, haut, bas, n, m].
export function lisse(S, z) {
  let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++;
  const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
  const h = c[0] - b[0], u = (z - b[0]) / h, u2 = u * u, u3 = u2 * u, r = [z];
  for (let k = 1; k < 7; k++) {
    const def = k > 4 ? 2 : 0, pa = a[k] ?? def, pb = b[k] ?? def, pc = c[k] ?? def, pd = d[k] ?? def, s = (pc - pb) / h;
    let mb = a === b ? s : (pc - pa) / (c[0] - a[0]), mc = c === d ? s : (pd - pb) / (d[0] - b[0]);
    const borne = m => s === 0 || m * s < 0 ? 0 : Math.sign(s) * Math.min(Math.abs(m), 3 * Math.abs(s));
    mb = borne(mb); mc = borne(mc);
    r[k] = (2 * u3 - 3 * u2 + 1) * pb + (u3 - 2 * u2 + u) * h * mb + (3 * u2 - 2 * u3) * pc + (u3 - u2) * h * mc;
  }
  return r;
}
export function pointAnneau([z, y, w, t, b, n = 2, m = 2], a) {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / (s >= 0 ? n : m);
  return [Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(s) * Math.abs(s) ** e * (s >= 0 ? t : b), z];
}
// Corps profilé : fuselage, nacelle, verrière. `x` décale l'axe.
export function corps(S, { seg = 26, pas = 3, x = 0, ...o } = {}) {
  const Z = [];
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < pas; k++) Z.push(S[i][0] + (S[i + 1][0] - S[i][0]) * k / pas);
  Z.push(S[S.length - 1][0]);
  return peau(Z.map(z => { const r = lisse(S, z); return Array.from({ length: seg }, (_, i) => { const q = pointAnneau(r, i / seg * TAU); q[0] += x; return q; }); }), { angle: 50, ...o });
}

// Aile, dérive ou pale. Stations [x, y, bord d'attaque z, bord de fuite z, épaisseur].
const PROFIL = [[0, 0], [.045, .42], [.17, .82], [.42, 1], [.74, .58], [1, .05], [1, -.05], [.74, -.42], [.42, -.72], [.17, -.62], [.045, -.34]];
const anneaux = S => S.map(([x, y, le, te, ep], i) => {
  const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
  let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  return PROFIL.map(([u, v]) => [x - dy * v * ep * .55, y + dx * v * ep * .55, le + (te - le) * u]);
});
export const aile = (S, o = {}) => peau(anneaux(S), { angle: 34, ...o });

const dif = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vec = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sca = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], uni = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, mix3 = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
// Point de la peau d'une aile : t entre les stations, u en fraction de corde, face 1 dessus et -1 dessous. Rend [point, normale].
export function surAile(S, t, u, face = 1) {
  const R = anneaux(S), i = Math.min(R.length - 2, Math.max(0, Math.floor(t))), w = t - i, J = face > 0 ? [0, 1, 2, 3, 4, 5] : [0, 10, 9, 8, 7, 6]; let k = 0; while (k < 4 && u > PROFIL[J[k + 1]][0]) k++;
  const a = PROFIL[J[k]][0], v = (u - a) / (PROFIL[J[k + 1]][0] - a), A = R[i][J[k]], B = R[i][J[k + 1]], C = R[i + 1][J[k]], D = R[i + 1][J[k + 1]], p = mix3(mix3(A, B, v), mix3(C, D, v), w);
  let n = uni(vec(dif(D, A), dif(C, B))); const m = R[i].reduce((s, q) => s.map((x, j) => x + q[j] / R[i].length), [0, 0, 0]), hors = dif(mix3(A, B, v), m); if (sca(n, [hors[0], hors[1], 0]) < 0) n = n.map(x => -x); return [p, n];
}
// Ruban plaqué : lignes de gouvernes, lisérés, bandes peintes. Q : suite de [point, normale], l : largeur
export function ruban(Q, l, o = {}) {
  const P = [], I = []; Q.forEach(([p, n], i) => { const d = uni(dif(Q[Math.min(Q.length - 1, i + 1)][0], Q[Math.max(0, i - 1)][0])), s = uni(vec(n, d)); for (const k of [-.5, .5]) P.push(p.map((v, j) => v + s[j] * l * k + n[j] * (o.haut ?? .013))); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); });
  const a = P[I[0]], q = vec(dif(P[I[1]], a), dif(P[I[2]], a)); return morceau(P, I, { rug: .7, ...o, libre: true, inverse: sca(q, Q[0][1]) < 0 });
}
// Ligne tracée sur une aile, sur les deux faces : L est une suite de [t, u]
export const filet = (S, L, l = .05, o = {}) => (o.faces ?? [1, -1]).map(f => { const Q = []; L.slice(1).forEach((b, i) => { const a = L[i], n = 7; for (let k = i ? 1 : 0; k <= n; k++) Q.push(surAile(S, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, f)); }); return ruban(Q, l, o); });

// Révolution autour de l'axe z : profil [z, rayon].
export function tour(prof, { seg = 20, x = 0, y = 0, ...o } = {}) {
  return peau(prof.map(([z, r]) => Array.from({ length: seg }, (_, i) => [x + Math.cos(i / seg * TAU) * r, y + Math.sin(i / seg * TAU) * r, z])), { sansBouchon: true, ...o });
}
export const cyl = (z0, z1, r0, r1, o = {}) => tour([[z0, 0], [z0, r0], [z1, r1], [z1, 0]], { seg: 14, ...o });
export function tige(a, b, r, o = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), B.clone().sub(A).normalize());
  return applique(cyl(0, L, r, o.r2 ?? r, { seg: 8, ...o }), new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1)));
}
export function boite(x, y, z, lx, ly, lz, o = {}) {
  const a = lx / 2, b = ly / 2, c = lz / 2;
  return peau([-c, c].map(d => [[x - a, y - b, z + d], [x + a, y - b, z + d], [x + a, y + b, z + d], [x - a, y + b, z + d]]), { angle: 20, ...o });
}
export function ellip(x, y, z, rx, ry, rz, o = {}) {
  const n = o.n ?? 8, m = o.m ?? 14, R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n * Math.PI, r = Math.sin(t);
    R.push(Array.from({ length: m }, (_, j) => [x + Math.cos(j / m * TAU) * r * rx, y + Math.sin(j / m * TAU) * r * ry, z - Math.cos(t) * rz]));
  }
  return peau(R, { angle: 80, sansBouchon: true, ...o });
}

/* ---------- Hasard et textures ---------- */

export { hasard };
export function toile(l, h, dessin) {
  const c = document.createElement('canvas'); c.width = l; c.height = h;
  dessin(c.getContext('2d'), l, h);
  return c;
}
export function texture(canvas, { repete = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Champ de bruit de gradient répétable, normalisé entre 0 et 1. `crete` donne des arêtes vives.
export function champ(T, freqs, r, { amp = .52, crete = false } = {}) {
  const F = new Float32Array(T * T), l = t => t * t * t * (t * (t * 6 - 15) + 10);
  let a0 = 1;
  for (const f of freqs) {
    const G = new Float32Array(f * f * 2), s = f / T;
    for (let i = 0; i < f * f; i++) { const a = r() * TAU; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const u = (x + .5) * s, v = (y + .5) * s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i1 = (i + 1) % f, j1 = (j + 1) % f, A = l(a), B = l(b);
      const q = (m, n, da, db) => { const o = (n * f + m) * 2; return G[o] * da + G[o + 1] * db; };
      const w = (q(i, j, a, b) * (1 - A) + q(i1, j, a - 1, b) * A) * (1 - B) + (q(i, j1, a, b - 1) * (1 - A) + q(i1, j1, a - 1, b - 1) * A) * B;
      F[y * T + x] += a0 * (crete ? 1 - Math.abs(w) * 2.2 : w);
    }
    a0 *= amp;
  }
  let mn = 1e9, mx = -1e9; for (const v of F) { if (v < mn) mn = v; if (v > mx) mx = v; }
  for (let i = 0; i < F.length; i++) F[i] = (F[i] - mn) / (mx - mn);
  return F;
}
function tuile(D, T) {
  const t = new THREE.DataTexture(D, T, T, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
// Bruit 256 x 256 à quatre canaux, lu à la fois par le processeur et par les shaders.
export const BRUIT = (() => {
  const T = 256, D = new Uint8Array(T * T * 4), r = hasard(77);
  [[4, 8, 16, 32, 64], [6, 12, 24, 48], [16, 32, 64, 128], [64, 128]].forEach((f, k) => { const F = champ(T, f, r); for (let i = 0; i < F.length; i++) D[i * 4 + k] = F[i] * 255; });
  const lire = (u, v, k) => {
    u = (u - Math.floor(u)) * T - .5; v = (v - Math.floor(v)) * T - .5;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (x, y) => D[((y + T) % T * T + (x + T) % T) * 4 + k];
    return ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b) / 255;
  };
  return { tex: tuile(D, T), lire };
})();
// Roche : pente en rouge et vert, creux en bleu.
export const ROCHE = (() => {
  const T = 512, F = champ(T, [5, 10, 20, 40, 80, 160], hasard(5), { crete: true, amp: .56 }), D = new Uint8Array(T * T * 4);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const o = y * T + x, b = v => Math.max(0, Math.min(255, 127.5 + v * 1500));
    D[o * 4] = b(F[y * T + (x + T - 1) % T] - F[y * T + (x + 1) % T]); D[o * 4 + 1] = b(F[(y + T - 1) % T * T + x] - F[(y + 1) % T * T + x]); D[o * 4 + 2] = F[o] * 255; D[o * 4 + 3] = 255;
  }
  return tuile(D, T);
})();
// Cimes d'arbres vues du ciel : pente en rouge et vert, numéro d'arbre en bleu, hauteur en alpha.
export const CIMES = (() => {
  const T = 512, C = 18, D = new Uint8Array(T * T * 4), r = hasard(15), A = Array.from({ length: C * C }, () => [r(), r(), .52 + r() * .42, r()]);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const u = (x + .5) / T * C, v = (y + .5) / T * C, i = Math.floor(u), j = Math.floor(v); let h = 0, nx = 0, ny = 0, id = .5;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = A[(j + b + C) % C * C + (i + a + C) % C], dx = u - (i + a + .15 + q[0] * .7), dy = v - (j + b + .15 + q[1] * .7), d = Math.hypot(dx, dy) / q[2];
      if (d < 1) { const k = Math.sqrt(1 - d * d) * (.7 + .3 * q[3]); if (k > h) { h = k; nx = dx / q[2]; ny = dy / q[2]; id = q[3]; } }
    }
    const o = (y * T + x) * 4; D[o] = 127.5 + nx * 127; D[o + 1] = 127.5 + ny * 127; D[o + 2] = id * 255; D[o + 3] = h * 255;
  }
  return tuile(D, T);
})();
