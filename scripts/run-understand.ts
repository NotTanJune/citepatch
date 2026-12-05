import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { crawlSite } from '../src/crawler/crawl.js';
import { runPlaybook } from '../src/runner/playbook-runner.js';

async function main() {
  const targetUrl = process.argv[2] || 'https://everyround.live';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  let domain = 'unknown';
  try {
    const parsed = new URL(targetUrl.includes('://') ? targetUrl : `https://${targetUrl}`);
    domain = parsed.hostname.replace(/^www\./, '');
  } catch {
    domain = 'target';
  }

  const runDir = path.join('runs', `${timestamp}-${domain}`);
  await fs.mkdir(runDir, { recursive: true });

  console.log(`[1/2] Crawling site: ${targetUrl} into ${runDir}...`);
  const crawlArtifact = await crawlSite(targetUrl, runDir, { maxPages: 20 });
  console.log(`[OK] Crawled ${crawlArtifact.pages.length} pages. hasLlmsTxt: ${crawlArtifact.hasLlmsTxt}, hasSitemapXml: ${crawlArtifact.hasSitemapXml}`);

  console.log(`[2/2] Running playbook 'understand'...`);
  const inputJson = JSON.stringify(crawlArtifact, null, 2);
  const understanding = await runPlaybook('understand', { input_json: inputJson }, { runDir });

  console.log(`\n=== Understand Playbook Completed Successfully ===`);
  console.log(JSON.stringify(understanding, null, 2));
  console.log(`\nArtifacts written to: ${runDir}/understand.json & ${runDir}/crawl.json`);
}

main().catch((err) => {
  console.error('Failed to run understand playbook:', err);
  process.exit(1);
});
