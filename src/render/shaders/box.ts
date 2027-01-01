import { CUT_R } from "../../core/geometry";
import {
  CAMERA_HEIGHT,
  HEAD,
  SUN,
  SHADOW_HEIGHT,
  AXLE,
  PROJECTION,
  LIGHTING,
  CUTS,
} from "./common";
import { faceOutput, roofBand, visibleSurface } from "./far";

export const shadowVertex =
  `#version 300 es
precision highp float;
` +
  AXLE +
  `
layout(location = 0) in vec3 aP;
layout(location = 2) in vec4 i0;
layout(location = 3) in vec4 i1;
layout(location = 5) in vec4 i3;
uniform vec3 uSh;
void main() {
  vec3 s = i1.xyz;
  float tp = 1. - i1.w * aP.z;
  vec3 l = vec3(aP.xy * s.xy * tp, aP.z * s.z);
  l.x += i3.z * aP.z;
  float c = cos(i0.w), n = sin(i0.w);
  vec3 w = vec3(i0.x + l.x * c - l.y * n, i0.y + l.x * n + l.y * c, i0.z + l.z);
  w = axle(w);
  gl_Position = vec4((w.xy + ${SUN} * w.z - uSh.xy) * uSh.z, -w.z / ${SHADOW_HEIGHT}., 1.);
}
`;
export const shadowFragment = `#version 300 es
precision mediump float;
void main() {
}
`;
export const boxVertex =
  HEAD +
  PROJECTION +
  AXLE +
  `
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 i0;
layout(location = 3) in vec4 i1;
layout(location = 4) in vec4 i2;
layout(location = 5) in vec4 i3;
flat out uint vFace;
out vec3 vW, vL;
flat out vec3 vN, vC, vSz, vNl;
flat out float vM, vE, vSeed, vMk;
void main() {
  vec3 s = i1.xyz;
  float tp = 1. - i1.w * aP.z;
  vec3 l = vec3(aP.xy * s.xy * tp, aP.z * s.z);
  l.x += i3.z * aP.z;
  float c = cos(i0.w), n = sin(i0.w);
  vec3 w = vec3(i0.x + l.x * c - l.y * n, i0.y + l.x * n + l.y * c, i0.z + l.z);
  vN = vec3(aN.x * c - aN.y * n, aN.x * n + aN.y * c, aN.z);
  if (uRo.y != 0.) {
    vec2 P = vec2(-uAx.w, uAx.z);
    float q = dot(vN.xy, P), k = cos(uRo.y), m = sin(uRo.y), j = q * k - vN.z * m;
    vN = vec3(vN.xy + P * (j - q), q * m + vN.z * k);
    w = axle(w);
  }
  vFace = (uint(gl_InstanceID) << 3) | uint(gl_VertexID / 6);
  vNl = aN;
  vL = l;
  vW = w;
  vC = i2.rgb;
  vM = i2.a;
  vE = i3.x;
  vSeed = i3.y;
  vMk = i3.w;
  vSz = s;
  gl_Position = proj(w);
}
`;
const boxInputs = `
in vec3 vW, vL;
flat in vec3 vN, vC, vSz, vNl;
flat in float vM, vE, vSeed, vMk;
`;

const surface =
  CUTS +
  `
uniform sampler2D uNoise, uScar;
uniform vec2 uWorld;
uniform vec4 uP;
float n(vec2 p) {
  return texture(uNoise, p / 256.).r;
}
#ifdef FAR_COLOR
float noiseGrad(vec2 p, vec2 dx, vec2 dy) {
  return textureGrad(uNoise, p / 256., dx / 256., dy / 256.).r;
}
#endif
vec2 cutUV(vec3 p) {
  return p.xy * 3. + p.z * 2.;
}
bool isWall() {
  return (vM > .5 && vM < 1.5) || (vM > 3.5 && vM < 4.5);
}
const float glowWidth = 18., cutNoise = 9., cutRadius = ${CUT_R}.;
vec2 cutEdge() {
  const float reach = cutRadius + .5 * cutNoise + glowWidth;
  if (uCutT[0].x < 0. || vW.z < cutHeight - reach)
    return vec2(1e5, 0.);
  float best = 1e5, tt = 9.;
  for (int i = 0; i < 4; i++) {
    if (uCutT[i].x < 0.)
      break;
    float c = cutD(vW, i);
    if (c < best) {
      best = c;
      tt = uCutT[i].x;
    }
  }
  if (best > reach)
    return vec2(1e5, 0.);
#ifdef FAR_COLOR
  float jitter = noiseGrad(cutUV(vW), cutUV(worldDx), cutUV(worldDy));
#else
  float jitter = n(cutUV(vW));
#endif
  float radius = cutRadius * min(1., tt * 9.) + (jitter - .5) * cutNoise;
  return vec2(best - radius, tt);
}
`;

