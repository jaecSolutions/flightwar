// Flightwar : chargement, menus, manche, retour après une mort, fin de partie, pièces, boutique et sauvegarde.
import * as THREE from './three.js';
import { Rendu } from './rendu.js';
import { creerMonde, peindreCarte, ambiance } from './monde.js';
import { FICHES } from './appareils.js';
import './blindes.js';
import { BATEAUX } from './bateaux.js';
import { CARTES } from './relief.js';
import { PRIX, gain, Bourse } from './pieces.js';
import { Manette, voisin } from './manette.js';
import { Commandes, BOUTONS } from './commandes.js';
import { Doigts } from './doigts.js';
import { Garage, photographier } from './garage.js';
import { Hud } from './hud.js';
import { Ath, nomDe, nb } from './ath.js';
import { Regard } from './regard.js';
import { Vues } from './vues.js';
import { Effets } from './fx.js';
import { Son } from './son.js';
import { Nav } from './ia.js';
import { Partie, terrain, LIMITE, LIMITE_EQUIPE } from './partie.js';
import { V, borne, doux, AU_SOL, VOLANTS } from './engins.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const etat = { ecran: '', panneau: '', carte: 'ville', type: 'a10', vitrine: 'ah64', T: 0, pause: false, pret: false, mort: false }, mondes = {}, genre = t => FICHES[t].genre;
const R = { volume: 70, muet: false, sens: 1, sensM: 1, inverse: false, assiste: true, qualite: 'auto', vibre: true }, son = new Son(), garage = new Garage();
let L = 1, H = 1, rendu, cam, hud, ath, regard, monde, vues = {}, P = null, cible = null;

/* ---------- Sauvegarde ---------- */

// On retient le total gagné et la liste des achats ; le solde s'en déduit. Deux copies : le navigateur, et le compte Claude quand il est là
// La clé garde l'ancien nom du jeu, pour ne pas perdre les pièces déjà gagnées
const CLE = 'rase-mottes', carnet = { total: 0, achats: [], parties: 0, victoires: 0, meilleur: 0 }, bourse = new Bourse(0);
let doc = null, nuage = false, envoi = Promise.resolve();
const solder = () => { bourse.achats = new Set(carnet.achats); bourse.solde = Math.max(0, carnet.total - carnet.achats.reduce((s, t) => s + (PRIX[t]?.prix ?? 0), 0)); };
function fusionne(d) { if (!d || typeof d !== 'object') return false; const n = k => Math.max(0, Math.min(1e6, Math.floor(+d[k] || 0))), avant = JSON.stringify(carnet); for (const k of ['total', 'parties', 'victoires', 'meilleur']) carnet[k] = Math.max(carnet[k], n(k)); carnet.achats = Object.keys(PRIX).filter(t => carnet.achats.includes(t) || (Array.isArray(d.achats) && d.achats.includes(t))); solder(); return JSON.stringify(carnet) !== avant; }
function lire() { try { const d = JSON.parse(localStorage.getItem(CLE) ?? 'null'); if (d) { fusionne(d.carnet); for (const k in R) if (typeof d.reglages?.[k] === typeof R[k]) R[k] = d.reglages[k]; if (FICHES[d.type]) etat.type = d.type; if (CARTES[d.carte]) etat.carte = d.carte; etat.options = d.options; } } catch { /* navigateur sans mémoire locale */ } }
function ecrire(partout = false) { try { localStorage.setItem(CLE, JSON.stringify({ carnet, reglages: R, type: etat.type, carte: etat.carte, options: options() })); } catch { /* tant pis */ } if (partout && doc && nuage) { const d = { ...carnet, achats: [...carnet.achats] }; envoi = envoi.then(() => doc.set(d)).catch(() => {}); } }
async function brancher() { // compte Claude : les pièces suivent d'un appareil à l'autre
  try { const c = window.claude; if (!c?.use) return; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; const d = db.doc(`data/users/${id}/bourse`), s = await d.get(); if (!s.exists && s.metadata?.fromCache) return; doc = d; nuage = true; const loin = s.exists ? s.data() : null, avant = bourse.solde; if (fusionne(loin)) caisse(avant); if (!loin || carnet.total > (loin.total ?? 0) || carnet.achats.length > (loin.achats?.length ?? 0) || carnet.parties > (loin.parties ?? 0)) { if (carnet.total || carnet.parties) ecrire(true); } else ecrire(); } catch { /* hors de Claude, ou pas connecté : le navigateur suffit */ }
}

/* ---------- Menus ---------- */

