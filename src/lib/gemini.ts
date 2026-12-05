import { GoogleGenAI } from '@google/genai';

export class MissingApiKeyError extends Error {
  constructor(message = 'Missing Gemini API key. Set GEMINI_API_KEY environment variable.') {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}

export class InvalidPreviewUrlError extends Error {
  constructor(url: string, reason: string) {
    super(`Invalid preview URL "${url}": ${reason}. url_context does not support localhost or tunneling services.`);
    this.name = 'InvalidPreviewUrlError';
  }
}

export interface GeminiClientOptions {
  apiKey?: string;
}

export function createGeminiClient(options?: GeminiClientOptions) {
  const apiKey = options?.apiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new MissingApiKeyError();
  }

  const v1 = new GoogleGenAI({ apiKey });
  const v1beta = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  return { v1, v1beta, apiKey };
}

export interface CitationInfo {
  url: string;
  title: string;
  domain: string;
  startIndex?: number;
  endIndex?: number;
}

export interface UrlRetrievalStatus {
  url: string;
  status: string;
}

export function extractCitations(interaction: any): {
  citations: CitationInfo[];
  urlRetrievals: UrlRetrievalStatus[];
} {
  const citationsMap = new Map<string, CitationInfo>();
  const urlRetrievals: UrlRetrievalStatus[] = [];

  const steps = interaction?.steps || interaction?.candidates?.[0]?.steps || [];

  for (const step of steps) {
    if (step.url_context_result || step.type === 'url_context_result') {
      const res = step.url_context_result || step;
      if (res.url && res.status) {
        urlRetrievals.push({ url: res.url, status: res.status });
      }
    }

    // A model_output step has step.content as an array of blocks, OR parts
    const contentBlocks = Array.isArray(step.content)
      ? step.content
      : step.content?.parts || step.parts || (typeof step.content === 'string' ? [{ text: step.content }] : []);

    for (const block of contentBlocks) {
      const annotations = block.annotations || block.annotationList?.annotations || [];
      for (const ann of annotations) {
        const cite = ann.urlCitation || ann;
        const url = cite.url || ann.url;
        if (url && !citationsMap.has(url)) {
          let domain = '';
          try {
            const parsed = new URL(url);
            domain = parsed.hostname.replace(/^www\./, '');
          } catch {
            domain = url;
          }
          const startIndex = cite.start_index ?? cite.startIndex;
          const endIndex = cite.end_index ?? cite.endIndex;
          citationsMap.set(url, {
            url,
            title: cite.title || domain,
            domain,
            startIndex,
            endIndex,
          });
        }
      }
    }
  }

  return {
    citations: Array.from(citationsMap.values()),
    urlRetrievals,
  };
}

