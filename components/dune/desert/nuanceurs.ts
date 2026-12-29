/**
 * Nuanceurs GLSL (WebGL2) du désert.
 *
 * Principe : le relief ne bouge pas. Il a été calculé une fois pour toutes, de jour et de nuit, et enregistré en
 * images (voir cuisson.ts). À l'écran on ne fait que mélanger ces images, ce qui coûte peu, et y ajouter ce qui
 * vit : brume, sable soufflé, astres.
 *
 * uFormes : rouge = profondeur (échelle log, 1 = ciel), vert = proximité d'une crête.
 */

export const SOMMETS = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

/** Caméra et profondeur, communes à tous les programmes (et recopiées côté JS dans camera.ts). */
export const COMMUN = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uTaille;    // image utile, en pixels de rendu
uniform float uHorizon;  // hauteur de l'horizon depuis le bas, en pixels
uniform float uFocale;   // en pixels
uniform float uMarge;    // débord cuit autour de l'image, pour la parallaxe
const float HAUT_CAM = 46.;
const float PROCHE = 60.;
const float LOIN = 9000.;
float coder(float z){ return .88 * clamp(log(z/PROCHE)/log(LOIN/PROCHE), 0., 1.); }
float decoder(float a){ return PROCHE * exp(a/.88*log(LOIN/PROCHE)); }
float hach(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// Hautes lumières qui blanchissent au lieu de virer au jaune vif
vec3 pelliculer(vec3 c){
  float m = dot(c, vec3(.3, .55, .15));
  c = mix(c, vec3(m), smoothstep(.50, 1.5, m)*.42);
  return c*(1.+c*.16)/(1.+c*.34)*1.16;
}
float bruit(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hach(i), hach(i+vec2(1,0)), f.x), mix(hach(i+vec2(0,1)), hach(i+vec2(1,1)), f.x), f.y);
}
`;

const PARALLAXE = `
uniform sampler2D uJour;
uniform sampler2D uNuit;
uniform sampler2D uFormes;
uniform vec2 uOrigine;  // coin bas gauche de l'image du relief, en pixels de rendu
uniform vec2 uEtendue;  // sa taille
uniform sampler2D uBruit;
uniform vec2 uDecal;   // décalage du premier plan (souris), en pixels
uniform float uDefil;  // descente des lointains au défilement, en pixels
uniform float uTemps;
uniform float uMode;   // 0 = jour, 1 = nuit
vec2 decalage(float a){ return uDecal*(1.-min(a/.88, 1.)) + vec2(0., -uDefil*min(a/.88, 1.)); }
vec2 versTexture(vec2 px){ return (px - uOrigine)/uEtendue; }
float nappes(vec2 p){ return texture(uBruit, p).r*.62 + texture(uBruit, p*2.13+.37).r*.38; }
`;

export const IMAGE = COMMUN + PARALLAXE + `
uniform vec4 uAstre;   // soleil et grande lune : x, y, rayon ; w = rayon de la petite lune
uniform vec2 uAstre2;
uniform vec4 uTexte;   // zone de lecture : centre, demi-axes
out vec4 oCouleur;

vec3 cielJour(vec2 p, float v){
  vec3 c = mix(vec3(.957, .884, .752), vec3(.972, .920, .815), smoothstep(0., .30, v));
  c = mix(c, vec3(.945, .872, .735), smoothstep(.35, .95, v));
  vec2 d = p - uAstre.xy - vec2(0., -uMode*uTaille.y*.55);
  float r = length(d)/uAstre.z;
  // Voile de poussière : disque blanc aux bords mangés, couronne large et douce
  float couronne = exp(-r*.42)*.55 + exp(-r*.13)*.30;
  c = mix(c, vec3(1., .972, .905), clamp(couronne, 0., 1.));
  c += vec3(.06, .075, .10)*smoothstep(1.10, .90, r);
  float anneau = exp(-pow((r-6.2)/.55, 2.));
  c += vec3(.022, .012, -.006)*anneau;
  float voile = nappes(vec2(p.x/uTaille.y*.16 - uTemps*.0011, p.y/uTaille.y*.62))-.5;
  return c + voile*vec3(.030, .034, .040);
}

