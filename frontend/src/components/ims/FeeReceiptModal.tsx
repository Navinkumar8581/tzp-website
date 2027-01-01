import { useState } from 'react';
import { Grid2x2, MessageCircle, Printer, X } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';
import { useSite } from '../../context/SiteContext';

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
    authorized_signature_name?: string | null;
    authorized_signature_url?: string | null;
  } | null;
  onClose: () => void;
}) {
  const [fourUp, setFourUp] = useState(false);
  const { contact } = useSite();
  const sigName =
    institute?.authorized_signature_name ||
    (contact as unknown as { authorized_signature_name?: string })?.authorized_signature_name ||
    'Authorized Signature';
  const sigUrl =
    institute?.authorized_signature_url ||
    (contact as unknown as { authorized_signature_url?: string })?.authorized_signature_url ||
    null;

  const shareReceiptOnWhatsApp = () => {
    const text = [
      `*Tech Zen पाठशाला (TZP) — Fee Receipt*`,
      `Receipt No: *${receipt.receipt_number}* (${receipt.status})`,
      `Student: *${receipt.student_name}* (${receipt.student_code})`,
      `Course: ${receipt.course_name} (${receipt.batch_name})`,
      `Amount Paid: *₹${Number(receipt.amount_received).toLocaleString('en-IN')}* (${receipt.payment_method})`,
      `Date: ${String(receipt.payment_date).slice(0, 10)}`,
      `Remaining Balance: *₹${Number(receipt.remaining_balance).toLocaleString('en-IN')}*`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const renderReceiptSlip = (compact: boolean, keyIdx?: number) => (
    <div
      key={keyIdx}
      className={`break-inside-avoid bg-white text-[#101C3A] ${
        compact
          ? 'rounded-xl border border-[#101C3A] p-3 space-y-2 text-[10px]'
          : 'p-6 space-y-5 text-xs'
      }`}
    >
      {/* Header */}
      <div className={`flex items-start justify-between border-b-2 border-[#101C3A] ${compact ? 'pb-2' : 'pb-4'}`}>
        <div>
          <div className={compact ? 'scale-75 origin-top-left -mb-2' : ''}>
            <TzpLogo />
          </div>
          <p className={`text-slate-600 ${compact ? 'mt-1 text-[9px]' : 'mt-2 text-[11px] max-w-xs'}`}>
            {institute?.address || 'Sherpur, Near Bank of Baroda, Muzaffarpur, Bihar, India'}
          </p>
          <p className={`text-slate-600 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>
            Phone: {institute?.phone_number || '8581897198'} • {institute?.email || 'techzenpathshala@gmail.com'}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[9px] font-bold uppercase text-slate-500">Receipt No.</p>
          <p className={`font-mono font-extrabold text-[#F47721] ${compact ? 'text-[11px]' : 'text-sm'}`}>
            {receipt.receipt_number}
          </p>
          <span
            className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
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
        <div className="rounded-lg border border-[#DC3545] bg-red-50 p-2 text-[#DC3545] font-bold text-[10px]">
          CANCELLED RECEIPT — Reason: {receipt.cancelled_reason || 'Cancelled by Admin'}
        </div>
      )}

      {/* Student & Payment Details */}
      <div className={`grid grid-cols-2 gap-2 rounded-lg bg-slate-50 border border-slate-200 ${compact ? 'p-2' : 'p-4 gap-3 rounded-xl'}`}>
        <div>
          <p className="text-slate-500">Student Name</p>
          <p className={`font-extrabold ${compact ? 'text-[11px]' : 'text-sm'}`}>{receipt.student_name}</p>
          <p className="font-mono text-[10px] text-[#F47721] font-bold">{receipt.student_code}</p>
        </div>
        <div>
          <p className="text-slate-500">Course &amp; Batch</p>
          <p className="font-bold truncate">{receipt.course_name}</p>
          <p className="text-[10px] text-slate-600 truncate">{receipt.batch_name}</p>
        </div>
        <div>
          <p className="text-slate-500">Payment Date</p>
          <p className="font-bold">{String(receipt.payment_date).slice(0, 10)}</p>
        </div>
        <div>
          <p className="text-slate-500">Payment Method</p>
          <p className="font-bold">
            {receipt.payment_method}
            {receipt.transaction_ref ? ` (${receipt.transaction_ref})` : ''}
          </p>
        </div>
      </div>

      {/* Financial Summary */}
      <div className="rounded-lg border border-slate-200 overflow-hidden">
        <table className="w-full text-left">
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className={compact ? 'px-2.5 py-1 text-slate-600' : 'px-4 py-2.5 text-slate-600'}>Previous Balance</td>
              <td className={`${compact ? 'px-2.5 py-1' : 'px-4 py-2.5'} text-right font-bold`}>
                ₹{Number(receipt.previous_balance).toLocaleString('en-IN')}
              </td>
            </tr>
            <tr className="bg-[#FFF8EB]">
              <td className={`${compact ? 'px-2.5 py-1' : 'px-4 py-2.5'} font-extrabold text-[#101C3A]`}>Amount Received</td>
              <td className={`${compact ? 'px-2.5 py-1 text-xs' : 'px-4 py-2.5 text-base'} text-right font-extrabold text-[#16A36A]`}>
                ₹{Number(receipt.amount_received).toLocaleString('en-IN')}
              </td>
            </tr>
            <tr>
              <td className={`${compact ? 'px-2.5 py-1' : 'px-4 py-2.5'} font-bold text-[#101C3A]`}>Remaining Balance</td>
              <td className={`${compact ? 'px-2.5 py-1' : 'px-4 py-2.5'} text-right font-extrabold text-[#F47721]`}>
                ₹{Number(receipt.remaining_balance).toLocaleString('en-IN')}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="flex items-end justify-between pt-1 text-[9px] text-slate-500">
        <span>Issued by: {receipt.issued_by_name || 'TZP Office'}</span>
        <div className="text-right">
          {sigUrl && <img src={sigUrl} alt={sigName} className="h-7 object-contain ml-auto mb-0.5" />}
          <span className="font-bold text-[#101C3A] border-t border-slate-300 pt-0.5 inline-block">{sigName}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="ims-print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
      <div
        className={`w-full max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden print:max-w-none print:max-h-none print:rounded-none print:shadow-none print:overflow-visible ${
          fourUp ? 'max-w-4xl' : 'max-w-xl'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 print:hidden">
          <h3 className="text-sm font-extrabold text-[#101C3A]">Official Fee Receipt</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFourUp((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                fourUp
                  ? 'border-[#101C3A] bg-[#101C3A] text-[#FFC928]'
                  : 'border-slate-300 bg-white text-[#101C3A]'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              {fourUp ? '4-per-Page (Active)' : '4-per-Page Layout'}
            </button>
            <button
              type="button"
              onClick={shareReceiptOnWhatsApp}
              className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F47721] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto print:overflow-visible">
          {fourUp ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 print:p-0">
              {[0, 1, 2, 3].map((idx) => renderReceiptSlip(true, idx))}
            </div>
          ) : (
            renderReceiptSlip(false)
          )}
        </div>
      </div>
    </div>
  );
}
