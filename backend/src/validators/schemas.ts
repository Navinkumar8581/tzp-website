import { z } from 'zod';
import { isSafeHttpUrl } from '../utils/security.js';

const optionalSafeUrl = z
  .string()
  .trim()
  .max(1024)
  .optional()
  .nullable()
  .transform((v) => (v === '' ? null : v ?? null))
  .refine((v) => isSafeHttpUrl(v), { message: 'Must be a valid http(s) URL' });

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]{7,20}$/, 'Please enter a valid mobile number');

const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v === '' ? null : v ?? null))
  .refine((v) => !v || /^[0-9+\-\s]{7,20}$/.test(v), {
    message: 'Please enter a valid mobile number',
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters long')
    .regex(/[A-Za-z]/, 'Must contain at least one letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
});

export const courseSchema = z.object({
  title: z.string().trim().min(2).max(180),
  slug: z.string().trim().max(191).optional(),
  category: z.string().trim().min(2).max(100).default('Computer Technology'),
  short_description: z.string().trim().min(5).max(500),
  detailed_description: z.string().trim().min(5).max(10000),
  duration: z.string().trim().max(100).optional().nullable(),
  eligibility: z.string().trim().max(200).optional().nullable(),
  fee_display: z.string().trim().max(100).optional().nullable(),
  fee_visible: z.boolean().default(false),
  syllabus: z.array(z.string().trim().min(1).max(300)).default([]),
  highlights: z.array(z.string().trim().min(1).max(300)).default([]),
  image_url: optionalSafeUrl,
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  status: z.enum(['draft', 'published']).default('published'),
  is_featured: z.boolean().default(false),
});

export const coachingClassSchema = z.object({
  title: z.string().trim().min(2).max(180),
  slug: z.string().trim().max(191).optional(),
  track: z.enum(['pre_foundation', 'foundation', 'olympiad', 'other']),
  class_range: z.string().trim().min(1).max(80),
  boards: z.array(z.string().trim().min(1).max(80)).min(1),
  short_description: z.string().trim().min(5).max(500),
  detailed_description: z.string().trim().max(8000).optional().nullable(),
  highlights: z.array(z.string().trim().min(1).max(300)).default([]),
  image_url: optionalSafeUrl,
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  status: z.enum(['draft', 'published']).default('published'),
  subjects: z.array(z.string().trim().min(1).max(120)).optional(),
});

export const galleryMetaSchema = z.object({
  title: z.string().trim().min(2).max(180),
  caption: z.string().trim().max(1000).optional().nullable(),
  category: z.enum(['Institute', 'Classroom', 'Computer Lab', 'Students', 'Events', 'Achievements']),
  alt_text: z.string().trim().min(2).max(255),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  status: z.enum(['draft', 'published']).default('draft'),
});

export const libraryClassSchema = z.object({
  track: z.enum(['school', 'computer']),
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().max(191).optional(),
  description: z.string().trim().max(400).optional().nullable(),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const librarySubjectSchema = z.object({
  library_class_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().max(191).optional(),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const libraryChapterSchema = z.object({
  library_class_id: z.coerce.number().int().positive(),
  library_subject_id: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(1).max(200),
  chapter_number: z.coerce.number().int().min(1).max(999).optional().nullable(),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const libraryResourceMetaSchema = z.object({
  title: z.string().trim().min(2).max(220),
  description: z.string().trim().max(2000).optional().nullable(),
  track: z.enum(['school', 'computer']),
  library_class_id: z.coerce.number().int().positive(),
  library_subject_id: z.coerce.number().int().positive().optional().nullable(),
  library_chapter_id: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['draft', 'published']).default('draft'),
});

export const libraryResourceUpdateSchema = z.object({
  title: z.string().trim().min(2).max(220),
  description: z.string().trim().max(2000).optional().nullable(),
  track: z.enum(['school', 'computer']),
  library_class_id: z.coerce.number().int().positive(),
  library_subject_id: z.coerce.number().int().positive().optional().nullable(),
  library_chapter_id: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['draft', 'published']),
});

export const admissionSubmitSchema = z.object({
  student_full_name: z.string().trim().min(2, 'विद्यार्थी का पूरा नाम आवश्यक है').max(160),
  date_of_birth: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null))
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: 'Valid date (YYYY-MM-DD) is required',
    }),
  gender: z
    .enum(['Male', 'Female', 'Other', 'Prefer not to say'])
    .optional()
    .nullable(),
  student_mobile: phoneSchema,
  whatsapp_number: optionalPhoneSchema,
  email: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v ?? null))
    .refine((v) => !v || z.string().email().safeParse(v).success, {
      message: 'Please enter a valid email address',
    }),
  father_guardian_name: z.string().trim().min(2, 'पिता/अभिभावक का नाम आवश्यक है').max(160),
  mother_name: z.string().trim().max(160).optional().nullable(),
  parent_mobile: phoneSchema,
  full_address: z.string().trim().min(5, 'पूरा पता आवश्यक है').max(1000),
  previous_qualification: z.string().trim().max(160).optional().nullable(),
  school_or_board_name: z.string().trim().max(180).optional().nullable(),
  admission_category: z.enum(['computer_course', 'coaching_class']),
  selected_program_id: z.coerce.number().int().positive().optional().nullable(),
  selected_program_name: z.string().trim().min(1, 'कृपया कोर्स या क्लास चुनें').max(180),
  board_selection: z.enum(['CBSE', 'Bihar Board', 'Not applicable']).default('Not applicable'),
  additional_message: z.string().trim().max(1500).optional().nullable(),
  consent_accepted: z.literal(true, {
    errorMap: () => ({ message: 'कृपया जानकारी उपयोग की सहमति स्वीकार करें।' }),
  }),
  // Anti-spam honeypot (must stay empty!)
  website: z.string().max(0).optional().default(''),
});

export const admissionStatusUpdateSchema = z.object({
  status: z.enum(['New', 'Contacted', 'Under Review', 'Approved', 'Rejected']),
  admin_notes: z.string().trim().max(4000).optional().nullable(),
});

export const contactSettingsSchema = z.object({
  institute_name: z.string().trim().min(2).max(160),
  short_name: z.string().trim().min(1).max(40),
  director_name: z.string().trim().min(2).max(120),
  institute_type: z.string().trim().min(2).max(180),
  phone_number: phoneSchema,
  whatsapp_number: phoneSchema,
  email: z.string().trim().email(),
  address: z.string().trim().min(5).max(1000),
  google_maps_link: z.string().trim().url().max(512),
  google_maps_embed_url: optionalSafeUrl,
  social_links: z
    .object({
      facebook: optionalSafeUrl,
      instagram: optionalSafeUrl,
      youtube: optionalSafeUrl,
      telegram: optionalSafeUrl,
    })
    .optional(),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(220),
  message: z.string().trim().max(2000).optional().nullable(),
  link_url: optionalSafeUrl,
  is_published: z.boolean().default(true),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  target_audience: z.enum(['ALL', 'PUBLIC', 'PARENT', 'STUDENT', 'TEACHER']).default('ALL'),
  starts_at: z.string().trim().optional().nullable(),
  ends_at: z.string().trim().optional().nullable(),
});

export const websiteContentUpdateSchema = z.object({
  items: z.array(
    z.object({
      content_key: z.string().trim().min(1).max(120).regex(/^[a-z0-9_.-]+$/i),
      content_value: z.string().max(25000).optional().nullable(),
      content_json: z.unknown().optional().nullable(),
    })
  ),
});
