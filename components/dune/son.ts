/**
 * Sons du mode Dune, entièrement synthétisés (Web Audio).
 * Actifs par défaut dans le mode Dune, sauf si le visiteur les a coupés (choix retenu).
 * Le contexte audio n'est créé qu'après un geste du visiteur.
 */
export type Son =
  | 'marteleur'
  | 'grondement'
  | 'surgissement'
  | 'eau'
  | 'voix'
  | 'tempete'
  | 'survol'
  | 'clic'
  | 'ornithoptere';

const CLE = 'dune-son';

const lirePreference = (): boolean => {
  try {
    return window.localStorage.getItem(CLE) !== '0';
  } catch {
    return true;
  }
};

const ecrirePreference = (actif: boolean) => {
  try {
    window.localStorage.setItem(CLE, actif ? '1' : '0');
  } catch {
    /* stockage refusé : la préférence vaut pour la visite en cours */
  }
};

let actif: boolean | null = null;

interface Studio {
  ctx: AudioContext;
  /** Volume général, ramené à zéro quand on coupe le son. */
  volume: GainNode;
  /** Départ vers l'écho du désert. */
  echo: GainNode;
  bruit: AudioBuffer;
}
let studio: Studio | null = null;
let minuterieVeille = 0;

export const sonActif = (): boolean => {
  if (actif === null) actif = lirePreference();
  return actif;
};

/* ---------- Mise en place ---------- */

const VOLUME = 0.55;

/** Bruit brun et bruit blanc mêlés : la matière du sable et du souffle. */
const creerBruit = (ctx: BaseAudioContext): AudioBuffer => {
  const n = Math.floor(ctx.sampleRate * 7);
  const tampon = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = tampon.getChannelData(0);
  let brun = 0;
  for (let i = 0; i < n; i++) {
    const blanc = Math.random() * 2 - 1;
    brun = (brun + 0.02 * blanc) / 1.02;
    d[i] = brun * 2.4 + blanc * 0.28;
  }
  // Raccord en fondu pour que la boucle ne claque pas
  const f = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < f; i++) {
    const k = i / f;
    d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k;
  }
  return tampon;
};

/** Réponse impulsionnelle d'un grand espace ouvert, calculée. */
const creerEspace = (ctx: BaseAudioContext): AudioBuffer => {
  const n = Math.floor(ctx.sampleRate * 3.2);
  const tampon = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = tampon.getChannelData(c);
    let doux = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      // L'aigu s'éteint plus vite que le grave
      const filtre = 0.5 - 0.44 * k;
      doux += ((Math.random() * 2 - 1) - doux) * filtre;
      d[i] = doux * Math.pow(1 - k, 3.2) * Math.min(1, i / (ctx.sampleRate * 0.012));
    }
  }
  return tampon;
};

const ouvrirStudio = (): Studio | null => {
  if (studio) return studio;
  if (typeof window === 'undefined') return null;
  // Aucun geste encore : le navigateur refuserait, on attend
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  const Contexte =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Contexte) return null;
  try {
    const ctx = new Contexte();
    const volume = ctx.createGain();
    volume.gain.value = VOLUME;
    const limiteur = ctx.createDynamicsCompressor();
    limiteur.threshold.value = -14;
    limiteur.knee.value = 10;
    limiteur.ratio.value = 8;
    limiteur.attack.value = 0.004;
    limiteur.release.value = 0.25;
    volume.connect(limiteur).connect(ctx.destination);

    const espace = ctx.createConvolver();
    espace.buffer = creerEspace(ctx);
    const echo = ctx.createGain();
    echo.gain.value = 0.9;
    echo.connect(espace).connect(volume);

    studio = { ctx, volume, echo, bruit: creerBruit(ctx) };
    document.addEventListener('visibilitychange', () => {
      if (!studio) return;
      if (document.hidden) void studio.ctx.suspend().catch(() => {});
      else if (sonActif()) void studio.ctx.resume().catch(() => {});
    });
    return studio;
  } catch {
    return null;
  }
};

/* ---------- Petits outils ---------- */

type Point = [instant: number, valeur: number];

