const empty = {
  uAmb: null,
  uAtl: null,
  uAx: null,
  uBeam: null,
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
  uHaze: null,
  uHurt: null,
  uLight: null,
  uMask: null,
  uMode: null,
  uNoise: null,
  uOpen: null,
  uP: null,
  uPiv: null,
  uPos: null,
  uPv: null,
  uRes: null,
  uRo: null,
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

export function program(
  gl: WebGL2RenderingContext,
  name: string,
  vertex: string,
  fragment: string,
) {
  const p = gl.createProgram();
  try {
    for (const [stage, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(stage);
      if (!shader) throw new Error(`${name}: シェーダーを作成できません`);
      try {
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
        gl.attachShader(p, shader);
      } finally {
        gl.deleteShader(shader);
      }
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    const u: Uniforms = { ...empty };
    const count: unknown = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    if (typeof count !== "number") throw new Error(`${name}: uniform の数を取得できません`);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      if (!info) throw new Error(`${name}: uniform ${i} を取得できません`);
      const key = info.name.replace("[0]", "");
      if (!known(key)) throw new Error(`${name}: 未定義の uniform ${key}`);
      u[key] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  } catch (error) {
    gl.deleteProgram(p);
    throw error;
  }
}
