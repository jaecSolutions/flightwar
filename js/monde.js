// Le monde : ciel, lumière, relief, eau, nuages, forêts et base aérienne. Les bâtiments de guerre sont dans ville.js.
import * as THREE from './three.js';
import { TAU, BRUIT, ROCHE, CIMES, hasard, toile, texture, maille, geometrie, boite, cyl, tige, bouge, deux, peau, tour, ellip } from './formes.js';
import { COTE, DEMI, N, PAS, CARTES, creerRelief, cuire, versMonde, horsPlateau, horsPistes, urbain, rive } from './relief.js';
import { creerVille, GLSL_VILLE } from './ville.js';

/* ---------- Atmosphère partagée par tous les shaders ---------- */

// Douze couleurs et réglages lus par référence dans chaque matériau : changer de carte change la lumière partout.
// Les deux derniers décrivent l'éclair du moment : position, puis couleur multipliée par la force.
export const AIR = new Float32Array(42);
for (const n of ['basic', 'lambert', 'standard', 'physical']) THREE.ShaderLib[n].uniforms.uAir = { value: AIR };
const AMBIANCES = {
  //        horizon côté soleil, horizon opposé, ciel moyen, zénith, lueur, disque, teinte de brume, [densité, décroissance, étalement], nuage à l'ombre, nuage au soleil, demi-horizon
  fjord: { air: [[1.26, .93, .64], [.60, .72, .86], [.30, .50, .82], [.085, .20, .47], [.30, .198, .108], [.96, .736, .496], [.84, .88, .93], [5.6e-5, .00062, 3.2], [.62, .67, .80], [1.55, 1.30, 1.04], [.16, .06, .04]],
    soleil: ['#ffd9a8', 4.1], voute: ['#a9c4ee', '#5b4a33', 1.15], env: .8, expo: 1, eau: [[.10, .26, .235], [.008, .055, .078]] },
  ville: { air: [[2.0, .68, .17], [.47, .30, .25], [.335, .265, .315], [.070, .098, .205], [.85, .27, .055], [2.2, .95, .30], [.80, .74, .74], [9.6e-5, .0009, 1.9], [.165, .13, .165], [1.32, .56, .25], [.46, .15, .06]],
    soleil: ['#ffab6e', 4.5], voute: ['#8d93b6', '#54403a', 1.08], env: 1.0, expo: 1.16, eau: [[.055, .055, .045], [.012, .016, .020]] },
};
export function ambiance(nom) { AIR.set(CARTES[nom].soleil.map((v, i, a) => v / Math.hypot(...a)), 0); AMBIANCES[nom].air.forEach((c, i) => AIR.set(c, 3 + i * 3)); return AMBIANCES[nom]; }

// La plus forte explosion du moment éclaire le sol, les murs, les appareils et la fumée.
export const eclair = {
  f: 0, chute: 4,
  allume(p, f, c = [1, .46, .15], chute = 4) { if (f < this.f) return; this.f = f; this.c = c; this.chute = chute; AIR[36] = p.x; AIR[37] = p.y; AIR[38] = p.z; },
  maj(dt) { this.f = this.f > 5 ? this.f * Math.exp(-this.chute * dt) : 0; for (let i = 0; i < 3; i++) AIR[39 + i] = this.f ? this.c[i] * this.f : 0; },
};

// Trous creusés par les écrasements : le terrain ne s'y dessine pas, une cuvette le remplace. [x, z, rayon au carré]
export const TROUS = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };
export const GLSL_TROUS = 'uniform vec4 uTrous[8]; bool troue(vec2 p) { for (int i = 0; i < 8; i++) { vec2 d = p - uTrous[i].xy; if (dot(d, d) < uTrous[i].z) return true; } return false; }\n';

// Pavés vus de près : joints creux, teinte et bombé propres à chaque pierre. Rend [pente x, pente z, éclat].
export const GLSL_PAVES = `
vec3 paves(vec2 p, float d) {
  float pr = smoothstep(120., 16., d); if (pr <= 0.) return vec3(0., 0., 1.);
  vec2 q = p / vec2(.52, .34); q.x += .5 * mod(floor(q.y), 2.); vec2 c = floor(q), f = fract(q) - .5; float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), k = fract(h * 57.31);
  vec2 b = smoothstep(vec2(.30), vec2(.5), abs(f)) * sign(f); float j = max(abs(b.x), abs(b.y));
  return vec3((b * .85 + (vec2(h, k) - .5) * .42) * pr, mix(1., (1. - .66 * j * j) * (.70 + .62 * k), pr));
}`;
export const GLSL_AIR = `
uniform vec3 uAir[14];
#define SOL uAir[0]
vec3 horizon(vec3 d) {
  float s = max(dot(normalize(vec3(d.x, .001, d.z)), normalize(vec3(SOL.x, 0., SOL.z))), 0.);
  return mix(uAir[2], uAir[1], pow(s, uAir[8].z)) + uAir[11] * (1. - abs(2. * s - 1.));
}
vec3 ciel(vec3 d) {
  float h = max(d.y, 0.), s = max(dot(d, SOL), 0.);
  vec3 c = mix(horizon(d), uAir[3], 1. - exp(-h * 5.2));
  c = mix(c, uAir[4], 1. - exp(-h * 1.55));
  return c + uAir[5] * pow(s, 9.) + uAir[6] * pow(s, 110.);
}
vec3 brumer(vec3 c, vec3 rel) {
  float D = length(rel), b = uAir[8].y, y = b * rel.y, k = abs(y) > .001 ? (1. - exp(-y)) / y : 1.;
  float f = 1. - exp(-uAir[8].x * exp(-b * max(cameraPosition.y, 0.)) * k * D);
  return mix(c, horizon(rel / D) * uAir[7], f);
}`;
// La brume maison remplace celle de Three.js dans tous les matériaux
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vRel;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvRel = mvPosition.xyz * mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vRel;\n${GLSL_AIR}\n#endif`;
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = brumer(gl_FragColor.rgb, vRel);\n#endif';
THREE.ShaderChunk.lights_fragment_end += `
#ifdef USE_FOG
if (uAir[13].r > 0.) { vec3 dE = (viewMatrix * vec4(uAir[12], 1.)).xyz - geometryPosition; float e2 = dot(dE, dE);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAir[13] * (.22 + .78 * max(dot(geometryNormal, dE) / sqrt(e2 + .01), 0.)) / (e2 + 60.); }
#endif`;

export const TEMPS = { value: 0 }, uAIR = { value: AIR }, VAGUES = { value: null };

