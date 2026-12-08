import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import {
  AuthUser,
  MANPOWER_RANKS,
  ManpowerMember,
  ORG_SECTIONS,
  UNIONS,
  WARDS,
} from '../types/domain';
import { MemberPayload } from '../services/apiClient';

interface ManpowerModalProps {
  initial?: ManpowerMember | null;
  currentUser: AuthUser;
  onClose: () => void;
  onSave: (payload: MemberPayload, existingId?: string) => Promise<void>;
}

export const ManpowerModal: React.FC<ManpowerModalProps> = ({
  initial,
  currentUser,
  onClose,
  onSave,
}) => {
  const defaultUnion =
    initial?.union ||
    (currentUser.assignedUnion && UNIONS.includes(currentUser.assignedUnion)
      ? currentUser.assignedUnion
      : 'বাহাদুরসাদী');
  const defaultWard = initial?.ward || currentUser.assignedWard || 'ওয়ার্ড ১';
  const defaultSection =
    initial?.section ||
    (currentUser.role === 'mohila_admin' ? 'মহিলা বিভাগ' : 'ইউনিয়ন শাখা');

  const [form, setForm] = useState<MemberPayload>({
    name: initial?.name || '',
    guardianName: initial?.guardianName || '',
    phone: initial?.phone || '',
    email: initial?.email || '',
    address: initial?.address || '',
    occupation: initial?.occupation || '',
    education: initial?.education || '',
    section: defaultSection,
    union: defaultUnion,
    ward: defaultWard,
    rank: initial?.rank || 'কর্মী',
    designation: initial?.designation || '',
    department:
      initial?.department ||
      (currentUser.role === 'mohila_admin' ? 'মহিলা বিভাগ' : 'পুরুষ'),
    joinDate: initial?.joinDate || new Date().toISOString().slice(0, 10),
    bloodGroup: initial?.bloodGroup || '',
    notes: initial?.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('সদস্যের নাম অবশ্যই লিখতে হবে।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          ...form,
          department:
            form.section === 'মহিলা বিভাগ' ? 'মহিলা বিভাগ' : form.department,
        },
        initial?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {initial ? 'জনশক্তির তথ্য সংশোধন' : 'নতুন জনশক্তি এন্ট্রি'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              কালিগঞ্জ উপজেলা · সাংগঠনিক জনশক্তি ফর্ম
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                পূর্ণ নাম *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="উদা: মো. আব্দুল্লাহ আল মামুন"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                পিতা / স্বামীর নাম
              </label>
              <input
                type="text"
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                মোবাইল নম্বর
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="01XXXXXXXXX"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                জনশক্তির মান *
              </label>
              <select
                value={form.rank}
                onChange={(e) => setForm({ ...form, rank: e.target.value as MemberPayload['rank'] })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {MANPOWER_RANKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                সাংগঠনিক সেকশন / ক্যাটাগরি *
              </label>
              <select
                value={form.section}
                onChange={(e) => {
                  const sec = e.target.value as MemberPayload['section'];
                  setForm({
                    ...form,
                    section: sec,
                    department: sec === 'মহিলা বিভাগ' ? 'মহিলা বিভাগ' : form.department,
                  });
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {ORG_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                বিভাগ
              </label>
              <select
                value={form.department}
                onChange={(e) =>
                  setForm({ ...form, department: e.target.value as 'পুরুষ' | 'মহিলা বিভাগ' })
                }
                disabled={currentUser.role === 'mohila_admin'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60"
              >
                <option value="পুরুষ">পুরুষ / সাধারণ</option>
                <option value="মহিলা বিভাগ">মহিলা বিভাগ</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ইউনিয়ন / কেন্দ্র শাখা *
              </label>
              <select
                value={form.union}
                disabled={
                  (currentUser.role === 'union_admin' || currentUser.role === 'ward_admin') &&
                  Boolean(currentUser.assignedUnion)
                }
                onChange={(e) => setForm({ ...form, union: e.target.value as MemberPayload['union'] })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60"
              >
                {UNIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ওয়ার্ড শাখা (১–৯)
              </label>
              <select
                value={form.ward}
                disabled={currentUser.role === 'ward_admin' && Boolean(currentUser.assignedWard)}
                onChange={(e) => setForm({ ...form, ward: e.target.value as MemberPayload['ward'] })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60"
              >
                <option value="">প্রযোজ্য নয় / ইউনিয়ন পর্যায়</option>
                {WARDS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                সাংগঠনিক দায়িত্ব / পদবি
              </label>
              <input
                type="text"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="উদা: ইউনিয়ন সেক্রেটারি / ওয়ার্ড সভাপতি"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                পেশা
              </label>
              <input
                type="text"
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                placeholder="শিক্ষক / ব্যবসায়ী / চাকরিজীবী"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                শিক্ষাগত যোগ্যতা
              </label>
              <input
                type="text"
                value={form.education}
                onChange={(e) => setForm({ ...form, education: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                রক্তের গ্রুপ ও যোগদানের তারিখ
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.bloodGroup}
                  onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">রক্তের গ্রুপ</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={form.joinDate}
                  onChange={(e) => setForm({ ...form, joinDate: e.target.value })}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ঠিকানা (গ্রাম/মহল্লা)
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              মন্তব্য
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
