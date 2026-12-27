// Données et physique des engins : avions, hélicoptères, chars, antiaériens, bateaux.
// Ni DOM ni affichage ici : une manche entière tourne aussi hors du navigateur. Unités : mètres, secondes, radians.
import * as THREE from './three.js';
import { G } from './physique.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const borne = (v, a, b) => Math.min(b, Math.max(a, v)), doux = x => { x = borne(x, 0, 1); return x * x * (3 - 2 * x); };
export const tourAngle = d => d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
export const alea = (a, b) => a + Math.random() * (b - a), hz = () => (Math.random() - .5) * 2;

/* ---------- Armes ---------- */

// cone : demi-angle du verrouillage. verrou : secondes pour verrouiller. recharge : secondes pour récupérer une munition
export const ARMES = {
  courte: { nom: 'Courte portée', ico: 'missile', guide: true, portee: 2800, cone: .20, verrou: 1.1, deg: 130, vmax: 660, pousse: 420, g: 32, vie: 8, recharge: 16, cad: .5 },
  longue: { nom: 'Longue portée', ico: 'missile', guide: true, portee: 6500, cone: .27, verrou: 2.1, deg: 150, vmax: 920, pousse: 380, g: 21, vie: 13, recharge: 22, cad: .7 },
  air: { nom: 'Air-air', ico: 'missile', guide: true, portee: 3200, cone: .30, verrou: 1.3, deg: 120, vmax: 640, pousse: 460, g: 30, vie: 8, recharge: 18, cad: .6 },
  solair: { nom: 'Missiles', ico: 'missile', guide: true, portee: 4500, cone: .24, verrou: 1.5, deg: 120, vmax: 820, pousse: 520, g: 27, vie: 9, recharge: 15, cad: .8 },
  roquettes: { nom: 'Roquettes', ico: 'roquette', deg: 52, rayon: 10, pen: 170, v: 420, pousse: 260, vmax: 640, vie: 5, recharge: 1.5, cad: .13 },
  mitrailleuse: { nom: 'Mitrailleuse', ico: 'canon', mitraille: { cal: 12.7, cad: 10, v: 890, deg: 2.4, disp: .004, portee: 1000 }, recharge: .25 },
  perforant: { nom: 'Perforant 35', ico: 'obus', mitraille: { cal: 36, cad: 5, v: 1400, deg: 26, disp: .0014, portee: 2000 }, recharge: 2 },
};
// Ce qu'une balle perce, en millimètres de blindage
const PERCE = { 12.7: 14, 20: 22, 25: 46, 30: 58, 35: 55, 36: 105, 40: 50, 57: 90, 127: 190 };

/* ---------- Engins ---------- */

