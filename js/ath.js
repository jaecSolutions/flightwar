// L'affichage tête haute pendant la manche : cibles, point d'avance, viseur, menaces, lunette, radar.
import * as THREE from './three.js';
import { V, borne, doux, tourAngle, VOLANTS, AU_SOL, ARMES } from './engins.js';
import { FICHES } from './appareils.js';
import { BATEAUX } from './bateaux.js';
import { G } from './physique.js';
import { radar, km } from './hud.js';
import { DEMI } from './relief.js';

const a = V(), b = V(), v = V(), nez = V();
const TAILLE = { char: 5.4, dca: 5.6 }, PORTEE = { avion: 4500, helico: 3200, char: 1100, dca: 4200 };
export const nomDe = o => o.genre === 'navire' ? BATEAUX[o.type].court + ' ' + o.nom : o.nom;
export const nb = n => Math.round(n).toLocaleString('fr-CA').replace(/\u202f/g, '\u00a0');
export const capDe = d => (Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360;

export class Ath {
  constructor(hud, cam, regard) { Object.assign(this, { hud, cam, regard }); this.L = this.H = 1; this.vus = new Map(); this.marque = 0; this.tv = 0; }
  taille(l, h) { this.L = l; this.H = h; }
  projette(p) { v.copy(p).project(this.cam); const devant = v.z < 1; return { x: (v.x * .5 + .5) * this.L, y: (.5 - v.y * .5) * this.H, devant, dedans: devant && Math.abs(v.x) < .95 && Math.abs(v.y) < .90, a: devant ? Math.atan2(-v.y, v.x) : Math.atan2(v.y, -v.x) }; }
  // Qui le joueur peut voir : ni relief, ni immeuble, ni fumigène entre les deux. Un ennemi perdu de vue reste affiché deux secondes
  regarde(P, dt) {
    const moi = P.moi; this.i = (this.i ?? 0); const L = P.tous, n = Math.max(1, Math.ceil(L.length * dt * 4)); for (let k = 0; k < n; k++) { const e = L[this.i++ % L.length]; if (e === moi || e.mort) { this.vus.delete(e); continue; } const D = e.p.distanceTo(moi.p), sol = AU_SOL.has(e.genre), pres = D < (sol ? AU_SOL.has(moi.genre) ? 1400 : 2600 : e.genre === 'navire' ? 6000 : 7000), ami = !P.ennemis(moi, e);
      if (ami || (moi.T.capteurs && D < 5000) || (pres && P.combat.visible(a.copy(moi.p).setY(moi.p.y + 2.4), b.copy(e.p).setY(e.p.y + (sol ? 1.8 : e.genre === 'navire' ? 8 : 0))))) this.vus.set(e, P.t); }
  }
  vu(e, t) { const q = this.vus.get(e); return q !== undefined && t - q < 2 && !e.mort; }
  // Choix de la cible : la plus proche du viseur. sauf : ennemis déjà passés en revue avec la touche T
  choisis(P, sauf) {
    const moi = P.moi, d = this.regard.d; let m = null, s = 1e9; for (const e of P.vivants) { if (e === moi || !P.ennemis(moi, e) || !this.vu(e, P.t) || sauf?.has(e)) continue; const D = a.copy(e.p).sub(moi.p).length(), an = Math.acos(borne(a.dot(d) / D, -1, 1)); const vole = VOLANTS.has(e.genre); if (D > (moi.genre === 'char' ? vole ? 850 : 2200 : 7000)) continue; const gout = moi.genre === 'dca' ? vole ? 0 : 900 : moi.genre === 'char' ? vole ? 1500 : 0 : moi.arme?.k === 'roquettes' ? vole ? 500 : 0 : vole ? 0 : 500, n = an * 3000 + D * .45 + gout; if (n < s) { s = n; m = e; } } return m;
  }
  dessine(P, { t, cible, carte, pistes, lunette, dt }) {
    const { hud, regard, cam, L, H } = this, moi = P.moi, k = hud.k, d = regard.d, sol = AU_SOL.has(moi.genre), av = moi.genre === 'avion', combat = P.combat; if (this.marque > 0) this.marque -= dt * 3;
    const yc = 74 * k + (L < 560 ? 78 : L < 900 ? 30 : 0); if (lunette) hud.lunette(regard.fov, moi.T.obus ? moi.T.obus.types[moi.iObus].v : moi.T.canon.v, !!moi.T.obus); hud.cap(capDe(d), yc);
    // engins visibles : la cible choisie en détail, les autres d'un signe
    const pris = [], C = []; for (const e of P.vivants) { if (e === moi || !this.vu(e, P.t)) continue; const ami = !P.ennemis(moi, e), D = e.p.distanceTo(moi.p); if ((ami && D > 3000) || (moi.genre === 'char' && e !== cible && D > (VOLANTS.has(e.genre) ? 2400 : 1500))) continue; C.push({ e, D, ami }); } C.sort((x, y) => x.D - y.D); let fl = 0; const rang = C.slice(0, 16); if (cible && !rang.some(c => c.e === cible)) { const c = C.find(c => c.e === cible); if (c) rang.push(c); }
    for (let i = rang.length - 1; i >= 0; i--) { const { e, D, ami } = rang[i], h = AU_SOL.has(e.genre) ? 1.4 : e.genre === 'navire' ? 6 : 0, q = this.projette(a.copy(e.p).setY(e.p.y + h)), ch = e === cible; if (lunette && Math.hypot(q.x - L / 2, q.y - H / 2) > Math.min(H, L) * .46) continue;
      if (q.dedans) { const taille = TAILLE[e.genre] ?? (e.genre === 'navire' ? e.T.boite[2] * .8 : 11 * e.e), r = Math.min(90, taille / D / Math.tan(cam.fov * Math.PI / 360) * H / 2 * 1.15); hud.cible({ nom: nomDe(e), app: (FICHES[e.type] ?? BATEAUX[e.type]).nom, helico: e.genre === 'helico', sol: AU_SOL.has(e.genre), bateau: e.genre === 'navire', x: q.x, y: q.y, d: D, r, vie: e.vie / e.vieMax, choisie: ch, verrou: ch ? moi.verrou : 0, ami }); }
      else if (!ami && !lunette && (ch || (D < 2600 && VOLANTS.has(e.genre) && fl++ < 2))) hud.bord(q.a, D, ch ? '#ffc629' : undefined, pris); }
    // viseur, point d'avance, point d'impact
    const aim = this.projette(a.copy(sol || moi.genre === 'helico' ? cam.position : moi.p).addScaledVector(d, sol || moi.genre === 'helico' ? Math.max(60, regard.D) : 2500)); this.aim = aim; let marque = null;
    if (moi.T.obus) { if (!(this.ti > t)) { this.ti = t + .045; const A = moi.T.obus.types[moi.iObus]; this.di = regard.chute(P, moi, combat.bouche(moi), b.copy(moi.tube).multiplyScalar(A.v)); } marque = this.projette(regard.im); }
    else if (av) marque = this.projette(a.copy(moi.p).addScaledVector(moi.f, 2500)); else marque = this.projette(a.copy(combat.bouche(moi)).addScaledVector(moi.tube, Math.max(60, regard.D)));
    const roq = moi.arme?.k === 'roquettes' && !moi.roule; if (roq) { if (!(this.tr > t)) { this.tr = t + .06; const A = moi.arme.A, ax = d.dot(moi.f) > (av ? .985 : .955) ? d : moi.f; this.dr = regard.chute(P, moi, moi.p, b.copy(ax).multiplyScalar(A.v * .35).add(moi.v), 5, { dir: ax.clone(), a: A.pousse, vmax: A.vmax }); (this.ir ??= V()).copy(regard.im); } if (this.dr) { const q = this.projette(this.ir); if (q.dedans) hud.roquettes(q.x, q.y); } }
    if (!moi.roule && cible && this.vu(cible, P.t)) { const D = regard.devance(moi, cible, combat, b); if (D) { const q = this.projette(b), e = this.projette(a.copy(cible.p).setY(cible.p.y + (AU_SOL.has(cible.genre) ? 1.2 : cible.genre === 'navire' ? 5 : 0))); this.lead = q.dedans ? q : null; if (q.dedans && e.devant) hud.avance(e.x, e.y, q.x, q.y); } else this.lead = null; } else this.lead = null;
    if (!lunette) { if (aim.devant) hud.viseur(aim.x, aim.y, marque.devant ? marque.x : aim.x, marque.devant ? marque.y : aim.y); } else { if (Math.hypot(marque.x - L / 2, marque.y - H / 2) > 5 * k && marque.dedans && !moi.T.obus) hud.viseur(marque.x, marque.y, marque.x, marque.y); hud.texte(km(regard.D), L / 2 + 62 * k, H / 2 - 20 * k, { s: 17, mono: true, a: 'left' }); if (moi.T.obus && moi.ecart > .004) { const q = this.projette(a.copy(combat.bouche(moi)).addScaledVector(moi.tube, regard.D)); if (q.dedans) hud.trait(x => x.arc(q.x, q.y, 7 * k, 0, 6.283), '#ffc629', 2); } }
    if (this.marque > 0 && aim.devant) hud.touche(aim.x, aim.y, this.marque, this.tue);
    if (moi.T.obus && !lunette) { const R = moi.T.obus.recharge, q = 1 - borne(moi.charge / R, 0, 1); if (q < 1) hud.trait(x => x.arc(aim.x, aim.y, 27 * k, -Math.PI / 2, -Math.PI / 2 + 6.283 * q), '#ffc629', 3); }
    if (moi.genre === 'char' && !cible && !lunette) { let m = null, s = 1e9; for (const e of P.vivants) if (AU_SOL.has(e.genre) && P.ennemis(moi, e)) { const D = e.p.distanceTo(moi.p); if (D < s) { s = D; m = e; } } if (m) { const q = this.projette(a.copy(m.p).setY(m.p.y + 2)); if (q.dedans) { hud.trait(x => { const r = 7 * k; x.moveTo(q.x - r, q.y - 26 * k); x.lineTo(q.x, q.y - 18 * k); x.lineTo(q.x + r, q.y - 26 * k); }, '#fbfaf4', 2.4); hud.texte(km(s), q.x, q.y - 38 * k, { s: 13, mono: true }); } else hud.bord(q.a, s, '#fbfaf4', pris); } } // aucun ennemi en vue : vers le char le plus proche
    // projectiles qui arrivent
    let pm = 1e9; for (const m of moi.menaces) { const D = m.p.distanceTo(moi.p); pm = Math.min(pm, D); const q = this.projette(m.p); if (q.dedans) hud.projectile(q.x, q.y, D, 'Missile', t); else hud.menace(q.a, D, t); } for (const r of combat.R) if (r.a !== moi && P.ennemis(r.a, moi)) { const D = r.p.distanceTo(moi.p); if (D < 700) { const q = this.projette(r.p); if (q.dedans) hud.projectile(q.x, q.y, D, '', t); } } this.menace = pm;
    if (av && moi.roule) for (const p of pistes) { if (p === moi.piste) continue; const q = this.projette(a.set(p.x, P.M.sol(p.x, p.z) + 2, p.z).add(b.set(Math.cos(p.a), 0, Math.sin(p.a)).multiplyScalar(-p.sens * (p.l - 150)))); if (q.dedans) hud.panneau('Piste ' + p.n, q.x, q.y); }
  }
  radar(cv, P, carte, cible, t, pistes) {
    if (!cv.offsetParent) return; const moi = P.moi, d = this.regard.d, pts = []; for (const e of P.vivants) { if (e === moi) continue; const vole = VOLANTS.has(e.genre), D = Math.hypot(e.p.x - moi.p.x, e.p.z - moi.p.z), port = PORTEE[moi.genre]; if (D > port * 1.5 && e !== cible) continue; const entendu = !vole && !this.vu(e, P.t) && P.ennemis(moi, e); if (entendu && !(AU_SOL.has(e.genre) && AU_SOL.has(moi.genre) && D < 950)) continue; /* moteur entendu tout près : un point pâle */ if (vole && moi.genre === 'char' && D > port) continue; pts.push({ x: e.p.x, z: e.p.z, helico: e.genre === 'helico', sol: AU_SOL.has(e.genre), bateau: e.genre === 'navire', choisie: e === cible, pale: entendu, ami: !P.ennemis(moi, e), cap: Math.atan2(e.f.x, -e.f.z) }); }
    radar(cv, carte, moi.p, Math.atan2(d.x, -d.z), pts, PORTEE[moi.genre], t, DEMI, moi.genre === 'char' ? null : pistes);
  }
}
