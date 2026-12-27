// Souris, clavier, manette et doigts, traduits en mouvements de visée et en ordres pour l'engin.
import { borne } from './engins.js';

const JEU = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'KeyF', 'KeyR', 'KeyT', 'KeyX', 'KeyV', 'KeyB', 'KeyM', 'KeyH', 'KeyP', 'Escape', 'Enter', 'ShiftLeft', 'ShiftRight', 'Slash', 'Quote']);
const UNE = { KeyR: 'arme', KeyT: 'cible', KeyX: 'leurre', KeyV: 'vue', KeyM: 'son', KeyH: 'aide', KeyP: 'pause', Escape: 'pause', Enter: 'entree' };
export const BOUTONS = { 2: 'leurre', 3: 'cible', 4: 'arme', 9: 'pause', 11: 'vue' };
const courbe = v => Math.sign(v) * Math.abs(v) ** 1.7;

export class Commandes {
  // zone : élément qui capture la souris ; R : réglages ; fait(nom) : action ponctuelle
  constructor(zone, manette, R, fait) {
    Object.assign(this, { zone, manette, R, fait }); this.T = new Set(); this.b = [false, false, false]; this.mx = this.my = 0; this.cx = this.cy = 0; this.actif = false; this.refus = 0; this.demande = this.tCap = 0; this.prise = false; this.libre = false; this.voulu = false; this.tA = this.tB = 0; this.doigts = null; this.freineVisee = 1;
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey && e.code !== 'ControlLeft' || e.altKey || e.target.matches?.('select, input')) return; if (this.actif && JEU.has(e.code)) e.preventDefault(); if (e.repeat) return; this.T.add(e.code); if (UNE[e.code]) this.fait(UNE[e.code]); else if (e.code === 'Tab' && this.actif) this.fait('pointage'); });
    addEventListener('keyup', e => { this.T.delete(e.code); if (e.code === 'Tab' && this.actif) { e.preventDefault(); this.fait('pointage-fin'); } });
    addEventListener('blur', () => this.lache());
    document.addEventListener('pointerlockchange', () => { this.prise = document.pointerLockElement === zone; this.demande = 0; if (this.prise) { this.libre = false; this.refus = 0; this.mx = this.my = 0; if (!this.actif) { this.voulu = true; document.exitPointerLock(); return; } } else { this.lache(); if (this.actif && !this.voulu) { if (performance.now() - this.tCap > 900) this.fait('pause'); else this.libre = true; } } this.voulu = false; }); // accordée trop tard, la capture est rendue ; perdue juste après la demande, ce n'est pas Échap
    document.addEventListener('mousemove', e => { if (this.prise) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.mx += e.movementX; this.my += e.movementY; } } else { const r = zone.getBoundingClientRect(); this.cx = borne(((e.clientX - r.left) / r.width - .5) * 2, -1, 1); this.cy = borne(((e.clientY - r.top) / r.height - .5) * 2, -1, 1); } });
    zone.addEventListener('mousedown', e => { if (!this.actif || this.doigts) return; e.preventDefault(); const deja = this.libre; if (!this.prise && this.refus < 2) this.capture(true); if (this.prise || deja) this.b[e.button] = true; });
    addEventListener('mouseup', e => { this.b[e.button] = false; }); zone.addEventListener('contextmenu', e => { if (this.actif) e.preventDefault(); });
  }
  lache() { this.T.clear(); this.b.fill(false); this.mx = this.my = 0; }
  // Capture la souris. Certains navigateurs ou cadres refusent : la souris agit alors comme un manche autour du centre
  capture(clic = false) {
    this.actif = true; const z = this.zone, t = performance.now(); if (this.manette.active || this.doigts || document.pointerLockElement === z || (this.demande && t - this.demande < 2500)) return; this.demande = this.tCap = t; const non = () => { this.demande = 0; if (clic) this.refus++; this.libre = true; this.fait('libre'); };
    if (!z.requestPointerLock) { this.refus = 9; non(); return; } const simple = () => { try { z.requestPointerLock()?.catch?.(non); } catch { non(); } };
    try { const p = z.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(e => e?.name === 'NotSupportedError' ? simple() : non()); } catch { simple(); } setTimeout(() => { if (this.actif && !this.prise) this.libre = true; }, 600);
  }
  relache() { this.actif = false; this.lache(); if (document.pointerLockElement) { this.voulu = true; document.exitPointerLock(); } }
  a(...c) { return c.some(k => this.T.has(k)) ? 1 : 0; }
  // Déplacement de la visée depuis la dernière image, en radians : [vers la droite, vers le haut]
  visee(dt, avion) {
    const R = this.R; let x = this.mx * .0021 * R.sens, y = -this.my * .0021 * R.sens; this.mx = this.my = 0;
    if (this.libre && !this.prise && !this.manette.active && !this.doigts) { const f = v => Math.sign(v) * Math.max(0, Math.abs(v) - .06) ** 1.35 * 1.9 * R.sens; x += f(this.cx) * dt; y -= f(this.cy) * dt; }
    if (this.manette.active && !avion) { const s = this.manette.s, k = R.sensM * this.freineVisee; x += courbe(s.rx) * 2.1 * k * dt; y -= courbe(s.ry) * 1.6 * k * dt; } // stick droit : la caméra, et la tourelle qui la suit
    if (this.doigts) { const d = this.doigts.visee(dt, avion); x += d[0]; y += d[1]; }
    return [x, avion && R.inverse ? -y : y];
  }
  // Manette, en avion : le stick gauche pilote l'appareil et ne touche pas à la caméra. Rend [à droite, vers le haut], de -1 à 1
  manche() { const s = this.manette.s, k = this.R.sensM ** .5; return [borne(courbe(s.x) * k, -1, 1), borne(-courbe(s.y) * k, -1, 1) * (this.R.inverse ? -1 : 1)]; }
  // Tourner la caméra autour de l'avion : stick droit, ou C pour regarder derrière
  regard() { return this.manette.active ? [this.manette.s.rx, this.manette.s.ry] : this.a('KeyC') || this.a('KeyB') ? [1, 0] : [0, 0]; }
  ordres(o, dt) {
    const c = o.cmd, m = this.manette.active ? this.manette.s : null, b = i => m ? m.b[i] ?? 0 : 0, D = this.doigts, maj = this.a('ShiftLeft', 'ShiftRight'), axe = (p, n, v = 0) => borne(p - n + v, -1, 1);
    const av = this.a('KeyW', 'ArrowUp'), re = this.a('KeyS', 'ArrowDown'), ga = this.a('KeyA', 'ArrowLeft'), dr = this.a('KeyD', 'ArrowRight'), es = this.a('Space');
    c.tir = this.b[0] || b(7) > .3 || !!D?.tir; c.tir2 = this.b[2] || !!this.a('KeyF') || b(5) > .5 || !!D?.tir2; this.lunette = false; this.tA = b(0) > .5 ? this.tA + dt : 0; this.tB = b(1) > .5 ? this.tB + dt : 0;
    if (o.genre === 'avion') { c.gaz = borne(c.gaz + (av - re + b(0) - b(1) + (D?.gaz ?? 0)) * dt * .8, 0, 1); c.pc = !!maj || this.tA > .3 || !!D?.fonce; if (c.pc) c.gaz = 1; c.frein = !!es || this.tB > .3; c.roulis = axe(dr, ga, b(15) - b(14)); }
    else if (o.genre === 'helico') { c.avance = axe(av, re, (m ? -m.y : 0) + (D?.y ?? 0)); c.cote = axe(dr, ga, b(15) - b(14) + (D?.x ?? 0)); c.lacet = m ? courbe(m.x) : null; c.monte = axe(es, this.a('KeyC'), b(0) - b(1) + (D?.gaz ?? 0)); c.pc = !!maj || b(10) > .5 || !!D?.fonce; }
    else { c.avance = axe(av, re, (m ? -m.y : 0) + (D?.y ?? 0)); c.tourne = axe(dr, ga, (m ? m.x : 0) + (D?.x ?? 0)); c.frein = !!es || b(1) > .5; this.lunette = !!maj || b(6) > .3 || !!D?.zoom; }
  }
}