function creerCiel() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { uB: { value: BRUIT.tex }, uT: TEMPS, uAir: uAIR },
    vertexShader: 'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 v; uniform sampler2D uB; uniform float uT; ${GLSL_AIR}
      void main(){ vec3 d = normalize(v), c = ciel(d); float s = max(dot(d, SOL), 0.);
        if (d.y > .015) { vec2 p = d.xz / (d.y + .16); // cirrus
          float a = texture2D(uB, p * vec2(.09, .16) + uT * .0004).r * .6; a += texture2D(uB, p * vec2(.31, .52) + a).g * .4;
          a = smoothstep(.5, .85, a) * smoothstep(.015, .2, d.y) * .62; c = mix(c, mix(uAir[9], uAir[10], .5 + .5 * pow(s, 2.)) * .82, a); }
        float r = mix(.99925, .99982, smoothstep(.15, .35, SOL.y)); c += uAir[6] * mix(3.2, 15., smoothstep(.15, .35, SOL.y)) * smoothstep(r, r + .0001, s);
        gl_FragColor = vec4(c, 1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

/* ---------- Terrain ---------- */

export const PALETTES = { fjord: { // tons d'automne partagés par le sol, les arbres et la carte
  epinette: [.030, .066, .048], sapin: [.052, .100, .058], erable: [.36, .066, .030], orange: [.46, .155, .036], bouleau: [.50, .315, .070], tilleul: [.17, .185, .055],
  herbe: [.175, .175, .066], foin: [.31, .25, .105], roc: [.135, .128, .125], granit: [.30, .28, .265], neige: [.80, .85, .92], greve: [.25, .228, .19], lande: [.15, .105, .06],
}, ville: { // terre brûlée, herbe sèche, feuillage mort
  epinette: [.030, .034, .024], sapin: [.046, .046, .030], erable: [.105, .062, .034], orange: [.125, .080, .042], bouleau: [.135, .098, .052], tilleul: [.085, .072, .036],
  herbe: [.105, .092, .046], foin: [.185, .140, .070], roc: [.115, .098, .084], granit: [.235, .200, .165], neige: [.30, .26, .22], greve: [.15, .122, .092], lande: [.115, .082, .050],
} };
const teintes = P => k => `vec3(${P[k].map(v => v.toFixed(3)).join(', ')})`;
// Cratères d'obus en tuile répétable : pente en rouge et vert, brûlure en bleu, rebord en alpha
const CRATERES = (() => {
  const T = 512, D = new Uint8Array(T * T * 4), r = hasard(41), L = Array.from({ length: 46 }, () => [r() * T, r() * T, 5 + r() ** 2 * 26]);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let nx = 0, ny = 0, br = 0, bo = 0;
    for (const [a, b, q] of L) { let dx = x - a, dy = y - b; dx -= Math.round(dx / T) * T; dy -= Math.round(dy / T) * T; const d = Math.hypot(dx, dy) / q; if (d > 2.4) continue; const f = d < 1 ? d * .95 : d < 1.35 ? -(1.35 - d) * 2 : 0; nx += f * dx / (d * q + .01); ny += f * dy / (d * q + .01); br = Math.max(br, Math.max(0, 1 - d / 2.4) ** 1.2 * (.75 + .25 * Math.sin(Math.atan2(dy, dx) * 9 + a))); if (d > .85 && d < 1.45) bo = Math.max(bo, 1 - Math.abs(d - 1.12) / .33); }
    const o = (y * T + x) * 4; D[o] = 127.5 + Math.max(-1, Math.min(1, nx)) * 127; D[o + 1] = 127.5 + Math.max(-1, Math.min(1, ny)) * 127; D[o + 2] = br * 255; D[o + 3] = bo * 255;
  }
  const t = new THREE.DataTexture(D, T, T, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})();

function creerTerrain(sol, nom) {
  const { F, A, B } = sol, g3 = teintes(PALETTES[nom]), guerre = nom === 'ville';
  const tH = new THREE.DataTexture(F, N + 1, N + 1, THREE.RedFormat, THREE.FloatType); tH.needsUpdate = true;
  const tex = d => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  sol.tCuit = tex(A); sol.tMasque = tex(B);
  const mat = new THREE.MeshLambertMaterial(); mat.customProgramCacheKey = () => 'terrain' + nom;
  mat.onBeforeCompile = s => {
    if (guerre) Object.assign(s.uniforms, { uCrat: { value: CRATERES }, uVil: sol.uVil, uT: TEMPS });
    Object.assign(s.uniforms, { uTrous: TROUS, uHaut: { value: tH }, uCuit: { value: sol.tCuit }, uMasque: { value: sol.tMasque }, uBruit: { value: BRUIT.tex }, uRoche: { value: ROCHE }, uCimes: { value: CIMES } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 coin; uniform highp sampler2D uHaut; varying vec3 vMo;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', `vec2 q = coin + position.xz; ivec2 tx = ivec2(clamp(floor((q + ${DEMI}.) / ${PAS}. + .5), 0., ${N}.));
        vec3 transformed = vec3(q.x, texelFetch(uHaut, tx, 0).r - position.y, q.y); vMo = transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMo; uniform sampler2D uCuit, uMasque, uBruit, uRoche, uCimes;' + GLSL_TROUS + (guerre ? GLSL_VILLE + GLSL_PAVES + 'uniform sampler2D uCrat;' : ''))
      .replace('#include <color_fragment>', `
        if (troue(vMo.xz)) discard;
        vec2 uvT = (vMo.xz + ${DEMI + PAS / 2}.) / ${COTE}.; vec4 cu = texture2D(uCuit, uvT), mq = texture2D(uMasque, uvT);
        vec3 nT = vec3(cu.x * 2. - 1., 0., cu.y * 2. - 1.); nT.y = sqrt(max(.02, 1. - dot(nT.xz, nT.xz)));
        vec4 b1 = (mix(texture2D(uBruit, vMo.xz / 1100.), texture2D(uBruit, vMo.zx / 4700. + .37), .45) - .5) * 1.38 + .5, b2 = texture2D(uBruit, vMo.xz / 150. + .3), b3 = texture2D(uBruit, vMo.xz / 19.);
        vec2 pv = vec2(abs(nT.x) > abs(nT.z) ? vMo.z : vMo.x, vMo.y); vec4 r1 = texture2D(uRoche, pv / 310.), r2 = texture2D(uRoche, pv / 58. + .4), ci = texture2D(uCimes, vMo.xz / 168.);
        float h = vMo.y, pente = 1. - nT.y, alt = h + (b1.g - .5) * 260. + (b2.g - .5) * 70.;
        // forêt : chaque cime a son essence, sa couleur et son relief
        float conif = smoothstep(ci.b - .16, ci.b + .16, smoothstep(.36, .60, b1.r * .8 + b2.r * .2 + alt / 2100. - .06)), k = fract(ci.b * 7.31);
        vec3 feuil = mix(mix(${g3('erable')}, ${g3('orange')}, smoothstep(.2, .8, b2.r * .8 + k * .6 - .2)), ${g3('bouleau')}, smoothstep(.5, .72, b1.b * .5 + b2.b * .2 + k * .35));
        feuil = mix(feuil, ${g3('tilleul')}, smoothstep(.56, .74, fract(ci.b * 3.7) * .7 + b1.a * .4));
        vec3 bois = mix(feuil, mix(${g3('epinette')}, ${g3('sapin')}, k), conif) * mix(.26, 1.16, ci.a) * (.8 + .4 * b2.b);
        float foret = smoothstep(.36, .47, b1.g * .72 + b2.g * .28) * (1. - smoothstep(620., 800., alt)) * (1. - smoothstep(.36, .52, pente)) * smoothstep(5., 13., h) * (1. - mq.g) * (1. - .85 * mq.b);
        vec3 col = mix(${g3('herbe')}, ${g3('foin')}, smoothstep(.3, .7, b1.b * .5 + b2.g * .5)) * (.70 + .6 * b3.b);
        col = mix(col, vec3(.120, .140, .052) * (.8 + .4 * b3.g), mq.g * .8);
        float pres = smoothstep(420., 1500., length(vRel)); // de près, de vrais arbres remplacent les cimes peintes
        col = mix(col, mix(mix(vec3(.050, .044, .024), feuil * .30, (1. - conif) * smoothstep(.35, .75, b3.b)), bois, pres), foret);
        col = mix(col, ${g3('lande')} * (.7 + .6 * b2.b), smoothstep(620., 820., alt));
        float mr = smoothstep(.23, .36, pente + (r1.b - .5) * .16 + (b2.g - .5) * .1);
        vec3 roche = mix(${g3('roc')}, ${g3('granit')}, clamp(b1.a * .4 + r1.b * .9 - .1, 0., 1.)) * (.42 + .62 * r2.b + .3 * r1.b); col = mix(col, roche, mr);
        float mn = smoothstep(800., 1000., alt) * (1. - smoothstep(.33, .52, pente + (r1.b - .5) * .34 + (r2.b - .5) * .12)); col = mix(col, ${g3('neige')} * (.92 + .12 * b2.g), mn);
        float mg = 1. - smoothstep(2., 6.5, h + (b2.r - .5) * 5.); col = mix(col, ${g3('greve')} * (.6 + .7 * b3.b) * mix(.5, 1., smoothstep(-.4, 1.6, h)), mg);
        ${guerre ? `
        vec4 cr = texture2D(uCrat, vMo.xz / 560. + b1.ra * .02), vi = lireVille(vMo); float champ = smoothstep(.34, .6, b1.b + mq.b * .4) * (1. - mr) * (1. - mg);
        vec3 terre = mix(vec3(.105, .080, .056), vec3(.170, .134, .094), b2.g) * (.62 + .7 * b3.b);
        col = mix(col, terre, max(smoothstep(.44, .62, b1.g * .6 + b2.r * .4) * .8, mq.g * .35) * (1. - foret) * (1. - mr));
        vec3 pave = mix(vec3(.072, .070, .072), vec3(.185, .160, .134), smoothstep(.34, .66, b2.g * .5 + b2.r * .5 + (b3.b - .5) * .3)) * (.75 + .45 * b3.a);
        float rue = mq.b * smoothstep(3.5, 5.5, h), usure = smoothstep(.62, .40, b2.g * .6 + b3.a * .4) * rue; vec3 pa = paves(vMo.xz, length(vRel)); col = mix(col, pave * mix(1., pa.z, usure), rue); nT.xz -= pa.xy * usure;
        col = mix(col, col * .22, cr.b * .92 * champ); col = mix(col, vec3(.20, .165, .125), cr.a * .55 * champ); nT.xz += (cr.xy - .5) * 2.1 * champ;` : ''}
        diffuseColor.rgb = col;
        nT.xz += (ci.xy - .5) * 1.7 * foret * pres * (1. - mr) + ((b2.ab - .5) * .3 + (b3.ba - .5) * .3) * (1. - mn) * (1. - foret);
        { vec2 g = ((r1.xy - .5) * 1.5 + (r2.xy - .5) * 1.1) * mr * (1. - .6 * mn); nT += (abs(nT.x) > abs(nT.z) ? vec3(0., g.y, g.x) : vec3(g.x, g.y, 0.)); }
        nT = normalize(nT);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * nT);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= cu.a' + (guerre ? ' * auSoleil(vi, vMo.y + .8); reflectedLight.indirectDiffuse *= cu.b * creux(vi, vMo.y); totalEmissiveRadiance += diffuseColor.rgb * lueurFeu(vi, vMo);' : '; reflectedLight.indirectDiffuse *= cu.b;'));
  };
  // Pavés de 1024 m à quatre niveaux de détail, avec jupe pour cacher les joints
  const C = 1024, nb = COTE / C, niveaux = [], pave = [];
  for (const seg of [64, 32, 16, 8]) {
    const g = new THREE.InstancedBufferGeometry(), p = [], I = [], L = seg + 3, e = C / seg;
    for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const u = Math.min(seg, Math.max(0, i - 1)), v = Math.min(seg, Math.max(0, j - 1)); p.push(u * e, u === i - 1 && v === j - 1 ? 0 : 90, v * e); }
    for (let j = 0; j < L - 1; j++) for (let i = 0; i < L - 1; i++) { const a = j * L + i; I.push(a, a + L, a + 1, a + 1, a + L, a + L + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I);
    const coin = new THREE.InstancedBufferAttribute(new Float32Array(nb * nb * 2), 2); coin.setUsage(THREE.DynamicDrawUsage); g.setAttribute('coin', coin); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; niveaux.push(m);
  }
  for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) {
    let mn = 1e9, mx = -1e9; const x = i * C - DEMI, z = j * C - DEMI, k = C / PAS;
    for (let b = 0; b <= k; b += 2) for (let a = 0; a <= k; a += 2) { const h = F[(j * k + b) * (N + 1) + i * k + a]; if (h < mn) mn = h; if (h > mx) mx = h; }
    if (mx > -29) pave.push({ x, z, boite: new THREE.Box3(new THREE.Vector3(x, mn - 90, z), new THREE.Vector3(x + C, mx, z + C)) });
  }
  const groupe = new THREE.Group(); groupe.add(...niveaux);
  const fr = new THREE.Frustum(), M = new THREE.Matrix4(), c = new THREE.Vector3();
  groupe.maj = cam => {
    fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const n = [0, 0, 0, 0];
    for (const p of pave) {
      if (!fr.intersectsBox(p.boite)) continue;
      const d = p.boite.clampPoint(cam.position, c).distanceTo(cam.position), l = d < 1100 ? 0 : d < 3200 ? 1 : d < 6800 ? 2 : 3;
      niveaux[l].geometry.attributes.coin.setXY(n[l]++, p.x, p.z);
    }
    niveaux.forEach((m, i) => { m.geometry.instanceCount = n[i]; m.visible = n[i] > 0; m.geometry.attributes.coin.needsUpdate = true; });
  };
  return groupe;
}

/* ---------- Eau ---------- */

function creerEau(sol, teinte) {
  const T = 256, D = new Uint8Array(T * T * 4), H = new Float32Array(T * T), r = hasard(21);
  for (let k = 0; k < 46; k++) {
    const f = 2 + r() * 20, a = .5 + (r() - .5) * 2.3, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f), ph = r() * TAU, am = 1 / (1 + Math.hypot(kx, ky)) ** 1.15;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) H[y * T + x] += am * Math.sin(TAU * (kx * x + ky * y) / T + ph);
  }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const o = y * T + x, dx = H[y * T + (x + 1) % T] - H[y * T + (x + T - 1) % T], dy = H[(y + 1) % T * T + x] - H[(y + T - 1) % T * T + x];
    D[o * 4] = Math.max(0, Math.min(255, 127.5 + dx * 560)); D[o * 4 + 1] = Math.max(0, Math.min(255, 127.5 + dy * 560)); D[o * 4 + 2] = 127 + H[o] * 60; D[o * 4 + 3] = 255;
  }
  const tV = new THREE.DataTexture(D, T, T, THREE.RGBAFormat); tV.wrapS = tV.wrapT = THREE.RepeatWrapping; tV.magFilter = THREE.LinearFilter; tV.minFilter = THREE.LinearMipmapLinearFilter; tV.generateMipmaps = true; tV.anisotropy = 8; tV.needsUpdate = true; VAGUES.value = tV;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000, 24, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uV: { value: tV }, uM: { value: sol.tMasque }, uC: { value: sol.tCuit }, uB: { value: BRUIT.tex }, uT: TEMPS, uAir: uAIR, uF1: { value: new THREE.Vector3(...teinte[0]) }, uF2: { value: new THREE.Vector3(...teinte[1]) } },
    vertexShader: 'varying vec3 vM; void main(){ vM = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vM, 1.); }',
    fragmentShader: `varying vec3 vM; uniform sampler2D uV, uM, uC, uB; uniform float uT; uniform vec3 uF1, uF2; ${GLSL_AIR}
    void main(){
      vec3 rel = vM - cameraPosition; float D = length(rel); vec3 v = rel / D; vec2 p = vM.xz, uv = (p + ${DEMI + PAS / 2}.) / ${COTE}.;
      vec2 a = texture2D(uV, p / 43. + uT * vec2(.013, .009)).xy - .5, b = texture2D(uV, p / 12.5 + uT * vec2(-.024, .036)).xy - .5, c = texture2D(uV, p / 340. - uT * vec2(.0021, .003)).xy - .5;
      float rafale = texture2D(uB, p / 2600. + uT * .0006).r;
      float am = mix(.10, .34, smoothstep(.3, .7, rafale));
      vec2 q = (a * exp(-D / 2600.) + b * .7 * exp(-D / 420.) + c * 1.1 * exp(-D / 9000.)) * am;
      vec3 n = normalize(vec3(-q.x, 1., -q.y));
      vec4 cu = texture2D(uC, uv); float prof = clamp(30. - texture2D(uM, uv).r * 42.5, 0., 30.);
      float F = .02 + .98 * pow(1. - clamp(dot(-v, n), 0., 1.), 5.); F *= mix(1., .62, smoothstep(300., 6000., D));
      vec3 r = reflect(v, n); r.y = abs(r.y);
      vec3 re = ciel(normalize(r + vec3(0., .02, 0.)));
      // les rives montagneuses assombrissent le reflet près de l'horizon
      float bordure = max(abs(p.x), abs(p.y)), rive = (1. - smoothstep(.03, .2, r.y)) * (1. - smoothstep(5500., 8800., bordure));
      re = mix(re, horizon(r) * vec3(.20, .22, .22) + vec3(.03, .022, .012), rive * .72);
      vec3 fond = mix(uF1, uF2, 1. - exp(-prof * .2)) * (.35 + .75 * cu.a) + vec3(.01, .02, .025);
      vec3 col = mix(fond, re, F);
      float s = max(dot(r, SOL), 0.); col += uAir[6] * 1.5 * (pow(s, 380.) * 7. + pow(s, 40.) * .16) * cu.a * (.35 + .65 * F + .3);
      float ecume = smoothstep(1.5, .1, prof + (texture2D(uV, p / 23. + uT * .012).b - .5) * 2.4 + .5 * sin(uT * .7 + prof * 3.)) * exp(-D / 3500.);
      col = mix(col, horizon(v) * .55 + vec3(.2) * cu.a, ecume * .6);
      gl_FragColor = vec4(brumer(col, rel), 1.); }`,
  }));
  m.renderOrder = -1; m.frustumCulled = false;
  return m;
}

/* ---------- Nuages : grappes de bouffées éclairées ---------- */

function creerNuages(nb = 34, bas = 1750, ampleur = 1) {
  const r = hasard(8), P = [];
  for (let k = 0; k < nb; k++) {
    const a = r() * TAU, d = 2200 + Math.sqrt(r()) * 13500, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = bas + r() * 750, t = (.6 + r() * 1.1) * ampleur, n = 14 + r() * 14 | 0;
    for (let i = 0; i < n; i++) { const b = r() * TAU, e = Math.sqrt(r()), y = r(); P.push([cx + Math.cos(b) * e * 980 * t, cy + y * y * 420 * t * (1.15 - e), cz + Math.sin(b) * e * 620 * t, (200 + r() * 230) * t * (1.15 - .5 * e), r(), y]); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(P.length * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(P.length * 2), 2); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('ia', A); g.setAttribute('ib', B); g.instanceCount = P.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uB: { value: BRUIT.tex }, uAir: uAIR },
    vertexShader: `attribute vec4 ia; attribute vec2 ib; varying vec2 v; varying vec3 vR; varying vec2 vI; varying float vD;
      void main(){ v = position.xy; vI = ib; vec4 p = viewMatrix * vec4(ia.xyz, 1.); vD = -p.z; float a = ib.x * 6.283; p.xy += ia.w * position.xy; vR = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 v; varying vec3 vR; varying vec2 vI; varying float vD; uniform sampler2D uB; ${GLSL_AIR}
      void main(){ float d = length(v); if (d > 1.) discard; vec4 b = texture2D(uB, v * .21 + vI.x * 7.), e = texture2D(uB, v * .55 + vI.x * 3.);
        float bo = (b.r - .5) * 1.15 + (e.g - .5) * .55, a = smoothstep(.96, .28, d - bo * .75) * smoothstep(1., .82, d);
        vec3 n = normalize(vec3(v + (vec2(b.g, b.b) - .5) * .8, sqrt(max(0., 1. - d * d)) + .15)) * mat3(viewMatrix);
        float l = clamp(dot(n, SOL) * .55 + .5, 0., 1.); vec3 dir = normalize(vR); float s = max(dot(dir, SOL), 0.);
        vec3 c = mix(uAir[9], uAir[10], smoothstep(.08, .85, l + (vI.y - .35) * .34)); c *= .86 + .2 * n.y;
        c += uAir[6] * (pow(s, 5.) * .4 + pow(s, 24.) * (1. - a * .5));
        gl_FragColor = vec4(brumer(c, vR), a * .86 * smoothstep(60., 420., vD)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 2;
  let n = 0;
  m.maj = cam => {
    if (n++ % 12) return;
    const c = cam.position; for (const p of P) p[6] = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2 + (p[2] - c.z) ** 2;
    P.sort((a, b) => b[6] - a[6]); P.forEach((p, i) => { A.setXYZW(i, p[0], p[1], p[2], p[3]); B.setXY(i, p[4], p[5]); }); A.needsUpdate = B.needsUpdate = true;
  };
  return m;
}

/* ---------- Forêts ---------- */

const doux = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Grandes taches du sol : même mélange que dans le shader du terrain (b1)
const tache = (x, z, k) => (BRUIT.lire(x / 1100, z / 1100, k) * .55 + BRUIT.lire(z / 4700 + .37, x / 4700 + .37, k) * .45 - .5) * 1.38 + .5;
function creerArbres(sol, nom) {
  const { hauteur, C: carteC, E } = sol, BASE = carteC.base, VILLAGE = carteC.village, guerre = nom === 'ville', g3 = teintes(PALETTES[nom]), li = BRUIT.lire, MAX = 16000;
  // Essaie un arbre au point (x, z) ; `rang` règle la distance à laquelle il disparaît.
  const planter = (L, x, z, r, rang) => {
    const h = hauteur(x, z); if (h < 7 || h > 860) return;
    const g1 = tache(x, z, 1), g2 = li(x / 150 + .3, z / 150 + .3, 1), alt = h + (g1 - .5) * 260 + (g2 - .5) * 70;
    let f = doux(.34, .47, g1 * .72 + g2 * .28) * (1 - doux(620, 800, alt)); if (rang < 1) f += .035; if (r() > f) return;
    const pente = 1 - 24 / Math.hypot(hauteur(x + 12, z) - hauteur(x - 12, z), 24, hauteur(x, z + 12) - hauteur(x, z - 12));
    if (r() < doux(.3, .46, pente) || horsPlateau(BASE, x, z) < (guerre ? 260 : 90) || horsPistes(carteC, x, z) < (guerre ? 150 : 80)) return;
    if (guerre ? r() < .35 || urbain(carteC, x, z) > .001 || rive(E, x, z) < 40 || (z > 1500 && z < 3300 && x > -3400 && x < 1500) || horsPlateau(BASE, x, z) < 420 : horsPlateau(VILLAGE, x, z) < (rang < 1 ? 10 : 60)) return;
    const r2 = li(x / 150 + .3, z / 150 + .3, 0), t = r() < doux(.36, .60, tache(x, z, 0) * .8 + r2 * .2 + alt / 2100 - .06) ? 0 : 1, u = r();
    const ton = t ? (u < .2 ? 3 : u < .2 + .5 * doux(.4, .7, tache(x, z, 2)) ? 2 : doux(.2, .8, r2 * .8 + r() * .6 - .2)) : g2;
    L[t].push(x, h - .5, z, (t ? 9.5 : 12) * (.7 + r() * .7), ton, rang);
  };
  // Couche lointaine : semée une fois pour toute la carte
  const C = 512, nb = COTE / C, loin = Array.from({ length: nb * nb }, () => [[], []]), r0 = hasard(99);
  for (let k = 0; k < 330000; k++) { const x = (r0() - .5) * COTE * .97, z = (r0() - .5) * COTE * .97; planter(loin[Math.floor((z + DEMI) / C) * nb + Math.floor((x + DEMI) / C)], x, z, r0, r0() * .999); }
  // Couche proche : semée au passage, par cases de 128 m, toujours identique pour une même case
  const c = 128, memoire = new Map(), proche = (i, j) => {
    const k = i * 4096 + j; let L = memoire.get(k);
    if (!L) { L = [[], []]; const r = hasard(k * 7919 + 13); for (let n = 0; n < 185; n++) planter(L, (i + r()) * c, (j + r()) * c, r, 1 + r()); if (memoire.size > 600) memoire.delete(memoire.keys().next().value); memoire.set(k, L); }
    return L;
  };
  const attributs = g => {
    const ia = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), ib = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); ia.setUsage(THREE.DynamicDrawUsage); ib.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ia', ia); g.setAttribute('ib', ib); g.instanceCount = 0; return g;
  };
  const LIM = 'float di = distance(cameraPosition.xz, ia.xz), li = ib.y < 1. ? mix(3600., 900., ib.y) : mix(760., 460., ib.y - 1.), ta = ia.w * smoothstep(li, li * .8, di);';
  const teinte = { c: `mix(${g3('epinette')}, ${g3('sapin')}, ib.x) * 1.25`, f: `(ib.x > 2.5 ? ${g3('tilleul')} : ib.x > 1.5 ? ${g3('bouleau')} : mix(${g3('erable')}, ${g3('orange')}, clamp(ib.x, 0., 1.))) * 1.1` };
  // De loin : volumes simples
  const un = (geo, coul) => {
    const g = attributs(new THREE.InstancedBufferGeometry()); for (const n of ['position', 'normal']) g.setAttribute(n, geo.attributes[n]); g.setIndex(geo.index);
    const mat = new THREE.MeshLambertMaterial(); mat.customProgramCacheKey = () => coul;
    mat.onBeforeCompile = s => {
      s.uniforms.uCuit = { value: sol.tCuit };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ia; attribute vec2 ib; uniform sampler2D uCuit; varying vec3 vCo; varying float vLu;')
        .replace('#include <begin_vertex>', `${LIM} ta *= smoothstep(860., 960., di); float an = ib.y * 40.;
          mat2 ro = mat2(cos(an), sin(an), -sin(an), cos(an)); vec3 transformed = position; transformed.xz = ro * transformed.xz; transformed = transformed * ta * vec3(1., .85 + .3 * fract(ib.y * 9.), 1.) + ia.xyz;
          vLu = textureLod(uCuit, (ia.xz + ${DEMI}.) / ${COTE}., 0.).a; vCo = ${coul};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCo; varying float vLu;').replace('#include <color_fragment>', 'diffuseColor.rgb = vCo;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vLu;');
    };
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; return m;
  };
  // De près : panneaux tournés vers la caméra, feuillage peint
  const feuilles = texture(toile(1024, 512, (x, L, H) => {
    const r = hasard(61), D = H / 2;
    for (let k = 0; k < 8; k++) {
      const cx = (k % 4 + .5) * D, by = (k < 4 ? 1 : 2) * D - 3;
      x.strokeStyle = '#3a322c'; x.lineCap = 'round';
      if (k < 4) { // conifères
        x.lineWidth = 5; x.beginPath(); x.moveTo(cx, by); x.lineTo(cx, by - D * .9); x.stroke();
        for (let i = 0; i < 1500; i++) { const t = r() ** .8, y = by - D * (.95 - .87 * t), e = (.03 + .3 * t) * D * (.75 + .25 * Math.sin(t * 46 + k)), d = (r() * 2 - 1), g = 70 + 120 * (1 - Math.abs(d)) * r() + 60 * (d < 0 ? 1 : 0) * r(); x.strokeStyle = `rgb(${g},${g},${g})`; x.lineWidth = 1.2 + r() * 2.2; x.beginPath(); x.moveTo(cx + d * e * .7, y); x.lineTo(cx + d * e, y + 4 + Math.abs(d) * 9); x.stroke(); }
      } else { // feuillus
        x.lineWidth = 7; x.beginPath(); x.moveTo(cx, by); x.lineTo(cx + 3, by - D * .5); x.stroke(); x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(cx, by - D * (.22 + .05 * i)); x.lineTo(cx + (i % 2 ? 1 : -1) * D * (.16 + r() * .14), by - D * (.42 + .06 * i)); x.stroke(); }
        const M = Array.from({ length: 9 }, (_, i) => [cx + (r() - .5) * D * .48, by - D * (.36 + r() * .42), D * (.11 + r() * .09)]); M.push([cx, by - D * .6, D * .22]);
        const F = []; for (let i = 0; i < 2300; i++) { const m = M[r() * M.length | 0], a = r() * TAU, d = Math.sqrt(r()) * m[2]; F.push([m[0] + Math.cos(a) * d, m[1] + Math.sin(a) * d * .9, (-Math.sin(a) * .7 - Math.cos(a) * .5) * d / m[2]]); }
        F.sort((a, b) => a[2] - b[2]); for (const [a, b, c] of F) { const g = Math.max(30, Math.min(255, 128 + c * 70 + (r() - .5) * 90 + (by - D * .5 - b) * .35)); x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.ellipse(a, b, 2 + r() * 3, 1.5 + r() * 2, r() * 3, 0, TAU); x.fill(); }
      }
    }
  }), { srgb: false });
  const carte = (coul, rang, larg) => {
    const g = attributs(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = new THREE.MeshLambertMaterial({ alphaToCoverage: true }); mat.customProgramCacheKey = () => 'carte' + coul;
    mat.onBeforeCompile = s => {
      s.uniforms.uCuit = { value: sol.tCuit }; s.uniforms.uF = { value: feuilles };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ia; attribute vec2 ib; uniform sampler2D uCuit; varying vec3 vCo; varying vec2 vUv2; varying float vLu;')
        .replace('#include <beginnormal_vertex>', `vec3 vc = cameraPosition - ia.xyz, dr = normalize(vec3(vc.z, 0., -vc.x)), av = normalize(vc), ht = normalize(mix(vec3(0., 1., 0.), cross(av, dr), .55)); vec3 objectNormal = normalize(dr * position.x * 1.7 + vec3(0., 1., 0.) * (position.y - .35) + av * .55);`)
        .replace('#include <begin_vertex>', `${LIM} ta *= smoothstep(1000., 900., di) * 1.12; float va = floor(fract(ib.y * 57.) * 4.), mi = fract(ib.y * 113.) < .5 ? -1. : 1.;
          vec3 transformed = ia.xyz + (dr * position.x * ${larg.toFixed(2)} * mi + ht * position.y * (.85 + .3 * fract(ib.y * 9.))) * ta; vUv2 = vec2((va + position.x + .5) / 4., (position.y + ${rang}.) / 2.);
          vLu = textureLod(uCuit, (ia.xz + ${DEMI}.) / ${COTE}., 0.).a; vCo = ${coul} * (.55 + .75 * position.y);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCo; varying vec2 vUv2; varying float vLu; uniform sampler2D uF;')
        .replace('#include <color_fragment>', 'vec4 fe = texture2D(uF, vUv2); if (fe.a < .3) discard; diffuseColor = vec4(vCo * fe.r / max(fe.a, .4) * 2., smoothstep(.3, .62, fe.a));')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vLu;');
    };
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; return m;
  };
  // conifère : trois cônes empilés ; feuillu : trois masses de feuilles
  const cones = geometrie([[.04, .56, .25], [.26, .8, .19], [.5, 1.06, .125]].map(([a, b, l]) => bouge(tour([[a, l], [b, 0]], { seg: 6, libre: true, angle: 80 }), 0, 0, 0, -Math.PI / 2)));
  const masses = geometrie([[0, .6, 0, .33, .42], [.15, .4, .08, .25, .27]].map(([x, y, z, l, h]) => ellip(x, y, z, l, h, l, { n: 4, m: 6 })));
  { const n = masses.attributes.normal, p = masses.attributes.position, v = new THREE.Vector3(), w = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), (p.getY(i) - .42) * .8, p.getZ(i)).normalize(); w.fromBufferAttribute(n, i).lerp(v, .6).normalize(); n.setXYZ(i, w.x, w.y, w.z); } }
  const mC = un(cones, `${teinte.c} * (.45 + 1.0 * position.y)`), mF = un(masses, `${teinte.f} * (.30 + .95 * position.y)`), pC = carte(teinte.c, 1, 1), pF = carte(teinte.f, 0, 1.05);
  const groupe = new THREE.Group(); groupe.add(mC, mF, pC, pF);
  let ox = 1e9, oz = 1e9;
  groupe.maj = cam => {
    const { x, y, z } = cam.position; if (Math.hypot(x - ox, z - oz) < 90) return; ox = x; oz = z;
    const L = [], ecart = (i, j, t, o) => Math.hypot(Math.max(0, Math.abs(x - (i + .5) * t + o) - t / 2), Math.max(0, Math.abs(z - (j + .5) * t + o) - t / 2));
    if (y - Math.max(0, hauteur(x, z)) < 520) for (let j = Math.floor((z - 800) / c); j <= (z + 800) / c; j++) for (let i = Math.floor((x - 800) / c); i <= (x + 800) / c; i++) { const d = ecart(i, j, c, 0); if (d < 760) L.push([d, proche(i, j)]); }
    for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) { const d = ecart(i, j, C, DEMI); if (d < 3700) L.push([d, loin[j * nb + i]]); }
    L.sort((a, b) => a[0] - b[0]);
    [[mC, 0, 0], [mF, 1, 0], [pC, 0, 1], [pF, 1, 1]].forEach(([m, t, pres]) => {
      const ia = m.geometry.attributes.ia, ib = m.geometry.attributes.ib; let n = 0;
      for (const [d, q] of L) { if (pres && d > 1000) break; for (let a = q[t], k = 0; k < a.length && n < MAX; k += 6) { const g = a[k + 5]; if ((g < 1 ? 3600 - 2700 * g : 1060 - 300 * g) < d) continue; ia.setXYZW(n, a[k], a[k + 1], a[k + 2], a[k + 3]); ib.setXY(n++, a[k + 4], g); } }
      m.geometry.instanceCount = n; ia.needsUpdate = ib.needsUpdate = true;
    });
  };
  return groupe;
}

/* ---------- Constructions ---------- */

const place = (L, m, u, v, y = L.y, ry = 0) => { const [x, z] = versMonde(L, u, v); return bouge(m, x, y, z, 0, ry - L.a, 0); };

// Revêtement que les cratères peuvent percer : piste, voies et aire de stationnement
const percer = (m, beton) => { m.customProgramCacheKey = () => 'perce' + !!beton; m.onBeforeCompile = s => { s.uniforms.uTrous = TROUS; s.uniforms.uBruit = { value: BRUIT.tex };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTr;').replace('#include <project_vertex>', '#include <project_vertex>\nvTr = (modelMatrix * vec4(transformed, 1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTr; uniform sampler2D uBruit; ' + GLSL_TROUS).replace('#include <map_fragment>', 'if (troue(vTr.xz)) discard;\n#include <map_fragment>' + (beton ? `
    { vec4 n1 = texture2D(uBruit, vTr.xz / 71.), n2 = texture2D(uBruit, vTr.xz / 13.), n3 = texture2D(uBruit, vTr.xz / 1.9); // usure et taches du béton
      diffuseColor.rgb *= (.42 + .44 * n1.r + .26 * n2.g + (n3.r - .5) * .5 * smoothstep(90., 10., length(vRel))) * mix(1., .60, smoothstep(.52, .70, n1.g * .7 + n2.b * .3)); }` : ''));
  if (beton) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = .32;'); }; return m; };
// Vrai si le point est sur du béton ou de l'asphalte
const revetu = (C, x, z) => { for (const p of C.pistes) { const c = Math.cos(p.a), s = Math.sin(p.a), u = (x - p.x) * c + (z - p.z) * s, v = -(x - p.x) * s + (z - p.z) * c; if (Math.abs(v) < 24 && Math.abs(u) < 900) return true; } return revetuBase(C.base, x, z); };
const revetuBase = (B, x, z) => { const c = Math.cos(B.a), s = Math.sin(B.a), u = (x - B.x) * c + (z - B.z) * s, v = -(x - B.x) * s + (z - B.z) * c; return (Math.abs(v + 170) < 26 && Math.abs(u) < 1250) || (Math.abs(v + 40) < 12 && Math.abs(u) < 1175) || (Math.abs(u - 120) < 350 && Math.abs(v - 60) < 90); };
// Les cinq pistes d'une carte : la base, puis les quatre pistes secondaires. l : demi-longueur
export const pistes = C => [{ ...C.base, l: 1250, larg: 52, ...(([x, z]) => ({ x, z }))(versMonde(C.base, 0, -170)) }, ...C.pistes.map(p => ({ ...p, l: 900, larg: 45 }))].map((p, i) => ({ ...p, n: i + 1, cap: (Math.atan2(Math.cos(p.a), -Math.sin(p.a)) * 180 / Math.PI + 360) % 360 }));
// Asphalte et marques calculés au pixel : la piste reste nette même vue du train d'atterrissage. Un seul maillage pour les cinq
function creerPistes(P, guerre) {
  const pos = [], nor = [], ap = [], al = [], I = [], n = 24;
  P.forEach((p, k) => {
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const u = -p.l + 2 * p.l * i / n, v = s * p.larg / 2, [x, z] = versMonde(p, u, v); pos.push(x, p.y + .1, z); nor.push(0, 1, 0); ap.push(u, v); al.push(p.l, p.larg / 2, p.n); }
    for (let i = 0; i < n; i++) { const q = k * 2 * (n + 1) + i * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(ap, 2)); g.setAttribute('aL', new THREE.Float32BufferAttribute(al, 3)); g.setIndex(I);
  const chif = texture(toile(640, 256, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 640, 256); c.fillStyle = '#fff'; c.font = '900 262px Overpass, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; for (let i = 0; i < 5; i++) c.fillText(String(i + 1), 64 + i * 128, 222, 116); }), { srgb: false });
  const mat = new THREE.MeshStandardMaterial({ roughness: .86, envMapIntensity: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mat.customProgramCacheKey = () => 'piste' + guerre;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTrous: TROUS, uBruit: { value: BRUIT.tex }, uChif: { value: chif } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aP; attribute vec3 aL; varying vec2 vP; varying vec3 vL, vTr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP; vL = aL; vTr = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vP; varying vec3 vL, vTr; uniform sampler2D uBruit, uChif; ${GLSL_TROUS}
      float bande(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }
      float hs(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
      if (troue(vTr.xz)) discard;
      float u = vP.x, v = vP.y, H = vL.y, av = abs(v), au = vL.x - abs(u), wu = max(fwidth(u), .03), wv = max(fwidth(v), .03), pr = smoothstep(110., 10., length(vRel));
      vec4 n1 = texture2D(uBruit, vTr.xz / 67.), n2 = texture2D(uBruit, vTr.xz / 11.), n3 = texture2D(uBruit, vTr.xz / 1.7), nl = texture2D(uBruit, vec2(u / 210., v / 4.6));
      float beton = 1. - smoothstep(134., 135., au), bandeV = floor(v / 7.5), grain = .58 + .46 * n1.r + .34 * n2.g + (n3.r - .5) * .62 * pr;
      vec3 c = mix(vec3(.047, .046, .048), vec3(.150, .142, .128), beton) * grain * (.90 + .20 * hs(vec2(bandeV, floor(u / 180.) + vL.z)));
      vec2 da = vec2(u, v) / 7.5, jo = abs(fract(da) - .5) * 7.5; // joints : dalles aux deux bouts, bandes d'enrobé entre les deux
      float joint = max(smoothstep(3.75 - .09 - wv, 3.75 - .03, jo.y), beton * smoothstep(3.75 - .09 - wu, 3.75 - .03, jo.x)); c *= 1. - .55 * joint;
      vec2 ce = floor(vec2(u / 31., (v + 40.) / 9.)), fc = vec2(mod(u, 31.), mod(v + 40., 9.)); float he = hs(ce + vL.z * 7.), re = step(.88, he) * bande(fc.x, 3. + he * 6., 26. - fract(he * 57.) * 9., wu) * bande(fc.y, 1.2, 7.6, wv); // trous d'obus rebouchés
      c = mix(c, vec3(.030, .029, .031) * (.7 + .6 * n2.r) * (1. + 1.4 * step(.95, he)), re * ${guerre ? '.92' : '.5'});
      float fi = smoothstep(.022, .0, abs(n2.a - .5)) * smoothstep(.42, .60, n1.b) * pr; c *= 1. - .6 * fi;
      float gomme = smoothstep(.40, .74, nl.r) * smoothstep(1.2, 3., av) * smoothstep(11.5, 6., av) * smoothstep(110., 220., au) * smoothstep(980., 420., au); c *= 1. - .62 * gomme;
      float hum = smoothstep(.46, .66, n1.g * .75 + n2.b * .25) * ${guerre ? '1.' : '.35'}; c *= 1. - .34 * hum;
      float mq = bande(av, H - 1.9, H - 1., wv);
      mq = max(mq, bande(av, -1., .45, wv) * bande(mod(abs(u), 50.), 0., 30., wu) * step(178., au));
      mq = max(mq, bande(au, 5., 37., wu) * step(1.1, av) * bande(mod(av - 1.1, 3.3), 0., 1.8, wv) * bande(av, 0., H - 3., wv));
      mq = max(mq, bande(au, 300., 345., wu) * bande(av, 5.5, 11.5, wv));
      mq = max(mq, bande(au, 225., 247., wu) * (bande(av, 5.5, 7.2, wv) + bande(av, 8.7, 10.4, wv) + bande(av, 11.9, 13.6, wv)));
      { vec2 ch = vec2((u < 0. ? v : -v) / 13. + .5, (au - 141.) / 27.); mq = max(mq, texture2D(uChif, vec2((vL.z - 1. + clamp(ch.x, .03, .97)) / 5., clamp(ch.y, .01, .99))).r * step(0., ch.x) * step(ch.x, 1.) * step(0., ch.y) * step(ch.y, 1.)); }
      float usure = smoothstep(.24, .50, n2.b * .55 + n1.a * .30 + (n3.g - .5) * .40 * pr + .06) * (1. - .55 * gomme) * (1. - re); c = mix(c, vec3(.60, .585, .54) * (.80 + .30 * n2.g), mq * usure * .93);
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.93, .50, hum), .62, max(gomme * .8, mq * .5));')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = mix(.28, .85, hum);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * vec3((n3.r - .5) * .30 + joint * .10, 0., (n3.g - .5) * .30) * pr * (1. - .6 * hum));');
  };
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  // panneaux lumineux au départ de chaque piste : jaune sur noir, « tu es ici »
  const tex = texture(toile(512, 960, c => { for (let i = 0; i < 5; i++) { const y = i * 192; c.fillStyle = '#0d0f11'; c.fillRect(0, y, 512, 192); c.strokeStyle = c.fillStyle = '#ffc629'; c.lineWidth = 9; c.strokeRect(13, y + 13, 486, 166); c.font = '900 118px Overpass, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('PISTE ' + (i + 1), 256, y + 139, 440); } }));
  const sp = [], sn = [], suv = [], si = [], pieds = []; P.forEach((p, i) => { const S = p.sens, u = -S * (p.l - 215), v = -S * (p.larg / 2 + 8), f = [Math.cos(p.a) * S, Math.sin(p.a) * S], [x, z] = versMonde(p, u, v), d = [-f[1], f[0]];
    for (const q of [-1, 1]) { const o = sp.length / 3, r2 = -q; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { sp.push(x + d[0] * a * 4.2 * r2 + f[0] * q * .16, p.y + .9 + b * 3.15, z + d[1] * a * 4.2 * r2 + f[1] * q * .16); sn.push(f[0] * q, 0, f[1] * q); suv.push((a + 1) / 2, 1 - (i + 1 - b) / 5); } si.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    pieds.push(place(p, [boite(0, 2.5, 0, .3, 3.3, 8.6, { c: '#15181b' }), [-3.4, 3.4].map(k => boite(0, .5, k, .22, 1.1, .22, { c: '#6b6f70' }))], u, v, p.y)); });
  const gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); gs.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); gs.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2)); gs.setIndex(si);
  const ms = new THREE.Mesh(gs, new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: guerre ? 1.5 : .4, roughness: .6, side: THREE.DoubleSide }));
  return { meshes: [m, ms], pieds };
}
function creerBase(sol, nom) {
  const BASE = sol.C.base, guerre = nom === 'ville', g = new THREE.Group(), y = BASE.y, r = hasard(12);
  const plan = (u, v, l, h, dy, mat) => { const [x, z] = versMonde(BASE, u, v), m = new THREE.Mesh(new THREE.PlaneGeometry(l, h).rotateX(-Math.PI / 2), mat); m.position.set(x, y + dy, z); m.rotation.y = -BASE.a; m.receiveShadow = true; g.add(m); return m; };
  const beton = texture(toile(512, 512, (c, L) => {
    c.fillStyle = '#8d8a84'; c.fillRect(0, 0, L, L);
    for (let i = 0; i < 5000; i++) { const k = 110 + r() * 60 | 0; c.fillStyle = `rgba(${k},${k - 3},${k - 9},.22)`; c.fillRect(r() * L, r() * L, 1 + r() * 7, 1 + r() * 3); }
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(30,28,26,${.012 + r() * .02})`; c.beginPath(); c.ellipse(r() * L, r() * L, 8 + r() * 90, 6 + r() * 60, r() * 3, 0, TAU); c.fill(); }
    c.strokeStyle = 'rgba(40,38,35,.75)'; c.lineWidth = 3; c.strokeRect(0, 0, L, L);
  }), { repete: true });
  const o = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, mB = (l, h) => { const t = beton.clone(); t.needsUpdate = true; t.repeat.set(l / 7.5, h / 7.5); return percer(new THREE.MeshStandardMaterial({ map: t, roughness: .86, envMapIntensity: .6, ...o }), true); };
  const cinq = creerPistes(pistes(sol.C), guerre); g.add(...cinq.meshes);
  plan(0, -40, 2350, 24, .07, mB(2350, 24)); for (const u of [-1130, -420, 420, 1130]) plan(u, -100, 26, 120, .06, mB(26, 120));
  plan(120, 60, 700, 180, .08, mB(700, 180));
  // lignes de circulation et places de stationnement
  const jaune = { c: '#e0a910', rug: .8 }, L = [], trait = (u, v, l, h) => L.push(place(BASE, boite(0, 0, 0, l, .02, h, jaune), u, v, y + .13));
  trait(0, -40, 2350, .32); trait(120, 26, 680, .32);
  for (let k = 0; k < 8; k++) { const u = -180 + k * 85; trait(u, 60, .3, 68); trait(u, 94, 7, .3); trait(u - 11, 66, .15, 40); trait(u + 11, 66, .15, 40); }
  { // balisage lumineux : blanc le long de la piste, vert au départ, rouge au bout
    const P = pistes(sol.C), f = new THREE.InstancedMesh(new THREE.SphereGeometry(.17, 6, 5), new THREE.MeshBasicMaterial(), P.length * 90), M = new THREE.Matrix4(), k = guerre ? 1 : .32, C2 = [[7, 5, 2.6], [.6, 6.5, 2.2], [7, .7, .4]].map(c => new THREE.Color(...c.map(v => v * k))); let n = 0;
    for (const p of P) { const pose = (u, v, c) => { const [x, z] = versMonde(p, u, v); f.setMatrixAt(n, M.makeTranslation(x, p.y + .42, z)); f.setColorAt(n++, C2[c]); }; for (let i = 0; i <= 30; i++) for (const s of [-1, 1]) pose(-p.l + i * p.l / 15, s * (p.larg / 2 + 1.5), 0); for (const [u, c] of [[-p.l - 3, p.sens > 0 ? 1 : 2], [p.l + 3, p.sens > 0 ? 2 : 1]]) for (let i = 0; i < 9; i++) pose(u, (i - 4) * p.larg / 9, c); } f.count = n; g.add(f);
  }
  // hangars voûtés, tour de contrôle, réservoirs, projecteurs
  const bat = [...cinq.pieds], acier = { c: '#9aa09c', metal: .3, rug: .55 }, arc = (R, z) => Array.from({ length: 15 }, (_, i) => { const a = Math.PI * i / 14; return [Math.cos(a) * R, Math.sin(a) * R * .62, z]; });
  if (guerre) { // cratères sur le béton, hangar éventré, feux de piste
    const trou = texture(toile(256, 256, c => { const g2 = c.createRadialGradient(128, 128, 8, 128, 128, 124); for (const [q, v] of [[0, 'rgba(10,8,7,1)'], [.3, 'rgba(22,18,15,1)'], [.42, 'rgba(64,52,42,.95)'], [.52, 'rgba(120,104,88,.8)'], [.62, 'rgba(30,26,23,.62)'], [1, 'rgba(20,18,16,0)']]) g2.addColorStop(q, v); c.fillStyle = g2; c.fillRect(0, 0, 256, 256); c.strokeStyle = 'rgba(15,13,12,.75)'; for (let i = 0; i < 26; i++) { let a = r() * TAU, d = 52; c.lineWidth = 1 + r() * 2.5; c.beginPath(); c.moveTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); while (d < 118) { d += 9 + r() * 12; a += (r() - .5) * .35; c.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); } c.stroke(); } }));
    const mt = percer(new THREE.MeshStandardMaterial({ map: trou, transparent: true, roughness: .95, envMapIntensity: .4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    for (const [u, v, t] of [[34, 16, 15], [128, 4, 11], [-60, 72, 18], [160, 96, 13], [215, 30, 20], [-150, -36, 16], [330, -218, 26], [-420, -124, 22], [20, -222, 18], [60, 128, 12], [112, 112, 8]]) { const m = plan(u, v, t, t, .14, mt); m.rotation.y = r() * 6; m.renderOrder = 1; }
    const f = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 6, 5), new THREE.MeshBasicMaterial(), 150), M = new THREE.Matrix4(), bleu = new THREE.Color(.5, 1.5, 6); let n = 0;
    const pose = (u, v, c) => { const [x, z] = versMonde(BASE, u, v); f.setMatrixAt(n, M.makeTranslation(x, y + .4, z)); f.setColorAt(n++, c); };
    for (let k = 0; k < 36; k++) { pose(-230 + k * 20, 13, bleu); if (k % 3) pose(-230 + k * 20, 148, bleu); }
    f.count = n; g.add(f);
  }
  for (const p of sol.C.pistes) { const q = (m2, u, v, ry = 0) => bat.push(place(p, m2, u, v, p.y, ry)); // abris, cabane de contrôle, camion-citerne, manche à air
    for (const u of [-620, -540]) q([peau([arc(13, 0), arc(13, 26)], { c: '#6f7466', rug: .7, metal: .2, angle: 30 }), boite(0, 3.4, -.1, 19, 6.8, .4, { c: '#23282a' }), boite(0, 7.2, -.2, 21, .5, .5, { c: '#8d8a78' })], u, 52);
    q([boite(0, 2.6, 0, 7, 5.2, 6, { c: '#b9b29e' }), boite(0, 6.6, 0, 5, 2.8, 4.6, { c: '#26333a', rug: .2 }), boite(0, 8.2, 0, 6, .4, 5.4, { c: '#8b3b2b' }), tige([2, 8.3, 0], [2, 14, 0], .07, { c: '#e8e4d8' })], -440, 60); q([boite(0, 1.6, -3, 2.3, 2, 2, { c: '#51583c' }), bouge(cyl(-3.4, 2.6, 1.15, 1.15, { c: '#51583c', seg: 16 }), 0, 1.9, 1.2), boite(0, .5, 0, 2.2, .7, 8, { c: '#1f2120' })], -585, 40, .5);
    q([tige([0, 0, 0], [0, 7, 0], .11, { c: '#e8e4d8' }), bouge(cyl(0, 3.8, .65, .3, { c: '#e2541b', seg: 12 }), 0, 6.7, 0, 0, 1.1)], -780, 42); for (let i = 0; i < 9; i++) q(boite(0, .45, 0, 1.1, .9, .6, { c: '#7d6f53', rug: .95 }), -480 + i * 1.3, 48); }
  for (let k = 0; k < 6; k++) { if (guerre && (k === 1 || k === 4)) { // carcasse de hangar : il ne reste que les arceaux
      const u = -165 + k * 114, os = { c: '#3a322c', rug: .9 }, ar = [];
      for (let z = 0; z < 46; z += 5.7) { const P = arc(24, z), fin = 5 + r() * 9 | 0; for (let i = 0; i < 14; i++) if (i < fin || i > fin + 2 + r() * 3) ar.push(tige(P[i], P[i + 1], .28, { ...os, seg: 4 })); }
      for (let i = 0; i < 16; i++) ar.push(boite((r() - .5) * 44, .5 + r() * .9, r() * 46, 3 + r() * 8, .5 + r(), 2 + r() * 5, { ...os, c: ['#4a4038', '#2b2623', '#6a5a4c'][r() * 3 | 0] }));
      bat.push(place(BASE, ar.map(m => m), u, 168)); continue; }
    const u = -165 + k * 114, t = ['#7f8a84', '#8d8f86', '#6f7a78'][k % 3]; bat.push(place(BASE, [peau([arc(24, 0), arc(24, 46)], { c: t, rug: .6, metal: .25, angle: 30 }), boite(0, 6.2, -.1, 34, 12.4, .5, { c: '#23282a' }), [-14.5, 14.5].map(x => boite(x, 6.2, -.5, 8, 12.4, .4, { c: '#b7b3a6', rug: .5 })), boite(0, 13.2, -.2, 38, 1, .7, { c: '#d8d4c6' })], u, 168)); }
  bat.push(place(BASE, [boite(0, 11, 0, 7, 22, 7, { c: '#cfccc0' }), tour([[0, 0], [0, 5.4], [1, 5.8], [1, 0]], { seg: 8, c: '#b9b5a8' }), []].slice(0, 1), 512, 120));
  bat.push(place(BASE, [bouge(tour([[-26.5, 0], [-26.5, 5.2], [-25.6, 5.8], [-25.4, 4.8], [-22.6, 4.3], [-22.4, 5.6], [-21.8, 5.6], [-21.8, 0]].map(([z, q]) => [z, q]), { seg: 8, c: '#d9d5c8', angle: 20 }), 0, 0, 0, Math.PI / 2), boite(0, 27.5, 0, .2, 6, .2, acier)], 512, 120));
  bat.push(place(BASE, boite(0, 4, 0, 46, 8, 18, { c: '#c7c1b0' }), 560, 150), place(BASE, boite(0, 8.3, 0, 47, .6, 19, { c: '#8b3b2b' }), 560, 150));
  for (let k = 0; k < 4; k++) bat.push(place(BASE, bouge(cyl(-9, 0, 8, 8, { c: '#e4e0d4', seg: 26, rug: .5 }), 0, 0, 0, Math.PI / 2), -330 - k * 22, 150));
  for (let k = 0; k < 6; k++) bat.push(place(BASE, [tige([0, 0, 0], [0, 17, 0], .22, acier), boite(0, 17, 0, 4.4, .9, .5, { c: '#3b3f40' }), [-1.5, -.5, .5, 1.5].map(x => boite(x, 17, -.3, .7, .6, .06, { c: '#fff3d2' }))], -215 + k * 134, 150, y));
  // clôture d'approche : antennes et manche à air
  bat.push(place(BASE, [tige([0, 0, 0], [0, 8, 0], .12, { c: '#e8e4d8' }), bouge(cyl(0, 4.4, .75, .35, { c: '#e2541b', seg: 12 }), 0, 7.6, 0, 0, 1.1)], -300, -110));
  const mat = percer(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .1, envMapIntensity: .7 }));
  const mb = maille(bat, mat), ml = maille(L, mat); ml.castShadow = false; g.add(mb, ml);
  return g;
}

