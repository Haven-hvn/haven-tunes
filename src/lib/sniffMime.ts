/**
 * Magic-byte content sniffing as a presentation-mime fallback.
 *
 * Records published without a usable mime (absent/0/unknown) would
 * otherwise present as generic files even after a successful fetch and
 * decrypt. Metadata always wins: callers must only consult this when the
 * record carries no known mime, and only on plaintext bytes (decrypted
 * or clear content — never on sealed ciphertext).
 */
export function sniffMimeType(b: Uint8Array): string | undefined {
  const has = (off: number, ...sig: number[]) =>
    b.length >= off + sig.length && sig.every((v, i) => b[off + i] === v);

  // MP3: ID3v2 header, or raw MPEG frame sync with sane version/layer bits.
  if (has(0, 0x49, 0x44, 0x33)) return 'audio/mpeg';
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) {
    const version = (b[1] >> 3) & 0x3; // 0=MPEG2.5, 1=reserved, 2=MPEG2, 3=MPEG1
    const layer = (b[1] >> 1) & 0x3;
    if (version !== 1 && layer !== 0) return 'audio/mpeg';
  }
  // WAV
  if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x41, 0x56, 0x45)) return 'audio/wav';
  // Ogg container (audio is the common case; video containers share the page)
  if (has(0, 0x4f, 0x67, 0x67, 0x53)) return 'audio/ogg';
  // FLAC
  if (has(0, 0x66, 0x4c, 0x61, 0x43)) return 'audio/flac';
  // MP4/M4A/MOV: ftyp box at offset 4, major brand at offset 8
  if (has(4, 0x66, 0x74, 0x79, 0x70) && b.length >= 12) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (brand === 'qt  ') return 'video/quicktime';
    if (brand.startsWith('M4') || brand === 'mp4a') return 'audio/mp4';
    return 'video/mp4';
  }
  // WebM (EBML)
  if (has(0, 0x1a, 0x45, 0xdf, 0xa3)) return 'video/webm';
  // Images
  if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (has(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (has(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  // PDF / ZIP
  if (has(0, 0x25, 0x50, 0x44, 0x46)) return 'application/pdf';
  if (has(0, 0x50, 0x4b, 0x03, 0x04)) return 'application/zip';
  return undefined;
}