// vmax : pleine poussée. tw : poussée sur poids. vs : vitesse de décrochage. g : facteur de charge maximal. kd : vitesse perdue dans un virage serré.
// vr, ar : vitesse d'envol et accélération au décollage. sol : hauteur du centre sur ses roues. blindage : avant, côtés, arrière (mm)
const av = o => ({ genre: 'avion', ...o }), he = o => ({ genre: 'helico', leurres: 2, ...o }), ch = o => ({ genre: 'char', ...o }), aa = o => ({ genre: 'dca', ...o }), na = o => ({ genre: 'navire', ...o });
export const TYPES = {
  a10: av({ nom: 'A-10 Warthog', court: 'A-10', coque: 220, rayon: 8, sol: 2.04, roue: .28, vmax: 172, tw: .48, vs: 48, g: 6.5, roulis: 2.2, kd: .72, vr: 60, ar: 4.7, leurres: 3, canon: { cal: 30, anti: .42, cad: 34, v: 1030, deg: 8.5, mun: 1174, chauffe: .19, disp: .0040, portee: 1300, p: [0, -.56, -8.8] }, armes: [['courte', 4], ['roquettes', 14]] }),
  f22: av({ nom: 'F-22 Raptor', court: 'F-22', coque: 100, rayon: 7.6, sol: 1.8, roue: 1.6, vmax: 319, tw: 1.12, vs: 57, g: 9, roulis: 3.6, kd: .95, vr: 72, ar: 9.6, leurres: 3, furtif: 2, canon: { cal: 20, cad: 46, v: 1050, deg: 2.7, mun: 480, chauffe: .16, disp: .0032, portee: 1100, p: [.9, .75, -3] }, armes: [['courte', 4], ['longue', 4]] }),
  f35: av({ nom: 'F-35 Lightning II', court: 'F-35', coque: 125, rayon: 7, sol: 1.91, roue: 1.35, vmax: 292, tw: .95, vs: 61, g: 8, roulis: 3.2, kd: 1.0, vr: 77, ar: 8, leurres: 3, capteurs: true, canon: { cal: 25, cad: 36, v: 1040, deg: 4.6, mun: 220, chauffe: .17, disp: .0024, portee: 1200, p: [-1.18, .7, -2.6] }, armes: [['courte', 2], ['longue', 6]] }),
  sr71: av({ nom: 'SR-71 Blackbird', court: 'SR-71', coque: 90, rayon: 10, sol: 2.32, roue: 5.5, long: 1.72, vmax: 500, tw: .62, vs: 82, g: 4.2, roulis: 1.5, kd: .75, vr: 108, ar: 4.4, leurres: 5, armes: [['longue', 6]] }),
  ah64: he({ nom: 'AH-64 Apache', court: 'AH-64', coque: 150, rayon: 6, sol: 1.84, vmax: 78, lacet: 1.7, debat: 1.9, canon: { cal: 30, anti: .34, cad: 10.5, v: 805, deg: 10, mun: 1200, chauffe: .11, disp: .0048, portee: 1500, p: [0, -1.23, -3.2] }, armes: [['roquettes', 38], ['air', 4]] }),
  ka52: he({ nom: 'Ka-52 Alligator', court: 'Ka-52', coque: 175, rayon: 6, sol: 1.9, vmax: 84, lacet: 2.1, debat: .42, canon: { cal: 30, anti: .36, cad: 9, v: 960, deg: 13, mun: 460, chauffe: .12, disp: .0026, portee: 1700, p: [1.08, -.62, -3.6] }, armes: [['roquettes', 40], ['air', 4]] }),
  m24: ch({ nom: 'M24 Chaffee', court: 'M24', coque: 260, rayon: 2.6, long: 2.7, vmax: 15.6, acc: 3.0, tourne: 1.05, blindage: [45, 28, 20], tour: .62, axe: 1.8, tube: 3.1, obus: { recharge: 4.5, cal: 75, types: [{ nom: 'Perforant 75', deg: 150, pen: 100, v: 619, mun: 33 }, { nom: 'Explosif 75', deg: 78, pen: 22, rayon: 9, v: 463, mun: 15 }] }, armes: [['mitrailleuse', 900]], fumi: 3 }),
  tiger: ch({ nom: 'Tiger I', court: 'Tiger I', coque: 520, rayon: 3.2, long: 3.3, vmax: 12.5, acc: 2.0, tourne: .66, blindage: [120, 80, 70], tour: .42, axe: 2.2, tube: 5.3, obus: { recharge: 7, cal: 88, types: [{ nom: 'Perforant 88', deg: 235, pen: 178, v: 773, mun: 46 }, { nom: 'Explosif 88', deg: 115, pen: 30, rayon: 10, v: 750, mun: 36 }] }, armes: [['mitrailleuse', 2400]], fumi: 2 }),
  leclerc: ch({ nom: 'Leclerc', court: 'Leclerc', coque: 480, rayon: 3.3, long: 3.5, vmax: 20, acc: 3.8, tourne: .98, blindage: [165, 70, 40], tour: .85, axe: 2.0, tube: 6.3, obus: { recharge: 5, cal: 120, types: [{ nom: 'Flèche 120', deg: 285, pen: 420, v: 1790, mun: 22 }, { nom: 'Explosif 120', deg: 165, pen: 45, rayon: 12, v: 1150, mun: 18 }] }, armes: [['mitrailleuse', 950]], fumi: 4 }),
  gepard: aa({ nom: 'Flakpanzer Gepard', court: 'Gepard', coque: 280, rayon: 3.1, long: 3.4, vmax: 18, acc: 3.0, tourne: .95, blindage: [35, 22, 15], tour: 1.6, axe: 2.3, tube: 4.4, canon: { cal: 35, cad: 18, v: 1175, deg: 11, mun: 640, chauffe: .15, disp: .0042, portee: 3200, bouches: [[1.38, .01], [-1.38, .01]] }, armes: [['perforant', 40]], fumi: 2 }),
  tunguska: aa({ nom: '9K22 Tunguska', court: 'Tunguska', coque: 240, rayon: 3.2, long: 3.6, vmax: 18, acc: 2.8, tourne: .9, blindage: [25, 18, 12], tour: 1.6, axe: 2.4, tube: 4, canon: { cal: 30, cad: 32, v: 960, deg: 5.6, mun: 1904, chauffe: .17, disp: .0052, portee: 2800, bouches: [[1.32, .13], [-1.32, .13], [1.32, -.14], [-1.32, -.14]] }, armes: [['solair', 8]], fumi: 2 }),
  halifax: na({ nom: 'Frégate Halifax', court: 'Frégate', coque: 900, rayon: 68, boite: [8.2, 15, 67], valeur: 3, blindage: [40, 40, 40], affuts: [{ cal: 57, cad: 2.2, v: 1000, portee: 3400, deg: 20, rayon: 16, p: [0, 9, -46] }, { cal: 20, cad: 24, v: 1050, portee: 1500, deg: 2.6, disp: .010, p: [-2.6, 14, 31] }], missiles: { k: 'solair', toutes: 17 } }),
  fletcher: na({ nom: 'Destroyer Fletcher', court: 'Destroyer', coque: 700, rayon: 58, boite: [6, 12, 57], valeur: 3, blindage: [25, 25, 25], affuts: [...[[6.7, -40], [8.9, -32], [7.1, 20], [7.1, 34], [4.6, 43]].map(([y, z]) => ({ cal: 127, cad: .26, v: 790, portee: 4200, deg: 27, rayon: 22, p: [0, y, z] })), ...[[3.7, 7.6, -14.5], [-3.7, 7.6, -14.5], [3.3, 7.9, 9.4], [-3.3, 7.9, 9.4], [0, 9.2, 28]].map(p => ({ cal: 40, cad: 2.8, v: 880, portee: 2000, deg: 6, disp: .013, p }))] }),
  vedette: na({ nom: 'Vedette Elco', court: 'Vedette', coque: 120, rayon: 13, boite: [3.1, 4.2, 12.2], valeur: 1, blindage: [8, 8, 8], affuts: [{ cal: 12.7, cad: 10, v: 890, portee: 1000, deg: 1.7, disp: .012, p: [1.15, 3, -2] }, { cal: 12.7, cad: 10, v: 890, portee: 1000, deg: 1.7, disp: .012, p: [-1, 2.7, 3] }, { cal: 20, cad: 6, v: 830, portee: 1300, deg: 4, disp: .010, p: [0, 1.7, 9.6] }] }),
};
export const VOLANTS = new Set(['avion', 'helico']), AU_SOL = new Set(['char', 'dca']);

