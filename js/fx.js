// Ce qui se voit autour des engins : balles, fumée, explosions, épaves, cratères. La simulation appelle, ici on montre et on fait entendre.
import * as THREE from './three.js';
import { Particules, Tracantes, Lueurs } from './effets.js';
import { eclair } from './monde.js';
import { Crash } from './crash.js';
import { depart, impact, etincelles, roulage, fumigene, Traces } from './terre.js';
import { maille } from './formes.js';
import { matPeau, missile } from './appareils.js';
import { G, tombe } from './physique.js';
import { V, alea, hz, borne, doux, VOLANTS, AU_SOL } from './engins.js';

const R = Math.random, a1 = V(), a2 = V(), a3 = V(), AV = V(0, 0, -1), qr = new THREE.Quaternion();
const COUL = { 12.7: [9, 2.8, .7], 20: [9, 5.2, 2.2], 25: [8, 4.4, 1.5], 30: [8.5, 3.9, 1], 35: [15, 5.6, 1.4], 36: [14, 7, 2.4], 40: [9, 2.8, .7] }, VERT = [2.6, 13, 4];
const BLANC = [[.60, .55, .52], [.50, .46, .45]], GRIS = [[.44, .41, .39], [.40, .37, .36]], EAU = [[.70, .72, .72], [.80, .82, .84]], NOIR = [[.022, .019, .018], [.10, .09, .087]];

export class Effets {
  constructor(monde, cam, son, vues) {
    Object.assign(this, { monde, cam, son, vues, E: [], F: [], net: null }); const s = monde.scene; this.part = new Particules(s, 3400); this.trac = new Tracantes(s, 1700); this.lueurs = new Lueurs(s, 800); this.traces = new Traces(s); this.groupe = new THREE.Group(); s.add(this.groupe); this.gM = new Map(); this.rM = []; this.rR = [];
    this.cMoi = new Crash(this.part, this.trac, 3); this.cs = [0, 1, 2, 3].map(() => new Crash(this.part, this.trac, 1)); this.dca = { L: [], sites: null, obus: 1, sol: 2 };
  }
  vide() { this.part.L.length = 0; for (const c of [this.cMoi, ...this.cs]) c.vide(); for (const e of this.E) this.vues.rends(e.type, e.g); this.E.length = this.F.length = 0; for (const [, m] of this.gM) m.visible = false; this.gM.clear(); this.traces.vide(); this.dca.L.length = 0; eclair.f = 0; }
  prepare(rendu, types) { for (const t of types) this.cMoi.prepare(rendu, this.monde, this.cam, t); }
  D(p) { const c = this.cam, e = c.matrixWorld.elements, x = p.x - c.position.x, y = p.y - c.position.y, z = p.z - c.position.z, d = Math.hypot(x, y, z); this.son.cote = d > 1 ? (x * e[0] + y * e[1] + z * e[2]) / d : 0; return d; } // distance à l'oreille, et de quel côté ça vient

  /* ---------- Appels de la simulation ---------- */

