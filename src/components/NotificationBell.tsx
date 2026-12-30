import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  Smartphone,
  UserPlus,
  Volume2,
  VolumeX,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { formatDateTime } from '../lib/format';
import { isIOSNonStandalone } from '../lib/notifications';
import type { NotificationPrefs } from '../lib/notifications';
import type { NotificationItem } from '../types';

interface NotificationBellProps {
  notifications: NotificationItem[];
  unreadCount: number;
  prefs: NotificationPrefs;
  browserPermission: NotificationPermission | 'unsupported';
  pushActive?: boolean;
  testingNotification?: boolean;
  openSignal?: number;
  onToggleDesktop: () => void;
  onToggleSound: () => void;
  onSendTest: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenNetworkTab: () => void;
  onSelectNotification?: (kind: NotificationItem['kind'], title?: string) => void;
  onRefresh: () => void | Promise<void>;
}

export function NotificationBell({
  notifications,
  unreadCount,
  prefs,
  browserPermission,
  pushActive = false,
  testingNotification = false,
  openSignal = 0,
  onToggleDesktop,
  onToggleSound,
  onSendTest,
  onMarkRead,
  onMarkAllRead,
  onOpenNetworkTab,
  onSelectNotification,
  onRefresh,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const iosNeedsInstall = isIOSNonStandalone();

  useEffect(() => {
    if (openSignal > 0) {
      setOpen(true);
      setRefreshing(true);
      Promise.resolve(onRefresh()).finally(() => setRefreshing(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function getIcon(kind: NotificationItem['kind']) {
    if (kind === 'putus') return <WifiOff className="h-4 w-4 text-rose-600" />;
    if (kind === 'sambung') return <Wifi className="h-4 w-4 text-emerald-600" />;
    if (kind === 'tolak') return <AlertCircle className="h-4 w-4 text-rose-600" />;
    if (kind === 'pelanggan') return <UserPlus className="h-4 w-4 text-emerald-600" />;
    if (kind === 'laporan') return <FileText className="h-4 w-4 text-emerald-600" />;
    if (kind === 'pesan') return <MessageSquare className="h-4 w-4 text-emerald-600" />;
    if (kind === 'pembayaran') return <Wallet className="h-4 w-4 text-emerald-600" />;
    return <Clock className="h-4 w-4 text-amber-600" />;
  }

  async function handleToggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) {
      setRefreshing(true);
      try {
        await Promise.resolve(onRefresh());
      } finally {
        setRefreshing(false);
      }
    }
  }

  const desktopActive = prefs.desktopEnabled && browserPermission === 'granted';

  // Render notification bar in document.body via portal so header backdrop-blur
  // never creates a containing block that clips or mispositions the fixed bar.
  const notificationBar = open
    ? createPortal(
        <>
          <div
            className="nk-backdrop-enter fixed inset-0 z-[55] bg-slate-900/25 backdrop-blur-[1px] sm:bg-slate-900/10"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Bar Notifikasi"
            className="nk-popover-enter fixed left-2.5 right-2.5 top-[calc(70px+env(safe-area-inset-top))] z-[60] flex max-h-[calc(100dvh-92px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:right-6 sm:w-[420px]"
          >
            {/* Header bar */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3.5 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-emerald-600 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900">Bar Notifikasi</h3>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                  {refreshing && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua sudah dibaca'} · Khusus akun Anda
                  {desktopActive && pushActive ? ' · Web Push aktif' : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 whitespace-nowrap"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Tandai semua
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup bar notifikasi"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Prominent device permission prompt inside notification bar when not yet granted */}
            {!desktopActive && browserPermission !== 'unsupported' && (
              <div className="border-b border-emerald-100 bg-emerald-50/70 px-4 py-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <div className="min-w-0 text-xs">
                      <div className="font-semibold text-emerald-950">
                        {browserPermission === 'denied'
                          ? 'Notifikasi perangkat sedang diblokir'
                          : 'Tampilkan notifikasi di perangkat ini'}
                      </div>
                      <p className="mt-0.5 leading-relaxed text-emerald-800/90">
                        {browserPermission === 'denied'
                          ? 'Aktifkan izin Notifikasi pada pengaturan situs di browser agar pemberitahuan muncul di HP/PC.'
                          : iosNeedsInstall
                          ? 'Di iPhone/iPad, install ke Layar Utama terlebih dahulu agar Web Push perangkat aktif.'
                          : 'Izinkan Web Push agar pengajuan, pembayaran, dan status jaringan muncul meski aplikasi ditutup.'}
                      </p>
                    </div>
                  </div>
                  {browserPermission !== 'denied' && (
                    <button
                      type="button"
                      onClick={onToggleDesktop}
                      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                    >
                      Izinkan
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quick live notification controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2 text-[11px] shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleSound}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors whitespace-nowrap ${
                    prefs.soundEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                  title="Aktif/nonaktifkan suara notifikasi"
                >
                  {prefs.soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                  Suara {prefs.soundEnabled ? 'ON' : 'OFF'}
                </button>

                {browserPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={onToggleDesktop}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors whitespace-nowrap ${
                      desktopActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : browserPermission === 'denied'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                    title={
                      browserPermission === 'denied'
                        ? 'Izin notifikasi diblokir di pengaturan browser'
                        : 'Aktifkan notifikasi perangkat'
                    }
                  >
                    <BellRing className="h-3 w-3" />
                    {desktopActive
                      ? pushActive
                        ? 'Web Push ON'
                        : 'Notif Perangkat ON'
                      : browserPermission === 'denied'
                      ? 'Diblokir'
                      : 'Izinkan Perangkat'}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onSendTest}
                disabled={testingNotification}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                {testingNotification ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Send className="h-3 w-3" />
                )}
                Tes
              </button>
            </div>

            {/* Notification list */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {refreshing && notifications.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                  Memuat notifikasi...
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <Bell className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                  <p className="text-sm font-medium text-slate-600">Belum ada notifikasi baru</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Pemberitahuan khusus untuk akun Anda akan tampil di sini.
                  </p>
                </div>
              ) : (
                notifications.slice(0, 40).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.isRead) onMarkRead(n.id);
                      if (onSelectNotification) {
                        onSelectNotification(n.kind, n.title);
                      } else {
                        onOpenNetworkTab();
                      }
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                      !n.isRead ? 'bg-emerald-50/50' : 'bg-white'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">{getIcon(n.kind)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            !n.isRead ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                          }`}
                        >
                          {n.title}
                        </p>
                        {!n.isRead && (
                          <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Baru
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{n.message}</p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(n.createdAt)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 text-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  onOpenNetworkTab();
                  setOpen(false);
                }}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                Lihat semua pengajuan & riwayat log
              </button>
            </div>
          </div>
        </>,
        document.body
      )
    : null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`nk-bell-trigger relative inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-white transition-colors ${
          open
            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20'
            : unreadCount > 0
            ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
            : 'border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
        aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
      >
        {unreadCount > 0 ? <BellRing className="nk-bell-swing h-4 w-4" /> : <Bell className="h-4 w-4" />}
        {unreadCount > 0 && (
          <span
            key={unreadCount}
            className="nk-badge-pop absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold leading-[18px] text-white tabular-nums shadow-xs"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {notificationBar}
    </div>
  );
}
