const VAR = { alert: 1, big: 2, blade: 3, bladehit: 2, boom: 3, bz: 1, charge: 1, chip: 3, clamp: 1, clash: 2, crush: 3, cutwire: 1, dash: 2, dmr: 1, empty: 1, fell: 1, foot: 3, gate: 1, hit: 3, hurt: 2, hydro: 1, laser: 1, line: 1, measure: 1, mg: 3, ms: 1, ok: 1, pile: 1, quake: 1, radio: 1, ray: 1, repair: 1, rifle: 3, sg: 2, slab: 2, snipe: 1, step: 4, stun: 1, ui: 1, weld: 1, wrench: 1 };
// 一つずつの大きさ。録音は最大音量をそろえてあるので、ここで役割の順に並べる
const VOL = { rifle: .42, mg: .3, sg: .62, dmr: .6, bz: .62, laser: .42, ray: .9, ms: .42, snipe: .6, blade: .6, bladehit: .7, pile: 1, boom: .66, big: 1, fell: .95, hit: .22, hurt: .55, dash: .6, step: .2, stun: .5, alert: .3, ui: .35, ok: .5, radio: .3, repair: .5, empty: .3, crush: .42, chip: .28, slab: .85, clash: .6, quake: 1, measure: .2, cutwire: .55, line: .8, charge: .3, clamp: .7, hydro: .4, wrench: .4, weld: .22, gate: .8, foot: .35 };
export class Sound {
    constructor() {
        this.ctx = null;
        this.vm = .8;
        this.vs = .8;
        this.on = true;
        this.last = {};
        this.buf = {};
        this.gain = {};
        this.srcs = {};
        this.tune = '';
        this.want = '';
        this.thrS = null;
        this.amb = {};
        this.ambWant = '';
        this.next = 0;
        this.beat = 0;
        this.level = 0;
        this.off = {};
        /** 次に鳴らす音の左右。鳴らすたびに中央へ戻る */ this.pan = 0;
    }
    /** 曲と効果音の大きさ(0〜1) */
    volume(m, s) { this.vm = m; this.vs = s; if (!this.ctx)
        return; this.busM.gain.setTargetAtTime(m * 1.25, this.ctx.currentTime, .03); this.busS.gain.setTargetAtTime(s * 1.25, this.ctx.currentTime, .03); }
    unlock() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended')
                this.ctx.resume().catch(() => { });
            return;
        }
        try {
            const c = this.ctx = new AudioContext();
            const cp = c.createDynamicsCompressor();
            cp.threshold.value = -16;
            cp.ratio.value = 6;
            this.out = c.createGain();
            this.out.gain.value = this.on ? .8 : 0;
            this.out.connect(cp).connect(c.destination);
            this.busM = c.createGain();
            this.busS = c.createGain();
            this.busM.gain.value = this.vm * 1.25;
            this.busS.gain.value = this.vs * 1.25;
            this.busM.connect(this.out);
            this.busS.connect(this.out);
            this.nz = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
            const d = this.nz.getChannelData(0);
            for (let i = 0; i < d.length; i++)
                d[i] = Math.random() * 2 - 1;
            const loop = (f, q, type) => { const s = c.createBufferSource(); s.buffer = this.nz; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.busS); s.start(); return [g, b]; };
            const [w, wf] = loop(420, 1.4, 'bandpass');
            this.wind = w;
            w.gain.value = .07;
            const l = c.createOscillator(), lg = c.createGain();
            l.frequency.value = .11;
            lg.gain.value = 190;
            l.connect(lg).connect(wf.frequency);
            l.start();
            this.thr = loop(240, .8, 'lowpass')[0];
            this.mus = c.createGain();
            this.mus.gain.value = .5;
            this.mus.connect(this.busM);
            this.next = c.currentTime + .1;
            this.fetchAll();
        }
        catch {
            this.ctx = null;
        }
    }
    async get(name) { if (this.buf[name])
        return this.buf[name]; const r = await fetch(`snd/${name}.mp3`); if (!r.ok)
        throw new Error(name); const b = await this.ctx.decodeAudioData(await r.arrayBuffer()); return this.buf[name] = b; }
    /** 先に短い音、次に環境音、曲は使う直前に読む */
    async fetchAll() {
        if (this.want)
            this.music(this.want);
        const names = Object.keys(VAR).flatMap(k => Array.from({ length: VAR[k] }, (_, i) => k + i));
        let i = 0;
        const run = async () => { while (i < names.length) {
            const n = names[i++];
            try {
                this.trim(n, await this.get(n));
            }
            catch { /* 合成音で代える */ }
        } };
        await Promise.all([run(), run(), run(), run()]);
        for (const [n, k] of [['l_wind', 'wind'], ['l_town', 'town'], ['l_thrust', 'thr']])
            try {
                const b = await this.get(n), c = this.ctx, s = c.createBufferSource(), g = c.createGain();
                s.buffer = b;
                s.loop = true;
                s.loopStart = .15;
                s.loopEnd = b.duration - .15;
                g.gain.value = 0;
                s.connect(g).connect(this.busS);
                s.start(0, .15 + Math.random());
                if (k === 'thr') {
                    this.thrS = g;
                }
                else {
                    this.amb[k] = g;
                    if (k === 'wind')
                        this.wind.gain.setTargetAtTime(0, c.currentTime, .5);
                }
            }
            catch { /* 合成の風のまま */ }
        this.ambience(this.ambWant);
    }
    // MP3の頭につく無音を測って飛ばす
    trim(n, b) { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .012)
        i++; this.off[n] = Math.max(0, i / b.sampleRate - .002); }
    /** 場所の音。wind:外 town:地下 */
    ambience(k) { this.ambWant = k; if (!this.ctx)
        return; for (const n in this.amb)
        this.amb[n].gain.setTargetAtTime(n === k ? (n === 'wind' ? .16 : .14) : 0, this.ctx.currentTime, .8); }
    /** 曲を替える。戦闘と静けさは重ねて入れ替わる */
    music(t, fade = 1.6) {
        this.want = t;
        const c = this.ctx;
        if (!c || this.tune === t)
            return;
        const old = this.tune;
        this.tune = t;
        if (old && this.gain[old]) {
            const g = this.gain[old], s = this.srcs[old];
            delete this.gain[old];
            delete this.srcs[old];
            g.gain.cancelScheduledValues(c.currentTime);
            g.gain.setTargetAtTime(0, c.currentTime, fade / 3);
            s.stop(c.currentTime + fade * 2.4);
        }
        if (!t)
            return;
        this.get('m_' + t).then(b => { if (this.want !== t || this.tune !== t || this.gain[t])
            return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = .15; s.loopEnd = b.duration - .15; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime({ title: .62, town: .5, field: .6, battle: .42, boss: .46 }[t], c.currentTime + fade); s.connect(g).connect(this.busM); s.start(0, .15); this.gain[t] = g; this.srcs[t] = s; }).catch(() => { this.tune = ''; });
    }
    get synth() { return !Object.keys(this.gain).length && !this.buf['m_' + this.want]; }
    sample(s, v, pan) {
        const n = VAR[s];
        if (!n)
            return false;
        const k = s + (n > 1 ? Math.floor(Math.random() * n) : 0), b = this.buf[k];
        if (!b)
            return false;
        const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
        src.buffer = b;
        src.playbackRate.value = .94 + Math.random() * .12;
        g.gain.value = (VOL[s] ?? .5) * v;
        if (pan) {
            const p = c.createStereoPanner();
            p.pan.value = Math.max(-.7, Math.min(.7, pan));
            src.connect(g).connect(p).connect(this.busS);
        }
        else
            src.connect(g).connect(this.busS);
        src.start(0, this.off[k] || 0);
        return true;
    }
    mute(v) { this.on = !v; if (this.ctx)
        this.out.gain.setTargetAtTime(v ? 0 : .8, this.ctx.currentTime, .03); }
    pause(v) { if (this.ctx)
        (v ? this.ctx.suspend() : this.ctx.resume()).catch(() => { }); }
    boost(v) { if (this.ctx && this.thrS) {
        this.thrS.gain.setTargetAtTime(v * .34, this.ctx.currentTime, .06);
        this.thr.gain.value = 0;
    }
    else if (this.ctx)
        this.thr.gain.setTargetAtTime(v * .3, this.ctx.currentTime, .05); }
    n(t, dur, f0, f1, v, type = 'lowpass', q = .8) { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nz; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(g).connect(this.busS); s.start(t, Math.random()); s.stop(t + dur + .02); }
    o(t, dur, f0, f1, v, type = 'sine', to = this.busS, at = .002) { const c = this.ctx, s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(g).connect(to); s.start(t); s.stop(t + dur + .02); }
    play(s, v = 1) {
        const pan = this.pan;
        this.pan = 0;
        if (!this.ctx || !this.on || this.ctx.state !== 'running' || v < .04)
            return;
        const t = this.ctx.currentTime;
        if (t - (this.last[s] || 0) < .035)
            return;
        this.last[s] = t;
        if (this.sample(s, v, pan))
            return;
        switch (s) {
            case 'rifle':
                this.n(t, .16, 3600, 300, .5 * v);
                this.o(t, .09, 190, 55, .45 * v, 'triangle');
                break;
            case 'mg':
                this.n(t, .08, 4200, 700, .3 * v);
                this.o(t, .05, 230, 80, .22 * v, 'square');
                break;
            case 'sg':
                this.n(t, .32, 2800, 160, .8 * v);
                this.o(t, .16, 150, 42, .6 * v, 'triangle');
                break;
            case 'bz':
                this.n(t, .5, 1500, 110, .7 * v);
                this.o(t, .28, 120, 34, .8 * v);
                break;
            case 'laser':
                this.o(t, .26, 1900, 240, .22 * v, 'sawtooth');
                this.n(t, .2, 6000, 1500, .2 * v, 'highpass');
                break;
            case 'ray':
                this.o(t, .9, 700, 45, .5 * v, 'sawtooth');
                this.n(t, .9, 3000, 90, .7 * v);
                break;
            case 'ms':
                this.n(t, .45, 700, 2600, .28 * v, 'bandpass', 1.5);
                break;
            case 'snipe':
                this.n(t, .45, 5000, 200, .6 * v);
                this.o(t, .2, 420, 50, .4 * v, 'triangle');
                break;
            case 'blade':
                this.n(t, .28, 900, 5200, .5 * v, 'bandpass', 2);
                this.o(t, .25, 320, 90, .25 * v, 'sawtooth');
                break;
            case 'pile':
                this.n(t, .5, 2400, 80, 1 * v);
                this.o(t, .45, 90, 26, 1 * v);
                this.o(t, .3, 1400, 700, .16 * v, 'square');
                break;
            case 'boom':
                this.n(t, .7, 1300, 60, .75 * v);
                this.o(t, .4, 100, 28, .7 * v);
                break;
            case 'big':
                this.n(t, 1.9, 900, 40, 1 * v);
                this.o(t, 1.1, 75, 21, 1 * v);
                break;
            case 'hit':
                this.n(t, .05, 5200, 2200, .16 * v, 'bandpass', 3);
                break;
            case 'hurt':
                this.n(t, .14, 1500, 300, .5 * v, 'bandpass', 1);
                this.o(t, .12, 240, 80, .3 * v, 'square');
                break;
            case 'dash':
                this.n(t, .38, 2300, 240, .65 * v, 'bandpass', .7);
                this.o(t, .2, 95, 40, .5 * v);
                break;
            case 'step':
                this.n(t, .1, 420, 90, .22 * v);
                break;
            case 'stun':
                this.o(t, .5, 880, 110, .3 * v, 'sawtooth');
                this.n(t, .4, 3800, 400, .4 * v);
                break;
            case 'alert':
                this.o(t, .09, 980, 980, .14 * v, 'square');
                this.o(t + .13, .09, 980, 980, .14 * v, 'square');
                break;
            case 'ui':
                this.o(t, .04, 700, 620, .08, 'square');
                break;
            case 'ok':
                this.o(t, .1, 300, 300, .14, 'triangle');
                this.o(t + .08, .2, 450, 450, .14, 'triangle');
                break;
            case 'radio':
                this.n(t, .07, 2500, 1800, .13, 'bandpass', 4);
                break;
            case 'repair':
                this.n(t, .5, 500, 3000, .2, 'bandpass', 3);
                this.o(t, .4, 220, 440, .16, 'triangle');
                break;
            case 'empty':
                this.n(t, .03, 3000, 2400, .16, 'bandpass', 5);
                break;
            case 'charge':
                this.o(t, 1.35, 60, 1900, .10 * v, 'sine', this.busS, .5);
                this.n(t, 1.3, 200, 5200, .06 * v, 'bandpass', 6);
                break;
            case 'line':
                this.o(t, .05, 5200, 5200, .25, 'sine');
                this.n(t + .62, 2.8, 1900, 34, 1.2);
                this.o(t + .62, 2.2, 62, 19, 1.2);
                this.o(t + .62, 3.4, 131, 128, .10, 'sawtooth');
                for (let i = 0; i < 6; i++)
                    this.n(t + .9 + i * .28, 1.2, 700 - i * 80, 40, .55 - i * .07);
                break;
            case 'slab':
                this.n(t, .5, 800, 50, .8 * v);
                this.o(t, .5, 70, 28, 1 * v);
                this.o(t, .7, 420, 405, .05 * v, 'square');
                break;
            case 'clash':
                this.o(t, .7, 2300, 2240, .16 * v, 'triangle');
                this.o(t, .5, 3370, 3300, .10 * v, 'triangle');
                this.n(t, .12, 7000, 3000, .5 * v, 'highpass');
                break;
            case 'quake':
                this.n(t, 3.2, 160, 40, .9 * v);
                this.o(t, 3, 34, 26, .7 * v, 'sine', this.busS, .8);
                break;
            case 'measure':
                this.o(t, .05, 1500, 1500, .07 * v, 'sine');
                break;
            case 'cutwire':
                this.o(t, .5, 1800, 160, .2 * v, 'sawtooth');
                this.n(t, .3, 6000, 900, .4 * v);
                break;
            case 'crush':
                this.n(t, .22, 1900, 200, .32 * v);
                break;
        }
    }
    /** 低い弦と鼓動。level 0:静けさ 1:戦闘 2:決戦 */
    tick() {
        const c = this.ctx;
        if (!c || c.state !== 'running' || !this.synth)
            return;
        if (this.next < c.currentTime - 1)
            this.next = c.currentTime + .05;
        while (this.next < c.currentTime + .25) {
            const t = this.next, b = this.beat++, L = this.level, st = L > 1 ? .2 : .24, root = [41.2, 41.2, 49, 36.7][(b >> 5) & 3];
            if (b % 16 === 0)
                for (const k of [1, 1.5, 2.005])
                    this.o(t, st * 17, root * k, root * k, L ? .07 : .05, 'sawtooth', this.lp(t, L ? 420 : 240, st * 17), 1);
            if (L) {
                if (b % 8 === 0 || (L > 1 && b % 8 === 5))
                    this.o(t, .28, 95, 32, .42, 'sine', this.mus);
                if ((b * 5) % 8 < (L > 1 ? 5 : 3))
                    this.o(t, .16, root * 2, root * 2, .1, 'square', this.lp(t, 520, .2));
                if (L > 1 && b % 4 === 2)
                    this.n(t, .06, 7000, 5000, .035, 'highpass');
            }
            else if (b % 32 === 12) {
                const f = [329.6, 293.7, 246.9, 392][(b >> 5) & 3];
                this.o(t, 3.4, f, f, .035, 'triangle', this.mus, .1);
                this.o(t + .7, 3, f * .75, f * .75, .025, 'triangle', this.mus, .1);
            }
            this.next += st;
        }
    }
    lp(t, f, d) { const b = this.ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.linearRampToValueAtTime(f * .5, t + d); b.connect(this.mus); setTimeout(() => b.disconnect(), (d + 2) * 1000); return b; }
}
