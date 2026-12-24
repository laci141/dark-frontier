import { clamp } from './math';
import { isRecord, readJson, writeJson } from './storage';

export const ACTIONS = ['forward', 'back', 'left', 'right', 'sprint', 'jump', 'interact', 'scanner', 'shield', 'cloak', 'recharge', 'swap', 'lamp'] as const;
export type Action = (typeof ACTIONS)[number];
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', sprint: 'Sprint', jump: 'Jump',
  interact: 'Interact', scanner: 'Scanner', shield: 'Energy shield', cloak: 'Optical camouflage', recharge: 'Recharge weapon', swap: 'Next weapon', lamp: 'Suit lamp',
};

export const DEFAULT_KEYS: Record<Action, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', jump: 'Space',
  interact: 'KeyE', scanner: 'KeyQ', shield: 'KeyC', cloak: 'KeyF', recharge: 'KeyR', swap: 'KeyX', lamp: 'KeyT',
};

export interface Settings {
  /** Who the player is. */
  hero: 'mara' | 'marek';
  quality: Quality | 'auto';
  /** Frames per second at most; 0 = as many as the screen shows. */
  limit: number;
  mouse: number; touch: number; invertY: boolean;
  master: number; music: number; effects: number; mute: boolean;
  /** selfFire: phones shoot by themselves over a machine. Its old name, autoFire, was on by default and saved as such. */
  headBob: boolean; shake: boolean; aimAssist: boolean; selfFire: boolean; spokenLogs: boolean; subtitles: boolean; showFps: boolean;
  keys: Record<Action, string>;
}

const KEY = 'dark-frontier.settings';

export const defaults = (): Settings => ({
  hero: 'mara', quality: 'auto', limit: 0, mouse: 1, touch: 1, invertY: false, master: 0.8, music: 0.6, effects: 0.9, mute: false,
  headBob: true, shake: true, aimAssist: true, selfFire: false, spokenLogs: true, subtitles: true, showFps: false, keys: { ...DEFAULT_KEYS },
});

/** Takes over only what is valid, so an old or damaged save can never break the game. */
export function parseSettings(raw: unknown): Settings {
  const s = defaults();
  if (!isRecord(raw)) return s;
  if (['low', 'medium', 'high', 'ultra', 'auto'].includes(raw.quality as string)) s.quality = raw.quality as Settings['quality'];
  if ([0, 30, 60, 90, 120].includes(raw.limit as number)) s.limit = raw.limit as number;
  if (raw.hero === 'marek') s.hero = 'marek';
  const range = (k: 'mouse' | 'touch' | 'master' | 'music' | 'effects', a: number, b: number) => {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v)) s[k] = clamp(v, a, b);
  };
  range('mouse', 0.1, 4); range('touch', 0.1, 4); range('master', 0, 1); range('music', 0, 1); range('effects', 0, 1);
  for (const k of ['invertY', 'mute', 'headBob', 'shake', 'aimAssist', 'selfFire', 'spokenLogs', 'subtitles', 'showFps'] as const) {
    const v = raw[k];
    if (typeof v === 'boolean') s[k] = v;
  }
  if (isRecord(raw.keys)) {
    const used = new Set<string>();
    const keys = { ...DEFAULT_KEYS };
    for (const a of ACTIONS) {
      const v = raw.keys[a];
      if (typeof v === 'string' && /^[A-Za-z0-9]{2,20}$/.test(v)) keys[a] = v;
      // Saves from before this action existed: take a key that is still free.
      else if (v === undefined) keys[a] = [DEFAULT_KEYS[a], 'KeyG', 'KeyL', 'KeyB', 'KeyN'].find((k) => !Object.values(raw.keys as object).includes(k)) ?? DEFAULT_KEYS[a];
      used.add(keys[a]);
    }
    if (used.size === ACTIONS.length) s.keys = keys; // two actions on one key: fall back to the defaults
  }
  return s;
}

export const loadSettings = () => parseSettings(readJson(KEY));
export const saveSettings = (s: Settings) => writeJson(KEY, s);
