// 効果音と曲。CC0の録音から作った snd/*.mp3 を鳴らし、読めないときだけ合成音で代える
type Snd =
  | "rifle"
  | "mg"
  | "sg"
  | "bz"
  | "laser"
  | "ray"
  | "ms"
  | "blade"
  | "pile"
  | "boom"
  | "big"
  | "hit"
  | "hurt"
  | "dash"
  | "step"
  | "stun"
  | "alert"
  | "ui"
  | "ok"
  | "radio"
  | "repair"
  | "empty"
  | "snipe"
  | "crush"
  | "line"
  | "charge"
  | "slab"
  | "clash"
  | "quake"
  | "measure"
  | "cutwire"
  | "dmr"
  | "bladehit"
  | "fell"
  | "chip"
  | "clamp"
  | "hydro"
  | "wrench"
  | "weld"
  | "gate"
  | "foot";
export type Tune = "" | "title" | "town" | "field" | "battle" | "boss";
const VAR: Record<string, number> = {
  alert: 1,
  big: 2,
  blade: 3,
  bladehit: 2,
  boom: 3,
  bz: 1,
  charge: 1,
  chip: 3,
  clamp: 1,
  clash: 2,
  crush: 3,
  cutwire: 1,
  dash: 2,
  dmr: 1,
  empty: 1,
  fell: 1,
  foot: 3,
  gate: 1,
  hit: 3,
  hurt: 2,
  hydro: 1,
  laser: 1,
  line: 1,
  measure: 1,
  mg: 3,
  ms: 1,
  ok: 1,
  pile: 1,
  quake: 1,
  radio: 1,
  ray: 1,
  repair: 1,
  rifle: 3,
  sg: 2,
  slab: 2,
  snipe: 1,
  step: 4,
  stun: 1,
  ui: 1,
  weld: 1,
  wrench: 1,
};
// 一つずつの大きさ。録音は最大音量をそろえてあるので、ここで役割の順に並べる
const VOL: Record<string, number> = {
  rifle: 0.42,
  mg: 0.3,
  sg: 0.62,
  dmr: 0.6,
  bz: 0.62,
  laser: 0.42,
  ray: 0.9,
  ms: 0.42,
  snipe: 0.6,
  blade: 0.6,
  bladehit: 0.7,
  pile: 1,
  boom: 0.66,
  big: 1,
  fell: 0.95,
  hit: 0.22,
  hurt: 0.55,
  dash: 0.6,
  step: 0.2,
  stun: 0.5,
  alert: 0.3,
  ui: 0.35,
  ok: 0.5,
  radio: 0.3,
  repair: 0.5,
  empty: 0.3,
  crush: 0.42,
  chip: 0.28,
  slab: 0.85,
  clash: 0.6,
  quake: 1,
  measure: 0.2,
  cutwire: 0.55,
  line: 0.8,
  charge: 0.3,
  clamp: 0.7,
  hydro: 0.4,
  wrench: 0.4,
  weld: 0.22,
  gate: 0.8,
  foot: 0.35,
};
export class Sound {
  ctx: AudioContext | null = null;
  private out!: GainNode;
  private busM!: GainNode;
  private busS!: GainNode;
  private vm = 0.8;
  private vs = 0.8;
  /** 曲と効果音の大きさ(0〜1) */
  volume(m: number, s: number) {
    this.vm = m;
    this.vs = s;
    if (!this.ctx) return;
    this.busM.gain.setTargetAtTime(m * 1.25, this.ctx.currentTime, 0.03);
    this.busS.gain.setTargetAtTime(s * 1.25, this.ctx.currentTime, 0.03);
  }
  private nz!: AudioBuffer;
  private wind!: GainNode;
  private thr!: GainNode;
  private mus!: GainNode;
  on = true;
  private last: Record<string, number> = {};
  private buf: Record<string, AudioBuffer> = {};
  private gain: Record<string, GainNode> = {};
  private srcs: Record<string, AudioBufferSourceNode> = {};
  private tune: Tune = "";
  private want: Tune = "";
  private thrS: GainNode | null = null;
  private amb: Record<string, GainNode> = {};
  private ambWant = "";
  private next = 0;
  private beat = 0;
  level = 0;
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const c = (this.ctx = new AudioContext());
      const cp = c.createDynamicsCompressor();
      cp.threshold.value = -16;
      cp.ratio.value = 6;
      this.out = c.createGain();
      this.out.gain.value = this.on ? 0.8 : 0;
      this.out.connect(cp).connect(c.destination);
      this.busM = c.createGain();
      this.busS = c.createGain();
      this.busM.gain.value = this.vm * 1.25;
      this.busS.gain.value = this.vs * 1.25;
      this.busM.connect(this.out);
      this.busS.connect(this.out);
      this.nz = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.nz.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (f: number, q: number, type: BiquadFilterType) => {
        const s = c.createBufferSource();
        s.buffer = this.nz;
        s.loop = true;
        const b = c.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        const g = c.createGain();
        g.gain.value = 0;
        s.connect(b).connect(g).connect(this.busS);
        s.start();
        return [g, b] as const;
      };
      const [w, wf] = loop(420, 1.4, "bandpass");
      this.wind = w;
      w.gain.value = 0.07;
      const l = c.createOscillator(),
        lg = c.createGain();
      l.frequency.value = 0.11;
      lg.gain.value = 190;
      l.connect(lg).connect(wf.frequency);
      l.start();
      this.thr = loop(240, 0.8, "lowpass")[0];
      this.mus = c.createGain();
      this.mus.gain.value = 0.5;
      this.mus.connect(this.busM);
      this.next = c.currentTime + 0.1;
      this.fetchAll().catch((error) => console.error("音声の読み込みに失敗しました", error));
    } catch {
      this.ctx = null;
    }
  }
  private async get(name: string) {
    if (this.buf[name]) return this.buf[name];
    const r = await fetch(`snd/${name}.mp3`);
    if (!r.ok) throw new Error(name);
    const b = await this.ctx!.decodeAudioData(await r.arrayBuffer());
    return (this.buf[name] = b);
  }
  /** 先に短い音、次に環境音、曲は使う直前に読む */
  private async fetchAll() {
    if (this.want) this.music(this.want);
    const names = Object.keys(VAR).flatMap((k) => Array.from({ length: VAR[k] }, (_, i) => k + i));
    let i = 0;
    const run = async () => {
      while (i < names.length) {
        const n = names[i++];
        try {
          this.trim(n, await this.get(n));
        } catch {
          /* 合成音で代える */
        }
      }
    };
    await Promise.all([run(), run(), run(), run()]);
    for (const [n, k] of [
      ["l_wind", "wind"],
      ["l_town", "town"],
      ["l_thrust", "thr"],
    ])
      try {
        const b = await this.get(n),
          c = this.ctx!,
          s = c.createBufferSource(),
          g = c.createGain();
        s.buffer = b;
        s.loop = true;
        s.loopStart = 0.15;
        s.loopEnd = b.duration - 0.15;
        g.gain.value = 0;
        s.connect(g).connect(this.busS);
        s.start(0, 0.15 + Math.random());
        if (k === "thr") {
          this.thrS = g;
        } else {
          this.amb[k] = g;
          if (k === "wind") this.wind.gain.setTargetAtTime(0, c.currentTime, 0.5);
        }
      } catch {
        /* 合成の風のまま */
      }
    this.ambience(this.ambWant);
  }
  private off: Record<string, number> = {};
  // MP3の頭につく無音を測って飛ばす
  private trim(n: string, b: AudioBuffer) {
    const d = b.getChannelData(0);
    let i = 0;
    while (i < d.length && Math.abs(d[i]) < 0.012) i++;
    this.off[n] = Math.max(0, i / b.sampleRate - 0.002);
  }
  /** 場所の音。wind:外 town:地下 */
  ambience(k: string) {
    this.ambWant = k;
    if (!this.ctx) return;
    for (const n in this.amb)
      this.amb[n].gain.setTargetAtTime(
        n === k ? (n === "wind" ? 0.16 : 0.14) : 0,
        this.ctx.currentTime,
        0.8,
      );
  }
  /** 曲を替える。戦闘と静けさは重ねて入れ替わる */
  music(t: Tune, fade = 1.6) {
    this.want = t;
    const c = this.ctx;
    if (!c || this.tune === t) return;
    const old = this.tune;
    this.tune = t;
    if (old && this.gain[old]) {
      const g = this.gain[old],
        s = this.srcs[old];
      delete this.gain[old];
      delete this.srcs[old];
      g.gain.cancelScheduledValues(c.currentTime);
      g.gain.setTargetAtTime(0, c.currentTime, fade / 3);
      s.stop(c.currentTime + fade * 2.4);
    }
    if (!t) return;
    this.get("m_" + t)
      .then((b) => {
        if (this.want !== t || this.tune !== t || this.gain[t]) return;
        const s = c.createBufferSource(),
          g = c.createGain();
        s.buffer = b;
        s.loop = true;
        s.loopStart = 0.15;
        s.loopEnd = b.duration - 0.15;
        g.gain.setValueAtTime(0, c.currentTime);
        g.gain.linearRampToValueAtTime(
          { title: 0.62, town: 0.5, field: 0.6, battle: 0.42, boss: 0.46 }[t],
          c.currentTime + fade,
        );
        s.connect(g).connect(this.busM);
        s.start(0, 0.15);
        this.gain[t] = g;
        this.srcs[t] = s;
      })
      .catch(() => {
        this.tune = "";
      });
  }
  get synth() {
    return !Object.keys(this.gain).length && !this.buf["m_" + this.want];
  }
  private sample(s: Snd, v: number, pan: number) {
    const n = VAR[s];
    if (!n) return false;
    const k = s + (n > 1 ? Math.floor(Math.random() * n) : 0),
      b = this.buf[k];
    if (!b) return false;
    const c = this.ctx!,
      src = c.createBufferSource(),
      g = c.createGain();
    src.buffer = b;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = (VOL[s] ?? 0.5) * v;
    if (pan) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      src.connect(g).connect(p).connect(this.busS);
    } else src.connect(g).connect(this.busS);
    src.start(0, this.off[k] || 0);
    return true;
  }
  mute(v: boolean) {
    this.on = !v;
    if (this.ctx) this.out.gain.setTargetAtTime(v ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }
  pause(v: boolean) {
    if (this.ctx) (v ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }
  boost(v: number) {
    if (this.ctx && this.thrS) {
      this.thrS.gain.setTargetAtTime(v * 0.34, this.ctx.currentTime, 0.06);
      this.thr.gain.value = 0;
    } else if (this.ctx) this.thr.gain.setTargetAtTime(v * 0.3, this.ctx.currentTime, 0.05);
  }
  private n(
    t: number,
    dur: number,
    f0: number,
    f1: number,
    v: number,
    type: BiquadFilterType = "lowpass",
    q = 0.8,
  ) {
    const c = this.ctx!,
      s = c.createBufferSource();
    s.buffer = this.nz;
    const b = c.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(b).connect(g).connect(this.busS);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }
  private o(
    t: number,
    dur: number,
    f0: number,
    f1: number,
    v: number,
    type: OscillatorType = "sine",
    to: AudioNode = this.busS,
    at = 0.002,
  ) {
    const c = this.ctx!,
      s = c.createOscillator();
    s.type = type;
    s.frequency.setValueAtTime(f0, t);
    s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + at);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(g).connect(to);
    s.start(t);
    s.stop(t + dur + 0.02);
  }
  /** 次に鳴らす音の左右。鳴らすたびに中央へ戻る */ pan = 0;
  play(s: Snd, v = 1) {
    const pan = this.pan;
    this.pan = 0;
    if (!this.ctx || !this.on || this.ctx.state !== "running" || v < 0.04) return;
    const t = this.ctx.currentTime;
    if (t - (this.last[s] || 0) < 0.035) return;
    this.last[s] = t;
    if (this.sample(s, v, pan)) return;
    switch (s) {
      case "rifle":
        this.n(t, 0.16, 3600, 300, 0.5 * v);
        this.o(t, 0.09, 190, 55, 0.45 * v, "triangle");
        break;
      case "mg":
        this.n(t, 0.08, 4200, 700, 0.3 * v);
        this.o(t, 0.05, 230, 80, 0.22 * v, "square");
        break;
      case "sg":
        this.n(t, 0.32, 2800, 160, 0.8 * v);
        this.o(t, 0.16, 150, 42, 0.6 * v, "triangle");
        break;
      case "bz":
        this.n(t, 0.5, 1500, 110, 0.7 * v);
        this.o(t, 0.28, 120, 34, 0.8 * v);
        break;
      case "laser":
        this.o(t, 0.26, 1900, 240, 0.22 * v, "sawtooth");
        this.n(t, 0.2, 6000, 1500, 0.2 * v, "highpass");
        break;
      case "ray":
        this.o(t, 0.9, 700, 45, 0.5 * v, "sawtooth");
        this.n(t, 0.9, 3000, 90, 0.7 * v);
        break;
      case "ms":
        this.n(t, 0.45, 700, 2600, 0.28 * v, "bandpass", 1.5);
        break;
      case "snipe":
        this.n(t, 0.45, 5000, 200, 0.6 * v);
        this.o(t, 0.2, 420, 50, 0.4 * v, "triangle");
        break;
      case "blade":
        this.n(t, 0.28, 900, 5200, 0.5 * v, "bandpass", 2);
        this.o(t, 0.25, 320, 90, 0.25 * v, "sawtooth");
        break;
      case "pile":
        this.n(t, 0.5, 2400, 80, 1 * v);
        this.o(t, 0.45, 90, 26, 1 * v);
        this.o(t, 0.3, 1400, 700, 0.16 * v, "square");
        break;
      case "boom":
        this.n(t, 0.7, 1300, 60, 0.75 * v);
        this.o(t, 0.4, 100, 28, 0.7 * v);
        break;
      case "big":
        this.n(t, 1.9, 900, 40, 1 * v);
        this.o(t, 1.1, 75, 21, 1 * v);
        break;
      case "hit":
        this.n(t, 0.05, 5200, 2200, 0.16 * v, "bandpass", 3);
        break;
      case "hurt":
        this.n(t, 0.14, 1500, 300, 0.5 * v, "bandpass", 1);
        this.o(t, 0.12, 240, 80, 0.3 * v, "square");
        break;
      case "dash":
        this.n(t, 0.38, 2300, 240, 0.65 * v, "bandpass", 0.7);
        this.o(t, 0.2, 95, 40, 0.5 * v);
        break;
      case "step":
        this.n(t, 0.1, 420, 90, 0.22 * v);
        break;
      case "stun":
        this.o(t, 0.5, 880, 110, 0.3 * v, "sawtooth");
        this.n(t, 0.4, 3800, 400, 0.4 * v);
        break;
      case "alert":
        this.o(t, 0.09, 980, 980, 0.14 * v, "square");
        this.o(t + 0.13, 0.09, 980, 980, 0.14 * v, "square");
        break;
      case "ui":
        this.o(t, 0.04, 700, 620, 0.08, "square");
        break;
      case "ok":
        this.o(t, 0.1, 300, 300, 0.14, "triangle");
        this.o(t + 0.08, 0.2, 450, 450, 0.14, "triangle");
        break;
      case "radio":
        this.n(t, 0.07, 2500, 1800, 0.13, "bandpass", 4);
        break;
      case "repair":
        this.n(t, 0.5, 500, 3000, 0.2, "bandpass", 3);
        this.o(t, 0.4, 220, 440, 0.16, "triangle");
        break;
      case "empty":
        this.n(t, 0.03, 3000, 2400, 0.16, "bandpass", 5);
        break;
      case "charge":
        this.o(t, 1.35, 60, 1900, 0.1 * v, "sine", this.busS, 0.5);
        this.n(t, 1.3, 200, 5200, 0.06 * v, "bandpass", 6);
        break;
      case "line":
        this.o(t, 0.05, 5200, 5200, 0.25, "sine");
        this.n(t + 0.62, 2.8, 1900, 34, 1.2);
        this.o(t + 0.62, 2.2, 62, 19, 1.2);
        this.o(t + 0.62, 3.4, 131, 128, 0.1, "sawtooth");
        for (let i = 0; i < 6; i++)
          this.n(t + 0.9 + i * 0.28, 1.2, 700 - i * 80, 40, 0.55 - i * 0.07);
        break;
      case "slab":
        this.n(t, 0.5, 800, 50, 0.8 * v);
        this.o(t, 0.5, 70, 28, 1 * v);
        this.o(t, 0.7, 420, 405, 0.05 * v, "square");
        break;
      case "clash":
        this.o(t, 0.7, 2300, 2240, 0.16 * v, "triangle");
        this.o(t, 0.5, 3370, 3300, 0.1 * v, "triangle");
        this.n(t, 0.12, 7000, 3000, 0.5 * v, "highpass");
        break;
      case "quake":
        this.n(t, 3.2, 160, 40, 0.9 * v);
        this.o(t, 3, 34, 26, 0.7 * v, "sine", this.busS, 0.8);
        break;
      case "measure":
        this.o(t, 0.05, 1500, 1500, 0.07 * v, "sine");
        break;
      case "cutwire":
        this.o(t, 0.5, 1800, 160, 0.2 * v, "sawtooth");
        this.n(t, 0.3, 6000, 900, 0.4 * v);
        break;
      case "crush":
        this.n(t, 0.22, 1900, 200, 0.32 * v);
        break;
    }
  }
  /** 低い弦と鼓動。level 0:静けさ 1:戦闘 2:決戦 */
  tick() {
    const c = this.ctx;
    if (!c || c.state !== "running" || !this.synth) return;
    if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.25) {
      const t = this.next,
        b = this.beat++,
        L = this.level,
        st = L > 1 ? 0.2 : 0.24,
        root = [41.2, 41.2, 49, 36.7][(b >> 5) & 3];
      if (b % 16 === 0)
        for (const k of [1, 1.5, 2.005])
          this.o(
            t,
            st * 17,
            root * k,
            root * k,
            L ? 0.07 : 0.05,
            "sawtooth",
            this.lp(t, L ? 420 : 240, st * 17),
            1,
          );
      if (L) {
        if (b % 8 === 0 || (L > 1 && b % 8 === 5)) this.o(t, 0.28, 95, 32, 0.42, "sine", this.mus);
        if ((b * 5) % 8 < (L > 1 ? 5 : 3))
          this.o(t, 0.16, root * 2, root * 2, 0.1, "square", this.lp(t, 520, 0.2));
        if (L > 1 && b % 4 === 2) this.n(t, 0.06, 7000, 5000, 0.035, "highpass");
      } else if (b % 32 === 12) {
        const f = [329.6, 293.7, 246.9, 392][(b >> 5) & 3];
        this.o(t, 3.4, f, f, 0.035, "triangle", this.mus, 0.1);
        this.o(t + 0.7, 3, f * 0.75, f * 0.75, 0.025, "triangle", this.mus, 0.1);
      }
      this.next += st;
    }
  }
  private lp(t: number, f: number, d: number) {
    const b = this.ctx!.createBiquadFilter();
    b.type = "lowpass";
    b.frequency.setValueAtTime(f, t);
    b.frequency.linearRampToValueAtTime(f * 0.5, t + d);
    b.connect(this.mus);
    setTimeout(() => b.disconnect(), (d + 2) * 1000);
    return b;
  }
}
export type SoundName = Snd;
