import { useEffect, useRef } from 'react';
import { type Cadre, type Crete, type Vue, cadrer } from './desert/camera';
import { type Scene, creerScene } from './desert/scene';
import { prendreScene, rendreScene } from './desert/reserve';
import { creerVivants } from './desert/vivants';
import { peindreRepli } from './desert/repli';

const BASCULE = 1.3; // secondes entre le jour et la nuit
const VUE_FIXE: Vue = { dx: 0, dy: 0, defil: 0 };

interface Commandes {
  changerHeure(jour: boolean): void;
}

/** Décor vivant de l'accueil en mode Dune : à poser dans une section `relative`, derrière le contenu. */
export default function DesertArrakis({ jour }: { jour: boolean }) {
  const hote = useRef<HTMLDivElement>(null);
  const commandes = useRef<Commandes | null>(null);
  const jourInitial = useRef(jour);
  jourInitial.current = jour;

  useEffect(() => {
    if (!hote.current) return;
    commandes.current = animer(hote.current, jourInitial.current);
    const c = commandes.current as Commandes & { arreter(): void };
    return () => {
      commandes.current = null;
      c.arreter();
    };
  }, []);

  useEffect(() => commandes.current?.changerHeure(jour), [jour]);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none"
      style={{
        background: jour
          ? 'linear-gradient(#f1deba, #f8ebd0 50%, #f4e1c0 69%, #e6c594)'
          : 'linear-gradient(#0d0b14, #171422 45%, #2c2739 69%, #1f1b2b)',
      }}
    >
      <div ref={hote} className="absolute inset-0" />
      {/* Fusion avec la section suivante : une couleur pleine (animable) sous un masque dégradé */}
      <div
        className="absolute inset-x-0 bottom-0 h-[11%]"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          transition: `background-color ${BASCULE}s ease`,
          maskImage: MASQUE,
          WebkitMaskImage: MASQUE,
        }}
      />
    </div>
  );
}

const MASQUE = 'linear-gradient(to top, #000 0%, rgba(0,0,0,.93) 10%, rgba(0,0,0,.72) 28%, rgba(0,0,0,.38) 52%, rgba(0,0,0,.12) 77%, transparent 100%)';

