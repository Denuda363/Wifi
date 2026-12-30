import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  History,
  Loader2,
  MonitorSmartphone,
  RefreshCw,
  Search,
  ShieldAlert,
  User,
} from 'lucide-react';
import { apiRequest, downloadProtectedCsv } from '../lib/api';
import type { ActivityLogCategory, ActivityLogItem, UserPublic } from '../types';
import { EmptyState, SearchableSelect } from './CommonUI';

interface ActivityLogsPanelProps {
  currentUser: UserPublic;
  members: UserPublic[];
  onNotify: (type: 'success' | 'error', message: string) => void;
}

interface ActivityLogsResponse {
  items: ActivityLogItem[];
  totalMatched: number;
  summary: {
    total: number;
    todayCount: number;
    warningOrErrorCount: number;
    uniqueActors: number;
  };
}

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'Semua Kategori' },
  { value: 'auth', label: 'Login & Keamanan' },
  { value: 'customer', label: 'Pelanggan' },
  { value: 'payment', label: 'Pembayaran' },
  { value: 'expense', label: 'Pengeluaran' },
  { value: 'network', label: 'Jaringan' },
  { value: 'member', label: 'Akun Member' },
  { value: 'package', label: 'Paket WiFi' },
  { value: 'company', label: 'Profil Perusahaan' },
  { value: 'report', label: 'Laporan Member' },
  { value: 'message', label: 'Pesan Chat' },
  { value: 'system', label: 'Sistem & Push' },
];

const CATEGORY_LABELS: Record<ActivityLogCategory, string> = {
  auth: 'Login & Keamanan',
  customer: 'Pelanggan',
  payment: 'Pembayaran',
  expense: 'Pengeluaran',
  network: 'Jaringan',
  member: 'Akun Member',
  package: 'Paket WiFi',
  company: 'Perusahaan',
  report: 'Laporan',
  message: 'Chat',
  system: 'Sistem',
  developer: 'Developer',
};

const ROLE_LABELS: Record<ActivityLogItem['actorRole'], string> = {
  super_user: 'Super User',
  member: 'Member',
  developer: 'Developer',
  system: 'Sistem',
  anonymous: 'Publik',
};

