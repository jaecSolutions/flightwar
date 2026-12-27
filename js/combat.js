// Tirs, trajectoires, impacts et dégâts. Tout ce qui vole tombe : balles, obus et roquettes subissent la même gravité.
// Ni DOM ni affichage : `fx` reçoit ce qu'il faut montrer et faire entendre.
import { V, borne, alea, hz, perce, dansNavire, VOLANTS, AU_SOL, ARMES } from './engins.js';
import { G, tombe } from './physique.js';

const d1 = V(), d2 = V(), d3 = V(), axe = V();
// Distance au carré entre un point c et le segment ab, avec la position le long du segment
function auSegment(ax, ay, az, bx, by, bz, c, dy = 0) { const x = bx - ax, y = by - ay, z = bz - az, u = c.x - ax, v = c.y + dy - ay, w = c.z - az, k = borne((u * x + v * y + w * z) / (x * x + y * y + z * z + 1e-9), 0, 1), p = u - x * k, q = v - y * k, r = w - z * k; return p * p + q * q + r * r; }

export class Combat {
  constructor(P, fx) { this.P = P; this.M = P.M; this.fx = fx; this.B = []; this.O = []; this.R = []; this.T = []; this.F = []; this.E = []; this.S = []; this.file = []; }

  /* ---------- Vue dégagée ---------- */

  // Ni relief, ni bâtiment, ni fumigène entre deux points
  visible(p, q) {
    const D = p.distanceTo(q), n = Math.min(26, Math.max(4, D / 45 | 0)); for (let i = 1; i < n; i++) { const k = i / n, x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k, z = p.z + (q.z - p.z) * k; if (y > 1400) continue; const h = this.M.sol(x, z); if (y < h || y < h + this.M.bati(x, z) * .92) return false; }
    for (const s of this.S) if (auSegment(p.x, p.y, p.z, q.x, q.y, q.z, s.p) < s.r * s.r) return false; return true;
  }

  /* ---------- Départs de coup ---------- */

