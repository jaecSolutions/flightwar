// Les six appareils jouables, construits par code.
// Repère local : x à droite, y en haut, z vers l'arrière (le nez regarde -z). Unités : mètres.
import * as THREE from './three.js';
import { TAU, peau, corps, lisse, pointAnneau, aile, surAile, ruban, filet, tour, cyl, tige, boite, ellip, bouge, miroir, deux, maille, toile, texture, hasard, BRUIT } from './formes.js';

/* ---------- Fiches ---------- */

export const FICHES = {
  a10: { nom: 'A-10 Warthog', court: 'A-10', role: 'Avion d’attaque', genre: 'avion',
    texte: 'Lent, blindé, presque impossible à abattre d’une seule rafale. Son canon de 30 mm découpe tout ce qui passe devant le nez.',
    armes: ['Canon 30 mm rotatif', '4 missiles courte portée', '14 roquettes'], vitesse: 34, agilite: 58, blindage: 100, feu: 95 },
  f22: { nom: 'F-22 Raptor', court: 'F-22', role: 'Chasseur furtif', genre: 'avion',
    texte: 'Le plus agile. Difficile à verrouiller, mais fragile : frappe, monte, recommence.',
    armes: ['Canon 20 mm rotatif', '4 missiles courte portée', '4 missiles longue portée'], vitesse: 64, agilite: 95, blindage: 42, feu: 78 },
  f35: { nom: 'F-35 Lightning II', court: 'F-35', role: 'Chasseur furtif à capteurs', genre: 'avion',
    texte: 'Il voit les ennemis à travers les murs et la fumée, et verrouille même sur le côté. Moins vif que le F-22, mais plus solide.',
    armes: ['Canon 25 mm rotatif', '2 missiles courte portée', '6 missiles longue portée'], vitesse: 58, agilite: 76, blindage: 54, feu: 84 },
  sr71: { nom: 'SR-71 Blackbird', court: 'SR-71', role: 'Avion espion à très haute vitesse', genre: 'avion',
    texte: 'Trop rapide pour la plupart des missiles, mais il tourne très large et n’a pas de canon. Traverse, tire de loin, disparais.',
    armes: ['Aucun canon', '6 missiles longue portée', 'Leurres renforcés'], vitesse: 100, agilite: 16, blindage: 36, feu: 60 },
  ah64: { nom: 'AH-64 Apache', court: 'AH-64', role: 'Hélicoptère d’attaque', genre: 'helico',
    texte: 'Se cache derrière un immeuble, surgit, tire. Sa tourelle suit ton viseur même quand tu voles de côté.',
    armes: ['Tourelle 30 mm', '38 roquettes', '4 missiles air-air'], vitesse: 16, agilite: 70, blindage: 66, feu: 84 },
  ka52: { nom: 'Ka-52 Alligator', court: 'Ka-52', role: 'Hélicoptère à deux rotors', genre: 'helico',
    texte: 'Deux rotors superposés, pas de rotor de queue : il pivote sur place. Canon latéral plus précis, mais moins libre que la tourelle.',
    armes: ['Canon latéral 30 mm', '40 roquettes', '4 missiles air-air'], vitesse: 17, agilite: 62, blindage: 78, feu: 88 },
};

export const TEINTES = { // camouflage à trois tons, netteté des taches
  a10: ['#56613f', '#3c4636', '#6c6f4c', .02],
  f22: ['#7f888f', '#68727a', '#8d969c', .09],
  f35: ['#767e83', '#697176', '#80888c', .10],
  sr71: ['#1f2125', '#272a2f', '#181a1d', .12],
  ah64: ['#50513c', '#48493a', '#575844', .08],
  ka52: ['#41484e', '#333a41', '#4d555b', .03],
};

/* ---------- Matériaux partagés ---------- */

const tole = (() => { // panneaux de tôle, rivets et usure, en tuile répétable
  const r = hasard(5);
  return texture(toile(1024, 1024, (c, L) => {
    c.fillStyle = '#d4d4d4'; c.fillRect(0, 0, L, L);
    const coupe = (x, y, l, h, n) => {
      if (n > 0 && (l > 120 || h > 120) && !(n < 3 && r() < .18)) {
        const k = .32 + r() * .36;
        if (l > h * (.8 + r() * .5)) { coupe(x, y, l * k, h, n - 1); coupe(x + l * k, y, l * (1 - k), h, n - 1); }
        else { coupe(x, y, l, h * k, n - 1); coupe(x, y + h * k, l, h * (1 - k), n - 1); }
        return;
      }
      const g = 200 + r() * 26 | 0; c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(x, y, l, h);
      c.strokeStyle = 'rgba(40,40,40,.75)'; c.lineWidth = 1.6; c.strokeRect(x, y, l, h);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.strokeRect(x + 1.6, y + 1.6, l - 2, h - 2);
      c.fillStyle = 'rgba(60,60,60,.38)';
      for (let i = x + 9; i < x + l - 4; i += 11) { c.fillRect(i, y + 6, 1.7, 1.7); c.fillRect(i, y + h - 8, 1.7, 1.7); }
      for (let i = y + 9; i < y + h - 4; i += 11) { c.fillRect(x + 6, i, 1.7, 1.7); c.fillRect(x + l - 8, i, 1.7, 1.7); }
    };
    coupe(0, 0, L, L, 7);
  }), { repete: true, srgb: false });
})();

const materiaux = {};
export function matPeau(type) {
  if (materiaux[type]) return materiaux[type];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.25 }), T = TEINTES[type] ?? TEINTES.f22;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTole: { value: tole }, uBruit: { value: BRUIT.tex }, uC1: { value: new THREE.Color(T[0]) }, uC2: { value: new THREE.Color(T[1]) }, uC3: { value: new THREE.Color(T[2]) }, uDoux: { value: T[3] }, uBoue: { value: T[4] ?? 0 }, uPan: { value: T[5] ?? 1 }, uRou: { value: T[6] ?? 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fini; varying vec3 vFini, vOb, vOn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFini = fini; vOb = position; vOn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFini, vOb, vOn; uniform sampler2D uTole, uBruit; uniform vec3 uC1, uC2, uC3; uniform float uDoux, uBoue, uPan, uRou; float hBosse, eclat;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 an = pow(abs(normalize(vOn)), vec3(5.)); an /= an.x + an.y + an.z;
      float to = texture2D(uTole, vOb.zy * .155).r * an.x + texture2D(uTole, vOb.zx * .155).r * an.y + texture2D(uTole, vOb.xy * .155).r * an.z;
      vec2 cu = vOb.zx * .034 + vec2(vOb.y * .05, vOb.y * .031);
      float t1 = texture2D(uBruit, cu).r, t2 = texture2D(uBruit, cu * 1.3 + .37).g;
      vec3 ca = mix(uC1, uC2, smoothstep(.5 - uDoux, .5 + uDoux, t1)); ca = mix(ca, uC3, smoothstep(.6 - uDoux, .6 + uDoux, t2));
      diffuseColor.rgb = mix(diffuseColor.rgb, ca, vFini.x);
      float sale = texture2D(uBruit, vOb.zy * vec2(.05, .21) + vOb.x * .04).b;
      diffuseColor.rgb *= mix(1., to * 1.22, (.35 + .65 * vFini.x) * uPan) * (.9 + .2 * sale);
      // relief : joints des panneaux, grain de la peinture ou de l'acier moulé ; éclats où le métal apparaît, surtout près des joints
      vec4 g1 = texture2D(uBruit, vOb.zy * 1.9 + vOb.x * .7), g2 = texture2D(uBruit, vOb.zx * .63 + vOb.y * .41); hBosse = to * .010 * uPan + g1.g * (uBoue > 0. ? .0060 : .0012) + g2.b * (uBoue > 0. ? .010 : .003);
      eclat = smoothstep(.73, .78, g1.r * .62 + g2.r * .38 + (1. - smoothstep(.45, .74, to)) * .10 * uPan) * step(.05, vFini.x + uRou) * (1. - vFini.y); diffuseColor.rgb = mix(diffuseColor.rgb, uBoue > 0. ? vec3(.17, .125, .095) : vec3(.42, .43, .44), eclat * .62);
      float coul = texture2D(uBruit, vec2(vOb.z * .9 + vOb.x * .7, vOb.y * .10)).r; diffuseColor.rgb *= 1. - .22 * smoothstep(.52, .78, coul) * (1. - abs(vOn.y)); // coulures
      if (uRou > 0.) { float ro = texture2D(uBruit, vec2(vOb.z * .11 + vOb.x * .02, vOb.y * .028)).g * .6 + g2.g * .4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .095, .045) * (.6 + .8 * g1.b), uRou * smoothstep(.56, .74, ro + .10 * smoothstep(3., 0., vOb.y)) * (1. - abs(vOn.y)) * .8); }
      if (uBoue > 0.) { float gr = texture2D(uBruit, vOb.zx * .31 + vOb.y * .23).g, fi = texture2D(uBruit, vOb.zy * 1.3 + vOb.x).b; // boue en bas, poussière sur les surfaces plates
        float bo = clamp(smoothstep(1.35, .10, vOb.y + (gr - .5) * 1.1) * .72 + max(0., vOn.y) * smoothstep(.40, .75, gr) * .34, 0., 1.) * uBoue;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.205, .160, .112) * (.62 + .7 * fi), bo); diffuseColor.rgb *= .86 + .28 * fi; }`)
      .replace('#include <normal_fragment_maps>', `{ float pr = exp(-length(vViewPosition) / 55.); vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float de = dot(dx, r1); vec2 dh = vec2(dFdx(hBosse), dFdy(hBosse)) * pr * step(.05, vFini.z - .02); normal = normalize(abs(de) * normal - sign(de) * (dh.x * r1 + dh.y * r2)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vFini.z + (sale - .5) * .34 + (g1.b - .5) * .16, .42, eclat * .8), .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vFini.y, .85, eclat * .8);');
  };
  m.customProgramCacheKey = () => 'peau';
  return materiaux[type] = m;
}
const matVerre = new THREE.MeshStandardMaterial({ color: '#0b1015', roughness: .07, metalness: .25, envMapIntensity: 1.5 });
const matVerreBleu = new THREE.MeshStandardMaterial({ color: '#31454f', roughness: .1, metalness: .55, envMapIntensity: 1.9 });
const matVerreOr = new THREE.MeshStandardMaterial({ color: '#4a3412', roughness: .09, metalness: .75, envMapIntensity: 1.4 });

