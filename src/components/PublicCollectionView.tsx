import React, { useEffect, useState } from 'react';
import { CheckCircle2, Send, ShieldCheck } from 'lucide-react';
import {
  MANPOWER_RANKS,
  ManpowerRank,
  ORG_SECTIONS,
  OrgSection,
  UNIONS,
  UnionName,
  WARDS,
  WardName,
} from '../types/domain';
import { apiRequest } from '../services/apiClient';

interface PublicCollectionViewProps {
  token: string;
}

export const PublicCollectionView: React.FC<PublicCollectionViewProps> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [orgName, setOrgName] = useState('বাংলাদেশ জামায়াতে ইসলামী');
  const [locationName, setLocationName] = useState('কালিগঞ্জ উপজেলা, গাজীপুর');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('জনশক্তি তথ্য সংগ্রহ ফর্ম');

  const [name, setName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [union, setUnion] = useState<UnionName>('বাহাদুরসাদী');
  const [ward, setWard] = useState<WardName | ''>('ওয়ার্ড ১');
  const [section, setSection] = useState<OrgSection>('ইউনিয়ন শাখা');
  const [rank, setRank] = useState<ManpowerRank>('কর্মী');
  const [designation, setDesignation] = useState('');
  const [occupation, setOccupation] = useState('');
  const [address, setAddress] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{
      link: {
        label: string;
        defaultUnion: UnionName;
        defaultWard: WardName | '';
        defaultSection: OrgSection;
      };
      orgName: string;
      locationName: string;
      logoDataUrl?: string;
    }>(`/api/public/collection/${encodeURIComponent(token)}`)
      .then((res) => {
        setLinkLabel(res.link.label);
        setUnion(res.link.defaultUnion);
        setWard(res.link.defaultWard);
        setSection(res.link.defaultSection);
        setOrgName(res.orgName);
        setLocationName(res.locationName);
        if (res.logoDataUrl) setLogoDataUrl(res.logoDataUrl);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'লিংক পাওয়া যায়নি।');
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/public/collect', {
        method: 'POST',
        body: JSON.stringify({
          token,
          name,
          guardianName,
          phone,
          union,
          ward,
          section,
          rank,
          designation,
          occupation,
          address,
        }),
      });
      setSubmitted(true);
      setName('');
      setGuardianName('');
      setPhone('');
      setDesignation('');
      setOccupation('');
      setAddress('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'জমা দিতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 text-sm text-slate-600">
        তথ্য সংগ্রহ ফর্ম লোড হচ্ছে...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          {logoDataUrl ? (
            <img src={logoDataUrl} alt="Logo" className="w-12 h-12 rounded-xl object-contain" />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
          )}
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">{orgName}</h1>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">{locationName}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{linkLabel}</p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {submitted ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              জাযাকাল্লাহু খাইরান! তথ্য সফলভাবে জমা হয়েছে
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              আপনার প্রদত্ত তথ্য সরাসরি উপজেলা ডাটাবেসে যুক্ত হয়েছে।
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-xs font-semibold min-h-[44px]"
            >
              আরেকজন জনশক্তির তথ্য দিন
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                পূর্ণ নাম *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  পিতা / স্বামীর নাম
                </label>
                <input
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  মোবাইল নম্বর *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ইউনিয়ন শাখা *
                </label>
                <select
                  value={union}
                  onChange={(e) => setUnion(e.target.value as UnionName)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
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
                  ওয়ার্ড (১–৯)
                </label>
                <select
                  value={ward}
                  onChange={(e) => setWard(e.target.value as WardName | '')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">প্রযোজ্য নয়</option>
                  {WARDS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  সেকশন *
                </label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value as OrgSection)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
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
                  জনশক্তির মান *
                </label>
                <select
                  value={rank}
                  onChange={(e) => setRank(e.target.value as ManpowerRank)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {MANPOWER_RANKS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  দায়িত্ব / পদবি
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  পেশা
                </label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ঠিকানা
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white py-3 text-sm font-semibold min-h-[44px]"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'জমা হচ্ছে...' : 'তথ্য জমা দিন'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