function creerVillage(sol) {
  const VILLAGE = sol.C.village, r = hasard(31), P = [], coul = ['#d8d3c5', '#a83a2c', '#d9a33a', '#3f6f8c', '#e9e5da', '#7a8f5a', '#b65a34', '#e4dfd2'], toits = ['#5b4a43', '#3c4146', '#7b3227', '#6a6d6e'], pris = [];
  const maison = (l, p, h, c, t) => [boite(0, h / 2 - 1, 0, l, h + 2, p, { c, rug: .85 }), peau([-p / 2 - .5, p / 2 + .5].map(z => [[-l / 2 - .6, h - .2, z], [l / 2 + .6, h - .2, z], [0, h + l * .48, z]]), { c: t, rug: .8, angle: 20 }), boite(l * .2, h + l * .42, p * .2, .9, 2.6, .9, { c: '#8a4a3a' }),
    [-1, 1].map(s => [-.28, .28].map(k => boite(s * (l / 2 + .02), h * .55, k * p, .06, 1.5, 1.1, { c: '#27313a', rug: .2 }))), [-1, 1].map(s => [-.25, .25].map(k => boite(k * l, h * .55, s * (p / 2 + .02), 1.1, 1.5, .06, { c: '#27313a', rug: .2 })))];
  for (let k = 0; k < 700 && pris.length < 96; k++) {
    const u = (r() - .5) * 860, v = (r() - .5) * 560, [x, z] = versMonde(VILLAGE, u, v), y = sol.hauteur(x, z);
    if (y < 4 || Math.hypot(u - 40, v + 20) < 46 || Math.abs(v - 26) < 9 || Math.abs(u + 60) < 8 || pris.some(q => Math.hypot(q[0] - u, q[1] - v) < 27)) continue;
    pris.push([u, v]); P.push(bouge(maison(8 + r() * 4, 9 + r() * 6, 5 + r() * 2.5, coul[r() * 8 | 0], toits[r() * 4 | 0]), x, y, z, 0, -VILLAGE.a + (r() < .5 ? 0 : Math.PI / 2) + (r() - .5) * .12));
  }
  // église de village à clocher argenté
  const arg = { c: '#c9ced0', metal: .75, rug: .32 }, pierre = { c: '#b9b2a4', rug: .85 };
  P.push(place(VILLAGE, [boite(0, 7, 6, 15, 16, 34, pierre), peau([-11.6, 23.6].map(z => [[-8.4, 14.6, z], [8.4, 14.6, z], [0, 24, z]]), { ...arg, angle: 20 }), boite(0, 14, -13, 7, 30, 7, pierre), bouge(tour([[-52, 0], [-34, 1.5], [-33, 3.4], [-29, 3.6], [-29, 0]].map(q => q), { seg: 8, ...arg, angle: 20 }), 0, 0, -13, Math.PI / 2), tige([0, 51, -13], [0, 55.5, -13], .16, arg), boite(0, 54, -13, 1.9, .3, .3, arg)], 40, -20));
  const m = maille(P, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, envMapIntensity: .6 }));
  return m;
}