// Disque flou d'un rotor lancé
function disque(L, pales) {
  const m = new THREE.Mesh(new THREE.RingGeometry(L * .06, L, 64, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uL: { value: L }, uO: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float uA, uL, uO; void main(){ float r = length(v) / uL, a = atan(v.y, v.x);
      float f = pow(.5 + .5 * cos((a - uA) * ${pales}.), 5.); float o = (.07 + .3 * f) * smoothstep(1., .985, r) * smoothstep(.05, .2, r);
      o += .22 * smoothstep(.965, .985, r) * smoothstep(1., .99, r); gl_FragColor = vec4(vec3(.055, .06, .062), o * uO); }`,
  }));
  m.name = 'disque'; m.renderOrder = 3;
  return m;
}
// Flamme de postcombustion : cône additif, longueur réglée par l'échelle z
function flamme(x, y, z, lx, ly) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.18, 1, 1, 20, 8, true).rotateX(Math.PI / 2).translate(0, 0, .5), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uP: { value: 0 } },
    vertexShader: 'varying float vz; varying vec3 vn, vv; void main(){ vz = position.z; vn = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vv = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vz; varying vec3 vn, vv; uniform float uT, uP; void main(){ float bord = pow(abs(dot(normalize(vn), normalize(vv))), 1.6);
      float choc = .72 + .4 * sin(vz * 26. - uT * 9.) * (1. - vz); vec3 c = mix(vec3(1.4, 1.1, 2.6), vec3(3.4, 1.05, .28), smoothstep(.0, .55, vz));
      gl_FragColor = vec4(c * choc * bord * pow(max(0., 1. - vz), 1.7) * uP, 1.); }`,
  }));
  m.position.set(x, y, z); m.scale.set(lx, ly, 3); m.name = 'flamme'; m.userData.k = lx > .55 ? 2.1 : 1; m.renderOrder = 4; m.visible = false;
  return m;
}
// Autocollant plaqué sur un corps profilé, entre deux z et deux angles
function decalque(S, z0, z1, a0, a1, tex, sens = 1) {
  const nx = 18, ny = 12, p = [], u = [], I = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const z = z0 + (z1 - z0) * i / nx, a = a0 + (a1 - a0) * j / ny, r = lisse(S, z), q = pointAnneau(r, a), k = 1 + .012 / Math.max(.2, r[2]);
    p.push(q[0] * k * sens, r[1] + (q[1] - r[1]) * k, z); u.push(i / nx, 1 - j / ny);
    if (i < nx && j < ny) { const b = j * (nx + 1) + i; I.push(b, b + 1, b + nx + 1, b + 1, b + nx + 2, b + nx + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2 }));
}
// Autocollants : une seule planche pour tous les appareils, un seul maillage par appareil. [colonne, rangée, largeur, hauteur] en cases de 128 px
const MOTIFS = { FW: [0, 0, 2, 1], 10: [2, 0, 2, 1], 22: [4, 0, 2, 1], 35: [6, 0, 2, 1], 71: [0, 1, 2, 1], 64: [2, 1, 2, 1], 52: [4, 1, 2, 1], cocarde: [0, 2, 2, 2], nom: [2, 2, 6, 1], fleche: [6, 1, 2, 1],
  24: [2, 3, 2, 1], 131: [4, 3, 2, 1], 56: [6, 3, 2, 1], B2: [0, 4, 2, 1], '9K22': [2, 4, 3, 1], 330: [5, 4, 2, 1], etoile: [0, 5, 2, 2], piste: [2, 5, 2, 2], 57: [4, 5, 2, 1], 7: [6, 5, 1, 1] };
let matDecal;
function planche() {
  const t = texture(toile(1024, 1024, c => {
    c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 118px Overpass, "Arial Narrow", sans-serif';
    for (const k in MOTIFS) { const [x, y, l, h] = MOTIFS[k]; c.save(); c.translate((x + l / 2) * 128, (y + h / 2) * 128);
      if (k === 'cocarde') { c.lineWidth = 17; c.beginPath(); c.arc(0, 0, 108, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(-88, -26); c.quadraticCurveTo(-40, -44, 0, 10); c.quadraticCurveTo(40, -44, 88, -26); c.quadraticCurveTo(38, -20, 0, 42); c.quadraticCurveTo(-38, -20, -88, -26); c.fill(); c.fillRect(-62, 56, 124, 13); }
      else if (k === 'etoile') { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -TAU / 4 + i * TAU / 10, q = i % 2 ? 44 : 116; c.lineTo(Math.cos(a) * q, Math.sin(a) * q + 6); } c.closePath(); c.fill(); }
      else if (k === 'piste') { c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 112, 0, TAU); c.stroke(); c.lineWidth = 15; c.beginPath(); c.moveTo(-34, -52); c.lineTo(-34, 52); c.moveTo(34, -52); c.lineTo(34, 52); c.moveTo(-34, 0); c.lineTo(34, 0); c.stroke(); }
      else if (k === 'fleche') { c.lineWidth = 11; c.strokeRect(-104, -30, 150, 60); c.beginPath(); c.moveTo(60, -44); c.lineTo(112, 0); c.lineTo(60, 44); c.closePath(); c.fill(); }
      else if (k === 'nom') { let q = 104; do { c.font = `900 ${q -= 4}px Overpass, "Arial Narrow", sans-serif`; } while (c.measureText('FLIGHTWAR').width > 720); c.fillText('FLIGHTWAR', 0, 8); } else c.fillText(k, 0, 9);
      c.restore(); }
  })); return new THREE.MeshStandardMaterial({ map: t, vertexColors: true, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
}
// L : [motif, point, normale, sens de lecture, hauteur, couleur]. `null` comme sens : on lit de l'arrière vers l'avant à droite, et l'inverse à gauche.
export function autocollants(g, L) {
  const p = [], n = [], u = [], c = [], k = new THREE.Color(), N = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3();
  for (const [motif, pos, nor, sens, h, coul] of L) {
    const [x, y, l, r] = MOTIFS[motif], a = h * l / r; N.set(...nor).normalize(); X.set(...(sens ?? [0, 0, -Math.sign(pos[0]) || -1])); X.addScaledVector(N, -X.dot(N)).normalize(); Y.crossVectors(N, X); k.set(coul);
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.set(...pos).addScaledVector(X, (i - .5) * a).addScaledVector(Y, (j - .5) * h).addScaledVector(N, .016); p.push(P.x, P.y, P.z); n.push(N.x, N.y, N.z); u.push((x + i * l) / 8, 1 - (y + (1 - j) * r) / 8); c.push(k.r, k.g, k.b); }
  }
  const G = new THREE.BufferGeometry(); for (const [nom, A, q] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) G.setAttribute(nom, new THREE.Float32BufferAttribute(A, q));
  const m = new THREE.Mesh(G, matDecal ??= planche()); m.name = 'marques'; m.receiveShadow = true; g.add(m);
}
// Marque posée sur une aile ou une dérive, au point [t, u] de sa peau
const colle = (S, motif, t, u, h, coul, face = 1, sens = null, cote = 1) => { const [p, n] = surAile(S, t, u, face); return [motif, [p[0] * cote, p[1], p[2]], [n[0] * cote, n[1], n[2]], sens, h, coul]; };
// Bandes lumineuses pâles : elles aident à voir l'appareil au crépuscule. Q : [début, fin, normale]
const LUMI = new THREE.MeshBasicMaterial({ color: new THREE.Color(.40, .78, .34), side: THREE.DoubleSide });
function bandes(g, Q, h = .085) { const p = []; for (const [a, b, n] of Q) for (const s of [1, -1]) { const A = new THREE.Vector3(a[0] * s, a[1], a[2]), B = new THREE.Vector3(b[0] * s, b[1], b[2]), N = new THREE.Vector3(n[0] * s, n[1], n[2]).normalize(), Y = B.clone().sub(A).cross(N).normalize().multiplyScalar(h / 2); A.addScaledVector(N, .02); B.addScaledVector(N, .02); const q = [A.clone().sub(Y), B.clone().sub(Y), B.clone().add(Y), A.clone().add(Y)]; for (const i of [0, 1, 2, 0, 2, 3]) p.push(q[i].x, q[i].y, q[i].z); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.add(new THREE.Mesh(G, LUMI)); }
// Point et normale sur un fuselage : corps profilé (z, angle) ou carène à facettes (z, rang le long du demi-contour)
const vers = (p, q, r, dehors) => { const u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1, s = n[0] * dehors[0] + n[1] * dehors[1] < 0 ? -l : l; return [p, n.map(v => v / s)]; };
const surCorps = F => (z, a) => { const P = (z, a) => pointAnneau(lisse(F, z), a), p = P(z, a); return vers(p, P(z + .02, a), P(z, a + .02), [p[0], p[1] - lisse(F, z)[1]]); };
const surCarene = S => (z, j) => { const P = (z, j) => { let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++; const [z0, A] = S[i], [z1, B] = S[i + 1], w = (z - z0) / (z1 - z0), k = Math.min(A.length - 2, Math.floor(j)), f = j - k, m = q => A[q].map((v, c) => v + (B[q][c] - v) * w), a = m(k), b = m(k + 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z]; }, p = P(z, j), e = j > 5.9 ? -.05 : .05; return vers(p, P(z + .05, j), P(z, j + e), [p[0], p[1]]); };
const ligne = (f, L, l, o) => { const Q = []; L.slice(1).forEach((b, i) => { const a = L[i], n = 8; for (let k = i ? 1 : 0; k <= n; k++) Q.push(f(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)); }); return ruban(Q, l, o); };
const poser = (f, motif, z, a, h, coul, cote = 1) => { const [p, n] = f(z, a); return [motif, [p[0] * cote, p[1], p[2]], [n[0] * cote, n[1], n[2]], null, h, coul]; }, brille = (f, z0, z1, a) => { const [p, n] = f(z0, a); return [p, f(z1, a)[0], n]; }, DEUX = [1, -1], AVANT = [1, 0, 0], ARRIERE = [-1, 0, 0];
// Bande qui fait le tour d'un corps profilé, entre deux angles
const ceinture = (F, z, l, o, a0 = 0, a1 = TAU, n = 26) => ruban(Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n, r = lisse(F, z), q = pointAnneau(r, a), v = [q[0], q[1] - r[1], 0], m = Math.hypot(...v) || 1; return [q, v.map(x => x / m)]; }), l, o);

