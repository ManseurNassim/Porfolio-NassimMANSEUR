import { useEffect, useState } from 'react';

/** Émis sur window à chaque coup du marteleur : la fiole voisine tremble avec le sol. */
export const COUP = 'dune:coup';

export const mouvementReduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Sous 1280 px il n'y a plus de marge libre à gauche du contenu : les objets rituels
 * s'enfoncent dans le sable quand on descend dans la page, et ressortent quand on remonte.
 */
export const useEnfoui = (): boolean => {
  const [enfoui, setEnfoui] = useState(false);
  useEffect(() => {
    const etroit = window.matchMedia('(max-width: 1279px)');
    let repere = window.scrollY;
    const surDefilement = () => {
      const y = window.scrollY;
      if (!etroit.matches || y < 60) {
        setEnfoui(false);
        repere = y;
      } else if (y > repere + 10) {
        setEnfoui(true);
        repere = y;
      } else if (y < repere - 60) {
        setEnfoui(false);
        repere = y;
      }
    };
    // Page rechargée au milieu : on part enfoui
    if (etroit.matches && window.scrollY >= 60) setEnfoui(true);
    window.addEventListener('scroll', surDefilement, { passive: true });
    etroit.addEventListener('change', surDefilement);
    return () => {
      window.removeEventListener('scroll', surDefilement);
      etroit.removeEventListener('change', surDefilement);
    };
  }, []);
  return enfoui;
};

/** Styles communs aux deux objets (balise style dédoublonnée par React). */
export const STYLE_OBJETS = `
.rit { position: fixed; bottom: 0; z-index: 55; pointer-events: none;
  --rit-clair: #a9a3a0; --rit-moyen: #55504f; --rit-sombre: #1b1a1f; --rit-contour: #0a0a12;
  --rit-sable: #6e5c4c; --rit-sable-ombre: #2b2430; --rit-halo: rgba(224,138,60,.55); }
body.light-theme .rit {
  --rit-clair: #b39a7c; --rit-moyen: #57483b; --rit-sombre: #221912; --rit-contour: #1d120a;
  --rit-sable: #d3a566; --rit-sable-ombre: #a97440; --rit-halo: rgba(165,65,13,.5); }
.rit[data-etat] { z-index: 56; }
@media (min-width: 1280px) { .rit, .rit[data-etat] { z-index: 82; } }
.rit-corps { transition: transform .55s cubic-bezier(.3,.9,.3,1), opacity .3s, visibility 0s; }
.rit[data-enfoui="true"]:not(:focus-within) .rit-corps { transform: translateY(105%); opacity: 0; visibility: hidden;
  transition: transform .45s cubic-bezier(.6,0,.9,.5), opacity .2s .25s, visibility 0s .45s; }
.rit-bouton { display: block; position: relative; padding: 0; border: 0; background: none; pointer-events: auto;
  border-radius: 14px; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.rit-bouton:focus-visible { outline: 2px solid var(--text-primary); outline-offset: 3px; }
.rit-bulle { position: absolute; bottom: calc(100% + 8px); left: 0; white-space: nowrap; padding: 6px 11px; border-radius: 4px;
  font: 500 13px/1.3 var(--font-sans, sans-serif); letter-spacing: .02em;
  color: var(--bg-primary); background: var(--text-primary); opacity: 0; transform: translateY(5px); visibility: hidden;
  transition: opacity .16s, transform .16s, visibility 0s .16s; }
.rit-bouton:focus-visible + .rit-bulle, .rit-bulle[data-visible="true"] { opacity: 1; transform: none; visibility: visible; transition-delay: 0s; }
@media (hover: hover) { .rit-bouton:hover + .rit-bulle { opacity: 1; transform: none; visibility: visible; transition-delay: .12s, .12s, 0s; } }
.rit[data-tue="true"] .rit-bulle { opacity: 0 !important; visibility: hidden !important; }
@media (prefers-reduced-motion: reduce) { .rit-corps, .rit-bulle, .rit * { transition-duration: .01s !important; animation: none !important; } }
`;
