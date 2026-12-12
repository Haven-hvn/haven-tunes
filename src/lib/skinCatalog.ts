import type { MediaItem } from '../types';
// Skins are discovered in the shared library exactly like FeetOnFire discovers
// songpacks: anything uploaded as a .wsz (or a skin-tagged ZIP) shows up in
// the picker. Users never upload here — they pick, we fetch + parse.
export interface SkinCandidate { item: MediaItem; label: string }
export function isSkinItem(i: MediaItem): boolean {
  const t = i.title.toLowerCase(); const tags = i.tags.join(' ').toLowerCase();
  const payloadName = String((i.rawPayload?.media as any)?.name ?? i.rawPayload?.name ?? '').toLowerCase();
  return t.endsWith('.wsz') || payloadName.endsWith('.wsz') || /(winamp|skin)/.test(tags) ||
    (t.endsWith('.zip') && /(winamp|skin)/.test(`${t} ${i.description} ${tags}`));
}
export function skinCandidates(items: MediaItem[]): SkinCandidate[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    if (!isSkinItem(i) || seen.has(i.id)) return false; seen.add(i.id); return true;
  }).map((item) => ({ item, label: item.title.replace(/\.wsz$/i, '').replace(/\.zip$/i, '') }));
}
