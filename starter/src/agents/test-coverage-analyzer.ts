import type { AgentDefinition } from "@anthropic-ai/claude-agent-sdk";
import { TEST_COVERAGE_ANALYZER_PROMPT } from '../prompts/test-coverage-analyzer.prompt.js';

export const testCoverageAnalyzer: AgentDefinition = {
    description:
        "Specialized test coverage subagent that compares changed source code against existing test suites to identify untested functions, estimate coverage percentage, prioritize critical paths, and suggest specific test cases with assertions.",
    prompt: TEST_COVERAGE_ANALYZER_PROMPT,
    tools: ['Read', 'Grep', 'Glob', 'Skill'],
    model: 'inherit'
};