import { CUT_R } from "../../core/geometry";
import { TRACK_GRID } from "../tracks";
import { HEAD, PROJECTION, CUTS } from "./common";

export const glyphVertex =
  HEAD +
  PROJECTION +
  `
layout(location = 0) in vec2 aP;
layout(location = 2) in vec4 i0;
layout(location = 3) in vec4 i1;
layout(location = 4) in vec4 i2;
layout(location = 5) in vec4 i3;
out vec2 vU, vQ;
flat out vec4 vC;
flat out float vWn;
out vec3 vW;
void main() {
  vec2 q = aP * .5;
  vU = mix(i1.xy, i1.zw, aP * .5 + .5);
  vec3 w;
  if (i3.y < .5) {
    float c = cos(i3.x), s = sin(i3.x);
    vec2 r = vec2(q.x * i0.w, q.y * i3.z);
    w = vec3(i0.xy + vec2(r.x * c - r.y * s, r.x * s + r.y * c), i0.z);
  } else
    w = vec3(i0.x + q.x * i0.w, i0.y, i0.z - q.y * i3.z);
  vC = i2;
  vWn = i3.w;
  vW = w;
  vQ = aP;
  gl_Position = proj(w);
  gl_Position.z -= .0006 * gl_Position.w;
}
`;
export const glyphFragment =
  HEAD +
  CUTS +
  `
in vec2 vU, vQ;
flat in vec4 vC;
flat in float vWn;
in vec3 vW;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 e;
uniform sampler2D uAtl, uNoise;
void main() {
  float a = texture(uAtl, vU).a;
  if (vW.z > 1.)
    for (int i = 0; i < 4; i++)
      if (uCutT[i].x >= 0. && cutD(vW, i) < ${CUT_R}.)
        discard;
  if (vWn > 0.)
    a *= smoothstep(vWn - .25, vWn + .12,
                    texture(uNoise, vW.xy / 70.).r * .6 + texture(uNoise, vW.xy / 19.).r * .4);
  float em = max(vC.a, 0.);
  o = vec4(vC.rgb * a * (em > 0. ? .5 : .8), a);
  e = vec4(vC.rgb * em * a, a * (em > 0. ? 0. : 1.));
}
`;
export const spriteVertex =
  HEAD +
  PROJECTION +
  `
layout(location = 0) in vec2 aP;
layout(location = 2) in vec4 i0;
layout(location = 3) in vec4 i1;
layout(location = 4) in vec4 i2;
out vec2 vP;
flat out vec4 vC;
flat out float vK, vSd, vAs;
void main() {
  vP = aP;
  vC = i2;
  vK = i1.z;
  vSd = i1.w;
  float L = i0.w, W = i1.x;
  vAs = L / max(W, .01);
  vec4 c = proj(i0.xyz);
  float a = i1.y;
  vec2 q = vec2(aP.x * L, aP.y * W);
  vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  c.xy += vec2(r.x * uS.x, -r.y * uS.y);
  c.z -= .012 * c.w;
  gl_Position = c;
}
`;
export const spriteFragment =
  HEAD +
  `
in vec2 vP;
flat in vec4 vC;
flat in float vK, vSd, vAs;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 e;
uniform sampler2D uNoise;
uniform vec4 uP;
float nz(vec2 p) {
  return texture(uNoise, p).r * .52 + texture(uNoise, p * 2.3 + .31).g * .30 +
         texture(uNoise, p * 5.1 + .77).r * .18;
}
void main() {
  float d = length(vP);
  // 火の塊。r:経過 g:熱 b:煤の濃さ。縁が千切れ、内側だけが燃え残る
  if (vK > 5.5 && vK < 6.5) {
    float T = vC.r;
    vec2 u = vP * (.15 - .045 * T) + vSd * 7.3;
    vec2 w = vec2(nz(u * 1.7 + .1), nz(u * 1.7 + .6)) - .5;
    float m = nz(u + w * .16 - vec2(0., T * .03)), m2 = nz(u * 2.1 + w * .22 + .4);
    float body = 1. - d * (.92 + .25 * T) + (m - .5) * 1.9;
    float dn = smoothstep(.12 + .30 * T * T, .46 + .22 * T, body) * vC.a;
    if (dn < .004)
      discard;
    float lit =
        clamp(.5 + (nz(u + w * .16 + vec2(.012, .012)) - m) * 6. + (-vP.x - vP.y) * .16, 0., 1.);
    float heat = clamp((body - .2) * 1.15 + (m2 - .5) * 1.5 + .55 - T * 2.1, 0., 1.) * vC.g;
    vec3 so = mix(vec3(.035, .034, .036), vec3(.20, .195, .19), lit) * mix(1.6, .85, vC.b);
    vec3 fi = mix(vec3(.55, .06, .01), vec3(1., .42, .08), smoothstep(.05, .5, heat));
    fi = mix(fi, vec3(1., .82, .55), smoothstep(.62, 1., heat));
    float g = smoothstep(.02, .45, heat);
    o = vec4(so * (1. - g * .8) * dn, dn);
    e = vec4(fi * g * (.50 + heat * 1.15) * dn, dn);
    return;
  }
  // 吹き上がる雪と粉塵。光の来る側が明るい
  if (vK > 6.5) {
    vec2 u = vP * .13 + vSd * 5.1;
    float m = nz(u), a = smoothstep(.10, .62, 1. - d + (m - .5) * 1.7) * vC.a;
    if (a < .004)
      discard;
    float l = clamp(.5 + (nz(u + vec2(.011, .011)) - m) * 5. - (vP.x + vP.y) * .2, 0., 1.);
    o = vec4(vC.rgb * (.55 + .75 * l) * a, a);
    e = vec4(0., 0., 0., a);
    return;
  }
  if (vK < .5) {
    float by = mix(.16, 1., smoothstep(.35, 1.1, length(gl_FragCoord.xy - uP.xy) / uP.z));
    float n =
        texture(uNoise, vP * .16 + vSd).r * .65 + texture(uNoise, vP * .5 + vSd * 3.).g * .35;
    float a = smoothstep(1., .15, d + (n - .5) * .9) * vC.a * by;
    {
      float n2 = texture(uNoise, (vP + .09) * .16 + vSd).r * .65 +
                 texture(uNoise, (vP + .09) * .5 + vSd * 3.).g * .35;
      n = clamp(.5 + (n2 - n) * 3.2 - (vP.x + vP.y) * .14, 0., 1.);
    }
    o = vec4(vC.rgb * (.62 + .72 * n) * a, a);
    e = vec4(0., 0., 0., a);
  } else if (vK < 1.5) {
    float a = max(0., 1. - d);
    a *= a;
    o = vec4(0.);
    e = vec4(vC.rgb * a * vC.a, 0.);
  } else if (vK < 2.5) {
    vec2 q = vec2(max(0., abs(vP.x) * vAs - (vAs - 1.)), vP.y);
    float f = length(q);
    float a = smoothstep(1., .2, f) * (.3 + .7 * smoothstep(-1., .9, vP.x));
    o = vec4(0.);
    e = vec4((vC.rgb + pow(max(0., 1. - f), 3.) * .7) * a * vC.a, 0.);
  } else if (vK < 3.5) {
    float a = smoothstep(.86, .965, d) * smoothstep(1., .975, d);
    o = vec4(0.);
    e = vec4(vC.rgb * a * vC.a, 0.);
  } else if (vK < 4.5) {
    o = vec4(vC.rgb * vC.a, vC.a);
    e = vec4(0., 0., 0., vC.a);
  } else {
    float f = abs(vP.y);
    float a = smoothstep(1., .0, f);
    e = vec4((vC.rgb * a + pow(a, 6.)) * vC.a, 0.);
    o = vec4(0.);
  }
}
`;
export const lightVertex =
  HEAD +
  PROJECTION +
  `
layout(location = 0) in vec2 aP;
layout(location = 2) in vec4 i0;
layout(location = 3) in vec4 i1;
out vec2 vP;
flat out vec3 vC;
void main() {
  vP = aP;
  vC = i1.rgb;
  vec4 c = proj(i0.xyz);
  c.xy += vec2(aP.x * i0.w * uS.x, -aP.y * i0.w * uS.y);
  c.z = 0.;
  gl_Position = c;
}
`;
export const lightFragment =
  HEAD +
  `
in vec2 vP;
flat in vec3 vC;
out vec4 o;
void main() {
  float d = max(0., 1. - dot(vP, vP));
  o = vec4(vC * d * d * .5, 1.);
}
`;
export const decalVertex = `#version 300 es
layout(location = 0) in vec2 aP;
layout(location = 2) in vec4 i0;
layout(location = 3) in vec4 i1;
uniform vec2 uWorld;
uniform float uFade;
out vec2 vP;
flat out vec2 vA;
out vec2 vG;
void main() {
  vG = i0.xy;
  if (uFade > 0.) {
    vP = vec2(0.);
    vA = vec2(0., uFade);
    gl_Position = vec4((i0.xy + .5 + .5 * aP) * (2. / ${TRACK_GRID}.) - 1., 0., 1.);
    return;
  }
  vP = aP;
  vA = i1.yz;
  vec2 q = aP * i0.zw;
  float a = i1.x;
  vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  gl_Position = vec4((i0.xy + r) / uWorld * 2. - 1., 0., 1.);
}
`;
export const decalFragment = `#version 300 es
precision highp float;
in vec2 vP;
flat in vec2 vA;
out vec4 o;
uniform sampler2D uNoise;
in vec2 vG;
void main() {
  float t = step(max(abs(vP.x), abs(vP.y)), .95);
  float d = length(vP);
  if (vA.x < .2) {
    o = vec4(vA.x * smoothstep(1., .25, d), vA.y * t, 0., 0.);
    return;
  }
  float an = atan(vP.y, vP.x);
  vec2 c = vec2(cos(an), sin(an));
  float ray = texture(uNoise, c * .23 + vG * .0137).r,
        fine = texture(uNoise, c * .9 + vG * .021).g,
        blot = texture(uNoise, vP * .21 + vG * .011).r;
  float rr = .34 + .95 * pow(ray, 1.6) + .30 * (fine - .5);
  float s = smoothstep(rr, rr * .22, d + (blot - .5) * .42) * smoothstep(1., .86, d);
  o = vec4(vA.x * s, vA.y * t, 0., 0.);
}
`;
