import { z } from 'zod';

export const attendanceStatusEnum = z.enum(['Present', 'Absent', 'Late', 'Leave', 'Holiday']);

export const holidayCreateSchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  title: z.string().trim().min(2, 'Holiday title is required').max(180),
  description: z.string().trim().max(320).optional().nullable(),
  holidayType: z.enum(['institute', 'public', 'exam_prep']).default('institute'),
});

export const attendanceSettingsUpdateSchema = z.object({
  workingDays: z
    .array(z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']))
    .min(1, 'At least one working day is required'),
  autoLockAfterDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  lateThresholdMinutes: z.coerce.number().int().min(1).max(180).default(15),
  requireCorrectionReason: z.boolean().default(true),
});

export const markStudentAttendanceSchema = z.object({
  batchId: z.coerce.number().int().positive(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  periodNumber: z.coerce.number().int().min(1).max(12).default(1),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  sessionLabel: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  correctionReason: z.string().trim().max(400).nullable().optional(),
  records: z
    .array(
      z.object({
        studentId: z.coerce.number().int().positive(),
        status: attendanceStatusEnum,
        remarks: z.string().trim().max(255).nullable().optional(),
      })
    )
    .min(1, 'At least one student attendance record is required'),
});

export const correctAttendanceSchema = z.object({
  newStatus: attendanceStatusEnum,
  reason: z.string().trim().min(3, 'Correction reason is required').max(400),
  remarks: z.string().trim().max(255).nullable().optional(),
});

export const markTeacherAttendanceSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  records: z
    .array(
      z.object({
        teacherId: z.coerce.number().int().positive(),
        status: attendanceStatusEnum,
        checkInTime: z
          .string()
          .regex(/^\d{2}:\d{2}(:\d{2})?$/)
          .nullable()
          .optional(),
        remarks: z.string().trim().max(255).nullable().optional(),
      })
    )
    .min(1, 'At least one teacher record is required'),
});