function formatDateTime(iso: string): string {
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

export function ActivityLogsPanel({ currentUser, members, onNotify }: ActivityLogsPanelProps) {
  const [items, setItems] = useState<ActivityLogItem[]>([]);
  const [summary, setSummary] = useState<ActivityLogsResponse['summary']>({
    total: 0,
    todayCount: 0,
    warningOrErrorCount: 0,
    uniqueActors: 0,
  });
  const [totalMatched, setTotalMatched] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [category, setCategory] = useState('all');
  const [actorId, setActorId] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'warning' | 'error'>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const actorOptions = useMemo(() => {
    const opts = [
      { value: 'all', label: 'Semua Pengguna' },
      { value: currentUser.id, label: `${currentUser.fullName} (@${currentUser.username}) · Super` },
      ...members.map((m) => ({
        value: m.id,
        label: `${m.fullName} (@${m.username}) · Member`,
      })),
    ];
    return opts;
  }, [currentUser, members]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (actorId !== 'all') params.set('actorId', actorId);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('q', search.trim());
      params.set('limit', '300');

      const res = await apiRequest<ActivityLogsResponse>(
        `/api/activity-logs?${params.toString()}`
      );
      setItems(res.items || []);
      setTotalMatched(res.totalMatched || 0);
      setSummary(res.summary);
    } catch (err: unknown) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat log aktivitas.'
      );
    } finally {
      setLoading(false);
    }
  }, [category, actorId, statusFilter, search, onNotify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLogs();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchLogs]);

  async function handleExport() {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (actorId !== 'all') params.set('actorId', actorId);
      if (search.trim()) params.set('q', search.trim());
      await downloadProtectedCsv(
        `/api/activity-logs/export?${params.toString()}`,
        `log-aktivitas-${new Date().toISOString().slice(0, 10)}.csv`
      );
      onNotify('success', 'CSV Log Aktivitas berhasil diunduh.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor CSV.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <History className="h-3.5 w-3.5 text-emerald-600" />
            Total Log Tersimpan
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Activity className="h-3.5 w-3.5 text-sky-600" />
            Aktivitas Hari Ini
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.todayCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
            Peringatan / Gagal
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.warningOrErrorCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <User className="h-3.5 w-3.5 text-teal-600" />
            Aktor Tercatat
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.uniqueActors}
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Log Aktivitas Lengkap
            </h3>
            <p className="text-xs text-slate-500">
              Audit trail terperinci seluruh tindakan Super User, Member, dan kejadian keamanan.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchLogs()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={exporting || items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Ekspor CSV
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari deskripsi, aksi, target, username, atau IP..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <SearchableSelect
                options={CATEGORY_OPTIONS}
                value={category}
                onChange={setCategory}
                placeholder="Pilih kategori..."
              />
            </div>
            <div className="md:col-span-4">
              <SearchableSelect
                options={actorOptions}
                value={actorId}
                onChange={setActorId}
                placeholder="Filter pengguna..."
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                ['all', 'Semua Status'],
                ['success', 'Berhasil'],
                ['warning', 'Peringatan'],
                ['error', 'Gagal / Kunci'],
              ] as const).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === val
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              Menampilkan {items.length} dari {totalMatched} catatan
            </span>
          </div>
        </div>

        {/* List */}
        {loading && items.length === 0 ? (
          <div className="flex items-center justify-center py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
            Memuat catatan aktivitas...
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Belum ada log aktivitas"
            description="Setiap tindakan login, perubahan data, pembayaran, dan pengaturan akan tercatat otomatis secara terperinci di sini."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => {
              const expanded = expandedId === item.id;
              const statusBadge =
                item.status === 'error'
                  ? {
                      cls: 'bg-rose-50 text-rose-700 border-rose-200',
                      icon: <AlertTriangle className="h-3 w-3" />,
                      label: 'Gagal',
                    }
                  : item.status === 'warning'
                  ? {
                      cls: 'bg-amber-50 text-amber-800 border-amber-200',
                      icon: <ShieldAlert className="h-3 w-3" />,
                      label: 'Peringatan',
                    }
                  : {
                      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                      icon: <CheckCircle2 className="h-3 w-3" />,
                      label: 'Berhasil',
                    };

              return (
                <div key={item.id} className="transition-colors hover:bg-slate-50/70">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : item.id)}
                    className="flex w-full items-start gap-3 px-4 py-3.5 text-left sm:px-5"
                  >
                    <span className="mt-1 text-slate-400 shrink-0">
                      {expanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}>
                          {statusBadge.icon}
                          {statusBadge.label}
                        </span>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                          {CATEGORY_LABELS[item.category] || item.category}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {item.action}
                        </span>
                        <span className="ml-auto font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatDateTime(item.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-slate-900">
                        {item.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        <span>
                          <strong className="font-medium text-slate-700">{item.actorName}</strong>{' '}
                          <span className="font-mono text-[11px]">@{item.actorUsername}</span>{' '}
                          · {ROLE_LABELS[item.actorRole] || item.actorRole}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <MonitorSmartphone className="h-3 w-3 text-slate-400" />
                          {item.deviceSummary}
                        </span>
                      </div>
                    </div>
                  </button>

                  {expanded && (
                    <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-4 sm:pl-12">
                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                          <div className="text-[10px] font-medium uppercase text-slate-400">
                            Waktu Lengkap
                          </div>
                          <div className="mt-0.5 font-mono text-slate-800">
                            {formatDateTime(item.timestamp)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                          <div className="text-[10px] font-medium uppercase text-slate-400">
                            Aktor &amp; Peran
                          </div>
                          <div className="mt-0.5 text-slate-800">
                            {item.actorName} (@{item.actorUsername}) · {ROLE_LABELS[item.actorRole]}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                          <div className="text-[10px] font-medium uppercase text-slate-400">
                            Alamat IP
                          </div>
                          <div className="mt-0.5 font-mono text-slate-800">
                            {item.ip}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                          <div className="text-[10px] font-medium uppercase text-slate-400">
                            Perangkat / Browser
                          </div>
                          <div className="mt-0.5 text-slate-800">
                            {item.deviceSummary}
                          </div>
                        </div>
                      </div>

                      {item.targetLabel && (
                        <div className="mt-3 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">Target:</span>{' '}
                          <span>{item.targetLabel}</span>
                          {item.targetType && (
                            <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                              ({item.targetType})
                            </span>
                          )}
                        </div>
                      )}

                      {item.metadata && Object.keys(item.metadata).length > 0 && (
                        <div className="mt-3">
                          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Detail Tambahan
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(item.metadata).map(([k, v]) => (
                              <div
                                key={k}
                                className="flex items-start justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 text-xs"
                              >
                                <span className="font-mono text-[11px] text-slate-500">{k}</span>
                                <span className="truncate font-medium text-slate-800" title={String(v)}>
                                  {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
