import { CIRCLE, JACK_MAX, JACK_MIN } from './constants';
import { Body, MAX_SPEED, World, simulate, speedForDistance } from './physics';

export type Difficulty = 'easy' | 'medium' | 'hard';
export interface Shot { angle: number; speed: number; spin: number }

const gauss = (): number => {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
};

const PROFILE: Record<Difficulty, { n: number; a: number; s: number; shoot: number }> = {
  easy: { n: 5, a: 0.08, s: 0.115, shoot: 0 },
  medium: { n: 12, a: 0.052, s: 0.078, shoot: 0.25 },
  hard: { n: 24, a: 0.032, s: 0.052, shoot: 0.5 },
};

/** Lower is better for the CPU. */
function evaluate(w: World): number {
  const jack = w.jack;
  if (!jack) return 100;
  const dist = (b: Body) => Math.hypot(b.x - jack.x, b.y - jack.y);
  const side = (o: string) =>
    w.bodies.filter((b) => b.alive && b.owner === o).map(dist).sort((a, b) => a - b);
  const cpu = side('cpu');
  const pl = side('player');
  const cb = cpu[0] ?? Infinity;
  const pb = pl[0] ?? Infinity;
  if (cb === Infinity) return 50;
  if (cb < pb) return -10 - cpu.filter((d) => d < pb).length * 2 + cb;
  return 5 + cb - pb;
}

export function chooseCpuShot(world: World, jackThrow: boolean, diff: Difficulty): Shot {
  const prof = PROFILE[diff];
  if (jackThrow) {
    const d = JACK_MIN + 0.6 + Math.random() * (JACK_MAX - JACK_MIN - 1.2);
    return { angle: gauss() * 0.04, speed: speedForDistance(d), spin: 0 };
  }
  const jack = world.jack;
  if (!jack) return { angle: 0, speed: speedForDistance(6), spin: 0 };

  const dx = jack.x - CIRCLE.x, dy = jack.y - CIRCLE.y;
  const base = Math.atan2(dx, dy);
  const D = Math.hypot(dx, dy);

  const cands: Shot[] = [];
  for (const off of [-0.25, 0, 0.2]) cands.push({ angle: base, speed: speedForDistance(D + off), spin: 0 });
  for (let i = 0; i < prof.n; i++) {
    cands.push({
      angle: base + gauss() * 0.05,
      speed: speedForDistance(Math.max(0.5, D - 0.1 + gauss() * 0.5)),
      spin: 0,
    });
  }
  if (prof.shoot > 0 && Math.random() < prof.shoot) {
    for (const b of world.bodies) {
      if (!b.alive || b.owner !== 'player') continue;
      if (Math.hypot(b.x - jack.x, b.y - jack.y) > 0.9) continue;
      const a = Math.atan2(b.x - CIRCLE.x, b.y - CIRCLE.y);
      for (const k of [0.85, 0.93, 1]) cands.push({ angle: a + gauss() * 0.005, speed: MAX_SPEED * k, spin: 0 });
    }
  }

  let best = cands[0];
  let bestScore = Infinity;
  for (const c of cands) {
    const w = world.clone();
    w.launch('cpu', c.angle, c.speed, c.spin);
    simulate(w);
    const s = evaluate(w);
    if (s < bestScore) { bestScore = s; best = c; }
  }
  return {
    angle: best.angle + gauss() * prof.a,
    speed: Math.min(MAX_SPEED, best.speed * (1 + gauss() * prof.s)),
    spin: 0,
  };
}
