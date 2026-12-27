// L'écrasement : l'appareil se rompt en morceaux qui rebondissent, le carburant explose, la terre vole, puis l'épave brûle.
// Chaque morceau est un solide simulé (gravité, traînée, rebonds, frottement), découpé dans le vrai modèle.
import * as THREE from './three.js';
import { BRUIT, TAU, hasard } from './formes.js';
import { construire, anime, matPeau, TEINTES, FICHES } from './appareils.js';
import { creerFeux } from './ville.js';
import { GLSL_AIR, uAIR, eclair, TROUS } from './monde.js';
import { G, tombe } from './physique.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- Découpe ---------- */

const casses = {};
export function matDebris(type) { // la peau de l'appareil, noircie, avec un intérieur sombre et des braises
  const base = matPeau(type), m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .8, side: THREE.DoubleSide }); let braise = { value: 0 }; m.userData.braise = b => { braise = b; };
  m.onBeforeCompile = s => {
    base.onBeforeCompile(s); s.uniforms.uBraise = braise;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBraise;')
      .replace('(.9 + .2 * sale);', `(.9 + .2 * sale);
      float suie = smoothstep(.36, .60, texture2D(uBruit, vOb.zx * .17 + vOb.y * .11).g * .7 + t1 * .35);
      diffuseColor.rgb = gl_FrontFacing ? mix(diffuseColor.rgb, vec3(.020, .017, .016), .12 + .80 * suie) : vec3(.026, .022, .020);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec4 br = texture2D(uBruit, vOb.zx * .37 + vOb.y * .29 + .3); totalEmissiveRadiance += vec3(1.1, .15, .01) * uBraise * smoothstep(.76, .92, br.b * .55 + br.g * .55 + .02) * suie; }');
  };
  m.customProgramCacheKey = () => 'debris'; return m;
}
export function morceler(type, nb = 15) {
  if (casses[type]) return casses[type];
  const g = construire(type), T = [], r = hasard(5); anime(g, .3, 0); if (g.userData.parts.train) g.userData.parts.train.visible = false; g.updateMatrixWorld(true);
  // triangles du modèle, ramenés dans un seul repère. Un sommet : position, normale, couleur, fini.
  const p = V(), n = V(), N3 = new THREE.Matrix3(), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, mi = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const coupe = (A, B, C, k = 0) => { const a = d2(A, B), b = d2(B, C), c = d2(C, A), m = Math.max(a, b, c); if (m < 1.4 || k > 7) { T.push([A, B, C]); return; } const [P, Q, S] = m === a ? [A, B, C] : m === b ? [B, C, A] : [C, A, B], M = mi(P, Q); coupe(P, M, S, k + 1); coupe(M, Q, S, k + 1); };
  g.traverseVisible(o => {
    const a = o.geometry?.attributes; if (!o.isMesh || !a?.fini) return; N3.getNormalMatrix(o.matrixWorld); const verre = o.material !== matPeau(type) && o.material.metalness > 0, S = [];
    for (let i = 0; i < a.position.count; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(a.normal, i).applyMatrix3(N3).normalize(); S.push([p.x, p.y, p.z, n.x, n.y, n.z, ...(verre ? [.012, .016, .02, 0, .3, .1] : [a.color.getX(i), a.color.getY(i), a.color.getZ(i), a.fini.getX(i), a.fini.getY(i), a.fini.getZ(i)])]); }
    for (let i = 0; i < S.length; i += 3) coupe(S[i], S[i + 1], S[i + 2]);
  });
  const M = T.map(([a, b, c]) => [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3)), aire = T.map(([a, b, c]) => { const u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]); return .5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); });
  // points de rupture bien répartis : on part du nez, puis on prend chaque fois le triangle le plus éloigné
  let k = 0; M.forEach((m, i) => { if (m[2] < M[k][2]) k = i; }); const D = new Float32Array(T.length).fill(1e9); let S = [];
  for (let i = 0; i < nb; i++) { S.push(M[k].slice()); let b = -1; for (let j = 0; j < M.length; j++) { D[j] = Math.min(D[j], d2(M[j], S[i])); if (D[j] > b) { b = D[j]; k = j; } } }
  const proche = (m, bruit) => { let b = 1e9, q = 0; for (let i = 0; i < S.length; i++) { let d = Math.sqrt(d2(m, S[i])); if (bruit) d += .32 * Math.sin(m[0] * 3.1 + i * 5) * Math.sin(m[1] * 3.7 + i * 3) + .3 * Math.sin(m[2] * 2.9 + i * 7); if (d < b) { b = d; q = i; } } return q; };
  for (let t = 0; t < 3; t++) { const C = S.map(() => [0, 0, 0, 1e-6]); M.forEach((m, j) => { const c = C[proche(m)]; for (let i = 0; i < 3; i++) c[i] += m[i] * aire[j]; c[3] += aire[j]; }); S = C.map(c => [c[0] / c[3], c[1] / c[3], c[2] / c[3]]); }
  const lots = S.map(() => []); M.forEach((m, j) => lots[proche(m, true)].push(j));
  const morceaux = lots.filter(l => l.length > 3).map(l => {
    const c = [0, 0, 0]; let s = 0; for (const j of l) { for (let i = 0; i < 3; i++) c[i] += M[j][i] * aire[j]; s += aire[j]; } for (let i = 0; i < 3; i++) c[i] /= s;
    const h = [.05, .05, .05], geo = new THREE.BufferGeometry(), A = [[], [], [], []]; for (const j of l) for (const q of T[j]) { for (let i = 0; i < 3; i++) { A[0].push(q[i] - c[i]); h[i] = Math.max(h[i], Math.abs(q[i] - c[i]) * .82); } A[1].push(q[3], q[4], q[5]); A[2].push(q[6], q[7], q[8]); A[3].push(q[9], q[10], q[11]); }
    ['position', 'normal', 'color', 'fini'].forEach((nom, i) => geo.setAttribute(nom, new THREE.Float32BufferAttribute(A[i], 3))); geo.computeBoundingSphere();
    return { geo, c: V(...c), h: V(...h), aire: s };
  });
  return casses[type] = { morceaux, max: Math.max(...morceaux.map(m => m.aire)) };
}

/* ---------- Le lieu de l'écrasement : cratère, fissures, plaques soulevées et débris ---------- */

// Relief autour du point d'impact, en fractions du rayon : cuvette, puis bourrelet de terre rejetée
const relief = (r, creux, levre) => (r < 1 ? -creux * (1 - r ** 2.4) : 0) + levre * Math.exp(-(((r - 1.12) / .30) ** 2)) * (r < 2.4 ? 1 : 0);
const DEMI_NAPPE = 30, DEMI_FISSURE = 24;
let tFissures;
function fissures() { // réseau de craques : branches qui partent du trou, reliées par des arcs
  const L = 1024, k = L / 2 / DEMI_FISSURE, r = hasard(31), c = document.createElement('canvas'); c.width = c.height = L; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, L, L); x.translate(L / 2, L / 2); x.lineCap = x.lineJoin = 'round';
  const T = [], trait = (a, b, d, e, l) => T.push([a, b, d, e, l]), branche = (X, Y, a, l, e, n) => { let s = 0; while (s < l) { const p = 9 + r() * 24; a += (r() - .5) * .95; const U = X + Math.cos(a) * p, W = Y + Math.sin(a) * p; trait(X, Y, U, W, e * (1 - s / l) ** .8 + 1.1); if (n > 0 && s > 14 && r() < .30) branche(U, W, a + (r() < .5 ? -1 : 1) * (.45 + r() * .7), (l - s) * (.35 + r() * .35), e * .62, n - 1); X = U; Y = W; s += p; } };
  const n = 19, B = []; for (let i = 0; i < n; i++) { const a = (i + (r() - .5) * .7) / n * TAU, q = 5.8 * k, d = T.length; branche(Math.cos(a) * q, Math.sin(a) * q, a, (5 + r() * 12.5) * k, 4.5 + r() * 8, 2); B.push(T.slice(d).map(t => [t[2], t[3], Math.hypot(t[2], t[3]) / k])); }
  for (let i = 0; i < n; i++) for (const [q, part] of [[8.6, .85], [10.8, .7], [13.6, .5], [16.5, .35]]) { if (r() > part) continue; const pr = L => L.reduce((m, p) => Math.abs(p[2] - q) < Math.abs(m[2] - q) ? p : m, L[0]), A = pr(B[i]), D = pr(B[(i + 1) % n]); if (!A || !D || Math.abs(A[2] - q) > 1 || Math.abs(D[2] - q) > 1.4 || Math.hypot(A[0] - D[0], A[1] - D[1]) > 9 * k) continue; let X = A[0], Y = A[1]; for (let s = 1; s <= 5; s++) { const u = s / 5, g = s < 5 ? k * .55 : 0, U = A[0] + (D[0] - A[0]) * u + (r() - .5) * 2 * g, W = A[1] + (D[1] - A[1]) * u + (r() - .5) * 2 * g; trait(X, Y, U, W, 1.8 + r() * 2.6); X = U; Y = W; } }
  x.globalCompositeOperation = 'lighter'; for (const [coul, el] of [['#0000ff', 13], ['#ff0000', 0]]) { x.strokeStyle = coul; if (el) x.filter = 'blur(5px)'; else x.filter = 'none'; for (const [a, b, d, e, l] of T) { x.lineWidth = l + el; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
const COINS = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => V(x, y, z)))), r = V(), u = V(), w = V(), J = V(), qr = new THREE.Quaternion(), qt = new THREE.Quaternion(), M4 = new THREE.Matrix4(), teinte = new THREE.Color(), HAUT = V(0, 1, 0);
const NA = 60, ANN = [0, .16, .32, .48, .62, .74, .84, .92, 1, 1.07, 1.15, 1.26, 1.42, 1.62, 1.86, 2.2];
class Site {
  constructor() {
    const g = this.g = new THREE.Group(); this.P = []; this.C = []; this.braise = { value: 0 };
    const geo = new THREE.BufferGeometry(), I = []; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ANN.length * NA * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ANN.length * NA * 3), 3));
    for (let i = 0; i < ANN.length - 1; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA; I.push(a, b, a + NA, b, b + NA, a + NA); } geo.setIndex(I);
    this.cuvette = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide })); this.cuvette.receiveShadow = this.cuvette.castShadow = true;
    // nappe qui épouse le sol : brûlure et fissures
    const n = 30, gn = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2); this.plan = gn.attributes.position.array.slice(); const uv = new Float32Array((n + 1) ** 2 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = this.plan[i * 3]; uv[i * 2 + 1] = this.plan[i * 3 + 2]; } gn.setAttribute('uvB', new THREE.BufferAttribute(uv, 2));
    this.nappe = new THREE.Mesh(gn, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uB: { value: BRUIT.tex }, uF: { value: tFissures ??= fissures() }, uAir: uAIR, uBraise: this.braise, uV: { value: 0 }, uSol: { value: V() }, uLum: { value: 1 }, uR: { value: 0 } },
      vertexShader: 'attribute vec2 uvB; varying vec2 v; varying vec3 vR; void main(){ v = uvB; vec4 p = viewMatrix * vec4(position, 1.); vR = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 v; varying vec3 vR; uniform sampler2D uB, uF; uniform float uBraise, uV, uLum, uR; uniform vec3 uSol; ${GLSL_AIR}
        void main(){ if (length(v) < uR) discard; vec2 q = vec2(v.x * 1.18, v.y - .10); float d = length(q), a = atan(q.y, q.x); vec4 b = texture2D(uB, v * .7 + uV), e = texture2D(uB, v * 2.6 + uV * 3.); float ray = texture2D(uB, vec2(a * .8, uV + d * .06)).r;
          float s = smoothstep(.92, .20, d + (b.r - .5) * .6 + (ray - .5) * .85 + (e.g - .5) * .2); vec3 c = mix(uSol * .34, vec3(.014, .012, .011), smoothstep(.35, .95, s)); float al = s * .86;
          vec2 f = v * ${(DEMI_NAPPE / DEMI_FISSURE / 2).toFixed(4)} + .5; vec4 f0 = texture2D(uF, f), f1 = texture2D(uF, f + SOL.xz * .0026); float bord = clamp(f1.r - f0.r, 0., 1.);
          c = mix(c, uSol * 1.5, bord * .7); al = max(al, bord * .7); c = mix(c, uSol * .22, f0.b * (1. - f0.r) * .55); al = max(al, f0.b * .55); c = mix(c, vec3(.0035, .003, .003), f0.r); al = max(al, f0.r * .98);
          vec3 dE = uAir[12] - cameraPosition - vR; c *= uLum + uAir[13] * .8 / (dot(dE, dE) + 60.); c += vec3(3.2, .52, .05) * uBraise * smoothstep(.60, .78, e.b * .6 + b.g * .5) * smoothstep(.42, .1, d) * (.3 + f0.r);
          gl_FragColor = vec4(brumer(c, vR), al); }` })); this.nappe.frustumCulled = false; this.nappe.renderOrder = 1;
    const inst = (geo, o, n) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, ...o }), n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
    this.plaques = inst(new THREE.CylinderGeometry(1, .86, 1, 5), { color: '#fff' }, 30); this.cailloux = inst(new THREE.IcosahedronGeometry(1, 0), { color: '#fff' }, 130); this.toles = inst(new THREE.CylinderGeometry(1, 1, .07, 4), { color: '#fff', roughness: .5, metalness: .35 }, 90);
    g.add(this.cuvette, this.nappe, this.plaques, this.cailloux, this.toles);
  }
  vide() { this.mat?.dispose(); this.mat = null; for (const o of this.P) this.g.remove(o.M); this.P.length = this.C.length = 0; this.g.parent?.remove(this.g); if (this.trou) this.trou.set(0, 0, 0, 0); this.trou = null; }
  // Creuse le sol au point q. plat : direction de la course
  creuse(monde, q, plat, force, trou) {
    const R = this.R = 6.6 * force, ville = monde.nom === 'ville', H = hasard(Math.random() * 1e6 | 0), f = Array.from({ length: 5 }, () => [H() * TAU, .5 + H()]); this.q = q; this.creux = 4.6 * force; this.levre = .62 * force; this.monde = monde; this.trou = trou; trou.set(q.x, q.z, (R * .99) ** 2, 0);
    const dur = ville || monde.revetu(q.x, q.z), terre = this.terre = ville ? [.155, .122, .092] : [.125, .10, .066], P = this.cuvette.geometry.attributes.position, C = this.cuvette.geometry.attributes.color, onde = a => f.reduce((s, [p, k], i) => s + Math.sin(a * (i + 2) + p) * k / (i + 2), 0);
    ANN.forEach((k, i) => { for (let j = 0; j < NA; j++) { const a = j / NA * TAU, o = onde(a), rr = k * (1 + (k > .3 && k < 1.02 ? .025 : .09) * o * k), x = q.x + Math.cos(a) * rr * R, z = q.z + Math.sin(a) * rr * R, grain = (H() - .5) * (k > .2 && k < 1.9 ? 1 : 0), n = i * NA + j; let y = monde.hauteur(x, z) + this.semelle + relief(k, this.creux, this.levre * Math.max(.12, .75 + .9 * o)) + grain * (k < 1 ? .55 : .34 * Math.min(1, (2.25 - k) / .8)) * force; if (i === ANN.length - 1) y -= .35; P.setXYZ(n, x, y, z);
      const s = k < .55 ? .06 + .16 * k : k < .97 ? .16 + .62 * (k - .55) + .10 * Math.sin(y * 6) : .56 + .16 * (k - 1), v = s * (.72 + .56 * H()); C.setXYZ(n, terre[0] * v, terre[1] * v, terre[2] * v); } }); P.needsUpdate = C.needsUpdate = true; this.cuvette.geometry.computeVertexNormals(); this.cuvette.geometry.computeBoundingSphere();
    const A = this.nappe.geometry.attributes.position, U = this.nappe.material.uniforms; for (let i = 0; i < A.count; i++) { const l = this.plan[i * 3 + 2] * DEMI_NAPPE, t = this.plan[i * 3] * DEMI_NAPPE, x = q.x + plat.x * l - plat.z * t, z = q.z + plat.z * l + plat.x * t; A.setXYZ(i, x, monde.hauteur(x, z) + this.semelle + .20, z); } A.needsUpdate = true; U.uV.value = Math.random() * 7; U.uSol.value.set(...terre); U.uLum.value = ville ? .85 : 1.6; U.uR.value = R * 1.0 / DEMI_NAPPE;
    // plaques de chaussée ou mottes soulevées par le choc, le bord intérieur en l'air
    for (let i = 0; i < 30; i++) { const un = i < 17, a = (un ? i / 17 : (i - 17) / 13) * TAU + (H() - .5) * .3, k = un ? .99 + H() * .26 : 1.42 + H() * .7, x = q.x + Math.cos(a) * k * R, z = q.z + Math.sin(a) * k * R, l = (un ? 1.0 + H() * 1.0 : .7 + H() * .8) * force, pen = un ? .22 + H() * .75 : .05 + H() * .18, y = monde.hauteur(x, z) + this.semelle + relief(k, this.creux, this.levre) * .72 + Math.sin(pen) * l * .45;
      qt.setFromAxisAngle(u.set(-Math.sin(a), 0, Math.cos(a)), -pen).multiply(qr.setFromAxisAngle(HAUT, H() * TAU)); this.plaques.setMatrixAt(i, M4.compose(r.set(x, y, z), qt, w.set(l * (.8 + .5 * H()), (dur ? .30 : .46) * force, l * (.7 + .4 * H())))); const g = .75 + .5 * H(); this.plaques.setColorAt(i, ville ? teinte.setRGB(.185 * g, .162 * g, .138 * g) : dur ? teinte.setRGB(.13 * g, .13 * g, .135 * g) : teinte.setRGB(.085 * g, .078 * g, .036 * g)); }
    this.plaques.instanceMatrix.needsUpdate = this.plaques.instanceColor.needsUpdate = true;
  }
  // Suie et fissures autour d'un engin qui explose sur place, sans creuser
  brule(monde, q, plat, e = .60) {
    const ville = monde.nom === 'ville'; this.q = q; this.R = 3.2; this.creux = this.levre = 0; this.monde = monde; this.trou = null; const terre = this.terre = ville ? [.155, .122, .092] : [.125, .10, .066], A = this.nappe.geometry.attributes.position, U = this.nappe.material.uniforms;
    for (let i = 0; i < A.count; i++) { const l = this.plan[i * 3 + 2] * DEMI_NAPPE * e, t = this.plan[i * 3] * DEMI_NAPPE * e, x = q.x + plat.x * l - plat.z * t, z = q.z + plat.z * l + plat.x * t; A.setXYZ(i, x, monde.hauteur(x, z) + this.semelle + .06, z); } A.needsUpdate = true; U.uV.value = Math.random() * 7; U.uSol.value.set(...terre); U.uLum.value = ville ? .85 : 1.6; U.uR.value = 0;
  }
  sol(x, z) { const y = this.monde.hauteur(x, z) + this.semelle, k = Math.hypot(x - this.q.x, z - this.q.z) / this.R; return k < 2.2 ? y + relief(k, this.creux, this.levre) : y; }
}