/** Enveloppe exponentielle : chaque point est [secondes depuis le départ, valeur]. */
const tracer = (p: AudioParam, t0: number, points: Point[]) => {
  p.setValueAtTime(Math.max(points[0][1], 0.0001), t0 + points[0][0]);
  for (const [t, v] of points.slice(1)) p.exponentialRampToValueAtTime(Math.max(v, 0.0001), t0 + t);
};

const osc = (ctx: BaseAudioContext, type: OscillatorType, freq: number, t0: number, duree: number) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.start(t0);
  o.stop(t0 + duree);
  return o;
};

const souffle = (s: Studio, t0: number, duree: number) => {
  const b = s.ctx.createBufferSource();
  b.buffer = s.bruit;
  b.loop = true;
  b.start(t0, Math.random() * 6);
  b.stop(t0 + duree);
  return b;
};

const filtre = (ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7) => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
};

const gain = (ctx: BaseAudioContext, v = 0) => {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
};

/** Saturation douce : ajoute des harmoniques, pour que le grave s'entende aussi sur un téléphone. */
const saturation = (ctx: BaseAudioContext, force: number) => {
  const w = ctx.createWaveShaper();
  const courbe = new Float32Array(513);
  for (let i = 0; i < 513; i++) courbe[i] = Math.tanh(((i - 256) / 256) * force);
  w.curve = courbe;
  return w;
};

/* ---------- Les sons ---------- */

