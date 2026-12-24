/** Cuts a spoken line into short parts that are shown one after the other, at the end of a sentence where possible. */
export function pages(text: string, max: number): string[] {
  const words = text.split(' ').filter(Boolean), list: string[] = [];
  let rest = words.join(' ').length, page = '', cut = 0;
  // Equal parts, so that no single word is left over at the end.
  const share = () => Math.min(max, Math.ceil(rest / Math.ceil(rest / max)) + 12);
  let room = share();
  const close = (at: number) => { const done = page.slice(0, at).trimEnd(); list.push(done); page = page.slice(at).trimStart(); rest -= done.length + 1; cut = 0; room = share(); };
  for (const w of words) {
    if (page && page.length + 1 + w.length > room) close(cut > room * 0.4 ? cut : page.length);
    page += (page ? ' ' : '') + w;
    if (/[.!?]$/.test(w)) cut = page.length;
  }
  if (page) list.push(page);
  return list;
}
