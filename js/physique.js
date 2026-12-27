// Lois communes à tout ce qui vole ou tombe. Unités : mètres et secondes. Aucun accès au DOM ni à la 3D.
export const G = 9.81;

// Chute dans l'air. `vt` est la vitesse limite : celle où la traînée compense exactement le poids.
export function tombe(p, v, dt, vt = 120) {
  const f = 1 / (1 + G / (vt * vt) * Math.hypot(v.x, v.y, v.z) * dt);
  v.x *= f; v.z *= f; v.y = v.y * f - G * dt; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
}

// Vol d'un avion. `n` : portance en g, perpendiculaire à la trajectoire. `tw` : poussée divisée par le poids.
// `vmax` : vitesse en palier à cette poussée. Monter ralentit et piquer accélère, sans aucune règle spéciale.
export function vole(p, v, dt, { n = 1, tw = .5, vmax = 200 } = {}) {
  const s = Math.hypot(v.x, v.y, v.z) || 1e-6, h = Math.hypot(v.x, v.z) || 1e-6, a = G * tw * (1 - (s / vmax) ** 2) / s;
  const lx = -v.x * v.y / (h * s), ly = h / s, lz = -v.z * v.y / (h * s); // direction de la portance, dans le plan vertical
  v.x += (a * v.x + G * n * lx) * dt; v.y += (a * v.y + G * n * ly - G) * dt; v.z += (a * v.z + G * n * lz) * dt;
  p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
}

// Inclinaison d'un virage tenu à altitude constante, et accélération ressentie en g
export const inclinaison = (vitesse, tauxDeVirage) => Math.atan(vitesse * tauxDeVirage / G);
export const charge = phi => 1 / Math.cos(phi);
