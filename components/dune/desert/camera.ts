/** Géométrie partagée entre le rendu WebGL et les petits éléments dessinés en 2D. Unités : pixels CSS. */

export const HAUT_CAM = 46;
const PROCHE = 60;
const LOIN = 9000;

/** Étendue des images du relief, en unités de focale, l'origine étant l'horizon au centre (y vers le haut) */
export const RELIEF = { x0: -0.71, x1: 0.71, y0: -0.42, y1: 0.18 };

export interface Cadre {
  l: number;
  h: number;
  /** Hauteur de l'horizon depuis le HAUT */
  horizon: number;
  focale: number;
  soleil: { x: number; y: number; r: number };
  lune2: { x: number; y: number; r: number };
  /** Zone de lecture : centre et demi-axes */
  texte: { x: number; y: number; rx: number; ry: number };
}

export function cadrer(l: number, h: number): Cadre {
  const portrait = l < 768;
  // Même colonne que l'accueil : max-w-5xl (1024 px) centré, photo de 256 px à gauche
  const colonne = Math.min(1024, l - 48);
  return {
    l,
    h,
    horizon: h * (portrait ? 0.695 : 0.665),
    focale: portrait ? Math.max(h * 0.82, l * 0.78) : Math.max(h * 1.3, l * 0.78),
    soleil: portrait
      ? { x: l * 0.85, y: h * 0.13, r: l * 0.052 }
      : l < 1200
        ? { x: l * 0.9, y: h * 0.155, r: h * 0.026 } // au-dessus du nom, faute de place à droite
        : { x: l * 0.9, y: h * 0.505, r: Math.min(h * 0.036, l * 0.024) }, // bas sur l'horizon, à droite du paragraphe
    lune2: portrait
      ? { x: l * 0.15, y: h * 0.215, r: l * 0.028 }
      : l < 1200
        ? { x: l * 0.8, y: h * 0.13, r: h * 0.014 }
        : { x: l * 0.83, y: h * 0.548, r: Math.min(h * 0.018, l * 0.0125) },
    texte: portrait
      ? { x: l * 0.5, y: h * 0.6, rx: l * 0.62, ry: h * 0.32 }
      : { x: l / 2 + colonne * 0.14, y: h * 0.51, rx: colonne * 0.44, ry: h * 0.27 },
  };
}

export const coder = (z: number) =>
  0.88 * Math.min(1, Math.max(0, Math.log(z / PROCHE) / Math.log(LOIN / PROCHE)));
export const decoder = (a: number) => PROCHE * Math.exp((a / 0.88) * Math.log(LOIN / PROCHE));

/** Projette un point du monde à l'écran */
export const projeter = (c: Cadre, x: number, y: number, z: number) => ({
  x: c.l / 2 + (c.focale * x) / z,
  y: c.horizon - (c.focale * (y - HAUT_CAM)) / z,
});

export interface Vue {
  /** Décalage du premier plan à la souris, px CSS (y vers le bas) */
  dx: number;
  dy: number;
  /** Descente des lointains au défilement, px CSS */
  defil: number;
}

/** Décalage à l'écran d'un objet situé à la profondeur z : même formule que decalage() côté GLSL */
export const parallaxe = (v: Vue, z: number) => {
  const a = coder(z) / 0.88;
  return { x: v.dx * (1 - a), y: v.dy * (1 - a) + v.defil * a };
};

/** Une crête vue à l'écran : un point par pas en x */
export interface Crete {
  points: { x: number; y: number; z: number }[];
}

export interface EtatVer {
  x: number;
  z: number;
  cap: number;
  dos: number;
  sillage: number;
  parcours: number;
  taille: number;
}

/** Aucune silhouette ne doit se promener derrière une ligne de texte ou un bouton */
export const sousLeTexte = (c: Cadre, x: number, y: number) =>
  c.l < 768
    ? (y < c.h * 0.855 && x > c.l * 0.15 && x < c.l * 0.85) || (y < c.h * 0.93 && x > c.l * 0.33 && x < c.l * 0.67)
    : y < c.h * 0.745 && Math.abs(x - c.texte.x) < c.texte.rx * 0.95;
