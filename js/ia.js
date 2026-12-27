// Les pilotes IA. Ils n'ont aucun passe-droit : ils donnent les mêmes ordres que toi et subissent la même physique.
// niveau : 0 recrue, 1 vétéran, 2 as. Il change la précision, les réflexes et l'usage des leurres, jamais les engins.
import { V, borne, alea, tourAngle, libre, VOLANTS, AU_SOL } from './engins.js';
import { G } from './physique.js';

const w = V(), rel = V(), t1 = V(), t2 = V(), lead = V(), sin = Math.sin, cos = Math.cos;
const bruit = (o, t, k) => sin(t * (1.3 + k * .37) + o.id * 1.7 + k * 2.1) * .6 + sin(t * (2.9 + k * .61) + o.id * 3.3 + k) * .4;
const parNiveau = (N, a, b, c) => N < 1 ? a + (b - a) * N : b + (c - b) * Math.min(1, N - 1);
// Direction où tirer pour que le projectile et la cible se rencontrent, gravité comprise. Rend le temps de vol
export function avance(o, b, v0, out, p = o.p, vo = o.v) { let x = 0, y = 0, z = 0, t = p.distanceTo(b.p) / v0; const dy = AU_SOL.has(b.genre) ? 1.2 : b.genre === 'navire' ? 5 : 0; for (let i = 0; i < 3; i++) { x = b.p.x - p.x + (b.v.x - vo.x) * t; y = b.p.y + dy - p.y + (b.v.y - vo.y) * t + .5 * G * t * t; z = b.p.z - p.z + (b.v.z - vo.z) * t; t = Math.hypot(x, y, z) / v0; } out.set(x, y, z).normalize(); return t; }
const brouille = (o, P, v, amp) => { v.x += bruit(o, P.t, 0) * amp; v.y += bruit(o, P.t, 1) * amp * .8; v.z += bruit(o, P.t, 2) * amp; return v.normalize(); };

/* ---------- Choix de la cible ---------- */

const GOUT = { a10: { avion: .75, helico: 1, char: 1.5, dca: 1.3, navire: .5 }, f22: { avion: 1.3, helico: .9, char: .12, dca: .12, navire: .06 }, f35: { avion: 1.2, helico: .9, char: .22, dca: .3, navire: .12 }, sr71: { avion: 1.2, helico: .8, char: 0, dca: 0, navire: .1 }, ah64: { avion: .5, helico: 1.1, char: 1.5, dca: 1.3, navire: .3 }, ka52: { avion: .5, helico: 1.2, char: 1.4, dca: 1.2, navire: .3 }, char: { avion: .02, helico: .25, char: 1.5, dca: 1.4, navire: .1 }, dca: { avion: 1.3, helico: .8, char: .25, dca: .25, navire: 0 } };
export const viseurs = (P, c) => { let n = 0; for (const o of P.vivants) if (o.but === c && !o.joueur) n++; return n; };
function choisir(o, P, portee, vue = false) {
  const g = GOUT[o.type] ?? GOUT[o.genre]; let m = null, b = 0; for (const e of P.vivants) { if (!P.ennemis(o, e) || e.protege > 0) continue; const D = e.p.distanceTo(o.p); if (D > portee) continue; const c = rel.copy(e.p).sub(o.p).dot(o.f) / (D || 1);
    let n = (g[e.genre] ?? 0) / (1 + D / 1500) * (.62 + .38 * c) / (1 + .7 * viseurs(P, e)) * (e.joueur ? .9 + .15 * P.niveau : 1) * (e === o.but ? 1.3 : 1) * (e === o.dernier && P.t - o.td < 8 ? 1.5 : 1) * (e.vie < e.vieMax * .5 ? 1.15 : 1); if (n <= b) continue; if (vue && !P.combat.visible(t1.copy(o.p).setY(o.p.y + 2.2), t2.copy(e.p).setY(e.p.y + 1.6))) continue; b = n; m = e; }
  return m;
}

/* ---------- Avions ---------- */

