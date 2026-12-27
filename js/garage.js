// Les scènes des menus : l'engin choisi garé sur la base, les quatre appareils de la boutique, et leurs photos.
import * as THREE from './three.js';
import { construire, anime, FICHES } from './appareils.js';
import { braque } from './blindes.js';
import { versMonde } from './relief.js';
import { V, AU_SOL } from './engins.js';

const { sin, cos } = Math, HAUT = V(0, 1, 0), mB = new THREE.Matrix4(), ANGLE = { fjord: -.74, ville: .74 };
const solP = t => AU_SOL.has(FICHES[t].genre), VENTE = ['ah64', 'sr71', 'f35', 'f22'];
const DIST = { m24: 11, tiger: 13.5, leclerc: 14.5, gepard: 13.5, tunguska: 14 }, SITE = { a10: .14, f22: .215, f35: .2, sr71: .24, ah64: .125, ka52: .125 }, LARGE = { ah64: 21, sr71: 34, f35: 21, f22: 24 };
const matEpave = new THREE.MeshStandardMaterial({ color: '#1d1714', roughness: .95, metalness: .1, envMapIntensity: .4 });

export class Garage {
  constructor() { this.U = {}; this.az = this.el = 0; this.s = null; this.centre = V(); this.c = V(); this.p = V(); }
  unite(m, cle, type) { const k = m.nom + cle + type; let g = this.U[k]; if (!g) { g = this.U[k] = construire(type); m.scene.add(g); } g.visible = true; return g; }
  cache() { for (const k in this.U) this.U[k].visible = false; }
  pose(g, x, y, z, nez, t) { const r = nez.clone().cross(HAUT).normalize(), u = r.clone().cross(nez); g.position.set(x, y, z); g.quaternion.setFromRotationMatrix(mB.makeBasis(r, u, nez.clone().negate())); anime(g, t, 0, 0); if (g.userData.parts.train) { g.userData.parts.train.visible = true; g.userData.parts.train.scale.y = 1; } }
  epave(m, cle, type, u, v, tour, penche) { const neuf = !this.U[m.nom + cle + type], g = this.unite(m, cle, type); if (!neuf) return; anime(g, 1.3, 0); g.traverse(o => { if (o.isMesh) { if (o.material.type === 'MeshBasicMaterial') o.visible = false; else if (!o.material.isShaderMaterial) o.material = matEpave; } }); if (g.userData.parts.train) g.userData.parts.train.visible = false; const B = m.C.base, [x, z] = versMonde(B, u, v); g.position.set(x, B.y + .9, z); g.rotation.set(.06, tour, penche); g.updateMatrixWorld(true); }
  // L'engin choisi, qu'on fait tourner à la souris
  hangar(m, regard, type, t, calme) {
    this.cache(); const { L, H } = regard, B = m.C.base, [x, z] = versMonde(B, 75, 60), g = this.unite(m, 'moi', type), u = g.userData, etroit = L < 760, nez = V(-sin(B.a), 0, cos(B.a)), sol = solP(type), he = FICHES[type].genre === 'helico'; if (m.nom === 'ville') { this.epave(m, 'ep1', 'ah64', -20, 7, 2.2, .24); this.epave(m, 'ep2', 'a10', -30, -76, .7, -.13); }
    this.pose(g, x, B.y + (sol ? .09 : .12) + u.sol, z, nez, t); if (sol) { braque(g, calme ? .3 : .34 * sin(t * .21 + .9), .05 + (FICHES[type].genre === 'dca' ? .16 : 0)); if (u.parts.radar) u.parts.radar.rotation.y = calme ? .6 : t * 1.4; } if (u.cabre) g.rotateX(u.cabre); g.updateMatrixWorld(true);
    const a = Math.atan2(nez.x, nez.z) + ANGLE[m.nom] + this.az + (calme ? 0 : .05 * sin(t * .13)), el = (SITE[type] ?? .17) + this.el, d = (sol ? DIST[type] : he ? 18.5 : 19.5) * (etroit ? Math.max(1.2, 1.3 * H / L) : Math.max(1.16, 1.95 * H / L)), lg = u.long ? 1.9 : 1;
    this.c.set(x, B.y + (sol ? 1.35 : he ? 2.7 : 2.1) + (lg - 1) * 1.1, z); this.p.set(sin(a) * cos(el), sin(el), cos(a) * cos(el)).multiplyScalar(d * lg).add(this.c); this.p.y = Math.max(B.y + 1.1, this.p.y); regard.plan(this.p, this.c, 40, 1e3, 3, etroit ? 0 : .165, L < 560 ? -.10 : etroit ? -.06 : -.045); this.lumiere(m, a);
  }
  boutique(m, regard, vitrine, t, dt, calme) {
    this.cache(); const { L, H } = regard, B = m.C.base, nez = V(-sin(B.a), 0, cos(B.a)), etroit = L < 760; if (m.nom === 'ville') this.epave(m, 'ep2', 'a10', -30, -76, .7, -.13); let c = null;
    VENTE.forEach((k, i) => { const [x, z] = versMonde(B, [46, 70, 95, 117][i], [58, 66, 57, 58][i]), g = this.unite(m, 'v' + i, k), u = g.userData; this.pose(g, x, B.y + .12 + u.sol, z, nez, t); if (u.cabre) g.rotateX(u.cabre); g.updateMatrixWorld(true); if (k === vitrine) c = V(x, B.y + (k === 'ah64' ? 2.4 : 2), z); });
    const s = this.s ??= { c: c.clone(), d: 27 }, k = 1 - Math.exp(-dt * 3.2), d = LARGE[vitrine] * (etroit ? Math.max(1.05, 1.15 * H / L) : Math.max(1.06, 1.8 * H / L)); s.c.lerp(c, k); s.d += (d - s.d) * k; const a = Math.atan2(nez.x, nez.z) + ANGLE[m.nom] + (calme ? 0 : .05 * sin(t * .16)), el = .19;
    this.c.copy(s.c); this.p.set(sin(a) * cos(el), sin(el), cos(a) * cos(el)).multiplyScalar(s.d).add(s.c); this.p.y = Math.max(B.y + 1.2, this.p.y); regard.plan(this.p, this.c, 40, 1e3, 3, 0, etroit ? -.16 : -.10); this.lumiere(m, a);
  }
  lumiere(m, a) { m.appoint.position.copy(this.p).add(V(cos(a) * 14, 9, -sin(a) * 14)); m.appoint.target.position.copy(this.c); }
}

