import { query } from '@anthropic-ai/claude-agent-sdk';
import { mcpServersConfig } from './config/mcp.config';
import {
  codeQualityAnalyzer,
  testCoverageAnalyzer,
  refactoringSuggester,
} from './agents/index';
import { ORCHESTRATOR_PROMPT } from './prompts/index';
import {
  ReviewReportSchema,
  ReviewReportJSONSchema,
  type ReviewReport
} from './types/report-types';
import {
  withRetry,
  withTimeout,
  ReviewError,
  ErrorCodes,
  isReviewError
} from './utils/error-handler'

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

    const userPrompt = `${ORCHESTRATOR_PROMPT}
 
Target Pull Request:
- Owner: ${owner}
- Repository: ${repo}
- Pull Request Number: #${prNumber}
 
Fetch PR #${prNumber} from ${owner}/${repo}, run the code-quality-analyzer, test-coverage-analyzer, and refactoring-suggester subagents, aggregate their findings, and return the final structured report matching ReviewReportSchema.`;

    let structuredOutput: unknown;
    let fallbackTextOutput = '';

    try {
      await withTimeout(
        () =>
          withRetry(
            async () => {
              structuredOutput = undefined;
              fallbackTextOutput = '';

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
                    schema: ReviewReportJSONSchema,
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
            },
            3,
            500
          ),
        1000000,
        `Review timed out for ${owner}/${repo}#${prNumber}`
      )
    } catch (error) {
      if (isReviewError(error)) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new ReviewError(
        `Orchestration failed for ${owner}/${repo}#${prNumber}: ${detail}`,
        ErrorCodes.AGENT_FAILED,
        { owner, repo, prNumber, detail }
      );
    }

    const candidate =
      structuredOutput !== undefined
        ? structuredOutput
        : tryParseJson(fallbackTextOutput);

    if (candidate === undefined) {
      throw new ReviewError(
        `No structured or parseable output returned for ${owner}/${repo}#${prNumber}`,
        ErrorCodes.STRUCTURED_OUTPUT_FAILED,
        { owner, repo, prNumber }
      )
    }

    const parsed = ReviewReportSchema.safeParse(candidate);
    if(!parsed.success) {
      throw new ReviewError(
        `Review report failed Zod schema validation: ${parsed.error.message}`,
        ErrorCodes.VALIDATION_FAILED,
        { issues: parsed.error.issues}
      )
    }

    return parsed.data;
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