let UID = 0;
export class Engin {
  constructor(type, nom, { joueur = false, niveau = 1 } = {}) {
    this.id = ++UID; this.nom = nom; this.joueur = joueur; this.niveau = niveau; this.p = V(); this.v = V(); this.f = V(0, 0, -1); this.u = V(0, 1, 0); this.r = V(1, 0, 0); this.tube = V(0, 0, -1);
    this.e = 1; this.elim = this.aides = this.morts = this.serie = this.meilleure = this.degats = 0; this.stats = { tirs: 0, coups: 0, missiles: 0, buts: 0, esquives: 0 }; this.mort = true; this.retour = 0; this.type = null; this.change(type);
  }
  change(type) { this.type = type; this.T = TYPES[type]; this.genre = this.T.genre; }
  // Remet l'engin à neuf et le pose à un endroit. dir : direction de départ, v : vitesse
  naitre(p, dir, v = 0, { roule = false, protege = 3 } = {}) {
    const T = this.T; this.p.copy(p); this.f.copy(dir).normalize(); this.u.set(0, 1, 0).addScaledVector(this.f, -this.f.y).normalize(); this.r.copy(this.f).cross(this.u); this.v.copy(this.f).multiplyScalar(v); this.tube.copy(this.f);
    this.vie = this.vieMax = T.coque; this.mort = false; this.protege = protege; this.roule = roule; this.age = 0; this.choc = null; this.coups = new Map(); this.menaces = []; this.touche = 0; this.ralenti = 0;
    Object.assign(this, { s: v, h: 0, decroche: false, feu: false, recul: -99, hors: 0, tl: 0, sr: v, ca: Math.atan2(this.f.z, this.f.x), vl: 0, vr: 0, l: G, al: roule ? 0 : .05, th: 0, regime: roule ? 0 : .7, pc: false, tv: roule ? -1 : 99, ly: 0, si: .03, ecart: 9, dg: 0, dd: 0, charge: 0, iObus: 0, chaud: 0, grippe: false, rt: 0, nt: 0, verrou: 0, cibleVerrou: null, posee: false });
    this.mun = T.canon?.mun ?? 0; this.obus = T.obus?.types.map(o => o.mun); this.iArme = 0; this.sec = (T.armes ?? []).map(([k, n]) => ({ k, A: ARMES[k], n, max: n, t: 0, r: 0 })); this.leurres = T.leurres ?? T.fumi ?? 0; this.rl = 0; this.tl = 0; this.affuts = T.affuts?.map(a => ({ ...a, r: Math.random() * .5, cible: null, tc: Math.random() })); this.tm = alea(4, 12);
    this.e = 1; this.cmd = { vise: this.f.clone(), gaz: 1, pc: false, frein: false, roulis: 0, avance: 0, cote: 0, monte: 0, tourne: 0, tir: false, tir2: false, leurre: false }; return this;
  }
  get arme() { return this.sec[this.iArme]; }
  // Point du monde à partir de coordonnées locales : droite, haut, arrière
  point(x, y, z, out = V()) { const e = this.e; return out.copy(this.p).addScaledVector(this.r, x * e).addScaledVector(this.u, y * e).addScaledVector(this.f, -z * e); }
  bouge(dt, M) { this.age += dt; if (this.protege > 0) this.protege -= dt; if (this.touche > 0) this.touche -= dt; BOUGE[this.genre](this, dt, M); }
  // Hauteur au-dessus de ce qui est dessous, bâtiments compris
  hauteur(M) { return this.p.y - M.sol(this.p.x, this.p.z) - M.bati(this.p.x, this.p.z); }
}

