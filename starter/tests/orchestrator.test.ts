import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { CodeReviewOrchestrator } from '../src/orchestrator.js';
import type { ReviewReport } from '../src/types/report-types.js';
 
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: vi.fn(),
}));
 
const sampleValidReport: ReviewReport = {
  metadata: {} as ReviewReport['metadata'],
  pullRequest: {
    number: 1,
    owner: 'udacity',
    repo: 'cd14715-simple-todo-app',
  },
  fileReviews: [
    {
      file: 'src/app.ts',
      codeQuality: {
        issues: [],
        file: 'src/app.ts',
        overallScore: 88,
        summary: 'No code quality issues found.',
      },
      testCoverage: {
        file: 'src/app.ts',
        summary: 'Test coverage is estimated at 80%.',
        hasTests: true,
        testFiles: ['src/app.test.ts'],
        untestedPaths: [],
        coverageEstimate: 80,
      },
      refactorings: {
        file: 'src/app.ts',
        summary: 'No refactoring opportunities found.',
        suggestions: [],
      },
    },
  ],
  summary: {
    overallScore: 88,
    totalFiles: 1,
    criticalIssues: 0,
    highPriorityTests: 1,
    refactoringOpportunities: 0,
  },
  recommendations: [
    {
      category: 'testing',
      priority: 'medium',
      files: ['src/app.ts'],
      description: 'Cover empty and boundary inputs in unit tests.',
    },
  ],
};
 
function createAsyncStream(messages: unknown[]) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const msg of messages) {
        yield msg;
      }
    },
  };
}
 
describe('CodeReviewOrchestrator', () => {
  const originalModel = process.env.ANTHROPIC_MODEL;
 
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ANTHROPIC_MODEL = 'claude-sonnet-4-5-20250929';
  });
 
  afterEach(() => {
    if (originalModel === undefined) {
      delete process.env.ANTHROPIC_MODEL;
    } else {
      process.env.ANTHROPIC_MODEL = originalModel;
    }
  });
 
  describe('Configuration', () => {
    it('should initialize with default options', () => {
      const orchestrator = new CodeReviewOrchestrator();
      expect(orchestrator).toBeInstanceOf(CodeReviewOrchestrator);
    });
 
    it('should accept custom rate limit configuration', () => {
      const orchestrator = new CodeReviewOrchestrator({
        model: 'claude-sonnet-4-5-20250929',
        maxTurns: 15,
      });
 
      expect(orchestrator).toBeInstanceOf(CodeReviewOrchestrator);
    });
  });
 
  describe('reviewPullRequest', () => {
    it('should fetch PR files from GitHub MCP', async () => {
      vi.mocked(query).mockReturnValue(
        createAsyncStream([
          { type: 'result', structured_output: sampleValidReport },
        ]) as unknown as ReturnType<typeof query>
      );
 
      const orchestrator = new CodeReviewOrchestrator();
      await orchestrator.reviewPullRequest(
        'udacity',
        'cd14715-simple-todo-app',
        1
      );
 
      expect(query).toHaveBeenCalledTimes(1);
      const callArg = vi.mocked(query).mock.calls[0]?.[0] as {
        prompt?: string;
        options?: {
          allowedTools?: string[];
          mcpServers?: Record<string, unknown>;
        };
      };
      expect(callArg?.prompt).toContain('udacity');
      expect(callArg?.prompt).toContain('cd14715-simple-todo-app');
      expect(callArg?.prompt).toContain('1');
      expect(callArg?.options?.mcpServers).toHaveProperty('github');
      expect(callArg?.options?.mcpServers).toHaveProperty('eslint');
      expect(
        callArg?.options?.allowedTools?.some((t) => t.startsWith('mcp__github__'))
      ).toBe(true);
    });
 
    it('should spawn all 3 subagents in parallel', async () => {
      vi.mocked(query).mockReturnValue(
        createAsyncStream([
          { type: 'result', structured_output: sampleValidReport },
        ]) as unknown as ReturnType<typeof query>
      );
 
      const orchestrator = new CodeReviewOrchestrator();
      await orchestrator.reviewPullRequest(
        'udacity',
        'cd14715-simple-todo-app',
        1
      );
 
      const callArg = vi.mocked(query).mock.calls[0]?.[0] as {
        prompt?: string;
        options?: {
          allowedTools?: string[];
          agents?: Record<string, unknown>;
        };
      };
 
      expect(callArg?.options?.allowedTools).toContain('Task');
      expect(callArg?.options?.agents).toEqual(
        expect.objectContaining({
          'code-quality-analyzer': expect.anything(),
          'test-coverage-analyzer': expect.anything(),
          'refactoring-suggester': expect.anything(),
        })
      );
      expect(callArg?.prompt).toMatch(/parallel/i);
    });
 
    it('should aggregate results into ReviewReport', async () => {
      vi.mocked(query).mockReturnValue(
        createAsyncStream([
          { type: 'assistant', message: 'Analyzing PR...' },
          { type: 'result', structured_output: sampleValidReport },
        ]) as unknown as ReturnType<typeof query>
      );
 
      const orchestrator = new CodeReviewOrchestrator();
      const report = await orchestrator.reviewPullRequest(
        'udacity',
        'cd14715-simple-todo-app',
        1
      );
 
      expect(report.pullRequest.owner).toBe('udacity');
      expect(report.pullRequest.repo).toBe('cd14715-simple-todo-app');
      expect(report.pullRequest.number).toBe(1);
      expect(report.summary.overallScore).toBe(88);
      expect(report.fileReviews).toHaveLength(1);
      expect(report.recommendations[0]?.description).toBe(
        'Cover empty and boundary inputs in unit tests.'
      );
    });
 
    it('should validate output with Zod schema', async () => {
      vi.mocked(query).mockReturnValue(
        createAsyncStream([
          {
            type: 'result',
            structured_output: {
              pullRequest: {
                number: 'not-a-number',
                owner: 'udacity',
                repo: 'cd14715-simple-todo-app',
              },
              summary: {
                overallScore: 250,
              },
            },
          },
        ]) as unknown as ReturnType<typeof query>
      );
 
      const orchestrator = new CodeReviewOrchestrator();
      await expect(
        orchestrator.reviewPullRequest('udacity', 'cd14715-simple-todo-app', 1)
      ).rejects.toThrow(/validation|schema/i);
    });
  });
 
  describe('Integration', () => {
    // These tests require actual API keys and should be skipped in CI
    it.skip('should review a real small PR', async () => {
      const orchestrator = new CodeReviewOrchestrator();
      const report = await orchestrator.reviewPullRequest(
        'octocat',
        'Hello-World',
        1
      );
      expect(report.pullRequest.number).toBe(1);
    });
  });
});