const veil = `
void clipVeil() {
  if (vW.z > 30.) {
    float dd = length((gl_FragCoord.xy - uP.xy) / uP.z);
    if (dd < 1. && vW.y > uP.w) {
      vec2 b = mod(floor(gl_FragCoord.xy / 2.), 2.);
      if ((b.x * 2. + b.y * 3. - b.x * b.y * 4.) * .25 + .12 > dd * dd)
        discard;
    }
  }
}
`;

export const intactDepth =
  HEAD +
  boxInputs +
  faceOutput +
  `
uniform vec4 uP;
` +
  veil +
  `
void main() {
  clipVeil();
  writeFace();
}
`;

const clipping =
  veil +
  `
vec2 scars() {
  vec2 mv = vec2(0.);
  if (vMk < -.5) {
    float q = -vMk - 1.;
    mv = vec2(mod(q, 1024.) - 512., floor(q / 1024.) - 512.);
  }
  return texture(uScar, (vW.xy - mv) / uWorld).rg;
}
void clipBox(bool wall, float edge) {
  if (wall && vW.z > .6) {
    float scar = scars().r;
    float j = scar + (n(vW.xy * 4. + vW.z * 1.3) - .5) * .34 * step(.02, scar);
    if (j > .5)
      discard;
  }
  if (vM > 3.5 && vM < 4.5) {
    float cut = vSz.z * (.45 + .9 * n(vW.xy * 1.3 + vSeed * 90.));
    if (vL.z > cut || vNl.z > .5)
      discard;
  }
  if (wall || vM > 2.5) {
    if (edge < 0. && (wall || vW.z > .5))
      discard;
    clipVeil();
  }
}
`;

export const farDepth =
  HEAD +
  boxInputs +
  faceOutput +
  surface +
  clipping +
  `
void main() {
  clipBox(isWall(), cutEdge().x);
  writeFace();
}
`;