float lune(vec2 d, float r, vec2 lum, float graine, out float disque){
  vec2 q = d/r;
  float l2 = dot(q, q);
  disque = smoothstep(1.+1.4/r, 1.-1.4/r, sqrt(l2));
  if (disque <= 0.) return 0.;
  vec3 n = vec3(q, sqrt(max(0., 1.-l2)));
  float eclat = max(0., dot(n, normalize(vec3(lum, .42))));
  vec2 s = q*(1.+.35*l2);
  float mers = smoothstep(.40, .66, bruit(s*1.7+graine)*.65 + bruit(s*4.1+graine)*.35);
  float crat = bruit(s*11.+graine)*.5 + bruit(s*23.+graine)*.5;
  return pow(eclat, .75)*(1.-.36*mers)*(.88+.24*crat);
}

vec3 etoiles(vec2 p, float v){
  float cote = max(uFocale/118., 5.);
  vec3 c = vec3(0);
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? cote*2.4 : cote;
    vec2 i = floor(p/s), f = fract(p/s);
    float a = hach(i+float(k)*31.), b = hach(i+float(k)*57.+9.);
    if (a < (k == 0 ? .30 : .20)) {
      vec2 o = .2+.6*vec2(hach(i+3.), hach(i+5.));
      float d = length((f-o)*s);
      float taille = max(.62, uFocale/1500.)*(k == 0 ? 1.15 : .75);
      float vie = .78+.22*sin(uTemps*(.6+b*1.7)+b*40.);
      c += mix(vec3(.80, .86, 1.), vec3(1., .86, .70), b)*exp(-d*d/(taille*taille))*(.25+.75*b*b)*vie*(k == 0 ? .95 : .5);
    }
  }
  return c*smoothstep(.02, .28, v);
}

vec3 cielNuit(vec2 p, float v){
  vec3 c = mix(vec3(.172, .152, .225), vec3(.092, .080, .135), smoothstep(0., .34, v));
  c = mix(c, vec3(.052, .045, .080), smoothstep(.25, .9, v));
  float leve = (1.-uMode)*uTaille.y*.5;
  vec2 d1 = p - uAstre.xy + vec2(0., leve), d2 = p - uAstre2 + vec2(0., leve*1.35);
  // Bande de poussière stellaire, loin du texte
  vec2 b = p/uTaille.y;
  float bande = exp(-pow((b.x-uAstre.x/uTaille.y + .22 + (b.y-.7)*.55)*4.2, 2.));
  c += vec3(.050, .045, .072)*bande*nappes(b*.8)*smoothstep(.1, .5, v);
  float m1, m2;
  float e1 = lune(d1, uAstre.z*1.32, vec2(-.62, -.42), 4., m1);
  float e2 = lune(d2, uAstre.w, vec2(-.70, -.30), 19., m2);
  vec2 t = (p-uTexte.xy)/uTexte.zw;
  float calme = smoothstep(.85, 1.35, length(t));
  c += etoiles(p, v)*(1.-max(m1, m2))*mix(.22, 1., calme);
  c += vec3(.115, .108, .150)*exp(-length(d1)/uAstre.z*.36) + vec3(.045, .036, .040)*exp(-length(d2)/uAstre.w*.42);
  c = mix(c, vec3(.075, .066, .105)+vec3(.93, .87, .78)*e1, m1);
  c = mix(c, vec3(.070, .056, .078)+vec3(.86, .60, .44)*e2, m2);
  return c;
}

