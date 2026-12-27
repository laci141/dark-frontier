import type { Game } from '../game/game';
import { CHECKPOINTS } from '../game/firstContact';
import { CHECKPOINTS2 } from '../game/lostSignal';
import { CHECKPOINTS4 } from '../game/darkFacility';
import { CHECKPOINTS5 } from '../game/lastHorizon';
import { CHECKPOINTS3 } from '../game/greenShadow';
import { LOGS, LOGS2, LOGS3, LOGS4, LOGS5 } from '../game/story';
import { ACTIONS, ACTION_LABELS, defaults, saveSettings, type Action, type Settings } from '../core/settings';
import { $, keyName } from './hud';

const MISSIONS = [
  ['First Contact', 'The ruined city. Reach the relay and find out what happened.'],
  ['Lost Signal', 'The research station in the hills. Bring back the power and Okoye\'s records.'], ['Green Shadow', 'The overgrown quarter. Slip past the hunters and wake the second emitter.'], ['Dark Facility', 'The reactor below the city. Take a lamp.'], ['Last Horizon', 'The central energy station, above the clouds. Decide what happens to the door.'],
] as const;

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const button = (text: string, onclick: () => void, main = false) => el('button', { type: 'button', textContent: text, onclick, className: main ? 'main' : '' });
const BUILT = 5, POINTS = [CHECKPOINTS, CHECKPOINTS2, CHECKPOINTS3, CHECKPOINTS4, CHECKPOINTS5];
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Menu {
  private back: (() => void) | null = null;
  private waiting: (() => void) | null = null;
  private reading = false;

  constructor(private g: Game) {
    g.onScreen = (m) => {
      $('title').hidden = m !== 'title'; $('panel').hidden = true; this.back = null; this.reading = false;
      if (m === 'title') this.title(); else if (m === 'paused') { if (g.view === 'journal') this.journal(); else this.paused(); g.view = 'menu'; } else if (m === 'results') this.results();
    };
    addEventListener('keydown', (e) => { if (e.code === 'Tab' && this.reading) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) g.resume(); return; } if (e.code === 'Escape' && this.back && !this.waiting) { e.stopImmediatePropagation(); this.back(); } }, true);
    addEventListener('keydown', (e) => this.steer(e));
    // The mouse takes the highlight along, so there is never one entry lit by the mouse and another by the keys.
    // Only a mouse that moves: a menu that opens under a resting cursor keeps the highlight on its first entry.
    document.addEventListener('pointermove', (e) => {
      const b = e.pointerType === 'mouse' && (e.movementX || e.movementY) && e.target instanceof Element ? e.target.closest<HTMLElement>('button') : null;
      if (b && b !== document.activeElement && this.shown?.contains(b) && !(b as HTMLButtonElement).disabled && !this.waiting) b.focus({ preventScroll: true });
    });
    document.addEventListener('click', (e) => { if (e.target instanceof HTMLButtonElement) { g.audio.unlock(); g.audio.tick(); } });
  }

  /** The menu on screen, if any. */
  private get shown() { return !$('loading').hidden ? null : !$('panel').hidden ? $('panel-body') : !$('title').hidden ? $('title-menu') : null; }

  /** Arrow keys or W and S walk through the entries, left and right change a value, Enter chooses. */
  private steer(e: KeyboardEvent) {
    const box = this.shown;
    if (!box || this.waiting || e.altKey || e.ctrlKey || e.metaKey) return;
    const list = [...box.querySelectorAll<HTMLElement>('button:not(:disabled), select, input')], at = list.indexOf(document.activeElement as HTMLElement), now = list[at];
    const code = ({ KeyW: 'ArrowUp', KeyS: 'ArrowDown', KeyA: 'ArrowLeft', KeyD: 'ArrowRight' } as Record<string, string>)[e.code] ?? e.code;
    const go = (i: number) => { const n = list[(i + list.length) % list.length]; n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); if (list.length > 1) this.g.audio.tick(); };
    const vertical = code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0, sideways = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0;
    if (vertical) {
      // A page of text with a single button: the keys scroll it.
      if (list.length < 2) box.scrollBy({ top: vertical * 90 }); else go(at < 0 ? (vertical > 0 ? 0 : -1) : at + vertical);
    } else if (sideways && now instanceof HTMLSelectElement) {
      const i = now.selectedIndex + sideways;
      if (i >= 0 && i < now.options.length) { now.selectedIndex = i; now.dispatchEvent(new Event('change')); }
    } else if (sideways && now instanceof HTMLInputElement && now.type === 'range') {
      if (sideways > 0) now.stepUp(); else now.stepDown();
      now.dispatchEvent(new Event('input'));
    } else if (sideways && now instanceof HTMLButtonElement) go(at + sideways);
    else if (code === 'Home') go(0); else if (code === 'End') go(-1);
    else if (code === 'Enter' && now instanceof HTMLInputElement && now.type === 'checkbox') now.click();
    else return;
    e.preventDefault();
  }

  private open(wide: number, back: (() => void) | null, ...content: Child[]) {
    const p = $('panel-body');
    p.style.setProperty('--wide', `${wide}px`); p.replaceChildren(...content); p.scrollTop = 0;
    $('panel').hidden = false; $('title').hidden = true; this.back = back;
    p.classList.toggle('fixed', !!p.querySelector('.fields'));
    (p.querySelector<HTMLElement>('button.main') ?? p.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  private home = () => { if (this.g.mode === 'paused') this.paused(); else { $('panel').hidden = true; $('title').hidden = false; this.title(); } };

  private get all() { return [LOGS, LOGS2, LOGS3, LOGS4, LOGS5][this.g.mission.number - 1]; }

  private title() {
    const { g } = this, c = g.progress.current, items = [];
    if (c) items.push(button('Continue', () => g.continueGame(), true));
    items.push(button('New game', () => { this.wide(); if (c) this.confirmNew(); else g.newGame(); }, !c), button('Missions', () => this.missions()), button('Settings', () => this.settings()), button('Credits', () => this.credits()), ...this.screen());
    $('title-menu').replaceChildren(...items);
    items[0].focus({ preventScroll: true });
  }

  /** Phones: full screen and landscape, where the browser allows it. */
  private wide() {
    if (!this.g.touchMode) return;
    const lock = () => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
    try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(lock).catch(() => {}); } catch { /* stays in the page */ }
  }

  private confirmNew() {
    this.open(420, this.home, el('h2', { textContent: 'Start over?' }), el('p', { textContent: `Your checkpoint “${POINTS[this.g.progress.current!.mission - 1]?.[this.g.progress.current!.checkpoint]?.name ?? ''}” will be replaced.` }),
      el('div', { className: 'row' }, button('Start new game', () => this.g.newGame(), true), button('Keep it', this.home)));
  }

  private missions() {
    const p = this.g.progress, best = (n: number) => (n === 1 ? p.bestTime : p.best[n]);
    const list = el('div', { className: 'missions' }, ...MISSIONS.map(([name, text], i) => {
      const n = i + 1, t = best(n), note = n > BUILT ? 'Not built yet' : p.completed.includes(n) ? (t ? `Best ${time(t)}` : 'Completed') : n > p.unlocked ? `Best after mission ${n - 1}` : '';
      return el('button', { type: 'button', disabled: n > BUILT, onclick: () => { this.wide(); this.g.newGame(n); } }, `${n}. ${name}`, el('em', { textContent: note }), el('small', { textContent: text }));
    }));
    const items: Child[] = [el('h2', { textContent: 'Missions' }), list];
    for (const n of [1, 2, 3, 4, 5]) if (p.completed.includes(n)) items.push(el('p', { textContent: `Jump to a part of ${MISSIONS[n - 1][0]}` }), el('div', { className: 'row' }, ...POINTS[n - 1].slice(1).map((c, i) => button(c.name, () => { this.wide(); this.g.jumpTo(i + 1, n); }))));
    this.open(560, this.home, ...items, button('Back', this.home));
  }

  private paused() {
    const { g } = this, all = this.all, logs = all.filter((l) => g.progress.logs.includes(l.id));
    this.open(420, null, el('h2', { textContent: 'Paused' }), el('div', { className: 'stack' },
      button('Resume', () => g.resume(), true), button('Restart from checkpoint', () => this.sure('Restart from checkpoint?', `You go back to “${this.point}” with full armour, energy and cells.`, 'Restart', () => g.retry())),
      button(`Journal, ${logs.length} of ${all.length} logs`, () => this.journal()), button(g.settings.mute ? 'Turn sound on' : 'Turn sound off', () => { g.toggleMute(); this.paused(); }), button(g.settings.subtitles ? 'Turn subtitles off' : 'Turn subtitles on', () => { g.toggleSubtitles(); this.paused(); }), ...this.screen(),
      button('Controls', () => this.controls()), button('Settings', () => this.settings()), button('Quit to title', () => this.sure('Quit to title?', `Continue will start at “${this.point}”. What you did after it is lost.`, 'Quit', () => g.toTitle()))));
  }

  /** Name of the checkpoint a restart leads to. */
  private get point() { const g = this.g; return g.mission.checkpoints[g.stats.checkpoint]?.name ?? 'the start'; }
  /** Asks before something throws progress away. */
  private sure(title: string, text: string, yes: string, go: () => void) {
    this.open(420, this.home, el('h2', { textContent: title }), el('p', { textContent: text }), el('div', { className: 'row' }, button(yes, go, true), button('Keep playing', () => this.g.resume())));
  }

  /** Tab in the game: the current goal and everything heard so far. */
  private journal() {
    const { g } = this, goal = $('obj-text').textContent || 'None', hint = $('obj-hint').textContent ?? '';
    this.open(620, () => g.resume(), el('h2', { textContent: 'Journal' }), el('p', {}, el('strong', { textContent: `${goal}. ` }), hint),
      ...this.all.map((l, i) => g.progress.logs.includes(l.id) ? el('p', {}, el('strong', { textContent: `Audio log ${i + 1}, ${l.title}, ${l.author}. ` }), l.text) : el('p', { textContent: `Audio log ${i + 1}: not found yet. The scanner marks it when you are near.` })),
      el('div', { className: 'row' }, button(g.touchMode ? 'Back to the game' : 'Back to the game (Tab)', () => g.resume(), true)));
    this.reading = true;
  }

  private screen() { return document.fullscreenEnabled ? [button(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p.catch(() => {}).then(() => { if (this.g.mode === 'title') this.title(); else if (this.g.mode === 'paused') this.paused(); }); })] : []; }

  private controls() {
    const k = this.g.settings.keys, rows: Array<[string, string]> = this.g.touchMode
      ? [['Left side', 'Move'], ['Right side', 'Look'], ['Round buttons', 'Fire, aim, jump, recharge, next weapon, interact, scanner, shield, camouflage, sprint']]
      : [['Mouse', 'Look'], ['Left button', 'Fire'], ['Right button', 'Aim'], ['1 to 5, wheel', 'Choose weapon'], ...ACTIONS.map((a): [string, string] => [keyName(k[a]), ACTION_LABELS[a]]), ['Tab', 'Journal'], ['M', 'Sound on or off'], ['Esc or P', 'Pause']];
    this.open(460, this.home, el('h2', { textContent: 'Controls' }), el('div', { className: 'fields' }, ...rows.map(([a, b]) => el('p', {}, el('strong', { textContent: `${a}  ` }), b))), el('p', { textContent: this.g.touchMode ? 'A keyboard and mouse work as well.' : 'On a phone or tablet, on-screen controls appear by themselves.' }), button('Back', this.home, true));
  }

  private settings() {
    const { g } = this, s = g.settings, save = () => { saveSettings(s); g.audio.apply(); g.hud.subtitles(s.subtitles); };
    const slide = (label: string, key: 'mouse' | 'touch' | 'master' | 'music' | 'effects', min: number, max: number) => {
      const i = el('input', { type: 'range', min: String(min), max: String(max), step: '0.05', value: String(s[key]), id: `set-${key}` });
      i.oninput = () => { s[key] = Number(i.value); save(); };
      return el('label', {}, label, i);
    };
    const tick = (label: string, key: 'invertY' | 'mute' | 'headBob' | 'shake' | 'aimAssist' | 'selfFire' | 'spokenLogs' | 'subtitles' | 'showFps') => {
      const i = el('input', { type: 'checkbox', checked: s[key], id: `set-${key}` });
      i.onchange = () => { s[key] = i.checked; save(); };
      return el('label', {}, label, i);
    };
    const quality = el('select', { id: 'set-quality' }, ...([['auto', `Automatic (${g.engine.detected})`], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra (strong graphics card)']] as const).map(([v, t]) => el('option', { value: v, textContent: t, selected: s.quality === v })));
    const hero = el('select', { id: 'set-hero' }, ...([['mara', 'Mara Venn'], ['marek', 'Marek Venn']] as const).map(([v, t]) => el('option', { value: v, textContent: t, selected: s.hero === v })));
    hero.onchange = () => { s.hero = hero.value as Settings['hero']; save(); };
    const limit = el('select', { id: 'set-limit' }, ...([[0, 'No limit'], [120, '120'], [90, '90'], [60, '60, cooler'], [30, '30, coolest']] as const).map(([n, t]) => el('option', { value: String(n), textContent: t, selected: s.limit === n })));
    limit.onchange = () => { s.limit = Number(limit.value); save(); };
    const note = el('p', { textContent: 'Plants and surface relief change after a reload. A lower frame limit keeps the graphics card cooler and quieter.' });
    quality.onchange = () => { s.quality = quality.value as Settings['quality']; save(); g.engine.setQuality(g.quality); };
    const keys = ACTIONS.map((a) => {
      const b = button(keyName(s.keys[a]), () => this.rebind(a, b, save));
      b.className = ''; b.id = `key-${a}`;
      return el('label', {}, ACTION_LABELS[a], b);
    });
    this.open(760, this.home, el('h2', { textContent: 'Settings' }), el('div', { className: 'fields' },
      el('h3', { textContent: 'Story' }), el('label', {}, 'You play as', hero),
      el('h3', { textContent: 'Picture' }), el('label', {}, 'Graphics', quality), el('label', {}, 'Frames per second, at most', limit), tick('Show FPS', 'showFps'), tick('Head movement', 'headBob'), tick('Screen shake', 'shake'), note,
      el('h3', { textContent: 'Sound' }), slide('Volume', 'master', 0, 1), slide('Music', 'music', 0, 1), slide('Effects', 'effects', 0, 1), tick('Mute', 'mute'), tick('Spoken lines', 'spokenLogs'), tick('Subtitles', 'subtitles'),
      el('h3', { textContent: 'Looking and aiming' }), slide('Mouse sensitivity', 'mouse', 0.1, 4), slide('Touch sensitivity', 'touch', 0.1, 4), tick('Invert up and down', 'invertY'), tick('Aim assist, slower machines (touch)', 'aimAssist'), tick('Automatic fire (touch)', 'selfFire'),
      el('h3', { textContent: 'Keys' }), ...keys),
    el('div', { className: 'row' }, button('Done', this.home, true), button('Reset to defaults', () => { const d = defaults(); Object.assign(s, d, { keys: Object.assign(s.keys, d.keys) }); save(); g.hud.refreshKeys(); g.engine.setQuality(g.quality); this.settings(); })));
  }

  private rebind(a: Action, b: HTMLButtonElement, save: () => void) {
    this.waiting?.();
    const s = this.g.settings;
    b.classList.add('wait'); b.textContent = 'Press a key';
    const stop = () => { removeEventListener('keydown', take, true); b.classList.remove('wait'); b.textContent = keyName(s.keys[a]); this.waiting = null; };
    const take = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!/^(Escape|Tab|KeyM|KeyP|(Digit|Numpad)[1-5])$/.test(e.code) && e.code) {
        // A key that is already taken swaps places, so no action ends up without one.
        const other = ACTIONS.find((o) => o !== a && s.keys[o] === e.code);
        if (other) { s.keys[other] = s.keys[a]; $(`key-${other}`).textContent = keyName(s.keys[other]); }
        s.keys[a] = e.code; save(); this.g.hud.refreshKeys();
      }
      stop();
    };
    this.waiting = stop;
    addEventListener('keydown', take, true);
  }

  private credits() {
    this.open(520, this.home, el('h2', { textContent: 'Credits' }),
      el('p', {}, el('strong', { textContent: 'Pictures ' }), 'Robots, weapons, buildings, plants and sky were generated with Google Gemini, OpenAI and Muse and turned into 3D models for this game.'),
      el('p', {}, el('strong', { textContent: 'Sound ' }), 'Every effect and the music are synthesized while you play.'),
      el('p', {}, el('strong', { textContent: 'Built with ' }), 'three.js (MIT), TypeScript and Vite.'), el('p', {}, el('strong', { textContent: 'Type ' }), 'Saira by Omnibus-Type (SIL Open Font License).'), button('Back', this.home));
  }

  private results() {
    const { g } = this, s = g.stats, cell = (n: string, t: string) => el('div', {}, el('b', { textContent: n }), el('span', { textContent: t }));
    const n = g.mission.number, logs = this.all;
    this.open(520, null, el('h2', { textContent: `${MISSIONS[n - 1][0]} complete` }), el('p', { textContent: g.mission.epilogue || ['The door is closing. Somewhere at the research station Dr. Okoye is waiting.', 'Okoye went ahead into the overgrown quarter, to hold the door open.', 'The first people are back. The rest need power from below the city.', 'The reactor runs again. Everybody can come home, if the central station holds.'][n - 1] }),
      el('div', { className: 'results' }, cell(time(s.time), 'Time'), cell(String(g.mission.kills), 'Machines stopped'), cell(`${logs.filter((l) => g.progress.logs.includes(l.id)).length}/${logs.length}`, 'Logs found')),
      ...(n < BUILT ? [] : [el('p', { textContent: 'That was the last mission. Thank you for playing!' })]),
      el('div', { className: 'row' }, ...(n < BUILT ? [button(`Next: ${MISSIONS[n][0]}`, () => g.newGame(n + 1), true)] : []), button('Play again', () => g.newGame(n), n >= BUILT), button('Back to title', () => g.toTitle())));
  }
}