const material = `
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 e;
uniform sampler2D uMask, uDecal;
vec2 wallUV(vec3 p) {
  return vNl.z > .5 ? p.xy * .45 : (abs(vNl.x) > .5 ? p.yz : p.xz) * .8;
}
float hs(vec2 p) {
  p = fract(p * vec2(.1031, .1030) + vSeed * .37);
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 7.);
}
// 大きさの違う区画を重ねた構造物の肌
vec2 skin(vec2 p, float fw) {
  float v = 0., ln = 1.;
  float s = 520.;
  for (int i = 0; i < 3; i++) {
    float fd = clamp(s / (fw * 7.) - .6, 0., 1.);
    if (fd <= 0.)
      break;
    vec2 c = p / s * (i == 1 ? vec2(1.7, .55) : vec2(.7, 1.5));
    float rw = floor(c.y);
    c.x = c.x * (.35 + 1.5 * hs(vec2(rw, float(i) * 9.))) + hs(vec2(rw, 3. + float(i))) * 5.;
    vec2 id = floor(c), f = fract(c);
    float h = hs(id + float(i) * 17.);
    vec2 ed = min(f, 1. - f) * s;
    float g = min(ed.x, ed.y);
    float lw = i == 0 ? 2.2 : i == 1 ? 1.3 : .7;
    ln *= mix(1., .60 + .40 * smoothstep(lw, lw + fw * 1.4 + .4, g), fd);
    v += (h - .5) * fd * (.42 - .06 * float(i));
    if (h > .78)
      v -= .16 * fd * step(.45, fract(f.x * 9.));
    else if (h < .12)
      v -= .30 * fd * smoothstep(.12, .2, ed.x / s) * smoothstep(.1, .2, ed.y / s);
    s *= .30;
  }
  return vec2(v, ln);
}
void shadeBox(float localZ, float wallHeight) {
  vec3 col = vC, em = vec3(0.);
  vec3 view = vec3(uCam.x, uCam.y + ${CAMERA_HEIGHT}. * uTilt, ${CAMERA_HEIGHT}.) - vW;
  vec3 N = vN, SL = normalize(vec3(-.45, -.25, .86)), VV = normalize(view);
  float shi = 0., shp = 24., flat0 = 0.;
  float dif = 0.;
  bool wall = isWall();
  vec2 edge = (wall || vM > 2.5) ? cutEdge() : vec2(1e5, 0.);
#ifndef FAR_COLOR
  clipBox(wall, edge.x);
#endif
  if (edge.x < glowWidth) {
    float k = 1. - edge.x / glowWidth;
    float hot = exp(-edge.y * .32);
    col *= 1. - .7 * k;
    em += mix(vec3(1., .36, .10), vec3(1., .9, .75), k * k * hot) * k * k * (hot * 1.5 + .10);
  }
  if (vM > .5 && dot(vN, view) < 0.) {
    col = vC * .35;
    flat0 = 1.;
  } else if (wall) {
    vec2 p = wallUV(vW);
#ifdef FAR_COLOR
    p += finish.y;
    vec2 dx = wallUV(worldDx), dy = wallUV(worldDy);
    vec2 width = abs(dx) + abs(dy);
    float bt = finish.x;
#else
    p += vSeed * 731.;
    vec2 width = fwidth(p);
    float bt = fract(vSeed * 7.31);
#endif
    float fw = max(width.x, width.y);
    vec2 k = skin(p, fw);
    col = vC * (1. + k.x * 1.25) * k.y;
    float grain = n(p * .32);
    col *= .72 + .55 * grain * (.7 + .6 * n(p * vec2(1.7, .22)));
    if (bt > .66) {
      float rb = abs(fract(p.x / 7.) - .5);
      col *= vec3(.80, .85, .92) * (.80 + .36 * smoothstep(.08, .24, rb));
      shi = .30 + .35 * k.x;
      shp = 18.;
      vec2 scale = vec2(1.1, .13), uv = p * scale + vSeed * 9.;
#ifdef FAR_COLOR
      float rust = noiseGrad(uv, dx * scale, dy * scale);
#else
      float rust = n(uv);
#endif
      float ru = smoothstep(.58, .80, rust);
      col = mix(col, vec3(.27, .17, .12) * (.6 + .7 * n(p * 2.)), ru * .55);
    } else if (bt < .34) {
      col *= vec3(1.06, 1.03, .98);
      if (vNl.z < .5) {
        float st = n(vec2(p.x * 2.3, p.y * .10) + vSeed * 21.);
        col *= 1. - .42 * smoothstep(.52, .78, st) * smoothstep(0., .5, localZ / max(wallHeight, 1.));
      }
      vec2 hp = abs(fract(p / vec2(26., 17.)) - .5) * vec2(26., 17.);
      col *= 1. - .35 * smoothstep(1.5, .8, length(hp - vec2(9., 5.))) * step(fw, .9);
    } else {
      col *= .94 + .16 * n(p * .09 + vSeed * 17.);
      shi = .10;
    }
    N = rough(N, vW, grain * 3. + n(p * 1.4) * .7, smoothstep(3., .4, fw) * .9);
    if (vNl.z < .5 && localZ > wallHeight - 4.) {
      vec2 ice = vec2(p.x * 3.2, vSeed * 40.);
#ifdef FAR_COLOR
      float ic = noiseGrad(ice, vec2(dx.x * 3.2, 0.), vec2(dy.x * 3.2, 0.));
#else
      float ic = n(ice);
#endif
      if (localZ > wallHeight - 1.2 - 3. * ic)
        col = mix(col, vec3(.72, .74, .77), .75);
    }
    if (vNl.z < .5) {
      vec2 g = vec2(p.x / 15., p.y / 21.), id = floor(g), f = fract(g);
      float grp = hs(floor(g / vec2(9., 4.)) + 5.), h = hs(id + 2.);
      float on = step(.955, grp) * step(.45, h);
      float a = smoothstep(.0, .12, min(f.x - .25, .75 - f.x)) *
                smoothstep(0., .12, min(f.y - .3, .62 - f.y));
      float fade = clamp(3. - fw * .22, 0., 1.);
      vec3 lc = h > .90 ? vec3(1., .20, .10) : vec3(.62, .60, .55);
      em += lc * on * mix(.14, a, fade) * (h > .90 ? 1.1 : .55);
    } else {
      uint band = roofBand();
      col *= band == 5u ? 1.35 : band == 6u ? .6 : 1.;
      float sn = smoothstep(.10, .95, n(vW.xy * .10 + vSeed * 50.) * .8 + n(vW.xy * .7) * .2);
      col = mix(col, vec3(.70, .71, .73), sn * .55 * smoothstep(-2600., 0., vW.z));
    }
  }
#ifndef FAR_COLOR
  else if (vM > 1.5 && vM < 2.5) {
    if (vNl.z > .5) {
      vec2 p = vW.xy, m = p / uWorld;
      vec4 k = texture(uMask, m);
      vec4 dc = texture(uDecal, m), d2 = texture(uDecal, (p + 3.) / uWorld);
      float g = n(p * .9) * .6 + n(p * 4.) * .4;
      float a = n(p * .22) * .62 + n(p * .8 + 31.) * .26 + n(p * 3.1 + 77.) * .12,
            b = n((p + 5.) * .22) * .62 + n((p + 5.) * .8 + 31.) * .26 +
                n((p + 5.) * 3.1 + 77.) * .12;
      vec3 snow = mix(vec3(.60, .61, .64), vec3(.84, .85, .87), smoothstep(.25, .75, a)) +
                  clamp((a - b) * 1.4, -.12, .12);
      vec3 road = vec3(.30, .305, .32) + g * .08;
      road = mix(road, vec3(.66, .67, .68), k.g * .7 * step(.42, g));
      vec2 S = vec2(196., 148.);
      vec2 c = p / S;
      float h0 = hs(floor(c));
      if (h0 > .62)
        S.y *= .5;
      else if (h0 < .2)
        S.x *= .5;
      c = p / S;
      vec2 f = fract(c);
      vec2 q = min(f, 1. - f) * S;
      float s = min(q.x, q.y);
      vec3 pl = vec3(.43, .435, .45) * (.88 + .24 * g) * (.92 + .16 * hs(floor(c) + S));
      pl *= .70 + .30 * smoothstep(.5, 1.6, s);
      if (h0 > .62 && h0 < .70)
        pl *= .80 + .20 * step(.4, fract(p.x / 9.));
      pl *= .8 + .2 * smoothstep(1., 2., length(q - 7.));
      float cover = smoothstep(.50, .76, a + (1. - k.r) * .9) * .9;
      col = mix(road, snow, cover);
      float dust = smoothstep(.36, .80, n(p * .13 + 9.) * .62 + n(p * .8) * .38);
      col = mix(col, mix(pl, snow, dust * .5), k.b);
      col = mix(col, col * .62, clamp(dc.g * 1.3, 0., .85));
      col += (dc.g - d2.g) * .3;
      float ml = smoothstep(.03, .24, dc.r + (n(p * 2.2) - .5) * .22 * step(.008, dc.r));
      vec3 wetc = mix(road, pl, .5) * (.52 + .2 * g);
      col = mix(col, wetc, ml * .9);
      col += vec3(.07) * smoothstep(.0, .04, dc.r) * (1. - smoothstep(.04, .12, dc.r)) * cover;
      col = mix(col, vec3(.13, .125, .12) + g * .05,
                clamp((dc.r - .30) * 1.7 + (n(p * 3.) - .5) * .5 * step(.3, dc.r), 0., .85));
      float ed = min(vSz.x * .5 - abs(vL.x), vSz.y * .5 - abs(vL.y));
      if (vSeed > .5) {
        if (ed < 3.)
          col = col * 1.3 + .05;
        else if (ed < 9.)
          col *= .62;
        else if (ed < 11.)
          col *= 1.15;
      }
      N = rough(N, vW, (a * 7. + n(p * 2.4) * .8) * cover, .85);
      shi = .05 + .10 * cover + .5 * smoothstep(.05, .3, dc.r) * (1. - smoothstep(.35, .6, dc.r));
      shp = mix(60., 14., cover);
      col += vec3(.30) * cover * step(.992, hs(floor(p * 1.6))) * smoothstep(1.2, .3, fwidth(p.x));
      float stain = scars().g;
      float gs =
          stain + ((n(p * 2.6) - .5) * .75 + (n(p * 9.) - .5) * .35) * smoothstep(.02, .25, stain);
      col *= 1. - .56 * smoothstep(.2, 1., gs);
      col += vec3(.10) * smoothstep(.10, .2, gs) * (1. - smoothstep(.2, .34, gs));
    } else {
      vec2 p = abs(vNl.x) > .5 ? vec2(vW.y, vW.z) : vec2(vW.x, vW.z);
      vec2 k = skin(p * 2.4, fwidth(p.x) * 2.4 + .5);
      col = vC * .7 * (1. + k.x) * k.y;
    }
  } else if (vM > 4.5) {
    // 近くで見る床と壁。人の背丈の板、錆の筋、踏まれて光る所
    bool top = vNl.z > .5;
    vec2 p = top ? vW.xy : abs(vNl.x) > .5 ? vec2(vW.y, vW.z) : vec2(vW.x, vW.z);
    vec2 S = top ? vec2(18., 11.) : vec2(15., 9.);
    vec2 c = p / S;
    c.x += .5 * mod(floor(c.y), 2.);
    vec2 id = floor(c), f = fract(c), q = min(f, 1. - f) * S;
    float s = min(q.x, q.y), h = hs(id + 3.);
    float g = n(p * 7.) * .55 + n(p * 2.1 + 9.) * .45, gr = n(p * 3.1 + vSeed * 70.),
          fw = max(fwidth(p.x), fwidth(p.y));
    col = vC * (.78 + .34 * g) * mix(.84 + .30 * h, .97, clamp(fw * 1.4 - .5, 0., .8));
    col *= mix(1., .52 + .48 * smoothstep(.10, .34 + fw, s), clamp(1.6 - fw * 1.2, 0., 1.));
    col *= 1. + .28 * smoothstep(.34, .5, s) * (1. - smoothstep(.5, .85, s)) * step(fw, .5);
    if (top) {
      float farK = clamp(fw * 1.5 - .6, 0., 1.);
      float b = length(q - 1.35);
      col *= 1. - .45 * (1. - smoothstep(.22, .42 + fw * .5, b)) * step(fw, .45);
      if (h > .80)
        col *= mix(.62 + .38 * step(.38, fract(p.x / 1.55)), .86, clamp(fw * 2.2 - .4, 0., 1.));
      col *= mix(.86 + .24 * smoothstep(.35, .62, gr), .86 + .2 * n(p * .35), farK);
      col = mix(col, vC * .55, smoothstep(.62, .82, n(p * 1.3 + 40.)) * .4 * (1. - farK));
    } else {
      float st = n(vec2(p.x * 5.5, p.y * .45) + vSeed * 33.);
      col = mix(col, vec3(.30, .20, .15) * (.6 + .6 * g), smoothstep(.56, .82, st) * .34);
      col *= .68 + .32 * smoothstep(0., 9., vL.z);
      if (h > .88)
        col *= mix(.72 + .28 * step(.4, fract(p.y / 1.3)), .89, clamp(fw * 2.2 - .4, 0., 1.));
    }
    shi = .35 * (.4 + g);
    shp = 30.;
    N = rough(N, vW, g * .5, step(fw, .7) * .6);
    float ed = top ? min(vSz.x * .5 - abs(vL.x), vSz.y * .5 - abs(vL.y)) : min(vL.z, vSz.z - vL.z);
    if (ed < .32)
      col = col * 1.3 + .02;
  } else if (vM < .5) {
    vec3 q = vSz * .5 - abs(vec3(vL.xy, vL.z - vSz.z * .5));
    float ed = abs(vNl.z) > .5 ? min(q.x, q.y) : abs(vNl.x) > .5 ? min(q.y, q.z) : min(q.x, q.z);
    float g = n(vL.xy * 11. + vL.z * 7. + vSeed * 60.);
    col *= .84 + .32 * g;
    shi = .55 * (.45 + g);
    shp = 34.;
    if (ed < .55)
      col = col * 1.35 + .05;
    else if (ed < 1.1)
      col *= .72;
  }
#endif
  else {
    col *= .75 + .5 * n(vW.xy * 5. + localZ * 3.);
  }
  {
    float sh = flat0 > .5 ? 0. : sunlit(vW + vN * 2.4), nl = max(0., dot(N, SL));
    dif = flat0 > .5
              ? .5
              : .36 + .12 * max(0., N.y) + .06 * max(0., -N.x) + .72 * nl * mix(.13, 1., sh);
    vec3 H = normalize(SL + VV);
    col +=
        vec3(.92, .96, 1.) * shi * pow(max(0., dot(N, H)), shp) * mix(.12, 1., sh) * (.35 + col);
  }
  em += vC * max(vE, 0.);
  if (vE < 0.) {
    col = mix(col, vec3(1.), -vE);
    dif = mix(dif, 1.5, -vE);
  }
  o = vec4(col * dif, vMk > .5 ? .5 : 1.);
  e = vec4(em, 1.);
}
`;

export const boxFragment =
  HEAD +
  boxInputs +
  roofBand +
  surface +
  clipping +
  LIGHTING +
  material +
  `
void main() {
  shadeBox(vL.z, vSz.z);
}
`;
export const farFragment =
  HEAD + "#define FAR_COLOR\n" + visibleSurface + surface + LIGHTING + material;
