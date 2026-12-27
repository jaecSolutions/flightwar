// La ville en ruines : îlots éventrés, tours, cathédrale, ponts coupés, raffinerie en feu, fumées.
// Un îlot est construit une fois en deux niveaux de détail, puis répété dans toute la ville.
import * as THREE from './three.js';
import { TAU, BRUIT, hasard, maille, boite, cyl, tige, tour } from './formes.js';
import { versMonde, horsPlateau, urbain, rive } from './relief.js';
import { GLSL_AIR, GLSL_TROUS, GLSL_PAVES, TROUS, TEMPS, uAIR } from './monde.js';

const IL = 92, IH = 68, RUE = 16, ET = 3.4, BAIE = 3.3, SOL = 6; // mètres
const T = 2048, COTE_V = 8192, X0 = -5300, Z0 = -3500, PV = COTE_V / T; // carte des ombres et des feux
const borne = (v, a, b) => Math.min(b, Math.max(a, v)), h2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

// Lecture commune au sol, aux murs et aux objets : ombre portée, creux des rues, lueur des incendies
export const GLSL_VILLE = `
uniform sampler2D uVil; uniform float uT;
vec4 lireVille(vec3 p) { vec2 u = (p.xz - vec2(${X0}., ${Z0}.)) / ${COTE_V}.; return u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1. ? texture2D(uVil, u) : vec4(0.); }
float auSoleil(vec4 v, float y) { return smoothstep(-1.6, 2.4, y - v.r * 255.); }
float creux(vec4 v, float y) { return 1. - .64 * smoothstep(-3., 17., v.g * 255. - y); }
vec3 lueurFeu(vec4 v, vec3 p) { float f = v.a * (.8 + .2 * sin(uT * 9. + p.x * .13) * sin(uT * 5.3 + p.z * .17)); return vec3(6.4, 1.75, .30) * f * f * exp(-max(0., p.y - 8.) * .04); }
`;

/* ---------- Accumulateur de murs ---------- */

class Murs {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.f = null; }
  pt(a, n, c, m) { if (this.f) { [a, n] = this.f(a, n); } this.p.push(a[0], a[1], a[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.m.push(m[0], m[1], m[2], m[3]); }
  quad(a, b, c, d, n, co, ma, mb, mc, md) { for (const [q, m] of [[a, ma], [b, mb], [c, mc], [a, ma], [c, mc], [d, md]]) this.pt(q, n, co, m); }
  tri(a, b, c, co, m) { const u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l); for (const q of [a, b, c]) this.pt(q, n, co, m); }
  // plan horizontal
  dalle(x0, z0, x1, z1, y, co, type, s = 0) { const m = (x, z) => [x / 5, z / 5, s, type]; this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0, 1, 0], co, m(x0, z0), m(x0, z1), m(x1, z1), m(x1, z0)); }
  bloc(x, y, z, lx, ly, lz, co, type = 3, a = 0) {
    const c = Math.cos(a), s = Math.sin(a), q = (i, j, k) => [x + i * lx / 2 * c - k * lz / 2 * s, y + j * ly / 2, z + i * lx / 2 * s + k * lz / 2 * c], m = [0, 0, 0, type];
    for (const [n, F] of [[[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]], [[0, 0, 1], [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]]], [[0, 0, -1], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]]]) this.quad(...F.map(f => q(...f)), [n[0] * c - n[2] * s, n[1], n[0] * s + n[2] * c], co, m, m, m, m);
  }
  geo() {
    const g = new THREE.InstancedBufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['mur', this.m, 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n));
    return g;
  }
}

/* ---------- Immeubles ---------- */

const ENDUITS = [[.45, .405, .34], [.385, .365, .335], [.41, .335, .26], [.32, .305, .285], [.43, .36, .285], [.30, .28, .265], [.365, .295, .245], [.27, .26, .25]];
const GRAVAT = [.275, .245, .21], SUIE = [.045, .037, .032], BETON = [.27, .25, .225];
function haut(b, x, z) { // hauteur qui reste debout à cet endroit
  let h = b.H; for (const [a, c, r, p] of b.trous) { const d = Math.hypot(x - a, z - c) / r; if (d < 1) h = Math.min(h, b.H - p * Math.min(1, 1.45 * (1 - d))); }
  return Math.max(.5, h);
}
function mur(M, b, A, B, type, fin) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), nb = Math.max(1, Math.round(L / BAIE)), k = fin ? nb * 2 : Math.max(2, Math.round(nb * .7)), n = [(B[1] - A[1]) / L, 0, -(B[0] - A[0]) / L], w = type + (b.ouvert ? .25 : 0); let q = null;
  for (let i = 0; i <= k; i++) {
    const s = i / k, x = A[0] + (B[0] - A[0]) * s, z = A[1] + (B[1] - A[1]) * s; let h = haut(b, x, z);
    h = h > b.H - .4 ? b.H + (type === 1 && b.pignon ? (1 - Math.abs(2 * s - 1)) * b.pignon : 0) : Math.max(.4, h + (h2(x + b.g, z - b.g) - .5) * 3.8);
    const e = [[x, -.6, z], [x, h, z], [s * nb, -.6 / ET, b.g, w], [s * nb, h / ET, b.g, w]];
    if (q) M.quad(q[0], q[1], e[1], e[0], n, b.c, q[2], q[3], e[3], e[2]); q = e;
  }
}
function gravats(M, x, z, R, h, r, fin = true, co = GRAVAT) {
  const S = fin ? 9 : 6, K = fin ? 3 : 1, P = [[[x, h, z]]];
  for (let k = 1; k <= K; k++) P.push(Array.from({ length: S }, (_, i) => { const a = (i + r() * .5) / S * TAU, q = R * k / K * (.8 + r() * .4); return [x + Math.cos(a) * q, k === K ? -.3 : h * (1 - (k / K) ** 1.2) * (.6 + r() * .8), z + Math.sin(a) * q]; }));
  for (let i = 0; i < S; i++) { const j = (i + 1) % S; M.tri(P[0][0], P[1][j], P[1][i], co, [0, 0, 0, 4]); for (let k = 1; k < K; k++) { M.tri(P[k][i], P[k][j], P[k + 1][j], co, [0, 0, 0, 4]); M.tri(P[k][i], P[k + 1][j], P[k + 1][i], co, [0, 0, 0, 4]); } }
}
const arbreMort = (M, x, z, r, h = 7) => { const br = (a, b, e) => { for (let k = 0; k < 3; k++) { const t = k / 3 * TAU, u = (k + 1) / 3 * TAU; M.tri([a[0] + Math.cos(t) * e, a[1], a[2] + Math.sin(t) * e], b, [a[0] + Math.cos(u) * e, a[1], a[2] + Math.sin(u) * e], SUIE, [0, 0, 0, 3]); } }; br([x, 0, z], [x + r() - .5, h, z + r() - .5], .28); for (let k = 0; k < 5; k++) { const a = r() * TAU, y = h * (.35 + .11 * k), l = h * (.42 - .05 * k); br([x, y, z], [x + Math.cos(a) * l, y + l * .7, z + Math.sin(a) * l], .11); } };
const epave = (M, x, z, a, r) => { const co = r() < .5 ? [.05, .042, .038] : [.12, .062, .034]; M.bloc(x, .55, z, 4.3, .8, 1.85, co, 3, a); M.bloc(x - .2 * Math.cos(a), 1.15, z - .2 * Math.sin(a), 2.1, .55, 1.6, co, 3, a); };

