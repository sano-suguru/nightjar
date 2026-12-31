// 冒頭の映像。すべてゲーム内の描画で作り、いつでも飛ばせる
import { tr } from './i18n.js';
import { mech, person } from './models.js';
import { builder, paint, shifted, OX, OY } from './shaftmap.js';
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ez = (v) => { v = cl(v); return v * v * (3 - 2 * v); }, mix = (a, b, k) => a + (b - a) * k;
// [始まり, 終わり, 文]
const TEXT = [
    [1.2, 4.6, '空を冷やしすぎた。'],
    [6.6, 11.4, '気象制御網|「天蓋」が|止まらなくなって|三十年。<br>灰の混じった雪が、|街を一つずつ|埋めていった。'],
    [13.6, 16.6, '人は、|熱源を抱えた|七つの塔に|逃げこんだ。'],
    [17.6, 21.2, '三年前、|七つめの塔アズマの|熱が止まった。'],
    [23.6, 26.6, '十一万人が、|一晩で凍えた。'],
    [28.6, 32.0, 'その街の防衛隊、夜鳥隊。<br>生き残ったのは、|一人と一機。'],
    [33.6, 36.4, '操縦士の名は、|ヨダカ。'],
];
export const FILM_LEN = 37.5;
export class Film {
    constructor(el, snd, sp) {
        this.el = el;
        this.snd = snd;
        this.sp = sp;
        this.t = 0;
        this.cue = 0;
        this.text = '';
        this.px = 0;
        this.py = 0;
        this.cut = -1;
        el.innerHTML = '';
    }
    render(r, w, uv, T, dt) {
        const t = this.t += dt, cues = [[.2, () => this.snd.ambience('wind')], [6.2, () => this.snd.play('quake', .8)], [18.6, () => this.snd.play('slab', .9)], [19.8, () => this.snd.play('slab', .75)], [21.0, () => this.snd.play('slab', .6)], [22.2, () => this.snd.play('slab', .5)], [23.2, () => this.snd.play('big', .35)], [31.4, () => this.snd.play('charge', .8)], [32.2, () => this.snd.play('hydro')], [33.8, () => this.snd.play('clamp', .8)], [34.8, () => this.snd.play('step', 3)]];
        while (this.cue < cues.length && t > cues[this.cue][0])
            cues[this.cue++][1]();
        const tx = TEXT.find(q => t > q[0] && t < q[1]), s = tx ? tr(tx[2]) : '';
        if (s !== this.text) {
            this.text = s;
            if (s) {
                this.el.innerHTML = `<p>${s.split('<br>').map(l => l.split('|').map(w => `<span>${w}</span>`).join('')).join('<br>')}</p>`;
            }
            else
                this.el.firstElementChild?.classList.add('off');
        }
        const W = r.w, H = r.h, base = Math.sqrt(W * H), scene = t < 5.6 ? 0 : t < 12.6 ? 1 : t < 27.6 ? 2 : 3, first = scene !== this.cut;
        this.cut = scene;
        void first;
        r.offX = r.offY = r.speed = r.hurt = 0;
        r.cuts = [];
        r.snow = 1;
        r.beams = w.beams;
        const fade = (a, b, d = .7) => Math.max(1 - cl((t - a) / d), cl((t - b + d) / d));
        const o = shifted(r);
        let cx = OX, cy = OY, z = 1, tl = 1;
        if (scene === 0) {
            const k = t / 5.6;
            cx = OX + mix(220, -60, ez(k));
            cy = OY + mix(-5200, -4300, k);
            z = base / mix(2300, 1500, ez(k));
            tl = mix(.35, .9, ez(k));
            r.amb = [.80, .82, .86];
            r.storm = .12;
            r.dim = fade(0, 5.6, 1);
        }
        else if (scene === 1) {
            const k = (t - 5.6) / 7;
            cx = OX + mix(-200, 60, k);
            cy = OY - 5150;
            z = base / mix(1500, 1900, ez(k));
            tl = .72;
            r.amb = [.74, .77, .82];
            r.storm = .35;
            r.dim = fade(5.6, 12.6);
            builder(o, -2300 + k * 3000, -5000, -330, -.07, T, 1);
        }
        else if (scene === 2) {
            const k = (t - 12.6) / 15, y0 = OY - 5600;
            cx = OX + 20;
            cy = y0 - mix(-60, 150, ez(k));
            z = base / mix(1050, 1900, ez(k));
            tl = 1;
            r.storm = .5;
            const dk = ez((t - 18.4) / 5);
            r.amb = [mix(.62, .30, dk), mix(.65, .33, dk), mix(.72, .40, dk)];
            r.dim = fade(12.6, 27.6, 1);
            r.beams = [];
            const X = OX, Y = y0 - 260, b = (x, y, z0, z1, a, d, c) => r.box(r.mid, x, y, z0, a, d, z1 - z0, 0, 0, c, c * 1.01, c * 1.05, 1, 0, (x * 7 % 97) / 97);
            b(X, Y, -7000, 260, 460, 300, .30);
            b(X - 270, Y + 20, -7000, 120, 130, 220, .27);
            b(X + 280, Y + 10, -7000, 190, 140, 240, .28);
            b(X, Y - 20, 260, 330, 300, 180, .33);
            b(X + 60, Y - 30, 330, 420, 60, 60, .28);
            for (let i = 0; i < 6; i++)
                b(X, Y + 6, -900 + i * 190, -880 + i * 190, 486, 316, .36);
            for (let j = 0; j < 26; j++)
                for (let i = 0; i < 21; i++) {
                    const h = Math.abs(Math.sin(i * 12.99 + j * 78.23) * 43758.5) % 1;
                    if (h < .26 || Math.abs((j * 40 - 860) % 190) < 12)
                        continue;
                    const off = 18.5 + Math.floor(j / 6.5) * 1.2 + (h - .5) * .5, on = t < off ? .55 + h * .5 : t < off + .12 ? 1.5 : 0;
                    const x = X - 210 + i * 21, zz = -860 + j * 42;
                    if (on)
                        r.box(r.mid, x, Y + 151, zz, 9, 3, 13, 0, 0, 1, .74, .46, 3, on, h);
                }
            for (let i = 0; i < 4; i++)
                if (t < 18.6 + i * 1.2)
                    r.addLight(X, Y + 160, 160 - 260 * (3 - i), 330, .35, .22, .11);
        }
        else {
            const u = t - 27.6, x = OX, y = OY - 1810;
            r.beams = w.beams;
            r.dim = Math.max(fade(27.6, FILM_LEN, 1.2));
            r.amb = [.46, .49, .56];
            r.storm = .5;
            const rise = ez((t - 32.2) / 1.8), dip = 11 * (1 - rise) + 2.2 * Math.max(0, Math.sin(cl((t - 33.8) / .5) * 3.14));
            z = Math.min(W, H) / mix(120, 210, ez(u / 11));
            tl = mix(.86, .98, ez(u / 11));
            cx = x + 4;
            cy = y - 6 - 12 * rise;
            const eye = t > 31.5 ? cl((t - 31.5) * 3) * (t < 32.1 && Math.sin(t * 60) > 0 ? .3 : 1) : 0;
            mech(r, { wing: true, x, y, z: 0, leg: 1.35, aim: 1.5, phase: 0, flash: 0, rec: [0, 0, 0], slash: 0, boost: 0, tone: [.80, .82, .85], trim: [.24, .27, .33], eye: eye ? [.75 * eye, .92 * eye, 1 * eye] : [.05, .05, .06], t: T, lag: -1.57 + Math.sin(T) * .1, dip, wear: .5 }, this.sp);
            if (eye) {
                r.addSpr(1, x, y + 6, 33 - dip, 9, 9, 0, .7, .88, 1, .6 * eye);
                r.addLight(x, y + 26, 18, 60, .3 * eye, .36 * eye, .42 * eye);
            }
            // 三年ぶんの雪。立ち上がると落ちる
            const S = [[0, -5, 30.5, 10, 7, 2.2], [-12.4, 0, 33, 7.5, 9, 2.2], [12.4, 0, 33, 7.5, 9, 2.2], [0, 1.4, 36, 5.2, 5.6, 1.8], [-14, 14, 26, 2.6, 11, 1.4], [-9, -4, 40, 7, 8, 1.8]];
            S.forEach(([a, b, h, sx, sy, sz], i) => { const f = cl((t - 32.3 - i * .12) * 1.4), zz = h - 11 * (1 - rise) - f * f * 60; if (zz > 0)
                r.addBox(x + a * (1 + f * .8), y + b, zz, sx * (1 - f * .4), sy * (1 - f * .4), sz, f, .25, .80, .82, .85, 3);
            else if (t < 35.2)
                for (let k = 0; k < 2; k++)
                    r.addSpr(0, x + a * 1.8 + (k - .5) * 9, y + b + 6, 4, 8 + (t - 32.8) * 8, 8 + (t - 32.8) * 8, i + k, .8, .82, .85, .4 * cl(35.2 - t), i * .17); });
            for (let i = 0; i < 9; i++) {
                const a = i * .7, d = 15 + (i % 3) * 5;
                r.addSpr(0, x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 1.3, .5, 26, 18, a, .78, .80, .84, .5, i * .13);
            }
            person(r, x + 34, y + 20, 0, Math.PI + .5, 0, { coat: [.56, .56, .56], hood: [.3, .3, .3], scarf: [.72, .13, .08], gear: 'pilot', wind: .9, h: 1 });
            r.addLight(x + 32, y + 24, 6, 34, .34, .22, .11);
        }
        paint(o, uv);
        r.camX = cx;
        r.camY = cy;
        r.zoom = z;
        r.tilt = tl;
        w.render(r, T, dt);
        this.px = cx;
        this.py = cy;
        return t >= FILM_LEN;
    }
}