/* ---------- Armement ---------- */

export const GRIS = { c: '#a9adad', rug: .5 }, SOMBRE = { c: '#23262a', rug: .55, metal: .4 }, ACIER = { c: '#565a5e', rug: .38, metal: .8 };
// Missile courte portée : corps fin, tête sombre, quatre ailettes avant et arrière
export function missile(L = 2.9, r = .075, c = '#c3c6c4') {
  const o = { c, rug: .5 }, ail = (z, h, l) => [0, 1, 2, 3].map(k => bouge(aile([[r * .6, 0, z, z + l, .018], [r + h, 0, z + l * .45, z + l, .01]], o), 0, 0, 0, 0, 0, k * TAU / 4 + TAU / 8));
  return [cyl(-L / 2 + .18, L / 2, r, r, { ...o, seg: 12 }), ellip(0, 0, -L / 2 + .18, r, r, .2, { ...SOMBRE, n: 6, m: 12 }), ail(-L / 2 + .42, .17 * Math.min(1.2, r / .075), .26), ail(L / 2 - .52, .24 * Math.min(1.2, r / .075), .5), cyl(-.35, -.2, r * 1.03, r * 1.03, { c: '#c8a13a', seg: 12 })];
}
function panier(r, L, n) { // panier à roquettes
  const trous = [];
  for (let k = 0; k < n; k++) { const a = k * 2.4, d = r * .8 * Math.sqrt((k + .5) / n); trous.push(cyl(-L / 2 - .012, -L / 2 + .01, r * .13, r * .13, { c: '#0c0d0e', x: Math.cos(a) * d, y: Math.sin(a) * d, seg: 8 })); }
  return [cyl(-L / 2, L / 2, r, r * .92, { c: '#5a5d4c', rug: .6, seg: 18 }), trous];
}
const pylone = (x, y0, y1, z0, z1, c) => aile([[x, y0, z0, z1, .1], [x, y1, z0 + .1, z1 - .1, .09]], { c, camo: 1 });
const roue = (x, y, z, r, l = .16) => [bouge(cyl(-l / 2, l / 2, r, r, { c: '#17181a', rug: .9, seg: 18 }), x, y, z, 0, Math.PI / 2), bouge(cyl(-l / 2 - .01, l / 2 + .01, r * .55, r * .55, { c: '#b9bcba', rug: .5, seg: 12 }), x, y, z, 0, Math.PI / 2)];

/* ---------- A-10 ---------- */

const gueule = () => texture(toile(1024, 512, c => {
  const haut = [[8, 300], [260, 236], [640, 210], [1000, 60]], bas = [[8, 300], [300, 430], [700, 440], [1000, 60]];
  const B = (p, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };
  c.beginPath(); c.moveTo(...haut[0]); c.bezierCurveTo(...haut[1], ...haut[2], ...haut[3]); c.bezierCurveTo(...bas[2], ...bas[1], ...bas[0]); c.closePath();
  c.fillStyle = '#7d1613'; c.fill();
  c.save(); c.clip(); c.fillStyle = '#c23a2a'; c.beginPath(); c.ellipse(420, 372, 330, 62, -.13, 0, TAU); c.fill();
  c.fillStyle = '#f3f0e6';
  for (const [p, s, n] of [[haut, 1, 13], [bas, -1, 12]]) for (let i = 0; i < n; i++) {
    const a = B(p, (i + .06) / n), b = B(p, (i + .98) / n), m = B(p, (i + .62) / n), h = (30 + 62 * Math.sin((i + .8) / n * Math.PI)) * s;
    c.beginPath(); c.moveTo(a[0], a[1] - 5 * s); c.quadraticCurveTo(a[0] + 10, m[1] + h * .5, m[0], m[1] + h); c.quadraticCurveTo(b[0] - 4, m[1] + h * .4, b[0], b[1] - 5 * s); c.fill();
  }
  c.restore(); c.lineWidth = 13; c.strokeStyle = '#111'; c.lineJoin = 'round'; c.stroke();
  c.translate(735, 92); c.rotate(-.2); c.beginPath(); c.ellipse(0, 0, 84, 44, 0, 0, TAU); c.fillStyle = '#f3f0e6'; c.fill(); c.lineWidth = 11; c.stroke();
  c.beginPath(); c.arc(-22, 4, 25, 0, TAU); c.fillStyle = '#111'; c.fill(); c.beginPath(); c.arc(-30, -4, 7, 0, TAU); c.fillStyle = '#fff'; c.fill();
}));

function a10(g) {
  const P = { c: '#56613f', camo: 1, rug: .72 }, M = matPeau('a10'), N = { c: '#272d20', rug: .85 };
  const VOI = [[.5, -.52, -1.78, 1.36, .44], [3.35, -.52, -1.62, 1.32, .4], [8.3, .1, -.84, .98, .22], [8.74, -.02, -.58, .86, .1], [8.9, -.3, -.32, .74, .04]], DER = [[2.9, -.5, 6.5, 7.7, .1], [2.9, -.1, 5.95, 8.02, .19], [2.9, 1.75, 6.35, 7.98, .16], [2.9, 2.1, 6.75, 7.85, .06]], STA = [[0, .42, 5.7, 7.85, .24], [2.9, .42, 5.9, 7.78, .18]];
  const F = [[-8.05, -.3, .06, .06, .06], [-7.92, -.3, .22, .22, .22], [-7.55, -.26, .39, .38, .4, 2.1, 2.1], [-6.9, -.18, .53, .53, .58, 2.2, 2.2], [-5.8, -.06, .64, .67, .75, 2.4, 2.3], [-4.6, .02, .71, .78, .86, 2.6, 2.4],
    [-3, .05, .75, .86, .92, 2.8, 2.6], [-1, .05, .77, .88, .93, 2.8, 2.9], [1.5, .08, .77, .86, .88, 2.8, 2.9], [3.5, .16, .69, .76, .76, 2.6, 2.6], [5.5, .28, .53, .58, .58, 2.4, 2.4], [7, .38, .35, .4, .4], [8, .44, .15, .17, .18], [8.25, .44, .04, .04, .04]];
  const nacelle = [tour([[0, .64], [.05, .72], [.3, .79], [1.1, .82], [2.3, .78], [3.1, .68], [3.9, .54], [4.25, .48], [4.25, .44], [3.4, .4]], { ...P, seg: 28, x: 1.4, y: 1.32, angle: 50, libre: true }),
    tour([[0, .64], [.22, .575], [.75, .56]], { c: '#c2c5bd', rug: .5, seg: 28, x: 1.4, y: 1.32, libre: true, inverse: true }),
    cyl(.7, .72, .57, .57, { c: '#15171a', metal: .6, rug: .4, x: 1.4, y: 1.32, seg: 28 }), cyl(.34, .7, .02, .2, { c: '#8d9190', metal: .5, rug: .4, x: 1.4, y: 1.32, seg: 16 }),
    Array.from({ length: 22 }, (_, k) => bouge(boite(.38, 0, 0, .34, .012, .1, { c: '#7c8183', metal: .7, rug: .35 }), 1.4, 1.32, .66, .5, 0, k / 22 * TAU)),
    cyl(3.6, 3.62, .42, .42, { c: '#0b0b0c', x: 1.4, y: 1.32, seg: 24 }), cyl(3.6, 4.5, .2, .06, { ...ACIER, x: 1.4, y: 1.32 })];
  g.add(maille([
    corps(F, { ...P, seg: 30, pas: 4 }),
    corps([[-3.4, .7, .3, .3, .2], [-2.6, .72, .42, .5, .3], [-1, .74, .4, .42, .3], [1.5, .74, .3, .28, .3], [4.4, .7, .1, .1, .2]], P), // dos
    [-5.42, -3.42].map(z => { const v = z < -4 ? [.62, .455, .6] : [.66, .47, .66]; return corps([[z - .05, v[0], v[1], v[2], .1], [z + .05, v[0], v[1] + .012, v[2] + .02, .1]], P); }), // arceaux de verrière
    deux(aile(VOI, P)),
    deux([filet(VOI, [[.2, .70], [1, .70], [1.94, .66]], .055, N), filet(VOI, [[1, .70], [1, .98]], .055, N), filet(VOI, [[1.5, .68], [1.5, .98]], .055, N), filet(DER, [[.75, .64], [2.1, .66]], .05, N), filet(STA, [[.12, .66], [.96, .66]], .05, N)]), // volets, ailerons et gouvernes
    deux([filet(DER, [[2.42, .05], [2.42, .97]], .20, { c: '#d9a521' }), filet(DER, [[1.955, .04], [1.955, .98]], .12, { c: '#1b1c19' })]), // bande jaune en haut des dérives
    deux(bouge(corps([[-3.35, 0, .03, .03, .03], [-3.12, 0, .19, .19, .19], [-2.4, 0, .31, .32, .34], [-.5, 0, .33, .34, .4], [.9, 0, .3, .3, .34], [1.7, .04, .13, .13, .13], [1.88, .05, .02, .02, .02]], P), 2.62, -.66, 0)), // bossages du train
    deux(roue(2.62, -.92, .55, .42, .22)),
    deux(bouge(nacelle, .06, .16, .86, -.05, 0, 0, .93)),
    deux(aile([[.3, .55, 1.15, 4.5, .5], [1.0, 1.12, 1.5, 4.2, .4]], P)),
    deux(aile(STA, P)),
    deux(aile(DER, P)),
    cyl(-8.3, -6.6, .235, .27, { c: '#2b2e30', rug: .5, metal: .5, y: -.56, seg: 18 }), // canon GAU-8
    Array.from({ length: 7 }, (_, k) => cyl(-8.78, -8.2, .046, .046, { ...ACIER, x: Math.cos(k / 7 * TAU) * .125, y: -.56 + Math.sin(k / 7 * TAU) * .125, seg: 8 })),
    cyl(-8.62, -8.55, .185, .185, { ...ACIER, y: -.56 }),
    deux([pylone(6.2, -.2, -.5, -.5, .8, P.c), bouge(missile(), 6.2, -.62, -.1), pylone(4.7, -.4, -.72, -.7, .9, P.c), bouge(panier(.2, 1.5, 7), 4.7, -.94, -.15), pylone(3.75, -.5, -.8, -.7, .9, P.c), bouge(missile(2.5, .15, '#d6d3c4'), 3.75, -1, -.1)]),
    ellip(0, .33, -7.02, .1, .05, .22, SOMBRE), ligne(surCorps(F), [[-7.55, .95], [-6.5, 1.12], [-6.5, 2.02], [-7.55, 2.19]], .05, { c: '#d8d6c6' }), // repère de ravitaillement
  ], M));
  g.add(maille(corps([[-6.15, .5, .08, .06, .1], [-5.75, .56, .36, .36, .2], [-5.05, .61, .47, .67, .2], [-4.2, .64, .49, .76, .2], [-3.4, .66, .465, .65, .2], [-2.85, .68, .34, .42, .2], [-2.6, .7, .2, .2, .1]], { pas: 4 }), matVerre));
  const t = gueule();
  g.add(decalque(F, -7.86, -5.75, .62, -1.12, t, 1), decalque(F, -7.86, -5.75, .62, -1.12, t, -1));
  autocollants(g, [...DEUX.flatMap(s => [colle(DER, 'FW', 1.60, .47, .50, '#d3d5c8', -1, null, s), colle(DER, '10', 1.27, .47, .50, '#d3d5c8', -1, null, s)]), colle(VOI, 'cocarde', 1.62, .40, 1.25, '#1d2119', 1, AVANT, -1), colle(VOI, 'cocarde', 1.62, .40, 1.25, '#1d2119', -1, ARRIERE, 1)]);
  { const f = surCorps(F); bandes(g, [brille(f, -5.5, -4.3, .28), brille(f, 4.7, 5.7, .2)]); }
  const train = maille([tige([.28, -.8, -5.6], [.28, -1.75, -5.7], .07, ACIER), roue(.28, -1.72, -5.72, .32, .2), deux([tige([2.62, -.8, .1], [2.62, -1.6, .25], .1, ACIER), roue(2.62, -1.58, .28, .46, .26)])], M, 'train');
  g.add(train);
  return { sol: 2.04, rayon: 8.5, canon: [0, -.56, -8.8], tuyeres: [[1.4, 1.6, 4.9], [-1.4, 1.6, 4.9]], bouts: [[8.8, -.1, .6], [-8.8, -.1, .6]] };
}