// Plan d'un îlot : immeubles mitoyens autour d'une cour. v : violence des dégâts, de 0 à 1.
function planIlot(r, v, genre) {
  const B = [], X = IL / 2, Z = IH / 2, P = 13.5, ajoute = (x0, x1, z0, z1, rueX, e) => {
    const H = e * ET, l = x1 - x0, p = z1 - z0, trous = [], nt = r() < v ? 1 + (r() < v * .8) + (r() < v * .5) : r() < .3 ? 1 : 0;
    for (let k = 0; k < nt; k++) trous.push([x0 + r() * l, z0 + r() * p, 6 + r() * 11 * (.5 + v), H * (.35 + r() * .75 * (.4 + v))]);
    B.push({ x0, x1, z0, z1, H, trous, rueX, ouvert: r() < .28 + v * .45, pignon: r() < .6 ? 2.5 + r() * 2 : 0, toit: r() < .42 - v * .34, c: ENDUITS[r() * 8 | 0].map(q => q * (.82 + r() * .3)), g: Math.floor(r() * 90) });
  };
  if (genre === 'place') { for (let k = 0; k < 2; k++) ajoute(-X + k * 66, -X + k * 66 + 24, Z - 14, Z, true, 3 + r() * 2 | 0); return B; }
  if (genre === 'faubourg') { for (let k = 0; k < 5; k++) { const x = -34 + k * 17 + r() * 4, z = (k % 2 ? 12 : -16) + r() * 8, l = 8 + r() * 5, p = 8 + r() * 4; ajoute(x - l / 2, x + l / 2, z - p / 2, z + p / 2, true, 1.7 + r()); B.at(-1).pignon = 3; } return B; }
  const et = 3 + r() * 3 | 0;
  for (const s of [-1, 1]) { let x = -X; while (x < X - 1) { let l = 14 + r() * 10; if (X - x - l < 12) l = X - x; if (r() > v * .14) ajoute(x, x + l, s < 0 ? -Z : Z - P, s < 0 ? -Z + P : Z, true, et + (r() * 2.4 | 0)); x += l; } }
  for (const s of [-1, 1]) for (const [a, b] of [[-Z + P, 0], [0, Z - P]]) if (r() > v * .2) ajoute(s < 0 ? -X : X - P, s < 0 ? -X + P : X, a, b, false, et + (r() * 2 | 0));
  if (r() < .6) ajoute(-12 - r() * 8, 8 + r() * 10, -6, 7, true, 1.6);
  return B;
}
function batirIlot(plan, r, fin, genre) {
  const M = new Murs(), X = IL / 2, Z = IH / 2;
  if (genre !== 'faubourg') { M.dalle(-X - 2.5, -Z - 2.5, X + 2.5, Z + 2.5, .22, [.235, .205, .175], 5); if (fin) for (const [a, b, c, d, n] of [[-X - 2.5, -Z - 2.5, X + 2.5, -Z - 2.5, [0, 0, -1]], [X + 2.5, -Z - 2.5, X + 2.5, Z + 2.5, [1, 0, 0]], [X + 2.5, Z + 2.5, -X - 2.5, Z + 2.5, [0, 0, 1]], [-X - 2.5, Z + 2.5, -X - 2.5, -Z - 2.5, [-1, 0, 0]]]) M.quad([a, -.5, b], [a, .22, b], [c, .22, d], [c, -.5, d], n, [.3, .27, .24], [0, 0, 0, 3], [0, 0, 0, 3], [0, 0, 0, 3], [0, 0, 0, 3]); }
  for (const b of plan) {
    const { x0, x1, z0, z1 } = b, f = b.rueX ? 0 : 1, c = b.rueX ? 1 : 0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, l = x1 - x0, p = z1 - z0;
    mur(M, b, [x0, z0], [x1, z0], f, fin); mur(M, b, [x1, z1], [x0, z1], f, fin); mur(M, b, [x1, z0], [x1, z1], c, fin); mur(M, b, [x0, z1], [x0, z0], c, fin);
    if (!fin) { M.dalle(x0, z0, x1, z1, Math.max(.6, Math.min(haut(b, cx, cz), haut(b, x0 + 3, cz), haut(b, x1 - 3, cz)) * .72), [.10, .082, .066], 3); }
    else {
      if (l > 11) mur(M, { ...b, ouvert: true, H: b.H * .82, pignon: 0, c: [.3, .25, .2] }, b.rueX ? [x0, cz] : [cx, z0], b.rueX ? [x1, cz] : [cx, z1], 8, false);
      const nx = Math.max(1, Math.round(l / 5)), nz = Math.max(1, Math.round(p / 5)); // planchers à moitié tombés
      for (let y = ET; y < b.H - 1; y += ET) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + (i + .5) * l / nx, d = z0 + (j + .5) * p / nz; if (haut(b, a, d) > y + .6 && h2(a + y, d - y) > (b.ouvert ? .5 : .1)) M.dalle(x0 + i * l / nx, z0 + j * p / nz, x0 + (i + 1) * l / nx, z0 + (j + 1) * p / nz, y, [.24, .205, .165], 3); }
      if (r() < .5) { const hc = haut(b, x0 + .9, cz), pi = b.rueX || b.toit ? (b.pignon ?? 0) * .8 : 0; M.bloc(x0 + .9, hc + (pi + 2.4) / 2, cz, .9, pi + 4.2, 1.8, [.30, .16, .11], 3); } // cheminée, toujours assise sur le mur
    }
    if (b.toit) { // versants de toiture troués
      const n = fin ? 4 : 2, yh = b.H + (b.pignon || 3), co = b.g % 3 ? [.27, .105, .065] : [.12, .125, .14];
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        if (h2(b.g + i, s) < .3) continue; const m = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([a, d]) => [(i + a) * 3, d * 3, b.g, 6]);
        const F = b.rueX ? [[x0 + i * l / n, b.H, s < 0 ? z0 : z1], [x0 + i * l / n, yh, cz], [x0 + (i + 1) * l / n, yh, cz], [x0 + (i + 1) * l / n, b.H, s < 0 ? z0 : z1]] : [[s < 0 ? x0 : x1, b.H, z0 + i * p / n], [cx, yh, z0 + i * p / n], [cx, yh, z0 + (i + 1) * p / n], [s < 0 ? x0 : x1, b.H, z0 + (i + 1) * p / n]];
        if (haut(b, (F[0][0] + F[2][0]) / 2, (F[0][2] + F[2][2]) / 2) < b.H - .5) continue; const q = b.rueX ? [0, .85, s * .5] : [s * .5, .85, 0]; M.quad(...F, q, co, ...m);
      }
    }
    for (const [a, d, R, q] of b.trous) gravats(M, borne(a, x0 - 3, x1 + 3), borne(d, z0 - 3, z1 + 3), R * .8, 1.2 + q * .2, r, fin);
  }
  if (genre === 'place') { gravats(M, -10, -8, 15, 2.2, r, fin); if (fin) for (let k = 0; k < 9; k++) arbreMort(M, -38 + r() * 76, -28 + r() * 40, r, 6 + r() * 4); }
  if (fin) {
    for (let k = 0; k < 4; k++) { const s = r() < .5 ? -1 : 1; if (r() < .6) epave(M, (r() - .5) * IL, s * (Z + 5 + r() * 2.5), (r() - .5) * .7, r); else epave(M, s * (X + 5 + r() * 2.5), (r() - .5) * IH, 1.57 + (r() - .5) * .7, r); }
    for (let k = 0; k < 3; k++) arbreMort(M, (r() - .5) * 50, (r() - .5) * 24, r, 5 + r() * 4);
    for (let k = 0; k < 5; k++) { const s = r() < .5 ? -1 : 1; gravats(M, (r() - .5) * IL, s * (Z + 1 + r() * 4), 2.5 + r() * 4, .8 + r() * 1.5, r); }
  }
  return M;
}

