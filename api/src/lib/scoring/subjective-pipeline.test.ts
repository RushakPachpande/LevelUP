import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { gradeSubjectiveAnswer } from './subjective-pipeline.js';
import type { AiGradeResult } from './types.js';

const base = {
  model: 'test-model',
  questionId: 'q1',
  questionText: 'Why do plants need sunlight?',
  questionType: 'short_text',
  correctAnswer: 'Photosynthesis',
};

describe('gradeSubjectiveAnswer', () => {
  it('short-circuits heuristic for exact match without calling AI', async () => {
    let aiCalls = 0;
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: 'sk-test',
      studentAnswer: 'photosynthesis',
      gradeWithAi: async () => {
        aiCalls += 1;
        return null;
      },
    });
    assert.equal(aiCalls, 0);
    assert.equal(result.isCorrect, true);
    assert.equal(result.needsReview, false);
    assert.ok((result.aiScore ?? 0) >= 0.95);
  });

  it('calls AI for semantic paraphrase when key is set', async () => {
    let aiCalls = 0;
    const ai: AiGradeResult = {
      isCorrect: true,
      score: 0.94,
      confidence: 0.92,
      feedback: 'Correct. Answer is a valid paraphrase.',
    };
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: 'sk-test',
      studentAnswer: 'Plants use sunlight to make food.',
      gradeWithAi: async () => {
        aiCalls += 1;
        return ai;
      },
    });
    assert.equal(aiCalls, 1);
    assert.equal(result.isCorrect, true);
    assert.equal(result.needsReview, false);
    assert.equal(result.aiScore, 0.94);
    assert.equal(result.aiFeedback, ai.feedback);
  });

  it('sends low-confidence AI results to review', async () => {
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: 'sk-test',
      studentAnswer: 'Maybe related to energy somehow',
      gradeWithAi: async () => ({
        isCorrect: true,
        score: 0.7,
        confidence: 0.55,
        feedback: 'Uncertain.',
      }),
    });
    assert.equal(result.needsReview, true);
    assert.equal(result.isCorrect, null);
    assert.equal(result.aiScore, 0.7);
  });

  it('trusts confident AI incorrect grades', async () => {
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: 'sk-test',
      studentAnswer: 'Respiration',
      gradeWithAi: async () => ({
        isCorrect: false,
        score: 0.05,
        confidence: 0.95,
        feedback: 'Incorrect. The answer refers to respiration instead of photosynthesis.',
      }),
    });
    assert.equal(result.isCorrect, false);
    assert.equal(result.needsReview, false);
  });

  it('falls back to review when AI returns null', async () => {
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: 'sk-test',
      studentAnswer: 'Plants use sunlight to make food.',
      gradeWithAi: async () => null,
    });
    assert.equal(result.needsReview, true);
    assert.equal(result.isCorrect, null);
  });

  it('without API key, paraphrase goes to review', async () => {
    let aiCalls = 0;
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: '',
      studentAnswer: 'Plants use sunlight to make food.',
      gradeWithAi: async () => {
        aiCalls += 1;
        return null;
      },
    });
    assert.equal(aiCalls, 0);
    assert.equal(result.needsReview, true);
    assert.equal(result.isCorrect, null);
  });

  it('without API key, clear typo still auto-passes via heuristic', async () => {
    const result = await gradeSubjectiveAnswer({
      ...base,
      apiKey: '',
      studentAnswer: 'photsynthesis',
    });
    assert.equal(result.isCorrect, true);
    assert.equal(result.needsReview, false);
  });
});
