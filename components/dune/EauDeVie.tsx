import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RECHERCHE } from '../../constants';
import { jouer } from './son';
import { COUP, STYLE_OBJETS, mouvementReduit, useEnfoui } from './rituels';
import { lancerVision, type Vision } from './visionEau';

/* ---------- La fiole ---------- */

export default function EauDeVie({ jour }: { jour: boolean }) {
  const [ouverte, setOuverte] = useState(false);
  const [bulleTue, setBulleTue] = useState(false);
  const enfoui = useEnfoui();
  const bouton = useRef<HTMLButtonElement>(null);
  const fiole = useRef<SVGGElement>(null);
  const liquide = useRef<SVGGElement>(null);

  // Le sol tremble sous le marteleur : la fiole et son liquide répondent
  useEffect(() => {
    const surCoup = (e: Event) => {
      if (mouvementReduit()) return;
      const f = (e as CustomEvent<{ force: number }>).detail?.force ?? 1;
      fiole.current?.animate?.(
        [0, -2.6, 2.1, -1.4, 0.8, 0].map((a) => ({ transform: `rotate(${a * f}deg)` })),
        { duration: 420, easing: 'ease-out' },
      );
      liquide.current?.animate?.(
        [0, 9, -7, 5, -3, 0].map((a) => ({ transform: `rotate(${a * f}deg)` })),
        { duration: 820, easing: 'ease-out' },
      );
    };
    window.addEventListener(COUP, surCoup);
    return () => window.removeEventListener(COUP, surCoup);
  }, []);

  const cible = useRef<string | undefined>(undefined);
  const aRendre = useRef(false);
  const fermer = useCallback((vers?: string) => {
    cible.current = vers;
    aRendre.current = true;
    setOuverte(false);
  }, []);

  // Après le démontage de la vision, la page n'est plus inerte : le focus peut y revenir
  useEffect(() => {
    if (ouverte || !aRendre.current) return;
    aRendre.current = false;
    const section = cible.current ? document.querySelector<HTMLElement>(cible.current) : null;
    if (!section) {
      bouton.current?.focus({ preventScroll: true });
      return;
    }
    section.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth' });
    const avait = section.hasAttribute('tabindex');
    if (!avait) section.tabIndex = -1;
    const contour = section.style.outline;
    section.style.outline = 'none';
    section.focus({ preventScroll: true });
    section.addEventListener('blur', () => {
      if (!avait) section.removeAttribute('tabindex');
      section.style.outline = contour;
    }, { once: true });
  }, [ouverte]);

  return (
    <>
      <style href="dune-rituels" precedence="medium">{STYLE_OBJETS}</style>
      <style href="dune-eau" precedence="medium">{`
        .eau { left: calc(max(20px, env(safe-area-inset-left)) + 60px); }
        .eau .rit-bouton { width: 48px; height: 76px; }
        .eau svg { display: block; width: 100%; height: 100%; overflow: visible; }
        .eau-fiole { transform-box: view-box; transform-origin: 24px 72px; }
        .eau-liquide { transform-box: view-box; transform-origin: 24px 40px; }
        .eau-lueur { animation: eau-lueur 5s ease-in-out infinite; transition: opacity .3s; }
        @keyframes eau-lueur { 0%, 100% { opacity: .5; } 50% { opacity: .85; } }
        @media (hover: hover) { .eau .rit-bouton:hover .eau-lueur { animation: none; opacity: 1; } }
        @media (max-width: 767px) { .eau { left: 56px; } .eau .rit-bouton { width: 44px; height: 62px; } }
      `}</style>
      <div className="rit eau" data-enfoui={enfoui} data-tue={bulleTue}>
        <div className="rit-corps">
          <button
            ref={bouton}
            type="button"
            className="rit-bouton"
            aria-label="Boire l'Eau de Vie"
            aria-haspopup="dialog"
            onClick={() => {
              setBulleTue(true);
              setOuverte(true);
            }}
            onKeyDown={(e) => e.key === 'Escape' && setBulleTue(true)}
            onBlur={() => setBulleTue(false)}
            onPointerLeave={() => setBulleTue(false)}
          >
            <svg viewBox="0 0 48 76" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id="eau-bleu" x1="0" x2="1" y1="0" y2=".6">
                  <stop offset="0" stopColor="#7cc4ff" />
                  <stop offset=".4" stopColor="#1d6fff" />
                  <stop offset="1" stopColor="#0a2a9c" />
                </linearGradient>
                <radialGradient id="eau-halo">
                  <stop offset="0" stopColor="#3d8bff" stopOpacity=".75" />
                  <stop offset="1" stopColor="#1d6fff" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="eau-metal" x1="0" x2="1">
                  <stop offset="0" stopColor="var(--rit-sombre)" />
                  <stop offset=".35" stopColor="var(--rit-clair)" />
                  <stop offset=".55" stopColor="var(--rit-moyen)" />
                  <stop offset="1" stopColor="var(--rit-sombre)" />
                </linearGradient>
                <linearGradient id="eau-sable" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="var(--rit-sable)" />
                  <stop offset="1" stopColor="var(--rit-sable-ombre)" />
                </linearGradient>
                <clipPath id="eau-verre"><path d="M20.500 22v8C20.500 34 12 38 12 49c0 9 6 17 12 24 6-7 12-15 12-24 0-11-8.500-15-8.500-19v-8z" /></clipPath>
              </defs>
              <circle className="eau-lueur" cx="24" cy="48" r="30" fill="url(#eau-halo)" />
              <g ref={fiole} className="eau-fiole">
                <path d="M20.500 22v8C20.500 34 12 38 12 49c0 9 6 17 12 24 6-7 12-15 12-24 0-11-8.500-15-8.500-19v-8z" fill="#cfe6ff" fillOpacity=".22" />
                <g clipPath="url(#eau-verre)">
                  <g ref={liquide} className="eau-liquide">
                    <path d="M0 40q12-2.500 24 0t24 0v44H0z" fill="url(#eau-bleu)" />
                    <path d="M0 40q12-2.500 24 0t24 0" fill="none" stroke="#c9e7ff" strokeWidth="1.4" />
                  </g>
                </g>
                <path d="M20.500 22v8C20.500 34 12 38 12 49c0 9 6 17 12 24 6-7 12-15 12-24 0-11-8.500-15-8.500-19v-8z" fill="none" stroke="var(--rit-contour)" strokeWidth="1" strokeOpacity=".8" />
                <path d="M16 47c.500-5 3.500-7.500 5-10" fill="none" stroke="#fff" strokeWidth="1.900" strokeLinecap="round" opacity=".85" />
                {/* Bouchon et collier de métal */}
                <path d="M18.500 20h11v4.500h-11zM20.500 11.500h7L29 20H19z" fill="url(#eau-metal)" stroke="var(--rit-contour)" strokeWidth="1" strokeLinejoin="round" />
                <circle cx="24" cy="8.500" r="3" fill="none" stroke="var(--rit-contour)" strokeWidth="2.600" />
                <circle cx="24" cy="8.500" r="3" fill="none" stroke="var(--rit-moyen)" strokeWidth="1.300" />
              </g>
              <path d="M-10 76Q4 73.500 11 68.500 17 64.500 24 64.500t13 4Q44 73.500 58 76z" fill="url(#eau-sable)" />
            </svg>
          </button>
          <span className="rit-bulle" aria-hidden="true">Boire l'Eau de Vie</span>
        </div>
      </div>
      {ouverte && <VisionPleinEcran jour={jour} fermer={fermer} />}
    </>
  );
}

