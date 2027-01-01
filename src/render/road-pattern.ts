interface View {
  camX: number;
  camY: number;
  offX: number;
  offY: number;
  zoom: number;
  w: number;
  h: number;
}

export class RoadPattern {
  texture?: WebGLTexture;
  readonly region: [number, number, number, number] = [0, 0, 0, 0];
  private previousX = 0;
  private previousY = 0;
  private previousZoom = 0;

  update(view: View) {
    const x = view.camX - view.offX,
      y = view.camY - view.offY;
    const sx = view.zoom / view.w,
      sy = view.zoom / view.h;
    const [cx, cy, scaleX, scaleY] = this.region;
    const stable =
      Math.abs(view.zoom - this.previousZoom) <= this.previousZoom * 0.015 &&
      Math.abs(x - this.previousX) * sx < 0.03 &&
      Math.abs(y - this.previousY) * sy < 0.03;
    this.previousX = x;
    this.previousY = y;
    this.previousZoom = view.zoom;
    if (
      Math.abs(sx - scaleX) <= scaleX * 0.04 &&
      Math.abs(sy - scaleY) <= scaleY * 0.04 &&
      Math.abs(x - cx) * sx < 0.1 &&
      Math.abs(y - cy) * sy < 0.1
    )
      return "reuse";
    if (!stable) return "live";
    this.region[0] = x;
    this.region[1] = y;
    this.region[2] = sx;
    this.region[3] = sy;
    return "bake";
  }
}
