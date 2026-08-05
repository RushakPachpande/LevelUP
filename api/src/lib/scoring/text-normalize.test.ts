import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, normalizeTextCompact } from './text-normalize.js';

describe('normalizeText', () => {
  it('lowercases and trims', () => {
    assert.equal(normalizeText('  PHOTOSYNTHESIS  '), 'photosynthesis');
  });

  it('strips punctuation and collapses whitespace', () => {
    assert.equal(normalizeText('Hello,   world!!!'), 'hello world');
  });

  it('applies NFC unicode normalization', () => {
    // é as combining accent vs precomposed
    const combining = 'e\u0301';
    const precomposed = '\u00e9';
    assert.equal(normalizeText(combining), normalizeText(precomposed));
  });

  it('handles nullish values', () => {
    assert.equal(normalizeText(null), '');
    assert.equal(normalizeText(undefined), '');
  });
});

describe('normalizeTextCompact', () => {
  it('collapses "Photo Synthesis" to photosynthesis', () => {
    assert.equal(normalizeTextCompact('Photo Synthesis'), 'photosynthesis');
    assert.equal(normalizeTextCompact('PHOTO SYNTHESIS'), 'photosynthesis');
  });

  it('removes accidental double spaces', () => {
    assert.equal(normalizeTextCompact('photo  synthesis'), 'photosynthesis');
  });

  it('ignores punctuation differences', () => {
    assert.equal(normalizeTextCompact('photo-synthesis!'), 'photosynthesis');
  });
});
