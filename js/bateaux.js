// Bateaux de guerre, tous conduits par l'IA : ils ne sont jamais proposés au joueur.
// Repère local : x à tribord, y en haut (0 = la flottaison), z vers la poupe. Unités : mètres.
import * as THREE from './three.js';
import { TAU, BRUIT, morceau, peau, corps, tour, cyl, tige, boite, ellip, bouge, deux, maille } from './formes.js';
import { ajouter, matPeau, autocollants, carene, construire, ACIER, SOMBRE } from './appareils.js';
import { antenneVeille } from './blindes.js';
import { GLSL_AIR, uAIR, TEMPS } from './monde.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), NOIR = { c: '#121416', rug: .85 }, VITRE = { c: '#0e1c26', rug: .1, metal: .5 }, DEUX = [1, -1];

export const BATEAUX = {
  halifax: { nom: 'Frégate Halifax', court: 'Frégate', role: 'Frégate moderne', long: 134, large: 16.4, noeuds: 30, coque: 900, defense: 'Canon de 57 mm, missiles antiaériens et canon Phalanx de 20 mm' },
  fletcher: { nom: 'Destroyer Fletcher', court: 'Destroyer', role: 'Destroyer de 1942', long: 114.8, large: 12, noeuds: 36, coque: 700, defense: 'Cinq canons de 127 mm, dix de 40 mm' },
  vedette: { nom: 'Vedette Elco', court: 'Vedette', role: 'Vedette lance-torpilles', long: 24.4, large: 6.3, noeuds: 41, coque: 120, defense: 'Quatre mitrailleuses de 12,7 mm, un canon de 20 mm' },
};

/* ---------- Coques ---------- */

// Stations [z, demi-largeur au pont, demi-largeur à la flottaison, hauteur du pont], de la proue à la poupe
const flanc = (w, f, h, y) => y <= 0 ? f : f + (w - f) * (y / h) ** 1.7; // évasement concave
const coque = (S, o) => carene(S.map(([z, w, f, h]) => [z, [[0, h], [w, h], [flanc(w, f, h, h * .72), h * .72], [flanc(w, f, h, h * .4), h * .4], [f, 0], [f * .9, -1.4], [0, -2.4]]]), { angle: 34, ...o });
const deRive = (S, y, dy = .03) => S.map(([z, w, f, h]) => [flanc(w, f, h, y(z, h)) + dy, y(z, h), z]);
function ceinture(S, y0, y1, o) { // bande peinte le long des deux flancs
  const A = deRive(S, () => y0), B = deRive(S, () => y1), P = [...A, ...B], n = A.length, I = []; for (let i = 0; i < n - 1; i++) I.push(i, i + 1, i + n, i + 1, i + n + 1, i + n); return deux(morceau(P, I, { rug: .8, ...o, libre: true, inverse: true }));
}
function pont(S, o, z0 = -1e3, z1 = 1e3) { const L = S.filter(s => s[0] >= z0 && s[0] <= z1), P = L.flatMap(([z, w, , h]) => [[-w * .97, h + .04, z], [w * .97, h + .04, z]]), I = []; for (let i = 0; i < L.length - 1; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } return morceau(P, I, { rug: .92, ...o, libre: true, inverse: false }); }
function rambarde(S, h = 1.05, o = {}) { const L = S.map(([z, w, , y]) => [w * .97, y, z]), R = []; for (let i = 0; i < L.length; i++) { const a = L[i]; R.push(tige(a, [a[0], a[1] + h, a[2]], .03, { c: '#8f979c', seg: 3, ...o })); if (i) for (const k of [.5, 1]) R.push(tige([L[i - 1][0], L[i - 1][1] + h * k, L[i - 1][2]], [a[0], a[1] + h * k, a[2]], .022, { c: '#8f979c', seg: 3, ...o })); } return deux(R); }
const resserre = (S, n = 3) => S.flatMap((s, i) => i < S.length - 1 ? Array.from({ length: n }, (_, k) => s.map((v, j) => v + (S[i + 1][j] - v) * k / n)) : [s]);
// Bloc de superstructure : [z avant, z arrière], [y bas, y haut], demi-largeurs bas et haut, retraits avant et arrière
const bloc = (z0, z1, y0, y1, w0, w1 = w0, a = 0, b = 0, o = {}) => { const { x = 0, ...m } = o, R = (y, w, p, q) => [[x - w, y, p], [x + w, y, p], [x + w, y, q], [x - w, y, q]]; return peau([R(y0, w0, z0, z1), R(y1, w1, z0 + a, z1 - b)], { angle: 20, ...m }); };
const hublots = (x, y, z0, z1, n, r = .16) => deux(Array.from({ length: n }, (_, i) => bouge(cyl(0, .03, r, r, { ...VITRE, seg: 8 }), x, y, z0 + (z1 - z0) * i / Math.max(1, n - 1), 0, Math.PI / 2)));
const cheminee = (z, y0, y1, l, w, pen, c) => { const e = (y, k, dz) => Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU; return [Math.cos(a) * w * k, y, z + dz + Math.sin(a) * l * k]; }); return [peau([e(y0, 1, 0), e(y1, .94, pen)], { c, rug: .8, angle: 40 }), peau([e(y1 - 1.1, .965, pen * .9), e(y1 + .35, .97, pen)], { ...NOIR, angle: 40 }), tige([0, y0, z - l - .16], [0, y1 + .5, z - l + pen - .1], .12, { c, seg: 6 })]; };
const canot = (x, y, z, l, c) => [bouge(corps([[-l / 2, .25, .05, .05, .15], [-l / 2 + l * .2, .1, .55, .3, .4], [l * .1, 0, .85, .34, .5], [l / 2 - .1, 0, .8, .34, .48], [l / 2, 0, .72, .3, .44]], { c, rug: .85, seg: 12, pas: 2 }), x, y, z), tige([x - .5, y + .5, z + l * .1], [x + Math.sign(x) * -1.6, y + 1.9, z + l * .1], .08, { c: '#7d868c', seg: 5 })];

