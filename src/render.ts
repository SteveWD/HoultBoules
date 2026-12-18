import { CIRCLE, CM_PER_UNIT, JACK_MAX, JACK_MIN, PITCH_L, PITCH_W } from './constants';
import { Body, heightOf } from './physics';
import type { Game } from './game';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string;
}

export class Particles {
  list: Particle[] = [];

  dust(x: number, y: number, n: number, strength: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (0.2 + Math.random() * 0.8) * strength;
      this.list.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.5 + Math.random() * 0.6,
        size: 0.02 + Math.random() * 0.04, color: Math.random() < 0.5 ? '#9fd36b' : '#5f9a3a',
      });
    }
  }

  sparks(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 1.8;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.18 + Math.random() * 0.15, size: 0.014, color: '#fff6d8' });
    }
  }

  update(dt: number): void {
    for (const p of this.list) {
      p.life += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt; p.vy *= 1 - 3 * dt;
    }
    this.list = this.list.filter((p) => p.life < p.max);
  }
}

type Palette = [string, string, string, string];
const PALETTES: Record<Body['owner'], Palette> = {
  player: ['#ffffff', '#8fb8ff', '#2f6be0', '#0b1f55'],
  cpu: ['#ffffff', '#ff9a9a', '#d82f2f', '#4f0909'],
  jack: ['#fffbe6', '#ffe27a', '#d4a017', '#5c4005'],
};
const LINE_COLORS: Record<Body['owner'], string> = { player: '#9cc2ff', cpu: '#ff8f8f', jack: '#ff9f43' };

