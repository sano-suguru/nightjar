import { HEAD, CAMERA_HEIGHT, UNPROJECT } from "./common";

export const screenVertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}
`;
export const blurFragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uD;
void main() {
  vec3 c = texture(uTex, uv).rgb * .227;
  c += (texture(uTex, uv + uD * 1.38).rgb + texture(uTex, uv - uD * 1.38).rgb) * .316;
  c += (texture(uTex, uv + uD * 3.23).rgb + texture(uTex, uv - uD * 3.23).rgb) * .0703;
  o = vec4(c, 1.);
}
`;
const hash = `
float hs(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
`;
export const snowVertex =
  HEAD +
  hash +
  `
uniform float uStorm, uT;
uniform vec4 uFlake;
uniform vec3 uGrid;
uniform vec2 uRes;
out vec2 vCorner;
void main() {
  int columns = int(uGrid.x), index = gl_VertexID / 3;
  float shift = uT * uFlake.y;
  vec2 origin = (vec2(uCam.x, -uCam.y) * .0011 * uGrid.y + uGrid.z) / uFlake.x +
                vec2(shift * (.35 + uStorm * 1.4), -shift);
  vec2 cell = floor(origin) + vec2(index % columns, index / columns);
  if (hs(cell) < 1. - .30 - .32 * uStorm) {
    gl_Position = vec4(2., 2., 0., 1.);
    return;
  }
  int j = gl_VertexID % 3;
  vCorner = vec2(j == 1 ? 3. : -1., j == 2 ? 3. : -1.);
  vec2 offset = (vec2(hs(cell + 7.), hs(cell + 13.)) - .5) * .7;
  vec2 radius = uFlake.z / vec2(1., 1. - uStorm * .35);
  vec2 p = (cell - origin + .5 + offset + radius * vCorner) * uFlake.x;
  gl_Position = vec4(p * uRes.y / uRes * 2. - 1., 0., 1.);
}
`;
export const snowFragment =
  HEAD +
  `
uniform vec4 uFlake;
in vec2 vCorner;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 e;
void main() {
  float intensity = (1. - smoothstep(.3, 1., length(vCorner))) * uFlake.w;
  o = vec4(0.);
  e = vec4(0., 0., 0., .5 * intensity);
}
`;
export const compositeFragment =
  HEAD +
  UNPROJECT +
  hash +
  `
in vec2 uv;
out vec4 o;
uniform sampler2D uCol, uEm, uDep, uLight, uBloom, uBloom2, uNoise;
uniform float uT, uHurt, uDim, uSpeed, uStorm, uSnow, uHaze;
uniform vec3 uAmb;
uniform vec4 uBeam[3], uOutline;
uniform float uBeamNear;
uniform vec2 uRes;
vec3 fogc(float z) {
  return (uAmb * .85 + .32) *
         mix(vec3(.15, .156, .165), vec3(.72, .74, .76), pow(smoothstep(0., 5600., -z), .72));
}
void main() {
  vec2 px = 1. / uRes;
  float dz = texture(uDep, uv).r;
  vec2 q;
  float w;
  vec3 W = unproject(uv, dz, q, w);
  float z = W.z;
  vec4 a4 = texture(uCol, uv);
  vec3 a = a4.rgb;
  float me = 1. - smoothstep(.62, .93, a4.a);
  vec2 cc = uv - .5;
  vec2 ab = cc * (dot(cc, cc) * .006 + uSpeed * .0022);
  vec4 center = texture(uEm, uv);
  vec3 em = vec3(texture(uEm, uv + ab).r, center.g, texture(uEm, uv - ab).b);
  vec3 l = texture(uLight, uv).rgb * 2.;
  l /= 1. + l * .9;
  l *= exp(min(z, 0.) / 300.) * (1. - .35 * me);
  vec3 bl = texture(uBloom, uv).rgb + texture(uBloom2, uv).rgb * 1.5;
  bl /= 1. + bl * .8;
  bl *= 1. - .7 * me;
  em *= 1. - .35 * me;
  vec3 amb = uAmb * mix(1., .62, smoothstep(0., 900., -z));
  float bs = 0.;
  vec3 beams = vec3(0.);
  if (w >= uBeamNear) {
    // 光の柱(視線と円柱の交わりの長さ)
    vec2 p0 = uCam + vec2(0., ${CAMERA_HEIGHT}. * uTilt), dd = q - vec2(0., ${CAMERA_HEIGHT}. * uTilt);
    float A = dot(dd, dd) + 1e-3;
    for (int i = 0; i < 3; i++) {
      vec4 b = uBeam[i];
      if (b.w <= 0.)
        break;
      bs += b.w * (1. - smoothstep(b.z * .72, b.z, length(W.xy - b.xy))) * step(-7000., z);
      vec2 r = p0 - b.xy;
      float B = dot(r, dd), C = dot(r, r) - b.z * b.z, h = B * B - A * C;
      if (h <= 0.)
        continue;
      h = sqrt(h);
      float w0 = max((-B - h) / A, .3), w1 = min((-B + h) / A, min(w, 8.));
      if (w1 <= w0)
        continue;
      float L = (w1 - w0) * ${CAMERA_HEIGHT}., mc = dot(r, r) - B * B / A,
            ed = 1. - clamp(mc / (b.z * b.z), 0., 1.);
      float wm = (w0 + w1) * .5;
      vec2 pm = p0 + dd * wm - b.xy;
      float st = .62 + .55 * texture(uNoise, vec2(atan(pm.y, pm.x) * .32, uT * .004)).r;
      beams += vec3(.90, .92, .94) * b.w * (1. - exp(-L / 1000.)) * ed * st * .95;
    }
  }
  vec3 x = a * (1. + .35 * me) * (amb + l + vec3(1., .99, .97) * bs * .46);
  // 墨の線: 平面では0になる奥行きの2階差分
  float u = 2. / (uS.y * uRes.y), dl = texture(uDep, uv - vec2(px.x, 0.)).r,
        dr = texture(uDep, uv + vec2(px.x, 0.)).r, du = texture(uDep, uv + vec2(0., px.y)).r,
        dn = texture(uDep, uv - vec2(0., px.y)).r;
  float lap = abs(dl + dr - 2. * dz) + abs(du + dn - 2. * dz), th = .00022 * u * w;
  float glowFade = exp(min(z, 0.) / 5200.), fade = glowFade * glowFade;
  float ink = smoothstep(th, th * 4., lap) * fade;
  x *= 1. - .62 * ink;
  x += em * glowFade;
  if (z < -60.) {
    float f = 1. - exp((z + 60.) * (1. + uHaze * 1.6) / 2100.);
    x = mix(x,
            fogc(z * (1. + uHaze * 1.3)) * mix(vec3(1.), vec3(1.16, 1.06, .95), uHaze) +
                em * uHaze * fade * .9,
            f);
    // 霧は層ごとに縮尺が一定。遮蔽物の境界でも隣の画素に依存せずに縮小率を求める。
    vec2 footprint = 2. * vec2(textureSize(uNoise, 0)) / (uS * uRes);
    float texels = max(footprint.x, footprint.y);
    const float detail = 2.7;
    for (int i = 0; i < 4; i++) {
      float zi = i == 0 ? -230. : i == 1 ? -760. : i == 2 ? -1700. : -3400.;
      if (z > zi)
        break;
      float wi = 1. - zi / ${CAMERA_HEIGHT}.;
      vec2 p = uCam + q * wi + vec2(0., zi * uTilt);
      float s = 700. + float(i) * 900.;
      float level = log2(texels * wi / s);
      vec2 cloud = p / s + vec2(uT * .006, float(i) * .37), edge = p / s * detail - vec2(uT * .009, 0.);
      float m = textureLod(uNoise, cloud, level).g * .62 +
                textureLod(uNoise, edge, level + log2(detail)).r * .38;
      m = smoothstep(.46, .86, m) * (.30 + .07 * float(i));
      x = mix(x, fogc(zi * 1.7) * 1.25 + vec3(.022, .024, .027), m);
    }
  }
  x += beams;
  x += bl * .8;
  if (z > -3. && z < 3.) {
    vec2 p = W.xy;
    float wet = .10 + .6 * smoothstep(.50, .86, texture(uNoise, (p * .21 + 40.) / 256.).r);
    vec3 rf = texture(uBloom, uv + vec2((texture(uNoise, p / 60.).r - .5) * .012, .030)).rgb +
              texture(uEm, uv + vec2((texture(uNoise, p / 40.).g - .5) * .010, .022)).rgb * .8;
    x += rf * wet * .9;
  }
  if (all(lessThanEqual(abs(uv - uOutline.xy), uOutline.zw + 2. * px))) {
    float nb = min(
        min(texture(uCol, uv + vec2(px.x * 1.5, 0.)).a, texture(uCol, uv - vec2(px.x * 1.5, 0.)).a),
        min(texture(uCol, uv + vec2(0., px.y * 1.5)).a, texture(uCol, uv - vec2(0., px.y * 1.5)).a));
    x = mix(x, vec3(.02, .03, .04), (1. - smoothstep(.62, .93, nb)) * (1. - me) * .85);
  }
  if (uSnow > 0.) {
    if (z > -60.) {
      vec2 fw = uCam + q;
      float fg = texture(uNoise, (fw * .55 + vec2(uT * 26., -uT * 9.)) / 900.).g * .6 +
                 texture(uNoise, (fw + vec2(uT * 60., -uT * 18.)) / 520.).r * .4;
      fg = smoothstep(.38, .9, fg) * (.08 + .36 * uStorm);
      x = mix(x, uAmb * .86, fg * uSnow);
    }
    x += (1. - center.a) * 2. * (uAmb * .62 + l * .25) * uSnow;
  }
  x *= 1. - dot(cc, cc) * .95;
  x += vec3(.55, .03, .02) * uHurt * .42 * smoothstep(.34, .7, dot(cc, cc) * 1.6);
  x = max(x, 0.);
  x = min(x, 1. - exp(-x * 2.1) * .60);
  x = mix(x, x * x * (3. - 2. * x), .45);
  x += (hs(uv * 913. + fract(uT)) - .5) * .04;
  o = vec4(x * (1. - uDim), 1.);
}
`;
