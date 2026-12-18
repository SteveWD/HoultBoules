import { BOULES_PER_SIDE, CIRCLE, JACK_MAX, JACK_MIN, JACK_SIDE_MARGIN, PITCH_W, TOTAL_ENDS } from './constants';
import { Body, PhysicsEvents, Side, World } from './physics';
import { Difficulty, chooseCpuShot } from './ai';
import { Sfx, haptic } from './audio';
import { Particles } from './render';
import type { AimPreview } from './input';
import type { UI } from './ui';

export type Phase = 'menu' | 'aim' | 'cpu' | 'rolling' | 'result';
export type Mode = '1p' | '2p';

const other = (s: Side): Side => (s === 'player' ? 'cpu' : 'player');

export class Game {
  world = new World();
  phase: Phase = 'menu';
  scores: Record<Side, number> = { player: 0, cpu: 0 };
  remaining: Record<Side, number> = { player: BOULES_PER_SIDE, cpu: BOULES_PER_SIDE };
  current: Side = 'player';
  jackThrower: Side = 'player';
  lastThrower: Side = 'player';
  throwingJack = true;
  mode: Mode = '1p';
  difficulty: Difficulty = 'medium';
  particles = new Particles();
  aim: AimPreview | null = null;
  showMeasure = false;
  scoringIds = new Set<number>();
  private settleTime = 0;
  private token = 0;
  private endNo = 0;

  private events: PhysicsEvents = {
    collide: (a, b, imp) => {
      if (imp < 0.12) return;
      this.sfx.clack(imp, a.owner === 'jack' || b.owner === 'jack');
      haptic(imp > 1.5 ? 25 : 10);
      const t = a.r / (a.r + b.r);
      this.particles.sparks(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, imp > 1.5 ? 8 : 3);
    },
    land: (b, sp) => {
      this.sfx.thud(Math.min(1, sp / 4 + 0.3) * (b.owner === 'jack' ? 0.5 : 1));
      haptic(8);
      this.particles.dust(b.x, b.y, b.owner === 'jack' ? 6 : 12, 0.5 + sp * 0.12);
    },
    out: (b) => {
      this.ui.toast(b.owner === 'jack' ? 'Jack out of bounds!' : 'Boule out!', 1200);
    },
  };

  constructor(private ui: UI, private sfx: Sfx) {
    this.ui.onTap = () => sfx.click();
    this.menu();
  }

  private menu(): void {
    this.phase = 'menu';
    this.world = new World();
    this.ui.showMenu(this.mode, this.difficulty, (m, d) => this.startMatch(m, d));
  }

  private sideName(s: Side): string {
    if (this.mode === '2p') return s === 'player' ? 'Player 1' : 'Player 2';
    return s === 'player' ? 'You' : 'CPU';
  }

  startMatch(mode: Mode, d: Difficulty): void {
    this.mode = mode;
    this.difficulty = d;
    this.scores = { player: 0, cpu: 0 };
    this.jackThrower = 'player';
    this.endNo = 0;
    this.ui.setLabels(mode === '2p' ? { player: 'Player 1', cpu: 'Player 2' } : { player: 'You', cpu: 'CPU' });
    this.startEnd();
  }

  /** Start the next end, or replay the current one after a void end. */
  private startEnd(replay = false): void {
    if (!replay) this.endNo++;
    this.world = new World();
    this.remaining = { player: BOULES_PER_SIDE, cpu: BOULES_PER_SIDE };
    this.throwingJack = true;
    this.showMeasure = false;
    this.scoringIds.clear();
    this.current = this.jackThrower;
    this.ui.setEnd(this.endNo, TOTAL_ENDS);
    this.beginTurn();
  }

  private hud(): void {
    this.ui.updateHud(this.scores, this.remaining, this.phase === 'result' ? null : this.current, BOULES_PER_SIDE);
  }

  private beginTurn(): void {
    const tok = ++this.token;
    if (this.current === 'player' || this.mode === '2p') {
      this.phase = 'aim';
      if (this.mode === '2p') {
        const who = this.sideName(this.current);
        this.ui.toast(this.throwingJack ? `${who} – throw the jack` : `${who}'s throw`);
      } else {
        this.ui.toast(this.throwingJack ? 'Your turn – throw the jack' : 'Your throw');
      }
    } else {
      this.phase = 'cpu';
      this.ui.toast(this.throwingJack ? 'CPU throws the jack' : 'CPU is aiming…');
      window.setTimeout(() => {
        if (tok !== this.token) return;
        const s = chooseCpuShot(this.world, this.throwingJack, this.difficulty);
        this.launch(s.angle, s.speed, s.spin);
      }, 900);
    }
    this.hud();
  }

  playerThrow(angle: number, speed: number, spin: number): void {
    if (this.phase === 'aim') this.launch(angle, speed, spin);
  }

  private launch(angle: number, speed: number, spin: number): void {
    const owner = this.throwingJack ? 'jack' : this.current;
    if (!this.throwingJack) this.remaining[this.current]--;
    this.lastThrower = this.current;
    this.world.launch(owner, angle, speed, spin);
    this.phase = 'rolling';
    this.settleTime = 0;
    this.sfx.swoosh();
    this.hud();
  }

  update(dt: number): void {
    if (this.phase === 'menu') return;
    this.world.step(dt, this.events);
    if (this.phase === 'rolling' && !this.world.moving()) {
      this.settleTime += dt;
      if (this.settleTime > 0.35) this.settle();
    }
  }

