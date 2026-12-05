import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { crawlSite, normalizeAndValidateUrl } from './crawl.js';

describe('crawl', () => {
  it('normalizes bare domain', () => {
    const res = normalizeAndValidateUrl('everyround.live');
    expect(res.url).toBe('https://everyround.live/');
    expect(res.origin).toBe('https://everyround.live');
    expect(res.domain).toBe('everyround.live');
  });

  it('blocks SSRF private IPs', () => {
    expect(() => normalizeAndValidateUrl('http://127.0.0.1:8080')).toThrowError(/SSRF blocked/);
    expect(() => normalizeAndValidateUrl('http://169.254.169.254/latest')).toThrowError(/SSRF blocked/);
    expect(() => normalizeAndValidateUrl('http://localhost:3000')).toThrowError(/SSRF blocked/);
  });

  it('crawls mock site successfully and writes artifacts', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crawl-test-'));

    vi.stubGlobal('fetch', async (url: string | URL) => {
      const urlStr = url.toString();
      if (urlStr.endsWith('/llms.txt')) {
        return new Response('LLMS text content', { status: 200, headers: { 'content-type': 'text/plain' } });
      }
      if (urlStr.endsWith('/sitemap.xml')) {
        return new Response('<urlset><url><loc>https://example.com/pricing</loc></url></urlset>', {
          status: 200,
          headers: { 'content-type': 'application/xml' },
        });
      }
      if (urlStr === 'https://example.com' || urlStr === 'https://example.com/') {
        return new Response(
          '<html><head><title>Home Title</title><meta name="description" content="Home desc"></head><body><h1>Welcome</h1><script type="application/ld+json">{"@type":"Organization"}</script><a href="/pricing">Pricing</a></body></html>',
          { status: 200, headers: { 'content-type': 'text/html' } }
        );
      }
      if (urlStr === 'https://example.com/pricing') {
        return new Response(
          '<html><head><title>Pricing Title</title></head><body><h1>Pricing</h1><script type="application/ld+json">{"@type":"FAQPage"}</script></body></html>',
          { status: 200, headers: { 'content-type': 'text/html' } }
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const artifact = await crawlSite('https://example.com', tmpDir, { maxPages: 5 });
    expect(artifact.hasLlmsTxt).toBe(true);
    expect(artifact.hasSitemapXml).toBe(true);
    expect(artifact.pages.length).toBe(2);
    expect(artifact.pages[0].title).toBe('Home Title');
    expect(artifact.pages[1].title).toBe('Pricing Title');
    expect(artifact.pages[1].jsonLdTypes).toContain('FAQPage');

    const crawlJsonExists = await fs.stat(path.join(tmpDir, 'crawl.json')).then(() => true).catch(() => false);
    expect(crawlJsonExists).toBe(true);

    const indexHtmlExists = await fs.stat(path.join(tmpDir, 'site-before', 'index.html')).then(() => true).catch(() => false);
    expect(indexHtmlExists).toBe(true);

    vi.unstubAllGlobals();
  });
});