function animer(hote: HTMLElement, jourDepart: boolean): Commandes & { arreter(): void } {
  const calme = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Le son est branché ailleurs : on signale seulement le départ, et seulement si l'accueil occupe encore l'écran
  const vivants = creerVivants(() => {
    if (hote.getBoundingClientRect().bottom > innerHeight * 0.3) window.dispatchEvent(new CustomEvent('dune:ornithoptere'));
  });

  const nouvelleToile = (t = document.createElement('canvas')) => {
    t.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .7s ease';
    hote.append(t);
    return t;
  };
  // Les toiles sont créées ici et non par React : un contexte WebGL rendu au système ne se rouvre pas
  // sur la même toile, et StrictMode monte le composant deux fois.
  const reserve = prendreScene();
  let toileFond = nouvelleToile(reserve?.toile);
  const toileVie = nouvelleToile();
  const ctx = toileVie.getContext('2d');

  let scene: Scene | null = reserve?.scene ?? null;
  let cadreRepli: Cadre | null = null;
  let creteRepli: Crete | null = null;
  let vers = jourDepart ? 0 : 1;
  let mode = vers;
  let temps = 0;
  let avant = 0;
  let boucle = 0;
  let visible = true;
  let arrete = false;
  let souris = { x: 0, y: 0 };
  const vue: Vue = { ...VUE_FIXE };
  // Adaptation : moyenne glissante de la durée d'une image
  let moyenne = 16;
  let mesures = 0;
  let niveau = 0;
  let saut = 0;

  const taille = () => ({ l: hote.clientWidth, h: hote.clientHeight });

  const passerAuRepli = () => {
    if (arrete || (!scene && cadreRepli)) return;
    scene?.detruire();
    scene = null;
    toileFond.remove();
    toileFond = nouvelleToile();
    hote.prepend(toileFond);
    peindre();
    relancer();
  };

  /** Repli : le fond n'est peint qu'au changement de taille ou d'heure */
  const peindre = () => {
    const { l, h } = taille();
    const c = toileFond.getContext('2d');
    if (!c || l < 2 || h < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    toileFond.width = Math.round(l * dpr);
    toileFond.height = Math.round(h * dpr);
    c.scale(dpr, dpr);
    cadreRepli = cadrer(l, h);
    creteRepli = peindreRepli(c, cadreRepli, vers === 1);
    toileFond.style.opacity = '1';
  };

  const dessinerVie = (cadre: Cadre, crete: Crete | null, v: Vue) => {
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const L = Math.round(cadre.l * dpr);
    const H = Math.round(cadre.h * dpr);
    if (toileVie.width !== L || toileVie.height !== H) {
      toileVie.width = L;
      toileVie.height = H;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    vivants.dessiner(ctx, { cadre, crete, vue: v, nuit: mode, temps });
    toileVie.style.opacity = '1';
  };

  const image = (maintenant: number) => {
    boucle = 0;
    if (arrete || !visible) return;
    const reel = avant ? maintenant - avant : 16;

    let neuve = false;
    if (scene?.enPreparation()) {
      try {
        neuve = scene.preparer();
      } catch {
        passerAuRepli();
        return;
      }
      if (neuve) toileFond.style.opacity = '1';
      mesures = -12; // la mise en route fausse la mesure, on attend qu'elle soit loin
    }

    if (calme.matches) {
      // Image arrêtée : dessinée une seule fois, le ver affleurant au loin
      mode = vers;
      temps = 7.2;
      const cadre = scene ? scene.cadre() : cadreRepli;
      if (cadre) {
        const ver = vivants.poser(cadre);
        scene?.dessiner({ temps, nuit: mode, vue: VUE_FIXE, ver });
        dessinerVie(cadre, scene ? scene.crete() : creteRepli, VUE_FIXE);
      }
      avant = 0;
      if (scene?.enPreparation()) boucle = requestAnimationFrame(image);
      return;
    }

    boucle = requestAnimationFrame(image);
    // Machine à la peine, même en basse définition : une image sur deux, puis une sur quatre
    if (niveau >= 3 && saut++ % (niveau >= 4 ? 4 : 2) !== 0) return;
    avant = maintenant;

    if (scene?.prete() && !scene.enPreparation()) {
      if (++mesures > 0 && reel < 400) moyenne += (reel - moyenne) * 0.1;
      if (mesures > (moyenne > 40 ? 12 : 30)) {
        mesures = 0;
        const seuil = niveau >= 3 ? 55 : 25;
        if (moyenne > seuil && niveau < 4) {
          niveau++;
          scene.regler(niveau);
          moyenne = 16;
        }
      }
    }

    const cadre = scene ? scene.cadre() : cadreRepli;
    if (!cadre) return;
    const dt = Math.min(reel, 100) / 1000;
    temps += dt;

    const pas = dt / BASCULE;
    lineaire += Math.max(-pas, Math.min(pas, vers - lineaire));
    // Départ franc, arrivée douce, dans les deux sens : le texte change de couleur en 0,35 s, le ciel doit suivre
    const reste = Math.abs(vers - lineaire);
    mode = Math.abs(vers - reste * reste);

    const k = 1 - Math.exp(-dt * 3.2);
    vue.dx += (-souris.x * 13 - vue.dx) * k;
    vue.dy += (-souris.y * 5 - vue.dy) * k;
    vue.defil = Math.min(cadre.h * 0.09, Math.max(0, -hote.getBoundingClientRect().top) * 0.11);

    const ver = vivants.avancer(temps, dt, cadre);
    scene?.dessiner({ temps, nuit: mode, vue, ver });
    // Sans WebGL le fond est fixe : les marcheurs doivent rester collés à leur crête
    dessinerVie(cadre, scene ? scene.crete() : creteRepli, scene ? vue : VUE_FIXE);
  };
  let lineaire = vers;

  const relancer = () => {
    if (!boucle && !arrete && visible && !couvert && !document.hidden) {
      avant = 0;
      boucle = requestAnimationFrame(image);
    }
  };
  let couvert = false;
  const surCouvert = (e: Event) => {
    couvert = (e as CustomEvent<boolean>).detail;
    if (couvert) suspendre();
    else relancer();
  };
  const suspendre = () => {
    cancelAnimationFrame(boucle);
    boucle = 0;
  };

  const ouvrirWebGL = () => {
    const toile = toileFond;
    toile.addEventListener(
      'webglcontextlost',
      () => {
        if (!arrete && toile === toileFond) passerAuRepli();
      },
      { once: true },
    );
    try {
      scene ??= creerScene(toile);
    } catch {
      scene = null;
    }
    if (!scene) {
      passerAuRepli();
      return;
    }
    const { l, h } = taille();
    scene.regler(0);
    scene.dimensionner(l, h);
    if (scene.prete()) toile.style.opacity = '1';
  };

  let attente = 0;
  const dernier = taille();
  const surTaille = new ResizeObserver(() => {
    const { l, h } = taille();
    if (l === dernier.l && h === dernier.h) return;
    dernier.l = l;
    dernier.h = h;
    clearTimeout(attente);
    attente = window.setTimeout(() => {
      if (scene) scene.dimensionner(l, h);
      else peindre();
      relancer();
    }, 180);
  });
  const surVisible = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) relancer();
    else suspendre();
  });
  const surOnglet = () => (document.hidden ? suspendre() : relancer());
  const surSouris = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') souris = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 };
  };

  ouvrirWebGL();
  surTaille.observe(hote);
  surVisible.observe(hote);
  document.addEventListener('visibilitychange', surOnglet);
  window.addEventListener('dune:couvert', surCouvert);
  window.addEventListener('pointermove', surSouris, { passive: true });
  calme.addEventListener('change', relancer);
  relancer();

  return {
    changerHeure(jour) {
      const cible = jour ? 0 : 1;
      if (cible === vers) return;
      vers = cible;
      if (!scene) {
        peindre();
        lineaire = vers;
        mode = vers;
      }
      if (calme.matches) lineaire = vers;
      relancer();
    },
    arreter() {
      arrete = true;
      suspendre();
      clearTimeout(attente);
      surTaille.disconnect();
      surVisible.disconnect();
      document.removeEventListener('visibilitychange', surOnglet);
      window.removeEventListener('dune:couvert', surCouvert);
      window.removeEventListener('pointermove', surSouris);
      calme.removeEventListener('change', relancer);
      toileFond.remove();
      toileVie.remove();
      if (scene) rendreScene({ toile: toileFond, scene });
    },
  };
}
