import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  concessionCreateSchema,
  feeAccountCreateSchema,
  feeAccountGrossUpdateSchema,
  feeStructureCreateSchema,
  feeStructureUpdateSchema,
  installmentUpdateSchema,
  paymentCreateSchema,
  receiptCancelSchema,
  refundCreateSchema,
} from '../validators/imsPhase3cSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsFeesRouter = Router();

imsFeesRouter.use(requireAuth);
imsFeesRouter.use(requireCsrf);

function toIsoDate(val: unknown): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val ?? '');
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function addMonthsIso(dateStr: string, months: number): string {
  const d = new Date(`${toIsoDate(dateStr)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

// ==========================================
// FEE STRUCTURES
// ==========================================
imsFeesRouter.get(
  '/structures',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('fees.view'),
  async (req, res, next) => {
    try {
      const courseId = req.query.courseId ? Number(req.query.courseId) : null;
      const conditions = ['1=1'];
      const params: unknown[] = [];
      if (courseId) {
        conditions.push('fs.course_id = ?');
        params.push(courseId);
      }

      const [rows] = await pool.query(
        `SELECT fs.*, c.name AS course_name, b.name AS batch_name
         FROM fee_structures fs
         INNER JOIN courses c ON c.id = fs.course_id
         LEFT JOIN batches b ON b.id = fs.batch_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY fs.is_active DESC, c.name ASC, fs.created_at DESC`,
        params
      );
      sendSuccess(res, { structures: rows });
    } catch (err) {
      next(err);
    }
  }
);

imsFeesRouter.post(
  '/structures',
  requireRole('ADMIN'),
  validateBody(feeStructureCreateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        courseId: number;
        batchId?: number | null;
        name: string;
        admissionFee: number;
        monthlyFee: number;
        totalCourseFee: number;
        installmentCount: number;
        lateFeePerDay: number;
        graceDays: number;
        isActive: boolean;
      };

      const [result] = await pool.query(
        `INSERT INTO fee_structures (
           course_id, batch_id, name, admission_fee, monthly_fee, total_course_fee,
           installment_count, late_fee_per_day, grace_days, is_active, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.courseId,
          body.batchId ?? null,
          body.name,
          body.admissionFee,
          body.monthlyFee,
          body.totalCourseFee,
          body.installmentCount,
          body.lateFeePerDay,
          body.graceDays,
          body.isActive ? 1 : 0,
          req.user!.id,
        ]
      );
      const id = (result as { insertId: number }).insertId;

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_fee_structure',
        entityType: 'fee_structure',
        entityId: id,
        newValues: body as unknown as Record<string, unknown>,
        ipAddress: req.ip,
      });

      sendSuccess(res, { id }, 201);
    } catch (err) {
      next(err);
    }
  }
);

imsFeesRouter.patch(
  '/structures/:id',
  requireRole('ADMIN'),
  validateBody(feeStructureUpdateSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [rows] = await pool.query(`SELECT * FROM fee_structures WHERE id = ? LIMIT 1`, [id]);
      const existing = (rows as Array<Record<string, unknown>>)[0];
      if (!existing) {
        sendError(res, 404, 'Fee structure not found.', 'NOT_FOUND');
        return;
      }

      const body = req.body as Record<string, unknown>;
      await pool.query(
        `UPDATE fee_structures
         SET name = ?, admission_fee = ?, monthly_fee = ?, total_course_fee = ?,
             installment_count = ?, late_fee_per_day = ?, grace_days = ?, is_active = ?,
             version = version + 1
         WHERE id = ?`,
        [
          body.name ?? existing.name,
          body.admissionFee ?? existing.admission_fee,
          body.monthlyFee ?? existing.monthly_fee,
          body.totalCourseFee ?? existing.total_course_fee,
          body.installmentCount ?? existing.installment_count,
          body.lateFeePerDay ?? existing.late_fee_per_day,
          body.graceDays ?? existing.grace_days,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
          id,
        ]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'update_fee_structure',
        entityType: 'fee_structure',
        entityId: id,
        newValues: body,
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Fee structure updated.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// STUDENT FEE ACCOUNTS & INSTALLMENTS
// ==========================================
imsFeesRouter.get(
  '/accounts',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('fees.view'),
  async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const courseId = req.query.courseId ? Number(req.query.courseId) : null;
      const batchId = req.query.batchId ? Number(req.query.batchId) : null;
      const status = typeof req.query.status === 'string' ? req.query.status : '';

      const conditions = ['st.deleted_at IS NULL'];
      const params: unknown[] = [];

      if (q) {
        conditions.push('(st.full_name LIKE ? OR st.student_id LIKE ? OR st.mobile LIKE ?)');
        const like = `%${q}%`;
        params.push(like, like, like);
      }
      if (courseId) {
        conditions.push('sfa.course_id = ?');
        params.push(courseId);
      }
      if (batchId) {
        conditions.push('sfa.batch_id = ?');
        params.push(batchId);
      }
      if (['Pending', 'Partial', 'Paid', 'Overdue'].includes(status)) {
        conditions.push('sfa.status = ?');
        params.push(status);
      }

      const [rows] = await pool.query(
        `SELECT sfa.*, st.student_id AS student_code, st.full_name AS student_name, st.mobile,
                c.name AS course_name, b.name AS batch_name
         FROM student_fee_accounts sfa
         INNER JOIN students st ON st.id = sfa.student_id
         INNER JOIN courses c ON c.id = sfa.course_id
         INNER JOIN batches b ON b.id = sfa.batch_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY sfa.created_at DESC
         LIMIT 250`,
        params
      );

      sendSuccess(res, { accounts: rows });
    } catch (err) {
      next(err);
    }
  }
);

imsFeesRouter.get(
  '/accounts/:id',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('fees.view'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [accRows] = await pool.query(
        `SELECT sfa.*, st.student_id AS student_code, st.full_name AS student_name, st.mobile,
                st.father_guardian_name, c.name AS course_name, b.name AS batch_name
         FROM student_fee_accounts sfa
         INNER JOIN students st ON st.id = sfa.student_id
         INNER JOIN courses c ON c.id = sfa.course_id
         INNER JOIN batches b ON b.id = sfa.batch_id
         WHERE sfa.id = ? LIMIT 1`,
        [id]
      );
      const account = (accRows as Array<Record<string, unknown>>)[0];
      if (!account) {
        sendError(res, 404, 'Fee account not found.', 'NOT_FOUND');
        return;
      }

      const [installments] = await pool.query(
        `SELECT * FROM fee_installments WHERE fee_account_id = ? ORDER BY installment_number ASC`,
        [id]
      );
      const [concessions] = await pool.query(
        `SELECT fc.*, u.full_name AS approved_by_name
         FROM fee_concessions fc
         INNER JOIN users u ON u.id = fc.approved_by
         WHERE fc.fee_account_id = ? ORDER BY fc.created_at DESC`,
        [id]
      );
      const [payments] = await pool.query(
        `SELECT fp.*, fr.id AS receipt_id, fr.receipt_number, fr.status AS receipt_status
         FROM fee_payments fp
         LEFT JOIN fee_receipts fr ON fr.payment_id = fp.id
         WHERE fp.fee_account_id = ?
         ORDER BY fp.created_at DESC`,
        [id]
      );
      const [refunds] = await pool.query(
        `SELECT * FROM fee_refunds WHERE fee_account_id = ? ORDER BY created_at DESC`,
        [id]
      );
      const [adjustments] = await pool.query(
        `SELECT fa.*, u.full_name AS performed_by_name
         FROM fee_adjustments fa
         INNER JOIN users u ON u.id = fa.performed_by
         WHERE fa.fee_account_id = ? ORDER BY fa.created_at DESC`,
        [id]
      );

      sendSuccess(res, { account, installments, concessions, payments, refunds, adjustments });
    } catch (err) {
      next(err);
    }
  }
);

