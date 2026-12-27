// La visée du joueur et sa caméra. La souris déplace un point de visée ; la caméra regarde dans cet axe, l'engin suit.
import * as THREE from './three.js';
import { V, borne, doux, tourAngle, VOLANTS, AU_SOL } from './engins.js';
import { avance } from './ia.js';
import { G } from './physique.js';

const HAUT = V(0, 1, 0), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), a = V(), b = V(), c = V(), w = V(), z = V();
const SITE = { helico: [-1.2, .8], char: [-.34, .58], dca: [-.26, 1.4] }, RECUL = { m24: 10.5, tiger: 12, leclerc: 13, gepard: 12.5, tunguska: 13 }, LUNETTE = { m24: 9, tiger: 7.2, leclerc: 5.6, gepard: 24, tunguska: 24 };

export class Regard {
  constructor(cam) { this.cam = cam; this.d = V(0, 0, -1); this.f = V(0, 0, -1); this.u = V(0, 1, 0); this.r = V(1, 0, 0); this.q = new THREE.Quaternion(); this.lacet = this.site = 0; this.vue = 0; this.zoom = 0; this.fov = 60; this.sl = 0; this.cote = 0; this.L = this.H = 1; this.p = V(); this.vers = V(); this.D = 800; this.im = V(); this.lead = V(); this.az = 0; }
  taille(l, h) { this.L = l; this.H = h; }
  // Nouvelle vie : on vise droit devant
  place(o) { this.anc = this.haut = null; this.boucle = false; this.ca = undefined; this.az = this.el = 0; this.d.copy(o.f); if (o.genre === 'avion' && o.roule) this.d.setY(.012).normalize(); this.lacet = Math.atan2(this.d.z, this.d.x); this.site = Math.asin(borne(this.d.y, -1, 1)); this.u.copy(HAUT); this.axes(1); this.sl = o.s; this.zoom = 0; this.cote = 0; this.neuf = true; }
  axes(k) { a.copy(this.d); b.copy(this.haut ?? (Math.abs(a.y) > .9 ? this.u : HAUT)); c.copy(a).cross(b).normalize(); b.copy(c).cross(a); M4.makeBasis(c, b, w.copy(a).negate()); Q.setFromRotationMatrix(M4); if (k >= 1) this.q.copy(Q); else this.q.slerp(Q, k); this.r.set(1, 0, 0).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); this.f.set(0, 0, -1).applyQuaternion(this.q); }
  tourne(o, x, y) {
    this.haut = null; this.boucle = false;    const k = this.zoom > .5 ? this.fov / 60 : 1; x *= k; y *= k;
    if (o.genre === 'avion') { this.d.applyAxisAngle(this.u, -x).applyAxisAngle(this.r, y).normalize(); if (o.roule && this.d.y < -.05) { this.d.y = -.05; this.d.normalize(); } return; } // autour des axes de la caméra : un looping complet est possible
    this.lacet += x; this.site = borne(this.site + y, ...SITE[o.genre]); const C = Math.cos(this.site); this.d.set(C * Math.cos(this.lacet), Math.sin(this.site), C * Math.sin(this.lacet));
  }
  // Manette, en avion : le stick gauche donne des ordres à l'appareil, et à lui seul. Le viseur, c'est le nez de l'avion.
  // La caméra le suit par derrière avec un peu de retard. lead : point d'avance, vers lequel le nez glisse un peu quand il en est tout près
  pilote(o, x, y, lead = null) {
    const c = o.cmd; this.d.copy(o.f); (c.axe ??= V()).copy(o.f); const Y = Math.abs(y), X = Math.abs(x); this.boucle = !o.roule && (this.boucle ? Y > .35 && X < .7 : Y > .6 && X < .4 && Math.abs(o.f.y) > .72); // looping : le manche agit dans le repère de l'avion, et la caméra passe la tête en bas avec lui
    const amp = o.roule ? .5 : borne(.5 * Math.min(o.T.g, (o.s / o.T.vs) ** 2) * G / Math.max(40, o.s), .13, .62); // tout le débattement du stick sert : à fond, l'avion tourne au plus serré
    c.vise.copy(o.f).applyAxisAngle(this.boucle ? o.u : this.u, -x * amp).applyAxisAngle(this.boucle ? o.r : this.r, y * amp); this.haut = this.boucle ? o.u : null;
    if (!o.roule && o.tv < 4 && Y < .12 && o.f.y < .15) c.vise.y += .05; // juste après l'envol, l'avion prend de la hauteur si on ne touche à rien
    else if (!o.roule && Y < .12 && o.f.y > 0) c.vise.y -= .13 * doux((2.4 * o.T.vs - o.s) / (1.2 * o.T.vs)) * Math.min(1, o.f.y * 6); // manche lâché et trop lent : le nez redescend tout seul, avant le décrochage
    if (lead && !o.roule) { const an = Math.acos(borne(o.f.dot(lead), -1, 1)); if (an < .10) c.vise.addScaledVector(w.copy(lead).sub(o.f), .6 * (1 - an / .10) * (1 - .5 * Math.max(Math.abs(x), Math.abs(y)))); } c.vise.normalize(); this.lacet = Math.atan2(o.f.z, o.f.x); this.site = Math.asin(borne(o.f.y, -1, 1)); this.suiveuse = true;
  }
  // Manette, en hélicoptère : la caméra tourne avec l'appareil ; pendant un virage, elle revient derrière lui
  accompagne(o, dt, virage) { if (this.ca !== undefined) { this.lacet += tourAngle(o.ca - this.ca); if (virage) this.lacet += tourAngle(o.ca - this.lacet) * (1 - Math.exp(-dt * 1.1)); } this.ca = o.ca; }
  // Caméra derrière l'engin. choc : tremblement ; reg : regard sur le côté [x, y] ; lunette : zoom de tir demandé
  suit(o, M, dt, { choc = 0, reg = [0, 0], lunette = false, t = 0 } = {}) {
    const { cam, L, H } = this, sol = AU_SOL.has(o.genre), av = o.genre === 'avion', etroit = L < 760; this.axes(this.neuf ? 1 : 1 - Math.exp(-dt * (av ? this.suiveuse ? 4.6 : 11 : 26))); this.suiveuse = false; this.neuf = false; this.zoom += ((sol && lunette ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 16)); const zo = this.zoom > .5; this.cache = false; let fov;
    this.az += (borne(reg[0], -1, 1) * 2.95 - this.az) * Math.min(1, dt * 6); this.el = (this.el ?? 0) + (borne(reg[1], -1, 1) * 1.05 - (this.el ?? 0)) * Math.min(1, dt * 6); const f = a.copy(this.f), u = b.copy(this.u), r = c.copy(this.r); if (av && (Math.abs(this.az) > .01 || Math.abs(this.el) > .01)) { f.applyAxisAngle(u, -this.az).applyAxisAngle(r.applyAxisAngle(u, -this.az), -this.el); u.copy(r).cross(f); }
    if (zo) { const C = Math.hypot(this.d.x, this.d.z) || 1; this.p.copy(o.p).addScaledVector(o.u, o.T.axe + .28); this.p.x += this.d.x / C * 1.3; this.p.z += this.d.z / C * 1.3; fov = LUNETTE[o.type] * (etroit ? 1.35 : 1); this.cache = true; }
    else if (this.vue === 1) { this.cache = true; if (av || o.genre === 'helico') o.point(0, av ? .7 : -.2, -o.T.rayon * (av ? .95 : .8), this.p); else this.p.copy(o.p).addScaledVector(o.u, o.T.axe + 1.1); fov = etroit ? 78 : 68; }
    else if (sol) { const dca = o.genre === 'dca'; w.copy(o.p).setY(o.p.y + (dca ? 5.4 : 3.5)).addScaledVector(r, dca ? 0 : etroit ? .8 : 2.2); z.copy(f); if (z.y > 0) z.y *= dca ? 0 : .35; z.normalize(); this.recule(w, z, RECUL[o.type] * (etroit ? 1.2 : 1), M, .8); fov = etroit ? 72 : dca ? 62 : 56; }
    else { const e = o.e, lg = o.type === 'sr71' ? 1.4 : 1; this.sl += (o.s - this.sl) * Math.min(1, dt * 1.6); const el = borne((o.s - this.sl) * .16, -3, 7); w.copy(o.p).addScaledVector(u, (av ? 5.1 : 5) * e * lg); this.recule(w, f, ((av ? 24.5 : 26) * e * lg + el) * (etroit ? 1.15 : 1), M, 1.6); fov = (etroit ? 74 : av ? 58 : 56) + (av ? 9 * doux(o.s / (o.T.vmax * 1.1)) + (o.pc ? 3 : 0) : 0); }
    if (choc > .002) { const k = choc * (zo ? .05 : sol ? .28 : .6); this.p.x += k * Math.sin(t * 61); this.p.y += k * Math.sin(t * 53 + 1); this.p.z += k * Math.sin(t * 47 + 2); }
    this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 13)); cam.position.copy(this.p); cam.quaternion.setFromRotationMatrix(M4.makeBasis(r, u, w.copy(f).negate())); this.lentille(this.fov);
  }
  // Recule depuis un point, sans traverser le sol ni un immeuble
  recule(p, f, d, M, marge) { let k = d; for (let i = 1; i <= 8; i++) { const s = d * i / 8, x = p.x - f.x * s, y = p.y - f.y * s, q = p.z - f.z * s, h = M.sol(x, q), i2 = M.bati(x, q); if (y < h + marge || (i2 > 1 && y < h + i2 * .92 + .5)) { k = d * (i - 1) / 8; break; } } this.kr = this.kr === undefined ? k : k < this.kr ? k : this.kr + (k - this.kr) * .08; if (this.kr > d) this.kr = d; this.p.copy(p).addScaledVector(f, -this.kr); const h = M.sol(this.p.x, this.p.z); if (this.p.y < h + marge) this.p.y = h + marge; }
  lentille(fov, pres = .9, dx = 0, dy = 0) { const { cam, L, H } = this; cam.fov = fov; cam.near = pres; cam.aspect = L / H; if (dx || dy) cam.setViewOffset(L, H, -dx * L, -dy * H, L, H); else cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
  // Plan fixe ou glissant vers un point : menus, mort, fin de partie
  // ancre : cible mobile, que la caméra accompagne sans retard
  plan(p, vers, fov, dt = 1e3, vite = 3, dx = 0, dy = 0, ancre = null) { const k = 1 - Math.exp(-dt * vite); if (ancre) { if (this.anc) { w.copy(ancre).sub(this.anc); if (w.length() < 40) { this.p.add(w); this.vers.add(w); } } (this.anc ??= V()).copy(ancre); } else this.anc = null; this.p.lerp(p, k); this.vers.lerp(vers, k); this.cam.position.copy(this.p); this.cam.up.copy(HAUT); this.cam.lookAt(this.vers); this.fov += (fov - this.fov) * k; this.lentille(this.fov, .9, dx, dy); }

  /* ---------- Ce qu'il y a sous le viseur ---------- */

  // Distance du premier obstacle dans l'axe de visée
  sonde(o, P, max = 3000) {
    const p = this.cam.position, d = this.d, M = P.M; let D = max; for (const e of P.vivants) { if (e === o) continue; w.copy(e.p).sub(p); w.y += AU_SOL.has(e.genre) ? 1.2 : e.genre === 'navire' ? 5 : 0; const k = w.dot(d); if (k < 6 || k > D) continue; const R = e.T.boite ? 14 : e.T.rayon * (VOLANTS.has(e.genre) ? 1.7 : 1.1); if (w.lengthSq() - k * k < R * R) D = k; }
    const sous = t => { const x = p.x + d.x * t, q = p.z + d.z * t, y = p.y + d.y * t; if (y > 1300) return false; const h = M.sol(x, q); return y < h || y < h + M.bati(x, q) * .92; }; let t = 5, av = 5; while (t < D) { if (sous(t)) { let lo = av, hi = t; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (sous(m)) hi = m; else lo = m; } return hi; } av = t; const y = p.y + d.y * t; t += y > 160 && d.y > -.02 ? 60 : y > 160 ? Math.max(5, (y - 150) * .5) : 3.5 + t * .008; } return D;
  }
  // Direction à donner au canon pour que le coup parte vers le point visé, malgré l'écart entre la caméra et le tube
  ordonne(o, P, cible) {
    if (o.genre === 'avion') { o.cmd.vise.copy(this.d); return; } let D = this.sonde(o, P, o.genre === 'dca' ? 4000 : 3000); const p = this.cam.position; if (cible && !cible.mort) { w.copy(cible.p).sub(p); const k = w.length(); if (w.dot(this.d) / k > .95 && (VOLANTS.has(cible.genre) || D > k)) D = Math.max(40, k); } this.D += (D - this.D) * (Math.abs(D - this.D) > 300 ? 1 : .35);
    a.copy(p).addScaledVector(this.d, this.D); if (AU_SOL.has(o.genre)) b.copy(o.p).addScaledVector(o.u, o.T.axe); else o.point(...o.T.canon.p, b); o.cmd.vise.copy(a).sub(b).normalize();
  }
  // Point d'avance : où tirer pour toucher la cible, gravité et vitesses comprises. Rend sa distance, ou 0
  devance(o, cible, combat, out) {
    if (!cible || cible.mort) return 0; const obus = o.T.obus?.types[o.iObus], K = obus ? null : o.T.canon; if (!obus && !K) return 0; const D = cible.p.distanceTo(o.p); if (D > (K ? K.portee * 1.25 : 2600)) return 0;
    if (obus) { avance(o, cible, obus.v, this.lead, combat.bouche(o), z.set(0, 0, 0)); out.copy(combat.bouche(o)).addScaledVector(this.lead, D); } else { const p = combat.bouche(o); avance(o, cible, K.v, this.lead, p); out.copy(p).addScaledVector(this.lead, D); } return D;
  }
  // Où tombera l'obus ou la roquette si on tire maintenant. Rend la distance, ou 0
  chute(P, o, p, v, max = 6, pousse = null) {
    const M = P.M, q = a.copy(p), u = b.copy(v); for (let t = 0; t < max; t += .02) { if (pousse && t < 1.1 && u.length() < pousse.vmax) u.addScaledVector(pousse.dir, pousse.a * .02); u.y -= G * .02; const n = Math.max(1, Math.ceil(u.length() * .02 / 5)); for (let k = 0; k < n; k++) { q.addScaledVector(u, .02 / n); const h = M.hauteur(q.x, q.z), bt = M.bati(q.x, q.z); if (q.y < Math.max(0, h) || (bt > 1.2 && q.y < h + bt * .92)) { this.im.copy(q); return q.distanceTo(p); } for (const e of P.vivants) if (e !== o && Math.abs(e.p.x - q.x) < 9 && e.p.distanceToSquared(q) < (e.T.boite ? 100 : 9)) { this.im.copy(q); return q.distanceTo(p); } } } this.im.copy(q); return 0;
  }
}