const sons: Record<Son, (s: Studio, t: number) => void> = {
  /** Un coup sourd : la masse, le sol qui répond, un rien de métal. */
  marteleur(s, t) {
    const { ctx } = s;
    const sortie = gain(ctx, 0.62);
    sortie.connect(s.volume);
    const versEcho = gain(ctx, 0.22);
    sortie.connect(versEcho).connect(s.echo);

    const corps = osc(ctx, 'sine', 100, t, 0.8);
    tracer(corps.frequency, t, [[0, 118], [0.07, 58], [0.5, 36]]);
    const gCorps = gain(ctx);
    tracer(gCorps.gain, t, [[0, 0.001], [0.006, 1], [0.12, 0.5], [0.75, 0.0001]]);
    corps.connect(gCorps).connect(saturation(ctx, 2.2)).connect(sortie);

    const impact = souffle(s, t, 0.35);
    const fImpact = filtre(ctx, 'lowpass', 900);
    tracer(fImpact.frequency, t, [[0, 1500], [0.2, 160]]);
    const gImpact = gain(ctx);
    tracer(gImpact.gain, t, [[0, 0.001], [0.003, 0.7], [0.3, 0.0001]]);
    impact.connect(fImpact).connect(gImpact).connect(sortie);

    // Ressort : deux partiels inharmoniques, très en retrait
    for (const [f, v] of [[412, 0.05], [1093, 0.022]]) {
      const o = osc(ctx, 'triangle', f, t, 0.5);
      const g = gain(ctx);
      tracer(g.gain, t, [[0, 0.0001], [0.004, v], [0.45, 0.0001]]);
      o.connect(g).connect(sortie);
    }
  },

  /** Quelque chose d'immense se déplace sous la dune. */
  grondement(s, t) {
    const { ctx } = s;
    const D = 3.2;
    const sortie = gain(ctx);
    tracer(sortie.gain, t, [[0, 0.03], [1.5, 0.62], [2.4, 0.5], [D, 0.003]]);
    sortie.connect(s.volume);
    sortie.connect(gain(ctx, 0.25)).connect(s.echo);

    const roulement = souffle(s, t, D);
    const fR = filtre(ctx, 'lowpass', 90, 1.4);
    tracer(fR.frequency, t, [[0, 60], [1.7, 210], [D, 70]]);
    const tremblement = gain(ctx, 1.1);
    const lfo = osc(ctx, 'sine', 5, t, D);
    tracer(lfo.frequency, t, [[0, 4], [1.7, 11], [D, 6]]);
    lfo.connect(gain(ctx, 0.45)).connect(tremblement.gain);
    roulement.connect(fR).connect(tremblement).connect(sortie);

    const fG = filtre(ctx, 'lowpass', 150, 0.9);
    const gG = gain(ctx, 0.34);
    for (const f of [31, 32.6, 46.8]) {
      const o = osc(ctx, 'sawtooth', f, t, D);
      tracer(o.frequency, t, [[0, f * 0.82], [1.7, f * 1.12], [D, f * 0.8]]);
      o.connect(fG);
    }
    fG.connect(saturation(ctx, 1.8)).connect(gG).connect(sortie);
  },

  /** Le sable éclate, le corps passe, replonge à 1,5 s, puis tout retombe en pluie. Environ 4 s. */
  surgissement(s, t) {
    const { ctx } = s;
    const sortie = gain(ctx, 0.6);
    sortie.connect(s.volume);
    sortie.connect(gain(ctx, 0.35)).connect(s.echo);

    // Deux chocs, calés sur les deux gerbes de sable à l'écran
    for (const [d, v] of [[0.1, 1], [1.5, 0.7]]) {
      const chute = osc(ctx, 'sine', 80, t + d, 1.7);
      tracer(chute.frequency, t + d, [[0, 98], [0.25, 50], [1.6, 26]]);
      const gC = gain(ctx);
      tracer(gC.gain, t + d, [[0, 0.001], [0.03, 0.85 * v], [0.5, 0.36 * v], [1.6, 0.002]]);
      chute.connect(gC).connect(saturation(ctx, 2.4)).connect(sortie);

      const fE = filtre(ctx, 'bandpass', 300, 0.6);
      tracer(fE.frequency, t + d, [[0, 180], [0.22, 1500 * v], [1.7, 240]]);
      const gE = gain(ctx);
      tracer(gE.gain, t + d, [[0, 0.02], [0.12, 1.3 * v], [0.7, 0.5 * v], [1.7, 0.004]]);
      souffle(s, t + d, 1.75).connect(fE).connect(gE).connect(sortie);
    }

    // Le corps qui glisse contre le sable
    const fG = filtre(ctx, 'lowpass', 170, 1.2);
    const gG = gain(ctx);
    tracer(gG.gain, t, [[0, 0.03], [0.9, 0.6], [2.6, 0.55], [3.7, 0.004]]);
    souffle(s, t, 3.8).connect(fG).connect(gG).connect(sortie);

    // Retombée : crépitement de grains, haché par une modulation irrégulière
    const pluie = souffle(s, t, 4.1);
    const fP = filtre(ctx, 'highpass', 3200);
    const gP = gain(ctx);
    gP.gain.setValueAtTime(0, t);
    for (let i = 0; i < 90; i++) {
      const u = i / 90;
      const vif = Math.sin(Math.PI * Math.min(1, u * 1.1)) * 0.9;
      gP.gain.linearRampToValueAtTime(vif * (0.25 + Math.random() * 0.75), t + 0.25 + u * 3.7);
    }
    gP.gain.linearRampToValueAtTime(0, t + 4);
    pluie.connect(fP).connect(gP).connect(sortie);
  },

  /** Une goutte dans une salle de pierre, puis une nappe qui monte des profondeurs. */
  eau(s, t) {
    const { ctx } = s;
    const goutte = (d: number, f: number, v: number) => {
      const o = osc(ctx, 'sine', f, t + d, 0.4);
      tracer(o.frequency, t + d, [[0, f], [0.02, f * 0.82], [0.11, f * 2.1]]);
      const g = gain(ctx);
      tracer(g.gain, t + d, [[0, 0.0001], [0.006, v], [0.05, v * 0.5], [0.34, 0.0001]]);
      o.connect(g);
      g.connect(s.volume);
      g.connect(gain(ctx, 0.9)).connect(s.echo);
    };
    // La goutte touche 0,62 s après le clic, comme à l'écran
    goutte(0.62, 430, 0.5);
    goutte(0.86, 690, 0.14);
    goutte(1.13, 560, 0.08);

    const D = 8;
    const debut = t + 0.7;
    const fN = filtre(ctx, 'lowpass', 300, 1.1);
    tracer(fN.frequency, debut, [[0, 160], [3.2, 1150], [D, 220]]);
    const gN = gain(ctx);
    tracer(gN.gain, debut, [[0, 0.004], [2.8, 0.075], [5, 0.055], [D, 0.001]]);
    fN.connect(gN);
    gN.connect(s.volume);
    gN.connect(gain(ctx, 0.8)).connect(s.echo);
    // Accord ouvert, sans tierce : ni gai ni triste, suspendu
    [65.4, 98, 130.8, 147, 220.5].forEach((f, i) => {
      for (const ecart of [-4, 5]) {
        const o = osc(ctx, i < 2 ? 'triangle' : 'sine', f, debut, D);
        o.detune.value = ecart;
        const g = gain(ctx, [0.9, 0.6, 0.5, 0.3, 0.26][i]);
        const battement = osc(ctx, 'sine', 0.13 + i * 0.07, debut, D);
        battement.connect(gain(ctx, 0.14)).connect(g.gain);
        o.connect(g).connect(fN);
      }
    });
  },

  /** Un souffle qui devient presque une voyelle. Aucune mélodie, aucun mot. */
  voix(s, t) {
    const { ctx } = s;
    const D = 3.6;
    const sortie = gain(ctx);
    tracer(sortie.gain, t, [[0, 0.03], [1.1, 1], [1.9, 0.75], [D, 0.004]]);
    sortie.connect(gain(ctx, 0.5)).connect(s.volume);
    sortie.connect(gain(ctx, 0.85)).connect(s.echo);

    const source = gain(ctx, 1);
    const air = souffle(s, t, D);
    air.connect(filtre(ctx, 'highpass', 220)).connect(gain(ctx, 1.5)).connect(source);
    for (const f of [87, 87.9]) {
      const corde = osc(ctx, 'sawtooth', f, t, D);
      tracer(corde.frequency, t, [[0, f * 0.96], [1.2, f], [D, f * 0.9]]);
      corde.connect(gain(ctx, 0.16)).connect(source);
    }
    // Résonances de la bouche, de « a » vers « ou »
    const formants: [number, number, number, number][] = [
      [690, 330, 7, 1],
      [1180, 760, 9, 0.6],
      [2550, 2250, 11, 0.24],
    ];
    for (const [de, vers, q, v] of formants) {
      const f = filtre(ctx, 'bandpass', de, q);
      tracer(f.frequency, t, [[0, de * 0.85], [1, de], [D * 0.9, vers]]);
      source.connect(f).connect(gain(ctx, v * 1.6)).connect(sortie);
    }
  },

  /** Une rafale de sable traverse l'écran et s'en va. */
  tempete(s, t) {
    const { ctx } = s;
    const D = 1.4;
    const cote = ctx.createStereoPanner();
    cote.pan.setValueAtTime(-0.7, t);
    cote.pan.linearRampToValueAtTime(0.7, t + D);
    cote.connect(s.volume);
    cote.connect(gain(ctx, 0.2)).connect(s.echo);
    // Trois couches : corps, sifflement, grain
    for (const [type, de, haut, q, v] of [
      ['lowpass', 180, 620, 0.8, 0.9],
      ['bandpass', 420, 1500, 2.4, 0.8],
      ['highpass', 5200, 3000, 0.5, 0.3],
    ] as [BiquadFilterType, number, number, number, number][]) {
      const f = filtre(ctx, type, de, q);
      tracer(f.frequency, t, [[0, de], [0.55, haut], [D, de]]);
      const g = gain(ctx);
      tracer(g.gain, t, [[0, v * 0.05], [0.5, v * 1.3], [0.85, v * 0.9], [D, v * 0.006]]);
      souffle(s, t, D).connect(f).connect(g).connect(cote);
    }
  },

  /** Quelques grains qui roulent : à peine un son. */
  survol(s, t) {
    const { ctx } = s;
    const f = filtre(ctx, 'bandpass', 2600 + Math.random() * 1600, 1.6);
    const g = gain(ctx);
    tracer(g.gain, t, [[0, 0.0001], [0.006, 0.5], [0.02, 0.15], [0.032, 0.34], [0.075, 0.0001]]);
    souffle(s, t, 0.09).connect(f).connect(g).connect(s.volume);
  },

  /** Métal contre pierre, sec et mat. */
  clic(s, t) {
    const { ctx } = s;
    const sortie = gain(ctx, 0.8);
    sortie.connect(s.volume);
    sortie.connect(gain(ctx, 0.05)).connect(s.echo);
    const ton = 0.96 + Math.random() * 0.08;
    for (const [f, v, d] of [[196, 0.5, 0.09], [873, 0.16, 0.07], [2210, 0.06, 0.05]]) {
      const o = osc(ctx, f < 300 ? 'sine' : 'triangle', f * ton, t, d + 0.02);
      if (f < 300) tracer(o.frequency, t, [[0, f * 1.6 * ton], [0.03, f * ton]]);
      const g = gain(ctx);
      tracer(g.gain, t, [[0, 0.0001], [0.002, v], [d, 0.0001]]);
      o.connect(g).connect(sortie);
    }
    const g = gain(ctx);
    tracer(g.gain, t, [[0, 0.0001], [0.001, 0.5], [0.028, 0.0001]]);
    souffle(s, t, 0.05).connect(filtre(ctx, 'bandpass', 1700, 0.8)).connect(g).connect(sortie);
  },

  /** Des ailes battent au loin et passent d'un horizon à l'autre. */
  ornithoptere(s, t) {
    const { ctx } = s;
    const D = 2.2;
    const cote = ctx.createStereoPanner();
    cote.pan.setValueAtTime(0.6, t);
    cote.pan.linearRampToValueAtTime(-0.6, t + D);
    const loin = filtre(ctx, 'lowpass', 500);
    tracer(loin.frequency, t, [[0, 380], [D * 0.45, 1300], [D, 300]]);
    const env = gain(ctx);
    tracer(env.gain, t, [[0, 0.03], [D * 0.45, 0.75], [D, 0.004]]);
    loin.connect(env).connect(cote);
    cote.connect(s.volume);
    cote.connect(gain(ctx, 0.35)).connect(s.echo);
    // Le battement hache l'air ; il ralentit en s'éloignant
    const ailes = gain(ctx, 0.5);
    const lfo = osc(ctx, 'triangle', 19, t, D);
    tracer(lfo.frequency, t, [[0, 21], [D * 0.5, 19], [D, 15.5]]);
    lfo.connect(gain(ctx, 0.5)).connect(ailes.gain);
    ailes.connect(loin);
    souffle(s, t, D).connect(filtre(ctx, 'bandpass', 420, 0.8)).connect(gain(ctx, 1.5)).connect(ailes);
    const coque = osc(ctx, 'sawtooth', 76, t, D);
    tracer(coque.frequency, t, [[0, 82], [D * 0.5, 76], [D, 64]]);
    coque.connect(gain(ctx, 0.16)).connect(ailes);
  },
};