  frame(dt: number): void {
    this.particles.update(dt);
    let v = 0;
    for (const b of this.world.bodies) if (b.alive && b.air <= 0) v += Math.hypot(b.vx, b.vy) * b.m;
    this.sfx.setRoll(v);
  }

  private closest(side: Side, jack: Body): number[] {
    return this.world.bodies
      .filter((b) => b.alive && b.owner === side)
      .map((b) => Math.hypot(b.x - jack.x, b.y - jack.y))
      .sort((a, b) => a - b);
  }

  private holder(): Side | null {
    const jack = this.world.jack;
    if (!jack) return null;
    const p = this.closest('player', jack)[0] ?? Infinity;
    const c = this.closest('cpu', jack)[0] ?? Infinity;
    if (p === Infinity && c === Infinity) return null;
    return p < c ? 'player' : 'cpu';
  }

  /** The boule currently holding the point (for the HUD ring). */
  holderBody(): Body | null {
    if (this.throwingJack || this.phase === 'rolling' || this.phase === 'menu' || this.phase === 'result') return null;
    const jack = this.world.jack;
    if (!jack) return null;
    let best: Body | null = null, bd = Infinity;
    for (const b of this.world.bodies) {
      if (!b.alive || b.owner === 'jack') continue;
      const d = Math.hypot(b.x - jack.x, b.y - jack.y);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  private settle(): void {
    const jack = this.world.jack;
    if (this.throwingJack) {
      const ok = jack
        && Math.hypot(jack.x - CIRCLE.x, jack.y - CIRCLE.y) >= JACK_MIN
        && Math.hypot(jack.x - CIRCLE.x, jack.y - CIRCLE.y) <= JACK_MAX
        && jack.x >= JACK_SIDE_MARGIN && jack.x <= PITCH_W - JACK_SIDE_MARGIN;
      if (!ok) {
        this.world = new World();
        this.ui.toast('Jack must land in the zone – throw again');
        this.phase = 'cpu'; // block input briefly
        const tok = ++this.token;
        window.setTimeout(() => { if (tok === this.token) this.beginTurn(); }, 1300);
        return;
      }
      this.throwingJack = false;
      this.beginTurn(); // jack thrower plays the first boule
      return;
    }

    if (!jack) {
      this.phase = 'result';
      this.ui.toast('Jack is out – end void, replaying', 1800);
      const tok = ++this.token;
      window.setTimeout(() => { if (tok === this.token) this.startEnd(true); }, 1900);
      return;
    }

    if (this.remaining.player === 0 && this.remaining.cpu === 0) {
      this.scoreEnd(jack);
      return;
    }

    const h = this.holder();
    let next: Side = other(this.lastThrower);
    if (this.remaining[next] === 0) next = other(next);
    if (h) {
      const msg = this.mode === '2p'
        ? `${this.sideName(h)} holds the point`
        : h === 'player' ? 'You hold the point' : 'CPU holds the point';
      this.ui.toast(msg, 1100);
    }
    this.current = next;
    const tok = ++this.token;
    this.phase = 'cpu';
    window.setTimeout(() => { if (tok === this.token) this.beginTurn(); }, 1100);
  }

  private scoreEnd(jack: Body): void {
    this.phase = 'result';
    this.showMeasure = true;
    const p = this.closest('player', jack);
    const c = this.closest('cpu', jack);
    const pb = p[0] ?? Infinity, cb = c[0] ?? Infinity;
    let winner: Side | null = null, points = 0;
    if (pb !== Infinity || cb !== Infinity) {
      winner = pb < cb ? 'player' : 'cpu';
      const loserBest = winner === 'player' ? cb : pb;
      points = (winner === 'player' ? p : c).filter((d) => d < loserBest).length;
      for (const b of this.world.bodies) {
        if (b.alive && b.owner === winner && Math.hypot(b.x - jack.x, b.y - jack.y) < loserBest) this.scoringIds.add(b.id);
      }
      this.scores[winner] += points;
      this.jackThrower = winner;
    }
    this.hud();
    const done = this.endNo >= TOTAL_ENDS;
    if (winner) {
      const good = this.mode === '2p' || winner === 'player';
      this.sfx.chime(good);
      haptic(good ? [30, 60, 30] : 40);
    }
    const tok = ++this.token;
    window.setTimeout(() => {
      if (tok !== this.token) return;
      const line = `${this.sideName('player')} ${this.scores.player} – ${this.scores.cpu} ${this.sideName('cpu')}`;
      if (done) {
        const p1Won = this.scores.player > this.scores.cpu;
        const draw = this.scores.player === this.scores.cpu;
        if (this.mode === '2p') {
          const title = draw ? 'It\'s a draw! 🎁' : `${p1Won ? 'Player 1' : 'Player 2'} wins!`;
          this.ui.showResult(title, 'win', `Final score: ${line}`, 'Play again', () => this.menu(), !draw);
        } else {
          const title = draw ? 'It\'s a draw! 🎁' : p1Won ? 'You win!' : 'CPU wins ☃️';
          this.ui.showResult(title, p1Won || draw ? 'win' : 'lose', `Final score: ${line}`, 'Play again', () => this.menu(), p1Won);
        }
      } else {
        const title = !winner
          ? 'No score'
          : this.mode === '2p'
            ? `${this.sideName(winner)} scores ${points}`
            : winner === 'player' ? `You score ${points}` : `CPU scores ${points}`;
        const cls = winner && (this.mode === '2p' || winner === 'player') ? 'win' : 'lose';
        this.ui.showResult(title, cls, `End ${this.endNo} of ${TOTAL_ENDS} · ${line}`, 'Next end', () => this.startEnd());
      }
    }, 1600);
  }
}