  bouche(o, n = 0) { // extrémité du canon dans le monde
    const T = o.T; if (o.genre === 'char' || o.genre === 'dca') { const b = T.canon?.bouches?.[n % T.canon.bouches.length]; d1.copy(o.p).addScaledVector(o.u, T.axe).addScaledVector(o.tube, T.tube); return b ? d1.addScaledVector(d2.copy(o.tube).cross(o.u).normalize(), b[0]).addScaledVector(o.u, b[1]).clone() : d1.clone(); }
    return o.point(...(T.canon?.p ?? [0, -.8, -2]), V());
  }
  balle(p, dir, K, o, extra = null) { const e = K.disp ?? .003, v = K.v, x = dir.x + hz() * e, y = dir.y + hz() * e, z = dir.z + hz() * e; this.B.push({ x: p.x, y: p.y, z: p.z, vx: x * v + (extra?.x ?? 0), vy: y * v + (extra?.y ?? 0), vz: z * v + (extra?.z ?? 0), t: 0, vie: (K.portee ?? 1200) * 1.3 / v, deg: K.deg, cal: K.cal, anti: K.anti ?? 0, a: o }); }
  canon(o, dt) {
    const K = o.T.canon, c = o.cmd; if (!K) return; const actif = c.tir && !o.grippe && o.mun >= 1 && !o.roule; o.feu = actif;
    o.chaud = borne(o.chaud + dt * (actif ? K.chauffe : -.24), 0, 1); if (o.chaud >= 1) o.grippe = true; else if (o.grippe && o.chaud < .4) o.grippe = false;
    if (!actif) { o.nt += dt; if (o.nt > 3) o.mun = Math.min(K.mun, o.mun + K.mun * .025 * dt); return; } o.nt = 0; if (o.genre === 'dca' && o.ecart > .5) return;
    o.rt += dt * K.cad; while (o.rt >= 1) { o.rt--; o.mun--; o.coup = (o.coup ?? 0) + 1; o.stats.tirs++; const p = this.bouche(o, o.coup); let dir = o.f; if (o.genre === 'avion') { const w = c.axe ?? c.vise; if (o.f.dot(w) > .9955) dir = d2.copy(o.p).addScaledVector(w, 700).sub(p).normalize(); } else dir = o.tube; this.balle(p, dir, K, o, o.v); this.fx.canon(o, p, dir, K); }
  }
  mitraille(o, dt, S) { const K = S.A.mitraille; S.t += dt * K.cad; while (S.t >= 1 && S.n >= 1) { S.t--; S.n--; o.stats.tirs++; const p = this.bouche(o, 0).addScaledVector(o.r, .35); this.balle(p, o.tube, K, o, o.v); this.fx.canon(o, p, o.tube, K); } }
  obus(o) { const X = o.T.obus, A = X.types[o.iObus]; if (o.charge > 0 || !(o.obus[o.iObus] > 0) || !this.M) return false; o.obus[o.iObus]--; o.charge = X.recharge; o.recul = this.P.t; o.stats.tirs++; const p = this.bouche(o); this.O.push({ p, v: o.tube.clone().multiplyScalar(A.v), a: o, A, cal: X.cal, t: 0 }); this.fx.depart(o, p, o.tube, X.cal); return true; }
  // Arme secondaire : missile, roquettes, mitrailleuse
  seconde(o, dt) {
    const S = o.arme; for (const s of o.sec) { if (s.n < s.max) { s.r += dt; if (s.r > s.A.recharge) { s.r = 0; s.n = Math.min(s.max, s.n + 1); } } if (!s.A.mitraille && s.t > 0) s.t -= dt; }
    if (S?.A.guide) this.verrouille(o, S.A, dt); else { o.verrou = 0; o.cibleVerrou = null; } if (!S || !o.cmd.tir2 || o.roule) return; if (S.A.mitraille) { this.mitraille(o, dt, S); return; } if (S.t > 0 || S.n < 1) return;
    if (S.A.guide) { if (o.verrou < 1) return; S.n--; S.t = S.A.cad; S.r = 0; o.stats.missiles++; this.missile(o, S.A, o.cibleVerrou, S.n); if (o.joueur) o.verrou = 0; }
    else { S.n--; S.t = S.A.cad; const c = S.n % 2 ? 1 : -1, ax = d1.copy(o.cmd.axe ?? o.cmd.vise), lim = o.genre === 'helico' ? .955 : .985; if (ax.dot(o.f) < lim) ax.copy(o.f); if (!o.joueur && o.but) { ax.y += .5 * G * o.but.p.distanceTo(o.p) / 212000; ax.normalize(); } const p = o.point(c * (o.genre === 'helico' ? 2.6 : 3.2), -.9, .4); this.R.push({ p, v: ax.clone().multiplyScalar(S.A.v * .35).add(o.v), dir: ax.clone(), a: o, A: S.A, t: 0 }); this.fx.roquette(o, p, ax); }
  }
  missile(o, A, cible, n = 0) { const dir = AU_SOL.has(o.genre) ? o.tube : o.genre === 'navire' ? V(0, 1, 0) : o.f, p = o.genre === 'navire' ? o.point(0, 14, 6) : AU_SOL.has(o.genre) ? this.bouche(o, 0).addScaledVector(o.tube, -2).addScaledVector(o.r, n % 2 ? .5 : -.5) : o.point(n % 2 ? 3 : -3, -.9, 0); const t = { p, v: dir.clone().multiplyScalar(o.genre === 'navire' ? 60 : 45).add(o.v), dir: dir.clone(), cible, a: o, A, t: 0, trompe: null, tire: V() }; this.T.push(t); cible?.menaces.push(t); this.fx.missile(o, t); return t; }
  verrouille(o, A, dt) {
    const c = o.but, ax = AU_SOL.has(o.genre) ? o.tube : o.f; let ok = false; if (c && !c.mort && c !== o && !(c.protege > 0)) { const D = d1.copy(c.p).sub(o.p).length(); if (D < A.portee * (c.T.furtif ? .75 : 1) && D > 160 && d1.dot(ax) / D > Math.cos(A.cone)) { o.tvu = (o.tvu ?? 0) - dt; if (o.tvu <= 0 || o.cVu !== c) { o.tvu = .3; o.cVu = c; o.vu = this.visible(d2.copy(o.p).setY(o.p.y + 2), d3.copy(c.p).setY(c.p.y + 2)); } ok = o.vu; } }
    if (o.cibleVerrou !== c) { o.cibleVerrou = c; o.verrou = 0; } o.verrou = borne(o.verrou + (ok ? dt / (A.verrou * (c.T.furtif ?? 1)) : -dt * 1.6), 0, 1);
  }
  leurre(o) { // leurres en vol, rideau de fumée au sol
    if (!(o.leurres > 0) || o.tl > 0 || o.roule) return false; o.leurres--; o.tl = 1.3; if (AU_SOL.has(o.genre)) { this.S.push({ p: o.p.clone().addScaledVector(o.f, 7).setY(o.p.y + 4), r: 19, t: 15 }); this.fx.fumigene(o); return true; }
    for (let i = 0; i < 14; i++) this.file.push({ t: .08 * (i >> 1), c: i % 2 ? 1 : -1, k: (i >> 1) / 7, o }); this.fx.leurres(o); return true;
  }
  // Affûts des bateaux : chacun suit sa cible, avec une avance et une erreur
  affut(o, a, dt) {
    const c = a.cible; if (!c || c.mort) return; a.r += dt * a.cad * (.75 + .5 * Math.sin(this.P.t * 1.3 + a.p[2]) ** 2); if (a.r < 1) return; a.r--; const p = o.point(...a.p), D = c.p.distanceTo(p); if (D > a.portee) return;
    const T = D / a.v, err = (D * .013 + 5) * (1.7 - .45 * o.niveau), but = d1.copy(c.p).addScaledVector(c.v, T).add(d2.set(hz() * err, hz() * err * .7, hz() * err)); if (a.rayon) { const q = but.clone(); if (!VOLANTS.has(c.genre)) q.y = this.M.sol(q.x, q.z); this.E.push({ t: T, p: q, deg: a.deg, rayon: a.rayon, a: o, cal: a.cal, sol: !VOLANTS.has(c.genre) }); this.fx.affut(o, a, p, d3.copy(q).sub(p).normalize()); }
    else { but.y += .5 * G * T * T; const dir = but.sub(p).normalize(); this.balle(p, dir, a, o); this.fx.affut(o, a, p, dir); }
  }