/* ---------- Vent du désert ---------- */

interface Vent { sortie: GainNode; sources: AudioScheduledSourceNode[] }
let vent: Vent | null = null;
let ventVoulu = false;
let attendGeste = false;

const lancerVent = () => {
  if (!ventVoulu || vent || !sonActif()) return;
  const s = ouvrirStudio();
  if (!s) {
    // Mode Dune retrouvé au chargement : le vent se lève au premier geste
    if (attendGeste || typeof window === 'undefined') return;
    attendGeste = true;
    const surGeste = () => {
      window.removeEventListener('pointerup', surGeste, true);
      window.removeEventListener('keydown', surGeste, true);
      attendGeste = false;
      lancerVent();
    };
    window.addEventListener('pointerup', surGeste, true);
    window.addEventListener('keydown', surGeste, true);
    return;
  }
  try {
    const { ctx } = s;
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume().catch(() => {});
    const t = ctx.currentTime + 0.02;
    const sortie = gain(ctx, 0);
    sortie.gain.setValueAtTime(0, t);
    sortie.gain.setTargetAtTime(0.2, t, 1.6);
    sortie.connect(s.volume);
    const sources: AudioScheduledSourceNode[] = [];
    const boucle = () => {
      const b = ctx.createBufferSource();
      b.buffer = s.bruit;
      b.loop = true;
      b.playbackRate.value = 0.8 + Math.random() * 0.3;
      b.start(t, Math.random() * 6);
      sources.push(b);
      return b;
    };
    // Des oscillations lentes et sans rapport entre elles : les rafales ne se répètent pas à l'oreille
    const onduler = (p: AudioParam, freqs: number[], ampleur: number) => {
      for (const f of freqs) {
        const o = ctx.createOscillator();
        o.frequency.value = f * (0.9 + Math.random() * 0.2);
        o.connect(gain(ctx, ampleur / freqs.length)).connect(p);
        o.start(t);
        sources.push(o);
      }
    };
    const fCorps = filtre(ctx, 'lowpass', 260, 0.6);
    const gCorps = gain(ctx, 0.75);
    onduler(fCorps.frequency, [0.071, 0.113], 130);
    onduler(gCorps.gain, [0.053, 0.137, 0.29], 0.5);
    boucle().connect(fCorps).connect(gCorps).connect(sortie);
    const fSifflet = filtre(ctx, 'bandpass', 620, 5);
    const gSifflet = gain(ctx, 0.3);
    onduler(fSifflet.frequency, [0.047, 0.19], 260);
    onduler(gSifflet.gain, [0.083, 0.217], 0.3);
    boucle().connect(fSifflet).connect(gSifflet).connect(sortie);
    vent = { sortie, sources };
  } catch {
    vent = null;
  }
};

