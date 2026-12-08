import React, { useState } from 'react';
import {
  CloudUpload,
  Link2,
  Copy,
  Shield,
  Users,
  Upload,
  Lock,
  Unlock,
  ExternalLink,
  Plus,
  UserCheck,
} from 'lucide-react';
import {
  AuthUser,
  CollectionLink,
  ManpowerMember,
  ORG_SECTIONS,
  OrgSection,
  OrgSettings,
  ProgramSession,
  ArchivedReport,
  ROLE_LABELS,
  UNIONS,
  UnionName,
  UserRole,
  WARDS,
} from '../types/domain';
import { fileToCompressedDataUrl, formatBnDateTime, toBnNum } from '../utils/bengali';
import { SignaturePad } from './SignaturePad';
import {
  connectGoogleDrivePopup,
  getCachedDriveEmail,
  getCachedDriveToken,
} from '../services/firebaseAuth';
import {
  ensureDriveFolder,
  findDriveFileByName,
  listDriveFolderFiles,
  uploadBlobToDrive,
} from '../services/googleDriveService';
import {
  buildPrintableBranchA4Html,
  decryptVaultWithPassphrase,
  encryptVaultWithPassphrase,
} from '../services/pdfAndExport';

interface DriveAndSettingsProps {
  currentUser: AuthUser;
  members: ManpowerMember[];
  programs: ProgramSession[];
  reports: ArchivedReport[];
  collectionLinks: CollectionLink[];
  settings: OrgSettings;
  accounts: AuthUser[];
  onUpdateSettings: (payload: Partial<OrgSettings>) => Promise<void>;
  onUpdateProfile: (payload: {
    name?: string;
    designation?: string;
    phone?: string;
    signatureDataUrl?: string;
    newPassword?: string;
  }) => Promise<void>;
  onCreateCollectionLink: (payload: Partial<CollectionLink>) => Promise<void>;
  onToggleCollectionLink: (id: string, active: boolean) => Promise<void>;
  onCreateAccount: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateAccount: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onRestoreBackup: (data: { members: ManpowerMember[]; programs?: ProgramSession[]; reports?: ArchivedReport[] }) => Promise<void>;
  onToast: (msg: string) => void;
}

