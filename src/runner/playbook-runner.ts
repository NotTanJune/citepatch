import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { z } from 'zod';
import { createGeminiClient, withGeminiRetry } from '../lib/gemini.js';
import { getPlaybookSchema } from './schemas.js';

export const PlaybookFrontmatterSchema = z.object({
  name: z.string(),
  runner: z.enum(['interaction', 'managed-agent']),
  model: z.string().default('gemini-4-hydrogen'),
  thinking_level: z.enum(['minimal', 'low', 'medium', 'high']).optional(),
  tools: z.array(z.string()).optional(),
  schema: z.string().optional(),
  output_artifact: z.string().optional(),
  max_total_tokens: z.number().optional(),
});
export type PlaybookFrontmatter = z.infer<typeof PlaybookFrontmatterSchema>;

export function loadPlaybook(playbookPathOrSlug: string) {
  let filePath = playbookPathOrSlug;
  if (!filePath.endsWith('.md')) {
    filePath = path.join(process.cwd(), 'playbooks', `${playbookPathOrSlug}.md`);
  }
  const rawContent = fsSync.readFileSync(filePath, 'utf-8');
  const parsed = matter(rawContent);
  const frontmatter = PlaybookFrontmatterSchema.parse(parsed.data);
  return {
    frontmatter,
    instructions: parsed.content.trim(),
  };
}

export function interpolatePlaybook(instructions: string, vars: Record<string, string>): string {
  let output = instructions;
  for (const [key, val] of Object.entries(vars)) {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    output = output.replace(regex, val);
  }
  return output;
}

export async function runPlaybook<T>(
  slug: string,
  vars: Record<string, string>,
  opts: { runDir: string; apiKey?: string; agentEnvId?: string }
): Promise<T> {
  const client = createGeminiClient({ apiKey: opts.apiKey });
  const playbook = loadPlaybook(slug);
  const { frontmatter, instructions } = playbook;

  const interpolatedInput = interpolatePlaybook(instructions, vars);
  const startTime = new Date().toISOString();
  const startMs = Date.now();

  const logsDir = path.join(opts.runDir, 'logs');
  await fs.mkdir(logsDir, { recursive: true });

  let rawResponse: any;
  let outputText = '';
  let parsedOutput: any;

  try {
    if (frontmatter.runner === 'interaction') {
      const generationConfig: any = {};
      if (frontmatter.thinking_level) {
        generationConfig.thinking_level = frontmatter.thinking_level;
      }

      const createParams: any = {
        model: frontmatter.model,
        input: interpolatedInput,
        generation_config: Object.keys(generationConfig).length > 0 ? generationConfig : undefined,
      };

      if (frontmatter.schema) {
        const schemaDef = getPlaybookSchema(frontmatter.schema);
        if (schemaDef) {
          createParams.response_format = {
            type: 'text',
            mime_type: 'application/json',
            schema: schemaDef.jsonSchema,
          };
        }
      }

      if (frontmatter.tools && frontmatter.tools.length > 0) {
        createParams.tools = frontmatter.tools.map((t) => ({ type: t }));
      }

      rawResponse = await withGeminiRetry(
        (selectedModel) =>
          (client.v1.interactions.create as any)({
            ...createParams,
            model: selectedModel,
          }),
        frontmatter.model
      );
      outputText = extractOutputText(rawResponse);

      if (frontmatter.schema) {
        const schemaDef = getPlaybookSchema(frontmatter.schema);
        if (schemaDef && schemaDef.zod) {
          const json = JSON.parse(outputText);
          parsedOutput = schemaDef.zod.parse(json);
        } else {
          parsedOutput = JSON.parse(outputText);
        }
      } else {
        parsedOutput = outputText as unknown as T;
      }
    } else if (frontmatter.runner === 'managed-agent') {
      const environment = opts.agentEnvId
        ? { type: 'remote' as const, id: opts.agentEnvId }
        : {
            type: 'remote' as const,
            sources: [
              {
                type: 'inline' as const,
                target: `.agents/skills/${frontmatter.name}/SKILL.md`,
                content: instructions,
              },
            ],
          };

      const agentConfig = {
        type: 'antigravity' as const,
        model: frontmatter.model,
        max_total_tokens: frontmatter.max_total_tokens ?? 350000,
      };

      rawResponse = await (client.v1beta.interactions.create as any)({
        agent: 'antigravity-preview-09-2026',
        input: interpolatedInput,
        environment,
        agent_config: agentConfig,
      });

      outputText = extractOutputText(rawResponse);
      parsedOutput = outputText as unknown as T;
    }

    const durationMs = Date.now() - startMs;
    const logData = {
      slug,
      model: frontmatter.model,
      runner: frontmatter.runner,
      startedAt: startTime,
      completedAt: new Date().toISOString(),
      durationMs,
      prompt: interpolatedInput,
      rawOutput: rawResponse,
      outputText,
    };

    const timestampSlug = Date.now();
    const safeSlug = frontmatter.name.replace(/[^a-zA-Z0-9_-]/g, '-');
    await fs.writeFile(
      path.join(logsDir, `${safeSlug}-${timestampSlug}.json`),
      JSON.stringify(logData, null, 2),
      'utf-8'
    );

    if (frontmatter.output_artifact) {
      const artifactPath = path.join(opts.runDir, frontmatter.output_artifact);
      const contentToWrite =
        typeof parsedOutput === 'string'
          ? parsedOutput
          : JSON.stringify(parsedOutput, null, 2);
      await fs.writeFile(artifactPath, contentToWrite, 'utf-8');
    }

    return parsedOutput as T;
  } catch (err) {
    const durationMs = Date.now() - startMs;
    const logData = {
      slug,
      error: err instanceof Error ? err.message : String(err),
      startedAt: startTime,
      completedAt: new Date().toISOString(),
      durationMs,
      prompt: interpolatedInput,
    };
    const safeSlug = frontmatter.name.replace(/[^a-zA-Z0-9_-]/g, '-');
    await fs.writeFile(
      path.join(logsDir, `${safeSlug}-error-${Date.now()}.json`),
      JSON.stringify(logData, null, 2),
      'utf-8'
    );
    throw err;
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
