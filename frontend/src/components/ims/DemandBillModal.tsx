import { MessageCircle, Printer, X } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';
import { useSite } from '../../context/SiteContext';

export interface DemandBillAccount {
  id: number;
  student_code: string;
  student_name: string;
  mobile: string;
  course_name: string;
  batch_name: string;
  gross_fee: string;
  concession_amount: string;
  net_payable: string;
  total_paid: string;
  remaining_balance: string;
  status: string;
}

export function DemandBillModal({
  accounts,
  onClose,
}: {
  accounts: DemandBillAccount[];
  onClose: () => void;
}) {
  const billDate = new Date().toISOString().slice(0, 10);
  const { contact } = useSite();
  const sigName =
    (contact as unknown as { authorized_signature_name?: string })?.authorized_signature_name ||
    'Accountant / Admin';
  const sigUrl =
    (contact as unknown as { authorized_signature_url?: string })?.authorized_signature_url ||
    null;

  const shareDueReminder = (acc: DemandBillAccount) => {
    const cleanPhone = String(acc.mobile || '').replace(/\D/g, '');
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const text = [
      `*Tech Zen पाठशाला (TZP) — Fee Due Reminder*`,
      `Dear Parent/Student (${acc.student_name} • ${acc.student_code}),`,
      `Course: ${acc.course_name} (${acc.batch_name})`,
      `Total Fee: ₹${Number(acc.net_payable).toLocaleString('en-IN')}`,
      `Paid: ₹${Number(acc.total_paid).toLocaleString('en-IN')}`,
      `*Pending Due: ₹${Number(acc.remaining_balance).toLocaleString('en-IN')}*`,
      `Please submit the pending fee at the earliest. Thank you!`,
    ].join('\n');
    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div className="ims-print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden print:max-w-none print:max-h-none print:rounded-none print:shadow-none print:overflow-visible">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <div>
            <h3 className="text-sm font-extrabold text-[#101C3A]">
              Bulk Fee Demand Bills ({accounts.length} {accounts.length === 1 ? 'Bill' : 'Bills'})
            </h3>
            <p className="text-[11px] text-slate-500">
              Formatted 4 bills per A4 page (2×2 grid) for fast printing and distribution.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F47721] hover:bg-[#D94506] px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-slate-100 print:bg-white print:p-0 print:overflow-visible">
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="break-inside-avoid rounded-xl border border-[#101C3A] bg-white p-3 text-[10px] text-[#101C3A] space-y-2"
              >
                <div className="flex items-start justify-between border-b-2 border-[#101C3A] pb-2">
                  <div>
                    <div className="scale-75 origin-top-left -mb-2">
                      <TzpLogo />
                    </div>
                    <p className="mt-1 text-[9px] text-slate-600">
                      Sherpur, Near Bank of Baroda, Muzaffarpur, Bihar
                    </p>
                    <p className="text-[9px] text-slate-600">Mob: 8581897198</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-block rounded-full bg-[#101C3A] px-2 py-0.5 text-[9px] font-extrabold uppercase text-[#FFC928]">
                      Fee Demand Bill
                    </span>
                    <p className="mt-1 font-mono text-[9px] text-slate-500">Date: {billDate}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 border border-slate-200 p-2">
                  <div>
                    <p className="text-slate-500">Student</p>
                    <p className="font-extrabold text-[11px] truncate">{acc.student_name}</p>
                    <p className="font-mono text-[10px] text-[#F47721] font-bold">{acc.student_code}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Course &amp; Batch</p>
                    <p className="font-bold truncate">{acc.course_name}</p>
                    <p className="text-[9px] text-slate-600 truncate">{acc.batch_name}</p>
                  </div>
                </div>

                <table className="w-full text-left border border-slate-200">
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-2 py-1 text-slate-600">Net Payable Fee</td>
                      <td className="px-2 py-1 text-right font-bold">
                        ₹{Number(acc.net_payable).toLocaleString('en-IN')}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2 py-1 text-slate-600">Total Paid</td>
                      <td className="px-2 py-1 text-right font-bold text-[#16A36A]">
                        ₹{Number(acc.total_paid).toLocaleString('en-IN')}
                      </td>
                    </tr>
                    <tr className="bg-[#FFF8EB]">
                      <td className="px-2 py-1 font-extrabold text-[#101C3A]">Balance Due</td>
                      <td className="px-2 py-1 text-right font-extrabold text-xs text-[#F47721]">
                        ₹{Number(acc.remaining_balance).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="flex items-end justify-between text-[9px] text-slate-500 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span>Please clear pending dues on time.</span>
                    <button
                      type="button"
                      onClick={() => shareDueReminder(acc)}
                      className="print:hidden inline-flex items-center gap-0.5 rounded bg-[#16A36A] px-1.5 py-0.5 text-[9px] font-bold text-white cursor-pointer"
                    >
                      <MessageCircle className="h-2.5 w-2.5" />
                      WhatsApp Due
                    </button>
                  </div>
                  <div className="text-right">
                    {sigUrl && <img src={sigUrl} alt={sigName} className="h-5 object-contain ml-auto mb-0.5" />}
                    <span className="font-bold text-[#101C3A]">{sigName}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
