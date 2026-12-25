import { guessQuality, isTouch } from './core/device';
import { Pace } from './core/pace';
import { loadSettings } from './core/settings';
import { Game } from './game/game';
import { MISSION_COUNT, loadProgress } from './core/save';
import { loadPack, packFiles, touched } from './render/assets';
import { look } from './render/look';
import { $ } from './ui/hud';
import { Menu } from './ui/menu';

const text = (t: string) => { $('load-text').textContent = t; };

async function boot() {
  // The page itself offers another try if this line is not reached in time.
  document.body.dataset.started = '1'; $('retry').hidden = true;
  const canvas = $<HTMLCanvasElement>('view');
  if (!document.createElement('canvas').getContext('webgl2')) { text('This browser has no WebGL 2. Try a current Chrome, Edge, Firefox or Safari.'); $('load-bar').parentElement!.hidden = true; return; }
  const settings = loadSettings();
  const probe = document.createElement('canvas').getContext('webgl2')!;
  const level = settings.quality === 'auto' ? guessQuality(probe) : settings.quality;
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  look.cheap = level === 'low'; look.coarse = isTouch();
  $('load-bar').style.transform = 'scaleX(0)';
  const share = (k: number) => { $('load-bar').style.transform = `scaleX(${k})`; };
  await loadPack(Math.min(MISSION_COUNT, Math.max(1, loadProgress().current?.mission ?? 1)), share, level === 'low');
  text('Building the world');
  await new Promise((r) => setTimeout(r, 30));
  const game = new Game(canvas, settings);
  new Menu(game);
  game.onLoading = (t, k = 0) => { $('loading').hidden = t === null; if (t !== null) { text(t); share(k); } };
  if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { game, assets: { touched, packFiles } });

  const upright = matchMedia('(orientation: portrait)');
  const turn = () => { $('rotate').hidden = !(game.touchMode && upright.matches); if (game.touchMode && upright.matches) game.pause(); };
  upright.addEventListener('change', turn); turn();

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); game.pause(); $('loading').hidden = false; text('The graphics card was reset. You go on from your checkpoint.'); $('retry').hidden = false; });
  const pace = new Pace(performance.now());
  game.engine.renderer.setAnimationLoop((now: number) => { 
    // In the game the machine may give what it has, unless the player sets a limit. Menus stop at 60.
    const limit = game.mode === 'play' || game.mode === 'film' ? settings.limit : Math.min(settings.limit || 60, 60);
    const dt = pace.next(now, limit);
    if (dt === null) return;
    game.engine.limit = limit;
    game.frame(dt);
  });
  $('loading').hidden = true;
  game.toTitle();
}

boot().catch((e: unknown) => { console.error(e); text('The game could not load. Check your connection.'); $('retry').hidden = false; });