// Remonte la visée si le relief, un immeuble ou un piqué trop bas l'exige
function plancher(o, v, M, marge, court = false) {
  const s = Math.max(o.s ?? 60, 40), vh = Math.hypot(o.v.x, o.v.z) || 1, ux = o.v.x / vh, uz = o.v.z / vh; let pm = -1.3; const mur = (a, b, L) => { let q = -1.3; for (const t of L) { const D = Math.max(60, vh * t), x = o.p.x + a * D, z = o.p.z + b * D; q = Math.max(q, Math.atan2(M.sol(x, z) + M.bati(x, z) + marge - o.p.y, D)); } return q; };
  pm = mur(ux, uz, court ? [.4, .8, 1.3, 1.9] : [.4, .9, 1.6, 2.6, 4, 6]); const h = Math.hypot(v.x, v.z); if (h > .1) pm = Math.max(pm, mur(v.x / h, v.z / h, [1, 2.2]));
  const n = Math.max(.7, Math.min(o.T.g * .8, (s / o.T.vs) ** 2) - 1) * G, ga = Math.asin(borne(-o.v.y / s, -1, 1)); if (ga > 0) { const perte = s * s / n * (1 - cos(ga)) + s * sin(ga) * .55; if (o.p.y - perte < M.sol(o.p.x + ux * s, o.p.z + uz * s) + M.bati(o.p.x + ux * s, o.p.z + uz * s) + marge * .8) pm = Math.max(pm, .3); }
  if (Math.asin(borne(v.y, -1, 1)) >= pm) return false; let cx = h > .1 ? v.x / h : ux, cz = h > .1 ? v.z / h : uz;
  if (pm > .5) { let b = 9; for (const a of [0, .8, -.8, 1.5, -1.5]) { const x = ux * cos(a) - uz * sin(a), z = ux * sin(a) + uz * cos(a), q = mur(x, z, [1.2, 2.4, 4]) + Math.abs(a) * .06; if (q < b) { b = q; cx = x; cz = z; } } } // paroi trop raide : on vire vers le côté le plus bas
  const a = Math.min(1.15, pm + .08); v.set(cx * cos(a), sin(a), cz * cos(a)); return true;
}
function iaAvion(o, dt, P) {
  const { M } = P, c = o.cmd, T = o.T, N = o.niveau, m = o.m ??= { etat: 'chasse', t: 0, tc: 0, tm: alea(2, 8), tl: 0, raf: 0, cote: Math.random() < .5 ? -1 : 1 }; m.t -= dt; m.tc -= dt; m.tm -= dt; m.tl -= dt; m.raf -= dt;
  c.tir = c.tir2 = c.frein = false; c.roulis = 0; c.gaz = 1; c.pc = false;
  if (o.roule) { const R = o.piste ?? M.pistes[0], f = t1.set(cos(R.a) * R.sens, 0, sin(R.a) * R.sens), ec = (-(o.p.x - R.x) * f.z + (o.p.z - R.z) * f.x) - (o.rang % 2 ? 1 : -1) * R.larg * .235; c.vise.set(f.x + f.z * ec * .012, 0, f.z - f.x * ec * .012).normalize(); c.vise.y = .2; c.vise.normalize(); c.pc = true; return; }
  if (o.tv < 9 && o.p.y - M.sol(o.p.x, o.p.z) < 130) { w.set(o.f.x, 0, o.f.z).normalize().setY(.24).normalize(); plancher(o, w, M, 35); c.vise.copy(w); c.pc = true; return; }
  if (m.tc <= 0 || !o.but || o.but.mort || o.but.protege > 0) { const a = o.but; o.but = choisir(o, P, 7500); m.tc = alea(2.2, 4.5); if (o.but !== a) { m.etat = 'chasse'; m.vue = 0; } }
  const b = o.but, vc = T.vs * Math.sqrt(T.g) * 1.08; let marge = 60, libreTir = true;
  if (!b) { const a = P.t * .05 + o.id; w.set(-o.p.x * .4 + cos(a) * 1800, 550 - o.p.y + M.sol(o.p.x, o.p.z), -o.p.z * .4 + sin(a) * 1800).normalize(); c.gaz = .8; }
  else {
    rel.copy(b.p).sub(o.p); const D = rel.length(), an = Math.acos(borne(rel.dot(o.f) / D, -1, 1)), K = T.canon; m.vue = (m.vue ?? 0) + dt;
    if (m.etat === 'degage') { w.copy(m.dir); w.y = .20; w.normalize(); c.pc = true; if (m.t <= 0 || D > (VOLANTS.has(b.genre) ? 1500 : 2700)) m.etat = 'chasse'; }
    else if (VOLANTS.has(b.genre)) {
      if (K) avance(o, b, K.v, lead); else lead.copy(rel).normalize(); if (D < 1150 && K) w.copy(lead); else w.copy(rel).addScaledVector(b.v, Math.min(5, D / Math.max(80, o.s)) * .7).normalize(); brouille(o, P, w, parNiveau(N, .034, .017, .007) * (.6 + Math.exp(-m.vue * .5)));
      if (D < 330 && an > 1.15) { m.etat = 'degage'; m.t = alea(2, 3.6); m.dir = V(o.f.x, 0, o.f.z).normalize(); } else if (D < 190 && an < .5 && b.v.dot(o.v) < 0) w.addScaledVector(o.r, m.cote * .7).addScaledVector(o.u, .5).normalize();
      if (D < 600 && an < .6 && o.s > b.s * 1.15 + 12) { c.gaz = .35; c.frein = o.s > b.s * 1.5 + 25; } else if (an > .55 && o.s > vc * 1.45) { c.gaz = .45; c.frein = o.s > vc * 1.9; } else c.pc = D > 1300 || o.s < vc || b.s > o.s;
      if (K && D < K.portee * .72 && o.f.dot(lead) > .9955) { if (m.raf < -alea(.25, .9) * (1.6 - .4 * N)) m.raf = alea(.5, 1.3); c.tir = m.raf > 0; }
      const L = o.sec.findIndex(s => s.k === 'longue'), S = o.sec.findIndex(s => s.k === 'courte'); o.iArme = L >= 0 && (D > 2300 || S < 0 || o.sec[S].n < 1) && o.sec[L].n >= 1 ? L : Math.max(0, S); if (o.verrou >= 1 && m.tm <= 0 && D > 300) { c.tir2 = true; m.tm = alea(6, 13) * (1.5 - .33 * N); }
    } else { // cible au sol ou bateau : approche en hauteur, piqué, tir, dégagement
      const bat = b.genre === 'navire', loin = bat ? 2200 : 1550; if (m.etat === 'chasse') { if (D > loin && D < (bat ? 3300 : 2500) && an < .55) m.etat = 'passe'; else if (D < loin) { m.etat = 'degage'; m.t = 14; m.dir = V(o.f.x, 0, o.f.z).normalize(); } w.copy(rel).setY(rel.y + (bat ? 380 : 470)).normalize(); c.pc = o.s < vc; }
      if (m.etat === 'passe') { if (K) avance(o, b, K.v, lead); else lead.copy(rel).normalize(); w.copy(lead); brouille(o, P, w, parNiveau(N, .017, .009, .004)); marge = 26; c.gaz = o.s > 150 ? .5 : .85; const al = o.f.dot(lead); o.iArme = bat || o.type !== 'a10' ? 0 : 1; if (K && al > .996 && D < 1350) c.tir = true; if (o.arme?.k === 'roquettes') c.tir2 = al > .9975 && D < 1250 && D > 420; else if (o.verrou >= 1 && m.tm <= 0 && D < 2400) { c.tir2 = true; m.tm = alea(5, 10); }
        if (D < (bat ? 620 : 430) || an > .9) { m.etat = 'degage'; m.t = 14; m.dir = V(o.f.x, 0, o.f.z).applyAxisAngle(t2.set(0, 1, 0), m.cote * .5).normalize(); m.cote *= -1; } }
    }
  }
  // esquive : leurres, puis virage serré en travers du missile
  if (o.menaces.length) { let t = null, dm = 1e9; for (const q of o.menaces) { const D = q.p.distanceTo(o.p); if (D < dm) { dm = D; t = q; } } if (dm < parNiveau(N, 900, 1500, 1900)) { w.copy(t.dir).cross(t2.set(0, 1, 0)).normalize(); if (w.dot(o.v) < 0) w.negate(); w.y = -.12; w.normalize(); c.pc = true; c.frein = false; c.tir = c.tir2 = false; if (dm < 1050 && m.tl <= 0) { c.leurre = Math.random() < parNiveau(N, .4, .72, .93); m.tl = alea(1.5, 2.6); } } }
  if (o.s < T.vs * 1.45 && o.p.y - M.sol(o.p.x, o.p.z) > 140) { w.y = Math.min(w.y, -.08); w.normalize(); c.gaz = 1; c.pc = true; c.frein = false; }
  if ((Math.abs(o.p.x) > 5900 && o.p.x * o.v.x > 0) || (Math.abs(o.p.z) > 5900 && o.p.z * o.v.z > 0)) w.set(-o.p.x, 0, -o.p.z).normalize(); if (o.p.y > 2300) { w.y = Math.min(w.y, -.1); w.normalize(); }
  if (plancher(o, w, M, marge, m.etat === 'passe') && m.etat === 'passe') { m.etat = 'degage'; m.t = 12; m.dir = V(o.f.x, 0, o.f.z).normalize(); } c.vise.copy(w);
}

