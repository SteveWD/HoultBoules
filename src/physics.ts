import {
  AIR_K, BOULE_R, CIRCLE, FRICTION, JACK_R, LAND_KEEP, MAX_DIST,
  PITCH_L, PITCH_W, RESTITUTION, SPIN_ACCEL,
} from './constants';

export type Side = 'player' | 'cpu';
export type Owner = Side | 'jack';

export interface Body {
  id: number;
  owner: Owner;
  x: number; y: number;
  vx: number; vy: number;
  r: number; m: number;
  spin: number;
  air: number; airTotal: number;
  alive: boolean;
  roll: number;
  heading: number;
}

export interface PhysicsEvents {
  collide?(a: Body, b: Body, impact: number): void;
  land?(b: Body, speed: number): void;
  out?(b: Body): void;
}

/** Total travel distance = ROLL_K * v². */
const ROLL_K = AIR_K + (LAND_KEEP * LAND_KEEP) / (2 * FRICTION);
export const speedForDistance = (d: number): number => Math.sqrt(Math.max(0, d) / ROLL_K);
export const MAX_SPEED = speedForDistance(MAX_DIST);

export class World {
  bodies: Body[] = [];
  private nextId = 1;

  clone(): World {
    const w = new World();
    w.bodies = this.bodies.map((b) => ({ ...b }));
    w.nextId = this.nextId;
    return w;
  }

  get jack(): Body | undefined {
    return this.bodies.find((b) => b.owner === 'jack' && b.alive);
  }

  launch(owner: Owner, angle: number, speed: number, spin: number): Body {
    const isJack = owner === 'jack';
    const air = AIR_K * speed;
    const b: Body = {
      id: this.nextId++, owner,
      x: CIRCLE.x, y: CIRCLE.y,
      vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed,
      r: isJack ? JACK_R : BOULE_R, m: isJack ? 0.35 : 1,
      spin, air, airTotal: air, alive: true, roll: 0, heading: angle,
    };
    this.bodies.push(b);
    return b;
  }

  moving(): boolean {
    return this.bodies.some((b) => b.alive && (b.air > 0 || b.vx !== 0 || b.vy !== 0));
  }

  step(dt: number, ev?: PhysicsEvents): void {
    for (const b of this.bodies) {
      if (!b.alive) continue;
      if (b.air > 0) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.air -= dt;
        if (b.air <= 0) {
          b.air = 0;
          b.vx *= LAND_KEEP;
          b.vy *= LAND_KEEP;
          ev?.land?.(b, Math.hypot(b.vx, b.vy));
        }
        continue;
      }
      let sp = Math.hypot(b.vx, b.vy);
      if (sp === 0) continue;
      if (b.spin !== 0 && sp > 0.05) {
        // Accelerate toward the right-hand perpendicular for positive spin,
        // tapering at low speed so the boule doesn't curl backwards as it stops.
        const a = b.spin * SPIN_ACCEL * Math.min(1, sp / 1.2) * dt;
        const ax = (b.vy / sp) * a;
        const ay = (-b.vx / sp) * a;
        b.vx += ax;
        b.vy += ay;
        sp = Math.hypot(b.vx, b.vy);
      }
      const dec = FRICTION * dt;
      if (sp <= dec) {
        b.vx = 0; b.vy = 0; b.spin = 0;
      } else {
        const k = (sp - dec) / sp;
        b.vx *= k; b.vy *= k;
        b.heading = Math.atan2(b.vx, b.vy);
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.roll += (sp * dt) / b.r;
    }

    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (!a.alive || a.air > 0) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (!b.alive || b.air > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        const ia = 1 / a.m, ib = 1 / b.m, tot = ia + ib;
        const overlap = rr - d;
        a.x -= nx * overlap * (ia / tot); a.y -= ny * overlap * (ia / tot);
        b.x += nx * overlap * (ib / tot); b.y += ny * overlap * (ib / tot);
        const u = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (u >= 0) continue;
        const jImp = (-(1 + RESTITUTION) * u) / tot;
        a.vx -= jImp * ia * nx; a.vy -= jImp * ia * ny;
        b.vx += jImp * ib * nx; b.vy += jImp * ib * ny;
        a.spin *= 0.3; b.spin *= 0.3;
        ev?.collide?.(a, b, -u);
      }
    }

    for (const b of bs) {
      if (!b.alive || b.air > 0) continue;
      if (b.x < 0 || b.x > PITCH_W || b.y < 0 || b.y > PITCH_L) {
        b.alive = false;
        b.vx = 0; b.vy = 0;
        ev?.out?.(b);
      }
    }
  }
}

export function simulate(w: World, dt = 1 / 120, maxT = 20): void {
  for (let t = 0; t < maxT && w.moving(); t += dt) w.step(dt);
}

export function heightOf(b: Body): number {
  if (b.air <= 0 || b.airTotal <= 0) return 0;
  const p = 1 - b.air / b.airTotal;
  return 4 * p * (1 - p) * b.airTotal * 1.6;
}
