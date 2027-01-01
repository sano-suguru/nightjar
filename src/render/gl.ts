import type { Cut } from "../core/geometry";
import type { GroundMark } from "../game/entities";
import type { District } from "../world/roads";
import type { Scar } from "../world/scar";
import { type Beam, OutlineBounds, packBeams } from "./composite";
import { bakeMaterials, BOX_FLOATS, canCullBackFaces, type Occluder, clipRange } from "./far";
import { FrameQueue } from "./frame-queue";
import { groundMask, MASK_SIZE } from "./ground";
import { noiseTexture } from "./noise";
import { createPrograms, type Uniforms } from "./program";
import { RoadPattern } from "./road-pattern";
import { CAMERA_HEIGHT, SHADOW_HEIGHT } from "./shaders/common";
import { includeTrack, TRACK_GRID } from "./tracks";
import { MESH } from "./whale";

const BOX_VERTICES = 30;
const SNOW_LAYERS = [
  { size: 0.05, speed: 1.6, radius: 0.1, strength: 0.45, parallax: 1, offset: 0 },
  { size: 0.085, speed: 1.5, radius: 0.075, strength: 0.65, parallax: 1.25, offset: 3 },
  { size: 0.17, speed: 1.4, radius: 0.06, strength: 0.8, parallax: 1.7, offset: 9 },
];
type Vec3 = [number, number, number];
type Axle = [number, number, number, number, number, number];
export type UV = [number, number, number, number];
const SF = 12,
  LF = 8,
  GF = 16;

interface Tgt {
  fb: WebGLFramebuffer;
  color: WebGLTexture;
  w: number;
  h: number;
}
interface MainTarget extends Tgt {
  road?: RoadPattern;
  emission: WebGLTexture;
  depth: WebGLTexture;
  visible?: { faces: Tgt; paint: WebGLFramebuffer };
}

