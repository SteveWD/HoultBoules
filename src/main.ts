import { Sfx } from './audio';
import { Game } from './game';
import { FlickInput } from './input';
import { Renderer } from './render';
import { UI } from './ui';

const canvas = document.createElement('canvas');
canvas.id = 'pitch';
document.body.appendChild(canvas);

const ui = new UI();
const sfx = new Sfx();
const renderer = new Renderer(canvas);
const game = new Game(ui, sfx);

new FlickInput(canvas, () => renderer.scale, {
  canAim: () => game.phase === 'aim',
  onAim: (a) => { game.aim = a; },
  onFlick: (angle, speed, spin) => game.playerThrow(angle, speed, spin),
});

// Audio must be unlocked by a user gesture.
window.addEventListener('pointerdown', () => sfx.init(), { capture: true });

const STEP = 1 / 240;
let acc = 0;
let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    game.update(STEP);
    acc -= STEP;
  }
  game.frame(dt);
  renderer.draw(game, now / 1000);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
