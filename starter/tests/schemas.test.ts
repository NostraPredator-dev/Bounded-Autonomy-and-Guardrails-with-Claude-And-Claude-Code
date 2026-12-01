import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import { ReviewReportSchema, ReviewReportJSONSchema } from '../src/types/report-types.js';
import { CodeQualityResultSchema, TestCoverageResultSchema, RefactoringSuggestionSchema } from '../src/types/analysis-results.js'

describe('Zod Schemas', () => {
    const validReport = {
        pullRequest: {
            number: 1,
            owner: 'udacity',
            repo: 'cd14715-simple-todo-app',
        },
        fileReviews: [
            {
                file: 'src/app.ts',
                codeQuality: {
                    file: 'src/app.ts',
                    overallScore: 88,
                    summary: 'No major quality or security issues found.',
                    issues: [],
                },
                testCoverage: {
                    file: 'src/app.ts',
                    hasTests: true,
                    testFiles: ['tests/app.test.ts'],
                    untestedPaths: [],
                    coverageEstimate: 85,
                    summary: 'Good baseline coverage with minor edge cases remaining.',
                },
                refactorings: {
                    file: 'src/app.ts',
                    summary: 'Code structure is clean.',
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
                files: ['src/app.ts'],
                description: 'Add unit tests for edge cases and boundary inputs.',
            },
        ],
        metadata: {
            analyzedAt: '2026-12-01T00:00:00.000Z',
            duration: 950,
            agentVersions: {
                orchestrator: '1.0.0',
            },
        },
    };

    it('accepts valid data matching ReviewReportSchema', () => {
        expect(() => ReviewReportSchema.parse(validReport)).not.toThrow();
    });

    it('rejects invalid data with ZodError', () => {
        const invalidReport = {
            pullRequest: {
                number: 'not-a-number',
                owner: '',
                repo: '',
            },
            summary: {
                overallScore: 150,
            },
        };

        expect(() => ReviewReportSchema.parse(invalidReport)).toThrow(ZodError);
    });

    it('handles edge cases including empty arrays and boundary scores (0 and 100)', () => {
        const zeroScoreReport = {
            ...validReport,
            fileReviews: [],
            recommendations: [],
            summary: {
                ...validReport.summary,
                overallScore: 0,
                totalFiles: 0,
            },
        };
        const hundredScoreReport = {
            ...validReport,
            summary: {
                ...validReport.summary,
                overallScore: 100,
            },
        };

        expect(ReviewReportSchema.safeParse(zeroScoreReport).success).toBe(true);
        expect(ReviewReportSchema.safeParse(hundredScoreReport).success).toBe(true);
    });

    it('exports a valid JSON schema with required properties', () => {
        const exported = ReviewReportJSONSchema as Record< string, unknown >;
        expect(exported).toBeDefined();

        const rawJsonSchema = (
            exported.schema && typeof exported.schema === 'object'
            ? exported.schema
            : exported
        ) as Record<string, unknown>;
        
        // If $refStrategy: 'root' wraps the root object in a $ref, resolve it
        const definitions = rawJsonSchema.definitions as
            | Record<string, Record<string, unknown>>
            | undefined;
        const refName =
            typeof rawJsonSchema.$ref === 'string'
            ? rawJsonSchema.$ref.replace(/^#\/definitions\//, '')
            : undefined;
        const targetSchema =
            refName && definitions?.[refName] ? definitions[refName] : rawJsonSchema;
        
        expect(targetSchema.type).toBe('object');
        expect(targetSchema.properties).toBeDefined();
        expect(targetSchema.required).toEqual(
            expect.arrayContaining([
            'pullRequest',
            'fileReviews',
            'summary',
            'recommendations',
            'metadata',
            ])
        );
    });
});

describe('Subagent Schemas', () => {
  it('validates CodeQualityResultSchema', () => {
    const validCodeQuality = {
      file: 'src/app.ts',
      overallScore: 90,
      summary: 'Clean implementation with no critical issues.',
      issues: [],
    };
 
    expect(() => CodeQualityResultSchema.parse(validCodeQuality)).not.toThrow();
    expect(
      CodeQualityResultSchema.safeParse({
        file: 'src/app.ts',
        overallScore: 'invalid',
      }).success
    ).toBe(false);
  });
 
  it('validates TestCoverageResultSchema', () => {
    const validTestCoverage = {
      file: 'src/app.ts',
      hasTests: true,
      testFiles: ['tests/app.test.ts'],
      untestedPaths: [],
      coverageEstimate: 85,
      summary: 'Good coverage across core branches.',
    };
 
    expect(() =>
      TestCoverageResultSchema.parse(validTestCoverage)
    ).not.toThrow();
    expect(
      TestCoverageResultSchema.safeParse({
        file: 'src/app.ts',
        hasTests: 'yes',
      }).success
    ).toBe(false);
  });
 
  it('validates RefactoringSuggestionSchema', () => {
    const validRefactoring = {
      file: 'src/app.ts',
      summary: 'Consider extracting helper logic for readability.',
      suggestions: [],
    };
 
    expect(() =>
      RefactoringSuggestionSchema.parse(validRefactoring)
    ).not.toThrow();
    expect(
      RefactoringSuggestionSchema.safeParse({
        file: 'src/app.ts',
        suggestions: 'not-an-array',
      }).success
    ).toBe(false);
  });
});