import React from 'react';

/* Emblèmes du mode Dune : dessins originaux, en currentColor, purement décoratifs. */

interface EmblemeProps {
  className?: string;
}

const Cadre: React.FC<EmblemeProps & { taille?: number; children: React.ReactNode }> = ({ className, taille = 48, children }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox={`0 0 ${taille} ${taille}`}
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={taille === 24 ? 1.8 : 1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** Couronne de dents pointées vers le centre d'une gueule de ver */
const dents = (c: number, rayon: number, longueur: number, nombre: number, demiAngle: number, decalage = 0) =>
  Array.from({ length: nombre }, (_, i) => {
    const a = (i / nombre) * Math.PI * 2 + decalage;
    const point = (r: number, angle: number) => `${(c + r * Math.cos(angle)).toFixed(2)} ${(c + r * Math.sin(angle)).toFixed(2)}`;
    return `M${point(rayon, a - demiAngle)}L${point(rayon - longueur, a)}L${point(rayon, a + demiAngle)}Z`;
  }).join('');

const DENTS_EXTERIEURES = dents(24, 17.5, 7, 16, 0.15);
const DENTS_INTERIEURES = dents(24, 10, 5, 8, 0.26, Math.PI / 8);

/** Arrakis : une crête de dune sous deux lunes */
export const EmblemeLunes: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path d="M3 41C13 39 20 32 27 21C32 28 37 37 45 41Z" />
    <path d="M27 21C32 28 37 37 45 41H23C29 35 25 28 27 21Z" fill="currentColor" stroke="none" />
    <circle cx="13" cy="13" r="6" />
    <circle cx="36" cy="9" r="3.6" fill="currentColor" stroke="none" />
  </Cadre>
);

/** Faucon des Atréides : ailes en lames, de face */
export const EmblemeFaucon: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path
      d="M24 9 L27.5 12.5 L26.5 17 C33 16.5 39.5 13 45 7 C44.5 16 40.5 23.5 33 27.5 L38 28 C35 31.5 31.5 33 28 33 L30.5 41 L24 37 L17.5 41 L20 33 C16.5 33 13 31.5 10 28 L15 27.5 C7.5 23.5 3.5 16 3 7 C8.5 13 15 16.5 21.5 17 L20.5 12.5 Z"
      fill="currentColor"
      stroke="none"
    />
    {/* Rémiges : lames détachées sous chaque aile */}
    <path d="M44.5 21 C42.5 26 39.5 29.5 35.5 31.5 M3.5 21 C5.5 26 8.5 29.5 12.5 31.5" />
  </Cadre>
);

/** Fremen : deux croissants et un couteau de dent de ver */
export const EmblemeFremen: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path d="M17 6 A18.5 18.5 0 0 0 17 42 A23 23 0 0 1 17 6 Z" fill="currentColor" stroke="none" />
    <path d="M31 6 A18.5 18.5 0 0 1 31 42 A23 23 0 0 0 31 6 Z" fill="currentColor" stroke="none" />
    <path d="M24 4 C27.5 12 27.8 21 26 30 L22 30 C20.8 21 21.2 12 24 4 Z" fill="currentColor" stroke="none" />
    <path d="M19.5 32.5 H28.5 M24 32.5 V43" strokeWidth="2.6" />
  </Cadre>
);

/** Shai-Hulud : gueule vue de face, deux couronnes de dents */
export const EmblemeVer: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <circle cx="24" cy="24" r="21" />
    <circle cx="24" cy="24" r="17.5" />
    <path d={DENTS_EXTERIEURES} fill="currentColor" stroke="none" />
    <path d={DENTS_INTERIEURES} fill="currentColor" stroke="none" />
  </Cadre>
);

/** Œil d'Ibad : iris plein, sans blanc */
export const EmblemeOeil: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path d="M3 25 C10 14.5 17 10.5 25 10.5 C33 10.5 40 15.5 45 23 C38.5 32 32 36 24.5 36 C16 36 9 32 3 25 Z" />
    <path
      d="M7 24.8C12.5 17 18 14 25 14C31.5 14 36.5 17.5 40.8 23C35.5 29.5 30.5 32.5 24.5 32.5C17.5 32.5 12 29.8 7 24.8ZM24.5 17A6.3 6.3 0 1 0 24.51 17Z"
      fill="currentColor"
      fillRule="evenodd"
      stroke="none"
    />
    <circle cx="24.5" cy="23.3" r="3.6" fill="currentColor" stroke="none" />
    <path d="M9 9.5 C15 5.5 21 4 28 4.5 M20 41.5 C27 42.5 33 40.5 38 37" />
  </Cadre>
);

/** Sablier : le sable qui passe */
export const EmblemeSablier: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path d="M11 5 H37 M11 43 H37" strokeWidth="2.6" />
    <path d="M14 5 C14 15 21 19 22.5 24 C21 29 14 33 14 43 M34 5 C34 15 27 19 25.5 24 C27 29 34 33 34 43" />
    <path d="M17.5 13 C22 11.5 26 14.5 30.5 13 C28.5 17 25.5 19.5 24 22.5 C22.5 19.5 19.5 17 17.5 13 Z" fill="currentColor" stroke="none" />
    <path d="M16.5 41 C18.5 36 22 34.5 24 31 C26 34.5 29.5 36 31.5 41 Z" fill="currentColor" stroke="none" />
    <path d="M24 23 V31" strokeWidth="1.2" />
  </Cadre>
);

/** Goutte d'eau, avec l'horizon d'une dune à l'intérieur */
export const EmblemeGoutte: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path d="M24 4 C30 14 37 21 37 30 A13 13 0 0 1 11 30 C11 21 18 14 24 4 Z" />
    <path d="M13.8 31 C18 30 21 27.5 24.5 23.5 C26.5 27 29.5 30.5 34.2 31 A10.3 10.3 0 0 1 13.8 31 Z" fill="currentColor" stroke="none" />
  </Cadre>
);

/** Ornithoptère vu de dessus : fuselage étroit et ailes de libellule */
export const EmblemeOrnithoptere: React.FC<EmblemeProps> = ({ className }) => (
  <Cadre className={className}>
    <path d="M24 4 C27 7.5 28 12 27.5 17 L26 27 L25 41 L28.5 45 H19.5 L23 41 L22 27 L20.5 17 C20 12 21 7.5 24 4 Z" fill="currentColor" stroke="none" />
    <path d="M28.5 15 L46 7 L45.5 10.5 L28.5 18 Z M28 19.5 L46.5 19 L45.5 22.5 L27.5 22.5 Z M27 24.5 L43 32 L41 35 L26.5 27.5 Z" fill="currentColor" stroke="none" />
    <path d="M19.5 15 L2 7 L2.5 10.5 L19.5 18 Z M20 19.5 L1.5 19 L2.5 22.5 L20.5 22.5 Z M21 24.5 L5 32 L7 35 L21.5 27.5 Z" fill="currentColor" stroke="none" />
  </Cadre>
);

export const EMBLEMES = {
  faucon: EmblemeFaucon,
  fremen: EmblemeFremen,
  ver: EmblemeVer,
  oeil: EmblemeOeil,
  sablier: EmblemeSablier,
  goutte: EmblemeGoutte,
  ornithoptere: EmblemeOrnithoptere,
  lunes: EmblemeLunes,
} as const;

export type NomEmbleme = keyof typeof EMBLEMES;
