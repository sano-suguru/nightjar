export const road = `
uniform sampler2D uMask, uDecal;
float roadNoise(vec2 p, float level, float scale, float offset) {
  return textureLod(uNoise, (p * scale + offset) / 256., level + log2(scale)).r;
}
vec3 paving(vec2 p, float g) {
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
  return pl;
}
void main() {
  vec3 view = toEye();
  if (dot(vN, view) < 0.) {
    outputColor(vC * .35, vec3(0.), .5);
    return;
  }
  vec3 col, N = vN;
  float shi = 0., shp = 24.;
  if (vNl.z > .5) {
    vec2 p = vW.xy, m = p / uWorld;
    vec2 footprint = fwidth(p);
    float level = log2(max(footprint.x, footprint.y));
    vec4 k = texture(uMask, m);
    vec2 dc = texture(uDecal, m).rg;
    float track = texture(uDecal, (p + 3.) / uWorld).g;
    float g = n(p * .9) * .6 + n(p * 4.) * .4;
    float a = n(p * .22) * .62 + n(p * .8 + 31.) * .26 + n(p * 3.1 + 77.) * .12,
          b = n((p + 5.) * .22) * .62 + n((p + 5.) * .8 + 31.) * .26 +
              n((p + 5.) * 3.1 + 77.) * .12;
    vec3 snow = mix(vec3(.60, .61, .64), vec3(.84, .85, .87), smoothstep(.25, .75, a)) +
                clamp((a - b) * 1.4, -.12, .12);
    vec3 road = vec3(.30, .305, .32) + g * .08;
    road = mix(road, vec3(.66, .67, .68), k.g * .7 * step(.42, g));
    float cover = smoothstep(.50, .76, a + (1. - k.r) * .9) * .9;
    col = mix(road, snow, cover);
    vec3 pl = k.b > 0. || dc.r > 0. ? paving(p, g) : vec3(0.);
    if (k.b > 0.) {
      float dust = roadNoise(p, level, .13, 9.) * .62 + roadNoise(p, level, .8, 0.) * .38;
      dust = smoothstep(.36, .80, dust);
      col = mix(col, mix(pl, snow, dust * .5), k.b);
    }
    col = mix(col, col * .62, clamp(dc.g * 1.3, 0., .85));
    col += (dc.g - track) * .3;
    if (dc.r > 0.) {
      float noise = roadNoise(p, level, 2.2, 0.);
      float ml = smoothstep(.03, .24, dc.r + (noise - .5) * .22 * step(.008, dc.r));
      vec3 wetc = mix(road, pl, .5) * (.52 + .2 * g);
      col = mix(col, wetc, ml * .9);
      col += vec3(.07) * smoothstep(.0, .04, dc.r) * (1. - smoothstep(.04, .12, dc.r)) * cover;
      float burn = roadNoise(p, level, 3., 0.);
      col = mix(col, vec3(.13, .125, .12) + g * .05,
                clamp((dc.r - .30) * 1.7 + (burn - .5) * .5 * step(.3, dc.r), 0., .85));
    }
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
    col += vec3(.30) * cover * step(.992, hs(floor(p * 1.6))) * smoothstep(1.2, .3, footprint.x);
    float stain = scars().g;
    if (stain > .02) {
      float grain = (roadNoise(p, level, 2.6, 0.) - .5) * .75 +
                    (roadNoise(p, level, 9., 0.) - .5) * .35;
      float gs = stain + grain * smoothstep(.02, .25, stain);
      col *= 1. - .56 * smoothstep(.2, 1., gs);
      col += vec3(.10) * smoothstep(.10, .2, gs) * (1. - smoothstep(.2, .34, gs));
    }
  } else {
    vec2 p = abs(vNl.x) > .5 ? vec2(vW.y, vW.z) : vec2(vW.x, vW.z);
    vec2 k = skin(p * 2.4, fwidth(p.x) * 2.4 + .5);
    col = vC * .7 * (1. + k.x) * k.y;
  }
  lightBox(col, vec3(0.), N, view, shi, shp);
}
`;