/* ---------- Écrasement ---------- */

export class Crash {
  constructor(part, trac, max = 3) { // max : nombre de lieux gardés avant d'effacer le plus ancien
    this.max = max; this.part = part; this.trac = trac; this.sites = []; this.reserve = []; this.E = []; this.t = 0; this.actif = false; this.secousse = 0; this.groupe = new THREE.Group();
    // onde de choc : un anneau d'air comprimé qui file au ras du sol
    this.onde = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float uK; void main(){ float d = length(v); float a = smoothstep(.80, .97, d) * smoothstep(1., .975, d) * (1. - uK) * .55; gl_FragColor = vec4(1., .93, .84, a); }' })); this.onde.renderOrder = 2; this.onde.visible = false;
    this.feux = creerFeux(Array.from({ length: 7 }, () => ({ x: 0, y: -99, z: 0, t: .01 })), .55); this.groupe.add(this.onde, this.feux);
  }
  vide() { this.actif = false; this.secousse = 0; for (const s of this.sites) s.vide(); this.reserve.push(...this.sites.splice(0)); this.E.length = 0; this.groupe.parent?.remove(this.groupe); } // tout effacer
  // Découpe l'appareil et compile les matériaux d'avance, pour que l'image ne saccade pas au moment du choc
  prepare(rendu, monde, cam, type) {
    if (!FICHES[type] || FICHES[type].genre === 'char' || FICHES[type].genre === 'dca') type = 'a10'; const { morceaux } = morceler(type); this.prets ??= new Set(); const cle = monde.nom; if (this.prets.has(cle)) return; this.prets.add(cle);
    if (!this.reserve.length) this.reserve.push(new Site()); const s = this.reserve.at(-1), mat = matDebris(type), M = new THREE.Mesh(morceaux[0].geo, mat); M.castShadow = M.receiveShadow = true; for (const m of [s.plaques, s.cailloux, s.toles]) m.setColorAt(0, teinte.setRGB(0, 0, 0)); s.g.add(M); monde.scene.add(s.g, this.groupe);
    const r = rendu.r, avant = r.getRenderTarget(); r.setRenderTarget(rendu.image); r.compile(monde.scene, cam); r.setRenderTarget(avant); s.g.remove(M); mat.dispose(); monde.scene.remove(s.g, this.groupe);
  }
  suivant() { this.actif = false; this.secousse = 0; this.E.length = 0; this.feux.visible = this.onde.visible = false; for (const s of this.sites) { s.braise.value = 0; for (const o of s.P) o.feu = 0; } } // nouvelle vie : les cratères et les débris restent
  sol(x, z) { return this.eau || (this.air && this.monde.hauteur(x, z) < -.4) ? -14 : this.site.sol(x, z); }
  // Prépare un lieu : le plus ancien des trois est effacé
  lieu(monde, mat) { let s; if (this.sites.length >= this.max) { s = this.sites.shift(); s.vide(); } else s = this.reserve.pop() ?? new Site(); s.semelle = monde.nom === 'ville' ? .15 : 0; this.sites.push(s); this.site = s; s.mat = mat; s.monde = monde; s.pose = 0; monde.scene.add(s.g); mat.userData.braise(s.braise); return s; }

