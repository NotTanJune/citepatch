import fs from 'node:fs';
import path from 'node:path';
import { runManagedPatchAgent } from '../src/pipeline/patch-agent.js';
import { FrozenTestSet } from '../src/pipeline/freeze-and-grade.js';

async function main() {
  const runId = process.argv[2] || 'test-run-id';
  const runDir = path.join(process.cwd(), 'runs', runId);

  console.log(`Running patch check for runId: ${runId} (dir: ${runDir})`);

  const understandJsonPath = path.join(runDir, 'context', 'understand.json');
  const gapsJsonPath = path.join(runDir, 'context', 'gaps.json');
  const frozenTestsPath = path.join(runDir, 'frozen-tests.json');

  const understandJson = fs.existsSync(understandJsonPath)
    ? JSON.parse(fs.readFileSync(understandJsonPath, 'utf-8'))
    : { product: 'Sample Product', summary: 'Sample Summary' };

  const gapsJson = fs.existsSync(gapsJsonPath)
    ? JSON.parse(fs.readFileSync(gapsJsonPath, 'utf-8'))
    : { gaps: [] };

  const frozenTests: FrozenTestSet = fs.existsSync(frozenTestsPath)
    ? JSON.parse(fs.readFileSync(frozenTestsPath, 'utf-8'))
    : {
        questions: [{ id: 'q1', question: 'What is the pricing model?', expectedAnswer: 'Free tier' }],
        lockedAt: new Date().toISOString(),
        sha256: 'dummy',
      };

  const result = await runManagedPatchAgent({
    runId,
    runDir,
    understandJson,
    gapsJson,
    frozenTests,
  });

  console.log('Patch check completed successfully.');
  console.log(`Patch diff written to ${path.join(runDir, 'patch.diff')}`);
}

main().catch((err) => {
  console.error('Error running patch check script:', err);
  process.exit(1);
});
