/**
 * Petit moteur WebGL 1 commun aux deux apparitions du ver : un triangle plein écran (le fragment shader
 * dessine tout) puis une passe de grains de sable. Fond transparent, alpha prémultiplié.
 * Le canvas est créé ici, et non par React : le double montage de StrictMode ne doit pas réutiliser
 * un contexte qui vient d'être libéré.
 */

const SOMMETS = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG_GRAINS = `precision mediump float;
varying vec4 vCouleur;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.12, length(q)) * vCouleur.a;
  gl_FragColor = vec4(vCouleur.rgb * a, a);
}`;

export interface Moteur {
  /** Vrai quand les shaders sont compilés (sans bloquer la page si le navigateur sait compiler en parallèle). */
  pret: () => boolean;
  dessiner: (temps: number, jour: boolean) => void;
  /** Baisse la définition si la machine peine ; à appeler à chaque image avec la durée réelle de l'image. */
  surveiller: (dureeImage: number) => void;
  perdu: () => boolean;
  detruire: () => void;
}

interface Options {
  fragment: string;
  sommetsGrains: string;
  nbGrains: number;
  /** Nombre maximal de pixels calculés par image. */
  pixelsMax: number;
}

export function creerMoteur(conteneur: HTMLElement, options: Options): Moteur | null {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';

  const contexte = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!contexte) return null;
  const gl: WebGLRenderingContext = contexte;
  const parallele = gl.getExtension('KHR_parallel_shader_compile');

  const lier = (sommets: string, fragment: string): WebGLProgram => {
    const programme = gl.createProgram() as WebGLProgram;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, sommets],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type) as WebGLShader;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(programme, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(programme);
    return programme;
  };

  const scene = lier(SOMMETS, options.fragment);
  const grains = lier(options.sommetsGrains, FRAG_GRAINS);

  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const semences = new Float32Array(options.nbGrains * 4);
  for (let i = 0; i < semences.length; i++) semences[i] = Math.random();
  const tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.bufferData(gl.ARRAY_BUFFER, semences, gl.STATIC_DRAW);

  // Table de hasard 256 x 256, dessinée ici : le shader n'a presque plus de calcul de bruit à compiler
  const N = 256;
  const hasard = new Uint8Array(N * N);
  let graine = 20261;
  for (let i = 0; i < hasard.length; i++) {
    graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
    hasard[i] = graine >>> 24;
  }
  const mailles = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      const x1 = (x + 1) % N;
      const y1 = ((y + 1) % N) * N;
      mailles[o] = hasard[y * N + x];
      mailles[o + 1] = hasard[y * N + x1];
      mailles[o + 2] = hasard[y1 + x];
      mailles[o + 3] = hasard[y1 + x1];
    }
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, mailles);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  let perdu = false;
  let compile = false;
  let echelle = 1;
  const surPerte = (e: Event) => {
    e.preventDefault();
    perdu = true;
  };
  canvas.addEventListener('webglcontextlost', surPerte);
  conteneur.appendChild(canvas);

  const ajuster = () => {
    const largeur = Math.max(1, conteneur.clientWidth);
    const hauteur = Math.max(1, conteneur.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const plafond = Math.sqrt(options.pixelsMax / (largeur * hauteur * dpr * dpr));
    const k = dpr * Math.min(1, plafond) * echelle;
    const l = Math.max(2, Math.round(largeur * k));
    const h = Math.max(2, Math.round(hauteur * k));
    if (canvas.width !== l || canvas.height !== h) {
      canvas.width = l;
      canvas.height = h;
    }
  };

  const brancher = (programme: WebGLProgram, temps: number, jour: boolean) => {
    gl.useProgram(programme);
    gl.uniform2f(gl.getUniformLocation(programme, 'uR'), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(programme, 'uT'), temps);
    gl.uniform1f(gl.getUniformLocation(programme, 'uJour'), jour ? 1 : 0);
  };

  let lentes = 0;
  return {
    pret() {
      if (compile) return true;
      if (perdu || gl.isContextLost()) {
        perdu = true;
        return false;
      }
      if (parallele) {
        const fini = parallele.COMPLETION_STATUS_KHR;
        if (!gl.getProgramParameter(scene, fini) || !gl.getProgramParameter(grains, fini)) return false;
      }
      for (const programme of [scene, grains]) {
        if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) {
          if (import.meta.env.DEV) {
            const journaux = (gl.getAttachedShaders(programme) ?? []).map((s) => gl.getShaderInfoLog(s));
            console.error('Shader du ver refusé', gl.getProgramInfoLog(programme), ...journaux);
          }
          perdu = true;
          return false;
        }
      }
      compile = true;
      return true;
    },
    dessiner(temps, jour) {
      if (!compile || perdu) return;
      ajuster();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      brancher(scene, temps, jour);
      gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
      const aPos = gl.getAttribLocation(scene, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(aPos);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      brancher(grains, temps, jour);
      gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
      const aS = gl.getAttribLocation(grains, 'aS');
      gl.enableVertexAttribArray(aS);
      gl.vertexAttribPointer(aS, 4, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.POINTS, 0, options.nbGrains);
      gl.disableVertexAttribArray(aS);
    },
    surveiller(dureeImage) {
      // Une image très lente compte double : une machine chargée doit être soulagée tout de suite
      lentes = dureeImage > 26 ? lentes + (dureeImage > 45 ? 2 : 1) : Math.max(0, lentes - 0.5);
      if (lentes >= 4 && echelle > 0.35) {
        echelle *= dureeImage > 45 ? 0.6 : 0.75;
        lentes = 0;
      }
    },
    perdu: () => perdu,
    detruire() {
      canvas.removeEventListener('webglcontextlost', surPerte);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}