const options = () => $('#s-nb') ? { mode: $('#s-mode').value, nb: +$('#s-nb').value, niveau: +$('#s-dif').value, duree: +$('#s-dur').value } : etat.options;
const VENTE = Object.keys(PRIX).sort((a, b) => PRIX[a].prix - PRIX[b].prix), COURT = { ...Object.fromEntries(Object.entries(FICHES).map(([k, f]) => [k, f.court])), halifax: 'Frégate' };
function compter(e, a, b) { if (calme || a === b) { e.textContent = nb(b); return; } const t0 = performance.now(), id = e.dataset.c = String(t0), f = t => { if (e.dataset.c !== id) return; const k = Math.min(1, (t - t0) / 900); e.textContent = nb(a + (b - a) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(f); }; e.textContent = nb(a); requestAnimationFrame(f); }
function fiche() { const f = FICHES[etat.type]; $('#nom').textContent = f.nom; $('#role').textContent = f.role; $('#texte').textContent = f.texte; [['Vitesse', f.vitesse], ['Maniabilité', f.agilite], ['Blindage', f.blindage], ['Puissance de feu', f.feu]].forEach(([, v], i) => { $$('#stats b')[i].style.width = v + '%'; }); $('#armes-f').replaceChildren(...f.armes.map(a => Object.assign(document.createElement('li'), { textContent: a }))); caisse(); }
function caisse(avant = bourse.solde) { // solde, cadenas, boutique et bouton du hangar
  $$('.solde b').forEach(e => compter(e, avant, bourse.solde)); $$('.cartes [data-t]').forEach(b => { const t = b.dataset.t, v = !bourse.possede(t); b.setAttribute('aria-pressed', t === etat.type); b.classList.toggle('verrou', v); if (b.closest('.retour')) b.disabled = v; const p = b.querySelector('.prix'); if (p) p.hidden = !v; });
  const v = !bourse.possede(etat.type), d = $('#partir'); d.dataset.aller = v ? 'boutique' : 'jeu'; d.textContent = v ? `Débloquer pour ${PRIX[etat.type].prix} pièces` : AU_SOL.has(genre(etat.type)) ? 'Au combat' : 'Décoller';
  $$('.article').forEach(a => { const t = a.dataset.v, mien = bourse.possede(t), m = mien ? 0 : bourse.manque(t), b = a.querySelector('.acheter'); a.classList.toggle('mien', mien); a.classList.toggle('vu', t === etat.vitrine); delete b.dataset.sur; b.disabled = !mien && m > 0; b.textContent = mien ? 'Le choisir' : m ? `Il te manque ${nb(m)} pièce${m > 1 ? 's' : ''}` : 'Acheter'; });
}
function choisir(t) { etat.type = t; fiche(); ecrire(); }
function acheter(b, t) { // deux clics pour acheter : le premier demande, le second confirme
  if (bourse.possede(t)) { choisir(t); aller('hangar'); return; } if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Confirmer l’achat'; clearTimeout(b.h); b.h = setTimeout(() => { if (b.dataset.sur) caisse(); }, 4000); return; }
  const avant = bourse.solde; if (bourse.manque(t)) return; carnet.achats.push(t); solder(); etat.type = t; fiche(); caisse(avant); son.pieces(8); ecrire(true);
}
function aller(e) {
  if (e === 'jeu') { lancer(); return; } if (e === 'boutique' && PRIX[etat.type] && !bourse.possede(etat.type)) etat.vitrine = etat.type; if (e !== 'fin') arreter(); etat.ecran = e; garage.s = null; panneau(''); $$('[data-e]').forEach(n => { n.hidden = !n.dataset.e.split(' ').includes(e); }); $('#scene').dataset.ecran = e; manette.enJeu = false; if (e === 'hangar') fiche(); else caisse(); aide(); son.silence();
  $$('.cartes').forEach(c => { const b = c.querySelector(`[data-t="${etat.type}"]`); if (b && c.scrollWidth > c.clientWidth) c.scrollLeft = b.offsetLeft - c.offsetLeft - (c.clientWidth - b.offsetWidth) / 2; });
}
// Panneaux par-dessus l'écran : pause, commandes, réglages, tableau de pointage
function panneau(n) { const avant = etat.panneau; etat.panneau = n; $$('.panneau').forEach(p => { p.hidden = p.id !== 'p-' + n; }); if (n && n !== 'pointage') { const f = $(`#p-${n} [data-premier]`); if (manette.active || avant !== n) f?.focus({ focusVisible: manette.active, preventScroll: !manette.active }); } aide(); }
function pause(v = !etat.pause) { if (etat.ecran !== 'jeu' || !P || P.phase === 'fin') return; if (etat.pause === v) return; etat.pause = v; etat.fige = false; panneau(v ? 'pause' : ''); son.silence(); if (v) { commandes.relache(); manette.enJeu = false; } else if (!etat.mort) { commandes.capture(); manette.enJeu = true; } mains(); aide(); }
const retourPanneau = () => { if (etat.panneau === 'commandes' || etat.panneau === 'reglages') panneau(etat.pause ? 'pause' : ''); else if (etat.pause) pause(false); };

/* ---------- Manche ---------- */

const fil = []; let msg = { fin: -1 }, compte = 9, tDom = 0, tCible = 0, perdue = 0, survol = 0, deja = new Set(), tFin = 0, vie = 0;
function lancer() {
  if (!bourse.possede(etat.type)) { aller('boutique'); return; } son.reveille(); son.regle(R.volume / 100, R.muet); ecrire(); const o = options(); garage.cache(); monde.vues.vide(); monde.fx.vide(); monde.m.appoint.intensity = 0;
  P = new Partie(monde.M, { type: etat.type, nb: o.nb, niveau: o.niveau, duree: o.duree * 60, equipes: o.mode === 'equipes', nav: monde.nav }, monde.fx, ecoute); for (const e of P.tous) monde.vues.de(e);
  Object.assign(etat, { ecran: 'jeu', mort: false, pause: false, fige: false }); cible = null; fil.length = 0; msg = { fin: -1 }; compte = 9; tFin = 0; vie = 0; etat.vedette = null; ath.vus.clear(); regard.vue = 0; panneau(''); $$('[data-e]').forEach(n => { n.hidden = !n.dataset.e.split(' ').includes('jeu'); }); $('#scene').dataset.ecran = 'jeu'; $('#fil').replaceChildren(); $('.abattu').hidden = true; entrer();
}
function arreter() { if (!P) return; P = null; cible = null; commandes.relache(); monde.vues.vide(); monde.fx.vide(); etat.pause = etat.mort = false; mains(); }
function entrer() { // début d'une vie
  const o = P.moi; vie++; etat.mort = false; $('.vol').hidden = false; $('.abattu').hidden = true; regard.place(o); cible = null; deja.clear(); armes(o); manette.enJeu = true; commandes.capture(); consigne(); aide(); mains(); const v = vues[o.type]; $('#sil').src = v.haut; $('.coque').style.setProperty('--sil', `url(${v.haut})`); $('#sil2').hidden = !v.haut2; if (v.haut2) $('#sil2').src = v.haut2;
  $('#lAlt').textContent = AU_SOL.has(o.genre) ? 'Distance' : 'Hauteur'; $('#lGaz').textContent = { avion: 'Gaz', helico: 'Montée', char: 'Canon', dca: 'Chauffe' }[o.genre];
}
function revenir() { P.retourne(P.moi, etat.type); entrer(); ecrire(); }
const dit = (titre, sous = '', bon = true, duree = 2.2) => { msg = { titre, sous, bon, fin: etat.T + duree }; };
function alerte(titre = '', sous = '', bon = false) { const e = $('#alerte'), h = titre + '|' + sous + bon; e.hidden = !titre; if (!titre || e.dataset.h === h) return; e.dataset.h = h; e.replaceChildren(titre, Object.assign(document.createElement('span'), { textContent: sous })); e.classList.toggle('bon', bon); }
function annonce(moi, ...m) { const li = document.createElement('li'); if (moi) li.className = 'toi'; li.append(...m.map((s, i) => i % 2 ? Object.assign(document.createElement('b'), { textContent: s }) : s)); fil.unshift({ li, t: etat.T }); while (fil.length > 5) fil.pop().li.remove(); $('#fil').prepend(li); }
const VERBE = { navire: ['coule', 'coulé'], char: ['détruit', 'détruit'], dca: ['détruit', 'détruit'], avion: ['abat', 'abattu'], helico: ['abat', 'abattu'] };
const parArme = a => !a ? '' : a.obus ? (/^Fl/.test(a.nom) ? 'flèche' : /^Exp/.test(a.nom) ? 'obus explosif' : 'obus perforant') + ` de ${a.obus} mm` : a.guide ? 'missile' : a.nom === 'roquette' ? 'roquettes' : a.cal ? (a.cal < 15 ? 'mitrailleuse' : 'canon') + ` de ${String(a.cal).replace('.', ',')} mm` : '';
// Ce que la simulation annonce
function ecoute(n, d) {
  const moi = P?.moi, jeu = P?.phase !== 'fin';
  if (n === 'mort') { const { o, auteur, arme, choc } = d; monde.fx.mort(o, auteur, arme, choc); if (!jeu) return; const v = VERBE[o.genre][0];
    if (auteur === moi && o !== moi) { annonce(true, v === 'abat' ? 'Tu abats ' : v === 'coule' ? 'Tu coules ' : 'Tu détruis ', nomDe(o)); dit(`${nomDe(o)} ${VERBE[o.genre][1]}`, `+${o.T.valeur ?? 1} élimination${(o.T.valeur ?? 1) > 1 ? 's' : ''}, coque réparée`); ath.marque = 1.4; ath.tue = true; son.abattu(); manette.vibre(.5, .5, 180); if (o === cible) cible = null; }
    else if (o === moi) { mourir(auteur, arme, choc); annonce(true, '', auteur ? nomDe(auteur) : 'Tu', auteur ? ` t’${v === 'abat' ? 'abat' : 'élimine'}` : choc === 'zone' ? ' as quitté la zone' : ' t’es écrasé'); }
    else if (auteur) annonce(false, '', nomDe(auteur), ` ${v} `, nomDe(o)); else annonce(false, '', nomDe(o), o.genre === 'navire' ? ' coule' : ' s’est écrasé'); }
  else if (n === 'touche') { const { o, n: q, auteur, arme } = d; if (o === moi) { etat.rouge = Math.min(1, (etat.rouge ?? 0) + .12 + q / o.vieMax * 1.6); if (!(etat.tTouche > etat.T)) { etat.tTouche = etat.T + .07; son.touche(borne(q / o.vieMax * 5, .1, 1)); } manette.vibre(borne(q / o.vieMax * 4, .2, 1), .4, 130); } else if (auteur === moi) { ath.marque = Math.max(ath.marque, .8); ath.tue = false; if (!(etat.tBut > etat.T)) { etat.tBut = etat.T + .06; son.but(); } if (arme.obus && !o.mort && o.vie > 0) dit('Touché', `${nomDe(o)} : il lui reste ${nb(o.vie / o.vieMax * 100)} % de coque`); } }
  else if (n === 'aide' && d.a === moi) dit('Aide', `${nomDe(d.o)} est tombé grâce à toi aussi`); else if (n === 'trompe' && d.o === moi) dit('Missile trompé', 'Il a explosé sur un leurre'); else if (n === 'go') { son.compte(true); } else if (n === 'fin') finir();
}
function mourir(auteur, arme, choc) {
  etat.mort = true; etat.rouge = .8; alerte(); $('#consigne').hidden = true; commandes.relache(); manette.enJeu = false; manette.vibre(1, 1, 500); const o = P.moi, s = AU_SOL.has(o.genre), D = auteur ? auteur.p.distanceTo(o.p) : 0, lieu = { sol: 'au sol', mur: 'contre un immeuble', eau: 'dans l’eau' }[choc];
  $('#sig1').textContent = auteur ? (s ? 'Détruit par' : 'Abattu par') : FICHES[o.type].nom; $('#sig2').textContent = auteur ? nomDe(auteur) : choc === 'zone' ? 'Sorti de la zone' : 'Tu t’es écrasé'; $('#sig3').textContent = auteur ? [(FICHES[auteur.type] ?? BATEAUX[auteur.type]).nom, parArme(arme), `à ${D < 1000 ? nb(D) + ' m' : (D / 1000).toFixed(1).replace('.', ',') + ' km'}`].filter(Boolean).join(', ') : choc === 'zone' ? 'Reste à l’intérieur de la carte' : `Impact ${lieu ?? 'au sol'} à ${nb(o.s * 3.6)} km/h`;
  regard.vers.copy(cam.position).addScaledVector(regard.f, 45); regard.az2 = Math.atan2(cam.position.z - o.p.z, cam.position.x - o.p.x); etat.tMort = etat.T; caisse(); mains();
}
function finir() { tFin = etat.T + (P.moi?.mort ? .4 : 1.8); etat.mort = false; commandes.relache(); manette.enJeu = false; mains(); $('.abattu').hidden = true; dit(P.place === 1 ? 'Victoire !' : 'Fin de la manche', '', true, 3); son.note(660, 660, .5, .08, 'triangle'); son.note(880, 880, .7, .08, 'triangle', .22); }
function bilan() { // écran de fin : classement et pièces
  const L2 = P.classes, m = P.moi, i = L2.indexOf(m), g = P.gagne, avant = bourse.solde, un = L2[0], eq = P.equipes, A = P.score(0), B = P.score(1); carnet.total += g; carnet.parties++; if (i === 0) carnet.victoires++; carnet.meilleur = Math.max(carnet.meilleur, m.elim); solder(); ecrire(true); etat.ecran = 'fin'; $$('[data-e]').forEach(n => { n.hidden = !n.dataset.e.split(' ').includes('fin'); }); $('#scene').dataset.ecran = 'fin'; caisse(avant); compter($('#gagne'), 0, g); $('#pieces-s').hidden = g < 2; if (g) setTimeout(() => son.pieces(g), 250);
  $('#f-place').textContent = `${i + 1}${i ? 'e' : 'er'} sur ${L2.length}`; $('#f-qui').textContent = eq ? (A === B ? `Égalité, ${A} partout` : A > B ? `Ton équipe gagne, ${A} à ${B}` : `Ton équipe perd, ${A} à ${B}`) : i === 0 ? `Tu gagnes avec ${m.elim} élimination${m.elim > 1 ? 's' : ''}` : `${un.nom} gagne avec ${un.elim} élimination${un.elim > 1 ? 's' : ''}`;
  const S = m.stats, D = [S.tirs ? nb(S.coups / S.tirs * 100) + ' %' : 'Aucun tir', String(m.meilleure), S.missiles ? `${Math.min(S.buts, S.missiles)} / ${S.missiles}` : 'Aucun', String(S.esquives)]; $$('.bilan dd').forEach((e, k) => { e.textContent = D[k]; }); tableauScores($('#scores'), true); $('.defile').scrollTop = Math.max(0, (i - 5) * 30); aide(); if (manette.active) $('[data-e=fin] .jaune').focus({ focusVisible: true });
}
function tableauScores(corps, pieces) { const L2 = P.classes; corps.replaceChildren(...L2.map((e, i) => { const tr = document.createElement('tr'); if (e.joueur) tr.className = 'toi'; else if (P.equipes) tr.className = e.equipe ? 'eux' : 'nous'; tr.append(...[i + 1, e.nom, FICHES[e.type].nom, e.elim, e.aides, e.morts, ...(pieces ? [gain(i + 1, L2.length)] : [])].map(x => Object.assign(document.createElement('td'), { textContent: x }))); return tr; })); }

/* ---------- Tableau de bord ---------- */

const ico = (n, a = 1) => `<svg viewBox="0 0 16 34" aria-hidden="true" style="opacity:${a}"><use href="#i-${n}"/></svg>`, CANON = o => ({ ah64: 'Tourelle ', gepard: 'Canons ', tunguska: 'Canons ' }[o.type] ?? 'Canon ') + o.T.canon.cal + ' mm';
let liste = [];
function armes(o) { // une case par arme ; en jaune, celle qui partira au clic droit, ou l'obus chargé
  const T = o.T; liste = []; if (T.canon) liste.push({ nom: CANON(o), ico: 'canon', n: () => o.mun }); T.obus?.types.forEach((a, i) => liste.push({ nom: a.nom, ico: 'obus', n: () => o.obus[i], actif: () => o.iObus === i })); o.sec.forEach((s, i) => liste.push({ nom: s.A.nom, ico: s.A.ico, rang: s.A.guide && s.max <= 8 ? s.max : 0, n: () => s.n, actif: () => !T.obus && o.iArme === i })); liste.push({ nom: AU_SOL.has(o.genre) ? 'Fumigènes' : 'Leurres', ico: AU_SOL.has(o.genre) ? 'fumi' : 'leurre', n: () => o.leurres });
  $('#armes').innerHTML = liste.map(a => `<li><span>${a.nom}</span><b class="${a.rang ? 'rang' : ''}">${a.rang ? ico(a.ico).repeat(a.rang) : ico(a.ico) + '<span></span>'}</b></li>`).join(''); [...$('#armes').children].forEach((li, i) => { liste[i].li = li; liste[i].av = null; }); majArmes();
}
function majArmes() { for (const a of liste) { const n = Math.floor(a.n()), v = !!a.actif?.(), c = n + '|' + v; if (a.av === c) continue; a.av = c; a.li.classList.toggle('actif', v); a.li.classList.toggle('vide', n < 1); if (a.rang) [...a.li.lastChild.children].forEach((s, i) => { s.style.opacity = i < n ? 1 : .28; }); else a.li.querySelector('b span').textContent = nb(n); } }
const texte = (id, t) => { const e = document.getElementById(id); if (e.textContent !== t) e.textContent = t; };
function tableau() {
  const o = P.moi, s = Math.max(0, Math.ceil(P.duree - P.t)), v = Math.max(0, o.vie / o.vieMax); texte('chrono', `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`); $('#chrono').classList.toggle('presse', s < 31 && P.phase === 'jeu');
  if (P.equipes) { texte('s-toi', 'Nous'); texte('s-toi-n', String(P.score(0))); texte('s-lui', 'Eux'); texte('s-lui-n', String(P.score(1))); } else { const C = P.classes, u = C[0] === o ? C[1] : C[0]; texte('s-toi', 'Toi'); texte('s-toi-n', String(o.elim)); texte('s-lui', u.nom); texte('s-lui-n', String(u.elim)); }
  texte('coque', nb(v * 100) + ' %'); $('.coque').style.setProperty('--deg', String(1 - v)); texte('vVit', nb(o.s * 3.6) + ' km/h'); const M = P.M, h = Math.max(0, (o.h ?? 0) - (o.T.sol ?? 0)); let g = 100, tg;
  if (AU_SOL.has(o.genre)) { texte('vAlt', nb(regard.D) + ' m'); if (o.T.obus) { g = (1 - borne(o.charge / o.T.obus.recharge, 0, 1)) * 100; tg = o.charge > 0 ? o.charge.toFixed(1).replace('.', ',') + ' s' : 'Prêt'; } else { g = o.chaud * 100; tg = nb(g) + ' %'; } $('#sil2').style.rotate = -o.ly * 180 / Math.PI + 'deg'; } else { if (o.roule && o.piste) { const p = o.piste, u = (o.p.x - p.x) * Math.cos(p.a) * p.sens + (o.p.z - p.z) * Math.sin(p.a) * p.sens; texte('lAlt', 'Piste libre'); texte('vAlt', nb(Math.max(0, p.l - u)) + ' m'); } else { texte('lAlt', 'Hauteur'); texte('vAlt', nb(h) + ' m'); } if (o.genre === 'avion') { g = o.cmd.gaz * 100; tg = o.pc ? 'Maximum' : nb(g) + ' %'; } else { g = borne(50 + o.v.y * 5, 0, 100); tg = (o.v.y < -.5 ? '−' : '') + nb(Math.abs(o.v.y)) + ' m/s'; } }
  texte('vGaz', tg); $('.gaz').style.setProperty('--g', g + '%'); $('.gaz').classList.toggle('chaud', o.genre === 'dca' ? o.grippe || o.chaud > .8 : false); majArmes(); for (let i = fil.length - 1; i >= 0; i--) if (etat.T - fil[i].t > 9) fil.splice(i, 1)[0].li.remove(); if (etat.panneau === 'pointage') tableauScores($('#scores2'), false);
}
const touche = (c, m) => manette.active ? m : c;
function danger(o, M) { // le sol ou un immeuble droit devant, dans moins de deux secondes et demie
  if (o.genre !== 'avion' || o.roule || o.tv < 4) return 0; for (let t = .3; t < 2.6; t += .25) { const x = o.p.x + o.v.x * t, z = o.p.z + o.v.z * t, y = o.p.y + o.v.y * t; if (y < M.sol(x, z) + M.bati(x, z) * .95 + 4) return t; } return 0;
}
function alertes() {
  const o = P.moi, M = P.M, X = touche('X', manette.nom(2)); if (P.phase === 'depart') { const n = Math.ceil(P.rebours); if (n !== compte) { compte = n; if (n > 0) son.compte(false); } alerte(`Départ dans ${Math.max(1, n)}`, o.genre === 'avion' ? `Piste ${o.piste.n}, moteur en marche` : 'Prépare-toi', true); return; }
  const d = danger(o, M); if (o.hors > 0) alerte('Fais demi-tour', `Zone de combat quittée, ${Math.max(0, Math.ceil(10 - o.hors))} s`); else if (d && !o.posee) alerte('Remonte !', `Impact dans ${d.toFixed(1).replace('.', ',')} s`); else if (o.menaces.length) alerte('Missile en approche', o.leurres > 0 ? `${X} pour ${AU_SOL.has(o.genre) ? 'lâcher la fumée' : 'lâcher tes leurres'}` : 'Plus de leurres : vire serré, ou cache-toi');
  else if (o.genre === 'avion' && o.decroche && !o.roule && o.tv > 3) alerte('Décrochage', 'Baisse le nez et mets les gaz'); else if (etat.T < msg.fin) alerte(msg.titre, msg.sous, msg.bon); else if (o.grippe) alerte('Canon surchauffé', 'Attends qu’il refroidisse', true);
  else if (o.genre === 'avion' && o.roule) { const v0 = nb(o.T.vr * 3.6); if (o.sr < 2 && o.vie < o.vieMax) alerte('Réparation en cours', `${nb(o.vie / o.vieMax * 100)} %`, true); else if (o.cmd.gaz < .5) alerte('Mets les gaz', `${touche('W', manette.nom(0))} pour accélérer`, true); else if (o.sr < .88 * o.T.vr) alerte('Plein gaz !', `Il faut ${v0} km/h pour décoller`, true); else if (manette.active) alerte(`Stick gauche vers le ${R.inverse ? 'bas' : 'haut'}`, 'L’avion quitte la piste', true); else alerte('Lève le viseur', 'L’avion quitte la piste', true); }
  else if (o.genre === 'helico' && o.posee && vie === 1) alerte('Décolle', `Tiens ${touche('Espace', manette.nom(0))} pour monter`, true); else alerte();
}
const TOUCHES = { avion: [['Souris', 'Stick gauche', 'Viser', 'Piloter'], ['', 'Stick droit', 'Caméra'], ['W S', 'A B', 'Gaz'], ['Maj', 'A tenu', 'Plein gaz'], ['Clic gauche', 'RT', 'Canon'], ['Clic droit', 'RB', 'Missile'], ['R', 'LB', 'Changer d’arme'], ['X', 'X', 'Leurres']], helico: [['Souris', 'Stick droit', 'Viser', 'Caméra et canon'], ['W A S D', 'Stick gauche', 'Voler', 'Avancer, tourner'], ['Espace C', 'A B', 'Monter, descendre'], ['Clic gauche', 'RT', 'Canon'], ['Clic droit', 'RB', 'Roquettes'], ['X', 'X', 'Leurres']], sol: [['Souris', 'Stick droit', 'Viser', 'Caméra et tourelle'], ['W A S D', 'Stick gauche', 'Rouler'], ['Maj', 'LT', 'Lunette'], ['Clic gauche', 'RT', 'Canon'], ['Clic droit', 'RB', 'Autre arme'], ['X', 'X', 'Fumée']] };
const nomM = s => { const N = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7 }; return s.split(' ').map(m => m in N ? manette.nom(N[m]) : m).join(' '); };
function consigne() { const g = AU_SOL.has(P.moi.genre) ? 'sol' : P.moi.genre, e = $('#consigne'); etat.tCons = etat.T + (vie < 3 ? 14 : 5); const ma = manette.active; e.replaceChildren(...TOUCHES[g].filter(k => (ma ? k[1] : k[0]) && (k[2] !== 'Canon' || P.moi.T.canon || P.moi.T.obus)).map(([c, m, t, tm]) => { const s = document.createElement('span'); s.append(Object.assign(document.createElement('kbd'), { textContent: ma ? nomM(m) : c }), ' ' + (ma && tm ? tm : t)); return s; })); e.hidden = !!commandes.doigts; }
function aide() { if (!manette) return; const n = i => `<kbd>${manette.nom(i)}</kbd>`; $('#aide').innerHTML = `<span>${n(0)} Choisir</span><span>${n(1)} Retour</span>` + (etat.ecran === 'hangar' && !etat.panneau ? `<span>${n(3)} Boutique</span><span><kbd>Stick droit</kbd> Tourner</span>` : ''); $('#scene').classList.toggle('enmenu', !manette.enJeu); }

