import {
  boxVertex,
  boxFragment,
  roadFragment,
  plateFragment,
  farFragment,
  farDepth,
  intactDepth,
  solidDepth,
  shadowVertex,
  shadowFragment,
} from "./shaders/box";
import {
  screenVertex,
  blurFragment,
  compositeFragment,
  snowVertex,
  snowFragment,
} from "./shaders/composite";
import {
  glyphVertex,
  glyphFragment,
  spriteVertex,
  spriteFragment,
  lightVertex,
  lightFragment,
  decalVertex,
  decalFragment,
} from "./shaders/effects";
import { hullVertex, hullFragment, hullShadowVertex } from "./shaders/hull";

const empty = {
  uAmb: null,
  uAtl: null,
  uAx: null,
  uBakeRoad: null,
  uBeam: null,
  uBeamNear: null,
  uBend: null,
  uBloom: null,
  uBloom2: null,
  uCam: null,
  uCol: null,
  uCut: null,
  uCutT: null,
  uD: null,
  uDecal: null,
  uDep: null,
  uDim: null,
  uEm: null,
  uFaces: null,
  uFade: null,
  uFirst: null,
  uFlake: null,
  uGrid: null,
  uHaze: null,
  uHurt: null,
  uLight: null,
  uMask: null,
  uMaterials: null,
  uMode: null,
  uNoise: null,
  uOutline: null,
  uP: null,
  uPiv: null,
  uPos: null,
  uPv: null,
  uRes: null,
  uRo: null,
  uRoad: null,
  uRoadRegion: null,
  uRot: null,
  uS: null,
  uScar: null,
  uSh: null,
  uShd: null,
  uSnow: null,
  uSpeed: null,
  uSt: null,
  uStorm: null,
  uT: null,
  uTex: null,
  uTilt: null,
  uTx: null,
  uWorld: null,
};
type UniformName = keyof typeof empty;
export type Uniforms = Record<UniformName, WebGLUniformLocation | null>;

function known(name: string): name is UniformName {
  return Object.hasOwn(empty, name);
}

function uniforms(gl: WebGL2RenderingContext, name: string, p: WebGLProgram, u: Uniforms) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = [gl.getProgramInfoLog(p)];
    for (const shader of gl.getAttachedShaders(p) ?? []) {
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) log.push(gl.getShaderInfoLog(shader));
    }
    throw new Error(`${name}: ${log.filter(Boolean).join("\\n")}`);
  }
  const count: unknown = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  if (typeof count !== "number") throw new Error(`${name}: uniform の数を取得できません`);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(p, i);
    if (!info) throw new Error(`${name}: uniform ${i} を取得できません`);
    const key = info.name.replace("[0]", "");
    if (!known(key)) throw new Error(`${name}: 未定義の uniform ${key}`);
    u[key] = gl.getUniformLocation(p, info.name);
  }
}

export function createPrograms(gl: WebGL2RenderingContext) {
  const programs: WebGLProgram[] = [];
  const vertices = new Map<string, WebGLShader>();
  const fragments = new Map<string, WebGLShader>();
  const compile = (stage: number, source: string) => {
    const cache = stage === gl.VERTEX_SHADER ? vertices : fragments;
    const cached = cache.get(source);
    if (cached) return cached;
    const shader = gl.createShader(stage);
    if (!shader) throw new Error("シェーダーを作成できません");
    cache.set(source, shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const link = (vertex: string, fragment: string) => {
    const p = gl.createProgram();
    programs.push(p);
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(p);
    const u: Uniforms = { ...empty };
    return { p, u };
  };

  try {
    const pipeline = {
      box: link(boxVertex, boxFragment),
      road: link(boxVertex, roadFragment),
      plate: link(boxVertex, plateFragment),
      far: link(screenVertex, farFragment),
      farDepth: link(boxVertex, farDepth),
      intactDepth: link(boxVertex, intactDepth),
      solidDepth: link(boxVertex, solidDepth),
      shd: link(shadowVertex, shadowFragment),
      hull: link(hullVertex, hullFragment),
      hsh: link(hullShadowVertex, shadowFragment),
      gly: link(glyphVertex, glyphFragment),
      spr: link(spriteVertex, spriteFragment),
      lit: link(lightVertex, lightFragment),
      dec: link(decalVertex, decalFragment),
      blur: link(screenVertex, blurFragment),
      snow: link(snowVertex, snowFragment),
      comp: link(screenVertex, compositeFragment),
    };
    // LINK_STATUS の照会で処理を待つため、全プログラムを送ってから確認する。
    for (const [name, { p, u }] of Object.entries(pipeline)) uniforms(gl, name, p, u);
    return pipeline;
  } catch (error) {
    for (const p of programs) gl.deleteProgram(p);
    throw error;
  } finally {
    for (const shader of vertices.values()) gl.deleteShader(shader);
    for (const shader of fragments.values()) gl.deleteShader(shader);
  }
}
