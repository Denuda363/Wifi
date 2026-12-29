import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  ReceiptText,
  RefreshCw,
  Settings,
  Trophy,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AccountingReportView } from './components/AccountingReportView';
import { AuthView } from './components/AuthView';
import { ToastBanner } from './components/CommonUI';
import { CustomersView } from './components/CustomersView';
import { DashboardAndReportsView } from './components/DashboardAndReportsView';
import { ExpensesView } from './components/ExpensesView';
import { MemberFinanceReportView } from './components/MemberFinanceReportView';
import { MemberReportsAndChatView } from './components/MemberReportsAndChatView';
import { NetworkRequestsView } from './components/NetworkRequestsView';
import { NotificationBell } from './components/NotificationBell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PaymentsView } from './components/PaymentsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RankingsView } from './components/RankingsView';
import { SettingsView } from './components/SettingsView';
import { apiRequest, setAuthToken, setOnUnauthorized } from './lib/api';
import { getCurrentPeriod } from './lib/format';
import {
  getBrowserNotificationPermission,
  getNotificationPrefs,
  isIOSNonStandalone,
  playNotificationChime,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  showBrowserNotification,
  updateTabBadge,
} from './lib/notifications';
import type { NotificationPrefs } from './lib/notifications';
import type {
  AuthStatusResponse,
  CompanyProfile,
  DashboardData,
  NotificationItem,
  UserPublic,
  WifiPackage,
} from './types';