imsFeesRouter.post(
  '/accounts',
  requireRole('ADMIN'),
  validateBody(feeAccountCreateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        enrolmentId: number;
        feeStructureId?: number | null;
        grossFee?: number;
        firstDueDate?: string;
        customInstallments?: Array<{ title: string; dueDate: string; amountDue: number }>;
      };

      await conn.beginTransaction();

      const [existingAcc] = await conn.query(
        `SELECT id FROM student_fee_accounts WHERE enrolment_id = ? LIMIT 1`,
        [body.enrolmentId]
      );
      if ((existingAcc as Array<unknown>).length > 0) {
        await conn.rollback();
        sendError(res, 409, 'A fee account already exists for this enrolment.', 'DUPLICATE_FEE_ACCOUNT');
        return;
      }

      const [enrRows] = await conn.query(
        `SELECT e.id, e.student_id, e.course_id, e.batch_id, e.agreed_fee, e.discount_amount, e.enrolment_date,
                s.admission_date
         FROM enrolments e
         INNER JOIN students s ON s.id = e.student_id
         WHERE e.id = ? LIMIT 1`,
        [body.enrolmentId]
      );
      const enr = (
        enrRows as Array<{
          id: number;
          student_id: number;
          course_id: number;
          batch_id: number;
          agreed_fee: string;
          discount_amount: string;
          enrolment_date: string;
          admission_date: string;
        }>
      )[0];

      if (!enr) {
        await conn.rollback();
        sendError(res, 404, 'Enrolment not found.', 'NOT_FOUND');
        return;
      }

      interface FeeStructureRow {
        id: number;
        total_course_fee: string;
        admission_fee: string;
        installment_count: number;
      }
      let structure: FeeStructureRow | null = null;

      if (body.feeStructureId) {
        const [fsRows] = await conn.query(
          `SELECT id, total_course_fee, admission_fee, installment_count FROM fee_structures WHERE id = ? LIMIT 1`,
          [body.feeStructureId]
        );
        structure = (fsRows as FeeStructureRow[])[0] ?? null;
      }

      const grossFee =
        body.grossFee !== undefined
          ? body.grossFee
          : structure
            ? Number(structure.total_course_fee) + Number(structure.admission_fee)
            : Number(enr.agreed_fee);

      const initialDiscount = Number(enr.discount_amount) || 0;
      const netPayable = Math.max(0, grossFee - initialDiscount);

      const [accRes] = await conn.query(
        `INSERT INTO student_fee_accounts (
           student_id, enrolment_id, course_id, batch_id, fee_structure_id,
           gross_fee, concession_amount, late_fee_amount, net_payable,
           total_paid, advance_amount, remaining_balance, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0.00, ?, 0.00, 0.00, ?, ?, ?)`,
        [
          enr.student_id,
          enr.id,
          enr.course_id,
          enr.batch_id,
          structure?.id ?? null,
          grossFee,
          initialDiscount,
          netPayable,
          netPayable,
          netPayable === 0 ? 'Paid' : 'Pending',
          req.user!.id,
        ]
      );
      const accountId = (accRes as { insertId: number }).insertId;

      const admissionDateIso = toIsoDate(enr.admission_date || enr.enrolment_date);
      const admissionMonth = admissionDateIso.slice(0, 7);
      const baseDate = body.firstDueDate || admissionDateIso;

      if (body.customInstallments && body.customInstallments.length > 0) {
        let activeNet = 0;
        for (let i = 0; i < body.customInstallments.length; i += 1) {
          const item = body.customInstallments[i];
          const isBeforeAdmission = item.dueDate.slice(0, 7) < admissionMonth;
          const dueAmt = isBeforeAdmission ? 0 : item.amountDue;
          activeNet += dueAmt;
          await conn.query(
            `INSERT INTO fee_installments (fee_account_id, installment_number, title, due_date, amount_due, status)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              accountId,
              i + 1,
              isBeforeAdmission ? `${item.title} (Pre-Admission ₹0)` : item.title,
              item.dueDate,
              dueAmt,
              dueAmt === 0 ? 'Paid' : 'Pending',
            ]
          );
        }
        if (activeNet !== netPayable) {
          await conn.query(
            `UPDATE student_fee_accounts SET net_payable = ?, remaining_balance = ?, status = ? WHERE id = ?`,
            [activeNet, activeNet, activeNet === 0 ? 'Paid' : 'Pending', accountId]
          );
        }
      } else {
        const count = Math.max(1, structure?.installment_count ?? 1);
        const baseAmount = Math.floor((netPayable / count) * 100) / 100;
        let allocated = 0;
        let activeNet = 0;
        for (let i = 1; i <= count; i += 1) {
          const rawAmt = i === count ? Math.round((netPayable - allocated) * 100) / 100 : baseAmount;
          allocated += rawAmt;
          const dueDateStr = addMonthsIso(baseDate, i - 1);
          const isBeforeAdmission = dueDateStr.slice(0, 7) < admissionMonth;
          const amt = isBeforeAdmission ? 0 : rawAmt;
          activeNet += amt;
          await conn.query(
            `INSERT INTO fee_installments (fee_account_id, installment_number, title, due_date, amount_due, status)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              accountId,
              i,
              count === 1
                ? 'Full Course Fee'
                : isBeforeAdmission
                  ? `Installment ${i} of ${count} (Pre-Admission ₹0)`
                  : `Installment ${i} of ${count}`,
              dueDateStr,
              amt,
              amt === 0 ? 'Paid' : 'Pending',
            ]
          );
        }
        if (activeNet !== netPayable) {
          await conn.query(
            `UPDATE student_fee_accounts SET net_payable = ?, remaining_balance = ?, status = ? WHERE id = ?`,
            [activeNet, activeNet, activeNet === 0 ? 'Paid' : 'Pending', accountId]
          );
        }
      }

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_student_fee_account',
        entityType: 'student_fee_account',
        entityId: accountId,
        newValues: { studentId: enr.student_id, grossFee, netPayable },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: accountId, netPayable }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Update Gross Fee & Recalculate Installments
