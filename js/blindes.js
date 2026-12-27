// Chars et véhicules antiaériens. Repère local : x à droite, y en haut (0 = le sol), z vers l'arrière. Unités : mètres.
// Tourelle et canon sont dessinés dans le repère de la caisse, puis accrochés à leur pivot : le camouflage reste continu.
import * as THREE from './three.js';
import { TAU, peau, corps, tour, cyl, tige, boite, ellip, bouge, miroir, deux, maille, geometrie } from './formes.js';
import { ajouter, matPeau, autocollants, carene, ACIER, SOMBRE } from './appareils.js';

const DEUX = [1, -1], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), NOIR = { c: '#141516', rug: .92 }, OPTIQUE = { c: '#0d1a21', rug: .08, metal: .55 }, GOMME = { c: '#1d1c1b', rug: .95 }, CHENILLE = { c: '#4a4239', rug: .62, metal: .55 }, CORDE = { c: '#3b3a37', rug: .7, metal: .5 };

/* ---------- Fiches ---------- */

const F = {
  m24: { nom: 'M24 Chaffee', court: 'M24', role: 'Char léger', genre: 'char',
    texte: 'Petit, rapide et discret. Il contourne les gros chars par les ruelles et frappe dans l’arrière, là où le blindage est mince.',
    armes: ['Canon 75 mm, 4,5 s pour recharger', 'Mitrailleuse 12,7 mm contre les avions', 'Fumigènes'], vitesse: 13, agilite: 64, blindage: 46, feu: 52 },
  tiger: { nom: 'Tiger I', court: 'Tiger I', role: 'Char lourd', genre: 'char',
    texte: 'Une forteresse. Son canon de 88 mm perce de loin et son blindage avant encaisse, mais il avance et tourne lentement.',
    armes: ['Canon 88 mm, 7 s pour recharger', 'Deux mitrailleuses 7,9 mm', 'Fumigènes'], vitesse: 9, agilite: 24, blindage: 96, feu: 86 },
  leclerc: { nom: 'Leclerc', court: 'Leclerc', role: 'Char de combat moderne', genre: 'char',
    texte: 'Il tire juste en roulant à pleine vitesse, et son chargeur automatique enchaîne les obus. Le plus complet, mais pas le plus blindé.',
    armes: ['Canon 120 mm, 5 s pour recharger', 'Mitrailleuse 12,7 mm', 'Fumigènes'], vitesse: 17, agilite: 58, blindage: 84, feu: 96 },
  gepard: { nom: 'Flakpanzer Gepard', court: 'Gepard', role: 'Antiaérien à canons', genre: 'dca',
    texte: 'Deux canons de 35 mm guidés par radar : un avion qui passe trop bas est haché en une seconde. Faible contre les chars.',
    armes: ['2 canons 35 mm guidés par radar', 'Radar de veille, 15 km', 'Fumigènes'], vitesse: 15, agilite: 52, blindage: 48, feu: 80 },
  tunguska: { nom: '9K22 Tunguska', court: 'Tunguska', role: 'Antiaérien à canons et missiles', genre: 'dca',
    texte: 'Huit missiles pour les avions lointains, quatre tubes de 30 mm pour ceux qui passent quand même. Haut et peu blindé : cache-toi.',
    armes: ['2 canons doubles 30 mm', '8 missiles antiaériens', 'Radar de veille, 18 km'], vitesse: 15, agilite: 46, blindage: 40, feu: 90 },
};
// trois tons de camouflage, netteté, boue, visibilité des panneaux
const T = {
  m24: ['#4b4a2e', '#3f4029', '#575438', .12, 1, .35], tiger: ['#8b7c52', '#6d6a42', '#775c3e', .07, 1, .30], leclerc: ['#4b5537', '#594534', '#24261f', .012, .85, .35],
  gepard: ['#4d5339', '#434a32', '#595d42', .12, .9, .40], tunguska: ['#3d4a33', '#344029', '#4a553d', .10, .95, .40],
};

/* ---------- Train de roulement ---------- */

// Courroie tendue autour de cercles [z, y, r], dans l'ordre : dessous d'arrière en avant, devant, dessus d'avant en arrière, derrière.
// Un rayon nul est un simple point de passage : il sert à dessiner le mou du brin supérieur.
function courroie(C, ep) {
  const U = C.map(([z, y, r]) => [-z, y, r ? r + ep / 2 : 0]), n = U.length, P = [];
  const nor = (A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], D = Math.hypot(dx, dy), ex = dx / D, ey = dy / D, s = (A[2] - B[2]) / D, c = Math.sqrt(Math.max(0, 1 - s * s)); return Math.atan2(ey * s - ex * c, ex * s + ey * c); };
  const N = U.map((A, i) => nor(A, U[(i + 1) % n]));
  U.forEach((A, i) => { const a = N[(i + n - 1) % n]; let d = N[i] - a; d -= Math.round(d / TAU) * TAU; const k = A[2] && d > 0 ? Math.max(1, Math.ceil(d / .14)) : 0; for (let j = 0; j <= k; j++) { const t = a + d * (k ? j / k : .5); P.push([A[0] + Math.cos(t) * A[2], A[1] + Math.sin(t) * A[2]]); } });
  P.push(P[0]); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = L.at(-1), Q = []; let i = 0; for (let k = 0; k < 1024; k++) { const s = total * k / 1024; while (L[i + 1] < s) i++; const f = (s - L[i]) / (L[i + 1] - L[i] || 1); Q.push(P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f); }
  return { Q, total };
}
const ROUL = {}, a2 = [0, 0], b2 = [0, 0], M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4();
const lire = (Q, s, r) => { s = (s - Math.floor(s)) * 1024; const i = s | 0, f = s - i, j = (i + 1) % 1024; r[0] = Q[i * 2] + (Q[j * 2] - Q[i * 2]) * f; r[1] = Q[i * 2 + 1] + (Q[j * 2 + 1] - Q[i * 2 + 1]) * f; };
// Fait avancer les chenilles et tourner les roues. gauche, droite : distances parcourues en mètres
export function roule(g, gauche, droite = gauche) {
  const R = ROUL[g.userData.type], { maillons, roues } = g.userData.parts; if (!R) return; let n = 0; const h = R.pas / R.total / 2;
  for (const [c, d] of [[-1, gauche], [1, droite]]) for (let i = 0; i < R.N; i++) {
    const s = (i * R.pas - d) / R.total; lire(R.Q, s - h, a2); lire(R.Q, s + h, b2); let u = b2[0] - a2[0], v = b2[1] - a2[1]; const l = Math.hypot(u, v) || 1; u /= l; v /= l;
    maillons.setMatrixAt(n++, M4.set(1, 0, 0, c * R.x, 0, -u, v, (a2[1] + b2[1]) / 2, 0, -v, -u, -(a2[0] + b2[0]) / 2, 0, 0, 0, 1));
  }
  maillons.instanceMatrix.needsUpdate = true;
  roues.forEach((w, k) => { let q = 0; for (const [c, d] of [[-1, gauche], [1, droite]]) for (const [x, y, z, r, ph = 0] of R.K[k]) { M4.makeRotationX(c < 0 ? d / r + ph : -d / r + ph); if (c < 0) M4.premultiply(M5.makeRotationY(Math.PI)); w.setMatrixAt(q++, M4.setPosition(c * x, y, z)); } w.instanceMatrix.needsUpdate = true; });
}
function train(g, type, { x, ep, pas, bas, avant, dessus, arriere, maillon, roues }) {
  const M = matPeau(type), B = courroie([...bas, avant, ...dessus, arriere], ep), N = Math.round(B.total / pas); ROUL[type] = { Q: B.Q, total: B.total, N, pas: B.total / N, x, K: roues.map(r => r.L) };
  const inst = (geo, n, nom) => { const m = new THREE.InstancedMesh(geometrie(geo), M, n); m.name = nom; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); };
  inst(maillon, N * 2, 'maillons'); for (const r of roues) inst(r.geo, r.L.length * 2, 'roue');
}
const apres = g => { const r = []; g.traverse(o => { if (o.name === 'roue') r.push(o); }); g.userData.parts.maillons = g.getObjectByName('maillons'); g.userData.parts.roues = r; roule(g, 0, 0); };
// Mou du brin supérieur entre deux rouleaux porteurs
const mou = (L, f) => L.flatMap((a, i) => i < L.length - 1 ? [a, [(a[0] + L[i + 1][0]) / 2, (a[1] + a[2] + L[i + 1][1] + L[i + 1][2]) / 2 + .02 - f, 0]] : [a]);
const tourne = m => bouge(m, 0, 0, 0, 0, Math.PI / 2); // axe z vers axe x : la face extérieure regarde +x
// Galet : bandage de caoutchouc, disque peint en creux, moyeu, boulons
const galet = (r, l, c, { trous = 0, ajour = .55, moyeu = .24 } = {}) => tourne([
  tour([[-l / 2, r * .8], [-l / 2, r * .97], [-l / 2 + .02, r], [l / 2 - .02, r], [l / 2, r * .97], [l / 2, r * .83]], { ...GOMME, seg: 26 }),
  tour([[l / 2 - .008, r * .84], [l / 2 - .05, r * .74], [l / 2 - .075, r * .42], [l / 2 - .01, r * .34], [l / 2 + .03, r * moyeu], [l / 2 + .03, 0]], { c, rug: .8, seg: 24, angle: 34 }), tour([[-l / 2 + .03, 0], [-l / 2 + .03, r * .82]], { ...NOIR, seg: 16, libre: true, inverse: true }),
  Array.from({ length: 8 }, (_, k) => cyl(l / 2 - .02, l / 2 + .02, r * .035, r * .035, { c, rug: .6, seg: 6, x: Math.cos(k / 8 * TAU) * r * .31, y: Math.sin(k / 8 * TAU) * r * .31 })),
  Array.from({ length: trous }, (_, k) => cyl(l / 2 - .072, l / 2 - .052, r * .12, r * .12, { ...NOIR, seg: 10, x: Math.cos(k / trous * TAU) * r * ajour, y: Math.sin(k / trous * TAU) * r * ajour }))]);
