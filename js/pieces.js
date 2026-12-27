// Monnaie du jeu : pièces gagnées selon la place, prix et niveau des appareils à débloquer. Ni DOM ni 3D ici.
export const PRIX = { ah64: { niveau: 2, prix: 150 }, sr71: { niveau: 3, prix: 250 }, f35: { niveau: 4, prix: 375 }, f22: { niveau: 5, prix: 500 } };
// 20 pièces au premier, 1 au dernier, et une baisse régulière entre les deux
export const gain = (place, joueurs = 12) => joueurs < 2 ? 20 : Math.round(20 - 19 * (place - 1) / (joueurs - 1));
export class Bourse {
  constructor(solde = 0, achats = []) { this.solde = solde; this.achats = new Set(achats); }
  possede(t) { return !PRIX[t] || this.achats.has(t); }
  manque(t) { return Math.max(0, PRIX[t].prix - this.solde); }
  achete(t) { if (this.possede(t) || this.manque(t)) return false; this.solde -= PRIX[t].prix; this.achats.add(t); return true; }
}
