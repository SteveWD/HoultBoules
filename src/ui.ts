import type { Difficulty } from './ai';
import type { Mode } from './game';
import type { Side } from './physics';
import { drawSnowman } from './render';

const CSS = `
:root{--glass:rgba(16,26,20,.55);--border:rgba(255,255,255,.14)}
*{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;height:100dvh;overflow:hidden;background:#050a18;font-family:'Outfit',system-ui,sans-serif;color:#fff;
  -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
body{padding-bottom:env(safe-area-inset-bottom,0px)}
#pitch{position:fixed;top:0;left:0;touch-action:none;display:block}
.hud{position:fixed;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;
  padding:8px 18px;border-radius:999px;background:var(--glass);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
  border:1px solid var(--border);box-shadow:0 8px 30px rgba(0,0,0,.35);transition:opacity .3s,transform .3s;pointer-events:none}
.hud.hidden{opacity:0;transform:translate(-50%,-20px)}
.side{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:62px;opacity:.55;transition:opacity .3s,transform .3s}
.side.active{opacity:1;transform:scale(1.06)}
.side .label{font-size:10px;letter-spacing:.16em;text-transform:uppercase;opacity:.8;white-space:nowrap}
.side .score{font-size:26px;font-weight:800;line-height:1}
.dots{display:flex;gap:4px;min-height:8px}
.dot{width:8px;height:8px;border-radius:50%;transition:opacity .3s}
.dot.p{background:radial-gradient(circle at 35% 30%,#d6e8ff,#3a7bea 60%,#0f2a6b)}
.dot.c{background:radial-gradient(circle at 35% 30%,#ffd6d6,#e23b3b 60%,#6b0f0f)}
.dot.used{opacity:.18}
.vs{font-size:12px;opacity:.6;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:2px}
.vs .end{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#ffe27a;opacity:.9;white-space:nowrap;min-height:12px}
.toast{position:fixed;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 74px);transform:translate(-50%,-10px);padding:10px 18px;border-radius:14px;
  background:var(--glass);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid var(--border);font-weight:600;font-size:15px;
  opacity:0;transition:opacity .35s,transform .35s cubic-bezier(.2,.9,.3,1.3);pointer-events:none;white-space:nowrap}
.toast.show{opacity:1;transform:translate(-50%,0)}
.overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;
  background:radial-gradient(ellipse at center,rgba(0,0,0,.2),rgba(0,0,0,.6));opacity:0;pointer-events:none;transition:opacity .35s}
.overlay.show{opacity:1;pointer-events:auto}
.panel{width:min(380px,100%);padding:28px 24px;border-radius:26px;background:linear-gradient(160deg,rgba(120,20,30,.78),rgba(14,50,30,.85));
  backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid var(--border);
  box-shadow:0 24px 60px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.08);text-align:center;
  transform:translateY(24px) scale(.96);transition:transform .45s cubic-bezier(.2,.9,.3,1.2)}
.overlay.show .panel{transform:none}
.title{margin:0;font-size:52px;font-weight:800;letter-spacing:-.02em;line-height:1;
  background:linear-gradient(180deg,#fff,#ffe9a8 55%,#ffcf3f);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 2px 8px rgba(255,210,80,.35))}
.kicker{font-size:13px;letter-spacing:.3em;text-transform:uppercase;color:#ff8f8f;font-weight:700;margin-bottom:4px}
.tag{opacity:.7;margin:8px 0 0;font-size:15px}
.hero{display:flex;justify-content:center;gap:12px;margin:22px 0 4px;align-items:flex-end;height:60px}
.ball{width:46px;height:46px;border-radius:50%;box-shadow:0 10px 14px -4px rgba(0,0,0,.55);animation:bob 2.4s ease-in-out infinite}
.ball.s{background:radial-gradient(circle at 32% 28%,#fff 0 6%,#8fb8ff 18%,#2f6be0 55%,#0b1f55)}
.ball.b{background:radial-gradient(circle at 32% 28%,#fff 0 6%,#ff9a9a 18%,#d82f2f 55%,#4f0909);animation-delay:.35s}
.ball.j{width:22px;height:22px;background:radial-gradient(circle at 32% 28%,#fffbe6 0 8%,#ffe27a 25%,#d4a017 65%,#5c4005);animation-delay:.7s}
@keyframes bob{50%{transform:translateY(-8px)}}
.seg{display:flex;padding:4px;border-radius:14px;background:rgba(0,0,0,.32);margin:14px 0}
.seg+.seg{margin-top:-4px}
.seg.hidden{display:none}
.seg button{flex:1;padding:10px 0;border:0;border-radius:10px;background:transparent;color:#fff;opacity:.55;font:600 14px 'Outfit',sans-serif;transition:all .2s;cursor:pointer}
.seg button.on{background:rgba(255,255,255,.15);opacity:1;box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
.btn{width:100%;padding:16px;border:0;border-radius:16px;font:700 18px 'Outfit',sans-serif;color:#fff;cursor:pointer;
  background:linear-gradient(180deg,#e8423f,#a3161c);box-shadow:0 10px 26px rgba(232,66,63,.4),inset 0 1px 0 rgba(255,255,255,.4);transition:transform .15s,box-shadow .2s}
.btn:hover{box-shadow:0 14px 32px rgba(232,66,63,.55),inset 0 1px 0 rgba(255,255,255,.4)}
.btn:active{transform:scale(.97)}
.help{font-size:13px;opacity:.65;margin-top:16px;line-height:1.55}
.big{font-size:42px;font-weight:800;margin:6px 0 4px;line-height:1.1}
.snowman-icon{display:inline-block;vertical-align:-0.14em;margin-left:4px}
.sub{opacity:.75;margin-bottom:22px;font-size:16px}
.win{color:#ffe27a}.lose{color:#c9d3df}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class UI {
  private hud: HTMLDivElement;
  private sides: Record<Side, { root: HTMLDivElement; label: HTMLDivElement; score: HTMLDivElement; dots: HTMLDivElement }>;
  private toastEl: HTMLDivElement;
  private overlay: HTMLDivElement;
  private toastTimer = 0;
  private endEl: HTMLDivElement;
  onTap: () => void = () => {};

  constructor() {
    const font = document.createElement('link');
    font.rel = 'stylesheet';
    font.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800&display=swap';
    document.head.appendChild(font);
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.hud = el('div', 'hud hidden');
    const mk = (text: string) => {
      const root = el('div', 'side');
      const label = el('div', 'label', text);
      const score = el('div', 'score', '0');
      const dots = el('div', 'dots');
      root.append(label, score, dots);
      return { root, label, score, dots };
    };
    this.sides = { player: mk('You'), cpu: mk('CPU') };
    this.endEl = el('div', 'end', '');
    const vs = el('div', 'vs');
    vs.append(this.endEl, el('div', '', 'vs'));
    this.hud.append(this.sides.player.root, vs, this.sides.cpu.root);

    this.toastEl = el('div', 'toast');
    this.overlay = el('div', 'overlay');
    document.body.append(this.hud, this.toastEl, this.overlay);
  }

  updateHud(scores: Record<Side, number>, remaining: Record<Side, number>, current: Side | null, total: number): void {
    this.hud.classList.remove('hidden');
    for (const s of ['player', 'cpu'] as Side[]) {
      const v = this.sides[s];
      v.score.textContent = String(scores[s]);
      v.root.classList.toggle('active', current === s);
      v.dots.replaceChildren(
        ...Array.from({ length: total }, (_, i) =>
          el('div', `dot ${s === 'player' ? 'p' : 'c'}${i >= remaining[s] ? ' used' : ''}`)),
      );
    }
  }

  hideHud(): void { this.hud.classList.add('hidden'); }

  setLabels(labels: Record<Side, string>): void {
    this.sides.player.label.textContent = labels.player;
    this.sides.cpu.label.textContent = labels.cpu;
  }

  setEnd(n: number, total: number): void {
    this.endEl.textContent = `End ${n}/${total}`;
  }

  toast(msg: string, ms = 1700): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  private show(panel: HTMLElement): void {
    this.overlay.replaceChildren(panel);
    requestAnimationFrame(() => this.overlay.classList.add('show'));
  }

  hidePanel(): void { this.overlay.classList.remove('show'); }

  showMenu(initialMode: Mode, initialDiff: Difficulty, onStart: (m: Mode, d: Difficulty) => void): void {
    this.hideHud();
    let mode = initialMode;
    let diff = initialDiff;
    const p = el('div', 'panel');
    const hero = el('div', 'hero');
    hero.append(el('div', 'ball s'), el('div', 'ball j'), el('div', 'ball b'));

    const modeSeg = el('div', 'seg');
    const diffSeg = el('div', mode === '2p' ? 'seg hidden' : 'seg');

    const modeBtns = ([['1p', '1 Player'], ['2p', '2 Players']] as [Mode, string][]).map(([m, text]) => {
      const b = el('button', m === mode ? 'on' : '', text);
      b.id = `mode-${m}`;
      b.onclick = () => {
        mode = m;
        modeBtns.forEach((x) => x.classList.toggle('on', x === b));
        diffSeg.classList.toggle('hidden', mode === '2p');
        this.onTap();
      };
      return b;
    });
    modeSeg.append(...modeBtns);

    const diffBtns = (['easy', 'medium', 'hard'] as Difficulty[]).map((d) => {
      const b = el('button', d === diff ? 'on' : '', d[0].toUpperCase() + d.slice(1));
      b.id = `difficulty-${d}`;
      b.onclick = () => { diff = d; diffBtns.forEach((x) => x.classList.toggle('on', x === b)); this.onTap(); };
      return b;
    });
    diffSeg.append(...diffBtns);

    const play = el('button', 'btn', 'Play');
    play.id = 'play-button';
    play.onclick = () => { this.onTap(); this.hidePanel(); onStart(mode, diff); };
    const help = el('div', 'help');
    help.innerHTML = 'Swipe up to throw. <b>Flick faster</b> to throw further.<br>Curve your swipe to add <b>spin</b>.<br>Closest to the golden bauble scores.<br>Highest total after 3 ends wins.';
    const h1 = el('h1', 'title', 'Boules');
    p.append(hero, el('div', 'kicker', '🎄 Holt Boxing Day 🎄'), h1, el('p', 'tag', 'Flick. Roll. Ho ho ho!'), modeSeg, diffSeg, play, help);
    this.show(p);
  }

  private snowmanIcon(height: number): HTMLCanvasElement {
    const r = height / 2.45;
    const width = Math.ceil(r * 2.0);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const c = el('canvas', 'snowman-icon');
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    c.style.width = `${width}px`;
    c.style.height = `${height}px`;
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'Snowman wearing a red beret');
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSnowman(ctx, r * 0.8, r * 1.36, r);
    }
    return c;
  }

  showResult(title: string, cls: string, sub: string, button: string, onClick: () => void, snowman = false): void {
    const p = el('div', 'panel');
    const heading = el('div', `big ${cls}`, title);
    if (snowman) heading.append(this.snowmanIcon(48));
    const b = el('button', 'btn', button);
    b.id = 'continue-button';
    b.onclick = () => { this.onTap(); this.hidePanel(); onClick(); };
    p.append(heading, el('div', 'sub', sub), b);
    this.show(p);
  }
}