/* ---------- F-22 ---------- */

function f22(g) {
  const P = { c: '#7f888f', camo: 1, rug: .44, metal: .35, angle: 24 }, B = { ...P, camo: 0, c: '#a3acb2' }, M = matPeau('f22'), N = { c: '#4d575e', rug: .8 };
  const DER = [[1.68, .4, 2.55, 6.65, .22], [2.86, 2.62, 3.55, 5.72, .13], [3.02, 2.92, 3.95, 5.5, .05]], STA = [[1.5, .1, 5.35, 8.3, .16], [2.3, .1, 6, 9.2, .15], [4.15, .08, 7.7, 8.75, .07], [4.45, .08, 8.05, 8.5, .03]];
  // demi-contours [x, y] du haut vers le bas, refermés par symétrie
  const tr = (z, pts) => [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, z]);
  const avant = [[-9.45, [[0, 0], [.005, 0], [.01, -.01], [.015, -.02], [.01, -.03], [.005, -.04], [0, -.04]]], [-8.95, [[0, .13], [.07, .125], [.14, .07], [.19, -.01], [.13, -.1], [.06, -.14], [0, -.15]]],
    [-8, [[0, .33], [.15, .31], [.33, .2], [.45, .03], [.34, -.2], [.17, -.3], [0, -.33]]], [-7, [[0, .5], [.23, .47], [.5, .32], [.66, .09], [.5, -.28], [.26, -.44], [0, -.47]]],
    [-5.8, [[0, .66], [.3, .62], [.62, .43], [.83, .15], [.66, -.36], [.36, -.56], [0, -.6]]], [-4.6, [[0, .78], [.36, .74], [.74, .52], [.97, .2], [.82, -.42], [.5, -.66], [0, -.7]]],
    [-3.2, [[0, .9], [.4, .86], [.8, .62], [1.05, .26], [.92, -.46], [.6, -.72], [0, -.76]]], [-1, [[0, 1], [.4, .95], [.8, .72], [1.05, .3], [.92, -.5], [.6, -.76], [0, -.8]]],
    [2.5, [[0, .92], [.36, .88], [.72, .7], [.95, .3], [.8, -.4], [.5, -.6], [0, -.66]]], [5.8, [[0, .6], [.2, .58], [.4, .5], [.5, .3], [.4, 0], [.2, -.2], [0, -.25]]]];
  const tronc = [[-2.5, [[0, .8], [.6, .78], [1.25, .62], [2.03, .3], [1.98, -.1], [1.77, -.68], [0, -.78]]], [-1, [[0, .86], [.6, .83], [1.3, .66], [2.12, .28], [2.03, -.14], [1.82, -.75], [0, -.83]]],
    [1.5, [[0, .84], [.65, .82], [1.4, .65], [2.15, .26], [2.05, -.2], [1.83, -.72], [0, -.8]]], [4, [[0, .72], [.7, .72], [1.45, .6], [2.1, .22], [1.95, -.2], [1.66, -.62], [0, -.7]]], [6, [[0, .54], [.7, .56], [1.35, .5], [1.9, .16], [1.72, -.18], [1.4, -.48], [0, -.54]]], [6.7, [[0, .44], [.7, .46], [1.3, .42], [1.8, .12], [1.65, -.14], [1.35, -.4], [0, -.42]]]];
  // entrée d'air : lèvre biseautée, intérieur sombre
  const L = [[1.04, .56, -4.3], [2, .36, -3.45], [1.73, -.62, -2.95], [.95, -.7, -3.75]], A = [[1.0, .7, -2.4], [2.04, .3, -2.4], [1.78, -.7, -2.4], [.75, -.78, -2.4]];
  const rentre = (q, k) => { const m = [0, 0, 0]; q.forEach(p => p.forEach((v, i) => m[i] += v / 4)); return q.map(p => p.map((v, i) => i === 2 ? v : m[i] + (v - m[i]) * k)); };
  const prise = [peau([L, A], { ...P, sansBouchon: true, libre: true, inverse: true }), peau([rentre(L, .88), L], { ...B, sansBouchon: true, libre: true, inverse: true }), peau([rentre(A, .8), rentre(L, .88)], { c: '#1a1d20', rug: .9, sansBouchon: true, libre: true, inverse: true }), peau([rentre(A, .8), rentre(A, .8).map(p => [p[0], p[1], p[2] + .03])], { c: '#060708' })];
  const R = (z, x0, x1, y0, y1) => [[x0, y1, z], [x1, y1, z], [x1, y0, z], [x0, y0, z]], T = { c: '#4c4a49', metal: .75, rug: .42, angle: 20 };
  const tuyere = [peau([R(6.4, .1, 1.32, -.42, .44), R(7.2, .13, 1.27, -.36, .38), R(8.2, .17, 1.2, -.17, .19)], { ...T, sansBouchon: true, libre: true, inverse: true }), peau([R(7, .2, 1.18, -.28, .3), R(8.2, .17, 1.2, -.17, .19)], { c: '#191614', sansBouchon: true, libre: true, rug: .8 }), boite(.69, .01, 7.02, 1, .58, .04, { c: '#0a0808' }),
    [0, 1, 2, 3].flatMap(k => [.185, -.165].map(y => peau([[[.17 + k * .2575, y, 8.19], [.4275 + k * .2575, y, 8.19], [.299 + k * .2575, y * .82, 8.46]], [[.17 + k * .2575, y * .8, 8.19], [.4275 + k * .2575, y * .8, 8.19], [.299 + k * .2575, y * .74, 8.46]]], T)))];
  const aileF = [[1.85, .27, -2.35, 5.6, .3], [2.4, .27, -1.5, 5.42, .28], [5, .25, .84, 4.62, .16], [6.4, .24, 2.1, 4.2, .09], [6.78, .24, 2.75, 3.75, .04]];
  g.add(maille([
    peau(avant.map(([z, p]) => tr(z, p)), P), peau(tronc.map(([z, p]) => tr(z, p)), P), deux(prise), deux(tuyere),
    deux(peau([[[1.9, .345, -3.5], [2.02, .35, -3.4], [1.9, .3, -3.4]], [[1.8, .36, -1.4], [2.5, .29, -1.38], [1.8, .2, -1.38]]], B)), // apex de voilure
    deux(aile(aileF, P)),
    deux(peau(aileF.map(([x, y, le, te, ep]) => [[x, y - .012, le - .015], [x, y + ep * .32, le + .17], [x, y - ep * .24, le + .17]]), B)), // bords d'attaque clairs
    deux(aile(STA, P)), deux(aile(DER, P)), deux(filet(DER, [[.04, .055], [1.9, .055]], .13, B)), deux(bords(STA, B)),
    deux([filet(aileF, [[.35, .80], [1, .80], [2, .74], [2.95, .66]], .06, N), filet(aileF, [[1.02, .80], [1.02, .985]], .06, N), filet(aileF, [[2, .74], [2, .98]], .06, N), filet(DER, [[.16, .70], [.95, .70]], .055, N)]), // gouvernes
    ligne(surCarene(avant), [[-7.7, 0], [-7.35, 1], [-7.7, 2], [-7.35, 3], [-7.7, 4], [-7.35, 5], [-7.7, 6]], .07, { ...B, c: '#aab3b8' }), miroir(ligne(surCarene(avant), [[-7.7, 0], [-7.35, 1], [-7.7, 2], [-7.35, 3], [-7.7, 4], [-7.35, 5], [-7.7, 6]], .07, { ...B, c: '#aab3b8' })), // radôme en dents de scie
    boite(0, .28, 6.75, .22, .3, 1.5, T),
  ], M));
  g.add(maille(corps([[-7.55, .36, .03, .03, .1], [-7.1, .42, .24, .26, .2], [-6.3, .5, .42, .56, .2], [-5.4, .56, .47, .68, .2], [-4.6, .6, .44, .58, .2], [-3.8, .66, .3, .38, .2], [-3.1, .74, .1, .17, .1]], { pas: 4 }), matVerreOr));
  for (const s of [1, -1]) {
    g.add(flamme(s * .69, .01, 7.9, .5, .24));
  }
  autocollants(g, [...DEUX.flatMap(s => [colle(DER, 'FW', .62, .44, .52, '#454e55', -1, null, s), colle(DER, '22', .36, .44, .52, '#454e55', -1, null, s)]), colle(aileF, 'cocarde', 1.45, .46, 1.35, '#59636a', 1, AVANT, -1), colle(aileF, 'cocarde', 1.45, .46, 1.35, '#59636a', -1, ARRIERE, 1)]);
  bandes(g, [brille(surCarene(avant), -6.3, -5.0, 2.8), brille((z, t) => surAile(DER, t, z, -1), .18, .40, .88)]);
  const train = maille([tige([0, -.55, -4.9], [0, -1.5, -5.05], .06, { c: '#dcdedd', rug: .5 }), roue(0, -1.52, -5.08, .28, .2), boite(.28, -.85, -4.6, .02, .5, 1.1, P),
    deux([tige([1.5, -.6, 1.5], [1.62, -1.35, 1.6], .09, { c: '#dcdedd', rug: .5 }), roue(1.68, -1.38, 1.6, .42, .28), boite(2.0, -.8, 1.5, .03, .5, 1.2, P)])], M, 'train');
  g.add(train);
  return { sol: 1.8, rayon: 8.5, canon: [.9, .75, -3], tuyeres: [[.69, 0, 8.4], [-.69, 0, 8.4]], bouts: [[6.75, .24, 3.6], [-6.75, .24, 3.6]] };
}