// Barbotin : couronne dentée. Poulie : même chose, sans dents.
const barbotin = (r, l, c, dents = 14) => tourne([tour([[-l / 2, 0], [-l / 2, r * .86], [-l / 2 + .04, r * .9], [-l / 2 + .04, r * .3], [l / 2 - .04, r * .3], [l / 2 - .04, r * .9], [l / 2, r * .86], [l / 2 - .02, r * .52], [l / 2 + .03, r * .42], [l / 2 + .03, 0]], { c, rug: .75, seg: 24, angle: 30 }),
  Array.from({ length: dents }, (_, k) => [-1, 1].map(s => bouge(boite(r * .96, 0, 0, r * .2, r * .14, .035, ACIER), 0, 0, s * (l / 2 - .02), 0, 0, k / dents * TAU))), Array.from({ length: 6 }, (_, k) => cyl(l / 2 - .035, l / 2 - .01, r * .1, r * .1, { ...NOIR, seg: 8, x: Math.cos((k + .5) / 6 * TAU) * r * .68, y: Math.sin((k + .5) / 6 * TAU) * r * .68 }))]);
// Maillon : plaque, crampon, axe et dent de guidage. Repère : y vers l'extérieur, z le long de la chenille
const maillon = (larg, pas, ep, { patins = false, axes = false } = {}) => [boite(0, 0, 0, larg, ep, pas * .86, CHENILLE), patins ? [-1, 1].map(s => boite(s * larg * .245, ep / 2 + .014, 0, larg * .43, .03, pas * .60, GOMME)) : [boite(0, ep / 2 + .012, 0, larg * .97, .026, pas * .24, CHENILLE), axes ? [] : [-1, 1].map(s => boite(s * larg * .34, ep / 2 + .008, pas * .22, larg * .14, .018, pas * .4, CHENILLE))],
  tige([-larg / 2 - .01, 0, pas / 2], [larg / 2 + .01, 0, pas / 2], ep * .40, { ...ACIER, seg: 6 }), boite(0, -ep / 2 - .035, 0, .035, .07, pas * .42, CHENILLE)];

/* ---------- Pièces communes ---------- */

// Volume en tranches horizontales : [y, demi-contour [x, z] de l'avant vers l'arrière], fermé par symétrie
const tranches = (S, o) => peau(S.map(([y, p]) => { const q = p.slice(p[0][0] === 0 ? 1 : 0, p.at(-1)[0] === 0 ? -1 : undefined).reverse(); return [...p, ...q.map(([x, z]) => [-x, z])].map(([x, z]) => [x, y, z]); }), o);
// Accroche un groupe à son pivot, dessiné en coordonnées de la caisse
function pivot(parent, nom, p, base, ...mailles) { const q = new THREE.Group(); q.name = nom; q.position.set(p[0] - base[0], p[1] - base[1], p[2] - base[2]); for (const m of mailles) { m.position.set(-p[0], -p[1], -p[2]); q.add(m); } parent.add(q); return q; }
const pivotTube = (canon, p, ...M) => { const q = new THREE.Group(); q.name = 'tube'; for (const m of M) { m.position.set(-p[0], -p[1], -p[2]); q.add(m); } canon.add(q); return q; }; // recule au tir
const trappe = (x, y, z, r, P, o = {}) => [bouge(cyl(0, .05, r, r * .94, { ...P, seg: 18 }), x, y, z, -Math.PI / 2), bouge(cyl(.05, .065, r * .35, r * .3, { ...P, seg: 10 }), x, y, z, -Math.PI / 2), boite(x, y + .03, z + r, r * .7, .05, .08, P)];
const episcope = (x, y, z, ry = 0, l = .16) => [bouge(boite(0, .035, 0, l, .09, .09, SOMBRE), x, y, z, 0, ry), bouge(boite(0, .045, -.048, l * .8, .05, .012, OPTIQUE), x, y, z, 0, ry)];
const phare = (x, y, z, r = .075) => [cyl(z - .06, z + .07, r, r * .7, { ...SOMBRE, x, y }), cyl(z - .068, z - .058, r * .84, r * .84, { c: '#d9d2b0', rug: .2, metal: .3, x, y })];
const antenne = (x, y, z, h, p = .12) => tige([x, y, z], [x + p * .2, y + h, z + p * h], .012, { ...NOIR, r2: .004, seg: 4 });
const cable = (P, r = .018) => P.slice(1).map((b, i) => tige(P[i], b, r, { ...CORDE, seg: 5 }));
const tole = (x, y, z, lx, ly, lz, P) => boite(x, y, z, lx, ly, lz, P);
function mitrailleuse(x, y, z, L = 1.25, e = 1, site = .12) { return bouge([boite(0, 0, .12, .09, .13, .62, SOMBRE), cyl(-L * .82, -.18, .018, .028, ACIER), cyl(-.62, -.18, .036, .036, { ...SOMBRE, seg: 10 }), boite(.13, .02, .05, .16, .17, .24, { c: '#4a4a34', rug: .8 }), tige([0, -.05, .1], [0, -.34, .1], .03, SOMBRE), boite(0, .02, .47, .16, .03, .05, SOMBRE)], x, y, z, site, 0, 0, e); }
const jerrycan = (x, y, z, ry = 0, c = '#5a5836') => bouge([boite(0, 0, 0, .34, .44, .15, { c, rug: .8 }), boite(0, .25, 0, .2, .04, .06, { c, rug: .8 })], x, y, z, 0, ry);
const sac = (x, y, z, l, r, ry = 0, c = '#6b634a') => bouge(corps([[-l / 2, 0, r * .55, r * .5, r * .5], [-l / 2 + .05, 0, r, r, r * .9], [l / 2 - .05, 0, r, r, r * .9], [l / 2, 0, r * .55, r * .5, r * .5]], { c, rug: .95, seg: 10, pas: 2 }), x, y, z, 0, ry);

/* ---------- M24 Chaffee ---------- */