  /* ---------- Dégâts ---------- */

  degats(o, n, auteur, arme, p) {
    if (o.mort || o.protege > 0 || !(n > 0) || (auteur && auteur !== o && !this.P.ennemis(auteur, o))) return; if (auteur && !auteur.joueur) n *= o.joueur ? [.42, .62, .88][this.P.niveau] : .52; if (auteur && auteur !== o) { const c = o.coups.get(auteur) ?? { n: 0, t: 0 }; c.n += n; c.t = this.P.t; o.coups.set(auteur, c); o.dernier = auteur; o.td = this.P.t; auteur.degats += Math.min(n, o.vie); if (arme.obus || arme.guide || arme.v) auteur.stats.buts++; else auteur.stats.coups++; }
    o.vie -= n; o.touche = .3; this.P.touche?.(o, n, auteur, arme, p); if (o.vie <= 0) this.P.mort(o, auteur, arme);
  }
  souffle(p, deg, rayon, auteur, arme, sauf = null) { for (const o of this.P.vivants) { if (o === sauf) continue; const D = Math.max(0, o.p.distanceTo(p) - (o.T.boite ? 12 : o.T.rayon * .55)); if (D < rayon) this.degats(o, deg * (1 - D / rayon) * (o.T.blindage ? .30 : 1) * (o === auteur ? .5 : 1), auteur, arme, p); } }