void main(){
  vec2 p = gl_FragCoord.xy;
  // Air qui tremble au ras de l'horizon, de jour seulement
  float v = (p.y-uHorizon)/uTaille.y;
  float trem = exp(-pow((v+.015)*22., 2.))*(1.-uMode);
  vec2 pt = p + vec2(sin(p.y*.55+uTemps*3.1)+sin(p.y*.23-uTemps*2.3), sin(p.x*.05+uTemps*2.))*vec2(.55, .35)*trem*uFocale/1100.;

  vec2 q = pt;
  float a = 1.;
  for (int k = 0; k < 3; k++) { a = texture(uFormes, versTexture(q)).r; q = pt - decalage(a); }
  vec2 uv = versTexture(q);
  vec4 J = texture(uJour, uv), N = texture(uNuit, uv);
  a = texture(uFormes, uv).r;
  float ciel = smoothstep(.885, .985, a);
  float z = decoder(min(a, .88));

  vec3 cj = J.rgb, cn = N.rgb;
  vec3 bj = vec3(.957, .884, .752), bn = vec3(.172, .152, .225);
  float vq = (q.y-uHorizon)/uTaille.y;

  // Brume vivante entre les plans : nappes basses qui glissent dans la cuvette et devant les lointains
  if (ciel < 1.) {
    vec2 b = vec2(q.x/uFocale, vq);
    float n1 = nappes(vec2(b.x*.42*sqrt(z/300.) + uTemps*.0060, b.y*2.6 + a*1.9 - uTemps*.0012));
    float cuvette = smoothstep(260., 520., z)*(.30+.35*smoothstep(700., 1500., z));
    float br = cuvette*smoothstep(.30, .72, n1);
    // Le centre reste plus voilé : c'est là que se posent les boutons
    vec2 tx = (p-uTexte.xy)/uTexte.zw;
    float lecture = (1.-smoothstep(.70, 1.45, length(tx)))*.42;
    br = max(br, lecture);
    cj = mix(cj, bj*vec3(.99, .965, .925), br);
    cn = mix(cn, bn*vec3(.80, .80, .84), br*.85);

    // Reptation : filets de sable qui courent au ras du premier plan
    float sol = exp(-z/260.);
    vec2 s = vec2(b.x*z/210. , (HAUT_CAM/z)*7.);
    float filet = texture(uBruit, vec2(s.x*.55 + uTemps*.050, s.y*3.1 + s.x*.35)).r * texture(uBruit, vec2(s.x*.17 + uTemps*.031, s.y*.6)).r;
    filet = smoothstep(.30, .55, filet)*sol;
    cj = mix(cj, vec3(.985, .885, .705), filet*.20);
    cn += vec3(.050, .050, .078)*filet;
  }

  // Sable soufflé : chaque crête (vert de uFormes) traîne un panache sous le vent, vers la gauche
  float panache = 0., total = 0.;
  float pasP = uFocale*mix(.0072, .0020, smoothstep(.15, .65, a));
  float rafale = .45 + .75*smoothstep(.35, .7, texture(uBruit, vec2(uTemps*.012, p.x/uFocale*.12)).r);
  for (int i = 0; i < 9; i++) {
    float k = float(i)+.6*hach(p+fract(uTemps));
    vec2 o = vec2(k*1.0, -k*.27 - k*k*.012)*pasP;
    float m = texture(uFormes, uv + o/uEtendue).g;
    float za = texture(uFormes, uv + o/uEtendue).r;
    // Un panache ne passe pas devant une dune plus proche que sa crête
    m *= smoothstep(-.06, .0, a-za+.03);
    float w = exp(-k*.26);
    panache += smoothstep(.50, .95, m)*w;
    total += w;
  }
  panache /= total;
  float meche = texture(uBruit, vec2(p.x/uFocale*1.5 + uTemps*.085, p.y/uFocale*7.5 + p.x/uFocale*1.9)).r;
  float meche2 = texture(uBruit, vec2(p.x/uFocale*3.7 + uTemps*.16, p.y/uFocale*13.)).r;
  panache *= smoothstep(.28, .72, meche*.65+meche2*.35)*1.9*rafale;
  panache = clamp(panache, 0., 1.);

  vec3 sj = cielJour(p, v), sn = cielNuit(p, v);
  cj = mix(cj, sj, ciel);
  cn = mix(cn, sn, ciel);
  // Raccord des lointains avec le ciel qu'ils touchent
  float fond = smoothstep(.72, .88, a)*(1.-ciel);
  cj = mix(cj, sj, fond*.30);
  cn = mix(cn, sn, fond*.30);

  cj = mix(cj, vec3(1., .930, .790), panache*.40);
  cn += vec3(.215, .205, .285)*panache*.60;

  vec3 c = mix(cj, cn, uMode);
  // Heure rousse au milieu de la bascule
  float entre = 4.*uMode*(1.-uMode);
  c *= mix(vec3(1.), vec3(1.02, .84, .74), entre*.55);

  float gr = hach(p + fract(uTemps*7.13)*311.) + hach(p*1.3 + fract(uTemps*3.7)*173.) - 1.;
  c += gr*mix(.010, .011, uMode);
  oCouleur = vec4(c, 1.);
}`;

/** Le ver au loin : une petite fenêtre lancée de rayons, posée sur l'image et masquée par les dunes plus proches. */
export const VER = COMMUN + PARALLAXE + `
uniform vec3 uVer;      // x, z du ver ; cap (radians)
uniform int uTours;     // 4 : borne passée en uniforme pour que le compilateur ne déplie pas la boucle
uniform vec4 uEtat;     // sortie du dos (0..1), force du sillage (0..1), distance parcourue (m), taille
out vec4 oCouleur;
const float R = 19.;