function m24(g) {
  const P = { c: '#4b4a2e', camo: 1, rug: .84, angle: 30 }, M = matPeau('m24'), c = '#4b4a2e';
  train(g, 'm24', { x: 1.255, ep: .05, pas: .14, bas: [[1.55, .39, .325], [-1.36, .39, .325]], avant: [-2.12, .73, .285], dessus: mou([[-.95, .955, .085], [.12, .955, .085], [1.18, .955, .085]], .035), arriere: [2.14, .66, .27], maillon: maillon(.41, .14, .05), roues: [
    { geo: galet(.325, .30, c, { trous: 6 }), L: [-1.36, -.63, .10, .82, 1.55].map(z => [1.255, .39, z, .325, z]) }, { geo: barbotin(.29, .36, c, 13), L: [[1.255, .73, -2.12, .31]] }, { geo: galet(.27, .28, c, { trous: 5 }), L: [[1.255, .66, 2.14, .27]] }, { geo: galet(.085, .26, c), L: [-.95, .12, 1.18].map(z => [1.255, .955, z, .085]) }] });
  const caisse = [[-2.52, [[0, .87], [.86, .87], [.98, .84], [.98, .80], [.96, .76], [.94, .67], [0, .65]]], [-2.02, [[0, 1.08], [.98, 1.08], [1.04, 1.04], [1.04, 1.0], [1.02, .98], [1.02, .47], [0, .45]]], [-1.52, [[0, 1.30], [1.08, 1.30], [1.38, 1.12], [1.40, 1.05], [1.02, 1.04], [1.02, .44], [0, .43]]],
    [-1.24, [[0, 1.42], [1.14, 1.42], [1.46, 1.12], [1.46, 1.05], [1.02, 1.04], [1.02, .44], [0, .43]]], [1.9, [[0, 1.42], [1.14, 1.42], [1.46, 1.12], [1.46, 1.05], [1.02, 1.04], [1.02, .44], [0, .43]]], [2.32, [[0, 1.36], [1.12, 1.36], [1.44, 1.12], [1.44, 1.05], [1.02, 1.04], [1.02, .5], [0, .48]]], [2.52, [[0, 1.0], [1.06, 1.0], [1.38, .98], [1.38, .95], [1.0, .93], [1.0, .62], [0, .6]]]];
  g.add(maille([carene(caisse, P), deux([boite(1.25, 1.07, -.05, .47, .028, 4.7, P), bouge(boite(0, 0, 0, .47, .028, .24, P), 1.25, 1.03, -2.50, -.40), bouge(boite(0, 0, 0, .47, .028, .20, P), 1.25, .92, -2.655, -1.0), bouge(boite(0, 0, 0, .47, .028, .30, P), 1.25, 1.01, 2.42, .42), boite(1.24, 1.21, 1.15, .36, .22, .9, P), boite(1.24, 1.19, -.75, .34, .18, .5, P)]), // garde-boue et coffres
    deux([trappe(.46, 1.42, -1.02, .23, P), episcope(.46, 1.47, -1.16), phare(.72, 1.2, -2.0), tige([.60, 1.08, -2.06], [.60, 1.33, -2.12], .014, P), tige([.60, 1.33, -2.12], [.84, 1.33, -2.12], .014, P), tige([.84, 1.33, -2.12], [.84, 1.08, -2.06], .014, P), tige([.62, .72, -2.60], [.62, .84, -2.50], .035, ACIER)]),
    bouge(boite(0, 0, 0, .74, .035, .54, P), 0, 1.165, -1.90, -.415), ellip(.52, 1.10, -1.98, .15, .15, .15, P), cyl(-2.42, -2.02, .018, .022, { ...ACIER, x: .52, y: 1.10 }), // trappe de visite et mitrailleuse de caisse
    [-.62, 0, .62].map(x => boite(x, 1.435, 1.42, .5, .03, .78, { ...P, camo: 0, c: '#35341f' })), Array.from({ length: 9 }, (_, k) => boite(0, 1.455, 1.08 + k * .085, 1.7, .012, .03, NOIR)), deux(tige([.34, .92, 2.52], [.34, .92, 2.66], .05, SOMBRE)), cable([[-1.0, 1.44, 1.9], [-1.06, 1.45, 1.2], [-1.05, 1.45, .4], [-1.0, 1.45, -.4]]), sac(.62, 1.52, 2.05, .8, .11), sac(-.4, 1.52, 2.1, .7, .1, .1, '#54512f'),
  ], M));
  const R = [0, 1.42, -.12], C = [0, 1.80, -.86];
  const t = pivot(g, 'tourelle', R, [0, 0, 0], maille([cyl(0, 0, 0, 0), bouge(cyl(0, .06, .82, .82, { ...P, seg: 30 }), 0, 1.41, -.12, -Math.PI / 2),
    tranches([[1.46, [[0, -1.0], [.46, -.99], [.84, -.64], [1.0, -.05], [.98, .5], [.78, 1.0], [.48, 1.22], [0, 1.25]]], [1.80, [[0, -1.08], [.48, -1.06], [.87, -.68], [1.03, -.05], [1.01, .52], [.82, 1.14], [.52, 1.42], [0, 1.45]]], [2.12, [[0, -.86], [.42, -.84], [.72, -.5], [.87, 0], [.86, .5], [.72, 1.02], [.48, 1.28], [0, 1.3]]], [2.21, [[0, -.66], [.34, -.64], [.58, -.36], [.72, 0], [.71, .5], [.6, .9], [.4, 1.1], [0, 1.12]]]], { ...P, angle: 46 }),
    bouge(tour([[0, .33], [.16, .31], [.21, .25], [.21, 0]], { ...P, seg: 20 }), -.40, 2.18, .28, -Math.PI / 2), Array.from({ length: 6 }, (_, k) => { const a = k / 6 * TAU; return bouge(boite(0, .1, -.318, .16, .05, .02, OPTIQUE), -.40, 2.18, .28, 0, a); }), trappe(.36, 2.20, .24, .24, P), // tourelleau et trappe
    mitrailleuse(.30, 2.62, .98, 1.5, 1, .10), tige([.30, 2.2, 1.08], [.30, 2.36, 1.08], .05, SOMBRE), boite(0, 1.86, 1.52, .84, .36, .16, P), antenne(-.55, 2.12, 1.05, 2.3), sac(0, 2.02, 1.66, .9, .1), jerrycan(.3, 1.8, 1.66, 0, '#565434'),
  ], M));
  autocollants(t, [...DEUX.flatMap(s => [['etoile', [s * 1.045, 1.78 - R[1], .24 - R[2]], [s, .16, .04], null, .52, '#d9d7c8'], ['24', [s * .985, 1.83 - R[1], .82 - R[2]], [s, .1, .30], null, .28, '#d9d7c8']])]);
  autocollants(g, [['etoile', [0, 1.20, -1.88], [0, .915, -.403], [1, 0, 0], .44, '#cfcdbd'], ['FW', [.78, .96, 2.54], [0, .1, 1], [1, 0, 0], .17, '#d9d7c8'], ...DEUX.map(s => ['24', [s * 1.32, 1.27, .15], [s, .72, 0], null, .20, '#d9d7c8'])]);
  const q = pivot(t, 'canon', C, R, maille([bouge(corps([[-.10, 0, .50, .24, .24, 4, 4], [.02, 0, .56, .29, .30, 4, 4], [.20, 0, .58, .31, .32, 4, 4]], P), 0, 1.79, -1.12), cyl(-1.27, -1.2, .035, .035, { ...NOIR, x: .30, y: 1.82 })], M));
  pivotTube(q, C, maille([tour([[-1.86, .085], [-1.84, .118], [-1.2, .125], [-1.1, .125]], { ...P, y: 1.80, seg: 18 }), tour([[-3.02, .062], [-1.86, .075]], { ...P, y: 1.80, seg: 16 }), tour([[-3.10, .05], [-3.10, .076], [-3.02, .076], [-3.0, .062]], { ...P, y: 1.80, seg: 16 }), cyl(-3.101, -3.09, .042, .042, { ...NOIR, y: 1.80 })], M));
  return { sol: 0, rayon: 3, sol0: true, haut: 2.5, bouches: [[0, 0, -3.12 - C[2]]], ligne: C, canon: [0, 1.8, -3.1], tuyeres: [[.34, .95, 2.6], [-.34, .95, 2.6]], bouts: [] };
}

/* ---------- Tiger I ---------- */

