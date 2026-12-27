// Manette : lit les boutons et les sticks (disposition standard : Xbox, PlayStation, Switch Pro) et les traduit en gestes.
const GESTES = { 0: 'ok', 1: 'retour', 3: 'boutique', 9: 'menu', 12: 'haut', 13: 'bas', 14: 'gauche', 15: 'droite' }, REPETE = new Set(['haut', 'bas', 'gauche', 'droite']);
const NOMS = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options'], switch: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+'] };
const mort = v => Math.abs(v) < .18 ? 0 : (v - Math.sign(v) * .18) / .82; // zone morte : un stick usé ne dérive pas

export class Manette {
  // Dans les menus : geste(nom) à chaque appui, stick(x, y, dt) pour le stick droit. En jeu : bouton(i, appuyé). change(active) quand on prend ou lâche la manette
  constructor({ geste, stick, change, bouton }) {
    this.geste = geste; this.stick = stick; this.change = change; this.bouton = bouton; this.enJeu = false; this.s = { x: 0, y: 0, rx: 0, ry: 0, b: [] }; this.av = []; this.active = false; this.genre = 'xbox'; this.avant = {}; this.tenu = {}; this.t = 0; this.tourne = false;
    addEventListener('gamepadconnected', () => this.demarre()); addEventListener('gamepaddisconnected', () => { if (!this.lire()) this.bascule(false); });
    for (const n of ['pointerdown', 'keydown']) addEventListener(n, e => { if (e.isTrusted && this.active) this.bascule(false); }, true); // souris ou clavier : on revient à leurs touches
    if (this.lire()) this.demarre();
  }
  lire() { try { return [...navigator.getGamepads()].find(g => g && g.connected && g.buttons.length > 9) ?? null; } catch { return null; } } // certains sites bloquent l'accès à la manette
  nom(i) { return NOMS[this.genre][i]; }
  bascule(v) { if (this.active === v) return; this.active = v; this.change(v); }
  demarre() { if (this.tourne) return; this.tourne = true; const f = t => { const g = this.lire(); if (!g) { this.tourne = false; return; } requestAnimationFrame(f); if (!document.hidden) this.maj(g, t); }; requestAnimationFrame(f); }
  maj(g, t) {
    const dt = Math.min(.05, (t - this.t) / 1000); this.t = t; const id = g.id.toLowerCase(); this.genre = /xbox|xinput|045e/.test(id) ? 'xbox' : /054c|dualsense|dualshock|playstation|wireless controller/.test(id) ? 'ps' : /057e|nintendo|switch|joy-con/.test(id) ? 'switch' : 'xbox';
    const x = mort(g.axes[0] ?? 0), y = mort(g.axes[1] ?? 0), rx = mort(g.axes[2] ?? 0), ry = mort(g.axes[3] ?? 0), E = {}, B = g.buttons.map(b => b.value || (b.pressed ? 1 : 0)); this.s = { x, y, rx, ry, b: B }; const AV = this.av; this.av = B.map(v => v > .5); for (const i in GESTES) E[GESTES[i]] = !!g.buttons[i]?.pressed;
    if (Math.abs(x) > .55 && Math.abs(x) > Math.abs(y)) E[x > 0 ? 'droite' : 'gauche'] = true; if (Math.abs(y) > .55 && Math.abs(y) >= Math.abs(x)) E[y > 0 ? 'bas' : 'haut'] = true;
    if (!this.active && (Object.values(E).some(Boolean) || rx || ry || g.buttons.some(b => b.pressed))) { this.bascule(true); this.avant = E; for (const k in E) this.tenu[k] = t + 400; return; } // le premier appui réveille seulement l'affichage
    if (!this.active) return; if (this.enJeu) { this.avant = E; this.av.forEach((v, i) => { if (v !== !!AV[i]) this.bouton(i, v); }); return; } for (const k in E) { if (!E[k]) continue; if (!this.avant[k]) { this.tenu[k] = t + 380; this.geste(k); } else if (REPETE.has(k) && t > this.tenu[k]) { this.tenu[k] = t + 130; this.geste(k); } }
    this.avant = E; if (rx || ry) this.stick(rx, ry, dt);
  }
  vibre(fort, fin, ms) { if (!this.active || this.muette) return; const g = this.lire(); try { g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, fort), weakMagnitude: Math.min(1, fin) })?.catch?.(() => {}); } catch { /* pas de moteur de vibration */ } }
}
// Élément à choisir dans une direction, en partant de `de` : le plus proche, en pénalisant l'écart de côté
export function voisin(L, de, dir) {
  const c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r]; }, [x, y, r0] = c(de), dx = dir === 'droite' ? 1 : dir === 'gauche' ? -1 : 0, dy = dir === 'bas' ? 1 : dir === 'haut' ? -1 : 0; let b = 1e9, m = null;
  for (const e of L) { if (e === de) continue; const [u, v, r] = c(e), p = (u - x) * dx + (v - y) * dy, vide = dx ? Math.max(0, r.top - r0.bottom, r0.top - r.bottom) : Math.max(0, r.left - r0.right, r0.left - r.right), lat = Math.abs((u - x) * dy) + Math.abs((v - y) * dx); if (p < 6) continue; const s = p + lat * .6 + vide * 3; if (s < b) { b = s; m = e; } }
  return m;
}
