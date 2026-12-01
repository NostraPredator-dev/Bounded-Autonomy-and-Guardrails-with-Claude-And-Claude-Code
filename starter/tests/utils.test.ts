import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  withRetry,
  withTimeout,
  ErrorCodes,
} from '../src/utils/error-handler.js';
import { RateLimiter } from '../src/utils/rate-limiter.js';
import { ReportGenerator } from '../src/utils/report-generator.js';
import type { ReviewReport } from '../src/types/report-types.js';
 
const sampleReport: ReviewReport = {
  pullRequest: {
    number: 1,
    owner: 'octocat',
    repo: 'Hello-World',
  },
  fileReviews: [
    {
      file: 'src/index.ts',
      codeQuality: {
        file: 'src/index.ts',
        overallScore: 85,
        summary: 'Clean logic with minor lint items.',
        issues: [],
      },
      testCoverage: {
        file: 'src/index.ts',
        hasTests: true,
        testFiles: ['tests/index.test.ts'],
        untestedPaths: [],
        coverageEstimate: 80,
        summary: 'Core paths covered.',
      },
      refactorings: {
        file: 'src/index.ts',
        summary: 'No urgent refactorings required.',
        suggestions: [],
      },
    },
  ],
  summary: {
    overallScore: 85,
    totalFiles: 1,
    criticalIssues: 0,
    highPriorityTests: 0,
    refactoringOpportunities: 0,
  },
  recommendations: [
    {
      priority: 'medium',
      category: 'testing',
      description: 'Add edge-case coverage for error branches.',
      files: ['src/index.ts'],
    },
  ],
  metadata: {
    analyzedAt: '2026-12-01T00:00:00.000Z',
    duration: 1200,
    agentVersions: {
      orchestrator: '1.0.0',
    },
  },
};
 
describe('error-handler utilities', () => {
  it('withRetry backs off across retries and throws RETRY_EXHAUSTED when exhausted', async () => {
    let transientCalls = 0;
    const recovered = await withRetry(
      async () => {
        transientCalls += 1;
        if (transientCalls < 3) {
          throw new Error('temporary failure');
        }
        return 'ok';
      },
      3,
      10
    );
    expect(recovered).toBe('ok');
    expect(transientCalls).toBe(3);
 
    let failingCalls = 0;
    await expect(
      withRetry(
        async () => {
          failingCalls += 1;
          throw new Error('persistent failure');
        },
        2,
        10
      )
    ).rejects.toMatchObject({
      code: ErrorCodes.RETRY_EXHAUSTED,
    });
    expect(failingCalls).toBe(2);
  });
 
  it('withTimeout resolves fast operations and throws AGENT_TIMEOUT when exceeded', async () => {
    await expect(
      withTimeout(async () => 'completed', 200)
    ).resolves.toBe('completed');
 
    await expect(
      withTimeout(
        () => new Promise((resolve) => setTimeout(() => resolve('late'), 200)),
        20,
        'Operation timed out'
      )
    ).rejects.toMatchObject({
      code: ErrorCodes.AGENT_TIMEOUT,
    });
  });
});
 
describe('RateLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
  });
 
  afterEach(() => {
    vi.useRealTimers();
  });
 
  it('handles canProceed, acquire, release, and pruneOldRecords', async () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 2,
      maxTokensPerMinute: 2000,
      maxConcurrent: 2,
    });
 
    expect(limiter.canProceed(1000)).toBe(true);
 
    await limiter.acquire(1000);
    await limiter.acquire(1000);
    expect(limiter.canProceed(1000)).toBe(false);
 
    limiter.release(1000);
    limiter.release(1000);
    expect(limiter.getStatus().activeRequests).toBe(0);
 
    vi.advanceTimersByTime(61_000);
    limiter.pruneOldRecords(Date.now());
    expect(limiter.canProceed(1000)).toBe(true);
    expect(limiter.getStatus().requestsInWindow).toBe(0);
  });
});
 
describe('ReportGenerator', () => {
  it('generates Markdown, HTML, and JSON reports', async () => {
    const generator = new ReportGenerator();
 
    const markdown = await generator.generateMarkdownReport(sampleReport);
    const html = await generator.generateHTMLReport(sampleReport);
    const json = await generator.generateJSONReport(sampleReport);
 
    expect(markdown).toContain('**PR:** octocat');
    expect(markdown).toContain('**Repo:** Hello-World');
    expect(html).toContain('octocat');
    expect(JSON.parse(json)).toMatchObject({
      pullRequest: { owner: 'octocat', repo: 'Hello-World', number: 1 },
    });
  });
});