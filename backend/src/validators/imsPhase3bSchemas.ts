import { z } from 'zod';

export const dayOfWeekEnum = z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;

const optionalDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(''))
  .transform((v) => (v === '' ? null : v ?? null))
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), {
    message: 'Date must be YYYY-MM-DD',
  });

export const timetableEntryCreateSchema = z.object({
  batchId: z.coerce.number().int().positive('Batch is required'),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  teacherId: z.coerce.number().int().positive().nullable().optional(),
  dayOfWeek: dayOfWeekEnum,
  startTime: z.string().regex(timeRegex, 'Start time must be HH:MM'),
  endTime: z.string().regex(timeRegex, 'End time must be HH:MM'),
  isBreak: z.boolean().default(false),
  roomOrLabel: z.string().trim().max(100).nullable().optional(),
  effectiveFrom: optionalDate,
  effectiveTo: optionalDate,
  isPublished: z.boolean().default(true),
});

export const timetableEntryUpdateSchema = timetableEntryCreateSchema.partial();

export const timetablePublishSchema = z.object({
  batchId: z.coerce.number().int().positive().nullable().optional(),
  isPublished: z.boolean(),
});

export const timetableCopySchema = z.object({
  sourceBatchId: z.coerce.number().int().positive(),
  targetBatchId: z.coerce.number().int().positive(),
  isPublished: z.boolean().default(false),
});

export const timetableSettingsUpdateSchema = z.object({
  workingDays: z.array(dayOfWeekEnum).min(1),
  defaultSlotMinutes: z.coerce.number().int().min(15).max(240).default(60),
  breakSlots: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        startTime: z.string().regex(timeRegex),
        endTime: z.string().regex(timeRegex),
      })
    )
    .default([]),
});