/* ---------- Vol des avions ---------- */

const d = V(), e1 = V(), L = V(), u0 = V(), r0 = V(), a = V(), X = V(), ax = V();
// Le pilote montre une direction ; l'avion s'incline, porte, et la gravité fait le reste. Trop lent, l'aile ne porte plus son poids et il tombe.
function bougeAvion(o, dt, M) {
  if (o.roule) { rouleAvion(o, dt, M); return; }
  const T = o.T, c = o.cmd, v = o.v, s = Math.max(4, v.length()); d.copy(v).divideScalar(s); o.tv += dt;
  u0.copy(o.u).addScaledVector(d, -o.u.dot(d)); if (u0.lengthSq() < 1e-4) u0.set(0, 1, 0).addScaledVector(d, -d.y); u0.normalize(); r0.copy(d).cross(u0);
  // amener le nez sur la visée : accélération voulue, plus de quoi compenser le poids
  const ce = borne(o.f.dot(c.vise), -1, 1), err = Math.acos(ce); e1.copy(c.vise).addScaledVector(o.f, -ce); if (e1.lengthSq() > 1e-9) e1.normalize(); L.copy(e1).multiplyScalar(s * Math.min(2.5 * err, 1.7)); L.y += G; L.addScaledVector(d, -L.dot(d));
  const LM = Math.min(T.g, (s / T.vs) ** 2) * G, lm = L.length(); if (lm > LM) L.multiplyScalar(LM / lm);
  const lu = L.dot(u0), lr = L.dot(r0), pousse = lu < 0 && err < .36, ang = pousse ? borne(lr / G, -.3, .3) : Math.atan2(lr, lu);
  const RM = T.roulis * borne(s / (2.1 * T.vs), .3, 1); o.vr += ((c.roulis ? c.roulis * RM : borne(ang * 5, -RM, RM)) - o.vr) * Math.min(1, dt * 9);
  const th = o.vr * dt; X.copy(u0).multiplyScalar(Math.cos(th)).addScaledVector(r0, Math.sin(th)); u0.copy(X).normalize(); r0.copy(d).cross(u0);
  o.l += (borne(L.dot(u0), -2.5 * G, LM) - o.l) * Math.min(1, dt * 7); const cote = Math.abs(ang) < .7 ? borne(L.dot(r0), -.35 * G, .35 * G) : 0;
  // moteur, traînée, et traînée due à la portance : un virage serré coûte de la vitesse
  o.pc = c.pc && c.gaz > .9; o.regime += (c.gaz * (o.pc ? 1 : .72) - o.regime) * Math.min(1, dt * 1.5); const q = (s / T.vmax) ** 2, K = T.kd * T.vs * T.vs / (T.g * G);
  a.copy(d).multiplyScalar(T.tw * G * o.regime - T.tw * G * q - K * o.l * o.l / (s * s) - (c.frein ? G * (.22 + 1.1 * q) : 0)).addScaledVector(u0, o.l).addScaledVector(r0, cote); a.y -= G;
  v.addScaledVector(a, dt); if (o.joueur && v.y < -2.4 && o.h < 24 && (c.gaz < .6 || c.frein) && o.s < 1.8 * T.vr && M.revetu(o.p.x, o.p.z)) v.y += (-2.4 - v.y) * Math.min(1, dt * 3.6); // au ras d'une piste, gaz réduits : l'arrondi se fait tout seul
  o.p.addScaledVector(v, dt); o.s = v.length(); o.decroche = o.s < T.vs * 1.18;
  o.al += (borne(.25 * (o.l / G) * (T.vs / s) ** 2, -.10, .27) - o.al) * Math.min(1, dt * 8); d.copy(v).divideScalar(o.s || 1); u0.addScaledVector(d, -u0.dot(d)).normalize();
  o.f.copy(d).multiplyScalar(Math.cos(o.al)).addScaledVector(u0, Math.sin(o.al)); o.u.copy(u0).multiplyScalar(Math.cos(o.al)).addScaledVector(d, -Math.sin(o.al)); o.r.copy(o.f).cross(o.u); o.sr = o.s;
  const y = M.sol(o.p.x, o.p.z), b = M.bati(o.p.x, o.p.z); o.h = o.p.y - y; o.e = 1 + .5 * doux((o.h - 8) / 110); // en l'air, un peu plus grand que nature pour rester lisible de loin
  if (o.p.y < y + b * .92 + 1.7) { // toucher la piste à plat et doucement, c'est atterrir ; tout le reste est un écrasement
    if (b < 1 && M.revetu(o.p.x, o.p.z) && v.y > -7 && o.u.y > .93 && o.s < 1.7 * T.vr) { o.roule = true; o.sr = Math.hypot(v.x, v.z); o.ca = Math.atan2(v.z, v.x); o.th = borne(o.al, 0, .15); o.tv = -1; o.posee = true; } else o.choc = b > 1 ? 'mur' : M.eau(o.p.x, o.p.z) ? 'eau' : 'sol';
  }
}
function rouleAvion(o, dt, M) { // roulage : la roulette de nez dirige, puis l'aile porte assez pour quitter le sol
  const T = o.T, c = o.cmd; o.regime += (c.gaz - o.regime) * Math.min(1, dt * 1.3); o.pc = c.gaz > .9 && c.pc; const q = (o.sr / T.vr) ** 2, dur = M.revetu(o.p.x, o.p.z), m = o.sr > .05 ? 1 : 0;
  o.sr = Math.max(0, o.sr + (T.ar * o.regime * (1 - .25 * q) - (c.frein || c.gaz < .05 ? 5 : .1) * m - (dur ? 0 : 1.1) * m) * dt);
  o.ca += borne(tourAngle(Math.atan2(c.vise.z, c.vise.x) - o.ca) * 1.4, -.55, .55) * borne(o.sr / 6, 0, 1) * borne(1.45 - o.sr / 70, .16, 1) * dt;
  const pousse = c.gaz > .3 && !c.frein; o.th = borne(o.th + (pousse && q > .84 && (c.vise.y > .035 || q > 1.13) ? .15 : -.12) * dt, 0, .2); // le nez se lève sur ordre, ou tout seul quand la vitesse suffit largement
  const C = Math.cos(o.ca), S = Math.sin(o.ca); o.p.x += C * o.sr * dt; o.p.z += S * o.sr * dt; o.p.y = M.sol(o.p.x, o.p.z) + .1 + T.sol + T.roue * Math.sin(o.th);
  o.f.set(C * Math.cos(o.th), Math.sin(o.th), S * Math.cos(o.th)); o.u.set(-C * Math.sin(o.th), Math.cos(o.th), -S * Math.sin(o.th)); o.r.copy(o.f).cross(o.u); o.v.set(C * o.sr, 0, S * o.sr); o.s = o.sr; o.h = 0; o.e = 1; o.decroche = false;
  if (M.bati(o.p.x + C * 7, o.p.z + S * 7) > 1) o.choc = 'mur'; else if (M.eau(o.p.x, o.p.z)) o.choc = 'eau';
  if (pousse && q * o.th / .165 >= 1) { o.roule = false; o.posee = false; o.tv = 0; o.v.y = .8; o.p.y += .15; o.l = G; o.al = o.th; o.regime = Math.max(o.regime, .72); }
}

