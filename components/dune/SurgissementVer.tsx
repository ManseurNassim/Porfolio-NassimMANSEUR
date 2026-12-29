import { useEffect, useRef } from 'react';
import { creerMoteur, type Moteur } from './ver/moteur';
import { DUREE_SURGISSEMENT, FRAG_CORPS, GRAINS_CORPS } from './ver/corps';

interface Props {
  jour: boolean;
  onFin: () => void;
}

const PAS_MAX = 0.07;
const ATTENTE_MAX = 5000;

/** Le ver jaillit du bas de la fenêtre, passe en arche au-dessus de la page et replonge. */
export default function SurgissementVer({ jour, onFin }: Props) {
  const conteneurRef = useRef<HTMLDivElement>(null);
  const actuels = useRef({ jour, onFin });
  const fini = useRef(false);

  useEffect(() => {
    actuels.current = { jour, onFin };
  });

  useEffect(() => {
    const conteneur = conteneurRef.current;
    if (!conteneur) return;
    let vivant = true;
    let raf = 0;
    const minuteurs: number[] = [];

    const finir = () => {
      if (!vivant || fini.current) return;
      fini.current = true;
      cancelAnimationFrame(raf);
      actuels.current.onFin();
    };
    const plusTard = (ms: number) => minuteurs.push(window.setTimeout(finir, ms));

    /** Sans animation possible : une brume de sable monte du bas et retombe (fondu seul). */
    const brume = () => {
      cancelAnimationFrame(raf);
      const sable = actuels.current.jour ? '217,168,102' : '92,82,110';
      conteneur.style.background = `linear-gradient(to top, rgba(${sable},.85), rgba(${sable},.35) 22%, transparent 55%)`;
      conteneur.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 1400, fill: 'forwards' });
      plusTard(1450);
    };

    let moteur: Moteur | null = null;
    const demarrer = () => {
      const m = creerMoteur(conteneur, {
        fragment: FRAG_CORPS,
        sommetsGrains: GRAINS_CORPS,
        nbGrains: 2600,
        pixelsMax: 650_000,
      });
      if (!m) {
        brume();
        return;
      }
      moteur = m;
      const debut = performance.now();
      let temps = 0;
      let avant = 0;
      // Onglet caché ou carte graphique figée
      plusTard(14000);
      const boucle = (maintenant: number) => {
        if (!vivant || fini.current) return;
        const pret = m.pret();
        if (m.perdu() || (!pret && performance.now() - debut > ATTENTE_MAX)) {
          brume();
          return;
        }
        raf = requestAnimationFrame(boucle);
        if (!pret) return;
        const duree = avant === 0 ? 16 : maintenant - avant;
        avant = maintenant;
        m.surveiller(duree);
        temps += Math.min(PAS_MAX, duree / 1000);
        if (temps >= DUREE_SURGISSEMENT) {
          finir();
          return;
        }
        m.dessiner(temps, actuels.current.jour);
      };
      raf = requestAnimationFrame(boucle);
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) brume();
    // Une image plus tard : le montage à blanc de StrictMode ne compile pas les shaders pour rien
    else raf = requestAnimationFrame(demarrer);

    return () => {
      vivant = false;
      cancelAnimationFrame(raf);
      minuteurs.forEach((id) => clearTimeout(id));
      conteneur.getAnimations().forEach((a) => a.cancel());
      conteneur.style.background = '';
      moteur?.detruire();
    };
  }, []);

  return (
    <div
      ref={conteneurRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ zIndex: 95 }}
    />
  );
}
