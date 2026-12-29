import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatNumber,
  formatPeriodLabel,
  formatRupiah,
  shiftPeriod,
} from '../lib/format';
import type { MemberRankingEntry, MemberRankingsResponse, UserPublic } from '../types';
import { EmptyState, TableSkeleton } from './CommonUI';

interface RankingsViewProps {
  currentUser: UserPublic;
  period: string;
  onChangePeriod: (p: string) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function RankingsView({
  currentUser,
  period,
  onChangePeriod,
  onNotify,
}: RankingsViewProps) {
  const isSuper = currentUser.role === 'super_user';
  const [data, setData] = useState<MemberRankingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'customers' | 'revenue' | 'new'>('customers');

  const loadRankings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<MemberRankingsResponse>(
        `/api/rankings?period=${encodeURIComponent(period)}`
      );
      setData(res);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat peringkat member.');
    } finally {
      setLoading(false);
    }
  }, [period, onNotify]);

  useEffect(() => {
    loadRankings();
  }, [loadRankings]);

  const activeList: MemberRankingEntry[] =
    activeCategory === 'customers'
      ? data?.byCustomers || []
      : activeCategory === 'revenue'
      ? data?.byRevenue || []
      : data?.byNewCustomers || [];

  const topCustomers = data?.byCustomers[0];
  const topRevenue = data?.byRevenue[0];
  const topNew = data?.byNewCustomers[0];

  function renderTopLabel(entry: MemberRankingEntry | undefined, valueText: string) {
    if (!entry) return { title: 'Belum ada data', sub: '-' };
    if (entry.isAnonymous) return { title: entry.displayName, sub: 'Data Member lain dirahasiakan' };
    return { title: entry.displayName, sub: valueText };
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Peringkat Member</h2>
          <p className="text-xs text-slate-500">
            {isSuper
              ? `Performa seluruh akun Member untuk periode ${formatPeriodLabel(period)}.`
              : `Menampilkan posisi peringkat Anda pada periode ${formatPeriodLabel(period)}. Data akun Member lain disembunyikan untuk menjaga privasi.`}
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => onChangePeriod(shiftPeriod(period, -1))}
            className="p-2 text-slate-600 hover:text-slate-900"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[126px] text-center text-xs font-semibold text-slate-800 tabular-nums">
            {formatPeriodLabel(period)}
          </span>
          <button
            type="button"
            onClick={() => onChangePeriod(shiftPeriod(period, 1))}
            className="p-2 text-slate-600 hover:text-slate-900"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Privacy notice for Member */}
      {!isSuper && (
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            Anda dapat melihat nomor peringkat Anda di setiap kategori, sementara identitas dan angka milik akun Member lain tetap dirahasiakan.
          </span>
        </div>
      )}

      {/* 3 Category Highlight Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            key: 'customers' as const,
            label: 'Pelanggan Terbanyak',
            icon: <Users className="h-4 w-4 text-emerald-700" />,
            info: renderTopLabel(
              topCustomers,
              `${formatNumber(topCustomers?.totalCustomers || 0)} pelanggan`
            ),
          },
          {
            key: 'revenue' as const,
            label: 'Pendapatan Terbanyak',
            icon: <Wallet className="h-4 w-4 text-emerald-700" />,
            info: renderTopLabel(topRevenue, formatRupiah(topRevenue?.monthlyRevenue || 0)),
          },
          {
            key: 'new' as const,
            label: 'Pelanggan Baru Terbanyak',
            icon: <UserPlus className="h-4 w-4 text-emerald-700" />,
            info: renderTopLabel(
              topNew,
              `${formatNumber(topNew?.newCustomersCount || 0)} pelanggan baru`
            ),
          },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setActiveCategory(card.key)}
            className={`rounded-xl border p-5 text-left transition-colors ${
              activeCategory === card.key
                ? 'border-emerald-600 bg-emerald-50/40'
                : 'border-slate-200 bg-white hover:bg-slate-50/70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">{card.label}</span>
              {card.icon}
            </div>
            <div className="mt-2 truncate text-base font-semibold text-slate-900">
              {card.info.title}
            </div>
            <div className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
              {card.info.sub}
            </div>
          </button>
        ))}
      </div>

      {/* Category Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { key: 'customers', label: 'Pelanggan Terbanyak' },
                { key: 'revenue', label: 'Pendapatan Terbanyak' },
                { key: 'new', label: 'Pelanggan Baru Terbanyak' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveCategory(t.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeCategory === t.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : activeList.length === 0 ? (
          <EmptyState
            icon={<Trophy className="h-5 w-5" />}
            title="Belum ada akun Member untuk diperingkatkan"
            description="Tambahkan akun Member melalui menu Pengaturan Super User untuk melihat peringkat performa."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="w-20 px-5 py-3">Peringkat</th>
                  <th className="px-5 py-3">Nama Member</th>
                  <th className="px-5 py-3 text-right">Total Pelanggan</th>
                  <th className="px-5 py-3 text-right">Pelanggan Baru</th>
                  <th className="px-5 py-3 text-right">Pendapatan ({formatPeriodLabel(period, true)})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeList.map((row) => (
                  <tr
                    key={row.memberId}
                    className={row.isSelf ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'}
                  >
                    <td className="px-5 py-3.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      <span
                        className={
                          row.rank === 1
                            ? 'text-emerald-700'
                            : row.rank === 2
                            ? 'text-slate-700'
                            : 'text-slate-500'
                        }
                      >
                        #{row.rank}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">{row.displayName}</div>
                      {!row.isAnonymous && row.username && (
                        <div className="font-mono text-xs text-slate-500">@{row.username}</div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-slate-800 tabular-nums">
                      {row.isAnonymous ? '—' : formatNumber(row.totalCustomers)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-slate-800 tabular-nums">
                      {row.isAnonymous ? '—' : formatNumber(row.newCustomersCount)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {row.isAnonymous ? '—' : formatRupiah(row.monthlyRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
