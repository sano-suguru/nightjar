// 戦闘中の計器。2Dキャンバスに描く
import { tr, lang, face } from './i18n.js';
const NUM = '"Saira Condensed","Zen Kaku Gothic New",sans-serif', JP0 = '"Zen Kaku Gothic New","Hiragino Sans",sans-serif';
let JP = JP0;
const INK = '#f1f2f3', RED = '#ff4433', DIM = 'rgba(14,15,18,.62)';
/** 座標をk分の一に縮めて見せる窓 */
export function scaled(r, k) { if (k === 1)
    return r; const o = Object.create(r, { w: { value: r.w / k }, h: { value: r.h / k }, zoom: { value: r.zoom / k } }); o.toScreen = (x, y, z) => { const [a, b] = r.toScreen(x, y, z); return [a / k, b / k]; }; return o; }
export class Hud {
    constructor(cv) {
        this.cv = cv;
        this.apLag = 1;
        this.pin = 0;
        this.touch = false;
        this.mapA = 1;
        this.w = 0;
        this.h = 0;
        this.ins = { t: 0, r: 0, b: 0, l: 0 };
        this.seg = new Map();
        /** 大きな画面では表示ごと拡大する */ this.k = 1;
        this.g = cv.getContext('2d');
    }
    clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height); }
    bar(x, y, w, h, v, c, lag = 0) { const g = this.g; g.fillStyle = DIM; g.fillRect(x - 1, y - 1, w + 2, h + 2); lag = Math.min(1, lag); if (lag > v) {
        g.fillStyle = 'rgba(255,90,70,.75)';
        g.fillRect(x, y, w * lag, h);
    } g.fillStyle = c; g.fillRect(x, y, w * Math.max(0, Math.min(1, v)), h); }
    text(s, x, y, size, c = INK, al = 'left', f = JP, wt = 700) { s = tr(s); const g = this.g; g.font = `${wt} ${size}px ${f}`; g.textAlign = al; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(12,13,16,.72)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }
    /** 語の途中で折り返さないための切り分け。短い助詞は前の語につける */
    words(s) { let q = this.seg.get(s); if (q)
        return q; if (lang === 'zh') {
        q = s.match(/[，。！？；：”’…]?[^，。！？；：“”’…][，。！？；：”’…]*|./g) || [];
        this.seg.set(s, q);
        return q;
    } if (lang !== 'ja') {
        q = s.match(/\S+\s*/g) || [];
        this.seg.set(s, q);
        return q;
    } q = []; const S = Intl.Segmenter; if (!S)
        q = [...s];
    else
        for (const { segment: c } of new S('ja', { granularity: 'word' }).segment(s)) {
            const l = q.length - 1;
            if (l >= 0 && !/[。、」!?]$/.test(q[l]) && (/^[\u3041-\u3096ー、。」』!?…]+$/.test(c)) && q[l].length + c.length < 11)
                q[l] += c;
            else
                q.push(c);
        } if (this.seg.size > 40)
        this.seg.clear(); this.seg.set(s, q); return q; }
    wrap(s, w) { const g = this.g, out = []; let l = ''; for (const c of this.words(s)) {
        if (g.measureText(l + c).width > w && !'。、」』!?…ー'.includes(c)) {
            out.push(l);
            l = c.trimStart();
        }
        else
            l += c;
    } if (l)
        out.push(l); return out; }
    draw(G, r, touch, dt) {
        JP = face(JP0);
        this.touch = touch;
        r = scaled(r, this.k);
        const dpr = Math.min(devicePixelRatio || 1, 2) * this.k, W = this.w = r.w, H = this.h = r.h, g = this.g;
        if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) {
            this.cv.width = Math.round(W * dpr);
            this.cv.height = Math.round(H * dpr);
        }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        const p = G.p, sp = G.spec, narrow = W < 620, m = narrow ? 14 : 24, I = this.ins, L = m + I.l, T = m + I.t, E = m + I.r, ms = narrow ? 66 : 92, low = p.hp / p.max < .3;
        this.apLag += (p.hp / p.max - this.apLag) * Math.min(1, dt * 3);
        // 敵の印
        for (const u of G.u) {
            if (u.team !== 1 || u.dead || u.st < 0 || u.drop > 60)
                continue;
            const [x, y] = r.toScreen(u.x, u.y, u.z + 18), on = x > 0 && y > 0 && x < W && y < H;
            if (on && u.hp < u.max && u !== G.boss) {
                this.bar(x - 16, y - 32 * r.zoom - 4, 32, 3, u.hp / u.max, u.stun > 0 ? '#fff' : RED);
            }
            else if (on && !u.obj && u !== G.boss && u !== G.target && u.drop < 60) {
                const yy = y - 30 * r.zoom - 4;
                g.fillStyle = 'rgba(14,15,18,.7)';
                g.beginPath();
                g.moveTo(x, yy + 6);
                g.lineTo(x - 7, yy - 5);
                g.lineTo(x + 7, yy - 5);
                g.fill();
                g.fillStyle = RED;
                g.beginPath();
                g.moveTo(x, yy + 3.4);
                g.lineTo(x - 4.4, yy - 3.6);
                g.lineTo(x + 4.4, yy - 3.6);
                g.fill();
            }
            if (on && u.obj && G.core && u !== G.boss) {
                const yy = y - 32 * r.zoom - 16, a = Math.atan2(G.core.y - u.y, G.core.x - u.x);
                g.save();
                g.translate(x, yy);
                g.rotate(a);
                g.beginPath();
                g.moveTo(10, 0);
                g.lineTo(-5, 7.5);
                g.lineTo(-1.5, 0);
                g.lineTo(-5, -7.5);
                g.closePath();
                g.lineWidth = 4;
                g.strokeStyle = 'rgba(14,15,18,.8)';
                g.stroke();
                g.fillStyle = '#ffb59f';
                g.fill();
                g.restore();
            }
            if (!on && (u.awake || u.kind === 'truck'))
                this.arrow(x, y, u.kind === 'truck' || u === G.boss ? 9 : 5.5, RED);
        }
        {
            const cold = G.alt?.kind === 'cold', by = (l, n) => { const q = l.filter(s => !s.done); return cold ? q.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, n) : q; };
            const vb = G.alt?.verb() || '';
            if (!G.alt?.hide())
                for (const s of by(G.spots, 1))
                    this.goal(r, s.x, s.y, s.p, G, vb);
            else
                for (const s of G.spots)
                    if (!s.done && Math.hypot(s.x - p.x, s.y - p.y) < 90) {
                        const [x, y] = r.toScreen(s.x, s.y, 0);
                        this.text('警戒が解けるまで、出てこない', x, y - 44, 13, '#ffb3a8', 'center');
                    }
            for (const v of by(G.valves, 2))
                this.goal(r, v.x, v.y, v.p, G, cold ? '灯をともしている' : '', cold ? '#ffa85c' : '#fff');
        }
        for (const u of G.u)
            if (u.kind === 'siren' && !u.dead)
                this.goal(r, u.x, u.y, 0, G);
        if (G.exit)
            this.goal(r, G.exit.x, G.exit.y, 0, G);
        const lure = G.wh?.lure();
        if (lure)
            this.goal(r, lure.x, lure.y, 0, G);
        if (G.core && !G.core.dead)
            this.goal(r, G.core.x, G.core.y, 0, G);
        // 潜入: だれに見られているか、だれに見つかったか
        {
            const o = G.alt, C = o?.caught, L = o ? [...o.eyes().map(u => ({ u, v: 0, s: o.how(u) })), ...o.ears().map(u => ({ u, v: 0, s: '音' }))] : [];
            if (C && !C.u.dead)
                L.push({ u: C.u, v: Math.min(1, C.t), s: '' });
            if (o && L.length) {
                const [px, py] = r.toScreen(p.x, p.y, 14), sus = o.meter()[1];
                for (const { u, v, s } of L) {
                    const [x, y] = r.toScreen(u.x, u.y, u.z + 18), on = x > 30 && y > 30 && x < W - 30 && y < H - 30, c = v ? RED : sus > .5 ? RED : '#ffcf9a', a = Math.atan2(py - y, px - x), l = Math.hypot(px - x, py - y);
                    g.globalAlpha = v || .55 + .45 * sus;
                    g.strokeStyle = 'rgba(12,13,16,.6)';
                    g.lineWidth = v ? 6 : 4.5;
                    for (const pass of [0, 1]) {
                        if (pass) {
                            g.strokeStyle = c;
                            g.lineWidth = v ? 3 : 2;
                        }
                        g.setLineDash(v ? [] : [9, 7]);
                        g.lineDashOffset = -G.t * 40;
                        g.beginPath();
                        g.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20);
                        g.lineTo(x + Math.cos(a) * Math.max(20, l - 38), y + Math.sin(a) * Math.max(20, l - 38));
                        g.stroke();
                    }
                    g.setLineDash([]);
                    if (on) {
                        const yy = y - 34 * r.zoom - 16;
                        g.fillStyle = 'rgba(14,15,18,.8)';
                        g.beginPath();
                        g.arc(x, yy, 14, 0, 7);
                        g.fill();
                        if (!v) {
                            g.strokeStyle = c;
                            g.lineWidth = 3.5;
                            g.beginPath();
                            g.arc(x, yy, 12, -1.57, -1.57 + 6.283 * sus);
                            g.stroke();
                        }
                        this.text(v ? '!' : '?', x, yy + 7, 20, c, 'center');
                        if (s)
                            this.text(s, x, yy - 20, 13, c, 'center');
                    }
                    else
                        this.arrow(x, y, 14, c, 34);
                }
                g.globalAlpha = 1;
            }
        }
        // 照準
        const t = G.target;
        if (t && !t.dead && !G.result) {
            const [x, y] = r.toScreen(t.x, t.y, t.z + 16), q = Math.max(15, t.r * r.zoom * 1.15);
            g.strokeStyle = t.stun > 0 ? '#fff' : RED;
            g.lineWidth = 2;
            for (let i = 0; i < 4; i++) {
                const a = i * Math.PI / 2 + Math.PI / 4;
                g.beginPath();
                g.arc(x, y, q, a - .38, a + .38);
                g.stroke();
            }
            if (t.poise < 1e8) {
                g.strokeStyle = 'rgba(255,255,255,.95)';
                g.lineWidth = 3;
                g.beginPath();
                g.arc(x, y, q + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (t.stun > 0 ? 1 : t.stag / t.poise));
                g.stroke();
            }
            if (t.stun > 0)
                this.text('ブレイク', x, y - q - 12, 14, '#fff', 'center');
        }
        const gp = G.inp.pad;
        if (!touch && !gp) {
            const x = G.inp.mouse[0] / this.k, y = G.inp.mouse[1] / this.k;
            g.strokeStyle = INK;
            g.lineWidth = 1.6;
            g.beginPath();
            g.arc(x, y, 9, 0, 7);
            g.moveTo(x - 15, y);
            g.lineTo(x - 5, y);
            g.moveTo(x + 5, y);
            g.lineTo(x + 15, y);
            g.moveTo(x, y - 15);
            g.lineTo(x, y - 5);
            g.moveTo(x, y + 5);
            g.lineTo(x, y + 15);
            g.stroke();
        }
        // 自機まわりの弧: 左が炉、右が衝撃
        if (!p.dead) {
            const [x, y] = r.toScreen(p.x, p.y, 14), q = 33 * Math.max(.9, r.zoom), e = p.en / sp.en, s = p.stun > 0 ? 1 : p.stag / p.poise;
            g.lineCap = 'butt';
            const arc = (c, v, col, dir) => { g.lineWidth = 4.5; g.strokeStyle = 'rgba(12,13,16,.5)'; g.beginPath(); g.arc(x, y, q, c - .8, c + .8); g.stroke(); g.lineWidth = 3; g.strokeStyle = col; g.beginPath(); if (dir > 0)
                g.arc(x, y, q, c + .8 - 1.6 * v, c + .8);
            else
                g.arc(x, y, q, c - .8, c - .8 + 1.6 * v); if (v > .005)
                g.stroke(); }; // 撃たれた方角
            for (const k of G.hits) {
                const f = Math.min(1, (1.9 - k.t) / .8), big = Math.min(1, k.d / 380), q2 = q + 16;
                g.globalAlpha = f;
                g.strokeStyle = 'rgba(12,13,16,.7)';
                g.lineWidth = 8 + big * 11;
                g.beginPath();
                g.arc(x, y, q2, k.a - .2 - big * .28, k.a + .2 + big * .28);
                g.stroke();
                g.strokeStyle = RED;
                g.lineWidth = 4 + big * 10;
                g.beginPath();
                g.arc(x, y, q2, k.a - .18 - big * .28, k.a + .18 + big * .28);
                g.stroke();
                if (k.n) {
                    const tx = x + Math.cos(k.a) * (q2 + 30), ty = y + Math.sin(k.a) * (q2 + 24);
                    this.text(k.n, Math.max(50, Math.min(W - 50, tx)), ty + 5, 16, '#ffe9e4', 'center');
                }
                g.globalAlpha = 1;
            }
            arc(0, s, p.stun > 0 ? RED : '#ffb3a8', 1);
            arc(Math.PI, e, p.burn ? RED : INK, -1);
            if (p.burn)
                this.text('オーバーヒート', x, y + q + 18, 13, RED, 'center');
            if (p.stun > 0)
                this.text('自機ブレイク', x, y - q - 10, 14, RED, 'center');
        }
        // 囲まれた時は、自機の上に白い印を出す
        {
            const want = !p.dead && !G.result && (G.close >= 3 || G.hurtV > .3) ? 1 : 0;
            this.pin += (want - this.pin) * Math.min(1, dt * (want ? 9 : 1.4));
            if (this.pin > .04) {
                const [x, y] = r.toScreen(p.x, p.y, 14), q = 33 * Math.max(.9, r.zoom), yy = y - q - 17;
                g.globalAlpha = Math.min(1, this.pin);
                g.beginPath();
                g.moveTo(x, yy + 13);
                g.lineTo(x - 11, yy - 5);
                g.lineTo(x, yy);
                g.lineTo(x + 11, yy - 5);
                g.closePath();
                g.lineJoin = 'round';
                g.lineWidth = 5;
                g.strokeStyle = 'rgba(12,13,16,.85)';
                g.stroke();
                g.fillStyle = '#fff';
                g.fill();
                g.globalAlpha = 1;
            }
        }
        // 機体のそばの印。減ったときだけ、装甲と弾を足もとに出す
        if (!p.dead && !G.result) {
            const [x, y] = r.toScreen(p.x, p.y, 14), q = 33 * Math.max(.9, r.zoom), v = p.hp / p.max;
            if (v < .6 || G.hurtV > .05) {
                const a0 = Math.PI * .5, s = .62;
                g.lineCap = 'butt';
                g.lineWidth = 4.5;
                g.strokeStyle = 'rgba(12,13,16,.55)';
                g.beginPath();
                g.arc(x, y, q, a0 - s, a0 + s);
                g.stroke();
                g.lineWidth = 3;
                g.strokeStyle = v < .3 ? RED : INK;
                g.beginPath();
                g.arc(x, y, q, a0 + s - s * 2 * v, a0 + s);
                g.stroke();
            }
            const w = sp.wp[0];
            if (w.ammo > 0 && p.ammo[0] <= w.ammo * .2)
                this.text(p.ammo[0] ? `残弾 ${p.ammo[0]}` : '弾切れ', x, y + q + (p.burn ? 34 : 19), 13, p.ammo[0] ? INK : RED, 'center');
        }
        // 装甲
        const bw = narrow ? Math.min(200, W * .5) : W < 900 ? 190 : 260;
        this.text(String(Math.ceil(p.hp)), L - 1, T + 27, 36, low ? RED : INK, 'left', NUM, 600);
        this.bar(L, T + 35, bw, 7, p.hp / p.max, low ? RED : INK, this.apLag);
        this.bar(L, T + 46, bw, 3, p.en / sp.en, p.burn ? RED : '#c3c8ce');
        this.text('炉', L + bw + 6, T + 52, 12, p.burn ? RED : '#c3c8ce');
        for (let i = 0; i < 3; i++) {
            g.fillStyle = i < p.kits ? INK : 'rgba(12,13,16,.5)';
            g.fillRect(L + bw - 13 - i * 17, T + 15, 13, 5);
            g.fillRect(L + bw - 9 - i * 17, T + 11, 5, 13);
        }
        // 目標
        if (!touch)
            this.text(gp ? 'X' : G.inp.bind.fix.replace(/^Key|^Digit/, ''), L + bw - 60, T + 25, 14, p.kits ? INK : '#8d929a', 'right');
        let y = T + 72;
        const free = W - L - E - ms - 12, tw = narrow ? free : 420;
        if (narrow && G.m.type === 'duel')
            y -= 24;
        else
            this.text(G.objText, L, y, narrow ? 14 : 15);
        y += 10;
        if (G.timer >= 0)
            this.text(Math.ceil(G.timer).toString(), narrow ? W - E - ms / 2 : W / 2, narrow ? T + 52 + ms + 34 : T + (G.boss && !G.boss.dead && G.boss.drop <= 60 ? 74 : 34), narrow ? 36 : 44, G.timer < 20 ? RED : INK, 'center', NUM, 600);
        {
            const q = G.alt?.meter();
            if (q) {
                y += 8;
                this.bar(L, y, Math.min(tw, 200), 6, q[1], q[2] ? RED : '#ffb978');
                this.text(q[0], L + Math.min(tw, 200) + 8, y + 8, 13, q[2] ? RED : INK);
                y += 12;
            }
        }
        if (G.core && !G.core.dead) {
            y += 6;
            this.bar(L, y, Math.min(tw, 260), 5, G.core.hp / G.core.max, G.core.hp < G.core.max * .4 ? RED : '#ffb59f');
            y += 10;
        }
        const b = G.boss;
        if (b && !b.dead && b.drop <= 60) {
            const w = narrow ? free : Math.min(520, W * .42), x = narrow ? L : Math.max(L + bw + 28, W / 2 - w / 2), by = narrow ? y + 16 : T + 16;
            this.text(b.name, x, by, 14);
            this.bar(x, by + 7, w, 6, b.hp / b.max, RED);
            if (b.poise < 1e8)
                this.bar(x, by + 16, w, 3, b.stun > 0 ? 1 : b.stag / b.poise, '#fff');
            if (narrow)
                y = by + 24;
        }
        // 地図の下に大事な物があるあいだは、地図を薄くする
        {
            const mx = W - E - ms - (narrow ? 0 : 56), my = T + (narrow ? 52 : 0), un = (o, z = 0, e = 26) => { if (!o)
                return false; const [x, y] = r.toScreen(o.x, o.y, z); return x > mx - e && x < mx + ms + e && y > my - e && y < my + ms + e; };
            const cover = un(p, 14, 40) || un(G.exit) || G.spots.some(s => !s.done && un(s)) || G.valves.some(v => !v.done && un(v)) || G.u.some(u => u.team === 1 && !u.dead && u.drop <= 60 && un(u, u.z + 16, 10));
            this.mapA += ((cover ? .3 : 1) - this.mapA) * Math.min(1, dt * 7);
            g.globalAlpha = this.mapA;
            this.map(G, mx, my, ms);
            g.globalAlpha = 1;
        }
        // 通信
        const q = G.radio[0];
        if (q && q.t > 0) {
            const fs = narrow ? 14 : 16, w = narrow ? free : Math.min(460, touch ? W - 510 - I.l - I.r : W * .42), x = narrow ? L : L;
            g.font = `500 ${fs}px ${JP}`;
            // 長い通信は2行ずつめくる
            let all = this.wrap(q.text, w - 30);
            {
                const n0 = all.length;
                if (n0 > 1)
                    for (let k = w - 38; k > w * .4; k -= 8) {
                        const l = this.wrap(q.text, k);
                        if (l.length > n0)
                            break;
                        all = l;
                    }
            }
            const pages = Math.ceil(all.length / 2), len = q.max / pages, pg = Math.min(pages - 1, q.t / len | 0), ls = all.slice(pg * 2, pg * 2 + 2);
            let n = Math.ceil((q.t - pg * len) * 32);
            const h = 32 + Math.min(2, all.length) * (fs * 1.5), yy = narrow ? y + 10 : H - I.b - m - h;
            g.globalAlpha = Math.min(1, (q.max - q.t) * 4);
            const under = G.u.some(u => (u === p || u.team === 1) && !u.dead && u.drop <= 60 && (([a, b]) => a > x - 16 && a < x + w + 16 && b > yy - 16 && b < yy + h + 16)(r.toScreen(u.x, u.y, u.z + 14)));
            g.fillStyle = `rgba(14,15,18,${narrow || under ? .36 : .66})`;
            g.fillRect(x, yy, w, h);
            g.fillStyle = '#ffb3a8';
            g.font = `700 13px ${JP}`;
            g.textAlign = 'left';
            g.fillText(q.who, x + 10, yy + 18);
            g.fillStyle = INK;
            g.font = `500 ${fs}px ${JP}`;
            ls.forEach((l, i) => { g.fillText(l.slice(0, Math.max(0, n)), x + 10, yy + 38 + i * fs * 1.5); n -= l.length; });
            g.globalAlpha = 1;
        }
        if (!touch && t && !t.dead) {
            const [x, y] = r.toScreen(t.x, t.y, 16);
            if (x > W - 250 && y > H - 150)
                g.globalAlpha = .35;
        }
        if (G.supT > 0) {
            g.globalAlpha = Math.min(1, G.supT);
            this.text('弾を補給', W / 2, H * .5 + 74, 16, '#ffe9e4', 'center');
            g.globalAlpha = 1;
        }
        if (!touch && G.alt?.kind !== 'quiet')
            for (let i = 0; i < 3; i++) {
                const w = sp.wp[i], yy = H - m - I.b - 4 - (2 - i) * 34, x = W - E, rdy = 1 - Math.min(1, p.cd[i] / w.cd), out = w.ammo > 0 && p.ammo[i] <= 0;
                this.text(w.ammo > 0 ? String(p.ammo[i]) : '∞', x, yy, 24, out ? RED : INK, 'right', NUM, 600);
                this.text(w.short, x - 62, yy - 1, 14, out ? RED : INK, 'right');
                this.text((gp ? ['RT', 'LT', 'RB'] : ['左クリック', '右クリック', G.inp.bind.back.replace(/^Key|^Digit/, '')])[i], x - 134, yy - 1, 13, '#b9bec5', 'right', JP, 500);
                this.bar(x - 122, yy + 6, 122, 2.5, w.cd > .4 ? rdy : 1, out ? RED : INK);
            }
        g.globalAlpha = 1;
        if (G.inp.stick && touch) {
            const s = G.inp.stick;
            g.strokeStyle = 'rgba(241,242,243,.4)';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(s.x, s.y, 52, 0, 7);
            g.stroke();
            g.fillStyle = 'rgba(241,242,243,.6)';
            g.beginPath();
            g.arc(s.x + s.dx * 52, s.y + s.dy * 52, 21, 0, 7);
            g.fill();
        }
        if (G.result && G.ended < 2.4 && G.m.type !== 'range') {
            const win = G.result.win;
            g.fillStyle = 'rgba(14,15,18,.7)';
            g.fillRect(0, H / 2 - 52, W, 100);
            this.text(win ? '任務完了' : '任務失敗', W / 2, H / 2 + 2, 38, win ? INK : RED, 'center', '"Dela Gothic One",' + JP, 400);
            this.text(G.result.reason, W / 2, H / 2 + 30, 15, INK, 'center', JP, 500);
        }
    }
    arrow(x, y, s, c, pad = 18) { const g = this.g, cx = this.w / 2, cy = this.h / 2, a = Math.atan2(y - cy, x - cx), k = Math.min((this.w / 2 - pad) / Math.abs(Math.cos(a) || 1e-6), (this.h / 2 - (pad > 18 && y < this.h / 2 ? 128 : pad)) / Math.abs(Math.sin(a) || 1e-6)); g.save(); const ax = cx + Math.cos(a) * k; let ay = cy + Math.sin(a) * k; let bx = ax; if (ay < 128 && (ax < Math.min(330, this.w * .62) || ax > this.w - 170))
        ay = 128 + (ax % 9); if (!this.touch && ay > this.h - 128 && ax > this.w - 210) {
        if (ay > this.h - 40)
            bx = this.w - 216;
        else
            ay = this.h - 136;
    } if (!this.touch && ay > this.h - 128 && ax < 40 + Math.min(460, this.w * .42))
        ay = this.h - 136; g.translate(bx, ay); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(s, 0); g.lineTo(-s, -s * .8); g.lineTo(-s * .4, 0); g.lineTo(-s, s * .8); g.fill(); g.restore(); }
    goal(r, wx, wy, prog, G, verb = '', c = '#fff') { const [x, y] = r.toScreen(wx, wy, 0), g = this.g; if (x < 20 || y < 20 || x > this.w - 20 || y > this.h - 20) {
        this.arrow(x, y, 11, c, 34);
        return;
    } if (prog > 0) {
        g.strokeStyle = '#fff';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, y, 34, -1.57, -1.57 + 6.283 * prog);
        g.stroke();
        this.text(verb ? verb : G.m.type === 'lift' ? G.ph === 1 ? '外している' : '取り出している' : G.m.id === 'k1' ? '起こしている' : G.valves.length ? '閉めている' : '読み出し中', x, y - 44, 13, '#fff', 'center');
    } void G; }
    map(G, x, y, s) {
        const g = this.g, k = s / 1500, p = G.p, cx = x + s / 2, cy = y + s / 2;
        g.save();
        g.beginPath();
        g.rect(x, y, s, s);
        g.clip();
        g.fillStyle = 'rgba(14,15,18,.66)';
        g.fillRect(x, y, s, s);
        g.fillStyle = 'rgba(241,242,243,.13)';
        g.beginPath();
        for (const d of G.w.decks)
            if (Math.abs((d.x0 + d.x1) / 2 - p.x) < 1600 && Math.abs((d.y0 + d.y1) / 2 - p.y) < 1600)
                g.rect(cx + (d.x0 - p.x) * k, cy + (d.y0 - p.y) * k, (d.x1 - d.x0) * k, (d.y1 - d.y0) * k);
        g.fill();
        g.fillStyle = 'rgba(241,242,243,.26)';
        for (const b of G.w.b)
            if (!b.dead && !b.prop)
                g.fillRect(cx + (b.x - b.w / 2 - p.x) * k, cy + (b.y - b.d / 2 - p.y) * k, b.w * k, b.d * k);
        g.strokeStyle = 'rgba(241,242,243,.5)';
        g.strokeRect(cx - p.x * k, cy - p.y * k, G.w.W * k, G.w.H * k);
        g.fillStyle = 'rgba(255,170,110,.55)';
        for (const v of G.w.vents) {
            g.beginPath();
            g.arc(cx + (v.x - p.x) * k, cy + (v.y - p.y) * k, 2.4, 0, 7);
            g.fill();
        }
        const dot = (wx, wy, q, c) => { const lim = s / 2 - 3; g.fillStyle = c; g.fillRect(cx + Math.max(-lim, Math.min(lim, (wx - p.x) * k)) - q / 2, cy + Math.max(-lim, Math.min(lim, (wy - p.y) * k)) - q / 2, q, q); };
        for (const u of G.u)
            if (u.team === 1 && !u.dead && u.drop <= 60)
                dot(u.x, u.y, u === G.boss || u.kind === 'truck' ? 5.5 : 3.5, RED);
        if (G.core)
            dot(G.core.x, G.core.y, 6, '#ffb59f');
        for (const q of G.spots)
            if (!q.done)
                dot(q.x, q.y, 5, '#fff');
        if (G.exit)
            dot(G.exit.x, G.exit.y, 6, '#fff');
        g.translate(cx, cy);
        g.rotate(p.aim);
        g.fillStyle = '#fff';
        g.beginPath();
        g.moveTo(5, 0);
        g.lineTo(-4, -3.6);
        g.lineTo(-4, 3.6);
        g.fill();
        g.restore();
    }
}