/* ---------- Baies : façades peintes, une couche par état de fenêtre ---------- */

function peindreBaies() {
  const S = 128, NB = 16, D = new Uint8Array(S * S * 4 * NB), r = hasard(9), G = f => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = f; x.fillRect(0, 0, S, S); return x; };
  const briques = document.createElement('canvas'); briques.width = briques.height = S; { const x = briques.getContext('2d'); x.fillStyle = '#6f6f6f'; x.fillRect(0, 0, S, S); for (let j = 0; j < 32; j++) for (let i = -1; i < 14; i++) { const v = 120 + r() * 70 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i * 10 + (j % 2) * 5, j * 4, 9, 3.2); } }
  for (let k = 0; k < NB; k++) {
    const t = G('#c0c0c0'), f = G('#000'), b = G('#000'), w = G('#fff');
    for (let i = 0; i < 700; i++) { const v = r() < .5 ? 90 : 230; t.fillStyle = `rgba(${v},${v},${v},.09)`; t.fillRect(r() * S, r() * S, 1 + r() * 7, 1 + r() * 7); }
    const forme = (x, cx, cy, R, e = 11) => { x.beginPath(); for (let i = 0; i < e; i++) { const a = i / e * TAU, q = R * (.65 + r() * .7); x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); };
    const nu = (cx, cy, R) => { const p = new Path2D(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, q = R * (.55 + r() * .8); p.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } p.closePath(); t.save(); t.clip(p); t.drawImage(briques, 0, 0); t.restore(); b.fillStyle = '#fff'; b.fill(p); t.strokeStyle = 'rgba(40,40,40,.5)'; t.lineWidth = 1.5; t.stroke(p); };
    const eclats = n => { for (let i = 0; i < n; i++) { const a = r() * S, c = r() * S, q = 1 + r() * 3.4; t.fillStyle = 'rgba(40,40,40,.8)'; t.beginPath(); t.arc(a, c, q, 0, TAU); t.fill(); t.fillStyle = 'rgba(235,235,235,.4)'; t.beginPath(); t.arc(a, c + q * .6, q * .9, 0, Math.PI); t.fill(); } };
    const suie = (x, y, l, h) => { const g = t.createLinearGradient(0, y, 0, y - h); g.addColorStop(0, 'rgba(12,12,12,.9)'); g.addColorStop(1, 'rgba(12,12,12,0)'); t.fillStyle = g; t.beginPath(); t.moveTo(x, y); t.lineTo(x - 7, y - h); t.lineTo(x + l + 7, y - h); t.lineTo(x + l, y); t.fill(); };
    const fenetre = (x, y, l, h, arc) => {
      const tr = c => { c.beginPath(); if (arc) { c.moveTo(x, y + h); c.lineTo(x, y + l * .8); c.quadraticCurveTo(x, y + l * .2, x + l / 2, y); c.quadraticCurveTo(x + l, y + l * .2, x + l, y + l * .8); c.lineTo(x + l, y + h); } else c.rect(x, y, l, h); c.closePath(); };
      t.strokeStyle = '#e6e6e6'; t.lineWidth = 9; tr(t); t.stroke(); t.fillStyle = '#5d5d5d'; t.fillRect(x - 6, y + h + 4, l + 12, 3); t.fillStyle = '#f2f2f2'; t.fillRect(x - 7, y + h, l + 14, 5); f.fillStyle = '#fff'; tr(f); f.fill();
      if (r() < .6) { f.fillStyle = '#5a5a5a'; for (let i = 0; i < 3; i++) { const a = r() < .5 ? x : x + l, c = y + r() * h; f.beginPath(); f.moveTo(a, c); f.lineTo(a + (a === x ? 1 : -1) * l * (.2 + r() * .35), c + (r() - .5) * 20); f.lineTo(a, c + 9 + r() * 24); f.fill(); } f.fillStyle = '#000'; if (r() < .6) f.fillRect(x + l / 2 - 1.5, y, 3, h); if (r() < .5) f.fillRect(x, y + h * .38, l, 3); }
    };
    if (k < 10) { fenetre(40, 26, 48, 74); if (k > 2) suie(40, 26, 48, 24 + r() * 14); if (k > 3) nu(r() < .5 ? 14 : 112, 20 + r() * 88, 16 + r() * 16); if (k > 5) nu(r() * S, 112, 18 + r() * 14); if (k === 8 || k === 9) { for (const x of [f, w]) { x.fillStyle = x === w ? '#000' : '#000'; } w.fillStyle = '#000'; const p = [44 + r() * 40, 50 + r() * 30]; nu(p[0], p[1], 52); w.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = 34 * (.7 + r() * .6); w.lineTo(p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q); } w.fill(); } eclats(5 + k * 2); }
    else if (k < 12) { if (k === 10) { nu(60, 64, 40); nu(24, 100, 15); } eclats(k === 11 ? 12 : 8); }
    else if (k === 12) { fenetre(16, 34, 96, 94); suie(16, 34, 96, 26); eclats(16); }
    else if (k === 13) { fenetre(44, 40, 40, 88); nu(112, 80, 18); eclats(14); }
    else if (k === 14) { t.fillStyle = '#8c8c8c'; t.fillRect(0, 0, S, S); t.fillStyle = '#d8d8d8'; t.fillRect(0, 96, S, 20); t.fillStyle = '#606060'; t.fillRect(0, 116, S, 4); f.fillStyle = '#fff'; f.fillRect(5, 8, 54, 84); f.fillRect(67, 8, 54, 84); f.fillStyle = '#4a4a4a'; for (let i = 0; i < 5; i++) { const a = 6 + r() * 100; f.beginPath(); f.moveTo(a, 92); f.lineTo(a + 8, 50 + r() * 30); f.lineTo(a + 20, 92); f.fill(); } eclats(10); }
    else { fenetre(38, 14, 52, 92, true); f.fillStyle = '#000'; f.fillRect(62, 14, 3, 92); f.fillRect(38, 58, 52, 2); suie(38, 20, 52, 14); eclats(12); t.fillStyle = 'rgba(70,70,70,.35)'; for (let j = 0; j < 14; j++) t.fillRect(0, j * 9, S, 1); }
    if (k < 10) { t.fillStyle = 'rgba(245,245,245,.65)'; t.fillRect(0, 121, S, 4); t.fillStyle = 'rgba(30,30,30,.55)'; t.fillRect(0, 125, S, 3); }
    const I = [t, f, b, w].map(x => x.getImageData(0, 0, S, S).data); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = (y * S + x) * 4, d = (k * S * S + (S - 1 - y) * S + x) * 4; for (let q = 0; q < 4; q++) D[d + q] = I[q][s]; }
  }
  const a = new THREE.DataArrayTexture(D, S, S, NB); a.format = THREE.RGBAFormat; a.wrapS = a.wrapT = THREE.RepeatWrapping; a.magFilter = THREE.LinearFilter; a.minFilter = THREE.LinearMipmapLinearFilter; a.generateMipmaps = true; a.anisotropy = 8; a.needsUpdate = true; return a;
}

