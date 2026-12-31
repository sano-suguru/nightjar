import { HEAD, SUN, SHADOW_HEIGHT, PROJECTION, LIGHTING } from "./common";

/** 曲面の殻。bend は長い胴の節ごとの 高さ・横・傾き */
const HULL_V = `
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec3 aU;
uniform vec4 uPos, uBend[25], uRot;
uniform vec3 uPiv, uMode;
vec3 rx(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
}
vec3 ry(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}
void pose(out vec3 w, out vec3 n) {
  vec3 p = aP;
  n = aN;
  if (uMode.x > .5) {
    float t = clamp((p.x + 2300.) / 4600. * 24., 0., 23.999);
    int i = int(t);
    vec4 a = uBend[i], b = uBend[i + 1];
    float u = fract(t);
    vec4 q = mix(a, b, u);
    float sl = (b.x - a.x) / (4600. / 24.);
    p.yz += 0.;
    p = rx(p, q.z);
    n = rx(n, q.z);
    p.y += q.y;
    p.z += q.x;
    n = normalize(vec3(n.x - sl * n.z, n.yz));
  } else {
    p.y *= uMode.y;
    n.y *= uMode.y;
    p.z += uRot.w * (p.y * p.y) / 160000.;
    if (uPiv.z > -1e8) {
      p = rx(p - uPiv, uRot.x) + uPiv;
      n = rx(n, uRot.x);
    } else {
      p = rx(p, uRot.z);
      n = rx(n, uRot.z);
      p = ry(p, uRot.y);
      n = ry(n, uRot.y);
    }
  }
  float c = cos(uPos.w), s = sin(uPos.w);
  w = vec3(uPos.x + p.x * c - p.y * s, uPos.y + p.x * s + p.y * c, uPos.z + p.z);
  n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
}
`;
export const hullVertex =
  HEAD +
  PROJECTION +
  HULL_V +
  `
out vec3 vW, vN, vL;
out vec2 vU;
out float vPt;
void main() {
  vec3 w, n;
  pose(w, n);
  vW = w;
  vN = n;
  vL = aP;
  vU = aU.xy;
  vPt = aU.z;
  gl_Position = proj(w);
}
`;
export const hullShadowVertex =
  `#version 300 es
precision highp float;
uniform vec3 uSh;
` +
  HULL_V +
  `
void main() {
  vec3 w, n;
  pose(w, n);
  gl_Position = vec4((w.xy + ${SUN} * w.z - uSh.xy) * uSh.z, -w.z / ${SHADOW_HEIGHT}., 1.);
}
`;
export const hullFragment =
  HEAD +
  LIGHTING +
  `
in vec3 vW, vN, vL;
in vec2 vU;
in float vPt;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 e;
uniform sampler2D uNoise;
uniform vec4 uSt, uPv;
uniform vec3 uMode;
uniform float uT;
float n(vec2 p) {
  return texture(uNoise, p / 256.).r;
}
float hs(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 7.);
}
void main() {
  if (uSt.w > .5 && vW.z > 24.) {
    float dd = length((gl_FragCoord.xy - uPv.xy) / uPv.z);
    vec2 b = mod(floor(gl_FragCoord.xy / 2.), 2.);
    if ((b.x * 2. + b.y * 3. - b.x * b.y * 4.) * .25 + .12 > dd * dd * .9 + .08)
      discard;
  }
  vec3 N = normalize(vN), SL = normalize(vec3(-.45, -.25, .86)),
       V = normalize(vec3(uCam.x, uCam.y + 1100. * uTilt, 1100.) - vW);
  if (dot(N, V) < 0.)
    N = -N;
  vec3 col, em = vec3(0.);
  float shi = .45, shp = 22.;
  vec2 p = vU;
  float fw = max(fwidth(p.x), fwidth(p.y)), nr = smoothstep(3., .6, fw);
  if (vPt > 2.5) {
    float m = n(p * 3.1) * .6 + n(p * 9.) * .4,
          bar = smoothstep(.35, .6, abs(fract((abs(vL.y) * .35 + vL.x) / 9. + m * .5) - .5) * 2.);
    col = mix(vec3(.20, .155, .115), vec3(.44, .36, .27), m * .7 + bar * .2);
    float w = smoothstep(3., 1., abs(abs(vL.y) - 112. - (vL.x) * .12) - 5.);
    col = mix(col, vec3(.93, .91, .86), w);
    if (p.x > 330. && abs(p.y) > 9.)
      col = vec3(.90, .88, .83);
    shi = .1;
  } else if (vPt > 1.5) {
    col = vec3(.66, .64, .60) * (.6 + .6 * n(vL.xy * 3.));
    shi = .9;
  } else if (vPt > .5) {
    float z = vL.z;
    float rib = abs(fract(z / 46.) - .5);
    col = vec3(.16, .15, .15) * (.5 + 1.2 * smoothstep(.1, .35, rib));
    float g = smoothstep(60., -420., z) * uSt.z;
    em = vec3(1., .36, .10) * g * (.35 + 1.1 * smoothstep(.40, .5, rib)) +
         vec3(1., .7, .4) * pow(g, 4.) * .8;
    shi = .7;
  } else {
    // 外板。前から後ろへ重なる鱗のような並び
    float rw = floor(p.y / 86.);
    float px = p.x / (150. + 60. * hs(vec2(rw, 3.))) + hs(vec2(rw, 1.));
    vec2 id = vec2(floor(px), rw);
    float L = 150. + 60. * hs(vec2(rw, 3.));
    vec2 f = vec2(fract(px) * L, mod(p.y, 86.));
    float bow = 5. * sin(f.y / 86. * 3.14159);
    f.x -= bow;
    float h = hs(id + 7.);
    col = vec3(.66, .667, .68) * (.87 + .22 * h);
    if (h > .88)
      col = vec3(.46, .47, .49);
    else if (h < .10)
      col = vec3(.63, .60, .56);
    float sx = min(abs(f.x), L - f.x), sy = min(f.y, 86. - f.y), sd = min(sx, sy);
    col *= mix(1., .40 + .60 * smoothstep(1.2, 2.4 + fw, sd), clamp(1.5 - fw * .3, 0., 1.));
    col *= 1. + .20 * smoothstep(2., 4., f.x) * smoothstep(12., 5., f.x);
    col *= 1. - .18 * smoothstep(L - 26., L, f.x);
    vec2 rv = vec2(mod(p.x, 13.) - 6.5, sy - 6.);
    col *= 1. - .42 * smoothstep(2.1, 1.2, length(rv)) * nr;
    // 熱と灰の筋、古い傷
    float run = n(vec2(p.x * 1.1, p.y * .09) + 31.), pat = n(p * .13 + 9.);
    col *= 1. - .50 * smoothstep(.50, .80, run) * smoothstep(-10., -150., vL.z) *
                    (1. - .5 * step(1.5, uMode.z));
    col = mix(col, vec3(.40, .27, .19) * (.6 + .8 * n(p * .9)),
              smoothstep(.62, .80, pat * .7 + run * .3) * .50);
    vec2 sq = mat2(.94, .34, -.34, .94) * p;
    float sc = n(vec2(sq.x * .05, sq.y * .85) + 77.);
    float cut = smoothstep(.74, .80, sc) * smoothstep(.52, .62, n(p * .045 + 50.));
    col *= 1. - .55 * cut;
    col += .12 * smoothstep(.70, .74, sc) * (1. - smoothstep(.74, .76, sc)) *
           smoothstep(.52, .62, n(p * .045 + 50.));
    col *= .80 + .34 * n(p * 2.1) * nr + .17 * (1. - nr);
    N = rough(N, vW, n(p * .6) * 2. + smoothstep(0., 5., sd) * 1.4, nr * .7);
    shi = .30 + .5 * h;
    if (uMode.x > .5) {
      float q = abs(vL.y);
      float bk =
          step(q, 131.) * step(vL.z, 1.) * step(-40., vL.z) * smoothstep(1700., 1600., abs(vL.x));
      if (bk > 0.) {
        vec2 g = vec2(mod(vL.x, 64.), mod(vL.y + 131., 43.6));
        float s = min(min(g.x, 64. - g.x), min(g.y, 43.6 - g.y));
        col *= .72;
        col = mix(col,
                  vec3(.37, .375, .39) *
                      (.86 + .22 * hs(floor(vec2(vL.x / 64., (vL.y + 131.) / 43.6)) + 3.)),
                  .75);
        col *= .55 + .45 * smoothstep(.6, 1.6, s);
        float tr = abs(fract(vL.x / 8.) - .5);
        col *= 1. - .16 * step(.3, tr) * nr * step(8., s);
        float en = smoothstep(122., 124., q) * smoothstep(131., 129., q);
        col = mix(col, vec3(.13, .13, .14), en);
        float sn = smoothstep(.50, .72, n(vL.xy * .34) * .7 + n(vL.xy * 1.4) * .3);
        col = mix(col, vec3(.62, .63, .65), sn * .6);
      }
      float lit = step(uSt.x, (vL.x + 2300.) / 4600.);
      float sp = abs(fract(vL.x / 50.) - .5) * 50.;
      float bl = .7 + .3 * sin(uT * 2.2 - vL.x * .01);
      float w1 = smoothstep(2.6, 1.8, abs(q - min(124., q + 200.))) * smoothstep(17.5, 18.5, sp);
      em += vec3(1., .74, .45) * w1 * step(-60., vL.z) * lit * bl * step(120., q);
      float side =
          smoothstep(7., 5., abs(vL.z + 232.)) * smoothstep(15., 17., sp) * step(abs(vL.x), 2000.);
      col *= 1. - .7 * side;
      em += vec3(1., .74, .45) * side * lit * bl * .95;
      // 頭の縫い目
      if (vL.x > 1500.) {
        float se = smoothstep(4., 2., abs(vL.y + 54. - 26. * sin(vL.x * .006))) * step(-80., vL.z);
        col *= 1. - .6 * se;
      }
    } else {
      float ed = smoothstep(6., 3., abs(sx - 13.));
      if (uSt.x < .5)
        em += vec3(1., .74, .45) * step(.92, hs(id + 19.)) * smoothstep(8., 5., abs(f.y - 43.)) *
              smoothstep(8., 5., abs(f.x - L * .5)) * .9;
    }
  }
  float sh = sunlit(vW + N * 3.), nl = max(0., dot(N, SL));
  vec3 H = normalize(SL + V);
  float dif = .34 + .10 * max(0., N.y) + .74 * nl * mix(.13, 1., sh);
  dif += .20 * pow(1. - max(0., dot(N, V)), 3.);
  col += vec3(.95, .97, 1.) * shi * pow(max(0., dot(N, H)), shp) * mix(.1, 1., sh) * (.3 + col);
  col = mix(col, vec3(1., .93, .85), uSt.y);
  dif = mix(dif, 1.4, uSt.y);
  o = vec4(col * dif, 1.);
  e = vec4(em, 1.);
}
`;