function tiger(g) {
  const c = '#8b7c52', P = { c, camo: 1, rug: .84, angle: 24 }, M = matPeau('tiger'), z = i => -2.02 + i * .52;
  train(g, 'tiger', { x: 1.42, ep: .06, pas: .135, bas: [[z(7), .475, .40], [z(0), .475, .40]], avant: [-2.76, .83, .40], dessus: [[-2.20, 1.11, 0], [-1.82, .985, 0], [-1.42, .925, 0], [-.5, .905, 0], [.7, .905, 0], [1.6, .915, 0], [2.15, .965, 0]], arriere: [2.62, .68, .30], maillon: maillon(.70, .135, .06), roues: [
    { geo: galet(.40, .10, c, { moyeu: .30 }), L: [0, 2, 4, 6].flatMap(i => [[1.70, .475, z(i), .40, i], [1.27, .475, z(i), .40, i]]) }, { geo: galet(.40, .10, c, { moyeu: .30 }), L: [1, 3, 5, 7].flatMap(i => [[1.555, .475, z(i), .40, i], [1.12, .475, z(i), .40, i]]) },
    { geo: barbotin(.42, .52, c, 20), L: [[1.42, .83, -2.76, .43]] }, { geo: galet(.30, .46, c), L: [[1.42, .68, 2.62, .30]] }] });
  const caisse = [[-3.10, [[0, 1.10], [1.02, 1.10], [1.03, 1.09], [1.03, 1.08], [1.03, 1.06], [1.02, .88], [0, .88]]], [-2.98, [[0, 1.30], [1.02, 1.30], [1.03, 1.29], [1.03, 1.28], [1.03, 1.26], [1.02, .66], [0, .66]]], [-2.42, [[0, 1.33], [1.02, 1.33], [1.56, 1.33], [1.56, 1.31], [1.03, 1.29], [1.02, .47], [0, .47]]],
    [-2.40, [[0, 1.34], [1.04, 1.34], [1.56, 1.34], [1.56, 1.29], [1.03, 1.28], [1.02, .47], [0, .47]]], [-2.32, [[0, 1.83], [1.04, 1.83], [1.56, 1.83], [1.56, 1.29], [1.03, 1.28], [1.02, .47], [0, .47]]], [2.92, [[0, 1.83], [1.04, 1.83], [1.56, 1.83], [1.56, 1.29], [1.03, 1.28], [1.02, .47], [0, .47]]], [3.14, [[0, 1.24], [1.0, 1.24], [1.03, 1.23], [1.03, 1.2], [1.03, 1.18], [1.02, .80], [0, .80]]]];
  g.add(maille([carene(caisse, P), deux([boite(1.60, 1.30, .35, .42, .025, 5.3, P), bouge(boite(0, 0, 0, .74, .03, .62, P), 1.43, 1.22, -2.86, -.40), bouge(boite(0, 0, 0, .74, .03, .42, P), 1.43, 1.20, 3.16, .42), [-1.55, -.35, .85, 2.05].map(q => boite(1.80, 1.20, q, .018, .20, 1.16, P))]), // garde-boue, jupes
    [boite(-.52, 1.60, -2.41, .62, .24, .10, P), boite(-.52, 1.585, -2.465, .36, .045, .02, NOIR)], [ellip(.56, 1.58, -2.38, .21, .19, .16, P), cyl(-2.78, -2.45, .022, .026, { ...ACIER, x: .56, y: 1.58 })], // fente du pilote et mitrailleuse
    deux([trappe(.62, 1.83, -1.98, .27, P), phare(1.25, 1.47, -2.60, .095), boite(.86, 1.02, -3.13, .10, .22, .10, P), tige([.86, .96, -3.2], [.86, .96, -3.06], .05, ACIER)]), [-.42, .42].map(x => [cyl(3.08, 3.38, 0, 0), bouge(cyl(0, .86, .165, .165, { c: '#3a2f28', rug: .8, metal: .4, seg: 18 }), x, .98, 3.27, -Math.PI / 2), bouge(cyl(.86, .97, .17, .10, { c: '#2a2320', rug: .9, seg: 18 }), x, .98, 3.27, -Math.PI / 2), boite(x, 1.32, 3.44, .40, .62, .02, P)]), // échappements verticaux
    boite(0, 1.845, 2.3, 2.0, .03, .95, { ...P, camo: .5, c: '#6d6242' }), deux(Array.from({ length: 7 }, (_, k) => boite(1.02, 1.865, 1.95 + k * .115, .55, .02, .05, NOIR))), bouge(cyl(0, .05, .30, .28, { ...P, seg: 20 }), 0, 1.85, 2.3, -Math.PI / 2),
    cable([[1.38, 1.86, -1.9], [1.42, 1.87, -.8], [1.41, 1.87, .4], [1.38, 1.87, 1.5], [1.30, 1.87, 1.75]], .024), cable([[-1.38, 1.86, 1.7], [-1.42, 1.87, .6], [-1.41, 1.87, -.6], [-1.36, 1.87, -1.7]], .024), boite(1.36, 1.88, .3, .07, .05, 1.5, { c: '#6b4e30', rug: .9 }), boite(-1.02, 1.9, 2.7, .7, .12, .3, { ...P, camo: 0, c: '#5a5138' }),
    Array.from({ length: 5 }, (_, k) => bouge(boite(0, 0, 0, .66, .14, .05, CHENILLE), 0, .99 - .0 * k, -3.11, 0).p ? bouge(boite(0, 0, 0, .13, .30, .045, CHENILLE), -.34 + k * .17, 1.0, -3.09, -.3) : []),
  ], M));
  const R = [0, 1.83, -.10], C = [0, 2.22, -1.02], arc = k => Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI / 2; return [Math.cos(a) * 1.02 * k, .12 + Math.sin(a) * 1.04 * k]; });
  const t = pivot(g, 'tourelle', R, [0, 0, 0], maille([bouge(cyl(0, .06, .92, .92, { ...P, seg: 30 }), 0, 1.81, -.10, -Math.PI / 2),
    tranches([[1.88, [[0, -.93], [.82, -.93], [.96, -.42], ...arc(1)]], [2.60, [[0, -.90], [.80, -.90], [.945, -.42], ...arc(.985)]], [2.645, [[0, -.80], [.74, -.80], [.89, -.40], ...arc(.93)]]], { ...P, angle: 34 }),
    corps([[1.10, 2.25, .70, .27, .28, 5, 5], [1.30, 2.25, .70, .27, .28, 5, 5], [1.46, 2.25, .62, .25, .26, 5, 5]], { ...P, seg: 28, pas: 1 }), boite(0, 2.535, 1.27, 1.28, .03, .34, P), // coffre arrière
    bouge(tour([[0, .37], [.27, .37], [.30, .34], [.30, 0]], { ...P, seg: 24 }), -.48, 2.63, .36, -Math.PI / 2), Array.from({ length: 5 }, (_, k) => bouge(boite(0, .165, -.368, .20, .035, .02, NOIR), -.48, 2.63, .36, 0, k / 5 * TAU + .3)), trappe(.40, 2.64, -.02, .25, P), bouge(ellip(0, .02, 0, .17, .08, .17, P), .18, 2.64, .62), episcope(.42, 2.64, -.52),
    deux([[0, 1, 2].map(k => bouge(cyl(-.18, .10, .05, .05, { ...SOMBRE, seg: 10 }), 1.02, 2.53, -.62 + k * .13, .75, -.5, 0)), boite(1.0, 2.47, -.50, .05, .08, .46, P)]), deux(Array.from({ length: 4 }, (_, k) => bouge(boite(0, 0, 0, .045, .50, .13, CHENILLE), 1.055 - .006 * k * k * .5, 2.22, .02 + k * .155, 0, -.04 - k * .075))), // fumigènes et maillons de rechange
    antenne(.72, 2.62, .82, 2.1),
  ], M));
  autocollants(t, DEUX.map(s => ['131', [s * .915, 2.11 - R[1], -.60 - R[2]], [s, .02, -.27], null, .36, '#8c2418']));
  autocollants(g, [...DEUX.flatMap(s => [['131', [s * 1.565, 1.58, 1.55], [s, 0, 0], null, .34, '#8c2418'], ['FW', [s * 1.565, 1.58, -1.75], [s, 0, 0], null, .26, '#e4ddc4']]), ['FW', [-.72, 1.02, 3.17], [0, .2, 1], [1, 0, 0], .2, '#e4ddc4']]);
  const q = pivot(t, 'canon', C, R, maille([corps([[-1.27, 2.21, .70, .235, .235, 6, 6], [-1.22, 2.21, .78, .29, .29, 6, 6], [-1.0, 2.21, .80, .31, .31, 6, 6]], { ...P, seg: 30, pas: 1 }), corps([[-1.44, 2.22, .24, .19, .19, 3, 3], [-1.24, 2.22, .30, .24, .24, 3, 3]], { ...P, pas: 1 }), [-.43, -.57].map(x => cyl(-1.29, -1.26, .035, .035, { ...NOIR, x, y: 2.27 })), cyl(-1.29, -1.26, .035, .035, { ...NOIR, x: .43, y: 2.22 })], M));
  pivotTube(q, C, maille([tour([[-2.05, .125], [-2.02, .16], [-1.4, .175]], { ...P, y: 2.22, seg: 20 }), tour([[-4.9, .068], [-3.4, .088], [-2.05, .118]], { ...P, y: 2.22, seg: 18 }),
    tour([[-5.34, .05], [-5.34, .10], [-5.28, .135], [-5.17, .135], [-5.13, .085], [-5.09, .085], [-5.05, .135], [-4.93, .135], [-4.86, .072]], { ...P, y: 2.22, seg: 20, angle: 30 }), boite(0, 2.22, -5.22, .28, .07, .07, NOIR), boite(0, 2.22, -5.0, .28, .07, .07, NOIR), cyl(-5.342, -5.33, .046, .046, { ...NOIR, y: 2.22 })], M)); // frein de bouche
  return { sol: 0, rayon: 4, haut: 2.95, bouches: [[0, 0, -5.36 - C[2]]], ligne: C, canon: [0, 2.22, -5.36], tuyeres: [[.42, 1.95, 3.27], [-.42, 1.95, 3.27]], bouts: [] };
}