/* ---------- Hélicoptères ---------- */

function iaHelico(o, dt, P) {
  const { M } = P, c = o.cmd, N = o.niveau, m = o.m ??= { tc: 0, tm: alea(3, 8), tl: 0, raf: 0, cote: 1, te: 0 }; m.tc -= dt; m.tm -= dt; m.tl -= dt; m.raf -= dt; m.te -= dt; c.tir = c.tir2 = false; c.pc = false;
  if (m.tc <= 0 || !o.but || o.but.mort) { o.but = choisir(o, P, 4200) ?? choisir(o, P, 9000); m.tc = alea(3, 6); m.vu = false; } if (m.te <= 0) { m.te = alea(3, 7); m.cote = -m.cote; } const b = o.but; let av = 0, co = m.cote * .5; w.set(cos(o.ca), 0, sin(o.ca));
  if (b) { rel.copy(b.p).sub(o.p); const D = rel.length(), K = o.T.canon, vol = VOLANTS.has(b.genre); avance(o, b, K.v, lead, o.p, o.v); w.copy(lead); brouille(o, P, w, parNiveau(N, .022, .011, .005)); av = D > 1050 ? 1 : D < 480 ? -.7 : .1; c.pc = D > 1800; if (D > 1500) co *= .2;
    m.tv = (m.tv ?? 0) - dt; if (m.tv <= 0) { m.tv = .4; m.vu = D < 2200 && P.combat.visible(o.p, t2.copy(b.p).setY(b.p.y + 1.5)); } if (m.vu && D < K.portee * .9 && o.ecart < .02) { if (m.raf < -alea(.3, 1)) m.raf = alea(.8, 2); c.tir = m.raf > 0; }
    o.iArme = vol ? 1 : 0; if (vol) { if (o.verrou >= 1 && m.tm <= 0) { c.tir2 = true; m.tm = alea(9, 16); } } else if (m.vu && D < 1150 && D > 330 && o.f.dot(lead) > .985) c.tir2 = m.tm <= 0 || m.sal > 0; if (c.tir2 && !vol) { m.sal = (m.sal > 0 ? m.sal : 1.1) - dt; if (m.sal <= 0) m.tm = alea(3, 6); } }
  if (o.menaces.length) { const D = Math.min(...o.menaces.map(t => t.p.distanceTo(o.p))); if (D < 1200) { co = m.cote; av = .3; c.pc = true; if (D < 900 && m.tl <= 0) { c.leurre = Math.random() < parNiveau(N, .4, .7, .92); m.tl = alea(1.2, 2.4); } } }
  // rase les toits : assez haut pour ce qui vient
  let hd = 0; for (const t of [0, 1, 2.2, 3.6, 5.5]) { const x = o.p.x + o.v.x * t, z = o.p.z + o.v.z * t; hd = Math.max(hd, M.sol(x, z) + M.bati(x, z)); } hd += b && VOLANTS.has(b.genre) ? 40 : 21; if (hd - o.p.y > 45) av = Math.min(av, .15); c.monte = borne((hd - o.p.y) / 14, -.8, 1); if (Math.abs(o.p.x) > 5800 || Math.abs(o.p.z) > 5800) { w.set(-o.p.x, 0, -o.p.z).normalize(); av = 1; co = 0; } c.avance = av; c.cote = co; c.vise.copy(w);
}

