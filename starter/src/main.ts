import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import { CodeReviewOrchestrator } from './orchestrator.js';
import { ReportGenerator } from './utils/report-generator.js';
import {
  logger,
  logReviewStart,
  logReviewComplete,
  logReviewError,
} from './utils/logger.js';
import { formatError } from './utils/error-handler.js';
 
// Load environment variables
dotenv.config();
 
/**
* Main entry point for the Claude Multi-Agent Code Review System
* Usage: npm run dev -- <owner> <repo> <pr-number>
*/
async function main() {
  const [owner, repo, prStr] = process.argv.slice(2);
 
  // 1. Validate command line arguments
  if (!owner || !repo || !prStr) {
    logger.error(
      'Missing required arguments. Usage: npm run dev -- <owner> <repo> <pr-number>'
    );
    process.exit(1);
  }
 
  const prNumber = Number(prStr);
  if (!Number.isInteger(prNumber) || prNumber <= 0) {
    logger.error(`Invalid PR number "${prStr}". Expected a positive integer.`);
    process.exit(1);
  }
 
  // 2. Validate authentication (choose ONE method)
  const hasAnthropicKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const hasAwsKeys = Boolean(
    process.env.AWS_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_SECRET_ACCESS_KEY?.trim()
  );
 
  if (hasAwsKeys) {
    if (!process.env.AWS_REGION?.trim()) {
      logger.error(
        'AWS_REGION must be set when using AWS Bedrock authentication.'
      );
      process.exit(1);
    }
    console.log('🔐 Using AWS Bedrock authentication');
  } else if (hasAnthropicKey) {
    console.log('🔐 Using Anthropic API authentication');
  } else {
    logger.error(
      'No authentication configured. Set either:\n' +
        '  - ANTHROPIC_API_KEY, OR\n' +
        '  - AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION'
    );
    process.exit(1);
  }
 
  // 3. Validate ANTHROPIC_MODEL environment variable
  const model = process.env.ANTHROPIC_MODEL?.trim();
  if (!model) {
    logger.error(
      'ANTHROPIC_MODEL environment variable is required.\n' +
        '  - For AWS Bedrock: us.anthropic.claude-sonnet-4-5-20250929-v1:0\n' +
        '  - For Anthropic API: claude-sonnet-4-5-20250929'
    );
    process.exit(1);
  }
 
  const startTime = Date.now();
  logger.info(`Starting review of ${owner}/${repo} PR #${prNumber}`);
  logReviewStart(owner, repo, prNumber);
 
  try {
    // 4. Create orchestrator instance and run PR review
    const orchestrator = new CodeReviewOrchestrator({ model });
    const report = await orchestrator.reviewPullRequest(owner, repo, prNumber);
 
    // 5. Generate and save Markdown, HTML, and JSON reports to reports/
    const reportsDir = path.resolve(process.cwd(), 'reports');
    await fs.mkdir(reportsDir, { recursive: true });
 
    const baseName = `${owner}_${repo}_${prNumber}`;
    const generator = new ReportGenerator();
 
    const markdownContent = await generator.generateMarkdownReport(report);
    const htmlContent = await generator.generateHTMLReport(report);
    const jsonContent = await generator.generateJSONReport(report);
 
    const mdPath = path.join(reportsDir, `${baseName}.md`);
    const htmlPath = path.join(reportsDir, `${baseName}.html`);
    const jsonPath = path.join(reportsDir, `${baseName}.json`);
 
    await Promise.all([
      fs.writeFile(mdPath, markdownContent, 'utf-8'),
      fs.writeFile(htmlPath, htmlContent, 'utf-8'),
      fs.writeFile(jsonPath, jsonContent, 'utf-8'),
    ]);
 
    const duration = Date.now() - startTime;
    logReviewComplete(
      owner,
      repo,
      prNumber,
      report.summary.overallScore,
      duration
    );
 
    logger.info('Review complete. Reports saved:');
    logger.info(`  JSON:     reports/${baseName}.json`);
    logger.info(`  Markdown: reports/${baseName}.md`);
    logger.info(`  HTML:     reports/${baseName}.html`);
    logger.info(`  Overall score: ${report.summary.overallScore}/100`);
  } catch (error) {
    const message = formatError(error);
    const err = error instanceof Error ? error : new Error(message);
    logReviewError(owner, repo, prNumber, err);
    process.exit(1);
  }
}
 
main();