  canon(o, p, dir, K) { const D = this.D(p); if (D < 900 && (K.cad < 20 || R() < .6)) { this.part.un(p, o.v, .05, [.9 * o.e, 1.8 * o.e], [[9, 5.5, 2], [6, 2, .5]], { feu: 1 }); if (D < 300 && R() < .25) eclair.allume(p, 420, [1, .62, .28], 14); if (AU_SOL.has(o.genre) && K.cal > 20 && R() < .35) this.part.un(p, a1.copy(dir).multiplyScalar(5), 1.1, [.35, 1.9], [[.36, .34, .33], [.42, .39, .38]], { a: .26, frein: 2.4, monte: .7 }); } if (K.cad < 20) this.son.coup(K.cal, D); }
  balleSol(b, eau, mur) { const D = this.D(b); if (D > 1600) return; const p = { x: b.x, y: Math.max(eau ? 0 : this.monde.hauteur(b.x, b.z), b.y), z: b.z }, e = b.cal / 30; if (eau) this.part.un(p, { x: 0, y: 11, z: 0 }, .7, [.6 * e, 3.4 * e], EAU, { a: .7, monte: -G }); else { this.part.un(p, { x: hz() * 2, y: 3 + 3 * R(), z: hz() * 2 }, .9 + R() * .5, [.5 * e, 2.6 * e], [[.22, .18, .14], [.30, .26, .22]], { a: .5, frein: 2 }); if (b.cal > 18 && R() < .5) this.part.un(p, { x: 0, y: 0, z: 0 }, .07, [.6 * e, 1.6 * e], [[9, 5, 2], [4, 1, .2]], { feu: 1 }); } if (D < 260) this.son.impact(D, eau ? 'eau' : 'terre'); }
  touche(p, o, ricoche, cal, dir) { const D = this.D(p); if (D < 2200) { const e = Math.min(1.6, cal / 26); this.part.un(p, { x: 0, y: 2, z: 0 }, .12, [.8 * e, 2.6 * e], [[10, 6, 2.4], [5, 1.4, .3]], { feu: 1 }); for (let i = 0; i < (D < 700 ? 5 : 1); i++) this.part.un(p, { x: hz() * 16 - dir.x * 9, y: 3 + 12 * R(), z: hz() * 16 - dir.z * 9 }, .35 + R() * .5, [.13, .04], [[13, 7, 2.6], [5, 1.4, .2]], { feu: 1, monte: -G }); if (!ricoche && VOLANTS.has(o.genre)) this.part.un(p, o.v, 1.2, [.7, 3], GRIS, { a: .5, frein: .6 }); } if (D < 300) this.son.impact(D, 'metal'); }
  depart(o, p, dir, cal) { const D = this.D(p); if (D < 1500) depart(this.part, p, dir.clone(), o.p.y, cal, this.net === o, o.joueur);
    else this.part.un(p, V(), .1, [2, 5], [[14, 9, 4], [8, 3, .7]], { feu: 1 }); this.son.canon(cal, D, o.joueur); }
  impact(p, dir, e, eau) { const D = this.D(p); if (eau) this.gerbe(p, 1.1 * e); else impact(this.part, p, dir.clone(), Math.max(0, this.monde.hauteur(p.x, p.z)), e); this.son.boum(D, .5 * e); this.secoue(p, .35 * e); }
  obusTouche(p, dir, o, ricoche, cal, a) { const D = this.D(p); if (a?.joueur && ricoche) this.dit?.(o); if (ricoche) { etincelles(this.part, p, dir.clone().negate(), 1.4); this.son.ricochet(D); } else { etincelles(this.part, p, dir.clone().negate(), 1.8); this.part.explosion(p, .34); this.son.boum(D, .55); } this.secoue(p, .4); }
  roquette(o, p, dir) { const D = this.D(p); this.son.missile(D, .6); if (D < 700) for (let i = 0; i < 5; i++) this.part.un(p, a1.copy(dir).multiplyScalar(-6 - 10 * R()).add(o.v), .5 + R() * .6, [.5, 2.4], BLANC, { a: .5, frein: 2 }); }
  missile(o, t) { const D = this.D(t.p); this.son.missile(D, 1); if (D < 900) { eclair.allume(t.p, 1500, [1, .62, .28], 8); for (let i = 0; i < 14; i++) this.part.un(t.p, a1.copy(t.dir).multiplyScalar(-6 - 14 * R()).addScaledVector(o.v, .6).add(a2.set(hz() * 3, hz() * 3, hz() * 3)), 1.2 + R() * 1.2, [.7, 4], BLANC, { a: .5, frein: 2.2, monte: .5 }); } }
  leurres(o) { const D = this.D(o.p); if (D < 900) this.son.leurre(D); }
  fumigene(o) { const v = this.vues.de(o); fumigene(this.part, v.g, o.p.y); this.son.leurre(this.D(o.p)); }
  affut(o, a, p, dir) { const D = this.D(p); if (D < 2600 && a.cal > 30) { this.part.un(p, { x: dir.x * 20, y: dir.y * 20, z: dir.z * 20 }, .12, [2, 5], [[10, 6, 2.4], [5, 1.6, .3]], { feu: 1 }); if (a.cal > 50) this.part.un(p, { x: dir.x * 9, y: dir.y * 9, z: dir.z * 9 }, 2.2, [1.4, 7], [[.38, .35, .34], [.44, .41, .40]], { a: .4, frein: 2, monte: 1 }); } else if (D < 1500 && R() < .4) this.part.un(p, { x: 0, y: 0, z: 0 }, .05, [.5, 1.1], [[9, 5.5, 2], [6, 2, .5]], { feu: 1 }); if (a.cal > 30) this.son.coup(a.cal, D); }
  flocon(p, sol, eau, cal) { const D = this.D(p); if (sol) { if (eau) this.gerbe(p, 1); else impact(this.part, p, V(0, -1, 0), p.y, 1.2); this.son.boum(D, .5); this.secoue(p, .4); return; } this.part.un(p, { x: 0, y: 0, z: 0 }, .12, [3, 9], [[10, 6, 2.4], [6, 2, .4]], { feu: 1 }); if (D < 3500) for (let i = 0; i < (cal > 100 ? 6 : 3); i++) this.part.un({ x: p.x + hz() * 6, y: p.y + hz() * 4, z: p.z + hz() * 6 }, { x: hz() * 3, y: R() * 2, z: hz() * 3 }, 2.6 + R() * 3, [1, 5 + R() * 6], [[.040, .034, .033], [.15, .13, .13]], { a: .72, frein: .5 }); if (D < 700) { this.son.flak(D); this.secoue(p, .18); } }
  gerbe(p, e) { for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = 2 + 5 * R(); this.part.un({ x: p.x, y: .3, z: p.z }, { x: Math.cos(a) * d, y: (12 + 16 * R()) * e, z: Math.sin(a) * d }, 1.8 + R(), [.9 * e, 4.4 * e], EAU, { a: .6, monte: -G, frein: .2 }); } }
  boum(s, eau, e, leurre = false) { const D = this.D(s.p), v = s.v; if (eau) this.gerbe(s.p, 1.2); else this.part.explosion(s.p, e, { x: v.x * .05, y: v.y * .05, z: v.z * .05 }); eclair.allume(s.p, 15000 * e, [1, .52, .20], 5); this.son.boum(D, .5 * e); this.secoue(s.p, .5 * e); }
  secoue(p, f) { const D = this.D(p); if (D < 260) this.choc = Math.max(this.choc ?? 0, f * (1 - D / 260)); }
  // Traînée d'un missile ou d'une roquette
  sillage(s, dt) { const guide = !!s.A.guide, e = guide ? 2 : 1.6, vit = s.v.length(), q = a1.copy(s.p).addScaledVector(s.v, -1.5 * e / vit), D = this.D(s.p); if (guide || s.t < 1.3) { this.lueurs.point(q, guide ? 2.4 : 1.9, [24, 12.5, 4.6]); this.lueurs.point(q, guide ? 11 : 7, [1.7, .72, .2]); } const pas = (guide ? 5.5 : 8) * (D < 700 ? 1 : D < 2200 ? 2.4 : 5); s.d = (s.d ?? 0) + vit * dt; while (s.d > pas) { s.d -= pas; const k = s.d / vit; this.part.un({ x: q.x - s.v.x * k + hz() * .3, y: q.y - s.v.y * k + hz() * .3, z: q.z - s.v.z * k + hz() * .3 }, { x: hz() * 1.3, y: hz() * 1.1, z: hz() * 1.3 }, 2.2 + R() * 1.4, [(guide ? .9 : .6) * (D < 700 ? 1 : 1.7), (guide ? 4.4 : 3) * (D < 700 ? 1 : 1.6)], guide ? BLANC : GRIS, { a: .62, frein: 1, monte: .4 }); } }

  /* ---------- Fin d'un engin ---------- */

  mort(o, auteur, arme, choc) {
    const { vues, monde } = this, v = vues.de(o), D = this.D(o.p), moi = o.joueur; if (o.genre === 'navire') { this.F.push({ p: o.p.clone().setY(6), t: 0, vie: 30, e: 1.6, o }); for (let i = 0; i < (o.type === 'vedette' ? 2 : 6); i++) this.apres(i * .55 + .1, () => { const q = o.point(hz() * 5, 6 + R() * 6, hz() * (o.T.boite[2] * .7)); this.part.explosion(q, 1.4 + R()); eclair.allume(q, 24000, [1, .52, .2], 5); this.son.boum(this.D(q), 1); }); return; }
    if (AU_SOL.has(o.genre)) { const plat = auteur ? a1.copy(o.p).sub(auteur.p).setY(0).normalize().clone() : o.f.clone().negate(); if (moi || D < 1500) { this.site(moi, o.p).detruit(monde, v.g, o.type, plat); this.son.boum(D, 1.3); this.secoue(o.p, 1); } else this.simple(o.p, 1); return; }
    if (choc) { this.ecrase(o.type, v.g, o.v, moi, o.p); return; } if (moi || D < 3200) { if (arme?.guide ? R() < .55 : R() < .22) { this.site(moi, o.p).eclate(monde, v.g, o.v, o.type); this.son.boum(D, 1.4); } else { const g = vues.prends(o.type); g.position.copy(v.g.position); g.quaternion.copy(v.g.quaternion); g.scale.copy(v.g.scale); if (g.userData.parts.train) g.userData.parts.train.visible = false; for (const f of g.userData.parts.flammes ?? []) f.visible = false; this.E.push({ type: o.type, g, p: o.p.clone(), v: o.v.clone(), w: V(hz() * .5, hz() * .7, (R() < .5 ? -1 : 1) * (1.2 + 2 * R())), t: 0, moi, f: 0, o }); this.part.explosion(o.p, 1.2, { x: o.v.x * .4, y: o.v.y * .4, z: o.v.z * .4 }); this.son.boum(D, .9); } } else this.simple(o.p, 1.4, true);
  }
  site(moi, p) { if (moi) return this.cMoi; return this.cs.find(c => !c.actif && !c.sites.length) ?? this.cs.slice().sort((a, b) => this.note(b) - this.note(a))[0]; } // sinon, recycle le lieu le plus loin et le plus vieux
  note(c) { return (c.q ? this.D(c.q) : 1e5) + c.t * 40; }
  ecrase(type, g, v, moi, p) { const D = this.D(p); if (moi || D < 1700) { if (v.length() < 25) v = v.clone().add(V(hz() * 14, -20, hz() * 14)); this.site(moi, p).lance(this.monde, g, v, type); this.son.boum(D, 1.8); this.secoue(p, 1.4); } else this.simple(p, 2); }
  simple(p, e, air = false) { const y = Math.max(0, this.monde.hauteur(p.x, p.z)), q = { x: p.x, y: air ? p.y : y + 2, z: p.z }; this.part.explosion(q, e); if (!air) { if (y > .5) this.part.terre({ x: p.x, y, z: p.z }, e * .8); this.F.push({ p: V(p.x, y, p.z), t: 0, vie: 26, e: e * .8 }); } eclair.allume(q, 20000 * e, [1, .5, .18], 5); this.son.boum(this.D(p), e); }
  apres(t, f) { (this.file ??= []).push([t, f]); }
  // Position de l'épave du joueur, pour la caméra
  epave() { const e = this.E.find(e => e.moi); return e ? e.p : this.cMoi.q ?? null; }

  /* ---------- Image ---------- */

  maj(P, dt, moi) {
    const { part, trac, lueurs, monde } = this, C = P.combat; trac.vide(); lueurs.vide(); if (this.file) for (let i = this.file.length - 1; i >= 0; i--) if ((this.file[i][0] -= dt) < 0) this.file.splice(i, 1)[0][1]();
    for (const b of C.B) { const k = Math.min(b.t, b.cal > 30 ? .026 : .019), c = b.a.type === 'tunguska' ? VERT : COUL[b.cal] ?? COUL[30]; a1.set(b.x - b.vx * k, b.y - b.vy * k, b.z - b.vz * k); a2.set(b.x, b.y, b.z); trac.trait(a1, a2, b.cal > 30 ? .20 : .15, c); }
    for (const s of C.O) { const c = s.a.joueur ? [14, 7.5, 2.2] : [14, 4.6, 1.4]; a1.copy(s.p).addScaledVector(s.v, -Math.min(.030, s.t)); trac.trait(a1, s.p, .08, c); if (s.av) trac.trait(a2.copy(s.av).lerp(s.p, .2), s.p, .16, c.map(x => x * .1)); lueurs.point(s.p, .55, c.map(x => x * 1.2)); }
    this.projectiles(C.T, 'm', 2); this.projectiles(C.R, 'r', 1.6);
    for (const l of C.F) { const b = Math.min(1, l.t * 12) * Math.min(1, (l.vie - l.t) * 1.6) * (.86 + .14 * Math.sin(l.t * 61 + l.s)); if (b <= 0) continue; const D = this.D(l.p); lueurs.point(l.p, 1.05, [22 * b, 15 * b, 8.5 * b]); lueurs.point(l.p, 5, [1.1 * b, .52 * b, .2 * b]); l.d += l.v.length() * dt + dt * 6; const pas = D < 900 ? 2.6 : 8; while (l.d > pas) { l.d -= pas; part.un({ x: l.p.x - l.v.x * dt * R(), y: l.p.y - l.v.y * dt * R(), z: l.p.z - l.v.z * dt * R() }, { x: l.v.x * .1 + hz() * .9, y: l.v.y * .1 + hz() * .6, z: l.v.z * .1 + hz() * .9 }, 2 + R() * 1.6, [.6, 3.7], BLANC, { a: .6, frein: 1.5, monte: .5 }); } }
    for (const s of C.S) { s.f = (s.f ?? 0) + dt * (s.t > 2 ? 9 : 0); while (s.f > 1) { s.f--; const a = R() * 6.28, r = s.r * Math.sqrt(R()) * .8; part.un({ x: s.p.x + Math.cos(a) * r, y: s.p.y - 3 + R() * 3, z: s.p.z + Math.sin(a) * r }, { x: hz() * 2, y: .6 + R(), z: hz() * 2 }, 4 + R() * 3, [2.4, 8], [[.52, .49, .47], [.56, .52, .50]], { a: .8, frein: 1.1, monte: .28 }); } }
    // fumée des engins touchés, poussière des chenilles et des réacteurs au roulage
    for (const o of P.vivants) { const D = this.D(o.p); if (o.vie < o.vieMax * .55 && D < 3200 && o.genre !== 'navire') { o.fu = (o.fu ?? 0) + dt * (D < 900 ? 22 : 8) * (1.4 - o.vie / o.vieMax); while (o.fu > 1) { o.fu--; const q = o.point(hz(), AU_SOL.has(o.genre) ? 1.7 : .5, AU_SOL.has(o.genre) ? 1.6 : 3.5, a1); part.fumee(q, o.v, AU_SOL.has(o.genre) ? .55 : 1 * o.e, 1 - o.vie / o.vieMax); if (o.vie < o.vieMax * .28 && R() < .5) part.flammeche(q, o.v, AU_SOL.has(o.genre) ? .5 : 1.1); } }
      if (AU_SOL.has(o.genre) && D < 380) roulage(part, this.vues.de(o).g, o.v, o.p.y, dt, borne(Math.abs(o.sr) / o.T.vmax, .1, .9), o.S ??= {}); else if (o.genre === 'navire' && o.vie < o.vieMax * .6 && D < 5000) { o.fu = (o.fu ?? 0) + dt * 9; while (o.fu > 1) { o.fu--; part.un(o.point(hz() * 3, 9, hz() * 20, a1), { x: o.v.x + 1, y: 7 + R() * 4, z: o.v.z }, 3.4 + R() * 2, [1.8, 10], NOIR, { temp: .8, froid: 4.2, a: .8, frein: .3, monte: 1 }); } }
      if (o.genre === 'avion' && o.roule && o.regime > .5 && D < 700) { o.fu = (o.fu ?? 0) + dt * 20; while (o.fu > 1) { o.fu--; part.un(o.point(hz() * 1.5, -o.T.sol + .5, 7 + R() * 5, a1), a2.copy(o.f).multiplyScalar(-14 - R() * 16).addScaledVector(o.r, hz() * 5).setY(.8 + R()), 1.4 + R() * 1.3, [1.1, 7], [[.40, .33, .28], [.50, .42, .37]], { a: .15, frein: 1.5, monte: .5 }); } }
      else if (o.genre === 'helico' && D < 400 && !o.posee) { const y = Math.max(0, monde.hauteur(o.p.x, o.p.z)), h = o.p.y - y; if (h < 26 && R() < dt * 30) { const a = R() * 6.28, r = 7 + R() * 5; part.un({ x: o.p.x + Math.cos(a) * r, y: y + .4, z: o.p.z + Math.sin(a) * r }, { x: Math.cos(a) * 12, y: .8, z: Math.sin(a) * 12 }, 1.4, [1.2, 5.5], y < .1 ? EAU : [[.34, .29, .24], [.44, .38, .33]], { a: .22 * (1 - h / 30), frein: 1.4 }); } } }
    if (moi && AU_SOL.has(moi.genre) && !moi.mort) this.traces.maj(moi.p, moi.f, 1.4, .5, (moi.dg + moi.dd) / 2, moi.p.y + (monde.nom === 'ville' ? .15 : 0));
    this.epaves(dt); this.feux(dt); for (const c of [this.cMoi, ...this.cs]) { c.maj(dt); if (c.actif && c.t > 38) c.suivant(); } this.guerre(dt); eclair.maj(dt); part.maj(dt, this.cam); trac.fin(); lueurs.fin();
  }
  // Dans les menus : seulement la guerre au loin
  ambiance(dt) { this.trac.vide(); this.lueurs.vide(); this.guerre(dt); eclair.maj(dt); this.part.maj(dt, this.cam); this.trac.fin(); this.lueurs.fin(); }
  projectiles(L, k, e) { const U = k === 'm' ? this.rM : this.rR; L.forEach((t, i) => { const m = U[i] ??= this.obus(k); m.visible = true; m.position.copy(t.p); m.quaternion.setFromUnitVectors(AV, a3.copy(t.v).normalize()); m.scale.setScalar(e); }); for (let i = L.length; i < U.length; i++) U[i].visible = false; }
  obus(k) { this.geos ??= {}; const g = this.geos[k] ??= maille(k === 'm' ? missile(2.9, .085, '#d9dad6') : missile(1.5, .07, '#5b5f52'), matPeau('f22')), m = g.clone(); m.frustumCulled = false; this.groupe.add(m); return m; }
  epaves(dt) { // l'appareil abattu tombe en brûlant, puis s'écrase
    for (let i = this.E.length - 1; i >= 0; i--) { const e = this.E[i], { p, v, g } = e; e.t += dt; tombe(p, v, dt, 130); qr.setFromAxisAngle(a1.copy(e.w).normalize(), e.w.length() * dt); g.quaternion.multiply(qr); e.w.z *= 1 + .25 * dt; g.position.copy(p); g.updateMatrixWorld(true); const D = this.D(p); e.f += dt * (D < 900 ? 60 : 22); while (e.f > 1) { e.f--; const q = a2.copy(p).addScaledVector(v, -dt * R()); q.x += hz(); q.z += hz(); this.part.fumee(q, v, 1.5 * g.scale.x * .75, 1); if (R() < .7) this.part.flammeche(q, v, 1.6); }
      const y = Math.max(0, this.monde.hauteur(p.x, p.z)), b = this.monde.ville?.bati(p.x, p.z) ?? 0; if (p.y < y + b * .9 + 1.5 || e.t > 16) { this.E.splice(i, 1); this.ecrase(e.type, g, v, e.moi, p); this.vues.rends(e.type, g); } }
  }
  feux(dt) { for (let i = this.F.length - 1; i >= 0; i--) { const f = this.F[i]; f.t += dt; if (f.t > f.vie) { this.F.splice(i, 1); continue; } const D = this.D(f.p); if (D > 6000) continue; if (f.o) f.p.copy(f.o.point(0, 6, 4, a1)).setY(Math.max(1, 7 - f.t * .5)); f.f = (f.f ?? 0) + dt * (D < 1500 ? 11 : 5) * (1 - f.t / f.vie * .7); while (f.f > 1) { f.f--; this.part.un({ x: f.p.x + hz() * 3 * f.e, y: f.p.y + .5, z: f.p.z + hz() * 3 * f.e }, { x: 1.4, y: 5 + R() * 5, z: -.6 }, 3.2 + R() * 2.4, [1.6 * f.e, 9 * f.e], NOIR, { temp: .9, froid: 3.6, a: .82, frein: .3, monte: 1.2 }); } } }
  // Bruit de fond de la guerre au loin : traçantes et explosions qui ne blessent personne
  guerre(dt) {
    if (this.monde.nom !== 'ville') return; const Z = this.dca; Z.sites ??= [[-2450, -620], [-420, -900], [-1850, 620], [900, 420], [150, 1350], [-3300, -250]].map(([x, z], i) => ({ x, z, t: i * .9, n: 0, a: i * 2.1 }));
    for (const c of Z.sites) { c.t -= dt; c.a += dt * .22; if (c.t < 0) { if (c.n <= 0) c.n = 12 + R() * 12 | 0; c.n--; c.t = c.n > 0 ? .09 : 3 + R() * 6; const e = .62 + .3 * Math.sin(c.a * 1.7), d = V(Math.cos(c.a) * Math.cos(e), Math.sin(e), Math.sin(c.a) * Math.cos(e)); Z.L.push({ p: V(c.x, 22, c.z), v: d.multiplyScalar(430).add(V(hz() * 4, 0, hz() * 4)), t: 0 }); } }
    for (let i = Z.L.length - 1; i >= 0; i--) { const b = Z.L[i]; b.t += dt; if (b.t > 3.6) { Z.L.splice(i, 1); continue; } b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); const k = Math.min(1, (3.6 - b.t) * 1.4); this.trac.trait(a1.copy(b.p).addScaledVector(b.v, -.05), b.p, .34, [9 * k, 2.1 * k, .5 * k]); }
    Z.sol -= dt; if (Z.sol < 0) { Z.sol = alea(3, 8); const a = R() * 6.28, d = alea(1100, 2600), p = V(this.cam.position.x + Math.cos(a) * d, 0, this.cam.position.z + Math.sin(a) * d), y = this.monde.hauteur(p.x, p.z); if (y > 3) { p.y = y + 4; this.part.explosion(p, 1.6); eclair.allume(p, 15000, [1, .5, .18], 5); this.son.boum(d, .8); } }
  }
}
