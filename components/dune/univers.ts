/**
 * Point d'entrée du mode Dune, chargé à la demande (import dynamique) :
 * le visiteur qui ne touche pas au bouton ne télécharge rien de tout ça.
 */
import './dune.css';
import { chaufferDesert } from './desert/reserve';
import { chaufferEncre } from './visionEau';

export { default as TransitionVer } from './TransitionVer';
export { default as SurgissementVer } from './SurgissementVer';
export { default as DesertArrakis } from './DesertArrakis';
export { default as Marteleur } from './Marteleur';
export { default as Stele } from './Stele';
export { default as EauDeVie } from './EauDeVie';
export { default as CreteDune } from './CreteDune';
export { default as ProjecteurDune } from './ProjecteurDune';
export * as son from './son';

// Le désert se prépare dès le survol du bouton
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void chaufferDesert();
// L'encre du flacon se prépare une fois l'arrivée du désert terminée
window.setTimeout(() => {
  chaufferEncre();
}, 6000);

const POLICE = 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,200..700&display=swap';

if (!document.querySelector(`link[href="${POLICE}"]`)) {
  const lien = document.createElement('link');
  lien.rel = 'stylesheet';
  lien.href = POLICE;
  document.head.append(lien);
}