/* ---------- Leclerc ---------- */

function leclerc(g) {
  const c = '#4b5537', P = { c, camo: 1, rug: .82, angle: 22 }, M = matPeau('leclerc');
  train(g, 'leclerc', { x: 1.42, ep: .06, pas: .155, bas: [[2.23, .425, .35], [-2.22, .425, .35]], avant: [-3.0, .80, .28], dessus: mou([[-1.4, 1.02, .08], [.2, 1.02, .08], [1.7, 1.02, .08]], .03), arriere: [3.02, .80, .32], maillon: maillon(.62, .155, .06, { patins: true }), roues: [
    { geo: galet(.35, .50, c, { trous: 8, ajour: .56 }), L: [-2.22, -1.33, -.44, .45, 1.34, 2.23].map(z => [1.42, .425, z, .35, z]) }, { geo: galet(.28, .46, c, { trous: 6 }), L: [[1.42, .80, -3.0, .28]] }, { geo: barbotin(.32, .50, c, 12), L: [[1.42, .80, 3.02, .34]] }] });
  const caisse = [[-3.42, [[0, 1.13], [1.02, 1.13], [1.08, 1.12], [1.08, 1.08], [1.06, 1.05], [1.04, .98], [0, .96]]], [-3.02, [[0, 1.23], [1.06, 1.23], [1.70, 1.17], [1.70, 1.13], [1.06, 1.10], [1.04, .66], [0, .64]]], [-2.72, [[0, 1.30], [1.08, 1.30], [1.72, 1.24], [1.72, 1.14], [1.06, 1.12], [1.04, .50], [0, .50]]], [-1.95, [[0, 1.49], [1.1, 1.49], [1.72, 1.47], [1.72, 1.14], [1.06, 1.12], [1.04, .50], [0, .50]]],
    [1.3, [[0, 1.50], [1.1, 1.50], [1.72, 1.48], [1.72, 1.14], [1.06, 1.12], [1.04, .50], [0, .50]]], [1.42, [[0, 1.60], [1.2, 1.60], [1.72, 1.54], [1.72, 1.14], [1.06, 1.12], [1.04, .50], [0, .50]]], [3.30, [[0, 1.60], [1.2, 1.60], [1.72, 1.54], [1.72, 1.14], [1.06, 1.12], [1.04, .62], [0, .62]]], [3.46, [[0, 1.50], [1.2, 1.50], [1.70, 1.46], [1.70, 1.16], [1.06, 1.14], [1.04, .86], [0, .86]]]];
  const module = (z0, z1) => peau([[[1.72, 1.45, z0 + .03], [1.90, 1.43, z0], [1.92, .74, z0], [1.74, .72, z0 + .03]], [[1.72, 1.45, z1 - .03], [1.90, 1.43, z1], [1.92, .74, z1], [1.74, .72, z1 - .03]]], P);
  g.add(maille([carene(caisse, P), deux([module(-2.98, -2.26), module(-2.24, -1.50), module(-1.48, -.74), [-.36, .50, 1.36, 2.22, 2.96].map((z, i) => boite(1.755, 1.13, z, .035, i === 4 ? .50 : .62, .84 - (i === 4 ? .14 : 0), P)), boite(1.755, .80, 1.25, .025, .08, 4.1, GOMME), bouge(boite(0, 0, 0, .62, .03, .52, P), 1.42, 1.11, -3.22, -.18), bouge(boite(0, 0, 0, .62, .34, .02, GOMME), 1.42, .92, -3.47, .1)]), // jupes : modules épais devant, tôles derrière
    trappe(-.62, 1.49, -1.98, .27, P), [-.24, 0, .24].map(a => episcope(-.62 + Math.sin(a) * .34, 1.46, -2.02 - Math.cos(a) * .28, -a)), deux([phare(1.28, 1.33, -2.86, .08), phare(1.08, 1.33, -2.87, .07), boite(1.18, 1.42, -2.84, .46, .025, .16, P), tige([.70, .90, -3.5], [.70, 1.04, -3.44], .045, ACIER)]),
    deux([boite(.95, 1.32, 3.47, .62, .30, .06, SOMBRE), Array.from({ length: 5 }, (_, k) => boite(.95, 1.22 + k * .055, 3.505, .58, .018, .02, NOIR))]), Array.from({ length: 8 }, (_, k) => boite(0, 1.615, 1.62 + k * .13, 1.9, .015, .055, NOIR)), deux([bouge(cyl(-.42, .42, .24, .24, { ...P, seg: 18 }), .92, 1.62 + .22, 3.24, 0, Math.PI / 2), boite(.92, 1.62, 3.24, .5, .06, .4, SOMBRE)]), // réservoirs extérieurs
    cable([[1.05, 1.52, -1.7], [1.10, 1.53, -.9], [1.08, 1.53, .2], [1.0, 1.53, 1.1]], .024),
  ], M));
  const R = [0, 1.50, -.05], C = [0, 2.0, -1.62], bas = [[0, -2.02], [.40, -2.02], [1.18, -1.66], [1.52, -1.02], [1.58, .95], [1.42, 1.86], [1.12, 2.62], [0, 2.66]], haut = [[0, -1.84], [.36, -1.84], [1.08, -1.52], [1.42, -.96], [1.50, .95], [1.34, 1.80], [1.05, 2.54], [0, 2.58]], toit = [[0, -1.30], [.34, -1.30], [.92, -1.08], [1.24, -.70], [1.32, .92], [1.18, 1.70], [.92, 2.36], [0, 2.4]];
  const t = pivot(g, 'tourelle', R, [0, 0, 0], maille([bouge(cyl(0, .09, 1.02, 1.02, { ...P, seg: 30 }), 0, 1.48, -.05, -Math.PI / 2),
    tranches([[1.57, bas], [2.12, bas], [2.36, haut], [2.45, toit]], P), deux([[-1.35, -.55, .28].map((z, i) => boite(1.565 + (i ? .0 : -.10), 1.95, z + (i ? .1 : .16), .075, .56, .70, P)), boite(1.50, 1.98, 1.38, .12, .44, .62, P), boite(1.55, 1.97, 1.38, .05, .36, .50, { ...P, camo: 0, c: '#33382a' }), Array.from({ length: 9 }, (_, k) => bouge(cyl(0, .03, .045, .045, { ...NOIR, seg: 10 }), 1.575, 1.86 + (k % 3) * .11, 1.20 + (k / 3 | 0) * .17, 0, Math.PI / 2))]), // caissons et lance-pots fumigènes
    // viseur du tireur : gros bloc à volets, à droite du canon
    [boite(.86, 2.40, -1.02, .56, .34, .78, P), boite(.86, 2.42, -1.42, .42, .22, .04, NOIR), boite(.78, 2.42, -1.445, .20, .17, .02, OPTIQUE), boite(.97, 2.42, -1.445, .13, .17, .02, { c: '#3a2410', rug: .1, metal: .6 })],
    // viseur panoramique du chef, sur le toit à gauche
    [bouge(cyl(0, .20, .19, .17, { ...P, seg: 18 }), -.62, 2.44, -.28, -Math.PI / 2), boite(-.62, 2.80, -.28, .34, .32, .36, P), boite(-.62, 2.82, -.465, .24, .20, .02, OPTIQUE)],
    trappe(-.58, 2.45, .42, .30, P), trappe(.56, 2.45, .36, .28, P), Array.from({ length: 7 }, (_, k) => { const a = (k - 3) * .5; return episcope(-.58 + Math.sin(a) * .40, 2.44, .42 - Math.cos(a) * .40, -a, .13); }), mitrailleuse(.56, 2.80, .20, 1.45, 1, .06), tige([.56, 2.44, .30], [.56, 2.62, .30], .05, SOMBRE),
    boite(0, 2.0, 2.78, 1.9, .62, .24, { ...P, camo: .6, c: '#3d4530' }), Array.from({ length: 5 }, (_, k) => tige([-1.0 + k * .5, 1.72, 2.93], [-1.0 + k * .5, 2.34, 2.93], .015, SOMBRE)), sac(-.45, 2.44, 2.76, .8, .13), sac(.42, 2.43, 2.78, .7, .12, 0, '#4a4c36'), antenne(-1.1, 2.36, 2.2, 2.2), antenne(1.1, 2.36, 2.2, 2.2), tige([0, 2.44, 1.9], [0, 2.92, 1.9], .018, SOMBRE), bouge(cyl(0, .12, .04, .04, SOMBRE), 0, 2.9, 1.9, -Math.PI / 2),
  ], M));
  autocollants(t, DEUX.flatMap(s => [['56', [s * 1.61, 1.97 - R[1], .45 - R[2]], [s, 0, 0], null, .42, '#e2e0d2']]));
  autocollants(g, [['FW', [.66, 1.09, -3.40], [0, .42, -.9], [-1, 0, 0], .18, '#e2e0d2'], ...DEUX.map(s => ['FW', [s * 1.78, 1.18, 1.36], [s, 0, 0], null, .30, '#e2e0d2'])]);
  const q = pivot(t, 'canon', C, R, maille([peau([[[-.30, 2.20, -2.18], [.30, 2.20, -2.18], [.30, 1.82, -2.18], [-.30, 1.82, -2.18]], [[-.38, 2.28, -1.9], [.38, 2.28, -1.9], [.38, 1.72, -1.9], [-.38, 1.72, -1.9]]], P), cyl(-2.20, -2.17, .03, .03, { ...NOIR, x: -.22, y: 2.08 })], M));
  pivotTube(q, C, maille([tour([[-2.62, .118], [-2.58, .145], [-2.15, .15]], { ...P, y: 2.0, seg: 20 }), tour([[-6.22, .092], [-4.4, .108], [-4.36, .114], [-2.62, .118]], { ...P, y: 2.0, seg: 20, angle: 14 }), [-3.2, -3.9, -4.6, -5.3].map(z => tour([[z - .03, .110], [z - .02, .121], [z + .02, .121], [z + .03, .110]], { ...P, camo: .3, c: '#39402c', y: 2.0, seg: 20 })), tour([[-6.34, .062], [-6.34, .096], [-6.22, .096]], { ...P, y: 2.0, seg: 18 }), boite(0, 2.115, -6.18, .09, .07, .16, SOMBRE), cyl(-6.342, -6.33, .06, .06, { ...NOIR, y: 2.0 })], M));
  return { sol: 0, rayon: 4, haut: 2.6, bouches: [[0, 0, -6.36 - C[2]]], ligne: C, canon: [0, 2, -6.36], tuyeres: [[.95, 1.35, 3.55], [-.95, 1.35, 3.55]], bouts: [] };
}

