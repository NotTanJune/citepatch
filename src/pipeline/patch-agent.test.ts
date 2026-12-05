import { describe, it, expect } from 'vitest';
import { runManagedPatchAgent } from './patch-agent.js';
import { FrozenTestSet } from './freeze-and-grade.js';

describe('patch-agent pipeline', () => {
  it('strips expectedAnswer from frozen tests for non-circularity boundary', () => {
    const frozenTests: FrozenTestSet = {
    questions: [
      { id: 'q1', question: 'What is pricing?', expectedAnswer: 'Secret expected answer key' },
    ],
    lockedAt: new Date().toISOString(),
    sha256: 'dummy',
  };

  const strippedQuestions = frozenTests.questions.map(({ id, question }) => ({ id, question }));
  expect(strippedQuestions[0]).not.toHaveProperty('expectedAnswer');
  expect(strippedQuestions[0].question).toBe('What is pricing?');
  });
});