function creerPont(PONT) {
  const { demi: D, tablier: Y } = PONT, P = [], rouge = { c: '#9c3a26', rug: .6, metal: .2 }, gris = { c: '#8f8f8b', rug: .8 }, X = 330;
  const fleche = x => { const a = Math.abs(x); return a < X ? Y + 6 + 82 * (x / X) ** 2 : Y + 1 + 87 * Math.max(0, 1 - (a - X) / (D - X)) ** 1.3; };
  P.push(boite(0, Y - 1.4, 0, D * 2 + 60, 2.8, 15, gris), deux(boite(0, Y + .8, 7.2, D * 2 + 60, 1.3, .3, rouge)).flat());
  P.push(boite(0, Y + .8, -7.2, D * 2 + 60, 1.3, .3, rouge));
  for (const s of [-1, 1]) {
    for (const z of [-8.2, 8.2]) P.push(boite(s * X, Y / 2 + 26, z, 5, Y + 126, 4, rouge));
    for (const y of [Y - 8, Y + 34, Y + 62, Y + 86]) P.push(boite(s * X, y, 0, 4, 5, 16, rouge));
    P.push(boite(s * X, -14, 0, 16, 40, 34, gris), boite(s * (D + 20), Y / 2 - 6, 0, 26, Y + 10, 19, gris));
  }
  for (const z of [-8.2, 8.2]) for (let x = -D; x < D; x += 28) { P.push(tige([x, fleche(x), z], [x + 28, fleche(x + 28), z], .42, { ...rouge, seg: 5 })); if (fleche(x) > Y + 4) P.push(boite(x, (fleche(x) + Y) / 2, z, .16, fleche(x) - Y, .16, gris)); }
  return maille(bouge(P.flat(Infinity), PONT.x, 0, PONT.z, 0, -PONT.a), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, envMapIntensity: .6 }));
}

