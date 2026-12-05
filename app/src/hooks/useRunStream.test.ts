import { describe, it, expect } from 'vitest';
import { runReducer, initialRunState, STAGES } from './useRunStream';

describe('runReducer', () => {
  it('should handle START_RUN', () => {
    const nextState = runReducer(initialRunState, {
      type: 'START_RUN',
      runId: 'test-123',
      url: 'https://example.com',
    });
    expect(nextState.status).toBe('running');
    expect(nextState.runId).toBe('test-123');
    expect(nextState.url).toBe('https://example.com');
    expect(nextState.stages.understand).toBe('active');
  });

  it('should handle UNDERSTAND_READY', () => {
    const state = runReducer(initialRunState, {
      type: 'START_RUN',
      runId: 'test-123',
      url: 'https://example.com',
    });
    const nextState = runReducer(state, {
      type: 'UNDERSTAND_READY',
      data: { siteName: 'Example' },
    });
    expect(nextState.stages.understand).toBe('completed');
    expect(nextState.stages.scoreboard).toBe('active');
    expect(nextState.understandData?.siteName).toBe('Example');
  });

  it('should handle SCOREBOARD_ROW', () => {
    const nextState = runReducer(initialRunState, {
      type: 'SCOREBOARD_ROW',
      row: { query: 'What is X?', category: 'pricing', matched: true, citationCount: 2 },
    });
    expect(nextState.scoreboardRows).toHaveLength(1);
    expect(nextState.scoreboardRows[0].query).toBe('What is X?');
  });

  it('should handle SET_URL without starting a run', () => {
    const nextState = runReducer(initialRunState, {
      type: 'SET_URL',
      url: 'https://everyround.live',
    });
    expect(nextState.url).toBe('https://everyround.live');
    expect(nextState.status).toBe('idle');
    expect(nextState.baselineMetrics.score).toBe(0);
    expect(nextState.baselineMetrics.total).toBe(0);
  });

  it('should update frozen test reasons and pass state on BASELINE_ROW and AFTER_ROW', () => {
    let state = runReducer(initialRunState, {
      type: 'TESTS_FROZEN',
      tests: [{ question: 'Q1?', expectedAnswer: 'A1', passed: false }],
    });
    state = runReducer(state, {
      type: 'BASELINE_ROW',
      metrics: { score: 0, total: 1 },
      item: { question: 'Q1?', passed: false, reason: 'Missing FAQ' },
    });
    expect(state.testsFrozen[0].baselineReason).toBe('Missing FAQ');
    state = runReducer(state, {
      type: 'AFTER_ROW',
      metrics: { score: 1, total: 1 },
      item: { question: 'Q1?', passed: true, reason: 'Found FAQPage JSON-LD' },
    });
    expect(state.testsFrozen[0].afterReason).toBe('Found FAQPage JSON-LD');
    expect(state.testsFrozen[0].passed).toBe(true);
    expect(state.afterMetrics.score).toBe(1);
  });

  it('should use stage acronyms and record activityLog entries', () => {
    expect(STAGES.map((s) => s.code)).toEqual(['UN', 'SB', 'F10', 'BL', 'PD', 'AP']);
    let state = runReducer(initialRunState, {
      type: 'START_RUN',
      runId: 'run-1',
      url: 'https://everyround.live',
    });
    expect(state.activityLog).toHaveLength(1);
    state = runReducer(state, {
      type: 'STAGE_UPDATE',
      stage: 'understand',
      status: 'active',
      message: 'Crawling target site...',
    });
    expect(state.activityLog).toHaveLength(2);
    expect(state.activityLog[1].message).toBe('Crawling target site...');
    state = runReducer(state, {
      type: 'RUN_ERROR',
      error: 'Gemini timeout',
    });
    expect(state.status).toBe('error');
    expect(state.activityLog[2].kind).toBe('error');
    expect(state.activityLog[2].message).toContain('Gemini timeout');
  });
});