// Affût qui suit sa cible : lacet sur le groupe, site sur le tube
function affut(g, p, base, tubes, piv = [0, 0, 0], o = {}) {
  const M = matPeau('halifax'), a = new THREE.Group(), t = new THREE.Group(); a.name = 'affut'; t.name = 'fut'; a.position.set(...p); t.position.set(...piv); a.rotation.y = o.repos ?? 0; if (base.length) a.add(maille(base, M)); const m = maille(tubes, M); m.position.set(-piv[0], -piv[1], -piv[2]); t.add(m); a.add(t);
  a.userData = { repos: o.repos ?? 0, bouche: o.bouche ?? [0, 0, -4], calibre: o.calibre ?? 20, cadence: o.cadence ?? 0 }; g.add(a); return a;
}
const mitr = (g, p, repos = 0) => affut(g, p, [tour([[-.02, .72], [.85, .72], [.85, .66], [-.02, .66]].map(([z, r]) => [z, r]), { c: '#59656a', rug: .8, seg: 18, libre: true }), ].map(m => bouge(m, 0, 0, 0, -Math.PI / 2)), [-.16, .16].map(x => [cyl(-1.35, .1, .035, .045, { ...ACIER, x, y: 1.15 }), boite(x, 1.15, .35, .12, .16, .7, SOMBRE)]).concat([boite(0, .95, .3, .5, .1, .2, SOMBRE)]), [0, 1.15, .2], { repos, bouche: [0, 0, -1.6], calibre: 12.7, cadence: 9 });

/* ---------- Frégate classe Halifax ---------- */