/* ---------- Au sol ---------- */

// Grille de circulation : où un char passe, et par où
export class Nav {
  constructor(M) {
    this.M = M; const c = this.c = 10, [x0, z0, l, h] = M.nom === 'ville' ? [-2900, -1500, 2800, 1520] : [-3300, 600, 2300, 2100]; this.x0 = x0; this.z0 = z0; const W = this.W = l / c, H = this.H = h / c, L = this.L = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + (i + .5) * c, z = z0 + (j + .5) * c; let ok = true; for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1; b++) if (M.bati(x + a * 3.9, z + b * 3.9) > 1.1 || M.hauteur(x + a * 5, z + b * 5) < 1) { ok = false; break; } if (ok && Math.hypot(M.hauteur(x + 6, z) - M.hauteur(x - 6, z), M.hauteur(x, z + 6) - M.hauteur(x, z - 6)) > 5) ok = false; L[j * W + i] = ok ? 1 : 0; }
    // garde seulement le plus grand réseau de rues relié
    const S = new Int32Array(W * H); let n = 0, best = 0, bn = 0; for (let k = 0; k < L.length; k++) { if (!L[k] || S[k]) continue; n++; const P = [k]; S[k] = n; let q = 0; while (P.length) { const a = P.pop(); q++; for (const v of [a - 1, a + 1, a - W, a + W]) if (v >= 0 && v < L.length && L[v] && !S[v] && Math.abs(v % W - a % W) < 2) { S[v] = n; P.push(v); } } if (q > bn) { bn = q; best = n; } }
    this.libres = []; for (let k = 0; k < L.length; k++) if (S[k] === best) this.libres.push(k); else L[k] = 0; this.g = new Float32Array(W * H); this.de = new Int32Array(W * H); this.vu = new Uint32Array(W * H); this.n = 0;
  }
  point(k) { return { x: this.x0 + (k % this.W + .5) * this.c, z: this.z0 + (Math.floor(k / this.W) + .5) * this.c }; }
  hasard() { return this.libres.length ? this.point(this.libres[Math.random() * this.libres.length | 0]) : null; }
  case(x, z) { const { W, H, L } = this, i = Math.floor((x - this.x0) / this.c), j = Math.floor((z - this.z0) / this.c); let b = -1, n = 1e9; for (let r = 0; r < 9 && b < 0; r++) for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) { if (Math.max(Math.abs(a), Math.abs(e)) !== r) continue; const u = i + a, v = j + e; if (u < 0 || v < 0 || u >= W || v >= H || !L[v * W + u]) continue; const D = a * a + e * e; if (D < n) { n = D; b = v * W + u; } } return b; }
  // Chemin le plus court entre deux points du réseau
  chemin(a, b, max = 14000) {
    const s = this.case(a.x, a.z), t = this.case(b.x, b.z); if (s < 0 || t < 0) return null; const { W, L, g, de, vu } = this, N = ++this.n, T = [], tx = t % W, tz = t / W | 0, est = k => { const x = Math.abs(k % W - tx), z = Math.abs((k / W | 0) - tz); return Math.max(x, z) + .41 * Math.min(x, z); };
    const pousse = (k, f) => { let i = T.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (T[p][0] <= f) break; [T[i], T[p]] = [T[p], T[i]]; i = p; } }, tire = () => { const r = T[0], e = T.pop(); if (T.length) { T[0] = e; let i = 0; for (;;) { let m = i; const l = 2 * i + 1; if (l < T.length && T[l][0] < T[m][0]) m = l; if (l + 1 < T.length && T[l + 1][0] < T[m][0]) m = l + 1; if (m === i) break; [T[i], T[m]] = [T[m], T[i]]; i = m; } } return r; };
    g[s] = 0; vu[s] = N; de[s] = -1; pousse(s, est(s)); let q = 0; while (T.length && q++ < max) { const [f, k] = tire(); if (k === t) { const C = []; for (let u = t; u >= 0; u = de[u]) C.push(this.point(u)); return C.reverse(); } if (f > g[k] + est(k) + .01) continue;
      for (const [d, c] of [[1, 1], [-1, 1], [W, 1], [-W, 1], [W + 1, 1.41], [W - 1, 1.41], [-W + 1, 1.41], [-W - 1, 1.41]]) { const v = k + d; if (v < 0 || v >= L.length || !L[v] || Math.abs(v % W - k % W) > 1) continue; if (c > 1 && (!L[k + (d > 0 ? W : -W)] || !L[v - (d > 0 ? W : -W)])) continue; const n = g[k] + c; if (vu[v] !== N || n < g[v]) { vu[v] = N; g[v] = n; de[v] = k; pousse(v, n + est(v)); } } } return null;
  }
}
function conduire(o, m, dt, P) { // suit le chemin en cours ; rend vrai quand il est fini
  const c = o.cmd, C = m.chemin; if (!C || m.i >= C.length) { c.avance = 0; c.tourne = 0; return true; } while (m.i < C.length - 1 && Math.hypot(C[m.i].x - o.p.x, C[m.i].z - o.p.z) < 9) m.i++; const q = C[Math.min(C.length - 1, m.i + 1)], D = Math.hypot(q.x - o.p.x, q.z - o.p.z); if (m.i >= C.length - 2 && D < 8) { m.i = C.length; return true; }
  const e = tourAngle(Math.atan2(q.z - o.p.z, q.x - o.p.x) - o.ca); c.tourne = borne(e * 2.4, -1, 1); c.avance = Math.abs(e) < .35 ? 1 : Math.abs(e) < .9 ? .45 : .12; if (o.bloque > 1.2) { m.recul = 1.4; o.bloque = 0; } if (m.recul > 0) { m.recul -= dt; c.avance = -1; c.tourne = borne(-e * 2, -1, 1) || .6; if (m.recul <= 0) m.chemin = null; } return false;
}
function vaVers(o, m, P, cible, R0, R1) { let b = null; for (let k = 0; k < 8 && !b; k++) { const p = P.nav.hasard(); if (!p) break; const D = cible ? Math.hypot(p.x - cible.p.x, p.z - cible.p.z) : 0; if (!cible || (D > R0 && D < R1)) b = p; } b ??= P.nav.hasard(); m.chemin = b && P.nav.chemin(o.p, b); m.i = 0; }
function iaChar(o, dt, P) {
  const { combat } = P, c = o.cmd, T = o.T, N = o.niveau, m = o.m ??= { tc: Math.random(), tp: Math.random() * 2, tir: 0, vu: false }; m.tc -= dt; m.tp -= dt; c.tir = c.tir2 = c.frein = false;
  if (m.tc <= 0) { const a = o.but; o.but = choisir(o, P, 1300, true); m.tc = o.but ? .7 : .45; if (o.but !== a) m.vue = 0; m.vu = !!o.but; } const b = o.but && !o.but.mort ? o.but : null;
  if (!m.chemin || m.i >= m.chemin.length) { if (m.tp <= 0) { let q = null, n = 1e9; for (const e of P.vivants) if (P.ennemis(o, e) && AU_SOL.has(e.genre)) { const D = e.p.distanceTo(o.p) * (.7 + Math.random() * .6); if (D < n) { n = D; q = e; } } vaVers(o, m, P, q, 90, 420); m.tp = alea(1.5, 4); } }
  const fini = conduire(o, m, dt, P); w.copy(o.f).setY(.02);
  if (b) { const A = T.obus.types[o.iObus], bo = combat.bouche(o), vol = VOLANTS.has(b.genre); m.vue = (m.vue ?? 0) + dt; const D = b.p.distanceTo(o.p); avance(o, b, A.v, w, bo, t2.set(0, 0, 0)); const amp = parNiveau(N, .010, .0052, .0022) * (1 + 2.4 * Math.exp(-m.vue / 1.3)); brouille(o, P, w, amp);
    if (vol) { c.tir2 = D < 800 && o.ecart < .05; if (D > 420) c.tir = false; else c.tir = o.ecart < .006 && o.charge <= 0; } else { const pret = o.charge < .9 && D < 950; if (pret && !fini) c.frein = o.charge < .5; if (o.charge <= 0 && o.ecart < .0035 + 1.1 / Math.max(60, D) && m.vue > parNiveau(N, 1.4, .8, .4)) c.tir = true; c.tir2 = !c.tir && D < 300 && o.ecart < .04; } if (c.frein) c.avance = 0; }
  if (o.vie < o.vieMax * .5 && o.dernier && P.t - o.td < 1 && o.leurres > 0) c.leurre = Math.random() < dt * 2.2; c.vise.copy(w);
}
function iaDca(o, dt, P) {
  const { combat } = P, c = o.cmd, T = o.T, K = T.canon, N = o.niveau, m = o.m ??= { tc: Math.random(), tp: alea(6, 20), raf: 0, tm: alea(2, 8) }; m.tc -= dt; m.tp -= dt; m.raf -= dt; m.tm -= dt; c.tir = c.tir2 = c.frein = false;
  if (m.tc <= 0) { const a = o.but; o.but = choisir(o, P, 3700, true); m.tc = o.but ? 1 : .5; if (o.but !== a) m.vue = 0; } const b = o.but && !o.but.mort ? o.but : null;
  if (m.chemin && m.i < m.chemin.length) conduire(o, m, dt, P); else { c.avance = c.tourne = 0; if (m.tp <= 0) { vaVers(o, m, P, null); if (m.chemin) m.chemin.length = Math.min(m.chemin.length, 45); m.tp = alea(18, 45); } }
  if (!b) { const a = P.t * .5 + o.id; c.vise.set(cos(a) * .9, .35, sin(a) * .9).normalize(); return; } const bo = combat.bouche(o, 0), D = b.p.distanceTo(o.p), vol = VOLANTS.has(b.genre); m.vue = (m.vue ?? 0) + dt; avance(o, b, K.v, w, bo, t2.set(0, 0, 0)); brouille(o, P, w, parNiveau(N, .036, .025, .017) * (.6 + 1.6 * Math.exp(-m.vue / 2)));
  if (D < K.portee * (.60 + .1 * N) && o.ecart < .03) { if (m.raf < -alea(.5, 1.5) * (1.4 - .3 * N)) m.raf = alea(.7, 1.6); c.tir = m.raf > 0; } if (o.type === 'tunguska') { if (vol && o.verrou >= 1 && m.tm <= 0) { c.tir2 = true; m.tm = alea(11, 20) * (1.4 - .25 * N); } } else c.tir2 = !vol && D < 700 && o.ecart < .02; if (o.vie < o.vieMax * .5 && o.dernier && P.t - o.td < 1) c.leurre = Math.random() < dt * 2; c.vise.copy(w);
}

