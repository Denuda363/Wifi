import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
import { DeveloperModeOverlay, useSecretDevTrigger } from './components/DeveloperModeOverlay';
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
  isStandaloneMode,
  playNotificationChime,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  showBrowserNotification,
  subscribeToWebPush,
  syncExistingWebPushSubscription,
  unlinkWebPushFromCurrentUser,
  unsubscribeFromWebPush,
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
  | 'member_reports'
  | 'reports'
  | 'rankings'
  | 'settings';

type FinanceSubTab = 'overview' | 'payments' | 'expenses';
type CommSubTab = 'reports' | 'network';

function getUserInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>('overview');
  const [commSubTab, setCommSubTab] = useState<CommSubTab>('reports');
  const [customerInitialFilter, setCustomerInitialFilter] = useState<string>('all');
  const [customerInitialSubTab, setCustomerInitialSubTab] = useState<'list' | 'requests'>('list');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [devModeOpen, setDevModeOpen] = useState(false);
  const openDevMode = useCallback(() => setDevModeOpen(true), []);
  const { registerLogoTap } = useSecretDevTrigger(openDevMode);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('netkelola_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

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
  const [pushActive, setPushActive] = useState(false);
  const [notifBarOpenSignal, setNotifBarOpenSignal] = useState(0);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('netkelola_notif_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const syncNotificationsRef = useRef<() => Promise<void>>(async () => {});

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
    // Unlink push endpoint from this account BEFORE clearing the Bearer token
    void unlinkWebPushFromCurrentUser();
    setPushActive(false);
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
    setFinanceSubTab('overview');
    setCommSubTab('reports');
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
        if (!st || typeof st !== 'object' || !st.company) {
          throw new Error(
            'Respons server tidak valid. Pastikan backend Node.js (server.ts) aktif di alamat ini.'
          );
        }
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
          if (
            !pushActive &&
            notifPrefs.desktopEnabled &&
            getBrowserNotificationPermission() === 'granted'
          ) {
            showBrowserNotification(latest.title, latest.message);
          }
        }
      }
      seenNotifIdsRef.current = new Set(ownNotifs.map((n) => n.id));
      setNotifications(ownNotifs);
    } catch {
      // Ignore transient background poll errors
    }
  }, [
    currentUser,
    period,
    monthsRange,
    notify,
    notifPrefs.soundEnabled,
    notifPrefs.desktopEnabled,
    pushActive,
  ]);

  useEffect(() => {
    syncNotificationsRef.current = syncNotificationsAndCounts;
  }, [syncNotificationsAndCounts]);

  // Bind / refresh Web Push subscription strictly for the active logged-in account
  useEffect(() => {
    if (!currentUser) {
      setPushActive(false);
      return;
    }
    const perm = getBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm !== 'granted' || !notifPrefs.desktopEnabled) {
      setPushActive(false);
      return;
    }
    let cancelled = false;
    const requestedUserId = currentUser.id;
    const run = async () => {
      const res = isStandaloneMode()
        ? await subscribeToWebPush()
        : await syncExistingWebPushSubscription();
      if (!cancelled && activeUserIdRef.current === requestedUserId) {
        setPushActive(res.subscribed);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [currentUser, notifPrefs.desktopEnabled]);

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

  // Listen to Service Worker messages for notification clicks, incoming pushes & key rotation
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const type = event.data?.type;
      if (type === 'OPEN_NOTIFICATIONS') {
        setNotifBarOpenSignal((s) => s + 1);
      } else if (type === 'PUSH_RECEIVED') {
        void syncNotificationsRef.current();
      } else if (type === 'PUSH_SUBSCRIPTION_CHANGED' && activeUserIdRef.current) {
        void syncExistingWebPushSubscription().then((res) => {
          setPushActive(res.subscribed);
        });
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
      setPushActive(false);
      await unsubscribeFromWebPush();
      notify('success', 'Notifikasi perangkat & Web Push dinonaktifkan.');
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
      const pushRes = await subscribeToWebPush();
      setPushActive(pushRes.subscribed);
      if (pushRes.subscribed) {
        await showBrowserNotification(
          'Web Push Perangkat Aktif',
          `Pemberitahuan ${company?.name || 'NetKelola WiFi'} sekarang terkirim ke perangkat Anda meski aplikasi ditutup.`
        );
        notify('success', 'Notifikasi perangkat & Web Push berhasil diaktifkan.');
      } else {
        await showBrowserNotification(
          'Notifikasi Perangkat Aktif',
          `Pemberitahuan ${company?.name || 'NetKelola WiFi'} sekarang muncul langsung di perangkat Anda.`
        );
        notify(
          'success',
          pushRes.reason
            ? `Notifikasi perangkat aktif. (${pushRes.reason})`
            : 'Notifikasi perangkat berhasil diaktifkan.'
        );
      }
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
      let shownOnDevice = pushActive;
      if (
        !pushActive &&
        notifPrefs.desktopEnabled &&
        getBrowserNotificationPermission() === 'granted'
      ) {
        shownOnDevice = await showBrowserNotification(created.title, created.message);
      }
      notify(
        'success',
        pushActive
          ? 'Notifikasi tes terkirim via Web Push ke perangkat Anda.'
          : shownOnDevice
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
          onSecretTrigger={registerLogoTap}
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
        <DeveloperModeOverlay open={devModeOpen} onClose={() => setDevModeOpen(false)} />
      </>
    );
  }

  const isSuper = currentUser.role === 'super_user';
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const pendingReqCount = dashboard?.summary.pendingRequestsCount || 0;
  const pendingCustomerReqCount = dashboard?.summary.pendingCustomerRequestsCount || 0;
  const reportChatBadge =
    (dashboard?.summary.unreadReportsCount || 0) + (dashboard?.summary.unreadMessagesCount || 0);

  const combinedCommBadge = reportChatBadge + pendingReqCount;

  const navGroups: Array<{
    label: string;
    items: Array<{
      key: NavKey;
      label: string;
      hint?: string;
      icon: React.ReactNode;
      badge?: number;
    }>;
  }> = [
    {
      label: 'Utama',
      items: [
        {
          key: 'dashboard',
          label: 'Dashboard',
          icon: <LayoutDashboard className="h-4 w-4" />,
        },
        {
          key: 'customers',
          label: 'Pelanggan',
          icon: <Users className="h-4 w-4" />,
          badge: pendingCustomerReqCount > 0 ? pendingCustomerReqCount : undefined,
        },
      ],
    },
    {
      label: 'Operasional',
      items: [
        {
          key: 'member_reports',
          label: 'Laporan & Chat',
          hint: 'Rekap, Chat & Jaringan',
          icon: <FileText className="h-4 w-4" />,
          badge: combinedCommBadge > 0 ? combinedCommBadge : undefined,
        },
        {
          key: 'reports',
          label: 'Laporan Keuangan',
          hint: isSuper ? 'Akuntansi, Bayar & Biaya' : 'Laporan & Pembayaran',
          icon: <BarChart3 className="h-4 w-4" />,
        },
        {
          key: 'rankings',
          label: 'Peringkat Member',
          icon: <Trophy className="h-4 w-4" />,
        },
      ],
    },
    {
      label: 'Sistem',
      items: [
        {
          key: 'settings',
          label: isSuper ? 'Pengaturan' : 'Akun & Password',
          icon: <Settings className="h-4 w-4" />,
        },
      ],
    },
  ];

  const activeTitleMap: Record<NavKey, string> = {
    dashboard: 'Dashboard',
    customers: 'Data Pelanggan WiFi',
    member_reports:
      commSubTab === 'network'
        ? 'Laporan & Chat / Pengajuan Jaringan'
        : 'Laporan Rekap & Chat',
    reports:
      financeSubTab === 'payments'
        ? 'Laporan Keuangan / Pembayaran'
        : financeSubTab === 'expenses' && isSuper
        ? 'Laporan Keuangan / Pengeluaran'
        : isSuper
        ? 'Laporan Keuangan & Akuntansi'
        : 'Laporan Keuangan',
    rankings: 'Peringkat Member',
    settings: isSuper ? 'Pengaturan & Profil Perusahaan' : 'Pengaturan Akun',
  };

  function selectNav(
    key: NavKey,
    opts?: {
      filter?: string;
      customerSubTab?: 'list' | 'requests';
      financeTab?: FinanceSubTab;
      commTab?: CommSubTab;
    }
  ) {
    if (key === 'customers') {
      setCustomerInitialFilter(opts?.filter ?? 'all');
      setCustomerInitialSubTab(opts?.customerSubTab ?? 'list');
    } else if (key === 'reports' && opts?.financeTab) {
      setFinanceSubTab(opts.financeTab);
    } else if (key === 'member_reports' && opts?.commTab) {
      setCommSubTab(opts.commTab);
    }
    setActiveNav(key);
    setMobileMenuOpen(false);
  }

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('netkelola_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }

  const brandName = company?.name || authStatus.company.name || 'NetKelola WiFi';

  const renderSidebarContent = (collapsed: boolean, isMobile = false) => (
    <div
      className={`nk-sidebar-shell flex h-full flex-col text-white ${
        collapsed ? 'nk-sidebar-collapsed' : ''
      }`}
    >
      {/* Brand header */}
      <div
        className={`relative z-[1] flex h-[72px] shrink-0 items-center border-b border-emerald-300/10 ${
          collapsed ? 'justify-center px-3' : 'gap-3 px-5'
        }`}
      >
        {company?.logoUrl && !logoFailed ? (
          <img
            src={company.logoUrl}
            alt={brandName}
            referrerPolicy="no-referrer"
            onClick={registerLogoTap}
            onError={() => setLogoFailed(true)}
            className="nk-sidebar-brand-gem h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-1 select-none"
          />
        ) : (
          <div
            onClick={registerLogoTap}
            className="nk-sidebar-brand-gem flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white select-none"
          >
            <Wifi className="h-5 w-5" />
          </div>
        )}
        {!collapsed && (
          <div className="min-w-0 flex-1 pr-6 lg:pr-0">
            <div className="truncate text-[15px] font-bold tracking-tight text-white">
              {brandName}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-emerald-300/75">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
              {isSuper ? 'Command Center' : 'Portal Member'}
            </div>
          </div>
        )}
        {isMobile && (
          <button
            type="button"
            data-nk-no-magnet="1"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute right-3 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Grouped navigation */}
      <nav
        className={`relative z-[1] flex-1 overflow-y-auto py-5 ${
          collapsed ? 'space-y-4 px-2.5' : 'space-y-5 px-3.5'
        }`}
        aria-label="Menu utama"
      >
        {navGroups.map((group) => (
          <div key={group.label}>
            {!collapsed ? (
              <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-200/40">
                {group.label}
              </div>
            ) : (
              <div className="mx-auto mb-2.5 h-px w-7 bg-emerald-200/15" aria-hidden="true" />
            )}
            <div className="space-y-1.5">
              {group.items.map((item) => {
                const active = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-nk-no-magnet="1"
                    title={collapsed ? item.label : undefined}
                    onClick={() => selectNav(item.key)}
                    className={`nk-nav-item flex w-full items-center rounded-xl text-left ${
                      collapsed
                        ? 'justify-center px-1.5 py-2'
                        : 'justify-between gap-2.5 px-2.5 py-2.5'
                    } ${active ? 'nk-nav-item-active' : 'nk-nav-item-idle'}`}
                  >
                    {active && <span className="nk-nav-sheen" aria-hidden="true" />}
                    <span
                      className={`relative z-[1] flex items-center min-w-0 ${
                        collapsed ? 'justify-center' : 'gap-2.5'
                      }`}
                    >
                      <span className="nk-nav-icon-pod">{item.icon}</span>
                      {!collapsed && (
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold leading-tight">
                            {item.label}
                          </span>
                          {item.hint && (
                            <span
                              className={`mt-0.5 block truncate text-[10.5px] leading-tight ${
                                active ? 'text-emerald-50/85' : 'text-slate-400/75'
                              }`}
                            >
                              {item.hint}
                            </span>
                          )}
                        </span>
                      )}
                    </span>

                    {!collapsed && (
                      <span className="relative z-[1] flex shrink-0 items-center gap-1.5">
                        {item.badge !== undefined && (
                          <span
                            className={`nk-badge-pop rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums leading-tight ${
                              active
                                ? 'bg-white text-emerald-800'
                                : 'bg-amber-400/95 text-slate-950'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                        {active && (
                          <span className="nk-nav-active-beacon" aria-hidden="true" />
                        )}
                      </span>
                    )}

                    {collapsed && item.badge !== undefined && (
                      <span className="nk-badge-pop absolute right-1 top-1 flex min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9.5px] font-bold leading-[16px] text-slate-950 tabular-nums">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account footer dock */}
      <div className="relative z-[1] shrink-0 p-3">
        <div
          className={`nk-sidebar-dock flex items-center rounded-2xl ${
            collapsed ? 'flex-col gap-2.5 px-2 py-3' : 'justify-between gap-2.5 p-2.5'
          }`}
        >
          <div className={`flex items-center min-w-0 ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-xs font-bold text-white shadow-inner ring-1 ring-emerald-300/35">
              {getUserInitials(currentUser.fullName)}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#081d1a] bg-emerald-400" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {currentUser.fullName}
                </div>
                <div className="truncate text-[11px] text-emerald-200/65">
                  @{currentUser.username} · {isSuper ? 'Super' : 'Member'}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            data-nk-no-magnet="1"
            onClick={handleLogout}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-slate-300 transition-colors hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-rose-200"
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
    <div className="relative z-[1] flex min-h-screen w-full bg-transparent">
      {/* Desktop sculpted collapsible sidebar */}
      <aside
        className={`hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:flex-col transition-[width] duration-300 ease-out no-print ${
          sidebarCollapsed ? 'lg:w-[84px]' : 'lg:w-[272px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed, false)}
        <button
          type="button"
          data-nk-no-magnet="1"
          onClick={toggleSidebarCollapse}
          aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          className="nk-sidebar-collapse-btn absolute -right-3.5 top-[58px] z-50 inline-flex h-7 w-7 items-center justify-center rounded-full transition-all duration-200"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </button>
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="nk-backdrop-enter fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="nk-drawer-enter relative z-10 flex w-[276px] max-w-[84vw] flex-col shadow-2xl">
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}

      {/* Main area */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-300 ease-out ${
          sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[272px]'
        }`}
      >
        {/* Top bar */}
        <header className="nk-3d-header sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:gap-4 sm:px-6 no-print">
          <div className="flex h-16 min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              data-nk-no-magnet="1"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap truncate">
                <span className="hidden sm:inline">{isSuper ? 'Super User' : 'Member'}</span>
                <span className="hidden sm:inline" aria-hidden="true">/</span>
                <span className="text-[13px] font-semibold text-slate-900 sm:text-xs sm:font-medium truncate">
                  {activeTitleMap[activeNav]}
                </span>
              </div>
            </div>
          </div>

          <div className="flex h-16 shrink-0 items-center gap-1.5 sm:gap-2">
            <PWAInstallButton variant="header" brandName={brandName} />

            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="group inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
              title="Muat ulang data"
              aria-label="Muat ulang data"
            >
              <RefreshCw className={`h-4 w-4 transition-transform duration-300 ${loadingDash ? 'animate-spin' : 'group-hover:rotate-90'}`} />
            </button>

            <NotificationBell
              notifications={notifications}
              unreadCount={unreadCount}
              prefs={notifPrefs}
              browserPermission={browserPermission}
              pushActive={pushActive}
              testingNotification={testingNotification}
              openSignal={notifBarOpenSignal}
              onToggleDesktop={handleToggleDesktop}
              onToggleSound={handleToggleSound}
              onSendTest={handleSendTestNotification}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
              onOpenNetworkTab={() => selectNav('member_reports', { commTab: 'network' })}
              onSelectNotification={(kind, title) => {
                const lowerTitle = (title || '').toLowerCase();
                if (kind === 'pelanggan') {
                  selectNav('customers', { filter: 'all', customerSubTab: 'requests' });
                } else if (
                  kind === 'tolak' &&
                  (lowerTitle.includes('pelanggan') ||
                    lowerTitle.includes('perubahan data') ||
                    lowerTitle.includes('hapus pelanggan'))
                ) {
                  selectNav('customers', { filter: 'all', customerSubTab: 'requests' });
                } else if (kind === 'laporan' || kind === 'pesan') {
                  selectNav('member_reports', { commTab: 'reports' });
                } else if (kind === 'pembayaran') {
                  selectNav('reports', { financeTab: 'payments' });
                } else if (kind === 'info') {
                  if (lowerTitle.includes('menunggak')) {
                    selectNav('customers', { filter: 'menunggak' });
                  } else if (lowerTitle.includes('jatuh tempo')) {
                    selectNav('customers', { filter: 'mendekati' });
                  } else {
                    selectNav('dashboard');
                  }
                } else {
                  selectNav('member_reports', { commTab: 'network' });
                }
              }}
              onRefresh={() => syncNotificationsAndCounts()}
            />
          </div>
        </header>

        {/* Inline prompt to enable device notifications once per session */}
        {!notifBannerDismissed && browserPermission === 'default' && (
          <div className="nk-banner-enter mx-auto w-full max-w-[1320px] px-4 pt-4 sm:px-6 lg:px-8 no-print">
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

        {/* Main viewport — generous bottom clearance on mobile/tablet so nothing hides behind the bottom nav */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-3 py-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
          <div key={activeNav} className="nk-page-enter nk-page-stage">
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
              onNavigateCustomers={(filter) => selectNav('customers', { filter: filter || 'all' })}
              onNavigateNetwork={() => selectNav('member_reports', { commTab: 'network' })}
            />
          )}

          {activeNav === 'reports' && (
            <div className="space-y-5">
              {/* Sub-navigation inside Laporan Keuangan: Ringkasan, Pembayaran & Pengeluaran */}
              <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="nk-hub-bar" role="tablist" aria-label="Menu Laporan Keuangan">
                  <button
                    type="button"
                    role="tab"
                    data-nk-no-magnet="1"
                    aria-selected={financeSubTab === 'overview'}
                    onClick={() => setFinanceSubTab('overview')}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                      financeSubTab === 'overview'
                        ? 'nk-hub-tab-active'
                        : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    {isSuper ? 'Ringkasan & Akuntansi' : 'Laporan Keuangan'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-nk-no-magnet="1"
                    aria-selected={financeSubTab === 'payments'}
                    onClick={() => setFinanceSubTab('payments')}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                      financeSubTab === 'payments'
                        ? 'nk-hub-tab-active'
                        : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Pembayaran
                  </button>
                  {isSuper && (
                    <button
                      type="button"
                      role="tab"
                      data-nk-no-magnet="1"
                      aria-selected={financeSubTab === 'expenses'}
                      onClick={() => setFinanceSubTab('expenses')}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                        financeSubTab === 'expenses'
                          ? 'nk-hub-tab-active'
                          : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <ReceiptText className="h-3.5 w-3.5" />
                      Pengeluaran
                    </button>
                  )}
                </div>
              </div>

              <div key={financeSubTab} className="nk-page-enter">
                {financeSubTab === 'overview' && !isSuper && (
                  <MemberFinanceReportView
                    currentUser={currentUser}
                    company={company}
                    period={period}
                    onChangePeriod={setPeriod}
                    onNavigateSubmitReport={() => selectNav('member_reports', { commTab: 'reports' })}
                    onNotify={notify}
                  />
                )}

                {financeSubTab === 'overview' && isSuper && (
                  <AccountingReportView
                    currentUser={currentUser}
                    company={company}
                    period={period}
                    onChangePeriod={setPeriod}
                    onNavigateExpenses={() => setFinanceSubTab('expenses')}
                    onNavigateCustomers={(filter) =>
                      selectNav('customers', { filter: filter || 'all' })
                    }
                    onDataChanged={() => setRefreshTick((t) => t + 1)}
                    onNotify={notify}
                  />
                )}

                {financeSubTab === 'payments' && (
                  <PaymentsView
                    currentUser={currentUser}
                    company={company}
                    period={period}
                    onDataChanged={() => setRefreshTick((t) => t + 1)}
                    onNotify={notify}
                  />
                )}

                {financeSubTab === 'expenses' && isSuper && (
                  <ExpensesView
                    period={period}
                    onChangePeriod={setPeriod}
                    onDataChanged={() => setRefreshTick((t) => t + 1)}
                    onNotify={notify}
                  />
                )}
              </div>
            </div>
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

          {activeNav === 'rankings' && (
            <RankingsView
              currentUser={currentUser}
              period={period}
              onChangePeriod={setPeriod}
              onNotify={notify}
            />
          )}

          {activeNav === 'member_reports' && (
            <div className="space-y-5">
              {/* Sub-navigation inside Laporan & Chat: Laporan/Chat & Pengajuan Jaringan */}
              <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="nk-hub-bar" role="tablist" aria-label="Menu Laporan dan Chat">
                  <button
                    type="button"
                    role="tab"
                    data-nk-no-magnet="1"
                    aria-selected={commSubTab === 'reports'}
                    onClick={() => setCommSubTab('reports')}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                      commSubTab === 'reports'
                        ? 'nk-hub-tab-active'
                        : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Laporan & Chat
                    {reportChatBadge > 0 && (
                      <span
                        className={`nk-badge-pop rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                          commSubTab === 'reports'
                            ? 'bg-white text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {reportChatBadge}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-nk-no-magnet="1"
                    aria-selected={commSubTab === 'network'}
                    onClick={() => setCommSubTab('network')}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                      commSubTab === 'network'
                        ? 'nk-hub-tab-active'
                        : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <WifiOff className="h-3.5 w-3.5" />
                    Pengajuan Jaringan
                    {pendingReqCount > 0 && (
                      <span
                        className={`nk-badge-pop rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                          commSubTab === 'network'
                            ? 'bg-white text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {pendingReqCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div key={commSubTab} className="nk-page-enter">
                {commSubTab === 'reports' && (
                  <MemberReportsAndChatView
                    currentUser={currentUser}
                    company={company}
                    members={members}
                    onDataChanged={() => setRefreshTick((t) => t + 1)}
                    onNotify={notify}
                  />
                )}

                {commSubTab === 'network' && (
                  <NetworkRequestsView
                    currentUser={currentUser}
                    company={company}
                    period={period}
                    onDataChanged={() => setRefreshTick((t) => t + 1)}
                    onNotify={notify}
                  />
                )}
              </div>
            </div>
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
          </div>
        </main>
      </div>

      {/* Sculpted Mobile & Tablet Bottom Navigation Dock for instant thumb reach */}
      <nav
        aria-label="Navigasi cepat"
        className="nk-bottom-nav fixed bottom-0 left-0 right-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden no-print"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 gap-1 px-2 py-1.5">
          {[
            {
              key: 'dashboard' as NavKey,
              label: 'Home',
              icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
              badge: 0,
            },
            {
              key: 'customers' as NavKey,
              label: 'Pelanggan',
              icon: <Users className="h-[18px] w-[18px]" />,
              badge: pendingCustomerReqCount,
            },
            {
              key: 'member_reports' as NavKey,
              label: 'Lap & Chat',
              icon: <FileText className="h-[18px] w-[18px]" />,
              badge: combinedCommBadge,
            },
            {
              key: 'reports' as NavKey,
              label: 'Keuangan',
              icon: <BarChart3 className="h-[18px] w-[18px]" />,
              badge: 0,
            },
          ].map((item) => {
            const active = activeNav === item.key && !mobileMenuOpen;
            return (
              <button
                key={item.key}
                type="button"
                data-nk-no-magnet="1"
                onClick={() => selectNav(item.key)}
                className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-semibold transition-all ${
                  active
                    ? 'nk-bottom-nav-item-active'
                    : 'text-slate-300/75 hover:text-white'
                }`}
              >
                <span
                  className={`nk-bottom-nav-pill relative inline-flex h-8 w-11 items-center justify-center rounded-xl transition-all ${
                    active ? '' : 'bg-transparent'
                  }`}
                >
                  {item.icon}
                  {item.badge > 0 && (
                    <span className="nk-badge-pop absolute -right-0.5 -top-1 flex min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold leading-[16px] text-slate-950 tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full leading-tight">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            data-nk-no-magnet="1"
            onClick={() => setMobileMenuOpen(true)}
            className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-semibold transition-all ${
              mobileMenuOpen || activeNav === 'rankings' || activeNav === 'settings'
                ? 'nk-bottom-nav-item-active'
                : 'text-slate-300/75 hover:text-white'
            }`}
            aria-label="Buka semua menu"
          >
            <span className="nk-bottom-nav-pill inline-flex h-8 w-11 items-center justify-center rounded-xl transition-all">
              <Menu className="h-[18px] w-[18px]" />
            </span>
            <span className="truncate max-w-full leading-tight">Menu</span>
          </button>
        </div>
      </nav>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <OfflineIndicator />
      <DeveloperModeOverlay open={devModeOpen} onClose={() => setDevModeOpen(false)} />
    </div>
  );
}