function halifax(g) {
  const c = '#8b959b', P = { c, rug: .72, metal: .1 }, C2 = { ...P, c: '#7f8a91' }, M = matPeau('halifax'), D = { c: '#4d5557' };
  const S = resserre([[-67, .3, .06, 10.3], [-63.5, 1.9, .5, 9.95], [-57, 4.2, 1.9, 9.3], [-47, 6.3, 4.3, 8.5], [-35, 7.6, 6.4, 7.8], [-18, 8.15, 7.6, 7.3], [8, 8.2, 7.9, 7.1], [36.9, 8.0, 7.6, 7.0], [37, 8.0, 7.6, 6.2], [58, 7.4, 6.6, 6.0], [66.6, 6.9, 5.9, 6.0], [67, 6.7, 5.7, 5.9]], 2);
  g.add(maille([coque(S, C2), ceinture(S, -.5, .75, { c: '#1a1d1f' }), pont(S, D), rambarde(S.filter((s, i) => s[0] < -35 || (s[0] > 37.5 && i % 2))),
    // brise-lames et guindeau
    deux(bouge(boite(2.4, .55, 0, 5.2, 1.1, .12, P), 0, 8.6, -53.5, 0, -.38)), [-1.3, 1.3].map(x => bouge(cyl(0, .8, .42, .5, { ...SOMBRE, seg: 12 }), x, 9.2, -58, -Math.PI / 2)), cyl(-.2, .2, .1, .1, {}),
    // passerelle étagée
    bloc(-36, -7, 7.4, 11.4, 7.5, 7.2, .7, 0, P), bloc(-34.2, -8, 11.4, 14.8, 6.6, 6.2, .9, .4, P), bloc(-32.6, -17.5, 14.8, 18, 6.3, 5.8, 1.0, .5, P), bloc(-32.05, -18.2, 16.3, 17.35, 6.1, 6.0, .16, 0, VITRE), Array.from({ length: 11 }, (_, i) => boite(-5 + i, 16.85, -31.98 + .0, .12, 1.12, .16, P)), bloc(-31, -19, 18, 18.5, 6.3, 6.3, 0, 0, C2), hublots(7.32, 9.6, -33, -10, 9), hublots(6.45, 13.2, -31, -10, 7),
    // mât avant carré, vergues, dômes
    bloc(-18.5, -10.5, 14.8, 27, 2.9, 1.5, 2.2, 1.6, P), bloc(-16.3, -12.1, 27, 27.6, 2.3, 2.3, 0, 0, C2), tige([0, 27.5, -14], [0, 37, -13.6], .24, { ...P, r2: .1 }), [[29.6, 5.2], [32.4, 3.8]].map(([y, l]) => tige([-l, y, -13.9], [l, y, -13.9], .10, P)), deux([ellip(2.1, 23.6, -15.8, .8, .9, .8, { c: '#d6d9d7', rug: .5 }), boite(1.95, 22.6, -15.6, 1.2, .3, 1.4, P), tige([4.6, 29.6, -13.9], [4.6, 31.2, -13.9], .05, P)]), bouge(cyl(0, 1.1, 1.15, .95, { ...P, seg: 16 }), 0, 18.4, -24.5, -Math.PI / 2), bouge(cyl(-.5, .05, 1.0, 1.15, { c: '#c6cbc8', rug: .5, seg: 20 }), 0, 20.4, -25.2, .25),
    // lance-missiles Harpoon en travers, cheminée carrée décalée à bâbord
    [-1, 1].flatMap(s => [0, 1].flatMap(i => [0, 1].map(j => bouge(cyl(-2.6, 2.6, .36, .36, { c: '#6d777d', rug: .7, seg: 12 }), s * 2.4, 9.3 + j * .8, -3.8 + i * 1.0 + s * .9, .35 * 0, Math.PI / 2, 0)))), bloc(-6, -1, 7.1, 8.6, 4.6, 4.4, 0, 0, P),
    bloc(.5, 14, 7.1, 18.2, 3.6, 2.9, 1.0, .8, { ...P, x: -1.6 }), bloc(1.7, 13.0, 18.2, 19.3, 2.7, 2.6, .1, .1, { ...NOIR, x: -1.6 }), deux(bloc(3, 6.4, 13.5, 16, .1, .1, 0, 0, { ...SOMBRE, x: 0 })), [4, 7.5, 11].map(z => boite(-1.6, 19.4, z, 3.4, .3, 2.0, SOMBRE)),
    // tour radar arrière et hangar à hélicoptère
    bloc(15.5, 37, 7.1, 13.8, 7.2, 6.9, .4, 0, P), bloc(17, 23, 13.8, 21, 2.2, 1.3, .8, .8, P), bloc(37, 37.06, 7.2, 12.6, 4.4, 4.4, 0, 0, { c: '#5d676c' }), Array.from({ length: 6 }, (_, i) => boite(0, 7.9 + i * .82, 37.1, 8.7, .06, .05, NOIR)), hublots(7.12, 11.2, 18, 35, 6), boite(4.6, 14.6, 34.6, 2.4, 1.6, 3.0, P), boite(4.6, 14.9, 36.12, 2.0, .8, .06, VITRE),
    // pont d'envol
    deux([boite(6.6, 6.13, 50, .22, .05, 25, { c: '#dcdfd8' }), Array.from({ length: 9 }, (_, i) => boite(8.15, 6.25, 39.5 + i * 2.9, 1.0, .08, 2.6, { c: '#555e62' }))]), boite(0, 6.12, 38.6, 13, .05, .25, { c: '#dcdfd8' }), boite(0, 6.12, 63.4, 13, .05, .25, { c: '#dcdfd8' }), boite(0, 6.12, 50, .25, .05, 25, { c: '#dcdfd8' }),
    deux([canot(7.3, 9.6, 8, 6.4, '#3a4145'), bloc(1, 14.5, 7.1, 9, .15, .15, 0, 0, { ...P, x: 7.0 })]), canot(6.6, 11.8, -4, 5.4, '#c2501e'), [[-7, 15.4, -12], [7, 15.4, -12], [-6.4, 14.2, 20], [6.4, 14.2, 20]].map(([x, y, z]) => tige([x, y, z], [x * 1.06, y + 9, z + .6], .05, { ...P, r2: .02 })),
    [tige([0, 6, 66], [0, 9.6, 67.6], .05, P), [['#b3261c', 0], ['#e9e6dd', .62], ['#b3261c', 1.24]].map(([k, d]) => boite(0, 9.0, 67.75 + d, .04, .9, .62, { c: k, rug: .9 }))],
  ], M));
  const flancN = z => { let i = 0; while (S[i + 1][0] < z) i++; const a = S[i], b = S[i + 1], k = (z - a[0]) / (b[0] - a[0]), w = [1, 2, 3].map(j => a[j] + (b[j] - a[j]) * k), y = w[2] * .60, x = flanc(w[0], w[1], w[2], y), y2 = y + .4, x2 = flanc(w[0], w[1], w[2], y2), dz = (b[1] - a[1]) / (b[0] - a[0]) * .6; return [[x + .05, y, z], [.4, -(x2 - x), -dz * .4]]; };
  autocollants(g, [...DEUX.flatMap(s => [[-50.5, 2.7], [59, 1.6]].map(([z, h]) => { const [p, n] = flancN(z); return ['330', [p[0] * s, p[1], p[2]], [n[0] * s, n[1], n[2]], null, h, '#eceee8']; })), ['piste', [0, 6.13, 50], [0, 1, 0], [1, 0, 0], 9.5, '#dcdfd8']]);
  affut(g, [0, 8.5, -46.5], [bouge(cyl(0, .5, 1.9, 1.8, { ...P, seg: 22 }), 0, 0, 0, -Math.PI / 2), bloc(-1.7, 2.0, .5, 2.9, 1.45, .95, 1.3, .3, P)], [cyl(-5.4, -.6, .085, .12, SOMBRE), cyl(-1.6, -.5, .2, .24, P), cyl(-5.7, -5.35, .12, .12, SOMBRE)].map(m => bouge(m, 0, 1.75, 0)), [0, 1.75, 0], { bouche: [0, 0, -5.8], calibre: 57, cadence: 3 });
  affut(g, [-2.6, 13.8, 31], [boite(0, .55, 0, 1.9, 1.1, 1.7, P)], [boite(0, 1.7, .1, 1.1, 1.0, 1.0, P), bouge(cyl(0, 1.7, .56, .56, { c: '#e4e6e1', rug: .5, seg: 18 }), 0, 2.1, .05, -Math.PI / 2), ellip(0, 3.8, .05, .56, .5, .56, { c: '#e4e6e1', rug: .5 }), Array.from({ length: 6 }, (_, k) => cyl(-2.0, -.4, .035, .035, { ...ACIER, seg: 5, x: Math.cos(k / 6 * TAU) * .09, y: 1.7 + Math.sin(k / 6 * TAU) * .09 })), cyl(-1.5, -1.35, .16, .16, SOMBRE)], [0, 1.7, 0], { repos: Math.PI, bouche: [0, 0, -2.1], calibre: 20, cadence: 28 });
  const r1 = new THREE.Group(); r1.name = 'radar'; r1.position.set(0, 28, -14.2); r1.add(maille([boite(0, .2, 0, .8, .4, .8, SOMBRE), bouge(boite(0, .8, 0, 5.4, 1.0, .35, { c: '#5b656a' }), 0, 0, 0, .1)], M)); g.add(r1);
  const r2 = new THREE.Group(); r2.name = 'radar'; r2.position.set(0, 21.2, 20); r2.add(maille([bouge(cyl(0, .8, .5, .4, SOMBRE), 0, 0, 0, -Math.PI / 2), bouge(antenneVeille(7.0, 2.6, .9, 0, 0, '#5b656a'), 0, 2.5, .4)], M)); g.add(r2);
  return { rayon: 67, haut: 37, vise: [0, 13, -8] };
}

