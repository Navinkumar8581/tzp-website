import { z } from 'zod';

export const paymentMethodEnum = z.enum(['Cash', 'UPI', 'Bank Transfer', 'Other']);

export const feeStructureCreateSchema = z.object({
  courseId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().trim().min(2, 'Structure name is required').max(160),
  admissionFee: z.coerce.number().min(0).max(9999999).default(0),
  monthlyFee: z.coerce.number().min(0).max(9999999).default(0),
  totalCourseFee: z.coerce.number().min(0).max(9999999),
  installmentCount: z.coerce.number().int().min(1).max(36).default(1),
  lateFeePerDay: z.coerce.number().min(0).max(99999).default(0),
  graceDays: z.coerce.number().int().min(0).max(60).default(5),
  isActive: z.boolean().default(true),
});

export const feeStructureUpdateSchema = feeStructureCreateSchema.partial();

export const feeAccountCreateSchema = z.object({
  enrolmentId: z.coerce.number().int().positive(),
  feeStructureId: z.coerce.number().int().positive().nullable().optional(),
  grossFee: z.coerce.number().min(0).max(9999999).optional(),
  firstDueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD')
    .optional(),
  customInstallments: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        amountDue: z.coerce.number().positive(),
      })
    )
    .optional(),
});

export const installmentUpdateSchema = z.object({
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  amountDue: z.coerce.number().positive().optional(),
  notes: z.string().trim().max(255).nullable().optional(),
  reason: z.string().trim().min(3, 'Audit reason is required').max(300),
});

export const concessionCreateSchema = z.object({
  concessionType: z.enum(['fixed', 'percentage', 'scholarship', 'special']),
  valueInput: z.coerce.number().positive('Value must be greater than 0'),
  reason: z.string().trim().min(3, 'Reason is required').max(300),
});

export const paymentCreateSchema = z.object({
  feeAccountId: z.coerce.number().int().positive(),
  installmentId: z.coerce.number().int().positive().nullable().optional(),
  amount: z.coerce.number().positive('Payment amount must be greater than 0').max(9999999),
  paymentMethod: paymentMethodEnum.default('Cash'),
  transactionRef: z.string().trim().max(120).nullable().optional(),
  paymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Payment date must be YYYY-MM-DD')
    .optional(),
  isAdvance: z.boolean().default(false),
  remarks: z.string().trim().max(300).nullable().optional(),
});

export const receiptCancelSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason is required').max(300),
  processRefund: z.boolean().default(false),
  refundMethod: paymentMethodEnum.default('Cash'),
  refundDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const refundCreateSchema = z.object({
  receiptId: z.coerce.number().int().positive(),
  refundAmount: z.coerce.number().positive().max(9999999),
  refundMethod: paymentMethodEnum.default('Cash'),
  reason: z.string().trim().min(3, 'Refund reason is required').max(300),
  refundDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const feeAccountGrossUpdateSchema = z.object({
  grossFee: z.coerce.number().min(0, 'Gross fee cannot be negative'),
  reason: z.string().trim().max(255).optional().default('Gross fee updated by Admin'),
});
