import { describe, it, expect } from 'vitest';
import {
  computeFrozenTestHash,
  TamperedTestSetError,
  discoverEvaluationUrls,
  FrozenTestSet,
} from './freeze-and-grade.js';

describe('freeze-and-grade pipeline', () => {
  it('computes and verifies SHA-256 integrity hash', () => {
    const questions = [
      { id: 'q1', question: 'What is pricing?', expectedAnswer: 'Free tier available' },
    ];
    const lockedAt = '2026-12-05T00:00:00.000Z';
    const sha256 = computeFrozenTestHash(questions, lockedAt);

    const frozenSet: FrozenTestSet = { questions, lockedAt, sha256 };
    const recomputed = computeFrozenTestHash(frozenSet.questions, frozenSet.lockedAt);
    expect(recomputed).toBe(sha256);

    // Tamper test
    const tamperedQuestions = [
      { id: 'q1', question: 'What is pricing?', expectedAnswer: 'Tampered answer' },
    ];
    const tamperedHash = computeFrozenTestHash(tamperedQuestions, lockedAt);
    expect(tamperedHash).not.toBe(sha256);
  });

  it('discoverEvaluationUrls caps at 20 URLs', async () => {
    // Test with a mock/public base URL or verify helper logic
    const urls = await discoverEvaluationUrls('https://example.com');
    expect(urls.length).toBeLessThanOrEqual(20);
    expect(urls[0]).toBe('https://example.com/');
  });
});