  // g : l'appareil au moment du contact ; v : sa vitesse
  lance(monde, g, v, type) {
    this.suivant(); this.monde = monde; this.actif = true; this.air = false; this.larg = 1; this.jet = 0; this.t = 0; const R = Math.random, h = () => (R() - .5) * 2, part = this.part, e = g.scale.x; monde.scene.add(this.groupe);
    const q = this.q = g.position.clone(), niveau = monde.hauteur(q.x, q.z); this.eau = niveau < -.4; q.y = Math.max(0, niveau); const plat = V(v.x, 0, v.z), vh = plat.length(); plat.divideScalar(vh || 1); this.plat = plat;
    const { morceaux, max } = morceler(type), mat = matDebris(type), force = Math.min(1.25, .62 + v.length() / 380);
    const s = this.lieu(monde, mat);
    s.cuvette.visible = s.nappe.visible = s.plaques.visible = s.cailloux.visible = !this.eau; s.monde = monde; if (!this.eau) s.creuse(monde, q, plat, force, TROUS.value.find(t => t.z === 0) ?? TROUS.value[0]);
    // morceaux : le choc absorbe l'essentiel de la vitesse, l'explosion disperse le reste. La moitié retombe près du trou.
    morceaux.forEach((m, i) => {
      const M = new THREE.Mesh(m.geo, mat), lourd = m.aire / max, pres = i % 2 ? .42 : 1; M.castShadow = M.receiveShadow = true; M.scale.setScalar(e); M.quaternion.copy(g.quaternion); M.position.copy(m.c).applyMatrix4(g.matrixWorld);
      const l = M.position.clone().sub(q); l.y = 0; l.normalize().multiplyScalar(.7).add(V(h(), 0, h()).multiplyScalar(.6)); M.position.y = Math.max(M.position.y, q.y + 1.4 + R());
      const vit = plat.clone().multiplyScalar(vh * (.03 + .15 * R()) * pres).addScaledVector(l, (7 + 19 * R()) * (1.15 - .6 * lourd) * force * pres); vit.y = (7 + 25 * R() ** 1.3) * (1.2 - .6 * lourd) * force * (.35 + .65 * pres); if (this.eau) vit.multiplyScalar(.5);
      const demi = m.h.clone().multiplyScalar(e); s.P.push({ M, v: vit, w: V(h(), h(), h()).multiplyScalar(4 + 9 * (1 - lourd)), h: demi, I: .4 * demi.lengthSq(), vt: 42 + 70 * lourd, feu: R() < .7 && !this.eau ? 2 + R() * 4 : 0, n: 0, calme: 0 }); s.g.add(M);
    });
    const sol = q.y + .3, en = (a, k) => ({ x: q.x + Math.cos(a) * k, y: sol + R() * 2, z: q.z + Math.sin(a) * k });
    // cailloux et tôles : tout reste au sol
    const T = TEINTES[type], [tr, tg, tb] = s.terre ?? [.15, .12, .09]; for (let i = 0; i < 220; i++) { const tole = i >= 130, a = R() * TAU, k = R(), d = 4 + (tole ? 22 : 28) * k; s.C.push({ m: tole ? s.toles : s.cailloux, i: tole ? i - 130 : i, p: V(...Object.values(en(a, 2 + 4 * R()))), v: V(Math.cos(a) * d + plat.x * vh * .14 * R(), 9 + 29 * (1 - k * .6) * R() ** .6, Math.sin(a) * d + plat.z * vh * .14 * R()), t: tole ? .16 + .62 * R() ** 2.2 : .07 + .46 * R() ** 3.2, tole, a: R() * TAU, b: R() * TAU, w: h() * 12, vt: tole ? 24 : 55 });
      if (tole) s.toles.setColorAt(i - 130, R() < .28 ? teinte.setRGB(.025, .022, .02) : teinte.set(T[R() * 3 | 0]).multiplyScalar(.7 + .5 * R())); else { const g = .55 + .9 * R(); s.cailloux.setColorAt(i, teinte.setRGB(tr * g, tg * g, tb * g)); } } s.toles.instanceColor.needsUpdate = s.cailloux.instanceColor.needsUpdate = true; s.toles.visible = !this.eau; s.pose = 0;
    if (this.eau) { // gerbe d'eau, puis une petite nappe de carburant en feu
      for (let i = 0; i < 74; i++) { const a = R() * TAU, k = R(), d = 2 + 13 * k, y = (16 + 38 * (1 - k * .75) * R() ** .4) * force; part.un(en(a, 2), { x: Math.cos(a) * d + plat.x * vh * .06, y, z: Math.sin(a) * d + plat.z * vh * .06 }, 3.2 + R() * 2.4, [1.6, 7.5], [[.62, .60, .60], [.74, .70, .70]], { a: .62, frein: .16, monte: -G, fige: .4, haut: .5, age: -R() * .14 }); }
      for (let i = 0; i < 40; i++) { const a = (i + R()) / 40 * TAU, d = 19 + 17 * R(); part.un(en(a, 4), { x: Math.cos(a) * d, y: 1.2, z: Math.sin(a) * d }, 3 + R() * 2.4, [2.4, 11], [[.66, .63, .62], [.74, .70, .70]], { a: .42, frein: 1.5, fige: .2, haut: .72 }); }
    } else {
      part.terre(q, 1.45 * force, { x: plat.x * vh * .13, z: plat.z * vh * .13 });
      this.foyers = Array.from({ length: 7 }, (_, i) => { const a = R() * TAU, k = i ? (i < 4 ? .55 : 1.7) * R() : 0, x = q.x + Math.cos(a) * k * s.R, z = q.z + Math.sin(a) * k * s.R; return { x, z, y: s.sol(x, z) - .45, t: i ? 2.6 + R() * 2.8 : 7.5 }; });
    }
    this.onde.visible = this.feux.visible = !this.eau;
    // carburant : la boule de feu est chassée vers l'avant
    const nf = this.eau ? 12 : 44; for (let i = 0; i < nf; i++) { const a = R() * TAU, d = (4 + 22 * R()) * force, av = vh * (.03 + .19 * R()); part.un({ x: q.x + plat.x * R() * 12 + h() * 4, y: sol + 1 + R() * 4, z: q.z + plat.z * R() * 12 + h() * 4 }, { x: plat.x * av + Math.cos(a) * d, y: (5 + 27 * R()) * force, z: plat.z * av + Math.sin(a) * d }, 1.7 + R() * 2.1, [3.4 + R() * 2, (12 + R() * 9) * force], [[.030, .026, .024], [.10, .09, .087]], { temp: 1, froid: 1.55 + R() * .9, frein: 1.55, monte: 5.5, a: .97, age: -R() * .07, fige: sol, haut: .72 }); }
    for (let i = 0; i < (this.eau ? 8 : 22); i++) { const a = R() * TAU, d = 4 + 13 * R(); part.un(en(a, 4 * R()), { x: Math.cos(a) * d + plat.x * vh * .08, y: 9 + 17 * R(), z: Math.sin(a) * d + plat.z * vh * .08 }, 4 + R() * 4, [5, 20], [[.024, .021, .020], [.10, .09, .087]], { a: .84, frein: .70, monte: 3.6, age: -.15 - R() * .7, fige: sol, haut: .75 }); }
    part.un({ x: q.x, y: sol + 9, z: q.z }, V(), .15, [16, 36], [[11, 8, 5], [6, 2.4, .6]], { feu: 1 });
    for (let i = 0; i < (this.eau ? 24 : 120); i++) { const a = R() * TAU, d = 8 + 44 * R(); this.E.push({ p: V(q.x, sol + 1, q.z), v: V(Math.cos(a) * d + plat.x * vh * .2, 8 + 42 * R(), Math.sin(a) * d + plat.z * vh * .2), t: 0, vie: .9 + R() * 2.6 }); }
    eclair.allume({ x: q.x, y: sol + 11, z: q.z }, 38000 * force, [1, .46, .15], 4); this.secousse = 1; this.suite = this.eau ? [] : [.45, 1.15, 2.3]; this.f = this.s = 0;
  }
  // Tôles et cailloux qui volent, puis restent au sol. n : [cailloux, tôles]
  eclats(s, q, type, [nc, nt], vite, haut) {
    const R = Math.random, T = TEINTES[type], [a0, b0, c0] = s.terre ?? [.15, .12, .09];
    for (let i = 0; i < 130 + 90; i++) { const tole = i >= 130, k = tole ? i - 130 : i; if (k >= (tole ? nt : nc)) { (tole ? s.toles : s.cailloux).setMatrixAt(k, M4.makeScale(0, 0, 0)); continue; } const a = R() * TAU, u = R(), d = vite * (.25 + .75 * u);
      s.C.push({ m: tole ? s.toles : s.cailloux, i: k, p: V(q.x + Math.cos(a) * 1.6, q.y + .6 + R(), q.z + Math.sin(a) * 1.6), v: V(Math.cos(a) * d, haut * (.25 + .75 * (1 - u * .6) * R() ** .6), Math.sin(a) * d), t: tole ? .10 + .42 * R() ** 2.4 : .05 + .22 * R() ** 2.6, tole, a: R() * TAU, b: R() * TAU, w: (R() - .5) * 24, vt: tole ? 24 : 55 });
      if (tole) s.toles.setColorAt(k, R() < .4 ? teinte.setRGB(.025, .022, .02) : teinte.set(T[R() * 3 | 0]).multiplyScalar(.6 + .5 * R())); else { const g = .55 + .9 * R(); s.cailloux.setColorAt(k, teinte.setRGB(a0 * g, b0 * g, c0 * g)); } }
    s.toles.instanceColor.needsUpdate = s.cailloux.instanceColor.needsUpdate = s.toles.instanceMatrix.needsUpdate = s.cailloux.instanceMatrix.needsUpdate = true;
  }
  // Engin au sol percé : les munitions explosent, la tourelle saute, la caisse brûle sur place. plat : direction du tir reçu
  detruit(monde, g, type, plat) {
    this.suivant(); this.monde = monde; this.actif = true; this.air = this.eau = false; this.larg = .2; this.t = 0; const R = Math.random, h = () => (R() - .5) * 2, part = this.part; monde.scene.add(this.groupe);
    const q = this.q = g.position.clone(); this.plat = plat = V(plat.x, 0, plat.z).normalize(); const mat = matDebris(type), s = this.lieu(monde, mat); s.cuvette.visible = s.plaques.visible = false; s.nappe.visible = s.cailloux.visible = s.toles.visible = true; s.brule(monde, q, plat);
    const c = construire(type), P = c.userData.parts, A = g.userData.parts; c.traverse(o => { if (!o.isMesh) return; if (o.name === 'marques' || o.material.isShaderMaterial) o.visible = false; else o.material = mat; });
    c.position.copy(g.position); c.quaternion.copy(g.quaternion); c.scale.copy(g.scale); P.tourelle.rotation.y = A.tourelle.rotation.y; P.canon.rotation.x = A.canon.rotation.x - .05; c.updateMatrixWorld(true); s.g.add(c); s.P.push({ M: c, fixe: true, calme: 1, feu: 0 });
    // la tourelle : un solide de plusieurs tonnes, canon compris
    const t = P.tourelle, M = new THREE.Group(), [hx, hy, hz, L] = { m24: [.95, .42, 1.25, 2.9], tiger: [1.0, .44, 1.25, 5.1], leclerc: [1.45, .48, 2.2, 6.2], gepard: [1.5, .75, 1.6, 4.4], tunguska: [1.7, .75, 1.8, 4.1] }[type], cg = V(0, hy + .02, .3); t.matrixWorld.decompose(M.position, M.quaternion, M.scale); M.position.add(cg.clone().applyQuaternion(M.quaternion)); t.removeFromParent(); t.position.copy(cg).negate(); t.rotation.set(0, 0, 0); M.add(t); s.g.add(M);
    const pts = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => V(x * hx * .9, y * hy, z * hz - .2)))); pts.push(V(0, 0, -L)); const cote = V(-plat.z, 0, plat.x).multiplyScalar(R() < .5 ? -1 : 1), v = V(0, 13.5 + 2.5 * R(), 0).addScaledVector(plat, 1.5 + 1.5 * R()).addScaledVector(cote, 2.2 + 1.4 * R());
    s.P.push({ M, v, w: V(1.1 + h() * .6, h() * .9, 1.3 * (R() < .5 ? -1 : 1)), h: V(hx, hy, hz), pts, I: .4 * (hx * hx + hz * hz), vt: 110, feu: 7, n: 0, calme: 0 });
    this.eclats(s, q, type, [70, 60], 17, 21);
    const f = V(0, 0, -1).applyQuaternion(g.quaternion), sol = q.y; this.foyers = [[0, 1.55, .1, 3.9], [.3, 1.5, 1.7, 3.1], [-.5, 1.45, 1.4, 2.4], [1.9, .1, -1, 1.7], [-2.1, .1, .6, 1.9], [1.2, .1, 3.4, 1.5], [-1.4, .1, -3, 1.2]].map(([a, b, d, e]) => ({ x: q.x - f.z * a - f.x * d, y: sol + b, z: q.z + f.x * a - f.z * d, t: e }));
    this.onde.visible = this.feux.visible = true; this.jet = 1.7; const p = { x: q.x, y: sol + 2.1, z: q.z };
    part.explosion(p, .85); part.terre({ x: q.x, y: sol, z: q.z }, .30); part.un(p, V(), .13, [5, 12], [[11, 8, 5], [6, 2.4, .6]], { feu: 1 });
    for (let i = 0; i < 26; i++) { const a = R() * TAU, d = 2 + 9 * R(); part.un({ x: p.x + Math.cos(a), y: sol + .6 + R(), z: p.z + Math.sin(a) }, { x: Math.cos(a) * d, y: 3 + 13 * R(), z: Math.sin(a) * d }, 1.3 + R() * 1.5, [1.4, 6.5 + R() * 3], [[.030, .026, .024], [.10, .09, .087]], { temp: 1, froid: 1.7 + R(), frein: 1.8, monte: 4.5, a: .95, fige: sol + .2, haut: .7 }); }
    for (let i = 0; i < 70; i++) { const a = R() * TAU, d = 4 + 20 * R(); this.E.push({ p: V(q.x, sol + 1.8, q.z), v: V(Math.cos(a) * d, 7 + 22 * R(), Math.sin(a) * d), t: 0, vie: .8 + R() * 2 }); }
    eclair.allume({ x: q.x, y: sol + 5, z: q.z }, 9000, [1, .48, .16], 3.4); this.secousse = .55; this.suite = [.55, 1.5, 3.1]; this.f = this.s = 0;
  }
  // Appareil qui explose en vol : les morceaux gardent son élan et retombent en brûlant
  eclate(monde, g, v, type) {
    this.suivant(); this.monde = monde; this.actif = true; this.eau = false; this.air = true; this.larg = 1; this.jet = 0; this.t = 0; const R = Math.random, h = () => (R() - .5) * 2, part = this.part, e = g.scale.x; monde.scene.add(this.groupe);
    const q = this.q = g.position.clone(), { morceaux, max } = morceler(type), mat = matDebris(type), s = this.lieu(monde, mat); this.plat = V(v.x, 0, v.z).normalize(); s.cuvette.visible = s.plaques.visible = s.nappe.visible = s.cailloux.visible = s.toles.visible = false; s.q = q; s.R = 1; s.creux = s.levre = 0;
    for (const m of morceaux) { const M = new THREE.Mesh(m.geo, mat), lourd = m.aire / max; M.castShadow = M.receiveShadow = true; M.scale.setScalar(e); M.quaternion.copy(g.quaternion); M.position.copy(m.c).applyMatrix4(g.matrixWorld); const l = M.position.clone().sub(q).normalize(), demi = m.h.clone().multiplyScalar(e);
      s.P.push({ M, v: v.clone().multiplyScalar(.62 + .3 * R()).addScaledVector(l, 8 + 15 * R()).add(V(h() * 9, h() * 8 + 4, h() * 9)), w: V(h(), h(), h()).multiplyScalar(3 + 7 * (1 - lourd)), h: demi, I: .4 * demi.lengthSq(), vt: 45 + 60 * lourd, feu: R() < .8 ? 5 + R() * 5 : 0, n: 0, calme: 0 }); s.g.add(M); }
    part.explosion(q, 2.1, { x: v.x * .3, y: v.y * .3, z: v.z * .3 }); part.explosion(q.clone().addScaledVector(v, .04), 1.4, { x: v.x * .5, y: v.y * .5, z: v.z * .5 });
    for (let i = 0; i < 80; i++) this.E.push({ p: q.clone(), v: v.clone().multiplyScalar(.5).add(V(h() * 45, h() * 38 + 8, h() * 45)), t: 0, vie: .8 + R() * 2 }); eclair.allume(q, 42000, [1, .5, .18], 4); this.secousse = .25; this.suite = []; this.f = this.s = 0;
  }
  corps(o, dt) { // un morceau : chute, puis chocs de ses huit coins contre le sol
    const p = o.M.position, q = o.M.quaternion; if (o.calme > .5) return; const avant = p.x, av2 = p.z; tombe(p, o.v, dt, o.vt);
    if (p.y < 0 && (this.eau || (this.air && this.monde.hauteur(p.x, p.z) < -.4))) { o.v.multiplyScalar(Math.exp(-3.5 * dt)); o.v.y += (G - 1.6) * dt; o.w.multiplyScalar(Math.exp(-2.5 * dt)); if (!o.n++) for (let i = 0; i < 7; i++) this.part.un({ x: p.x, y: .4, z: p.z }, { x: (Math.random() - .5) * 9, y: 8 + Math.random() * 11, z: (Math.random() - .5) * 9 }, 1.6, [.8, 3.4], [[.66, .63, .62], [.76, .72, .72]], { a: .6, monte: -G, fige: .3 }); }
    const mur = this.monde.ville?.bati(p.x, p.z) ?? 0; if (mur > 2 && p.y < this.monde.hauteur(p.x, p.z) + mur * .8 && !(this.monde.ville.bati(avant, av2) > 2)) { p.x = avant; p.z = av2; o.v.x *= -.22; o.v.z *= -.22; o.w.multiplyScalar(.7); }
    qr.set(o.w.x * dt / 2, o.w.y * dt / 2, o.w.z * dt / 2, 0).multiply(q); q.set(q.x + qr.x, q.y + qr.y, q.z + qr.z, q.w + qr.w).normalize();
    let fond = 0, touche = 0;
    for (const c of o.pts ?? COINS) {
      if (o.pts) r.copy(c).applyQuaternion(q); else r.set(c.x * o.h.x, c.y * o.h.y, c.z * o.h.z).applyQuaternion(q); const y = p.y + r.y - this.sol(p.x + r.x, p.z + r.z); if (y >= 0) continue; fond = Math.min(fond, y); touche++;
      u.copy(o.w).cross(r).add(o.v); if (u.y >= 0) continue;
      const jn = -(1 + (u.y < -4 ? .27 : 0)) * u.y / (1 + (r.x * r.x + r.z * r.z) / o.I), ut = Math.hypot(u.x, u.z) || 1e-6, jt = Math.min(.62 * jn, ut / (1 + r.lengthSq() / o.I)); J.set(-u.x / ut * jt, jn, -u.z / ut * jt); o.v.add(J); o.w.add(w.copy(r).cross(J).divideScalar(o.I));
      if (u.y < -7 && !this.eau && Math.random() < .5) this.part.un({ x: p.x + r.x, y: this.sol(p.x, p.z) + .4, z: p.z + r.z }, { x: o.v.x * .3, y: 3, z: o.v.z * .3 }, 1.5 + Math.random(), [1, 5], [[.19, .15, .115], [.27, .225, .185]], { a: .5, frein: 1.4, monte: .3 });
    }
    if (touche) { p.y -= fond * .7; const f = Math.exp(-2.2 * dt); o.w.multiplyScalar(f); o.calme = o.v.lengthSq() < .35 && o.w.lengthSq() < .2 && touche > 1 ? o.calme + dt : 0; }
  }
  maj(dt) {
    if (!this.actif) return; this.t += dt; const { t, part, q, plat, site: s } = this, R = Math.random; this.secousse = Math.exp(-t * 2.1);
    const n = Math.max(1, Math.ceil(dt / .0085)); for (let i = 0; i < n; i++) for (const o of s.P) if (!o.fixe) this.corps(o, dt / n);
    for (const o of s.P) if (o.feu > t) { const vol = o.v.lengthSq() > 40; o.f = (o.f ?? 0) + dt * (vol ? 34 : 8); while (o.f > 1) { o.f--; const p = o.M.position, k = R() * dt; part.un({ x: p.x - o.v.x * k + (R() - .5) * o.h.x, y: p.y - o.v.y * k + .3, z: p.z - o.v.z * k + (R() - .5) * o.h.z }, { x: o.v.x * .25, y: o.v.y * .25 + 1.6, z: o.v.z * .25 }, vol ? 1.2 + R() * 1.6 : 1.6 + R() * 1.4, vol ? [.8, 3.6] : [.7, 2.7], [[.030, .026, .024], [.13, .118, .114]], { temp: .9, froid: vol ? 3 : 2.6, a: .75, frein: .9, monte: 1.8, fige: q.y + .3, haut: .7 }); } }
    if (!this.eau && s.pose < s.C.length) { s.pose = 0; for (const c of s.C) { if (c.repos) { s.pose++; if (c.repos > 1) continue; c.repos = 2; } else { tombe(c.p, c.v, dt, c.vt); c.a += c.w * dt; const y = this.sol(c.p.x, c.p.z) + (c.tole ? .05 : c.t * .4); if (c.p.y < y) { c.p.y = y; if (c.v.y > -3) c.repos = 1; c.v.y *= -.28; c.v.x *= .5; c.v.z *= .5; c.w *= .6; } }
      if (c.tole && c.repos) M4.makeRotationFromEuler(new THREE.Euler((c.b % .5) - .25, c.b, (c.a % .4) - .2)); else M4.makeRotationFromEuler(new THREE.Euler(c.a, c.b, c.a * .7)); M4.scale(c.tole ? u.set(c.t * 1.5, c.t, c.t * .8) : u.set(c.t, c.t * .6, c.t * 1.3)).setPosition(c.p); c.m.setMatrixAt(c.i, M4); } s.toles.instanceMatrix.needsUpdate = s.cailloux.instanceMatrix.needsUpdate = true; }
    for (let i = this.E.length - 1; i >= 0; i--) { const e = this.E[i]; e.t += dt; if (e.t > e.vie) { this.E.splice(i, 1); continue; } tombe(e.p, e.v, dt, 38); const y = this.sol(e.p.x, e.p.z) + .1; if (e.p.y < y) { e.p.y = y; e.v.y *= -.35; e.v.x *= .6; e.v.z *= .6; } const k = (1 - e.t / e.vie) ** .7; this.trac.trait(r.copy(e.p).addScaledVector(e.v, -.03), e.p, .10, [11 * k, 4.6 * k * k, 1.1 * k * k]); }
    const ko = Math.min(1, t / .42); this.onde.material.uniforms.uK.value = ko; this.onde.visible = !this.eau && ko < 1; this.onde.visible &&= !this.air; this.onde.position.set(q.x, q.y + (this.larg < 1 ? 1 : 2.5), q.z); this.onde.scale.setScalar((6 + 120 * (1 - (1 - ko) ** 1.7)) * (this.larg < 1 ? .42 : 1));
    if (this.jet > t) { this.j = (this.j ?? 0) + dt * 60; while (this.j > 1) { this.j--; const k = 1 - t / this.jet; part.un({ x: q.x + (R() - .5) * .9, y: q.y + 1.7, z: q.z + (R() - .5) * .9 }, { x: (R() - .5) * 3, y: (11 + 13 * R()) * (.45 + .55 * k), z: (R() - .5) * 3 }, .55 + R() * .6, [.8, 3.1], [[.030, .026, .024], [.10, .09, .087]], { temp: 1.15, froid: 1.5, frein: 1.3, monte: 3, a: .9 }); } eclair.allume({ x: q.x, y: q.y + 5, z: q.z }, 5200 * (1 - t / this.jet), [1, .5, .17], 6); } // les poudres brûlent en jet par le trou de la tourelle
    if (this.suite.length && t > this.suite[0]) { this.suite.shift(); const l = this.larg, p = { x: q.x + (plat.x * 5 + (R() - .5) * 13) * l, y: q.y + 2 + R() * 3 * l, z: q.z + (plat.z * 5 + (R() - .5) * 13) * l }; part.explosion(p, (.75 + R() * .45) * (l < 1 ? .5 : 1)); eclair.allume({ x: p.x, y: p.y + 4, z: p.z }, l < 1 ? 5000 : 17000, [1, .5, .18], 5); this.secousse = Math.max(this.secousse, l < 1 ? .12 : .3); }
    if (this.eau || this.air) return;
    // l'épave brûle, puis le feu baisse et laisse voir le trou, les fissures et les débris
    const baisse = 1 - .55 * Math.min(1, Math.max(0, (t - 4) / 5)), pousse = Math.min(1, Math.max(0, t - .5) / 1.4) * baisse, F = this.feux.geometry.attributes.ia, N = this.foyers.length; s.braise.value = Math.min(1, t * 2) * Math.max(.15, 1 - t / 13);
    this.foyers.forEach((f, i) => { const k = f.t * pousse * (.92 + .08 * Math.sin(t * 7 + i)); F.setXYZW(i, f.x, f.y, f.z, Math.max(.01, k)); F.setXYZW(i + N, f.x, f.y - k * .9, f.z, Math.max(.01, k * 3.2)); }); F.needsUpdate = true;
    eclair.allume({ x: q.x, y: q.y + (this.larg < 1 ? 3.4 : 6), z: q.z }, (this.larg < 1 ? 620 : 3300) * pousse * (.85 + .15 * Math.sin(t * 13) * Math.sin(t * 7.7)), [1, .40, .09], 5);
    this.s += dt * 8 * pousse; while (this.s > 1) { this.s--; const f = this.foyers[R() * 4 | 0]; part.un({ x: f.x + (R() - .5) * 3, y: f.y + f.t * .8, z: f.z + (R() - .5) * 3 }, { x: 1.5, y: 7 + R() * 3, z: -.6 }, 6 + R() * 3, this.larg < 1 ? [1.0, 7.5] : [2.2, 14], [[.022, .019, .018], [.10, .09, .087]], { temp: .5, froid: 7, a: .78, frein: .10, monte: .6 }); }
  }
  // Décalage de la caméra pendant la secousse
  tremble(t, a = 1.5) { const k = this.secousse ** 1.3 * a; return V(k * Math.sin(t * 47) * Math.sin(t * 13), k * Math.sin(t * 53 + 1), k * Math.sin(t * 41 + 2) * Math.sin(t * 17)); }
}
