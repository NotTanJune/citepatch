import fs from 'node:fs';
import path from 'node:path';
import { ManagedAgentSession, createGeminiClient } from '../lib/gemini.js';
import { FrozenTestSet } from './freeze-and-grade.js';

export async function runManagedPatchAgent(opts: {
  runId: string;
  runDir: string;
  understandJson: any;
  gapsJson: any;
  frozenTests: FrozenTestSet;
  apiKey?: string;
}) {
  // 1. Strict non-circularity boundary: strip expectedAnswer from frozenTests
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

  // Add context files to sources
  sources.push({
    type: 'inline',
    target: 'workspace/context/gaps.json',
    content: JSON.stringify(sanitizedGaps, null, 2),
  });

  // 3. Pack site-before into tar archive or upload files
  // For robustness in managed agent sessions, we upload the site directory archive or files.
  // Here we invoke the session with inline sources and prompt the agent to execute patch playbooks.
  const prompt = `You are running inside the Managed Agent sandbox.
Your task is to execute the patch playbooks located in .agents/skills/patch-*/SKILL.md:
1. patch-pages: Create 2-4 high-quality HTML pages under /workspace/site adhering to understand.json and gaps.json.
2. patch-schema: Add valid JSON-LD structured data to index.html and new pages, validating with python3 -m json.tool.
3. patch-llms-txt: Create or update /workspace/site/llms.txt.
4. patch-sitemap.xml: Create or update /workspace/site/sitemap.xml, validating XML with xml.etree.ElementTree.

Initialize git inside /workspace/site, commit baseline, apply patches, validate everything, and write the diff to /workspace/patch.diff and summary to /workspace/patch-summary.json.`;

  let response = await session.runInteraction({
    prompt,
    sources,
    maxTotalTokens: 350000,
  });

  // Handle continuation if incomplete
  if (response?.status === 'incomplete' || response?.status === 'INCOMPLETE') {
    response = await session.runInteraction({
      prompt: 'Finish validation and write /workspace/patch.diff and /workspace/patch-summary.json',
      maxTotalTokens: 150000,
    });
  }

  fs.mkdirSync(opts.runDir, { recursive: true });
  fs.writeFileSync(path.join(opts.runDir, 'patch-agent-response.json'), JSON.stringify(response, null, 2), 'utf-8');

  return response;
}
