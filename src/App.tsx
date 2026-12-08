import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  BarChart3,
  Settings,
  Bell,
  Moon,
  Sun,
  LogOut,
  Check,
  X,
} from 'lucide-react';
import {
  AppNotification,
  ArchivedReport,
  AuthUser,
  CollectionLink,
  ManpowerMember,
  OrgSettings,
  ProgramSession,
  ROLE_LABELS,
} from './types/domain';
import {
  apiRequest,
  clearOfflineQueueItem,
  enqueueOfflineMutation,
  fetchFullState,
  getOfflineQueue,
  loadOfflineSnapshot,
  MemberPayload,
  OfflineMutation,
  setSessionToken,
  subscribeRealtimeEvents,
} from './services/apiClient';
import {
  connectGoogleDrivePopup,
  getCachedDriveToken,
  signOutFirebase,
} from './services/firebaseAuth';
import { ensureDriveFolder, uploadBlobToDrive } from './services/googleDriveService';
import { AuthScreen } from './components/AuthScreen';
import { DashboardHome } from './components/DashboardHome';
import { ManpowerDirectory } from './components/ManpowerDirectory';
import { ManpowerModal } from './components/ManpowerModal';
import { AttendanceManager } from './components/AttendanceManager';
import { ReportsAndAnalytics } from './components/ReportsAndAnalytics';
import { DriveAndSettings } from './components/DriveAndSettings';
import { PublicCollectionView } from './components/PublicCollectionView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatBnDateTime, toBnNum } from './utils/bengali';

type TabKey = 'dashboard' | 'directory' | 'attendance' | 'reports' | 'settings';

const DEFAULT_SETTINGS: OrgSettings = {
  orgName: 'বাংলাদেশ জামায়াতে ইসলামী',
  locationName: 'কালিগঞ্জ উপজেলা, গাজীপুর',
  targetDriveEmail: 'kaligonjcultures@gmail.com',
  driveFolderName: 'বাংলাদেশ জামায়াতে ইসলামী - কালিগঞ্জ (জনশক্তি ব্যাকআপ)',
  autoBackupEnabled: true,
  amirName: 'উপজেলা আমীর',
  amirTitle: 'আমীর, কালিগঞ্জ উপজেলা শাখা',
  secretaryName: 'উপজেলা সেক্রেটারি',
  secretaryTitle: 'সেক্রেটারি, কালিগঞ্জ উপজেলা শাখা',
  mohilaLeadName: 'মহিলা বিভাগ দায়িত্বশীলা',
  mohilaLeadTitle: 'সেক্রেটারি, মহিলা বিভাগ (কালিগঞ্জ)',
};

export default function App() {
  // Public data collection link mode (?collect=<token>)
  const collectionToken = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('collect') || '';
  }, []);

  if (collectionToken) {
    return <PublicCollectionView token={collectionToken} />;
  }

  return <AuthenticatedPortal />;
}

