import { z } from 'zod';

export const imsRoleEnum = z.enum(['ADMIN', 'TEACHER', 'STUDENT', 'PARENT']);

export const imsLoginSchema = z.object({
  identifier: z.string().trim().min(2, 'Email or username is required').max(191),
  password: z.string().min(1, 'Password is required'),
});

export const imsCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, dots, underscores, and hyphens'),
  email: z
    .string()
    .trim()
    .email('Valid email is required')
    .max(191)
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v ?? null)),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v ?? null))
    .refine((v) => !v || /^[0-9+\-\s]{7,20}$/.test(v), {
      message: 'Please enter a valid mobile number',
    }),
  fullName: z.string().trim().min(2, 'Full name is required').max(160),
  role: imsRoleEnum,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  isActive: z.boolean().default(true),
  mustChangePassword: z.boolean().default(false),
});

export const imsUpdateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  email: z
    .string()
    .trim()
    .email()
    .max(191)
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v)),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === undefined || v === null || /^[0-9+\-\s]{7,20}$/.test(v), {
      message: 'Please enter a valid mobile number',
    }),
  isActive: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
});

export const imsResetPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  mustChangePassword: z.boolean().default(true),
});

export const imsUpdatePermissionsSchema = z.object({
  overrides: z.array(
    z.object({
      permissionKey: z.string().trim().min(2).max(100),
      granted: z.boolean().nullable(),
    })
  ),
});
