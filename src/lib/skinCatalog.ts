import type { MediaItem } from '../types';
// .wsz skins already shared to Haven (via Arkiv entities -> IPFS/Filecoin
// media) are offered in the Winamp picker alongside the bundled placeholder.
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
  }).map((item) => ({ item, label: item.title.replace(/\.(wsz|zip)$/i, '') }));
}