float axe(float s){
  // Le dos roule en deux bosses, une grande et une qui la suit
  float grand = exp(-pow((s-30.)/78., 4.))*(.86+.14*sin(s*.045));
  float suite = .70*exp(-pow((s-196.)/46., 2.));
  return -R*1.22 + R*1.78*uEtat.x*max(grand, suite*smoothstep(.35, 1., uEtat.x));
}
vec3 local(vec3 p){
  vec2 d = p.xz - uVer.xy;
  float c = cos(uVer.z), s = sin(uVer.z);
  return vec3(c*d.x + s*d.y, p.y, -s*d.x + c*d.y)/uEtat.w; // x = derrière la tête
}
float corps(vec3 l){
  float anneaux = pow(abs(sin((l.x - uEtat.z*.15)*.40 + sin(l.x*.11)*.5)), .5);
  float r = (R - 1.0*(1.-anneaux))*smoothstep(-92., -18., l.x);
  // Trois carènes longitudinales, comme des plaques qui se chevauchent
  return (length(vec2(l.y-axe(l.x), l.z)) - r)*.78*uEtat.w;
}
float bosse(vec3 l){
  float tete = smoothstep(-95., -20., l.x);
  float queue = exp(-max(l.x, 0.)/230.);
  float large = 17. + max(l.x, 0.)*.085;
  float dos = exp(-l.z*l.z/(large*large));
  float creux = exp(-l.z*l.z/(large*large*.16))*smoothstep(60., 240., l.x)*.55;
  float remous = texture(uBruit, vec2(l.x*.011 + uEtat.z*.004, l.z*.016)).r;
  return (dos-creux)*tete*queue*(8.5+4.5*remous)*uEtat.y*uEtat.w;
}

void surface(vec2 q, inout vec3 sj, inout vec3 sn, inout float sa){
  vec3 ro = vec3(0., HAUT_CAM, 0.);
  vec3 rd = normalize(vec3(q.x-.5*uTaille.x, q.y-uHorizon, uFocale));
  float t = (uVer.y-190.)/rd.z, tMax = (uVer.y+210.)/rd.z;
  int touche = 0;
  for (int i = 0; i < 70; i++) {
    vec3 x = ro + rd*t;
    vec3 l = local(x);
    float dc = corps(l), ds = (x.y - bosse(l))*.6;
    float d = min(dc, ds);
    if (d < .10) { touche = dc < ds ? 2 : 1; break; }
    t += max(d, .22);
    if (t > tMax) break;
  }
  vec3 lj = vec3(.8640, .3620, .3500);
  vec3 cj = vec3(0), cn = vec3(0);
  float al = 0.;
  if (touche > 0) {
    vec3 x = ro + rd*t;
    vec3 l = local(x), n;
    vec2 e = vec2(.5, 0.);
    if (touche == 2) {
      n = vec3(0);
      for (int i = 0; i < uTours; i++) {
        vec3 o = vec3(i == 0 || i == 3 ? 1. : -1., i == 1 || i == 3 ? 1. : -1., i == 2 || i == 3 ? 1. : -1.);
        n += o*corps(local(x + o*.4));
      }
      n = normalize(n);
      float ecaille = bruit(vec2(l.x*.55-uEtat.z*.08, atan(l.y-axe(l.x), l.z)*9.));
      float sillon = pow(abs(sin((l.x - uEtat.z*.15)*.40 + sin(l.x*.11)*.5)), .4);
      vec3 peau = mix(vec3(.085, .045, .026), vec3(.27, .165, .095), sillon*(.45+.55*ecaille));
      // Sable encore posé sur le dos
      peau = mix(peau, vec3(.70, .43, .21), smoothstep(.80, 1., n.y)*.40);
      float d = max(dot(n, lj), 0.);
      cj = peau*(vec3(1.95, 1.66, 1.24)*d + vec3(.30, .235, .18));
      cn = peau*(vec3(.17, .16, .23)*d*2.4 + vec3(.010, .009, .020));
      al = 1.;
    } else {
      n = normalize(vec3(bosse(local(x-e.xyy))-bosse(local(x+e.xyy)), 1., bosse(local(x-e.yyx))-bosse(local(x+e.yyx))));
      // Ombre portée du dos
      float o = 1.;
      for (int i = 1; i < 9; i++) { vec3 y = x + lj*float(i)*4.5*uEtat.w; o = min(o, smoothstep(-1.5, 3., corps(local(y))/uEtat.w)); }
      float d = max(dot(n, lj), 0.)*o;
      vec3 sable = vec3(.70, .425, .20);
      cj = sable*(vec3(1.95, 1.66, 1.24)*d + vec3(.38, .295, .225));
      cn = vec3(.60, .52, .53)*(vec3(.150, .142, .205)*d + vec3(.0115, .010, .024));
      float hb = bosse(l);
      al = max(smoothstep(.25, 2.6, hb/uEtat.w), (1.-o)*.8*uEtat.x*step(l.x, 260.));
    }
    float f = 1.-exp(-pow(t/1500., 1.05));
    cj = mix(cj, vec3(.86, .60, .37), f*.42);
    cj = pelliculer(cj);
    cn = mix(cn, vec3(.0225, .0175, .0400), f*.8);
  }
  sj += pow(max(cj, 0.), vec3(1./2.2))*al;
  sn += pow(max(cn, 0.), vec3(1./2.2))*al;
  sa += al;
}

