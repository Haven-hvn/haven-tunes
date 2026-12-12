import { parseWsz, type WinampSkin } from './winampSkin';
// skins.webamp.org ("Winamp Skin Museum") indexes ~100k skins in Algolia
// (index `Skins`, md5 = objectID) and serves files from R2:
//   https://r2.webampskins.org/skins/<md5>.wsz      (CORS: *)
//   https://r2.webampskins.org/screenshots/<md5>.png
// The app id + search-only key below are the ones their own frontend ships.
const ALGOLIA_APP = 'HQ9I5Z6IM5';
const ALGOLIA_KEY = '6466695ec3f624a5fccf46ec49680e51';
export const R2_BASE = 'https://r2.webampskins.org';
export interface WebampSkinHit { md5: string; fileName: string; nsfw: boolean; likes?: number }
export async function searchWebampSkins(query: string, hitsPerPage = 24): Promise<WebampSkinHit[]> {
  const res = await fetch(`https://${ALGOLIA_APP}-dsn.algolia.net/1/indexes/Skins/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Algolia-Application-Id': ALGOLIA_APP, 'X-Algolia-API-Key': ALGOLIA_KEY },
    body: JSON.stringify({ query, hitsPerPage, attributesToRetrieve: ['md5', 'fileName', 'nsfw', 'twitterLikes'] }),
  });
  if (!res.ok) throw new Error(`Skin Museum search failed (${res.status})`);
  const data = await res.json() as { hits?: Array<Record<string, unknown>> };
  return (data.hits ?? []).filter((h) => typeof h.md5 === 'string').map((h) => ({
    md5: String(h.md5), fileName: String(h.fileName ?? `${h.md5}.wsz`), nsfw: h.nsfw === true,
    likes: typeof h.twitterLikes === 'number' ? h.twitterLikes : undefined,
  }));
}
export const webampScreenshot = (md5: string) => `${R2_BASE}/screenshots/${md5}.png`;
export const webampSkinUrl = (md5: string) => `${R2_BASE}/skins/${md5}.wsz`;
export async function fetchWebampSkin(hit: WebampSkinHit): Promise<WinampSkin> {
  const res = await fetch(webampSkinUrl(hit.md5));
  if (!res.ok) throw new Error(`Could not download "${hit.fileName}" (${res.status})`);
  const name = hit.fileName.replace(/\.(wsz|zip)$/i, '');
  return parseWsz(await res.arrayBuffer(), `webamp:${hit.md5}`, name);
}