// Photos des engins, tirées des modèles 3D : de trois quarts pour les menus, de haut pour le tableau de bord
export async function photographier(rendu, souffle = async () => {}) {
  const s = new THREE.Scene(), dome = new THREE.Scene(), pm = new THREE.PMREMGenerator(rendu.r), vues = {}; dome.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 v; void main(){ float h = normalize(v).y; gl_FragColor = vec4(h > 0. ? mix(vec3(.95, .82, .70), vec3(.30, .46, .74), sqrt(h)) : vec3(.17, .16, .15), 1.); }' })));
  s.environment = pm.fromScene(dome).texture; pm.dispose(); s.environmentIntensity = 1.15; const so = new THREE.DirectionalLight('#ffdcae', 4.2), c = new THREE.PerspectiveCamera(24, 2, 1, 200), o = new THREE.OrthographicCamera(-9.6, 9.6, 9.6, -9.6, 1, 90); so.position.set(-9, 12, -12); s.add(so);
  const lire = (cam, l, h, blanc) => {
    const rt = new THREE.WebGLRenderTarget(l, h, { samples: 4 }), b = new Uint8Array(l * h * 4), r = rendu.r; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(s, cam); r.readRenderTargetPixels(rt, 0, 0, l, h, b); r.setRenderTarget(null); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = l; cv.height = h; const x = cv.getContext('2d'), im = x.createImageData(l, h);
    for (let y = 0; y < h; y++) for (let i = 0; i < l; i++) { const a = ((h - 1 - y) * l + i) * 4, d = (y * l + i) * 4; for (let k = 0; k < 3; k++) im.data[d + k] = blanc ? 251 : 255 * Math.min(1, b[a + k] / 255 * 1.05) ** (1 / 2.2); im.data[d + 3] = blanc ? b[a + 3] * blanc : b[a + 3]; }
    x.putImageData(im, 0, 0); return cv.toDataURL('image/png');
  };
  const L = Object.keys(FICHES); for (const [i, t] of L.entries()) {
    const g = construire(t); s.add(g); anime(g, .45, 0); const T = g.userData.parts; if (T.train) T.train.visible = false; const genre = FICHES[t].genre, he = genre === 'helico', sol = solP(t);
    c.position.set(-19, 7, -25).multiplyScalar(sol ? { m24: .37, tiger: .47, leclerc: .50, gepard: .47, tunguska: .49 }[t] : (he ? .74 : .80) * (g.userData.long ?? 1)); c.lookAt(0, sol ? (genre === 'dca' ? 1.75 : 1.2) : he ? .7 : .2, sol ? { m24: -.2, tiger: -.8, leclerc: -1.1, gepard: -.4, tunguska: -.2 }[t] : he ? .8 : .3); if (sol) braque(g, .28, .02); s.environmentIntensity = t === 'sr71' ? 2.6 : 1.15; const trois = lire(c, 480, 240);
    o.position.set(0, 40, 0); o.up.set(0, 0, -1); o.lookAt(0, 0, 0); if (g.userData.long) g.scale.setScalar(1 / g.userData.long); o.zoom = sol ? 1.75 : 1; o.updateProjectionMatrix(); vues[t] = { trois };
    if (sol) { braque(g, 0, 0); T.tourelle.visible = false; vues[t].haut = lire(o, 220, 220, .55); for (const q of g.children) q.visible = q === T.tourelle; T.tourelle.visible = true; vues[t].haut2 = lire(o, 220, 220, 1); } else vues[t].haut = lire(o, 220, 220, .9); s.remove(g); await souffle((i + 1) / L.length);
  }
  return vues;
}
