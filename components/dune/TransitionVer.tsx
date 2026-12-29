import { useEffect, useRef } from 'react';
import { creerMoteur, type Moteur } from './ver/moteur';
import { chaufferDesert } from './desert/reserve';
import { ENTREE, FRAG_GUEULE, GRAINS_GUEULE } from './ver/gueule';
import { FRAG_TEMPETE, GRAINS_TEMPETE, SORTIE } from './ver/tempete';

interface Props {
  sens: 'entree' | 'sortie';
  onBascule: () => void;
  onFin: () => void;
}

/** Une image lente ne doit pas faire sauter l'action : l'horloge avance au plus de ce pas (s). */
const PAS_MAX = 0.07;
/** Compilation des shaders : au-delà, on se rabat sur le voile simple (ms). */
const ATTENTE_MAX = 4000;
/** Temps laissé au désert pour se préparer avant que le ver ne surgisse (ms). */
const ATTENTE_DESERT = 1800;
/** Écran couvert après la bascule, le temps que la page neuve se peigne : au plus (ms). */
const COUVERT_MAX = 1300;
/** Entrée : la lumière au bout du tunnel prend le relais du ver à cet instant de l'animation (s)... */
const RELAIS = 1.94;
/** ...et grandit au moins ce temps avant de s'ouvrir sur le désert (ms). */
const LUMIERE_MIN = 520;
/** Le clic qui a lancé la transition ne doit pas la passer (ms). */
const GARDE_CLIC = 350;