/* ---------- Image par image ---------- */

const ctr = V(), oeil = V(), but2 = V(); let voisinT = 0, voisinF = 0, voisinC = 34;
function viserCible(dt) { // la cible suit le viseur ; T passe à la suivante
  const moi = P.moi; if (moi.roule || P.phase === 'depart') { cible = moi.but = null; return; } const angle = e => Math.acos(borne(ctr.copy(e.p).sub(moi.p).normalize().dot(regard.d), -1, 1)); if (cible && (cible.mort || ((perdue = ath.vu(cible, P.t) ? 0 : perdue + dt) > 2.5))) cible = null; tCible -= dt;
  if (tCible <= 0) { tCible = .12; const m = ath.choisis(P); if (!cible) { if (m && angle(m) < .75) { cible = m; deja.clear(); } } else if (m && m !== cible && angle(m) < .055 && angle(cible) > .16) { survol += .12; if (survol > .3) { cible = m; survol = 0; deja.clear(); } } else survol = 0; } moi.but = cible;
}
function suivante() { if (cible) deja.add(cible); let m = ath.choisis(P, deja); if (!m) { deja.clear(); if (cible) deja.add(cible); m = ath.choisis(P, deja); } if (m) { cible = m; son.clic(); } }
function jouer(dt) {
  const { vues: vu, fx, m, M } = monde, moi = P.moi; etat.T += dt; const actif = !moi.mort && P.phase !== 'fin'; if (actif) { const av = moi.genre === 'avion', stick = av && manette.active; if (stick) { const [x, y] = commandes.manche(); commandes.ordres(moi, dt); regard.pilote(moi, x, y, R.assiste && cible && ath.vu(cible, P.t) && regard.devance(moi, cible, P.combat, ctr) ? regard.lead : null); } else { if (moi.genre === 'helico' && manette.active) regard.accompagne(moi, dt, Math.abs(manette.s.x) > .3 && !manette.s.rx && !moi.cmd.tir); else regard.ca = undefined; const [x, y] = commandes.visee(dt, av), monte = av && !moi.roule && moi.tv < 4 && regard.d.y < .15 && Math.abs(y) < .002 ? .09 * dt : 0; regard.tourne(moi, x, y + monte); /* juste après l'envol, le viseur monte tout seul si on ne fait rien */ commandes.ordres(moi, dt); moi.cmd.axe = null; regard.ordonne(moi, P, cible); } if (P.phase === 'depart') moi.cmd.tir = moi.cmd.tir2 = false; } else if (!moi.mort) { moi.cmd.tir = moi.cmd.tir2 = false; }
  const n = Math.max(1, Math.ceil(dt * 60 - .15)); for (let i = 0; i < n; i++) P.maj(dt / n); fx.choc = (fx.choc ?? 0) * Math.exp(-dt * 5.5); if (moi.recul === P.t || P.t - moi.recul < dt) fx.choc = Math.max(fx.choc, .55); const lun = actif && !moi.mort && commandes.lunette && AU_SOL.has(moi.genre); fx.net = lun ? moi : null; let flou = false, centre = moi.p, ombre = 42, voile = 0;
  if (!moi.mort && P.phase !== 'fin') { ath.regarde(P, dt); viserCible(dt); regard.suit(moi, M, dt, { choc: calme ? 0 : fx.choc + (moi.feu && moi.genre === 'avion' ? .07 : 0) + (moi.pc && !moi.roule ? .015 : 0), reg: moi.genre === 'avion' ? commandes.regard() : [0, 0], lunette: lun, t: etat.T }); flou = moi.genre === 'avion' && !calme; ombre = AU_SOL.has(moi.genre) ? 26 : moi.genre === 'helico' ? 38 : 44; if (regard.zoom > .5) { ctr.copy(cam.position).addScaledVector(regard.d, Math.min(regard.D, 420)); centre = ctr; ombre = 40; } commandes.freineVisee = ath.lead && Math.hypot(ath.lead.x - (ath.aim?.x ?? 0), ath.lead.y - (ath.aim?.y ?? 0)) < 70 ? .5 : 1; }
  else if (P.phase === 'fin') { voile = etat.ecran === 'fin' ? .30 : 0; camFin(dt); centre = regard.vers; }
  else { camMort(dt); centre = regard.vers; voile = .12; if (etat.T - etat.tMort > .9 && $('.abattu').hidden) { $('.vol').hidden = true; $('.abattu').hidden = false; aide(); if (manette.active) $('.abattu [aria-pressed=true]')?.focus({ focusVisible: true }); } const r = Math.max(1, Math.ceil(moi.retour)); texte('rebours', String(r)); texte('sec', r > 1 ? 'secondes' : 'seconde'); if (moi.retour <= 0) { revenir(); regard.suit(moi, M, dt, { t: etat.T }); } }
  vu.maj(P, cam, etat.T, dt, actif ? moi : null, regard.cache && actif && !moi.mort); fx.maj(P, dt, moi); bruits(dt, moi, actif); image(dt, centre, ombre, { flou, voile });
  hud.debut(); if (!moi.mort && P.phase !== 'fin' && !$('.vol').hidden) { ath.dessine(P, { t: etat.T, cible, carte: monde.carte, pistes: M.pistes, lunette: regard.zoom > .5, dt }); ath.radar($('#radar'), P, monde.carte, cible, etat.T, M.pistes); tDom -= dt; if (tDom <= 0) { tDom = .1; tableau(); alertes(); const e = $('#consigne'); if (!e.hidden && etat.T > etat.tCons) e.hidden = true; } } if (P.phase === 'fin' && etat.ecran === 'jeu' && etat.T > tFin) bilan();
}
function camMort(dt) { // on regarde tomber l'épave, puis on tourne autour du cratère
  const o = P.moi, e = monde.fx.epave() ?? o.p, sol = AU_SOL.has(o.genre), M = P.M; let r = sol ? 16 : 44; regard.az2 += dt * .12; if (sol) { const libre = a => { let d = 3; while (d < 16 && M.bati(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d) < 2) d += 1; return d - 1; }; if (etat.vm !== etat.tMort) { etat.vm = etat.tMort; let b = -1; for (let k = 0; k < 16; k++) { const a = regard.az2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .39, d = Math.min(libre(a), libre(a + .3)) - k * .1; if (d > b + .5) { b = d; etat.va = a; } } regard.az2 = etat.va; } r = Math.max(5, libre(regard.az2)); } but2.copy(e); but2.y += sol ? 1.5 : 4; oeil.set(e.x + Math.cos(regard.az2) * r, e.y + (sol ? 6 : 17), e.z + Math.sin(regard.az2) * r); const h = M.sol(oeil.x, oeil.z) + M.bati(oeil.x, oeil.z); oeil.y = Math.max(oeil.y, sol ? M.sol(oeil.x, oeil.z) + 3 + (16 - r) * .5 : h + 4); regard.plan(oeil, but2, 54, dt, 2.6, 0, 0, e); const c = monde.fx.choc; if (c > .01 && !calme) cam.position.add(ctr.set(Math.sin(etat.T * 61), Math.sin(etat.T * 53), Math.sin(etat.T * 47)).multiplyScalar(c * .8)); cam.updateMatrixWorld(true);
}
function camFin(dt) { // on suit le vainqueur, ou un pilote encore en vol
  let o = etat.vedette; if (!o || o.mort) { o = etat.vedette = P.classes.find(e => !e.mort && VOLANTS.has(e.genre)) ?? P.vivants[0]; if (!o) return; } const etroit = L < 900, menu = etat.ecran === 'fin'; if (VOLANTS.has(o.genre)) { oeil.copy(o.p).addScaledVector(o.f, 34).addScaledVector(o.r, -36); oeil.y += 11; oeil.y = Math.max(oeil.y, P.M.sol(oeil.x, oeil.z) + P.M.bati(oeil.x, oeil.z) + 5); } else { const a = etat.T * .1; oeil.set(o.p.x + 15 * Math.cos(a), o.p.y + 6, o.p.z + 15 * Math.sin(a)); } regard.plan(oeil, o.p, 46, dt, 2.4, menu && !etroit ? -.255 : 0, menu ? etroit ? -.27 : -.02 : 0, o.p);
}
function bruits(dt, moi, actif) { voisinT -= dt; if (voisinT < 0) { voisinT = .06; voisinF = 0; for (const e of P.vivants) if (e.feu && e !== moi && e.T.canon?.cad >= 20) { const D = cam.position.distanceTo(e.p), v = 1 / (1 + (D / 120) ** 1.5); if (v > voisinF) { voisinF = v; voisinC = e.T.canon.cad; } } } son.maj(actif && !moi.mort ? moi : null, dt, { verrou: moi.arme?.A.guide && cible ? moi.verrou : 0, alarme: moi.menaces.length > 0, D: ath.menace ?? 2e3, feuVoisin: voisinF, cadVoisin: voisinC }); if (moi.feu && actif) { etat.tv = (etat.tv ?? 0) - dt; if (etat.tv < 0) { etat.tv = .11; manette.vibre(.28, .5, 120); } } }
function menus(dt) { etat.T += dt; monde.m.appoint.intensity = monde.m.nom === 'ville' ? 1.5 : 0; if (etat.ecran === 'boutique') garage.boutique(monde.m, regard, etat.vitrine, etat.T, dt, calme); else garage.hangar(monde.m, regard, etat.type, etat.T, calme); monde.fx.ambiance(dt); image(dt, regard.vers, etat.ecran === 'boutique' ? 34 : 13); hud.debut(); }
function image(dt, centre, ombre, { flou = false, voile = 0 } = {}) { const { m } = monde, F = rendu.mFin.uniforms; etat.rouge = (etat.rouge ?? 0) * Math.exp(-dt * 3.2); m.maj(cam, etat.T, centre, ombre); F.uExpo.value = m.expo; F.uVoile.value += (voile - F.uVoile.value) * Math.min(1, dt * 4); F.uRouge.value = etat.ecran === 'jeu' ? Math.min(.85, etat.rouge + (P?.moi && !P.moi.mort ? .28 * doux((.34 - P.moi.vie / P.moi.vieMax) / .34) : .1)) : 0; rendu.rendre(m.scene, cam, etat.T, { dt, sols: m.flaques, flou }); }
function taille() { const r = $('#scene').getBoundingClientRect(); L = Math.max(2, Math.round(r.width)); H = Math.max(2, Math.round(r.height)); rendu.taille(L, H); hud.taille(L, H); ath.taille(L, H); regard.taille(L, H); etat.fige = false; }

