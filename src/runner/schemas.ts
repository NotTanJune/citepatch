import { z } from 'zod';
import {
  SiteUnderstandingSchema,
  BuyerQuestionSchema,
  FrozenTestSetSchema,
  EvaluationReportSchema,
} from '../types/run.js';

export const SCHEMAS = {
  understand: {
    zod: SiteUnderstandingSchema,
    jsonSchema: {
      type: 'object',
      properties: {
        productName: { type: 'string', description: 'Name of the product' },
        oneLiner: { type: 'string', description: 'One sentence description of the product' },
        whatItDoes: { type: 'string', description: 'Detailed explanation of what the product does' },
        targetBuyers: { type: 'array', items: { type: 'string' }, description: 'Target buyer personas or titles' },
        coreCapabilities: { type: 'array', items: { type: 'string' }, description: 'Core product capabilities proven by the website' },
        currentSiteCoverage: { type: 'array', items: { type: 'string' }, description: 'What current site pages cover' },
        missingTopicClusters: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              topic: { type: 'string', description: 'Missing topic cluster name' },
              whyBuyersSearchIt: { type: 'string', description: 'Search intent and buyer motivation' },
              supportedByProduct: { type: 'boolean', description: 'Whether product capability supports this topic' },
            },
            required: ['topic', 'whyBuyersSearchIt', 'supportedByProduct'],
          },
          description: 'High-intent topic clusters missing from site coverage',
        },
      },
      required: [
        'productName',
        'oneLiner',
        'whatItDoes',
        'targetBuyers',
        'coreCapabilities',
        'currentSiteCoverage',
        'missingTopicClusters',
      ],
    },
  },
  'buyer-questions': {
    zod: z.array(BuyerQuestionSchema),
    jsonSchema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          question: { type: 'string' },
          intent: { type: 'string', enum: ['category', 'workflow', 'problem', 'comparison'] },
          geminiAnswerExcerpt: { type: 'string' },
          citations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                url: { type: 'string' },
                title: { type: 'string' },
                domain: { type: 'string' },
              },
              required: ['url', 'title', 'domain'],
            },
          },
          targetCited: { type: 'boolean' },
          targetRank: { type: ['number', 'null'] },
        },
        required: ['id', 'question', 'intent', 'geminiAnswerExcerpt', 'citations', 'targetCited', 'targetRank'],
      },
    },
  },
  'freeze-tests': {
    zod: FrozenTestSetSchema,
    jsonSchema: {
      type: 'object',
      properties: {
        lockedAt: { type: 'string' },
        sha256: { type: 'string' },
        questions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              question: { type: 'string' },
              expectedAnswer: { type: 'string' },
              sourceEvidence: { type: 'string' },
            },
            required: ['id', 'question', 'expectedAnswer', 'sourceEvidence'],
          },
        },
      },
      required: ['lockedAt', 'sha256', 'questions'],
    },
  },
  grade: {
    zod: EvaluationReportSchema,
    jsonSchema: {
      type: 'object',
      properties: {
        evaluatedBaseUrl: { type: 'string' },
        discoveredUrls: { type: 'array', items: { type: 'string' } },
        score: { type: 'number' },
        total: { type: 'number' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              question: { type: 'string' },
              expectedAnswer: { type: 'string' },
              geminiAnswer: { type: 'string' },
              citedUrls: { type: 'array', items: { type: 'string' } },
              correct: { type: 'boolean' },
              reason: { type: 'string' },
              decisionConfidence: { type: 'number' },
            },
            required: ['id', 'question', 'expectedAnswer', 'geminiAnswer', 'citedUrls', 'correct', 'reason'],
          },
        },
      },
      required: ['evaluatedBaseUrl', 'discoveredUrls', 'score', 'total', 'items'],
    },
  },
};

export function getPlaybookSchema(name: string) {
  return (SCHEMAS as Record<string, any>)[name];
}
