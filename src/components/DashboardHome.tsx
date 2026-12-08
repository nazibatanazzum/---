import React from 'react';
import {
  Users,
  UserPlus,
  CalendarCheck,
  FileText,
  Link2,
  CloudUpload,
  ChevronRight,
} from 'lucide-react';
import {
  AuthUser,
  ManpowerMember,
  ORG_SECTIONS,
  OrgSettings,
  ProgramSession,
  UNION_BRANCHES,
} from '../types/domain';
import { formatBnDate, toBnNum } from '../utils/bengali';

interface DashboardHomeProps {
  currentUser: AuthUser;
  members: ManpowerMember[];
  programs: ProgramSession[];
  settings: OrgSettings;
  onNavigate: (tab: 'directory' | 'attendance' | 'reports' | 'settings') => void;
  onAddNewMember: () => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  currentUser,
  members,
  programs,
  settings,
  onNavigate,
  onAddNewMember,
}) => {
  const rukonCount = members.filter((m) => m.rank === 'রুকন (সদস্য)').length;
  const rukonCandidateCount = members.filter((m) => m.rank === 'রুকন প্রার্থী').length;
  const kormiCount = members.filter(
    (m) => m.rank === 'কর্মী' || m.rank === 'অগ্রসর কর্মী'
  ).length;
  const mohilaCount = members.filter(
    (m) => m.department === 'মহিলা বিভাগ' || m.section === 'মহিলা বিভাগ'
  ).length;

  const canWrite = currentUser.role !== 'viewer';

  return (
    <div className="space-y-6">
      {/* Organization Hero Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {settings.logoDataUrl ? (
            <img
              src={settings.logoDataUrl}
              alt="সংগঠনের লোগো"
              className="w-14 h-14 rounded-2xl object-contain border border-slate-200 dark:border-slate-800 p-1 bg-white shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-emerald-800 text-white flex items-center justify-center font-display text-2xl font-bold shrink-0">
              জ
            </div>
          )}
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {settings.orgName} — {settings.locationName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              উপজেলা ইউনিট কেন্দ্রীয় ড্যাশবোর্ড · স্বাগতম, {currentUser.name} ({currentUser.designation})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canWrite && (
            <button
              type="button"
              onClick={onAddNewMember}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px]"
            >
              <UserPlus className="w-4 h-4" />
              <span>নতুন জনশক্তি এন্ট্রি</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('directory')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
          >
            <FileText className="w-4 h-4" />
            <span>A4 শাখাওয়ারি তালিকা</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">মোট জনশক্তি</div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {toBnNum(members.length)}
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
            সকল ইউনিয়ন ও ওয়ার্ড
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">রুকন ও রুকন প্রার্থী</div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {toBnNum(rukonCount)} <span className="text-base font-normal text-slate-400">/ {toBnNum(rukonCandidateCount)}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            সদস্য ও প্রার্থী মান
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">কর্মী ও অগ্রসর কর্মী</div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {toBnNum(kormiCount)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            ময়দানের সক্রিয় জনশক্তি
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">মহিলা বিভাগ</div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {toBnNum(mohilaCount)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            উপজেলা ও ইউনিয়ন পর্যায়
          </div>
        </div>
      </div>

      {/* Sections & Union Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              ইউনিয়ন শাখাভিত্তিক জনশক্তি (৮টি শাখা)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('directory')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              <span>বিস্তারিত</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {UNION_BRANCHES.map((u) => {
              const list = members.filter((m) => m.union === u);
              const rukons = list.filter((m) => m.rank === 'রুকন (সদস্য)').length;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => onNavigate('directory')}
                  className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{u}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      রুকন: {toBnNum(rukons)} জন
                    </div>
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {toBnNum(list.length)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            সাংগঠনিক সেকশনসমূহ
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ORG_SECTIONS.map((sec) => {
              const count =
                sec === 'মহিলা বিভাগ'
                  ? mohilaCount
                  : members.filter((m) => m.section === sec).length;
              return (
                <div key={sec} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{sec}</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {toBnNum(count)} জন
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Programs & Quick Action Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-emerald-700" />
              <span>সাম্প্রতিক প্রোগ্রাম ও উপজেলায় প্রেরিত হাজিরা</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              সব দেখুন
            </button>
          </div>
          {programs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              এখনো কোনো প্রোগ্রামের হাজিরা রেকর্ড করা হয়নি।
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {programs.slice(0, 5).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{p.title}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {formatBnDate(p.date)} · {p.union || p.branchScope}
                      {p.submittedToUpazila ? ' · উপজেলায় প্রেরিত' : ''}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                    {toBnNum(p.presentCount)}/{toBnNum(p.totalCount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">দ্রুত ব্যবস্থাপনা</h3>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <div className="flex items-center gap-3">
                <CloudUpload className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Google Drive ব্যাকআপ ও A4 সেভ
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {settings.targetDriveEmail}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <div className="flex items-center gap-3">
                <Link2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    ডাটা সংগ্রহের শেয়ারযোগ্য লিংক
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ইউনিয়ন ও ওয়ার্ড থেকে তথ্য সংগ্রহ করুন
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    গ্রাফিক্যাল রিপোর্ট ও অটো PDF আর্কাইভ
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ১৩টি প্রোগ্রামের পরিসংখ্যান দেখুন
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