/* ---------- F-35 ---------- */

// demi-contours [x, y] du haut vers le bas, refermés par symétrie
export const contour = (z, pts) => [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, z]);
export const carene = (S, o) => peau(S.map(([z, p]) => contour(z, p)), o);
const retrecit = (q, k) => { const m = [0, 0, 0]; q.forEach(p => p.forEach((v, i) => m[i] += v / q.length)); return q.map(p => p.map((v, i) => i === 2 ? v : m[i] + (v - m[i]) * k)); };
// Prise d'air : lèvre, conduit sombre, fond noir. L : contour avant, A : contour arrière
const priseAir = (L, A, P, B) => [peau([L, A], { ...P, sansBouchon: true, libre: true, inverse: true }), peau([retrecit(L, .88), L], { ...B, sansBouchon: true, libre: true, inverse: true }), peau([retrecit(A, .8), retrecit(L, .88)], { c: '#1a1d20', rug: .9, sansBouchon: true, libre: true, inverse: true }), peau([retrecit(A, .8), retrecit(A, .8).map(p => [p[0], p[1], p[2] + .03])], { c: '#060708' })];
const bords = (S, B) => peau(S.map(([x, y, le, , ep]) => [[x, y - .012, le - .015], [x, y + ep * .32, le + .15], [x, y - ep * .24, le + .15]]), B);

function f35(g) {
  const P = { c: '#767e83', camo: 1, rug: .5, metal: .28, angle: 27 }, B = { ...P, camo: 0, c: '#a4acb0' }, M = matPeau('f35');
  const DER = [[1.32, .42, 2.45, 5.55, .2], [2.2, 2.3, 3.75, 5.4, .12], [2.34, 2.6, 4.1, 5.2, .05]], STA = [[1.25, .04, 4.15, 6.9, .16], [2.05, .03, 4.6, 7.75, .14], [3.2, .02, 5.4, 7.35, .07], [3.48, .02, 5.8, 7, .03]];
  const nez = [[-7.85, [[0, -.04], [.005, -.04], [.01, -.05], [.015, -.06], [.01, -.07], [.005, -.08], [0, -.08]]], [-7.45, [[0, .17], [.1, .16], [.19, .08], [.25, -.03], [.18, -.17], [.09, -.23], [0, -.24]]],
    [-6.6, [[0, .42], [.21, .39], [.43, .25], [.56, .04], [.43, -.31], [.22, -.47], [0, -.5]]], [-5.5, [[0, .64], [.29, .6], [.61, .4], [.8, .1], [.64, -.45], [.34, -.68], [0, -.72]]],
    [-4.2, [[0, .84], [.35, .79], [.73, .56], [.97, .17], [.82, -.58], [.48, -.85], [0, -.9]]], [-2.8, [[0, 1.04], [.42, .98], [.82, .71], [1.06, .25], [.93, -.64], [.6, -.95], [0, -1]]],
    [-.5, [[0, 1.13], [.45, 1.07], [.86, .79], [1.09, .3], [.96, -.68], [.62, -1], [0, -1.05]]], [2.5, [[0, 1.01], [.43, .96], [.82, .73], [1.02, .3], [.88, -.52], [.52, -.86], [0, -.92]]],
    [5.2, [[0, .8], [.36, .76], [.66, .57], [.8, .15], [.68, -.42], [.38, -.64], [0, -.7]]], [6.5, [[0, .68], [.32, .64], [.56, .46], [.68, .02], [.56, -.42], [.32, -.6], [0, -.65]]]];
  const tronc = [[-2.2, [[0, .9], [.6, .87], [1.2, .63], [1.78, .22], [1.73, -.3], [1.36, -.87], [0, -.99]]], [0, [[0, .96], [.6, .92], [1.26, .69], [1.86, .2], [1.76, -.36], [1.4, -.92], [0, -1.04]]],
    [2.5, [[0, .86], [.6, .82], [1.2, .61], [1.8, .16], [1.63, -.33], [1.22, -.82], [0, -.92]]], [4.6, [[0, .71], [.55, .68], [1.06, .51], [1.62, .1], [1.4, -.26], [.96, -.62], [0, -.72]]], [6, [[0, .56], [.5, .53], [.95, .41], [1.42, .06], [1.22, -.18], [.8, -.46], [0, -.54]]]];
  const L = [[1.02, .56, -3.35], [1.74, .27, -3.02], [1.5, -.64, -3.42], [.92, -.76, -3.7]], A = [[1, .74, -2.1], [1.79, .22, -2.1], [1.38, -.86, -2.1], [.72, -.95, -2.1]], T = { c: '#53504d', metal: .75, rug: .4, angle: 24 };
  const ail = [[1.55, .18, -1.5, 3.72, .3], [2, .18, -.95, 3.6, .28], [5, .15, 1.2, 2.86, .1], [5.35, .15, 1.72, 2.6, .04]];
  g.add(maille([
    carene(nez, P), carene(tronc, P), deux(priseAir(L, A, P, B)), deux(ellip(.90, -.06, -3.15, .30, .50, 1.45, P)), // bosse d'entrée d'air
    deux(aile(ail, P)), deux(bords(ail, B)), deux(peau([[[1.68, .27, -3.1], [1.76, .28, -3], [1.68, .22, -3]], [[1.6, .3, -1], [2.05, .2, -.95], [1.6, .12, -.95]]], B)),
    deux(aile(STA, P)), deux(aile(DER, P)), deux(filet(DER, [[.04, .055], [1.9, .055]], .13, B)), deux(bords(STA, B)),
    // les lisérés clairs le long des panneaux : c'est ce qui distingue le F-35 du F-22 au premier regard
    deux([filet(ail, [[.55, .76], [1, .76], [1.98, .70]], .10, B), filet(ail, [[1.5, .06], [1.5, .74]], .09, B), filet(ail, [[2.08, .10], [2.08, .90]], .10, B), filet(DER, [[.10, .72], [.93, .72]], .09, B), filet(DER, [[.93, .08], [.93, .92]], .09, B), filet(STA, [[1.0, .10], [1.0, .93]], .09, B),
      ligne(surCarene(tronc), [[-1.9, 1.15], [.2, 1.55], [3.4, 1.55], [5.7, 1.2]], .10, B), ligne(surCarene(tronc), [[.2, 1.55], [.2, 2.9]], .09, B), ligne(surCarene(tronc), [[3.4, 0], [3.0, .8], [3.4, 1.55]], .09, B), ligne(surCarene(nez), [[-6.75, 0], [-6.45, 1], [-6.75, 2], [-6.45, 3], [-6.75, 4], [-6.45, 5], [-6.75, 6]], .08, B)]),
    tour([[6.1, .7], [6.75, .685], [7.2, .575], [7.2, .54], [6.6, .5]], { ...T, seg: 30, libre: true, y: .02 }), cyl(6.6, 6.62, .5, .5, { c: '#0b0909', y: .02, seg: 24 }),
    Array.from({ length: 15 }, (_, k) => { const a = k / 15 * TAU, b = (k + 1) / 15 * TAU, m = (a + b) / 2, q = (r, t, z) => [Math.cos(t) * r, .02 + Math.sin(t) * r, z]; return peau([[q(.578, a, 7.19), q(.578, b, 7.19), q(.52, m, 7.52)], [q(.545, a, 7.19), q(.545, b, 7.19), q(.5, m, 7.52)]], T); }), // pétales en dents de scie
    ellip(-1.18, .7, -1.5, .17, .15, 1, P), peau([[[-.16, -.5, -6.55], [.16, -.5, -6.55], [.2, -.46, -6.55], [-.2, -.46, -6.55]], [[-.2, -.76, -6.05], [.2, -.76, -6.05], [.26, -.5, -6.05], [-.26, -.5, -6.05]], [[-.12, -.68, -5.55], [.12, -.68, -5.55], [.2, -.5, -5.55], [-.2, -.5, -5.55]]], { c: '#141b22', rug: .12, metal: .5, angle: 5 }), // capteur sous le nez
  ], M));
  g.add(maille(corps([[-6.2, .34, .03, .03, .1], [-5.75, .43, .28, .32, .2], [-5, .54, .44, .6, .2], [-4.3, .62, .465, .69, .2], [-3.6, .73, .42, .58, .2], [-2.95, .84, .3, .35, .2], [-2.4, .95, .1, .13, .1]], { pas: 4 }), matVerreOr));
  g.add(maille(corps([[-4.42, .605, .464, .69, .1], [-4.28, .625, .47, .7, .1]], { c: '#2a2d2f', rug: .6 }), M));
  autocollants(g, [...DEUX.flatMap(s => [colle(DER, 'FW', .59, .42, .50, '#40484d', -1, null, s), colle(DER, '35', .32, .42, .50, '#40484d', -1, null, s)]), colle(ail, 'cocarde', 1.24, .44, 1.15, '#565e63', 1, AVANT, -1), colle(ail, 'cocarde', 1.24, .44, 1.15, '#565e63', -1, ARRIERE, 1)]);
  bandes(g, [brille(surCarene(nez), -5.5, -4.3, 2.8), brille((z, t) => surAile(DER, t, z, -1), .18, .40, .84)]);
  g.add(flamme(0, .02, 7.15, .44, .44));
  const J = { c: '#d9dbd9', rug: .5 };
  g.add(maille([tige([0, -.8, -4.7], [0, -1.6, -4.85], .06, J), roue(0, -1.64, -4.88, .27, .2), boite(.27, -1, -4.5, .02, .5, 1, P), deux([tige([1.25, -.75, 1.25], [1.5, -1.45, 1.35], .09, J), roue(1.56, -1.49, 1.35, .42, .28), boite(1.86, -.95, 1.3, .03, .5, 1.1, P)])], M, 'train'));
  return { sol: 1.91, rayon: 8, canon: [-1.18, .7, -2.6], tuyeres: [[0, 0, 7.6]], bouts: [[5.32, .15, 2.4], [-5.32, .15, 2.4]] };
}

