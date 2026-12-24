export interface VoiceInfo { name: string; lang: string }
/** The best English voice, American or British first; Android writes en_US instead of en-US. Null if there is none. */
export function englishVoice<V extends VoiceInfo>(voices: readonly V[]): { voice: V; lang: string } | null {
  const tag = (v: V) => v.lang.replace('_', '-');
  const rank = (v: V) => (/^en-US/i.test(tag(v)) ? 2 : /^en-GB/i.test(tag(v)) ? 1 : 0) + (/natural|google|samantha|daniel/i.test(v.name) ? 3 : 0);
  const list = voices.filter((v) => /^en(-|$)/i.test(tag(v))).sort((a, b) => rank(b) - rank(a));
  return list[0] ? { voice: list[0], lang: tag(list[0]) } : null;
}
