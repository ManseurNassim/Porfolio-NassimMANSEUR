import { useCallback, useEffect, useRef, useState } from 'react';
import { Project } from '../../types';
import { EMBLEMES } from './Emblemes';
import { mouvementReduit } from './rituels';
import './projecteur.css';

/** Un sceau par quart de couronne ; le projet choisi est celui qui fait face au visiteur */
const SCEAUX = [EMBLEMES.ver, EMBLEMES.faucon, EMBLEMES.oeil, EMBLEMES.fremen];

const premierDepot = (p: Project) => (Array.isArray(p.githubLink) ? p.githubLink[0] : p.githubLink);

/**
 * En mode Dune, la console laisse place à un projecteur : une couronne gravée que l'on tourne,
 * et le projet qui apparaît en hologramme dans la lumière.
 */
export default function ProjecteurDune({ projets }: { projets: Project[] }) {
  // Compteur libre : la couronne tourne toujours dans le sens demandé, sans revenir en arrière
  const [cran, setCran] = useState(0);
  const [visible, setVisible] = useState(false);
  const [fixe] = useState(mouvementReduit);
  const racine = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const n = projets.length;
  const index = ((cran % n) + n) % n;
  const projet = projets[index];
  const depot = premierDepot(projet);

  const tourner = useCallback((sens: number) => setCran((c) => c + sens), []);

  useEffect(() => {
    const el = racine.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (visible) video.current?.play().catch(() => {});
    else video.current?.pause();
  }, [visible, index]);

  useEffect(() => {
    if (!visible) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
      const sens = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!sens) return;
      e.preventDefault();
      tourner(sens);
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [visible, tourner]);

  const voirDetail = () => {
    const carte = document.getElementById(`projet-${projet.id}`);
    if (!carte) return;
    carte.scrollIntoView({ behavior: fixe ? 'auto' : 'smooth', block: 'center' });
    carte.classList.remove('projet-surligne');
    void carte.offsetWidth; // relance l'animation
    carte.classList.add('projet-surligne');
  };

  const pas = 360 / n;

  return (
    <div className="proj">
      <div ref={racine} className="proj-engin" data-visible={visible}>
        <div className="proj-image" key={projet.id}>
          {projet.video && !fixe ? (
            <video ref={video} src={projet.video} poster={projet.image} muted loop playsInline aria-hidden="true" />
          ) : (
            <img src={projet.image} alt="" />
          )}
        </div>
        <div className="proj-faisceau" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-((i * 0.71) % 4)}s`, animationDuration: `${3 + (i % 5) * 0.6}s` }} />
          ))}
        </div>
        <div className="proj-socle">
          <button type="button" className="proj-touche" aria-label="Projet précédent" onClick={() => tourner(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
          </button>
          <div className="proj-scene" aria-hidden="true">
            <div className="proj-disque">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className="proj-tranche" style={{ transform: `translateZ(${-(i + 1) * 3}px)` }} />
              ))}
              <div className="proj-couronne" style={{ transform: `rotate(${-cran * pas}deg)` }}>
                {projets.map((p, i) => {
                  const Sceau = SCEAUX[i % SCEAUX.length];
                  return (
                    <span key={p.id} className="proj-sceau" data-choisi={i === index} style={{ transform: `rotate(${i * pas}deg)` }}>
                      <Sceau />
                    </span>
                  );
                })}
              </div>
              <span className="proj-lentille" />
            </div>
          </div>
          <button type="button" className="proj-touche" aria-label="Projet suivant" onClick={() => tourner(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>
      </div>

      <div className="proj-fiche" aria-live="polite">
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--accent)] mb-2">{projet.category}</span>
        <h3 className="text-3xl md:text-4xl font-bold tracking-tight text-[var(--text-primary)] mb-4">{projet.title}</h3>
        <p className="text-lg leading-relaxed text-[var(--text-secondary)] mb-5">{projet.pitch}</p>
        <div className="flex flex-wrap gap-1.5 mb-8">
          {projet.tags.map((tag) => (
            <span key={tag} className="px-2.5 py-0.5 text-[10px] bg-[var(--bg-secondary)] text-[var(--text-secondary)] rounded-full border border-[var(--border-color)] uppercase font-bold">{tag}</span>
          ))}
        </div>
        <div className="proj-actions">
          {projet.link && <a className="proj-principal" href={projet.link} target="_blank" rel="noopener noreferrer">Ouvrir le site</a>}
          {depot && <a href={depot} target="_blank" rel="noopener noreferrer">Voir le code</a>}
          <button type="button" onClick={voirDetail}>Voir le détail</button>
        </div>
        <p className="proj-aide">Projet {index + 1} sur {n}. Tournez la couronne avec les flèches.</p>
      </div>
    </div>
  );
}
