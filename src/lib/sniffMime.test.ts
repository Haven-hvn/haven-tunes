import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sniffMimeType } from './sniffMime.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const bytes = (...n: number[]) => new Uint8Array(n);

describe('sniffMimeType', () => {
  it('identifies audio formats', () => {
    assert.equal(sniffMimeType(enc('ID3....')), 'audio/mpeg');
    // MPEG1 Layer III frame sync: 0xFF 0xFB (version bits 3, layer bits 1)
    assert.equal(sniffMimeType(bytes(0xff, 0xfb, 0x90)), 'audio/mpeg');
    assert.equal(sniffMimeType(enc('RIFFxxxxWAVEfmt ')), 'audio/wav');
    assert.equal(sniffMimeType(enc('OggS....')), 'audio/ogg');
    assert.equal(sniffMimeType(enc('fLaC....')), 'audio/flac');
    assert.equal(sniffMimeType(enc('\x00\x00\x00\x18ftypM4A ')), 'audio/mp4');
  });

  it('identifies video formats', () => {
    assert.equal(sniffMimeType(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x93)), 'video/webm');
    assert.equal(sniffMimeType(enc('\x00\x00\x00\x18ftypisom')), 'video/mp4');
    assert.equal(sniffMimeType(enc('\x00\x00\x00\x14ftypqt  ')), 'video/quicktime');
  });

  it('identifies images and documents', () => {
    assert.equal(sniffMimeType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), 'image/png');
    assert.equal(sniffMimeType(bytes(0xff, 0xd8, 0xff, 0xe0)), 'image/jpeg');
    assert.equal(sniffMimeType(enc('GIF89a')), 'image/gif');
    assert.equal(sniffMimeType(enc('%PDF-1.7')), 'application/pdf');
    assert.equal(sniffMimeType(bytes(0x50, 0x4b, 0x03, 0x04)), 'application/zip');
  });

  it('rejects random sync-looking bytes and truncated inputs', () => {
    assert.equal(sniffMimeType(bytes(0xff, 0x00)), undefined);
    assert.equal(sniffMimeType(bytes(0xff, 0xe8)), undefined); // reserved version
    assert.equal(sniffMimeType(bytes(0xff, 0xf8)), undefined); // layer bits 00
    assert.equal(sniffMimeType(bytes()), undefined);
    assert.equal(sniffMimeType(bytes(0x49)), undefined);
    assert.equal(sniffMimeType(enc('RIFFxxxxAVI ')), undefined);
  });
});
