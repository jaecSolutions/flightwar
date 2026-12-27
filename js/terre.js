// Combat au sol : obus soumis à la gravité, départs de coup, impacts, poussière, traces de chenilles et fumigènes.
import * as THREE from './three.js';
import { GLSL_AIR, uAIR, eclair } from './monde.js';
import { G } from './physique.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, h = () => (Math.random() - .5) * 2, TAU = Math.PI * 2;
const POUSSIERE = [[.20, .16, .125], [.29, .245, .205]], SUIE = [[.030, .026, .024], [.115, .104, .10]];

// Vitesse à la bouche en m/s, temps de rechargement en secondes, vitesse de rotation de la tourelle en rad/s, recul du tube en mètres
export const CANONS = { m24: { v: 619, recharge: 4.5, tour: .62, recul: .30, cal: 75, nom: 'perforant de 75 mm' }, tiger: { v: 773, recharge: 7, tour: .34, recul: .52, cal: 88, nom: 'perforant de 88 mm' }, leclerc: { v: 1790, recharge: 5, tour: .85, recul: .40, cal: 120, nom: 'flèche de 120 mm' }, gepard: { v: 1175, tour: 1.5, recul: .09, cal: 35 }, tunguska: { v: 960, tour: 1.5, recul: .08, cal: 30 } };
// Chute de l'obus sur une distance d, en mètres
export const chute = (type, d) => .5 * G * (d / CANONS[type].v) ** 2;

export class Obus {
  constructor(part, trac, lueurs) { this.part = part; this.trac = trac; this.lueurs = lueurs; this.L = []; }
  vide() { this.L.length = 0; }
  // cible : point visé, rayon : distance à laquelle on touche ; arrivee(point, touche) est appelée à l'impact
  tire({ p, v, cible = null, rayon = 1.8, coul = [14, 7.5, 2.2], arrivee }) { this.L.push({ p: p.clone(), o: p.clone(), v: v.clone(), cible, rayon, coul, arrivee, t: 0 }); }
  maj(dt, monde) {
    for (let i = this.L.length - 1; i >= 0; i--) {
      const o = this.L[i], n = Math.max(1, Math.ceil(o.v.length() * dt / 3)), d = dt / n; o.t += dt; const av = o.p.clone(); let fin = null, touche = false;
      for (let k = 0; k < n && !fin; k++) { o.p.addScaledVector(o.v, d); o.v.y -= G * d; if (o.cible && o.p.distanceTo(o.cible) < o.rayon) { fin = o.p.clone(); touche = true; } else { const y = Math.max(0, monde.hauteur(o.p.x, o.p.z)), b = monde.ville?.bati(o.p.x, o.p.z) ?? 0; if (o.p.y < y + .1 || (b > 2 && o.p.y < y + b * .92)) fin = o.p.clone(); } }
      const q = o.p.clone().addScaledVector(o.v, -Math.min(.030, o.t)); this.trac.trait(q, o.p, .07, o.coul); this.trac.trait(av.lerp(o.p, .2), o.p, .16, o.coul.map(c => c * .10)); this.lueurs.point(o.p, .55, o.coul.map(c => c * 1.2));
      if (fin || o.t > 4) { this.L.splice(i, 1); if (fin) o.arrivee?.(fin, touche, o); }
    }
  }
}

