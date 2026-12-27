// Une manche : qui joue, d'où chacun part, qui abat qui, qui revient, et quand ça finit. Ni DOM ni affichage.
import { V, Engin, TYPES, ARMES, borne, alea, hz, libre, VOLANTS, AU_SOL } from './engins.js';
import { Combat } from './combat.js';
import { pense, Nav } from './ia.js';
import { versMonde } from './relief.js';
import { gain } from './pieces.js';

export const NOMS = ['Harfang', 'Carcajou', 'Gerfaut', 'Verglas', 'Nordet', 'Blizzard', 'Maringouin', 'Orignal', 'Tamia', 'Huard', 'Bruant', 'Poudrerie', 'Caribou', 'Pékan', 'Sizerin', 'Épinette', 'Banquise', 'Lynx', 'Castor', 'Brochet', 'Faucon', 'Tonnerre', 'Achigan', 'Boréale', 'Grizzli', 'Cardinal', 'Mistral', 'Tempête', 'Névé', 'Martre', 'Bécassine', 'Geai', 'Moufette', 'Ouananiche', 'Bordée', 'Cumulus', 'Grésil', 'Renard', 'Esturgeon', 'Pic-bois'];
// Au moins 10 avions, 5 chars, 3 antiaériens et 6 bateaux dans chaque manche, tous conduits par l'IA
export const TROUPES = { 26: { avion: 10, helico: 2, char: 5, dca: 3 }, 34: { avion: 14, helico: 3, char: 7, dca: 4 }, 42: { avion: 18, helico: 4, char: 9, dca: 5 } };
const CHOIX = { avion: ['a10', 'f22', 'f35', 'a10', 'f35', 'f22', 'sr71', 'a10', 'f22', 'f35'], helico: ['ah64', 'ka52'], char: ['tiger', 'leclerc', 'm24', 'leclerc', 'tiger'], dca: ['gepard', 'tunguska', 'gepard'] };
export const LIMITE = 20, LIMITE_EQUIPE = 60, BORD = 6900;

export const pistes = C => [{ ...C.base, l: 1250, larg: 52, ...(([x, z]) => ({ x, z }))(versMonde(C.base, 0, -170)) }, ...C.pistes.map(p => ({ ...p, l: 900, larg: 45 }))].map((p, i) => ({ ...p, n: i + 1 }));
// Vue simplifiée du monde pour la simulation : hauteurs, bâtiments, eau, pistes
export function terrain(sol, nom, bati = () => 0) {
  const P = pistes(sol.C), B = sol.C.base, dans = (L, x, z, l, w) => { const c = Math.cos(L.a), s = Math.sin(L.a), a = x - L.x, b = z - L.z; return Math.abs(a * c + b * s) < l && Math.abs(-a * s + b * c) < w; };
  return { nom, t: 0, C: sol.C, E: sol.E, pistes: P, hauteur: sol.hauteur, sol: (x, z) => Math.max(0, sol.hauteur(x, z)), eau: (x, z) => sol.hauteur(x, z) < -.2, bati, revetu: (x, z) => P.some(p => dans(p, x, z, p.l + 40, p.larg / 2 + 3)) || dans(B, x, z, 1240, 110) };
}

/* ---------- Routes des bateaux ---------- */

const rond = (cx, cz, r, v, ph) => t => { const b = ph + t * v / r; return { x: cx + r * Math.cos(b), z: cz + r * Math.sin(b), a: b + Math.PI / 2 * Math.sign(v) }; };
function patrouille(E, x0, x1, l, v, ph) { // aller et retour sur le fleuve, avec demi-tours
  const axe = x => { let k = 1; while (k < E.length - 1 && (E[k][0] - x) * (E[k - 1][0] - x) > 0) k++; const a = E[k - 1], b = E[k], f = (x - a[0]) / (b[0] - a[0]); return { z: a[1] + (b[1] - a[1]) * f, p: (b[1] - a[1]) / (b[0] - a[0]) }; };
  const D = x1 - x0 - 2 * l, P = Math.PI * l, T = 2 * D + 2 * P, pt = (u, w, a) => { const e = axe(u); return { x: u, z: e.z + w, a: a + Math.atan(e.p) }; };
  return t => { let s = (ph + t * v) % T; if (s < D) return pt(x0 + l + s, l, 0); s -= D; if (s < P) { const b = s / l; return pt(x1 - l + l * Math.sin(b), l * Math.cos(b), -b); } s -= P; if (s < D) return pt(x1 - l - s, -l, Math.PI); s -= D; const b = s / l; return pt(x0 + l - l * Math.sin(b), -l * Math.cos(b), Math.PI - b); };
}
export const flotte = M => M.nom === 'ville'
  ? [['halifax', patrouille(M.E, -5600, -2560, 62, 8, 700)], ['fletcher', rond(-6350, -700, 900, 9, 1.2)], ['vedette', patrouille(M.E, -2230, -760, 58, 17, 0)], ['vedette', patrouille(M.E, -2230, -760, 44, 19, 1500)], ['halifax', rond(-6200, 1700, 700, 8, .3)], ['vedette', rond(-5500, -1900, 420, 18, 2)]]
  : [['halifax', rond(620, 200, 520, 8, .4)], ['fletcher', rond(-1900, -900, 460, 9, 2)], ['vedette', rond(-350, 350, 330, 18, 0)], ['vedette', rond(1500, 100, 380, -19, 1)], ['halifax', rond(-6600, -4500, 420, 8, 0)], ['vedette', rond(4400, 1950, 300, 17, 2)]];

