import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Download,
  FileText,
  Edit3,
  Trash2,
  Phone,
  FilterX,
} from 'lucide-react';
import {
  AuthUser,
  MANPOWER_RANKS,
  ManpowerMember,
  ORG_SECTIONS,
  OrgSettings,
  UNIONS,
  WARDS,
} from '../types/domain';
import { toBnNum } from '../utils/bengali';
import { exportMembersToCsv } from '../services/pdfAndExport';
import { A4SheetPreview } from './A4SheetPreview';

interface ManpowerDirectoryProps {
  members: ManpowerMember[];
  currentUser: AuthUser;
  settings: OrgSettings;
  onAddNew: () => void;
  onEdit: (member: ManpowerMember) => void;
  onDelete: (member: ManpowerMember) => void;
  onSaveA4ToDrive?: (pdfBlob: Blob, fileName: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ManpowerDirectory: React.FC<ManpowerDirectoryProps> = ({
  members,
  currentUser,
  settings,
  onAddNew,
  onEdit,
  onDelete,
  onSaveA4ToDrive,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [selectedSection, setSelectedSection] = useState<string>('সকল');
  const [selectedUnion, setSelectedUnion] = useState<string>('সকল');
  const [selectedWard, setSelectedWard] = useState<string>('সকল');
  const [selectedRank, setSelectedRank] = useState<string>('সকল');
  const [showA4, setShowA4] = useState(false);

  const canWrite = currentUser.role !== 'viewer';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (selectedSection !== 'সকল') {
        if (selectedSection === 'মহিলা বিভাগ') {
          if (m.department !== 'মহিলা বিভাগ' && m.section !== 'মহিলা বিভাগ') return false;
        } else if (m.section !== selectedSection) {
          return false;
        }
      }
      if (selectedUnion !== 'সকল' && m.union !== selectedUnion) return false;
      if (selectedWard !== 'সকল' && m.ward !== selectedWard) return false;
      if (selectedRank !== 'সকল' && m.rank !== selectedRank) return false;
      if (q) {
        const hay = `${m.name} ${m.guardianName} ${m.phone} ${m.designation} ${m.union} ${m.ward} ${m.rank} ${m.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, search, selectedSection, selectedUnion, selectedWard, selectedRank]);

  const a4Title = useMemo(() => {
    const parts: string[] = [];
    if (selectedUnion !== 'সকল') parts.push(selectedUnion);
    if (selectedWard !== 'সকল') parts.push(selectedWard);
    if (selectedSection !== 'সকল') parts.push(selectedSection);
    if (selectedRank !== 'সকল') parts.push(selectedRank);
    return parts.length > 0 ? `${parts.join(' — ')} জনশক্তি তালিকা` : 'উপজেলা ইউনিট পূর্ণাঙ্গ জনশক্তি তালিকা';
  }, [selectedUnion, selectedWard, selectedSection, selectedRank]);

  const resetFilters = () => {
    setSearch('');
    setSelectedSection('সকল');
    setSelectedUnion('সকল');
    setSelectedWard('সকল');
    setSelectedRank('সকল');
  };

  return (
    <div className="space-y-4">
      {/* Section Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['সকল', ...ORG_SECTIONS].map((sec) => {
          const active = selectedSection === sec;
          const count =
            sec === 'সকল'
              ? members.length
              : sec === 'মহিলা বিভাগ'
              ? members.filter((m) => m.department === 'মহিলা বিভাগ' || m.section === 'মহিলা বিভাগ').length
              : members.filter((m) => m.section === sec).length;
          return (
            <button
              key={sec}
              type="button"
              onClick={() => setSelectedSection(sec)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                active
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {sec} ({toBnNum(count)})
            </button>
          );
        })}
      </div>

      {/* Search & Multi-Level Filter Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, মোবাইল, পদবি বা ঠিকানা দিয়ে খুঁজুন..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600 min-h-[44px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <button
                type="button"
                onClick={onAddNew}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <UserPlus className="w-4 h-4" />
                <span>নতুন এন্ট্রি</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowA4((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] border ${
                showA4
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>{showA4 ? 'তালিকা ভিউ' : 'A4 শিট ও PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportMembersToCsv(filtered, `কালিগঞ্জ_জনশক্তি_${new Date().toISOString().slice(0, 10)}.csv`);
                onToast('CSV ফাইল ডাউনলোড শুরু হয়েছে।');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Download className="w-4 h-4" />
              <span>CSV এক্সপোর্ট</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={selectedUnion}
            onChange={(e) => setSelectedUnion(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 min-h-[40px]"
          >
            <option value="সকল">সকল ইউনিয়ন / কেন্দ্র</option>
            {UNIONS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={selectedWard}
            onChange={(e) => setSelectedWard(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 min-h-[40px]"
          >
            <option value="সকল">সকল ওয়ার্ড (১–৯)</option>
            {WARDS.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          <select
            value={selectedRank}
            onChange={(e) => setSelectedRank(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 min-h-[40px]"
          >
            <option value="সকল">সকল জনশক্তির মান</option>
            {MANPOWER_RANKS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <FilterX className="w-3.5 h-3.5" />
            <span>ফিল্টার রিসেট ({toBnNum(filtered.length)} জন)</span>
          </button>
        </div>
      </div>

      {/* A4 Preview Mode or List/Table View */}
      {showA4 ? (
        <A4SheetPreview
          title={a4Title}
          subtitle="শাখাওয়ারি অনুমোদিত জনশক্তি তালিকা"
          members={filtered}
          settings={settings}
          onSaveToDrive={onSaveA4ToDrive}
          onToast={onToast}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                নির্বাচিত ফিল্টারে কোনো জনশক্তি পাওয়া যায়নি।
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                নতুন জনশক্তি যুক্ত করুন অথবা ডানপাশের ফিল্টার রিসেট করুন।
              </p>
              {canWrite && (
                <button
                  type="button"
                  onClick={onAddNew}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px]"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>প্রথম জনশক্তি যুক্ত করুন</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 lg:hidden">
                {filtered.map((m, idx) => (
                  <div key={m.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        <span className="text-xs font-mono text-slate-400 mr-1.5 tabular-nums">
                          {toBnNum(idx + 1)}.
                        </span>
                        {m.name}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {m.rank} · {m.section}
                        {m.designation ? ` · ${m.designation}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {m.union}
                        {m.ward ? ` · ${m.ward}` : ''}
                        {m.department === 'মহিলা বিভাগ' ? ' · মহিলা বিভাগ' : ''}
                      </div>
                      {m.phone && (
                        <a
                          href={`tel:${m.phone}`}
                          className="inline-flex items-center gap-1 text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400 pt-0.5"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{m.phone}</span>
                        </a>
                      )}
                    </div>
                    {canWrite && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEdit(m)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="সংশোধন"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(m)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          aria-label="মুছুন"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-3 px-4 w-14 text-center">ক্রম</th>
                      <th className="py-3 px-4">নাম ও অভিভাবক</th>
                      <th className="py-3 px-4">জনশক্তির মান</th>
                      <th className="py-3 px-4">সেকশন ও দায়িত্ব</th>
                      <th className="py-3 px-4">ইউনিয়ন ও ওয়ার্ড</th>
                      <th className="py-3 px-4">মোবাইল</th>
                      {canWrite && <th className="py-3 px-4 text-right">অ্যাকশন</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {filtered.map((m, idx) => (
                      <tr
                        key={m.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 text-center text-xs font-mono tabular-nums text-slate-500">
                          {toBnNum(idx + 1)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                          {m.guardianName && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {m.guardianName}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium text-emerald-800 dark:text-emerald-400">
                          {m.rank}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 dark:text-slate-200">{m.section}</div>
                          {m.designation && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {m.designation}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {m.union}
                          {m.ward ? ` · ${m.ward}` : ''}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                          {m.phone || '—'}
                        </td>
                        {canWrite && (
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEdit(m)}
                                className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="সংশোধন"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDelete(m)}
                                className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                                title="মুছুন"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
