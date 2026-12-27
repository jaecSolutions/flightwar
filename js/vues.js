// Les modèles 3D des engins de la manche, placés et animés à partir de la simulation.
import * as THREE from './three.js';
import { construire, anime } from './appareils.js';
import { braque, roule } from './blindes.js';
import { Bateau } from './bateaux.js';
import { CANONS } from './terre.js';
import { Ruban } from './effets.js';
import { V, doux, borne, AU_SOL } from './engins.js';

const m4 = new THREE.Matrix4(), av = V(), P0 = V(), EU = new THREE.Euler();
export function oriente(g, o) { g.quaternion.setFromRotationMatrix(m4.makeBasis(o.r, o.u, av.copy(o.f).negate())); }

export class Vues {
  constructor(monde) { this.monde = monde; this.libres = {}; this.L = new Map(); this.rub = Array.from({ length: 10 }, () => new Ruban(monde.scene, 60, .14)); }
  prends(type) { const g = (this.libres[type] ??= []).pop() ?? construire(type); g.visible = true; g.traverse(o => { if (o.isMesh && o.userData.v0 !== undefined) o.visible = o.userData.v0; }); this.monde.scene.add(g); return g; }
  rends(type, g) { g.visible = false; (this.libres[type] ??= []).push(g); }
  vide() { for (const [o, v] of this.L) { if (v.b) { v.b.montre(false); this.monde.scene.remove(v.b.g, v.b.s); } else this.rends(v.type, v.g); } this.L.clear(); for (const r of this.rub) { r.vide(); r.m.visible = false; } }
  de(o) {
    let v = this.L.get(o); if (v && v.type !== o.type) { this.rends(v.type, v.g); this.L.delete(o); v = null; } if (v) return v;
    if (o.genre === 'navire') { const b = new Bateau(this.monde.scene, o.type, o.route); v = { type: o.type, b, g: b.g, coule: 0 }; } else { const g = this.prends(o.type); v = { type: o.type, g, D: 0, petits: this.petits(g) }; }
    this.L.set(o, v); return v;
  }
  petits(g) { // petites pièces qu'on cache de loin
    const L = [], T = g.userData.parts, sauf = new Set([...(T.flammes ?? []), ...(T.disques ?? []), ...(T.pales ?? [])]); g.traverse(o => { if (!o.isMesh || sauf.has(o) || o.isInstancedMesh) return; o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z); if (r < 1.6) L.push([o, r]); }); return L;
  }
  maj(P, cam, t, dt, moi, cache) {
    const proches = []; for (const o of P.tous) {
      const v = this.de(o), g = v.g; if (v.b) { this.navire(o, v, P, dt, cam); continue; } if (o.mort) { g.visible = false; continue; }
      const D = v.D = cam.position.distanceTo(o.p), T = g.userData.parts; g.visible = D < 9500 && !(o === moi && cache); if (!g.visible) continue; g.position.copy(o.p); g.scale.setScalar(o.e); oriente(g, o); const loin = D > 420; if (loin !== v.loin || loin) { v.loin = loin; for (const [m, r] of v.petits) m.visible = !loin || r / D > .0011; }
      if (o.genre === 'avion') { const jet = o.type !== 'a10'; anime(g, t, 1, jet ? (o.pc ? 1 : borne(o.regime - .35, 0, .4) * .6) : 0); const s = o.tv < 0 ? 1 : borne(1.02 - (o.tv - 1.1) / 1.7, 0, 1); T.train.visible = s > .03; T.train.scale.y = s || 1; if (D < 2600 && !o.roule) proches.push([D - (o === moi ? 9e3 : 0), o, g]); }
      else if (o.genre === 'helico') anime(g, t, o.posee && o.cmd.monte <= 0 && P.phase === 'depart' ? 0 : 1, 0);
      else { const C = CANONS[o.type], q = P.t - (o.recul ?? -9), tir = o.genre === 'dca' && o.feu; g.position.y += this.monde.nom === 'ville' ? .15 : 0; g.rotateX((o.sr > .3 ? .006 * Math.sin(o.dg * 1.9) : 0) + (q < 1 ? .018 * Math.exp(-q * 6) * Math.cos(o.ly) : 0)); braque(g, o.ly, o.si, tir ? C.recul * (.5 + .5 * Math.sin(t * 170)) : q >= 0 && q < 3 ? C.recul * Math.exp(-q * 4.4) * (1 - Math.exp(-q * 80)) : 0); if (D < 900) roule(g, o.dg, o.dd); if (T.radar) T.radar.rotation.y = t * 3.4; }
      g.updateMatrixWorld(true);
    }
    // traînées de vapeur au bout des ailes, dans les virages serrés
    proches.sort((a, b) => a[0] - b[0]); const pris = new Set(); for (let i = 0; i < 5; i++) { const q = proches[i], a = this.rub[i * 2], b = this.rub[i * 2 + 1]; if (!q || !q[1] || !q[2].userData.bouts[0]) { a.m.visible = b.m.visible = false; if (a.o) { a.vide(); b.vide(); a.o = null; } continue; } const o = q[1]; if (a.o !== o) { a.vide(); b.vide(); a.o = o; } const f = doux((Math.abs(o.l) / 9.81 - 2.6) / 3.2) * .6; a.m.visible = b.m.visible = true; a.maj(q[2].localToWorld(V(...q[2].userData.bouts[0])), f, cam); b.maj(q[2].localToWorld(V(...q[2].userData.bouts[1])), f, cam); }
  }
  navire(o, v, P, dt, cam) { // un bateau touché à mort s'incline et coule par l'arrière
    const b = v.b, D = cam.position.distanceTo(o.p); if (!o.mort) v.coule = 0; else { v.coule += dt; if (v.coule > 34) { b.montre(false); return; } } b.montre(D < 9000); if (D > 9000) return; if (o.mort) { v.p0 ??= o.p.clone(); const k = doux(v.coule / 26); b.g.position.y = -.2 - k * (o.type === 'vedette' ? 7 : 26); b.g.quaternion.copy(v.q0).multiply(new THREE.Quaternion().setFromEuler(EU.set(k * .34, 0, k * .22))); b.g.updateMatrixWorld(true); b.s.visible = false; return; }
    v.p0 = null; const c = o.affuts.find(a => a.cible && !a.cible.mort)?.cible; b.maj(P.t, dt, c ? P0.copy(c.p) : null); (v.q0 ??= new THREE.Quaternion()).copy(b.g.quaternion);
  }
}
