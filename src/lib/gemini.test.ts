import { describe, it, expect, vi } from 'vitest';
import {
  extractCitations,
  runUrlContextQuery,
  runSearchGroundedQuery,
  createGeminiClient,
  InvalidPreviewUrlError,
  MissingApiKeyError,
} from './gemini.js';

describe('Gemini Client & Helpers', () => {
  it('throws MissingApiKeyError when API key is missing', () => {
    const originalKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      expect(() => createGeminiClient({ apiKey: '' })).toThrow(MissingApiKeyError);
    } finally {
      if (originalKey) process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it('extracts deduplicated citations and url retrievals from interaction steps', () => {
    const fixture = {
      steps: [
        {
          type: 'url_context_result',
          url: 'https://example.com/preview-1',
          status: 'success',
        },
        {
          type: 'model_output',
          content: {
            parts: [
              {
                text: 'According to Example and Test.',
                annotations: [
                  {
                    type: 'url_citation',
                    urlCitation: {
                      url: 'https://www.example.com/page',
                      title: 'Example Page',
                    },
                  },
                  {
                    type: 'url_citation',
                    urlCitation: {
                      url: 'https://www.example.com/page', // duplicate with exact same URL
                      title: 'Example Page Duplicate',
                    },
                  },
                  {
                    type: 'url_citation',
                    urlCitation: {
                      url: 'https://test.org/doc',
                      title: 'Test Doc',
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    };

    const { citations, urlRetrievals } = extractCitations(fixture);
    expect(citations).toHaveLength(2);
    expect(citations[0]).toMatchObject({
      url: 'https://www.example.com/page',
      domain: 'example.com',
      title: 'Example Page',
    });
    expect(citations[1]).toMatchObject({
      url: 'https://test.org/doc',
      domain: 'test.org',
      title: 'Test Doc',
    });
    expect(urlRetrievals).toHaveLength(1);
    expect(urlRetrievals[0]).toMatchObject({
      url: 'https://example.com/preview-1',
      status: 'success',
    });
  });

  it('rejects localhost, 127.0.0.1, and ngrok URLs in runUrlContextQuery', async () => {
    const mockClient = createGeminiClient({ apiKey: 'fake-key' });

    await expect(
      runUrlContextQuery(mockClient, 'test prompt', ['http://localhost:8080/preview'])
    ).rejects.toThrow(InvalidPreviewUrlError);

    await expect(
      runUrlContextQuery(mockClient, 'test prompt', ['http://127.0.0.1:3000'])
    ).rejects.toThrow(InvalidPreviewUrlError);

    await expect(
      runUrlContextQuery(mockClient, 'test prompt', ['https://abc123xyz.ngrok.free.app'])
    ).rejects.toThrow(InvalidPreviewUrlError);
  });

  it('rejects > 20 URLs in runUrlContextQuery', async () => {
    const mockClient = createGeminiClient({ apiKey: 'fake-key' });
    const urls = Array.from({ length: 21 }, (_, i) => `https://example.com/page-${i}`);

    await expect(runUrlContextQuery(mockClient, 'test prompt', urls)).rejects.toThrow(
      /Maximum allowed for url_context is 20/
    );
  });

  it('retries search query on gemini-3.5-flash-lite when gemini-4-hydrogen throws 403', async () => {
    const createMock = vi.fn().mockRejectedValueOnce({ status: 403, message: 'Forbidden' }).mockResolvedValueOnce({
      outputs: [{ text: 'Fallback search result' }],
      steps: [],
    });

    const mockClient = {
      v1: {
        interactions: {
          create: createMock,
        },
      },
      vbeta: {},
      apiKey: 'fake-key',
    } as any;

    const res = await runSearchGroundedQuery(mockClient, 'search query');
    expect(res.usedFallbackModel).toBe(true);
    expect(res.modelUsed).toBe('gemini-3.5-flash-lite');
    expect(res.outputText).toBe('Fallback search result');
    expect(createMock).toHaveBeenCalledTimes(2);
  });
});