/* ---------- Flakpanzer Gepard ---------- */

// Antenne de veille : grille courbe sur un mât tournant
const grille = (l, h, prof, y, z, c, n = 9) => { const at = (u, v) => [u * l / 2, y + v * h / 2, z - prof * (1 - u * u) - .18 * v * v]; const R = Array.from({ length: n + 1 }, (_, i) => [-1, 0, 1].map(v => at(i / n * 2 - 1, v))); const P = R.flat(), I = []; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; I.push(a, b, a + 1, b, b + 1, a + 1); } return { P, I, R, c }; };
export function antenneVeille(l, h, prof, y, z, c) {
  const G = grille(l, h, prof, y, z, c), o = { c, rug: .7, metal: .3 }, T2 = []; for (const s of [-1, 1]) { const Q = G.R.map(r => r.map(p => [p[0], p[1], p[2] + s * .022])); T2.push(Q); }
  const plaque = peau(G.R.map((r, i) => [T2[0][i][0], T2[0][i][1], T2[0][i][2], T2[1][i][2], T2[1][i][1], T2[1][i][0]]), { ...o, angle: 30 }), bord = [0, 2].flatMap(j => G.R.slice(1).map((r, i) => tige(G.R[i][j], r[j], .035, o)));
  return [plaque, bord, G.R.map(r => [tige(r[0], r[1], .026, { ...o, c: '#2c2f28' }), tige(r[1], r[2], .026, { ...o, c: '#2c2f28' })]), tige([0, y - h * .3, z], [0, y - .1, z - prof - .62], .035, o), tige([0, y, z], [0, y - .1, z - prof - .62], .03, o), boite(0, y - .1, z - prof - .66, .34, .16, .16, SOMBRE)];
}
function gepard(g) {
  const c = '#4d5339', P = { c, camo: 1, rug: .82, angle: 24 }, M = matPeau('gepard'), R = [0, 1.60, .22];
  train(g, 'gepard', { x: 1.34, ep: .055, pas: .15, bas: [[1.95, .40, .33], [-2.25, .40, .33]], avant: [-2.98, .75, .27], dessus: mou([[-1.9, .985, .08], [-.5, .985, .08], [.8, .985, .08], [2.0, .985, .08]], .03), arriere: [2.84, .79, .31], maillon: maillon(.55, .15, .055, { patins: true }), roues: [
    { geo: galet(.33, .42, c, { trous: 6, ajour: .6 }), L: Array.from({ length: 7 }, (_, i) => [1.34, .40, -2.25 + i * .70, .33, i]) }, { geo: galet(.27, .40, c, { trous: 6 }), L: [[1.34, .75, -2.98, .27]] }, { geo: barbotin(.31, .44, c, 11), L: [[1.34, .79, 2.84, .33]] }, { geo: galet(.08, .34, c), L: [-1.9, -.5, .8, 2.0].map(z => [1.34, .985, z, .08]) }] });
  const caisse = [[-3.38, [[0, 1.02], [.98, 1.02], [1.04, 1.0], [1.04, .96], [1.02, .94], [1.0, .84], [0, .82]]], [-2.62, [[0, 1.30], [1.02, 1.30], [1.60, 1.20], [1.62, 1.13], [1.03, 1.11], [1.02, .52], [0, .50]]], [-1.95, [[0, 1.55], [1.05, 1.55], [1.62, 1.42], [1.63, 1.13], [1.03, 1.11], [1.02, .45], [0, .45]]], [1.5, [[0, 1.58], [1.05, 1.58], [1.62, 1.44], [1.63, 1.13], [1.03, 1.11], [1.02, .45], [0, .45]]], [3.26, [[0, 1.54], [1.05, 1.54], [1.60, 1.42], [1.62, 1.13], [1.03, 1.11], [1.02, .58], [0, .58]]], [3.46, [[0, 1.38], [1.0, 1.38], [1.52, 1.30], [1.54, 1.14], [1.02, 1.12], [1.0, .82], [0, .80]]]];
  g.add(maille([carene(caisse, P), deux([[-2.1, -1.1, -.1, .9, 1.9].map(z => boite(1.665, 1.18, z, .025, .40, .96, P)), boite(1.67, .95, -.1, .02, .09, 4.9, GOMME), bouge(boite(0, 0, 0, .56, .03, .52, P), 1.34, 1.08, -3.14, -.36), phare(1.18, 1.36, -2.62, .085), tige([.62, .80, -3.44], [.62, .94, -3.38], .045, ACIER), boite(1.30, 1.55, 2.5, .5, .22, 1.2, P)]), trappe(.52, 1.55, -1.72, .27, P), episcope(.52, 1.56, -2.02),
    Array.from({ length: 8 }, (_, k) => boite(0, 1.595, 2.2 + k * .12, 1.7, .015, .05, NOIR)), deux([boite(.78, 1.18, 3.47, .34, .34, .05, SOMBRE), Array.from({ length: 4 }, (_, k) => boite(.78, 1.08 + k * .07, 3.50, .30, .02, .02, NOIR))]), bouge(cyl(-.5, .5, .10, .10, { ...P, seg: 12 }), 0, 1.68, 3.12, 0, Math.PI / 2)], M));
  const t = pivot(g, 'tourelle', R, [0, 0, 0], maille([bouge(cyl(0, .10, 1.0, 1.0, { ...P, seg: 30 }), 0, 1.56, .22, -Math.PI / 2),
    tranches([[1.66, [[0, -1.02], [.66, -1.02], [.95, -.55], [1.0, .95], [.9, 1.82], [0, 1.86]]], [2.46, [[0, -1.12], [.68, -1.12], [.97, -.62], [1.02, .95], [.92, 1.92], [0, 1.96]]], [2.98, [[0, -.52], [.56, -.52], [.80, -.16], [.88, .95], [.80, 1.78], [0, 1.82]]], [3.05, [[0, -.40], [.48, -.40], [.70, -.10], [.78, .9], [.70, 1.66], [0, 1.7]]]], P),
    // radar de poursuite : disque bombé entre les deux canons
    [boite(0, 2.36, -1.18, .62, .74, .30, P), bouge(cyl(0, .16, .56, .54, { ...P, seg: 26 }), 0, 2.40, -1.34, 0, Math.PI), corps([[-1.66, 2.40, .10, .10, .10], [-1.635, 2.40, .32, .32, .32], [-1.57, 2.40, .49, .49, .49], [-1.48, 2.40, .535, .535, .535]], { c: '#7f846c', rug: .5, seg: 26, pas: 2 })],
    deux([bouge(cyl(-1.0, 1.04, .22, .22, { ...P, seg: 18 }), 1.05, 2.30, .10, 0, Math.PI / 2), [0, 1, 2, 3].map(k => bouge(cyl(-.18, .12, .05, .05, { ...SOMBRE, seg: 10 }), .92, 2.02 + (k % 2) * .13, 1.32 + (k >> 1) * .15, .6, -1.0))].slice(1)), trappe(-.36, 3.05, .62, .27, P), trappe(.36, 3.05, .62, .27, P), deux([bouge(cyl(0, .18, .09, .08, SOMBRE), .50, 3.0, -.02, -Math.PI / 2), boite(.50, 3.23, -.02, .20, .16, .20, P), boite(.50, 3.24, -.125, .13, .09, .012, OPTIQUE)]),
    boite(0, 2.72, 1.92, 1.3, .5, .22, P), tige([0, 3.0, 1.52], [0, 3.32, 1.52], .13, P), antenne(-.8, 3.0, 1.5, 2.2), sac(0, 2.38, 2.08, 1.1, .13),
  ], M));
  const C = [0, 2.30, .10], Q = [-.0, 3.36, 1.52];
  pivot(t, 'radar', Q, R, maille([bouge(cyl(0, .16, .15, .12, SOMBRE), 0, 3.32, 1.52, -Math.PI / 2), antenneVeille(2.1, .62, .16, 3.80, 1.60, '#5a5f45')], M));
  autocollants(t, DEUX.flatMap(s => [['FW', [s * 1.015, 2.72 - R[1], .72 - R[2]], [s, .30, 0], null, .26, '#dfe0d2'], ['B2', [s * 1.018, 2.72 - R[1], 1.28 - R[2]], [s, .30, .05], null, .30, '#dfe0d2']])); autocollants(g, [['B2', [-.55, 1.20, 3.49], [0, .1, 1], [1, 0, 0], .22, '#dfe0d2']]);
  // un canon par côté, à l'extérieur de la tourelle
  const q = pivot(t, 'canon', C, R, maille(deux([bouge(cyl(.98, 1.20, .24, .24, { ...P, seg: 18 }), 0, 2.30, .10, 0, Math.PI / 2), peau([[[1.17, 2.52, -1.42], [1.60, 2.52, -1.42], [1.60, 2.10, -1.42], [1.17, 2.10, -1.42]], [[1.15, 2.66, -1.05], [1.64, 2.66, -1.05], [1.64, 1.98, -1.05], [1.15, 1.98, -1.05]], [[1.15, 2.70, 1.15], [1.64, 2.70, 1.15], [1.64, 1.94, 1.15], [1.15, 1.94, 1.15]], [[1.19, 2.60, 1.52], [1.60, 2.60, 1.52], [1.60, 2.06, 1.52], [1.19, 2.06, 1.52]]], P), boite(1.66, 2.32, .1, .03, .50, 1.5, { ...P, camo: .5, c: '#3f4530' }), tour([[-1.86, .085], [-1.82, .12], [-1.40, .13]], { ...P, x: 1.385, y: 2.31, seg: 16 })]), M));
  pivotTube(q, C, maille(deux([tour([[-4.02, .046], [-2.9, .056], [-1.86, .068]], { ...ACIER, c: '#3c3f38', x: 1.385, y: 2.31, seg: 14 }), tour([[-4.42, .05], [-4.42, .082], [-4.06, .092], [-4.02, .046]], { ...SOMBRE, x: 1.385, y: 2.31, seg: 14 }), cyl(-4.422, -4.41, .04, .04, { ...NOIR, x: 1.385, y: 2.31 }), [-2.3, -2.8, -3.3].map(z => tour([[z - .03, .055], [z - .02, .078], [z + .02, .078], [z + .03, .055]], { ...SOMBRE, x: 1.385, y: 2.31, seg: 12 }))]), M));
  return { sol: 0, rayon: 3.8, haut: 3.6, bouches: [[1.385, .01, -4.44 - C[2]], [-1.385, .01, -4.44 - C[2]]], ligne: C, canon: [1.385, 2.31, -4.44], tuyeres: [[.78, 1.2, 3.55], [-.78, 1.2, 3.55]], bouts: [] };
}