/* ---------- La vision ---------- */

/** Dernière étape : phrase, titre et actions sont visibles. */
const COMPLETE = 4;

const VisionPleinEcran = ({ jour, fermer }: { jour: boolean; fermer: (cible?: string) => void }) => {
  const [etape, setEtape] = useState(0);
  const [sortie, setSortie] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  const encre = useRef<HTMLCanvasElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const vision = useRef<Vision | null>(null);
  const etapeRef = useRef(0);
  const partir = useRef<(cible?: string) => void>(() => {});
  const jourInitial = useRef(jour).current;

  const minuterie = useRef(0);
  partir.current = (cible) => {
    if (minuterie.current) return;
    setSortie(true);
    minuterie.current = window.setTimeout(() => fermer(cible), mouvementReduit() ? 0 : 480);
  };

  const avancer = (n: number) => {
    if (n <= etapeRef.current) return;
    etapeRef.current = n;
    setEtape(n);
  };
  const passer = () => {
    vision.current?.passer();
    // Les textes n'attendent pas le dessin
    window.setTimeout(() => avancer(COMPLETE), 450);
  };
  const passerRef = useRef(passer);
  passerRef.current = passer;

  // Dessin
  useEffect(() => {
    if (!encre.current || !toile.current) return;
    const fixe = mouvementReduit();
    vision.current = lancerVision({ encre: encre.current, toile: toile.current, jour: jourInitial, fixe, surEtape: avancer });
    jouer('eau');
    const voix = window.setTimeout(() => jouer('voix'), fixe ? 300 : 2300);
    // Sécurité : quoi qu'il arrive au dessin, les actions sont là avant 5 s
    const secours = window.setTimeout(() => avancer(COMPLETE), 4200);
    return () => {
      window.clearTimeout(voix);
      window.clearTimeout(secours);
      vision.current?.detruire();
      vision.current = null;
    };
  }, [jourInitial]);

  // Boîte de dialogue : page inerte, défilement bloqué, focus et clavier retenus
  useEffect(() => {
    const racine = document.getElementById('root');
    const html = document.documentElement;
    const barre = window.innerWidth - html.clientWidth;
    const avant = { inerte: racine?.inert ?? false, deborde: html.style.overflow, marge: document.body.style.paddingRight };
    if (racine) racine.inert = true;
    html.style.overflow = 'hidden';
    if (barre > 0) document.body.style.paddingRight = `${barre}px`;
    boite.current?.focus({ preventScroll: true });

    const surTouche = (e: KeyboardEvent) => {
      // Rien ne doit atteindre la page (la Game Boy écoute les flèches)
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        partir.current();
        return;
      }
      const pret = etapeRef.current >= COMPLETE;
      if (!pret && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) {
        const surRetour = document.activeElement?.hasAttribute('data-retour');
        if (e.key === 'Tab' || !surRetour) {
          e.preventDefault();
          passerRef.current();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const b = boite.current;
      if (!b) return;
      const liste = [...b.querySelectorAll<HTMLElement>('a[href], button')];
      const i = liste.indexOf(document.activeElement as HTMLElement);
      const n = liste.length;
      e.preventDefault();
      liste[i === -1 ? (e.shiftKey ? n - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + n) % n].focus();
    };
    window.addEventListener('keydown', surTouche, true);
    return () => {
      window.removeEventListener('keydown', surTouche, true);
      if (racine) racine.inert = avant.inerte;
      html.style.overflow = avant.deborde;
      document.body.style.paddingRight = avant.marge;
    };
  }, []);

  // Les actions sont là : le focus les rejoint, sauf si le visiteur l'a déjà placé
  useEffect(() => {
    if (etape >= COMPLETE && document.activeElement === boite.current) {
      boite.current?.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
    }
  }, [etape]);

  useEffect(() => () => {
    window.clearTimeout(minuterie.current);
    minuterie.current = 0;
  }, []);

  const pret = etape >= COMPLETE;
  const action = (cible: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pret) partir.current(cible);
    else passer();
  };

  return createPortal(
    <div
      ref={boite}
      className="vis"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vis-titre"
      aria-describedby="vis-phrase"
      tabIndex={-1}
      data-etape={etape}
      data-sortie={sortie}
      onClick={() => (pret ? partir.current() : passer())}
    >
      <style href="dune-vision" precedence="medium">{`
        .vis { position: fixed; inset: 0; z-index: 110; overflow: hidden auto; overscroll-behavior: contain; outline: none;
          color: #f7ead2; font-family: var(--font-sans, sans-serif); cursor: default; animation: vis-entree .25s ease-out; }
        .vis[data-sortie="true"] { opacity: 0; transition: opacity .46s ease-in; pointer-events: none; }
        @keyframes vis-entree { from { background-color: rgba(2,6,26,0); } }
        .vis { background-color: rgba(2,6,26,.34); }
        .vis-abysse { position: fixed; inset: 0; opacity: 0; transition: opacity .7s;
          background: radial-gradient(ellipse 90% 80% at 50% 30%, #0c2f8a 0%, #061650 45%, #020617 100%); }
        .vis:not([data-etape="0"]) .vis-abysse { opacity: 1; }
        .vis canvas { position: fixed; inset: 0; width: 100%; height: 100%; }
        .vis-contenu { position: relative; box-sizing: border-box; min-height: 100%; display: flex; flex-direction: column; align-items: center;
          padding: 46.5vh 24px 11vh; text-align: center; }
        .vis-phrase { margin: 0; max-width: 31em; font-size: clamp(1.02rem, .9rem + .5vw, 1.3rem); font-weight: 300; line-height: 1.55; text-wrap: balance; color: #f3e3c6; }
        .vis-titre { margin: clamp(10px, 2.2vh, 22px) 0 0; font-family: var(--dune-police, var(--font-heading, sans-serif)); font-stretch: 125%; font-weight: 400; text-transform: uppercase; line-height: 1;
          font-size: clamp(2.6rem, 7.2vw, 6.2rem); letter-spacing: .05em; margin-right: -.05em; color: #fff6e3; text-shadow: 0 0 44px rgba(76,150,255,.65); }
        .vis-nom { margin: clamp(10px, 2vh, 18px) 0 0; font-size: 1rem; line-height: 1.45; color: #bcd6ff; }
        .vis-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: clamp(16px, 3.2vh, 30px); }
        .vis-actions a { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 26px; border-radius: 4px; font-weight: 600; font-size: 1rem; text-decoration: none;
          transition: background-color .2s, color .2s, border-color .2s; }
        .vis-a1 { background: #f2c67d; color: #1c1005; border: 1px solid #f2c67d; }
        .vis-a1:hover { background: #ffe0a8; border-color: #ffe0a8; }
        .vis-a2 { background: rgba(3,10,40,.72); color: #fff0d4; border: 1px solid rgba(242,198,125,.75); }
        .vis-a2:hover { background: rgba(242,198,125,.18); border-color: #ffe0a8; }
        .vis-retour { position: fixed; top: max(14px, env(safe-area-inset-top)); right: max(16px, env(safe-area-inset-right)); min-height: 44px; padding: 0 16px; border-radius: 4px;
          background: rgba(2,8,34,.66); border: 1px solid rgba(188,214,255,.35); color: #e4efff; font: 500 .92rem var(--font-sans, sans-serif); cursor: pointer;
          transition: background-color .2s, border-color .2s; }
        .vis-retour:hover { background: rgba(20,60,160,.6); border-color: #bcd6ff; }
        .vis a:focus-visible, .vis-retour:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
        .vis-pas { opacity: 0; transform: translateY(12px); filter: blur(6px); transition: opacity .6s ease-out, transform .7s cubic-bezier(.2,.8,.2,1), filter .6s; }
        .vis-titre.vis-pas { transform: scale(1.06); filter: blur(16px); transition-duration: .75s, .9s, .75s; }
        .vis-pas[data-vu="true"] { opacity: 1; transform: none; filter: none; }
        @media (max-width: 767px) {
          .vis-contenu { padding: 45svh 20px 12svh; }
          .vis-titre { font-size: clamp(3rem, 16.500vw, 4.6rem); }
          .vis-titre span { display: block; }
          .vis-actions { width: 100%; max-width: 320px; flex-direction: column; }
        }
        @media (max-height: 620px) {
          .vis-contenu { padding: 43vh 20px 12px; }
          .vis-phrase { font-size: 1rem; line-height: 1.4; }
          .vis-titre { font-size: 2.6rem; margin-top: 8px; }
          .vis-nom { margin-top: 6px; }
          .vis-actions { margin-top: 10px; gap: 8px; }
          .vis-actions a { min-height: 44px; }
        }
        @media (prefers-reduced-motion: reduce) { .vis, .vis * { animation: none !important; transition: none !important; } }
      `}</style>
      <div className="vis-abysse" />
      <canvas ref={encre} aria-hidden="true" />
      <canvas ref={toile} aria-hidden="true" />
      <div className="vis-contenu">
        <p id="vis-phrase" className="vis-phrase vis-pas" data-vu={etape >= 2}>
          Mille futurs se ramifient sous le sable. Un seul mène au développeur que vous cherchez.
        </p>
        <h2 id="vis-titre" className="vis-titre vis-pas" data-vu={etape >= 3}>
          <span>Lisan</span> <span>al-Gaib</span>
        </h2>
        <p className="vis-nom vis-pas" data-vu={etape >= 3}>Nassim Manseur cherche un {RECHERCHE.poste}.</p>
        <div className="vis-actions vis-pas" data-vu={pret}>
          <a className="vis-a1" href="#projects" onClick={action('#projects')}>Voir ses projets</a>
          <a className="vis-a2" href="#contact" onClick={action('#contact')}>Le contacter</a>
        </div>
      </div>
      <button
        type="button"
        className="vis-retour"
        data-retour=""
        onClick={(e) => {
          e.stopPropagation();
          partir.current();
        }}
      >
        Revenir au désert
      </button>
    </div>,
    document.body,
  );
};
