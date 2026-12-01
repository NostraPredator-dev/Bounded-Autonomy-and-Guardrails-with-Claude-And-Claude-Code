import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { ReviewReportSchema } from '../src/types/report-types.js';
 
describe('Zod Schemas', () => {
  const validReport = {
    repository: 'udacity/cd14715-simple-todo-app',
    prNumber: 1,
    overallScore: 85,
    summary: 'Solid pull request overall.',
    files: [
      {
        path: 'src/index.ts',
        score: 85,
        issues: [],
      },
    ],
    recommendations: ['Add edge-case unit tests.'],
  };
 
  it('accepts valid data matching ReviewReportSchema', () => {
    expect(() => ReviewReportSchema.parse(validReport)).not.toThrow();
  });
 
  it('rejects invalid data with ZodError', () => {
    const invalidReport = {
      repository: '',
      prNumber: -5,
      overallScore: 150,
      files: 'not-an-array',
    };
 
    expect(() => ReviewReportSchema.parse(invalidReport)).toThrow(ZodError);
  });
 
  it('handles edge cases including empty arrays and boundary scores (0 and 100)', () => {
    const zeroScoreReport = {
      ...validReport,
      overallScore: 0,
      files: [],
      recommendations: [],
    };
    const hundredScoreReport = {
      ...validReport,
      overallScore: 100,
    };
 
    expect(ReviewReportSchema.safeParse(zeroScoreReport).success).toBe(true);
    expect(ReviewReportSchema.safeParse(hundredScoreReport).success).toBe(true);
  });
 
  it('exports a valid JSON schema with required properties', () => {
    const jsonSchema = zodToJsonSchema(ReviewReportSchema, {
      $refStrategy: 'root',
    }) as {
      type?: string;
      required?: string[];
      properties?: Record<string, unknown>;
    };
 
    expect(jsonSchema).toBeDefined();
    expect(jsonSchema.type).toBe('object');
    expect(jsonSchema.properties).toBeDefined();
    expect(jsonSchema.required).toEqual(
      expect.arrayContaining(['repository', 'prNumber', 'overallScore'])
    );
  });
});