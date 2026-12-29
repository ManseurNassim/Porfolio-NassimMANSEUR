/** Ce qui vit dans le désert : horaires du ver, marcheurs, ornithoptère, paillettes d'épice (canvas 2D). */
import { type Cadre, type Crete, type EtatVer, type Vue, parallaxe } from './camera';

const borne = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const doux = (a: number, b: number, v: number) => {
  const t = borne((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mel = (a: number, b: number, t: number) => a + (b - a) * t;

interface Passage {
  debut: number;
  duree: number;
}

export interface Vivants {
  /** Fait avancer le monde ; renvoie l'état du ver pour le rendu WebGL */
  avancer(temps: number, dt: number, cadre: Cadre): EtatVer | null;
  dessiner(ctx: CanvasRenderingContext2D, o: { cadre: Cadre; crete: Crete | null; vue: Vue; nuit: number; temps: number }): void;
  /** Image arrêtée, choisie pour prefers-reduced-motion */
  poser(cadre: Cadre): EtatVer;
}

const DUREE_VER = 19;
const DUREE_ORNI = 15;

/** Pas des sables : des appuis, des glissés, des arrêts, jamais de cadence régulière */
const PAS = [1, 0.25, 1.1, 0, 0.7, 1.2, 0.1, 0, 0.9, 0.5, 0, 1.15, 0.3];

export function creerVivants(surOrnithoptere: () => void): Vivants {
  // Déjà en route quand le rideau se lève : son sillage se voit dès la première image
  let ver: Passage & { retour: boolean; z: number } = { debut: -1.3, duree: DUREE_VER, retour: false, z: 560 };
  let orni: Passage & { retour: boolean; y: number } = { debut: 9, duree: DUREE_ORNI, retour: false, y: 0 };
  let marche = 0;
  let alerte = 0;
  let orniT = -1;
  let annonce = false;
  let tour = 0;

  const marcheurs = Array.from({ length: 6 }, (_, i) => ({
    recul: i * 5.2 + [0, 1.4, -0.9, 2.6, 0.4, 1.9][i],
    phase: i * 3.7,
    taille: [1, 0.94, 1.05, 0.9, 1.02, 0.97][i],
    avance: 0,
  }));

  const paillettes = Array.from({ length: 84 }, (_, i) => {
    const a = (i * 0.61803) % 1;
    const b = (i * 0.7549) % 1;
    const c = (i * 0.5698 + 0.3) % 1;
    return { x: a, y: b, v: 0.35 + c * 0.9, r: 0.55 + ((i * 0.317) % 1) ** 2 * 1.35, p: c * 40 };
  });

  // Halo d'une paillette, dégradé peint une fois
  const halo = document.createElement('canvas');
  halo.width = halo.height = 32;
  const hc = halo.getContext('2d');
  if (hc) {
    const g = hc.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(236,122,40,.8)');
    g.addColorStop(0.35, 'rgba(236,122,40,.2)');
    g.addColorStop(1, 'rgba(236,122,40,0)');
    hc.fillStyle = g;
    hc.fillRect(0, 0, 32, 32);
  }

  const etatVer = (te: number, cadre: Cadre): EtatVer => {
    const portrait = cadre.l < 768;
    // Sur téléphone : plus petit et plus loin, il passe dans l'intervalle entre les deux premiers boutons
    const z = portrait ? 620 : ver.z;
    const mou = te / ver.duree;
    const [f0, f1] = portrait ? [0.97, 0.5] : ver.retour ? [0.76, 0.95] : [0.915, 0.63];
    const f = mel(f0, f1, mou * (1.12 - 0.12 * mou));
    return {
      x: ((f - 0.5) * cadre.l * z) / cadre.focale,
      z,
      cap: ver.retour && !portrait ? Math.PI + 0.1 : 0.12,
      sillage: doux(0, 1.5, te) * (1 - doux(ver.duree - 4, ver.duree, te)),
      dos: doux(1.8, 5.2, te) * (1 - doux(ver.duree - 8.5, ver.duree - 4, te)),
      parcours: te * 34,
      // Au retour il vient de derrière le texte : plus bas et moins gros, il reste sous la ligne des boutons
      taille: portrait ? 0.62 : ver.retour ? 0.8 : 1,
    };
  };

  return {
    avancer(temps, dt, cadre) {
      if (temps > ver.debut + ver.duree) {
        tour++;
        ver = { debut: temps + 24 + ((tour * 7.3) % 14), duree: DUREE_VER, retour: tour % 2 === 1, z: tour % 2 ? 520 : 545 + ((tour * 37) % 50) };
      }
      if (temps > orni.debut + orni.duree) {
        annonce = false;
        orni = { debut: temps + 26 + ((tour * 5.1) % 12), duree: DUREE_ORNI, retour: !orni.retour, y: ((tour * 0.37) % 1) - 0.5 };
      }
      orniT = temps > orni.debut ? (temps - orni.debut) / orni.duree : -1;
      if (orniT >= 0 && !annonce) {
        annonce = true;
        surOrnithoptere();
      }
      const te = temps - ver.debut;
      const etat = te > 0 && te < ver.duree ? etatVer(te, cadre) : null;
      // Quand le sable bouge, on ne marche plus
      const vise = etat && etat.dos > 0.12 ? 1 : 0;
      alerte += (vise - alerte) * borne(dt * 1.8);
      marche += dt;
      for (const m of marcheurs) {
        const t = marche * 1.25 + m.phase;
        const i = Math.floor(t);
        const v = mel(PAS[i % PAS.length], PAS[(i + 1) % PAS.length], doux(0, 1, t - i));
        m.avance += v * 1.5 * dt * (1 - alerte);
      }
      return etat;
    },

    poser(cadre) {
      orniT = 0.3;
      marcheurs.forEach((m) => (m.avance = 0));
      return etatVer(7.2, cadre);
    },

    dessiner(ctx, { cadre, crete, vue, nuit, temps }) {
      const { l, h, focale } = cadre;
      ctx.clearRect(0, 0, l, h);

      // ---- Marcheurs
      if (crete) {
        const pts = crete.points;
        const n = pts.length - 1;
        const long = pts[n].x - pts[0].x;
        const z0 = pts[n >> 1].z;
        const metre = focale / z0;
        const boucle = long + 60 * metre;
        for (const m of marcheurs) {
          // Départ au milieu du chemin : ils sont là dès la première image
          let d = long * 0.42 + 13 * metre + (m.avance - m.recul) * metre;
          d = ((d % boucle) + boucle) % boucle;
          if (d > long) continue;
          const u = (1 - d / long) * n;
          const i = Math.min(n - 1, Math.floor(u));
          const p = pts[i];
          const q = pts[i + 1];
          const f = u - i;
          const z = mel(p.z, q.z, f);
          const dec = parallaxe(vue, z);
          const alpha = doux(0, 10, d) * doux(0, 10, long - d);
          const t = marche * 1.25 + m.phase;
          silhouette(ctx, mel(p.x, q.x, f) + dec.x, mel(p.y, q.y, f) + dec.y + 0.8, Math.max(7.5, (2.15 * focale) / z) * m.taille, t, alpha, nuit, alerte);
        }
      }

      // ---- Ornithoptère
      if (orniT >= 0 && orniT <= 1) {
        const portrait = l < 768;
        const k = orni.retour ? 1 - orniT : orniT;
        const x = mel(-0.05, 1.05, k) * l;
        const base = portrait ? h * 0.105 : h * (0.165 + orni.y * 0.03);
        const y = base + Math.sin(k * 5.2) * h * 0.014 - Math.sin(k * Math.PI) * h * 0.03 + vue.defil * 0.7;
        const pente = Math.cos(k * 5.2) * 0.05;
        ornithoptere(ctx, x, y, portrait ? 24 : Math.max(30, l * 0.026), orni.retour ? -1 : 1, pente, temps, nuit);
      }

      // ---- Épice : paillettes portées par le vent, dans le tiers bas et sur les bords
      ctx.globalCompositeOperation = nuit > 0.5 ? 'lighter' : 'source-over';
      for (const s of paillettes) {
        const x = l - ((s.x * l + temps * s.v * 21) % (l + 20)) + 10;
        const bas = h * (0.7 + s.y * 0.26) + Math.sin(temps * 0.5 * s.v + s.p) * 9 + Math.sin(x * 0.012 + s.p) * 12;
        const bord = Math.abs(x - cadre.texte.x) / (cadre.texte.rx * 1.25);
        const y = bord > 1 && s.p > 25 ? bas - h * 0.24 * s.y : bas;
        // Une paillette ne brille que lorsqu'elle tourne sa face vers la lumière
        const eclat = Math.max(0, Math.sin(temps * (1.1 + s.v) + s.p * 5)) ** 5;
        const a = 0.16 + 0.84 * eclat;
        const r = s.r * (1 + eclat * 0.5);
        ctx.globalAlpha = a * mel(0.8, 0.75, nuit);
        ctx.fillStyle = nuit > 0.5 ? '#f0974a' : '#c2500f';
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.5, r * 0.75, -0.25, 0, 6.3);
        ctx.fill();
        if (eclat > 0.45) {
          ctx.globalAlpha = (eclat - 0.45) * mel(0.55, 1, nuit);
          ctx.drawImage(halo, x - r * 6, y - r * 6, r * 12, r * 12);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

function silhouette(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, phase: number, alpha: number, nuit: number, alerte: number) {
  const pas = Math.sin(phase * Math.PI) * (1 - alerte);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(t, t * (1 - alerte * 0.12));
  ctx.rotate(-0.09 - pas * 0.03);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = nuit > 0.5 ? '#07060d' : '#2a170b';
  // Ombre couchée vers la gauche, loin de l'astre
  ctx.globalAlpha = alpha * 0.22;
  ctx.beginPath();
  ctx.ellipse(-0.75, 0.16, 0.8, 0.07, -0.2, 0, 6.3);
  ctx.fill();
  ctx.globalAlpha = alpha;
  // Cape qui flotte sous le vent, capuche, jambes
  ctx.beginPath();
  ctx.moveTo(-0.03, -0.86);
  ctx.quadraticCurveTo(0.17, -0.8, 0.17, -0.5);
  ctx.lineTo(0.13, -0.18);
  ctx.quadraticCurveTo(0, -0.1, -0.22 - pas * 0.06, -0.16);
  ctx.quadraticCurveTo(-0.13, -0.55, -0.03, -0.86);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.01, -0.9, 0.095, 0.115, -0.2, 0, 6.3);
  ctx.fill();
  ctx.lineWidth = 0.085;
  ctx.strokeStyle = ctx.fillStyle;
  ctx.beginPath();
  ctx.moveTo(0.04, -0.25);
  ctx.lineTo(0.04 - pas * 0.17, 0.02);
  ctx.moveTo(0, -0.25);
  ctx.lineTo(0 + pas * 0.17, 0.02);
  ctx.stroke();
  ctx.restore();
}

function ornithoptere(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, sens: number, pente: number, temps: number, nuit: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((t / 10) * sens, t / 10);
  ctx.rotate(-pente);
  const corps = nuit > 0.5 ? '#4d4866' : '#4a3018';
  // Ailes : quatre paires de lames fines ; le battement est trop rapide pour l'œil, on en montre le flou
  const image = Math.floor(temps * 30);
  for (let i = 0; i < 4; i++) {
    const racine = 1.5 - i * 0.62;
    for (let k = 0; k < 5; k++) {
      const batt = Math.sin(image * 2.1 + i * 1.6 + k * 0.42);
      const ouverture = 0.5 + batt * 0.42;
      const bx = racine - 1.4 + i * 0.12 - (i - 1.5) * 1.35;
      ctx.globalAlpha = k === 0 ? 0.62 : 0.17;
      ctx.fillStyle = nuit > 0.5 ? '#aab0d8' : '#6a4a2c';
      for (const cote of [-1, 1]) {
        const by = -0.35 - ouverture * 4.3 * (cote < 0 ? 1 : -0.38);
        ctx.beginPath();
        ctx.moveTo(racine, -0.3);
        ctx.quadraticCurveTo((racine + bx) / 2 - 0.22, by * 0.62, bx, by);
        ctx.quadraticCurveTo((racine + bx) / 2 + 0.26, by * 0.5, racine + 0.2, -0.25);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = nuit > 0.5 ? 0.95 : 0.85;
  ctx.fillStyle = corps;
  ctx.beginPath();
  ctx.moveTo(3.3, 0.22);
  ctx.quadraticCurveTo(2.7, -0.55, 1.4, -0.58);
  ctx.quadraticCurveTo(-0.6, -0.5, -1.7, -0.16);
  ctx.lineTo(-5, -0.1);
  ctx.lineTo(-5.2, 0.08);
  ctx.quadraticCurveTo(-1.6, 0.26, 0.2, 0.58);
  ctx.quadraticCurveTo(2.2, 0.72, 3.3, 0.22);
  ctx.fill();
  if (nuit > 0.5) {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#f0974a';
    ctx.fillRect(2.5, -0.12, 0.5, 0.22);
  }
  ctx.restore();
}
