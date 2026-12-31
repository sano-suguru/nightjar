// キーボード・マウス・タッチを同じ形にまとめる
export class Input {
    /** 押されたキーを、もとの割り当ての名前に直す */
    tr(code) { for (const a in this.bind)
        if (this.bind[a] === code)
            return Input.DEF[a]; for (const a in Input.DEF)
        if (Input.DEF[a] === code && this.bind[a] !== code)
            return ''; return code; }
    rumble(k, ms) { if (!this.pad || !this.vibe)
        return; const v = this.dev?.vibrationActuator; try {
        v?.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * .7 })?.catch?.(() => { });
    }
    catch { /* 震えない機種 */ } }
    poll(dt) {
        let g = null;
        try {
            for (const q of navigator.getGamepads?.() ?? [])
                if (q && q.connected && q.axes.length >= 4 && q.buttons.length >= 10) {
                    g = q;
                    break;
                }
        }
        catch { /* 使えない環境 */ }
        this.dev = g;
        if (!g) {
            if (this.pad) {
                this.pad = false;
                this.gx = this.gy = this.rx = this.ry = 0;
                this.gb = { r: false, l: false, b: false, dash: false };
                this.onMode();
            }
            return;
        }
        const dz = (x, y) => { const l = Math.hypot(x, y); if (l < .2)
            return [0, 0]; const k = Math.min(1, (l - .2) / .75) / l; return [x * k, y * k]; }, b = g.buttons.map(q => q.pressed || q.value > .4), hit = (i) => b[i] && !this.was[i];
        [this.gx, this.gy] = dz(g.axes[0], g.axes[1]);
        [this.rx, this.ry] = dz(g.axes[2], g.axes[3]);
        if (!this.pad && (b.some(Boolean) || this.gx || this.gy || this.rx || this.ry)) {
            this.pad = true;
            if (this.touch)
                this.touch = false;
            this.onMode();
        }
        if (!this.pad) {
            this.was = b;
            return;
        }
        if (hit(9))
            (this.active ? this.onPause : this.onBack)();
        this.gb = { r: this.active && b[7], l: this.active && b[6], b: this.active && (b[5] || b[4]), dash: this.active && (b[0] || b[10]) };
        if (this.active) {
            if (hit(7))
                this.buf.r = .15;
            if (hit(6))
                this.buf.l = .4;
            if (hit(5) || hit(4))
                this.buf.b = .4;
            if (hit(0) || hit(10))
                this.pressDash = true;
            if (hit(2))
                this.pressRepair = true;
            if (hit(0))
                this.onUse();
        }
        else {
            const x = (b[15] ? 1 : 0) - (b[14] ? 1 : 0) || (Math.abs(this.gx) > .6 ? Math.sign(this.gx) : 0), y = (b[13] ? 1 : 0) - (b[12] ? 1 : 0) || (Math.abs(this.gy) > .6 ? Math.sign(this.gy) : 0);
            this.navT -= dt;
            if (!x && !y)
                this.navT = 0;
            else if (this.navT <= 0) {
                this.navT = .19;
                this.onNav(x, y);
            }
            if (hit(0))
                this.onOk();
            if (hit(1))
                this.onBack();
        }
        this.was = b;
    }
    away() { if (this.pad) {
        this.pad = false;
        this.gb = { r: false, l: false, b: false, dash: false };
        this.onMode();
    } }
    constructor(pad) {
        this.mx = 0;
        this.my = 0;
        this.touch = matchMedia('(pointer:coarse)').matches;
        this.keys = new Set();
        this.mouse = [0, 0];
        this.btn = [false, false, false];
        this.hold = { r: false, l: false, b: false, dash: false };
        this.pressDash = false;
        this.pressRepair = false;
        this.onPause = () => { };
        this.onTap = (_x, _y) => { };
        this.onUse = () => { };
        this.tap = [0, 0, 0, 0];
        this.onMute = () => { };
        this.onMode = () => { };
        this.stick = null;
        this.active = false;
        /** 押した瞬間を少しの間覚えておく。短く叩いても、撃てる状態になれば出る */ this.buf = { r: 0, l: 0, b: 0 };
        this.bind = { ...Input.DEF };
        // ---- コントローラー
        this.pad = false;
        this.rx = 0;
        this.ry = 0;
        this.gx = 0;
        this.gy = 0;
        this.gb = { r: false, l: false, b: false, dash: false };
        this.was = [];
        this.navT = 0;
        this.onNav = (_x, _y) => { };
        this.onOk = () => { };
        this.onBack = () => { };
        this.vibe = true;
        this.dev = null;
        addEventListener('keydown', e => {
            if (!this.active || e.ctrlKey || e.metaKey || e.altKey)
                return;
            const k = this.tr(e.code);
            this.away();
            if (k === 'Escape' || k === 'KeyP') {
                e.preventDefault();
                this.onPause();
                return;
            }
            if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyM', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft'].includes(k)) {
                e.preventDefault();
                this.mode(false);
                if (!e.repeat) {
                    if (k === 'Space' || k === 'ShiftLeft')
                        this.pressDash = true;
                    if (k === 'KeyR')
                        this.pressRepair = true;
                    if (k === 'KeyM')
                        this.onMute();
                    if (k === 'KeyE' || k === 'KeyQ')
                        this.buf.b = .4;
                    if (k === 'KeyF')
                        this.buf.l = .4;
                    if (k === 'KeyE' || k === 'Enter')
                        this.onUse();
                }
                this.keys.add(k);
            }
        });
        addEventListener('keyup', e => this.keys.delete(this.tr(e.code)));
        addEventListener('blur', () => this.clear());
        pad.addEventListener('contextmenu', e => e.preventDefault());
        pad.addEventListener('pointerdown', e => {
            e.preventDefault();
            this.away();
            if (e.pointerType === 'mouse') {
                this.mode(false);
                this.mouse = [e.clientX, e.clientY];
                this.sync(e.buttons);
                if (!e.button)
                    this.onTap(e.clientX, e.clientY);
                return;
            }
            this.mode(true);
            if (!this.stick) {
                this.tap = [e.pointerId, e.clientX, e.clientY, performance.now()];
                this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
                try {
                    pad.setPointerCapture(e.pointerId);
                }
                catch { }
            }
        });
        addEventListener('pointermove', e => {
            if (e.pointerType === 'mouse') {
                if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3)
                    this.away();
                this.mouse = [e.clientX, e.clientY];
                if (this.active)
                    this.sync(e.buttons);
                return;
            }
            const s = this.stick;
            if (!s || s.id !== e.pointerId)
                return;
            let dx = e.clientX - s.x, dy = e.clientY - s.y;
            const l = Math.hypot(dx, dy), m = 52;
            if (l > m) {
                s.x += dx * (1 - m / l);
                s.y += dy * (1 - m / l);
                dx *= m / l;
                dy *= m / l;
            }
            s.dx = dx / m;
            s.dy = dy / m;
        });
        const up = (e) => { if (e.pointerType === 'mouse')
            this.sync(e.type === 'pointercancel' ? 0 : e.buttons);
        else if (this.stick?.id === e.pointerId) {
            this.stick = null;
            const [i, x, y, t] = this.tap;
            if (e.type === 'pointerup' && i === e.pointerId && performance.now() - t < 320 && Math.hypot(e.clientX - x, e.clientY - y) < 12)
                this.onTap(x, y);
        } };
        addEventListener('pointerup', up);
        addEventListener('pointercancel', up);
    }
    /** マウスのボタンは、二つ目を押すと押下の知らせが来ない。いつも今の状態に合わせる */
    sync(b) { const r = !!(b & 1), l = !!(b & 2); if (r && !this.btn[0])
        this.buf.r = .15; if (l && !this.btn[2])
        this.buf.l = .4; this.btn = [r, false, l]; }
    mode(t) { if (this.touch !== t) {
        this.touch = t;
        this.onMode();
    } }
    bindButton(el, k) {
        el.addEventListener('contextmenu', e => e.preventDefault());
        el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'mouse')
            this.mode(true); try {
            el.setPointerCapture(e.pointerId);
        }
        catch { } el.classList.add('on'); if (k === 'repair') {
            this.pressRepair = true;
            return;
        } if (k === 'dash')
            this.pressDash = true;
        else
            this.buf[k] = .4; this.hold[k] = true; });
        const up = () => { el.classList.remove('on'); if (k !== 'repair')
            this.hold[k] = false; };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('lostpointercapture', up);
    }
    clear() { this.keys.clear(); this.btn = [false, false, false]; this.hold = { r: false, l: false, b: false, dash: false }; this.stick = null; this.pressDash = this.pressRepair = false; this.buf = { r: 0, l: 0, b: 0 }; }
    read() {
        const k = this.keys, h = (a, b) => k.has(a) || k.has(b) ? 1 : 0;
        let x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'), y = h('KeyS', 'ArrowDown') - h('KeyW', 'ArrowUp');
        if (this.stick && !x && !y) {
            x = this.stick.dx;
            y = this.stick.dy;
            if (Math.hypot(x, y) < .16)
                x = y = 0;
        }
        if (!x && !y && this.pad) {
            x = this.gx;
            y = this.gy;
        }
        const l = Math.hypot(x, y);
        if (l > 1) {
            x /= l;
            y /= l;
        }
        this.mx = x;
        this.my = y;
    }
    get r() { return this.btn[0] || this.hold.r || this.gb.r; }
    get l() { return this.btn[2] || this.hold.l || this.gb.l || this.keys.has('KeyF'); }
    get b() { return this.keys.has('KeyQ') || this.keys.has('KeyE') || this.hold.b || this.gb.b; }
    get dash() { return this.keys.has('Space') || this.keys.has('ShiftLeft') || this.hold.dash || this.gb.dash; }
}
/** 操作と、割り当てたキー */
Input.DEF = { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', dash: 'Space', back: 'KeyE', melee: 'KeyF', fix: 'KeyR' };
