/**
 * Un tourbillon de grains dorés, dessiné en direct. Il penche légèrement vers le pointeur.
 * Repère : l'origine est au centre du tourbillon, 1 unité vaut environ sa demi-hauteur.
 */

type C = CanvasRenderingContext2D;

export interface Tourbillon {
  /** lumiere : 0 = rien, 1 = tous les grains sont là */
  dessiner(ctx: C, x: number, y: number, unite: number, regard: { x: number; y: number }, t: number, lumiere: number): void;
}

const NB = 1500;
const BRAS = 3;
const TEINTES = ['#b8641f', '#e08a32', '#ffb655', '#ffe3a6'];

export const creerTourbillon = (hasard: (n: number) => number): Tourbillon => {
  // Rangés par teinte : on ne change de couleur que quatre fois par image
  const grains = Array.from({ length: NB }, (_, i) => {
    const r = 0.06 + 1.24 * hasard(i + 0.3) ** 0.8;
    const bras = (Math.floor(hasard(i + 7.1) * BRAS) / BRAS) * Math.PI * 2;
    const ecart = (hasard(i + 3.7) + hasard(i + 13.9) - 1) * 0.95;
    return {
      r,
      angle: bras + ecart - Math.log(r) * 1.9,
      vitesse: 0.16 / (0.22 + r),
      haut: (hasard(i + 21.3) + hasard(i + 33.1) - 1) * (0.1 + 0.2 * r),
      taille: 0.7 + hasard(i + 41.7) ** 3 * 2.2,
      phase: hasard(i + 55.5) * 6.28,
      teinte: Math.min(3, Math.floor((1.25 - r * 0.75 + (hasard(i + 61.9) - 0.5) * 0.9) * 2.6)),
    };
  })
    .map((g) => ({ ...g, teinte: Math.max(0, g.teinte) }))
    .sort((a, b) => a.teinte - b.teinte);

  return {
    dessiner(ctx, x, y, unite, regard, t, lumiere) {
      if (lumiere <= 0) return;
      const base = ctx.globalAlpha;
      const pas = unite < 170 ? 2 : 1;
      const penche = -0.16 + regard.x * 0.12;
      const [cos, sin] = [Math.cos(penche), Math.sin(penche)];
      const aplati = 0.4 + regard.y * 0.08;
      // Les grains arrivent de loin et se rassemblent
      const ouverture = 1 + (1 - lumiere) ** 2 * 1.4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y);

      ctx.save();
      ctx.rotate(penche);
      ctx.scale(unite * 1.25, unite * 0.62);
      const lueur = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      lueur.addColorStop(0, 'rgba(255,205,120,.62)');
      lueur.addColorStop(0.16, 'rgba(255,165,70,.32)');
      lueur.addColorStop(0.5, 'rgba(220,110,30,.12)');
      lueur.addColorStop(1, 'rgba(200,90,20,0)');
      ctx.globalAlpha = base * lumiere * (0.92 + 0.08 * Math.sin(t * 1.1));
      ctx.fillStyle = lueur;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();

      let teinte = -1;
      for (let i = 0; i < NB; i += pas) {
        const g = grains[i];
        if (g.teinte !== teinte) ctx.fillStyle = TEINTES[(teinte = g.teinte)];
        const a = g.angle + t * g.vitesse;
        const r = g.r * ouverture;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const py = pz * aplati + g.haut + Math.sin(t * 0.7 + g.phase) * 0.015;
        // Les grains proches sont plus gros et plus vifs
        const pres = 0.75 + 0.35 * (pz / 1.3);
        const s = g.taille * pres * (pas === 2 ? 1.15 : 1);
        ctx.globalAlpha = base * lumiere * pres * (0.62 + 0.3 * Math.sin(t * 1.9 + g.phase)) * Math.min(1, (1.38 - g.r) * 2.6);
        ctx.fillRect((px * cos - py * sin) * unite - s / 2, (px * sin + py * cos) * unite - s / 2, s, s);
      }
      ctx.restore();
    },
  };
};
