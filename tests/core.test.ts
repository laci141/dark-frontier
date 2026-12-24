import { Circuit } from '../src/game/circuit';
import { englishVoice } from '../src/core/voice';
import { Pace } from '../src/core/pace';
import { beforeEach, describe, expect, it } from 'vitest';
import { pages } from '../src/core/pages';
import * as story from '../src/game/story';
import { parseProgress, emptyProgress, SAVE_VERSION } from '../src/core/save';
import { DEFAULT_KEYS, defaults, parseSettings } from '../src/core/settings';
import { RelayPuzzle } from '../src/game/relays';
import { LightPath } from '../src/game/lightPath';
import { Sequence } from '../src/game/sequence';
import { ValveRing } from '../src/game/valves';
import { SUIT, Suit } from '../src/player/suit';
import { Colliders } from '../src/world/collision';
import { NavGrid } from '../src/world/nav';

describe('progress', () => {
  it('keeps a valid save', () => {
    const p = { ...emptyProgress(), current: { mission: 1, checkpoint: 3 }, completed: [1], logs: ['okoye-1'], bestTime: 700 };
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it.each([null, 5, 'x', [], {}, { version: 99, unlocked: 5 }])('falls back on %j', (raw) => expect(parseProgress(raw)).toEqual(emptyProgress()));
  it('drops broken fields only', () => {
    const p = parseProgress({ version: SAVE_VERSION, current: { mission: 9, checkpoint: 1 }, unlocked: 2, completed: [1, 1, 'a', 77], logs: [3, 'reyes', 'reyes'], bestTime: -4 });
    expect(p).toEqual({ ...emptyProgress(), unlocked: 2, completed: [1], logs: ['reyes'] });
  });
});

describe('later missions', () => {
  it('keeps parts done inside a checkpoint and later best times', () => {
    const p = parseProgress({ version: SAVE_VERSION, current: { mission: 2, checkpoint: 2, extra: [0, 2, 'x', -1] }, best: { 2: 640, 9: 5, 3: 'fast' } });
    expect(p.current).toEqual({ mission: 2, checkpoint: 2, extra: [0, 2] });
    expect(p.best).toEqual({ 2: 640 });
  });
});

describe('light path', () => {
  const dots = [{ x: 0, z: 0 }, { x: -10, z: 0 }, { x: -10, z: -20 }, { x: -24, z: -20 }, { x: -24, z: 5 }];
  it('is off at first and solved by quarter turns', () => {
    const l = new LightPath(dots, [2, 1, 3]);
    expect(l.solved).toBe(false); expect(l.reached).toBe(1); expect(l.points()).toHaveLength(3);
    l.turn(0); l.turn(0); expect(l.reached).toBe(2); expect(l.wrong).toBe(1);
    l.turn(1); l.turn(1); l.turn(1); expect(l.reached).toBe(3);
    expect(l.turn(2)).toBe(true); expect(l.points()).toEqual(dots);
  });
  it('comes round again after four turns and stops moving once solved', () => {
    const l = new LightPath(dots, [1, 0, 0]);
    for (let i = 0; i < 4; i++) l.turn(0);
    expect(l.solved).toBe(true); l.turn(0); expect(l.solved).toBe(true);
  });
});

describe('memory lock', () => {
  it('grows by a step each round and starts the round again after a mistake', () => {
    const s = new Sequence(4, [2, 3], () => 0);
    expect(s.order).toEqual([0, 1, 0]); expect(s.shown).toEqual([0, 1]);
    expect(s.press(0)).toBe('right'); expect(s.press(3)).toBe('wrong'); expect(s.done).toBe(0);
    s.press(0); expect(s.press(1)).toBe('round'); expect(s.shown).toHaveLength(3);
    s.press(0); s.press(1); expect(s.press(0)).toBe('solved'); expect(s.solved).toBe(true); expect(s.expected).toBe(-1);
  });
});

describe('valves', () => {
  it('starts closed somewhere and opens with the right turns', () => { const v = new ValveRing(); expect(v.solved).toBe(false); v.turn(0); expect(v.solved).toBe(false); expect(v.turn(1)).toBe(true); });
  it('turns two neighbours, round the corner too', () => { const v = new ValveRing(4, []); v.open = [true, false, false, true]; v.turn(3); expect(v.open).toEqual([false, false, false, false]); });
  it('does not move once solved', () => { const v = new ValveRing(4, [2]); v.turn(2); v.turn(0); expect(v.solved).toBe(true); });
});

describe('spoken lines', () => {
  const long = 'It reads the light. It wants light that comes back with an answer. If you hear this, do not switch the emitter off in anger, and do not let anybody else do it for you.';
  it('leaves a short line whole', () => expect(pages('Wrong order, the line tripped.', 66)).toEqual(['Wrong order, the line tripped.']));
  it('cuts a long one into parts that fit and loses no word', () => { for (const n of [66, 96]) { const p = pages(long, n); expect(p.length).toBeGreaterThan(1); expect(p.join(' ')).toBe(long); for (const t of p) { expect(t.length).toBeLessThanOrEqual(n); expect(t.length).toBeGreaterThan(8); } } });
  it('fits every line of the story', () => {
    const texts: string[] = [], collect = (o: unknown) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (k === 'text' && typeof v === 'string') texts.push(v); else collect(v); };
    collect({ ...story }); expect(texts.length).toBeGreaterThan(80);
    for (const t of texts) for (const n of [66, 96]) { const p = pages(t, n); expect(p.join(' ')).toBe(t); for (const k of p) { expect(k.length).toBeLessThanOrEqual(n); if (p.length > 1) expect(k.length).toBeGreaterThan(9); } }
  });
  it('prefers the end of a sentence', () => expect(pages(long, 96)[0]).toBe('It reads the light. It wants light that comes back with an answer.'));
});

describe('settings', () => {
  it('shows subtitles unless they were switched off', () => { expect(parseSettings({}).subtitles).toBe(true); expect(parseSettings({ subtitles: false }).subtitles).toBe(false); });
  it('gives a new action a free key when an old save lacks it', () => {
    const { lamp: _lamp, ...old } = DEFAULT_KEYS;
    expect(parseSettings({ keys: old }).keys.lamp).toBe('KeyT');
    const k = parseSettings({ keys: { ...old, swap: 'KeyT' } }).keys; expect(k.swap).toBe('KeyT'); expect(k.lamp).toBe('KeyG');
  });
  it('knows two heroes', () => { expect(parseSettings({ hero: 'marek' }).hero).toBe('marek'); expect(parseSettings({ hero: 'bob' }).hero).toBe('mara'); });
  it('accepts ultra and known frame limits only', () => { expect(parseSettings({ quality: 'ultra', limit: 90 })).toMatchObject({ quality: 'ultra', limit: 90 }); expect(parseSettings({ limit: 77 }).limit).toBe(0); });
  it('clamps numbers and ignores wrong types', () => {
    const s = parseSettings({ mouse: 99, master: 'loud', music: NaN, quality: 'insane', mute: 'yes', invertY: true });
    expect(s).toEqual({ ...defaults(), mouse: 4, invertY: true });
  });
  it('rejects two actions on one key', () => expect(parseSettings({ keys: { ...DEFAULT_KEYS, jump: 'KeyW' } }).keys).toEqual(DEFAULT_KEYS));
  it('takes a changed key', () => expect(parseSettings({ keys: { ...DEFAULT_KEYS, jump: 'KeyV' } }).keys.jump).toBe('KeyV'));
});

describe('suit', () => {
  let s: Suit;
  beforeEach(() => { s = new Suit(); s.online = true; });
  it('does nothing before it is online', () => { s.online = false; expect(s.toggle('scanner')).toBe(false); });
  it('pays for a scan and then waits', () => { expect(s.toggle('scanner')).toBe(true); expect(s.energy).toBe(100 - SUIT.scannerCost); expect(s.toggle('scanner')).toBe(false); });
  it('soaks damage with energy', () => { s.toggle('shield'); expect(s.damage(20)).toBe(0); expect(s.integrity).toBe(100); expect(s.energy).toBeCloseTo(100 - 20 * SUIT.shieldHit); });
  it('lets the rest through when energy runs out', () => { s.toggle('shield'); s.energy = 5.5; expect(s.damage(30)).toBeCloseTo(20); expect(s.shield).toBe(false); expect(s.cooldown.shield).toBeGreaterThan(0); });
  it('runs only one field at a time', () => { s.toggle('shield'); s.toggle('cloak'); expect([s.shield, s.cloak]).toEqual([false, true]); });
  it('ends the cloak at zero energy and recharges later', () => {
    s.toggle('cloak');
    for (let i = 0; i < 100; i++) s.update(0.1);
    expect(s.cloak).toBe(false);
    for (let i = 0; i < 120; i++) s.update(0.1);
    expect(s.energy).toBe(100);
  });
  it('heals only after a pause, never from zero', () => {
    s.damage(50); s.update(1); expect(s.integrity).toBe(50);
    for (let i = 0; i < 100; i++) s.update(0.1);
    expect(s.integrity).toBe(100);
    s.damage(500); for (let i = 0; i < 100; i++) s.update(0.1);
    expect(s.integrity).toBe(0);
  });
});

describe('breakers', () => {
  it('solves in order', () => { const p = new RelayPuzzle([1, 0, 2]); expect([p.press(1), p.press(0), p.press(2)]).toEqual(['on', 'on', 'solved']); });
  it('trips on a wrong one', () => { const p = new RelayPuzzle([1, 0, 2]); p.press(1); expect(p.press(2)).toBe('wrong'); expect(p.done).toEqual([]); });
  it('ignores a closed breaker', () => { const p = new RelayPuzzle([1, 0, 2]); p.press(1); expect(p.press(1)).toBe('ignored'); expect(p.done).toEqual([1]); });
  it('names phases', () => { const p = new RelayPuzzle([1, 0, 2]); expect([0, 1, 2].map((i) => p.phase(i))).toEqual([2, 1, 3]); });
});

describe('collision', () => {
  it('pushes a body out of a wall', () => { const c = new Colliders(); c.add(0, 1, 0, 2, 2, 2); const p = { x: 1.1, y: 0, z: 0 }; c.resolve(p, 0.4, 1.8, 0.3); expect(p.x).toBeCloseTo(1.4); });
  it('respects a turned box', () => { const c = new Colliders(); c.add(0, 1, 0, 4, 2, 1, Math.PI / 2); expect(c.raycast({ x: 5, y: 1, z: 1.5 }, { x: -1, y: 0, z: 0 }, 9)!.t).toBeCloseTo(4.5); expect(c.raycast({ x: 5, y: 1, z: 2.5 }, { x: -1, y: 0, z: 0 }, 9)).toBeNull(); });
  it('steps onto low boxes only', () => { const c = new Colliders(); c.add(0, 0.2, 0, 2, 0.4, 2); expect(c.groundAt(0, 0, 0.3, 0.45)).toBeCloseTo(0.4); expect(c.groundAt(0, 0, 0.3, 0.2)).toBe(0); });
  it('hits the nearest of many boxes on a long ray', () => { const c = new Colliders(); for (let i = 1; i < 12; i++) c.add(0, 1, -i * 10, 3, 2, 1); const h = c.raycast({ x: 0.2, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 200)!; expect(h.t).toBeCloseTo(9.5); expect(h.nz).toBe(1); });
  it('sees through fences but does not walk through', () => { const c = new Colliders(); c.add(0, 1, 0, 4, 2, 0.2, 0, true); expect(c.clear({ x: 0, y: 1, z: 2 }, { x: 0, y: 1, z: -2 })).toBe(true); const p = { x: 0, y: 0, z: 0.2 }; expect(c.resolve(p, 0.4, 1.8, 0.3)).toBe(true); });
  it('finds the ground', () => expect(new Colliders().raycast({ x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: 0 }, 9)).toMatchObject({ t: 2, ny: 1 }));
});

describe('paths', () => {
  it('goes around a wall and through a door once it opens', () => {
    const c = new Colliders(); c.add(-3, 1, 0, 10, 2, 1); const door = c.add(5, 1, 0, 6, 2, 1); c.add(13, 1, 0, 10, 2, 1);
    const n = new NavGrid(c, -8, -8, 26, 16, 0.4), a = { x: 0, z: 5 }, b = { x: 0, z: -5 };
    expect(n.path(a, b)).toEqual([]);
    door.active = false; n.rebuild();
    const way = n.path(a, b);
    expect(way.length).toBeGreaterThan(9);
    expect(way.every((s) => n.isOpen(s))).toBe(true);
    expect(way.some((s) => s.x > 2)).toBe(true);
  });
});

describe('last mission', () => {
  it('has a circuit that starts broken and can be repaired', () => {
    const c = new Circuit([1, 1, 3, 2, 1, 3, 1, 2, 1]);
    expect(c.solved).toBe(false);
    let turns = 0;
    while (!c.solved && turns < 40) { c.turn(c.wrong); turns++; }
    expect(c.solved).toBe(true); expect(c.wrong).toBe(-1); expect(turns).toBeLessThan(25);
    expect(c.flow.tiles).toEqual([3, 0, 1, 2, 5, 4, 7, 8]);
  });
  it('knows where the ground ends', () => {
    const s = new Colliders(); s.land = [[-5, -5, 5, 5], [5, -1, 15, 1]];
    expect(s.groundAt(0, 0, 0.3, 1)).toBe(0); expect(s.groundAt(0, 9, 0.3, 1)).toBeLessThan(-100);
    expect(s.onLand(5, 0, 0.45)).toBe(true); expect(s.onLand(10, 0.9, 0.45)).toBe(false);
    expect(s.raycast({ x: 0, y: 5, z: 9 }, { x: 0, y: -1, z: 0 }, 50)).toBeNull();
    s.reset(); expect(s.groundAt(0, 9, 0.3, 1)).toBe(0);
  });
});

describe('frame limit', () => {
  // One slow frame used to leave the clock behind for good: half the frames shown, the game twice as fast.
  const play = (screen: number, limit: number) => {
    const pace = new Pace(0); let now = 0, time = 0, frames = 0;
    for (let i = 0; i < 6000; i++) { now += (i % 100 === 50 ? 2 : 1) * (1000 / screen) + (i % 3 - 1) * 0.3; const dt = pace.next(now, limit); if (dt !== null) { time += dt; frames++; } }
    return { speed: (time * 1000) / now, fps: (frames * 1000) / now };
  };
  it('never changes the speed of the game', () => { for (const screen of [60, 90, 120, 144]) for (const limit of [0, 30, 60, 90, 120]) expect(play(screen, limit).speed).toBeCloseTo(1, 1); });
  it('keeps to the limit, and to the screen if that is slower', () => {
    for (const limit of [60, 90, 120]) expect(play(60, limit).fps).toBeGreaterThan(57);
    for (const limit of [30, 60, 90]) { const { fps } = play(120, limit); expect(fps).toBeGreaterThan(limit * 0.94); expect(fps).toBeLessThan(limit * 1.06); }
  });
});

describe('voice', () => {
  const v = (name: string, lang: string) => ({ name, lang });
  it('is English or silent', () => {
    expect(englishVoice([v('Magyar', 'hu_HU'), v('Romana', 'ro-RO')])).toBeNull();
    expect(englishVoice([v('Magyar', 'hu_HU'), v('English India', 'en_IN'), v('English US', 'en_US')])).toMatchObject({ lang: 'en-US', voice: { name: 'English US' } });
  });
});
