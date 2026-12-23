import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyDepartmentCodes } from './filmmakingRunner.js';

describe('filmmaking classification fixtures', () => {
  it('maps screenwriting titles to SCRIPT_WRITING', () => {
    const { codes } = classifyDepartmentCodes(
      'Screenwriting masterclass: character development and scene structure',
      null,
    );
    assert.ok(codes.includes('SCRIPT_WRITING'), codes.join(','));
  });

  it('maps directing titles to DIRECTION', () => {
    const { codes } = classifyDepartmentCodes(
      'Film directing tutorial: blocking actors and mise-en-scene',
      null,
    );
    assert.ok(codes.includes('DIRECTION'), codes.join(','));
  });

  it('maps cinematography titles to CINEMATOGRAPHY', () => {
    const { codes } = classifyDepartmentCodes(
      'Cinematography basics: exposure, lenses, and cinematic lighting',
      null,
    );
    assert.ok(codes.includes('CINEMATOGRAPHY'), codes.join(','));
  });

  it('maps film scoring titles to MUSIC_COMPOSITION', () => {
    const { codes } = classifyDepartmentCodes(
      'Film scoring masterclass: leitmotif and orchestration for film',
      null,
    );
    assert.ok(codes.includes('MUSIC_COMPOSITION'), codes.join(','));
  });
});
