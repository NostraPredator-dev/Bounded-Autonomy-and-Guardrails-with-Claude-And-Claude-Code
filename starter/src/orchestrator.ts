import { query } from '@anthropic-ai/claude-agent-sdk';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { mcpServersConfig } from './config/mcp.config';
import {
  codeQualityAnalyzer,
  testCoverageAnalyzer,
  refactoringSuggester,
} from './agents/index';
import { ORCHESTRATOR_PROMPT } from './prompts/index';
import { ReviewReportSchema, type ReviewReport } from './types/report-types';
 
/**
* Orchestrator configuration options
*/
export interface OrchestratorOptions {
  model?: string;
  maxTurns?: number;
}
 
/**
* Main Code Review Orchestrator
* Coordinates subagents to analyze pull requests and generate comprehensive reports
*/
export class CodeReviewOrchestrator {
  private readonly model: string;
  private readonly maxTurns: number;
 
  constructor(options: OrchestratorOptions = {}) {
    this.model = options.model ?? process.env.ANTHROPIC_MODEL ?? '';
    this.maxTurns = options.maxTurns ?? 25;
  }
 
  /**
   * Review a pull request using parallel subagent analysis
   * @param owner - Repository owner
   * @param repo - Repository name
   * @param prNumber - Pull request number
   * @returns Complete review report
   */
  async reviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    if (!this.model) {
      throw new Error(
        'Missing ANTHROPIC_MODEL environment variable or model option.'
      );
    }
 
    const jsonSchema = zodToJsonSchema(ReviewReportSchema, {
      $refStrategy: 'root',
    });
 
    const userPrompt = `${ORCHESTRATOR_PROMPT}
 
Target Pull Request:
- Owner: ${owner}
- Repository: ${repo}
- Pull Request Number: #${prNumber}
 
Fetch PR #${prNumber} from ${owner}/${repo}, run the code-quality-analyzer, test-coverage-analyzer, and refactoring-suggester subagents, aggregate their findings, and return the final structured report matching ReviewReportSchema.`;
 
    let structuredOutput: unknown;
    let fallbackTextOutput = '';
 
    try {
      const stream = query({
        prompt: userPrompt,
        options: {
          model: this.model,
          maxTurns: this.maxTurns,
          mcpServers: mcpServersConfig,
          agents: {
            'code-quality-analyzer': codeQualityAnalyzer,
            'test-coverage-analyzer': testCoverageAnalyzer,
            'refactoring-suggester': refactoringSuggester,
          },
          allowedTools: [
            'Task',
            'Read',
            'Grep',
            'Glob',
            'mcp__github__pull_request_read',
            'mcp__github__get_pull_request_files',
            'mcp__github__get_pull_request_diff',
            'mcp__eslint__lint-files',
          ],
          outputFormat: {
            type: 'json_schema',
            schema: jsonSchema,
          },
        },
      });
 
      for await (const message of stream) {
        if (message && typeof message === 'object') {
          const msg = message as {
            type?: string;
            structured_output?: unknown;
            result?: unknown;
          };
          if (msg.type === 'result') {
            if (msg.structured_output !== undefined) {
              structuredOutput = msg.structured_output;
            } else if (typeof msg.result === 'string') {
              fallbackTextOutput = msg.result;
            }
          }
        }
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Orchestration failed for ${owner}/${repo}#${prNumber}: ${detail}`
      );
    }
 
    const candidate =
      structuredOutput !== undefined
        ? structuredOutput
        : tryParseJson(fallbackTextOutput);
 
    if (candidate !== undefined) {
      const parsed = ReviewReportSchema.safeParse(candidate);
      if (parsed.success) {
        return parsed.data;
      }
      throw new Error(
        `Review report failed Zod schema validation: ${parsed.error.message}`
      );
    }
 
    throw new Error(
      `Orchestrator completed without returning a structured report for ${owner}/${repo}#${prNumber}.`
    );
  }
}
 
function tryParseJson(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}