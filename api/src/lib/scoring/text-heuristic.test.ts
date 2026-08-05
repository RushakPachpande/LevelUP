import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scoreTextHeuristic } from './text-heuristic.js';
import { HEURISTIC_SHORT_CIRCUIT_SCORE } from './types.js';

const EXPECTED = 'Photosynthesis';

describe('scoreTextHeuristic — obvious positives', () => {
  const positives = [
    'Photosynthesis',
    'photosynthesis',
    'PHOTOSYNTHESIS',
    'Photo Synthesis',
    'photsynthesis',
    'photosyntheses',
    'photosynthsis',
    'photosyntesis',
    'photosynthesiss',
    'Plants need sunlight for photosynthesis.',
    'They require sunlight for photosynthesis.',
    'Sunlight is needed so plants can perform photosynthesis.',
  ];

  for (const answer of positives) {
    it(`matches obvious: ${JSON.stringify(answer)}`, () => {
      const result = scoreTextHeuristic(EXPECTED, answer);
      assert.ok(result, `expected heuristic match for ${answer}`);
      assert.ok(
        result.score >= HEURISTIC_SHORT_CIRCUIT_SCORE,
        `score ${result.score} should short-circuit for ${answer}`,
      );
    });
  }
});

describe('scoreTextHeuristic — defer paraphrases without keyword to AI', () => {
  const paraphrases = [
    'Plants use sunlight to make food.',
    'Plants prepare their food using sunlight.',
  ];

  for (const answer of paraphrases) {
    it(`returns null for paraphrase: ${JSON.stringify(answer)}`, () => {
      assert.equal(scoreTextHeuristic(EXPECTED, answer), null);
    });
  }
});

describe('scoreTextHeuristic — negatives', () => {
  const negatives = [
    'Respiration',
    'To absorb oxygen',
    'Because they need water',
    'Reproduction',
    'I like pizza',
  ];

  for (const answer of negatives) {
    it(`returns null for incorrect: ${JSON.stringify(answer)}`, () => {
      assert.equal(scoreTextHeuristic(EXPECTED, answer), null);
    });
  }
});

describe('scoreTextHeuristic — empty', () => {
  it('returns null for empty student answer', () => {
    assert.equal(scoreTextHeuristic(EXPECTED, ''), null);
    assert.equal(scoreTextHeuristic(EXPECTED, '   '), null);
  });
});
