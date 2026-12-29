import { COMMUN } from './glsl';

/**
 * « Le Fouisseur », créature originale du site : cinq valves, éclats de quartz fumé, anneaux d'ardoise ébréchés.
 */

/** Durée du surgissement, en secondes. */
export const DUREE_SURGISSEMENT = 4.3;

/**
 * Trajectoire commune au corps et aux grains : jambe droite, arche, jambe gauche.
 * Unités : hauteur d'écran = 1, x centré, y = 0 en bas.
 */
const TRAJET = `
float asp(){ return uR.x / uR.y; }
float aA(){ return clamp(asp() * 0.36, 0.30, 0.50); }          /* rayon de l'arche */
float aT(){ return clamp(aA() * 0.56, 0.125, 0.225); }         /* rayon du corps */
float aY(){ return 0.885 - aA() - aT(); }                      /* naissance de l'arche */
/* écran étroit : l'arche sort par la gauche au lieu de se tasser */
float aX(){ return min(0.0, asp() * 0.5 - aA() - 0.09); }
const float SOUS = 0.32;
float total(){ return 2.0 * (aY() + SOUS) + PI * aA(); }
const float LONG = 2.15;
/* position de la tête : jaillit vite, pèse au sommet, retombe */
float tete(float t){
  float k = clamp((t - 0.18) / 3.35, 0.0, 1.0);
  float e = k + 0.085 * sin(k * 2.0 * PI);
  return e * (total() + LONG + 0.1);
}
`;

