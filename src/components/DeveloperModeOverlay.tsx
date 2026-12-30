import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Save,
  Search,
  Server,
  Settings,
  ShieldAlert,
  Terminal,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { reportClientError } from '../lib/errorReporter';
import { getBrowserNotificationPermission, isStandaloneMode } from '../lib/notifications';
import type {
  ActivityLogItem,
  DevAuthStatusResponse,
  DevDashboardData,
  ErrorLogItem,
  ErrorLogLevel,
  ErrorLogSource,
} from '../types';

export function useSecretDevTrigger(onTrigger: () => void) {
  const tapTimesRef = useRef<number[]>([]);
  const onTriggerRef = useRef(onTrigger);
  onTriggerRef.current = onTrigger;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      const isShortcut = (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd';
      if (isShortcut) {
        e.preventDefault();
        onTriggerRef.current();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const registerLogoTap = useCallback(() => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((ts) => now - ts <= 2500);
    recent.push(now);
    if (recent.length >= 5) {
      tapTimesRef.current = [];
      onTriggerRef.current();
    } else {
      tapTimesRef.current = recent;
    }
  }, []);

  return { registerLogoTap };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}h ${h}j ${m}m`;
  if (h > 0) return `${h}j ${m}m ${sec}d`;
  if (m > 0) return `${m}m ${sec}d`;
  return `${sec}d`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

interface DeveloperModeOverlayProps {
  open: boolean;
  onClose: () => void;
}

type DevTab = 'dashboard' | 'errors' | 'activity' | 'settings';

export function DeveloperModeOverlay({ open, onClose }: DeveloperModeOverlayProps) {
  // Strictly kept in React memory ONLY (never localStorage or sessionStorage)
  const [devToken, setDevToken] = useState<string | null>(null);
  const [devUsername, setDevUsername] = useState<string>('');
  const [status, setStatus] = useState<DevAuthStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // Auth form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [superUserPassword, setSuperUserPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Console state
  const [tab, setTab] = useState<DevTab>('dashboard');
  const [dashboard, setDashboard] = useState<DevDashboardData | null>(null);
  const [errors, setErrors] = useState<ErrorLogItem[]>([]);
  const [activities, setActivities] = useState<ActivityLogItem[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filters
  const [errLevelFilter, setErrLevelFilter] = useState<'all' | ErrorLogLevel>('all');
  const [errSourceFilter, setErrSourceFilter] = useState<'all' | ErrorLogSource>('all');
  const [errSearch, setErrSearch] = useState('');
  const [expandedErrId, setExpandedErrId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearErrors, setConfirmClearErrors] = useState(false);

  const [actSearch, setActSearch] = useState('');
  const [expandedActId, setExpandedActId] = useState<string | null>(null);

  // Settings (change dev username / password) state
  const [settingsUsername, setSettingsUsername] = useState('');
  const [settingsCurrentPw, setSettingsCurrentPw] = useState('');
  const [settingsNewPw, setSettingsNewPw] = useState('');
  const [settingsConfirmPw, setSettingsConfirmPw] = useState('');
  const [settingsShowPw, setSettingsShowPw] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (devUsername) {
      setSettingsUsername(devUsername);
    }
  }, [devUsername]);

  // Close with Escape
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/dev/status');
      const json = (await res.json()) as DevAuthStatusResponse;
      setStatus(json);
    } catch {
      setAuthError('Gagal memeriksa status Mode Developer.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && !devToken) {
      void fetchStatus();
    }
  }, [open, devToken, fetchStatus]);

  const devFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (devToken) headers.set('Authorization', `Bearer ${devToken}`);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) {
        setDevToken(null);
        setAuthError('Sesi Mode Developer berakhir. Silakan login kembali.');
        throw new Error('Unauthorized');
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || 'Permintaan developer gagal.');
      }
      return (await res.json()) as T;
    },
    [devToken]
  );

  const loadConsoleData = useCallback(async () => {
    if (!devToken) return;
    setDataLoading(true);
    try {
      const [dashRes, errRes, actRes] = await Promise.all([
        devFetch<DevDashboardData>('/api/dev/dashboard'),
        devFetch<{ items: ErrorLogItem[] }>('/api/dev/errors?limit=250'),
        devFetch<{ items: ActivityLogItem[] }>('/api/dev/activity'),
      ]);
      setDashboard(dashRes);
      setErrors(errRes.items || []);
      setActivities(actRes.items || []);
    } catch {
      // handled in devFetch on 401
    } finally {
      setDataLoading(false);
    }
  }, [devToken, devFetch]);

  useEffect(() => {
    if (open && devToken) {
      void loadConsoleData();
    }
  }, [open, devToken, loadConsoleData]);

  async function handleSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const uname = username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(uname)) {
      setAuthError('Username 3–32 karakter (huruf kecil, angka, titik, _, atau -).');
      return;
    }
    if (password.length < 8) {
      setAuthError('Password Mode Developer minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Konfirmasi password tidak cocok.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/dev/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: uname,
          password,
          superUserPassword: status?.hasSuperUser ? superUserPassword : '',
        }),
      });
      const json = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Gagal mengaktifkan Mode Developer.');
        return;
      }
      setDevToken(json.token);
      setDevUsername(json.username || uname);
      setPassword('');
      setConfirmPassword('');
      setSuperUserPassword('');
      setStatus({ needsSetup: false, envConfigured: false, hasSuperUser: true });
    } catch {
      setAuthError('Gagal terhubung ke server.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/dev/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password,
        }),
      });
      const json = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Login Mode Developer gagal.');
        return;
      }
      setDevToken(json.token);
      setDevUsername(json.username || username.trim().toLowerCase());
      setPassword('');
    } catch {
      setAuthError('Gagal terhubung ke server.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    if (devToken) {
      await fetch('/api/dev/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${devToken}` },
      }).catch(() => {});
    }
    setDevToken(null);
    setDevUsername('');
    setDashboard(null);
    setErrors([]);
    setActivities([]);
    setAuthError(null);
  }

  async function handleClearErrors() {
    try {
      const res = await devFetch<{ cleared: number }>('/api/dev/errors', { method: 'DELETE' });
      setConfirmClearErrors(false);
      setActionMsg(`Berhasil membersihkan ${res.cleared} entri log error.`);
      setTimeout(() => setActionMsg(null), 3000);
      await loadConsoleData();
    } catch {
      setActionMsg('Gagal membersihkan log error.');
    }
  }

  async function handleSaveCredentials(e: React.FormEvent) {
    e.preventDefault();
    setSettingsFeedback(null);

    const nextUsername = settingsUsername.trim().toLowerCase();
    if (!settingsCurrentPw) {
      setSettingsFeedback({ type: 'error', text: 'Password saat ini wajib diisi.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(nextUsername)) {
      setSettingsFeedback({
        type: 'error',
        text: 'Username baru 3–32 karakter (huruf kecil, angka, titik, _, atau -).',
      });
      return;
    }
    if (settingsNewPw && settingsNewPw.length < 8) {
      setSettingsFeedback({ type: 'error', text: 'Password baru minimal 8 karakter.' });
      return;
    }
    if (settingsNewPw !== settingsConfirmPw) {
      setSettingsFeedback({ type: 'error', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    if (nextUsername === devUsername && !settingsNewPw) {
      setSettingsFeedback({
        type: 'error',
        text: 'Ubah username atau isi password baru terlebih dahulu.',
      });
      return;
    }

    setSettingsBusy(true);
    try {
      const res = await devFetch<{
        ok: boolean;
        username: string;
        token: string;
        message: string;
      }>('/api/dev/credentials', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: settingsCurrentPw,
          newUsername: nextUsername,
          newPassword: settingsNewPw,
        }),
      });
      setDevToken(res.token);
      setDevUsername(res.username);
      setSettingsUsername(res.username);
      setSettingsCurrentPw('');
      setSettingsNewPw('');
      setSettingsConfirmPw('');
      setSettingsFeedback({ type: 'success', text: res.message });
      setActionMsg('Kredensial developer diperbarui.');
      setTimeout(() => setActionMsg(null), 3000);
    } catch (err: unknown) {
      setSettingsFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui kredensial.',
      });
    } finally {
      setSettingsBusy(false);
    }
  }

  function handleTriggerTestError() {
    reportClientError({
      level: 'warn',
      message: `Uji tangkap error klien oleh developer @${devUsername || 'dev'}`,
      stack: new Error('Simulasi diagnostik Mode Developer').stack || null,
      component: 'DeveloperConsole',
      meta: { manualTest: true },
    });
    setActionMsg('Log uji terkirim. Memuat ulang daftar...');
    setTimeout(() => {
      void loadConsoleData();
      setTimeout(() => setActionMsg(null), 2000);
    }, 450);
  }

  async function copyErrorTrace(err: ErrorLogItem) {
    const text = [
      `[${err.level.toUpperCase()}] [${err.source}] ${formatDateTime(err.timestamp)}`,
      `Route: ${err.method || '-'} ${err.route || '-'} (${err.statusCode ?? '-'})`,
      `Actor: ${err.actorUsername || '-'} | IP: ${err.ip} | Device: ${err.deviceSummary}`,
      `Message: ${err.message}`,
      err.stack ? `\nStack:\n${err.stack}` : '',
      err.metadata ? `\nMetadata:\n${JSON.stringify(err.metadata, null, 2)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(err.id);
      setTimeout(() => setCopiedId((prev) => (prev === err.id ? null : prev)), 1800);
    } catch {
      // ignore
    }
  }

  const filteredErrors = useMemo(() => {
    const q = errSearch.trim().toLowerCase();
    return errors.filter((e) => {
      if (errLevelFilter !== 'all' && e.level !== errLevelFilter) return false;
      if (errSourceFilter !== 'all' && e.source !== errSourceFilter) return false;
      if (!q) return true;
      return (
        e.message.toLowerCase().includes(q) ||
        (e.route || '').toLowerCase().includes(q) ||
        (e.stack || '').toLowerCase().includes(q) ||
        (e.actorUsername || '').toLowerCase().includes(q)
      );
    });
  }, [errors, errLevelFilter, errSourceFilter, errSearch]);

  const filteredActivities = useMemo(() => {
    const q = actSearch.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter(
      (a) =>
        a.description.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.actorUsername.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        (a.targetLabel || '').toLowerCase().includes(q)
    );
  }, [activities, actSearch]);

  if (!open) return null;

  const clientInfo = {
    viewport: typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight} px` : '-',
    standalone: isStandaloneMode(),
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    pushSupported: typeof window !== 'undefined' && 'PushManager' in window,
    notifPermission: getBrowserNotificationPermission(),
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-2 sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Konsol Mode Developer"
    >
      <div className="relative flex max-h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-emerald-500/30 bg-[#071013] text-slate-100 shadow-[0_28px_90px_-16px_rgba(0,0,0,0.85),0_0_0_1px_rgba(16,185,129,0.12)]">
        {/* Top chrome */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-emerald-500/20 bg-gradient-to-r from-[#0a191e] via-[#0b1f22] to-[#091519] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
              <Terminal className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
                  Mode Developer
                </h2>
                <span className="hidden rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-300 sm:inline">
                  Terisolasi
                </span>
              </div>
              <p className="truncate font-mono text-[11px] text-slate-400">
                {devToken
                  ? `Sesi aktif: @${devUsername} · Token hanya di memori`
                  : 'Akses diagnostik rahasia · Verifikasi server-side'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {devToken && (
              <>
                <button
                  type="button"
                  data-nk-no-magnet="1"
                  onClick={() => void loadConsoleData()}
                  disabled={dataLoading}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-300 disabled:opacity-50"
                  title="Muat ulang metrik"
                  aria-label="Muat ulang metrik"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  data-nk-no-magnet="1"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Kunci</span>
                </button>
              </>
            )}
            <button
              type="button"
              data-nk-no-magnet="1"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500 hover:text-white"
              aria-label="Tutup konsol"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!devToken ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-8">
            <div className="mx-auto max-w-md">
              {statusLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-400" />
                  Memeriksa gerbang keamanan...
                </div>
              ) : status?.needsSetup ? (
                <form
                  onSubmit={handleSetupSubmit}
                  className="space-y-4 rounded-2xl border border-emerald-500/25 bg-[#0b161a] p-5 sm:p-6"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/25">
                      <KeyRound className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        Aktivasi Pertama Mode Developer
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        Belum ada kredensial developer yang dikonfigurasi. Buat username &amp; password khusus (minimal 8 karakter). Form ini terkunci otomatis setelah aktif.
                      </p>
                    </div>
                  </div>

                  {authError && (
                    <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      {authError}
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Username Developer
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="off"
                      autoCapitalize="none"
                      placeholder="contoh: devops_net"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2.5 font-mono text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Password Developer (min. 8 karakter)
                    </label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950/90 py-2.5 pl-3 pr-10 text-sm text-white focus:border-emerald-400 focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label="Tampilkan password"
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Ulangi Password Developer
                    </label>
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                      required
                    />
                  </div>

                  {status.hasSuperUser && (
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <label className="mb-1.5 block text-xs font-medium text-emerald-200">
                        Verifikasi Password Super User Saat Ini
                      </label>
                      <input
                        type="password"
                        value={superUserPassword}
                        onChange={(e) => setSuperUserPassword(e.target.value)}
                        placeholder="Diperlukan sekali untuk aktivasi awal"
                        className="w-full rounded-lg border border-emerald-500/30 bg-slate-950/90 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                        required
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Aktifkan &amp; Masuk Mode Developer
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={handleLoginSubmit}
                  className="space-y-4 rounded-2xl border border-emerald-500/25 bg-[#0b161a] p-5 sm:p-6"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-white">Login Mode Developer</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        Masukkan kredensial developer untuk membuka Dashboard Sistem, Log Error, dan Audit Aktivitas.
                      </p>
                    </div>
                  </div>

                  {authError && (
                    <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      {authError}
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Username Developer
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="off"
                      autoCapitalize="none"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="off"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950/90 py-2.5 pl-3 pr-10 text-sm text-white focus:border-emerald-400 focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label="Tampilkan password"
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Masuk ke Konsol
                  </button>

                  {status?.envConfigured && (
                    <p className="text-center font-mono text-[10px] text-emerald-400/70">
                      Sumber autentikasi: Environment Secret
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="no-scrollbar flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-slate-800 bg-[#091417] px-4 py-2 sm:px-6">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-nk-no-magnet="1"
                  onClick={() => setTab('dashboard')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    tab === 'dashboard'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Dashboard
                </button>
                <button
                  type="button"
                  data-nk-no-magnet="1"
                  onClick={() => setTab('errors')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    tab === 'errors'
                      ? 'bg-rose-500/20 text-rose-200 border border-rose-400/35'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Log Error
                  <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 tabular-nums">
                    {errors.length}
                  </span>
                </button>
                <button
                  type="button"
                  data-nk-no-magnet="1"
                  onClick={() => setTab('activity')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    tab === 'activity'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  Log Aktivitas
                  <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 tabular-nums">
                    {activities.length}
                  </span>
                </button>
                <button
                  type="button"
                  data-nk-no-magnet="1"
                  onClick={() => {
                    setTab('settings');
                    setSettingsFeedback(null);
                    setSettingsUsername(devUsername);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    tab === 'settings'
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                  Pengaturan
                </button>
              </div>
              {actionMsg && (
                <span className="hidden rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 md:inline">
                  {actionMsg}
                </span>
              )}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {tab === 'dashboard' && dashboard && (
                <div className="space-y-5">
                  {/* Server Health KPIs */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                        <Server className="h-3.5 w-3.5 text-emerald-400" />
                        Uptime Server
                      </div>
                      <div className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
                        {formatUptime(dashboard.server.uptimeSeconds)}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-500">
                        {dashboard.server.nodeVersion} · {dashboard.server.platform}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                        <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                        Memori Heap / RSS
                      </div>
                      <div className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
                        {formatBytes(dashboard.server.memory.heapUsedBytes)}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-500">
                        RSS {formatBytes(dashboard.server.memory.rssBytes)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                        <HardDrive className="h-3.5 w-3.5 text-amber-400" />
                        Ukuran Database
                      </div>
                      <div className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
                        {formatBytes(dashboard.server.dbSizeBytes)}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-500">
                        Mode: {dashboard.server.envMode}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                        Total Log Error
                      </div>
                      <div className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
                        {dashboard.errorBreakdown.total}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-500">
                        Server {dashboard.errorBreakdown.server} · Klien {dashboard.errorBreakdown.client}
                      </div>
                    </div>
                  </div>

                  {/* API Telemetry */}
                  <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        Telemetri API (Sesi Server Ini)
                      </h3>
                      <span className="font-mono text-[10px] text-slate-500">
                        Terakhir: {formatDateTime(dashboard.apiMetrics.lastRequestAt)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                      {[
                        { label: 'Total Request', val: dashboard.apiMetrics.totalRequests, cls: 'text-white' },
                        { label: '2xx / 3xx', val: dashboard.apiMetrics.status2xx, cls: 'text-emerald-300' },
                        { label: '4xx', val: dashboard.apiMetrics.status4xx, cls: 'text-amber-300' },
                        { label: '5xx', val: dashboard.apiMetrics.status5xx, cls: 'text-rose-300' },
                        { label: 'Rata-rata', val: `${dashboard.apiMetrics.avgLatencyMs} ms`, cls: 'text-cyan-300' },
                        { label: 'Puncak', val: `${dashboard.apiMetrics.maxLatencyMs} ms`, cls: 'text-slate-200' },
                      ].map((m) => (
                        <div key={m.label} className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
                          <div className="text-[10px] text-slate-400">{m.label}</div>
                          <div className={`mt-1 font-mono text-base font-bold tabular-nums ${m.cls}`}>
                            {m.val}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Database Entity Counts */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4 sm:p-5 lg:col-span-2">
                      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        <Database className="h-3.5 w-3.5" />
                        Ringkasan Entitas Database
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {[
                          ['Super User', dashboard.counts.superUsers],
                          ['Member', dashboard.counts.members],
                          ['Paket WiFi', dashboard.counts.packages],
                          ['Pelanggan', dashboard.counts.customers],
                          ['Pembayaran', dashboard.counts.payments],
                          ['Pengeluaran', dashboard.counts.expenses],
                          ['Aju Pelanggan', dashboard.counts.customerRequests],
                          ['Aju Jaringan', dashboard.counts.networkRequests],
                          ['Laporan Member', dashboard.counts.memberReports],
                          ['Pesan Chat', dashboard.counts.messages],
                          ['Notifikasi', dashboard.counts.notifications],
                          ['Push Devices', dashboard.counts.pushSubscriptions],
                          ['Log Aktivitas', dashboard.counts.activityLogs],
                          ['Log Error', dashboard.counts.errorLogs],
                        ].map(([lbl, num]) => (
                          <div
                            key={String(lbl)}
                            className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-xs"
                          >
                            <span className="truncate text-slate-400">{lbl}</span>
                            <span className="ml-2 font-mono font-semibold text-white tabular-nums">
                              {num}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Client Runtime Snapshot */}
                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] p-4 sm:p-5">
                      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                        <Wifi className="h-3.5 w-3.5" />
                        Status Perangkat Ini
                      </div>
                      <dl className="space-y-2.5 text-xs">
                        {[
                          ['Viewport', clientInfo.viewport],
                          ['Jaringan Browser', clientInfo.online ? 'Online' : 'Offline'],
                          ['Mode PWA', clientInfo.standalone ? 'Terinstall (Standalone)' : 'Browser Biasa'],
                          ['Service Worker', clientInfo.swSupported ? 'Didukung' : 'Tidak didukung'],
                          ['Web Push / VAPID', dashboard.server.vapidReady && clientInfo.pushSupported ? 'Siap' : 'Terbatas'],
                          ['Izin Notifikasi', clientInfo.notifPermission],
                          ['Sumber Akun Dev', dashboard.server.devAccountSource === 'env' ? 'Env Secret' : 'Database'],
                          ['Sesi Dev Aktif', `${dashboard.activeSessions.developerSessions} sesi`],
                        ].map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-1.5 last:border-0">
                            <dt className="text-slate-400">{k}</dt>
                            <dd className="font-mono text-slate-100">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'errors' && (
                <div className="space-y-4">
                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'fatal', 'error', 'warn'] as const).map((lv) => (
                        <button
                          key={lv}
                          type="button"
                          onClick={() => setErrLevelFilter(lv)}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase transition-colors ${
                            errLevelFilter === lv
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                              : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          {lv === 'all' ? 'Semua' : lv}
                        </button>
                      ))}
                      <span className="mx-1 h-4 w-px bg-slate-800" />
                      {(['all', 'server', 'client'] as const).map((src) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() => setErrSourceFilter(src)}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition-colors ${
                            errSourceFilter === src
                              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                              : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          {src === 'all' ? 'Semua Sumber' : src}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTriggerTestError}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
                      >
                        Uji Tangkap Error
                      </button>
                      {confirmClearErrors ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleClearErrors()}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                          >
                            Ya, Hapus Semua
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearErrors(false)}
                            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={errors.length === 0}
                          onClick={() => setConfirmClearErrors(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Bersihkan
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Search */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={errSearch}
                      onChange={(e) => setErrSearch(e.target.value)}
                      placeholder="Cari pesan error, route, stack trace, atau username..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  {filteredErrors.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-[#0b171b] px-6 py-12 text-center">
                      <Check className="mx-auto h-7 w-7 text-emerald-400" />
                      <div className="mt-2 text-sm font-semibold text-white">Tidak ada log error</div>
                      <p className="mt-1 text-xs text-slate-400">
                        Semua error server dan runtime klien akan otomatis tercatat di sini.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredErrors.map((err) => {
                        const expanded = expandedErrId === err.id;
                        const levelCls =
                          err.level === 'fatal'
                            ? 'bg-rose-600/25 text-rose-200 border-rose-500/40'
                            : err.level === 'warn'
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                            : 'bg-rose-500/15 text-rose-200 border-rose-400/30';
                        return (
                          <div
                            key={err.id}
                            className="overflow-hidden rounded-xl border border-slate-800 bg-[#0b171b]"
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedErrId(expanded ? null : err.id)}
                              className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left hover:bg-slate-900/60"
                            >
                              {expanded ? (
                                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                              ) : (
                                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${levelCls}`}>
                                    {err.level}
                                  </span>
                                  <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                                    {err.source}
                                  </span>
                                  {err.route && (
                                    <span className="truncate font-mono text-[10px] text-slate-400">
                                      {err.method ? `${err.method} ` : ''}
                                      {err.route}
                                    </span>
                                  )}
                                  <span className="ml-auto font-mono text-[10px] text-slate-500 tabular-nums">
                                    {formatDateTime(err.timestamp)}
                                  </span>
                                </div>
                                <div className="mt-1.5 break-words font-mono text-xs text-slate-100">
                                  {err.message}
                                </div>
                              </div>
                            </button>

                            {expanded && (
                              <div className="space-y-3 border-t border-slate-800 bg-slate-950/75 px-4 py-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                                  <span>
                                    Aktor: <strong className="text-slate-200">{err.actorUsername || '-'}</strong> · IP:{' '}
                                    <strong className="font-mono text-slate-200">{err.ip}</strong> ·{' '}
                                    <span className="text-slate-300">{err.deviceSummary}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void copyErrorTrace(err)}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-emerald-400/50"
                                  >
                                    {copiedId === err.id ? (
                                      <>
                                        <Check className="h-3 w-3 text-emerald-400" />
                                        Disalin
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        Salin Detail
                                      </>
                                    )}
                                  </button>
                                </div>
                                {err.stack && (
                                  <pre className="max-h-56 overflow-auto rounded-lg border border-slate-800 bg-[#050a0c] p-3 font-mono text-[11px] leading-relaxed text-rose-200/90 whitespace-pre-wrap break-all">
                                    {err.stack}
                                  </pre>
                                )}
                                {err.metadata && Object.keys(err.metadata).length > 0 && (
                                  <pre className="max-h-40 overflow-auto rounded-lg border border-slate-800 bg-[#050a0c] p-3 font-mono text-[11px] text-cyan-200/90 whitespace-pre-wrap break-all">
                                    {JSON.stringify(err.metadata, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'activity' && (
                <div className="space-y-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={actSearch}
                      onChange={(e) => setActSearch(e.target.value)}
                      placeholder="Cari aksi, deskripsi, username, atau IP..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    {filteredActivities.length === 0 ? (
                      <div className="rounded-xl border border-slate-800 bg-[#0b171b] px-6 py-10 text-center text-xs text-slate-400">
                        Belum ada catatan aktivitas yang sesuai.
                      </div>
                    ) : (
                      filteredActivities.map((a) => {
                        const expanded = expandedActId === a.id;
                        return (
                          <div key={a.id} className="overflow-hidden rounded-xl border border-slate-800 bg-[#0b171b]">
                            <button
                              type="button"
                              onClick={() => setExpandedActId(expanded ? null : a.id)}
                              className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-900/60"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span
                                    className={`rounded border px-1.5 py-0.5 font-mono font-semibold uppercase ${
                                      a.status === 'error'
                                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                                        : a.status === 'warning'
                                        ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                                        : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                                    }`}
                                  >
                                    {a.category}
                                  </span>
                                  <span className="font-mono text-slate-300">{a.action}</span>
                                  <span className="font-mono text-cyan-300">@{a.actorUsername}</span>
                                  <span className="ml-auto font-mono text-slate-500 tabular-nums">
                                    {formatDateTime(a.timestamp)}
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-slate-100">{a.description}</div>
                              </div>
                            </button>
                            {expanded && (
                              <div className="border-t border-slate-800 bg-slate-950/70 px-4 py-2.5 text-[11px] text-slate-300 space-y-1.5">
                                <div>
                                  Aktor: <strong>{a.actorName}</strong> ({a.actorRole}) · IP:{' '}
                                  <span className="font-mono">{a.ip}</span> · {a.deviceSummary}
                                </div>
                                {a.targetLabel && <div>Target: {a.targetLabel}</div>}
                                {a.metadata && (
                                  <pre className="overflow-auto rounded-lg border border-slate-800 bg-[#050a0c] p-2.5 font-mono text-[10px] text-emerald-200/90 whitespace-pre-wrap break-all">
                                    {JSON.stringify(a.metadata, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {tab === 'settings' && (
                <div className="mx-auto max-w-xl space-y-5">
                  <div className="rounded-2xl border border-emerald-500/25 bg-[#0b171b] p-5 sm:p-6">
                    <div className="flex items-start gap-3 border-b border-slate-800 pb-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-white">
                          Pengaturan Akun Mode Developer
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          Ubah username dan/atau password login Mode Developer. Semua sesi lama akan otomatis diputus setelah perubahan disimpan.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleSaveCredentials} className="mt-5 space-y-4">
                      {dashboard?.server.devAccountSource === 'env' && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-100/90">
                          Akun awal berasal dari Environment Secret. Setelah Anda menyimpan perubahan di sini, username &amp; password baru akan digunakan secara terenkripsi untuk login berikutnya.
                        </div>
                      )}

                      {settingsFeedback && (
                        <div
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                            settingsFeedback.type === 'success'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                              : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                          }`}
                        >
                          {settingsFeedback.type === 'success' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                          )}
                          <span>{settingsFeedback.text}</span>
                        </div>
                      )}

                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-400">
                        Akun aktif saat ini:{' '}
                        <span className="font-mono font-semibold text-emerald-300">
                          @{devUsername}
                        </span>
                        {dashboard?.server.devAccountLastLoginAt && (
                          <span className="ml-2 text-[11px] text-slate-500">
                            · Login terakhir: {formatDateTime(dashboard.server.devAccountLastLoginAt)}
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-300">
                          Username Developer Baru
                        </label>
                        <input
                          type="text"
                          value={settingsUsername}
                          onChange={(e) => setSettingsUsername(e.target.value)}
                          autoComplete="off"
                          autoCapitalize="none"
                          placeholder="contoh: devops_net"
                          className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2.5 font-mono text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                          required
                        />
                        <p className="mt-1 text-[11px] text-slate-500">
                          3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-300">
                            Password Baru (opsional)
                          </label>
                          <div className="relative">
                            <input
                              type={settingsShowPw ? 'text' : 'password'}
                              value={settingsNewPw}
                              onChange={(e) => setSettingsNewPw(e.target.value)}
                              autoComplete="new-password"
                              placeholder="Min. 8 karakter"
                              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 py-2.5 pl-3 pr-10 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setSettingsShowPw((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                              aria-label="Tampilkan password"
                            >
                              {settingsShowPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-300">
                            Ulangi Password Baru
                          </label>
                          <input
                            type={settingsShowPw ? 'text' : 'password'}
                            value={settingsConfirmPw}
                            onChange={(e) => setSettingsConfirmPw(e.target.value)}
                            autoComplete="new-password"
                            placeholder="Kosongkan jika tetap"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                        <label className="mb-1.5 block text-xs font-medium text-emerald-200">
                          Password Saat Ini (Wajib untuk Konfirmasi)
                        </label>
                        <input
                          type={settingsShowPw ? 'text' : 'password'}
                          value={settingsCurrentPw}
                          onChange={(e) => setSettingsCurrentPw(e.target.value)}
                          autoComplete="current-password"
                          placeholder="Masukkan password developer saat ini"
                          className="w-full rounded-lg border border-emerald-500/30 bg-slate-950/90 px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                          required
                        />
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={settingsBusy}
                          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                        >
                          {settingsBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          Simpan Perubahan
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
