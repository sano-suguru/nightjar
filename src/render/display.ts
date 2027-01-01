import type { Town } from "../game/town";
import type { Hud } from "../ui/hud";
import { atlas } from "../world/shaftmap";
import { World } from "../world/world";
import { AdaptiveQuality } from "./adaptive-quality";
import { Renderer } from "./gl";

export class Display {
  renderer: Renderer;
  readonly signs;
  private shaft?: World;
  private width = 0;
  private height = 0;
  private readonly adaptive = new AdaptiveQuality();

  constructor(canvas: HTMLCanvasElement, lite: boolean, touch: boolean) {
    this.renderer = new Renderer(canvas);
    this.signs = atlas();
    this.renderer.setAtlas(this.signs.cv);
    this.configure(lite, touch);
    this.measure();
  }

  get stage() {
    return (this.shaft ??= new World(82, "shaft"));
  }

  configure(lite: boolean, touch: boolean) {
    this.renderer.lite = lite;
    this.renderer.quality = lite ? 0.6 : touch ? 0.85 : 1;
    this.adaptive.reset();
  }

  measure() {
    const { width, height } = this.renderer.cv.getBoundingClientRect();
    this.adaptive.reset();
    this.width = width;
    this.height = height;
  }

  fit(hud: Hud, touch: boolean) {
    const { width, height } = this;
    this.renderer.resize(width, height);
    const k = touch ? 1 : Math.max(1, Math.min(2.6, width / 1360, height / 765));
    if (Math.abs(k - hud.k) > 0.01) {
      hud.k = k;
      document.documentElement.style.setProperty("--ui", k.toFixed(3));
    }
  }

  load(level: World | Town) {
    const r = this.renderer;
    if (r.scar === level.scar) return false;
    this.adaptive.reset();
    r.setGround("ground" in level ? level.ground : null, level.W, level.H, level.scar);
    r.far.n = 0;
    level.far(r);
    r.hurt = r.speed = 0;
    r.veil = true;
    return true;
  }

  adapt(intervalMs: number) {
    this.adaptive.sample(this.renderer, intervalMs);
  }

  restore(level: World | Town) {
    const previous = this.renderer;
    const r = new Renderer(previous.cv);
    this.renderer = r;
    r.setAtlas(this.signs.cv);
    if (level.scar === previous.scar) {
      this.load(level);
      r.camX = previous.camX;
      r.camY = previous.camY;
      r.zoom = previous.zoom;
      r.tilt = previous.tilt;
    }
    r.lite = previous.lite;
    r.quality = previous.quality;
    this.measure();
  }
}
