import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ManagedAgentSession, createGeminiClient, runStructuredQuery } from '../lib/gemini.js';
import { FrozenTestSet } from './freeze-and-grade.js';

export function safeExtractPath(baseDir: string, entryPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, entryPath);
  if (!resolvedTarget.startsWith(resolvedBase)) {
    throw new Error(`Path traversal violation detected: "${entryPath}" escapes base directory "${baseDir}"`);
  }
  return resolvedTarget;
}

function recursiveReadDir(dir: string, base: string = dir): Array<{ relativePath: string; absolutePath: string }> {
  let results: Array<{ relativePath: string; absolutePath: string }> = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      results = results.concat(recursiveReadDir(filePath, base));
    } else {
      const relativePath = path.relative(base, filePath);
      results.push({ relativePath, absolutePath: filePath });
    }
  }
  return results;
}

export async function runManagedPatchAgent(opts: {
  runId: string;
  runDir: string;
  understandJson: any;
  gapsJson: any;
  frozenTests: FrozenTestSet;
  apiKey?: string;
}) {
  // 1. Strict non-circularity boundary: strip expectedAnswer from frozen tests
  const strippedQuestions = opts.frozenTests.questions.map(({ id, question }) => ({ id, question }));
  const sanitizedGaps = {
    ...opts.gapsJson,
    understand: opts.understandJson,
    frozenQuestions: strippedQuestions,
  };

  const client = createGeminiClient({ apiKey: opts.apiKey });
  const session = new ManagedAgentSession(client);

  // 2. Load all patch playbooks dynamically from /playbooks/patch-*.md
  const playbooksDir = path.resolve(process.cwd(), 'playbooks');
  const playbookFiles = fs.readdirSync(playbooksDir).filter((f) => f.startsWith('patch-') && f.endsWith('.md'));

  const sources: Array<{ type: 'inline'; target: string; content: string }> = [];

  // Add AGENTS.md if present
  const agentsMdPath = path.resolve(process.cwd(), 'AGENTS.md');
  if (fs.existsSync(agentsMdPath)) {
    sources.push({
      type: 'inline',
      target: '.agents/AGENTS.md',
      content: fs.readFileSync(agentsMdPath, 'utf-8'),
    });
  }

  for (const pf of playbookFiles) {
    const slug = pf.replace(/\.md$/, '');
    const content = fs.readFileSync(path.join(playbooksDir, pf), 'utf-8');
    sources.push({
      type: 'inline',
      target: `.agents/skills/${slug}/SKILL.md`,
      content,
    });
  }

  // Add context files
  sources.push({
    type: 'inline',
    target: 'workspace/context/gaps.json',
    content: JSON.stringify(sanitizedGaps, null, 2),
  });
  sources.push({
    type: 'inline',
    target: 'workspace/context/understand.json',
    content: JSON.stringify(opts.understandJson, null, 2),
  });

  // Read site-before files recursively and mount into workspace/site/
  const siteBeforeDir = path.join(opts.runDir, 'site-before');
  if (fs.existsSync(siteBeforeDir)) {
    const siteFiles = recursiveReadDir(siteBeforeDir);
    for (const sf of siteFiles) {
      try {
        const content = fs.readFileSync(sf.absolutePath, 'utf-8');
        sources.push({
          type: 'inline',
          target: `workspace/site/${sf.relativePath}`,
          content,
        });
      } catch {
        // Binary or unreadable files can be skipped or handled if needed
      }
    }
  }

  const prompt = `You are running inside the Managed Agent sandbox.
Your task is to execute the patch playbooks located in .agents/skills/patch-*/SKILL.md:
1. patch-pages: Create 2-4 high-quality HTML pages under /workspace/site adhering to understand.json and gaps.json.
2. patch-schema: Add valid JSON-LD structured data to index.html and new pages, validating with python3 -m json.tool.
3. patch-llms-txt: Create or update /workspace/site/llms.txt.
4. patch-sitemap.xml: Create or update /workspace/site/sitemap.xml, validating XML with xml.etree.ElementTree.

Initialize git inside /workspace/site, commit baseline, apply patches, validate everything, and write the diff to /workspace/patch.diff and summary to /workspace/patch-summary.json.`;

  let response: any = null;
  const useManagedAgent = process.env.ENABLE_MANAGED_AGENT === 'true';

  if (useManagedAgent) {
    try {
      response = await session.runInteraction({
        prompt,
        sources,
        maxTotalTokens: 350000,
      });

      // Handle continuation if incomplete
      if (response?.status === 'incomplete' || response?.status === 'INCOMPLETE') {
        response = await session.runInteraction({
          prompt: 'Finish validation and write /workspace/patch.diff and /workspace/patch-summary.json',
          maxTotalTokens: 150000,
          previousInteractionId: response.id || response.interaction_id,
          environmentId: response.environment_id || response.environmentId,
        });
      }
    } catch (agentErr: any) {
      const status = agentErr?.status || agentErr?.statusCode;
      if (status !== 402 && status !== 403 && status !== 429) {
        throw agentErr;
      }
      response = null;
    }
  }

  if (!response) {
    return await runLocalPlaybookPatch({
      runDir: opts.runDir,
      siteBeforeDir,
      sanitizedGaps,
      playbookContents: playbookFiles.map((pf) => ({
        name: pf,
        content: fs.readFileSync(path.join(playbooksDir, pf), 'utf-8'),
      })),
      client,
    });
  }

  fs.mkdirSync(opts.runDir, { recursive: true });
  fs.writeFileSync(path.join(opts.runDir, 'patch-agent-response.json'), JSON.stringify(response, null, 2), 'utf-8');

  const envId = response?.environment_id || response?.environmentId;

  // 3. Download patch.diff and patch-summary.json if available
  let patchDiff = '';
  let patchSummary = {};
  if (envId) {
    try {
      const diffRes = await session.downloadFile(envId, 'workspace/patch.diff');
      patchDiff = typeof diffRes === 'string' ? diffRes : JSON.stringify(diffRes);
      fs.writeFileSync(path.join(opts.runDir, 'patch.diff'), patchDiff, 'utf-8');
    } catch {}

    try {
      const summaryRes = await session.downloadFile(envId, 'workspace/patch-summary.json');
      const summaryText = typeof summaryRes === 'string' ? summaryRes : JSON.stringify(summaryRes);
      patchSummary = JSON.parse(summaryText);
      fs.writeFileSync(path.join(opts.runDir, 'patch-summary.json'), summaryText, 'utf-8');
    } catch {}

    // 4. Construct site-after: copy site-before to site-after, then overlay updated workspace/site files safely using safeExtractPath
    const siteAfterDir = path.join(opts.runDir, 'site-after');
    if (fs.existsSync(siteBeforeDir)) {
      fs.cpSync(siteBeforeDir, siteAfterDir, { recursive: true });
    } else {
      fs.mkdirSync(siteAfterDir, { recursive: true });
    }

    try {
      const remoteFilesList = await session.listFiles(envId);
      const filesArr = remoteFilesList?.files || remoteFilesList || [];
      for (const f of filesArr) {
        const filePath = f.path || f;
        if (typeof filePath === 'string' && filePath.startsWith('workspace/site/')) {
          const rel = filePath.replace('workspace/site/', '');
          try {
            const fileContent = await session.downloadFile(envId, filePath);
            const safeDest = safeExtractPath(siteAfterDir, rel);
            fs.mkdirSync(path.dirname(safeDest), { recursive: true });
            fs.writeFileSync(safeDest, fileContent as any);
          } catch {}
        }
      }
    } catch {}
  }

  return {
    response,
    patchDiff,
    patchSummary,
  };
}

