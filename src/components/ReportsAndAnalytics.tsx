import React, { useMemo, useRef, useState } from 'react';
import { Archive, Download, BarChart3, Trash2, CheckCircle } from 'lucide-react';
import {
  ArchivedReport,
  AuthUser,
  MANPOWER_RANKS,
  ManpowerMember,
  OrgSettings,
  PROGRAM_TYPES,
  ProgramSession,
  UNIONS,
} from '../types/domain';
import { formatBnDate, toBnNum } from '../utils/bengali';
import { downloadA4PdfFromElement } from '../services/pdfAndExport';

interface ReportsAndAnalyticsProps {
  members: ManpowerMember[];
  programs: ProgramSession[];
  reports: ArchivedReport[];
  currentUser: AuthUser;
  settings: OrgSettings;
  onArchiveReport: (payload: Partial<ArchivedReport>) => Promise<ArchivedReport>;
  onDeleteReport: (id: string) => Promise<void>;
  onSaveReportPdfToDrive?: (pdfBlob: Blob, fileName: string) => Promise<{ id: string; webViewLink?: string } | null>;
  onToast: (msg: string) => void;
}

export const ReportsAndAnalytics: React.FC<ReportsAndAnalyticsProps> = ({
  members,
  programs,
  reports,
  currentUser,
  settings,
  onArchiveReport,
  onDeleteReport,
  onSaveReportPdfToDrive,
  onToast,
}) => {
  const [selectedProgramType, setSelectedProgramType] = useState<string>('সকল প্রোগ্রাম');
  const [selectedBranch, setSelectedBranch] = useState<string>('সকল শাখা');
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [reportTitle, setReportTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [autoDownloadPdf, setAutoDownloadPdf] = useState(true);
  const [busy, setBusy] = useState(false);

  const reportSheetRef = useRef<HTMLDivElement | null>(null);
  const canWrite = currentUser.role !== 'viewer';

  const scopedMembers = useMemo(() => {
    if (selectedBranch === 'সকল শাখা') return members;
    if (selectedBranch === 'মহিলা বিভাগ') return members.filter((m) => m.department === 'মহিলা বিভাগ');
    return members.filter((m) => m.union === selectedBranch);
  }, [members, selectedBranch]);

  const scopedPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (selectedProgramType !== 'সকল প্রোগ্রাম' && p.programType !== selectedProgramType) return false;
      if (selectedBranch !== 'সকল শাখা') {
        if (selectedBranch === 'মহিলা বিভাগ' && p.branchScope !== 'মহিলা বিভাগ') return false;
        if (selectedBranch !== 'মহিলা বিভাগ' && p.union !== selectedBranch) return false;
      }
      if (dateFrom && p.date < dateFrom) return false;
      if (dateTo && p.date > dateTo) return false;
      return true;
    });
  }, [programs, selectedProgramType, selectedBranch, dateFrom, dateTo]);

  const metrics = useMemo(() => {
    const presentTotal = scopedPrograms.reduce((acc, p) => acc + p.presentCount, 0);
    const totalSlots = scopedPrograms.reduce((acc, p) => acc + p.totalCount, 0);
    const absentTotal = scopedPrograms.reduce((acc, p) => acc + p.absentCount, 0);
    const avgAttendanceRate = totalSlots > 0 ? Math.round((presentTotal / totalSlots) * 100) : 0;
    return {
      totalMembers: scopedMembers.length,
      totalPrograms: scopedPrograms.length,
      avgAttendanceRate,
      presentTotal,
      absentTotal,
    };
  }, [scopedMembers, scopedPrograms]);

  const rankDistribution = useMemo(() => {
    const maxCount = Math.max(
      1,
      ...MANPOWER_RANKS.map((r) => scopedMembers.filter((m) => m.rank === r).length)
    );
    return MANPOWER_RANKS.map((rank) => {
      const count = scopedMembers.filter((m) => m.rank === rank).length;
      return { rank, count, pct: Math.round((count / maxCount) * 100) };
    });
  }, [scopedMembers]);

  const unionDistribution = useMemo(() => {
    const maxCount = Math.max(
      1,
      ...UNIONS.map((u) => members.filter((m) => m.union === u).length)
    );
    return UNIONS.map((union) => {
      const count = members.filter((m) => m.union === union).length;
      return { union, count, pct: Math.round((count / maxCount) * 100) };
    });
  }, [members]);

  const handleArchiveAndPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const finalTitle =
        reportTitle.trim() ||
        `${selectedBranch} — ${selectedProgramType} প্রতিবেদন (${formatBnDate(dateTo)})`;

      let driveInfo: { id: string; webViewLink?: string } | null = null;
      if (reportSheetRef.current) {
        if (autoDownloadPdf) {
          const blob = await downloadA4PdfFromElement(
            reportSheetRef.current,
            `রিপোর্ট_${finalTitle.replace(/\s+/g, '_')}.pdf`
          );
          if (onSaveReportPdfToDrive) {
            driveInfo = await onSaveReportPdfToDrive(blob, `রিপোর্ট_${finalTitle.replace(/\s+/g, '_')}.pdf`);
          }
        }
      }

      await onArchiveReport({
        title: finalTitle,
        reportType: 'program_report',
        programType: selectedProgramType as ArchivedReport['programType'],
        branchLabel: selectedBranch,
        dateFrom,
        dateTo,
        stats: metrics,
        notes,
        driveFileId: driveInfo?.id,
        driveWebViewLink: driveInfo?.webViewLink,
      });

      setReportTitle('');
      setNotes('');
      onToast('রিপোর্ট আর্কাইভে সংরক্ষিত হয়েছে ও অটো PDF ভার্সন তৈরি হয়েছে।');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'রিপোর্ট তৈরিতে সমস্যা হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Report Builder Bar */}
      <form
        onSubmit={handleArchiveAndPdf}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-700" />
              <span>রিপোর্ট জেনারেটর, গ্রাফিক্যাল বিশ্লেষণ ও আর্কাইভ</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              প্রোগ্রামের ধরন ও শাখা নির্বাচন করে গ্রাফিক্যাল রিপোর্ট দেখুন এবং অটোমেটিক PDF সহ আর্কাইভ করুন
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoDownloadPdf}
              onChange={(e) => setAutoDownloadPdf(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>আর্কাইভের সাথে অটো PDF তৈরি করুন</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              প্রোগ্রামের ধরন
            </label>
            <select
              value={selectedProgramType}
              onChange={(e) => setSelectedProgramType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white min-h-[40px]"
            >
              <option value="সকল প্রোগ্রাম">সকল প্রোগ্রাম</option>
              {PROGRAM_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              শাখা / বিভাগ
            </label>
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white min-h-[40px]"
            >
              <option value="সকল শাখা">সকল শাখা (উপজেলা)</option>
              <option value="মহিলা বিভাগ">মহিলা বিভাগ</option>
              {UNIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              শুরুর তারিখ
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              শেষ তারিখ
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <input
            type="text"
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="রিপোর্টের শিরোনাম (খালি রাখলে স্বয়ংক্রিয়ভাবে তৈরি হবে)"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="রিপোর্ট সংক্রান্ত বিশেষ পর্যবেক্ষণ বা মন্তব্য..."
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
          />
          {canWrite && (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px]"
            >
              <Archive className="w-4 h-4" />
              <span>{busy ? 'আর্কাইভ ও PDF তৈরি হচ্ছে...' : 'রিপোর্ট আর্কাইভ ও অটো PDF তৈরি'}</span>
            </button>
          )}
        </div>
      </form>

      {/* Graphical Charts & Printable A4 Report Preview */}
      <div
        ref={reportSheetRef}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {settings.orgName} — {settings.locationName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedBranch} · {selectedProgramType} ({formatBnDate(dateFrom)} — {formatBnDate(dateTo)})
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!reportSheetRef.current) return;
              await downloadA4PdfFromElement(reportSheetRef.current, `গ্রাফিক্যাল_রিপোর্ট_${dateTo}.pdf`);
              onToast('রিপোর্ট PDF ডাউনলোড হয়েছে।');
            }}
            className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>এই রিপোর্ট PDF ডাউনলোড</span>
          </button>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">নির্বাচিত জনশক্তি</div>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {toBnNum(metrics.totalMembers)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">মোট প্রোগ্রাম</div>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {toBnNum(metrics.totalPrograms)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">গড় উপস্থিতির হার</div>
            <div className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {toBnNum(metrics.avgAttendanceRate)}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">মোট উপস্থিতি</div>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {toBnNum(metrics.presentTotal)}
            </div>
          </div>
        </div>

        {/* Graphical Bar Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              জনশক্তির মান অনুযায়ী গ্রাফ
            </h4>
            <div className="space-y-2.5">
              {rankDistribution.map((item) => (
                <div key={item.rank} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{item.rank}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {toBnNum(item.count)} জন
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              শাখা ও ইউনিয়ন ভিত্তিক জনশক্তি তুলনামূলক গ্রাফ
            </h4>
            <div className="space-y-2.5">
              {unionDistribution.map((item) => (
                <div key={item.union} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{item.union}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {toBnNum(item.count)} জন
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-600 transition-all duration-300"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Program Attendance Trend Bars */}
        {scopedPrograms.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              সাম্প্রতিক প্রোগ্রাম উপস্থিতি হার (%)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {scopedPrograms.slice(0, 6).map((p) => {
                const pct = p.totalCount > 0 ? Math.round((p.presentCount / p.totalCount) * 100) : 0;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between"
                  >
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate" title={p.title}>
                      {p.title}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{formatBnDate(p.date)}</div>
                    <div className="mt-3 h-16 flex items-end gap-1">
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-md h-full flex items-end overflow-hidden">
                        <div
                          className="w-full bg-emerald-600 rounded-md"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <div className="mt-1.5 text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                      {toBnNum(pct)}% ({toBnNum(p.presentCount)}/{toBnNum(p.totalCount)})
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Archived Reports List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            আর্কাইভকৃত প্রতিবেদনসমূহ ({toBnNum(reports.length)})
          </h3>
        </div>
        {reports.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            এখনো কোনো প্রতিবেদন আর্কাইভ করা হয়নি। উপরের বাটনে ক্লিক করে প্রথম রিপোর্ট আর্কাইভ করুন।
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reports.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{r.title}</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {r.branchLabel} · প্রোগ্রাম: {toBnNum(r.stats.totalPrograms)} · গড় উপস্থিতি:{' '}
                    {toBnNum(r.stats.avgAttendanceRate)}% · সংরক্ষণ: {formatBnDate(r.createdAt)}
                  </div>
                  {r.notes && <div className="text-xs text-slate-600 dark:text-slate-300">{r.notes}</div>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {r.driveWebViewLink && (
                    <a
                      href={r.driveWebViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Drive-এ দেখুন
                    </a>
                  )}
                  {(currentUser.role === 'super_admin' || currentUser.role === 'upazila_secretary') && (
                    <button
                      type="button"
                      onClick={() => onDeleteReport(r.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