/* ---------- Hélicoptères ---------- */

function bougeHelico(o, dt, M) {
  const T = o.T, c = o.cmd, v = o.v; o.vl += ((c.lacet == null ? borne(tourAngle(Math.atan2(c.vise.z, c.vise.x) - o.ca) * 2.6, -T.lacet, T.lacet) : c.lacet * T.lacet * .75) - o.vl) * Math.min(1, dt * 5); if (!o.posee) o.ca += o.vl * dt; // lacet : ordre direct du stick gauche, à la manette
 
  const C = Math.cos(o.ca), S = Math.sin(o.ca), vm = T.vmax * (c.pc ? 1 : .72), A = c.avance * (c.avance < 0 ? .45 : 1) * vm, B = c.cote * vm * .5; let ex = (C * A - S * B - v.x) * .85, ez = (S * A + C * B - v.z) * .85; const lim = c.pc ? 9.5 : 7, n = Math.hypot(ex, ez); if (n > lim) { ex *= lim / n; ez *= lim / n; }
  const bas = M.sol(o.p.x, o.p.z) + M.bati(o.p.x, o.p.z) * .92, h = o.p.y - bas, haut = borne((650 - h) / 200, 0, 1), ey = borne((c.monte * (c.monte > 0 ? 11 * haut : 10) - v.y) * 1.8, -6.5, 7); // le rotor porte le poids ; il manque d'air en altitude
  if (o.posee && c.monte > 0) { o.p.y += .14; v.y = 1.6; } if (o.posee && c.monte <= 0) { v.set(0, 0, 0); ex = ez = 0; } else { o.posee = false; v.x += ex * dt; v.z += ez * dt; v.y += ey * dt; o.p.addScaledVector(v, dt); }
  o.h = o.p.y - M.sol(o.p.x, o.p.z); o.e = 1 + .3 * doux((o.h - 5) / 40); o.s = v.length(); o.sr = Math.hypot(v.x, v.z); o.regime = .8; X.set(ex + v.x * .055, G + ey * .6, ez + v.z * .055).normalize(); u0.copy(o.u).lerp(X, Math.min(1, dt * 3.2)).normalize(); o.u.copy(u0);
  o.f.set(C, 0, S).addScaledVector(o.u, -(C * o.u.x + S * o.u.z)).normalize(); o.r.copy(o.f).cross(o.u);
  if (o.p.y < bas + T.sol + .15) { if (v.y > -5.5 && o.sr < 7 && !M.eau(o.p.x, o.p.z)) { o.p.y = bas + T.sol + .1; v.set(0, 0, 0); o.posee = true; } else o.choc = M.bati(o.p.x, o.p.z) > 1 ? 'mur' : M.eau(o.p.x, o.p.z) ? 'eau' : 'sol'; }
  // tourelle : direction demandée, limitée par son débattement autour du nez
  const lac = borne(tourAngle(Math.atan2(c.vise.z, c.vise.x) - o.ca), -T.debat, T.debat), si = borne(Math.asin(borne(c.vise.y, -1, 1)), -.95, .35); o.tube.set(Math.cos(o.ca + lac) * Math.cos(si), Math.sin(si), Math.sin(o.ca + lac) * Math.cos(si)); o.ecart = Math.acos(borne(o.tube.dot(c.vise), -1, 1));
}

