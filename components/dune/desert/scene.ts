/** Rendu WebGL2 du désert : relief déjà calculé (images de relief/), puis image par image légère. */
import { SOMMETS, IMAGE, VER } from './nuanceurs';
import { chargerRelief, type Formes } from './relief';
import { RELIEF, type Cadre, type Crete, type EtatVer, type Vue, cadrer, coder, decoder, projeter, sousLeTexte } from './camera';

const PIXELS_MAX = 1_500_000;

type Uniformes = Record<string, WebGLUniformLocation | null>;
interface Programme {
  p: WebGLProgram;
  u: Uniformes;
}
export interface Scene {
  /** Taille en px CSS */
  dimensionner(l: number, h: number): void;
  /** Avance la préparation d'un cran. Renvoie vrai quand une nouvelle image vient d'être prête. */
  preparer(): boolean;
  prete(): boolean;
  /** Le navigateur a repris la carte graphique */
  perdue(): boolean;
  enPreparation(): boolean;
  cadre(): Cadre | null;
  crete(): Crete | null;
  dessiner(o: { temps: number; nuit: number; vue: Vue; ver: EtatVer | null }): void;
  /** 0 = pleine définition ; chaque cran allège */
  regler(niveau: number): void;
  detruire(): void;
}

export function creerScene(toile: HTMLCanvasElement): Scene | null {
  const contexte = toile.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'default',
  });
  if (!contexte) return null;
  const gl: WebGL2RenderingContext = contexte;
  const parallele = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;

  const compiler = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const lier = (fragment: string) => {
    const p = gl.createProgram()!;
    const v = compiler(gl.VERTEX_SHADER, SOMMETS);
    const f = compiler(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    return { p, v, f };
  };
  const bruts = [IMAGE, VER].map(lier);
  let programmes: Programme[] | null = null;
  let echec = false;

  const finaliser = () => {
    if (parallele && !gl.isContextLost()) {
      for (const b of bruts) if (!gl.getProgramParameter(b.p, parallele.COMPLETION_STATUS_KHR)) return;
    }
    const prets: Programme[] = [];
    for (const { p, v, f } of bruts) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        if (!gl.isContextLost()) console.warn('Désert : nuanceur refusé', gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p));
        echec = true;
        return;
      }
      gl.deleteShader(v);
      gl.deleteShader(f);
      const u: Uniformes = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) {
        const nom = gl.getActiveUniform(p, i)!.name;
        u[nom] = gl.getUniformLocation(p, nom);
      }
      prets.push({ p, u });
    }
    programmes = prets;
  };

  const sommets = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sommets);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DITHER);

  const texture = (l: number, h: number, format: number, interne: number, donnees: Uint8Array | null, bord: number) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, interne, l, h, 0, format, gl.UNSIGNED_BYTE, donnees);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, bord);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, bord);
    return t;
  };
  const bruit = texture(256, 256, gl.RED, gl.R8, bruitRaccord(256), gl.REPEAT);

  let images: { jour: ImageBitmap; nuit: ImageBitmap; formes: ImageBitmap; points: Formes } | null = null;
  chargerRelief().then(
    (i) => (images = i),
    () => (echec = true),
  );
  /** Jour, nuit, formes : envoyées à la carte graphique une par image affichée, pour ne rien bloquer */
  const reliefs: WebGLTexture[] = [];
  let taille: Cadre | null = null;
  let laCrete: Crete | null = null;
  let niveau = 0;

  const envoyer = (source: ImageBitmap) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  const cadrage = (u: Uniformes, c: Cadre, e: number) => {
    gl.uniform2f(u.uTaille, c.l * e, c.h * e);
    gl.uniform1f(u.uHorizon, (c.h - c.horizon) * e);
    gl.uniform1f(u.uFocale, c.focale * e);
    gl.uniform2f(u.uOrigine, (c.l / 2 + RELIEF.x0 * c.focale) * e, (c.h - c.horizon + RELIEF.y0 * c.focale) * e);
    gl.uniform2f(u.uEtendue, (RELIEF.x1 - RELIEF.x0) * c.focale * e, (RELIEF.y1 - RELIEF.y0) * c.focale * e);
  };

  /** Cherche, dans la profondeur cuite, une belle ligne de crête où faire marcher des silhouettes */
  const chercherCrete = (cadre: Cadre, { l: L, h: H, profondeur }: Formes): Crete | null => {
    const e = L / ((RELIEF.x1 - RELIEF.x0) * cadre.focale); // pixels de l'image par px CSS
    const x0 = cadre.l / 2 + RELIEF.x0 * cadre.focale;
    const y0 = cadre.h - cadre.horizon + RELIEF.y0 * cadre.focale;
    const bas = Math.max(0, Math.round((cadre.h * 0.03 - y0) * e));
    const haut = Math.min(H, Math.round((cadre.h - cadre.horizon + cadre.h * 0.14 - y0) * e));
    const n = haut - bas;
    // L'image est rangée de haut en bas
    const lire = (X: number, j: number) => profondeur[(H - 1 - bas - j) * L + X];
    const pas = Math.max(2, Math.round(3 * e));
    const [zMin, zMax] = [115, 420];
    let ouvertes: { x: number; y: number; z: number }[][] = [];
    const finies: { x: number; y: number; z: number }[][] = [];
    for (let X = Math.max(0, Math.round(-x0 * e)); X < Math.min(L, (cadre.l - x0) * e); X += pas) {
      const sauts: { x: number; y: number; z: number }[] = [];
      let avant = 255;
      for (let j = n - 1; j >= 2; j--) {
        const a = lire(X, j);
        const a2 = lire(X, j - 2);
        if (avant - a2 > 13) {
          const z = decoder(a2 / 255);
          const x = X / e + x0;
          const y = cadre.h - ((bas + j) / e + y0);
          if (z > zMin && z < zMax && !sousLeTexte(cadre, x, y)) sauts.push({ x, y, z });
          avant = a2;
          j -= 2;
        } else avant = a;
      }
      const suite: typeof ouvertes = [];
      for (const piste of ouvertes) {
        const d = piste[piste.length - 1];
        const k = sauts.findIndex((s) => Math.abs(s.y - d.y) < 5 && Math.abs(coder(s.z) - coder(d.z)) < 0.035);
        if (k >= 0) {
          piste.push(sauts[k]);
          sauts.splice(k, 1);
          suite.push(piste);
        } else finies.push(piste);
      }
      for (const s of sauts) suite.push([s]);
      ouvertes = suite;
    }
    finies.push(...ouvertes);
    let mieux: Crete['points'] | null = null;
    let score = 0;
    for (const p of finies) {
      const long = p[p.length - 1].x - p[0].x;
      if (long < Math.max(48, cadre.l * 0.07)) continue;
      const mil = p[p.length >> 1];
      // Hors de la colonne de texte, sur une dune assez proche pour que la taille se lise
      const ecart = Math.abs(mil.x - cadre.texte.x) / cadre.l;
      const s = Math.min(long / cadre.l, 0.3) * (0.4 + ecart * 2) * (1 - Math.abs(mil.z - 230) / 500);
      if (s > score) {
        score = s;
        mieux = p;
      }
    }
    if (!mieux) return null;
    const lisse = mieux.map((p, i) => {
      let y = 0;
      let z = 0;
      let m = 0;
      for (let k = Math.max(0, i - 2); k <= Math.min(mieux!.length - 1, i + 2); k++) {
        y += mieux![k].y;
        z += mieux![k].z;
        m++;
      }
      return { x: p.x, y: y / m, z: z / m };
    });
    return { points: lisse };
  };

  const scene: Scene = {
    dimensionner(l, h) {
      if (l < 2 || h < 2) return;
      taille = cadrer(l, h);
      laCrete = images ? chercherCrete(taille, images.points) : null;
    },
    enPreparation: () => reliefs.length < 3,
    perdue: () => gl.isContextLost(),
    prete: () => reliefs.length === 3,
    cadre: () => (reliefs.length === 3 ? taille : null),
    crete: () => laCrete,

    preparer() {
      if (gl.isContextLost()) return false;
      if (echec) throw new Error('relief indisponible');
      if (!programmes) {
        finaliser();
        if (echec) throw new Error('nuanceurs indisponibles');
        if (!programmes) return false;
      }
      if (!images || reliefs.length === 3) return false;
      reliefs.push(envoyer([images.jour, images.nuit, images.formes][reliefs.length]));
      if (reliefs.length < 3) return false;
      if (taille) laCrete = chercherCrete(taille, images.points);
      return true;
    },

    regler(n) {
      niveau = n;
    },

    dessiner({ temps, nuit, vue, ver }) {
      if (!taille || reliefs.length < 3 || !programmes || gl.isContextLost()) return;
      const cadre = taille;
      const echelle = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(PIXELS_MAX / (cadre.l * cadre.h)));
      const e = echelle * [1, 0.75, 0.55][Math.min(niveau, 2)];
      const L = Math.round(cadre.l * e);
      const H = Math.round(cadre.h * e);
      if (toile.width !== L || toile.height !== H) {
        toile.width = L;
        toile.height = H;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, L, H);
      [...reliefs, bruit].forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      const commun = (u: Uniformes) => {
        cadrage(u, cadre, e);
        gl.uniform1i(u.uJour, 0);
        gl.uniform1i(u.uNuit, 1);
        gl.uniform1i(u.uFormes, 2);
        gl.uniform1i(u.uBruit, 3);
        gl.uniform2f(u.uDecal, vue.dx * e, -vue.dy * e);
        gl.uniform1f(u.uDefil, vue.defil * e);
        gl.uniform1f(u.uTemps, temps);
        gl.uniform1f(u.uMode, nuit);
      };
      {
        const { p, u } = programmes[0];
        gl.useProgram(p);
        gl.disable(gl.BLEND);
        commun(u);
        // Les astres suivent les lointains : ils descendent un peu au défilement
        const dy = vue.defil * 0.6;
        gl.uniform4f(u.uAstre, cadre.soleil.x * e, (cadre.h - cadre.soleil.y - dy) * e, cadre.soleil.r * e, cadre.lune2.r * e);
        gl.uniform2f(u.uAstre2, cadre.lune2.x * e, (cadre.h - cadre.lune2.y - dy) * e);
        const t = cadre.texte;
        gl.uniform4f(u.uTexte, t.x * e, (cadre.h - t.y) * e, t.rx * e, t.ry * e);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (ver && ver.sillage > 0.004) {
        const { p, u } = programmes[1];
        gl.useProgram(p);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        commun(u);
        gl.uniform1i(u.uTours, 4);
        gl.uniform3f(u.uVer, ver.x, ver.z, ver.cap);
        gl.uniform4f(u.uEtat, ver.dos, ver.sillage, ver.parcours, ver.taille);
        const sens = Math.cos(ver.cap);
        const a = projeter(cadre, ver.x - (sens > 0 ? 130 : 560) * ver.taille, 78 * ver.taille, ver.z);
        const b = projeter(cadre, ver.x + (sens > 0 ? 560 : 130) * ver.taille, -26 * ver.taille, ver.z);
        const x0 = Math.max(0, Math.floor((a.x - 30) * e));
        const y0 = Math.max(0, Math.floor((cadre.h - b.y - 60) * e));
        const larg = Math.min(L, Math.ceil((b.x + 30) * e)) - x0;
        const haut = Math.min(H, Math.ceil((cadre.h - a.y + 30) * e)) - y0;
        if (larg > 0 && haut > 0) {
          gl.enable(gl.SCISSOR_TEST);
          gl.scissor(x0, y0, larg, haut);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.disable(gl.SCISSOR_TEST);
        }
        gl.disable(gl.BLEND);
      }
    },

    detruire() {
      reliefs.forEach((t) => gl.deleteTexture(t));
      gl.deleteTexture(bruit);
      gl.deleteBuffer(sommets);
      bruts.forEach((b) => gl.deleteProgram(b.p));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  return scene;
}

/** Bruit fractal raccordable (4 octaves), étalé sur 0..255 */
function bruitRaccord(n: number): Uint8Array<ArrayBuffer> {
  let g = 90817;
  const alea = () => {
    g = (Math.imul(g, 1664525) + 1013904223) >>> 0;
    return g / 4294967296;
  };
  const somme = new Float32Array(n * n);
  let amp = 1;
  for (let cases = 8; cases <= 64; cases *= 2) {
    const grille = Float32Array.from({ length: cases * cases }, alea);
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * cases;
      const j = Math.floor(fy);
      const v = (fy - j) ** 2 * (3 - 2 * (fy - j));
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cases;
        const i = Math.floor(fx);
        const u = (fx - i) ** 2 * (3 - 2 * (fx - i));
        const i1 = (i + 1) % cases;
        const j1 = ((j + 1) % cases) * cases;
        const haut = grille[j * cases + i] * (1 - u) + grille[j * cases + i1] * u;
        const bas = grille[j1 + i] * (1 - u) + grille[j1 + i1] * u;
        somme[y * n + x] += amp * (haut * (1 - v) + bas * v);
      }
    }
    amp *= 0.52;
  }
  let min = Infinity;
  let max = -Infinity;
  for (const s of somme) {
    if (s < min) min = s;
    if (s > max) max = s;
  }
  return Uint8Array.from(somme, (s) => ((s - min) / (max - min)) * 255);
}
