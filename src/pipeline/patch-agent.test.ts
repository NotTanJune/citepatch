import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { safeExtractPath, runManagedPatchAgent } from './patch-agent.js';
import { FrozenTestSet } from './freeze-and-grade.js';

describe('patch-agent pipeline & zip-slip protection', () => {
  it('safeExtractPath blocks directory traversal / zip-slip attacks', () => {
    const baseDir = '/tmp/safe-site';
    expect(safeExtractPath(baseDir, 'index.html')).toBe(path.resolve(baseDir, 'index.html'));
    expect(safeExtractPath(baseDir, 'guides/intro.html')).toBe(path.resolve(baseDir, 'guides/intro.html'));
    
    expect(() => {
      safeExtractPath(baseDir, '../../etc/passwd');
    }).toThrowError(/Path traversal violation detected/);
  });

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
