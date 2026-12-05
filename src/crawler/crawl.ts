import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { CrawlArtifactSchema, type CrawlArtifact, type PageInfo } from '../types/run.js';

export function normalizeAndValidateUrl(inputUrl: string): { url: string; origin: string; domain: string } {
  let raw = inputUrl.trim();
  if (!raw.includes('://')) {
    raw = `https://${raw}`;
  }
  const parsed = new URL(raw);
  const hostname = parsed.hostname.toLowerCase();

  if (
    hostname === 'localhost' ||
    hostname.startsWith('127.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('169.254.') ||
    hostname === '0.0.0.0' ||
    hostname === '[::1]' ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local')
  ) {
    throw new Error(`SSRF blocked: private or loopback IP/hostname "${hostname}" is not allowed.`);
  }

  parsed.hash = '';
  const url = parsed.toString();
  return {
    url,
    origin: parsed.origin,
    domain: hostname.replace(/^www\./, ''),
  };
}

export function mapPathToLocalFile(pathname: string): string {
  let cleaned = pathname.replace(/^\//, '').replace(/\/$/, '');
  if (!cleaned || cleaned === '') {
    return 'index.html';
  }
  if (!cleaned.endsWith('.html')) {
    cleaned = `${cleaned}.html`;
  }
  return cleaned;
}

export async function crawlSite(
  targetUrl: string,
  runDir: string,
  opts?: { maxPages?: number; concurrency?: number }
): Promise<CrawlArtifact> {
  const maxPages = opts?.maxPages ?? 20;
  const concurrency = opts?.concurrency ?? 4;

  const { url: normalizedTarget, origin, domain } = normalizeAndValidateUrl(targetUrl);

  const siteBeforeDir = path.join(runDir, 'site-before');
  await fs.mkdir(siteBeforeDir, { recursive: true });

  const headers = {
    'User-Agent': 'JustBuildLahVisibilityBot/1.0 (+https://everyround.live)',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  };

  let hasLlmsTxt = false;
  let hasSitemapXml = false;

  // Probe /llms.txt and /sitemap.xml in parallel
  const probePromises = [
    (async () => {
      try {
        const res = await fetch(`${origin}/llms.txt`, {
          headers: { 'User-Agent': headers['User-Agent'] },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          const text = await res.text();
          if (text && text.length > 0 && !contentType.includes('text/html')) {
            hasLlmsTxt = true;
            await fs.writeFile(path.join(siteBeforeDir, 'llms.txt'), text, 'utf-8');
          }
        }
      } catch {
        // Ignore probe failures
      }
    })(),
    (async () => {
      try {
        const res = await fetch(`${origin}/sitemap.xml`, {
          headers: { 'User-Agent': headers['User-Agent'] },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const text = await res.text();
          if (text && text.length > 0) {
            hasSitemapXml = true;
            await fs.writeFile(path.join(siteBeforeDir, 'sitemap.xml'), text, 'utf-8');
          }
        }
      } catch {
        // Ignore probe failures
      }
    })(),
  ];

  await Promise.all(probePromises);

  // Seed BFS queue
  const queue: string[] = [normalizedTarget];
  const visited = new Set<string>();
  const pages: PageInfo[] = [];

  // Extract URLs from sitemap if available
  if (hasSitemapXml) {
    try {
      const sitemapContent = await fs.readFile(path.join(siteBeforeDir, 'sitemap.xml'), 'utf-8');
      const $sm = cheerio.load(sitemapContent, { xmlMode: true });
      $sm('loc').each((_, el) => {
        const loc = $sm(el).text().trim();
        if (loc && loc.startsWith(origin) && !queue.includes(loc) && queue.length < maxPages * 2) {
          queue.push(loc);
        }
      });
    } catch {
      // Ignore sitemap parsing issues
    }
  }

  while (queue.length > 0 && pages.length < maxPages) {
    const batch = queue.splice(0, concurrency).filter((u) => !visited.has(u));
    if (batch.length === 0) continue;

    const results = await Promise.all(
      batch.map(async (pageUrl) => {
        if (visited.has(pageUrl)) return null;
        visited.add(pageUrl);

        try {
          const res = await fetch(pageUrl, {
            headers,
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) return null;

          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
            return null;
          }

          const html = await res.text();
          const parsedUrl = new URL(pageUrl);
          const pathname = parsedUrl.pathname;
          const localFileName = mapPathToLocalFile(pathname);
          const localFilePath = path.join(siteBeforeDir, localFileName);

          // Inject <base href="..."> if missing
          let processedHtml = html;
          const $ = cheerio.load(html);
          if ($('base').length === 0) {
            $('head').prepend(`<base href="${origin}/">`);
            processedHtml = $.html();
          }

          await fs.writeFile(localFilePath, processedHtml, 'utf-8');

          // Extract metadata
          const title = $('title').first().text().trim() || parsedUrl.pathname;
          const metaDescription = $('meta[name="description"]').attr('content')?.trim() || '';

          const headings: string[] = [];
          $('h1, h2, h3').each((_, el) => {
            const hText = $(el).text().trim();
            if (hText && headings.length < 20) {
              headings.push(hText);
            }
          });

          const jsonLdTypes: string[] = [];
          $('script[type="application/ld+json"]').each((_, el) => {
            try {
              const content = $(el).html();
              if (content) {
                const json = JSON.parse(content);
                const types = Array.isArray(json) ? json.map((j) => j['@type']) : [json['@type']];
                for (const t of types) {
                  if (t) {
                    if (Array.isArray(t)) jsonLdTypes.push(...t);
                    else jsonLdTypes.push(t);
                  }
                }
              }
            } catch {
              // Ignore invalid JSON-LD
            }
          });

          // Clean body text excerpt
          $('script, style, noscript, nav, footer').remove();
          const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
          const textExcerpt = bodyText.slice(0, 3500);
          const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

          // Discover internal links
          $('a[href]').each((_, el) => {
            const href = $(el).attr('href');
            if (href) {
              try {
                const absoluteUrl = new URL(href, pageUrl).toString();
                const absParsed = new URL(absoluteUrl);
                if (
                  absParsed.origin === origin &&
                  !visited.has(absoluteUrl) &&
                  !queue.includes(absoluteUrl) &&
                  !absoluteUrl.includes('#') &&
                  !absoluteUrl.match(/\.(png|jpg|jpeg|gif|svg|pdf|zip|css|js)$/i)
                ) {
                  queue.push(absoluteUrl);
                }
              } catch {
                // Ignore invalid links
              }
            }
          });

          const pageInfo: PageInfo = {
            url: pageUrl,
            path: pathname,
            localFile: `site-before/${localFileName}`,
            title,
            metaDescription,
            headings,
            textExcerpt,
            jsonLdTypes: Array.from(new Set(jsonLdTypes)),
            wordCount,
          };

          return pageInfo;
        } catch {
          return null;
        }
      })
    );

    for (const r of results) {
      if (r && pages.length < maxPages) {
        pages.push(r);
      }
    }
  }

  const crawlArtifact: CrawlArtifact = {
    targetUrl: normalizedTarget,
    domain,
    crawledAt: new Date().toISOString(),
    hasLlmsTxt,
    hasSitemapXml,
    pages,
  };

  const validated = CrawlArtifactSchema.parse(crawlArtifact);
  await fs.writeFile(path.join(runDir, 'crawl.json'), JSON.stringify(validated, null, 2), 'utf-8');

  return validated;
}