  /* ---------- Un pas de simulation ---------- */

  maj(dt) {
    const { M, fx, P } = this, L = P.vivants;
    // balles
    { const B = this.B; let j = 0; for (let i = 0; i < B.length; i++) { const b = B[i], x = b.x, y = b.y, z = b.z; b.t += dt; if (b.t > b.vie) continue; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; let fini = false;
      for (const o of L) { if (o === b.a || Math.abs(o.p.x - b.x) > 95 || Math.abs(o.p.z - b.z) > 95 || Math.abs(o.p.y - b.y) > 60) continue;
        if (o.T.boite) { if (!dansNavire(o, b.x, b.y, b.z, 1) && !dansNavire(o, (x + b.x) / 2, (y + b.y) / 2, (z + b.z) / 2, 1)) continue; } else { const r = o.T.rayon * (o.genre === 'avion' ? .92 : 1), sol = AU_SOL.has(o.genre); if (auSegment(x, y, z, b.x, b.y, b.z, o.p, sol ? 1.3 : 0) > r * r) continue; }
        const s = d1.set(b.vx, b.vy, b.vz).normalize(), q = perce(o, s, undefined, b.cal), p = d2.set(b.x, b.y, b.z); fx.touche(p, o, q.ricoche && !b.anti, b.cal, s); this.degats(o, b.deg * Math.max(q.k, b.anti), b.a, { cal: b.cal }, p); fini = true; break; }
      if (!fini && b.y < 260) { const h = M.hauteur(b.x, b.z), k = M.bati(b.x, b.z); if (b.y < Math.max(0, h) || (k > 1 && b.y < h + k * .92)) { fx.balleSol(b, h < 0, k > 1); fini = true; } } if (!fini) B[j++] = b; } B.length = j; }
    // obus de char
    for (let i = this.O.length - 1; i >= 0; i--) { const s = this.O[i]; s.t += dt; const n = Math.max(1, Math.ceil(s.v.length() * dt / 1.6)), d = dt / n; let fin = null; s.av = (s.av ?? V()).copy(s.p);
      for (let k = 0; k < n && !fin; k++) { s.v.y -= G * d; s.p.addScaledVector(s.v, d); for (const o of L) { if (o === s.a) continue; const dx = o.p.x - s.p.x, dz = o.p.z - s.p.z; if (o.T.boite ? dansNavire(o, s.p.x, s.p.y, s.p.z, .5) : dx * dx + dz * dz < 30 && (AU_SOL.has(o.genre) ? Math.abs(dx * o.r.x + dz * o.r.z) < 1.85 && Math.abs(dx * o.f.x + dz * o.f.z) < o.T.long + .1 && s.p.y - o.p.y < 2.75 && s.p.y > o.p.y - .4 : s.p.distanceTo(o.p) < o.T.rayon * .8)) { fin = o; break; } }
        if (!fin) { const h = M.hauteur(s.p.x, s.p.z), b = M.bati(s.p.x, s.p.z); if (s.p.y < Math.max(0, h) || (b > 1.2 && s.p.y < h + b * .92)) fin = 'sol'; } }
      if (fin || s.t > 6) { this.O.splice(i, 1); if (!fin) continue; const dir = d1.copy(s.v).normalize(); if (fin !== 'sol') { const q = perce(fin, dir, s.A.pen); fx.obusTouche(s.p, dir, fin, q.ricoche, s.cal, s.a); fin.ralenti = q.ricoche ? 0 : 1.5; this.degats(fin, s.A.deg * q.k * alea(.88, 1.12), s.a, { obus: s.cal, nom: s.A.nom }, s.p); } else fx.impact(s.p, dir, s.A.rayon ? 1.4 : 1, M.eau(s.p.x, s.p.z)); if (s.A.rayon) this.souffle(s.p, s.A.deg * .8, s.A.rayon, s.a, { obus: s.cal, nom: s.A.nom }, fin === 'sol' ? null : fin); } }
    // roquettes
    for (let i = this.R.length - 1; i >= 0; i--) { const s = this.R[i], x = s.p.x, y = s.p.y, z = s.p.z; s.t += dt; if (s.t < 1.1 && s.v.length() < s.A.vmax) s.v.addScaledVector(s.dir, s.A.pousse * dt); s.v.y -= G * dt; s.p.addScaledVector(s.v, dt); let fin = null;
      for (const o of L) { if (o === s.a) continue; if (o.T.boite ? dansNavire(o, s.p.x, s.p.y, s.p.z, 2) : auSegment(x, y, z, s.p.x, s.p.y, s.p.z, o.p, 1) < (o.T.rayon * .75 + 1) ** 2) { fin = o; break; } } const l = !fin && s.t > .15 && this.F.find(l => l.t > .1 && l.p.distanceToSquared(s.p) < 150);
      if (l) { fin = 'leurre'; l.vie = 0; } else if (!fin) { const h = M.hauteur(s.p.x, s.p.z), b = M.bati(s.p.x, s.p.z); if (s.p.y < Math.max(0, h) || (b > 1 && s.p.y < h + b * .92)) fin = 'sol'; }
      if (fin || s.t > s.A.vie) { this.R.splice(i, 1); fx.boum(s, fin === 'sol' && M.eau(s.p.x, s.p.z), 1); if (fin?.T) { const q = perce(fin, d1.copy(s.v).normalize(), s.A.pen); this.degats(fin, s.A.deg * Math.max(q.k, .25), s.a, { v: 1, nom: 'roquette' }, s.p); } this.souffle(s.p, s.A.deg * .75, s.A.rayon, s.a, { v: 1, nom: 'roquette' }, fin?.T ? fin : null); } else fx.sillage(s, dt); }
    this.leurres(dt); this.missiles(dt);
    // obus à fusée des bateaux, fumigènes
    for (let i = this.E.length - 1; i >= 0; i--) { const e = this.E[i]; if ((e.t -= dt) > 0) continue; this.E.splice(i, 1); fx.flocon(e.p, e.sol, M.eau(e.p.x, e.p.z), e.cal); for (const o of L) { if (o === e.a) continue; const D = Math.max(0, o.p.distanceTo(e.p) - o.T.rayon * .5); if (D < e.rayon) this.degats(o, e.deg * (1 - D / e.rayon) * (o.T.blindage ? .5 : 1), e.a, { cal: e.cal }, e.p); } }
    for (let i = this.S.length - 1; i >= 0; i--) if ((this.S[i].t -= dt) < 0) this.S.splice(i, 1);
  }
  leurres(dt) {
    for (let i = this.file.length - 1; i >= 0; i--) { const f = this.file[i]; if ((f.t -= dt) > 0) continue; this.file.splice(i, 1); const o = f.o; if (o.mort) continue; this.F.push({ p: o.point(f.c * 1.3, -.7, 2.6), v: o.v.clone().addScaledVector(o.r, f.c * (12 + 15 * f.k)).add(d1.set(hz() * 2, -7 + 11 * f.k, hz() * 2)), t: 0, vie: 3.3 + Math.random() * .9, s: Math.random() * 9, d: 0, a: o }); }
    for (let i = this.F.length - 1; i >= 0; i--) { const l = this.F[i]; l.t += dt; if (l.t > l.vie) { this.F.splice(i, 1); continue; } tombe(l.p, l.v, dt, 40); const y = this.M.sol(l.p.x, l.p.z) + .3; if (l.p.y < y) { l.p.y = y; l.v.multiplyScalar(.4); l.v.y = Math.abs(l.v.y) * .4; } }
  }
  missiles(dt) {
    const { M, fx } = this; for (let i = this.T.length - 1; i >= 0; i--) {
      const t = this.T[i], s0 = t.v.length() || 1, A = t.A, x = t.p.x, y = t.p.y, z = t.p.z; t.t += dt; const s = Math.min(A.vmax, s0 + A.pousse * dt); t.dir.copy(t.v).divideScalar(s0);
      if (t.t > .22) {
        if (t.trompe && t.trompe.t > t.trompe.vie) t.trompe = null; if (!t.trompe) for (const l of this.F) { if (l.t < .1 || l.a === t.a || (t.essai ??= new Set()).has(l.a.leurres * 1000 + l.a.id)) continue; const D = d1.copy(l.p).sub(t.p).length(); if (D < 650 && d1.dot(t.dir) / D > .8) { if (Math.random() < (l.a.joueur ? .97 : t.a.joueur ? .62 : A === ARMES.longue ? .72 : .85)) { t.trompe = l; if (t.cible === l.a) l.a.stats.esquives++; } else t.essai.add(l.a.leurres * 1000 + l.a.id); break; } } // un leurre est plus chaud qu'un moteur
        const c = t.trompe ?? (t.cible && !t.cible.mort ? t.cible : null); if (c) { const D = d1.copy(c.p).sub(t.p).length(); if (this.S.length && !t.trompe && this.S.some(q => q.p.distanceToSquared(c.p) < q.r * q.r * 1.4)) t.cible = null; d1.addScaledVector(c.v, D / s); if (t.a.genre === 'navire' && t.t < 1.2) d1.y += D * .4; d1.normalize(); const an = Math.acos(borne(t.dir.dot(d1), -1, 1)), max = A.g * G / s * dt * (t.t < .8 ? 2.4 : 1); if (an > 1e-5) t.dir.applyAxisAngle(axe.copy(t.dir).cross(d1).normalize(), Math.min(an, max)); }
      }
      t.v.copy(t.dir).multiplyScalar(s); t.p.addScaledVector(t.v, dt); let fin = null; const l = this.F.find(l => l.t > .1 && l.a !== t.a && l.p.distanceToSquared(t.p) < 60);
      if (l) { fin = 'leurre'; l.vie = 0; } else if (t.cible && !t.cible.mort && t.t > .2) { const o = t.cible, b = o.T.boite ? (dansNavire(o, t.p.x, t.p.y, t.p.z, 3) ? 0 : 1e9) : auSegment(x, y, z, t.p.x, t.p.y, t.p.z, o.p); if (b < 90) fin = o; }
      if (!fin) { const h = M.hauteur(t.p.x, t.p.z), b = M.bati(t.p.x, t.p.z); if (t.p.y < Math.max(0, h) || (b > 1 && t.p.y < h + b * .92)) fin = 'sol'; }
      if (fin || t.t > A.vie) { this.T.splice(i, 1); for (const c of [t.cible, t.a]) { const k = c?.menaces?.indexOf(t); if (k >= 0) c.menaces.splice(k, 1); } fx.boum(t, fin === 'sol' && M.eau(t.p.x, t.p.z), 1.6, fin === 'leurre'); if (fin?.T) this.degats(fin, A.deg * alea(.85, 1.12), t.a, { guide: 1, nom: 'missile' }, t.p); else if (fin === 'leurre' && t.cible) this.P.trompe?.(t.cible, t); } else fx.sillage(t, dt);
    }
    for (const o of this.P.vivants) if (o.menaces.length) for (let k = o.menaces.length - 1; k >= 0; k--) if (!this.T.includes(o.menaces[k]) || o.menaces[k].cible !== o) o.menaces.splice(k, 1);
  }
}