export const FRAG_CORPS = `${COMMUN}${TRAJET}
/* relief de la peau : b = distance à la tête, ph = angle autour du corps, en rayons de corps */
float seg(float b){ return b * 2.15 + 0.30 * sin(b * 1.3) + 0.4; }
float peau(float b, float ph){
  float k = seg(b) + 0.34 * (bruit(vec2(ph * 2.3, b * 1.7)) - 0.5) + 0.12 * (bruit(vec2(ph * 9.0, b * 6.0)) - 0.5);
  float f = fract(k), i = floor(k);
  /* larges anneaux d'ardoise ebrechés, qui se chevauchent vers la queue */
  float dalle = f * 0.15 - 0.15 * lisse(0.94, 1.0, f);
  float u = ph * 0.95 + h1(i) * 3.0 + 0.10 * sin(b * 9.0 + i);
  float joint = lisse(0.5, 0.46, abs(fract(u) - 0.5));
  float fis = cretes(vec2(ph * 2.7, b * 3.3));
  float fin = cretes(vec2(ph * 8.0, b * 17.0) + 3.0);
  /* plis serrés du cuir entre les plaques */
  float pli = sin(k * 44.0 + ph * 2.0 + fis * 9.0) * 0.0042 * lisse(0.25, 0.75, bruit(vec2(ph * 1.7 + 3.0, b * 1.1)));
  return dalle * (0.55 + 0.75 * h1(i + 9.0)) - 0.035 * (1.0 - joint) - 0.075 * lisse(0.24, 0.0, fis) + 0.026 * fis + 0.030 * fin + pli;
}

void main(){
  float T = uT;
  vec2 p = vec2((gl_FragCoord.x - 0.5 * uR.x) / uR.y, gl_FragCoord.y / uR.y);
  /* le sol tremble sous le choc */
  float choc = exp(-pow((T - 0.45) * 2.6, 2.0)) + 0.6 * exp(-pow((T - 2.0) * 2.4, 2.0));
  p += 0.0045 * choc * vec2(sin(T * 71.0), cos(T * 63.0));
  vec2 pe = p;
  float A = aA(), rc = aT(), y0 = aY(), tot = total();
  float st = tete(T);
  p.x += 0.10 * A * (p.y - 0.5) - aX();                      /* arche penchée, pas un fer à cheval */

  float s, v; vec2 dehors;
  if (p.y < y0) {
    if (p.x > 0.0) { s = p.y + SOUS; v = p.x - A; dehors = vec2(1.0, 0.0); }
    else { s = SOUS + y0 + PI * A + (y0 - p.y); v = -p.x - A; dehors = vec2(-1.0, 0.0); }
  } else {
    vec2 q = p - vec2(0.0, y0);
    s = SOUS + y0 + atan(q.y, q.x) * A; v = length(q) - A; dehors = normalize(q);
  }
  float b = (st - s) / rc;                             /* distance derrière la tête, en rayons */
  float bl = LONG / rc;
  vec2 lum = normalize(mix(vec2(0.62, 0.78), vec2(-0.66, 0.75), uJour));
  vec2 avant = vec2(-dehors.y, dehors.x);              /* sens de la marche */

  /* ondulation lente du corps */
  v += rc * 0.05 * sin(b * 0.9 + T * 2.0);

  vec3 col = vec3(0.0); float al = 0.0;
  vec3 brumeC = mix(vec3(0.20, 0.19, 0.30), vec3(0.90, 0.77, 0.58), uJour);

  /* ---------- brume derrière la bête ---------- */
  float ent = lisse(0.0, 0.5, T) * (1.0 - lisse(3.3, 4.2, T));
  float nb = fbm(pe * vec2(1.7, 2.6) + vec2(T * 0.10, -T * 0.16));
  float brume = ent * lisse(0.95, 0.0, pe.y + (nb - 0.5) * 0.7) * 0.72;
  col = brumeC * brume; al = brume;

  /* ---------- le corps ---------- */
  float k = seg(b);
  float f = fract(k), ik = floor(k);
  float prof = 1.0;
  prof *= 0.80 + 0.20 * lisse(0.6, 3.0, b);                          /* cou plus fin */
  prof *= sqrt(clamp((bl - b) / (bl * 0.55), 0.0, 1.0));             /* queue effilée */
  float dent = (f - lisse(0.93, 1.0, f)) * lisse(1.0, 2.4, b);
  float cote = sign(v);
  prof *= 1.0 + 0.085 * dent + 0.06 * (bruit(vec2(b * 2.1, cote * 7.0)) - 0.5) + 0.05 * (bruit(vec2(b * 9.0, cote * 3.0)) - 0.5) + 0.022 * (bruit(vec2(b * 31.0, cote * 3.0)) - 0.5);
  /* crête dorsale brisée : des lames d'ardoise couchées vers la queue */
  float lame = pow(f, 2.2) * lisse(0.25, 0.9, h1(ik + 5.0)) * lisse(0.99, 0.93, f) * (0.6 + 0.8 * bruit(vec2(b * 17.0, 4.0)));
  prof += (v > 0.0 ? 0.20 : 0.03) * lame * lisse(1.6, 3.4, b) * lisse(0.0, 3.0, bl - b);

  /* valves de la tête : ouvertes au jaillissement, resserrées à la plongée */
  float ouv = mix(0.95, 0.30, lisse(1.1, 2.1, T));
  float w0 = v / (rc * max(prof, 0.02));
  float evase = lisse(1.9, -0.5, b);
  prof *= 1.0 + (0.95 * ouv - 0.42) * evase * evase;
  float r = rc * prof;
  float w = v / max(r, 1e-3);
  float px = 1.5 / uR.y / max(r, 1e-3);
  float dansB = step(-1.3, b) * step(b, bl);
  float cv = lisse(1.0 + px, 1.0 - px, abs(w)) * dansB;

  if (cv > 0.0) {
    float wc = clamp(w, -0.999, 0.999);
    float ph = asin(wc);
    float nz = cos(ph);
    /* bord des valves, face avant puis face arrière */
    float ua = ph * 0.80 + 0.21;
    float va = abs(fract(ua) - 0.5) * 2.0;
    float na = fbm3(vec2(ph * 6.0, 2.0)) - 0.5;
    float bordAv = 0.10 + 0.62 * ouv * nz + (0.15 + 0.60 * ouv) * pow(va, 2.6) + 0.16 * na;
    float ub = -ph * 0.80 + 0.66;
    float vb = abs(fract(ub) - 0.5) * 2.0;
    float bordAr = 0.10 - 0.62 * ouv * nz + (0.15 + 0.60 * ouv) * pow(vb, 2.6) + 0.16 * na;
    float pb = px * 1.2;
    float devant = lisse(bordAv - pb, bordAv + pb, b);
    float derriere = lisse(bordAr - pb, bordAr + pb, b);

    /* intérieur du calice : gorge noire, deux rangs d'éclats de quartz fumé */
    float fondG = lisse(0.0, 0.9, b - bordAr);
    vec3 inter = mix(vec3(0.20, 0.135, 0.10), vec3(0.030, 0.012, 0.010), fondG) * (0.75 + 0.25 * sin(ph * 40.0)) * astre();
    for (int i = 0; i < 2; i++) {
      float ud = ph * (i == 0 ? 7.0 : 8.3) + float(i) * 0.37 + b * 0.35;
      float kd = h2(vec2(floor(ud), 3.0 + float(i)));
      float lg = (0.65 + 0.65 * kd) * (0.45 + 0.55 * ouv);
      float td = i == 0 ? (b - bordAr - 0.05) / lg : (bordAv - b) / (lg * 0.8);
      float ld = 0.46 * pow(clamp(1.0 - td, 0.0, 1.0), 0.75);
      float xd = (fract(ud) - 0.5) / max(ld, 0.01);
      float quartz = lisse(1.0, 0.75, abs(xd)) * step(td, 1.0) * step(0.0, td);
      float fac = 0.30 + 0.75 * max(0.0, 0.45 - xd * 0.6) + 0.5 * pow(max(0.0, 1.0 - abs(xd + 0.2) * 3.0), 2.0);
      vec3 cq = mix(vec3(0.12, 0.08, 0.06), vec3(1.0, 0.83, 0.60), clamp(td * 1.3, 0.0, 1.0)) * astre() * fac;
      inter = mix(inter, cq * (i == 0 ? 0.80 : 1.0), quartz * derriere);
    }

    /* peau */
    float e = 0.022;
    float h0 = peau(b, ph), hb = peau(b + e, ph), hp = peau(b, ph + e);
    float gb = (hb - h0) / e, gp = (hp - h0) / e;
    vec3 N = normalize(vec3(dehors * wc, nz) + vec3(avant * gb * 1.15, 0.0) - vec3(dehors * nz, -wc) * gp * 0.85);
    vec3 Ls = normalize(vec3(lum, 0.34));
    float dif = max(0.0, dot(N, Ls));
    /* le ventre de l'arche et la jambe opposée à l'astre restent dans l'ombre */
    float auto_ = lisse(-0.55, 0.35, dot(dehors, lum) * wc + 0.35 * nz);
    dif *= auto_ * auto_;
    float creuxS = lisse(-0.055, 0.045, h0);
    float occ = mix(0.16, 1.0, creuxS) * mix(1.0, 0.30 + 0.70 * lisse(0.0, 0.16, f), lisse(0.8, 1.8, b));
    float tache = fbm3(vec2(ph * 1.3, b * 0.8) + 4.0);
    vec3 mat = mix(vec3(0.105, 0.088, 0.088), vec3(0.37, 0.295, 0.24), tache * 0.75 + 0.25 * creuxS);
    vec3 ciel = mix(vec3(0.075, 0.085, 0.16), vec3(0.34, 0.27, 0.20), uJour);
    vec3 sol = mix(vec3(0.03, 0.025, 0.05), vec3(0.30, 0.17, 0.08), uJour);
    vec3 cc = mat * (astre() * dif * 1.75 + ciel * (0.35 + 0.65 * max(0.0, N.y)) + sol * max(0.0, -N.y) * 0.8) * occ;
    /* sable retenu dans les plis, sur ce qui regarde le ciel */
    float dep = lisse(0.05, 0.75, N.y + 0.5 * (fbm3(vec2(ph * 6.0, b * 7.0)) - 0.5)) * lisse(0.42, 0.60, fbm3(vec2(ph * 2.5, b * 1.6) + 8.0));
    cc = mix(cc, mix(sableOmbre(), sableClair(), clamp(dif * 1.1 + 0.06, 0.0, 1.0)) * occ, dep * 0.72);
    /* liseré d'air chargé de poussière */
    float liser = pow(1.0 - nz, 3.0);
    cc += astre() * brumeC * liser * (0.10 + 0.55 * max(0.0, dot(dehors * sign(wc), lum))) * 0.65;
    float bordL = lisse(0.10, 0.0, b - bordAv);
    cc += bordL * astre() * vec3(0.30, 0.22, 0.15) * (0.3 + dif);

    vec3 cw = mix(inter, cc, devant);
    float aw = max(devant, derriere) * cv;
    /* perspective aérienne : le bas se perd dans la poussière */
    float loin = lisse(0.55, 0.0, pe.y) * 0.55 + 0.10;
    cw = mix(cw, brumeC * mix(0.75, 0.82, uJour), loin * lisse(0.25, 0.8, nb + 0.25));
    cw *= 0.94 + 0.12 * h2(floor(gl_FragCoord.xy));
    col = mix(col, cw, aw); al = mix(al, 1.0, aw);
  }

  /* ---------- cascades de sable sous l'arche ---------- */
  if (abs(p.x) < A + rc && p.y < y0 + A) {
    float ax = abs(p.x);
    float ri = A - rc * 0.55;
    float yb = ax < ri ? y0 + sqrt(max(0.0, ri * ri - ax * ax)) : y0;
    float chuteL = yb - p.y;
    float sx = SOUS + y0 + acos(clamp(p.x / A, -1.0, 1.0)) * A;
    float presence = lisse(0.0, 0.25, st - sx) * lisse(-0.35, 0.5, sx - st + LONG);
    float g1 = bruit(vec2(p.x * 95.0, p.y * 2.2 + T * 7.5));
    float g2 = bruit(vec2(p.x * 27.0 + 4.0, p.y * 1.1 + T * 5.2));
    float g3 = bruit(vec2(p.x * 8.0, T * 0.9));
    float fil = lisse(0.20, 0.62, g1 * g2 * 1.25 + 0.25 * g3 - 0.05) * lisse(0.25, 0.62, g3);
    float ch = fil * presence * lisse(-0.02, 0.16, chuteL) * exp(-max(0.0, chuteL) * 2.0) * lisse(A + rc, A - rc, ax);
    vec3 cs = mix(sableMoyen(), sableClair(), g1);
    col = mix(col, cs, ch * 0.85); al = mix(al, 1.0, ch * 0.85);
  }

  /* ---------- gerbes : sortie à droite, plongée à gauche ---------- */
  float tEntree = 1.50;
  for (int i = 0; i < 2; i++) {
    float t0 = i == 0 ? 0.12 : tEntree;
    float ag = T - t0;
    if (ag > 0.0 && ag < (i == 0 ? 2.5 : 2.1) && pe.y < 0.95 && abs(pe.x - aX() - (i == 0 ? A : -A)) < rc * 5.0 + 0.1) {
      float cx = (i == 0 ? A : -A) + 0.05 * A + aX();
      float force = i == 0 ? 1.0 : 1.12;
      float duree = i == 0 ? 2.5 : 2.1;
      float vie = lisse(0.0, 0.10, ag) * (1.0 - lisse(duree * 0.35, duree, ag));
      float ouvre = 1.0 - exp(-ag * 3.4);
      vec2 g = vec2(pe.x - cx, pe.y + 0.03);
      float larg = rc * (1.25 + 1.3 * ouvre) + g.y * 0.55 * ouvre;
      float haut = force * (0.10 + 0.62 * ouvre * exp(-ag * 0.55));
      /* rideau effilé de jets, arraché par le bruit */
      float dir = atan(g.x, g.y + 0.22);
      float jets = fbm3(vec2(dir * 8.0 + float(i) * 9.0, 2.0));
      float fin = bruit(vec2(dir * 70.0, g.y * 5.0 - ag * 5.0));
      float nu = fbm(vec2(g.x * 5.5, g.y * 4.2 - ag * 1.5) + float(i) * 13.0);
      float nu2 = fbm(vec2(g.x * 5.5 + 0.22 * lum.x, g.y * 4.2 - ag * 1.5 + 0.22 * lum.y) + float(i) * 13.0);
      float ht = haut * (0.35 + 1.15 * jets) * exp(-pow(g.x / (larg * 1.05), 2.0));
      float de2 = lisse(ht + 0.10, ht - 0.16, g.y + (nu - 0.5) * 0.28);
      float dn = de2 * mix(1.0, lisse(0.28, 0.66, nu * 0.8 + fin * 0.28), 0.35 + 0.6 * lisse(0.0, max(ht, 0.05), g.y)) * vie;
      float dl = clamp(0.5 + (nu - nu2) * 3.4, 0.0, 1.0);
      vec3 cg = mix(mix(sableOmbre(), sableMoyen(), 0.55), sableMoyen(), lisse(0.05, 0.5, dl));
      cg = mix(cg, sableClair(), lisse(0.45, 1.0, dl) * 0.85 + 0.12 * fin);
      dn = clamp(dn, 0.0, 0.97);
      col = mix(col, cg, dn); al = mix(al, 1.0, dn);
    }
  }

  /* ---------- nappe de poussière au sol : cache la coupe du corps ---------- */
  if (pe.y < 0.34) {
  float ns = fbm(vec2(pe.x * 3.2 - T * 0.25, pe.y * 6.0 - T * 0.5));
  float ns2 = fbm(vec2(pe.x * 3.2 - T * 0.25 + 0.16 * lum.x, pe.y * 6.0 - T * 0.5 + 0.2));
  float sol2 = lisse(0.15, -0.02, pe.y - 0.16 * (ns - 0.35) * 1.6) * lisse(0.05, 0.45, T) * (1.0 - lisse(3.35, 4.2, T)) * 0.96;
  vec3 cs2 = mix(sableMoyen() * 0.8, sableClair(), clamp(0.45 + (ns - ns2) * 3.5, 0.0, 1.0));
  col = mix(col, cs2, sol2); al = mix(al, 1.0, sol2);
  }

  float finA = 1.0 - lisse(3.8, 4.25, T);
  gl_FragColor = vec4(min(col, vec3(al)) * finA, al * finA);
}`;