export const demarrerVent = (): void => {
  ventVoulu = true;
  lancerVent();
};

export const arreterVent = (): void => {
  ventVoulu = false;
  if (!vent || !studio) return;
  const { sortie, sources } = vent;
  vent = null;
  const t = studio.ctx.currentTime;
  sortie.gain.cancelScheduledValues(t);
  sortie.gain.setTargetAtTime(0, t, 0.4);
  for (const n of sources) {
    try {
      n.stop(t + 2.5);
    } catch {
      /* déjà arrêté */
    }
  }
  sources[0].onended = () => sortie.disconnect();
};

/* ---------- API ---------- */

const abonnes = new Set<() => void>();

/** Prévient quand le son est coupé ou rétabli ; renvoie la fonction de désabonnement. */
export const abonnerSon = (cb: () => void): (() => void) => {
  abonnes.add(cb);
  return () => {
    abonnes.delete(cb);
  };
};

export const definirSon = (valeur: boolean): void => {
  actif = valeur;
  ecrirePreference(valeur);
  window.clearTimeout(minuterieVeille);
  if (valeur) {
    const s = ouvrirStudio();
    if (s) {
      void s.ctx.resume().catch(() => {});
      s.volume.gain.cancelScheduledValues(s.ctx.currentTime);
      s.volume.gain.setTargetAtTime(VOLUME, s.ctx.currentTime, 0.03);
    }
    lancerVent();
  } else if (studio) {
    // Le vent passe par le même volume : il se tait, puis reprend avec le contexte
    const s = studio;
    s.volume.gain.cancelScheduledValues(s.ctx.currentTime);
    s.volume.gain.setTargetAtTime(0, s.ctx.currentTime, 0.05);
    minuterieVeille = window.setTimeout(() => void s.ctx.suspend().catch(() => {}), 400);
  }
  for (const cb of [...abonnes]) cb();
};

/** Écart minimal entre deux déclenchements, en millisecondes. */
const REPOS: Partial<Record<Son, number>> = { survol: 140, clic: 45, marteleur: 60 };
const dernier: Partial<Record<Son, number>> = {};

export const jouer = (son: Son): void => {
  if (!sonActif() || document.hidden) return;
  // Sons d'interface : réservés au mode Dune (la transition, elle, commence avant la bascule)
  if ((son === 'survol' || son === 'clic') && !document.body.classList.contains('dune-theme')) return;
  const maintenant = performance.now();
  if (maintenant - (dernier[son] ?? -1e9) < (REPOS[son] ?? 0)) return;
  dernier[son] = maintenant;
  const s = ouvrirStudio();
  if (!s) return;
  try {
    if (s.ctx.state === 'suspended') void s.ctx.resume().catch(() => {});
    sons[son](s, s.ctx.currentTime + 0.01);
  } catch {
    /* un son manqué ne doit jamais gêner la visite */
  }
};
