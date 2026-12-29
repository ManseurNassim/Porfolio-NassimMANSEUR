/** Briques GLSL communes : bruit, couleurs du sable et de la bête. Même animal, même matière partout. */
export const COMMUN = `precision highp float;
uniform vec2 uR;
uniform float uT;
uniform float uJour;
uniform sampler2D uBruit;
const float PI = 3.14159265;

float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/* les quatre coins de la maille sont rangés dans un seul texel : une lecture, interpolation exacte */
float bruit(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 c = texture2D(uBruit, (i + 0.5) / 256.0);
  return mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
}
float fbm(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * bruit(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s;
}
float fbm3(vec2 p){
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 3; i++) { s += a * bruit(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; }
  return s;
}
/* crêtes fines : fissures de la peau, veines de la roche */
float cretes(vec2 p){
  float s = 0.0, a = 0.6;
  for (int i = 0; i < 3; i++) { s += a * abs(2.0 * bruit(p) - 1.0); p = mat2(1.7, 1.1, -1.1, 1.7) * p + 5.2; a *= 0.5; }
  return s;
}
float lisse(float a, float b, float x){ return smoothstep(a, b, x); }

vec3 sableClair(){ return mix(vec3(0.36, 0.34, 0.44), vec3(0.93, 0.78, 0.55), uJour); }
vec3 sableMoyen(){ return mix(vec3(0.17, 0.15, 0.22), vec3(0.74, 0.50, 0.28), uJour); }
vec3 sableOmbre(){ return mix(vec3(0.045, 0.04, 0.075), vec3(0.30, 0.16, 0.08), uJour); }
vec3 astre(){ return mix(vec3(0.62, 0.72, 1.05), vec3(1.28, 1.10, 0.86), uJour); }
`;
