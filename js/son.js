// Tous les sons sont fabriqués ici, sans aucun fichier : moteurs, rotors, chenilles, canons, explosions, alertes.
// Le son voyage à 340 m/s : une explosion lointaine s'entend après l'éclair, sourde et étouffée.
import { borne } from './engins.js';

const R = Math.random, SON = 340;
export class Son {
  constructor() { this.c = null; this.volume = .7; this.muet = false; this.n = 0; this.cote = 0; this.memo = new Map(); this.bip = 0; }
  get pret() { return !!this.c && this.c.state === 'running'; }
  // À appeler depuis un clic : les navigateurs interdisent le son avant
  reveille() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume?.()?.catch?.(() => {}); return; } const A = window.AudioContext ?? window.webkitAudioContext; if (!A) return;
    try { const c = this.c = new A({ latencyHint: 'interactive' }); this.fin = c.createGain(); this.fin.gain.value = this.muet ? 0 : this.volume; const k = c.createDynamicsCompressor(); k.threshold.value = -13; k.ratio.value = 6; k.attack.value = .003; k.release.value = .18; this.ent = c.createGain(); this.ent.connect(k); const lim = c.createWaveShaper(), Y = new Float32Array(1025); for (let i = 0; i < 1025; i++) Y[i] = Math.tanh((i / 512 - 1) * 2.2) * .96; lim.curve = Y; const demi = c.createGain(); demi.gain.value = 1 / 2.2; k.connect(demi); demi.connect(lim); lim.connect(this.fin); // jamais de saturation, même en pleine bataille
      this.fin.connect(c.destination); this.jeu = c.createGain(); this.jeu.connect(this.ent); this.mot = c.createGain(); this.mot.gain.value = .36; this.mot.connect(this.ent);
      const n = c.sampleRate * 3 | 0, faire = f => { const b = c.createBuffer(1, n, c.sampleRate); f(b.getChannelData(0)); return b; }; this.blanc = faire(d => { for (let i = 0; i < n; i++) d[i] = R() * 2 - 1; }); this.brun = faire(d => { let v = 0; for (let i = 0; i < n; i++) { v = (v + (R() * 2 - 1) * .045) * .995; d[i] = v * 2.6; } const s = d[n - 1]; for (let i = 0; i < 2000; i++) d[n - 2000 + i] += (d[0] - s) * i / 2000; });
      this.moteurs(); c.resume?.()?.catch?.(() => {}); } catch { this.c = null; }
  }
  regle(volume, muet) { this.volume = volume; this.muet = muet; if (this.c) this.fin.gain.setTargetAtTime(muet ? 0 : volume, this.c.currentTime, .03); }
  // Règle un paramètre sans empiler d'événements inutiles
  va(p, v, t = .06) { if (!Number.isFinite(v)) return; const a = this.memo.get(p); if (a !== undefined && Math.abs(a - v) <= Math.abs(a) * .012 + 1e-4) return; this.memo.set(p, v); p.setTargetAtTime(v, this.c.currentTime, t); }

  /* ---------- Sons continus : l'engin du joueur ---------- */

  moteurs() {
    const c = this.c, boucle = (buf, type, f, q, ou = this.mot) => { const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; s.connect(l); l.connect(g); g.connect(ou); s.start(0, R() * 2.5); return { s, l, g }; }, osc = (type, f, fc, ou = this.mot) => { const o = c.createOscillator(), l = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = fc; g.gain.value = 0; o.connect(l); l.connect(g); g.connect(ou); o.start(); return { o, l, g }; }, J = this.jeu;
    this.m = { souffle: boucle(this.blanc, 'bandpass', 620, .5), grave: boucle(this.brun, 'lowpass', 180, .4), vent: boucle(this.blanc, 'highpass', 1500, .3), siffle: osc('triangle', 900, 5200), siffle2: osc('sine', 1700, 6000), diesel: osc('sawtooth', 46, 230), diesel2: osc('square', 23, 150), chenille: boucle(this.blanc, 'bandpass', 1500, 1.6), tourelle: osc('sawtooth', 140, 700), rafale: osc('sawtooth', 65, 900, J), rafaleB: boucle(this.blanc, 'bandpass', 900, .5, J), rafale2: osc('sawtooth', 65, 480, J), pales: boucle(this.brun, 'lowpass', 150, .8), verrou: osc('square', 880, 2600, J), alarme: osc('square', 1500, 3600, J), decro: osc('sawtooth', 330, 1500, J) };
    // battement des pales : un oscillateur lent ouvre et ferme le bruit grave
    const l = this.lfo = c.createOscillator(), w = c.createWaveShaper(), k = this.lfoG = c.createGain(), X = new Float32Array(257); for (let i = 0; i < 257; i++) X[i] = Math.max(0, i / 128 - 1) ** 2.2; w.curve = X; l.type = 'sine'; l.frequency.value = 18; k.gain.value = 0; l.connect(w); w.connect(k); k.connect(this.m.pales.g.gain); l.start();
    const l2 = this.lfo2 = c.createOscillator(), k2 = this.lfo2G = c.createGain(); l2.type = 'sine'; l2.frequency.value = 9; k2.gain.value = 0; l2.connect(k2); k2.connect(this.m.chenille.g.gain); l2.start();
  }
  // o : engin du joueur (ou null) ; E : { verrou 0..1, alarme (missile), D (distance du missile), feuVoisin, cadVoisin }
  maj(o, dt, E = {}) {
    if (!this.pret) return; const m = this.m, V = (k, v, t) => this.va(m[k].g.gain, v, t), F = (k, f) => this.va((m[k].o ?? m[k].l).frequency, f, .09); const z = {}; for (const k in m) z[k] = 0; let lfo = 0, lf2 = 0;
    if (o && !o.mort) { const r = o.regime ?? 0, q = borne(o.s / (o.T.vmax || 1), 0, 1.2);
      if (o.genre === 'avion') { const a10 = o.type === 'a10', pc = o.pc ? 1 : 0; F('souffle', 380 + 520 * r + 260 * q); z.souffle = .035 + .10 * r + .10 * pc; F('grave', 110 + 130 * r + 90 * pc); z.grave = .16 + .30 * r + .34 * pc; F('siffle', a10 ? 620 + 620 * r : 1150 + 900 * r); z.siffle = a10 ? .020 + .022 * r : .008 + .008 * r; F('siffle2', a10 ? 1240 + 1250 * r : 2900 + 1700 * r); z.siffle2 = a10 ? .011 : .005; F('vent', 900 + 1500 * q); z.vent = .05 * q * q + .05 * Math.min(1, Math.abs(o.l ?? 0) / 80) * q; }
      else if (o.genre === 'helico') { const k = o.posee ? .7 : 1; this.va(this.lfo.frequency, o.type === 'ka52' ? 15 : 19.5); lfo = 1.25 * k; z.grave = .10; F('grave', 120); F('siffle', 1500 + 60 * (o.cmd.monte || 0)); z.siffle = .010; F('siffle2', 2350); z.siffle2 = .006; F('souffle', 520); z.souffle = .035 + .03 * q; F('vent', 1000 + 900 * q); z.vent = .03 * q; }
      else { const lec = o.type === 'leclerc', e = borne(Math.abs(o.sr) / o.T.vmax, 0, 1), w = Math.max(e, Math.abs(o.cmd.avance) * .45, Math.abs(o.cmd.tourne) * .4), f = (lec ? 58 : 38) + (lec ? 62 : 44) * w; F('diesel', f); this.va(m.diesel2.o.frequency, f / 2, .09); this.va(m.diesel.l.frequency, 190 + 260 * w); z.diesel = .11 + .12 * w; z.diesel2 = .08 + .07 * w; z.grave = .10 + .14 * w; F('grave', 90 + 50 * w); if (lec) { F('siffle', 1900 + 900 * w); z.siffle = .008 * (.5 + w); } this.va(this.lfo2.frequency, 4 + 17 * e); z.chenille = .030 * e; lf2 = .030 * e; F('chenille', 1200 + 700 * e); F('tourelle', 120 + 60 * Math.min(1, o.ecart * 4)); z.tourelle = o.ecart > .012 ? .020 : 0; }
      const K = o.T.canon; if (o.feu && K) { F('rafale', Math.min(105, Math.max(28, K.cad * 1.9))); this.va(m.rafale.l.frequency, 500 + K.cal * 22); z.rafale = .22 + K.cal * .006; F('rafaleB', 700 + K.cal * 8); z.rafaleB = .24; }
      if (o.genre === 'avion' && o.decroche && !o.roule && o.tv > 2) { F('decro', 330); z.decro = Math.sin(performance.now() / 70) > -.2 ? .035 : 0; }
      if (E.verrou > 0) { this.bip += dt * (E.verrou >= 1 ? 0 : 4 + 7 * E.verrou); F('verrou', E.verrou >= 1 ? 1180 : 820); z.verrou = E.verrou >= 1 ? .030 : this.bip % 1 < .45 ? .024 : 0; }
      if (E.alarme) { this.al = (this.al ?? 0) + dt * borne(9 - E.D / 330, 3, 9); F('alarme', 1720); z.alarme = this.al % 1 < .5 ? .062 : 0; } }
    if (E.feuVoisin > .01) { F('rafale2', Math.min(105, Math.max(28, E.cadVoisin * 1.9))); z.rafale2 = .22 * E.feuVoisin; }
    for (const k in z) V(k, z[k], k === 'alarme' || k === 'verrou' || k === 'decro' ? .008 : k.startsWith('rafale') ? .018 : .09); this.va(this.lfoG.gain, lfo); this.va(this.lfo2G.gain, lf2);
  }
  silence() { if (this.pret) this.maj(null, 0); }

  /* ---------- Sons brefs ---------- */

  // Bruit filtré qui s'éteint. D : distance, elle retarde, affaiblit et étouffe. gf, gv : coup grave en dessous
  eclat({ D = 0, v = 1, d = .3, f = 2000, f2 = 300, q = .6, type = 'lowpass', brun = false, gf = 0, gv = 0, gd = d, portee = 110, retard = true, attaque = .002 }) {
    if (!this.pret || this.muet) return; const c = this.c, g = v / (1 + (D / portee) ** 1.2); if (g < .005 || this.n > 30) return; const t = c.currentTime + (retard ? Math.min(6, D / SON) : 0) + .001, loin = 1 / (1 + D / 650); let sortie = this.jeu; if (c.createStereoPanner && D > 3) { const p = c.createStereoPanner(); p.pan.value = borne(this.cote, -1, 1) * .75; p.connect(this.jeu); sortie = p; }
    const s = c.createBufferSource(), l = c.createBiquadFilter(), e = c.createGain(); s.buffer = brun ? this.brun : this.blanc; s.loop = true; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(Math.max(90, f * loin), t); l.frequency.exponentialRampToValueAtTime(Math.max(50, f2 * loin), t + d); e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(g, t + attaque); e.gain.exponentialRampToValueAtTime(Math.max(1e-5, g * .002), t + d); s.connect(l); l.connect(e); e.connect(sortie); s.start(t, R() * 2.4); s.stop(t + d + .03); this.n++; s.onended = () => { this.n--; e.disconnect(); if (sortie !== this.jeu) sortie.disconnect(); };
    if (gv) { const o = c.createOscillator(), h = c.createGain(), w = gv / (1 + (D / (portee * 1.7)) ** 1.1); o.type = 'sine'; o.frequency.setValueAtTime(gf, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, gf * .32), t + gd); h.gain.setValueAtTime(.0001, t); h.gain.linearRampToValueAtTime(w, t + .004); h.gain.exponentialRampToValueAtTime(Math.max(1e-5, w * .002), t + gd); o.connect(h); h.connect(sortie); o.start(t); o.stop(t + gd + .03); }
  }
  coup(cal, D) { const e = cal / 40; this.eclat({ D, v: .22 + .22 * e, d: .10 + .10 * e, f: 3800 - 900 * Math.min(2, e), f2: 420, gf: 150 - 30 * Math.min(2, e), gv: .24 * e, gd: .14 + .1 * e, portee: 85 + 60 * e }); }
  canon(cal, D, moi) { const e = cal / 100; this.eclat({ D, v: moi ? .95 : .8, d: .75 + .5 * e, f: 3000, f2: 90, brun: false, gf: 92, gv: .95 * e, gd: .55, portee: 240 }); this.eclat({ D, v: .75, d: 1.7, f: 420, f2: 70, brun: true, portee: 320 }); if (moi) this.recharge?.(); }
  boum(D, e = 1) { this.eclat({ D, v: .72 * Math.min(1.5, .5 + e * .6), d: .9 + .8 * e, f: 2100, f2: 80, gf: 78, gv: .7 * Math.min(1.4, e), gd: .6 + .3 * e, portee: 210 + 130 * e }); this.eclat({ D, v: .75 * Math.min(1.4, e), d: 1.6 + 1.3 * e, f: 340, f2: 55, brun: true, portee: 300 + 200 * e, attaque: .02 }); }
  flak(D) { this.eclat({ D, v: .5, d: .5, f: 1500, f2: 130, gf: 110, gv: .35, gd: .25, portee: 130 }); }
  impact(D, quoi) { if (quoi === 'metal') this.eclat({ D, v: .26, d: .16, f: 3400, f2: 1600, q: 5, type: 'bandpass', portee: 60 }); else if (R() < .5) this.eclat({ D, v: .13, d: .13, f: quoi === 'eau' ? 1400 : 2300, f2: 300, portee: 45 }); }
  touche(fort) { this.cote = 0; this.eclat({ v: .20 + .3 * fort, d: .2, f: 2500, f2: 700, q: 3, type: 'bandpass', gf: 120, gv: .3 * fort, gd: .2 }); }
  ricochet(D) { this.note(1900, 620, .34, .07 / (1 + D / 120), 'triangle', D / SON); this.eclat({ D, v: .4, d: .22, f: 4200, f2: 1900, q: 6, type: 'bandpass', portee: 120 }); }
  missile(D, e = 1) { this.eclat({ D, v: .5 * e, d: 1.3 * e, f: 2600, f2: 240, q: .5, portee: 120, attaque: .05 }); this.eclat({ D, v: .4 * e, d: 1.1 * e, f: 300, f2: 80, brun: true, portee: 150, attaque: .03 }); }
  leurre(D) { for (let i = 0; i < 4; i++) setTimeout(() => this.eclat({ D, v: .24, d: .22, f: 1900, f2: 420, gf: 160, gv: .14, gd: .1, portee: 90 }), i * 95); }
  // Note simple, pour l'interface et les alertes
  note(f, f2, d, v, type = 'sine', dans = 0) { if (!this.pret || this.muet) return; const c = this.c, t = c.currentTime + dans + .002, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g); g.connect(this.ent); o.start(t); o.stop(t + d + .02); }
  clic() { this.note(720, 720, .05, .05, 'triangle'); }
  but() { this.note(1250, 1250, .045, .06, 'square'); } // un de tes coups touche
  abattu() { this.note(520, 520, .12, .10, 'triangle'); this.note(780, 780, .22, .10, 'triangle', .11); } // un ennemi de moins
  pieces(n = 5) { for (let i = 0; i < Math.min(12, n); i++) { this.note(1480, 1480, .10, .045, 'sine', i * .075); this.note(2220, 2220, .16, .035, 'sine', i * .075 + .02); } }
  compte(go) { this.note(go ? 880 : 440, go ? 880 : 440, go ? .5 : .14, .10, 'triangle'); }
}
