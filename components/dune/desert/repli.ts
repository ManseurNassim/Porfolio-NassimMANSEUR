/** Sans WebGL : le même plan, peint une fois en canvas 2D. Moins de matière, même lumière, même cadrage. */
import type { Cadre, Crete } from './camera';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ligne de crête : bosses asymétriques, arête vive au sommet, douce au vent */
const profil = (x: number, graine: number, onde: number) => {
  const t = x / onde + graine + Math.sin(x / (onde * 1.7) + graine * 5) * 0.22;
  const i = Math.floor(t);
  const f = t - i;
  const v = 0.5 + 0.5 * Math.abs(Math.sin(i * 12.9 + graine * 7));
  return v * (f < 0.36 ? (f / 0.36) ** 1.25 : (1 - (f - 0.36) / 0.64) ** 1.6);
};

export function peindreRepli(ctx: CanvasRenderingContext2D, c: Cadre, nuit: boolean): Crete | null {
  const { l, h, horizon } = c;
  const ciel = ctx.createLinearGradient(0, 0, 0, horizon);
  const etapes = nuit ? ['#0d0b14', '#171422', '#2c2739'] : ['#f1deba', '#f8ebd0', '#f4e1c0'];
  etapes.forEach((e, i) => ciel.addColorStop(i / 2, e));
  ctx.fillStyle = ciel;
  ctx.fillRect(0, 0, l, h);

  const lueur = (x: number, y: number, r: number, coul: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, coul);
    g.addColorStop(1, coul.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const { soleil: s, lune2: m } = c;
  if (nuit) {
    for (let i = 0; i < 170; i++) {
      const x = ((i * 0.61803) % 1) * l;
      const y = ((i * 0.7549 + 0.13) % 1) * horizon * 0.85;
      const loin = Math.hypot((x - c.texte.x) / c.texte.rx, (y - c.texte.y) / c.texte.ry) > 1.2;
      ctx.fillStyle = `rgba(226,226,255,${(loin ? 0.75 : 0.16) * ((i * 0.317) % 1)})`;
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    for (const [x, y, r, coul] of [
      [s.x, s.y, s.r * 1.32, '#e6dccb'],
      [m.x, m.y, m.r, '#cf9a78'],
    ] as const) {
      lueur(x, y, r * 5, 'rgba(150,140,190,0.22)');
      ctx.fillStyle = '#191624';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      ctx.save();
      ctx.clip();
      const g = ctx.createRadialGradient(x - r * 0.7, y + r * 0.5, r * 0.2, x - r * 0.7, y + r * 0.5, r * 1.75);
      g.addColorStop(0, coul);
      g.addColorStop(0.6, coul);
      g.addColorStop(1, 'rgba(25,22,36,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.restore();
    }
  } else {
    lueur(s.x, s.y, s.r * 13, 'rgba(255,248,230,0.75)');
    lueur(s.x, s.y, s.r * 1.25, 'rgba(255,255,255,1)');
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, 7);
    ctx.fill();
  }

  // Du plus loin au plus près : la brume pâlit les lointains
  const plans = [
    { y: 0.012, a: 0.075, onde: 0.42, g: 0.3 },
    { y: 0.045, a: 0.07, onde: 0.33, g: 1.7 },
    { y: 0.1, a: 0.085, onde: 0.47, g: 0.85 },
    { y: 0.2, a: 0.16, onde: 0.78, g: 2.42 },
  ];
  const [clairLoin, clairPres] = nuit ? [[44, 39, 57], [74, 68, 92]] : [[241, 219, 180], [226, 178, 112]];
  const [ombreLoin, ombrePres] = nuit ? [[38, 34, 50], [24, 21, 33]] : [[232, 203, 158], [160, 98, 50]];
  const teinte = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
  let crete: Crete | null = null;
  plans.forEach((p, k) => {
    const t = k / (plans.length - 1);
    const onde = Math.max(l, h * 0.8) * p.onde;
    const centre = (x: number) => 0.55 + 0.75 * Math.min(1, Math.abs(x / l - 0.52) * 2.3);
    const pts: { x: number; y: number }[] = [];
    for (let x = -4; x <= l + 4; x += 3) pts.push({ x, y: horizon + h * (p.y - profil(x, p.g, onde) * p.a * centre(x)) });
    const fond = ctx.createLinearGradient(0, horizon + h * (p.y - p.a), 0, h * 0.98);
    fond.addColorStop(0, teinte(clairLoin, clairPres, t));
    fond.addColorStop(1, teinte(clairLoin, clairPres, t * 0.55));
    ctx.fillStyle = fond;
    ctx.beginPath();
    ctx.moveTo(-4, h);
    pts.forEach((q) => ctx.lineTo(q.x, q.y));
    ctx.lineTo(l + 4, h);
    ctx.fill();
    // Versant à l'ombre : à gauche de chaque sommet, une langue qui descend en s'amincissant
    for (let i = 1; i < pts.length - 1; i++) {
      if (!(pts[i].y < pts[i - 1].y && pts[i].y <= pts[i + 1].y)) continue;
      let d = i;
      while (d > 0 && pts[d - 1].y >= pts[d].y) d--;
      const som = pts[i];
      const pied = pts[d];
      const H = pied.y - som.y;
      if (H < 5) continue;
      const g = ctx.createLinearGradient(0, som.y, 0, som.y + H * 2.6);
      g.addColorStop(0, teinte(ombreLoin, ombrePres, t));
      g.addColorStop(0.55, teinte(ombreLoin, ombrePres, t * 0.8));
      g.addColorStop(1, teinte(clairLoin, clairPres, t * 0.7));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(som.x, som.y);
      for (let j = i; j >= d; j--) ctx.lineTo(pts[j].x, pts[j].y);
      ctx.bezierCurveTo(pied.x + H * 0.5, som.y + H * 1.5, som.x + H * 0.9, som.y + H * 2.0, som.x + H * 1.7, som.y + H * 2.7);
      ctx.bezierCurveTo(som.x + H * 0.6, som.y + H * 1.7, som.x + H * 0.75, som.y + H * 0.8, som.x, som.y);
      ctx.fill();
    }
    // Sur téléphone les boutons couvrent la crête : pas de marcheurs derrière du texte
    if (k === 2 && l >= 768) {
      const [a, b] = [0.78, 0.99];
      crete = { points: pts.filter((q) => q.x > l * a && q.x < l * b).map((q) => ({ ...q, z: 250 })) };
    }
  });
  return crete;
}
