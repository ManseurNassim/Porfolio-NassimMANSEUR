/** Images du relief : téléchargées et décodées en arrière-plan, une seule fois par visite. */
import jourUrl from './relief/jour.webp';
import nuitUrl from './relief/nuit.webp';
import formesUrl from './relief/formes.webp';

/** Profondeur de chaque point, de haut en bas */
export interface Formes {
  l: number;
  h: number;
  profondeur: Uint8Array;
}

const decoder = async (url: string, retournee: boolean) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return createImageBitmap(await r.blob(), {
    imageOrientation: retournee ? 'flipY' : 'none',
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
};

const charger = async () => {
  const [jour, nuit, formes, droite] = await Promise.all([decoder(jourUrl, true), decoder(nuitUrl, true), decoder(formesUrl, true), decoder(formesUrl, false)]);
  const [l, h] = [droite.width, droite.height];
  const toile = document.createElement('canvas');
  toile.width = l;
  toile.height = h;
  const c = toile.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(droite, 0, 0);
  droite.close();
  const pixels = c.getImageData(0, 0, l, h).data;
  const profondeur = new Uint8Array(l * h);
  for (let i = 0; i < profondeur.length; i++) profondeur[i] = pixels[i * 4];
  return { jour, nuit, formes, points: { l, h, profondeur } };
};

let demande: ReturnType<typeof charger> | null = null;
export const chargerRelief = () => {
  demande ??= charger();
  demande.catch(() => (demande = null)); // un échec réseau pourra être retenté
  return demande;
};
