import { COMMUN } from './glsl';

/** Repères de la transition de sortie, en secondes. */
export const SORTIE = { couvert: 0.6, bascule: 0.64, fin: 1.45 };

/** Mur de sable qui traverse l'écran de gauche à droite, le couvre, puis passe. */
export const FRAG_TEMPETE = `${COMMUN}
float masse(vec2 q){ 
  vec2 w = vec2(fbm3(q * 1.3), fbm3(q * 1.3 + 9.0));
  return 0.72 * fbm(q * vec2(1.9, 3.0) + w * 0.9) + 0.28 * fbm(q * vec2(6.0, 15.0) + w * 2.0);
}
void main(){
  float T = uT;
  float asp = uR.x / uR.y;
  vec2 uv = gl_FragCoord.xy / uR;
  vec2 p = vec2(uv.x * asp, uv.y);
  vec2 q = vec2(p.x - T * 2.3, p.y + 0.12 * sin(T * 3.0 + p.x * 2.0)) * 1.25;
  float n = masse(q);
  float n2 = masse(q + vec2(0.055, -0.07));
  /* le front avance penché, comme une vague */
  float x = uv.x + 0.16 * (uv.y - 0.5) + (n - 0.5) * 0.75;
  float av = lisse(0.0, 0.62, T) * 2.0 - 0.45;
  float ar = lisse(0.66, 1.42, T) * 2.3 - 0.60;
  float arrive = lisse(0.0, 0.26, av - x);
  float part = lisse(0.0, 0.55, x - ar);
  float A = arrive * part;
  if (T >= ${SORTIE.couvert.toFixed(2)} && T <= ${(SORTIE.bascule + 0.03).toFixed(2)}) A = 1.0;

  float dif = clamp(0.5 + (n - n2) * 3.0, 0.0, 1.0);
  vec3 c = mix(mix(sableOmbre(), sableMoyen(), 0.42), sableMoyen(), lisse(0.0, 0.5, dif));
  c = mix(c, sableClair(), lisse(0.42, 1.0, dif) * 0.85);
  c = mix(c, mix(sableMoyen(), sableClair(), 0.35 + 0.5 * uv.y), 0.38);
  c *= 0.80 + 0.30 * uv.y;
  /* filets de sable rasants */
  float f = bruit(vec2(p.x * 3.5 - T * 16.0, p.y * 120.0 + n * 7.0)) * bruit(vec2(p.x * 1.6 - T * 9.0, p.y * 38.0));
  c = mix(c, sableClair() * 1.05, lisse(0.32, 0.75, f) * 0.6);
  c *= 0.93 + 0.14 * h2(floor(gl_FragCoord.xy));
  A = max(A, lisse(0.34, 0.8, f) * 0.45 * lisse(-0.35, 0.0, av - x) * lisse(-0.45, 0.0, x - ar) * (1.0 - lisse(1.2, 1.43, T)));
  A = clamp(A, 0.0, 1.0);
  gl_FragColor = vec4(min(c, vec3(1.0)) * A, A);
}`;

export const GRAINS_TEMPETE = `${COMMUN}
attribute vec4 aS;
varying vec4 vCouleur;
void main(){
  float vit = 1.6 + 1.6 * aS.w;
  float x = -0.35 + (uT - aS.x * 1.1 + 0.15) * vit;
  float y = aS.y + 0.04 * sin(uT * 9.0 + aS.z * 20.0) - 0.05 * uT;
  gl_Position = vec4(vec2(x, y) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = (1.0 + 3.0 * aS.z * aS.z * aS.z) * min(uR.x, uR.y) / 620.0;
  vCouleur = vec4(mix(sableOmbre(), sableClair(), 0.4 + 0.6 * aS.z), 0.75 * (1.0 - smoothstep(1.1, 1.42, uT)));
}`;