/* ---------- 9K22 Tunguska ---------- */

function tunguska(g) {
  const c = '#3d4a33', P = { c, camo: 1, rug: .82, angle: 24 }, M = matPeau('tunguska'), R = [0, 1.80, .30];
  train(g, 'tunguska', { x: 1.38, ep: .05, pas: .14, bas: [[2.30, .40, .335], [-2.55, .40, .335]], avant: [-3.36, .80, .27], dessus: mou([[-1.9, 1.05, .085], [-.1, 1.05, .085], [1.75, 1.05, .085]], .04), arriere: [3.20, .82, .30], maillon: maillon(.40, .14, .05), roues: [
    { geo: galet(.335, .32, c, { trous: 8, ajour: .58 }), L: [-2.55, -1.60, -.65, .35, 1.32, 2.30].map(z => [1.38, .40, z, .335, z]) }, { geo: galet(.27, .30, c, { trous: 6 }), L: [[1.38, .80, -3.36, .27]] }, { geo: barbotin(.30, .34, c, 13), L: [[1.38, .82, 3.20, .32]] }, { geo: galet(.085, .28, c), L: [-1.9, -.1, 1.75].map(z => [1.38, 1.05, z, .085]) }] });
  const caisse = [[-3.90, [[0, 1.22], [1.08, 1.22], [1.14, 1.20], [1.14, 1.16], [1.12, 1.14], [1.10, 1.0], [0, .98]]], [-3.30, [[0, 1.50], [1.12, 1.50], [1.58, 1.42], [1.58, 1.24], [1.14, 1.22], [1.12, .62], [0, .60]]], [-2.72, [[0, 1.80], [1.16, 1.80], [1.60, 1.68], [1.60, 1.24], [1.14, 1.22], [1.12, .46], [0, .46]]], [1.9, [[0, 1.80], [1.16, 1.80], [1.60, 1.68], [1.60, 1.24], [1.14, 1.22], [1.12, .46], [0, .46]]], [3.62, [[0, 1.76], [1.14, 1.76], [1.58, 1.64], [1.58, 1.24], [1.14, 1.22], [1.12, .56], [0, .56]]], [3.88, [[0, 1.52], [1.10, 1.52], [1.50, 1.44], [1.50, 1.26], [1.12, 1.24], [1.10, .80], [0, .78]]]];
  g.add(maille([carene(caisse, P), deux([boite(1.42, 1.235, 0, .40, .028, 7.1, P), bouge(boite(0, 0, 0, .40, .03, .5, P), 1.40, 1.15, -3.72, -.35), phare(1.30, 1.55, -3.24, .09), tige([.66, .95, -3.98], [.66, 1.1, -3.92], .045, ACIER), [-1.7, -.6, .5, 1.6, 2.7].map(z => boite(1.605, 1.46, z, .02, .30, .92, { ...P, camo: .7, c: '#354129' }))]), // coffres le long de la caisse
    boite(-.62, 1.60, -3.06, .60, .02, .02, NOIR), trappe(-.62, 1.80, -2.36, .27, P), bouge(boite(0, 0, 0, .56, .26, .03, OPTIQUE), -.62, 1.66, -3.00, -1.10), trappe(.72, 1.80, -2.32, .24, P), Array.from({ length: 9 }, (_, k) => boite(.45, 1.80, 2.3 + k * .13, 1.2, .015, .05, NOIR)), boite(-.75, 1.88, 3.0, .7, .20, 1.1, P), bouge(cyl(-.6, .6, .19, .19, { ...P, seg: 16 }), 0, 1.55, 4.02, 0, Math.PI / 2), deux(boite(1.30, 1.40, 3.88, .3, .10, .03, { c: '#7a1e14', rug: .4 }))], M));
  const t = pivot(g, 'tourelle', R, [0, 0, 0], maille([bouge(cyl(0, .08, 1.08, 1.08, { ...P, seg: 30 }), 0, 1.77, .30, -Math.PI / 2),
    tranches([[1.86, [[0, -1.28], [.62, -1.28], [.98, -.90], [1.02, 1.35], [.88, 2.10], [0, 2.14]]], [2.86, [[0, -1.38], [.64, -1.38], [1.0, -.96], [1.04, 1.35], [.90, 2.20], [0, 2.24]]], [3.14, [[0, -1.0], [.54, -1.0], [.82, -.72], [.88, 1.3], [.76, 1.96], [0, 2.0]]], [3.18, [[0, -.9], [.48, -.9], [.74, -.64], [.8, 1.2], [.7, 1.84], [0, 1.88]]]], P),
    // radar de poursuite plat, à l'avant, et viseur optique
    [boite(.0, 2.42, -1.44, .5, .6, .24, P), corps([[-1.80, 2.44, .10, .10, .10], [-1.785, 2.44, .36, .36, .36], [-1.73, 2.44, .47, .47, .47], [-1.56, 2.44, .49, .49, .49], [-1.50, 2.44, .42, .42, .42]], { c: '#767d68', rug: .5, seg: 26, pas: 2 }), boite(-.56, 3.30, -.42, .36, .26, .44, P), boite(-.56, 3.31, -.645, .25, .15, .02, OPTIQUE)],
    trappe(.36, 3.18, .20, .26, P), trappe(-.30, 3.18, .42, .26, P), deux(boite(1.06, 2.50, 1.45, .10, .5, .9, { ...P, camo: .7, c: '#354129' })), boite(0, 2.5, 2.26, 1.5, .7, .14, P), tige([0, 3.1, 1.40], [0, 3.42, 1.40], .15, P), antenne(.74, 3.12, 1.6, 2.3), deux([0, 1, 2].map(k => bouge(cyl(-.18, .12, .05, .05, { ...SOMBRE, seg: 10 }), .98, 2.16, -.55 + k * .15, .5, -1.1))),
  ], M));
  const C = [0, 2.42, .15], Q = [0, 3.42, 1.40];
  pivot(t, 'radar', Q, R, maille([bouge(cyl(0, .18, .17, .13, SOMBRE), 0, 3.38, 1.40, -Math.PI / 2), antenneVeille(2.0, 1.02, .22, 4.02, 1.52, '#4c573d')], M));
  autocollants(t, DEUX.map(s => ['9K22', [s * 1.115, 2.56 - R[1], 1.60 - R[2]], [s, 0, -.02], null, .24, '#e6e4d4'])); autocollants(g, [...DEUX.map(s => ['FW', [s * 1.62, 1.46, -2.72 + .1], [s, 0, 0], null, .24, '#e6e4d4'])]);
  const tube = (x, y) => [cyl(-1.75, 1.10, .118, .118, { ...P, camo: .8, x, y, seg: 16 }), cyl(-1.757, -1.74, .10, .10, { c: '#8f2a1c', rug: .7, x, y, seg: 14 }), cyl(1.09, 1.107, .10, .10, { ...NOIR, x, y, seg: 14 }), [-1.3, -.2, .8].map(z => tour([[z - .04, .118], [z - .03, .132], [z + .03, .132], [z + .04, .118]], { ...SOMBRE, x, y, seg: 16 }))];
  const q = pivot(t, 'canon', C, R, maille(deux([bouge(cyl(.98, 1.24, .26, .26, { ...P, seg: 18 }), 0, 2.42, .15, 0, Math.PI / 2), peau([[[1.14, 2.70, -1.30], [1.50, 2.70, -1.30], [1.50, 2.14, -1.30], [1.14, 2.14, -1.30]], [[1.12, 2.78, -1.0], [1.54, 2.78, -1.0], [1.54, 2.06, -1.0], [1.12, 2.06, -1.0]], [[1.12, 2.78, .95], [1.54, 2.78, .95], [1.54, 2.06, .95], [1.12, 2.06, .95]], [[1.16, 2.66, 1.2], [1.50, 2.66, 1.2], [1.50, 2.18, 1.2], [1.16, 2.18, 1.2]]], P),
    [[1.72, 2.30], [1.98, 2.30], [1.72, 2.04], [1.98, 2.04]].map(([x, y]) => tube(x, y)), boite(1.62, 2.18, -.2, .22, .12, 1.4, SOMBRE)]), M)); // huit missiles en tubes
  pivotTube(q, C, maille(deux([2.55, 2.28].map(y => [tour([[-2.65, .066], [-2.6, .085], [-1.28, .09]], { ...P, x: 1.32, y, seg: 14 }), tour([[-3.55, .04], [-2.65, .05]], { ...ACIER, c: '#3a3d36', x: 1.32, y, seg: 12 }), tour([[-3.96, .038], [-3.96, .088], [-3.55, .05]], { ...SOMBRE, x: 1.32, y, seg: 14 }), cyl(-3.955, -3.94, .07, .07, { ...NOIR, x: 1.32, y })])), M));
  return { sol: 0, rayon: 4.2, haut: 4, bouches: [[1.32, .13, -3.98 - C[2]], [-1.32, .13, -3.98 - C[2]], [1.32, -.14, -3.98 - C[2]], [-1.32, -.14, -3.98 - C[2]]], missiles: [[1.72, -.12, -1.8 - C[2]], [-1.72, -.12, -1.8 - C[2]]], ligne: C, canon: [1.32, 2.42, -3.98], tuyeres: [[0, 1.6, 4.1]], bouts: [] };
}

for (const [t, fab] of Object.entries({ m24, tiger, leclerc, gepard, tunguska })) ajouter(t, { fiche: F[t], teintes: T[t], fab, apres });

/* ---------- Visée ---------- */

const qI = new THREE.Quaternion(), dL = V();
// Angles de tourelle et de canon pour viser une direction du monde
export function angles(g, dir) { dL.copy(dir).applyQuaternion(qI.copy(g.quaternion).invert()).normalize(); return [Math.atan2(-dL.x, -dL.z), Math.asin(Math.max(-1, Math.min(1, dL.y)))]; }
export function braque(g, lacet, site, recul = 0) { const P = g.userData.parts; P.tourelle.rotation.y = lacet; P.canon.rotation.x = Math.max(-.14, Math.min(1.45, site)); if (P.tube) P.tube.position.z = recul; }
// Bouche du canon n, dans le monde
export const bouche = (g, n = 0) => { const B = g.userData.bouches; return g.userData.parts.canon.localToWorld(V(...B[n % B.length])); };