void main(){
  vec2 p = gl_FragCoord.xy;
  float av = coder(uVer.y);
  vec2 q = p - decalage(av);
  float bord = 1.-smoothstep(.0, .025, av - texture(uFormes, versTexture(p - decalage(texture(uFormes, versTexture(p)).r))).r - .015);
  if (bord <= 0.) discard;

  // Quatre échantillons en quinconce : le contour du dos doit être aussi net que les crêtes cuites
  vec3 cj = vec3(0), cn = vec3(0);
  float al = 0.;
  for (int i = 0; i < uTours; i++)
    surface(q + vec2(i == 0 ? -.125 : i == 1 ? .375 : i == 2 ? .125 : -.375, float(i)*.25-.375), cj, cn, al);
  cj /= max(al, 1e-3); cn /= max(al, 1e-3); al *= .25;

  // Poussière : lèvres de sable le long du corps, panache qui traîne derrière
  float k = uVer.y/uFocale;
  vec3 pc = vec3((q.x-.5*uTaille.x)*k, HAUT_CAM + (q.y-uHorizon)*k, uVer.y);
  vec3 lc = local(pc);
  pc.y /= uEtat.w;
  float hy = pc.y/(5. + 9.*uEtat.x + max(lc.x, 0.)*.050);
  float env = exp(-hy*hy*(hy < 0. ? 3.5 : 1.))*smoothstep(-105., -25., lc.x)*exp(-max(lc.x-20., 0.)/190.);
  float volute = nappes(vec2(lc.x*.0062 - uEtat.z*.0011, pc.y*.014 - uTemps*.028));
  float pou = env*smoothstep(.26, .68, volute)*(.45+.55*uEtat.x)*uEtat.y;
  vec3 pj = mix(vec3(.88, .69, .47), vec3(.99, .88, .70), smoothstep(-.2, 1., hy+volute-.5));
  vec3 pn = mix(vec3(.150, .135, .205), vec3(.330, .310, .400), smoothstep(-.2, 1., hy+volute-.5));
  cj = mix(cj, pj, pou*.80/max(pou*.80+al*(1.-pou*.80), 1e-3));
  cn = mix(cn, pn, pou*.80/max(pou*.80+al*(1.-pou*.80), 1e-3));
  float A = 1.-(1.-al)*(1.-pou*.84);
  oCouleur = vec4(mix(cj, cn, uMode), A*bord*smoothstep(0., .12, uEtat.y));
}`;
