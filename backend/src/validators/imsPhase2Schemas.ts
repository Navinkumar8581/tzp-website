import { z } from 'zod';

const optionalPhone = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(''))
  .transform((v) => (v === '' ? null : v ?? null))
  .refine((v) => !v || /^[0-9+\-\s]{7,20}$/.test(v), {
    message: 'Please enter a valid mobile number',
  });

const requiredPhone = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]{7,20}$/, 'Please enter a valid mobile number');

const optionalEmail = z
  .string()
  .trim()
  .email('Valid email is required')
  .max(191)
  .optional()
  .nullable()
  .or(z.literal(''))
  .transform((v) => (v === '' ? null : v ?? null));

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

// --- COURSES & SUBJECTS ---
export const imsCourseCreateSchema = z.object({
  code: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(2, 'Course name is required').max(180),
  category: z
    .enum(['academic_coaching', 'computer_course', 'professional_training'])
    .default('academic_coaching'),
  duration: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(5000).optional().nullable(),
  defaultFeeAmount: z.coerce.number().min(0).max(9999999).default(0),
  admissionFeeAmount: z.coerce.number().min(0).max(9999999).default(0),
  isActive: z.boolean().default(true),
});

export const imsCourseUpdateSchema = imsCourseCreateSchema.partial();

export const imsSubjectCreateSchema = z.object({
  courseId: z.coerce.number().int().positive().optional().nullable(),
  name: z.string().trim().min(2, 'Subject name is required').max(140),
  code: z.string().trim().max(40).optional().nullable(),
  isActive: z.boolean().default(true),
});

// --- BATCHES ---
export const imsBatchCreateSchema = z.object({
  courseId: z.coerce.number().int().positive('Course is required'),
  batchCode: z.string().trim().min(2).max(50).optional(),
  name: z.string().trim().min(2, 'Batch name is required').max(160),
  timingLabel: z.string().trim().min(2, 'Batch timing is required').max(120),
  daysOfWeek: z.string().trim().min(2).max(120).default('Mon-Sat'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  endDate: optionalDate,
  capacity: z.coerce.number().int().min(1).max(1000).default(40),
  status: z.enum(['upcoming', 'active', 'completed', 'inactive']).default('active'),
});

export const imsBatchUpdateSchema = imsBatchCreateSchema.partial();

export const imsAssignBatchTeacherSchema = z.object({
  teacherId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive().optional().nullable(),
  isPrimary: z.boolean().default(false),
});

export const imsEnrolStudentSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  courseId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive(),
  enrolmentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  agreedFee: z.coerce.number().min(0).max(9999999).optional(),
  discountAmount: z.coerce.number().min(0).max(9999999).default(0),
});

export const imsTransferBatchSchema = z.object({
  targetBatchId: z.coerce.number().int().positive('Target batch is required'),
  reason: z.string().trim().max(300).optional().nullable(),
});

// --- STUDENTS ---
export const imsStudentCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Student full name is required').max(160),
  dateOfBirth: optionalDate,
  gender: z.enum(['Male', 'Female', 'Other', 'Prefer not to say']).optional().nullable(),
  mobile: optionalPhone,
  whatsappNumber: optionalPhone,
  email: optionalEmail,
  address: z.string().trim().min(3, 'Address is required').max(1000),
  fatherGuardianName: z.string().trim().min(2, 'Parent/guardian name is required').max(160),
  motherName: z.string().trim().max(160).optional().nullable(),
  guardianMobile: requiredPhone,
  previousQualification: z.string().trim().max(160).optional().nullable(),
  schoolOrBoard: z.string().trim().max(180).optional().nullable(),
  admissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Admission date must be YYYY-MM-DD'),
  status: z.enum(['active', 'inactive']).default('active'),
  courseId: z.coerce.number().int().positive().optional().nullable(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  agreedFee: z.coerce.number().min(0).optional(),
  discountAmount: z.coerce.number().min(0).default(0),
  createPortalAccount: z.boolean().default(false),
  portalPassword: z.string().min(8).optional(),
});

export const imsStudentUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  dateOfBirth: optionalDate,
  gender: z.enum(['Male', 'Female', 'Other', 'Prefer not to say']).optional().nullable(),
  mobile: requiredPhone.optional(),
  whatsappNumber: optionalPhone,
  email: optionalEmail,
  address: z.string().trim().min(3).max(1000).optional(),
  fatherGuardianName: z.string().trim().min(2).max(160).optional(),
  motherName: z.string().trim().max(160).optional().nullable(),
  guardianMobile: requiredPhone.optional(),
  previousQualification: z.string().trim().max(160).optional().nullable(),
  schoolOrBoard: z.string().trim().max(180).optional().nullable(),
  admissionDate: optionalDate,
  status: z.enum(['active', 'inactive']).optional(),
});

// --- PARENTS ---
export const imsParentCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Parent full name is required').max(160),
  relationType: z.enum(['Father', 'Mother', 'Guardian']).default('Father'),
  mobile: requiredPhone,
  email: optionalEmail,
  occupation: z.string().trim().max(140).optional().nullable(),
  address: z.string().trim().max(1000).optional().nullable(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  studentIds: z.array(z.coerce.number().int().positive()).default([]),
});

export const imsParentUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  relationType: z.enum(['Father', 'Mother', 'Guardian']).optional(),
  mobile: requiredPhone.optional(),
  email: optionalEmail,
  occupation: z.string().trim().max(140).optional().nullable(),
  address: z.string().trim().max(1000).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const imsLinkStudentSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  relationship: z.enum(['Father', 'Mother', 'Guardian']).default('Guardian'),
  isPrimaryGuardian: z.boolean().default(false),
  notes: z.string().trim().max(300).optional().nullable(),
});

// --- TEACHERS ---
export const imsTeacherCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Teacher full name is required').max(160),
  phone: requiredPhone,
  email: optionalEmail,
  username: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+$/)
    .optional(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  qualification: z.string().trim().max(255).optional().nullable(),
  specialization: z.string().trim().max(255).optional().nullable(),
  joiningDate: optionalDate,
  address: z.string().trim().max(1000).optional().nullable(),
  courseIds: z.array(z.coerce.number().int().positive()).default([]),
  subjectIds: z.array(z.coerce.number().int().positive()).default([]),
});

export const imsTeacherUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: requiredPhone.optional(),
  email: optionalEmail,
  qualification: z.string().trim().max(255).optional().nullable(),
  specialization: z.string().trim().max(255).optional().nullable(),
  joiningDate: optionalDate,
  address: z.string().trim().max(1000).optional().nullable(),
  isActive: z.boolean().optional(),
  courseIds: z.array(z.coerce.number().int().positive()).optional(),
  subjectIds: z.array(z.coerce.number().int().positive()).optional(),
});