function matMurs(uVil) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true, alphaToCoverage: true }); m.customProgramCacheKey = () => 'murs'; const baies = peindreBaies();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uVil, uT: TEMPS, uBruit: { value: BRUIT.tex }, uBaies: { value: baies }, uTrous: TROUS });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mur, ia, ib; varying vec4 vMur, vIb; varying vec3 vMo;')
      .replace('#include <beginnormal_vertex>', 'float ca = cos(ia.w), sa = sin(ia.w); mat3 ro = mat3(ca, 0., sa, 0., 1., 0., -sa, 0., ca); vec3 objectNormal = ro * normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = ro * (position * vec3(1., ib.w, 1.)) + ia.xyz; vMur = mur; vIb = ib; vMo = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMur, vIb; varying vec3 vMo; uniform sampler2D uBruit; uniform mediump sampler2DArray uBaies; ${GLSL_VILLE}${GLSL_TROUS}${GLSL_PAVES} vec3 rel3 = vec3(0.);
      float hach(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `
      vec3 col = vColor * (.80 + .4 * vIb.x), emi = vec3(0.); float type = floor(vMur.w + .01), ouvert = step(.2, fract(vMur.w + .01)), alpha = 1.;
      float pix = max(length(dFdx(vMur.xy)), length(dFdy(vMur.xy))), loin = smoothstep(.2, .6, pix); vec4 vi = lireVille(vMo);
      vec2 ce = floor(vMur.xy); float ha = hach(ce + floor(vMur.z + .5) * 7.31 + floor(vIb.y * 97. + .5)); // graine arrondie : stable d'un pixel à l'autre
      vec4 b1 = texture2D(uBruit, vMo.xz / 43. + vMo.y * .019), b2 = texture2D(uBruit, vec2(vMo.x + vMo.z, vMo.y) / 13.);
      if (type < 2.5 || type > 6.5) {
        float co = type < .5 ? (ce.y < .5 ? 12. + step(.45, ha) : ha < .64 ? floor(ha * 6.2) : 4. + floor(fract(ha * 7.7) * 6.)) : type < 1.5 ? 10. + step(.26, ha) : type < 2.5 ? 14. : type < 7.5 ? 15. : (ha < .3 ? 13. : 10.);
        vec4 t = texture(uBaies, vec3(vMur.xy, co));
        if (gl_FrontFacing && type < 7.5) col = mix(col, mix(vec3(.31, .125, .075), vec3(.23, .135, .095), b2.g), t.b) * t.r * 1.33;
        else { float pl = fract(vMur.y); col = mix(vec3(.27, .225, .175), vec3(.19, .19, .165), step(.6, fract(ha * 3.3))) * (.5 + .8 * b2.b) * (1. - .55 * smoothstep(.07, .0, min(pl, 1. - pl))); }
        float f = t.g; alpha = mix(t.a, 1., loin * .8); if (ouvert > .5) alpha = min(alpha, 1. - f * (1. - loin * .75));
        col = mix(col, vec3(.013, .012, .014), f * mix(1., loin, ouvert));
        if (vIb.z > .5 && type < 2.5 && fract(ha * 5.1) > .58) emi += vec3(5.2, 1.5, .26) * f * (.55 + .45 * sin(uT * (6. + ha * 7.) + ha * 40.)) * (1. - ouvert * .7);
      } else if (type < 3.5) col *= .6 + .75 * b2.b;
      else if (type < 4.5) { vec4 g = texture2D(uBruit, vMo.xz / 8. + vMo.y * .11), g2 = texture2D(uBruit, vMo.zx / 2.6 + vMo.y * .3); col = mix(col, vec3(.27, .125, .08), smoothstep(.55, .75, g.r) * .6) * (.32 + 1.3 * g.b * (.45 + g2.b)); }
      else if (type < 5.5) { if (troue(vMo.xz)) discard; vec4 g = texture2D(uBruit, vMo.xz / 9.), fi = texture2D(uBruit, vMo.xz / 1.9); float terre = smoothstep(.4, .62, b1.r * .6 + b1.g * .5 + (fi.g - .5) * .16 * step(length(vRel), 200.)); vec3 pa = paves(vMo.xz, length(vRel)); col = mix(col * (.6 + .7 * g.b) * pa.z, vec3(.125, .10, .076) * (.72 + .56 * fi.b), terre); rel3 = vec3(-pa.x, 0., -pa.y) * (1. - terre); }
      else { alpha = step(.40, b1.b * .55 + b2.g * .55); col *= (.62 + .5 * step(.45, fract(vMur.y * 5.))) * (.7 + .6 * b2.b); }
      col *= mix(1., .30, smoothstep(.52, .80, b1.g * .65 + b2.r * .35 + vIb.z * .2)); if (alpha < .08) discard;
      diffuseColor = vec4(col, alpha);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * rel3);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= auSoleil(vi, vMo.y); reflectedLight.indirectDiffuse *= creux(vi, vMo.y) * (gl_FrontFacing ? 1. : .55); totalEmissiveRadiance += emi + diffuseColor.rgb * lueurFeu(vi, vMo);');
  };
  return m;
}
// Objets modelés à la boîte à outils : ponts, cuves, cheminées
function matObjets(uVil) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.customProgramCacheKey = () => 'objets';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uVil, uT: TEMPS, uBruit: { value: BRUIT.tex } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMo = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMo; uniform sampler2D uBruit; ${GLSL_VILLE}`)
      .replace('#include <color_fragment>', 'vec4 vi = lireVille(vMo), b1 = texture2D(uBruit, vec2(vMo.x + vMo.z, vMo.y) / 21.), b2 = texture2D(uBruit, vec2(vMo.x - vMo.z, vMo.y * .3) / 9.); diffuseColor.rgb *= vColor * (.55 + .8 * b2.b) * mix(1., .28, smoothstep(.5, .74, b1.r));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= auSoleil(vi, vMo.y); reflectedLight.indirectDiffuse *= creux(vi, vMo.y); totalEmissiveRadiance += diffuseColor.rgb * lueurFeu(vi, vMo);');
  };
  return m;
}

/* ---------- Monuments ---------- */

