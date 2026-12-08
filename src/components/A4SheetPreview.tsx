import React, { useRef, useState } from 'react';
import { Download, Printer, Share2, CloudUpload } from 'lucide-react';
import { ManpowerMember, OrgSettings, ProgramSession } from '../types/domain';
import { formatBnDate, toBnNum } from '../utils/bengali';
import { downloadA4PdfFromElement, generateA4PdfBlob, shareDocumentOrText } from '../services/pdfAndExport';

interface A4SheetPreviewProps {
  title: string;
  subtitle: string;
  members?: ManpowerMember[];
  program?: ProgramSession;
  settings: OrgSettings;
  onSaveToDrive?: (pdfBlob: Blob, fileName: string) => Promise<void>;
  onToast?: (msg: string) => void;
}

export const A4SheetPreview: React.FC<A4SheetPreviewProps> = ({
  title,
  subtitle,
  members,
  program,
  settings,
  onSaveToDrive,
  onToast,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);

  const fileNameBase = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}`;

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setBusy(true);
    try {
      await downloadA4PdfFromElement(sheetRef.current, `${fileNameBase}.pdf`);
      onToast?.('A4 PDF সফলভাবে ডাউনলোড হয়েছে।');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'PDF তৈরিতে সমস্যা হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    if (!sheetRef.current) return;
    setBusy(true);
    try {
      const pdfBlob = await generateA4PdfBlob(sheetRef.current);
      const summary = program
        ? `${settings.orgName} - ${program.title} (${program.date}) · উপস্থিত: ${toBnNum(program.presentCount)}/${toBnNum(program.totalCount)}`
        : `${settings.orgName} - ${title} · মোট জনশক্তি: ${toBnNum(members?.length || 0)} জন`;
      const res = await shareDocumentOrText(title, summary, pdfBlob, `${fileNameBase}.pdf`);
      onToast?.(res === 'shared' ? 'শেয়ার সম্পন্ন হয়েছে।' : 'তথ্য ক্লিপবোর্ডে কপি হয়েছে।');
    } catch {
      onToast?.('শেয়ার করতে সমস্যা হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  const handleDriveUpload = async () => {
    if (!sheetRef.current || !onSaveToDrive) return;
    setBusy(true);
    try {
      const pdfBlob = await generateA4PdfBlob(sheetRef.current);
      await onSaveToDrive(pdfBlob, `${fileNameBase}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">A4 সাইজ (২১০×২৯৭ মিমি) প্রিন্ট ও পিডিএফ প্রিভিউ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-semibold min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            <span>{busy ? 'প্রস্তুত হচ্ছে...' : 'PDF ডাউনলোড'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Printer className="w-4 h-4" />
            <span>প্রিন্ট</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Share2 className="w-4 h-4" />
            <span>শেয়ার</span>
          </button>
          {onSaveToDrive && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDriveUpload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-2 text-xs font-semibold hover:opacity-90 min-h-[40px]"
            >
              <CloudUpload className="w-4 h-4" />
              <span>Google Drive-এ সেভ</span>
            </button>
          )}
        </div>
      </div>

      <div className="a4-preview-wrapper print-only-container rounded-xl bg-slate-200/70 dark:bg-slate-900/60 p-2 sm:p-4">
        <div
          ref={sheetRef}
          className="a4-sheet rounded-sm shadow-md border border-slate-200 flex flex-col justify-between"
        >
          <div>
            {/* Masthead */}
            <div className="flex items-center justify-between gap-4 border-b-2 border-emerald-800 pb-3 mb-4">
              <div className="flex items-center gap-3">
                {settings.logoDataUrl ? (
                  <img src={settings.logoDataUrl} alt="সংগঠনের লোগো" className="w-14 h-14 object-contain rounded-lg" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-emerald-800 text-white flex items-center justify-center font-display text-2xl font-bold shrink-0">
                    জ
                  </div>
                )}
                <div>
                  <h1 className="text-xl font-bold text-emerald-900 leading-tight">{settings.orgName}</h1>
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">{settings.locationName}</p>
                </div>
              </div>
              <div className="text-right text-xs text-slate-700">
                <div className="font-bold text-sm text-slate-900">{title}</div>
                <div>{subtitle}</div>
                <div className="tabular-nums text-[11px] text-slate-500 mt-0.5">
                  প্রকাশের তারিখ: {formatBnDate(new Date().toISOString())}
                </div>
              </div>
            </div>

            {/* Content Table: Manpower or Attendance */}
            {members && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 bg-emerald-50/80 border border-emerald-200 rounded-lg px-3 py-2 mb-3">
                  <span>মোট জনশক্তি: <strong className="tabular-nums">{toBnNum(members.length)} জন</strong></span>
                  <span>রুকন: <strong className="tabular-nums">{toBnNum(members.filter((m) => m.rank === 'রুকন (সদস্য)').length)}</strong></span>
                  <span>রুকন প্রার্থী: <strong className="tabular-nums">{toBnNum(members.filter((m) => m.rank === 'রুকন প্রার্থী').length)}</strong></span>
                  <span>কর্মী ও অগ্রসর: <strong className="tabular-nums">{toBnNum(members.filter((m) => m.rank === 'কর্মী' || m.rank === 'অগ্রসর কর্মী').length)}</strong></span>
                  <span>সহযোগী ও শুভাকাঙ্খী: <strong className="tabular-nums">{toBnNum(members.filter((m) => m.rank === 'সহযোগী সদস্য' || m.rank === 'শুভাকাঙ্খী').length)}</strong></span>
                </div>

                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-emerald-900 text-white">
                      <th className="border border-emerald-900 px-2 py-1.5 text-center w-10">ক্রম</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">নাম ও অভিভাবক</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">জনশক্তির মান</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">সেকশন ও পদবি</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">ইউনিয়ন ও ওয়ার্ড</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">মোবাইল</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="border border-slate-300 px-3 py-6 text-center text-slate-500">
                          এই শাখায় এখনো কোনো জনশক্তি এন্ট্রি করা হয়নি।
                        </td>
                      </tr>
                    ) : (
                      members.map((m, idx) => (
                        <tr key={m.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                          <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{toBnNum(idx + 1)}</td>
                          <td className="border border-slate-300 px-2 py-1.5">
                            <div className="font-semibold text-slate-900">{m.name}</div>
                            {m.guardianName && <div className="text-[10px] text-slate-500">{m.guardianName}</div>}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 font-medium">{m.rank}</td>
                          <td className="border border-slate-300 px-2 py-1.5">
                            <div>{m.section}</div>
                            {m.designation && <div className="text-[10px] text-slate-500">{m.designation}</div>}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5">
                            {m.union}{m.ward ? ` (${m.ward})` : ''}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] tabular-nums">{m.phone || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </>
            )}

            {program && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 mb-3">
                  <div>প্রোগ্রাম: <strong>{program.programType === 'অন্যান্য' && program.customTypeName ? program.customTypeName : program.programType}</strong></div>
                  <div>তারিখ: <strong className="tabular-nums">{formatBnDate(program.date)}</strong></div>
                  <div>স্থান: <strong>{program.venue || '—'}</strong></div>
                  <div>উপস্থিতি: <strong className="tabular-nums">{toBnNum(program.presentCount)} / {toBnNum(program.totalCount)}</strong></div>
                </div>

                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-emerald-900 text-white">
                      <th className="border border-emerald-900 px-2 py-1.5 text-center w-10">ক্রম</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">নাম</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">মান</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">শাখা / ওয়ার্ড</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-left">মোবাইল</th>
                      <th className="border border-emerald-900 px-2 py-1.5 text-center">হাজিরা</th>
                    </tr>
                  </thead>
                  <tbody>
                    {program.records.map((r, idx) => (
                      <tr key={r.memberId} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{toBnNum(idx + 1)}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-semibold">{r.memberName}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{r.rank}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{r.union}{r.ward ? ` (${r.ward})` : ''}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] tabular-nums">{r.phone || '—'}</td>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                          {r.status === 'present' ? 'উপস্থিত' : r.status === 'excused' ? 'ছুটি' : 'অনুপস্থিত'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {program.summaryNotes && (
                  <div className="mt-3 text-xs border border-slate-200 rounded-lg p-2.5 bg-slate-50">
                    <strong>কার্যবিবরণী ও মন্তব্য:</strong> {program.summaryNotes}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Signatures Footer */}
          <div className="mt-10 pt-4 flex items-end justify-between gap-8">
            <div className="w-5/12 text-center">
              {settings.secretarySignatureDataUrl ? (
                <img src={settings.secretarySignatureDataUrl} alt="সেক্রেটারির স্বাক্ষর" className="h-12 mx-auto object-contain mb-1" />
              ) : (
                <div className="h-12" />
              )}
              <div className="border-t border-slate-700 pt-1 text-xs">
                <div className="font-bold text-slate-900">{settings.secretaryName}</div>
                <div className="text-[11px] text-slate-600">{settings.secretaryTitle}</div>
              </div>
            </div>

            <div className="w-5/12 text-center">
              {settings.amirSignatureDataUrl ? (
                <img src={settings.amirSignatureDataUrl} alt="আমীরের স্বাক্ষর" className="h-12 mx-auto object-contain mb-1" />
              ) : (
                <div className="h-12" />
              )}
              <div className="border-t border-slate-700 pt-1 text-xs">
                <div className="font-bold text-slate-900">{settings.amirName}</div>
                <div className="text-[11px] text-slate-600">{settings.amirTitle}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
