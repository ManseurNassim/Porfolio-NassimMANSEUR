import React, { useId } from 'react';

interface CreteDuneProps {
  /** Couleur de fond de la section suivante : la dune s'y raccorde sans couture */
  couleur: string;
  /** Miroir horizontal, pour ne pas répéter deux fois la même ligne d'horizon */
  inverse?: boolean;
}

/* Dessin de 2400 x 100. Chaque dune a une arête vive : vent à gauche (éclairé), versant raide à droite (ombre). */
const SILHOUETTE =
  'M0 66 C120 62 220 44 330 26 C362 42 410 64 520 70 C680 66 820 34 985 8 C1030 30 1085 62 1230 74 ' +
  'C1340 72 1430 56 1530 44 C1566 54 1610 68 1700 72 C1830 66 1960 40 2085 20 C2122 38 2180 62 2280 68 C2325 69 2365 68 2400 66';

const VERSANTS = [
  'M330 26 C362 42 410 64 520 70 C470 78 420 90 392 100 L300 100 C352 82 316 58 330 26 Z',
  'M985 8 C1030 30 1085 62 1230 74 C1160 82 1090 92 1050 100 L930 100 C1010 76 962 46 985 8 Z',
  'M1530 44 C1566 54 1610 68 1700 72 C1650 80 1610 92 1585 100 L1500 100 C1548 84 1518 66 1530 44 Z',
  'M2085 20 C2122 38 2180 62 2280 68 C2225 78 2170 90 2140 100 L2040 100 C2105 78 2066 54 2085 20 Z',
];

/**
 * Ligne de dunes posée entre deux sections. Elle remonte sur le bas de la section précédente
 * (marge négative) et déborde d'un pixel sur la suivante, ce qui évite tout jour à l'arrondi.
 */
const CreteDune: React.FC<CreteDuneProps> = ({ couleur, inverse = false }) => {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <div className="dune-crete" aria-hidden="true">
      <svg
        viewBox="0 0 2400 100"
        preserveAspectRatio="xMidYMax slice"
        style={inverse ? { transform: 'scaleX(-1)' } : undefined}
        focusable="false"
      >
        <defs>
          {/* L'ombre s'efface avant le bas : la dernière ligne a exactement la couleur de la section suivante */}
          <linearGradient id={`ombre-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="94">
            <stop offset="0" stopColor="var(--dune-crete-ombre)" stopOpacity="1" />
            <stop offset="0.55" stopColor="var(--dune-crete-ombre)" stopOpacity="0.5" />
            <stop offset="1" stopColor="var(--dune-crete-ombre)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`jour-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="80">
            <stop offset="0" stopColor="var(--dune-crete-versant)" stopOpacity="1" />
            <stop offset="1" stopColor="var(--dune-crete-versant)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${SILHOUETTE} L2400 101 L0 101 Z`} style={{ fill: couleur }} />
        <path d={`${SILHOUETTE} L2400 101 L0 101 Z`} fill={`url(#jour-${id})`} />
        {VERSANTS.map((d) => (
          <path key={d} d={d} fill={`url(#ombre-${id})`} />
        ))}
        <path d={SILHOUETTE} fill="none" stroke="var(--dune-crete-lumiere)" strokeWidth="1.2" />
      </svg>
    </div>
  );
};

export default CreteDune;
