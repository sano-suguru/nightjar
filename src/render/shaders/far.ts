import { BOXES_PER_ROW, MATERIAL_TEXELS } from "../far";
import { CAMERA_HEIGHT, UNPROJECT } from "./common";

// R16UI の 0 は遠景なし。下位 3 ビットで側面 (1〜4) と天面の縁・中央 (5〜7) を区別する。
export const roofBand = `
uint roofBand() {
  vec2 inset = vSz.xy * .5 - abs(vL.xy);
  float d = min(inset.x, inset.y);
  return d < 5. ? 5u : d < 11. ? 6u : 7u;
}
`;

export const faceOutput =
  roofBand +
  `
flat in uint vFace;
layout(location = 0) out uint face;
void writeFace() {
  face = (vFace & 7u) == 0u ? vFace | roofBand() : vFace;
}
`;

export const visibleSurface =
  UNPROJECT +
  `
uniform highp usampler2D uFaces;
uniform sampler2D uMaterials, uDep;
vec3 vW, vN, vC, vNl;
float vM, vE, vSeed, vMk;
vec2 finish;
vec3 worldDx, worldDy;
uint side;

uint roofBand() {
  return side;
}

void shadeBox(float localZ, float wallHeight);
void shadeVisible(ivec2 at, uint face) {
  side = face & 7u;
  int index = int(side), box = int(face >> 3);
  ivec2 pos = ivec2(box % ${BOXES_PER_ROW} * ${MATERIAL_TEXELS}, box / ${BOXES_PER_ROW});
  vec4 pose = texelFetch(uMaterials, pos, 0),
       slopes = texelFetchOffset(uMaterials, pos, 0, ivec2(1, 0)),
       paint = texelFetchOffset(uMaterials, pos, 0, ivec2(2, 0)),
       params = texelFetchOffset(uMaterials, pos, 0, ivec2(3, 0));
  float slope = index == 1 ? slopes.x : index == 2 ? slopes.y : slopes.z;
  vC = paint.rgb;
  vM = paint.a;
  vE = params.x;
  vSeed = params.y;
  vMk = params.w;
  finish = vec2(slopes.w, params.z);

  float depth = texelFetch(uDep, at, 0).r;
  vec2 res = vec2(textureSize(uFaces, 0)), q;
  float w;
  vW = unproject(gl_FragCoord.xy / res, depth, q, w);

  const vec3 normals[5] = vec3[5](vec3(0,0,1), vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0));
  vNl = normals[index > 4 ? 0 : index];
  mat2 rot = mat2(pose.x, pose.y, -pose.y, pose.x);
  vN = vec3(rot * vNl.xy, vNl.z);

  // 境界で隣の建物までの距離を拾わないよう、この面に沿った 1 ピクセルの変位を使う。
  vec2 pixel = vec2(2., -2.) / res / uS * w;
  vec3 ray = vec3(q.x, q.y - ${CAMERA_HEIGHT}. * uTilt, -${CAMERA_HEIGHT}.);
  float d = dot(ray, vec3(vN.xy, slope));
  vec2 k = vN.xy / (abs(d) > .0001 ? d : .0001);
  worldDx = pixel.x * (vec3(1., 0., 0.) - k.x * ray);
  worldDy = pixel.y * (vec3(0., 1., 0.) - k.y * ray);
  shadeBox(vW.z - pose.z, pose.w);
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  uint face = texelFetch(uFaces, at, 0).r;
  if (face != 0u)
    shadeVisible(at, face);
  else
    discard;
}
`;