// Départ de coup : flamme, fumée poussée vers l'avant, poussière soulevée tout autour du char
export function depart(part, p, d, sol, cal = 88, net = false, leger = false) { // net : vu dans la lunette, rien ne bouche la vue ; leger : le char du joueur, fumée brève
  const e = cal / 100; if (net) { eclair.allume(p, 260, [1, .62, .28], 16); return; } part.un(p, V(), .07, [1.6 * e, 3.6 * e], [[14, 9, 4], [8, 3, .7]], { feu: 1 });
  for (let i = 0; i < 9; i++) part.un(p, d.clone().multiplyScalar(14 + 30 * R()).add(V(h() * 4, h() * 4, h() * 4)), .10 + R() * .12, [.6 * e, 2.4 * e], [[11, 6.5, 2.4], [5, 1.6, .3]], { feu: 1, frein: 6 });
  eclair.allume(p, 1500 * e, [1, .62, .28], 13);
  for (let i = 0; i < (leger ? 6 : 12); i++) part.un(p.clone().addScaledVector(d, R() * 2.2), d.clone().multiplyScalar(6 + 26 * R()).add(V(h() * 5, h() * 3 + 1, h() * 5)), leger ? .6 + R() * .6 : 1.4 + R() * 1.8, [.7 * e, 4.6 * e], [[.40, .37, .35], [.46, .42, .40]], { a: .30, frein: 3.4, monte: .7 });
  for (let i = 0; i < (leger ? 8 : 18); i++) { const a = R() * TAU, q = V(p.x + d.x * 1.2 + Math.cos(a) * (.6 + 2.4 * R()), sol + .15, p.z + d.z * 1.2 + Math.sin(a) * (.6 + 2.4 * R())); part.un(q, V(Math.cos(a) * (4 + 9 * R()) + d.x * 4, .5 + 1.8 * R(), Math.sin(a) * (4 + 9 * R()) + d.z * 4), (leger ? .55 : 1) * (1.6 + R() * 1.8), [.7, (leger ? 2.4 : 3.8) * e + .8], POUSSIERE, { a: leger ? .15 : .22, frein: 2.6, monte: .35, fige: sol + .1, haut: .35 }); }
}
// Impact d'obus sur le sol ou un mur
export function impact(part, p, d, sol, e = 1) {
  part.explosion(p, .36 * e); part.terre({ x: p.x, y: sol, z: p.z }, .28 * e, { x: d.x * 3, z: d.z * 3 }); eclair.allume({ x: p.x, y: p.y + 1.2, z: p.z }, 2200 * e, [1, .55, .2], 7);
  for (let i = 0; i < 16; i++) part.un(p, V(h() * 9 - d.x * 8, 4 + 11 * R(), h() * 9 - d.z * 8), 1.8 + R() * 1.6, [.8, 4.4 * e], POUSSIERE, { a: .55, frein: 1.5, monte: -1.5, fige: sol + .1, haut: .5 });
}
// Ricochet ou perforation partielle : gerbe d'étincelles, sans grosse explosion
export function etincelles(part, p, n, e = 1) {
  part.un(p, V(), .08, [1.0 * e, 2.6 * e], [[13, 9, 5], [7, 3, .8]], { feu: 1 }); eclair.allume(p, 700 * e, [1, .7, .4], 12);
  for (let i = 0; i < 46 * e; i++) part.un(p, n.clone().multiplyScalar(6 + 16 * R()).add(V(h() * 11, 2 + h() * 9, h() * 11)), .3 + R() * .7, [.09, .03], [[14, 8, 3], [6, 1.6, .2]], { feu: 1, frein: .4, monte: -G });
  for (let i = 0; i < 8; i++) part.un(p, n.clone().multiplyScalar(2 + 4 * R()).add(V(h() * 2, h() * 2 + 1, h() * 2)), .9 + R(), [.5, 2.4 * e], SUIE, { a: .5, frein: 1.8, monte: 1 });
}
// Poussière des chenilles et fumée d'échappement. pousse : effort du moteur, de 0 à 1
export function roulage(part, g, v, sol, dt, pousse, S) {
  const vit = Math.hypot(v.x, v.z), larg = S.larg ?? 1.35; S.po = (S.po ?? 0) + dt * Math.min(26, vit * 3.4);
  while (S.po > 1) { S.po--; const c = R() < .5 ? -1 : 1, p = g.localToWorld(V(c * (larg + h() * .25), .1, 2.4 + R() * .9)); p.y = sol + .1; part.un(p, V(v.x * .16 + h() * .8, .35 + .7 * R(), v.z * .16 + h() * .8), 1.6 + R() * 1.8, [.35, 2.1 + 1.2 * R()], POUSSIERE, { a: .24, frein: 1.1, monte: .22, fige: sol + .05, haut: .4 }); }
  S.ec = (S.ec ?? 0) + dt * (4 + 22 * pousse); while (S.ec > 1) { S.ec--; const T = g.userData.tuyeres, p = g.localToWorld(V(...T[R() * T.length | 0])), a = V(0, .5, 1).applyQuaternion(g.quaternion); part.un(p, a.multiplyScalar(2.2).add(V(v.x * .5 + h() * .3, .4, v.z * .5 + h() * .3)), 1.1 + R() * 1.1, [.22, 1.5], [[.07, .064, .06], [.20, .185, .178]], { a: .20 + .26 * pousse, frein: 1.2, monte: .8 }); }
}
// Rideau de fumée : une salve de pots tirés en éventail devant l'engin
export function fumigene(part, g, sol) {
  const f = V(0, 0, -1).applyQuaternion(g.quaternion), r = V(1, 0, 0).applyQuaternion(g.quaternion);
  for (let k = 0; k < 7; k++) { const a = (k - 3) * .30, d = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(r, Math.sin(a)), p = g.position.clone().addScaledVector(d, 15).setY(sol + .4); for (let i = 0; i < 14; i++) part.un(p.clone().add(V(h() * 1.2, R(), h() * 1.2)), V(h() * 3.4, .6 + 2.4 * R(), h() * 3.4), 5 + R() * 4, [1.2, 6.5], [[.52, .49, .47], [.56, .52, .50]], { a: .80, frein: 1.1, monte: .28, fige: sol + .1, haut: .55, age: -.35 - R() * 1.5 }); }
}

