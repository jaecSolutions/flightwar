// Effets : fumée, feu, étincelles, traçantes et traînées de condensation.
import * as THREE from './three.js';
import { BRUIT, TAU } from './formes.js';
import { GLSL_AIR, uAIR } from './monde.js';
import { G } from './physique.js';

const MELANGE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
const attr = (g, n, max, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };

// Une seule réserve de particules. `feu` : 1 = lumière pure (additif), 0 = fumée opaque.
// `temp` : boule de feu qui refroidit. La température, creusée par le bruit, passe du blanc au rouge puis à la suie.
const SUIE = [[.030, .026, .024], [.115, .104, .10]], TERRE = [[.085, .062, .044], [.22, .175, .135]];
export class Particules {
  constructor(scene, max = 2600) {
    this.max = max; this.L = []; const g = this.g = quad();
    this.A = attr(g, 'ia', max, 4); this.B = attr(g, 'ib', max, 4); this.C = attr(g, 'ic', max, 3);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MELANGE, uniforms: { uB: { value: BRUIT.tex }, uAir: uAIR },
      vertexShader: `attribute vec4 ia, ib; attribute vec3 ic; varying vec2 v; varying vec4 vC; varying vec3 vI, vR; void main(){ v = position.xy; vC = ib; vI = ic; vec4 p = viewMatrix * vec4(ia.xyz, 1.);
        float c = cos(ic.x), s = sin(ic.x); p.xy += mat2(c, s, -s, c) * position.xy * ia.w; vR = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 v; varying vec4 vC; varying vec3 vI, vR; uniform sampler2D uB; ${GLSL_AIR}
        void main(){ float d = length(v); if (d > 1.) discard; vec4 b = texture2D(uB, v * .2 + vI.z * 5.), e = texture2D(uB, v * .6 + vI.z * 9.); float n = (b.r - .5) * 1.1 + (e.g - .5) * .5;
          float a = smoothstep(1., .25, d - n * .7 * (1. - (vI.y > 1.5 ? 0. : vI.y) * .5)) * smoothstep(1., .8, d) * vC.a * smoothstep(1.5, 11., length(vR));
          float c = cos(vI.x), s = sin(vI.x); vec2 q = mat2(c, s, -s, c) * v; vec3 nn = normalize(vec3(q + (b.gb - .5), sqrt(max(0., 1. - d * d)))) * mat3(viewMatrix);
          float l = .5 + .62 * clamp(dot(nn, SOL) * .7 + .4, 0., 1.); vec3 dE = uAir[12] - cameraPosition - vR, ec = uAir[13] * (.35 + .65 * max(0., dot(nn, normalize(dE)))) / (dot(dE, dE) + 160.);
          vec3 fum = brumer(vC.rgb * (l * vec3(1.12, 1.02, .94) + ec / (1. + ec * .32)), vR);
          if (vI.y > 1.5) { float T = vI.y - 2., g = texture2D(uB, v * 1.35 + vI.z * 3.).b, q = T * 1.45 - .16 + (b.r * .55 + e.g * .55 + g * .35 - .72) * (.75 + 1.2 * T) - d * .22;
            vec3 fe = mix(vec3(.85, .07, .008), vec3(3.4, .80, .085), smoothstep(.16, .52, q)); fe = mix(fe, vec3(6.2, 3.0, .75), smoothstep(.62, 1.12, q)); float f = smoothstep(.05, .30, q);
            gl_FragColor = vec4(mix(fum, fe, f) * a, a * mix(1., .78, f)); return; }
          vec3 col = mix(fum, vC.rgb * (.55 + .9 * smoothstep(.75, 0., d)), vI.y); gl_FragColor = vec4(col * a, a * (1. - vI.y)); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 5; scene.add(this.m);
  }
  // p, v : position et vitesse ; t : [taille au départ, à la fin] ; c : [couleur au départ, à la fin]
  un(p, v, vie, t, c, { a = 1, feu = 0, frein = .6, monte = 0, age = 0, temp = 0, froid = 1.9, fige = 0, haut = 0 } = {}) {
    if (this.L.length >= this.max) this.L.shift();
    this.L.push({ x: p.x, y: p.y, z: p.z, vx: v.x ?? 0, vy: v.y ?? 0, vz: v.z ?? 0, vie, age, t, c, a, feu, frein, monte, temp, froid, sol: fige, haut, r: Math.random() * TAU, w: (Math.random() - .5) * .8, s: Math.random() });
  }
  maj(dt, cam) {
    const L = this.L, c = cam.position; let n = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.age += dt; if (q.age >= q.vie) { L.splice(i, 1); continue; } if (q.age < 0) { q.d = 0; continue; } // pas encore née
      const f = Math.exp(-q.frein * dt); q.vx *= f; q.vy = q.vy * f + q.monte * dt; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.w * dt; if (q.sol) { const k = 1 - q.age / q.vie, bas = q.sol + q.haut * (q.t[0] + (q.t[1] - q.t[0]) * (1 - k * k)); if (q.y < bas) { q.y = bas; if (q.haut) q.vy = Math.max(q.vy, 0); else { q.vy = 0; q.vx *= .9; q.vz *= .9; } } } // posée sur le sol sans le traverser
      q.d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2;
    }
    L.sort((a, b) => b.d - a.d);
    for (const q of L) {
      if (q.age < 0) continue;
      const k = q.age / q.vie, e = 1 - (1 - k) ** 2, m = (a, b) => a + (b - a) * k, fondu = Math.min(1, q.age * 14) * (1 - k) ** .8;
      this.A.setXYZW(n, q.x, q.y, q.z, q.t[0] + (q.t[1] - q.t[0]) * e); this.B.setXYZW(n, m(q.c[0][0], q.c[1][0]), m(q.c[0][1], q.c[1][1]), m(q.c[0][2], q.c[1][2]), q.a * fondu); this.C.setXYZ(n++, q.r, q.temp ? 2 + q.temp * Math.max(0, 1 - k * q.froid) ** .85 : q.feu * (1 - k * .5), q.s);
    }
    this.g.instanceCount = n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
  }
  fumee(p, v, e = 1, noir = .5) { const g = .30 - .26 * noir; this.un(p, { x: v.x * .12 + (Math.random() - .5) * 3, y: v.y * .12 + (Math.random() - .5) * 3, z: v.z * .12 + (Math.random() - .5) * 3 }, 1.6 + Math.random() * 1.5, [1.1 * e, 5.6 * e], [[g, g, g * 1.05], [g + .16, g + .16, g + .18]], { a: .62, monte: 1.5 }); }
  flammeche(p, v, e = 1) { this.un(p, { x: v.x * .5 + (Math.random() - .5) * 4, y: v.y * .5 + (Math.random() - .5) * 4 + 1, z: v.z * .5 + (Math.random() - .5) * 4 }, .5 + Math.random() * .45, [1.0 * e, 2.0 * e], SUIE, { temp: 1.1, froid: 1.25, a: .95, frein: 1.4 }); }
  // Explosion en l'air. Les éclats retombent avec la vraie gravité.
  explosion(p, e = 1, v = { x: 0, y: 0, z: 0 }) {
    const h = () => (Math.random() - .5) * 2, bas = Math.max(.01, p.y - 6 * e); this.un(p, v, .16, [6 * e, 15 * e], [[8, 5.6, 3], [4, 1.5, .4]], { feu: 1 });
    for (let i = 0; i < 15; i++) this.un(p, { x: v.x * .4 + h() * 27 * e, y: v.y * .4 + h() * 25 * e + 6, z: v.z * .4 + h() * 27 * e }, .9 + Math.random() * 1.1, [2.6 * e, 9.5 * e], SUIE, { temp: 1, frein: 2.6, monte: 5, a: .95 });
    for (let i = 0; i < 13; i++) this.un(p, { x: v.x * .3 + h() * 19 * e, y: v.y * .3 + h() * 17 * e + 7, z: v.z * .3 + h() * 19 * e }, 2.6 + Math.random() * 2.6, [4 * e, 17 * e], SUIE, { a: .78, frein: 1.8, monte: 3.2, age: -.22 - Math.random() * .35 });
    for (let i = 0; i < 24; i++) this.un(p, { x: v.x * .5 + h() * 62, y: v.y * .5 + h() * 52 + 16, z: v.z * .5 + h() * 62 }, .9 + Math.random() * 1.4, [.5 * e, .16 * e], [[10, 5.5, 1.8], [4, 1, .1]], { feu: 1, frein: .35, monte: -G });
  }
  // Terre arrachée par un impact : jets qui montent et retombent, puis poussière au ras du sol
  terre(p, e = 1, av = { x: 0, z: 0 }) {
    const R = Math.random, sol = p.y + .4;
    for (let i = 0; i < 46; i++) { const a = R() * TAU, k = R(), s = (3 + 15 * k) * e ** .5, y = (11 + 25 * (1 - k) * R() ** .5) * e ** .5; this.un({ x: p.x + Math.cos(a) * 2 * e, y: sol, z: p.z + Math.sin(a) * 2 * e }, { x: Math.cos(a) * s + av.x * (.2 + R() * .8), y, z: Math.sin(a) * s + av.z * (.2 + R() * .8) }, 2.2 + R() * 2, [.9 * e, 4.2 * e], TERRE, { a: .85, frein: .18, monte: -G, fige: sol, age: -R() * .12 }); }
    for (let i = 0; i < 34; i++) { const a = (i + R()) / 34 * TAU, s = (24 + 20 * R()) * e ** .5; this.un({ x: p.x + Math.cos(a) * 3 * e, y: sol + R() * 1.5, z: p.z + Math.sin(a) * 3 * e }, { x: Math.cos(a) * s + av.x * .4, y: 1 + R() * 3, z: Math.sin(a) * s + av.z * .4 }, 2.8 + R() * 2.6, [2.2 * e, 10.5 * e], [[.17, .135, .105], [.27, .225, .185]], { a: .5, frein: 1.7, monte: .25 }); }
  }
}

// Traçantes : segments lumineux tournés vers la caméra
export class Tracantes {
  constructor(scene, max = 700) {
    this.max = max; const g = this.g = quad(); this.A = attr(g, 'ia', max, 4); this.B = attr(g, 'ib', max, 3); this.C = attr(g, 'ic', max, 3); this.n = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MELANGE,
      vertexShader: `attribute vec4 ia; attribute vec3 ib, ic; varying vec2 v; varying vec3 vC; void main(){ v = position.xy; vC = ic; vec4 a = viewMatrix * vec4(ia.xyz, 1.), b = viewMatrix * vec4(ib, 1.); vec3 d = b.xyz - a.xyz, m = mix(a.xyz, b.xyz, position.x * .5 + .5);
        vec3 s = normalize(cross(d, m)); float l = max(ia.w, -m.z * .00125); gl_Position = projectionMatrix * vec4(m + s * position.y * l, 1.); }`,
      fragmentShader: 'varying vec2 v; varying vec3 vC; void main(){ float a = pow(max(0., 1. - abs(v.y)), 1.5) * smoothstep(-1., .7, v.x) * smoothstep(1., .92, v.x); gl_FragColor = vec4(vC * a, 0.); }' }));
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m); this.m = m;
  }
  vide() { this.n = 0; }
  trait(a, b, l = .12, c = [7, 3.4, .8]) { if (this.n >= this.max) return; this.A.setXYZW(this.n, a.x, a.y, a.z, l); this.B.setXYZ(this.n, b.x, b.y, b.z); this.C.setXYZ(this.n++, ...c); }
  fin() { this.g.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
}

// Points très lumineux tournés vers la caméra : leurres, moteurs de missiles
export class Lueurs {
  constructor(scene, max = 360) {
    this.max = max; const g = this.g = quad(); this.A = attr(g, 'ia', max, 4); this.C = attr(g, 'ic', max, 3); this.n = 0;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MELANGE,
      vertexShader: 'attribute vec4 ia; attribute vec3 ic; varying vec2 v; varying vec3 vC; void main(){ v = position.xy; vC = ic; vec4 p = viewMatrix * vec4(ia.xyz, 1.); p.xy += position.xy * max(ia.w, -p.z * .0021); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 v; varying vec3 vC; void main(){ float d = length(v); gl_FragColor = vec4(vC * (pow(max(0., 1. - d), 3.) * .35 + smoothstep(.34, .10, d)), 0.); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 7; scene.add(this.m);
  }
  vide() { this.n = 0; }
  point(p, t, c) { if (this.n >= this.max) return; this.A.setXYZW(this.n, p.x, p.y, p.z, t); this.C.setXYZ(this.n++, ...c); }
  fin() { this.g.instanceCount = this.n; this.A.needsUpdate = this.C.needsUpdate = true; }
}

// Ruban de condensation accroché à un point mobile (bout d'aile)
export class Ruban {
  constructor(scene, n = 70, larg = .16) {
    this.n = n; this.P = []; this.larg = larg; const g = this.geo = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.alp = new THREE.BufferAttribute(new Float32Array(n * 2), 1);
    this.pos.setUsage(THREE.DynamicDrawUsage); this.alp.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('al', this.alp);
    const I = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MELANGE, side: THREE.DoubleSide, vertexShader: 'attribute float al; varying float v; void main(){ v = al * smoothstep(20., 60., distance(position, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(vec3(1.05, 1., .96) * v, v * .8); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 4; scene.add(this.m);
  }
  maj(p, force, cam) {
    this.P.unshift({ x: p.x, y: p.y, z: p.z, f: force }); if (this.P.length > this.n) this.P.pop();
    const d = new THREE.Vector3(), v = new THREE.Vector3(), L = this.P;
    for (let i = 0; i < L.length; i++) {
      const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], q = L[i]; d.set(a.x - b.x, a.y - b.y, a.z - b.z); v.set(q.x - cam.position.x, q.y - cam.position.y, q.z - cam.position.z); d.cross(v).normalize().multiplyScalar(this.larg * (.5 + i / this.n * 2.4));
      this.pos.setXYZ(i * 2, q.x + d.x, q.y + d.y, q.z + d.z); this.pos.setXYZ(i * 2 + 1, q.x - d.x, q.y - d.y, q.z - d.z); const e = q.f * (1 - i / this.n) ** 1.6 * Math.min(1, i / 2); this.alp.setX(i * 2, e); this.alp.setX(i * 2 + 1, e);
    }
    this.geo.setDrawRange(0, Math.max(0, (L.length - 1) * 6)); this.pos.needsUpdate = this.alp.needsUpdate = true;
  }
  vide() { this.P.length = 0; this.geo.setDrawRange(0, 0); }
}