/** A little snowman wearing a jaunty red beret. */
export function drawSnowman(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  // Shadow
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath(); c.ellipse(r * 0.2, r * 0.75, r * 0.9, r * 0.25, 0, 0, Math.PI * 2); c.fill();
  // Body and head
  const snow = (cx: number, cy: number, rr: number) => {
    const g = c.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, rr * 0.1, cx, cy, rr);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#b9cbe0');
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.fill();
  };
  snow(0, r * 0.25, r * 0.65);
  snow(0, -r * 0.6, r * 0.42);
  // Eyes
  c.fillStyle = '#1a1a1a';
  for (const ex of [-0.14, 0.14]) {
    c.beginPath(); c.arc(ex * r, -r * 0.66, Math.max(1, r * 0.05), 0, Math.PI * 2); c.fill();
  }
  // Carrot nose
  c.fillStyle = '#ff8a1f';
  c.beginPath(); c.moveTo(0, -r * 0.58); c.lineTo(r * 0.3, -r * 0.54); c.lineTo(0, -r * 0.5); c.fill();
  // Red beret, tilted
  c.save();
  c.translate(-r * 0.05, -r * 0.95);
  c.rotate(-0.3);
  c.fillStyle = '#d0141c';
  c.beginPath();
  c.ellipse(0, 0, r * 0.52, r * 0.2, 0, Math.PI, 0);
  c.ellipse(0, 0, r * 0.52, r * 0.08, 0, 0, Math.PI);
  c.fill();
  c.strokeStyle = '#8e0b12';
  c.lineCap = 'round';
  c.lineWidth = Math.max(1.2, r * 0.07);
  c.beginPath(); c.moveTo(0, -r * 0.18); c.lineTo(r * 0.04, -r * 0.3); c.stroke();
  c.restore();
  c.restore();
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  w = 0; h = 0;
  scale = 1;
  private ox = 0; private oy = 0;
  private pitch: HTMLCanvasElement | null = null;
  private flakes: { x: number; y: number; r: number; s: number; d: number }[] = [];
  private lastTime = 0;
  private lastLayout = '';

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    // Mobile browser chrome, safe-area insets, and HUD metrics can settle a
    // frame or two after load, resize, or orientation changes.
    const settle = () => { this.resize(); requestAnimationFrame(() => this.resize()); setTimeout(() => this.resize(), 300); };
    settle();
    window.addEventListener('resize', settle);
    window.visualViewport?.addEventListener('resize', settle);
    window.visualViewport?.addEventListener('scroll', () => this.resize());
    document.addEventListener('fullscreenchange', settle);
    document.addEventListener('webkitfullscreenchange', settle);
    window.addEventListener('orientationchange', settle);
    document.fonts?.ready.then(() => this.resize());
    const hud = document.querySelector<HTMLElement>('.hud');
    if (hud && typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.resize()).observe(hud);
    }
    for (let i = 0; i < 90; i++) {
      this.flakes.push({
        x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2.2,
        s: 18 + Math.random() * 40, d: Math.random() * Math.PI * 2,
      });
    }
  }

  private viewport(): { w: number; h: number } {
    const vv = window.visualViewport;
    const ws = [window.innerWidth, document.documentElement.clientWidth, vv?.width].filter((v): v is number => !!v && v > 0);
    const hs = [window.innerHeight, document.documentElement.clientHeight, vv?.height].filter((v): v is number => !!v && v > 0);
    return { w: Math.round(Math.min(...ws)), h: Math.round(Math.min(...hs)) };
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const { w, h } = this.viewport();
    // Keep the pitch clear of the score HUD. Use offsetTop/offsetHeight
    // (layout values) so the HUD's hide/show transform doesn't affect this.
    const hud = document.querySelector<HTMLElement>('.hud');
    const hudBottom = hud && hud.offsetHeight ? hud.offsetTop + hud.offsetHeight : 82;
    const safeBottom = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const key = `${w}x${h}@${dpr}:${hudBottom}:${safeBottom}`;
    if (key === this.lastLayout) return;
    this.lastLayout = key;

    this.dpr = dpr;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    const top = hudBottom + 18, bottom = 24 + safeBottom, side = 18;
    const availW = Math.max(100, this.w - 2 * side);
    const availH = Math.max(100, this.h - top - bottom);
    this.scale = Math.min(availW / PITCH_W, availH / PITCH_L);
    this.ox = (this.w - PITCH_W * this.scale) / 2;
    const used = PITCH_L * this.scale;
    this.oy = top + used + (availH - used) / 2;
    this.buildPitch();
  }

  private sx(x: number): number { return this.ox + x * this.scale; }
  private sy(y: number): number { return this.oy - y * this.scale; }

  private buildPitch(): void {
    const pw = Math.ceil(PITCH_W * this.scale * this.dpr);
    const ph = Math.ceil(PITCH_L * this.scale * this.dpr);
    const c = document.createElement('canvas');
    c.width = pw; c.height = ph;
    const g = c.getContext('2d')!;
    const base = g.createLinearGradient(0, 0, 0, ph);
    base.addColorStop(0, '#4f9a3c');
    base.addColorStop(1, '#5fae47');
    g.fillStyle = base;
    g.fillRect(0, 0, pw, ph);

    // Mowing stripes
    const stripes = 10;
    const sh = ph / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,40,0,0.08)';
      g.fillRect(0, i * sh, pw, sh);
    }
    // Grass blades
    const blades = ['#3f8a2e', '#6cc152', '#2f6e22', '#82d066', '#4c9d38', '#a4dd7d'];
    const n = Math.floor((pw * ph) / (14 * this.dpr));
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = Math.random() * pw, y = Math.random() * ph;
      const len = (1.5 + Math.random() * 3) * this.dpr;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      g.globalAlpha = 0.35 + Math.random() * 0.5;
      g.strokeStyle = blades[(Math.random() * blades.length) | 0];
      g.lineWidth = (0.6 + Math.random() * 0.8) * this.dpr;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    // Occasional clover / darker tufts
    for (let i = 0; i < n / 60; i++) {
      g.globalAlpha = 0.25;
      g.fillStyle = Math.random() < 0.5 ? '#2a5e1d' : '#8fd46e';
      g.beginPath();
      g.arc(Math.random() * pw, Math.random() * ph, (2 + Math.random() * 4) * this.dpr, 0, Math.PI * 2);
      g.fill();
    }
    // Frost sparkle
    for (let i = 0; i < n / 8; i++) {
      g.globalAlpha = 0.25 + Math.random() * 0.5;
      g.fillStyle = '#f4fbff';
      g.beginPath();
      g.arc(Math.random() * pw, Math.random() * ph, (0.4 + Math.random() * 0.9) * this.dpr, 0, Math.PI * 2);
      g.fill();
    }
    // Snow drifts along the side boards
    for (const side of [0, 1]) {
      for (let y = -10; y < ph + 10; y += 6 * this.dpr) {
        const depth = (6 + Math.random() * 10 + Math.sin(y * 0.02) * 6) * this.dpr;
        const x = side ? pw - depth * 0.4 : depth * 0.4;
        g.globalAlpha = 0.85;
        const sg = g.createRadialGradient(x, y, 0, x, y, depth);
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.6, 'rgba(235,245,255,0.8)');
        sg.addColorStop(1, 'rgba(235,245,255,0)');
        g.fillStyle = sg;
        g.beginPath(); g.arc(x, y, depth, 0, Math.PI * 2); g.fill();
      }
    }
    // Inner shadow vignette
    g.globalAlpha = 1;
    const vg = g.createRadialGradient(pw / 2, ph / 2, Math.min(pw, ph) * 0.3, pw / 2, ph / 2, Math.max(pw, ph) * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(10,30,40,0.4)');
    g.fillStyle = vg;
    g.fillRect(0, 0, pw, ph);
    this.pitch = c;
  }

  draw(g: Game, time: number): void {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const bg = c.createRadialGradient(this.w / 2, this.h * 0.35, 40, this.w / 2, this.h / 2, Math.max(this.w, this.h));
    bg.addColorStop(0, '#1d3560');
    bg.addColorStop(0.6, '#0d1a36');
    bg.addColorStop(1, '#050a18');
    c.fillStyle = bg;
    c.fillRect(0, 0, this.w, this.h);

    // Wooden boards
    const pw = PITCH_W * this.scale, ph = PITCH_L * this.scale;
    const top = this.sy(PITCH_L);
    const pad = 9;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 24;
    c.shadowOffsetY = 10;
    const wood = c.createLinearGradient(this.ox - pad, 0, this.ox + pw + pad, 0);
    wood.addColorStop(0, '#6b4424'); wood.addColorStop(0.5, '#8a5a32'); wood.addColorStop(1, '#5a3819');
    c.fillStyle = wood;
    c.beginPath();
    c.roundRect(this.ox - pad, top - pad, pw + pad * 2, ph + pad * 2, 8);
    c.fill();
    c.restore();
    // Snow on the boards
    c.strokeStyle = 'rgba(250,253,255,0.95)';
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(this.ox - pad + 2, top - pad + 2, pw + pad * 2 - 4, ph + pad * 2 - 4, 7);
    c.stroke();
    if (this.pitch) c.drawImage(this.pitch, this.ox, top, pw, ph);
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = 2;
    c.strokeRect(this.ox, top, pw, ph);
    this.drawLights(this.ox - pad, top - pad, pw + pad * 2, ph + pad * 2, time);
    const smR = Math.max(16, Math.min(28, pw * 0.08));
    drawSnowman(c, this.ox - pad + 8, top + ph + pad - 8 - smR * 0.6, smR);

    if (g.throwingJack && g.phase !== 'result') this.drawJackZone();
    this.drawCircle(g);
    if (g.aim) this.drawAim(g.aim.angle, g.aim.power, g.aim.spin);

    const bodies = g.world.bodies.filter((b) => b.alive);
    for (const b of bodies) this.drawShadow(b);
    bodies.sort((a, b) => heightOf(a) - heightOf(b));
    for (const b of bodies) this.drawBody(b);

    const holder = g.holderBody();
    if (holder) this.drawHolder(holder, time);

    for (const p of g.particles.list) {
      const t = p.life / p.max;
      c.globalAlpha = 1 - t;
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(this.sx(p.x), this.sy(p.y), p.size * this.scale * (1 + t), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    if (g.showMeasure) this.drawMeasure(g);
    this.drawSnow(time);
  }

  private drawLights(x: number, y: number, w: number, h: number, time: number): void {
    const c = this.ctx;
    const colors = ['#ff3b3b', '#ffd43b', '#3bff7a', '#3bb4ff', '#ff6bd6'];
    const per = (w + h) * 2;
    const spacing = 22;
    const count = Math.floor(per / spacing);
    const pointAt = (d: number): [number, number] => {
      if (d < w) return [x + d, y];
      d -= w;
      if (d < h) return [x + w, y + d];
      d -= h;
      if (d < w) return [x + w - d, y + h];
      d -= w;
      return [x, y + h - d];
    };
    // Wire
    c.strokeStyle = 'rgba(20,40,20,0.8)';
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i <= count; i++) {
      const [px, py] = pointAt((i / count) * per);
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
    for (let i = 0; i < count; i++) {
      const [px, py] = pointAt((i / count) * per);
      const col = colors[i % colors.length];
      const on = 0.55 + 0.45 * Math.sin(time * 3 + i * 1.7);
      c.globalAlpha = on;
      c.shadowColor = col;
      c.shadowBlur = 12;
      c.fillStyle = col;
      c.beginPath(); c.ellipse(px, py, 2.6, 3.4, 0, 0, Math.PI * 2); c.fill();
    }
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  }

  private drawSnow(time: number): void {
    const c = this.ctx;
    const dt = this.lastTime ? Math.min(0.05, time - this.lastTime) : 0;
    this.lastTime = time;
    c.fillStyle = '#ffffff';
    for (const f of this.flakes) {
      f.y += (f.s * dt) / this.h;
      f.x += (Math.sin(time * 0.8 + f.d) * 12 * dt) / this.w;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      c.globalAlpha = 0.35 + f.r * 0.2;
      c.beginPath(); c.arc(f.x * this.w, f.y * this.h, f.r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }

  private drawJackZone(): void {
    const c = this.ctx;
    const y1 = this.sy(CIRCLE.y + JACK_MIN), y2 = this.sy(CIRCLE.y + JACK_MAX);
    c.fillStyle = 'rgba(255,255,255,0.07)';
    c.fillRect(this.ox, y2, PITCH_W * this.scale, y1 - y2);
    c.setLineDash([6, 6]);
    c.strokeStyle = 'rgba(255,255,255,0.45)';
    c.lineWidth = 1.5;
    for (const y of [y1, y2]) {
      c.beginPath(); c.moveTo(this.ox, y); c.lineTo(this.ox + PITCH_W * this.scale, y); c.stroke();
    }
    c.setLineDash([]);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.font = '600 11px Outfit, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('JACK ZONE', this.sx(PITCH_W / 2), (y1 + y2) / 2 + 4);
  }

  private drawCircle(g: Game): void {
    const c = this.ctx;
    c.strokeStyle = g.mode === '2p' && g.phase === 'aim'
      ? (g.current === 'player' ? 'rgba(156,194,255,0.95)' : 'rgba(255,143,143,0.95)')
      : 'rgba(255,255,255,0.85)';
    c.lineWidth = 2.5;
    c.shadowColor = 'rgba(0,0,0,0.25)';
    c.shadowBlur = 3;
    c.beginPath();
    c.arc(this.sx(CIRCLE.x), this.sy(CIRCLE.y), CIRCLE.r * this.scale, 0, Math.PI * 2);
    c.stroke();
    c.shadowBlur = 0;
  }

  private drawAim(angle: number, power: number, spin: number): void {
    const c = this.ctx;
    const x0 = this.sx(CIRCLE.x), y0 = this.sy(CIRCLE.y);
    const len = (1.2 + power * 3) * this.scale;
    const dx = Math.sin(angle), dy = -Math.cos(angle);
    const px = -dy, py = dx; // screen-right perpendicular
    const bend = spin * len * 0.22;
    const ex = x0 + dx * len + px * bend, ey = y0 + dy * len + py * bend;
    const grad = c.createLinearGradient(x0, y0, ex, ey);
    grad.addColorStop(0, 'rgba(255,214,150,0.9)');
    grad.addColorStop(1, 'rgba(255,159,67,0)');
    c.strokeStyle = grad;
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.setLineDash([2, 10]);
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(x0 + dx * len * 0.65, y0 + dy * len * 0.65, ex, ey);
    c.stroke();
    c.setLineDash([]);
    // Power ring
    c.strokeStyle = 'rgba(0,0,0,0.25)';
    c.lineWidth = 5;
    const R = CIRCLE.r * this.scale + 10;
    c.beginPath(); c.arc(x0, y0, R, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = `hsl(${40 - power * 40}, 100%, 62%)`;
    c.beginPath(); c.arc(x0, y0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, power)); c.stroke();
    c.lineCap = 'butt';
  }

  private drawShadow(b: Body): void {
    const c = this.ctx;
    const z = heightOf(b);
    const r = b.r * this.scale;
    const off = (b.r * 0.3 + z * 0.5) * this.scale;
    c.fillStyle = `rgba(10,35,5,${0.42 / (1 + z * 2)})`;
    c.beginPath();
    c.ellipse(this.sx(b.x) + off * 0.7, this.sy(b.y) + off, r * (1 + z * 0.3), r * 0.85 * (1 + z * 0.3), 0, 0, Math.PI * 2);
    c.fill();
  }

  private drawBody(b: Body): void {
    const c = this.ctx;
    const z = heightOf(b);
    const x = this.sx(b.x), y = this.sy(b.y) - z * 0.15 * this.scale;
    const r = b.r * this.scale * (1 + z * 0.6);
    const pal = PALETTES[b.owner];
    const g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.04, x, y, r);
    g.addColorStop(0, pal[0]);
    g.addColorStop(0.22, pal[1]);
    g.addColorStop(0.7, pal[2]);
    g.addColorStop(1, pal[3]);
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();

    if (b.owner !== 'jack') {
      // Rolling grooves, projected onto the top-down disc.
      c.save();
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip();
      const hx = Math.sin(b.heading), hy = -Math.cos(b.heading);
      for (let k = 0; k < 3; k++) {
        const ph = b.roll + (k * Math.PI * 2) / 3;
        if (Math.sin(ph) <= 0) continue;
        const o = Math.cos(ph) * r;
        const half = Math.sqrt(Math.max(0, r * r - o * o));
        const cx = x + hx * o, cy = y + hy * o;
        c.strokeStyle = 'rgba(0,0,0,0.35)';
        c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(cx - hy * half, cy + hx * half); c.lineTo(cx + hy * half, cy - hx * half); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.25)';
        c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(cx - hy * half + hx, cy + hx * half + hy); c.lineTo(cx + hy * half + hx, cy - hx * half + hy); c.stroke();
      }
      c.restore();
    }
    if (b.owner === 'jack') {
      c.fillStyle = '#b8bcc4';
      c.fillRect(x - r * 0.35, y - r * 1.15, r * 0.7, r * 0.4);
      c.strokeStyle = '#d9dde3';
      c.lineWidth = 1;
      c.beginPath(); c.arc(x, y - r * 1.3, r * 0.22, 0, Math.PI * 2); c.stroke();
    }
    // Specular highlight
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.beginPath();
    c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.14, -0.6, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = 1;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  }

  private drawHolder(b: Body, time: number): void {
    const c = this.ctx;
    const r = b.r * this.scale * 1.45 + Math.sin(time * 5) * 2;
    c.strokeStyle = b.owner === 'player' ? 'rgba(156,194,255,0.95)' : 'rgba(255,143,143,0.95)';
    c.lineWidth = 2;
    c.setLineDash([4, 4]);
    c.lineDashOffset = -time * 20;
    c.beginPath(); c.arc(this.sx(b.x), this.sy(b.y), r, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
  }

  private drawMeasure(g: Game): void {
    const c = this.ctx;
    const jack = g.world.jack;
    if (!jack) return;
    const jx = this.sx(jack.x), jy = this.sy(jack.y);
    const items = g.world.bodies.filter((b) => b.alive && b.owner !== 'jack');
    c.font = '700 11px Outfit, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const b of items) {
      const bx = this.sx(b.x), by = this.sy(b.y);
      const scoring = g.scoringIds.has(b.id);
      c.strokeStyle = LINE_COLORS[b.owner];
      c.globalAlpha = scoring ? 1 : 0.45;
      c.lineWidth = scoring ? 2 : 1;
      c.beginPath(); c.moveTo(jx, jy); c.lineTo(bx, by); c.stroke();
      if (scoring) {
        c.shadowColor = '#ffd59a';
        c.shadowBlur = 14;
        c.beginPath(); c.arc(bx, by, b.r * this.scale + 4, 0, Math.PI * 2); c.stroke();
        c.shadowBlur = 0;
      }
      const d = Math.max(0, Math.hypot(b.x - jack.x, b.y - jack.y) - b.r - jack.r) * CM_PER_UNIT;
      const label = `${d.toFixed(0)} cm`;
      const mx = (jx + bx) / 2, my = (jy + by) / 2;
      const tw = c.measureText(label).width + 10;
      c.fillStyle = 'rgba(10,18,14,0.75)';
      c.beginPath(); c.roundRect(mx - tw / 2, my - 9, tw, 18, 9); c.fill();
      c.fillStyle = LINE_COLORS[b.owner];
      c.fillText(label, mx, my + 0.5);
      c.globalAlpha = 1;
    }
    c.textBaseline = 'alphabetic';
  }
}