/* ---------- Destroyer classe Fletcher ---------- */

function fletcher(g) {
  const H = { c: '#3f4d5d', rug: .78, metal: .1 }, P = { c: '#7b8893', rug: .76, metal: .1 }, M = matPeau('halifax'), D = { c: '#37414a' };
  const S = resserre([[-57.4, .22, .05, 8.4], [-54, 1.35, .4, 7.9], [-46, 3.1, 1.7, 7.0], [-35, 4.8, 3.7, 6.2], [-21, 5.8, 5.1, 5.4], [0, 6.0, 5.7, 4.8], [24, 5.9, 5.5, 4.3], [43, 5.0, 4.3, 4.0], [53, 3.8, 2.8, 4.0], [57, 2.6, 1.5, 4.0], [57.4, 2.2, 1.2, 4.0]], 2);
  g.add(maille([coque(S, H), ceinture(S, -.5, .6, { c: '#16191c' }), pont(S, D), rambarde(S.filter((s, i) => i % 2 === 0), 1, { c: '#66727c' }),
    bloc(-35.5, -14, 5.8, 8.9, 3.9, 3.8, .4, 0, P), bloc(-27.5, -16, 8.9, 11.8, 3.3, 3.2, .3, .2, P), bloc(-26.6, -17.5, 11.8, 14.4, 3.0, 2.9, .5, 0, P), bloc(-26.15, -19, 12.95, 13.75, 3.03, 2.98, .1, 0, VITRE), deux(bloc(-24.5, -20.5, 11.8, 12.9, .1, .1, 0, 0, { ...P, x: 4.3 })), deux(boite(3.7, 11.85, -22.5, 1.5, .12, 4.2, P)), hublots(3.86, 7.6, -33, -16, 8), hublots(3.28, 10.4, -26, -17, 5),
    // directeur de tir sur la passerelle
    bouge(cyl(0, 1.4, 1.0, 1.0, { ...P, seg: 16 }), 0, 14.4, -21.5, -Math.PI / 2), bloc(-23.4, -19.7, 15.8, 17.9, 1.75, 1.55, .5, .2, P), bouge(cyl(-.35, .05, .95, 1.1, { c: '#5a656e', rug: .7, seg: 18 }), 0, 19.0, -22.0, .2), tige([-2.6, 17, -21.6], [2.6, 17, -21.6], .16, P),
    // mât, vergue, radars
    tige([0, 8.9, -14.6], [0, 30, -12.8], .24, { ...P, r2: .1 }), deux(tige([1.8, 8.9, -12.4], [0, 20, -13.6], .13, P)), tige([-4.2, 24, -13.2], [4.2, 24, -13.2], .09, P), boite(0, 30.3, -12.8, .9, .7, .5, SOMBRE),
    // deux cheminées : la signature de la classe
    cheminee(-8.6, 4.8, 15.2, 2.7, 1.45, .9, P.c), cheminee(6.4, 4.6, 14.6, 2.7, 1.45, .9, P.c), bloc(-13, 10.6, 4.8, 7.0, 2.7, 2.6, 0, 0, P), bloc(14.6, 38, 4.4, 7.1, 3.1, 3.0, 0, 0, P), bloc(26, 30.2, 7.1, 9.2, 1.9, 1.8, 0, 0, P), hublots(3.12, 6.1, 17, 36, 8),
    // affûts lance-torpilles quintuples
    [-1.1, 14.0].map(z => [bouge(cyl(0, .5, 1.5, 1.5, { ...P, seg: 18 }), 0, 7.0, z, -Math.PI / 2), [-2, -1, 0, 1, 2].map(i => bouge([cyl(-3.8, 3.8, .30, .30, { c: '#55616b', rug: .7, seg: 12 }), cyl(-3.82, -3.79, .24, .24, NOIR)], i * .64, 7.95, z)), boite(0, 8.5, z + .4, 1.6, .8, 1.4, P)]),
    deux([canot(4.6, 7.2, -10, 7.4, '#5e6a74'), Array.from({ length: 6 }, (_, i) => bouge(cyl(-.45, .45, .28, .28, { c: '#2e363c', seg: 10 }), 1.5, 4.45, 47 + i * 1.1, 0, Math.PI / 2)), tige([1.5, 4.3, 46], [1.5, 4.8, 54], .06, SOMBRE)]),
    [tige([0, 4, 56.6], [0, 7.6, 58], .05, P), boite(0, 7.1, 58.8, .04, .95, 1.6, { c: '#d9d6cc', rug: .9 }), boite(0, 7.35, 58.4, .05, .45, .7, { c: '#23365e', rug: .9 })],
  ], M));
  autocollants(g, DEUX.map(s => ['57', [s * 2.55, 4.6, -45.5], [s, -.42, -.24], null, 2.6, '#e3e6e4']));
  const piece = (z, y, repos) => affut(g, [0, y, z], [bouge(cyl(-.6, .2, 1.7, 1.7, { ...P, seg: 20 }), 0, 0, 0, -Math.PI / 2), bloc(-2.0, 2.0, .2, 3.0, 1.75, 1.6, .55, .1, P)], [cyl(-6.6, -1.4, .11, .17, { ...SOMBRE, y: 1.7 }), cyl(-2.4, -1.2, .30, .34, { ...P, y: 1.7 })], [0, 1.7, -.6], { repos, bouche: [0, 0, -6.1], calibre: 127, cadence: .4 });
  piece(-40.5, 6.7, 0); piece(-32.4, 8.9, 0); piece(20.4, 7.1, Math.PI); piece(33.6, 7.1, Math.PI); piece(42.6, 4.6, Math.PI);
  for (const [x, y, z] of [[3.7, 7.6, -14.5], [-3.7, 7.6, -14.5], [3.3, 7.9, 9.4], [-3.3, 7.9, 9.4], [0, 9.2, 28]]) affut(g, [x, y, z], [bouge(tour([[0, 1.5], [1.1, 1.55], [1.1, 1.45], [0, 1.4]], { ...P, seg: 20, libre: true }), 0, 0, 0, -Math.PI / 2), bouge(cyl(-1.4, .1, 1.5, 1.5, { ...P, seg: 18 }), 0, 0, 0, -Math.PI / 2)], [-.18, .18].map(q => cyl(-3.1, .2, .05, .08, { ...SOMBRE, x: q, y: 1.5 })).concat([boite(0, 1.5, .5, .8, .5, 1.1, SOMBRE)]), [0, 1.5, .2], { repos: x < 0 ? .9 : x > 0 ? -.9 : Math.PI, bouche: [0, 0, -3.3], calibre: 40, cadence: 5 });
  const r = new THREE.Group(); r.name = 'radar'; r.position.set(0, 26.6, -13.0); r.add(maille([boite(0, .1, 0, .3, .5, .3, SOMBRE), Array.from({ length: 5 }, (_, i) => boite(0, -.1 + i * .42, -.35, 2.5, .06, .06, { c: '#59646d' })), Array.from({ length: 6 }, (_, i) => boite(-1.25 + i * .5, .75, -.35, .06, 1.8, .06, { c: '#59646d' }))], M)); g.add(r);
  return { rayon: 57, haut: 31, vise: [0, 9, -6] };
}

