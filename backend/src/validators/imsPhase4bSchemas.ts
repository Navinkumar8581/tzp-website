import { z } from 'zod';

export const gradingScaleCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  isDefault: z.boolean().default(false),
  rules: z
    .array(
      z.object({
        minPct: z.coerce.number().min(0).max(100),
        grade: z.string().trim().min(1).max(20),
        division: z.string().trim().min(1).max(40),
      })
    )
    .min(1),
});

export const marksEntrySchema = z.object({
  examId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  maxMarks: z.coerce.number().positive(),
  passingMarks: z.coerce.number().min(0).default(0),
  finalize: z.boolean().default(false),
  correctionReason: z.string().trim().max(320).nullable().optional(),
  records: z
    .array(
      z.object({
        studentId: z.coerce.number().int().positive(),
        marksObtained: z.coerce.number().min(-1000).max(99999),
        graceMarks: z.coerce.number().min(0).max(1000).default(0),
        attendanceStatus: z.enum(['Present', 'Absent', 'Exempted']).default('Present'),
        remarks: z.string().trim().max(300).nullable().optional(),
      })
    )
    .min(1),
});

export const marksCorrectSchema = z.object({
  marksObtained: z.coerce.number().min(-1000).max(99999),
  graceMarks: z.coerce.number().min(0).max(1000).optional(),
  attendanceStatus: z.enum(['Present', 'Absent', 'Exempted']).optional(),
  remarks: z.string().trim().max(300).nullable().optional(),
  reason: z.string().trim().min(3, 'Correction reason is required').max(320),
});

export const marksImportCsvSchema = z.object({
  examId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  maxMarks: z.coerce.number().positive(),
  passingMarks: z.coerce.number().min(0).default(0),
  csvText: z.string().min(5).max(2_000_000),
});

export const publishResultSchema = z.object({
  batchId: z.coerce.number().int().positive().nullable().optional(),
  isPublished: z.boolean(),
  publicationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});
