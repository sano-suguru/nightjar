const FRAME_BUDGET_MS = 24;
const QUALITY_STEP = 0.15;
export const MIN_QUALITY = 0.5;

interface QualitySettings {
  quality: number;
  lite: boolean;
}

export class AdaptiveQuality {
  private frames = 0;
  private elapsed = 0;
  private slowest = 0;

  reset() {
    this.frames = this.elapsed = this.slowest = 0;
  }

  sample(view: QualitySettings, intervalMs: number) {
    if (intervalMs <= 0 || (view.quality <= MIN_QUALITY && view.lite)) return;

    // 初回のコンパイルや復帰で一度だけ止まっても画質を下げない。
    const dt = Math.min(200, intervalMs);
    this.frames++;
    this.elapsed += dt;
    this.slowest = Math.max(this.slowest, dt);
    const elapsed = this.elapsed - this.slowest;
    if (elapsed < 750) return;
    const mean = elapsed / (this.frames - 1);
    this.reset();
    if (mean <= FRAME_BUDGET_MS) return;

    if (view.quality <= MIN_QUALITY) {
      view.lite = true;
      return;
    }

    // 画素数は描画倍率の2乗に比例する。大幅に遅いときは中間サイズへの再確保を省く。
    const target = view.quality * Math.sqrt(FRAME_BUDGET_MS / mean);
    const steps = Math.max(1, Math.floor((view.quality - target) / QUALITY_STEP));
    view.quality = Math.max(MIN_QUALITY, view.quality - steps * QUALITY_STEP);
  }
}