/* ---------- Vedette lance-torpilles Elco ---------- */

function vedette(g) {
  const c = '#46545a', P = { c, rug: .8 }, M = matPeau('halifax'), D = { c: '#39443f' };
  const S = resserre([[-12.2, .12, .02, 2.55], [-11, .95, .22, 2.5], [-8.4, 2.0, .85, 2.38], [-4.4, 2.85, 1.9, 2.15], [2, 3.15, 2.6, 1.85], [8, 3.0, 2.6, 1.65], [12, 2.75, 2.35, 1.55], [12.2, 2.6, 2.2, 1.5]], 2);
  g.add(maille([coque(S, P), ceinture(S, -.3, .28, { c: '#5b2a22' }), pont(S, D),
    bloc(-6.0, 1.6, 2.0, 3.1, 1.65, 1.4, 1.2, 0, P), bloc(-1.2, 2.2, 3.1, 4.0, 1.45, 1.35, .35, 0, P), bloc(-.98, .4, 3.42, 3.82, 1.44, 1.38, .16, 0, VITRE), bloc(3.0, 7.6, 1.75, 2.75, 1.35, 1.25, .1, .1, P), hublots(1.56, 2.6, -4.4, 1, 4, .13), hublots(1.32, 2.3, 3.8, 7, 3, .13),
    // quatre tubes lance-torpilles, légèrement ouverts vers l'avant
    deux([[-2.6, 2.42], [4.4, 2.05]].map(([z, y]) => bouge([cyl(-3.3, 3.2, .31, .31, { c: '#4f5d62', rug: .7, seg: 14 }), cyl(-3.32, -3.28, .27, .27, { c: '#7d2a1f', rug: .6 }), [-2, 0, 2].map(q => tour([[q - .06, .31], [q - .05, .35], [q + .05, .35], [q + .06, .31]], { ...SOMBRE, seg: 14 })), ellip(0, 0, 3.2, .31, .31, .35, { c: '#4f5d62', rug: .7 })], 2.28, y, z, .02, .13))),
    tige([0, 4.0, 1.9], [0, 7.6, 2.4], .07, P), deux(tige([.7, 3.0, 2.6], [0, 6.2, 2.2], .05, P)), bouge(cyl(0, .5, .42, .38, { c: '#b9c0be', rug: .5, seg: 14 }), 0, 7.5, 2.4, -Math.PI / 2), tige([-1, 6.2, 2.2], [1, 6.2, 2.2], .035, P), [bouge(cyl(-.55, .55, .32, .32, { c: '#5a676c', seg: 14 }), 0, 1.95, 11.4, 0, Math.PI / 2)],
    [tige([0, 1.5, 11.9], [0, 4.0, 12.4], .04, P), boite(0, 3.7, 13, .03, .6, 1.0, { c: '#d9d6cc', rug: .9 }), boite(0, 3.85, 12.75, .04, .3, .45, { c: '#23365e', rug: .9 })], tige([.9, 3.9, 1.6], [1.0, 7.5, 2.4], .02, P),
  ], M));
  autocollants(g, DEUX.map(s => ['24', [s * 2.2, 1.45, -7.0], [s, -.34, -.30], null, .85, '#e3e6e4']));
  mitr(g, [1.15, 3.05, -1.9]); mitr(g, [-1.0, 2.7, 3.1], Math.PI);
  affut(g, [0, 1.65, 9.6], [bouge(cyl(0, .9, .28, .16, { ...P, seg: 12 }), 0, 0, 0, -Math.PI / 2)], [cyl(-2.1, .1, .04, .06, { ...ACIER, y: 1.25 }), boite(0, 1.25, .4, .22, .26, .9, SOMBRE), deux(boite(.36, 1.3, -.1, .5, .8, .05, P))], [0, 1.25, .1], { repos: Math.PI, bouche: [0, 0, -2.3], calibre: 20, cadence: 6 });
  return { rayon: 13, haut: 7.6, vise: [0, 3, 0] };
}