/* ---------- SR-71 ---------- */

function sr71(g) {
  const P = { c: '#1f2125', camo: 1, rug: .5, metal: .3, angle: 30 }, M = matPeau('sr71'), T = { c: '#4b4743', metal: .8, rug: .42 }, R = { c: '#b3261c', rug: .6 }, B = { ...P, camo: 0, c: '#43464c' };
  const DER = [[5.42, .9, 9.2, 13.4, .2], [5.02, 2.5, 10.7, 13.5, .14], [4.78, 3.45, 11.7, 13.35, .06]];
  const S = [[-16.3, .02, .03, .02], [-15.2, .15, .32, .13], [-13.4, .4, .78, .32], [-11.6, .62, 1.12, .46], [-9.4, .8, 1.42, .58], [-5.5, .87, 1.74, .66], [0, .88, 2.02, .7], [5, .84, 2.05, .68], [9, .75, 1.6, .58], [12.5, .52, .9, .42], [15, .25, .32, .2], [16.4, .03, .04, .03]];
  // fuselage à arêtes latérales : [z, haut, demi-largeur de l'arête, bas]
  const fus = S.map(([z, t, w, b]) => { const c = Math.min(w * .92, t * .95 + .04); return [z, [[0, t], [c * .42, t * .92], [c * .84, t * .52], [w, .05 * Math.min(1, w)], [c * .84, -b * .5], [c * .44, -b * .88], [0, -b]]]; });
  const nacelle = [tour([[3, .8], [3.12, .87], [3.8, .95], [6.4, 1], [11, 1.01], [13.3, .92], [14.6, .74], [14.6, .7], [13.2, .66]], { ...P, seg: 30, x: 5.35, y: .06, libre: true, angle: 50 }), tour([[3, .8], [3.5, .74], [4.4, .72]], { c: '#101113', seg: 30, x: 5.35, y: .06, libre: true, inverse: true }),
    tour([[1.25, .01], [2.2, .2], [3.2, .47], [3.9, .56], [4.4, .5]], { c: '#5a5d62', rug: .4, metal: .5, seg: 24, x: 5.35, y: .06, libre: true, angle: 60 }), cyl(4.38, 4.4, .74, .74, { c: '#050506', x: 5.35, y: .06, seg: 24 }), cyl(13.2, 13.22, .67, .67, { c: '#0a0808', x: 5.35, y: .06, seg: 24 }),
    Array.from({ length: 18 }, (_, k) => bouge(boite(.72, 0, 13.95, .05, .1, 1.25, T), 5.35, .06, 0, 0, 0, k / 18 * TAU))];
  const ail = [[1.1, .02, -1.4, 12.7, .34], [1.9, .02, .3, 12.7, .34], [4.4, .02, 4.6, 12.5, .3], [6.2, .02, 7, 12.25, .22], [7.7, .02, 9.35, 11.8, .1], [8.3, .02, 10.5, 11.45, .05], [8.47, .02, 10.9, 11.25, .02]];
  g.add(maille([
    carene(fus, P), deux(aile(ail, P)), deux(nacelle), cyl(-17.6, -16.1, .02, .05, { c: '#8d8f90', metal: .5, y: 0 }),
    deux(aile(DER, P)), deux(filet(DER, [[.04, .05], [1.9, .05]], .15, B)), deux(bords(ail, B)), // dérives inclinées vers l'intérieur, bords d'attaque usés
    deux([ligne(surCarene(fus), [[-15.6, 3], [-9.4, 3], [-1.6, 3]], .17, B), filet(DER, [[.10, .70], [1.6, .70]], .05, { c: '#0d0e10' }), filet(ail, [[.6, .955], [2, .955]], .05, { c: '#0d0e10', faces: [1] })]), // arêtes du fuselage
    deux([filet(ail, [[1.12, .20], [1.92, .20], [1.92, .90], [1.12, .90], [1.12, .20]], .075, { ...R, faces: [1], haut: .02 }), filet(ail, [[3.15, .24], [4.0, .30]], .07, { ...R, faces: [1], haut: .02 })]), // lignes rouges « ne pas marcher »
  ], M));
  g.add(maille(corps([[-13.3, .36, .02, .02, .1], [-12.75, .44, .25, .26, .1], [-11.9, .52, .33, .42, .1], [-10.9, .58, .34, .44, .1], [-9.9, .66, .28, .34, .1], [-8.9, .78, .08, .1, .1]], { pas: 4 }), matVerreBleu));
  g.add(maille([corps([[-12.05, .5, .335, .425, .1], [-11.8, .53, .345, .44, .1]], B), corps([[-10.95, .575, .35, .455, .1], [-10.35, .63, .33, .42, .1]], B), corps([[-9.75, .67, .275, .335, .1], [-9.5, .7, .24, .29, .1]], B), tige([0, .71, -12.72], [0, 1.0, -11.5], .04, B)], M));
  for (const s of DEUX) g.add(flamme(s * 5.35, .06, 14.3, .6, .6));
  autocollants(g, [...DEUX.flatMap(s => [colle(DER, 'FW', .86, .46, .58, '#e6e3d8', -1, null, s), colle(DER, '71', .46, .46, .66, '#e6e3d8', -1, null, s), ['nom', [s * 1.24, .245, -5.4], [s * .375, .927, 0], null, .52, '#e6e3d8']]), colle(ail, 'cocarde', 1.55, .52, 1.5, '#e6e3d8', 1, AVANT, -1), colle(ail, 'cocarde', 1.55, .52, 1.5, '#e6e3d8', -1, ARRIERE, 1)]);
  const J = { c: '#c9ccca', rug: .5 };
  g.add(maille([tige([0, -.4, -7.4], [0, -1.95, -7.6], .08, J), deux(roue(.17, -1.98, -7.62, .34, .18)), boite(.3, -.85, -7, .03, .6, 1.5, P), deux([tige([2.3, -.2, 5.4], [2.62, -1.85, 5.5], .11, J), roue(2.32, -1.92, 5.5, .4, .2), roue(2.62, -1.92, 5.5, .4, .2), roue(2.92, -1.92, 5.5, .4, .2), boite(3.25, -.75, 5.4, .04, .9, 1.5, P)])], M, 'train'));
  return { sol: 2.32, rayon: 16, long: 1.72, canon: [0, -.6, -4], tuyeres: [[5.35, 0, 14.8], [-5.35, 0, 14.8]], bouts: [[8.4, .02, 11.2], [-8.4, .02, 11.2]] };
}