imsFeesRouter.patch(
  '/accounts/:id',
  requireRole('ADMIN'),
  validateBody(feeAccountGrossUpdateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const accountId = Number(req.params.id);
      const body = req.body as { grossFee: number; reason?: string };
      const grossFee = body.grossFee;
      const reason = body.reason?.trim() || 'Gross fee updated by Admin';

      await conn.beginTransaction();

      const [accRows] = await conn.query(
        `SELECT * FROM student_fee_accounts WHERE id = ? FOR UPDATE`,
        [accountId]
      );
      const acc = (
        accRows as Array<{
          id: number;
          student_id: number;
          gross_fee: string;
          concession_amount: string;
          total_paid: string;
        }>
      )[0];

      if (!acc) {
        await conn.rollback();
        sendError(res, 404, 'Fee account not found.', 'NOT_FOUND');
        return;
      }

      const concessionAmt = Number(acc.concession_amount);
      const netPayable = Math.max(0, Math.round((grossFee - concessionAmt) * 100) / 100);
      const totalPaid = Number(acc.total_paid);
      const remainingBalance = Math.max(0, Math.round((netPayable - totalPaid) * 100) / 100);
      const advanceAmount = Math.max(0, Math.round((totalPaid - netPayable) * 100) / 100);
      const accStatus = remainingBalance === 0 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Pending';

      await conn.query(
        `UPDATE student_fee_accounts
         SET gross_fee = ?, net_payable = ?, remaining_balance = ?, advance_amount = ?, status = ?
         WHERE id = ?`,
        [grossFee, netPayable, remainingBalance, advanceAmount, accStatus, accountId]
      );

      const [instRows] = await conn.query(
        `SELECT id, due_date FROM fee_installments WHERE fee_account_id = ? ORDER BY installment_number ASC FOR UPDATE`,
        [accountId]
      );
      const installments = instRows as Array<{ id: number; due_date: string }>;
      const count = installments.length;
      if (count > 0) {
        const baseAmount = Math.floor((netPayable / count) * 100) / 100;
        let allocatedDue = 0;
        let poolLeft = totalPaid;
        const todayStr = new Date().toISOString().slice(0, 10);

        for (let i = 0; i < count; i += 1) {
          const inst = installments[i];
          const dueAmt =
            i === count - 1
              ? Math.round((netPayable - allocatedDue) * 100) / 100
              : baseAmount;
          allocatedDue += dueAmt;

          const instPaid = Math.min(poolLeft, dueAmt);
          poolLeft = Math.max(0, Math.round((poolLeft - instPaid) * 100) / 100);
          const dueStr = String(inst.due_date).slice(0, 10);
          const instStatus =
            instPaid >= dueAmt
              ? 'Paid'
              : instPaid > 0
                ? 'Partial'
                : dueStr < todayStr
                  ? 'Overdue'
                  : 'Pending';

          await conn.query(
            `UPDATE fee_installments SET amount_due = ?, amount_paid = ?, status = ? WHERE id = ?`,
            [dueAmt, instPaid, instStatus, inst.id]
          );
        }
      }

      await conn.query(
        `INSERT INTO fee_adjustments (fee_account_id, adjustment_type, amount_delta, description, performed_by)
         VALUES (?, 'gross_fee_correction', ?, ?, ?)`,
        [
          accountId,
          Math.round((grossFee - Number(acc.gross_fee)) * 100) / 100,
          `Gross fee updated from ₹${acc.gross_fee} to ₹${grossFee}: ${reason}`,
          req.user!.id,
        ]
      );

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'update_fee_account_gross_fee',
        entityType: 'student_fee_account',
        entityId: accountId,
        oldValues: { grossFee: acc.gross_fee },
        newValues: { grossFee, netPayable, reason },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Gross fee updated and installments recalculated.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Delete Fee Account (when student leaves or created in error; requires no Completed payments)
imsFeesRouter.delete(
  '/accounts/:id',
  requireRole('ADMIN'),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const accountId = Number(req.params.id);
      await conn.beginTransaction();

      const [accRows] = await conn.query(
        `SELECT id, student_id, gross_fee, total_paid FROM student_fee_accounts WHERE id = ? FOR UPDATE`,
        [accountId]
      );
      const acc = (
        accRows as Array<{ id: number; student_id: number; gross_fee: string; total_paid: string }>
      )[0];
      if (!acc) {
        await conn.rollback();
        sendError(res, 404, 'Fee account not found.', 'NOT_FOUND');
        return;
      }

      const [[activePay]] = (await conn.query(
        `SELECT COUNT(*) AS cnt FROM fee_payments WHERE fee_account_id = ? AND status = 'Completed'`,
        [accountId]
      )) as [Array<{ cnt: number }>, unknown];

      if (Number(activePay.cnt) > 0) {
        await conn.rollback();
        sendError(
          res,
          409,
          'Cancel all active receipts on this account before deleting it.',
          'ACTIVE_PAYMENTS_EXIST'
        );
        return;
      }

      await conn.query(`DELETE FROM fee_refunds WHERE fee_account_id = ?`, [accountId]);
      await conn.query(`DELETE FROM fee_receipts WHERE fee_account_id = ?`, [accountId]);
      await conn.query(`DELETE FROM fee_payments WHERE fee_account_id = ?`, [accountId]);
      await conn.query(`DELETE FROM fee_adjustments WHERE fee_account_id = ?`, [accountId]);
      await conn.query(`DELETE FROM fee_concessions WHERE fee_account_id = ?`, [accountId]);
      await conn.query(`DELETE FROM fee_installments WHERE fee_account_id = ?`, [accountId]);
      await conn.query(`DELETE FROM student_fee_accounts WHERE id = ?`, [accountId]);

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'delete_fee_account',
        entityType: 'student_fee_account',
        entityId: accountId,
        oldValues: { studentId: acc.student_id, grossFee: acc.gross_fee },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Fee account deleted.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Modify future installment with audit history
imsFeesRouter.patch(
  '/installments/:id',
  requireRole('ADMIN'),
  validateBody(installmentUpdateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const id = Number(req.params.id);
      const { dueDate, amountDue, notes, reason } = req.body as {
        dueDate?: string;
        amountDue?: number;
        notes?: string | null;
        reason: string;
      };

      await conn.beginTransaction();

      const [rows] = await conn.query(`SELECT * FROM fee_installments WHERE id = ? FOR UPDATE`, [id]);
      const inst = (
        rows as Array<{
          id: number;
          fee_account_id: number;
          due_date: string;
          amount_due: string;
          amount_paid: string;
          status: string;
        }>
      )[0];

      if (!inst) {
        await conn.rollback();
        sendError(res, 404, 'Installment not found.', 'NOT_FOUND');
        return;
      }
      if (inst.status === 'Paid') {
        await conn.rollback();
        sendError(res, 400, 'Cannot modify an already paid installment.', 'ALREADY_PAID');
        return;
      }

      const nextAmountDue = amountDue ?? Number(inst.amount_due);
      if (nextAmountDue < Number(inst.amount_paid)) {
        await conn.rollback();
        sendError(res, 400, 'Amount due cannot be less than already paid amount.', 'INVALID_AMOUNT');
        return;
      }

      await conn.query(
        `UPDATE fee_installments SET due_date = ?, amount_due = ?, notes = ?, updated_by = ? WHERE id = ?`,
        [dueDate ?? inst.due_date, nextAmountDue, notes ?? null, req.user!.id, id]
      );

      await conn.query(
        `INSERT INTO fee_adjustments (fee_account_id, adjustment_type, amount_delta, description, performed_by)
         VALUES (?, 'installment_edit', ?, ?, ?)`,
        [
          inst.fee_account_id,
          nextAmountDue - Number(inst.amount_due),
          `Installment #${id} modified: ${reason}`,
          req.user!.id,
        ]
      );

      await conn.commit();
      sendSuccess(res, { message: 'Installment updated with audit trail.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// ==========================================
// CONCESSIONS & SCHOLARSHIPS (Admin Only)
// ==========================================
imsFeesRouter.post(
  '/accounts/:id/concessions',
  requireRole('ADMIN'),
  validateBody(concessionCreateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const accountId = Number(req.params.id);
      const { concessionType, valueInput, reason } = req.body as {
        concessionType: 'fixed' | 'percentage' | 'scholarship' | 'special';
        valueInput: number;
        reason: string;
      };

      await conn.beginTransaction();

      const [accRows] = await conn.query(
        `SELECT * FROM student_fee_accounts WHERE id = ? FOR UPDATE`,
        [accountId]
      );
      const acc = (
        accRows as Array<{
          id: number;
          student_id: number;
          gross_fee: string;
          concession_amount: string;
          late_fee_amount: string;
          total_paid: string;
        }>
      )[0];

      if (!acc) {
        await conn.rollback();
        sendError(res, 404, 'Fee account not found.', 'NOT_FOUND');
        return;
      }

      const grossFee = Number(acc.gross_fee);
      const existingConcession = Number(acc.concession_amount);
      const rawCalculated =
        concessionType === 'percentage' ? Math.round(((grossFee * valueInput) / 100) * 100) / 100 : valueInput;
      const maxAllowed = Math.max(0, grossFee - existingConcession);
      const calculatedAmount = Math.min(rawCalculated, maxAllowed);

      if (calculatedAmount <= 0) {
        await conn.rollback();
        sendError(res, 400, 'No remaining fee available for concession.', 'CONCESSION_LIMIT');
        return;
      }

      await conn.query(
        `INSERT INTO fee_concessions (
           fee_account_id, student_id, concession_type, value_input, calculated_amount, reason, approved_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [accountId, acc.student_id, concessionType, valueInput, calculatedAmount, reason, req.user!.id]
      );

      const nextConcession = existingConcession + calculatedAmount;
      const nextNetPayable = Math.max(0, grossFee - nextConcession + Number(acc.late_fee_amount));
      const totalPaid = Number(acc.total_paid);
      const nextRemaining = Math.max(0, nextNetPayable - totalPaid);
      const nextAdvance = Math.max(0, totalPaid - nextNetPayable);
      const nextStatus = nextRemaining === 0 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Pending';

      await conn.query(
        `UPDATE student_fee_accounts
         SET concession_amount = ?, net_payable = ?, remaining_balance = ?, advance_amount = ?, status = ?
         WHERE id = ?`,
        [nextConcession, nextNetPayable, nextRemaining, nextAdvance, nextStatus, accountId]
      );

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'approve_fee_concession',
        entityType: 'student_fee_account',
        entityId: accountId,
        newValues: { concessionType, valueInput, calculatedAmount, reason },
        ipAddress: req.ip,
      });

      sendSuccess(res, {
        calculatedAmount,
        netPayable: nextNetPayable,
        remainingBalance: nextRemaining,
      }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// ==========================================
// PAYMENT COLLECTION & UNIQUE RECEIPT GENERATOR
// ==========================================
imsFeesRouter.post(
  '/payments',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('fees.collect'),
  validateBody(paymentCreateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        feeAccountId: number;
        installmentId?: number | null;
        amount: number;
        paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
        transactionRef?: string | null;
        paymentDate?: string;
        isAdvance: boolean;
        remarks?: string | null;
      };

      const paymentDate = body.paymentDate || new Date().toISOString().slice(0, 10);

      await conn.beginTransaction();

      const [accRows] = await conn.query(
        `SELECT * FROM student_fee_accounts WHERE id = ? FOR UPDATE`,
        [body.feeAccountId]
      );
      const acc = (
        accRows as Array<{
          id: number;
          student_id: number;
          net_payable: string;
          total_paid: string;
          remaining_balance: string;
        }>
      )[0];

      if (!acc) {
        await conn.rollback();
        sendError(res, 404, 'Student fee account not found.', 'NOT_FOUND');
        return;
      }

      const previousBalance = Number(acc.remaining_balance);
      const netPayable = Number(acc.net_payable);
      const nextTotalPaid = Math.round((Number(acc.total_paid) + body.amount) * 100) / 100;
      const nextRemaining = Math.max(0, Math.round((netPayable - nextTotalPaid) * 100) / 100);
      const nextAdvance = Math.max(0, Math.round((nextTotalPaid - netPayable) * 100) / 100);
      const nextStatus = nextRemaining === 0 ? 'Paid' : nextTotalPaid > 0 ? 'Partial' : 'Pending';

      const [payRes] = await conn.query(
        `INSERT INTO fee_payments (
           fee_account_id, student_id, installment_id, amount, payment_method,
           transaction_ref, payment_date, is_advance, remarks, status, collected_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?)`,
        [
          acc.id,
          acc.student_id,
          body.installmentId ?? null,
          body.amount,
          body.paymentMethod,
          body.transactionRef ?? null,
          paymentDate,
          body.isAdvance || nextAdvance > 0 ? 1 : 0,
          body.remarks ?? null,
          req.user!.id,
        ]
      );
      const paymentId = (payRes as { insertId: number }).insertId;

      // Allocate across installments
      let remainingToAllocate = body.amount;
      if (body.installmentId) {
        const [instRows] = await conn.query(
          `SELECT id, amount_due, amount_paid FROM fee_installments WHERE id = ? AND fee_account_id = ? FOR UPDATE`,
          [body.installmentId, acc.id]
        );
        const inst = (instRows as Array<{ id: number; amount_due: string; amount_paid: string }>)[0];
        if (inst) {
          const unpaid = Math.max(0, Number(inst.amount_due) - Number(inst.amount_paid));
          const applyAmt = Math.min(remainingToAllocate, unpaid);
          const newInstPaid = Number(inst.amount_paid) + applyAmt;
          const newInstStatus = newInstPaid >= Number(inst.amount_due) ? 'Paid' : 'Partial';
          await conn.query(
            `UPDATE fee_installments SET amount_paid = ?, status = ? WHERE id = ?`,
            [newInstPaid, newInstStatus, inst.id]
          );
          remainingToAllocate -= applyAmt;
        }
      }

      if (remainingToAllocate > 0) {
        const [pendingInsts] = await conn.query(
          `SELECT id, amount_due, amount_paid
           FROM fee_installments
           WHERE fee_account_id = ? AND status IN ('Pending', 'Partial', 'Overdue')
           ORDER BY installment_number ASC FOR UPDATE`,
          [acc.id]
        );
        for (const inst of pendingInsts as Array<{ id: number; amount_due: string; amount_paid: string }>) {
          if (remainingToAllocate <= 0) break;
          const unpaid = Math.max(0, Number(inst.amount_due) - Number(inst.amount_paid));
          if (unpaid <= 0) continue;
          const applyAmt = Math.min(remainingToAllocate, unpaid);
          const newInstPaid = Number(inst.amount_paid) + applyAmt;
          const newInstStatus = newInstPaid >= Number(inst.amount_due) ? 'Paid' : 'Partial';
          await conn.query(
            `UPDATE fee_installments SET amount_paid = ?, status = ? WHERE id = ?`,
            [newInstPaid, newInstStatus, inst.id]
          );
          remainingToAllocate -= applyAmt;
        }
      }

      await conn.query(
        `UPDATE student_fee_accounts
         SET total_paid = ?, remaining_balance = ?, advance_amount = ?, status = ?
         WHERE id = ?`,
        [nextTotalPaid, nextRemaining, nextAdvance, nextStatus, acc.id]
      );

      // Transaction-safe unique receipt number
      const [[seqRow]] = (await conn.query(
        `SELECT COALESCE(MAX(id), 0) + 1 AS next_seq FROM fee_receipts FOR UPDATE`
      )) as [Array<{ next_seq: number }>, unknown];
      const year = paymentDate.slice(0, 4);
      const receiptNumber = `TZP-RCPT-${year}-${String(seqRow.next_seq).padStart(5, '0')}`;

      const [rcptRes] = await conn.query(
        `INSERT INTO fee_receipts (
           receipt_number, payment_id, fee_account_id, student_id, amount_received,
           previous_balance, remaining_balance, payment_method, payment_date, status, issued_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Issued', ?)`,
        [
          receiptNumber,
          paymentId,
          acc.id,
          acc.student_id,
          body.amount,
          previousBalance,
          nextRemaining,
          body.paymentMethod,
          paymentDate,
          req.user!.id,
        ]
      );
      const receiptId = (rcptRes as { insertId: number }).insertId;

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'collect_fee_payment',
        entityType: 'fee_receipt',
        entityId: receiptNumber,
        newValues: {
          paymentId,
          receiptId,
          amount: body.amount,
          paymentMethod: body.paymentMethod,
          remainingBalance: nextRemaining,
        },
        ipAddress: req.ip,
      });

      sendSuccess(
        res,
        {
          paymentId,
          receiptId,
          receiptNumber,
          previousBalance,
          remainingBalance: nextRemaining,
          advanceAmount: nextAdvance,
        },
        201
      );
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Search / Verify / Reprint Receipt by Receipt Number
imsFeesRouter.get(
  '/receipts/:receiptNumber',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('fees.view'),
  async (req, res, next) => {
    try {
      const receiptNumber = String(req.params.receiptNumber).trim();
      const [rows] = await pool.query(
        `SELECT fr.*, fp.transaction_ref, fp.remarks, fp.is_advance,
                st.student_id AS student_code, st.full_name AS student_name, st.mobile,
                st.father_guardian_name, st.address AS student_address,
                c.name AS course_name, b.name AS batch_name, b.batch_code,
                u.full_name AS issued_by_name
         FROM fee_receipts fr
         INNER JOIN fee_payments fp ON fp.id = fr.payment_id
         INNER JOIN students st ON st.id = fr.student_id
         INNER JOIN student_fee_accounts sfa ON sfa.id = fr.fee_account_id
         INNER JOIN courses c ON c.id = sfa.course_id
         INNER JOIN batches b ON b.id = sfa.batch_id
         INNER JOIN users u ON u.id = fr.issued_by
         WHERE fr.receipt_number = ? LIMIT 1`,
        [receiptNumber]
      );
      const receipt = (rows as Array<Record<string, unknown>>)[0];
      if (!receipt) {
        sendError(res, 404, 'Receipt not found.', 'NOT_FOUND');
        return;
      }

      const [contactRows] = await pool.query(`SELECT * FROM contact_settings WHERE id = 1 LIMIT 1`);
      sendSuccess(res, {
        receipt,
        institute: (contactRows as Array<unknown>)[0] ?? null,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// RECEIPT CANCELLATION & REFUNDS (Admin Only)
// ==========================================
imsFeesRouter.post(
  '/receipts/:id/cancel',
  requireRole('ADMIN'),
  validateBody(receiptCancelSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const receiptId = Number(req.params.id);
      const body = req.body as {
        reason: string;
        processRefund: boolean;
        refundMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
        refundDate?: string;
      };

      await conn.beginTransaction();

      const [rows] = await conn.query(`SELECT * FROM fee_receipts WHERE id = ? FOR UPDATE`, [
        receiptId,
      ]);
      const receipt = (
        rows as Array<{
          id: number;
          receipt_number: string;
          payment_id: number;
          fee_account_id: number;
          student_id: number;
          amount_received: string;
          status: string;
        }>
      )[0];

      if (!receipt) {
        await conn.rollback();
        sendError(res, 404, 'Receipt not found.', 'NOT_FOUND');
        return;
      }
      if (receipt.status === 'Cancelled') {
        await conn.rollback();
        sendError(res, 409, 'This receipt is already cancelled.', 'ALREADY_CANCELLED');
        return;
      }

      // Immutable cancellation: preserve original amount, update status & metadata
      await conn.query(
        `UPDATE fee_receipts
         SET status = 'Cancelled', cancelled_reason = ?, cancelled_by = ?, cancelled_at = NOW()
         WHERE id = ?`,
        [body.reason, req.user!.id, receiptId]
      );
      await conn.query(`UPDATE fee_payments SET status = 'Cancelled' WHERE id = ?`, [
        receipt.payment_id,
      ]);

      const cancelledAmt = Number(receipt.amount_received);
      await conn.query(
        `INSERT INTO fee_adjustments (fee_account_id, adjustment_type, amount_delta, description, performed_by)
         VALUES (?, 'cancellation_reversal', ?, ?, ?)`,
        [
          receipt.fee_account_id,
          cancelledAmt,
          `Receipt ${receipt.receipt_number} cancelled: ${body.reason}`,
          req.user!.id,
        ]
      );

      // Recompute account totals from remaining Completed payments
      const [accRows] = await conn.query(
        `SELECT net_payable FROM student_fee_accounts WHERE id = ? FOR UPDATE`,
        [receipt.fee_account_id]
      );
      const netPayable = Number((accRows as Array<{ net_payable: string }>)[0].net_payable);

      const [[sumRow]] = (await conn.query(
        `SELECT COALESCE(SUM(amount), 0) AS paid_sum
         FROM fee_payments
         WHERE fee_account_id = ? AND status = 'Completed'`,
        [receipt.fee_account_id]
      )) as [Array<{ paid_sum: string }>, unknown];

      const totalPaid = Number(sumRow.paid_sum);
      const remainingBalance = Math.max(0, Math.round((netPayable - totalPaid) * 100) / 100);
      const advanceAmount = Math.max(0, Math.round((totalPaid - netPayable) * 100) / 100);
      const accStatus = remainingBalance === 0 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Pending';

      await conn.query(
        `UPDATE student_fee_accounts
         SET total_paid = ?, remaining_balance = ?, advance_amount = ?, status = ?
         WHERE id = ?`,
        [totalPaid, remainingBalance, advanceAmount, accStatus, receipt.fee_account_id]
      );

      // Recompute installment paid amounts & statuses from remaining totalPaid
      const [instRows] = await conn.query(
        `SELECT id, amount_due, due_date
         FROM fee_installments
         WHERE fee_account_id = ?
         ORDER BY installment_number ASC FOR UPDATE`,
        [receipt.fee_account_id]
      );
      let poolLeft = totalPaid;
      const todayStr = new Date().toISOString().slice(0, 10);
      for (const inst of instRows as Array<{ id: number; amount_due: string; due_date: string }>) {
        const dueAmt = Number(inst.amount_due);
        const instPaid = Math.min(poolLeft, dueAmt);
        poolLeft = Math.max(0, Math.round((poolLeft - instPaid) * 100) / 100);
        const dueStr = String(inst.due_date).slice(0, 10);
        const instStatus =
          instPaid >= dueAmt
            ? 'Paid'
            : instPaid > 0
              ? 'Partial'
              : dueStr < todayStr
                ? 'Overdue'
                : 'Pending';
        await conn.query(
          `UPDATE fee_installments SET amount_paid = ?, status = ? WHERE id = ?`,
          [instPaid, instStatus, inst.id]
        );
      }

      let refundReference: string | null = null;
      if (body.processRefund) {
        const refundDate = body.refundDate || new Date().toISOString().slice(0, 10);
        const [[seqRow]] = (await conn.query(
          `SELECT COALESCE(MAX(id), 0) + 1 AS next_seq FROM fee_refunds FOR UPDATE`
        )) as [Array<{ next_seq: number }>, unknown];
        refundReference = `TZP-RFD-${refundDate.slice(0, 4)}-${String(seqRow.next_seq).padStart(5, '0')}`;

        await conn.query(
          `INSERT INTO fee_refunds (
             refund_reference, receipt_id, payment_id, fee_account_id, student_id,
             refund_amount, refund_method, reason, refund_date, processed_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            refundReference,
            receipt.id,
            receipt.payment_id,
            receipt.fee_account_id,
            receipt.student_id,
            cancelledAmt,
            body.refundMethod,
            body.reason,
            refundDate,
            req.user!.id,
          ]
        );
      }

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'cancel_fee_receipt',
        entityType: 'fee_receipt',
        entityId: receipt.receipt_number,
        newValues: { reason: body.reason, refundReference },
        ipAddress: req.ip,
      });

      sendSuccess(res, {
        message: 'Receipt cancelled cleanly.',
        refundReference,
        remainingBalance,
      });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsFeesRouter.post(
  '/refunds',
  requireRole('ADMIN'),
  validateBody(refundCreateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        receiptId: number;
        refundAmount: number;
        refundMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
        reason: string;
        refundDate?: string;
      };
      const refundDate = body.refundDate || new Date().toISOString().slice(0, 10);

      await conn.beginTransaction();

      const [rows] = await conn.query(`SELECT * FROM fee_receipts WHERE id = ? LIMIT 1`, [
        body.receiptId,
      ]);
      const receipt = (
        rows as Array<{
          id: number;
          payment_id: number;
          fee_account_id: number;
          student_id: number;
          amount_received: string;
        }>
      )[0];
      if (!receipt) {
        await conn.rollback();
        sendError(res, 404, 'Receipt not found.', 'NOT_FOUND');
        return;
      }
      if (body.refundAmount > Number(receipt.amount_received)) {
        await conn.rollback();
        sendError(res, 400, 'Refund amount cannot exceed receipt amount.', 'INVALID_REFUND');
        return;
      }

      const [[seqRow]] = (await conn.query(
        `SELECT COALESCE(MAX(id), 0) + 1 AS next_seq FROM fee_refunds FOR UPDATE`
      )) as [Array<{ next_seq: number }>, unknown];
      const refundReference = `TZP-RFD-${refundDate.slice(0, 4)}-${String(seqRow.next_seq).padStart(5, '0')}`;

      await conn.query(
        `INSERT INTO fee_refunds (
           refund_reference, receipt_id, payment_id, fee_account_id, student_id,
           refund_amount, refund_method, reason, refund_date, processed_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          refundReference,
          receipt.id,
          receipt.payment_id,
          receipt.fee_account_id,
          receipt.student_id,
          body.refundAmount,
          body.refundMethod,
          body.reason,
          refundDate,
          req.user!.id,
        ]
      );

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'process_fee_refund',
        entityType: 'fee_refund',
        entityId: refundReference,
        newValues: { receiptId: receipt.id, refundAmount: body.refundAmount, reason: body.reason },
        ipAddress: req.ip,
      });

      sendSuccess(res, { refundReference }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// ==========================================
// FEE DASHBOARD & REPORTS & EXPORTS
// ==========================================
imsFeesRouter.get(
  '/dashboard',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('reports.financial'),
  async (req, res, next) => {
    try {
      const today =
        typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : new Date().toISOString().slice(0, 10);
      const month = today.slice(0, 7);

      const [[accSummary]] = (await pool.query(
        `SELECT
           COALESCE(SUM(net_payable), 0) AS total_demand,
           COALESCE(SUM(total_paid), 0) AS total_collected,
           COALESCE(SUM(remaining_balance), 0) AS total_outstanding
         FROM student_fee_accounts`
      )) as [Array<{ total_demand: string; total_collected: string; total_outstanding: string }>, unknown];

      const [[todayColl]] = (await pool.query(
        `SELECT COALESCE(SUM(amount), 0) AS today_collection
         FROM fee_payments WHERE payment_date = ? AND status = 'Completed'`,
        [today]
      )) as [Array<{ today_collection: string }>, unknown];

      const [[monthColl]] = (await pool.query(
        `SELECT COALESCE(SUM(amount), 0) AS monthly_collection
         FROM fee_payments WHERE DATE_FORMAT(payment_date, '%Y-%m') = ? AND status = 'Completed'`,
        [month]
      )) as [Array<{ monthly_collection: string }>, unknown];

      const [[monthDueStats]] = (await pool.query(
        `SELECT
           COALESCE(SUM(amount_due), 0) AS monthly_expected,
           COALESCE(SUM(amount_paid), 0) AS monthly_installment_paid,
           COALESCE(SUM(GREATEST(amount_due - amount_paid, 0)), 0) AS monthly_pending
         FROM fee_installments
         WHERE DATE_FORMAT(due_date, '%Y-%m') = ?`,
        [month]
      )) as [
        Array<{
          monthly_expected: string;
          monthly_installment_paid: string;
          monthly_pending: string;
        }>,
        unknown,
      ];

      const [[overdueStats]] = (await pool.query(
        `SELECT COUNT(*) AS overdue_count,
                COALESCE(SUM(amount_due - amount_paid), 0) AS overdue_amount
         FROM fee_installments
         WHERE due_date < ? AND status IN ('Pending', 'Partial', 'Overdue')`,
        [today]
      )) as [Array<{ overdue_count: number; overdue_amount: string }>, unknown];

      const [courseSummary] = await pool.query(
        `SELECT c.id, c.name AS course_name,
                COALESCE(SUM(sfa.net_payable), 0) AS demand,
                COALESCE(SUM(sfa.total_paid), 0) AS collected,
                COALESCE(SUM(sfa.remaining_balance), 0) AS outstanding
         FROM student_fee_accounts sfa
         INNER JOIN courses c ON c.id = sfa.course_id
         GROUP BY c.id, c.name
         ORDER BY collected DESC`
      );

      const [methodSummary] = await pool.query(
        `SELECT payment_method, COUNT(*) AS tx_count, COALESCE(SUM(amount), 0) AS total_amount
         FROM fee_payments
         WHERE status = 'Completed'
         GROUP BY payment_method`
      );

      const [upcomingInstallments] = await pool.query(
        `SELECT fi.id, fi.title, fi.due_date, fi.amount_due, fi.amount_paid,
                st.student_id AS student_code, st.full_name AS student_name, c.name AS course_name
         FROM fee_installments fi
         INNER JOIN student_fee_accounts sfa ON sfa.id = fi.fee_account_id
         INNER JOIN students st ON st.id = sfa.student_id
         INNER JOIN courses c ON c.id = sfa.course_id
         WHERE fi.status IN ('Pending', 'Partial', 'Overdue')
         ORDER BY fi.due_date ASC
         LIMIT 10`
      );

      sendSuccess(res, {
        today,
        month,
        summary: {
          totalDemand: Number(accSummary.total_demand),
          totalCollected: Number(accSummary.total_collected),
          totalOutstanding: Number(accSummary.total_outstanding),
          todayCollection: Number(todayColl.today_collection),
          monthlyCollection: Number(monthColl.monthly_collection),
          monthlyExpected: Number(monthDueStats.monthly_expected),
          monthlyInstallmentPaid: Number(monthDueStats.monthly_installment_paid),
          monthlyPending: Number(monthDueStats.monthly_pending),
          overdueCount: Number(overdueStats.overdue_count),
          overdueAmount: Number(overdueStats.overdue_amount),
        },
        courseSummary,
        methodSummary,
        upcomingInstallments,
      });
    } catch (err) {
      next(err);
    }
  }
);

async function buildFeeReportRows(query: Record<string, unknown>) {
  const type = typeof query.type === 'string' ? query.type : 'daily';
  const date =
    typeof query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
      ? query.date
      : new Date().toISOString().slice(0, 10);
  const month =
    typeof query.month === 'string' && /^\d{4}-\d{2}$/.test(query.month)
      ? query.month
      : date.slice(0, 7);

  if (type === 'daily' || type === 'monthly') {
    const cond =
      type === 'daily'
        ? "fp.payment_date = ? AND fp.status = 'Completed'"
        : "DATE_FORMAT(fp.payment_date, '%Y-%m') = ? AND fp.status = 'Completed'";
    const param = type === 'daily' ? date : month;
    const [rows] = await pool.query(
      `SELECT fp.payment_date, fr.receipt_number, st.student_id AS student_code,
              st.full_name AS student_name, c.name AS course_name, b.name AS batch_name,
              fp.amount, fp.payment_method, fp.transaction_ref
       FROM fee_payments fp
       INNER JOIN fee_receipts fr ON fr.payment_id = fp.id
       INNER JOIN students st ON st.id = fp.student_id
       INNER JOIN student_fee_accounts sfa ON sfa.id = fp.fee_account_id
       INNER JOIN courses c ON c.id = sfa.course_id
       INNER JOIN batches b ON b.id = sfa.batch_id
       WHERE ${cond}
       ORDER BY fp.payment_date DESC, fp.id DESC`,
      [param]
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  if (type === 'pending' || type === 'student') {
    const extra = type === 'pending' ? 'AND sfa.remaining_balance > 0' : '';
    const [rows] = await pool.query(
      `SELECT st.student_id AS student_code, st.full_name AS student_name, st.mobile,
              c.name AS course_name, b.name AS batch_name,
              sfa.gross_fee, sfa.concession_amount, sfa.net_payable, sfa.total_paid, sfa.remaining_balance, sfa.status
       FROM student_fee_accounts sfa
       INNER JOIN students st ON st.id = sfa.student_id
       INNER JOIN courses c ON c.id = sfa.course_id
       INNER JOIN batches b ON b.id = sfa.batch_id
       WHERE st.deleted_at IS NULL ${extra}
       ORDER BY sfa.remaining_balance DESC`
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  if (type === 'overdue') {
    const [rows] = await pool.query(
      `SELECT st.student_id AS student_code, st.full_name AS student_name, st.mobile,
              c.name AS course_name, fi.title AS installment, fi.due_date,
              fi.amount_due, fi.amount_paid, (fi.amount_due - fi.amount_paid) AS overdue_amount
       FROM fee_installments fi
       INNER JOIN student_fee_accounts sfa ON sfa.id = fi.fee_account_id
       INNER JOIN students st ON st.id = sfa.student_id
       INNER JOIN courses c ON c.id = sfa.course_id
       WHERE fi.due_date < ? AND fi.status IN ('Pending', 'Partial', 'Overdue')
       ORDER BY fi.due_date ASC`,
      [date]
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  if (type === 'refund') {
    const [rows] = await pool.query(
      `SELECT frf.refund_date, frf.refund_reference, fr.receipt_number,
              st.student_id AS student_code, st.full_name AS student_name,
              frf.refund_amount, frf.refund_method, frf.reason
       FROM fee_refunds frf
       INNER JOIN fee_receipts fr ON fr.id = frf.receipt_id
       INNER JOIN students st ON st.id = frf.student_id
       ORDER BY frf.refund_date DESC`
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  if (type === 'concession') {
    const [rows] = await pool.query(
      `SELECT fc.approved_at, st.student_id AS student_code, st.full_name AS student_name,
              fc.concession_type, fc.value_input, fc.calculated_amount, fc.reason,
              u.full_name AS approved_by
       FROM fee_concessions fc
       INNER JOIN students st ON st.id = fc.student_id
       INNER JOIN users u ON u.id = fc.approved_by
       ORDER BY fc.approved_at DESC`
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  // course / batch / method summary
  if (type === 'method') {
    const [rows] = await pool.query(
      `SELECT payment_method, COUNT(*) AS transactions, COALESCE(SUM(amount), 0) AS total_collected
       FROM fee_payments WHERE status = 'Completed' GROUP BY payment_method`
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  const [rows] = await pool.query(
    `SELECT c.name AS course_name, b.name AS batch_name,
            COUNT(sfa.id) AS accounts_count,
            COALESCE(SUM(sfa.net_payable), 0) AS net_demand,
            COALESCE(SUM(sfa.total_paid), 0) AS total_collected,
            COALESCE(SUM(sfa.remaining_balance), 0) AS remaining_balance
     FROM student_fee_accounts sfa
     INNER JOIN courses c ON c.id = sfa.course_id
     INNER JOIN batches b ON b.id = sfa.batch_id
     GROUP BY c.name, b.name
     ORDER BY c.name ASC, b.name ASC`
  );
  return { type, rows: rows as Array<Record<string, unknown>> };
}

imsFeesRouter.get(
  '/reports',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('reports.financial'),
  async (req, res, next) => {
    try {
      const result = await buildFeeReportRows(req.query);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

imsFeesRouter.get(
  '/export/excel',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('reports.financial'),
  async (req, res, next) => {
    try {
      const { type, rows } = await buildFeeReportRows(req.query);
      if (rows.length === 0) {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="tzp-fees-${type}.csv"`);
        res.send('\uFEFFNo records found\n');
        return;
      }
      const headers = Object.keys(rows[0]);
      const escapeCsv = (val: unknown) => {
        const s = val === null || val === undefined ? '' : String(val);
        return `"${s.replace(/"/g, '""')}"`;
      };
      const lines = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tzp-fees-${type}.csv"`);
      res.send('\uFEFF' + lines.join('\r\n'));
    } catch (err) {
      next(err);
    }
  }
);
