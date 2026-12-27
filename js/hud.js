// Affichage tête haute dessiné sur un canvas : viseur, cibles, cap, menaces, radar.
export const JAUNE = '#ffc629', ROUGE = '#ff5140', BLANC = '#fbfaf4', AMI = '#86d1ff';
const TAU = Math.PI * 2, borne = (v, a, b) => Math.min(b, Math.max(a, v));
export const km = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';

export class Hud {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.reperes = false; }
  taille(l, h) {
    const d = Math.min(2, devicePixelRatio || 1); this.l = l; this.h = h; this.k = borne(Math.min(l / 1200, h / 680), .68, 1.3);
    this.c.width = l * d; this.c.height = h * d; this.x.setTransform(d, 0, 0, d, 0, 0);
  }
  debut() { this.x.clearRect(0, 0, this.l, this.h); this.x.lineCap = 'round'; this.x.lineJoin = 'round'; }
  // Chaque trait est doublé d'un contour sombre : lisible sur la neige comme sur l'eau
  trait(chemin, coul = BLANC, e = 1.8) {
    const { x } = this; for (const [c, l] of [['rgba(12,16,18,.5)', e + 2.4], [coul, e]]) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); chemin(x); x.stroke(); }
  }
  plein(chemin, coul = BLANC) { const { x } = this; x.beginPath(); chemin(x); x.lineWidth = 2.6; x.strokeStyle = 'rgba(12,16,18,.5)'; x.stroke(); x.fillStyle = coul; x.fill(); }
  texte(t, px, py, { c = BLANC, s = 13, g = 700, a = 'center', mono = false } = {}) {
    const { x } = this; x.font = `${g} ${Math.max(12, s * this.k)}px ${mono ? "B612, 'Segoe UI', sans-serif" : "Overpass, sans-serif"}`; x.textAlign = a; x.textBaseline = 'middle';
    x.lineWidth = 3.4; x.strokeStyle = 'rgba(12,16,18,.62)'; x.strokeText(t, px, py); x.fillStyle = c; x.fillText(t, px, py);
  }
  // Étiquette de repère reliée à un point, pour lire la maquette
  repere(t, px, py, lx = px, ly = py, a = lx < px ? 'right' : 'left') {
    if (!this.reperes) return; const { x } = this; x.font = '700 13px Overpass, sans-serif'; const l = x.measureText(t).width + 14; let g = a === 'left' ? lx : a === 'right' ? lx - l : lx - l / 2; g = borne(g, 8, this.l - l - 8);
    const bx = px > g + l ? g + l : px < g ? g : px; if (Math.hypot(bx - px, ly - py) > 14) { x.strokeStyle = 'rgba(12,16,18,.55)'; x.lineWidth = 4; x.beginPath(); x.moveTo(px, py); x.lineTo(bx, ly); x.stroke(); x.strokeStyle = JAUNE; x.lineWidth = 1.8; x.stroke(); }
    x.fillStyle = JAUNE; x.fillRect(g, ly - 11, l, 22); x.fillStyle = '#14171a'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(t, g + 7, ly + 1);
  }
  viseur(ax, ay, nx, ny) {
    const { k } = this, r = 19 * k;
    if (Math.hypot(ax - nx, ay - ny) > r + 8) { const a = Math.atan2(ny - ay, nx - ax); this.trait(x => { x.moveTo(ax + Math.cos(a) * (r + 3), ay + Math.sin(a) * (r + 3)); x.lineTo(nx - Math.cos(a) * 9 * k, ny - Math.sin(a) * 9 * k); }, 'rgba(251,250,244,.5)', 1); }
    this.trait(x => x.arc(ax, ay, r, 0, TAU), BLANC, 2.4); this.plein(x => x.arc(ax, ay, 1.9 * k, 0, TAU));
    this.trait(x => { const a = 5 * k, b = 13 * k; x.moveTo(nx - b, ny); x.lineTo(nx - a, ny); x.moveTo(nx + a, ny); x.lineTo(nx + b, ny); x.moveTo(nx, ny + a); x.lineTo(nx, ny + b); }, BLANC, 2);
  }
  cible({ x: px, y: py, nom, app, d, vie = 1, r = 26, choisie, verrou = 0, helico, sol, bateau, ami }) {
    const { k } = this, ROUGE = ami ? AMI : '#ff5140'; r = Math.max(15 * k, r);
    if (!choisie) {
      const y = py - r - 9 * k, s = 6 * k;
      if (helico) this.trait(x => { x.moveTo(px - s, y - s); x.lineTo(px + s, y + s); x.moveTo(px + s, y - s); x.lineTo(px - s, y + s); }, ROUGE, 2.6);
      else if (sol) this.plein(x => x.rect(px - s * .85, y - s * .7, s * 1.7, s * 1.4), ROUGE);
      else if (bateau) { this.plein(x => { x.moveTo(px - s * 1.5, y - s * .3); x.lineTo(px + s * 1.7, y - s * .3); x.lineTo(px + s, y + s * .75); x.lineTo(px - s, y + s * .75); x.closePath(); x.rect(px - s * .45, y - s * .95, s * .9, s * .65); }, ROUGE); }
      else this.plein(x => { x.moveTo(px - s, y - s * .8); x.lineTo(px + s, y - s * .8); x.lineTo(px, y + s * .8); x.closePath(); }, ROUGE);
      if (d < 5200) this.texte(km(d), px, y - 16 * k, { s: 12.5, mono: true }); return;
    }
    const e = r * .42; this.trait(x => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(px + a * r, py + b * (r - e)); x.lineTo(px + a * r, py + b * r); x.lineTo(px + a * (r - e), py + b * r); } }, ROUGE, 2.8);
    const o = verrou > 0 ? r * .62 : 0; this.texte(nom, px, py - r - o - 31 * k, { s: 16, g: 800 }); this.texte(app, px, py - r - o - 14 * k, { s: 12.5, g: 600 });
    const L = 52 * k, y = py + r + o + 10 * k; this.x.fillStyle = 'rgba(12,16,18,.6)'; this.x.fillRect(px - L / 2 - 1, y - 1, L + 2, 5 * k + 2); this.x.fillStyle = ROUGE; this.x.fillRect(px - L / 2, y, L * vie, 5 * k);
    this.texte(km(d), px, y + 17 * k, { s: 13.5, mono: true });
    if (verrou > 0) { const R = r * 1.62; this.trait(x => x.arc(px, py, R, 0, TAU), 'rgba(255,198,41,.28)', 1.4); this.trait(x => x.arc(px, py, R, -Math.PI / 2, -Math.PI / 2 + TAU * verrou), JAUNE, 3); if (verrou >= 1) this.texte('Verrouillé', px, py + R + 45 * k, { c: JAUNE, s: 14, g: 800 }); }
  }
  // Missile ou roquette qui arrive : losange qui clignote, nom et distance
  projectile(px, py, d, nom, t) { const { k } = this, r = 13 * k; this.x.globalAlpha = .7 + .3 * Math.sin(t * 16); this.trait(x => { x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.closePath(); }, ROUGE, 2.6); this.x.globalAlpha = 1; if (!nom) return; this.texte(nom, px, py - r - 11 * k, { s: 14, g: 800 }); this.texte(km(d), px, py + r + 12 * k, { s: 12.5, mono: true }); }
  // Lunette de tir. Les graduations sont placées avec la vraie chute de l'obus : v0 est sa vitesse, fov l'angle de vue
  lunette(fov, v0, gradue = true) {
    const { x, l, h, k } = this, cx = l / 2, cy = h / 2, R = Math.min(h * .47, l * .47), px = h / 2 / Math.tan(fov * Math.PI / 360), y = d => cy + 9.81 * d / (2 * v0 * v0) * px, pas = [200, 400, 500, 1000, 2000].find(p => y(p) - cy >= 17) ?? 2000;
    x.fillStyle = '#060708'; x.beginPath(); x.rect(0, 0, l, h); x.arc(cx, cy, R, 0, TAU, true); x.fill(); const g = x.createRadialGradient(cx, cy, R * .82, cx, cy, R); g.addColorStop(0, 'rgba(6,7,8,0)'); g.addColorStop(1, 'rgba(6,7,8,.9)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill();
    this.trait(c => { for (const s of [-1, 1]) { c.moveTo(cx + s * 22 * k, cy); c.lineTo(cx + s * R * .62, cy); } c.moveTo(cx, gradue ? y(pas * 4) + 12 * k : cy + 22 * k); c.lineTo(cx, cy + R * .62); c.moveTo(cx - 9 * k, cy + 10 * k); c.lineTo(cx, cy); c.lineTo(cx + 9 * k, cy + 10 * k); }, BLANC, 1.8);
    if (gradue) for (let i = 1; i <= 4; i++) { const q = y(pas * i), e = (i % 2 ? 9 : 15) * k; this.trait(c => { c.moveTo(cx - e, q); c.lineTo(cx + e, q); }, BLANC, 1.8); if (i % 2 === 0) this.texte(km(pas * i), cx - 24 * k, q, { s: 12, mono: true, a: 'right' }); }
  }
  // Un de tes coups a touché
  touche(px, py, f, tue) { const { k } = this, a = 9 * k, b = (17 + 7 * f) * k; this.x.globalAlpha = Math.min(1, f * 2); this.trait(x => { for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { x.moveTo(px + i * a, py + j * a); x.lineTo(px + i * b, py + j * b); } }, tue ? ROUGE : BLANC, 2.6); this.x.globalAlpha = 1; }
  avance(tx, ty, px, py) {
    const { k } = this, r = 9 * k, a = Math.atan2(py - ty, px - tx), D = Math.hypot(px - tx, py - ty);
    if (D > 34 * k) this.trait(x => { x.setLineDash([5, 6]); x.moveTo(tx + Math.cos(a) * 24 * k, ty + Math.sin(a) * 24 * k); x.lineTo(px - Math.cos(a) * r, py - Math.sin(a) * r); }, 'rgba(255,198,41,.75)', 1.3); this.x.setLineDash([]);
    this.trait(x => x.arc(px, py, r, 0, TAU), JAUNE, 2.4); this.plein(x => x.arc(px, py, 2.4 * k, 0, TAU), JAUNE);
  }
  // Cible hors champ : flèche au bord de l'écran
  bord(a, d, coul = ROUGE, pris = []) {
    const { l, h, k } = this, m = 74 * k, cx = l / 2, cy = h / 2, c = Math.cos(a), s = Math.sin(a), t = Math.min((cx - m) / Math.abs(c || 1e-6), (cy - (s < 0 ? 176 : 150) * k) / Math.abs(s || 1e-6)), x0 = cx + c * t; let y0 = cy + s * t; while (pris.some(p => Math.abs(p[0] - x0) < 90 && Math.abs(p[1] - y0) < 27 * k)) y0 -= 28 * k; pris.push([x0, y0]);
    this.plein(x => { const q = 11 * k; x.moveTo(x0 + c * q, y0 + s * q); x.lineTo(x0 - c * q * .6 - s * q * .8, y0 - s * q * .6 + c * q * .8); x.lineTo(x0 - c * q * .1, y0 - s * q * .1); x.lineTo(x0 - c * q * .6 + s * q * .8, y0 - s * q * .6 - c * q * .8); x.closePath(); }, coul);
    this.texte(km(d), x0 - c * 34 * k, y0 - s * 24 * k, { s: 12.5, mono: true }); return [x0, y0];
  }
  menace(a, d, t) {
    const { k } = this, cx = this.l / 2, cy = this.h / 2, R = Math.min(215 * k, this.h * .31, this.l * .36), w = .2 + .05 * Math.sin(t * 14);
    this.trait(x => x.arc(cx, cy, R, a - w, a + w), ROUGE, 6); this.plein(x => { const c = Math.cos(a), s = Math.sin(a), q = R + 9 * k; x.moveTo(cx + c * (q + 15 * k), cy + s * (q + 15 * k)); x.lineTo(cx + c * q - s * 9 * k, cy + s * q + c * 9 * k); x.lineTo(cx + c * q + s * 9 * k, cy + s * q - c * 9 * k); x.closePath(); }, ROUGE);
    this.texte(km(d), cx + Math.cos(a) * (R + 46 * k), cy + Math.sin(a) * (R + 38 * k), { s: 14, mono: true }); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
  }
  cap(deg, y) {
    const { k, l } = this, L = Math.min(330 * k, l * .5), pxd = L / 90, cx = l / 2, N = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
    for (let d = Math.ceil((deg - 45) / 5) * 5; d <= deg + 45; d += 5) {
      const q = ((d % 360) + 360) % 360, px = cx + (d - deg) * pxd, f = 1 - Math.abs(d - deg) / 47, gr = q % 15 === 0; this.x.globalAlpha = borne(f * 1.7, 0, 1);
      this.trait(x => { x.moveTo(px, y); x.lineTo(px, y + (gr ? 8 : 4) * k); }, BLANC, 1.4); if (q in N || (gr && q % 45 !== 0)) this.texte(N[q] ?? String(q), px, y + 19 * k, { s: q in N ? 15 : 12, g: q in N ? 800 : 600 });
    }
    this.x.globalAlpha = 1; this.plein(x => { x.moveTo(cx, y - 2 * k); x.lineTo(cx - 6 * k, y - 11 * k); x.lineTo(cx + 6 * k, y - 11 * k); x.closePath(); }, JAUNE);
  }
  // Panneau d'aérodrome sous un lieu : jaune sur noir, comme ceux posés au bord des pistes
  panneau(t, px, py) { const { x, k } = this; x.font = `800 ${Math.max(13, 15 * k)}px Overpass, sans-serif`; const l = x.measureText(t).width + 16 * k, h = 25 * k; py += 9 * k; x.fillStyle = '#0d0f11'; x.beginPath(); x.roundRect(px - l / 2, py, l, h, 3); x.moveTo(px - 5 * k, py + 1); x.lineTo(px + 5 * k, py + 1); x.lineTo(px, py - 6 * k); x.fill(); x.strokeStyle = JAUNE; x.lineWidth = 2; x.beginPath(); x.roundRect(px - l / 2 + 2.5, py + 2.5, l - 5, h - 5, 2); x.stroke(); x.fillStyle = JAUNE; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, px, py + h / 2 + 1.5 * k); }
  // Point d'impact estimé des roquettes
  roquettes(px, py) { const { k } = this, r = 30 * k; this.trait(x => { x.setLineDash([9 * k, 7 * k]); x.arc(px, py, r, 0, TAU); }, JAUNE, 2.2); this.x.setLineDash([]); this.trait(x => { for (const a of [0, 1, 2, 3]) { const c = Math.cos(a * TAU / 4), s = Math.sin(a * TAU / 4); x.moveTo(px + c * r * .72, py + s * r * .72); x.lineTo(px + c * r * 1.25, py + s * r * 1.25); } }, JAUNE, 2); }
}

