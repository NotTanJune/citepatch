import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import {
  createGeminiClient,
  runSearchGroundedQuery,
  runUrlContextQuery,
  ManagedAgentSession,
} from '../src/lib/gemini.js';
import { Storage } from '@google-cloud/storage';

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  const projectId = process.env.GCP_PROJECT_ID || 'gdp-event-7cxj4p';
  const bucketName = process.env.PREVIEW_GCS_BUCKET || 'jbl-preview-gdp-event-7cxj4p';

  console.log('=== Gemini 4 & Runtime Spike ===');
  if (!apiKey) {
    console.error(
      'ERROR: GEMINI_API_KEY is not set. Please export GEMINI_API_KEY or add it to .env.'
    );
    process.exit(2);
  }

  const client = createGeminiClient({ apiKey });
  const report: any = {
    timestamp: new Date().toISOString(),
    projectId,
    probes: {},
    allPassed: false,
  };

  mkdirSync('runs', { recursive: true });

  // Probe 1: Search Grounding
  console.log('\n--- Probe 1: Search Grounding ---');
  const t1 = Date.now();
  try {
    const searchRes = await runSearchGroundedQuery(
      client,
      'What are the best practices for AI mock interview generators in 2026?'
    );
    const latency1 = Date.now() - t1;
    console.log(`[PASS] Search Grounding completed in ${latency1}ms (Model used: ${searchRes.modelUsed})`);
    console.log(`Citations found: ${searchRes.citations.length}`);
    report.probes.searchGrounding = {
      passed: true,
      latencyMs: latency1,
      modelUsed: searchRes.modelUsed,
      usedFallbackModel: searchRes.usedFallbackModel,
      citationCount: searchRes.citations.length,
    };
  } catch (err: any) {
    console.error('[FAIL] Search Grounding probe failed:', err);
    report.probes.searchGrounding = { passed: false, error: err.message };
    writeFileSync(join('runs', 'spike-report.json'), JSON.stringify(report, null, 2));
    process.exit(1);
  }

  // Probe 2: Unindexed Preview URL via url_context
  console.log('\n--- Probe 2: Unindexed Preview URL (url_context) ---');
  const t2 = Date.now();
  let publicUrl = '';
  const codeword = `ORCHID-${Math.floor(1000 + Math.random() * 9000)}`;
  const fileName = `spike-${Date.now()}.html`;

  try {
    const storage = new Storage({ projectId });
    const bucket = storage.bucket(bucketName);

    const [exists] = await bucket.exists();
    if (!exists) {
      console.log(`Creating GCS bucket ${bucketName} in asia-southeast1...`);
      await storage.createBucket(bucketName, {
        location: 'asia-southeast1',
        storageClass: 'STANDARD',
      });
    }

    const file = bucket.file(fileName);
    const htmlContent = `<html><body><h1>Spike Test</h1><p>EveryRound verification codeword: ${codeword}</p></body></html>`;
    await file.save(htmlContent, { contentType: 'text/html' });

    await bucket.makePublic().catch(async () => {
      await file.makePublic().catch(() => {});
    });

    publicUrl = `https://storage.googleapis.com/${bucketName}/${fileName}`;
    console.log(`Uploaded unindexed preview file to: ${publicUrl}`);

    const urlRes = await runUrlContextQuery(
      client,
      `What is the EveryRound verification codeword in the provided page?`,
      [publicUrl]
    );

    const latency2 = Date.now() - t2;
    const foundCodeword = urlRes.outputText.includes(codeword);
    console.log(`[${foundCodeword ? 'PASS' : 'FAIL'}] url_context query completed in ${latency2}ms`);
    console.log(`Output text: ${urlRes.outputText}`);
    console.log(`URL retrieval statuses:`, urlRes.urlRetrievals);

    if (!foundCodeword) {
      throw new Error(`url_context failed to retrieve codeword ${codeword} from ${publicUrl}`);
    }

    report.probes.urlContext = {
      passed: true,
      latencyMs: latency2,
      publicUrl,
      codeword,
      urlRetrievals: urlRes.urlRetrievals,
    };
  } catch (err: any) {
    console.error('[FAIL] url_context probe failed:', err);
    report.probes.urlContext = { passed: false, error: err.message, publicUrl };
    writeFileSync(join('runs', 'spike-report.json'), JSON.stringify(report, null, 2));
    process.exit(1);
  }

  // Probe 3: Managed Agent antigravity-preview-09-2026 sandbox round-trip
  console.log('\n--- Probe 3: Managed Agent Sandbox Round-Trip ---');
  const t3 = Date.now();
  try {
    const session = new ManagedAgentSession(client);
    console.log('Sending managed agent interaction to antigravity-preview-09-2026...');
    const agentRes = await session.runInteraction({
      prompt: 'Write a JSON file at /workspace/hello.json containing exactly {"ok":true}.',
      sources: [
        {
          type: 'inline',
          target: '.agents/AGENTS.md',
          content: 'Always write concise code.',
        },
      ],
      maxTotalTokens: 40000,
    });

    const envId = agentRes.environment_id;
    console.log(`Managed agent interaction response received. environment_id=${envId}. Downloading workspace/hello.json...`);

    const downloadRes = await session.downloadFile(envId, 'workspace/hello.json');
    const fileContent = Buffer.isBuffer(downloadRes)
      ? downloadRes.toString('utf8')
      : typeof downloadRes === 'string'
      ? downloadRes
      : JSON.stringify(downloadRes);

    const parsed = JSON.parse(fileContent);
    if (!parsed?.ok) {
      throw new Error(`Downloaded /workspace/hello.json does not contain ok:true. Got: ${fileContent}`);
    }

    const latency3 = Date.now() - t3;
    console.log(`[PASS] Managed Agent sandbox round-trip completed in ${latency3}ms`);
    report.probes.managedAgent = {
      passed: true,
      latencyMs: latency3,
      fileContent: parsed,
    };
    report.allPassed = true;
  } catch (err: any) {
    console.error('[FAIL] Managed Agent probe failed:', err);
    report.probes.managedAgent = { passed: false, error: err.message };
    writeFileSync(join('runs', 'spike-report.json'), JSON.stringify(report, null, 2));
    process.exit(1);
  }

  writeFileSync(join('runs', 'spike-report.json'), JSON.stringify(report, null, 2));
  console.log('\n=== Spike Report Successfully Written to runs/spike-report.json ===');
}

main().catch((err) => {
  console.error('Fatal spike execution error:', err);
  process.exit(1);
});
