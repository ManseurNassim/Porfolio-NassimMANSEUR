import { useCallback, useEffect, useRef, useState } from 'react';
import { jouer } from './son';
import { COUP, STYLE_OBJETS, mouvementReduit, useEnfoui } from './rituels';

interface Props {
  onAppelVer: () => void;
  verActif: boolean;
}

/* ---------- Rythme ---------- */

/** Instants des coups, en secondes : lourds, puis de plus en plus pressés. */
const COUPS = [0.7, 1.3, 1.8, 2.2, 2.5];
/** Le silence qui suit, avant que le désert réponde. */
const APPEL = 3.1;

/** Dessin : repères verticaux dans la vue 0 0 56 124. */
const ENCLUME = 60;
const REPOS = 0.42;
const COURSE = 25;

const lisse = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/** Hauteur de la masse (0 = contre l'enclume, 1 = armée) à l'instant t. */
const hauteurMasse = (t: number): number => {
  const i = COUPS.findIndex((c) => t < c);
  if (i === -1) return lisse((t - COUPS[COUPS.length - 1] - 0.45) / 0.9) * REPOS;
  const debut = i === 0 ? 0.3 : COUPS[i - 1];
  if (t < debut) return REPOS;
  const depart = i === 0 ? REPOS : 0;
  const chute = 0.085;
  if (t > COUPS[i] - chute) {
    const k = (t - (COUPS[i] - chute)) / chute;
    return 1 - k * k;
  }
  const k = (t - debut) / (COUPS[i] - chute - debut);
  const rebond = i === 0 ? 0 : Math.abs(Math.sin(k * 16)) * 0.12 * Math.exp(-k * 9);
  return depart + (1 - depart) * lisse((k - 0.12) / 0.72) + rebond;
};

/* ---------- Ondes de sable ---------- */

interface Grain { r: number; a: number; saut: number; duree: number; taille: number; teinte: number }

const TEINTES_JOUR = ['#7a4523', '#b9773a', '#94592c', '#d9a866', '#5a3117'];
const TEINTES_NUIT = ['#d9c3a0', '#a58f7c', '#f3dfb9', '#8a7f96', '#e08a3c'];
/** Le sol est vu en biais : un cercle au sol devient une ellipse aplatie. */
const BIAIS = 0.3;

const semer = (n: number, portee: number): Grain[] =>
  Array.from({ length: n }, () => ({
    r: 16 + Math.pow(Math.random(), 0.85) * portee,
    // Demi-plan visible, avec un léger débord sous le pied
    a: -Math.PI * Math.random() * 1.04 + 0.06,
    saut: 5 + Math.random() * 20,
    duree: 0.32 + Math.random() * 0.6,
    taille: Math.random() < 0.12 ? 2.2 : 0.9 + Math.random() * 0.8,
    teinte: Math.floor(Math.random() * 5),
  }));

const VITESSE = 1050;
/** Temps mis par le front pour atteindre le rayon r (il ralentit en s'éloignant). */
const arrivee = (r: number) => (r / VITESSE) * (1 + r / 2600);