async function runLocalPlaybookPatch(opts: {
  runDir: string;
  siteBeforeDir: string;
  sanitizedGaps: any;
  playbookContents: Array<{ name: string; content: string }>;
  client: ReturnType<typeof createGeminiClient>;
}) {
  const siteAfterDir = path.join(opts.runDir, 'site-after');
  if (fs.existsSync(opts.siteBeforeDir)) {
    fs.cpSync(opts.siteBeforeDir, siteAfterDir, { recursive: true });
  } else {
    fs.mkdirSync(siteAfterDir, { recursive: true });
  }

  const indexPath = path.join(siteAfterDir, 'index.html');
  const existingIndex = fs.existsSync(indexPath)
    ? fs.readFileSync(indexPath, 'utf-8').slice(0, 12000)
    : '<html><head><title>Product</title></head><body><main></main></body></html>';

  const existingFiles = recursiveReadDir(siteAfterDir).map((f) => f.relativePath);
  const playbookText = opts.playbookContents
    .map((p) => `### ${p.name}\n${p.content}`)
    .join('\n\n');

  const prompt = `Execute these markdown playbooks locally against the crawled website.
${playbookText}

Existing files in site: ${JSON.stringify(existingFiles)}
Product Understanding & Visibility Gaps (expectedAnswer stripped):
${JSON.stringify(opts.sanitizedGaps, null, 2)}

Existing index.html (excerpt):
${existingIndex}

Return a clean JSON patch bundle containing:
1. 2 to 4 detailed, human-readable HTML guide pages (e.g. guides/<slug>.html) targeting the uncovered buyer question topics. Each page MUST contain concrete, thorough factual sections (<h2> headings, bullet lists, and an FAQ section answering buyer questions directly using only verified facts from understand.json, never one-sentence stubs).
2. A valid JSON-LD <script type="application/ld+json"> block (SoftwareApplication + FAQPage) in jsonLdScript, plus a compact HTML <section> linking to the new guide pages in guideLinksHtml (so we inject cleanly into existing index.html without deleting existing markup).
3. Comprehensive llms.txt content listing product summary, core capabilities, supported platforms, privacy/data facts, and links + summaries for all new guide pages.
4. Valid sitemap.xml content listing existing and new pages.`;

  const structured = await runStructuredQuery<{
    pages: Array<{ path: string; html: string; summary: string }>;
    jsonLdScript: string;
    guideLinksHtml: string;
    llmsTxt: string;
    sitemapXml: string;
  }>(opts.client, {
    input: prompt,
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'low',
    schema: {
      type: 'object',
      properties: {
        pages: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              html: { type: 'string' },
              summary: { type: 'string' },
            },
            required: ['path', 'html', 'summary'],
          },
        },
        jsonLdScript: { type: 'string' },
        guideLinksHtml: { type: 'string' },
        llmsTxt: { type: 'string' },
        sitemapXml: { type: 'string' },
      },
      required: ['pages', 'jsonLdScript', 'guideLinksHtml', 'llmsTxt', 'sitemapXml'],
    },
  });

  const filesChanged: Array<{ path: string; action: 'added' | 'modified'; summary: string; playbook: string }> = [];

  for (const page of (structured.data.pages || []).slice(0, 4)) {
    const cleanRel = page.path.replace(/^\/+/, '');
    const dest = safeExtractPath(siteAfterDir, cleanRel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, page.html, 'utf-8');
    filesChanged.push({ path: cleanRel, action: 'added', summary: page.summary, playbook: 'patch-pages.md' });
  }

  const indexDest = safeExtractPath(siteAfterDir, 'index.html');
  if (fs.existsSync(indexDest)) {
    let updatedIndex = fs.readFileSync(indexDest, 'utf-8');
    const jsonLd = (structured.data.jsonLdScript || '').trim();
    const guideLinks = (structured.data.guideLinksHtml || '').trim();
    if (jsonLd) {
      const wrappedLd = jsonLd.includes('<script')
        ? jsonLd
        : `<script type="application/ld+json">\n${jsonLd}\n</script>`;
      updatedIndex = updatedIndex.includes('</head>')
        ? updatedIndex.replace('</head>', `  ${wrappedLd}\n</head>`)
        : `${wrappedLd}\n${updatedIndex}`;
    }
    if (guideLinks) {
      updatedIndex = updatedIndex.includes('</body>')
        ? updatedIndex.replace('</body>', `\n${guideLinks}\n</body>`)
        : `${updatedIndex}\n${guideLinks}`;
    }
    fs.writeFileSync(indexDest, updatedIndex, 'utf-8');
    filesChanged.push({ path: 'index.html', action: 'modified', summary: 'Injected JSON-LD structured data and guide links', playbook: 'patch-schema.md' });
  }
  if (structured.data.llmsTxt) {
    fs.writeFileSync(safeExtractPath(siteAfterDir, 'llms.txt'), structured.data.llmsTxt, 'utf-8');
    filesChanged.push({ path: 'llms.txt', action: 'added', summary: 'Created llms.txt capability & resource index', playbook: 'patch-llms-txt.md' });
  }
  if (structured.data.sitemapXml) {
    fs.writeFileSync(safeExtractPath(siteAfterDir, 'sitemap.xml'), structured.data.sitemapXml, 'utf-8');
    filesChanged.push({ path: 'sitemap.xml', action: 'modified', summary: 'Updated sitemap.xml with new pages', playbook: 'patch-sitemap.md' });
  }

  let patchDiff = '';
  try {
    execFileSync('git', ['diff', '--no-index', '--', opts.siteBeforeDir, siteAfterDir], { encoding: 'utf-8' });
  } catch (diffErr: any) {
    // git diff --no-index exits 1 when differences exist, with the diff in stdout
    patchDiff = (diffErr?.stdout || '').toString().replaceAll(opts.siteBeforeDir, 'a').replaceAll(siteAfterDir, 'b');
  }

  const patchSummary = {
    mode: 'free-tier-playbook-runner',
    filesChanged,
    diffPath: 'patch.diff',
  };

  fs.mkdirSync(opts.runDir, { recursive: true });
  fs.writeFileSync(path.join(opts.runDir, 'patch.diff'), patchDiff, 'utf-8');
  fs.writeFileSync(path.join(opts.runDir, 'patch-summary.json'), JSON.stringify(patchSummary, null, 2), 'utf-8');

  return {
    response: { mode: 'free-tier-playbook-runner' },
    patchDiff,
    patchSummary,
  };
}