/* ---------- La manche ---------- */

export class Partie {
  constructor(M, { type = 'a10', nb = 26, niveau = 1, duree = 600, equipes = false, nav, sansJoueur = false } = {}, fx, ecoute = () => {}) {
    Object.assign(this, { M, niveau, duree, equipes, t: 0, phase: 'depart', rebours: 4, ecoute, tous: [], vivants: [], nb }); this.nav = nav ?? new Nav(M); this.combat = new Combat(this, fx); this.armeSol = ARMES.solair; M.t = 0; const Tr = TROUPES[nb] ?? TROUPES[26], noms = NOMS.slice().sort(() => Math.random() - .5);
    const ajoute = (t, nom, o) => { const e = new Engin(t, nom, o); e.role = e.genre; e.equipe = 0; this.tous.push(e); return e; };
    this.moi = sansJoueur ? null : ajoute(type, 'Toi', { joueur: true, niveau }); let k = 0; for (const g in Tr) for (let i = 0; i < Tr[g]; i++) { const L = CHOIX[g]; ajoute(L[i % L.length], noms[k++ % noms.length], { niveau: borne(niveau + (Math.random() < .3 ? hz() : 0), 0, 2.2) }); }
    this.bateaux = flotte(M).map(([t, r], i) => { const e = ajoute(t, ['Vermeil', 'Tadoussac', 'Manicouagan', 'Percé', 'Natashquan', 'Kamouraska'][i], { niveau }); e.route = r; return e; });
    if (equipes) { const parGenre = {}; for (const e of this.tous) { const n = parGenre[e.role] = (parGenre[e.role] ?? -1) + 1; e.equipe = n % 2; } if (this.moi && this.moi.equipe) for (const e of this.tous) e.equipe ^= 1; }
    this.placer(); this.liste();
  }
  get classes() { return this.tous.filter(e => e.genre !== 'navire').sort((a, b) => b.elim - a.elim || b.aides - a.aides || a.morts - b.morts || (b.joueur ? 1 : 0) - (a.joueur ? 1 : 0)); }
  ennemis(a, b) { return a !== b && !(this.equipes ? a.equipe === b.equipe : a.genre === 'navire' && b.genre === 'navire'); }
  liste() { this.vivants = this.tous.filter(e => !e.mort); }
  // Départ : avions sur les cinq pistes, hélicoptères sur l'aire de la base, chars et antiaériens au sol
  placer() {
    const { M } = this, A = this.tous.filter(e => e.genre === 'avion').sort((a, b) => (b.joueur ? 1 : 0) - (a.joueur ? 1 : 0)), rangees = M.pistes.map(() => []); A.forEach((e, i) => rangees[i % 5].push(e));
    rangees.forEach((L, k) => { const R = M.pistes[k], f = V(Math.cos(R.a) * R.sens, 0, Math.sin(R.a) * R.sens), r = V(-f.z, 0, f.x), tete = L.filter(e => e.joueur); L = [...tete, ...L.filter(e => !e.joueur).sort((a, b) => a.T.ar - b.T.ar)]; L.forEach((e, i) => { const p = V(R.x, 0, R.z).addScaledVector(f, -R.l + 116 + i * 44).addScaledVector(r, (i % 2 ? 1 : -1) * R.larg * .235); p.y = M.sol(p.x, p.z) + .1 + e.T.sol; e.naitre(p, f, 0, { roule: true, protege: 1e3 }); e.piste = R; e.rang = i; }); });
    this.tous.filter(e => e.genre === 'helico').forEach((e, i) => { const [x, z] = versMonde(M.C.base, -120 + i * 62, 72), p = V(x, M.sol(x, z) + e.T.sol + .1, z); e.naitre(p, V(-Math.cos(M.C.base.a), 0, -Math.sin(M.C.base.a)), 0, { protege: 14 }); e.posee = true; });
    for (const e of this.tous.filter(e => AU_SOL.has(e.genre))) this.auSol(e); for (const e of this.bateaux) { const q = e.route(0); e.naitre(V(q.x, 0, q.z), V(Math.cos(q.a), 0, Math.sin(q.a)), 0, { protege: 0 }); }
  }
  auSol(e) { // loin des autres, à l'abri des regards si possible
    let b = null, n = -1; const autres = this.tous.filter(o => o !== e && !o.mort && AU_SOL.has(o.genre)); for (let i = 0; i < 26; i++) { const p = this.nav.hasard(); if (!p) break; const D = Math.min(700, ...autres.map(o => Math.hypot(o.p.x - p.x, o.p.z - p.z))), note = D * (.85 + .3 * Math.random()); if (note > n) { n = note; b = p; } }
    b ??= { x: 0, z: 0 }; const a = Math.random() * 6.28; let ca = a, best = -1; for (let k = 0; k < 8; k++) { const C = Math.cos(a + k * .785), S = Math.sin(a + k * .785); let d = 6; while (d < 90 && libre(this.M, b.x + C * d, b.z + S * d, C, S, e.T.long)) d += 8; if (d > best) { best = d; ca = a + k * .785; } } e.naitre(V(b.x, this.M.sol(b.x, b.z), b.z), V(Math.cos(ca), 0, Math.sin(ca)), 0, { protege: 4 });
  }
  enVol(e) { // retour directement en vol, en bordure du combat, tourné vers le centre : jamais de deuxième décollage
    const { M } = this, c = M.nom === 'ville' ? V(-900, 0, 150) : V(200, 0, 300), he = e.genre === 'helico', R = he ? 2300 : 4300; let b = null, n = -1; for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, p = V(c.x + Math.cos(a) * R * alea(.85, 1.1), 0, c.z + Math.sin(a) * R * alea(.85, 1.1)); if (Math.abs(p.x) > BORD - 900 || Math.abs(p.z) > BORD - 900) continue; const D = Math.min(4000, ...this.vivants.filter(o => VOLANTS.has(o.genre) && this.ennemis(e, o)).map(o => o.p.distanceTo(p))); if (D > n) { n = D; b = p; } }
    b ??= V(c.x, 0, c.z + R); const f = c.clone().sub(b).setY(0).normalize(); let h = 0; for (let k = 0; k < 14; k++) h = Math.max(h, M.sol(b.x + f.x * k * 110, b.z + f.z * k * 110) + M.bati(b.x + f.x * k * 110, b.z + f.z * k * 110)); b.y = h + (he ? 70 : alea(380, 620)); e.naitre(b, f, he ? 0 : Math.max(e.T.vs * 2.4, e.T.vmax * .55), { protege: 3 }); if (he) e.cmd.monte = 0;
  }
  retourne(e, type) { if (type && type !== e.type) e.change(type); if (e.genre === 'navire') { const q = e.route(this.t); e.naitre(V(q.x, 0, q.z), V(Math.cos(q.a), 0, Math.sin(q.a)), 0, { protege: 5 }); } else if (AU_SOL.has(e.genre)) this.auSol(e); else this.enVol(e); e.m = null; e.but = null; this.liste(); this.ecoute('retour', { o: e }); }
  mort(o, auteur, arme, choc = null) {
    if (o.mort) return; if ((!auteur || auteur === o) && o.dernier && this.t - o.td < 12) auteur = o.dernier; if (auteur === o) auteur = null; o.mort = true; o.vie = 0; o.morts++; o.serie = 0; o.retour = o.genre === 'navire' ? 40 : o.joueur ? 5 : alea(5, 8); this.ecoute('mort', { o, auteur, arme, choc });
    if (auteur) { auteur.elim += o.T.valeur ?? 1; auteur.serie++; auteur.meilleure = Math.max(auteur.meilleure, auteur.serie); if (!auteur.mort) auteur.vie = Math.min(auteur.vieMax, auteur.vie + auteur.vieMax * .3); for (const [a, c] of o.coups) if (a !== auteur && c.n > o.vieMax * .25 && this.t - c.t < 25) { a.aides++; this.ecoute('aide', { a, o }); } }
    this.liste(); if (this.moi && !this.fini && (this.equipes ? this.score(auteur?.equipe ?? 0) >= LIMITE_EQUIPE : (auteur?.elim ?? 0) >= LIMITE)) this.terminer();
  }
  score(q) { let n = 0; for (const e of this.tous) if (e.equipe === q) n += e.elim; return n; }
  touche(o, n, auteur, arme, p) { this.ecoute('touche', { o, n, auteur, arme, p }); }
  trompe(o, t) { this.ecoute('trompe', { o, t }); }
  terminer() { this.fini = true; this.phase = 'fin'; const L = this.classes, i = L.indexOf(this.moi); this.place = i + 1; this.joueurs = L.length; this.gagne = i < 0 ? 0 : gain(i + 1, L.length); this.ecoute('fin', {}); }
  maj(dt) {
    const { M, combat } = this; if (this.phase === 'depart') { this.rebours -= dt; if (this.rebours <= 0) { this.phase = 'jeu'; this.ecoute('go', {}); } } else if (this.phase === 'jeu') { this.t += dt; if (this.t >= this.duree) this.terminer(); } else this.t += dt; M.t = this.t; const jeu = this.phase !== 'depart';
    for (const o of this.tous) {
      if (o.mort) { o.retour -= dt; if (o.retour <= 0 && !o.joueur && this.phase === 'jeu') { const L = CHOIX[o.role]; this.retourne(o, L && Math.random() < .5 ? L[Math.random() * L.length | 0] : undefined); } continue; }
      if (!o.joueur) { if (jeu) pense(o, dt, this); } if (!jeu && o.roule) { o.regime = Math.min(1, o.regime + dt * .28 * (this.rebours < 1.4 ? 2.6 : 0)); continue; } if (!jeu && VOLANTS.has(o.genre)) continue; if (!jeu) o.cmd.avance = o.cmd.tourne = 0;
      if (o.genre === 'avion' && o.protege > 50 && !o.roule && o.p.y - M.sol(o.p.x, o.p.z) > 60) o.protege = o.joueur ? 7 : 1.5; // le temps de prendre de la hauteur
      o.bouge(dt, M); if (o.choc) { const c = o.choc; o.choc = null; this.mort(o, null, { nom: c }, c); continue; }
      if (!jeu) continue; if (o.tl > 0) o.tl -= dt; const mx = o.T.leurres ?? o.T.fumi ?? 0; if (o.leurres < mx) { o.rl += dt; if (o.rl > 20) { o.rl = 0; o.leurres++; } }
      if (o.genre === 'navire') { for (const a of o.affuts) combat.affut(o, a, dt); continue; } if (o.cmd.leurre) { combat.leurre(o); o.cmd.leurre = false; } combat.canon(o, dt); if (o.T.obus && o.cmd.tir) combat.obus(o); combat.seconde(o, dt);
      if (o.posee && o.genre === 'avion' && o.sr < 2) o.vie = Math.min(o.vieMax, o.vie + o.vieMax * .08 * dt); // posé et arrêté sur une piste : on répare
      const hors = Math.max(Math.abs(o.p.x), Math.abs(o.p.z)) > BORD; o.hors = hors ? (o.hors ?? 0) + dt : 0; if (o.hors > 10) this.mort(o, null, { nom: 'zone' }, 'zone');
    }
    if (jeu) { const S = this.vivants.filter(o => AU_SOL.has(o.genre)); for (let i = 0; i < S.length; i++) for (let k = i + 1; k < S.length; k++) { const a = S[i], b = S[k]; let x = b.p.x - a.p.x, z = b.p.z - a.p.z; const d = Math.hypot(x, z), m = a.T.rayon + b.T.rayon - .6; if (d >= m) continue; if (d < .01) { x = 1; z = 0; } else { x /= d; z /= d; } const e = (m - d) / 2; for (const [o, s] of [[a, -1], [b, 1]]) { const nx = o.p.x + x * e * s, nz = o.p.z + z * e * s; if (libre(M, nx, nz, Math.cos(o.ca), Math.sin(o.ca), o.T.long)) { o.p.x = nx; o.p.z = nz; } o.sr *= Math.max(0, 1 - dt * 4); } } } // deux chars ne se traversent pas
    combat.maj(dt);
  }
}