/* ---------- Rotors ---------- */

function rotor(L, corde, n, nom, o = {}) {
  const g = new THREE.Group(); g.name = nom;
  const p = [aile([[.35, 0, -.07, .09, .07], [1.0, 0, -corde * .5, corde * .5, .08], [L - .55, -.04, -corde * .5, corde * .5, .06], [L, -.05, corde * .05, corde * .62, .02]], { c: '#1d1f20', rug: .7 }), aile([[L - 1.05, -.036, -corde * .525, corde * .525, .125], [L - .58, -.041, -corde * .525, corde * .525, .115]], { c: '#d9a521', rug: .7 })];
  const pales = maille(Array.from({ length: n }, (_, k) => bouge(p, 0, 0, 0, 0, k / n * TAU + (o.phase ?? 0))), matPeau('ah64'), 'pales');
  g.add(pales, maille([bouge(cyl(-.12, .16, .3, .22, SOMBRE), 0, 0, 0, Math.PI / 2), Array.from({ length: n }, (_, k) => bouge(boite(.35, 0, 0, .7, .12, .16, ACIER), 0, 0, 0, 0, k / n * TAU + (o.phase ?? 0)))], matPeau('ah64')), disque(L, n));
  return g;
}

/* ---------- AH-64 ---------- */

const cadre = (R, r, o) => R.map((p, i) => tige(p, R[(i + 1) % R.length], r, { ...o, seg: 5 })); // montants de verrière
function serre(S, montants, o) { // verrière à facettes : [z, y bas, demi-largeur bas, y haut, demi-largeur haut]
  const R = S.map(([z, y0, w0, y1, w1, dz = 0]) => [[-w0, y0, z], [-w1, y1, z + dz], [w1, y1, z + dz], [w0, y0, z]]);
  const rails = [];
  for (let i = 0; i < R.length - 1; i++) for (const k of [1, 2]) rails.push(tige(R[i][k], R[i + 1][k], .028, { ...o, seg: 5 }));
  return [peau(R, { angle: 5 }), [montants.map(i => cadre(R[i], .03, o)), rails]];
}

function ah64(g) {
  const P = { c: '#50513c', camo: 1, rug: .78, angle: 44 }, M = matPeau('ah64');
  const F = [[-4.62, -.36, .16, .18, .2, 3, 3], [-4.25, -.33, .36, .34, .4, 3.4, 3.4], [-3.4, -.26, .47, .36, .56, 4, 4], [-2.2, -.2, .51, .42, .66, 4, 4], [-1, -.15, .55, .62, .73, 4, 4], [-.2, -.12, .58, .92, .75, 3.6, 4], [1, -.08, .58, .95, .75, 3.6, 4],
    [2, 0, .54, .78, .7, 3.4, 4], [2.9, .1, .42, .52, .54, 3.2, 3.4], [4.6, .24, .29, .33, .36, 3, 3], [6.6, .38, .21, .25, .27, 3, 3], [8.4, .52, .15, .18, .2, 3, 3], [8.85, .55, .06, .08, .08]];
  const [vitre, montants] = serre([[-4.12, .02, .3, .06, .26], [-3.4, .08, .455, .62, .33, .22], [-2.42, .12, .49, .7, .35], [-2.1, .16, .5, 1.2, .35, .36], [-.8, .24, .53, 1.22, .35], [-.2, .5, .5, .95, .33]], [1, 2, 3, 4], P);
  g.add(maille([
    corps(F, { ...P, seg: 32, pas: 3 }), montants,
    deux(bouge(corps([[-3.65, 0, .06, .06, .06], [-3.35, 0, .2, .22, .24, 4, 4], [-2.6, 0, .29, .28, .33, 4, 4], [.2, .02, .3, .29, .33, 4, 4], [1.1, .05, .18, .2, .2, 4, 4], [1.45, .06, .03, .04, .04]], P), .68, -.52, 0)), // soutes latérales
    deux(bouge(corps([[-1.15, 0, .28, .28, .28, 2.4, 2.4], [-.8, 0, .39, .4, .4, 2.6, 2.6], [.6, 0, .42, .43, .43, 2.8, 2.8], [1.7, .02, .38, .38, .4, 3, 3], [2.1, .04, .3, .3, .32, 3, 3]], P), .98, .56, 0)), // moteurs
    deux([cyl(-1.17, -1.14, .22, .22, { c: '#0a0b0c', x: .98, y: .56, seg: 18 }), [-.2, .08, .34].map(y => bouge(boite(0, 0, 0, .34, .2, .7, { c: '#2a2a28', rug: .9 }), 1.2, .55 + y, 2.05, 0, .5)), [-.2, .08, .34].map(y => bouge(boite(0, 0, .345, .28, .15, .04, { c: '#060606' }), 1.2, .55 + y, 2.05, 0, .5))]),
    corps([[-1.3, .82, .1, .1, .1], [-.9, .84, .42, .34, .2, 3, 3], [.6, .86, .46, .42, .2, 3, 3], [1.8, .8, .3, .24, .2, 3, 3], [2.4, .74, .05, .05, .05]], P), // carénage de mât
    bouge(cyl(-.11, .85, .15, .17, SOMBRE), 0, 1.75, .1, Math.PI / 2),
    bouge(cyl(-.45, 0, .12, .12, SOMBRE), 0, 1.9, .1, Math.PI / 2), ellip(0, 2.42, .1, .62, .26, .62, { ...P, camo: 0, c: '#4b4c39' }), // radar de mât
    deux([aile([[.5, -.1, .12, 1.36, .24], [2.62, -.04, .32, 1.22, .15]], P), pylone(1.6, -.12, -.38, .3, 1.2, P.c), pylone(2.36, -.1, -.34, .3, 1.2, P.c), bouge(panier(.215, 1.66, 19), 2.36, -.58, .62),
      [[-.13, -.13], [.13, -.13], [-.13, .13], [.13, .13]].map(([x, y]) => bouge(missile(1.7, .085, '#3f4132'), 1.6 + x, -.6 + y, .6)), bouge(missile(1.5, .045), 2.74, -.02, .6)]),
    aile([[0, .5, 7.25, 8.75, .22], [0, 2.7, 8.72, 9.4, .13]], P), aile([[0, .5, 7.7, 8.75, .16], [0, -.05, 8.3, 8.8, .1]], P),
    deux(aile([[0, .2, 8.1, 9.05, .12], [1.72, .2, 8.2, 8.98, .07]], P)),
    deux([tige([.45, -.75, -1.5], [1.08, -1.5, -1.95], .075, P), tige([.5, -.75, -.7], [1.08, -1.45, -1.9], .05, P), roue(1.12, -1.5, -1.95, .34, .24)]), tige([0, .35, 7.6], [0, -1.12, 8.25], .055, P), roue(0, -1.2, 8.3, .22, .14),
    bouge(cyl(-.42, .42, .24, .24, { ...P, camo: 0, c: '#45463a', seg: 18 }), 0, -.42, -4.72, 0, Math.PI / 2), deux(bouge(cyl(-.02, .02, .14, .14, { c: '#c4761a', rug: .16, metal: .7, seg: 16 }), .24, -.42, -4.955)), ellip(0, -.02, -4.62, .17, .17, .17, SOMBRE),
    ceinture(F, 6.75, .30, { c: '#d9a521' }), ceinture(F, 7.02, .10, { c: '#17181a' }), ceinture(F, 6.48, .10, { c: '#17181a' }), // bande de danger près du rotor de queue
    aile([[0, 1.16, -1.95, -1.45, .05], [0, 1.62, -1.72, -1.5, .03]], SOMBRE), // coupe-câbles
  ], M));
  g.add(maille(vitre, matVerre));
  { const f = surCorps(F); autocollants(g, DEUX.flatMap(s => [poser(f, 'FW', 4.55, .08, .36, '#c9ccbf', s), poser(f, '64', 5.35, .08, .36, '#c9ccbf', s)])); bandes(g, [brille(f, 2.7, 3.7, .30)]); }
  const r = rotor(7.3, .53, 4, 'rotor', { phase: .5 }); r.position.set(0, 1.86, .1); g.add(r);
  const q = new THREE.Group(); q.name = 'rotorQueue'; q.position.set(-.34, 2.2, 9.02);
  q.add(maille([.48, -.48].flatMap(a => [0, Math.PI].map(b => bouge(aile([[.12, 0, -.05, .05, .05], [.4, 0, -.13, .13, .04], [1.4, 0, -.13, .13, .02]], { c: '#1d1f20' }), 0, 0, 0, 0, a + b))).map(m => bouge(m, 0, 0, 0, 0, 0, Math.PI / 2)), M, 'pales'), maille(bouge(cyl(-.1, .34, .1, .1, SOMBRE), 0, 0, 0, 0, Math.PI / 2), M));
  const dq = disque(1.42, 4); dq.rotation.z = Math.PI / 2; q.add(dq); g.add(q);
  // tourelle sous le nez : lacet sur le groupe, site sur le canon
  const t = new THREE.Group(); t.name = 'tourelle'; t.position.set(0, -.95, -2.55);
  const c = new THREE.Group(); c.name = 'canon'; c.position.y = -.28;
  c.add(maille([boite(0, 0, .1, .26, .24, .9, SOMBRE), cyl(-1.55, -.3, .045, .05, ACIER), cyl(-1.72, -1.5, .07, .07, ACIER)], M));
  t.add(maille([bouge(cyl(-.2, .1, .3, .26, { ...P, camo: 0, c: '#45463a' }), 0, 0, 0, Math.PI / 2), deux(boite(.19, -.2, .05, .06, .36, .36, SOMBRE))], M), c); g.add(t);
  return { sol: 1.84, cabre: .041, rayon: 7.5, canon: [0, -1.23, -4.3], tuyeres: [[1.3, .6, 2.5], [-1.3, .6, 2.5]], bouts: [] };
}