// Cendres et braises portées par le vent, dans une boîte qui suit la caméra
function creerCendres(n = 420) {
  const r = hasard(91), g = new THREE.InstancedBufferGeometry(), A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([r(), r(), r(), r()], i * 4); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('ia', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: TEMPS, uAir: uAIR, uF: { value: 1 } },
    vertexShader: `attribute vec4 ia; varying vec2 v; varying vec4 vC; uniform float uT, uF; void main(){ v = position.xy; const vec3 B = vec3(70., 34., 70.); float h = ia.w * 57.; vec3 p = ia.xyz * B + vec3(1.9, -.35 - .5 * fract(h), -.7) * uT + vec3(sin(uT * .7 + h), sin(uT * .9 + h * 2.), cos(uT * .6 + h * 3.)) * .8; p = mod(p - cameraPosition, B) - B * .5; float d = length(p);
      float b = step(.86, fract(h * 3.3)), t = b > .5 ? .018 : .028 + .05 * fract(h * 5.1); float a = uT * (1. + 3. * fract(h * 7.)) + h; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * (position.xy * vec2(1., .35 + .65 * abs(sin(a * 1.7)))); vec4 w = viewMatrix * vec4(p + cameraPosition, 1.); w.xy += q * t; gl_Position = projectionMatrix * w;
      vC = vec4(b > .5 ? vec3(9., 2.6, .4) * (.6 + .4 * sin(uT * 9. + h)) : vec3(0.), uF * smoothstep(34., 20., d) * smoothstep(2.4, 7., d) * (b > .5 ? 1. : .8)); }`,
    fragmentShader: `varying vec2 v; varying vec4 vC; ${GLSL_AIR} void main(){ if (length(v) > 1.) discard; float b = step(.1, vC.r); gl_FragColor = vec4(mix(uAir[4] * .10 + vec3(.012), vC.rgb, b) * vC.a, vC.a * (1. - b)); }` })); m.frustumCulled = false; m.renderOrder = 6; return m;
}