type NavKey =
  | 'dashboard'
  | 'customers'
  | 'payments'
  | 'expenses'
  | 'network'
  | 'rankings'
  | 'member_reports'
  | 'reports'
  | 'settings';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [customerInitialFilter, setCustomerInitialFilter] = useState<string>('all');
  const [customerInitialSubTab, setCustomerInitialSubTab] = useState<'list' | 'requests'>('list');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [period, setPeriod] = useState<string>(getCurrentPeriod());
  const [monthsRange, setMonthsRange] = useState<6 | 12>(6);

  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [packages, setPackages] = useState<WifiPackage[]>([]);
  const [members, setMembers] = useState<UserPublic[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => getNotificationPrefs());
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(
    () => getBrowserNotificationPermission()
  );
  const [testingNotification, setTestingNotification] = useState(false);
  const [notifBarOpenSignal, setNotifBarOpenSignal] = useState(0);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('netkelola_notif_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    activeUserIdRef.current = currentUser?.id ?? null;
  }, [currentUser?.id]);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setCompany(null);
    setPackages([]);
    setMembers([]);
    setNotifications([]);
    setDashboard(null);
    activeUserIdRef.current = null;
    seenNotifIdsRef.current = null;
    setActiveNav('dashboard');
    apiRequest<AuthStatusResponse>('/api/auth/status')
      .then((st) => setAuthStatus(st))
      .catch(() => null);
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      handleLogout();
    });
    return () => setOnUnauthorized(null);
  }, [handleLogout]);

  // Initial auth status check
  useEffect(() => {
    apiRequest<AuthStatusResponse>('/api/auth/status')
      .then((st) => {
        setAuthStatus(st);
        setBootError(null);
      })
      .catch((err: unknown) => {
        setBootError(err instanceof Error ? err.message : 'Tidak dapat terhubung ke server.');
      });
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!currentUser) return;
    setLoadingDash(true);
    try {
      const requestedUserId = currentUser.id;
      const [compData, pkgList, notifList, dashData] = await Promise.all([
        apiRequest<CompanyProfile>('/api/company'),
        apiRequest<WifiPackage[]>('/api/packages'),
        apiRequest<NotificationItem[]>('/api/notifications'),
        apiRequest<DashboardData>(
          `/api/dashboard?period=${encodeURIComponent(period)}&months=${monthsRange}`
        ),
      ]);
      if (activeUserIdRef.current !== requestedUserId) return;
      setCompany(compData);
      setLogoFailed(false);
      setPackages(pkgList);
      setNotifications(notifList.filter((n) => n.userId === requestedUserId));
      setDashboard(dashData);
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(notifList.map((n) => n.id));
      } else {
        for (const n of notifList) {
          seenNotifIdsRef.current.add(n.id);
        }
      }

      if (currentUser.role === 'super_user') {
        const memList = await apiRequest<UserPublic[]>(
          `/api/members?period=${encodeURIComponent(period)}`
        );
        setMembers(memList);
      } else {
        setMembers([]);
      }
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat data dashboard.');
    } finally {
      setLoadingDash(false);
    }
  }, [currentUser, period, monthsRange, notify]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData, refreshTick]);

  const syncNotificationsAndCounts = useCallback(async () => {
    if (!currentUser) return;
    const requestedUserId = currentUser.id;
    try {
      const [notifList, dashData] = await Promise.all([
        apiRequest<NotificationItem[]>('/api/notifications'),
        apiRequest<DashboardData>(
          `/api/dashboard?period=${encodeURIComponent(period)}&months=${monthsRange}`
        ),
      ]);
      if (activeUserIdRef.current !== requestedUserId) return;
      const ownNotifs = notifList.filter((n) => n.userId === requestedUserId);
      setDashboard(dashData);
      if (seenNotifIdsRef.current !== null) {
        const newlyArrivedList = ownNotifs.filter(
          (n) => !n.isRead && !seenNotifIdsRef.current!.has(n.id)
        );
        if (newlyArrivedList.length > 0) {
          const latest = newlyArrivedList[0];
          notify('success', latest.title);
          if (notifPrefs.soundEnabled) {
            playNotificationChime();
          }
          if (notifPrefs.desktopEnabled && getBrowserNotificationPermission() === 'granted') {
            showBrowserNotification(latest.title, latest.message);
          }
        }
      }
      seenNotifIdsRef.current = new Set(ownNotifs.map((n) => n.id));
      setNotifications(ownNotifs);
    } catch {
      // Ignore transient background poll errors
    }
  }, [currentUser, period, monthsRange, notify, notifPrefs.soundEnabled, notifPrefs.desktopEnabled]);

  // Update browser tab title badge with unread notification count
  useEffect(() => {
    if (!currentUser) {
      updateTabBadge(0, authStatus?.company.name || 'NetKelola WiFi');
      return;
    }
    const unread = notifications.filter((n) => !n.isRead).length;
    updateTabBadge(unread, company?.name || authStatus?.company.name || 'NetKelola WiFi');
  }, [currentUser, notifications, company?.name, authStatus?.company.name]);

  // Refresh notifications & sidebar badges every 10s and when tab gains focus
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      syncNotificationsAndCounts();
    }, 10000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        syncNotificationsAndCounts();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [currentUser, syncNotificationsAndCounts]);

  // Listen to Service Worker messages when a user taps a device notification
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_NOTIFICATIONS') {
        setNotifBarOpenSignal((s) => s + 1);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, []);

  function handleToggleSound() {
    setNotifPrefs((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveNotificationPrefs(next);
      if (next.soundEnabled) playNotificationChime();
      notify('success', next.soundEnabled ? 'Suara notifikasi diaktifkan.' : 'Suara notifikasi dimatikan.');
      return next;
    });
  }

  async function handleToggleDesktop() {
    if (notifPrefs.desktopEnabled && browserPermission === 'granted') {
      const next = { ...notifPrefs, desktopEnabled: false };
      setNotifPrefs(next);
      saveNotificationPrefs(next);
      notify('success', 'Notifikasi perangkat dinonaktifkan.');
      return;
    }
    if (isIOSNonStandalone() && getBrowserNotificationPermission() === 'unsupported') {
      notify(
        'error',
        'Di iPhone/iPad, silakan install aplikasi ke Layar Utama lewat Safari terlebih dahulu agar notifikasi perangkat aktif.'
      );
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm === 'granted') {
      const next = { ...notifPrefs, desktopEnabled: true };
      setNotifPrefs(next);
      saveNotificationPrefs(next);
      await showBrowserNotification(
        'Notifikasi Perangkat Aktif',
        `Pemberitahuan ${company?.name || 'NetKelola WiFi'} sekarang muncul langsung di perangkat Anda.`
      );
      notify('success', 'Notifikasi perangkat berhasil diaktifkan.');
    } else if (perm === 'denied') {
      notify('error', 'Izin notifikasi ditolak browser. Aktifkan izin melalui pengaturan situs di address bar.');
    } else {
      notify(
        'error',
        isIOSNonStandalone()
          ? 'Install aplikasi ke Layar Utama Safari untuk mengaktifkan notifikasi iPhone/iPad.'
          : 'Browser ini tidak mendukung notifikasi perangkat secara langsung.'
      );
    }
  }

  async function handleSendTestNotification() {
    setTestingNotification(true);
    try {
      const created = await apiRequest<NotificationItem>('/api/notifications/test', {
        method: 'POST',
      });
      seenNotifIdsRef.current?.add(created.id);
      setNotifications((prev) => [created, ...prev]);
      if (notifPrefs.soundEnabled) playNotificationChime();
      let shownOnDevice = false;
      if (notifPrefs.desktopEnabled && getBrowserNotificationPermission() === 'granted') {
        shownOnDevice = await showBrowserNotification(created.title, created.message);
      }
      notify(
        'success',
        shownOnDevice
          ? 'Notifikasi tes terkirim ke Bar Notifikasi & perangkat Anda.'
          : 'Notifikasi tes berhasil masuk ke Bar Notifikasi.'
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengirim notifikasi tes.');
    } finally {
      setTestingNotification(false);
    }
  }

  async function handleMarkRead(id: string) {
    const prev = notifications;
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
    } catch (err: unknown) {
      setNotifications(prev);
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status notifikasi.');
    }
  }

  async function handleMarkAllRead() {
    const prev = notifications;
    setNotifications((list) => list.map((n) => ({ ...n, isRead: true })));
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
    } catch (err: unknown) {
      setNotifications(prev);
      notify('error', err instanceof Error ? err.message : 'Gagal menandai semua notifikasi.');
    }
  }

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center">
          <h1 className="text-base font-semibold text-slate-900">Gagal Menghubungi Server</h1>
          <p className="mt-2 text-sm text-slate-500">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
        <span className="text-sm">Memuat aplikasi...</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthView
          authStatus={authStatus}
          onAuthenticated={(_token, user) => {
            setNotifications([]);
            setDashboard(null);
            setMembers([]);
            seenNotifIdsRef.current = null;
            activeUserIdRef.current = user.id;
            setCurrentUser(user);
            setActiveNav('dashboard');
            setAuthStatus((prev) => (prev ? { ...prev, needsSetup: false } : prev));
          }}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
        <OfflineIndicator />
      </>
    );
  }

  const isSuper = currentUser.role === 'super_user';
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const pendingReqCount = dashboard?.summary.pendingRequestsCount || 0;
  const pendingCustomerReqCount = dashboard?.summary.pendingCustomerRequestsCount || 0;
  const reportChatBadge =
    (dashboard?.summary.unreadReportsCount || 0) + (dashboard?.summary.unreadMessagesCount || 0);

  const navItems: Array<{ key: NavKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      key: 'customers',
      label: 'Pelanggan',
      icon: <Users className="h-4 w-4" />,
      badge: pendingCustomerReqCount > 0 ? pendingCustomerReqCount : undefined,
    },
    { key: 'payments', label: 'Pembayaran', icon: <Wallet className="h-4 w-4" /> },
    ...(isSuper
      ? [{ key: 'expenses' as NavKey, label: 'Pengeluaran', icon: <ReceiptText className="h-4 w-4" /> }]
      : []),
    {
      key: 'network',
      label: 'Pengajuan Jaringan',
      icon: <WifiOff className="h-4 w-4" />,
      badge: pendingReqCount > 0 ? pendingReqCount : undefined,
    },
    { key: 'rankings', label: 'Peringkat Member', icon: <Trophy className="h-4 w-4" /> },
    {
      key: 'member_reports',
      label: 'Laporan & Chat',
      icon: <FileText className="h-4 w-4" />,
      badge: reportChatBadge > 0 ? reportChatBadge : undefined,
    },
    { key: 'reports', label: 'Laporan Keuangan', icon: <BarChart3 className="h-4 w-4" /> },
    { key: 'settings', label: isSuper ? 'Pengaturan' : 'Akun & Password', icon: <Settings className="h-4 w-4" /> },
  ];

  const activeTitleMap: Record<NavKey, string> = {
    dashboard: 'Dashboard',
    customers: 'Data Pelanggan WiFi',
    payments: 'Riwayat Pembayaran',
    expenses: 'Pengeluaran Usaha',
    network: 'Pengajuan Putus & Sambung',
    rankings: 'Peringkat Member',
    member_reports: 'Laporan Rekap & Chat',
    reports: isSuper ? 'Laporan Keuangan & Akuntansi' : 'Laporan Keuangan',
    settings: isSuper ? 'Pengaturan & Profil Perusahaan' : 'Pengaturan Akun',
  };

  function selectNav(key: NavKey, filter = 'all', customerSubTab: 'list' | 'requests' = 'list') {
    if (key === 'customers') {
      setCustomerInitialFilter(filter);
      setCustomerInitialSubTab(customerSubTab);
    }
    setActiveNav(key);
    setMobileMenuOpen(false);
  }

  const brandName = company?.name || authStatus.company.name || 'NetKelola WiFi';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5 shrink-0">
        {company?.logoUrl && !logoFailed ? (
          <img
            src={company.logoUrl}
            alt={brandName}
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="h-8 w-8 rounded-lg border border-slate-200 object-contain p-0.5 shrink-0"
          />
        ) : (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Wifi className="h-4 w-4" />
          </div>
        )}
        <span className="truncate text-sm font-bold tracking-tight text-slate-900">
          {brandName}
        </span>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Menu utama">
        {navItems.map((item) => {
          const active = activeNav === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => selectNav(item.key)}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={active ? 'text-emerald-700' : 'text-slate-400'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account footer */}
      <div className="border-t border-slate-100 p-4 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">
              {currentUser.fullName}
            </div>
            <div className="truncate text-xs text-slate-500">
              @{currentUser.username} · {isSuper ? 'Super User' : 'Member'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            title="Keluar"
            aria-label="Keluar dari akun"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-64 max-w-[80vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Tutup menu"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap truncate">
                <span>{isSuper ? 'Super User' : 'Member'}</span>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-slate-900 truncate">{activeTitleMap[activeNav]}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" brandName={brandName} />

            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              title="Muat ulang data"
              aria-label="Muat ulang data"
            >
              <RefreshCw className={`h-4 w-4 ${loadingDash ? 'animate-spin' : ''}`} />
            </button>

            <NotificationBell
              notifications={notifications}
              unreadCount={unreadCount}
              prefs={notifPrefs}
              browserPermission={browserPermission}
              testingNotification={testingNotification}
              openSignal={notifBarOpenSignal}
              onToggleDesktop={handleToggleDesktop}
              onToggleSound={handleToggleSound}
              onSendTest={handleSendTestNotification}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
              onOpenNetworkTab={() => selectNav('network')}
              onSelectNotification={(kind, title) => {
                const lowerTitle = (title || '').toLowerCase();
                if (kind === 'pelanggan') {
                  selectNav('customers', 'all', 'requests');
                } else if (
                  kind === 'tolak' &&
                  (lowerTitle.includes('pelanggan') ||
                    lowerTitle.includes('perubahan data') ||
                    lowerTitle.includes('hapus pelanggan'))
                ) {
                  selectNav('customers', 'all', 'requests');
                } else if (kind === 'laporan' || kind === 'pesan') {
                  selectNav('member_reports');
                } else if (kind === 'pembayaran') {
                  selectNav('payments');
                } else if (kind === 'info') {
                  if (lowerTitle.includes('menunggak')) {
                    selectNav('customers', 'menunggak');
                  } else if (lowerTitle.includes('jatuh tempo')) {
                    selectNav('customers', 'mendekati');
                  } else {
                    selectNav('dashboard');
                  }
                } else {
                  selectNav('network');
                }
              }}
              onRefresh={() => syncNotificationsAndCounts()}
            />
          </div>
        </header>

        {/* Inline prompt to enable device notifications once per session */}
        {!notifBannerDismissed && browserPermission === 'default' && (
          <div className="mx-auto w-full max-w-[1320px] px-4 pt-4 sm:px-6 lg:px-8 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3">
              <div className="text-xs leading-relaxed text-emerald-950">
                <strong className="font-semibold">Aktifkan notifikasi di perangkat ini?</strong>{' '}
                <span className="text-emerald-800">
                  Agar pemberitahuan pengajuan, pembayaran, dan status jaringan langsung tampil di layar HP atau komputer Anda.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setNotifBannerDismissed(true);
                    try {
                      sessionStorage.setItem('netkelola_notif_banner_dismissed', '1');
                    } catch {
                      // ignore
                    }
                  }}
                  className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                >
                  Nanti
                </button>
                <button
                  type="button"
                  onClick={handleToggleDesktop}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Izinkan Notifikasi
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main viewport */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeNav === 'dashboard' && (
            <DashboardAndReportsView
              mode="dashboard"
              currentUser={currentUser}
              company={company}
              data={dashboard}
              loading={loadingDash}
              period={period}
              monthsRange={monthsRange}
              onChangePeriod={setPeriod}
              onChangeMonthsRange={setMonthsRange}
              onNavigateCustomers={(filter) => selectNav('customers', filter || 'all')}
              onNavigateNetwork={() => selectNav('network')}
            />
          )}

          {activeNav === 'reports' && !isSuper && (
            <MemberFinanceReportView
              currentUser={currentUser}
              company={company}
              period={period}
              onChangePeriod={setPeriod}
              onNavigateSubmitReport={() => selectNav('member_reports')}
              onNotify={notify}
            />
          )}

          {activeNav === 'expenses' && isSuper && (
            <ExpensesView
              period={period}
              onChangePeriod={setPeriod}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
            />
          )}

          {activeNav === 'reports' && isSuper && (
            <AccountingReportView
              currentUser={currentUser}
              company={company}
              period={period}
              onChangePeriod={setPeriod}
              onNavigateExpenses={() => selectNav('expenses')}
              onNavigateCustomers={(filter) => selectNav('customers', filter || 'all')}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
            />
          )}

          {activeNav === 'customers' && (
            <CustomersView
              currentUser={currentUser}
              company={company}
              packages={packages}
              members={members}
              period={period}
              onChangePeriod={setPeriod}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
              initialFilter={customerInitialFilter}
              initialSubTab={customerInitialSubTab}
            />
          )}

          {activeNav === 'payments' && (
            <PaymentsView
              currentUser={currentUser}
              company={company}
              period={period}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
            />
          )}

          {activeNav === 'network' && (
            <NetworkRequestsView
              currentUser={currentUser}
              company={company}
              period={period}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
            />
          )}

          {activeNav === 'rankings' && (
            <RankingsView
              currentUser={currentUser}
              period={period}
              onChangePeriod={setPeriod}
              onNotify={notify}
            />
          )}

          {activeNav === 'member_reports' && (
            <MemberReportsAndChatView
              currentUser={currentUser}
              company={company}
              members={members}
              onDataChanged={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              company={company}
              packages={packages}
              members={members}
              onCompanyUpdated={(updated) => {
                setCompany(updated);
                setLogoFailed(false);
                setAuthStatus((prev) =>
                  prev
                    ? {
                        ...prev,
                        company: {
                          name: updated.name,
                          tagline: updated.tagline,
                          logoUrl: updated.logoUrl,
                        },
                      }
                    : prev
                );
              }}
              onRefreshAll={() => setRefreshTick((t) => t + 1)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <OfflineIndicator />
    </div>
  );
}
