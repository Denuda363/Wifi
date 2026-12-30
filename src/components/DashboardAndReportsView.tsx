import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  buildBillingMessage,
  buildWhatsAppUrl,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPeriodLabel,
  formatRupiah,
  getBillingStatusMeta,
  shiftPeriod,
} from '../lib/format';
import type { CompanyProfile, DashboardData, MonthlyRevenuePoint, UserPublic } from '../types';

interface DashboardAndReportsViewProps {
  mode: 'dashboard' | 'reports';
  currentUser: UserPublic;
  company: CompanyProfile | null;
  data: DashboardData | null;
  loading: boolean;
  period: string;
  monthsRange: 6 | 12;
  onChangePeriod: (p: string) => void;
  onChangeMonthsRange: (m: 6 | 12) => void;
  onNavigateCustomers: (filter?: string) => void;
  onNavigateNetwork: () => void;
}

export function DashboardAndReportsView({
  mode,
  currentUser,
  company,
  data,
  loading,
  period,
  monthsRange,
  onChangePeriod,
  onChangeMonthsRange,
  onNavigateCustomers,
  onNavigateNetwork,
}: DashboardAndReportsViewProps) {
  const isSuper = currentUser.role === 'super_user';

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
      </div>
    );
  }

  const s = data?.summary;
  const collectionPct =
    s && s.expectedRevenue > 0 ? Math.min(100, Math.round((s.monthlyRevenue / s.expectedRevenue) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Period bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {mode === 'reports'
              ? 'Laporan Keuangan & Pemasukan'
              : `Dashboard ${formatPeriodLabel(period)}`}
          </h2>
        </div>

        <div className="flex items-center gap-2">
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
      </div>

      {/* 4 KPI Strip */}
      <div className="nk-kpi-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pemasukan Bulan Ini</div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatRupiah(s?.monthlyRevenue || 0)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {collectionPct}% dari target {formatRupiah(s?.expectedRevenue || 0)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pelanggan Aktif</div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatNumber(s?.activeCustomers || 0)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatNumber(s?.disconnectedCustomers || 0)} diputus · {formatNumber(s?.totalCustomers || 0)} total
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Status Tagihan</div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {formatNumber(s?.paidCount || 0)} <span className="text-sm font-medium text-slate-500">Lunas</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            <span className={s && s.overdueCount > 0 ? 'font-medium text-rose-700' : ''}>
              {formatNumber(s?.overdueCount || 0)} menunggak
            </span>{' '}
            · {formatNumber(s?.dueSoonCount || 0)} mendekati
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pengajuan Menunggu ACC</div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatNumber(s?.pendingRequestsCount || 0)}
          </div>
          <button
            type="button"
            onClick={onNavigateNetwork}
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            Buka pengajuan jaringan
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Revenue breakdown cards (Transfer vs Tunai) + Monthly SVG chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Grafik Pemasukan Bulanan
              </h3>
              <p className="text-xs text-slate-500">
                Perbandingan pembayaran Transfer dan Tunai per periode.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                  Transfer
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
                  Tunai
                </span>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                {([6, 12] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeMonthsRange(m)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      monthsRange === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {m} bln
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-[240px]">
            <MonthlyBarChart series={data?.monthlySeries || []} />
          </div>
        </div>

        {/* Summary Split Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 flex flex-col justify-between gap-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Rincian Metode Bayar</h3>
            <p className="text-xs text-slate-500">{formatPeriodLabel(period)}</p>

            <div className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Transfer Bank</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatRupiah(s?.monthlyTransfer || 0)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                    style={{
                      width: `${
                        s && s.monthlyRevenue > 0
                          ? Math.round((s.monthlyTransfer / s.monthlyRevenue) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Tunai</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatRupiah(s?.monthlyTunai || 0)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-500 transition-all duration-300"
                    style={{
                      width: `${
                        s && s.monthlyRevenue > 0
                          ? Math.round((s.monthlyTunai / s.monthlyRevenue) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Sisa tagihan aktif</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatRupiah(Math.max(0, (s?.expectedRevenue || 0) - (s?.monthlyRevenue || 0)))}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateCustomers('menunggak')}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Tinjau pelanggan menunggak
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Mode-specific secondary panels */}
      {mode === 'reports' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {isSuper && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
              <div className="border-b border-slate-100 px-5 py-4">
                <h3 className="text-sm font-semibold text-slate-900">Kinerja per Akun Member</h3>
                <p className="text-xs text-slate-500">
                  Periode {formatPeriodLabel(period)}
                </p>
              </div>
              {(!data?.memberBreakdown || data.memberBreakdown.length === 0) ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  Belum ada data akun Member atau pelanggan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="px-4 py-2.5">Member</th>
                        <th className="px-4 py-2.5 text-right">Pelanggan</th>
                        <th className="px-4 py-2.5 text-right">Lunas</th>
                        <th className="px-4 py-2.5 text-right">Menunggak</th>
                        <th className="px-4 py-2.5 text-right">Pemasukan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.memberBreakdown.map((m) => (
                        <tr key={m.memberId}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{m.fullName}</div>
                            <div className="text-xs text-slate-500">@{m.username}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                            {m.customerCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                            {m.paidCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-rose-700 tabular-nums">
                            {m.overdueCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(m.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div
            className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${
              isSuper ? 'lg:col-span-5' : 'lg:col-span-12'
            }`}
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-semibold text-slate-900">Ringkasan Paket WiFi</h3>
              <p className="text-xs text-slate-500">Jumlah pelanggan & potensi bulanan</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-2.5">Paket</th>
                    <th className="px-4 py-2.5 text-right">Pelanggan</th>
                    <th className="px-4 py-2.5 text-right">Potensi / bln</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.packageBreakdown || []).map((pkg) => (
                    <tr key={pkg.packageId}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{pkg.name}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {pkg.speedMbps} Mbps · {formatRupiah(pkg.price)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {pkg.customerCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatRupiah(pkg.monthlyPotential)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Attention customers */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Pelanggan Perlu Perhatian</h3>
                <p className="text-xs text-slate-500">Menunggak, mendekati jatuh tempo, atau diputus</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateCustomers('all')}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
              >
                Lihat semua
              </button>
            </div>
            {(!data?.attentionCustomers || data.attentionCustomers.length === 0) ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Tidak ada tagihan mendesak pada periode ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.attentionCustomers.map((c) => {
                  const meta = getBillingStatusMeta(c.billingStatus);
                  const waUrl = buildWhatsAppUrl(c.phone, buildBillingMessage(c, company));
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">{c.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
                          {' · '}JT {formatDate(c.dueDateForPeriod)}
                          {' · '}
                          {formatRupiah(c.monthlyPrice)}
                          {isSuper && ` · ${c.memberId === currentUser.id ? 'Super User (Anda)' : c.memberName}`}
                        </div>
                      </div>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WA
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent network logs */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Aktivitas Jaringan Terbaru</h3>
                <p className="text-xs text-slate-500">Riwayat pemutusan & sambung kembali</p>
              </div>
              <button
                type="button"
                onClick={onNavigateNetwork}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
              >
                Semua log
              </button>
            </div>
            {(!data?.recentLogs || data.recentLogs.length === 0) ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Belum ada aktivitas pemutusan atau penyambungan.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentLogs.map((l) => (
                  <div key={l.id} className="flex items-start gap-3 px-5 py-3">
                    <div className="mt-0.5 shrink-0">
                      {l.action === 'putus' ? (
                        <WifiOff className="h-4 w-4 text-rose-600" />
                      ) : (
                        <Wifi className="h-4 w-4 text-emerald-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">
                        {l.customerName}{' '}
                        <span className={l.action === 'putus' ? 'text-rose-700' : 'text-emerald-700'}>
                          ({l.action === 'putus' ? 'Diputus' : 'Disambungkan'})
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">{l.note}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {l.actorName}
                        {isSuper && ` · Pengelola: ${l.memberId === currentUser.id ? 'Super User (Anda)' : l.memberName}`}
                        {' · '}
                        {formatDateTime(l.createdAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MonthlyBarChart({ series }: { series: MonthlyRevenuePoint[] }) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-400">
        Belum ada data pemasukan.
      </div>
    );
  }

  const maxVal = Math.max(100000, ...series.map((d) => d.total));
  const ceiling = Math.ceil(maxVal / 100000) * 100000;
  const chartHeight = 200;
  const chartWidth = 640;
  const padLeft = 56;
  const padRight = 12;
  const padTop = 16;
  const padBottom = 34;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const slotW = innerW / series.length;
  const barW = Math.min(38, Math.max(14, slotW * 0.54));

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoveredIndex !== null ? series[hoveredIndex] : null;

  function shortRp(v: number): string {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}jt`;
    if (v >= 1_000) return `${Math.round(v / 1_000)}rb`;
    return `${v}`;
  }

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Grafik batang pemasukan bulanan"
      >
        {ticks.map((t) => {
          const y = padTop + innerH - innerH * t;
          const val = ceiling * t;
          return (
            <g key={t}>
              <line
                x1={padLeft}
                x2={chartWidth - padRight}
                y1={y}
                y2={y}
                stroke={t === 0 ? '#cbd5e1' : '#f1f5f9'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {shortRp(val)}
              </text>
            </g>
          );
        })}

        {series.map((d, idx) => {
          const xCenter = padLeft + slotW * idx + slotW / 2;
          const x = xCenter - barW / 2;
          const transferH = (d.transfer / ceiling) * innerH;
          const tunaiH = (d.tunai / ceiling) * innerH;
          const totalH = transferH + tunaiH;
          const isHovered = hoveredIndex === idx;

          return (
            <g
              key={d.period}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {/* Invisible hit zone */}
              <rect
                x={padLeft + slotW * idx}
                y={padTop}
                width={slotW}
                height={innerH + padBottom}
                fill="transparent"
              />
              {isHovered && (
                <rect
                  x={x - 6}
                  y={padTop}
                  width={barW + 12}
                  height={innerH}
                  rx="6"
                  fill="#f8fafc"
                />
              )}
              {totalH === 0 ? (
                <rect
                  x={x}
                  y={padTop + innerH - 3}
                  width={barW}
                  height={3}
                  rx="1.5"
                  fill="#e2e8f0"
                />
              ) : (
                <>
                  {tunaiH > 0 && (
                    <rect
                      x={x}
                      y={padTop + innerH - tunaiH}
                      width={barW}
                      height={tunaiH}
                      rx="3"
                      fill="#94a3b8"
                    />
                  )}
                  {transferH > 0 && (
                    <rect
                      x={x}
                      y={padTop + innerH - totalH}
                      width={barW}
                      height={transferH}
                      rx="3"
                      fill={isHovered ? '#047857' : '#059669'}
                    />
                  )}
                </>
              )}
              <text
                x={xCenter}
                y={chartHeight - 10}
                textAnchor="middle"
                className={`text-[10px] ${isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-500'}`}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 tabular-nums">
          <span className="font-semibold text-slate-900">
            {formatPeriodLabel(hovered.period)} ({hovered.count} transaksi)
          </span>
          <span className="font-mono">
            Transfer {formatRupiah(hovered.transfer)} · Tunai {formatRupiah(hovered.tunai)} · Total{' '}
            <strong className="text-emerald-700">{formatRupiah(hovered.total)}</strong>
          </span>
        </div>
      )}
    </div>
  );
}