const GRIS = ['#8b959b', '#848e95', '#929ca1', .2, 0, .42, .85], apres = g => { const R = [], A = []; g.traverse(o => { if (o.name === 'radar') R.push(o); if (o.name === 'affut') A.push(o); }); g.userData.parts.radars = R; g.userData.parts.radar = null; g.userData.parts.affuts = A; };
for (const [t, fab] of Object.entries({ halifax, fletcher, vedette })) ajouter(t, { teintes: GRIS, fab, apres });

/* ---------- Sillage ---------- */

const matSillage = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uB: { value: BRUIT.tex }, uAir: uAIR, uT: TEMPS, uL: { value: 100 }, uW: { value: 10 }, uD: { value: 0 }, uF: { value: 1 } },
  vertexShader: 'varying vec2 v; varying vec3 vR; void main(){ v = position.xz; vec4 p = modelViewMatrix * vec4(position, 1.); vR = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec2 v; varying vec3 vR; uniform sampler2D uB; uniform float uT, uL, uW, uD, uF; ${GLSL_AIR}
    void main(){ float x = abs(v.x), z = v.y + uL * .5, k = z / uL, b = uW * .5; vec2 q = vec2(v.x, v.y - uD); // l'écume reste sur place dans l'eau, le bateau avance
      vec4 n1 = texture2D(uB, q / (uW * 3.2) + .1), n2 = texture2D(uB, q / (uW * .85) + vec2(uT * .01, .3)); float n = n1.g * .55 + n2.b * .55;
      float lar = b * (1. - pow(clamp(1. - k * 2.3, 0., 1.), 2.4)) * (1. - .22 * smoothstep(.75, 1., k)); // largeur de la coque à la flottaison
      float bord = k > 0. && k < 1.02 ? smoothstep(b * .34, 0., x - lar) * step(lar - .6, x) * (1.1 - .45 * k) : 0.; // écume contre la coque
      float etrave = exp(-pow((x - lar - max(0., z) * .10) / (b * .16 + max(0., z) * .035), 2.)) * smoothstep(-.02, .04, k) * exp(-k * 2.2) * 1.15; // moustache
      float a1 = b * .6 + max(0., z) * .335, bras = exp(-pow((x - a1) / (b * .22 + max(0., z) * .030), 2.)) * smoothstep(.0, .15, k) * exp(-k * .62) * .85 * (.55 + .45 * sin(z / uW * 5.2 - x / uW * 3.1)); // vagues divergentes
      float s = k - .97, tr = smoothstep(b * (.80 + s * .42), b * (.35 + s * .16), x) * smoothstep(0., .03, s) * exp(-max(0., s) * .72); // remous des hélices
      float m = clamp((bord * .95 + etrave + bras) * smoothstep(.34, .72, n + .10) + tr * smoothstep(.36, .70, n + .22 * exp(-s * 2.)) * .95, 0., 1.) * uF;
      m *= smoothstep(4.6, 3.2, k) * smoothstep(1., .82, x / (uL * 1.25)); float lisse = tr * .28 * uF; // eau lissée derrière la poupe
      vec3 d = normalize(vR), ec = horizon(d) * .52 + uAir[4] * .30 + vec3(.05), fo = horizon(d) * .16; float al = max(m * .92, lisse); vec3 c = mix(fo, ec, clamp(m / max(.001, al), 0., 1.));
      gl_FragColor = vec4(brumer(c, vR) * al, al); }` });
export function sillage(type) {
  const B = BATEAUX[type], L = B.long, W = B.large, m = new THREE.Mesh(new THREE.PlaneGeometry(L * 2.5, L * 5.2, 1, 1).rotateX(-Math.PI / 2).translate(0, .16, L * 2), matSillage()); m.material.uniforms.uL.value = L; m.material.uniforms.uW.value = W; m.renderOrder = 0; m.frustumCulled = false; return m;
}

/* ---------- Mouvement et défense ---------- */

const c0 = V(), qB = new THREE.Quaternion(), HAUT = V(0, 1, 0);
export class Bateau {
  // route(t) rend { x, z, a } : position et cap (a : angle du vecteur avant dans le plan x, z)
  constructor(scene, type, route, nom) {
    this.type = type; this.route = route; this.nom = nom ?? BATEAUX[type].court; this.g = construire(type); this.s = sillage(type); this.p = V(); this.v = V(); this.f = V(); this.d = 0; this.vie = 1; this.t = 0; scene.add(this.g, this.s); this.g.userData.type = type; this.rafale = Math.random() * 3;
  }
  maj(t, dt, cible) {
    const B = BATEAUX[this.type], q = this.route(t), k = this.route(t + .05), g = this.g; this.v.set((k.x - q.x) / .05, 0, (k.z - q.z) / .05); const vit = this.v.length(), petit = this.type === 'vedette'; this.f.set(Math.cos(q.a), 0, Math.sin(q.a)); this.p.set(q.x, 0, q.z);
    // houle : roulis et tangage lents, la vedette déjauge et tape dans les vagues
    const e = petit ? 1 : .22, tang = petit ? .075 + .03 * Math.sin(t * 2.3) + .02 * Math.sin(t * 5.1) : .008 * Math.sin(t * .7), roul = e * (.07 * Math.sin(t * (petit ? 1.7 : .55)) + .03 * Math.sin(t * 1.3)), y = petit ? .35 + .28 * Math.sin(t * 2.3 + .8) : .25 * Math.sin(t * .6);
    g.position.set(q.x, y - .2, q.z); g.quaternion.setFromAxisAngle(HAUT, Math.atan2(-this.f.x, -this.f.z)).multiply(qB.setFromEuler(new THREE.Euler(tang, 0, roul))); g.updateMatrixWorld(true);
    this.d += vit * dt; this.s.position.set(q.x, 0, q.z); this.s.quaternion.setFromAxisAngle(HAUT, Math.atan2(-this.f.x, -this.f.z)); this.s.material.uniforms.uD.value = this.d; this.s.material.uniforms.uF.value = Math.min(1, vit / (B.noeuds * .514) * 1.5 + .15);
    for (const [i, r] of g.userData.parts.radars.entries()) r.rotation.y = t * (i ? -.9 : 1.7);
    for (const a of g.userData.parts.affuts) { const u = a.userData, P = a.children.find(o => o.name === 'fut'); let ly = u.repos, si = 0; if (cible) { g.worldToLocal(c0.copy(cible)).sub(a.position); ly = Math.atan2(-c0.x, -c0.z); si = Math.max(-.08, Math.min(1.35, Math.atan2(c0.y - P.position.y, Math.hypot(c0.x, c0.z)))); } let d = ly - a.rotation.y; d -= Math.round(d / TAU) * TAU; a.rotation.y += Math.max(-1.6 * dt, Math.min(1.6 * dt, d)); P.rotation.x += Math.max(-1.2 * dt, Math.min(1.2 * dt, si - P.rotation.x)); u.pret = Math.abs(d) < .12 && Math.abs(si - P.rotation.x) < .1; }
  }
  bouche(a) { return a.children.find(o => o.name === 'fut').localToWorld(V(...a.userData.bouche)); }
  vise() { return this.g.localToWorld(V(...this.g.userData.vise)); }
  montre(v) { this.g.visible = this.s.visible = v; }
}