/* ---------- Ka-52 ---------- */

function ka52(g) {
  const P = { c: '#41484e', camo: 1, rug: .7, angle: 46 }, M = matPeau('ka52');
  const F = [[-5.35, -.42, .06, .06, .06], [-5.15, -.41, .33, .3, .32, 2.2, 2.2], [-4.6, -.33, .62, .54, .56, 2.4, 2.4], [-3.7, -.2, .87, .62, .78, 2.8, 2.7], [-2.5, -.1, .96, .72, .9, 3, 3], [-1.2, -.05, .94, .95, .93, 3, 3], [.6, 0, .87, 1.02, .9, 3, 3], [2.2, .08, .71, .88, .78, 2.8, 2.8],
    [3.8, .2, .47, .55, .56, 2.5, 2.5], [5.6, .36, .31, .36, .36, 2.3, 2.3], [7.4, .5, .19, .24, .24], [8.15, .54, .05, .07, .07]];
  const [vitre, montants] = serre([[-4.35, .12, .5, .16, .42], [-3.55, .28, .8, .98, .52, .28], [-2.5, .36, .9, 1.2, .6], [-1.55, .42, .88, 1.16, .58], [-.95, .7, .7, .98, .5]], [1, 2, 3], P);
  g.add(maille([
    corps(F, { ...P, seg: 32, pas: 3 }), montants, tige([0, .16, -4.35], [0, .98, -3.27], .03, P), tige([0, .98, -3.27], [0, 1.2, -2.5], .03, P),
    deux([bouge(corps([[-1.35, 0, .3, .3, .3], [-1, 0, .42, .44, .44, 2.4, 2.4], [.8, 0, .45, .46, .46, 2.6, 2.6], [1.8, 0, .38, .38, .38, 2.6, 2.6], [2.3, 0, .28, .28, .28]], P), 1.08, .72, 0), ellip(1.08, .72, -1.38, .36, .36, .32, { c: '#8d8f8a', rug: .6 }), bouge(cyl(-.1, .75, .26, .3, { c: '#2b2a28', rug: .7, metal: .4 }), 1.25, .74, 1.95, 0, .62), bouge(cyl(.74, .76, .24, .24, { c: '#050505' }), 1.25, .74, 1.95, 0, .62)]),
    corps([[-1.5, .95, .1, .1, .1], [-.8, 1, .5, .42, .2, 3, 3], [.8, 1, .52, .5, .2, 3, 3], [2.2, .9, .34, .3, .2, 3, 3], [3.6, .7, .06, .06, .06]], P),
    bouge(tour([[-3.55, .09], [-2.4, .13], [-2.3, .24], [-1.6, .2], [-1.1, .3], [-.5, .42], [-.5, 0]], { ...SOMBRE, seg: 16 }), 0, .2, .1, Math.PI / 2),
    deux([aile([[.8, .08, -.12, 1.42, .26], [3.5, -.1, .18, 1.2, .17]], P), bouge(corps([[-1, 0, .02, .02, .02], [-.7, 0, .15, .15, .15], [.8, 0, .16, .16, .16], [1.1, 0, .03, .03, .03]], P), 3.6, -.1, .6),
      pylone(2.0, 0, -.32, .1, 1.2, P.c), bouge(panier(.27, 1.7, 20), 2.0, -.6, .55), pylone(2.85, -.05, -.32, .1, 1.2, P.c), [[-.17, 0], [0, 0], [.17, 0], [-.17, -.18], [0, -.18], [.17, -.18]].map(([x, y]) => bouge(cyl(-1.3, 1.3, .078, .078, { c: '#5b605a', rug: .6 }), 2.85 + x, -.44 + y, .5)), bouge(missile(1.6, .05), 3.3, -.36, .5)]),
    aile([[0, .5, 5.7, 8.3, .22], [0, 2.4, 7.1, 8.5, .12]], P), aile([[0, .4, 6.2, 8.0, .18], [0, -.62, 7.1, 8.1, .1]], P),
    deux([aile([[.2, .55, 5.0, 6.15, .13], [1.62, .55, 5.15, 6.05, .09]], P), aile([[1.62, -.05, 5.35, 6.15, .06], [1.62, .55, 5.0, 6.15, .1], [1.7, 1.3, 5.45, 6.2, .06]], P)]),
    ellip(0, -.92, -4.2, .27, .27, .27, { c: '#1d2023', rug: .4 }), ellip(0, -.9, -4.4, .13, .13, .1, { c: '#0a2730', rug: .1, metal: .5 }),
    deux([tige([.7, -.8, 1.6], [1.15, -1.55, 1.75], .08, ACIER), roue(1.2, -1.55, 1.78, .36, .24)]), tige([0, -.9, -3.2], [0, -1.55, -3.3], .07, ACIER), deux(roue(.14, -1.62, -3.32, .26, .12)),
    ceinture(F, -4.72, .06, { c: '#23282d' }), deux(ligne(surCorps(F), [[-2.55, .35], [-2.55, -.62], [-1.35, -.62], [-1.35, .35]], .045, { c: '#23282d' })), // radôme et portes
  ], M));
  g.add(maille(vitre, matVerre));
  { const f = surCorps(F), DER = [[0, .5, 5.7, 8.3, .22], [0, 2.4, 7.1, 8.5, .12]]; autocollants(g, DEUX.flatMap(s => [poser(f, '52', 2.75, -.05, .74, '#eab42c', s), [...colle(DER, 'FW', .62, .55, .5, '#c9ccbf', -s, null, 1).slice(0, 2), [s, 0, .0], [0, 0, -s], .5, '#c9ccbf']])); }
  const bas = rotor(7.2, .53, 3, 'rotor'), haut = rotor(7.2, .53, 3, 'rotor2', { phase: .55 });
  bas.position.set(0, 2.1, .1); haut.position.set(0, 3.45, .1); g.add(bas, haut);
  const t = new THREE.Group(); t.name = 'tourelle'; t.position.set(1.08, -.62, -.7);
  const c = new THREE.Group(); c.name = 'canon'; c.add(maille([boite(0, 0, .3, .24, .3, 1.5, SOMBRE), cyl(-2.5, -.4, .045, .055, ACIER), cyl(-2.8, -2.45, .075, .075, ACIER)], M));
  t.add(c); g.add(t);
  return { sol: 1.9, rayon: 7.5, canon: [1.08, -.62, -3.6], tuyeres: [[1.6, .74, 2.6], [-1.6, .74, 2.6]], bouts: [] };
}

/* ---------- Usine ---------- */

const FAB = { a10, f22, f35, sr71, ah64, ka52 }, prototypes = {}, APRES = {};
// Ajoute un engin d'une autre famille : fiche, teintes, constructeur, et mise en place des pièces mobiles après copie
export function ajouter(type, { fiche, teintes, fab, apres }) { if (fiche) FICHES[type] = fiche; TEINTES[type] = teintes; FAB[type] = fab; APRES[type] = apres; }
// Feux de position : rouge à gauche, vert à droite, blanc à l'arrière. Assez vifs pour déborder dans le halo.
const LAMPES = [[7, .5, .3], [.4, 6, 1.6], [6, 5.6, 5]].map(c => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false })), BOULE = new THREE.SphereGeometry(.075, 8, 6);
const PLACES = { a10: [8.88, -.2, .3, 0, .45, 8.2], f22: [6.8, .25, 3.2, 0, .1, 8], f35: [5.37, .16, 2.1, 0, .6, 6.4], sr71: [8.46, .06, 11, 0, 0, 16.5], ah64: [2.72, .06, .4, 0, 2.75, 9.35], ka52: [3.62, .08, -.2, 0, 2.45, 8.5] };
function feux(g, type) { const [x, y, z, a, b, c] = PLACES[type]; [[-x, y, z], [x, y, z], [a, b, c]].forEach((p, i) => { const m = new THREE.Mesh(BOULE, LAMPES[i]); m.position.set(...p); g.add(m); }); }
export function construire(type) {
  if (!prototypes[type]) { const g = new THREE.Group(); g.userData = { type, ...FAB[type](g) }; if (PLACES[type]) feux(g, type); prototypes[type] = g; }
  const g = prototypes[type].clone(true);
  g.traverse(o => { if (o.material?.isShaderMaterial) o.material = o.material.clone(); });
  const un = n => g.getObjectByName(n), tous = n => { const r = []; g.traverse(o => o.name === n && r.push(o)); return r; };
  g.userData.parts = { rotor: un('rotor'), rotor2: un('rotor2'), queue: un('rotorQueue'), tourelle: un('tourelle'), canon: un('canon'), train: un('train'), flammes: tous('flamme'), disques: tous('disque'), pales: tous('pales'), radar: un('radar'), tube: un('tube') };
  APRES[type]?.(g); return g;
}
// Fait tourner les rotors et règle les flammes. regime : 0 à l'arrêt, 1 en vol. pousse : 0 à 1.
export function anime(g, t, regime = 1, pousse = 0) {
  const p = g.userData.parts, a = t * (regime < .5 ? .6 : 23);
  if (p.rotor) p.rotor.rotation.y = a; if (p.rotor2) p.rotor2.rotation.y = -a; if (p.queue) p.queue.rotation.x = a * 2.3;
  for (const d of p.disques) d.visible = regime > .5;
  for (const b of p.pales) b.visible = regime <= .5;
  for (const f of p.flammes) { f.visible = pousse > .02; f.scale.z = (1.2 + 3.6 * pousse) * f.userData.k * (.94 + .06 * Math.sin(t * 71)); f.material.uniforms.uT.value = t; f.material.uniforms.uP.value = pousse; }
}