/* ---------- Bateaux ---------- */

function iaNavire(o, dt, P) {
  const { combat } = P; for (const a of o.affuts) { if ((a.tc -= dt) > 0) continue; a.tc = alea(.7, 1.4); let m = null, b = 1e9; for (const e of P.vivants) { if (!P.ennemis(o, e) || e.protege > 0 || (AU_SOL.has(e.genre) && a.cal < 40)) continue; const D = e.p.distanceTo(o.p); if (D > a.portee * (AU_SOL.has(e.genre) ? .5 : 1)) continue; const n = D * (AU_SOL.has(e.genre) ? 2.2 : 1) * (e === a.cible ? .8 : 1) * (1 + .25 * viseurs(P, e)); if (n < b) { b = n; m = e; } } a.cible = m && combat.visible(t1.copy(o.p).setY(16), m.p) ? m : null; }
  const S = o.T.missiles; if (!S) return; o.tm -= dt; if (o.tm > 0) return; o.tm = alea(.8, 1.25) * S.toutes * (1.3 - .15 * o.niveau); let m = null, b = 4200; for (const e of P.vivants) if (P.ennemis(o, e) && VOLANTS.has(e.genre) && !(e.protege > 0) && !e.menaces.length) { const D = e.p.distanceTo(o.p); if (D > 700 && D < b && e.p.y > 40) { b = D; m = e; } } if (m && combat.visible(t1.copy(o.p).setY(18), m.p)) combat.missile(o, P.armeSol, m);
}

const IA = { avion: iaAvion, helico: iaHelico, char: iaChar, dca: iaDca, navire: iaNavire };
export const pense = (o, dt, P) => IA[o.genre](o, dt, P);