function AuthenticatedPortal() {
  const isOnline = useOnlineStatus();
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('kaligonj_theme') === 'dark';
  });

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [loading, setLoading] = useState(false);

  const [members, setMembers] = useState<ManpowerMember[]>([]);
  const [programs, setPrograms] = useState<ProgramSession[]>([]);
  const [reports, setReports] = useState<ArchivedReport[]>([]);
  const [collectionLinks, setCollectionLinks] = useState<CollectionLink[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<OrgSettings>(DEFAULT_SETTINGS);
  const [accounts, setAccounts] = useState<AuthUser[]>([]);

  const [showMemberModal, setShowMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState<ManpowerMember | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pendingQueue, setPendingQueue] = useState<OfflineMutation[]>(() => getOfflineQueue());

  // Pending Drive upload confirmation
  const [pendingDrivePdf, setPendingDrivePdf] = useState<{
    blob: Blob;
    fileName: string;
    resolve: (res: { id: string; webViewLink?: string } | null) => void;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('kaligonj_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('kaligonj_theme', 'light');
    }
  }, [darkMode]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const state = await fetchFullState();
      setCurrentUser(state.user);
      setMembers(state.members);
      setPrograms(state.programs);
      setReports(state.reports);
      setCollectionLinks(state.collectionLinks);
      setNotifications(state.notifications);
      setSettings(state.settings);
      setAccounts(state.accounts);
    } catch {
      const cached = loadOfflineSnapshot();
      if (cached) {
        setMembers(cached.members);
        setPrograms(cached.programs);
        setReports(cached.reports);
        setCollectionLinks(cached.collectionLinks);
        setNotifications(cached.notifications);
        setSettings(cached.settings);
        showToast('অফলাইন ক্যাশ থেকে ডাটা লোড হয়েছে।');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const syncOfflineQueue = useCallback(async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0 || !isOnline || !currentUser) return;
    for (const item of queue) {
      try {
        await apiRequest(item.path, {
          method: item.method,
          body: item.body ? JSON.stringify(item.body) : undefined,
        });
        setPendingQueue(clearOfflineQueueItem(item.id));
      } catch {
        break;
      }
    }
    await loadWorkspace();
    showToast('অফলাইন তথ্য সার্ভারে সিঙ্ক হয়েছে।');
  }, [isOnline, currentUser, loadWorkspace, showToast]);

  useEffect(() => {
    if (!currentUser) return;
    loadWorkspace();
    const unsubscribe = subscribeRealtimeEvents(
      () => {
        loadWorkspace();
      },
      () => {
        loadWorkspace();
      }
    );
    return unsubscribe;
  }, [currentUser, loadWorkspace]);

  useEffect(() => {
    if (isOnline && pendingQueue.length > 0 && currentUser) {
      syncOfflineQueue();
    }
  }, [isOnline, pendingQueue.length, currentUser, syncOfflineQueue]);

  const unreadCount = useMemo(() => {
    if (!currentUser) return 0;
    return notifications.filter((n) => !n.readBy.includes(currentUser.id)).length;
  }, [notifications, currentUser]);

  const handleLogout = async () => {
    setSessionToken(null);
    setCurrentUser(null);
    await signOutFirebase().catch(() => {});
  };

  const handleSaveMember = async (payload: MemberPayload, existingId?: string) => {
    const path = existingId ? `/api/members/${existingId}` : '/api/members';
    const method = existingId ? 'PUT' : 'POST';

    if (!isOnline) {
      const updatedQueue = enqueueOfflineMutation({ method, path, body: payload });
      setPendingQueue(updatedQueue);
      if (existingId) {
        setMembers((prev) =>
          prev.map((m) => (m.id === existingId ? { ...m, ...payload, updatedAt: new Date().toISOString() } : m))
        );
      } else {
        setMembers((prev) => [
          ...prev,
          {
            id: `temp_${Date.now()}`,
            serialNo: prev.length + 1,
            ...payload,
            createdBy: currentUser?.name || '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]);
      }
      showToast('অফলাইন মোড: তথ্য লোকালি সংরক্ষিত হয়েছে, অনলাইনে গেলে সিঙ্ক হবে।');
      return;
    }

    await apiRequest(path, { method, body: JSON.stringify(payload) });
    await loadWorkspace();
    showToast(existingId ? 'জনশক্তির তথ্য সংশোধিত হয়েছে।' : 'নতুন জনশক্তি যুক্ত হয়েছে।');
  };

  const handleDeleteMember = async (member: ManpowerMember) => {
    if (!window.confirm(`আপনি কি নিশ্চিতভাবে "${member.name}"-এর তথ্য মুছে ফেলতে চান?`)) return;
    await apiRequest(`/api/members/${member.id}`, { method: 'DELETE' });
    await loadWorkspace();
    showToast('তথ্য মুছে ফেলা হয়েছে।');
  };

  const handleSavePdfToDrive = (blob: Blob, fileName: string) => {
    return new Promise<{ id: string; webViewLink?: string } | null>((resolve) => {
      setPendingDrivePdf({ blob, fileName, resolve });
    });
  };

  const confirmAndUploadPdfToDrive = async () => {
    if (!pendingDrivePdf) return;
    const { blob, fileName, resolve } = pendingDrivePdf;
    setPendingDrivePdf(null);
    try {
      let token = getCachedDriveToken();
      if (!token) {
        const authRes = await connectGoogleDrivePopup();
        token = authRes.accessToken;
      }
      const rootFolder = await ensureDriveFolder(token, settings.driveFolderName);
      const uploaded = await uploadBlobToDrive(token, rootFolder.id, fileName, blob, 'application/pdf');
      showToast(`"${fileName}" সফলভাবে Google Drive-এ সংরক্ষিত হয়েছে।`);
      resolve({ id: uploaded.id, webViewLink: uploaded.webViewLink });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Drive আপলোড ব্যর্থ হয়েছে।');
      resolve(null);
    }
  };

  if (!currentUser) {
    return <AuthScreen onAuthenticated={(user) => setCurrentUser(user)} />;
  }

  const navItems: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
    { key: 'directory', label: 'জনশক্তি', icon: Users },
    { key: 'attendance', label: 'হাজিরা', icon: CalendarCheck },
    { key: 'reports', label: 'রিপোর্ট', icon: BarChart3 },
    { key: 'settings', label: 'ড্রাইভ ও সেটিংস', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800">
          {settings.logoDataUrl ? (
            <img src={settings.logoDataUrl} alt="Logo" className="w-9 h-9 rounded-lg object-contain shrink-0" />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-display font-bold shrink-0">
              জ
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
              কালিগঞ্জ জনশক্তি
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              গাজীপুর জেলা
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{currentUser.name}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {ROLE_LABELS[currentUser.role]}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 sm:h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {navItems.find((n) => n.key === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="থিম পরিবর্তন"
              title="ডার্ক / লাইট মোড"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifs((v) => !v)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 relative"
                aria-label="নোটিফিকেশন"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center px-1 tabular-nums">
                    {toBnNum(unreadCount)}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      রিয়েল-টাইম নোটিফিকেশন
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest('/api/notifications/read-all', { method: 'POST' });
                        await loadWorkspace();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      <Check className="w-3 h-3" /> সব পঠিত
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">কোনো নোটিফিকেশন নেই</div>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <div key={n.id} className="p-3 text-xs space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-white">{n.title}</div>
                          <div className="text-slate-600 dark:text-slate-300">{n.message}</div>
                          <div className="text-[10px] text-slate-400">{formatBnDateTime(n.createdAt)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              aria-label="লগআউট"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {loading && members.length === 0 && (
            <div className="mb-4 text-xs text-slate-500">তথ্য লোড হচ্ছে...</div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardHome
              currentUser={currentUser}
              members={members}
              programs={programs}
              settings={settings}
              onNavigate={setActiveTab}
              onAddNewMember={() => {
                setEditingMember(null);
                setShowMemberModal(true);
              }}
            />
          )}

          {activeTab === 'directory' && (
            <ManpowerDirectory
              members={members}
              currentUser={currentUser}
              settings={settings}
              onAddNew={() => {
                setEditingMember(null);
                setShowMemberModal(true);
              }}
              onEdit={(m) => {
                setEditingMember(m);
                setShowMemberModal(true);
              }}
              onDelete={handleDeleteMember}
              onSaveA4ToDrive={async (blob, fileName) => {
                await handleSavePdfToDrive(blob, fileName);
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceManager
              members={members}
              programs={programs}
              currentUser={currentUser}
              settings={settings}
              onCreateProgram={async (payload) => {
                const res = await apiRequest<{ program: ProgramSession }>('/api/programs', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
                return res.program;
              }}
              onUpdateProgram={async (id, payload) => {
                const res = await apiRequest<{ program: ProgramSession }>(`/api/programs/${id}`, {
                  method: 'PUT',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
                return res.program;
              }}
              onDeleteProgram={async (id) => {
                if (!window.confirm('এই প্রোগ্রামের হাজিরা মুছে ফেলতে চান?')) return;
                await apiRequest(`/api/programs/${id}`, { method: 'DELETE' });
                await loadWorkspace();
                showToast('প্রোগ্রাম মুছে ফেলা হয়েছে।');
              }}
              onSaveA4ToDrive={async (blob, fileName) => {
                await handleSavePdfToDrive(blob, fileName);
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsAndAnalytics
              members={members}
              programs={programs}
              reports={reports}
              currentUser={currentUser}
              settings={settings}
              onArchiveReport={async (payload) => {
                const res = await apiRequest<{ report: ArchivedReport }>('/api/reports', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
                return res.report;
              }}
              onDeleteReport={async (id) => {
                await apiRequest(`/api/reports/${id}`, { method: 'DELETE' });
                await loadWorkspace();
              }}
              onSaveReportPdfToDrive={handleSavePdfToDrive}
              onToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <DriveAndSettings
              currentUser={currentUser}
              members={members}
              programs={programs}
              reports={reports}
              collectionLinks={collectionLinks}
              settings={settings}
              accounts={accounts}
              onUpdateSettings={async (payload) => {
                await apiRequest('/api/settings', {
                  method: 'PUT',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
              }}
              onUpdateProfile={async (payload) => {
                const res = await apiRequest<{ user: AuthUser }>('/api/profile', {
                  method: 'PUT',
                  body: JSON.stringify(payload),
                });
                setCurrentUser(res.user);
              }}
              onCreateCollectionLink={async (payload) => {
                await apiRequest('/api/collection-links', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
              }}
              onToggleCollectionLink={async (id, active) => {
                await apiRequest(`/api/collection-links/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ active }),
                });
                await loadWorkspace();
              }}
              onCreateAccount={async (payload) => {
                await apiRequest('/api/accounts', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
              }}
              onUpdateAccount={async (id, payload) => {
                await apiRequest(`/api/accounts/${id}`, {
                  method: 'PUT',
                  body: JSON.stringify(payload),
                });
                await loadWorkspace();
              }}
              onRestoreBackup={async (data) => {
                await apiRequest('/api/backup/restore', {
                  method: 'POST',
                  body: JSON.stringify(data),
                });
                await loadWorkspace();
              }}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`flex flex-col items-center justify-center h-full min-w-[44px] ${
                active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-0.5 truncate max-w-[64px]">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Add/Edit Manpower Modal */}
      {showMemberModal && (
        <ManpowerModal
          initial={editingMember}
          currentUser={currentUser}
          onClose={() => {
            setShowMemberModal(false);
            setEditingMember(null);
          }}
          onSave={handleSaveMember}
        />
      )}

      {/* Drive Single PDF Upload Confirmation Modal */}
      {pendingDrivePdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Google Drive-এ PDF সংরক্ষণ নিশ্চিত করুন
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              আপনি কি <strong>{pendingDrivePdf.fileName}</strong> ফাইলটি Google Drive-এর{' '}
              <strong>"{settings.driveFolderName}"</strong> ফোল্ডারে আপলোড করতে চান?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  pendingDrivePdf.resolve(null);
                  setPendingDrivePdf(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={confirmAndUploadPdfToDrive}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                আপলোড করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Sync Status */}
      <OfflineIndicator pendingQueueCount={pendingQueue.length} onSyncNow={syncOfflineQueue} />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="no-print fixed top-16 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold shadow-lg">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} aria-label="বন্ধ">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
