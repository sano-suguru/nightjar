import { itemAt } from "../core/collections";
// 傷の地図。攻撃が壁や床に残した跡を、描画と当たり判定の両方が見る
const CS = 8;
export class Scar {
  nx: number;
  ny: number;
  a: Uint8Array;
  lo = 0;
  hi: number;
  private left = Infinity;
  private right = -Infinity;
  private top = Infinity;
  private bottom = -Infinity;

  constructor(
    public W: number,
    public H: number,
  ) {
    this.nx = Math.ceil(W / CS);
    this.ny = Math.ceil(H / CS);
    this.a = new Uint8Array(this.nx * this.ny * 2);
    this.hi = this.ny - 1;
  }

  get wallsDamaged() {
    return this.left <= this.right;
  }

  touchesWallDamage(left: number, top: number, right: number, bottom: number) {
    return left <= this.right && top <= this.bottom && right >= this.left && bottom >= this.top;
  }

  /** ch 0: 壁や建物を削る / 1: 床に跡を残す */
  stamp(x: number, y: number, r: number, amt: number, ch: 0 | 1) {
    const { nx, ny, a } = this,
      x0 = Math.max(1, Math.floor((x - r) / CS)),
      x1 = Math.min(nx - 2, Math.ceil((x + r) / CS)),
      y0 = Math.max(1, Math.floor((y - r) / CS)),
      y1 = Math.min(ny - 2, Math.ceil((y + r) / CS));
    if (x1 < x0 || y1 < y0) return;
    if (ch === 0 && amt > 0) {
      // 傷のテクスチャは線形補間される。更新行の転送後も隣の画素まで含めた範囲を残す。
      this.left = Math.min(this.left, ((x0 - 1) * this.W) / nx);
      this.top = Math.min(this.top, ((y0 - 1) * this.H) / ny);
      this.right = Math.max(this.right, ((x1 + 2) * this.W) / nx);
      this.bottom = Math.max(this.bottom, ((y1 + 2) * this.H) / ny);
    }
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const d = Math.hypot((i + 0.5) * CS - x, (j + 0.5) * CS - y);
        if (d > r + CS) continue;
        const k = (j * nx + i) * 2 + ch;
        a[k] = Math.min(255, itemAt(a, k) + amt * Math.min(1, (r + CS - d) / CS));
      }
    this.lo = Math.min(this.lo, y0);
    this.hi = Math.max(this.hi, y1);
  }
  line(
    x: number,
    y: number,
    dx: number,
    dy: number,
    len: number,
    r: number,
    amt: number,
    ch: 0 | 1,
  ) {
    for (let d = 0; d <= len; d += Math.max(5, r * 0.6))
      this.stamp(x + dx * d, y + dy * d, r, amt, ch);
  }
  open(x: number, y: number) {
    const i = Math.floor(x / CS),
      j = Math.floor(y / CS);
    return (
      i > 0 &&
      j > 0 &&
      i < this.nx - 1 &&
      j < this.ny - 1 &&
      itemAt(this.a, (j * this.nx + i) * 2) >= 128
    );
  }
  near(x: number, y: number, r: number) {
    const { nx, ny, a } = this,
      x0 = Math.max(0, Math.floor((x - r) / CS)),
      x1 = Math.min(nx - 1, Math.floor((x + r) / CS)),
      y0 = Math.max(0, Math.floor((y - r) / CS)),
      y1 = Math.min(ny - 1, Math.floor((y + r) / CS));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) if (itemAt(a, (j * nx + i) * 2) >= 128) return true;
    return false;
  }
}
