import { FLICK_K, MAX_DIST, MIN_DIST } from './constants';
import { speedForDistance } from './physics';

export interface AimPreview { angle: number; power: number; spin: number }

interface Pt { x: number; y: number; t: number }

interface Handlers {
  canAim(): boolean;
  onAim(a: AimPreview | null): void;
  onFlick(angle: number, speed: number, spin: number): void;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Turns swipe gestures into throws: direction = swipe chord, power = release speed, spin = swipe curvature. */
export class FlickInput {
  private pts: Pt[] = [];
  private pid: number | null = null;

  constructor(canvas: HTMLCanvasElement, private getScale: () => number, private h: Handlers) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.h.canAim() || this.pid !== null) return;
      this.pid = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      this.pts = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pid) return;
      this.pts.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      const r = this.compute();
      this.h.onAim(r ? { angle: r.angle, power: r.dist / MAX_DIST, spin: r.spin } : null);
    });
    const end = (e: PointerEvent, cancel: boolean) => {
      if (e.pointerId !== this.pid) return;
      this.pid = null;
      this.h.onAim(null);
      if (cancel) return;
      this.pts.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      const r = this.compute();
      if (r && r.dist >= MIN_DIST && this.h.canAim()) this.h.onFlick(r.angle, speedForDistance(r.dist), r.spin);
    };
    canvas.addEventListener('pointerup', (e) => end(e, false));
    canvas.addEventListener('pointercancel', (e) => end(e, true));
  }

  private compute(): { angle: number; dist: number; spin: number } | null {
    const pts = this.pts;
    if (pts.length < 2) return null;
    const s = pts[0];
    const e = pts[pts.length - 1];
    const wdx = e.x - s.x;
    const wdy = -(e.y - s.y);
    const len = Math.hypot(wdx, wdy);
    if (len < 12 || wdy <= 0) return null;
    const chordAngle = Math.atan2(wdx, wdy);

    // Release velocity over the last ~90ms.
    let k = pts.length - 1;
    while (k > 0 && e.t - pts[k - 1].t <= 90) k--;
    let ref = pts[k];
    if (ref === e) ref = pts[pts.length - 2];
    const dt = Math.max(0.008, (e.t - ref.t) / 1000);
    const vpx = Math.hypot(e.x - ref.x, e.y - ref.y) / dt;
    const dist = Math.min(MAX_DIST, (vpx / this.getScale()) * FLICK_K);

    // Curvature: max signed deviation from the chord (left-of-chord positive,
    // which corresponds to a clockwise / right-curving swipe).
    let maxDev = 0;
    for (const p of pts) {
      const qx = p.x - s.x, qy = -(p.y - s.y);
      const dev = (wdx * qy - wdy * qx) / len;
      if (Math.abs(dev) > Math.abs(maxDev)) maxDev = dev;
    }
    let spin = clamp((maxDev / len) * 8, -1, 1);
    if (Math.abs(spin) < 0.16) spin = 0;
    // Lead the launch angle opposite the spin so an arc aimed at a target curves around blockers and back onto the line.
    const angle = clamp(chordAngle - 0.16 * spin, -0.7, 0.7);
    return { angle, dist, spin };
  }
}