/* ---------- Assemblage ---------- */

export async function creerMonde(rendu, nom = 'ville', progres = async () => {}) {
  const A = ambiance(nom), guerre = nom === 'ville', scene = new THREE.Scene(); scene.fog = new THREE.FogExp2('#9fb4c8', 1e-4);
  const sol = await creerRelief(nom, v => progres(v * (guerre ? .62 : 1)));
  Object.assign(sol, await cuire(sol, v => progres(guerre ? .5 + .14 * v : .8 + .14 * v)));
  const soleilDir = new THREE.Vector3(...sol.C.soleil).normalize(), ville = guerre ? await creerVille(sol, soleilDir, v => progres(.64 + .3 * v)) : null;
  const ciel = creerCiel();
  const e = new THREE.Scene(); e.add(ciel); const pm = new THREE.PMREMGenerator(rendu);
  // bas du ciel assombri pour que les ventres d'avion restent lisibles
  const solE = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: guerre ? '#4a3a30' : '#4c4a3c', fog: false })); solE.position.y = -60; e.add(solE);
  scene.environment = pm.fromScene(e, 0, 1, 3000).texture; pm.dispose(); scene.environmentIntensity = A.env;
  const terrain = creerTerrain(sol, nom), eau = creerEau(sol, A.eau), nuages = guerre ? creerNuages(26, 1650, 1.7) : creerNuages(), arbres = creerArbres(sol, nom);
  scene.add(ciel, terrain, eau, nuages, arbres, creerBase(sol, nom));
  const cendres = guerre ? creerCendres() : null; if (cendres) scene.add(cendres);
  if (ville) scene.add(ville.groupe); else scene.add(creerVillage(sol), creerPont(sol.C.pont));
  scene.add(new THREE.HemisphereLight(...A.voute));
  const soleil = new THREE.DirectionalLight(...A.soleil); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.bias = -.0004; soleil.shadow.normalBias = .05;
  const appoint = new THREE.DirectionalLight('#dfe6ff', 0); // projecteur de piste, allumé seulement au hangar
  scene.add(soleil, soleil.target, appoint, appoint.target);
  await progres(1);
  const c = new THREE.Vector3();
  return {
    nom, scene, sol, C: sol.C, flaques: { h: [guerre ? 6.1 : -999, sol.C.base.y + .08], ...sol.C.base }, revetu: (x, z) => revetu(sol.C, x, z), pistes: pistes(sol.C), soleil, appoint, ville, expo: A.expo, hauteur: sol.hauteur, soleilDir,
    // centre et rayon : zone d'ombres nettes autour de l'appareil suivi
    maj(cam, t, centre, rayon = 60) {
      TEMPS.value = t; terrain.maj(cam); nuages.maj(cam); arbres.maj(cam); ville?.maj(cam, t); if (cendres) cendres.material.uniforms.uF.value = Math.min(1, Math.max(0, 1 - (cam.position.y - 40) / 90));
      const s = soleil.shadow.camera; if (s.right !== rayon) { s.left = s.bottom = -rayon; s.right = s.top = rayon; s.near = 10; s.far = 900; s.updateProjectionMatrix(); }
      const px = rayon * 2 / 2048; c.copy(centre ?? cam.position); c.set(Math.round(c.x / px) * px, Math.round(c.y / px) * px, Math.round(c.z / px) * px);
      soleil.target.position.copy(c); soleil.position.copy(c).addScaledVector(soleilDir, 450);
    },
  };
}

