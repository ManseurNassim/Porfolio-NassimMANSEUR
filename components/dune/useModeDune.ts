import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

type Univers = typeof import('./univers');

let chargement: Promise<Univers> | null = null;
/** Charge l'univers une seule fois ; un échec réseau permet de réessayer au clic suivant */
export const prechargerDune = (): Promise<Univers> => {
  chargement ??= import('./univers').catch((erreur) => {
    chargement = null;
    throw erreur;
  });
  return chargement;
};

const CLIQUABLE = 'a, button, [role="button"]';

export const useModeDune = () => {
  const [univers, setUnivers] = useState<Univers | null>(null);
  const [actif, setActif] = useState(false);
  const [transition, setTransition] = useState<'entree' | 'sortie' | null>(null);
  const [verActif, setVerActif] = useState(false);
  /** Le profil en bref, que le ver fait sortir du sable */
  const [stele, setStele] = useState(false);
  const [sonActif, setSonActif] = useState(true);
  const occupe = useRef(false);

  const basculer = useCallback(async () => {
    if (occupe.current) return;
    occupe.current = true;
    try {
      const u = await prechargerDune();
      setUnivers(u);
      setVerActif(false);
      setStele(false);
      if (actif) u.son.arreterVent();
      u.son.jouer(actif ? 'tempete' : 'grondement');
      setTransition(actif ? 'sortie' : 'entree');
    } catch (erreur) {
      console.error('Le mode Dune n\'a pas pu se charger', erreur);
      occupe.current = false;
    }
  }, [actif]);

  const onBascule = useCallback(() => {
    setActif(transition === 'entree');
    if (transition === 'entree') univers?.son.demarrerVent();
  }, [transition, univers]);

  const onFinTransition = useCallback(() => {
    setTransition(null);
    occupe.current = false;
  }, []);

  const appelerVer = useCallback(() => {
    univers?.son.jouer('surgissement');
    setVerActif(true);
    setStele(true);
  }, [univers]);
  const onFinVer = useCallback(() => setVerActif(false), []);

  const fermerStele = useCallback(() => setStele(false), []);

  const basculerSon = useCallback(() => univers?.son.definirSon(!univers.son.sonActif()), [univers]);

  // Avant l'affichage, pour que le thème change d'un bloc sous la gueule du ver
  useLayoutEffect(() => {
    const { classList } = document.body;
    if (classList.contains('dune-theme') === actif) return;
    // Sans fondu : faire glisser la couleur de 500 éléments à chaque image ferait ramer la page, pour rien, sous le ver
    classList.add('dune-bascule');
    classList.toggle('dune-theme', actif);
    const fin = window.setTimeout(() => classList.remove('dune-bascule'), 120);
    return () => {
      clearTimeout(fin);
      classList.remove('dune-bascule');
    };
  }, [actif]);

  useEffect(() => {
    if (!univers) return;
    const lire = () => setSonActif(univers.son.sonActif());
    lire();
    return univers.son.abonnerSon(lire);
  }, [univers]);

  // Petits sons d'interface, seulement dans le mode Dune
  useEffect(() => {
    if (!univers || !actif) return;
    const { jouer } = univers.son;
    const cible = (e: Event) =>
      e.target instanceof Element ? e.target.closest(CLIQUABLE) : null;
    const auClic = (e: MouseEvent) => {
      const el = cible(e);
      if (el && !el.closest('[data-sans-son]')) jouer('clic');
    };
    const auSurvol = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = cible(e);
      if (el && !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) jouer('survol');
    };
    const auPassage = () => jouer('ornithoptere');
    document.addEventListener('click', auClic, true);
    document.addEventListener('pointerover', auSurvol);
    window.addEventListener('dune:ornithoptere', auPassage);
    return () => {
      document.removeEventListener('click', auClic, true);
      document.removeEventListener('pointerover', auSurvol);
      window.removeEventListener('dune:ornithoptere', auPassage);
    };
  }, [univers, actif]);

  return {
    univers, actif, transition, verActif, stele, sonActif,
    basculer, onBascule, onFinTransition, appelerVer, onFinVer, fermerStele, basculerSon,
  };
};
