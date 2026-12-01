import type { AgentDefinition } from "@anthropic-ai/claude-agent-sdk";
import { REFACTORING_SUGGESTER_PROMPT } from '../prompts/refactoring-suggester.prompt';

export const refactoringSuggester: AgentDefinition = {
    description:
        "Specialized refactoring suggester subagent that identifies oppotunities to apply design patterns, adopt modern language features, extract methods or classes, and remove dead or redundant code.",
    prompt: REFACTORING_SUGGESTER_PROMPT,
    tools: ['Read', 'Grep', 'Glob', 'Skill'],
    model: 'inherit'
};