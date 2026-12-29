import { COMMUN } from './glsl';

/** Repères de la transition d'entrée, en secondes. Le shader et le composant lisent les mêmes. */
export const ENTREE = { couvert: 2.1, bascule: 2.14, sortieGorge: 2.32, fin: 3.3 };

/**
 * La gueule du « Fouisseur » vue de face. Dessin original : cinq valves d'ardoise inégales qui s'ouvrent, et des éclats
 * de quartz fumé plantés en spirale (et non en cercles) jusqu'au fond de la gorge.
 * Tout est calculé en coordonnées polaires ; la profondeur vaut log(bord / rayon).
 */
export const FRAG_GUEULE = `${COMMUN}
/* cinq valves inégales : x = position dans la valve (-1..1), y = numéro */
vec2 valve(float a){
  float u = (a + 0.34 * sin(a * 2.0 + 0.7) + 0.16 * sin(a * 3.0)) / (2.0 * PI) * 5.0 + 10.3;
  return vec2(fract(u) * 2.0 - 1.0, mod(floor(u), 5.0));
}

/* relief du sable : rides, vagues concentriques, entonnoir en spirale */
float relief(vec2 p, vec2 d, float r, float creux, float T){
  float ang = atan(d.y, d.x);
  float w = fbm3(p * 2.2);
  /* rides de vent : versant long, versant abrupt */
  float v0 = p.y * 150.0 / (1.0 + 0.45 * p.y) + p.x * 17.0 + w * 34.0 + 5.0 * bruit(p * vec2(6.0, 11.0)) + 2.2 * bruit(p * vec2(17.0, 23.0));
  float vent = sin(v0 + 0.5 * sin(v0)) * 0.0017 * smoothstep(0.15, 0.8, bruit(p * vec2(3.0, 6.0) + 4.0));
  float onde = sin(r * 38.0 - T * 13.0 + w * 2.0) * 0.011 * exp(-r * 1.6) * smoothstep(0.1, 0.6, T);
  float spirale = sin(ang * 7.0 + log(r + 0.03) * 9.0 + T * 7.0 + w * 3.0) * 0.013 * exp(-r * 3.0);
  float ent = -0.30 * creux * exp(-r * r / (0.02 + 0.13 * creux));
  return vent * (1.0 - 0.75 * creux * exp(-r * 2.6)) + onde + spirale * creux + ent + 0.13 * w + 0.0016 * bruit(p * 90.0);
}

/* un rang d'éclats ; renvoie couleur + couverture */
vec4 eclats(float a, float q, float rang, float n, vec2 lum, float prof){
  float f = q - rang;
  float g = h1(rang * 3.7 + 1.0);
  float u = a / (2.0 * PI) * n + 0.0;
  u += 0.55 * f * f * (0.4 + g);
  float c = floor(u);
  float k = h2(vec2(mod(c, n), rang + 41.0));
  float lg = 0.95 + 0.85 * k;
  float t = f / lg;
  if (t < 0.0 || t > 1.0) return vec4(0.0);
  float l = 0.56 * pow(1.0 - t, 0.66) * (0.78 + 0.22 * k);
  float x = (fract(u) - 0.5 - 0.22 * (k - 0.5) * t) / l;
  float m = lisse(1.0, 0.78, abs(x));
  if (m <= 0.0) return vec4(0.0);
  /* facettes : un éclat minéral, pas un cône lisse */
  float fx = mix(x, sign(x) * 0.65, 0.45);
  float nz = sqrt(max(0.0, 1.0 - fx * fx));
  vec2 tg = vec2(-sin(a), cos(a)), rd = vec2(cos(a), sin(a));
  vec2 nxy = tg * fx * 0.9 + rd * 0.35;
  float dif = max(0.0, dot(nxy, lum) * 0.75 + nz * 0.32);
  float strie = 0.8 + 0.2 * sin(x * 9.0 + k * 20.0);
  vec3 base = mix(vec3(0.055, 0.035, 0.03), vec3(0.80, 0.62, 0.42), pow(t, 1.15) * (0.55 + 0.45 * k));
  vec3 col = base * strie * (0.16 + 1.75 * dif) * astre();
  float arete = pow(max(0.0, 1.0 - abs(x - 0.18) * 3.2), 3.0);
  col += astre() * arete * dif * 0.42 * (0.3 + t);
  col *= lisse(0.0, 0.42, t) * 0.92 + 0.08;
  return vec4(col * m, m);
}

void main(){
  float T = uT;
  float m0 = min(uR.x, uR.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * uR) / m0;
  float demi = 0.5 * uR.y / m0;
  float diag = 0.5 * length(uR) / m0;

  float monte = lisse(0.95, 1.85, T);
  float creux = lisse(0.45, 1.05, T);
  vec2 c = vec2(0.0, mix(-demi * 0.52, 0.0, lisse(0.9, 1.75, T)));
  float ecrase = mix(0.42, 1.0, lisse(0.85, 1.55, T));
  vec2 d = p - c;
  /* la bête n'est jamais parfaitement stable */
  d += 0.012 * monte * vec2(sin(T * 23.0), cos(T * 19.0));
  vec2 de = vec2(d.x, d.y / ecrase);
  float r = length(de) + 1e-4;
  float a = atan(de.y, de.x);
  vec2 lum = normalize(vec2(-0.55, 0.83));

  vec3 col = vec3(0.0);
  float al = 0.0;

  float x0 = clamp((T - 0.90) / (2.08 - 0.90), 0.0, 1.0);
  float R = 0.42 * lisse(0.0, 0.5, x0) + (diag * 1.75) * pow(x0, 5.0);
  bool mange = r < R * 0.9;                        /* inutile de calculer le sable déjà avalé */

  /* ---------- 1. le sable gagne la page ---------- */
  float grand = fbm(p * 2.3 + vec2(0.0, -T * 0.35));
  float niveau = -demi - 0.12 + (demi * 1.15) * lisse(0.0, 1.05, T) + 1.5 * lisse(0.9, 1.75, T);
  float bord = niveau + (grand - 0.5) * 0.42 - p.y;
  float nappe = lisse(-0.015, 0.05, bord);
  if (nappe > 0.0 && T < 2.1 && !mange) {
    float e = 0.006;
    float h0 = relief(p, de, r, creux, T);
    float hx = relief(p + vec2(e, 0.0), de + vec2(e, 0.0), length(de + vec2(e, 0.0)), creux, T);
    float hy = relief(p + vec2(0.0, e), de + vec2(0.0, e), length(de + vec2(0.0, e)), creux, T);
    vec3 n = normalize(vec3(h0 - hx, h0 - hy, e * 1.05));
    float dif = max(0.0, dot(n, normalize(vec3(lum, 0.62))));
    vec3 s = mix(sableOmbre(), sableMoyen(), lisse(-0.05, 0.50, dif));
    s = mix(s, sableClair(), lisse(0.5, 0.98, dif));
    s *= 0.90 + 0.22 * h2(floor(gl_FragCoord.xy));
    s *= 1.0 - 0.86 * creux * exp(-r * r / (0.008 + 0.05 * creux));
    s *= mix(0.72, 1.0, lisse(0.0, 0.10, bord));
    col = s * nappe; al = nappe;
    /* poussière qui court devant la nappe */
    float voile = lisse(-0.30, 0.0, bord) * (1.0 - nappe) * lisse(0.35, 0.8, fbm(p * vec2(4.0, 7.0) + vec2(T * 1.8, -T))) * 0.75;
    col += mix(sableMoyen(), sableClair(), 0.5) * voile; al += voile;
  } else if (T < 2.1 && !mange) {
    float voile = lisse(-0.30, 0.0, bord) * lisse(0.35, 0.8, fbm(p * vec2(4.0, 7.0) + vec2(T * 1.8, -T))) * 0.75;
    col = mix(sableMoyen(), sableClair(), 0.5) * voile; al = voile;
  }

  /* ---------- 2. la gueule ---------- */
  float plongee = max(0.0, T - 1.05) * 1.1 + 3.4 * lisse(1.75, 2.9, T);
  if (R > 0.002) {
    vec2 v = valve(a);
    float dv = 1.0 - abs(v.x);                       /* 0 entre deux valves, 1 au milieu */
    float ouvre = lisse(0.05, 0.62, x0);
    float gv = h1(v.y + 2.0);
    float rug = fbm3(vec2(v.y * 9.0 + v.x * 3.0, log(r / R) * 4.0));
    float pointe = R * (0.98 + (0.40 + 0.16 * gv) * ouvre * pow(dv, 0.92) * 1.25) * (1.0 + 0.20 * (rug - 0.5));
    float bg = R * (0.96 - 0.05 * lisse(0.4, 0.0, dv) + 0.03 * sin(v.x * 9.0 + v.y));
    float px = 1.6 / m0;

    /* ombre portée et gouffre autour du corps */
    float omb = lisse(pointe * 1.42 + 0.03, pointe * 0.96, r);
    col *= 1.0 - 0.75 * omb;

    float cv = lisse(pointe + px, pointe - px, r);
    if (cv > 0.0) {
      float L = log(R / r);
      /* face interne des valves : ardoise striée, nervures, tranche éclairée */
      vec2 rd = vec2(cos(a), sin(a)), tg = vec2(-sin(a), cos(a));
      float nerv = sin(v.x * 26.0 + rug * 5.0) * 0.5 + 0.5;
      float fis = cretes(de / R * 6.0 + v.y * 3.0);
      float fis2 = cretes(de / R * 6.0 + v.y * 3.0 - rd * 0.10);
      vec2 nv = tg * v.x * 0.95 + rd * (0.30 + (fis2 - fis) * 2.6) + tg * (nerv - 0.5) * 0.35;
      float dfv = max(0.0, dot(nv, lum) * 0.85 + 0.16);
      vec3 ard = mix(vec3(0.12, 0.09, 0.085), vec3(0.50, 0.38, 0.30), fis * 0.8 + 0.2 * nerv);
      vec3 cg = ard * (0.08 + 1.5 * dfv) * astre();
      cg *= 0.35 + 0.65 * lisse(0.0, 0.32, dv);
      cg *= 0.35 + 0.65 * lisse(1.0, 1.22, r / R);
      float tranche = lisse(0.06, 0.0, (pointe - r) / R);
      cg += tranche * astre() * sableClair() * (0.10 + 0.6 * max(0.0, dot(rd, lum) + 0.25));
      /* sable resté accroché aux valves */
      float dep = lisse(0.50, 0.72, fbm3(de / R * 4.0 + vec2(0.0, T * 2.0))) * lisse(0.95, 1.15, r / R);
      cg = mix(cg, sableMoyen() * (0.25 + dfv), dep * 0.65);

      /* gorge : noire, plis à peine rougis par la chaleur */
      float dg = lisse(bg + px, bg - px, r);
      float ch = exp(-L * 1.35);
      float plis = 0.5 + 0.5 * sin(L * 21.0 + a * 3.0 + plongee * 12.0 + fis * 3.0);
      vec3 gorge = vec3(0.17, 0.040, 0.016) * plis * ch * (0.35 + 0.35 * sin(T * 6.0));
      cg = mix(cg, gorge, dg);

      /* éclats en spirale, trois rangs superposés, du fond vers l'avant */
      float q = (L + 0.14) * 4.3 + a / (2.0 * PI) * 3.0 + plongee * 4.0;
      float q0 = floor(q);
      float haut = 0.40 + 0.60 * lisse(-0.9, 0.8, dot(rd, -lum));
      float ecl = exp(-max(L, 0.0) * 0.80) * haut * 1.75;
      float dedans = lisse(-0.15, -0.02, L + 0.03 * sin(a * 40.0));
      for (int i = 0; i < 3; i++) {
        vec4 t = eclats(a, q, q0 - float(i), 66.0, lum, L);
        t *= dedans;
        cg = cg * (1.0 - t.a) + t.rgb * ecl;
              }
      cg *= mix(1.0, lisse(3.6, 0.9, L), 0.9);

      /* sable qui ruisselle du bord supérieur */
      float col2 = bruit(vec2(p.x * 70.0, p.y * 3.0 + T * 15.0)) * bruit(vec2(p.x * 21.0, p.y * 1.2 + T * 9.0));
      float chute = lisse(0.30, 0.62, col2) * lisse(0.05, 0.8, rd.y) * lisse(1.5, 0.0, L) * lisse(1.25, 0.95, r / R);
      cg = mix(cg, sableClair() * 0.72, chute * 0.8);

      col = mix(col, cg, cv); al = mix(al, 1.0, cv);
    }
    /* poussière soulevée autour de la gueule */
    if (r > R * 0.3 && T < 2.1) {
    float pu = fbm(de * 3.2 / (0.35 + R) + vec2(-T * 0.7, T * 0.4));
    float anneau = exp(-pow((r - pointe * 1.10) / (0.09 + R * 0.24), 2.0)) * lisse(0.30, 0.72, pu) * lisse(0.0, 0.2, x0) * lisse(R * 0.55, R * 1.05, r);
    vec3 cp = mix(sableMoyen(), sableClair(), pu) * (0.55 + 0.6 * lisse(-0.6, 0.9, dot(normalize(de), lum)));
    col = mix(col, cp, anneau * 0.85); al = mix(al, 1.0, anneau * 0.85);
    }
  }

  /* ---------- 3. pleine gorge : opacité garantie ---------- */
  if (T >= ${ENTREE.couvert.toFixed(2)}) al = 1.0;

  /* ---------- 4. le fond de la gorge s'ouvre sur l'autre monde ---------- */
  float s = (T - ${ENTREE.sortieGorge.toFixed(2)}) / ${(ENTREE.fin - ENTREE.sortieGorge).toFixed(2)};
  if (s > 0.0) {
    vec2 dir = de / r;                              /* pas d'angle brut : aucune couture */
    float n1 = fbm(dir * 1.7 + 3.0 + dir * (log(r) * 0.6 - T * 1.2));
    n1 = mix(n1, fbm(de * 3.0 + vec2(T, -T * 0.6)), 0.65);
    float trou = (diag * 1.75) * pow(clamp(s, 0.0, 1.0), 1.7) * 1.25;
    float bordT = r * (1.0 + 1.1 * (n1 - 0.5)) - trou;
    float gorgeA = lisse(-0.02, 0.05 + 0.18 * s, bordT);
    /* voile de sable traversé de lumière, plus dense contre la paroi */
    float ep = 0.10 + 0.95 * s;
    float dens = exp(-max(0.0, -bordT) / ep) * (1.0 - gorgeA);
    dens *= mix(1.0, lisse(0.22, 0.75, n1 + 0.25 * bruit(dir * 34.0 + 0.5 * log(r) - T * 1.5)), 0.75);
    dens *= 1.0 - lisse(0.55, 1.0, s);
    float lueur = exp(-max(0.0, bordT) / (0.05 + 0.30 * s)) * gorgeA;
    vec3 cv2 = mix(sableMoyen(), sableClair() * 1.06, n1 * 1.15);
    col = col * gorgeA + cv2 * lueur * 0.85 * gorgeA;
    float fond = 1.0 - lisse(0.80, 1.0, s);
    col = (col + cv2 * dens) * fond;
    al = (gorgeA + dens) * fond;
  }
  col = min(col, vec3(al));
  gl_FragColor = vec4(col, al);
}`;

