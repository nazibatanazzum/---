import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Plus,
  Send,
  FileText,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  AuthUser,
  ManpowerMember,
  OrgSettings,
  PROGRAM_TYPES,
  ProgramSession,
  ProgramType,
  UNIONS,
  WARDS,
} from '../types/domain';
import { formatBnDate, toBnNum } from '../utils/bengali';
import { exportProgramAttendanceCsv } from '../services/pdfAndExport';
import { A4SheetPreview } from './A4SheetPreview';

interface AttendanceManagerProps {
  members: ManpowerMember[];
  programs: ProgramSession[];
  currentUser: AuthUser;
  settings: OrgSettings;
  onCreateProgram: (payload: Partial<ProgramSession>) => Promise<ProgramSession>;
  onUpdateProgram: (id: string, payload: Partial<ProgramSession>) => Promise<ProgramSession>;
  onDeleteProgram: (id: string) => Promise<void>;
  onSaveA4ToDrive?: (pdfBlob: Blob, fileName: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const AttendanceManager: React.FC<AttendanceManagerProps> = ({
  members,
  programs,
  currentUser,
  settings,
  onCreateProgram,
  onUpdateProgram,
  onDeleteProgram,
  onSaveA4ToDrive,
  onToast,
}) => {
  const [creating, setCreating] = useState(false);
  const [activeProgramId, setActiveProgramId] = useState<string>(programs[0]?.id || '');
  const [showA4, setShowA4] = useState(false);

  // New program form
  const [programType, setProgramType] = useState<ProgramType>('কর্মী বৈঠক');
  const [customTypeName, setCustomTypeName] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('16:00');
  const [venue, setVenue] = useState('কালিগঞ্জ উপজেলা কার্যালয়');
  const [branchScope, setBranchScope] = useState<ProgramSession['branchScope']>('উপজেলা');
  const [union, setUnion] = useState<string>(currentUser.assignedUnion || 'বাহাদুরসাদী');
  const [ward, setWard] = useState<string>(currentUser.assignedWard || '');
  const [summaryNotes, setSummaryNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const canWrite = currentUser.role !== 'viewer';
  const activeProgram = useMemo(
    () => programs.find((p) => p.id === activeProgramId) || programs[0] || null,
    [programs, activeProgramId]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const scopedMembers = members.filter((m) => {
        if (branchScope === 'মহিলা বিভাগ') return m.department === 'মহিলা বিভাগ';
        if (branchScope === 'ইউনিয়ন') return m.union === union;
        if (branchScope === 'ওয়ার্ড') return m.union === union && (!ward || m.ward === ward);
        return true;
      });

      const initialRecords: AttendanceRecord[] = scopedMembers.map((m) => ({
        memberId: m.id,
        memberName: m.name,
        rank: m.rank,
        union: m.union,
        ward: m.ward,
        phone: m.phone,
        status: 'absent',
      }));

      const created = await onCreateProgram({
        title: title.trim() || (programType === 'অন্যান্য' && customTypeName ? customTypeName : programType),
        programType,
        customTypeName,
        date,
        time,
        venue,
        branchScope,
        union: branchScope === 'উপজেলা' ? 'উপজেলা কেন্দ্র' : (union as ProgramSession['union']),
        ward: branchScope === 'ওয়ার্ড' ? (ward as ProgramSession['ward']) : '',
        records: initialRecords,
        summaryNotes,
      });

      setActiveProgramId(created.id);
      setCreating(false);
      setTitle('');
      setSummaryNotes('');
      onToast('নতুন প্রোগ্রাম ও হাজিরা শিট তৈরি হয়েছে।');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'প্রোগ্রাম তৈরি ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  const setMemberStatus = async (memberId: string, status: AttendanceStatus) => {
    if (!activeProgram || !canWrite) return;
    const nextRecords = activeProgram.records.map((r) =>
      r.memberId === memberId ? { ...r, status } : r
    );
    await onUpdateProgram(activeProgram.id, { records: nextRecords });
  };

  const markAll = async (status: AttendanceStatus) => {
    if (!activeProgram || !canWrite) return;
    const nextRecords = activeProgram.records.map((r) => ({ ...r, status }));
    await onUpdateProgram(activeProgram.id, { records: nextRecords });
    onToast('সকল সদস্যের হাজিরা হালনাগাদ হয়েছে।');
  };

  const handleSubmitToUpazila = async () => {
    if (!activeProgram || !canWrite) return;
    await onUpdateProgram(activeProgram.id, { submittedToUpazila: true });
    onToast('উপস্থিতি তালিকা সফলভাবে উপজেলায় প্রেরণ করা হয়েছে।');
  };

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            প্রোগ্রাম ও তারিখভিত্তিক হাজিরা শিট
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            কর্মী বৈঠক, রুকন বৈঠক, গণ মিছিলসহ ১৩টি প্রোগ্রামের হাজিরা ও উপজেলায় প্রেরণ
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => {
              setCreating((c) => !c);
              setShowA4(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? 'ফর্ম বন্ধ করুন' : 'নতুন প্রোগ্রাম তৈরি'}</span>
          </button>
        )}
      </div>

      {/* Create Program Form */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-400">
            নতুন প্রোগ্রাম ও হাজিরা শিট সেটআপ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                প্রোগ্রামের ধরন *
              </label>
              <select
                value={programType}
                onChange={(e) => setProgramType(e.target.value as ProgramType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                {PROGRAM_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>

            {programType === 'অন্যান্য' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  অন্যান্য প্রোগ্রামের নাম *
                </label>
                <input
                  type="text"
                  required
                  value={customTypeName}
                  onChange={(e) => setCustomTypeName(e.target.value)}
                  placeholder="প্রোগ্রামের ধরন লিখুন"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                শিরোনাম (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="উদা: মাসিক কর্মী বৈঠক - ডিসেম্বর"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                তারিখ ও সময়
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                শাখার পরিধি
              </label>
              <select
                value={branchScope}
                onChange={(e) => setBranchScope(e.target.value as ProgramSession['branchScope'])}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value="উপজেলা">উপজেলা (সকল)</option>
                <option value="ইউনিয়ন">ইউনিয়ন ভিত্তিক</option>
                <option value="ওয়ার্ড">ওয়ার্ড ভিত্তিক</option>
                <option value="মহিলা বিভাগ">মহিলা বিভাগ</option>
              </select>
            </div>

            {(branchScope === 'ইউনিয়ন' || branchScope === 'ওয়ার্ড') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ইউনিয়ন নির্বাচন
                </label>
                <select
                  value={union}
                  onChange={(e) => setUnion(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {UNIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {branchScope === 'ওয়ার্ড' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ওয়ার্ড নির্বাচন
                </label>
                <select
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">সকল ওয়ার্ড</option>
                  {WARDS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                স্থান / ভেন্যু
              </label>
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              প্রোগ্রামের সংক্ষিপ্ত আলোচ্যসূচি / মন্তব্য
            </label>
            <textarea
              rows={2}
              value={summaryNotes}
              onChange={(e) => setSummaryNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[44px]"
            >
              {busy ? 'তৈরি হচ্ছে...' : 'হাজিরা শিট তৈরি করুন'}
            </button>
          </div>
        </form>
      )}

      {/* Program List & Active Sheet */}
      {programs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <CalendarCheck className="w-8 h-8 text-emerald-700 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            এখনো কোনো প্রোগ্রাম তৈরি করা হয়নি।
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            উপরের "নতুন প্রোগ্রাম তৈরি" বাটনে ক্লিক করে তারিখ অনুযায়ী হাজিরা শিট শুরু করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Program Selector */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/60 text-xs font-bold text-slate-600 dark:text-slate-400">
              প্রোগ্রামের তালিকা ({toBnNum(programs.length)})
            </div>
            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {programs.map((p) => {
                const selected = activeProgram?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setActiveProgramId(p.id);
                      setShowA4(false);
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      selected
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {p.title}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        {toBnNum(p.presentCount)}/{toBnNum(p.totalCount)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatBnDate(p.date)} · {p.union || p.branchScope}
                      {p.submittedToUpazila ? ' · উপজেলায় প্রেরিত' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Attendance Sheet or A4 Preview */}
          {activeProgram && (
            <div className="lg:col-span-8 space-y-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeProgram.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {activeProgram.programType} · {formatBnDate(activeProgram.date)} · {activeProgram.venue}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowA4((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{showA4 ? 'হাজিরা এডিট' : 'A4 শিট ও PDF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportProgramAttendanceCsv(activeProgram)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                    >
                      <Download className="w-4 h-4" />
                      <span>CSV</span>
                    </button>
                    {canWrite && !activeProgram.submittedToUpazila && (
                      <button
                        type="button"
                        onClick={handleSubmitToUpazila}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-semibold min-h-[40px]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>উপজেলায় প্রেরণ করুন</span>
                      </button>
                    )}
                    {(currentUser.role === 'super_admin' || currentUser.role === 'upazila_secretary') && (
                      <button
                        type="button"
                        onClick={() => onDeleteProgram(activeProgram.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="মুছুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Summary Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-4 tabular-nums">
                    <span>মোট: <strong>{toBnNum(activeProgram.totalCount)}</strong></span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      উপস্থিত: <strong>{toBnNum(activeProgram.presentCount)}</strong>
                    </span>
                    <span className="text-red-600 dark:text-red-400">
                      অনুপস্থিত: <strong>{toBnNum(activeProgram.absentCount)}</strong>
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      ছুটি: <strong>{toBnNum(activeProgram.excusedCount)}</strong>
                    </span>
                  </div>
                  {canWrite && !showA4 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => markAll('present')}
                        className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                      >
                        সবাই উপস্থিত
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => markAll('absent')}
                        className="text-slate-500 font-semibold hover:underline"
                      >
                        সবাই অনুপস্থিত
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {showA4 ? (
                <A4SheetPreview
                  title={`${activeProgram.title} — হাজিরা শিট`}
                  subtitle={`${activeProgram.union || activeProgram.branchScope} · ${formatBnDate(activeProgram.date)}`}
                  program={activeProgram}
                  settings={settings}
                  onSaveToDrive={onSaveA4ToDrive}
                  onToast={onToast}
                />
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {activeProgram.records.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      এই শাখায় এখনো কোনো জনশক্তি নেই। প্রথমে জনশক্তি তালিকায় সদস্য যোগ করুন।
                    </div>
                  ) : (
                    activeProgram.records.map((rec, idx) => (
                      <div
                        key={rec.memberId}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="text-xs font-mono text-slate-400 mr-1.5 tabular-nums">
                              {toBnNum(idx + 1)}.
                            </span>
                            {rec.memberName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {rec.rank} · {rec.union}
                            {rec.ward ? ` (${rec.ward})` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => setMemberStatus(rec.memberId, 'present')}
                            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                              rec.status === 'present'
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>উপস্থিত</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => setMemberStatus(rec.memberId, 'absent')}
                            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                              rec.status === 'absent'
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>অনুপস্থিত</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => setMemberStatus(rec.memberId, 'excused')}
                            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                              rec.status === 'excused'
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>ছুটি</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