// Tour de bureaux éventrée. B : [x, y, z, rayon] sphères arrachées, en repère local.
function tourRuine(M, l, p, n, B, seed, r) {
  const F = 3.7, vide = (x, y, z) => B.some(([a, b, c, q]) => Math.hypot(x - a, y - b, z - c) < q * (.86 + .28 * h2(x + seed, y + z))), X = l / 2, Z = p / 2, co = BETON.map(q => q * (.8 + r() * .45));
  for (const [A, D, nor] of [[[-X, -Z], [X, -Z], [0, 0, -1]], [[X, Z], [-X, Z], [0, 0, 1]], [[X, -Z], [X, Z], [1, 0, 0]], [[-X, Z], [-X, -Z], [-1, 0, 0]]]) {
    const nb = Math.round(Math.hypot(D[0] - A[0], D[1] - A[1]) / 3.6), q = s => [A[0] + (D[0] - A[0]) * s, A[1] + (D[1] - A[1]) * s];
    for (let y = 0; y < n; y++) for (let i = 0; i < nb; i++) { const [mx, mz] = q((i + .5) / nb); if (vide(mx, (y + .5) * F, mz)) continue; const a = q(i / nb), b = q((i + 1) / nb), w = 2 + (h2(i + seed, y) < .3 ? .25 : 0); M.quad([a[0], y * F, a[1]], [a[0], (y + 1) * F, a[1]], [b[0], (y + 1) * F, b[1]], [b[0], y * F, b[1]], nor, co, [i, y, seed, w], [i, y + 1, seed, w], [i + 1, y + 1, seed, w], [i + 1, y, seed, w]); }
  }
  const c = 4; for (let y = 1; y <= n; y++) for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) { const x = -X + (i + .5) * l / c, z = -Z + (j + .5) * p / c; if (!vide(x, y * F, z)) { M.dalle(-X + i * l / c, -Z + j * p / c, -X + (i + 1) * l / c, -Z + (j + 1) * p / c, y * F, [.27, .24, .21], 3); } }
  for (let y = 0; y < n; y += 3) if (!vide(0, (y + 1) * F, 0)) M.bloc(0, (y + 1.5) * F, 0, 7, 3 * F, 7, [.21, .19, .17], 3);
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) for (let y = 0; y < n; y += 2) { const x = i * (X - .5), z = j * (Z - .5); if (!B.some(([a, b, d, q]) => Math.hypot(x - a, (y + 1) * F - b, z - d) < q * .62)) M.bloc(x, (y + 1) * F, z, .8, 2 * F, .8, BETON, 3); }
}
function cathedrale(M, r) {
  const co = [.40, .345, .27], mu = (A, D, H, trous, nb, type = 7, ht = 24) => { // grandes verrières : une baie par travée
    const L = Math.hypot(D[0] - A[0], D[1] - A[1]), n = [(D[1] - A[1]) / L, 0, -(D[0] - A[0]) / L], k = nb * 5, b = { H, trous }; let q = null;
    for (let i = 0; i <= k; i++) { const s = i / k, x = A[0] + (D[0] - A[0]) * s, z = A[1] + (D[1] - A[1]) * s; let h = haut(b, x, z); if (h < H - .4) h = Math.max(1, h + (h2(x, z) - .5) * 5); const e = [[x, -.6, z], [x, h, z], [s * nb, -.02, 3, type + .25], [s * nb, h / ht, 3, type + .25]]; if (q) M.quad(q[0], q[1], e[1], e[0], n, co, q[2], q[3], e[3], e[2]); q = e; }
  };
  const N = [[-8, -9, 17, 24], [30, 9, 15, 20]];
  mu([-34, -9], [44, -9], 27, N, 9); mu([44, 9], [-34, 9], 27, N, 9); mu([-34, -17], [44, -17], 12, [[10, -17, 14, 9]], 9, 7, 12); mu([44, 17], [-34, 17], 12, [[-16, 17, 16, 10]], 9, 7, 12);
  for (const s of [-1, 1]) { mu([14, s * 27], [14, s * 9], 26, [[14, s * 27, 10, 15]], 2); mu([28, s * 9], [28, s * 27], 26, [], 2); mu(s < 0 ? [14, -27] : [28, 27], s < 0 ? [28, -27] : [14, 27], 30, [[21, s * 27, 8, 12]], 1); }
  for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + k / 7 * Math.PI, b = -Math.PI / 2 + (k + 1) / 7 * Math.PI; mu([44 + Math.cos(a) * 9, Math.sin(a) * 9], [44 + Math.cos(b) * 9, Math.sin(b) * 9], 25, [[50, 6, 8, 16]], 1); }
  for (const [z, H, t] of [[-13, 64, [[-38, -18, 7, 14]]], [13, 47, [[-46, 16, 13, 30]]]]) { const q = 6.5; mu([-47, z - q], [-34, z - q], H, t, 2, 7, 21); mu([-34, z + q], [-47, z + q], H, t, 2, 7, 21); mu([-34, z - q], [-34, z + q], H, t, 2, 7, 21); mu([-47, z + q], [-47, z - q], H, t, 2, 7, 21); for (let y = 21; y < H - 8; y += 21) M.dalle(-47, z - q, -34, z + q, y, co, 3); }
  mu([-46, 6.5], [-46, -6.5], 33, [[-46, 0, 5, 9]], 1, 7, 33); for (let k = 0; k < 9; k++) for (const s of [-1, 1]) M.bloc(-30 + k * 8.6, 8, s * 19.5, 1.4, 16, 5, co, 3);
  gravats(M, -8, -4, 15, 5, r); gravats(M, 30, 5, 12, 4, r); gravats(M, -50, 19, 13, 4.5, r); gravats(M, 8, 2, 9, 2.5, r); M.dalle(-48, -28, 56, 28, .26, [.25, .22, .19], 5);
}

/* ---------- Fumées et feux ---------- */