export const DriveAndSettings: React.FC<DriveAndSettingsProps> = ({
  currentUser,
  members,
  programs,
  reports,
  collectionLinks,
  settings,
  accounts,
  onUpdateSettings,
  onUpdateProfile,
  onCreateCollectionLink,
  onToggleCollectionLink,
  onCreateAccount,
  onUpdateAccount,
  onRestoreBackup,
  onToast,
}) => {
  const [driveEmail, setDriveEmail] = useState<string | null>(getCachedDriveEmail());
  const [driveFiles, setDriveFiles] = useState<
    Array<{ id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }>
  >([]);
  const [confirmDriveSync, setConfirmDriveSync] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);

  // Settings local edits
  const [amirName, setAmirName] = useState(settings.amirName);
  const [amirTitle, setAmirTitle] = useState(settings.amirTitle);
  const [secName, setSecName] = useState(settings.secretaryName);
  const [secTitle, setSecTitle] = useState(settings.secretaryTitle);
  const [folderName, setFolderName] = useState(settings.driveFolderName);

  // Collection link builder
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUnion, setNewLinkUnion] = useState<UnionName>(UNIONS[1]);
  const [newLinkWard, setNewLinkWard] = useState('');
  const [newLinkSection] = useState<OrgSection>(ORG_SECTIONS[6]);

  // Personal Profile
  const [profName, setProfName] = useState(currentUser.name);
  const [profDesignation, setProfDesignation] = useState(currentUser.designation);
  const [profPhone, setProfPhone] = useState(currentUser.phone || '');
  const [profNewPassword, setProfNewPassword] = useState('');

  // Account creation (Super Admin)
  const [accName, setAccName] = useState('');
  const [accEmail, setAccEmail] = useState('');
  const [accRole, setAccRole] = useState<UserRole>('union_admin');
  const [accUnion, setAccUnion] = useState('বাহাদুরসাদী');
  const [accWard, setAccWard] = useState('');
  const [accPassword, setAccPassword] = useState('');

  // Encrypted Vault
  const [vaultPassphrase, setVaultPassphrase] = useState('');

  const isSuperAdmin = currentUser.role === 'super_admin';
  const canManageSettings = isSuperAdmin || currentUser.role === 'upazila_secretary';

  const handleConnectDrive = async () => {
    try {
      const { accessToken, email } = await connectGoogleDrivePopup();
      setDriveEmail(email);
      const folder = await ensureDriveFolder(accessToken, folderName || settings.driveFolderName);
      await onUpdateSettings({ driveFolderId: folder.id });
      const files = await listDriveFolderFiles(accessToken, folder.id);
      setDriveFiles(files);
      onToast(`Google Drive (${email}) সংযুক্ত হয়েছে।`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Google Drive সংযোগ ব্যর্থ হয়েছে।');
    }
  };

  const executeFullDriveBackup = async () => {
    setConfirmDriveSync(false);
    let token = getCachedDriveToken();
    if (!token) {
      const res = await connectGoogleDrivePopup();
      token = res.accessToken;
      setDriveEmail(res.email);
    }
    setSyncingDrive(true);
    try {
      const mainFolder = await ensureDriveFolder(token, folderName || settings.driveFolderName);
      const a4Folder = await ensureDriveFolder(token, 'শাখাওয়ারি A4 জনশক্তি তালিকা', mainFolder.id);

      // Upload full JSON database backup
      const jsonBlob = new Blob(
        [
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              organization: settings.orgName,
              location: settings.locationName,
              members,
              programs,
              reports,
            },
            null,
            2
          ),
        ],
        { type: 'application/json' }
      );
      const existingJson = await findDriveFileByName(token, mainFolder.id, 'kaligonj_database_backup.json');
      await uploadBlobToDrive(
        token,
        mainFolder.id,
        'kaligonj_database_backup.json',
        jsonBlob,
        'application/json',
        existingJson?.id
      );

      // Upload separate A4 printable HTML page for each branch (Upazila + 8 Unions + Mohila)
      const branchGroups: Array<{ label: string; list: ManpowerMember[] }> = [
        { label: 'উপজেলা_ইউনিট_সকল', list: members },
        { label: 'মহিলা_বিভাগ', list: members.filter((m) => m.department === 'মহিলা বিভাগ') },
        ...UNIONS.filter((u) => u !== 'উপজেলা কেন্দ্র').map((u) => ({
          label: `শাখা_${u}`,
          list: members.filter((m) => m.union === u),
        })),
      ];

      for (const group of branchGroups) {
        const html = buildPrintableBranchA4Html(group.label.replace(/_/g, ' '), group.list, settings);
        const htmlBlob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const fileName = `${group.label}_A4.html`;
        const existing = await findDriveFileByName(token, a4Folder.id, fileName);
        await uploadBlobToDrive(token, a4Folder.id, fileName, htmlBlob, 'text/html', existing?.id);
      }

      await onUpdateSettings({
        driveFolderId: mainFolder.id,
        lastDriveBackupAt: new Date().toISOString(),
      });
      const files = await listDriveFolderFiles(token, mainFolder.id);
      setDriveFiles(files);
      onToast('সব শাখাওয়ারি A4 পেজ ও ডাটাবেস সফলভাবে Google Drive ফোল্ডারে সেভ হয়েছে।');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Drive ব্যাকআপ ব্যর্থ হয়েছে।');
    } finally {
      setSyncingDrive(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 260);
    await onUpdateSettings({ logoDataUrl: dataUrl });
    onToast('সংগঠনের লোগো আপডেট হয়েছে।');
  };

  const handleExportEncryptedVault = async () => {
    if (vaultPassphrase.length < 6) {
      onToast('ভল্ট এনক্রিপশনের জন্য কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।');
      return;
    }
    const encrypted = await encryptVaultWithPassphrase({ members, programs, reports }, vaultPassphrase);
    const blob = new Blob([encrypted], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaligonj_encrypted_vault_${new Date().toISOString().slice(0, 10)}.vault.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    onToast('AES-256-GCM এনক্রিপ্টেড ভল্ট ফাইল ডাউনলোড হয়েছে।');
  };

  const handleImportEncryptedVault = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!vaultPassphrase) {
      onToast('ভল্ট ডিক্রিপ্ট করতে পাসওয়ার্ড লিখুন।');
      return;
    }
    try {
      const text = await file.text();
      const decrypted = (await decryptVaultWithPassphrase(text, vaultPassphrase)) as {
        members: ManpowerMember[];
        programs?: ProgramSession[];
        reports?: ArchivedReport[];
      };
      await onRestoreBackup(decrypted);
      onToast('এনক্রিপ্টেড ভল্ট সফলভাবে রিস্টোর হয়েছে।');
    } catch {
      onToast('ভুল পাসওয়ার্ড অথবা ক্ষতিগ্রস্ত ভল্ট ফাইল।');
    }
  };

  return (
    <div className="space-y-6">
      {/* Google Drive Auto-Backup & Folder Section */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CloudUpload className="w-5 h-5 text-emerald-700" />
              <span>Google Drive অটো-ব্যাকআপ ও শাখাওয়ারি A4 ফোল্ডার সিঙ্ক</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              নির্ধারিত অ্যাকাউন্ট: <span className="font-mono font-semibold">{settings.targetDriveEmail}</span> · সর্বশেষ ব্যাকআপ:{' '}
              {settings.lastDriveBackupAt ? formatBnDateTime(settings.lastDriveBackupAt) : 'এখনো করা হয়নি'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleConnectDrive}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              {driveEmail ? `সংযুক্ত: ${driveEmail}` : 'Google Drive সংযুক্ত করুন'}
            </button>
            <button
              type="button"
              disabled={syncingDrive}
              onClick={() => setConfirmDriveSync(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
            >
              <CloudUpload className="w-4 h-4" />
              <span>{syncingDrive ? 'আপলোড হচ্ছে...' : 'সব শাখাওয়ারি A4 Drive-এ সেভ করুন'}</span>
            </button>
          </div>
        </div>

        {canManageSettings && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Google Drive ফোল্ডারের নাম
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ driveFolderName: folderName })}
                  className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                >
                  সংরক্ষণ
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-2.5">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  স্বয়ংক্রিয় ব্যাকআপ রিমাইন্ডার / মোড
                </div>
                <div className="text-[11px] text-slate-500">তথ্য পরিবর্তনের পর Drive ব্যাকআপ সক্রিয় রাখুন</div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoBackupEnabled}
                onChange={(e) => onUpdateSettings({ autoBackupEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-700"
              />
            </div>
          </div>
        )}

        {driveFiles.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950">
              Google Drive ফোল্ডারের ফাইলসমূহ
            </div>
            {driveFiles.map((f) => (
              <div key={f.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{f.name}</span>
                {f.webViewLink && (
                  <a
                    href={f.webViewLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline shrink-0"
                  >
                    <span>খুলুন</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Collection Link Generator */}
      {currentUser.role !== 'viewer' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Link2 className="w-5 h-5 text-emerald-700" />
              <span>জনশক্তি তথ্য সংগ্রহের লিংক তৈরি ও শেয়ার</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              এই লিংক শেয়ার করলে শাখা দায়িত্বশীলরা সরাসরি মোবাইল থেকে তথ্য এন্ট্রি করতে পারবেন
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={newLinkLabel}
              onChange={(e) => setNewLinkLabel(e.target.value)}
              placeholder="লিংকের নাম (উদা: বাহাদুরসাদী সংগ্রহ)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <select
              value={newLinkUnion}
              onChange={(e) => setNewLinkUnion(e.target.value as (typeof UNIONS)[number])}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {UNIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <select
              value={newLinkWard}
              onChange={(e) => setNewLinkWard(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">সকল ওয়ার্ড</option>
              {WARDS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                await onCreateCollectionLink({
                  label: newLinkLabel || `${newLinkUnion} তথ্য সংগ্রহ লিংক`,
                  defaultUnion: newLinkUnion,
                  defaultWard: newLinkWard as CollectionLink['defaultWard'],
                  defaultSection: newLinkSection,
                });
                setNewLinkLabel('');
                onToast('নতুন সংগ্রহ লিংক তৈরি হয়েছে।');
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন লিংক তৈরি</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {collectionLinks.map((lnk) => {
              const url = `${window.location.origin}/?collect=${lnk.token}`;
              return (
                <div key={lnk.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {lnk.label} · ({toBnNum(lnk.submissionsCount)}টি এন্ট্রি)
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{url}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(url);
                        onToast('সংগ্রহ লিংক কপি হয়েছে।');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>কপি</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCollectionLink(lnk.id, !lnk.active)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                        lnk.active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                      }`}
                    >
                      {lnk.active ? 'সক্রিয়' : 'বন্ধ'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Logo & Digital Signatures */}
      {canManageSettings && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                সংগঠনের লোগো ও দায়িত্বশীলদের স্বাক্ষর
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                সকল A4 তালিকা, হাজিরা শিট ও PDF-এ এই লোগো ও স্বাক্ষর স্বয়ংক্রিয়ভাবে যুক্ত হবে
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
              <Upload className="w-4 h-4" />
              <span>অ্যাপের লোগো আপলোড</span>
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={amirName}
                  onChange={(e) => setAmirName(e.target.value)}
                  placeholder="আমীরের নাম"
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={amirTitle}
                  onChange={(e) => setAmirTitle(e.target.value)}
                  placeholder="আমীরের পদবি"
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <SignaturePad
                label="উপজেলা আমীরের স্বাক্ষর"
                value={settings.amirSignatureDataUrl}
                onChange={(sig) => onUpdateSettings({ amirSignatureDataUrl: sig })}
              />
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="সেক্রেটারির নাম"
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={secTitle}
                  onChange={(e) => setSecTitle(e.target.value)}
                  placeholder="সেক্রেটারির পদবি"
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <SignaturePad
                label="উপজেলা সেক্রেটারির স্বাক্ষর"
                value={settings.secretarySignatureDataUrl}
                onChange={(sig) => onUpdateSettings({ secretarySignatureDataUrl: sig })}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await onUpdateSettings({
                amirName,
                amirTitle,
                secretaryName: secName,
                secretaryTitle: secTitle,
              });
              onToast('দায়িত্বশীলদের নাম ও পদবি সংরক্ষিত হয়েছে।');
            }}
            className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            দায়িত্বশীলদের তথ্য সংরক্ষণ
          </button>
        </section>
      )}

      {/* Personal Profile Management */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-emerald-700" />
          <span>আমার প্রোফাইল ও পাসওয়ার্ড পরিবর্তন</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={profName}
            onChange={(e) => setProfName(e.target.value)}
            placeholder="আপনার নাম"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={profDesignation}
            onChange={(e) => setProfDesignation(e.target.value)}
            placeholder="পদবি"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="tel"
            value={profPhone}
            onChange={(e) => setProfPhone(e.target.value)}
            placeholder="মোবাইল নম্বর"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="password"
            value={profNewPassword}
            onChange={(e) => setProfNewPassword(e.target.value)}
            placeholder="নতুন পাসওয়ার্ড (ঐচ্ছিক)"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={async () => {
            await onUpdateProfile({
              name: profName,
              designation: profDesignation,
              phone: profPhone,
              newPassword: profNewPassword || undefined,
            });
            setProfNewPassword('');
            onToast('প্রোফাইল হালনাগাদ হয়েছে।');
          }}
          className="rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-semibold min-h-[40px]"
        >
          প্রোফাইল সংরক্ষণ
        </button>
      </section>

      {/* RBAC & Branch Access Accounts (Super Admin Only) */}
      {isSuperAdmin && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-700" />
              <span>রোল ভিত্তিক অ্যাক্সেস কন্ট্রোল ও শাখা লগইন ব্যবস্থাপনা</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              উপজেলা, মহিলা বিভাগ, ইউনিয়ন ও ওয়ার্ড পর্যায়ের আলাদা লগইন এক্সেস ও পারমিশন লেভেল নির্ধারণ করুন
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="দায়িত্বশীলের নাম"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={accEmail}
              onChange={(e) => setAccEmail(e.target.value)}
              placeholder="ইমেইল বা ইউজার আইডি"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <select
              value={accRole}
              onChange={(e) => setAccRole(e.target.value as UserRole)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <select
              value={accUnion}
              onChange={(e) => setAccUnion(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              {UNIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <input
              type="password"
              value={accPassword}
              onChange={(e) => setAccPassword(e.target.value)}
              placeholder="পাসওয়ার্ড (৬+ অক্ষর)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={async () => {
                if (!accName || !accEmail) {
                  onToast('নাম ও ইমেইল দিন।');
                  return;
                }
                await onCreateAccount({
                  name: accName,
                  email: accEmail,
                  role: accRole,
                  assignedUnion: accUnion,
                  assignedWard: accWard,
                  password: accPassword,
                });
                setAccName('');
                setAccEmail('');
                setAccPassword('');
                onToast('নতুন শাখা ব্যবহারকারী তৈরি হয়েছে।');
              }}
              className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-semibold min-h-[40px]"
            >
              ইউজার যোগ করুন
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {accounts.map((acc) => (
              <div key={acc.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {acc.name} · <span className="font-mono font-normal text-slate-500">{acc.email}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {ROLE_LABELS[acc.role]} {acc.assignedUnion ? `· ${acc.assignedUnion}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={acc.role}
                    disabled={acc.id === currentUser.id}
                    onChange={(e) => onUpdateAccount(acc.id, { role: e.target.value })}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Encrypted Vault Export / Restore */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-700" />
          <span>তথ্যের গোপনীয়তা ও AES-256-GCM এনক্রিপ্টেড ভল্ট ব্যাকআপ</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          গোপন পাসওয়ার্ড দিয়ে সম্পূর্ণ ডাটাবেস এনক্রিপ্ট করে ডাউনলোড অথবা পুনরায় রিস্টোর করুন
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="password"
            value={vaultPassphrase}
            onChange={(e) => setVaultPassphrase(e.target.value)}
            placeholder="ভল্ট এনক্রিপশন পাসওয়ার্ড (৬+ অক্ষর)"
            className="flex-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleExportEncryptedVault}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold min-h-[40px]"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>এনক্রিপ্টেড ব্যাকআপ ডাউনলোড</span>
          </button>
          {isSuperAdmin && (
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]">
              <Unlock className="w-3.5 h-3.5" />
              <span>ভল্ট রিস্টোর করুন</span>
              <input type="file" accept=".json" onChange={handleImportEncryptedVault} className="hidden" />
            </label>
          )}
        </div>
      </section>

      {/* Google Drive Confirmation Dialog (Mandatory per Workspace Integration Guidelines) */}
      {confirmDriveSync && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Google Drive-এ ফাইল আপডেট ও ব্যাকআপ নিশ্চিতকরণ
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              আপনি কি আপনার Google Drive-এর <strong>"{folderName || settings.driveFolderName}"</strong> ফোল্ডারে
              উপজেলা ইউনিট, মহিলা বিভাগ ও ৮টি ইউনিয়ন শাখার মোট <strong>১০টি আলাদা A4 ফাইল</strong> এবং{' '}
              <strong>kaligonj_database_backup.json</strong> আপলোড/আপডেট করতে চান?
              পূর্বের একই নামের ব্যাকআপ ফাইল থাকলে তা সর্বশেষ তথ্য দিয়ে আপডেট করা হবে।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDriveSync(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={executeFullDriveBackup}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                হ্যাঁ, Google Drive-এ সেভ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
