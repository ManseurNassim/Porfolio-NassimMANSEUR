import type { NomEmbleme } from './Emblemes';

export interface TexteSection {
  /** Grand titre (h2), dans l'univers Dune */
  titre: string;
  /** Sous-titre (au-dessus du titre) : garde toujours le mot utile au recruteur */
  sousTitre: string;
  embleme: NomEmbleme;
}

export type SectionDune = 'projects' | 'projectsDetail' | 'experience' | 'education' | 'skills' | 'about' | 'contact';

export const TEXTES_DUNE: {
  bouton: { activer: string; quitter: string };
  sections: Record<SectionDune, TexteSection>;
} = {
  bouton: {
    activer: 'Passer en mode Dune',
    quitter: 'Quitter le mode Dune',
  },
  sections: {
    projects: { titre: "Récolte d'épice", sousTitre: 'Projets réalisés', embleme: 'ver' },
    projectsDetail: { titre: 'Toutes les récoltes', sousTitre: 'Tous les projets en détail', embleme: 'sablier' },
    experience: { titre: 'Traces dans le sable', sousTitre: 'Parcours pro', embleme: 'fremen' },
    education: { titre: "L'apprentissage", sousTitre: 'Formation et diplômes', embleme: 'faucon' },
    skills: { titre: "L'équipement", sousTitre: 'Compétences techniques', embleme: 'ornithoptere' },
    about: { titre: 'Derrière le masque', sousTitre: 'Passions et atouts', embleme: 'oeil' },
    contact: { titre: 'Message au désert', sousTitre: 'Me contacter', embleme: 'goutte' },
  },
};
