/**
 * La vision de l'Eau de Vie : encre (WebGL, avec repli en dégradé CSS), futurs dorés et tourbillon de grains (tourbillon.ts).
 * Tout est calculé ; aucune image.
 */

import { creerTourbillon } from './tourbillon';

export interface Vision {
  /** Accélère jusqu'à la fin de la montée. */
  passer(): void;
  detruire(): void;
}

interface Options {
  encre: HTMLCanvasElement;
  toile: HTMLCanvasElement;
  jour: boolean;
  /** Image finale, sans animation. */
  fixe: boolean;
  /** Franchissement d'une étape : 1 abysse opaque, 2 phrase, 3 titre, 4 actions. */
  surEtape: (n: number) => void;
}

const CHUTE = 0.62;
const ETAPES = [1.9, 2.8, 3.3, 3.95];
const FIN = 4.8;

const borne = (x: number) => Math.min(1, Math.max(0, x));
const lisse = (a: number, b: number, x: number) => {
  const k = borne((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Hasard stable : la même graine donne toujours le même dessin. */
const hasard = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/* ---------- Encre ---------- */

const SOMMETS = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAGMENTS = `
precision highp float;
uniform vec2 taille; uniform float t; uniform vec2 impact; uniform float jour;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;mat2 m=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){s+=a*n(p);p=m*p*2.03+17.;a*=.5;}return s;}
void main(){
  vec2 q=(gl_FragCoord.xy-impact*taille)/min(taille.x,taille.y);
  float e=max(0.,t-${CHUTE.toFixed(2)});
  float r=length(q);
  // Volutes : le domaine est tordu par son propre bruit
  float te=t*.09;
  vec2 w=vec2(fbm(q*1.7+vec2(te,3.)),fbm(q*1.7+vec2(8.,-te)))-.5;
  vec2 w2=vec2(fbm(q*3.1+w*2.4+te),fbm(q*3.1+w*2.4+5.2-te))-.5;
  float volute=fbm(q*2.2+w2*2.6+w*1.5);
  // Front : jaillit, hésite, puis envahit
  float front=.36*(1.-exp(-e*5.))+.24*e+1.05*e*e*e*.32;
  float doigts=(fbm(q*4.6/(1.+front*1.3)+w*3.2)-.5)*1.15+(volute-.5)*.55;
  float d=r-front-doigts*min(.62,front*.95);
  float encre=step(.0001,e)*smoothstep(.05,-.07,d);
  float lavis=step(.0001,e)*smoothstep(.34,-.05,d)*.38;
  float bord=smoothstep(-.34,-.02,d)*encre;
  // Encre vive, qui devient abysse
  float age=smoothstep(.55,2.3,e+(.5-r)*.35);
  vec3 vif=mix(vec3(.03,.16,.72),vec3(.17,.50,1.),smoothstep(.3,.72,volute));
  vif=mix(vif,vec3(.50,.79,1.),bord*bord*.55*smoothstep(.45,.75,volute));
  vec2 uv=gl_FragCoord.xy/taille;
  vec3 fond=mix(vec3(.006,.012,.045),vec3(.014,.058,.24),smoothstep(.28,.80,volute));
  fond+=vec3(.02,.10,.36)*pow(smoothstep(.44,.80,fbm(q*1.5+w2*1.8-te)),2.)*1.1;
  // Lumière qui descend de la surface
  float rayon=fbm(vec2(q.x*2.6+q.y*.55+w.x*.4,te*2.2));
  fond+=mix(vec3(.05,.15,.42),vec3(.10,.27,.52),jour)*pow(uv.y,2.4)*smoothstep(.34,.72,rayon)*.85;
  fond*=.40+.60*smoothstep(1.25,.12,length((uv-vec2(.5,.62))*vec2(1.25,1.35)));
  vec3 c=mix(vif,fond,age);
  float a=max(encre,lavis);
  a=mix(a,1.,smoothstep(1.05,1.75,e));
  c+=(h(gl_FragCoord.xy+t)-.5)*.018;
  gl_FragColor=vec4(max(c,0.)*a,a);
}`;

const preparerEncre = (toile: HTMLCanvasElement) => {
  const gl = toile.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const parallele = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
  const prog = gl.createProgram();
  if (!prog) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, FRAGMENTS]] as const) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(prog, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(prog);
  const tampon = gl.createBuffer();
  let etat: 'attente' | 'pret' | 'echec' = 'attente';
  let u: Record<'taille' | 't' | 'impact' | 'jour', WebGLUniformLocation | null>;

  /** Ne bloque jamais la page : tant que la carte graphique compile, l'état reste « attente » */
  const verifier = () => {
    if (etat !== 'attente') return etat;
    if (gl.isContextLost()) return (etat = 'echec');
    if (parallele && !gl.getProgramParameter(prog, parallele.COMPLETION_STATUS_KHR)) return etat;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return (etat = 'echec');
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    const lieu = (nom: string) => gl.getUniformLocation(prog, nom);
    u = { taille: lieu('taille'), t: lieu('t'), impact: lieu('impact'), jour: lieu('jour') };
    return (etat = 'pret');
  };
  return {
    verifier,
    dessiner(t: number, impactY: number, jour: boolean) {
      gl.viewport(0, 0, toile.width, toile.height);
      gl.uniform2f(u.taille, toile.width, toile.height);
      gl.uniform1f(u.t, t);
      gl.uniform2f(u.impact, 0.5, 1 - impactY);
      gl.uniform1f(u.jour, jour ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    liberer() {
      gl.deleteBuffer(tampon);
      gl.deleteProgram(prog);
    },
  };
};

/** Compile l'encre une première fois à l'abri des regards : le navigateur la garde, et le flacon s'ouvre sans à-coup */
export const chaufferEncre = () => {
  const toile = document.createElement('canvas');
  toile.width = toile.height = 2;
  const encre = preparerEncre(toile);
  if (!encre) return;
  const attendre = () => {
    const etat = encre.verifier();
    if (etat === 'attente') return void setTimeout(attendre, 60);
    if (etat === 'pret') encre.dessiner(2, 0.42, false);
    setTimeout(() => {
      encre.liberer();
      toile.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    }, 500);
  };
  attendre();
};

/* ---------- Futurs ---------- */

const NIVEAUX = 7;
const NB = 1 << NIVEAUX;
const PAS = 64;

interface Futur {
  signes: number[];
  decalages: number[];
  poids: number[];
  /** Position où ce futur s'éteint ; 1 s'il rejoint le chemin unique. */
  fin: number;
  phase: number;
}

const FUTURS: Futur[] = Array.from({ length: NB }, (_, i) => {
  const signes: number[] = [];
  const decalages: number[] = [];
  const poids: number[] = [];
  for (let k = 0; k < NIVEAUX; k++) {
    // Le nœud est partagé par tous les futurs issus de la même bifurcation
    const noeud = (i >> (NIVEAUX - k)) + (1 << k) * 7;
    signes.push((i >> (NIVEAUX - 1 - k)) & 1 ? 1 : -1);
    decalages.push((hasard(noeud) - 0.5) * 0.09);
    poids.push(0.7 + hasard(noeud + 91) * 0.6);
  }
  const perdu = hasard(i * 3.7 + 5) < 0.4;
  return { signes, decalages, poids, fin: perdu ? 0.46 + hasard(i + 40) * 0.36 : 1, phase: hasard(i + 9) * 6.28 };
});

/** Écart ajouté par chaque bifurcation, en part de la largeur utile (la première est à part). */
const LARGEURS = [0, 0.105, 0.068, 0.04, 0.024, 0.014, 0.009];

/** `grand` : écart de la première bifurcation, en pixels ; elle contourne le tourbillon. */
const abscisse = (f: Futur, s: number, amp: number, grand: number) => {
  let x = f.signes[0] * grand * (lisse(0.05, 0.33, s) - lisse(0.56, 0.99, s));
  // Le tronc est une tresse, pas un câble : les futurs y sont déjà côte à côte
  x += amp * 0.012 * Math.sin(f.phase + s * 9) * lisse(0.06, 0.3, s) * (1 - lisse(0.6, 0.95, s));
  for (let k = 1; k < NIVEAUX; k++) {
    const depart = 0.27 + k * 0.045 + f.decalages[k] * 0.9;
    const retour = 0.62 - k * 0.012 + f.decalages[k] * 0.6;
    x += amp * f.signes[k] * f.poids[k] * LARGEURS[k] * (lisse(depart, depart + 0.24, s) - lisse(retour, 0.97, s));
  }
  const vie = amp * lisse(0.2, 0.5, s) * (1 - lisse(0.7, 0.97, s));
  return x + vie * 0.007 * (Math.sin(s * 13 + f.phase) + Math.sin(s * 29 + f.phase * 2) * 0.5);
};

/* ---------- Moteur ---------- */

export const lancerVision = ({ encre, toile, jour, fixe, surEtape }: Options): Vision => {
  const ctx = toile.getContext('2d');
  let gl = preparerEncre(encre);
  let L = 0;
  let H = 0;
  /** Une unité du tourbillon, en pixels */
  let unite = 200;
  let centreY = 200;
  const tourbillon = creerTourbillon(hasard);
  let voileTexte: CanvasGradient | null = null;
  let or: CanvasGradient | null = null;
  let orPale: CanvasGradient | null = null;

  // Les fils dorés sont longs à tracer : leur calque n'est jamais repeint, chaque image y ajoute le bout qui vient de pousser
  const calqueFils = document.createElement('canvas');
  const ctxFils = calqueFils.getContext('2d');
  const trace = new Float32Array(NB);

  const poussieres = Array.from({ length: 70 }, (_, i) => ({ x: hasard(i + 11), y: hasard(i + 77), v: 0.006 + hasard(i + 5) * 0.016, r: 0.5 + hasard(i + 2) * 1.3, p: hasard(i) * 6.28 }));
  const eclats = Array.from({ length: 26 }, (_, i) => {
    const a = -Math.PI * (0.08 + 0.84 * hasard(i + 21));
    return { vx: Math.cos(a) * (90 + hasard(i) * 210), vy: Math.sin(a) * (190 + hasard(i + 50) * 260), r: 1 + hasard(i + 8) * 3 };
  });

  const IMPACT = 0.42;

  const dimensionner = () => {
    L = toile.clientWidth || window.innerWidth;
    H = toile.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, L < 700 ? 2 : 1.5);
    toile.width = Math.round(L * dpr);
    toile.height = Math.round(H * dpr);
    // L'encre est floue par nature : une petite résolution suffit
    const k = Math.min(0.6, 760 / Math.max(L, H));
    encre.width = Math.max(2, Math.round(L * k));
    encre.height = Math.max(2, Math.round(H * k));
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dprFils = Math.min(dpr, L < 700 ? 1.5 : 1.25);
    calqueFils.width = Math.round(L * dprFils);
    calqueFils.height = Math.round(H * dprFils);
    ctxFils?.setTransform(dprFils, 0, 0, dprFils, 0, 0);
    trace.fill(0);
    unite = Math.min(L * 0.5, H * 0.205, 300);
    centreY = H * 0.225;

    or = ctx.createLinearGradient(0, 0, 0, H);
    or.addColorStop(0, 'rgba(255,214,140,.05)');
    or.addColorStop(0.04, 'rgba(255,206,130,.09)');
    or.addColorStop(0.26, 'rgba(255,200,120,.12)');
    or.addColorStop(0.42, 'rgba(240,180,96,.6)');
    or.addColorStop(0.55, 'rgba(226,160,74,.62)');
    or.addColorStop(0.8, 'rgba(255,206,128,.6)');
    or.addColorStop(0.862, 'rgba(255,220,160,.3)');
    or.addColorStop(0.885, 'rgba(255,226,170,0)');
    orPale = ctx.createLinearGradient(0, 0, 0, H);
    orPale.addColorStop(0, 'rgba(255,180,90,0)');
    orPale.addColorStop(0.2, 'rgba(255,170,80,.05)');
    orPale.addColorStop(0.82, 'rgba(255,190,100,.05)');
    orPale.addColorStop(0.88, 'rgba(255,190,100,0)');
    voileTexte = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    voileTexte.addColorStop(0, 'rgba(2,6,26,.86)');
    voileTexte.addColorStop(0.55, 'rgba(2,6,26,.66)');
    voileTexte.addColorStop(1, 'rgba(2,6,26,0)');
  };

  const regard = { x: 0, y: 0, cx: 0, cy: 0 };
  const surPointeur = (e: PointerEvent) => {
    regard.cx = (e.clientX / L - 0.5) * 2;
    regard.cy = (e.clientY / H - 0.225) * 1.4;
  };

  const goutte = (t: number) => {
    if (!ctx || t > CHUTE + 1.2) return;
    const yi = H * IMPACT;
    if (t < CHUTE) {
      const k = (t / CHUTE) ** 2;
      const y = -30 + (yi + 30) * k;
      const r = 11;
      const long = r * (1.6 + k * 2.6);
      const trainee = ctx.createLinearGradient(0, y - 190 * k - 20, 0, y);
      trainee.addColorStop(0, 'rgba(60,140,255,0)');
      trainee.addColorStop(1, 'rgba(60,140,255,.5)');
      ctx.fillStyle = trainee;
      ctx.beginPath();
      ctx.moveTo(L / 2, y - 190 * k - 20);
      ctx.lineTo(L / 2 + r * 0.55, y);
      ctx.lineTo(L / 2 - r * 0.55, y);
      ctx.fill();
      const halo = ctx.createRadialGradient(L / 2, y, 0, L / 2, y, 70);
      halo.addColorStop(0, 'rgba(50,130,255,.5)');
      halo.addColorStop(1, 'rgba(50,130,255,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(L / 2 - 70, y - 70, 140, 140);
      const corps = ctx.createRadialGradient(L / 2 - 4, y - 3, 1, L / 2, y, r * 1.3);
      corps.addColorStop(0, '#d9efff');
      corps.addColorStop(0.3, '#4c9bff');
      corps.addColorStop(1, '#0b3bb8');
      ctx.fillStyle = corps;
      ctx.beginPath();
      ctx.moveTo(L / 2, y - long);
      ctx.bezierCurveTo(L / 2 + r * 0.3, y - r, L / 2 + r, y - r * 0.5, L / 2 + r, y);
      ctx.arc(L / 2, y, r, 0, Math.PI);
      ctx.bezierCurveTo(L / 2 - r, y - r * 0.5, L / 2 - r * 0.3, y - r, L / 2, y - long);
      ctx.fill();
      return;
    }
    const e = t - CHUTE;
    for (const o of eclats) {
      const vie = 1 - e / 0.95;
      if (vie <= 0) break;
      ctx.globalAlpha = Math.min(1, vie * 1.6);
      ctx.fillStyle = '#2f7dff';
      ctx.beginPath();
      ctx.arc(L / 2 + o.vx * e, yi + o.vy * e + 620 * e * e, o.r * (0.5 + vie * 0.7), 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const k = (e - i * 0.12) / 0.85;
      if (k <= 0 || k >= 1) continue;
      ctx.globalAlpha = (1 - k) ** 2 * 0.8;
      ctx.strokeStyle = '#bfe0ff';
      ctx.lineWidth = 2.4 * (1 - k) + 0.4;
      ctx.beginPath();
      ctx.ellipse(L / 2, yi, 300 * Math.sqrt(k), 95 * Math.sqrt(k), 0, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  const futurs = (t: number) => {
    if (!ctx || !ctxFils || !or || !orPale) return;
    const tete = lisse(1.45, 3.5, t) * 1.02;
    if (tete <= 0) return;
    // Demi-largeur utile : large sur ordinateur, contenue sur téléphone
    const amp = Math.min(L * 1.05, H * 1.6);
    const grand = Math.max(amp * 0.255, unite * 1.36);
    const pas = L < 700 ? 2 : 1;
    const y0 = -H * 0.03;
    const hauteur = H * 0.93;
    const point = (f: Futur, s: number): [number, number] => [L / 2 + abscisse(f, s, amp, grand), y0 + s * hauteur];
    const avances = FUTURS.map((_, i) => Math.min(1.02, tete * (0.8 + 0.42 * hasard(i + 63)))); // chacun à son pas

    ctxFils.globalCompositeOperation = 'lighter';
    ctxFils.lineJoin = 'round';
    for (let i = 0; i < NB; i += pas) {
      const f = FUTURS[i];
      const [de, a] = [trace[i], Math.min(avances[i], f.fin)];
      if (a <= de) continue;
      trace[i] = a;
      const chemin = new Path2D();
      chemin.moveTo(...point(f, de));
      for (let j = Math.floor(de * PAS) + 1; j / PAS < a; j++) chemin.lineTo(...point(f, j / PAS));
      chemin.lineTo(...point(f, a));
      const perdu = f.fin < 1;
      ctxFils.globalAlpha = (perdu ? 0.3 : 0.5) * (pas === 2 ? 1.35 : 1);
      ctxFils.strokeStyle = or;
      ctxFils.lineWidth = perdu ? 0.65 : 0.9;
      ctxFils.stroke(chemin);
      if (i % (2 * pas) === 0) {
        ctxFils.globalAlpha = 1;
        ctxFils.strokeStyle = orPale;
        ctxFils.lineWidth = 8;
        ctxFils.stroke(chemin);
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.drawImage(calqueFils, 0, 0, L, H);
    for (let i = 0; i < NB; i += pas) {
      const f = FUTURS[i];
      const avance = avances[i];
      const perdu = f.fin < 1;
      // Étincelle : tête en croissance, ou braise au bout d'un futur éteint
      const pousse = avance < f.fin;
      const force = pousse ? 0.95 : perdu ? 0.3 + 0.3 * Math.sin(t * 1.7 + f.phase) : 0;
      if (force > 0) {
        const [x, y] = point(f, Math.min(avance, f.fin));
        ctx.globalAlpha = force;
        ctx.fillStyle = '#ffe2ad';
        ctx.beginPath();
        ctx.arc(x, y, pousse ? 1.5 : 1.2, 0, 7);
        ctx.fill();
      }
      // Lueurs qui descendent vers le chemin commun
      if (!perdu && i % 6 === 0 && t > 3.2) {
        const s = (t * 0.11 + f.phase / 6.28) % 1;
        const a = lisse(3.2, 4.2, t) * Math.sin(s * Math.PI);
        ctx.strokeStyle = '#ffe2ad';
        ctx.lineWidth = 1.8;
        for (const [longueur, part] of [[0.05, 0.3], [0.028, 0.4], [0.01, 0.8]]) {
          ctx.globalAlpha = a * part;
          ctx.beginPath();
          for (let m = 0; m <= 8; m++) {
            const sm = Math.max(0, s - (longueur * m) / 8);
            ctx.lineTo(...point(f, sm));
          }
          ctx.stroke();
        }
      }
    }
    // Le seul chemin
    const k = lisse(3.35, 3.9, t);
    if (k > 0) {
      const yC = H * 0.835;
      const bout = yC + (H - yC + 4) * k;
      const pouls = 0.86 + 0.14 * Math.sin(t * 1.3);
      // Lueur en fuseau, sans bord visible
      ctx.save();
      ctx.translate(L / 2, H * 0.945);
      ctx.scale(70, H * 0.17);
      const lueur = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      lueur.addColorStop(0, 'rgba(255,190,100,.42)');
      lueur.addColorStop(0.3, 'rgba(255,170,80,.16)');
      lueur.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.globalAlpha = k * pouls;
      ctx.fillStyle = lueur;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      const trait = ctx.createLinearGradient(0, yC, 0, H);
      trait.addColorStop(0, 'rgba(255,226,170,0)');
      trait.addColorStop(0.3, 'rgba(255,238,204,1)');
      trait.addColorStop(1, 'rgba(255,214,140,1)');
      ctx.strokeStyle = trait;
      for (const [ep, a] of [[7, 0.16], [3, 0.4], [1.4, 1]]) {
        ctx.globalAlpha = a * pouls;
        ctx.lineWidth = ep;
        ctx.beginPath();
        ctx.moveTo(L / 2, yC);
        ctx.lineTo(L / 2, bout);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  let t = fixe ? 60 : 0;
  let hate = false;
  let etape = 0;
  let image = 0;
  let precedent = 0;
  let compte = 0;

  const dessiner = () => {
    const tEncre = Math.min(t, FIN) + Math.max(0, t - FIN) * 0.8;
    // Une fois l'abysse installé, l'encre bouge lentement : une image sur deux suffit
    if (gl?.verifier() === 'pret' && (t < FIN || compte++ % 2 === 0)) gl.dessiner(tEncre, IMPACT, jour);
    if (!ctx) return;
    ctx.clearRect(0, 0, L, H);
    const presence = lisse(1.95, 2.6, t);
    if (presence > 0) {
      // Un fond plus sombre, pour que l'or ressorte
      ctx.save();
      ctx.translate(L / 2, centreY);
      ctx.scale(unite * 1.9, unite * 1.6);
      const noir = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      noir.addColorStop(0, `rgba(1,4,18,${0.7 * presence})`);
      noir.addColorStop(0.6, `rgba(1,4,18,${0.5 * presence})`);
      noir.addColorStop(1, 'rgba(1,4,18,0)');
      ctx.fillStyle = noir;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    futurs(t);
    if (presence > 0) {
      tourbillon.dessiner(ctx, L / 2, centreY, unite, regard, t, lisse(1.95, 3.9, t));
    }
    const voile = lisse(2.7, 3.4, t);
    if (voile > 0 && voileTexte) {
      ctx.save();
      ctx.globalAlpha = voile;
      ctx.translate(L / 2, H * 0.67);
      ctx.scale(Math.min(L * 0.78, 580), H * 0.25);
      ctx.fillStyle = voileTexte;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    const pous = lisse(2, 3.5, t);
    if (pous > 0) {
      for (const p of poussieres) {
        const y = (((p.y - t * p.v) % 1) + 1) % 1;
        ctx.globalAlpha = pous * (0.25 + 0.25 * Math.sin(t * 0.8 + p.p)) * Math.sin(y * Math.PI);
        ctx.fillStyle = '#ffd99a';
        ctx.beginPath();
        ctx.arc((p.x + Math.sin(t * 0.15 + p.p) * 0.012) * L, y * H, p.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    goutte(t);
  };

  const avancer = () => {
    while (etape < ETAPES.length && t >= ETAPES[etape]) {
      surEtape(++etape);
      // L'abysse cache tout : inutile de faire vivre le désert derrière
      if (etape === 1) window.dispatchEvent(new CustomEvent('dune:couvert', { detail: true }));
    }
  };

  const depart = performance.now();
  const boucle = (ms: number) => {
    image = requestAnimationFrame(boucle);
    const encreEtat = gl?.verifier();
    if (encreEtat === 'echec') {
      gl = null;
      encre.style.visibility = 'hidden';
    }
    // La goutte ne tombe qu'une fois l'encre prête à jaillir
    if (encreEtat === 'attente' && t === 0 && performance.now() - depart < 1500) return;
    if (precedent) {
      const dt = Math.min(0.2, (ms - precedent) / 1000);
      t += hate && t < FIN ? dt * 7 : dt;
      const k = 1 - Math.exp(-dt * 4);
      regard.x += (Math.max(-1, Math.min(1, regard.cx)) - regard.x) * k;
      regard.y += (Math.max(-1, Math.min(1, regard.cy)) - regard.y) * k;
    }
    precedent = ms;
    avancer();
    dessiner();
  };

  const surTaille = () => {
    dimensionner();
    if (fixe) {
      compte = 0;
      dessiner();
    }
  };
  const surPerte = (e: Event) => {
    // Le dégradé CSS placé derrière prend le relais
    e.preventDefault();
    gl = null;
    encre.style.visibility = 'hidden';
  };

  encre.addEventListener('webglcontextlost', surPerte);
  window.addEventListener('resize', surTaille);
  dimensionner();
  if (fixe) {
    avancer();
    // Image arrêtée : redessinée seulement quand l'encre est prête
    const poser = () => {
      compte = 0;
      dessiner();
      if (gl?.verifier() === 'attente') image = requestAnimationFrame(poser);
    };
    poser();
  } else {
    window.addEventListener('pointermove', surPointeur, { passive: true });
    image = requestAnimationFrame(boucle);
  }

  return {
    passer() {
      hate = true;
    },
    detruire() {
      cancelAnimationFrame(image);
      window.dispatchEvent(new CustomEvent('dune:couvert', { detail: false }));
      encre.removeEventListener('webglcontextlost', surPerte);
      window.removeEventListener('resize', surTaille);
      window.removeEventListener('pointermove', surPointeur);
      gl?.liberer();
    },
  };
};