export const GRAINS_CORPS = `${COMMUN}${TRAJET}
attribute vec4 aS;
varying vec4 vCouleur;
void main(){
  float A = aA(), rc = aT(), y0 = aY();
  vec2 q; float age; float vie; float ok = 1.0;
  if (aS.x < 0.55) {
    /* gerbes balistiques, aux deux points d'impact */
    float g = step(0.27, aS.x);
    float ne = mix(0.15, 1.50, g) + aS.y * aS.y * 0.55;
    age = uT - ne; vie = 1.5;
    float ang = (aS.z - 0.5) * 1.7;
    float vit = (0.55 + 1.0 * aS.w) * (1.0 - 0.35 * abs(ang));
    q = vec2(mix(A, -A, g) + (aS.z - 0.5) * rc * 2.2, 0.02) + vec2(sin(ang), cos(ang)) * vit * age;
    q.y -= 0.80 * age * age;
  } else {
    /* pluie de grains tombée du corps */
    float ne = 0.7 + aS.y * 2.3;
    age = uT - ne; vie = 1.1;
    float th = aS.z * PI;
    float s = SOUS + y0 + th * A;
    float st = tete(ne);
    ok = step(s, st) * step(st - LONG, s);
    q = vec2(cos(th), sin(th)) * (A - rc * (0.9 - 1.6 * aS.w * aS.w)) + vec2(0.0, y0);
    q += vec2(-sin(th), cos(th)) * 0.22 * age;
    q.y -= 0.62 * age * age;
  }
  q.x += aX();
  ok *= step(0.0, age) * step(age, vie);
  gl_Position = vec4(q.x * 2.0 / asp(), q.y * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = (1.0 + 3.0 * aS.w * aS.w * aS.w * aS.w) * uR.y / 680.0;
  vCouleur = vec4(mix(sableMoyen(), sableClair(), aS.w), ok * (1.0 - age / vie) * 0.85);
  if (ok < 0.5) gl_Position = vec4(3.0, 3.0, 0.0, 1.0);
}`;
