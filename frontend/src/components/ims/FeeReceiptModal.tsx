import { Printer, X } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';

export interface ReceiptViewData {
  receipt_number: string;
  status: 'Issued' | 'Cancelled';
  cancelled_reason?: string | null;
  student_code: string;
  student_name: string;
  father_guardian_name?: string | null;
  course_name: string;
  batch_name: string;
  payment_date: string;
  amount_received: string | number;
  previous_balance: string | number;
  remaining_balance: string | number;
  payment_method: string;
  transaction_ref?: string | null;
  issued_by_name?: string | null;
}

export function FeeReceiptModal({
  receipt,
  institute,
  onClose,
}: {
  receipt: ReceiptViewData;
  institute?: {
    institute_name?: string;
    address?: string;
    phone_number?: string;
    email?: string;
  } | null;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <h3 className="text-sm font-extrabold text-[#101C3A]">Official Fee Receipt</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F47721] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 text-xs text-[#101C3A]">
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-[#101C3A] pb-4">
            <div>
              <TzpLogo />
              <p className="mt-2 text-[11px] text-slate-600 max-w-xs">
                {institute?.address || 'Sherpur, Near Bank of Baroda, Muzaffarpur, Bihar, India'}
              </p>
              <p className="text-[11px] text-slate-600">
                Phone: {institute?.phone_number || '8581897198'} •{' '}
                {institute?.email || 'techzenpathshala@gmail.com'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase text-slate-500">Receipt No.</p>
              <p className="font-mono text-sm font-extrabold text-[#F47721]">
                {receipt.receipt_number}
              </p>
              <span
                className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                  receipt.status === 'Issued'
                    ? 'bg-[#16A36A]/15 text-[#16A36A]'
                    : 'bg-[#DC3545]/15 text-[#DC3545]'
                }`}
              >
                {receipt.status}
              </span>
            </div>
          </div>

          {receipt.status === 'Cancelled' && (
            <div className="rounded-xl border border-[#DC3545] bg-red-50 p-3 text-[#DC3545] font-bold">
              CANCELLED RECEIPT — Reason: {receipt.cancelled_reason || 'Cancelled by Admin'}
            </div>
          )}

          {/* Student & Payment Details */}
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
            <div>
              <p className="text-slate-500">Student Name</p>
              <p className="font-extrabold text-sm">{receipt.student_name}</p>
              <p className="font-mono text-[11px] text-[#F47721] font-bold">{receipt.student_code}</p>
            </div>
            <div>
              <p className="text-slate-500">Course &amp; Batch</p>
              <p className="font-bold">{receipt.course_name}</p>
              <p className="text-[11px] text-slate-600">{receipt.batch_name}</p>
            </div>
            <div>
              <p className="text-slate-500">Payment Date</p>
              <p className="font-bold">{String(receipt.payment_date).slice(0, 10)}</p>
            </div>
            <div>
              <p className="text-slate-500">Payment Method</p>
              <p className="font-bold">
                {receipt.payment_method}
                {receipt.transaction_ref ? ` (Ref: ${receipt.transaction_ref})` : ''}
              </p>
            </div>
          </div>

          {/* Financial Summary */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-2.5 text-slate-600">Previous Balance</td>
                  <td className="px-4 py-2.5 text-right font-bold">
                    ₹{Number(receipt.previous_balance).toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr className="bg-[#FFF8EB]">
                  <td className="px-4 py-2.5 font-extrabold text-[#101C3A]">Amount Received</td>
                  <td className="px-4 py-2.5 text-right font-extrabold text-base text-[#16A36A]">
                    ₹{Number(receipt.amount_received).toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-[#101C3A]">Remaining Balance</td>
                  <td className="px-4 py-2.5 text-right font-extrabold text-[#F47721]">
                    ₹{Number(receipt.remaining_balance).toLocaleString('en-IN')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Footer Signature */}
          <div className="pt-6 flex items-end justify-between text-[11px] text-slate-500">
            <div>
              <p>Issued By: {receipt.issued_by_name || 'TZP Office'}</p>
              <p>Computer-generated official receipt.</p>
            </div>
            <div className="text-right">
              <div className="w-40 border-t border-slate-400 pt-1 font-bold text-[#101C3A]">
                Authorized Signature
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