export async function runSearchGroundedQuery(
  client: ReturnType<typeof createGeminiClient>,
  question: string,
  opts?: { model?: string }
) {
  const model = opts?.model ?? 'gemini-4-hydrogen';
  try {
    const response = await client.v1.interactions.create({
      model,
      input: question,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const outputText = extractOutputText(response);
    const { citations, urlRetrievals } = extractCitations(response);

    return {
      outputText,
      citations,
      urlRetrievals,
      usedFallbackModel: false,
      modelUsed: model,
      raw: response,
    };
  } catch (err: any) {
    const isQuotaOrForbidden =
      err?.status === 403 ||
      err?.statusCode === 403 ||
      err?.status === 429 ||
      err?.statusCode === 429 ||
      err?.message?.includes('403') ||
      err?.message?.includes('429') ||
      err?.message?.includes('PERMISSION_DENIED') ||
      err?.message?.includes('Google Search');

    if (model === 'gemini-4-hydrogen' && isQuotaOrForbidden) {
      const fallbackModel = 'gemini-3.5-flash-lite';
      const response = await client.v1.interactions.create({
        model: fallbackModel,
        input: question,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const outputText = extractOutputText(response);
      const { citations, urlRetrievals } = extractCitations(response);

      return {
        outputText,
        citations,
        urlRetrievals,
        usedFallbackModel: true,
        modelUsed: fallbackModel,
        raw: response,
      };
    }
    throw err;
  }
}

export async function runUrlContextQuery(
  client: ReturnType<typeof createGeminiClient>,
  prompt: string,
  urls: string[]
) {
  if (urls.length > 20) {
    throw new Error(`Too many URLs (${urls.length}). Maximum allowed for url_context is 20.`);
  }

  for (const url of urls) {
    if (
      url.includes('localhost') ||
      url.includes('127.0.0.1') ||
      url.includes('.ngrok') ||
      url.includes('.pinggy')
    ) {
      throw new InvalidPreviewUrlError(url, 'Blocked tunneling or local address');
    }
  }

  const urlListString = urls.map((u) => `- ${u}`).join('\n');
  const input = `${prompt}\n\nTarget URLs to fetch:\n${urlListString}`;

  const response = await withGeminiRetry(
    (model) =>
      client.v1.interactions.create({
        model,
        input,
        tools: [{ type: 'url_context' }],
        store: false,
      }),
    'gemini-3.5-flash-lite'
  );

  const outputText = extractOutputText(response);
  const { citations, urlRetrievals } = extractCitations(response);

  return {
    outputText,
    citations,
    urlRetrievals,
    raw: response,
  };
}

export async function runStructuredQuery<T = unknown>(
  client: ReturnType<typeof createGeminiClient>,
  opts: {
    input: string;
    schema: Record<string, unknown>;
    model?: string;
    thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  }
): Promise<{ data: T; rawText: string; raw: unknown }> {
  const model = opts.model ?? 'gemini-4-hydrogen';
  const createParams: Record<string, unknown> = {
    model,
    input: opts.input,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: opts.schema,
    },
    store: false,
  };

  if (opts.thinkingLevel) {
    createParams.generation_config = {
      thinking_level: opts.thinkingLevel,
    };
  }

  const response = await withGeminiRetry(
    (selectedModel) =>
      (client.v1.interactions.create as any)({
        ...createParams,
        model: selectedModel,
      }),
    model
  );
  const rawText = extractOutputText(response);
  const data = JSON.parse(rawText) as T;
  return { data, rawText, raw: response };
}

export async function withGeminiRetry<T>(
  fn: (model: string) => Promise<T>,
  primaryModel = 'gemini-4-hydrogen'
): Promise<T> {
  const modelsToTry =
    primaryModel === 'gemini-4-hydrogen'
      ? ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']
      : [primaryModel, primaryModel];

  let lastErr: any;
  for (let i = 0; i < modelsToTry.length; i++) {
    try {
      return await fn(modelsToTry[i]);
    } catch (err: any) {
      lastErr = err;
      const status = err?.status || err?.statusCode;
      const isTransient = status === 503 || status === 500 || status === 429 || err?.message?.includes('503');
      if (!isTransient || i === modelsToTry.length - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw lastErr;
}

export class ManagedAgentSession {
  private lastEnvironmentId?: string;

  constructor(private client: ReturnType<typeof createGeminiClient>) {}

  async runInteraction(options: {
    prompt: string;
    sources?: Array<{ type: 'inline'; target: string; content: string }>;
    maxTotalTokens?: number;
    previousInteractionId?: string;
    environmentId?: string;
  }) {
    const environment = options.environmentId
      ? { type: 'remote' as const, id: options.environmentId, sources: options.sources }
      : options.sources
      ? { type: 'remote' as const, sources: options.sources }
      : undefined;

    const agentConfig = {
      type: 'antigravity' as const,
      model: 'gemini-4-hydrogen',
      max_total_tokens: options.maxTotalTokens ?? 80000,
    };

    const response = await (this.client.v1beta.interactions.create as any)({
      agent: 'antigravity-preview-09-2026',
      input: options.prompt,
      environment,
      agent_config: agentConfig,
      previous_interaction_id: options.previousInteractionId,
    });

    const environment_id = response?.environment_id || response?.environmentId;
    if (environment_id) {
      this.lastEnvironmentId = environment_id;
    }

    return {
      ...response,
      environment_id,
    };
  }

  async listFiles(environmentId?: string) {
    const env = environmentId || this.lastEnvironmentId;
    return await (this.client.v1beta.environments as any).files.list({
      environment: env,
    });
  }

  async downloadFile(environmentId: string | undefined, path: string) {
    const env = environmentId || this.lastEnvironmentId;
    return await (this.client.v1beta.environments as any).files.download({
      environment: env,
      path,
    });
  }

  async uploadFile(environmentId: string | undefined, path: string, content: string, mimeType?: string) {
    const env = environmentId || this.lastEnvironmentId;
    return await (this.client.v1beta.environments as any).files.upload({
      environment: env,
      path,
      file: content,
      mime_type: mimeType || 'application/json',
      overwrite: true,
    });
  }
}

function extractOutputText(response: any): string {
  if (typeof response?.output_text === 'string') {
    return response.output_text;
  }
  if (response?.outputs?.[0]?.text) {
    return response.outputs[0].text;
  }
  if (response?.candidates?.[0]?.content?.parts?.[0]?.text) {
    return response.candidates[0].content.parts[0].text;
  }
  if (typeof response?.text === 'string') {
    return response.text;
  }
  const steps = response?.steps || [];
  for (const step of steps) {
    if (step.type === 'model_output') {
      if (Array.isArray(step.content)) {
        const textBlock = step.content.find((b: any) => b.type === 'text' && b.text);
        if (textBlock?.text) return textBlock.text;
      }
      if (step.content?.parts?.[0]?.text) {
        return step.content.parts[0].text;
      }
    }
  }
  return '';
}