export default function Marteleur({ onAppelVer, verActif }: Props) {
  const [etat, setEtat] = useState<'repos' | 'rythme' | 'avale'>('repos');
  const [bulleTue, setBulleTue] = useState(false);
  const enfoui = useEnfoui();

  const bouton = useRef<HTMLButtonElement>(null);
  const engin = useRef<SVGGElement>(null);
  const masse = useRef<SVGGElement>(null);
  const voyant = useRef<SVGRectElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const rappel = useRef(onAppelVer);
  rappel.current = onAppelVer;

  /** Place les pièces mobiles : hauteur de la masse, soulèvement et inclinaison de l'engin. */
  const poser = useCallback((h: number, dy = 0, angle = 0, dx = 0) => {
    const y = ENCLUME - h * COURSE;
    masse.current?.setAttribute('transform', `translate(0 ${y.toFixed(2)})`);
    engin.current?.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) rotate(${angle.toFixed(2)} 28 112)`);
  }, []);

  useEffect(() => poser(REPOS), [poser]);

  // Le ver arrive : l'engin est avalé, puis revient quand le désert s'est calmé
  useEffect(() => {
    if (verActif) {
      setEtat('avale');
      return;
    }
    const m = window.setTimeout(() => setEtat((e) => (e === 'avale' ? 'repos' : e)), 500);
    return () => window.clearTimeout(m);
  }, [verActif]);

  useEffect(() => {
    if (etat !== 'rythme') return;

    if (mouvementReduit()) {
      jouer('marteleur');
      voyant.current?.setAttribute('opacity', '1');
      const m = window.setTimeout(() => {
        setEtat('repos');
        rappel.current();
      }, 900);
      return () => {
        window.clearTimeout(m);
        voyant.current?.setAttribute('opacity', '0.25');
      };
    }

    const c = toile.current;
    const ctx = c?.getContext('2d') ?? null;
    const L = window.innerWidth;
    const H = Math.min(window.innerHeight, 460);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (c && ctx) {
      c.width = Math.round(L * dpr);
      c.height = Math.round(H * dpr);
      c.style.height = `${H}px`;
      ctx.scale(dpr, dpr);
    }
    const boite = bouton.current?.getBoundingClientRect();
    const piedX = boite ? boite.left + boite.width / 2 : 50;
    const piedY = H - 12;
    const portee = Math.min(1150, L * 1.05);
    const grains = semer(L < 700 ? 1000 : 2600, portee);
    const teintes = document.body.classList.contains('light-theme') ? TEINTES_JOUR : TEINTES_NUIT;
    const jour = teintes === TEINTES_JOUR;

    let image = 0;
    let t = 0;
    let precedent = 0;
    let frappes = 0;

    const onde = (age: number, force: number) => {
      if (!ctx) return;
      // Bourrelet de sable : une crête éclairée et son ombre, au tracé irrégulier
      const rayon = VITESSE * age / (1 + age * 0.55);
      const vie = Math.max(0, 1 - age / 1.15);
      if (vie > 0 && rayon < portee * 1.2) {
        ctx.lineJoin = 'round';
        const v2 = vie * vie * force;
        for (const [ecart, couleur, a, ep] of [
          [16, jour ? '#5a3117' : '#000000', 0.07, 30],
          [11, jour ? '#5a3117' : '#000000', 0.09, 14],
          [-2, jour ? '#fff6e0' : '#b9a7b8', 0.13, 18],
          [0, jour ? '#fff6e0' : '#e6d2b4', 0.2, 7],
        ] as const) {
          ctx.beginPath();
          for (let i = 0; i <= 150; i++) {
            const an = -Math.PI * 1.1 * (i / 150) + 0.12;
            const irr = 1 + 0.012 * Math.sin(an * 5 + force * 20) + 0.006 * Math.sin(an * 11 - force * 7);
            const r = Math.max(0, rayon * irr - ecart);
            ctx.lineTo(piedX + Math.cos(an) * r, piedY + Math.sin(an) * r * BIAIS);
          }
          ctx.globalAlpha = a * v2;
          ctx.strokeStyle = couleur;
          ctx.lineWidth = ep * (0.5 + age * 0.9);
          ctx.stroke();
        }
      }
      // Bouffée de poussière au pied
      const b = age / 0.8;
      if (b < 1) {
        ctx.save();
        ctx.translate(piedX, piedY - 6 - b * 14);
        ctx.scale(30 + 95 * Math.sqrt(b), 12 + 30 * Math.sqrt(b));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        const c = jour ? '176,120,66' : '190,160,130';
        g.addColorStop(0, `rgba(${c},.5)`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.globalAlpha = (1 - b) ** 1.6 * force;
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
      // Grains soulevés au passage du front, qui retombent sur place
      for (const g of grains) {
        const k = (age - arrivee(g.r)) / g.duree;
        if (k <= 0 || k >= 1) continue;
        const att = 1 - (g.r / (portee + 20)) * 0.75;
        const z = 4 * k * (1 - k) * g.saut * force * att;
        const r = g.r + k * 9;
        ctx.globalAlpha = (1 - k * k) * att * (0.45 + 0.5 * force);
        ctx.fillStyle = teintes[g.teinte];
        ctx.fillRect(piedX + Math.cos(g.a) * r, piedY + Math.sin(g.a) * r * BIAIS - z, g.taille, g.taille);
      }
    };

    const boucle = (ms: number) => {
      image = requestAnimationFrame(boucle);
      if (precedent) t += Math.min(0.1, (ms - precedent) / 1000);
      precedent = ms;

      while (frappes < COUPS.length && t >= COUPS[frappes]) {
        jouer('marteleur');
        window.dispatchEvent(new CustomEvent(COUP, { detail: { force: 0.62 + frappes * 0.095 } }));
        frappes++;
      }

      // Plantation : l'engin se soulève puis s'enfonce d'un coup sec
      let dy = 0;
      if (t < 0.22) dy = -13 * lisse(t / 0.22);
      else if (t < 0.3) dy = -13 + 17 * ((t - 0.22) / 0.08) ** 2;
      else dy = 4 - 4 * lisse((t - 0.3) / 0.35);
      // Secousse amortie après chaque coup
      const depuis = frappes ? t - COUPS[frappes - 1] : 9;
      const choc = Math.exp(-depuis * 11);
      dy += choc * 3.4 + frappes * 0.5;
      const angle = Math.sin(depuis * 62) * choc * 2.6;
      // Dans le silence, le sol se met à frémir : quelque chose vient
      const fremit = lisse((t - COUPS[4] - 0.35) / 0.6);
      const dx = Math.sin(depuis * 71) * choc * 1.6 + fremit * Math.sin(t * 95) * 0.5;
      poser(hauteurMasse(t), dy, angle, dx);
      voyant.current?.setAttribute('opacity', (0.35 + 0.65 * Math.max(choc, fremit)).toFixed(2));

      if (ctx) {
        ctx.clearRect(0, 0, L, H);
        for (let i = 0; i < frappes; i++) if (t - COUPS[i] < 2.2) onde(t - COUPS[i], 0.62 + i * 0.095);
        if (fremit > 0) {
          for (let i = 0; i < grains.length; i += 3) {
            const g = grains[i];
            const saut = Math.abs(Math.sin(t * (20 + g.duree * 30) + i)) * 5 * fremit;
            ctx.globalAlpha = 0.6 * fremit * (1 - g.r / (portee + 20));
            ctx.fillStyle = teintes[g.teinte];
            ctx.fillRect(piedX + Math.cos(g.a) * g.r, piedY + Math.sin(g.a) * g.r * BIAIS * 0.7 - saut, g.taille, g.taille);
          }
        }
        ctx.globalAlpha = 1;
      }

      if (t >= APPEL) {
        cancelAnimationFrame(image);
        setEtat('repos');
        rappel.current();
      }
    };
    image = requestAnimationFrame(boucle);

    return () => {
      cancelAnimationFrame(image);
      ctx?.clearRect(0, 0, L, H);
      if (c) c.width = c.height = 0;
      voyant.current?.setAttribute('opacity', '0.25');
      poser(REPOS);
    };
  }, [etat, poser]);

  const enRythme = etat === 'rythme';
  const avale = etat === 'avale';
  const texte = enRythme ? 'Arrêter le marteleur' : 'Appeler le ver : mon profil en bref';

  return (
    <>
      <style href="dune-rituels" precedence="medium">{STYLE_OBJETS}</style>
      <style href="dune-marteleur" precedence="medium">{`
        .mart { left: max(20px, env(safe-area-inset-left)); }
        .mart .rit-bouton { width: 54px; height: 120px; }
        .mart svg { display: block; width: 100%; height: 100%; overflow: visible; }
        .mart-engin { transform-box: view-box; transform-origin: 28px 114px; transition: transform .9s cubic-bezier(.25,1.2,.4,1) .15s; }
        .mart[data-etat="avale"] .mart-engin { transform: translateY(125px) rotate(17deg); transition: transform .75s cubic-bezier(.7,0,.95,.6) .2s; }
        .mart[data-etat="avale"] .mart-butte { transform: scaleY(.45); transition: transform .5s .6s; }
        .mart-butte { transform-box: fill-box; transform-origin: 50% 100%; transition: transform .6s; }
        .mart-ondes { position: fixed; left: 0; bottom: 0; width: 100%; height: 0; z-index: 54; pointer-events: none; }
        @media (hover: hover) { .mart .rit-bouton:not([aria-disabled="true"]):hover .mart-lueur { opacity: 1; } }
        .mart-lueur { opacity: 0; transition: opacity .25s; }
        @media (max-width: 767px) { .mart { left: 10px; } .mart .rit-bouton { width: 44px; height: 88px; } }
      `}</style>
      <canvas ref={toile} className="mart-ondes" aria-hidden="true" />
      <div className="rit mart" data-etat={etat} data-enfoui={enfoui && !enRythme} data-tue={bulleTue || avale}>
        <div className="rit-corps">
          <button
            ref={bouton}
            type="button"
            className="rit-bouton"
            aria-label={texte}
            aria-disabled={avale || undefined}
            onClick={() => {
              if (avale) return;
              // L'infobulle s'efface le temps du rituel, elle revient au prochain survol
              setBulleTue(true);
              setEtat(enRythme ? 'repos' : 'rythme');
            }}
            onKeyDown={(e) => e.key === 'Escape' && setBulleTue(true)}
            onBlur={() => setBulleTue(false)}
            onPointerLeave={() => setBulleTue(false)}
          >
            <svg viewBox="0 0 56 124" aria-hidden="true" focusable="false">
              <defs>
                {/* Métal tourné : reflet décalé à gauche, comme éclairé par un soleil bas */}
                <linearGradient id="mart-metal" x1="0" x2="1">
                  <stop offset="0" stopColor="var(--rit-sombre)" />
                  <stop offset=".2" stopColor="var(--rit-moyen)" />
                  <stop offset=".33" stopColor="var(--rit-clair)" />
                  <stop offset=".48" stopColor="var(--rit-moyen)" />
                  <stop offset="1" stopColor="var(--rit-sombre)" />
                </linearGradient>
                <linearGradient id="mart-sable" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="var(--rit-sable)" />
                  <stop offset="1" stopColor="var(--rit-sable-ombre)" />
                </linearGradient>
                <radialGradient id="mart-halo">
                  <stop offset="0" stopColor="var(--rit-halo)" />
                  <stop offset="1" stopColor="var(--rit-halo)" stopOpacity="0" />
                </radialGradient>
                {/* Tout ce qui passe sous la surface disparaît */}
                <clipPath id="mart-surface"><path d="M-60-60H116V113Q28 108-60 113Z" /></clipPath>
              </defs>
              <ellipse className="mart-lueur" cx="28" cy="78" rx="40" ry="46" fill="url(#mart-halo)" />
              <g clipPath="url(#mart-surface)">
                <g className="mart-engin">
                  <g ref={engin}>
                    {/* Pointe, enfoncée dans le sable */}
                    <path d="M23 104h10l-3.500 20h-3z" fill="url(#mart-metal)" stroke="var(--rit-contour)" strokeWidth=".8" />
                    {/* Piston intérieur, visible quand le haut se soulève */}
                    <rect x="23.500" y="28" width="9" height="36" fill="url(#mart-metal)" stroke="var(--rit-contour)" strokeWidth=".8" />
                    <path d="M23.500 40h9M23.500 46h9M23.500 52h9" stroke="var(--rit-contour)" strokeWidth=".7" opacity=".7" />
                    {/* Fût : long cylindre sombre et usé */}
                    <path d="M19.500 60h17v43l-3 4h-11l-3-4z" fill="url(#mart-metal)" stroke="var(--rit-contour)" strokeWidth="1" strokeLinejoin="round" />
                    <path d="M18.300 60h19.400v4.500H18.300zM18.700 96h18.600v3.500H18.700z" fill="url(#mart-metal)" stroke="var(--rit-contour)" strokeWidth=".9" />
                    <path d="M23 68v24M26.300 68v24M29.700 68v24M33 68v24" stroke="var(--rit-contour)" strokeWidth="1.100" opacity=".6" strokeLinecap="round" />
                    <path d="M21 71v6M21 84v4M35 78v9" stroke="var(--rit-clair)" strokeWidth=".6" opacity=".55" strokeLinecap="round" />
                    <rect ref={voyant} x="26.700" y="61.300" width="2.600" height="1.900" rx=".6" fill="#ff9a3d" opacity=".25" />
                    {/* Masse : la moitié haute coulisse et retombe sur le fût */}
                    <g ref={masse}>
                      <path d="M19-31 21-34h14l2 3V0H19z" fill="url(#mart-metal)" stroke="var(--rit-contour)" strokeWidth="1" strokeLinejoin="round" />
                      <path d="M18-5h20v5H18zM18.300-27h19.400v3.500H18.300z" fill="url(#mart-metal)" stroke="var(--rit-contour)" strokeWidth=".9" />
                      <path d="M19-20.500h18M19-17.500h18M19-14.500h18M19-11.500h18M19-8.500h18" stroke="var(--rit-contour)" strokeWidth=".9" opacity=".55" />
                      <path d="M22.500-34v-3.500h11v3.500" fill="var(--rit-sombre)" stroke="var(--rit-contour)" strokeWidth=".9" />
                      <path d="M23.600-22v13" stroke="var(--rit-clair)" strokeWidth=".7" opacity=".6" strokeLinecap="round" />
                    </g>
                  </g>
                </g>
              </g>
              <path className="mart-butte" d="M-14 124Q2 121 11 115.500 19 110 28 110t18 5.500Q55 121 74 124z" fill="url(#mart-sable)" />
            </svg>
          </button>
          <span className="rit-bulle" aria-hidden="true">{texte}</span>
        </div>
      </div>
    </>
  );
}
