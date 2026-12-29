/**
 * Garde une scène de désert prête d'avance : nuanceurs compilés, images envoyées, première image déjà dessinée.
 * Le travail lourd se fait ainsi avant l'arrivée du ver, et non au moment où le décor apparaît.
 * Rendue à la sortie du mode Dune, elle ressert telle quelle au retour.
 */
import { type Scene, creerScene } from './scene';

export interface Prete {
  toile: HTMLCanvasElement;
  scene: Scene;
}

let gardee: Prete | null = null;
let enCours: Promise<void> | null = null;

const image = () => new Promise<void>((r) => setTimeout(r, 16));

const chauffer = async () => {
  const toile = document.createElement('canvas');
  const scene = creerScene(toile);
  if (!scene) return;
  try {
    scene.dimensionner(320, 180);
    while (scene.enPreparation()) {
      if (scene.perdue()) return;
      scene.preparer();
      await image();
    }
    // Un tout petit dessin, ver compris, oblige la carte graphique à finir sa mise en route
    scene.dessiner({
      temps: 1,
      nuit: 0.5,
      vue: { dx: 0, dy: 0, defil: 0 },
      ver: { x: 0, z: 300, cap: 0, dos: 1, sillage: 1, parcours: 0, taille: 1 },
    });
    const gl = toile.getContext('webgl2')!;
    const fin = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    while (fin && !gl.isContextLost() && gl.getSyncParameter(fin, gl.SYNC_STATUS) !== gl.SIGNALED) await image();
    gl.deleteSync(fin);
    rendreScene({ toile, scene });
  } catch {
    scene.detruire(); // le décor saura se débrouiller sans
  }
};

export const chaufferDesert = (): Promise<void> => {
  if (gardee && !gardee.scene.perdue()) return Promise.resolve();
  enCours ??= chauffer().finally(() => (enCours = null));
  return enCours;
};

export const prendreScene = (): Prete | null => {
  const p = gardee;
  gardee = null;
  if (p?.scene.perdue()) return null;
  return p;
};

export const rendreScene = (p: Prete) => {
  if (gardee || p.scene.perdue() || !p.scene.prete()) p.scene.detruire();
  else gardee = p;
};