/* ---------- Chars et antiaériens ---------- */

export const libre = (M, x, z, C, S, L2, l2 = 1.6) => { for (const [i, j] of [[1, 0], [1, 1], [1, -1], [-1, 0], [0, 1], [0, -1]]) { const X2 = x + C * L2 * i - S * l2 * j, Z2 = z + S * L2 * i + C * l2 * j; if (M.bati(X2, Z2) > 1.3 || M.hauteur(X2, Z2) < .6) return false; } return true; };
function bougeChar(o, dt, M) {
  const T = o.T, c = o.cmd, but = c.frein ? 0 : c.avance * T.vmax * (c.avance < 0 ? .45 : 1), acc = borne((but - o.sr) * 2.4, -6.5, but < 0 && o.sr <= 0 ? 6 : T.acc);
  let C = Math.cos(o.ca), S = Math.sin(o.ca); const h0 = M.sol(o.p.x, o.p.z), pente = (M.sol(o.p.x + C * 3, o.p.z + S * 3) - M.sol(o.p.x - C * 3, o.p.z - S * 3)) / 6; o.sr += (acc - G * pente * .5) * dt; if (Math.abs(but) < .01 && Math.abs(o.sr) < .12) o.sr = 0;
  o.vl += (c.tourne * T.tourne * (o.sr < -.5 ? -1 : 1) - o.vl) * Math.min(1, dt * 6); const ca = o.ca + o.vl * dt, Cn = Math.cos(ca), Sn = Math.sin(ca);
  if (libre(M, o.p.x, o.p.z, Cn, Sn, T.long)) { o.ca = ca; C = Cn; S = Sn; } else if (!libre(M, o.p.x, o.p.z, C, S, T.long)) { let b = 1e9, bx = 0, bz = 0; for (let k = 0; k < 8; k++) { const x = Math.cos(k * .785), z = Math.sin(k * .785), n = M.bati(o.p.x + x * 5, o.p.z + z * 5) + (M.hauteur(o.p.x + x * 5, o.p.z + z * 5) < .6 ? 50 : 0); if (n < b) { b = n; bx = x; bz = z; } } o.p.x += bx * 3 * dt; o.p.z += bz * 3 * dt; } // coincé : on glisse vers l'espace libre
  const nx = o.p.x + C * o.sr * dt, nz = o.p.z + S * o.sr * dt; if (libre(M, nx, nz, C, S, T.long)) { o.p.x = nx; o.p.z = nz; o.bloque = 0; } else { o.sr *= Math.max(0, 1 - dt * 12); o.bloque = (o.bloque ?? 0) + dt; }
  o.dg += (o.sr + o.vl * 1.35) * dt; o.dd += (o.sr - o.vl * 1.35) * dt; const y = M.sol(o.p.x, o.p.z); o.p.y = y; o.v.set(C * o.sr, 0, S * o.sr); o.s = Math.abs(o.sr);
  // assiette : le châssis épouse la pente
  const f1 = M.sol(o.p.x + C * 2.6, o.p.z + S * 2.6) - M.sol(o.p.x - C * 2.6, o.p.z - S * 2.6), l1 = M.sol(o.p.x - S * 1.5, o.p.z + C * 1.5) - M.sol(o.p.x + S * 1.5, o.p.z - C * 1.5); X.set(-C * f1 / 5.2 + S * l1 / 3, 1, -S * f1 / 5.2 - C * l1 / 3).normalize(); o.u.lerp(X, Math.min(1, dt * 6)).normalize();
  o.f.set(C, 0, S).addScaledVector(o.u, -(C * o.u.x + S * o.u.z)).normalize(); o.r.copy(o.f).cross(o.u);
  // tourelle et canon, jamais plus vite que les vrais
  const w = c.vise, ly = Math.atan2(-w.dot(o.r), w.dot(o.f)), si = borne(Math.asin(borne(w.dot(o.u), -1, 1)), -.14, o.genre === 'dca' ? 1.45 : .38), rep = o.ralenti > 0 ? .4 : 1; o.ly += borne(tourAngle(ly - o.ly), -T.tour * rep * dt, T.tour * rep * dt); o.si += borne(si - o.si, -.75 * dt, .75 * dt); if (o.ralenti > 0) o.ralenti -= dt;
  const cs = Math.cos(o.si); o.tube.copy(o.f).multiplyScalar(cs * Math.cos(o.ly)).addScaledVector(o.r, -cs * Math.sin(o.ly)).addScaledVector(o.u, Math.sin(o.si)); o.ecart = Math.acos(borne(o.tube.dot(w), -1, 1)); if (o.charge > 0) o.charge -= dt;
}

