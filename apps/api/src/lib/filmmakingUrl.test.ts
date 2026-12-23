import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isAllowlistedEmbedUrl,
  parseAllowlistedVideoUrl,
  parseFilmmakingUrl,
} from './filmmakingUrl.ts';

describe('filmmakingUrl allowlist', () => {
  it('parses YouTube watch URLs without scraping', () => {
    const p = parseAllowlistedVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10');
    assert.ok(p);
    assert.equal(p!.platform, 'YOUTUBE');
    assert.equal(p!.externalVideoId, 'dQw4w9WgXcQ');
    assert.equal(p!.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    assert.equal(p!.videoUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('parses youtu.be short links', () => {
    const p = parseFilmmakingUrl('https://youtu.be/dQw4w9WgXcQ');
    assert.ok(p);
    assert.equal(p!.externalVideoId, 'dQw4w9WgXcQ');
  });

  it('parses Vimeo URLs', () => {
    const p = parseAllowlistedVideoUrl('https://vimeo.com/123456789');
    assert.ok(p);
    assert.equal(p!.platform, 'VIMEO');
    assert.equal(p!.externalVideoId, '123456789');
    assert.equal(p!.embedUrl, 'https://player.vimeo.com/video/123456789');
  });

  it('rejects arbitrary hosts', () => {
    assert.equal(parseAllowlistedVideoUrl('https://evil.example/embed/abc'), null);
  });

  it('validates official embed hosts only (incl. privacy-enhanced YouTube)', () => {
    assert.equal(isAllowlistedEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ'), true);
    assert.equal(isAllowlistedEmbedUrl('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), true);
    assert.equal(isAllowlistedEmbedUrl('https://player.vimeo.com/video/1'), true);
    assert.equal(isAllowlistedEmbedUrl('https://evil.example/x'), false);
  });
});