// Radar rond, orienté vers l'avant. pts : [{x, z, helico, choisie}] en mètres monde.
export function radar(cv, carte, moi, cap, pts, portee, t, DEMI, pistes) {
  const d = Math.min(2, devicePixelRatio || 1), L = cv.clientWidth; if (!L) return; if (cv.width !== L * d) cv.width = cv.height = L * d;
  const x = cv.getContext('2d'), R = L / 2, e = (R - 3) / portee; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, L, L); x.save(); x.beginPath(); x.arc(R, R, R - 2, 0, TAU); x.clip();
  x.fillStyle = '#0e3340'; x.fillRect(0, 0, L, L); x.translate(R, R); x.rotate(-cap);
  const k = 2 * DEMI * e; x.globalAlpha = .85; x.drawImage(carte, (-DEMI - moi.x) * e, (-DEMI - moi.z) * e, k, k); x.globalAlpha = 1; x.fillStyle = 'rgba(14,22,26,.42)'; x.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3); x.restore();
  x.strokeStyle = 'rgba(251,250,244,.28)'; x.lineWidth = 1; for (const q of [1 / 3, 2 / 3]) { x.beginPath(); x.arc(R, R, (R - 3) * q, 0, TAU); x.stroke(); }
  x.beginPath(); x.moveTo(R, R); const f = .54; x.arc(R, R, R - 3, -Math.PI / 2 - f, -Math.PI / 2 + f); x.closePath(); x.fillStyle = 'rgba(251,250,244,.10)'; x.fill();
  const c = Math.cos(-cap), s = Math.sin(-cap);
  for (const p of pistes ?? []) { // les pistes, numérotées
    const v = (i, m) => { let a = (p.x + Math.cos(p.a) * i - moi.x) * e, b = (p.z + Math.sin(p.a) * i - moi.z) * e; [a, b] = [a * c - b * s, a * s + b * c]; const D = Math.hypot(a, b); if (m && D > m) { a *= m / D; b *= m / D; } return [R + a, R + b]; };
    x.save(); x.beginPath(); x.arc(R, R, R - 3, 0, TAU); x.clip(); x.strokeStyle = 'rgba(12,16,18,.8)'; x.lineWidth = 5; x.beginPath(); x.moveTo(...v(-p.l)); x.lineTo(...v(p.l)); x.stroke(); x.strokeStyle = BLANC; x.lineWidth = 2.4; x.stroke(); x.restore();
    const [a, b] = v(-p.sens * p.l * .1, R - 11), y = p.n === 1 ? b + 15 : b; x.fillStyle = '#0d0f11'; x.fillRect(R > 0 ? a - 7.5 : a, y - 8, 15, 16); x.strokeStyle = JAUNE; x.lineWidth = 1.4; x.strokeRect(a - 7.5, y - 8, 15, 16); x.fillStyle = JAUNE; x.font = '800 12px Overpass, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(p.n), a, y + 1);
  }
  for (const p of pts) {
    let a = (p.x - moi.x) * e, b = (p.z - moi.z) * e; [a, b] = [a * c - b * s, a * s + b * c]; const D = Math.hypot(a, b), m = R - 9, hors = D > m; if (hors) { a *= m / D; b *= m / D; }
    x.fillStyle = x.strokeStyle = p.choisie ? JAUNE : p.ami ? AMI : ROUGE; x.globalAlpha = p.pale ? .38 : hors ? .6 : 1; const q = p.choisie ? 5.5 : 4.4; x.beginPath();
    if (p.helico) { x.lineWidth = 2.2; x.moveTo(R + a - q * .8, R + b - q * .8); x.lineTo(R + a + q * .8, R + b + q * .8); x.moveTo(R + a + q * .8, R + b - q * .8); x.lineTo(R + a - q * .8, R + b + q * .8); x.stroke(); }
    else if (p.sol) x.fillRect(R + a - q * .8, R + b - q * .8, q * 1.6, q * 1.6);
    else if (p.bateau) { const u = (p.cap ?? 0) - cap, C = Math.cos(u), S = Math.sin(u), v = (i, j) => [R + a + i * C - j * S, R + b + i * S + j * C]; x.moveTo(...v(0, -q * 1.9)); x.lineTo(...v(q * .75, -q * .6)); x.lineTo(...v(q * .75, q * 1.5)); x.lineTo(...v(-q * .75, q * 1.5)); x.lineTo(...v(-q * .75, -q * .6)); x.closePath(); x.fill(); }
    else { const u = (p.cap ?? 0) - cap, C = Math.cos(u), S = Math.sin(u), v = (i, j) => [R + a + i * C - j * S, R + b + i * S + j * C]; x.moveTo(...v(0, -q * 1.35)); x.lineTo(...v(q, q)); x.lineTo(...v(0, q * .45)); x.lineTo(...v(-q, q)); x.closePath(); x.fill(); }
    x.globalAlpha = 1;
  }
  x.fillStyle = BLANC; x.beginPath(); x.moveTo(R, R - 8); x.lineTo(R + 6, R + 6); x.lineTo(R, R + 3); x.lineTo(R - 6, R + 6); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(251,250,244,.85)'; x.lineWidth = 2; x.beginPath(); x.arc(R, R, R - 2, 0, TAU); x.stroke();
  const n = -cap - Math.PI / 2; x.fillStyle = BLANC; x.font = '800 13px Overpass, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N', R + Math.cos(n) * (R - 14), R + Math.sin(n) * (R - 14));
}
