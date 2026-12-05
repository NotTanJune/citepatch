import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { loadPlaybook, interpolatePlaybook, runPlaybook } from './playbook-runner.js';

vi.mock('../lib/gemini.js', () => ({
  createGeminiClient: () => ({
    v1: {
      interactions: {
        create: async () => ({
          output_text: JSON.stringify({
            productName: 'EveryRound',
            oneLiner: 'AI mock interview platform',
            whatItDoes: 'Conducts AI mock interviews with instant feedback.',
            targetBuyers: ['Engineering Manager', 'Product Manager'],
            coreCapabilities: ['Mock interviews', 'Instant feedback'],
            currentSiteCoverage: ['Home', 'Pricing'],
            missingTopicClusters: [
              {
                topic: 'Senior PM Interview Preparation',
                whyBuyersSearchIt: 'Product managers seeking specialized prep',
                supportedByProduct: true,
              },
            ],
          }),
        }),
      },
    },
    v1beta: {},
    apiKey: 'mock-key',
  }),
  MissingApiKeyError: class extends Error {},
  InvalidPreviewUrlError: class extends Error {},
  withGeminiRetry: async (fn: any, model = 'gemini-4-hydrogen') => fn(model),
}));

describe('playbook-runner', () => {
  it('loads and parses playbook frontmatter and instructions', () => {
    const playbook = loadPlaybook('understand');
    expect(playbook.frontmatter.name).toBe('understand');
    expect(playbook.frontmatter.runner).toBe('interaction');
    expect(playbook.instructions.length).toBeGreaterThan(0);
  });

  it('interpolates variables correctly', () => {
    const template = 'Hello {{name}}, welcome to {{project}}!';
    const res = interpolatePlaybook(template, { name: 'Alice', project: 'JustBuildLah' });
    expect(res).toBe('Hello Alice, welcome to JustBuildLah!');
  });

  it('runs playbook successfully with mock Gemini client and persists artifact', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'playbook-test-'));

    const result: any = await runPlaybook('understand', { input_json: '{}' }, { runDir: tmpDir, apiKey: 'mock-key' });
    expect(result.productName).toBe('EveryRound');

    const artifactExists = await fs.stat(path.join(tmpDir, 'understand.json')).then(() => true).catch(() => false);
    expect(artifactExists).toBe(true);
  });
});
