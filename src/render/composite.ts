import { CAMERA_HEIGHT } from "./shaders/common";

interface View {
  camX: number;
  camY: number;
  offX: number;
  offY: number;
  w: number;
  h: number;
  zoom: number;
  tilt: number;
}

export type Beam = readonly [number, number, number, number];

export function packBeams(data: Float32Array, beams: readonly Beam[], view: View) {
  const eyeX = view.camX - view.offX;
  const eyeY = view.camY - view.offY + CAMERA_HEIGHT * view.tilt;
  const dx = view.w / (2 * view.zoom);
  const dy = view.h / (2 * view.zoom) + CAMERA_HEIGHT * Math.abs(view.tilt);
  let offset = 0,
    near = 10;
  for (const beam of beams) {
    const [x, y, radius, power] = beam;
    if (power <= 0) continue;
    // 奥行き w で視線が届く範囲は、視点から各軸に最大 (dx, dy) × w。
    const start = Math.max((Math.abs(x - eyeX) - radius) / dx, (Math.abs(y - eyeY) - radius) / dy);
    near = Math.min(near, start);
    data.set(beam, offset);
    offset += 4;
    if (offset === data.length) break;
  }
  data.fill(0, offset);
  return near - 0.001;
}

export class OutlineBounds {
  private x0 = Infinity;
  private x1 = -Infinity;
  private y0 = Infinity;
  private y1 = -Infinity;
  private z0 = Infinity;
  private z1 = -Infinity;

  clear() {
    this.x0 = this.y0 = this.z0 = Infinity;
    this.x1 = this.y1 = this.z1 = -Infinity;
  }

  include(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    taper: number,
    lean: number,
  ) {
    const radius = Math.hypot(sx, sy) * 0.5 * Math.max(1, Math.abs(1 - taper)) + Math.abs(lean);
    this.x0 = Math.min(this.x0, x - radius);
    this.x1 = Math.max(this.x1, x + radius);
    this.y0 = Math.min(this.y0, y - radius);
    this.y1 = Math.max(this.y1, y + radius);
    this.z0 = Math.min(this.z0, z, z + sz);
    this.z1 = Math.max(this.z1, z, z + sz);
  }

  project(view: View): [number, number, number, number] {
    if (this.z1 < this.z0) return [0, 0, -2, -2];
    if (this.z1 >= CAMERA_HEIGHT) return [0.5, 0.5, 0.5, 0.5];
    const x = view.camX - view.offX,
      y = view.camY - view.offY;
    const k0 = view.zoom / (1 - this.z0 / CAMERA_HEIGHT);
    const k1 = view.zoom / (1 - this.z1 / CAMERA_HEIGHT);
    const left = Math.min((this.x0 - x) * k0, (this.x0 - x) * k1);
    const right = Math.max((this.x1 - x) * k0, (this.x1 - x) * k1);
    const top = Math.min(
      (this.y0 - y - this.z0 * view.tilt) * k0,
      (this.y0 - y - this.z1 * view.tilt) * k1,
    );
    const bottom = Math.max(
      (this.y1 - y - this.z0 * view.tilt) * k0,
      (this.y1 - y - this.z1 * view.tilt) * k1,
    );
    return [
      0.5 + (left + right) / (2 * view.w),
      0.5 - (top + bottom) / (2 * view.h),
      (right - left) / (2 * view.w),
      (bottom - top) / (2 * view.h),
    ];
  }
}
