// Chaîne d'image : scène opaque, ombres de contact et reflets, fumées et flammes, halo, rayons du soleil, puis étalonnage final.
import * as THREE from './three.js';
import { BRUIT } from './formes.js';
import { GLSL_AIR, uAIR, TEMPS, VAGUES } from './monde.js';

const VS = 'out vec2 v; void main(){ v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }';
const passe = (fs, uniforms, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float; precision highp int;' + VS, fragmentShader: 'precision highp float; precision highp int; precision highp sampler2D; in vec2 v; out vec4 o; ' + fs, uniforms, depthTest: false, depthWrite: false, ...o });
// Position dans le repère de la caméra, relue dans la profondeur
const LIRE = 'uniform sampler2D uD; uniform mat4 uInv; vec3 pos(vec2 q){ vec4 p = uInv * vec4(q * 2. - 1., texture(uD, q).r * 2. - 1., 1.); return p.xyz / p.w; }\n';

export class Rendu {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.echelle = Math.min(devicePixelRatio || 1, 1.5); this.qualite = 2; // 2 : tout ; 1 : sans reflets ni flou ; 0 : image simple
    const O = { type: THREE.HalfFloatType, generateMipmaps: false }, cible = o => new THREE.WebGLRenderTarget(4, 4, { ...O, depthBuffer: false, ...o });
    this.image = new THREE.WebGLRenderTarget(4, 4, { ...O, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.halo = Array.from({ length: 5 }, () => cible()); this.ao = [0, 1].map(() => cible({ type: THREE.UnsignedByteType })); this.prec = cible(); this.rayons = [0, 1].map(() => cible());
    const U = n => Object.fromEntries(n.map(k => [k, { value: null }])), P = this.P = { uD: { value: this.image.depthTexture }, uInv: { value: new THREE.Matrix4() }, uMonde: { value: new THREE.Matrix4() }, uPV: { value: new THREE.Matrix4() }, uPVp: { value: new THREE.Matrix4() }, uPos: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } };
    this.mSeuil = passe('uniform sampler2D a; uniform vec2 p; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 s = texture(a, v + p * vec2(float(i & 1) - .5, float(i >> 1) - .5)).rgb; if (any(isnan(s)) || any(isinf(s))) s = vec3(0.); c += clamp(s, vec3(0.), vec3(12.)) / (1. + max(s.r, max(s.g, s.b)) * .25); } c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(.92, 1.9, l), 1.); }', U(['a', 'p']));
    this.mBas = passe('uniform sampler2D a; uniform vec2 p; void main(){ vec3 c = texture(a, v).rgb * 4.; for (int i = 0; i < 4; i++) c += texture(a, v + p * vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.)).rgb; o = vec4(c / 8., 1.); }', U(['a', 'p']));
    this.mHaut = passe('uniform sampler2D a; uniform vec2 p; uniform float f; void main(){ vec3 c = vec3(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) c += texture(a, v + p * vec2(i, j)).rgb * float((2 - abs(i)) * (2 - abs(j))); o = vec4(c / 16. * f, 1.); }', { ...U(['a', 'p']), f: { value: .8 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mCopie = passe('uniform sampler2D a; uniform vec2 p; void main(){ vec3 c = texture(a, v).rgb; o = vec4(any(isnan(c)) ? vec3(0.) : min(c, vec3(24.)), 1.); }', U(['a', 'p']));
    // Ombres de contact : combien de surface proche dépasse au-dessus du plan de chaque point. Le rayon grandit avec la distance.
    this.mAO = passe(LIRE + `uniform sampler2D a; uniform vec2 p, uK; void main(){
      vec3 P = pos(v); float d = -P.z; if (d > 2600.) { o = vec4(1.); return; } vec2 ex = vec2(p.x, 0.), ey = vec2(0., p.y);
      vec3 r = pos(v + ex) - P, l = P - pos(v - ex), t = pos(v + ey) - P, b = P - pos(v - ey), N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float R = clamp(d * .035, .75, 24.); vec2 e = min(R * uK / d, vec2(.16)); float a0 = 6.28318 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.;
      for (int i = 0; i < 14; i++) { float q = (float(i) + .5) / 14., g = a0 + float(i) * 2.39996; vec3 w = pos(v + vec2(cos(g), sin(g)) * q * e) - P; float D = length(w) + 1e-4; s += max(0., dot(w, N) / D - .10 - d * .00004) * smoothstep(R * 1.25, R * .25, D); }
      o = vec4(clamp(1. - s * .185, 0., 1.), 0., 0., 1.); }`, { ...U(['a', 'p']), ...P });
    this.mFlou = passe(LIRE + `uniform sampler2D a; uniform vec2 p; void main(){ float z = -pos(v).z, s = 0., w = 0.; for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++) { vec2 q = v + p * (vec2(i, j) + .5); float k = exp(-abs(-pos(q).z - z) / (z * .025 + .04)) + 1e-4; s += texture(a, q).r * k; w += k; } o = vec4(s / w, 0., 0., 1.); }`, { ...U(['a', 'p']), ...P });
    // Reflets : l'eau et les flaques renvoient ce qui est à l'écran, au point où le rayon réfléchi touche le décor
    this.mReflet = passe(LIRE + `uniform sampler2D a, uP, uAO, uV, uBr; uniform vec2 p, uNF, uSols; uniform vec4 uBase; uniform mat4 uMonde, uPV; uniform vec3 uPos; uniform float uT, uR; ${GLSL_AIR.replaceAll('cameraPosition', 'uPos')}
      float lin(float z){ return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x)); }
      float bord(vec2 q){ vec2 e = smoothstep(vec2(0.), vec2(.09), q) * smoothstep(vec2(0.), vec2(.05, .02), 1. - q); return e.x * e.y; }
      vec4 suivre(vec3 W, vec3 r, float d){ float t = max(.22, d * .006) * (.92 + .16 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))), av = 0.; vec2 q;
        for (int i = 0; i < 36; i++) { vec4 h = uPV * vec4(W + r * t, 1.); if (h.w <= 0.) return vec4(0.); q = h.xy / h.w * .5 + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) break; float z = h.w - lin(texture(uD, q).r);
          if (z > 0. && z < (t - av) * 1.2 + .4) { float lo = av, hi = t; for (int k = 0; k < 5; k++) { float m = (lo + hi) * .5; vec4 g = uPV * vec4(W + r * m, 1.); vec2 u = g.xy / g.w * .5 + .5; if (g.w - lin(texture(uD, u).r) > 0.) { hi = m; q = u; } else lo = m; } return vec4(texture(a, q).rgb, bord(q)); }
          av = t; t *= 1.225; }
        vec4 h = uPV * vec4(r, 0.); if (h.w <= 0.) return vec4(0.); q = h.xy / h.w * .5 + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || texture(uD, q).r < .99999) return vec4(0.); return vec4(texture(uP, q).rgb, bord(q)); }
      float pave(vec2 w){ vec2 e = w - uBase.xy; e = vec2(e.x * uBase.z + e.y * uBase.w, e.y * uBase.z - e.x * uBase.w); // piste, voie et aire de la base : pas de flaques sur l'herbe autour
        vec2 a = vec2(1250., 26.) - abs(e - vec2(0., -170.)), b = vec2(1175., 12.) - abs(e - vec2(0., -40.)), c = vec2(350., 90.) - abs(e - vec2(120., 60.)); return smoothstep(0., 2.5, max(min(a.x, a.y), max(min(b.x, b.y), min(c.x, c.y)))); }
      void main(){
        float z = texture(uD, v).r, ao = texture(uAO, v).r; if (z > .99999) { o = vec4(0., 0., 0., 1.); return; }
        vec3 P = pos(v), W = (uMonde * vec4(P, 1.)).xyz, vu = W - uPos; float d = length(vu); vu /= d; ao = mix(1., ao, exp(-d / 1500.)); vec3 refl = vec3(0.); float k = 0., sombre = 1.;
        if (uR > .5) {
          vec3 Ng = normalize(cross(dFdx(W), dFdy(W))); float sol = min(abs(W.y - uSols.x), abs(W.y - uSols.y));
          if (abs(W.y) < .06 + d * .0006 && uPos.y > .5) { // eau : mêmes vagues que dans son propre dessin
            vec2 m = W.xz, q = (texture(uV, m / 43. + uT * vec2(.013, .009)).xy - .5) * exp(-d / 2600.) + (texture(uV, m / 12.5 + uT * vec2(-.024, .036)).xy - .5) * .7 * exp(-d / 420.) + (texture(uV, m / 340. - uT * vec2(.0021, .003)).xy - .5) * 1.1 * exp(-d / 9000.);
            q *= mix(.35, 1., exp(-d / 700.)); vec3 n = normalize(vec3(-q.x, 5.2, -q.y)), r = reflect(vu, n); r.y = abs(r.y) + .002; float F = .02 + .98 * pow(1. - clamp(dot(-vu, normalize(vec3(-q.x * .2, 1., -q.y * .2))), 0., 1.), 5.); vec4 s = suivre(W, normalize(r), d); refl = s.rgb; k = min(.92, F * 1.25 + .05) * s.a * mix(.55, 1., exp(-d / 900.)); ao = 1.;
          } else if (sol < .24 && abs(Ng.y) > .94 && d < 320.) { // flaques laissées par la pluie, dans les creux
            float b = texture(uBr, W.xz / 53.).r * .60 + texture(uBr, W.zx / 17. + .3).g * .34 + texture(uBr, W.xz / 4.1).b * .06, pr = smoothstep(320., 150., d) * (abs(W.y - uSols.y) < abs(W.y - uSols.x) ? pave(W.xz) : 1.), fl = smoothstep(.632, .69, b) * pr, hu = smoothstep(.55, .66, b) * pr;
            vec2 q = (texture(uV, W.xz / 2.3 + uT * vec2(.03, .02)).xy - .5) * .012; vec3 n = normalize(vec3(-q.x, 1., -q.y)), r = reflect(vu, n); r.y = abs(r.y); sombre = 1. - .42 * hu;
            if (fl > .01) { float F = .02 + .98 * pow(1. - clamp(dot(-vu, n), 0., 1.), 5.); vec4 s = suivre(W + vec3(0., .03, 0.), r, d); refl = brumer(mix(ciel(r) * .9, s.rgb, s.a), W - uPos); k = fl * min(.82, F * .9 + .05); }
          }
        }
        o = vec4(refl * k, ao * sombre * (1. - k)); }`, { ...U(['a', 'p']), ...P, uP: { value: this.prec.texture }, uAO: { value: this.ao[1].texture }, uV: VAGUES, uBr: { value: BRUIT.tex }, uAir: uAIR, uT: TEMPS, uSols: { value: new THREE.Vector2(-999, -999) }, uBase: { value: new THREE.Vector4(0, 0, 1, 0) }, uR: { value: 1 } },
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    // Rayons du soleil : la lumière vive du ciel s'étire depuis le soleil, la fumée et les immeubles y découpent des ombres
    this.mRayons = passe('uniform sampler2D a; uniform vec2 p, uC; uniform float uE; void main(){ vec2 d = (uC - v) * uE; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 12; i++) { float k = (float(i) + j) / 12., g = 1. - k * .75; s += texture(a, v + d * k).rgb * g; w += g; } o = vec4(s / w, 1.); }', { ...U(['a', 'p']), uC: { value: new THREE.Vector2() }, uE: { value: .3 } });
    this.mFin = passe(LIRE + `uniform sampler2D a, b, uRay; uniform vec2 p; uniform mat4 uMonde, uPVp; uniform float uT, uVoile, uRouge, uExpo, uFlou, uSoleil;
      vec3 aces(vec3 x){ x *= .78; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      vec3 lisC(vec2 q){ vec3 c = texture(a, q).rgb; return any(isnan(c)) ? vec3(0.) : max(c, vec3(0.)); }
      void main(){ vec2 q = v - .5; float r2 = dot(q, q); vec2 ab = q * r2 * .0065; vec3 c = lisC(v); c.r = lisC(v - ab).r; c.b = lisC(v + ab).b;
        if (uFlou > 0.) { vec3 P = pos(v); float d = -P.z, loin = smoothstep(70., 150., d); if (loin > 0.) { vec4 h = uPVp * (uMonde * vec4(P, 1.)); vec2 m = (v - (h.xy / h.w * .5 + .5)) * uFlou * loin; float l = length(m); if (h.w > 0. && l > .0012) { m *= min(1., .024 / l); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5, w = 1.; for (int i = 1; i < 7; i++) { vec2 u = v + m * ((float(i) + j) / 6.5 - .5) * 2.; float k = step(70., -pos(u).z); c += lisC(u) * k; w += k; } c /= w; } } }
        c += texture(b, v).rgb * .5 + texture(uRay, v).rgb * uSoleil; c = aces(c * uExpo); float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, .93); c = mix(c, c * vec3(.90, .99, 1.09), (1. - smoothstep(0., .55, l)) * .65); c = mix(c, c * vec3(1.03, 1., .95), smoothstep(.55, 1., l)); c = mix(c, c * c * (3. - 2. * c), .22);
        c *= 1. - r2 * .62; c = mix(c, vec3(.5, .03, .02), uRouge * smoothstep(.1, .55, r2)); c = mix(c, vec3(l) * vec3(.52, .5, .5), uVoile);
        c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uT) * 43758.5453) - .5;
        o = vec4(c + g * (1. + 5.5 * (1. - l)) / 255., 1.); }`, { ...U(['a', 'b', 'p']), ...P, uRay: { value: this.rayons[1].texture }, uT: { value: 0 }, uVoile: { value: 0 }, uRouge: { value: 0 }, uExpo: { value: 1 }, uFlou: { value: 0 }, uSoleil: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry(), this.mFin); this.quad.geometry.setDrawRange(0, 3); this.quad.frustumCulled = false;
    this.sQ = new THREE.Scene(); this.sQ.add(this.quad); this.cQ = new THREE.Camera(); this.s = new THREE.Vector3();
  }
  taille(l, h) {
    this.l = l; this.h = h; const L = Math.max(2, Math.round(l * this.echelle)), H = Math.max(2, Math.round(h * this.echelle));
    this.r.setPixelRatio(1); this.r.setSize(L, H, false); this.image.setSize(L, H); for (const t of [...this.ao, this.prec]) t.setSize(Math.max(2, L >> 1), Math.max(2, H >> 1)); for (const t of this.rayons) t.setSize(Math.max(2, L >> 2), Math.max(2, H >> 2));
    let a = L, b = H; for (const t of this.halo) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); }
  }
  fait(mat, src, dst) {
    this.quad.material = mat; mat.uniforms.a.value = src.texture; mat.uniforms.p.value = (mat.uniforms.p.value ?? new THREE.Vector2()).set(1 / src.width, 1 / src.height);
    this.r.setRenderTarget(dst); this.r.render(this.sQ, this.cQ);
  }
  // sols : hauteurs où il peut y avoir des flaques (rues, base) et position de la base. flou : le flou de vitesse convient à cette scène
  rendre(scene, cam, t = 0, { dt = 0, sols, flou = false } = {}) {
    const { r, halo, P, image, qualite: Q } = this, A = uAIR.value; r.info.reset(); r.autoClear = true;
    P.uInv.value.copy(cam.projectionMatrixInverse); P.uMonde.value.copy(cam.matrixWorld); P.uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); P.uPos.value.copy(cam.position); P.uNF.value.set(cam.near, cam.far); P.uK.value.set(cam.projectionMatrix.elements[0] * .5, cam.projectionMatrix.elements[5] * .5);
    // le décor plein d'abord : ses ombres de contact et ses reflets ne débordent pas sur la fumée
    if (Q > 0) scene.traverse(o => { if (o.isMesh) o.layers.mask = o.material.transparent ? 2 : 1; else if (o.isLight) o.layers.mask = 3; }); cam.layers.mask = Q > 0 ? 1 : 3;
    r.setRenderTarget(image); r.render(scene, cam); r.shadowMap.autoUpdate = false; r.autoClear = false;
    if (Q > 0) {
      this.fait(this.mAO, image, this.ao[0]); this.fait(this.mFlou, this.ao[0], this.ao[1]); const u = this.mReflet.uniforms; u.uR.value = Q > 1 ? 1 : 0; u.uSols.value.set(sols?.h[0] ?? -999, sols?.h[1] ?? -999); if (sols) u.uBase.value.set(sols.x, sols.z, Math.cos(sols.a), Math.sin(sols.a)); this.fait(this.mReflet, image, image);
      cam.layers.mask = 2; scene.matrixWorldAutoUpdate = false; r.setRenderTarget(image); r.render(scene, cam); scene.matrixWorldAutoUpdate = true; cam.layers.mask = 1; if (Q > 1) this.fait(this.mCopie, image, this.prec);
    }
    this.fait(this.mSeuil, image, halo[0]);
    // soleil à l'écran, ou juste à côté
    const s = this.s.set(A[0], A[1], A[2]).multiplyScalar(1e4).add(cam.position).project(cam), vu = s.z < 1 ? Math.max(0, 1 - Math.max(0, Math.hypot(s.x, s.y) - .9) / .9) : 0, F = this.mFin.uniforms; F.uSoleil.value = Q > 0 ? .55 * vu : 0;
    if (F.uSoleil.value > .01) { const m = this.mRayons.uniforms; m.uC.value.set(s.x * .5 + .5, s.y * .5 + .5); m.uE.value = .30; this.fait(this.mRayons, halo[0], this.rayons[0]); m.uE.value = .62; this.fait(this.mRayons, this.rayons[0], this.rayons[1]); }
    for (let i = 1; i < halo.length; i++) this.fait(this.mBas, halo[i - 1], halo[i]);
    for (let i = halo.length - 1; i > 0; i--) this.fait(this.mHaut, halo[i], halo[i - 1]);
    F.b.value = halo[0].texture; F.uT.value = t % 10; F.uFlou.value = flou && Q > 1 && dt > .004 ? Math.min(1.4, .5 / 60 / dt) : 0; this.fait(this.mFin, image, null); P.uPVp.value.copy(P.uPV.value);
    r.shadowMap.autoUpdate = true; r.autoClear = true;
  }
}