function creerFumees(L) {
  const r = hasard(71), NP = 30, P = []; L.forEach(f => { for (let k = 0; k < NP; k++) P.push({ f, u: (k + r()) / NP, a: r() * TAU, s: r(), e: .75 + r() * .5 }); });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new THREE.InstancedBufferAttribute(new Float32Array(P.length * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(P.length * 3), 3); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ia', A); g.setAttribute('ib', B); g.instanceCount = P.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uB: { value: BRUIT.tex }, uAir: uAIR, uT: TEMPS },
    vertexShader: 'attribute vec4 ia; attribute vec3 ib; varying vec2 v; varying vec3 vR, vI; varying float vD; void main(){ v = position.xy; vI = ib; vec4 p = viewMatrix * vec4(ia.xyz, 1.); vD = -p.z; p.xy += ia.w * position.xy; vR = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 v; varying vec3 vR, vI; varying float vD; uniform sampler2D uB; uniform float uT; ${GLSL_AIR}
      void main(){ float d = length(v); if (d > 1.) discard; float a0 = vI.y * 6.28 + uT * (.03 + .05 * vI.y), c = cos(a0), s = sin(a0); vec2 q = mat2(c, s, -s, c) * v; vec4 b = texture2D(uB, q * .22 + vI.y * 7.), e = texture2D(uB, q * .6 + vI.y * 3.);
        float bo = (b.r - .5) * 1.2 + (e.g - .5) * .6, a = smoothstep(.98, .22, d - bo * .7) * smoothstep(1., .8, d) * vI.z; vec3 n = normalize(vec3(v + (b.gb - .5) * 1.1, sqrt(max(0., 1. - d * d)) + .1)) * mat3(viewMatrix);
        float l = clamp(dot(n, SOL) * .6 + .42, 0., 1.), u = vI.x; vec3 al = mix(vec3(.040, .035, .034), vec3(.17, .145, .14), smoothstep(0., .7, u));
        vec3 co = al * (uAir[4] * 1.9 + uAir[9] * 1.7 + uAir[10] * 2.7 * pow(l, 2.4)); vec3 di = normalize(vR); co += uAir[6] * pow(max(dot(di, SOL), 0.), 14.) * (1. - a) * .5; co += vec3(5.5, 1.35, .18) * exp(-u * 30.) * (.35 + b.b);
        gl_FragColor = vec4(brumer(co, vR), a * smoothstep(20., 190., vD)); }` })); m.frustumCulled = false; m.renderOrder = 3;
  m.maj = (cam, t) => {
    const c = cam.position; for (const p of P) { const { f } = p, u = (p.u + t * 11 / f.h) % 1, w = f.l * (.5 + 2.4 * u), x = f.x + f.h * .95 * u ** 1.7 + Math.cos(p.a) * w * .5 + 40 * u * Math.sin(u * 9 + f.x), z = f.z - f.h * .30 * u ** 1.6 + Math.sin(p.a) * w * .5, y = f.y + f.h * u ** .88; p.x = x; p.y = y; p.z = z; p.t = f.l * (.75 + 5.6 * u ** .9) * p.e; p.v = u; p.o = Math.min(1, u * 22) * Math.min(1, (1 - u) * 2.6) * (.93 - .28 * u); p.d = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2; }
    P.sort((a, b) => b.d - a.d); P.forEach((p, i) => { A.setXYZW(i, p.x, p.y, p.z, p.t); B.setXYZ(i, p.v, p.s, p.o); }); A.needsUpdate = B.needsUpdate = true;
  };
  return m;
}
export function creerFeux(L, force = 1) { // flammes et halos
  const g = new THREE.InstancedBufferGeometry(), n = L.length * 2, a = new Float32Array(n * 4), b = new Float32Array(n * 2); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  L.forEach((f, i) => { a.set([f.x, f.y, f.z, f.t], i * 4); b.set([(i * .37) % 1, 0], i * 2); const k = i + L.length; a.set([f.x, f.y - f.t * .9, f.z, f.t * 3.2], k * 4); b.set([(i * .37) % 1, 1], k * 2); });
  g.setAttribute('ia', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('ib', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uB: { value: BRUIT.tex }, uT: TEMPS, uF: { value: force } },
    vertexShader: 'attribute vec4 ia; attribute vec2 ib; varying vec2 v, vI; varying float vD; void main(){ v = position.xy; vI = ib; vec3 d = cameraPosition - ia.xyz; vD = length(d); vec3 r = normalize(vec3(d.z, 0., -d.x)); vec3 p = ia.xyz + r * position.x * ia.w * .62 + vec3(0., position.y * ia.w * 1.35, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
    fragmentShader: `varying vec2 v, vI; varying float vD; uniform sampler2D uB; uniform float uT, uF; void main(){ float t = uT + vI.x * 50.; vec3 c;
      if (vI.y > .5) { float d = length(vec2(v.x, (v.y - .45) * 2.)); c = vec3(1.5, .42, .07) * pow(max(0., 1. - d), 2.2) * (.42 + .10 * sin(t * 11.) * sin(t * 6.3)); }
      else { float n = texture2D(uB, vec2(v.x * .2 + vI.x * 3., v.y * .3 - t * .38)).r * .6 + texture2D(uB, vec2(v.x * .55 + vI.x, v.y * .8 - t * .8)).g * .5; float s = 1. - abs(v.x) * (1. + v.y * 1.6) - v.y * .95 + (n - .55) * 1.7; float f = smoothstep(.0, .75, s) * smoothstep(0., .16, v.y); c = mix(vec3(3.6, .62, .05), vec3(9., 4.6, 1.3), f) * f; }
      gl_FragColor = vec4(c * uF * exp(-vD * 4e-5), 1.); }` })); m.frustumCulled = false; m.renderOrder = 4;
  return m;
}

/* ---------- Assemblage ---------- */

export async function creerVille(sol, S, progres = async () => {}) {
  const { C, E } = sol, r = hasard(2026), groupe = new THREE.Group(), bati = new Float32Array(T * T), lueur = new Float32Array(T * T), feux = [], uVil = sol.uVil = { value: null };
  const tampon = (x, z, R, f, D = bati) => { const i0 = Math.max(0, (x - R - X0) / PV | 0), i1 = Math.min(T - 1, (x + R - X0) / PV | 0), j0 = Math.max(0, (z - R - Z0) / PV | 0), j1 = Math.min(T - 1, (z + R - Z0) / PV | 0); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = f(X0 + (i + .5) * PV - x, Z0 + (j + .5) * PV - z), o = j * T + i; if (h > D[o]) D[o] = h; } };
  const foyer = (x, y, z, t, fort = 1) => { feux.push({ x, y, z, t }); const R = 22 + t * 4.2; tampon(x, z, R, (a, b) => fort * Math.max(0, 1 - Math.hypot(a, b) / R) ** 1.5, lueur); };

  // Lieux marquants
  const TOURS = { x: -1520, z: 840 }, CATH = { x: -1040, z: -420, a: .12 }, RAF = { x: -330, z: 1500 };
  const libre = (x, z) => Math.hypot((x - TOURS.x) / 1.25, z - TOURS.z) > 262 && Math.hypot(x - CATH.x, z - CATH.z) > 128 && Math.hypot((x - RAF.x) / 1.2, z - RAF.z) > 205;

  // Variantes d'îlots, chacune en deux niveaux de détail
  const V = [[.2], [.3], [.42], [.5], [.6], [.68], [.78], [.88], [1], [.9, 'place'], [.55, 'faubourg'], [.85, 'faubourg']].map(([v, genre], k) => {
    const plan = planIlot(hasard(500 + k * 17), v, genre), g = [true, false].map(fin => batirIlot(plan, hasard(900 + k), fin, genre).geo()), H = [];
    for (let j = 0; j < 19; j++) for (let i = 0; i < 25; i++) { const x = -48 + i * 4, z = -36 + j * 4; let h = 0; for (const b of plan) if (x >= b.x0 - 1 && x <= b.x1 + 1 && z >= b.z0 - 1 && z <= b.z1 + 1) h = Math.max(h, haut(b, x, z) + (b.toit ? 1.5 : 0)); H.push(h); }
    return { g, H, v };
  });
  await progres(.25);

  // Quartiers : chaque trame a son orientation, les avenues naissent aux frontières
  const Q = [[-2650, -1150, .34], [-1000, -1250, -.10], [650, -1150, .40], [-2750, 1050, .05], [-1250, 1250, -.18], [450, 850, .27], [1350, 120, -.32], [-3500, 260, 0], [-900, 2150, .02], [-2350, 2050, .2]], ilots = [];
  for (const [qx, qz, a] of Q) { const c = Math.cos(a), s = Math.sin(a); for (let j = -22; j <= 22; j++) for (let i = -18; i <= 18; i++) {
    const u = i * (IL + RUE), v = j * (IH + RUE), x = qx + u * c - v * s, z = qz + u * s + v * c, ur = urbain(C, x, z); if (ur < .03) continue;
    const D = Q.map(q => Math.hypot(x - q[0], z - q[1])).sort((m, n) => m - n), moi = Math.hypot(x - qx, z - qz); if (moi > D[0] + .1 || D[1] - D[0] < 62) continue;
    if (rive(E, x, z) < 74 || !libre(x, z) || x < -4020 || r() < .035) continue;
    const viol = borne(.62 - Math.hypot(x + 1150, z - 250) / 5200 + (BRUIT.lire(x / 2100, z / 2100, 0) - .5) * 1.7, 0, 1); let k = Math.min(8, Math.max(0, Math.round(viol * 7 + (r() - .5) * 3.4))); if (r() < .055) k = 9; if (ur < .6) { if (r() > .3 + ur) continue; k = r() < .35 ? 10 : r() < .6 ? 11 : 8; }
    const brule = r() < .05 + viol * .09, t = a + (r() < .5 ? Math.PI : 0), y = sol.hauteur(x, z); ilots.push({ x, y, z, a: t, k, d: [r(), r(), brule ? 1 : 0, .9 + r() * .24] });
    const ct = Math.cos(t), st = Math.sin(t), H = V[k].H; tampon(x, z, 60, (m, n) => { const p = m * ct + n * st, q = -m * st + n * ct, f = Math.round((p + 48) / 4), g = Math.round((q + 36) / 4); return f < 0 || g < 0 || f > 24 || g > 18 ? 0 : H[g * 25 + f]; });
    if (brule) { const n = 1 + (r() < .4); for (let q = 0; q < n; q++) foyer(x + (r() - .5) * 60, y + 1 + r() * 7, z + (r() - .5) * 44, 6 + r() * 8, .85); }
  } }
  await progres(.5);

  // Monuments, en coordonnées du monde
  const M = new Murs(), rm = hasard(33), pose = (x, y, z, a, pen = 0) => { const c = Math.cos(a), s = Math.sin(a), cp = Math.cos(pen), sp = Math.sin(pen), rot = ([p, q, w]) => { const m = p * cp - q * sp, n = p * sp + q * cp; return [m * c - w * s, n, m * s + w * c]; }; M.f = (p, n) => { const q = rot(p); return [[q[0] + x, q[1] + y, q[2] + z], rot(n)]; }; };
  for (const [dx, dz, n, l, p, a, pen] of [[0, 0, 37, 30, 30, .1], [88, -58, 27, 28, 32, -.05], [-92, 34, 31, 32, 26, .22], [26, 108, 22, 30, 24, 0], [158, 74, 33, 28, 28, .3], [-176, -66, 20, 26, 34, -.2], [-28, -128, 17, 34, 24, .15], [232, -34, 24, 26, 26, .4, .10], [96, 178, 16, 32, 28, -.1], [-196, 110, 28, 28, 30, .05], [-100, 176, 19, 30, 26, .3], [268, 118, 15, 28, 34, 0]]) {
    const H = n * 3.7, B = []; for (let k = 0; k < 3; k++) B.push([(rm() - .5) * l * 1.5, H * (.45 + rm() * .6), (rm() - .5) * p * 1.5, 11 + rm() * 13]); B.push([(rm() < .5 ? -1 : 1) * l * .55, H + 1, (rm() - .5) * p, 17 + rm() * 10]);
    const x = TOURS.x + dx, z = TOURS.z + dz; pose(x, SOL, z, a, pen ?? 0); tourRuine(M, l, p, n, B, rm() * 50 | 0, rm); M.f = null; pose(x, SOL, z, a); gravats(M, l * .7, 0, 15, 5, rm); gravats(M, -4, p * .7, 13, 4, rm); M.dalle(-l / 2 - 14, -p / 2 - 14, l / 2 + 14, p / 2 + 14, .24, [.21, .19, .17], 5);
    const ca = Math.cos(a), sa = Math.sin(a); tampon(x, z, 26, (m, q) => Math.abs(m * ca + q * sa) < l / 2 && Math.abs(-m * sa + q * ca) < p / 2 ? H * .9 : 0);
    if (rm() < .5) foyer(x + (rm() - .5) * l, SOL + H * (.3 + rm() * .5), z + (rm() - .5) * p, 9, .5);
  }
  pose(CATH.x, SOL, CATH.z, CATH.a); cathedrale(M, rm); tampon(CATH.x, CATH.z, 62, (m, q) => { const u = m * Math.cos(CATH.a) + q * Math.sin(CATH.a), v = -m * Math.sin(CATH.a) + q * Math.cos(CATH.a); return u < -33 && u > -48 && Math.abs(v) < 20 ? (v < 0 ? 60 : 36) : u > -36 && u < 54 && Math.abs(Math.abs(v) - 9) < 3 ? 22 : u > 13 && u < 29 && Math.abs(v) < 28 ? 20 : 0; }); M.f = null;
  // quais du fleuve
  const quai = (cote, y0) => { let q = null, lg = 0; for (let k = 0; k < E.length - 1; k++) { const [x, z, w] = E[k], [x2, z2] = E[k + 1], L = Math.hypot(x2 - x, z2 - z), nx = -(z2 - z) / L * cote, nz = (x2 - x) / L * cote; for (let i = 0; i < 6; i++) { const s = i / 6, w2 = w + (E[k + 1][2] - w) * s, X = x + (x2 - x) * s, Z = z + (z2 - z) * s, a = [X + nx * (w2 + 1), Z + nz * (w2 + 1)], b = [X + nx * (w2 + 44), Z + nz * (w2 + 44)], ok = urbain(C, a[0], a[1]) > .12 && x > -4150; lg += L / 6;
    if (q && ok && q.ok) { const u0 = q.lg / 5, u1 = lg / 5, n = [-nx, 0, -nz]; M.quad([q.a[0], -4, q.a[1]], [q.a[0], y0, q.a[1]], [a[0], y0, a[1]], [a[0], -4, a[1]], n, [.27, .24, .21], [u0, 0, 2, 1], [u0, 2.4, 2, 1], [u1, 2.4, 2, 1], [u1, 0, 2, 1]); M.quad([q.a[0], y0, q.a[1]], [q.b[0], y0, q.b[1]], [b[0], y0, b[1]], [a[0], y0, a[1]], [0, 1, 0], [.42, .37, .31], [0, 0, 0, 5], [0, 0, 0, 5], [0, 0, 0, 5], [0, 0, 0, 5]); } q = { a, b, ok, lg }; } } };
  quai(1, SOL + .15); quai(-1, SOL + .15);
  await progres(.65);

  // Ponts coupés, raffinerie, cheminées
  const O = [], ponts = [], pierre = { c: '#8d7d69' }, acier = { c: '#4a4039' }, rouille = { c: '#6b3f28' };
  for (const [px, type] of [[-2350, 'pierre'], [-640, 'fer'], [980, 'pierre']]) {
    let k = 0; for (let i = 1; i < E.length; i++) if (Math.abs(E[i][0] - px) < Math.abs(E[k][0] - px)) k = i; const [x, z, w] = E[k], n = E[Math.max(0, k - 1)], d = Math.atan2(E[k + 1]?.[1] - n[1], E[k + 1]?.[0] - n[0]) + Math.PI / 2, c = Math.cos(d), s = Math.sin(d), D = w + 34, at = (u, v) => [x + u * c - v * s, z + u * s + v * c], PT = 11.5, nT = 8, tombe = type === 'fer' ? [3, 4] : [px < 0 ? 4 : 3]; ponts.push({ trous: tombe, nT, bout: i => at(-D + i * 2 * D / nT, 0) });
    const bl = (u, y, v, l, h, p, o, rz = 0) => { const [X, Z] = at(u, v), m = boite(0, 0, 0, l, h, p, o), a = Math.cos(rz), b = Math.sin(rz), P = [], N = []; for (let i = 0; i < m.p.length; i += 3) for (const [A, src] of [[P, m.p], [N, m.n]]) { const e = src[i] * a - src[i + 1] * b, f = src[i] * b + src[i + 1] * a, g = src[i + 2]; A.push(e * c - g * s + (A === P ? X : 0), f + (A === P ? y : 0), e * s + g * c + (A === P ? Z : 0)); } O.push({ ...m, p: P, n: N }); };
    for (let i = 0; i < nT; i++) { const l = 2 * D / nT, u = -D + (i + .5) * l, chute = tombe.includes(i); if (chute) { bl(u - l * .16, i % 2 ? 2.4 : 1.2, 0, l * .96, 1.6, 15, pierre, i % 2 ? -.30 : .27); } else { bl(u, PT, 0, l, 1.6, 15, pierre); for (const v of [-7.3, 7.3]) bl(u, PT + 1.3, v, l * (h2(i, v) < .3 ? .5 : 1), 1, .4, pierre); }
      if (type === 'fer' && !chute) for (const v of [-7.6, 7.6]) { const h = 10; for (let q = 0; q < 3; q++) { const a = u - l / 2 + q * l / 3, e = a + l / 3, [x1, z1] = at(a, v), [x3, z3] = at(e, v), [x4, z4] = at((a + e) / 2, v); O.push(tige([x1, PT + .6, z1], [x4, PT + h, z4], .32, { ...rouille, seg: 4 }), tige([x4, PT + h, z4], [x3, PT + .6, z3], .32, { ...rouille, seg: 4 })); if (q < 2) { const [x5, z5] = at((a + e) / 2 + l / 3, v); O.push(tige([x4, PT + h, z4], [x5, PT + h, z5], .36, { ...rouille, seg: 4 })); } } }
      if (i) bl(-D + i * l, 2, 0, 4, 18, 13, pierre); }
  }
  for (let k = 0; k < 13; k++) { const a = k * 2.4, d = 46 + k * 11, x = RAF.x + Math.cos(a) * d * 1.15, z = RAF.z + Math.sin(a) * d, R = 9 + rm() * 9, h = 9 + rm() * 7, creve = rm() < .55; O.push(tour([[-h - SOL, creve ? R * .9 : 0], [-h - SOL, R], [-SOL + .5, R * 1.01], ...(creve ? [[-SOL + .5, R * .97], [-h * .9 - SOL, R * .95]] : [[-SOL + .5, 0]])], { seg: 22, c: creve ? '#3a2c24' : '#a39a88', angle: 40, libre: creve })); const m = O.pop(), P = [], N = []; for (let i = 0; i < m.p.length; i += 3) { P.push(m.p[i] + x, -m.p[i + 2], m.p[i + 1] + z); N.push(m.n[i], -m.n[i + 2], m.n[i + 1]); } O.push({ ...m, p: P, n: N }); tampon(x, z, R, (p, q) => Math.hypot(p, q) < R ? h : 0); if (creve && k % 2 === 0) foyer(x, SOL + h * .5, z, R * 1.5, 1); }
  for (const [x, z, h] of [[RAF.x - 150, RAF.z - 96, 74], [RAF.x - 122, RAF.z - 112, 58], [RAF.x + 170, RAF.z + 70, 66], [-3380, 820, 70], [-3350, 850, 44], [880, -1420, 78], [910, -1400, 61]]) { O.push(tige([x, SOL - 1, z], [x, SOL + h, z], 3.1, { r2: 2, c: '#7a4a36', seg: 14 })); tampon(x, z, 6, () => h * .9); }
  for (let k = 0; k < 9; k++) { const x = RAF.x + (rm() - .5) * 330, z = RAF.z + (rm() < .5 ? -1 : 1) * (60 + rm() * 90); for (let q = 0; q < 5; q++) O.push(tige([x + q * 9, SOL, z], [x + q * 9, SOL + 7 + rm() * 5, z], .3, acier)); for (const y of [4, 6.5]) O.push(tige([x - 3, SOL + y, z], [x + 40, SOL + y + (rm() - .5) * 3, z], .45, rouille)); }

  // Colonnes de fumée : la plus grosse sort de la raffinerie
  const F = [[RAF.x + 10, RAF.z - 10, 48, 1450], [RAF.x + 95, RAF.z + 55, 27, 980]]; foyer(RAF.x + 10, SOL + 3, RAF.z - 10, 34, 1); foyer(RAF.x + 95, SOL + 3, RAF.z + 55, 24, 1);
  for (const [x, z, l, h] of [[-2250, 560, 24, 900], [-2950, -720, 30, 1100], [-1700, -980, 19, 780], [-520, -1050, 26, 1000], [420, -560, 18, 700], [1050, 640, 23, 860], [-3650, 380, 34, 1200], [1500, -900, 27, 1000], [-1250, 1500, 17, 640]]) { F.push([x, z, l, h]); foyer(x, sol.hauteur(x, z) + 2, z, l * .95, 1); }
  const fumees = creerFumees(F.map(([x, z, l, h]) => ({ x, z, y: SOL + 4, l, h }))), flammes = creerFeux(feux);
  await progres(.75);

  // Ombre portée : on balaie la grille en s'éloignant du soleil, chaque case garde la hauteur sous laquelle il fait ombre
  const ombre = new Float32Array(T * T).fill(-20), sh = Math.hypot(S.x, S.z), k = S.z / Math.abs(S.x), chute = PV * Math.hypot(1, k) * S.y / sh, sens = S.x < 0 ? 1 : -1;
  for (let n = 1; n < T; n++) { const i = sens > 0 ? n : T - 1 - n, pr = i - sens; for (let j = 0; j < T; j++) { const f = j + k, a = Math.floor(f), t = f - a; if (a < 0 || a >= T - 1) continue; const o = a * T + pr, h0 = Math.max(ombre[o], bati[o] > .5 ? bati[o] + SOL : -20), h1 = Math.max(ombre[o + T], bati[o + T] > .5 ? bati[o + T] + SOL : -20); ombre[j * T + i] = h0 + (h1 - h0) * t - chute; } }
  // creux des rues : hauteur bâtie moyenne autour du point
  let flou = bati.slice(); for (const pas of [1, T]) { const F2 = new Float32Array(T * T); for (let j = 0; j < T; j++) { let s = 0; const at = pas === 1 ? i => j * T + i : i => i * T + j; for (let i = 0; i < T; i++) { s += flou[at(i)] - (i > 10 ? flou[at(i - 11)] : 0); if (i >= 5) F2[at(i - 5)] = s / 11; } } flou = F2; }
  const D = new Uint8Array(T * T * 4); for (let o = 0; o < T * T; o++) { D[o * 4] = borne(ombre[o], 0, 255); D[o * 4 + 1] = borne(flou[o] + SOL, 0, 255); D[o * 4 + 2] = bati[o]; D[o * 4 + 3] = borne(lueur[o], 0, 1) * 255; }
  const tv = new THREE.DataTexture(D, T, T, THREE.RGBAFormat); tv.magFilter = THREE.LinearFilter; tv.minFilter = THREE.LinearMipmapLinearFilter; tv.generateMipmaps = true; tv.needsUpdate = true; uVil.value = tv;
  await progres(.9);

  // Maillages
  const mm = matMurs(uVil), seul = M.geo(); for (const [n, v] of [['ia', [0, 0, 0, 0]], ['ib', [.5, .3, 0, 1]]]) seul.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(v), 4)); seul.instanceCount = 1;
  const mon = new THREE.Mesh(seul, mm); mon.frustumCulled = false; mon.receiveShadow = true; groupe.add(mon);
  const obj = maille(O, matObjets(uVil)); obj.frustumCulled = false; obj.castShadow = false; groupe.add(obj);
  const lots = V.map((v, kv) => { const L = ilots.filter(b => b.k === kv), N = Math.max(1, L.length); return { L, m: v.g.map(g => { for (const n of ['ia', 'ib']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; const m = new THREE.Mesh(g, mm); m.frustumCulled = false; m.receiveShadow = true; groupe.add(m); return m; }) }; });
  groupe.add(fumees, flammes);
  const fr = new THREE.Frustum(), P = new THREE.Matrix4(), sp = new THREE.Sphere(new THREE.Vector3(), 64), lire = (A, x, z) => { const i = (x - X0) / PV | 0, j = (z - Z0) / PV | 0; return i < 0 || j < 0 || i >= T || j >= T ? 0 : A[j * T + i]; };
  return {
    groupe, ilots, ponts, tours: TOURS, cathedrale: CATH, raffinerie: RAF, bati: (x, z) => lire(bati, x, z), feu: (x, z) => lire(lueur, x, z),
    maj(cam, t) {
      fr.setFromProjectionMatrix(P.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const { L, m } of lots) {
        const n = [0, 0]; for (const b of L) { sp.center.set(b.x, b.y + 10, b.z); if (!fr.intersectsSphere(sp)) continue; const q = sp.center.distanceTo(cam.position) < 950 ? 0 : 1, g = m[q].geometry; g.attributes.ia.setXYZW(n[q], b.x, b.y, b.z, b.a); g.attributes.ib.setXYZW(n[q]++, ...b.d); }
        m.forEach((x, q) => { x.geometry.instanceCount = n[q]; x.visible = n[q] > 0; x.geometry.attributes.ia.needsUpdate = x.geometry.attributes.ib.needsUpdate = true; });
      }
      fumees.maj(cam, t);
    },
  };
}
