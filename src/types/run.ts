import { z } from 'zod';

export const RunManifestSchema = z.object({
  id: z.string(),
  targetUrl: z.string(),
  origin: z.string(),
  domain: z.string(),
  status: z.enum(['running', 'completed', 'failed']),
  currentStage: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  previewUrl: z.string().optional(),
  stageTimings: z.record(
    z.string(),
    z.object({
      startedAt: z.string(),
      completedAt: z.string().optional(),
      durationMs: z.number().optional(),
    })
  ),
});
export type RunManifest = z.infer<typeof RunManifestSchema>;

export const PageInfoSchema = z.object({
  url: z.string(),
  path: z.string(),
  localFile: z.string(),
  title: z.string(),
  metaDescription: z.string(),
  headings: z.array(z.string()),
  textExcerpt: z.string(),
  jsonLdTypes: z.array(z.string()),
  wordCount: z.number(),
});
export type PageInfo = z.infer<typeof PageInfoSchema>;

export const CrawlArtifactSchema = z.object({
  targetUrl: z.string(),
  domain: z.string(),
  crawledAt: z.string(),
  hasLlmsTxt: z.boolean(),
  hasSitemapXml: z.boolean(),
  pages: z.array(PageInfoSchema),
});
export type CrawlArtifact = z.infer<typeof CrawlArtifactSchema>;

export const MissingTopicClusterSchema = z.object({
  topic: z.string(),
  whyBuyersSearchIt: z.string(),
  supportedByProduct: z.boolean(),
});
export type MissingTopicCluster = z.infer<typeof MissingTopicClusterSchema>;

export const SiteUnderstandingSchema = z.object({
  productName: z.string(),
  oneLiner: z.string(),
  whatItDoes: z.string(),
  targetBuyers: z.array(z.string()),
  coreCapabilities: z.array(z.string()),
  currentSiteCoverage: z.array(z.string()),
  missingTopicClusters: z.array(MissingTopicClusterSchema),
});
export type SiteUnderstanding = z.infer<typeof SiteUnderstandingSchema>;

export const CitationSchema = z.object({
  url: z.string(),
  title: z.string(),
  domain: z.string(),
});
export type Citation = z.infer<typeof CitationSchema>;

export const BuyerQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  intent: z.enum(['category', 'workflow', 'problem', 'comparison']),
  geminiAnswerExcerpt: z.string(),
  citations: z.array(CitationSchema),
  targetCited: z.boolean(),
  targetRank: z.number().nullable(),
});
export type BuyerQuestion = z.infer<typeof BuyerQuestionSchema>;

export const ScoreboardRowSchema = BuyerQuestionSchema;
export type ScoreboardRow = z.infer<typeof ScoreboardRowSchema>;

export const FrozenTestItemSchema = z.object({
  id: z.string(),
  question: z.string(),
  expectedAnswer: z.string(),
  sourceEvidence: z.string(),
});
export type FrozenTestItem = z.infer<typeof FrozenTestItemSchema>;

export const FrozenTestSetSchema = z.object({
  lockedAt: z.string(),
  sha256: z.string(),
  questions: z.array(FrozenTestItemSchema),
});
export type FrozenTestSet = z.infer<typeof FrozenTestSetSchema>;

export const EvaluationItemSchema = z.object({
  id: z.string(),
  question: z.string(),
  expectedAnswer: z.string(),
  geminiAnswer: z.string(),
  citedUrls: z.array(z.string()),
  correct: z.boolean(),
  reason: z.string(),
  decisionConfidence: z.number().optional(),
});
export type EvaluationItem = z.infer<typeof EvaluationItemSchema>;

export const EvaluationReportSchema = z.object({
  evaluatedBaseUrl: z.string(),
  discoveredUrls: z.array(z.string()),
  score: z.number(),
  total: z.number(),
  items: z.array(EvaluationItemSchema),
});
export type EvaluationReport = z.infer<typeof EvaluationReportSchema>;

export const PatchFileChangedSchema = z.object({
  path: z.string(),
  action: z.enum(['added', 'modified']),
  summary: z.string(),
  playbook: z.string(),
});
export type PatchFileChanged = z.infer<typeof PatchFileChangedSchema>;

export const PatchSummarySchema = z.object({
  filesChanged: z.array(PatchFileChangedSchema),
  diffPath: z.string(),
  agentEnvironmentId: z.string().optional(),
  totalAgentTokens: z.number().optional(),
});
export type PatchSummary = z.infer<typeof PatchSummarySchema>;