// Traces laissées par les chenilles : deux rubans qui s'effacent derrière l'engin
export class Traces {
  constructor(scene, n = 150) {
    this.n = n; this.P = []; const g = this.geo = new THREE.BufferGeometry(), I = []; this.pos = new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3); this.uv = new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); this.uv.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n - 1; i++) for (const c of [0, 2]) { const a = i * 4 + c; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); } g.setAttribute('position', this.pos); g.setAttribute('trace', this.uv); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uAir: uAIR },
      vertexShader: 'attribute vec3 trace; varying vec3 v, vR; void main(){ v = trace; vec4 p = viewMatrix * vec4(position, 1.); vR = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 v, vR; ${GLSL_AIR} void main(){ float k = fract(v.x / .15), d = length(vR), c = mix(smoothstep(.0, .22, k) * smoothstep(1., .55, k), .55, smoothstep(12., 45., d)), b = smoothstep(1., .82, abs(v.y)); gl_FragColor = vec4(brumer(mix(vec3(.026, .021, .017), vec3(.105, .082, .060) * uAir[4].r * 2.6, c * .55), vR), b * v.z * (.30 + .42 * c)); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m);
  }
  vide() { this.P.length = 0; this.geo.setDrawRange(0, 0); }
  // p : centre de l'engin ; f : direction ; x, larg : écart et largeur des chenilles ; d : distance parcourue ; y : hauteur du sol
  maj(p, f, x, larg, d, y) {
    const L = this.P; if (L.length && Math.abs(d - L[0].d) < .4) return; L.unshift({ x: p.x - f.x * -1.2, z: p.z - f.z * -1.2, fx: f.x, fz: f.z, d, y }); if (L.length > this.n) L.pop();
    L.forEach((q, i) => { const a = Math.min(1, (this.n - i) / 40) * Math.min(1, i / 2 + .4); [-x - larg / 2, -x + larg / 2, x - larg / 2, x + larg / 2].forEach((u, k) => { this.pos.setXYZ(i * 4 + k, q.x - q.fz * u, q.y + .02, q.z + q.fx * u); this.uv.setXYZ(i * 4 + k, q.d, k % 2 ? 1 : -1, a); }); });
    this.geo.setDrawRange(0, Math.max(0, L.length - 1) * 12); this.pos.needsUpdate = this.uv.needsUpdate = true;
  }
}