export const GRAINS_GUEULE = `${COMMUN}
attribute vec4 aS;
varying vec4 vCouleur;
void main(){
  float m0 = min(uR.x, uR.y);
  float demi = 0.5 * uR.y / m0;
  float ne = 0.35 + aS.x * 1.5;                       /* naissance du grain */
  float age = uT - ne;
  float vie = 0.45 + 0.6 * aS.y;
  float ang = aS.z * 2.0 * PI;
  float monte = smoothstep(0.9, 1.75, ne);
  vec2 c = vec2(0.0, mix(-demi * 0.52, 0.0, monte));
  float r0 = 0.06 + 0.75 * monte * (0.6 + aS.w);
  vec2 q = c + vec2(cos(ang), sin(ang) * mix(0.42, 1.0, monte)) * r0 * (1.0 + age * (0.3 + 1.5 * monte));
  q.x += (aS.y - 0.5) * 1.1 * (1.0 - monte);
  q.y += (0.12 + 0.35 * monte + 0.9 * aS.w * (0.3 + 0.7 * monte)) * age - 1.35 * age * age;
  float ok = step(0.0, age) * step(age, vie) * (1.0 - smoothstep(1.75, 1.92, uT));
  gl_Position = vec4(q * 2.0 * m0 / uR, 0.0, 1.0);
  gl_PointSize = (1.0 + 3.2 * aS.w * aS.w * aS.w) * m0 / 620.0;
  vCouleur = vec4(mix(sableMoyen(), sableClair(), aS.y), ok * (1.0 - age / vie) * 0.9);
  if (ok < 0.5) gl_Position = vec4(3.0, 3.0, 0.0, 1.0);
}`;