/* ---------- Actions ponctuelles ---------- */

function fait(a) {
  if (a === 'pause') { if (etat.panneau === 'commandes' || etat.panneau === 'reglages') retourPanneau(); else if (etat.ecran === 'jeu') pause(); else if (etat.ecran === 'boutique') aller('hangar'); return; } if (a === 'son') { R.muet = !R.muet; son.regle(R.volume / 100, R.muet); if (etat.ecran === 'jeu') dit(R.muet ? 'Son coupé' : 'Son activé', '', true, 1.2); ecrire(); return; }
  if (!P || etat.ecran !== 'jeu' || etat.pause) return; const o = P.moi; if (a === 'pointage') { tableauScores($('#scores2'), false); panneau('pointage'); return; } if (a === 'pointage-fin') { if (etat.panneau === 'pointage') panneau(''); return; } if (a === 'libre') { if (!manette.active) dit('Clique dans l’image', 'pour que la souris commande la visée', true, 3); return; } if (o.mort) return;
  if (a === 'cible') suivante(); else if (a === 'vue') { regard.vue ^= 1; son.clic(); } else if (a === 'leurre') { if (o.leurres > 0) o.cmd.leurre = true; else if (!(o.tl > 0)) dit(AU_SOL.has(o.genre) ? 'Plus de fumigènes' : 'Plus de leurres', 'Ils reviennent avec le temps', false, 1.4); } else if (a === 'aide') { const e = $('#consigne'); if (e.hidden) { consigne(); } else e.hidden = true; }
  else if (a === 'arme') { if (o.T.obus) { o.iObus = (o.iObus + 1) % o.T.obus.types.length; if (o.charge <= 0) o.charge = o.T.obus.recharge * .55; } else if (o.sec.length > 1) o.iArme = (o.iArme + 1) % o.sec.length; son.clic(); majArmes(); }
}
const manette = new Manette({
  bouton(i, v) { if (i === 8) { fait(v ? 'pointage' : 'pointage-fin'); return; } if (v && BOUTONS[i]) fait(BOUTONS[i]); },
  geste(k) {
    if (!etat.pret) return; son.reveille(); if (k === 'menu') { if (etat.ecran === 'jeu') pause(); else if (etat.ecran === 'hangar' && !etat.panneau) $('#partir').click(); return; } if (k === 'retour') { if (etat.panneau) retourPanneau(); else if (etat.ecran !== 'jeu') aller('hangar'); return; } if (k === 'boutique') { if (etat.ecran === 'hangar' && !etat.panneau) aller('boutique'); return; }
    const zone = etat.panneau ? `#p-${etat.panneau}` : '.e:not([hidden])', C = $$(`${zone} :is(button, select, input)`).filter(b => !b.disabled && b.offsetParent); if (!C.length) return; const a = document.activeElement, ici = C.includes(a) ? a : null, but = !ici ? $(`${zone} [data-premier]`) ?? $(`${zone} [aria-pressed=true]:not(:disabled)`) ?? $(`${zone} .article.vu button:not(:disabled)`) ?? C[0] : null;
    if (ici?.type === 'range' && (k === 'gauche' || k === 'droite')) { ici.value = +ici.value + (k === 'droite' ? 1 : -1) * (+ici.step || 1) * 5; ici.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (k === 'ok') { if (!ici) { but.focus({ focusVisible: true }); return; } if (ici.tagName === 'SELECT') { ici.selectedIndex = (ici.selectedIndex + 1) % ici.options.length; ici.dispatchEvent(new Event('change', { bubbles: true })); } else { ici.click(); if (ici.matches('.hangar .cartes [data-t]')) $('#partir').focus({ focusVisible: true }); } return; }
    (but ?? voisin(C, ici, k) ?? ici).focus({ focusVisible: true, preventScroll: true }); document.activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  },
  stick(x, y, dt) { if (etat.ecran === 'hangar') { garage.az -= x * 2.4 * dt; garage.el = borne(garage.el + y * 1.5 * dt, -.09, .75); } },
  change(v) { $('#scene').classList.toggle('manette', v); if (v && etat.ecran === 'jeu' && !etat.pause && !etat.mort) { manette.enJeu = true; } aide(); if (etat.ecran === 'jeu' && P && !P.moi.mort) consigne(); },
});
const commandes = new Commandes($('#hud'), manette, R, fait), doigts = new Doigts($('#hud'), $('#doigts'), a => { son.reveille(); fait(a); });
function tactile(v) { if (!!commandes.doigts === v) return; commandes.doigts = v ? doigts : null; $('#scene').classList.toggle('tactile', v); mains(); }
const mains = () => doigts.montre(!!commandes.doigts && etat.ecran === 'jeu' && !etat.pause && !etat.mort && P?.phase !== 'fin', P?.moi.genre); // boutons au doigt : seulement quand on joue
if (matchMedia('(hover: none) and (pointer: coarse)').matches) tactile(true); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') tactile(true); else if (e.pointerType === 'mouse') tactile(false); }, true);

/* ---------- Chargement ---------- */

const TITRES = { ville: 'Construction de la ville en ruines', fjord: 'Construction du fjord' };
async function charger(nom) {
  const v = $('#charge'), barre = $('#barre-ch'), souffle = async (q, t) => { barre.style.width = Math.round(q * 100) + '%'; if (t) $('#charge p').textContent = t; await new Promise(r => setTimeout(r)); }; etat.pret = false; v.hidden = false; $('#scene').classList.remove('pret'); await souffle(.02, TITRES[nom]);
  if (!mondes[nom]) { const m = await creerMonde(rendu.r, nom, q => souffle(q * .66)), M = terrain(m.sol, nom, m.ville?.bati); await souffle(.68, 'Rues, pistes et bateaux'); const nav = new Nav(M), carte = document.createElement('canvas'); await souffle(.74); peindreCarte(carte, m, 512); const vu = new Vues(m), fx = new Effets(m, cam, son, vu); fx.dit = o => dit('Ricochet', `Le blindage de ${nomDe(o)} a tenu. Vise le côté ou l’arrière`, false, 1.8); if (!vues.a10) { await souffle(.76, 'Montage des engins'); vues = await photographier(rendu, q => souffle(.76 + .12 * q)); $$('img[data-vue]').forEach(i => { i.src = vues[i.dataset.vue].trois; }); }
    await souffle(.88, 'Derniers réglages'); for (const [i, t] of ['a10', 'f22', 'f35', 'sr71', 'ah64', 'ka52'].entries()) { fx.cMoi.prepare(rendu, m, cam, t); await souffle(.88 + .015 * (i + 1)); } const E = [...Object.keys(FICHES), ...Object.keys(BATEAUX)].map(t => vu.prends(t)), r = rendu.r, avant = r.getRenderTarget(); r.setRenderTarget(rendu.image); r.compile(m.scene, cam); r.setRenderTarget(avant); [...Object.keys(FICHES), ...Object.keys(BATEAUX)].forEach((t, i) => vu.rends(t, E[i])); mondes[nom] = { m, M, nav, carte, vues: vu, fx }; }
  monde = mondes[nom]; etat.carte = nom; ambiance(nom); $('#s-carte').value = nom; await souffle(1); v.hidden = true; $('#scene').classList.add('pret'); etat.pret = true;
}
function reglages() { // panneau de réglages : tout s'applique aussitôt
  const lie = (id, k, lit, ecrit) => { const e = $(id); ecrit(e, R[k]); const f = () => { R[k] = lit(e); if (k === 'volume') { R.muet = false; son.reveille(); } son.regle(R.volume / 100, R.muet); manette.muette = !R.vibre; if (k === 'qualite') qualite(); const o = e.closest('label')?.querySelector('output'); if (o) o.textContent = k === 'volume' ? R.volume + ' %' : R[k].toFixed(1).replace('.', ','); ecrire(); }; e.addEventListener('input', f); const o = e.closest('label')?.querySelector('output'); if (o) o.textContent = k === 'volume' ? R.volume + ' %' : R[k].toFixed(1).replace('.', ','); };
  const n = e => +e.value, v = (e, x) => { e.value = x; }, c = e => e.checked, d = (e, x) => { e.checked = x; }; lie('#r-volume', 'volume', n, v); lie('#r-sens', 'sens', n, v); lie('#r-sensm', 'sensM', n, v); lie('#r-inverse', 'inverse', c, d); lie('#r-assiste', 'assiste', c, d); lie('#r-vibre', 'vibre', c, d); lie('#r-qualite', 'qualite', e => e.value, v); manette.muette = !R.vibre; qualite();
}
const pleinE = () => Math.min(devicePixelRatio || 1, 1.5); let moy = 16, ni = 0;
function qualite() { const q = R.qualite; rendu.qualite = q === 'legere' ? 0 : 2; rendu.echelle = q === 'legere' ? Math.min(devicePixelRatio || 1, .8) : q === 'belle' ? pleinE() : Math.min(pleinE(), 1.25); if (L > 2) rendu.taille(L, H); moy = 16; ni = 0; etat.fige = false; }
function ajuste(d) { // en automatique, la finesse de l'image suit la machine : une mesure par seconde environ
  if (d > 260) return; moy += (d - moy) * .07; ni += d; if (R.qualite !== 'auto' || ni < 1100) return; ni = 0; const e = rendu.echelle; let v = e;
  if (moy > 40) { if (rendu.qualite > 0) rendu.qualite--; v = Math.max(.5, e * .76); } else if (moy > 23) { if (e < .86 && rendu.qualite > 0) rendu.qualite--; else v = Math.max(.5, e * .85); } else if (moy < 12.5) v = Math.min(pleinE(), e * 1.08); else return;
  moy = Math.min(moy, 21); if (Math.abs(v - e) > .015) { rendu.echelle = v; rendu.taille(L, H); }
}
function plein() { const d = document; if (d.fullscreenElement) d.exitFullscreen?.()?.catch?.(() => {}); else d.documentElement.requestFullscreen?.()?.catch?.(() => {}); }
async function demarrer(garde = {}) {
  try { rendu = new Rendu($('#vue')); } catch { $('#charge').innerHTML = '<p>Ton navigateur ne peut pas afficher la 3D : WebGL 2 est désactivé. Essaie avec Chrome, Edge ou Firefox à jour.</p>'; return; }
  lire(); if (garde.type && FICHES[garde.type]) etat.type = garde.type; if (CARTES[garde.carte]) etat.carte = garde.carte; const op = garde.options ?? etat.options ?? { niveau: 0 }; // première visite : niveau Recrue if (op) for (const [id, k] of [['#s-mode', 'mode'], ['#s-nb', 'nb'], ['#s-dif', 'niveau'], ['#s-dur', 'duree']]) { const e = $(id); if ([...e.options].some(o => o.value === String(op[k]))) e.value = String(op[k]); }
  await document.fonts?.load('900 20px Overpass').catch(() => {}); cam = new THREE.PerspectiveCamera(50, 1, 1, 60000); hud = new Hud($('#hud')); regard = new Regard(cam); ath = new Ath(hud, cam, regard); reglages(); taille(); await charger(etat.carte); aller('hangar');
  if (garde.gagne > 0) { const avant = bourse.solde; carnet.total += garde.gagne; solder(); caisse(avant); ecrire(); const n = $('#note'); n.hidden = false; n.textContent = `Le jeu vient d’être mis à jour. Ta manche s’est arrêtée, mais tu gardes les ${garde.gagne} pièces de ta place.`; setTimeout(() => { n.hidden = true; }, 12000); } brancher();
  $('#s-carte').addEventListener('change', async e => { garage.cache(); await charger(e.target.value); aller('hangar'); ecrire(); }); for (const id of ['#s-mode', '#s-nb', '#s-dif', '#s-dur']) $(id).addEventListener('change', () => ecrire());
  $$('.cartes [data-t]').forEach(b => b.addEventListener('click', () => { son.reveille(); son.clic(); choisir(b.dataset.t); })); $$('.article').forEach(a => { const f = () => { etat.vitrine = a.dataset.v; $$('.article').forEach(x => x.classList.toggle('vu', x === a)); }; a.addEventListener('click', f); a.addEventListener('focusin', f); a.querySelector('.acheter').addEventListener('click', e => { son.reveille(); acheter(e.currentTarget, a.dataset.v); }); });
  $$('[data-aller]').forEach(b => b.addEventListener('click', () => { son.reveille(); son.clic(); aller(b.dataset.aller); })); $$('[data-panneau]').forEach(b => b.addEventListener('click', () => { son.reveille(); son.clic(); panneau(b.dataset.panneau); })); $$('[data-ferme]').forEach(b => b.addEventListener('click', retourPanneau)); $('#reprendre').addEventListener('click', () => pause(false)); $('#quitter').addEventListener('click', () => aller('hangar')); $$('[data-plein]').forEach(b => { b.hidden = !document.fullscreenEnabled; b.addEventListener('click', plein); });
  let x0 = null, y0 = 0; const cv = $('#hud'); cv.addEventListener('pointerdown', e => { if (etat.ecran !== 'hangar') return; x0 = e.clientX; y0 = e.clientY; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (x0 === null) return; garage.az -= (e.clientX - x0) * .006; garage.el = borne(garage.el + (e.clientY - y0) * .004, -.09, .75); x0 = e.clientX; y0 = e.clientY; }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { x0 = null; });
  new ResizeObserver(taille).observe($('#scene')); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); son.silence(); } }); let avant = performance.now();
  const pas = dt => { if (etat.ecran === 'jeu' || etat.ecran === 'fin') { if (etat.pause) { if (etat.fige) return; etat.fige = true; dt = 1e-5; } jouer(dt); } else menus(dt); }; if (window.__banc) { window.__banc({ etat, pas, jouer, menus, aller, lancer, choisir, commandes, manette, rendu, regard, ath, son, mondes, monde: () => monde, P: () => P, cible: () => cible, bourse, carnet, R, V, fait, pause, taille, revenir, vues: () => vues }); return; }
  requestAnimationFrame(function boucle(ms) { requestAnimationFrame(boucle); const d = ms - avant; avant = ms; if (!etat.pret || document.hidden) return; pas(borne(d / 1000, .0005, .1)); ajuste(d); });
}
// Si la page est mise à jour pendant qu'elle est ouverte, on revient au hangar avec les pièces de la manche en cours
{ const h = window.claude?.hot, d = v => demarrer(v ?? {}).catch(e => { console.error(e); const c = $('#charge'); c.hidden = false; c.textContent = 'L’affichage 3D a échoué sur cette machine. Recharge la page, ou essaie un autre navigateur.'; }); h?.snapshot?.(() => { const enCours = P && P.phase === 'jeu' && P.t > 30; return { type: etat.type, carte: etat.carte, options: options(), gagne: enCours ? gain(P.classes.indexOf(P.moi) + 1, P.classes.length) : 0 }; }); if (h?.ready) h.ready(d); else d(h?.data); }
