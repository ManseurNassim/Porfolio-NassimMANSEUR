/**
 * Calcul du relief du désert, lancé de rayons avec anticrénelage. Trop lourd pour l'ordinateur d'un visiteur :
 * il n'est PAS chargé par le site. scripts/cuire-desert.html s'en sert pour produire les images de relief/.
 */
import { COMMUN, SOMMETS } from './nuanceurs';

export { SOMMETS };

export const CUISSON = COMMUN + `
uniform int uEchantillons;
uniform int uPas;
const vec3 LJ = vec3(.8640, .3620, .3500); // soleil
const vec3 LN = vec3(.8285, .4478, .3359); // grande lune
layout(location=0) out vec4 oJour;
layout(location=1) out vec4 oNuit;

// Dune barkhane/transversale : montée raide sous le vent (à gauche), longue pente au vent (à droite), arête vive.
float dune(vec2 p, float graine, out float arete){
  float t = p.x, id = floor(t);
  t -= id;
  const float S = .27;
  float v = .45 + .75*bruit(vec2(id*7.3+graine, p.y*.9));
  float h = t < S ? pow(t/S, 1.18) : pow(1.-(t-S)/(1.-S), 1.55);
  arete = exp(-abs(t-S)*(t < S ? 34. : 60.)) * v;
  return h*v;
}

float relief(vec2 p, out float arete){
  arete = 0.;
  float h = 0.;
  if (p.y < 640.) {
    float cote = smoothstep(10., 190., abs(p.x-14.));
    float env = (1.-smoothstep(330., 520., p.y)) * mix(.30, 1.22, cote);
    vec2 g = p + vec2(bruit(p*.0062)-.5, bruit(p*.0062+17.)-.5)*vec2(170., 90.) + (bruit(p*.021+5.)-.5)*13.;
    vec2 q = vec2(.80*g.x + .60*g.y, -.60*g.x + .80*g.y);
    float a1, a2;
    float d1 = dune(vec2(q.x/235.+.30, q.y/190.), 3., a1);
    vec2 q2 = vec2(.93*g.x + .36*g.y, -.36*g.x + .93*g.y);
    float d2 = dune(vec2(q2.x/71.+.1, q2.y/80.), 11., a2);
    float petit = 1.4*(1.-smoothstep(500., 635., p.y)) + 5.2*env*(1.-.72*d1);
    h = d1*37.*env + d2*petit + (bruit(p*.011+40.)-.5)*9.*env;
    arete = max(a1*min(env*1.2, 1.), a2*.42*petit/6.);
  } else {
    float env = smoothstep(780., 1500., p.y) * mix(.72, 1.5, smoothstep(60., 1500., abs(p.x-60.)));
    vec2 s = p*.30;
    vec2 g = s + vec2(bruit(s*.0062+9.)-.5, bruit(s*.0062+27.)-.5)*vec2(190., 100.) + (bruit(s*.024+5.)-.5)*12.;
    vec2 q = vec2(.86*g.x + .51*g.y, -.51*g.x + .86*g.y);
    float a1;
    float d1 = dune(vec2(q.x/215.+.62, q.y/170.), 5., a1);
    h = d1*138.*env + (bruit(s*.012)-.5)*26.*env;
    arete = a1*env*.8;
  }
  return h;
}
/**
 * Tout le calcul tient dans une seule boucle à états, avec un seul appel à relief() : écrit naturellement
 * (lancer, dichotomie, normale, deux ombres), le compilateur Direct3D de Windows déplie tout et met 9 s.
 */
void lancer(vec3 ro, vec3 rd, out float t, out vec3 n, out float arete, out float ombreJ, out float ombreN){
  t = PROCHE; n = vec3(0, 1, 0); arete = 0.; ombreJ = 1.; ombreN = 1.;
  int etat = 0, k = 0;
  float a = t, b = t, e = 0., s = 1., r = 1.;
  vec3 p = ro + rd*t, l = LJ, base = p;
  for (int i = 0; i < uPas; i++) {
    float ar;
    float h = relief(p.xz, ar), d = p.y - h;
    if (etat == 0) {                       // avance le long du rayon
      if (d < .0006*t) { b = t; etat = 1; k = 0; p = ro + rd*.5*(a+b); continue; }
      a = t;
      t += clamp(d*.52, .0035*t, 60.);
      if (t > 7800. || (rd.y > 0. && p.y > 215.)) { t = -1.; return; }
      p = ro + rd*t;
    } else if (etat == 1) {                // dichotomie
      float m = .5*(a+b);
      if (d < 0.) b = m; else a = m;
      if (++k == 7) { etat = 2; k = 0; t = .5*(a+b); base = ro + rd*t; e = .0011*t; p = base - vec3(e, 0, 0); n = vec3(0, 2.*e, 0); }
      else p = ro + rd*.5*(a+b);
    } else if (etat == 2) {                // pente : quatre voisins puis le centre
      if (k == 0) { n.x += h; p = base + vec3(e, 0, 0); }
      else if (k == 1) { n.x -= h; p = base - vec3(0, 0, e); }
      else if (k == 2) { n.z += h; p = base + vec3(0, 0, e); }
      else if (k == 3) { n.z -= h; p = base; n = normalize(n); }
      else { arete = ar; etat = 3; base += n*.25; s = 1.2 + .004*base.z; r = 1.; p = base + l*s; k = -1; }
      k++;
    } else {                               // ombre du soleil, puis de la lune
      r = min(r, .5 + .5*d/((etat == 3 ? .035 : .05)*s));
      s += clamp(d*.7, .8 + .006*base.z, 40. + .02*base.z);
      p = base + l*s;
      if (r < 0. || p.y > 215. || ++k > 34) {
        r = clamp(r, 0., 1.);
        r = r*r*(3.-2.*r);
        if (etat == 3) { ombreJ = r; etat = 4; l = LN; s = 1.2 + .004*base.z; r = 1.; k = 0; p = base + l*s; }
        else { ombreN = r; return; }
      }
    }
  }
  if (etat == 0) t = -1.;
}

void matiere(vec2 px, out vec4 jour, out vec4 nuit){
  vec3 ro = vec3(0., HAUT_CAM, 0.);
  vec3 rd = normalize(vec3(px.x-.5*uTaille.x, px.y-uHorizon, uFocale));
  vec3 brumeJour = vec3(.905, .752, .520), brumeNuit = vec3(.0225, .0175, .0400);
  jour = vec4(brumeJour, 1.); nuit = vec4(brumeNuit, 0.);
  // Rien ne dépasse 215 m : inutile de chercher plus haut
  if (rd.y > .25) return;
  float t, arete, oj, on;
  vec3 n;
  lancer(ro, rd, t, n, arete, oj, on);
  if (t < 0.) return;
  vec3 p = ro + rd*t;

  // Rides du vent : absentes de la face d'avalanche, effacées avant qu'elles ne deviennent du moiré
  float pas = t/uFocale;
  float raide = smoothstep(.80, .90, n.y);
  vec2 g = p.xz + (bruit(p.xz*.045)-.5)*9. + (bruit(p.xz*.19)-.5)*1.7;
  float ax = g.x*.90 + g.y*.43;
  float r1 = sin(ax*2.5), r2 = sin(ax*.92 + bruit(p.xz*.08)*4.);
  float vis1 = raide*(1.-smoothstep(.35, 1.0, pas*2.5*2.2/max(.2, -rd.y*3.)));
  float vis2 = raide*(1.-smoothstep(.5, 1.6, pas*.92*2.2/max(.2, -rd.y*3.)));
  float zone = smoothstep(.25, .7, bruit(p.xz*.022+3.));
  vec3 nr = normalize(n + vec3(.90, 0., .43)*(r1*.115*vis1 + r2*.075*vis2)*(.45+.75*zone)*smoothstep(.02, .45, dot(n, LJ)));
  float grain = (hach(floor(p.xz*9.))-.5)*(1.-smoothstep(.08, .3, pas));
  float nappe = bruit(p.xz*.03+vec2(8.))*.6 + bruit(p.xz*.11)*.4;

  // ---- Jour : soleil haut à droite, voilé
  float dj = max(dot(nr, LJ), 0.) * oj;
  vec3 sable = mix(vec3(.66, .375, .180), vec3(.75, .485, .260), nappe);
  sable *= 1. + grain*.12;
  vec3 rebond = vec3(.92, .55, .27)*max(0., .5-.5*n.x)*.13;
  vec3 cielJ = vec3(.200, .132, .098)*(.40+.60*n.y);
  vec3 cj = sable*(vec3(2.05, 1.78, 1.42)*dj*1.12 + cielJ + rebond);
  // Lumière rasante qui traverse les grains au bord des crêtes
  cj += vec3(.34, .22, .10)*arete*arete*.55;
  float fj = 1. - exp(-pow(t/2100., 1.15));
  fj = max(fj, .97*smoothstep(1100., 6000., t));
  // La poussière mange le bleu en dernier : les lointains à l'ombre restent chauds, jamais verdâtres
  cj = mix(cj, brumeJour, pow(vec3(fj), vec3(.90, 1.10, 1.32)));
  cj = pelliculer(cj);

  // ---- Nuit : la grande lune, haute à droite
  float dn = max(dot(nr, LN), 0.) * on;
  vec3 sn = mix(vec3(.54, .47, .50), vec3(.66, .57, .56), nappe)*(1.+grain*.16);
  vec3 cn = sn*(vec3(.150, .142, .205)*dn + vec3(.0125, .0110, .0265)*(.5+.5*n.y));
  cn += vec3(.050, .047, .070)*arete*arete*(.25+dn);
  float fn = 1. - exp(-pow(t/1700., 1.05));
  fn = max(fn, .96*smoothstep(1300., 6500., t));
  cn = mix(cn, brumeNuit, fn);

  jour = vec4(cj, coder(p.z));
  nuit = vec4(cn, clamp(arete*1.1, 0., 1.));
}

void main(){
  vec2 px = gl_FragCoord.xy - uMarge;
  vec4 J = vec4(0), N = vec4(0);
  for (int i = 0; i < uEchantillons; i++) {
    // Suite R2 : échantillons bien répartis quel que soit leur nombre
    vec2 d = uEchantillons == 1 ? vec2(0) : fract(vec2(.754877, .569840)*float(i+1)) - .5;
    vec4 j, n;
    matiere(px + d, j, n);
    J += vec4(pow(max(j.rgb, 0.), vec3(1./2.2)), j.a);
    N += vec4(pow(max(n.rgb, 0.), vec3(1./2.2)), n.a);
  }
  J /= float(uEchantillons); N /= float(uEchantillons);
  float tr = (hach(gl_FragCoord.xy) + hach(gl_FragCoord.xy+71.) - 1.)/255.;
  oJour = vec4(J.rgb + tr, J.a);
  oNuit = vec4(N.rgb + tr, N.a);
}`;
