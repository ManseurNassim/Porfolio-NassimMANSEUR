import { useEffect, useRef, useState } from 'react';
import { CV_URL, EXPERIENCES, RECHERCHE, SKILL_GROUPS } from '../../constants';
import { mouvementReduit } from './rituels';
import './stele.css';

/** Le ver est déjà haut dans le ciel quand la stèle sort du sable */
const DELAI = 1100;

const STAGES = EXPERIENCES.filter((e) => e.title.includes('(Stage)'));

/** Ce que le ver remonte du sable : le profil en bref, pour qui n'a pas le temps de lire toute la page. */
export default function Stele({ onFermer }: { onFermer: () => void }) {
  const [sortie, setSortie] = useState(false);
  const titre = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const m = window.setTimeout(() => setSortie(true), mouvementReduit() ? 0 : DELAI);
    return () => clearTimeout(m);
  }, []);

  // Une fois visible seulement : un élément caché ne prend pas le focus
  useEffect(() => {
    if (sortie) titre.current?.focus({ preventScroll: true });
  }, [sortie]);

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => e.key === 'Escape' && onFermer();
    // Le visiteur reprend sa lecture : la fiche ne doit pas rester devant la page
    const depart = window.scrollY;
    const surDefilement = () => Math.abs(window.scrollY - depart) > 160 && onFermer();
    window.addEventListener('keydown', surTouche);
    window.addEventListener('scroll', surDefilement, { passive: true });
    return () => {
      window.removeEventListener('keydown', surTouche);
      window.removeEventListener('scroll', surDefilement);
    };
  }, [onFermer]);

  return (
    <div className="stele" role="dialog" aria-labelledby="stele-titre" data-sortie={sortie}>
      <div className="stele-pierre">
        <button type="button" className="stele-fermer" onClick={onFermer} aria-label="Fermer">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <h2 id="stele-titre" ref={titre} tabIndex={-1}>Mon profil en bref</h2>
        <dl>
          <div>
            <dt>Je cherche</dt>
            <dd>Un {RECHERCHE.poste}</dd>
          </div>
          <div>
            <dt>Quand et où</dt>
            <dd>{RECHERCHE.disponibilite}</dd>
          </div>
          <div>
            <dt>Diplôme</dt>
            <dd>{RECHERCHE.diplome}</dd>
          </div>
          <div>
            <dt>{SKILL_GROUPS[0].category}</dt>
            <dd>{SKILL_GROUPS[0].skills.map((s) => s.name).join(', ')}</dd>
          </div>
          <div className="stele-large">
            <dt>Stages</dt>
            {STAGES.map((e) => (
              <dd key={e.title}>
                {e.title.replace(' (Stage)', '')}, {e.company.split(' · ')[0]} <span>({e.date})</span>
              </dd>
            ))}
          </div>
        </dl>
        <div className="stele-actions">
          <a className="stele-principal" href={CV_URL} target="_blank" rel="noopener noreferrer">Télécharger mon CV</a>
          <a href="#contact" onClick={onFermer}>Me contacter</a>
        </div>
      </div>
    </div>
  );
}
