import { isRecord, readJson, writeJson } from './storage';

export const SAVE_VERSION = 1;
export const MISSION_COUNT = 5;

export interface Progress {
  version: number;
  /** Where Continue picks up; null when there is nothing to continue. */
  current: { mission: number; checkpoint: number; /** Parts already done inside the checkpoint. */ extra?: number[] } | null;
  /** Highest mission the player may start. */
  unlocked: number;
  completed: number[];
  /** Audio logs found, by id. */
  logs: string[];
  bestTime: number | null;
  /** Best times of the later missions, by number. */
  best: Record<string, number>;
}

const KEY = 'dark-frontier.progress';
export const emptyProgress = (): Progress => ({ version: SAVE_VERSION, current: null, unlocked: 1, completed: [], logs: [], bestTime: null, best: {} });

const whole = (v: unknown, a: number, b: number): v is number => Number.isInteger(v) && (v as number) >= a && (v as number) <= b;

export function parseProgress(raw: unknown): Progress {
  const p = emptyProgress();
  if (!isRecord(raw) || raw.version !== SAVE_VERSION) return p;
  if (isRecord(raw.current) && whole(raw.current.mission, 1, MISSION_COUNT) && whole(raw.current.checkpoint, 0, 20)) {
    p.current = { mission: raw.current.mission, checkpoint: raw.current.checkpoint };
    if (Array.isArray(raw.current.extra)) p.current.extra = raw.current.extra.filter((n): n is number => whole(n, 0, 20)).slice(0, 20);
  }
  if (whole(raw.unlocked, 1, MISSION_COUNT)) p.unlocked = raw.unlocked;
  if (Array.isArray(raw.completed)) p.completed = [...new Set(raw.completed.filter((m): m is number => whole(m, 1, MISSION_COUNT)))];
  if (Array.isArray(raw.logs)) p.logs = [...new Set(raw.logs.filter((l): l is string => typeof l === 'string' && l.length < 40))].slice(0, 60);
  if (typeof raw.bestTime === 'number' && raw.bestTime > 0 && Number.isFinite(raw.bestTime)) p.bestTime = raw.bestTime;
  if (isRecord(raw.best)) for (const [k, v] of Object.entries(raw.best)) if (/^[2-5]$/.test(k) && typeof v === 'number' && v > 0 && Number.isFinite(v)) p.best[k] = v;
  return p;
}

export const loadProgress = () => parseProgress(readJson(KEY));
export const saveProgress = (p: Progress) => writeJson(KEY, p);