/* ---------- Bateaux ---------- */

function bougeNavire(o, dt, M) { const q = o.route(M.t), k = o.route(M.t + .1), C = Math.cos(q.a), S = Math.sin(q.a); o.v.set((k.x - q.x) * 10, 0, (k.z - q.z) * 10); o.p.set(q.x, 0, q.z); o.f.set(C, 0, S); o.u.set(0, 1, 0); o.r.set(-S, 0, C); o.ca = q.a; o.s = o.sr = o.v.length(); }

const BOUGE = { avion: bougeAvion, helico: bougeHelico, char: bougeChar, dca: bougeChar, navire: bougeNavire };

/* ---------- Blindage ---------- */

// Part des dégâts qui passe, selon la face touchée et l'angle. `dir` : direction du projectile. Rend { k, ricoche, face }
export function perce(o, dir, pen, cal) {
  const B = o.T.blindage; if (!B) return { k: 1 }; const lf = -dir.dot(o.f), lr = Math.abs(dir.dot(o.r)), haut = -dir.dot(o.u); let face, c, p = pen ?? PERCE[cal] ?? 20;
  if (haut > .62) { face = 2; c = haut; p *= 1.6; } else if (lf > .1 && lf > lr * .72) { face = 0; c = lf; } else if (lf < -.1 && -lf > lr * .72) { face = 2; c = -lf; } else { face = 1; c = lr; }
  const eff = B[face] / Math.max(.32, c); return p > eff ? { k: (cal && cal < 60 ? .55 : 1) * (face === 2 ? 1.25 : 1), face } : { k: .05, ricoche: true, face };
}
// Distance d'un point à la boîte d'un bateau, dans son repère
export function dansNavire(o, x, y, z, marge = 0) { const dx = x - o.p.x, dz = z - o.p.z, [l, h, L2] = o.T.boite; return y < h + marge && Math.abs(dx * o.r.x + dz * o.r.z) < l + marge && Math.abs(dx * o.f.x + dz * o.f.z) < L2 + marge; }
