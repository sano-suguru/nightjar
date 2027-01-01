export const CAMERA_HEIGHT = 1100;
const DEPTH_A = -0.7283,
  DEPTH_B = 1.0809; // 奥行きの割り当て(高さ+700 から -8800 まで)
export const NEAR_HEIGHT = CAMERA_HEIGHT * (1 + DEPTH_A / (1 + DEPTH_B));
export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uCam, uS;
uniform float uTilt;
`;
export const PROJECTION = `
vec4 proj(vec3 p) {
  float w = 1. - p.z / ${CAMERA_HEIGHT}.;
  vec2 q = p.xy - uCam;
  q.y -= p.z * uTilt;
  return vec4(q.x * uS.x, -q.y * uS.y, ${DEPTH_A} + ${DEPTH_B} * w, w);
}
`;
export const UNPROJECT = `
vec3 unproject(vec2 uv, float depth, out vec2 q, out float w) {
  w = ${DEPTH_A} / (depth * 2. - 1. - ${DEPTH_B});
  float z = ${CAMERA_HEIGHT}. * (1. - w);
  q = (uv * 2. - 1.) / uS * vec2(1., -1.);
  return vec3(uCam + q * w + vec2(0., z * uTilt), z);
}
`;
/** 影の落ちる向き。高さ1につき床の上でずれる量 */
export const SUN = "vec2(.5,.36)",
  SHADOW_HEIGHT = 900;
export const AXLE = `
uniform vec4 uAx;
uniform vec2 uRo;
vec3 axle(vec3 w) {
  if (uRo.y == 0.)
    return w;
  vec2 P = vec2(-uAx.w, uAx.z);
  float q = dot(w.xy - uAx.xy, P), h = w.z - uRo.x, c = cos(uRo.y), s = sin(uRo.y),
        k = q * c - h * s;
  return vec3(w.xy + P * (k - q), uRo.x + q * s + h * c);
}
`;

export const LIGHTING = `
uniform highp sampler2DShadow uShd;
uniform vec3 uSh;
uniform float uTx;
float sunlit(vec3 P) {
  vec2 q = (P.xy + ${SUN} * P.z - uSh.xy) * uSh.z * .5 + .5;
  if (q.x < .002 || q.y < .002 || q.x > .998 || q.y > .998 || P.z < -850.)
    return 1.;
  float d = .5 - P.z / ${SHADOW_HEIGHT * 2}. - .0009;
  vec2 t = vec2(uTx, 0.);
  return (texture(uShd, vec3(q + t.xy * .9 + t.yx * .4, d)) +
          texture(uShd, vec3(q - t.xy * .4 + t.yx * .9, d)) +
          texture(uShd, vec3(q - t.xy * .9 - t.yx * .4, d)) +
          texture(uShd, vec3(q + t.xy * .4 - t.yx * .9, d))) *
         .25;
}

vec3 rough(vec3 N, vec3 P, float h, float k) {
  vec3 dx = dFdx(P), dy = dFdy(P), a = cross(dy, N), b = cross(N, dx);
  float t = dot(dx, a);
  vec3 g = sign(t) * (dFdx(h) * a + dFdy(h) * b);
  return normalize(abs(t) * N - g * k + N * 1e-6);
}
`;
export const CUTS = `
const float cutHeight = 22.;
uniform vec4 uCut[4];
uniform vec2 uCutT[4];
// 一線の軸からの距離。軸より上は溝として開く
float cutD(vec3 p, int i) {
  vec2 a = uCut[i].xy, d = uCut[i].zw, r = p.xy - a;
  float f = dot(r, d);
  if (f < 0. || uCutT[i].x < 0.)
    return 1e5;
  float s = abs(r.x * d.y - r.y * d.x);
  return p.z > cutHeight ? s : length(vec2(s, p.z - cutHeight));
}
`;