export class Batch {
  a: Float32Array;
  n = 0;
  vao!: WebGLVertexArrayObject;
  buf!: WebGLBuffer;
  dirty = true;
  cullShadowBackFaces = false;
  constructor(
    public max: number,
    public f: number,
  ) {
    this.a = new Float32Array(max * f);
  }
}
export interface Hull {
  mesh: keyof typeof MESH;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch?: number;
  roll?: number;
  flex?: number;
  flip?: number;
  bend?: Float32Array;
  pitchX?: number;
  pivot?: [number, number, number];
  out?: number;
  hurt?: number;
  warm?: number;
  ghost?: boolean;
}
export class Renderer {
  gl: WebGL2RenderingContext;
  readonly frames: FrameQueue;
  private readonly P;
  readonly far = new Batch(6000, BOX_FLOATS);
  farCasters = 0;
  readonly mid = new Batch(2400, BOX_FLOATS);
  readonly fort = new Batch(3600, BOX_FLOATS);
  readonly fort2 = new Batch(700, BOX_FLOATS);
  readonly deck = new Batch(400, BOX_FLOATS);
  readonly plates = new Batch(80, BOX_FLOATS);
  readonly exterior = new Batch(16, BOX_FLOATS);
  /** 影だけを落とす物。頭上の橋や、雲の上を行く物 */ readonly cast = new Batch(160, BOX_FLOATS);
  readonly act = new Batch(4200, BOX_FLOATS);
  readonly spr = new Batch(3000, SF);
  readonly lit = new Batch(240, LF);
  private readonly stamps = new Batch(Math.max(400, TRACK_GRID ** 2), 8);
  private readonly tracks = new Set<number>();
  readonly g0 = new Batch(200, GF);
  readonly g1 = new Batch(200, GF);
  private readonly boxes = [
    this.fort,
    this.fort2,
    this.cast,
    this.mid,
    this.deck,
    this.plates,
    this.exterior,
    this.act,
  ];
  private readonly quads = [this.spr, this.lit, this.g0, this.g1];
  private readonly dynamic = [...this.boxes, ...this.quads];
  private noise!: WebGLTexture;
  atlas!: WebGLTexture;
  private scarT!: WebGLTexture;
  private mask!: WebGLTexture;
  private district: District | null = null;
  private blank!: WebGLTexture;
  private decal: Tgt | undefined;
  private fade = 0;
  W = 2400;
  H = 2400;
  scar: Scar | null = null;
  private main?: MainTarget;
  private materials!: WebGLTexture;
  private occluders: Occluder[] = [];
  private cullEnd = 0;
  private materialPixels?: Float32Array;
  private readonly emptyPattern = new Float32Array(4);
  private readonly noFace = new Uint32Array(4);
  private light!: Tgt;
  private bl?: [Tgt, Tgt, Tgt, Tgt];
  private nil!: WebGLVertexArrayObject;
  camX = 0;
  camY = 0;
  zoom = 1;
  tilt = 0.55;
  w = 1;
  h = 1;
  quality = 1;
  offX = 0;
  offY = 0;
  hurt = 0;
  dim = 0;
  speed = 0;
  amb: [number, number, number] = [0.8, 0.8, 0.82];
  storm = 0.2;
  snow = 1;
  haze = 0;
  veil = true;
  mark = 0;
  private readonly outline = new OutlineBounds();
  beams: readonly Beam[] = [];
  private readonly beamData = new Float32Array(12);
  private readonly cutData = new Float32Array(16);
  private readonly cutTimes = new Float32Array(8);
  cuts: Cut[] = [];
  constructor(public cv: HTMLCanvasElement) {
    const gl = cv.getContext("webgl2", {
      antialias: false,
      depth: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("webgl2");
    this.gl = gl;
    this.frames = new FrameQueue(gl);
    this.P = createPrograms(gl);
    this.init();
  }
  private init() {
    const gl = this.gl;
    const v: number[] = [],
      face = (n: Vec3, a: Vec3, b: Vec3) => {
        for (const [s, t] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ] as const)
          v.push(
            n[0] * 0.5 + (a[0] * s) / 2 + (b[0] * t) / 2,
            n[1] * 0.5 + (a[1] * s) / 2 + (b[1] * t) / 2,
            n[2] * 0.5 + (a[2] * s) / 2 + (b[2] * t) / 2 + 0.5,
            ...n,
          );
      };
    face([0, 0, 1], [1, 0, 0], [0, 1, 0]);
    face([1, 0, 0], [0, 1, 0], [0, 0, 1]);
    face([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
    face([0, 1, 0], [0, 0, 1], [1, 0, 0]);
    face([0, -1, 0], [1, 0, 0], [0, 0, 1]);
    const mk = (d: Float32Array) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      return b;
    };
    this.nil = gl.createVertexArray();
    const cube = mk(new Float32Array(v)),
      quad = mk(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    const set = (b: Batch, geo: WebGLBuffer, box: boolean) => {
      b.vao = gl.createVertexArray();
      gl.bindVertexArray(b.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, geo);
      gl.enableVertexAttribArray(0);
      if (box) {
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      } else gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      b.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.bufferData(gl.ARRAY_BUFFER, b.a.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < b.f / 4; i++) {
        gl.enableVertexAttribArray(2 + i);
        gl.vertexAttribDivisor(2 + i, 1);
      }
      this.instanceOffset(b, 0);
      b.dirty = true;
    };
    set(this.far, cube, true);
    for (const b of this.boxes) set(b, cube, true);
    set(this.stamps, quad, false);
    for (const b of this.quads) set(b, quad, false);
    this.noise = noiseTexture(gl);
    this.materials = this.texture(gl.NEAREST);
    this.atlas = this.texture();
    this.blank = this.surface(1, 1, gl.RG8);
    this.mask = this.texture();
    this.setMask(null);
  }
  private setMask(district: District | null) {
    const gl = this.gl;
    const data = district ? groundMask(district) : new Uint8Array([0, 0, 255, 255]);
    const size = district ? MASK_SIZE : 1;
    gl.bindTexture(gl.TEXTURE_2D, this.mask);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.district = district;
  }
  /** 新しい戦場を受け取る */
  setGround(district: District | null, W: number, H: number, scar: Scar) {
    const gl = this.gl;
    this.W = W;
    this.H = H;
    this.scar = scar;
    scar.lo = 0;
    scar.hi = scar.ny - 1;
    this.stamps.n = 0;
    this.tracks.clear();
    this.cuts = [];
    if (this.district !== district) this.setMask(district);
    if (this.scarT) gl.deleteTexture(this.scarT);
    this.scarT = this.surface(scar.nx, scar.ny, gl.RG8);
    this.free(this.decal);
    this.decal = undefined;
  }
  setAtlas(c: HTMLCanvasElement) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  private texture(filter: GLenum = this.gl.LINEAR) {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  private surface(w: number, h: number, format: GLenum = this.gl.RGBA8) {
    const gl = this.gl;
    const texture = this.texture(
      format === gl.R16UI || format === gl.DEPTH_COMPONENT24 ? gl.NEAREST : gl.LINEAR,
    );
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    return texture;
  }
  private target(w: number, h: number, format: GLenum = this.gl.RGBA8): Tgt {
    const gl = this.gl,
      fb = gl.createFramebuffer(),
      color = this.surface(w, h, format);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    return { fb, color, w, h };
  }
  private free(t?: Tgt) {
    if (t) {
      this.gl.deleteFramebuffer(t.fb);
      this.gl.deleteTexture(t.color);
    }
  }
  resize(cw: number, ch: number) {
    const gl = this.gl,
      k = Math.min(devicePixelRatio || 1, 2) * this.quality,
      w = Math.max(2, Math.round(cw * k)),
      h = Math.max(2, Math.round(ch * k));
    this.w = cw;
    this.h = ch;
    if (this.main && this.cv.width === w && this.cv.height === h) return;
    this.cv.width = w;
    this.cv.height = h;
    this.free(this.main);
    this.free(this.light);
    this.bl?.forEach((b) => this.free(b));
    if (this.main) {
      if (this.main.road?.texture) gl.deleteTexture(this.main.road.texture);
      gl.deleteTexture(this.main.emission);
      gl.deleteTexture(this.main.depth);
      if (this.main.visible) {
        this.free(this.main.visible.faces);
        gl.deleteFramebuffer(this.main.visible.paint);
      }
    }
    const base = this.target(w, h);
    const emission = this.surface(w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, emission, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const depth = this.surface(w, h, gl.DEPTH_COMPONENT24);
    this.main = { ...base, emission, depth };
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    const d = (q: number) =>
      [Math.max(2, Math.ceil(w / q)), Math.max(2, Math.ceil(h / q))] as const;
    this.light = this.target(...d(4));
    this.bl = [
      this.target(...d(4)),
      this.target(...d(4)),
      this.target(...d(12)),
      this.target(...d(12)),
    ];
  }
  private pv: Vec3 = [0, 0, 1];
  hulls: Hull[] = [];
  private mesh: Record<string, { vao: WebGLVertexArrayObject; n: number }> = {};
  hull(h: Hull) {
    this.hulls.push(h);
  }
  private shell(name: keyof typeof MESH) {
    const m = this.mesh[name];
    if (m) return m;
    const gl = this.gl,
      d = MESH[name](),
      vao = gl.createVertexArray(),
      b = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
    }
    gl.bindVertexArray(null);
    return (this.mesh[name] = { vao, n: d.length / 9 });
  }
  private drawHulls(name: "hull" | "hsh", t: number) {
    if (!this.hulls.length) return;
    const gl = this.gl;
    for (const h of this.hulls) this.shell(h.mesh);
    const u = this.use(name);
    if (name === "hsh") gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    else {
      this.shadeIn(u);
      this.bind(u.uNoise, 0, this.noise);
      gl.uniform1f(u.uT, t);
    }
    for (const h of this.hulls) {
      const m = this.shell(h.mesh);
      gl.uniform4f(u.uPos, h.x, h.y, h.z, h.yaw);
      gl.uniform3f(u.uMode, h.bend ? 1 : 0, h.flip ?? 1, h.pivot ? 2 : h.bend ? 0 : 1);
      gl.uniform4f(u.uRot, h.pitchX ?? 0, h.pitch ?? 0, h.roll ?? 0, h.flex ?? 0);
      const p = h.pivot ?? [0, 0, -1e9];
      gl.uniform3f(u.uPiv, p[0], p[1], p[2]);
      if (h.bend) gl.uniform4fv(u.uBend, h.bend);
      if (u.uSt) gl.uniform4f(u.uSt, h.out ?? 0, h.hurt ?? 0, h.warm ?? 0, h.ghost ? 1 : 0);
      if (u.uPv) gl.uniform4f(u.uPv, this.pv[0], this.pv[1], this.pv[2], 0);
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
    }
  }
  /** 影を粗くし、飾りを省く */ lite = false;
  private shT: WebGLTexture | null = null;
  private shF: WebGLFramebuffer | null = null;
  private shN = 0;
  private shV: Vec3 = [0, 0, 1];
  private shadeMap() {
    const gl = this.gl,
      n = this.lite ? 768 : this.quality < 0.9 ? 1024 : 2048;
    if (this.shN !== n) {
      if (this.shT) gl.deleteTexture(this.shT);
      if (this.shF) gl.deleteFramebuffer(this.shF);
      this.shN = n;
      this.shT = gl.createTexture();
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, this.shT);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
        [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.shF = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shT, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    const half = (Math.max(this.w, this.h) / 2 / this.zoom) * 1.2 + 60,
      tx = (half * 2) / n;
    this.shV = [
      Math.round((this.camX - this.offX) / tx) * tx,
      Math.round((this.camY - this.offY) / tx) * tx,
      1 / half,
    ];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF);
    gl.viewport(0, 0, n, n);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    const u = this.use("shd");
    gl.uniform2f(u.uRo, 0, 0);
    gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    this.forts(u);
    this.drawBoxShadows(this.act);
    this.drawBoxShadows(this.mid);
    this.drawBoxShadows(this.far, this.farCasters);
    this.drawBoxShadows(this.cast);
    this.drawHulls("hsh", 0);
  }
  private drawBoxShadows(b: Batch, count = b.n) {
    if (!count) return;
    const gl = this.gl;
    if (b.cullShadowBackFaces) gl.enable(gl.CULL_FACE);
    this.go(b, true, count);
    if (b.cullShadowBackFaces) gl.disable(gl.CULL_FACE);
  }
  private shadeIn(u: Uniforms) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.shT);
    gl.uniform1i(u.uShd, 7);
    gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    gl.uniform1f(u.uTx, 1 / this.shN);
  }
  /** 傾く物の軸。0 胴 / 1 頭と尾 */ private axles: [Axle, Axle] = [
    [0, 0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0, 0],
  ];
  axle(i: 0 | 1, x: number, y: number, dx: number, dy: number, z: number, a: number) {
    this.axles[i] = [x, y, dx, dy, z, a];
  }
  private forts(u: Uniforms) {
    const gl = this.gl;
    for (const i of [0, 1] as const) {
      const b = i === 0 ? this.fort : this.fort2;
      if (!b.n) continue;
      const a = this.axles[i];
      gl.uniform4f(u.uAx, a[0], a[1], a[2], a[3]);
      gl.uniform2f(u.uRo, a[4], a[5]);
      this.go(b, true);
    }
    gl.uniform2f(u.uRo, 0, 0);
  }
  begin() {
    this.hulls.length = 0;
    this.outline.clear();
    this.farCasters = 0;
    for (const batch of this.dynamic) batch.n = 0;
  }
  box(
    b: Batch,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    yaw: number,
    tp: number,
    r: number,
    g: number,
    bl: number,
    mat = 0,
    emi = 0,
    seed = 0,
    lean = 0,
  ) {
    if (b.n >= b.max) return;
    const a = b.a;
    const offset = b.n++ * BOX_FLOATS;
    let i = offset;
    a[i++] = x;
    a[i++] = y;
    a[i++] = z;
    a[i++] = yaw;
    a[i++] = sx;
    a[i++] = sy;
    a[i++] = sz;
    a[i++] = tp;
    a[i++] = r;
    a[i++] = g;
    a[i++] = bl;
    a[i++] = mat;
    a[i++] = emi;
    a[i++] = seed;
    a[i++] = lean;
    a[i] = this.mark;
    b.cullShadowBackFaces =
      (offset === 0 || b.cullShadowBackFaces) && canCullBackFaces(a, offset, SHADOW_HEIGHT);
    if (this.mark > 0.5) this.outline.include(x, y, z, sx, sy, sz, tp, lean);
  }
  /** 影を落とす箱。old: 0機体 1建物 2廃墟 3瓦礫 */
  addBox(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    yaw: number,
    taper: number,
    r: number,
    g: number,
    b: number,
    mat = 0,
    emi = 0,
    seed = 0,
    lean = 0,
  ) {
    this.box(
      this.act,
      x,
      y,
      z,
      sx,
      sy,
      sz,
      yaw,
      taper,
      r,
      g,
      b,
      mat === 2 ? 4 : mat,
      emi,
      seed,
      lean,
    );
  }
  addSpr(
    kind: number,
    x: number,
    y: number,
    z: number,
    len: number,
    wid: number,
    rot: number,
    r: number,
    g: number,
    b: number,
    a: number,
    seed = 0,
  ) {
    this.s(kind, x, y, z, len, wid, rot, r, g, b, a, seed);
  }
  addLight(x: number, y: number, z: number, rad: number, r: number, g: number, b: number) {
    this.l(x, y, z, rad, r, g, b);
  }
  stamp(mark: GroundMark) {
    const b = this.stamps;
    if (b.n >= b.max) return;
    includeTrack(this.tracks, mark, this.W, this.H);
    b.a.set(mark, b.n++ * b.f);
  }
  /** 0煙 1光 2筋 3輪 4破片 5一様な線 */
  s(
    k: number,
    x: number,
    y: number,
    z: number,
    L: number,
    W: number,
    rot: number,
    r: number,
    g: number,
    b: number,
    a: number,
    sd = 0,
  ) {
    const B = this.spr;
    if (B.n >= B.max) return;
    const c = B.a;
    let i = B.n++ * SF;
    c[i++] = x;
    c[i++] = y;
    c[i++] = z;
    c[i++] = L;
    c[i++] = W;
    c[i++] = rot;
    c[i++] = k;
    c[i++] = sd;
    c[i++] = r;
    c[i++] = g;
    c[i++] = b;
    c[i] = a;
  }
  l(x: number, y: number, z: number, rad: number, r: number, g: number, b: number) {
    const B = this.lit;
    if (B.n >= B.max || !this.seen(x, y, z, rad)) return;
    const c = B.a;
    let i = B.n++ * LF;
    c[i++] = x;
    c[i++] = y;
    c[i++] = z;
    c[i++] = rad;
    c[i++] = r;
    c[i++] = g;
    c[i++] = b;
    c[i] = 0;
  }
  glyph(
    up: boolean,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    uv: UV,
    r: number,
    g: number,
    b: number,
    emi: number,
    rot = 0,
    worn = 0,
  ) {
    const B = up ? this.g1 : this.g0;
    if (B.n >= B.max) return;
    const c = B.a;
    let i = B.n++ * GF;
    c[i++] = x;
    c[i++] = y;
    c[i++] = z;
    c[i++] = w;
    for (const q of uv) c[i++] = q;
    c[i++] = r;
    c[i++] = g;
    c[i++] = b;
    c[i++] = emi;
    c[i++] = rot;
    c[i++] = up ? 1 : 0;
    c[i++] = h;
    c[i] = worn;
  }
  vis(x: number, y: number, r: number, h = 0) {
    return this.seen(x, y, 0, r) || (h > 0 && this.seen(x, y, h, r));
  }
  seen(x: number, y: number, z: number, r: number) {
    const [a, b] = this.toScreen(x, y, z),
      k = (r * this.zoom) / (1 - z / CAMERA_HEIGHT);
    return a > -k && b > -k && a < this.w + k && b < this.h + k;
  }
  toScreen(x: number, y: number, z: number): [number, number] {
    const w = 1 - z / CAMERA_HEIGHT;
    return [
      this.w / 2 + ((x - this.camX + this.offX) * this.zoom) / w,
      this.h / 2 + ((y - z * this.tilt - this.camY + this.offY) * this.zoom) / w,
    ];
  }
  toWorld(sx: number, sy: number, z: number): [number, number] {
    const w = 1 - z / CAMERA_HEIGHT;
    return [
      ((sx - this.w / 2) * w) / this.zoom + this.camX - this.offX,
      ((sy - this.h / 2) * w) / this.zoom + this.camY - this.offY + z * this.tilt,
    ];
  }
  private use(n: keyof Renderer["P"]) {
    const gl = this.gl,
      k = this.P[n];
    gl.useProgram(k.p);
    if (k.u.uCam) gl.uniform2f(k.u.uCam, this.camX - this.offX, this.camY - this.offY);
    if (k.u.uS) gl.uniform2f(k.u.uS, (2 * this.zoom) / this.w, (2 * this.zoom) / this.h);
    if (k.u.uTilt) gl.uniform1f(k.u.uTilt, this.tilt);
    if (k.u.uCut) {
      gl.uniform4fv(k.u.uCut, this.cutData);
      gl.uniform2fv(k.u.uCutT, this.cutTimes);
    }
    return k.u;
  }
  private bind(u: WebGLUniformLocation | null, i: number, t: WebGLTexture) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(u, i);
  }
  private to(t: Tgt | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : this.cv.width, t ? t.h : this.cv.height);
  }
  private full() {
    this.gl.bindVertexArray(this.nil);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
  private up(b: Batch) {
    if (b.n) {
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, b.buf);
      this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, b.a, 0, b.n * b.f);
    }
  }
  private go(b: Batch, box: boolean, count = b.n) {
    if (!count) return;
    const gl = this.gl;
    gl.bindVertexArray(b.vao);
    if (box) gl.drawArraysInstanced(gl.TRIANGLES, 0, BOX_VERTICES, count);
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  private drawStamps(dt: number) {
    const { gl, stamps, W, H } = this;
    this.fade += dt;
    const wipe = this.fade > 0.8;
    if (wipe) this.fade = 0;
    const fade = wipe && this.tracks.size > 0;
    if (!stamps.n && !fade) return;
    this.decal ??= this.target(
      Math.min(1600, (W / 1.5) | 0),
      Math.min(4000, (H / 1.5) | 0),
      gl.RG8,
    );
    this.to(this.decal);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const u = this.use("dec");
    this.bind(u.uNoise, 0, this.noise);
    gl.uniform2f(u.uWorld, W, H);
    if (stamps.n) {
      this.up(stamps);
      this.go(stamps, false);
      stamps.n = 0;
    }
    if (fade) {
      for (const tile of this.tracks) {
        const offset = stamps.n++ * stamps.f;
        stamps.a[offset] = tile % TRACK_GRID;
        stamps.a[offset + 1] = Math.floor(tile / TRACK_GRID);
      }
      gl.uniform1f(u.uFade, 1.6 / 255);
      this.up(stamps);
      gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
      this.go(stamps, false);
      gl.blendEquation(gl.FUNC_ADD);
      gl.uniform1f(u.uFade, 0);
      stamps.n = 0;
    }
    gl.disable(gl.BLEND);
  }
  private drawSnow(t: number, { w, h }: MainTarget) {
    const { gl } = this;
    const u = this.use("snow");
    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uStorm, this.storm);
    gl.bindVertexArray(this.nil);
    // 発光バッファのαはここまで1。3層の合計が最大1.9になるので、半分の強さで引く。
    gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
    for (const { size, speed, radius, strength, parallax, offset } of SNOW_LAYERS) {
      const columns = Math.ceil(w / h / size) + 1;
      const rows = Math.ceil(1 / size) + 1;
      gl.uniform4f(u.uFlake, size, speed, radius, strength);
      gl.uniform3f(u.uGrid, columns, parallax, offset);
      gl.drawArrays(gl.TRIANGLES, 0, columns * rows * 3);
    }
    gl.blendEquation(gl.FUNC_ADD);
  }

  private drawGlyphs(b: Batch) {
    const gl = this.gl;
    if (!b.n) return;
    const u = this.use("gly");
    this.bind(u.uAtl, 1, this.atlas);
    this.bind(u.uNoise, 0, this.noise);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.go(b, false);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  private visibilityTargets(main: MainTarget) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE6);
    const faces = this.target(main.w, main.h, gl.R16UI);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, main.depth, 0);

    const paint = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, paint);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, main.color, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, main.emission, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return { faces, paint };
  }

  private useBoxes(name: "box" | "road" | "plate", veilRadius: number, front: number) {
    const gl = this.gl;
    const box = this.use(name);
    this.shadeIn(box);
    gl.uniform1i(box.uNoise, 0);
    gl.uniform1i(box.uScar, 2);
    if (name === "road") {
      this.bind(box.uMask, 3, this.mask);
      this.bind(box.uDecal, 4, this.decal?.color ?? this.blank);
    }
    gl.uniform2f(box.uWorld, this.W, this.H);
    gl.uniform4f(box.uP, this.pv[0], this.pv[1], veilRadius, front);
    return box;
  }

  private drawRoad(main: MainTarget, veilRadius: number, front: number) {
    const gl = this.gl;
    const u = this.useBoxes("road", veilRadius, front);
    const state = (main.road ??= new RoadPattern());
    // 床は発光しない。手前の船体をまだ描いていなければ、発光用の出力先を一時的に借りられる。
    const mode = this.fort.n || this.fort2.n ? "live" : state.update(this);
    const bake = mode === "bake";
    if (bake) {
      gl.activeTexture(gl.TEXTURE5);
      state.texture ??= this.surface(main.w, main.h);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT1,
        gl.TEXTURE_2D,
        state.texture,
        0,
      );
      gl.clearBufferfv(gl.COLOR, 1, this.emptyPattern);
    }
    gl.uniform1i(u.uBakeRoad, bake ? 1 : 0);
    this.bind(u.uRoad, 5, mode === "reuse" && state.texture ? state.texture : this.blank);
    gl.uniform4fv(u.uRoadRegion, mode === "reuse" ? state.region : this.emptyPattern);
    this.go(this.deck, true);
    if (bake)
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT1,
        gl.TEXTURE_2D,
        main.emission,
        0,
      );
  }

  private instanceOffset(batch: Batch, first: number) {
    const gl = this.gl;
    const stride = batch.f * Float32Array.BYTES_PER_ELEMENT;
    for (let i = 0; i < batch.f / 4; i++)
      gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, stride, first * stride + i * 16);
  }

  private drawDepth(main: MainTarget, veilRadius: number, front: number) {
    const gl = this.gl;
    const kx = this.w / main.w,
      ky = this.h / main.h;
    const [x, y] = this.toWorld(this.pv[0] * kx, (main.h - this.pv[1]) * ky, 0);
    const batch = this.far;
    const range = this.cuts.length
      ? { first: 0, end: batch.n, damaged: true }
      : clipRange(
          this.occluders,
          x,
          y,
          this.camX - this.offX,
          this.camY - this.offY + CAMERA_HEIGHT * this.tilt,
          (veilRadius * Math.max(kx, ky)) / this.zoom + 1,
          front,
          this.scar,
        );
    gl.bindVertexArray(batch.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.buf);
    // 投影で Y を反転するため、正面から見た頂点は時計回り。
    gl.frontFace(gl.CW);
    let shifted = false;
    const draw = (first: number, end: number, mode: "cull" | "solid" | "clip") => {
      if (first === end) return;
      const clip = mode === "clip";
      const damaged = clip && range?.damaged;
      const u = this.use(damaged ? "farDepth" : clip ? "intactDepth" : "solidDepth");
      if (clip) gl.uniform4f(u.uP, this.pv[0], this.pv[1], veilRadius, front);
      if (damaged) {
        gl.uniform1i(u.uNoise, 0);
        gl.uniform1i(u.uScar, 2);
        gl.uniform2f(u.uWorld, this.W, this.H);
      }
      gl.uniform1ui(u.uFirst, first);
      if (first) {
        this.instanceOffset(batch, first);
        shifted = true;
      }
      if (mode === "cull") gl.enable(gl.CULL_FACE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, BOX_VERTICES, end - first);
      if (mode === "cull") gl.disable(gl.CULL_FACE);
    };
    const solid = (first: number, end: number) => {
      const split = Math.max(first, Math.min(end, this.cullEnd));
      draw(first, split, "cull");
      draw(split, end, "solid");
    };
    if (range) {
      solid(0, range.first);
      draw(range.first, range.end, "clip");
      solid(range.end, batch.n);
    } else solid(0, batch.n);
    if (shifted) this.instanceOffset(batch, 0);
    gl.frontFace(gl.CCW);
  }

  private drawFar(main: MainTarget, veilRadius: number, front: number) {
    if (!this.far.n) return;
    const gl = this.gl;
    const { faces, paint } = (main.visible ??= this.visibilityTargets(main));
    gl.bindFramebuffer(gl.FRAMEBUFFER, faces.fb);
    gl.clearBufferuiv(gl.COLOR, 0, this.noFace);
    this.drawDepth(main, veilRadius, front);

    gl.bindFramebuffer(gl.FRAMEBUFFER, paint);
    const far = this.use("far");
    this.shadeIn(far);
    gl.uniform1i(far.uNoise, 0);
    this.bind(far.uDep, 1, main.depth);
    this.bind(far.uMaterials, 5, this.materials);
    this.bind(far.uFaces, 6, faces.color);
    this.full();
    gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb);
    gl.useProgram(this.P.box.p);
  }
  draw(t: number, dt: number, px: number, py: number) {
    const gl = this.gl;
    if (!this.main || !this.bl || gl.isContextLost()) return;
    this.cutTimes.fill(-1);
    this.cutData.fill(0);
    let cut = 0;
    for (const q of this.cuts) {
      this.cutTimes[cut * 2] = q.t;
      this.cutData[cut * 4] = q.x;
      this.cutData[cut * 4 + 1] = q.y;
      this.cutData[cut * 4 + 2] = q.dx;
      this.cutData[cut * 4 + 3] = q.dy;
      cut++;
    }
    if (this.far.dirty && this.far.n) {
      this.up(this.far);
      const { width, height, pixels, walls, cullEnd } = bakeMaterials(
        this.far.a,
        this.far.n,
        this.materialPixels,
      );
      this.occluders = walls;
      this.cullEnd = cullEnd;
      gl.bindTexture(gl.TEXTURE_2D, this.materials);
      if (pixels === this.materialPixels) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, pixels);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, pixels);
        this.materialPixels = pixels;
      }
      this.far.dirty = false;
    }
    for (const batch of this.dynamic) this.up(batch);
    for (let i = 0; i < 8; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    const sc = this.scar;
    if (sc && sc.hi >= sc.lo) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.scarT);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        sc.lo,
        sc.nx,
        sc.hi - sc.lo + 1,
        gl.RG,
        gl.UNSIGNED_BYTE,
        sc.a,
        sc.lo * sc.nx * 2,
      );
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      sc.lo = sc.ny;
      sc.hi = -1;
    }
    this.drawStamps(dt);
    this.shadeMap();
    this.to(this.main);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    const k = this.cv.width / this.w;
    const [sx, sy] = this.toScreen(px, py, 16);
    this.pv = [sx * k, this.cv.height - sy * k, 230 * this.zoom * k];
    const veilRadius = (this.veil ? 104 : 0.01) * this.zoom * k;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.scarT);
    this.forts(this.useBoxes("box", veilRadius, py + 6));
    if (this.deck.n) this.drawRoad(this.main, veilRadius, py + 6);
    if (this.plates.n) {
      this.useBoxes("plate", veilRadius, py + 6);
      this.go(this.plates, true);
    }
    gl.useProgram(this.P.box.p);
    this.go(this.exterior, true);
    this.drawFar(this.main, veilRadius, py + 6);
    this.go(this.mid, true);
    this.drawHulls("hull", t);
    this.drawGlyphs(this.g0);
    gl.useProgram(this.P.box.p);
    this.go(this.act, true);
    this.drawGlyphs(this.g1);
    let u = this.use("spr");
    this.bind(u.uNoise, 0, this.noise);
    gl.uniform4f(u.uP, this.pv[0], this.pv[1], 50 * this.zoom * k, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.go(this.spr, false);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);
    const weatherTime = t % 2000;
    if (this.snow > 0) this.drawSnow(weatherTime, this.main);
    this.to(this.light);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.use("lit");
    this.go(this.lit, false);
    gl.disable(gl.BLEND);
    const [b0, b1, b2, b3] = this.bl;
    u = this.use("blur");
    const pass = (s: WebGLTexture, d: Tgt, x: number, y: number) => {
      this.to(d);
      this.bind(u.uTex, 0, s);
      gl.uniform2f(u.uD, x / d.w, y / d.h);
      this.full();
    };
    pass(this.main.emission, b1, 1, 0);
    pass(b1.color, b0, 0, 1);
    pass(b0.color, b3, 1, 0);
    pass(b3.color, b2, 0, 1);
    pass(b2.color, b3, 1.8, 0);
    pass(b3.color, b2, 0, 1.8);
    this.to(null);
    u = this.use("comp");
    this.bind(u.uCol, 0, this.main.color);
    this.bind(u.uEm, 1, this.main.emission);
    this.bind(u.uDep, 2, this.main.depth);
    this.bind(u.uLight, 3, this.light.color);
    this.bind(u.uBloom, 4, b0.color);
    this.bind(u.uBloom2, 5, b2.color);
    this.bind(u.uNoise, 6, this.noise);
    gl.uniform1f(u.uT, weatherTime);
    gl.uniform1f(u.uHurt, this.hurt);
    gl.uniform1f(u.uDim, this.dim);
    gl.uniform1f(u.uSpeed, this.speed);
    gl.uniform3f(u.uAmb, ...this.amb);
    gl.uniform1f(u.uStorm, this.storm);
    gl.uniform1f(u.uSnow, this.snow);
    gl.uniform1f(u.uHaze, this.haze);
    gl.uniform2f(u.uRes, this.cv.width, this.cv.height);
    gl.uniform4f(u.uOutline, ...this.outline.project(this));
    gl.uniform1f(u.uBeamNear, packBeams(this.beamData, this.beams, this));
    gl.uniform4fv(u.uBeam, this.beamData);
    this.full();
    gl.depthMask(true);
    this.frames.submitted();
  }
}
