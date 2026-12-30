import { z } from 'zod';

export const questionTypeEnum = z.enum([
  'MCQ',
  'MSQ',
  'TRUE_FALSE',
  'FILL_BLANK',
  'ONE_WORD',
  'SHORT_ANSWER',
  'LONG_ANSWER',
  'MATCH',
  'NUMERICAL',
  'IMAGE_BASED',
]);

export const difficultyEnum = z.enum(['Easy', 'Medium', 'Hard']);
export const questionStatusEnum = z.enum(['Draft', 'Published', 'Archived']);

export const topicCreateSchema = z.object({
  academicSession: z.string().trim().min(4).max(20).default('2026-27'),
  courseId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  chapterName: z.string().trim().min(1, 'Chapter name is required').max(180),
  topicName: z.string().trim().min(1, 'Topic name is required').max(180),
});

export const questionOptionSchema = z.object({
  optionLabel: z.string().trim().min(1).max(20),
  optionText: z.string().trim().min(1).max(500),
  isCorrect: z.boolean().default(false),
});

export const questionCreateSchema = z.object({
  academicSession: z.string().trim().min(4).max(20).default('2026-27'),
  courseId: z.coerce.number().int().positive('Course is required'),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  chapterName: z.string().trim().min(1, 'Chapter is required').max(180),
  topicName: z.string().trim().max(180).nullable().optional(),
  questionType: questionTypeEnum.default('MCQ'),
  difficulty: difficultyEnum.default('Medium'),
  title: z.string().trim().min(2, 'Question title is required').max(500),
  description: z.string().trim().max(5000).nullable().optional(),
  correctAnswer: z.unknown().nullable().optional(),
  explanation: z.string().trim().max(3000).nullable().optional(),
  marks: z.coerce.number().positive('Marks must be > 0').max(1000).default(1),
  negativeMarks: z.coerce.number().min(0).max(1000).default(0),
  status: questionStatusEnum.default('Published'),
  options: z.array(questionOptionSchema).default([]),
});

export const questionUpdateSchema = questionCreateSchema.partial();

export const bulkImportCsvSchema = z.object({
  courseId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  csvText: z.string().min(5, 'CSV content is required').max(2_000_000),
});

export const blueprintCreateSchema = z.object({
  name: z.string().trim().min(2, 'Blueprint name is required').max(180),
  courseId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  totalQuestions: z.coerce.number().int().positive(),
  totalMarks: z.coerce.number().positive(),
  durationMinutes: z.coerce.number().int().min(5).max(600).default(60),
  negativeMarkingEnabled: z.boolean().default(false),
  chapters: z.array(z.string().trim()).default([]),
  rules: z
    .array(
      z.object({
        chapterName: z.string().trim().nullable().optional(),
        difficulty: difficultyEnum.nullable().optional(),
        questionType: questionTypeEnum.nullable().optional(),
        questionCount: z.coerce.number().int().positive(),
        marksPerQuestion: z.coerce.number().positive(),
      })
    )
    .min(1, 'At least one blueprint rule is required'),
});

export const examCreateSchema = z.object({
  title: z.string().trim().min(2, 'Test name is required').max(200),
  category: z
    .enum([
      'Daily Test',
      'Weekly Test',
      'Monthly Test',
      'Chapter Test',
      'Unit Test',
      'Mock Test',
      'Scholarship Test',
      'Practice Test',
      'Custom Test',
    ])
    .default('Weekly Test'),
  courseId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  blueprintId: z.coerce.number().int().positive().nullable().optional(),
  testMode: z.enum(['Online', 'Offline']).default('Online'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Start time must be HH:MM'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
  durationMinutes: z.coerce.number().int().min(5).max(600).default(60),
  totalMarks: z.coerce.number().positive(),
  passingMarks: z.coerce.number().min(0),
  instructions: z.string().trim().max(5000).nullable().optional(),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  paperSetsCount: z.coerce.number().int().min(1).max(3).default(1),
  status: z.enum(['Draft', 'Scheduled', 'Active', 'Completed', 'Cancelled']).default('Scheduled'),
  resultsPublished: z.boolean().default(false),
});

export const examUpdateSchema = examCreateSchema.partial();

export const generatePaperSchema = z.object({
  questionIds: z.array(z.coerce.number().int().positive()).optional(),
  chapters: z.array(z.string().trim()).optional(),
  difficulty: difficultyEnum.optional(),
  questionType: questionTypeEnum.optional(),
  count: z.coerce.number().int().positive().max(200).optional(),
  setsCount: z.coerce.number().int().min(1).max(3).optional(),
});

export const assignExamStudentsSchema = z.object({
  batchId: z.coerce.number().int().positive().optional(),
  studentIds: z.array(z.coerce.number().int().positive()).optional(),
});

export const autosaveAnswerSchema = z.object({
  questionId: z.coerce.number().int().positive(),
  answer: z.unknown().nullable(),
  isMarkedForReview: z.boolean().default(false),
});

export const evaluateAttemptSchema = z.object({
  finalize: z.boolean().default(false),
  evaluations: z
    .array(
      z.object({
        questionId: z.coerce.number().int().positive(),
        marksAwarded: z.coerce.number().min(0),
        remarks: z.string().trim().max(300).nullable().optional(),
      })
    )
    .min(1),
});
