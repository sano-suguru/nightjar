import type { Cut } from "../core/geometry";
import type { District } from "../world/roads";
import type { Scar } from "../world/scar";
import { groundMask, MASK_SIZE } from "./ground";
import { noiseTexture } from "./noise";
import { createPrograms, type Uniforms } from "./program";
import { CAMERA_HEIGHT } from "./shaders/common";
import { MESH } from "./whale";

type Vec3 = [number, number, number];
type Axle = [number, number, number, number, number, number];
export type UV = [number, number, number, number];
const BF = 16,
  SF = 12,
  LF = 8,
  GF = 16;

interface Tgt {
  fb: WebGLFramebuffer;
  color: WebGLTexture;
  w: number;
  h: number;
}
export class Batch {
  a: Float32Array;
  n = 0;
  vao!: WebGLVertexArrayObject;
  buf!: WebGLBuffer;
  dirty = true;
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
  private readonly P;
  far = new Batch(6000, BF);
  mid = new Batch(2400, BF);
  fort = new Batch(3600, BF);
  fort2 = new Batch(700, BF);
  deck = new Batch(400, BF);
  act = new Batch(4200, BF);
  spr = new Batch(3000, SF);
  lit = new Batch(240, LF);
  decb = new Batch(400, 8);
  g0 = new Batch(200, GF);
  g1 = new Batch(200, GF);
  private noise!: WebGLTexture;
  atlas!: WebGLTexture;
  private scarT!: WebGLTexture;
  private mask!: WebGLTexture;
  private district: District | null = null;
  private decal!: Tgt;
  private dec: number[] = [];
  private fade = 0;
  W = 2400;
  H = 2400;
  scar: Scar | null = null;
  private main?: Tgt & { emission: WebGLTexture; depth: WebGLTexture };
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
  open: [number, number] = [0, 0];
  mark = 0;
  beams: readonly (readonly [number, number, number, number])[] = [];
  private readonly beamData = new Float32Array(12);
  private readonly cutData = new Float32Array(16);
  private readonly cutTimes = new Float32Array(8);
  cuts: Cut[] = [];
  constructor(public cv: HTMLCanvasElement) {
    const gl = cv.getContext("webgl2", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("webgl2");
    this.gl = gl;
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
        gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, b.f * 4, i * 16);
        gl.vertexAttribDivisor(2 + i, 1);
      }
      b.dirty = true;
    };
    for (const b of [this.far, this.mid, this.deck, this.act, this.cast, this.fort, this.fort2])
      set(b, cube, true);
    for (const b of [this.spr, this.lit, this.g0, this.g1, this.decb]) set(b, quad, false);
    this.noise = noiseTexture(gl);
    this.atlas = this.tex(1, 1, new Uint8Array(4));
    this.scarT = this.tex(1, 1, new Uint8Array(4));
    this.mask = this.tex(1, 1, new Uint8Array([0, 0, 255, 255]));
    this.decal = this.target(1, 1);
  }
  /** 新しい戦場を受け取る */
  setGround(district: District | null, W: number, H: number, scar: Scar) {
    const gl = this.gl;
    this.W = W;
    this.H = H;
    this.scar = scar;
    scar.lo = 0;
    scar.hi = scar.ny - 1;
    this.dec.length = 0;
    this.cuts = [];
    if (this.district !== district) {
      const data = district ? groundMask(district) : new Uint8Array([0, 0, 255, 255]);
      const size = district ? MASK_SIZE : 1;
      gl.bindTexture(gl.TEXTURE_2D, this.mask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      this.district = district;
    }
    gl.deleteTexture(this.scarT);
    this.scarT = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.scarT);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, scar.nx, scar.ny);
    for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, q, gl.LINEAR);
    for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE);
    this.free(this.decal);
    this.decal = this.target(Math.min(1600, (W / 1.5) | 0), Math.min(4000, (H / 1.5) | 0));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  setAtlas(c: HTMLCanvasElement) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  private tex(w: number, h: number, d: Uint8Array | null) {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  private target(w: number, h: number): Tgt {
    const gl = this.gl,
      fb = gl.createFramebuffer(),
      color = this.tex(w, h, null);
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
      gl.deleteTexture(this.main.emission);
      gl.deleteTexture(this.main.depth);
    }
    const base = this.target(w, h);
    const emission = this.tex(w, h, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, emission, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const depth = gl.createTexture();
    this.main = { ...base, emission, depth };
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH24_STENCIL8,
      w,
      h,
      0,
      gl.DEPTH_STENCIL,
      gl.UNSIGNED_INT_24_8,
      null,
    );
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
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
  /** 影だけを落とす物。頭上の橋や、雲の上を行く物 */ cast = new Batch(160, BF);
  /** 影を粗くし、飾りを省く */ lite = false;
  private shT: WebGLTexture | null = null;
  private shF: WebGLFramebuffer | null = null;
  private shN = 0;
  private titleFrame: WebGLSync | null = null;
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
    gl.disable(gl.STENCIL_TEST);
    const u = this.use("shd");
    gl.uniform2f(u.uRo, 0, 0);
    gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    this.forts(u);
    this.go(this.act, true);
    this.go(this.mid, true);
    this.go(this.cast, true);
    this.drawHulls("hsh", 0);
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
    this.fort.n = this.fort2.n = 0;
    this.cast.n = 0;
    this.mid.n = this.deck.n = this.act.n = this.spr.n = this.lit.n = this.g0.n = this.g1.n = 0;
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
    let i = b.n++ * BF;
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
  stamp(x: number, y: number, sx: number, sy: number, rot: number, scorch: number, track: number) {
    if (this.dec.length < 3200) this.dec.push(x, y, sx, sy, scorch, track, rot, 0);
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
  private go(b: Batch, box: boolean) {
    if (!b.n) return;
    const gl = this.gl;
    gl.bindVertexArray(b.vao);
    if (box) gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, b.n);
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.n);
  }

  readyForFrame(title: boolean) {
    const { gl, titleFrame } = this;
    if (!titleFrame) return true;
    if (title && gl.clientWaitSync(titleFrame, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(titleFrame);
    this.titleFrame = null;
    return true;
  }

  draw(t: number, dt: number, px: number, py: number, title = false) {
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
    if (this.far.dirty) {
      this.up(this.far);
      this.far.dirty = false;
    }
    for (const b of [
      this.fort,
      this.fort2,
      this.cast,
      this.mid,
      this.deck,
      this.act,
      this.spr,
      this.lit,
      this.g0,
      this.g1,
    ])
      this.up(b);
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
    this.fade += dt;
    const wipe = this.fade > 0.8;
    if (this.dec.length || wipe) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.to(this.decal);
      const u = this.use("dec");
      this.bind(u.uNoise, 0, this.noise);
      gl.uniform2f(u.uWorld, this.W, this.H);
      const B = this.decb;
      if (this.dec.length) {
        const n = Math.min(this.dec.length / 8, 400);
        B.a.set(this.dec.splice(0, n * 8));
        B.n = n;
        this.up(B);
        this.go(B, false);
      }
      if (wipe) {
        this.fade = 0;
        B.a.set([this.W / 2, this.H / 2, this.W, this.H, 0, 1.6 / 255, 0, 0]);
        B.n = 1;
        this.up(B);
        gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
        this.go(B, false);
        gl.blendEquation(gl.FUNC_ADD);
      }
      gl.disable(gl.BLEND);
    }
    this.shadeMap();
    this.to(this.main);
    gl.depthMask(true);
    gl.stencilMask(255);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    const k = this.cv.width / this.w,
      sp = this.toScreen(px, py, 16),
      P: [number, number, number, number] = [sp[0] * k, this.cv.height - sp[1] * k, 0, py + 6];
    this.pv = [P[0], P[1], 230 * this.zoom * k];
    const veilRadius = (this.veil ? 104 : 0.01) * this.zoom * k;
    const boxes = (program: "box" | "wall" = "box") => {
      const u = this.use(program);
      gl.uniform2f(u.uRo, 0, 0);
      this.shadeIn(u);
      this.bind(u.uNoise, 0, this.noise);
      if (program === "wall") return;
      this.bind(u.uScar, 2, this.scarT);
      this.bind(u.uMask, 3, this.mask);
      this.bind(u.uDecal, 4, this.decal.color);
      gl.uniform2f(u.uWorld, this.W, this.H);
      gl.uniform1f(u.uT, t);
      gl.uniform2f(u.uOpen, this.open[0], this.open[1]);
      gl.uniform4f(u.uP, P[0], P[1], veilRadius, P[3]);
    };
    const glyphs = (b: Batch) => {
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
    };
    boxes();
    this.forts(this.P.box.u);
    this.go(this.deck, true);
    if (title) {
      const depth = this.use("depth");
      gl.uniform4f(depth.uP, P[0], P[1], veilRadius, P[3]);
      gl.colorMask(false, false, false, false);
      this.go(this.far, true);
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.EQUAL);
      boxes("wall");
      this.go(this.far, true);
      gl.depthFunc(gl.LEQUAL);
      boxes();
    } else this.go(this.far, true);
    this.go(this.mid, true);
    this.drawHulls("hull", t);
    glyphs(this.g0);
    boxes();
    this.go(this.act, true);
    glyphs(this.g1);
    let u = this.use("spr");
    this.bind(u.uNoise, 0, this.noise);
    gl.uniform4f(u.uP, P[0], P[1], 50 * this.zoom * k, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.go(this.spr, false);
    gl.disable(gl.DEPTH_TEST);
    this.to(this.light);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.use("lit");
    gl.blendFunc(gl.ONE, gl.ONE);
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
    gl.uniform1f(u.uT, t % 2000);
    gl.uniform1f(u.uHurt, this.hurt);
    gl.uniform1f(u.uDim, this.dim);
    gl.uniform1f(u.uSpeed, this.speed);
    gl.uniform3f(u.uAmb, ...this.amb);
    gl.uniform1f(u.uStorm, this.storm);
    gl.uniform1f(u.uSnow, this.snow);
    gl.uniform1f(u.uHaze, this.haze);
    gl.uniform2f(u.uRes, this.cv.width, this.cv.height);
    this.beamData.fill(0);
    let offset = 0;
    for (const beam of this.beams) {
      this.beamData.set(beam, offset);
      offset += 4;
      if (offset === this.beamData.length) break;
    }
    gl.uniform4fv(u.uBeam, this.beamData);
    this.full();
    gl.depthMask(true);
    if (title) this.titleFrame = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }
}
