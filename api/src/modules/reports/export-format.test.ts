import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatIst,
  formatDuration,
  formatAnswerValue,
  sanitizeSheetName,
  uniqueSheetNames,
  buildExportFileName,
} from './export.js';
import { exportScorePct, roundScore } from './service.js';

describe('formatIst', () => {
  it('returns empty string for null', () => {
    assert.equal(formatIst(null), '');
    assert.equal(formatIst(undefined), '');
  });

  it('formats a known UTC timestamp in IST (+5:30)', () => {
    // 2024-01-15 00:00:00 UTC = 2024-01-15 05:30:00 IST
    const date = new Date('2024-01-15T00:00:00.000Z');
    assert.equal(formatIst(date), '2024-01-15 05:30:00');
  });

  it('returns a sortable YYYY-MM-DD HH:MM:SS string', () => {
    const date = new Date('2024-06-01T12:00:00.000Z');
    const result = formatIst(date);
    assert.match(result, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });
});

describe('formatDuration', () => {
  it('returns empty string for null', () => {
    assert.equal(formatDuration(null), '');
  });

  it('returns empty string for negative ms', () => {
    assert.equal(formatDuration(-1), '');
  });

  it('formats zero as 00:00:00', () => {
    assert.equal(formatDuration(0), '00:00:00');
  });

  it('formats 90 seconds as 00:01:30', () => {
    assert.equal(formatDuration(90_000), '00:01:30');
  });

  it('formats 3661 seconds as 01:01:01', () => {
    assert.equal(formatDuration(3_661_000), '01:01:01');
  });
});

describe('formatAnswerValue', () => {
  it('returns empty string for null/undefined', () => {
    assert.equal(formatAnswerValue(null), '');
    assert.equal(formatAnswerValue(undefined), '');
  });

  it('returns string representation of a string', () => {
    assert.equal(formatAnswerValue('hello'), 'hello');
  });

  it('extracts text property from an object', () => {
    assert.equal(formatAnswerValue({ text: 'answer' }), 'answer');
  });

  it('extracts value property when text is absent', () => {
    assert.equal(formatAnswerValue({ value: 42 }), '42');
  });

  it('joins array elements', () => {
    assert.equal(formatAnswerValue(['a', 'b', 'c']), 'a, b, c');
  });

  it('converts boolean true to "True"', () => {
    assert.equal(formatAnswerValue(true), 'True');
  });

  it('converts boolean false to "False"', () => {
    assert.equal(formatAnswerValue(false), 'False');
  });

  it('stringifies unknown objects', () => {
    const result = formatAnswerValue({ unknown: 1 });
    assert.equal(result, JSON.stringify({ unknown: 1 }));
  });
});

describe('sanitizeSheetName', () => {
  it('removes illegal characters', () => {
    const result = sanitizeSheetName('Test: Sheet/Name');
    assert.ok(!result.includes(':'));
    assert.ok(!result.includes('/'));
  });

  it('truncates to 31 characters', () => {
    const longName = 'A'.repeat(40);
    assert.equal(sanitizeSheetName(longName).length, 31);
  });

  it('falls back to "Subject" for blank input', () => {
    assert.equal(sanitizeSheetName(''), 'Subject');
    assert.equal(sanitizeSheetName(':::'), 'Subject');
  });
});

describe('uniqueSheetNames', () => {
  it('returns unique names unchanged', () => {
    assert.deepEqual(uniqueSheetNames(['Math', 'Science']), ['Math', 'Science']);
  });

  it('deduplicates duplicate names with a suffix', () => {
    const [first, second] = uniqueSheetNames(['Math', 'Math']);
    assert.equal(first, 'Math');
    assert.ok(second?.startsWith('Math'));
    assert.notEqual(first, second);
  });

  it('keeps each name within 31 characters', () => {
    const names = uniqueSheetNames(['A'.repeat(40), 'A'.repeat(40)]);
    for (const n of names) {
      assert.ok(n.length <= 31, `"${n}" exceeds 31 characters`);
    }
  });
});

describe('buildExportFileName', () => {
  it('produces a .xlsx filename', () => {
    const name = buildExportFileName('Assessment 1', 'Grade 10');
    assert.ok(name.endsWith('.xlsx'));
  });

  it('sanitizes spaces into underscores', () => {
    const name = buildExportFileName('My Assessment', 'Grade 10');
    assert.ok(!name.includes(' '));
  });

  it('uses "All" for empty parts', () => {
    const name = buildExportFileName('', '');
    assert.ok(name.startsWith('All'));
  });
});

describe('exportScorePct', () => {
  it('returns null when score is null', () => {
    assert.equal(exportScorePct(null, 10), null);
  });

  it('returns null when maxScore is 0', () => {
    assert.equal(exportScorePct(5, 0), null);
  });

  it('returns 80 for 8 out of 10', () => {
    assert.equal(exportScorePct(8, 10), 80);
  });

  it('rounds to nearest integer', () => {
    assert.equal(exportScorePct(1, 3), 33);
  });
});

describe('roundScore', () => {
  it('returns null for null input', () => {
    assert.equal(roundScore(null), null);
  });

  it('rounds 2.7 to 3', () => {
    assert.equal(roundScore(2.7), 3);
  });

  it('returns integer unchanged', () => {
    assert.equal(roundScore(5), 5);
  });
});
