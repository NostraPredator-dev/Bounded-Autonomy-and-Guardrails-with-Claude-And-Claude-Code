import type { AgentDefinition } from "@anthropic-ai/claude-agent-sdk";
import { CODE_QUALITY_ANALYZER_PROMPT } from '../prompts/code-quality-analyzer.prompt.js';

export const codeQualityAnalyzer: AgentDefinition = {
    description:
        "Specialized code quality subagent that analyzes pull request changes for security vulnerabilities, performance bottlenecks, maintainability concerns, and language/framework best practices using Claude Skills.",
    prompt: CODE_QUALITY_ANALYZER_PROMPT,
    tools: ['Read', 'Grep', 'Glob', 'Skill'],
    model: 'inherit'
};