// Carte vue du ciel, pour le plan et le radar
export function peindreCarte(canvas, monde, L = 512, { cx = 0, cz = 0, etendue = COTE } = {}) {
  const { sol, ville, nom, soleilDir: S } = monde, P = PALETTES[nom], li = BRUIT.lire, m = (p, q, t) => p.map((v, n) => v + (q[n] - v) * t), guerre = nom === 'ville';
  canvas.width = canvas.height = L; const x = canvas.getContext('2d'), im = x.createImageData(L, L);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
    const X = cx + ((i + .5) / L - .5) * etendue, Z = cz + ((j + .5) / L - .5) * etendue, a = Math.min(N - 1, Math.max(0, (X + DEMI) / PAS | 0)), b = Math.min(N - 1, Math.max(0, (Z + DEMI) / PAS | 0)), o = (b * N + a) * 4, h = sol.hauteur(X, Z);
    const nx = sol.A[o] / 127.5 - 1, nz = sol.A[o + 1] / 127.5 - 1, ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)), pente = 1 - ny;
    let c;
    if (h < 0) { const p = Math.exp(h * .09); c = guerre ? [.0044 + .022 * p, .0331 + .03 * p, .0513 + .022 * p] : [.0044 + .06 * p, .0331 + .19 * p, .0513 + .19 * p]; }
    else {
      const g1 = tache(X, Z, 1), g2 = li(X / 150 + .3, Z / 150 + .3, 1), alt = h + (g1 - .5) * 260 + (g2 - .5) * 70, r2 = li(X / 150 + .3, Z / 150 + .3, 0);
      const con = doux(.4, .56, tache(X, Z, 0) * .8 + r2 * .2 + alt / 2100 - .06), feu = m(m(P.erable, P.orange, doux(.35, .55, r2)), P.bouleau, doux(.5, .68, tache(X, Z, 2)));
      c = m(P.herbe, P.foin, doux(.3, .7, g2)); const u = guerre ? urbain(sol.C, X, Z) : 0; c = m(c, m(feu, P.sapin, .25 + .75 * con).map(v => v * .9), doux(.36, .47, g1 * .72 + g2 * .28) * (1 - doux(620, 800, alt)) * (1 - u));
      c = m(c, P.lande, doux(620, 820, alt)); c = m(c, P.granit, doux(.25, .4, pente)); c = m(c, P.neige, doux(820, 1010, alt) * (1 - doux(.4, .62, pente)));
      let l = Math.max(0, nx * S.x + ny * Math.max(.42, S.y) + nz * S.z) * (guerre ? 1 : sol.A[o + 3] / 255) * 2.3 + .62 * sol.A[o + 2] / 255;
      if (u > 0) { c = m(c, [.085, .074, .064], u); const t = ville.bati(X, Z); if (t > .5) { const d = etendue / L, e = ville.bati(X - d, Z) - ville.bati(X + d, Z); c = m([.23, .185, .14], [.40, .31, .22], Math.min(1, t / 34)).map(v => v * (1 + Math.max(-.5, Math.min(.9, e * .05)))); l = 1.35; } const f = ville.feu(X, Z); c = m(c, [1.0, .27, .05], Math.min(.95, f * 1.3)); if (f > .3) l = 1.4; }
      const dB = horsPlateau({ ...sol.C.base, l: 1240, h: 30 }, X - 172 * Math.sin(sol.C.base.a), Z + 172 * Math.cos(sol.C.base.a)); if (dB < 6) c = [.055, .055, .058]; else for (const p of sol.C.pistes) if (horsPlateau({ ...p, l: 880, h: 22 }, X, Z) < 6) { c = [.055, .055, .058]; l = Math.max(l, 1); }
      c = c.map(v => v * l);
    }
    const q = (j * L + i) * 4; for (let n = 0; n < 3; n++) { const v = Math.min(1, Math.max(0, c[n])); im.data[q + n] = 255 * (v < .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055); } im.data[q + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  x.strokeStyle = '#c9b291'; x.lineWidth = Math.max(1, 17 / etendue * L); const pt = ([X, Z]) => [((X - cx) / etendue + .5) * L, ((Z - cz) / etendue + .5) * L];
  for (const p of ville?.ponts ?? []) for (let i = 0; i < p.nT; i++) if (!p.trous.includes(i)) { x.beginPath(); x.moveTo(...pt(p.bout(i))); x.lineTo(...pt(p.bout(i + 1))); x.stroke(); }
}