export default function TransitionVer({ sens, onBascule, onFin }: Props) {
  const conteneurRef = useRef<HTMLDivElement>(null);
  const voileRef = useRef<HTMLDivElement>(null);
  const tunnelRef = useRef<HTMLDivElement>(null);
  const rappels = useRef({ onBascule, onFin });
  const faits = useRef({ bascule: false, fin: false });

  useEffect(() => {
    rappels.current = { onBascule, onFin };
  });

  useEffect(() => {
    const conteneur = conteneurRef.current;
    const voile = voileRef.current;
    const tunnel = tunnelRef.current;
    if (!conteneur || !voile || !tunnel) return;

    const reperes = sens === 'entree' ? ENTREE : SORTIE;
    const jour = document.body.classList.contains('light-theme');
    let vivant = true;
    let repli = false;
    let raf = 0;
    let moteur: Moteur | null = null;
    const minuteurs: number[] = [];
    const secousses: Animation[] = [];
    const lumieres: Animation[] = [];
    const debut = performance.now();

    const plusTard = (action: () => void, ms: number) => {
      minuteurs.push(window.setTimeout(() => vivant && action(), ms));
    };
    const basculer = () => {
      if (!vivant || faits.current.bascule) return;
      faits.current.bascule = true;
      secousses.forEach((s) => s.cancel());
      rappels.current.onBascule();
    };
    const finir = () => {
      if (!vivant || faits.current.fin) return;
      basculer();
      faits.current.fin = true;
      rappels.current.onFin();
    };

    /** Voile de sable uni : mouvement réduit, WebGL absent ou perdu, et sortie anticipée. */
    const voiler = (aller: number, retour: number) => {
      if (repli) return;
      repli = true;
      cancelAnimationFrame(raf);
      secousses.forEach((s) => s.cancel());
      const decouvrir = () => {
        conteneur.style.transition = `opacity ${retour}ms ease-out`;
        conteneur.style.opacity = '0';
        plusTard(finir, retour + 30);
      };
      if (faits.current.bascule) {
        decouvrir();
        return;
      }
      voile.style.transition = `opacity ${aller}ms ease-in`;
      void voile.offsetWidth;
      voile.style.opacity = '1';
      plusTard(() => {
        basculer();
        // laisse le temps au nouvel univers de se peindre sous le voile
        plusTard(decouvrir, 90);
      }, aller + 40);
    };

    /**
     * Fin de l'entrée. Ces animations (transform, opacity) sont jouées par le navigateur hors du fil de la page :
     * elles restent fluides même pendant que le nouvel univers s'installe, là où un dessin image par image se figerait.
     */
    const allumer = () => {
      const [fond, anneaux, lueur] = tunnel.children;
      const garder = { fill: 'forwards' } as const;
      lumieres.push(
        fond.animate({ opacity: [0, 1] }, { duration: 150, easing: 'ease-out', ...garder }),
        anneaux.animate({ opacity: [0, 1], transform: ['scale(1)', 'scale(2.6)'] }, { duration: COUVERT_MAX + 500, ...garder }),
        lueur.animate({ opacity: [0, 1, 1], transform: ['scale(.06)', 'scale(.2)', 'scale(1)'], offset: [0, 0.12, 1] }, { duration: COUVERT_MAX + 500, ...garder }),
      );
    };
    const ouvrir = () => {
      if (!vivant || repli) return;
      repli = true;
      cancelAnimationFrame(raf);
      performance.mark('dune-decouvre');
      lumieres.push(
        tunnel.children[3].animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-in', fill: 'forwards' }),
        conteneur.animate({ opacity: [1, 0] }, { duration: 620, delay: 260, easing: 'ease-in-out', fill: 'forwards' }),
      );
      plusTard(finir, 900);
    };

    const passer = () => voiler(140, 260);
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      passer();
    };
    const surClic = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() - debut > GARDE_CLIC) passer();
    };
    const bloquer = (e: Event) => e.preventDefault();

    window.addEventListener('keydown', surTouche, true);
    conteneur.addEventListener('click', surClic);
    conteneur.addEventListener('wheel', bloquer, { passive: false });
    conteneur.addEventListener('touchmove', bloquer, { passive: false });
    // Onglet caché ou carte graphique figée : on ne reste jamais coincé
    plusTard(() => voiler(140, 260), 9000);
    plusTard(finir, 10500);

    /** La page réelle tremble à peine, avant d'être mangée. Les blocs contenant du « fixed » sont épargnés. */
    const secouer = () => {
      document.querySelectorAll<HTMLElement>('section').forEach((bloc) => {
        const cadre = bloc.getBoundingClientRect();
        if (cadre.bottom < 0 || cadre.top > window.innerHeight || conteneur.contains(bloc)) return;
        for (const enfant of bloc.querySelectorAll('*')) {
          if (getComputedStyle(enfant).position === 'fixed') return;
        }
        const etapes = Array.from({ length: 26 }, (_, i) => {
          const force = 0.4 + 2.2 * (i / 25);
          const signe = i % 2 ? 1 : -1;
          return { transform: i === 0 ? 'none' : `translate(${signe * force * 0.5}px, ${(i % 3 - 1) * force}px)` };
        });
        secousses.push(bloc.animate(etapes, { duration: 2900 }));
      });
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      voiler(160, 220);
    } else {
      const demarrer = () => {
        if (!vivant || repli) return;
        if (sens === 'entree') secouer(); // couvre aussi l'attente de la compilation
        const m = creerMoteur(conteneur, {
          fragment: sens === 'entree' ? FRAG_GUEULE : FRAG_TEMPETE,
          sommetsGrains: sens === 'entree' ? GRAINS_GUEULE : GRAINS_TEMPETE,
          nbGrains: sens === 'entree' ? 2600 : 1800,
          pixelsMax: 700_000,
        });
        if (!m) {
          voiler(420, 520);
          return;
        }
        moteur = m;
        let desertPret = sens === 'sortie';
        if (!desertPret) void chaufferDesert().finally(() => (desertPret = true));
        let temps = 0;
        let avant = 0;
        let couvertDepuis = 0;
        let fluides = 0;
        const boucle = (maintenant: number) => {
          if (!vivant || repli) return;
          const pret = m.pret();
          if (m.perdu() || (!pret && performance.now() - debut > ATTENTE_MAX)) {
            voiler(300, 400);
            return;
          }
          raf = requestAnimationFrame(boucle);
          if (!pret || (!desertPret && performance.now() - debut < ATTENTE_DESERT)) return;
          const duree = avant === 0 ? 16 : maintenant - avant;
          avant = maintenant;
          if (couvertDepuis) {
            // La première peinture du nouvel univers fait sauter des images : l'écran reste couvert, immobile,
            // jusqu'à ce que la page soit redevenue fluide. Rien ne se voit.
            fluides = duree < 24 ? fluides + 1 : 0;
            if (fluides < 6 && maintenant - couvertDepuis < COUVERT_MAX) return;
            if (sens === 'entree') {
              if (maintenant - couvertDepuis >= LUMIERE_MIN) ouvrir();
              return;
            }
            couvertDepuis = 0;
          }
          m.surveiller(duree);
          temps += Math.min(PAS_MAX, duree / 1000);
          // on ne saute jamais l'image opaque : elle est dessinée avant de basculer
          if (!faits.current.bascule) temps = Math.min(temps, reperes.bascule);
          if (temps >= reperes.fin) {
            cancelAnimationFrame(raf);
            finir();
            return;
          }
          m.dessiner(temps, jour);
          if (sens === 'entree' && temps >= RELAIS && !lumieres.length) allumer();
          if (temps >= reperes.bascule && !faits.current.bascule) {
            basculer();
            couvertDepuis = maintenant;
            if (sens === 'entree') {
              // Le ver est caché : la carte graphique n'a plus que le désert à calculer
              m.detruire();
              moteur = null;
            }
          }
        };
        raf = requestAnimationFrame(boucle);
      };
      // Une image plus tard : le montage à blanc de StrictMode ne compile pas les shaders pour rien
      raf = requestAnimationFrame(demarrer);
    }

    return () => {
      vivant = false;
      cancelAnimationFrame(raf);
      minuteurs.forEach((id) => clearTimeout(id));
      secousses.forEach((s) => s.cancel());
      lumieres.forEach((l) => l.cancel());
      window.removeEventListener('keydown', surTouche, true);
      conteneur.removeEventListener('click', surClic);
      conteneur.removeEventListener('wheel', bloquer);
      conteneur.removeEventListener('touchmove', bloquer);
      moteur?.detruire();
      conteneur.style.opacity = '';
      conteneur.style.transition = '';
      voile.style.opacity = '0';
      voile.style.transition = '';
    };
  }, [sens]);

  return (
    <div
      ref={conteneurRef}
      aria-hidden="true"
      className="fixed inset-0 overflow-hidden"
      style={{ zIndex: 120, touchAction: 'none', overscrollBehavior: 'contain' }}
    >
      <div
        ref={voileRef}
        className="absolute inset-0"
        style={{ zIndex: 1, opacity: 0, background: 'radial-gradient(120% 90% at 50% 45%, #7a4523, #3a2114 78%)' }}
      />
      <div ref={tunnelRef}>
        {[
          '#0c0603',
          'repeating-radial-gradient(circle at 50% 50%, rgba(196,128,70,0) 0 5vmax, rgba(196,128,70,.11) 7vmax, rgba(196,128,70,0) 9vmax)',
          'radial-gradient(closest-side, #fff1d6 0, #f3cf97 18%, rgba(206,134,70,.5) 44%, rgba(160,92,44,.16) 72%, rgba(140,76,34,0) 100%)',
          '#f3dcb4',
        ].map((fond, i) => (
          // La lueur déborde de l'écran : son cadre ne doit jamais couper le halo
          <div key={fond} className="absolute" style={{ inset: i === 2 ? 'calc(50% - 90vmax)' : 0, zIndex: 2, opacity: 0, background: fond, willChange: 'transform, opacity' }} />
        ))}
      </div>
    </div>
  );
}
