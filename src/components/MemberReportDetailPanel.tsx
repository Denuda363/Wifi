import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Search,
  TrendingDown,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPeriodLabel,
  formatRupiah,
} from '../lib/format';
import type {
  CompanyProfile,
  MemberReportSummary,
  ReportReceivableItem,
} from '../types';

export type MemberReportDetailTab = 'finance' | 'ledger' | 'receivables' | 'activity';

interface MemberReportDetailPanelProps {
  summary: MemberReportSummary;
  company: CompanyProfile | null;
  printMode?: boolean;
  defaultTab?: MemberReportDetailTab;
}

export function MemberReportDetailPanel({
  summary,
  company,
  printMode = false,
  defaultTab = 'finance',
}: MemberReportDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<MemberReportDetailTab>(defaultTab);
  const [ledgerMethod, setLedgerMethod] = useState<'all' | 'transfer' | 'tunai'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [bucketFilter, setBucketFilter] = useState<ReportReceivableItem['bucket'] | 'all'>('all');
  const [receivableSearch, setReceivableSearch] = useState('');

  const expectedRevenue = summary.expectedRevenue ?? 0;
  const collectionRate = summary.collectionRatePct ?? 0;
  const prevRevenue = summary.previousRevenue ?? 0;
  const growthAmt = summary.revenueGrowthAmount ?? summary.totalRevenue - prevRevenue;
  const growthPct = summary.revenueGrowthPct ?? 0;
  const transferCount =
    summary.transferCount ?? summary.payments.filter((p) => p.method === 'transfer').length;
  const tunaiCount =
    summary.tunaiCount ?? summary.payments.filter((p) => p.method === 'tunai').length;
  const transferPct =
    summary.transferPct ??
    (summary.totalRevenue > 0
      ? Number(((summary.transferAmount / summary.totalRevenue) * 100).toFixed(1))
      : 0);
  const tunaiPct =
    summary.tunaiPct ??
    (summary.totalRevenue > 0
      ? Number(((summary.tunaiAmount / summary.totalRevenue) * 100).toFixed(1))
      : 0);
  const totalReceivables = summary.totalReceivables ?? 0;
  const overdueReceivables = summary.overdueReceivables ?? 0;
  const avgPaymentAmount =
    summary.avgPaymentAmount ??
    (summary.paidCount > 0 ? Math.round(summary.totalRevenue / summary.paidCount) : 0);
  const arpu =
    summary.arpu ??
    (summary.activeCustomers > 0 ? Math.round(summary.totalRevenue / summary.activeCustomers) : 0);
  const hasExtended =
    summary.packageBreakdown !== undefined || summary.receivables !== undefined;

  const filteredPayments = useMemo(() => {
    if (printMode) return summary.payments;
    const q = ledgerSearch.trim().toLowerCase();
    return summary.payments.filter((p) => {
      if (ledgerMethod !== 'all' && p.method !== ledgerMethod) return false;
      if (!q) return true;
      return (
        p.receiptNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.customerCode.toLowerCase().includes(q) ||
        p.packageName.toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q)
      );
    });
  }, [summary.payments, ledgerMethod, ledgerSearch, printMode]);

  const filteredReceivables = useMemo(() => {
    const list = summary.receivables || [];
    if (printMode) return list;
    const q = receivableSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (bucketFilter !== 'all' && r.bucket !== bucketFilter) return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerCode.toLowerCase().includes(q) ||
        r.packageName.toLowerCase().includes(q)
      );
    });
  }, [summary.receivables, bucketFilter, receivableSearch, printMode]);

  const ledgerFilteredTotal = useMemo(
    () => filteredPayments.reduce((sum, p) => sum + p.amount, 0),
    [filteredPayments]
  );

  const timelineMax = useMemo(
    () => Math.max(1, ...(summary.timeline || []).map((t) => t.totalAmount)),
    [summary.timeline]
  );

  const kpiStrip = (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500">Total Pemasukan</span>
          {summary.previousRevenue !== undefined &&
            (growthAmt >= 0 ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            ))}
        </div>
        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700">
          {formatRupiah(summary.totalRevenue)}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 tabular-nums">
          <span>{summary.paidCount} transaksi bayar</span>
          {summary.previousRevenue !== undefined && (
            <span className={growthAmt >= 0 ? 'font-medium text-emerald-700' : 'font-medium text-rose-700'}>
              {growthAmt >= 0 ? '+' : ''}
              {growthPct}% vs lalu
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="text-[11px] font-medium text-slate-500">Target & Kolektibilitas</div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-bold tabular-nums text-slate-900">
            {collectionRate.toFixed(1)}%
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            {summary.paidCustomersCount ?? 0}/{summary.totalCustomers} plg
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-600"
            style={{ width: `${Math.min(100, Math.max(0, collectionRate))}%` }}
          />
        </div>
        <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
          Target {formatRupiah(expectedRevenue)}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="text-[11px] font-medium text-slate-500">Transfer / Bank</div>
        <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900">
          {formatRupiah(summary.transferAmount)}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
          {transferCount} transaksi ({transferPct}%) · Rekening
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
        <div className="text-[11px] font-medium text-amber-800">Kas Tunai (Wajib Setor)</div>
        <div className="mt-1 font-mono text-base font-bold tabular-nums text-amber-900">
          {formatRupiah(summary.tunaiAmount)}
        </div>
        <div className="mt-0.5 text-[11px] text-amber-800/80 tabular-nums">
          {tunaiCount} transaksi ({tunaiPct}%) · Setor kas
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="text-[11px] font-medium text-slate-500">Total Piutang Belum Lunas</div>
        <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900">
          {formatRupiah(totalReceivables)}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
          {summary.unpaidCustomersCount ?? summary.receivables?.length ?? 0} pelanggan belum bayar
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="text-[11px] font-medium text-slate-500">Tagihan Menunggak</div>
        <div
          className={`mt-1 font-mono text-base font-bold tabular-nums ${
            overdueReceivables > 0 ? 'text-rose-700' : 'text-slate-900'
          }`}
        >
          {formatRupiah(overdueReceivables)}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
          {summary.overdueCount} menunggak · {summary.dueSoonCount ?? 0} mendekati
        </div>
      </div>
    </div>
  );

  const financeSection = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Perbandingan Periode & Rasio Keuangan */}
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Analisis Keuangan & Perbandingan Periode
            </h4>
            {summary.previousPeriodLabel && (
              <p className="mt-0.5 text-[11px] text-slate-500">
                Dibandingkan dengan {summary.previousPeriodLabel}
              </p>
            )}
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-600">Pemasukan Periode Ini</span>
              <span className="font-mono font-semibold tabular-nums text-emerald-700">
                {formatRupiah(summary.totalRevenue)}
              </span>
            </div>
            {summary.previousRevenue !== undefined && (
              <>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-slate-600">Pemasukan Periode Sebelumnya</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatRupiah(prevRevenue)} ({summary.previousPaidCount ?? 0} trx)
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-slate-600">Pertumbuhan Pendapatan</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      growthAmt >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {growthAmt >= 0 ? '+' : ''}
                    {formatRupiah(growthAmt)} ({growthAmt >= 0 ? '+' : ''}
                    {growthPct}%)
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-600">Rata-rata per Transaksi</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatRupiah(avgPaymentAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-600">ARPU (Pendapatan / Pelanggan Aktif)</span>
              <span className="font-mono tabular-nums text-slate-900">{formatRupiah(arpu)}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-600">Potensi Pendapatan Pelanggan Baru</span>
              <span className="font-mono font-medium tabular-nums text-slate-900">
                {formatRupiah(summary.newCustomersMonthlyPotential ?? 0)} / bln
              </span>
            </div>
          </div>
        </div>

        {/* Posisi Kas & Setoran + Status Pelanggan */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Posisi Kas & Kewajiban Setoran
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pemisahan antara dana transfer langsung ke rekening dan uang tunai yang harus disetorkan.
            </p>
          </div>

          <div className="space-y-2">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 flex">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${transferPct}%` }}
                title={`Transfer ${transferPct}%`}
              />
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${tunaiPct}%` }}
                title={`Tunai ${tunaiPct}%`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="h-2 w-2 rounded-xs bg-emerald-600" />
                  Transfer Bank ({transferPct}%)
                </div>
                <div className="mt-1 font-mono font-bold tabular-nums text-slate-900">
                  {formatRupiah(summary.transferAmount)}
                </div>
                <div className="text-[11px] text-slate-500">{transferCount} pembayaran</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-amber-800">
                  <span className="h-2 w-2 rounded-xs bg-amber-500" />
                  Tunai Wajib Setor ({tunaiPct}%)
                </div>
                <div className="mt-1 font-mono font-bold tabular-nums text-amber-900">
                  {formatRupiah(summary.tunaiAmount)}
                </div>
                <div className="text-[11px] text-amber-800/80">{tunaiCount} pembayaran</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Total Plg</div>
              <div className="font-mono font-bold tabular-nums text-slate-900">
                {formatNumber(summary.totalCustomers)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Aktif</div>
              <div className="font-mono font-bold tabular-nums text-emerald-700">
                {formatNumber(summary.activeCustomers)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Diputus</div>
              <div className="font-mono font-bold tabular-nums text-rose-700">
                {formatNumber(summary.disconnectedCustomers)}
              </div>
            </div>
          </div>

          {summary.pendingRequests &&
            (summary.pendingRequests.disconnectRequests > 0 ||
              summary.pendingRequests.reconnectRequests > 0 ||
              summary.pendingRequests.newCustomerRequests > 0) && (
              <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-600">
                <strong className="text-slate-800">Menunggu ACC Super User:</strong>{' '}
                {summary.pendingRequests.newCustomerRequests} pelanggan baru ·{' '}
                {summary.pendingRequests.disconnectRequests} putus ·{' '}
                {summary.pendingRequests.reconnectRequests} sambung kembali.
              </div>
            )}
        </div>
      </div>

      {/* Rekap Keuangan per Paket WiFi */}
      {summary.packageBreakdown && summary.packageBreakdown.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Rekap Keuangan per Paket WiFi
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Target tagihan, realisasi pembayaran, dan sisa piutang tiap paket pada periode{' '}
              {summary.billingPeriod ? formatPeriodLabel(summary.billingPeriod) : summary.label}.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Paket WiFi</th>
                  <th className="px-3 py-2.5 text-right">Plg</th>
                  <th className="px-3 py-2.5 text-right">Lunas</th>
                  <th className="px-3 py-2.5 text-right">Belum</th>
                  <th className="px-4 py-2.5 text-right">Target Tagihan</th>
                  <th className="px-4 py-2.5 text-right">Realisasi</th>
                  <th className="px-4 py-2.5 text-right">Sisa Piutang</th>
                  <th className="px-3 py-2.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.packageBreakdown.map((pkg) => {
                  const pct =
                    pkg.potentialRevenue > 0
                      ? Math.round((pkg.realizedRevenue / pkg.potentialRevenue) * 100)
                      : 0;
                  return (
                    <tr key={pkg.packageId} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{pkg.packageName}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {pkg.speedMbps} Mbps · {formatRupiah(pkg.price)}/bln
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {pkg.customerCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                        {pkg.paidCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                        {pkg.unpaidCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatRupiah(pkg.potentialRevenue)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-700">
                        {formatRupiah(pkg.realizedRevenue)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700">
                        {pkg.outstandingAmount > 0 ? formatRupiah(pkg.outstandingAmount) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-slate-800">
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td className="px-4 py-2.5">Total</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {summary.packageBreakdown.reduce((s, p) => s + p.customerCount, 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                    {summary.packageBreakdown.reduce((s, p) => s + p.paidCount, 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                    {summary.packageBreakdown.reduce((s, p) => s + p.unpaidCount, 0)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatRupiah(summary.packageBreakdown.reduce((s, p) => s + p.potentialRevenue, 0))}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                    {formatRupiah(summary.packageBreakdown.reduce((s, p) => s + p.realizedRevenue, 0))}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700">
                    {formatRupiah(summary.packageBreakdown.reduce((s, p) => s + p.outstandingAmount, 0))}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {collectionRate.toFixed(0)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Tren Kas Masuk (Harian / Bulanan) */}
      {summary.timeline && summary.timeline.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                {summary.type === 'tahunan' ? 'Arus Kas Masuk per Bulan' : 'Arus Kas Masuk per Tanggal'}
              </h4>
              <p className="text-[11px] text-slate-500">
                Rincian waktu penerimaan pembayaran Transfer dan Tunai.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-emerald-600" /> Transfer
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-amber-500" /> Tunai
              </span>
            </div>
          </div>
          <div className="space-y-2">
            {summary.timeline.map((pt) => {
              const tPct = (pt.transferAmount / timelineMax) * 100;
              const cPct = (pt.tunaiAmount / timelineMax) * 100;
              return (
                <div key={pt.key} className="grid grid-cols-[72px_1fr_140px] items-center gap-3 text-xs">
                  <span className="font-mono text-[11px] text-slate-600 whitespace-nowrap">{pt.label}</span>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    {pt.transferAmount > 0 && (
                      <div className="h-full bg-emerald-600" style={{ width: `${Math.max(2, tPct)}%` }} />
                    )}
                    {pt.tunaiAmount > 0 && (
                      <div className="h-full bg-amber-500" style={{ width: `${Math.max(2, cPct)}%` }} />
                    )}
                  </div>
                  <span className="text-right font-mono text-[11px] font-semibold tabular-nums text-slate-800 whitespace-nowrap">
                    {pt.totalAmount > 0 ? `${formatRupiah(pt.totalAmount)} (${pt.count})` : '-'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  const ledgerSection = (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-2.5 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Buku Kas Masuk (Rincian Pembayaran)
          </h4>
          <p className="text-[11px] text-slate-500">
            {filteredPayments.length} transaksi · Total{' '}
            <strong className="font-mono tabular-nums text-emerald-700">
              {formatRupiah(ledgerFilteredTotal)}
            </strong>
          </p>
        </div>

        {!printMode && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'transfer', label: 'Transfer' },
                  { key: 'tunai', label: 'Tunai' },
                ] as const
              ).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setLedgerMethod(m.key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    ledgerMethod === m.key ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="relative w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Cari nota, nama..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1 pl-8 pr-2.5 text-xs focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {filteredPayments.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500">
          Tidak ada transaksi pembayaran pada filter/periode ini.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3.5 py-2.5">No. Nota</th>
                <th className="px-3.5 py-2.5">Tanggal</th>
                <th className="px-3.5 py-2.5">Pelanggan & Paket</th>
                <th className="px-3.5 py-2.5">Metode</th>
                <th className="px-3.5 py-2.5 text-right">Nominal</th>
                <th className="px-3.5 py-2.5 text-right">Saldo Berjalan</th>
                <th className="px-3.5 py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.map((p) => (
                <tr key={p.receiptNumber} className="hover:bg-slate-50/60">
                  <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-slate-900 whitespace-nowrap">
                    {p.receiptNumber}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">
                    <div>{formatDate(p.paidAt)}</div>
                    <div className="text-[10px] text-slate-400">{formatPeriodLabel(p.period, true)}</div>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="font-medium text-slate-900">{p.customerName}</div>
                    <div className="text-[11px] text-slate-500">
                      <span className="font-mono">{p.customerCode}</span> · {p.packageName}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <span className={p.method === 'transfer' ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                      {p.method === 'transfer' ? 'Transfer' : 'Tunai'}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatRupiah(p.amount)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                    {p.runningTotal !== undefined ? formatRupiah(p.runningTotal) : '-'}
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-slate-500 max-w-[160px] truncate">
                    {p.notes || (p.recordedByName ? `Oleh: ${p.recordedByName}` : '-')}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td colSpan={4} className="px-3.5 py-2.5 text-right uppercase tracking-wide text-[11px]">
                  Total Kas Masuk ({filteredPayments.length} transaksi)
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                  {formatRupiah(ledgerFilteredTotal)}
                </td>
                <td colSpan={2} className="px-3.5 py-2.5 text-[11px] text-slate-500 font-normal">
                  Transfer {formatRupiah(summary.transferAmount)} · Tunai {formatRupiah(summary.tunaiAmount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );

  const receivablesSection = (
    <div className="space-y-3">
      {summary.agingBuckets && summary.agingBuckets.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {summary.agingBuckets.map((b) => {
            const isSelected = !printMode && bucketFilter === b.key;
            const isLate = b.key === 'd1_14' || b.key === 'd15_30' || b.key === 'd30_plus';
            return (
              <button
                key={b.key}
                type="button"
                disabled={printMode}
                onClick={() => setBucketFilter(isSelected ? 'all' : b.key)}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-600">{b.label}</div>
                <div
                  className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                    isLate && b.amount > 0 ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {formatRupiah(b.amount)}
                </div>
                <div className="text-[10px] text-slate-500">{b.count} pelanggan</div>
              </button>
            );
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Daftar Piutang & Tagihan Belum Lunas
            </h4>
            <p className="text-[11px] text-slate-500">
              {filteredReceivables.length} pelanggan belum lunas · Total{' '}
              <strong className="font-mono tabular-nums text-rose-700">
                {formatRupiah(filteredReceivables.reduce((s, r) => s + r.monthlyPrice, 0))}
              </strong>
            </p>
          </div>
          {!printMode && (
            <div className="flex items-center gap-2">
              {bucketFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setBucketFilter('all')}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Reset
                </button>
              )}
              <div className="relative w-48">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={receivableSearch}
                  onChange={(e) => setReceivableSearch(e.target.value)}
                  placeholder="Cari pelanggan..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1 pl-8 pr-2.5 text-xs focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {filteredReceivables.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 px-4 py-8 text-center text-xs text-slate-500">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>
              {hasExtended
                ? 'Tidak ada piutang belum lunas pada filter ini.'
                : 'Laporan tersimpan versi lama — buat pratinjau baru untuk melihat rincian piutang.'}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3.5 py-2.5">Pelanggan</th>
                  <th className="px-3.5 py-2.5">Paket</th>
                  <th className="px-3.5 py-2.5">Jatuh Tempo</th>
                  <th className="px-3.5 py-2.5">Status / Umur</th>
                  <th className="px-3.5 py-2.5 text-right">Tagihan</th>
                  {!printMode && <th className="px-3.5 py-2.5 text-right">Ingatkan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReceivables.map((item) => {
                  const waUrl = buildWhatsAppUrl(
                    item.phone,
                    `Halo ${item.customerName},\nPengingat tagihan WiFi ${company?.name || 'NetKelola WiFi'} sebesar ${formatRupiah(item.monthlyPrice)} (jatuh tempo ${formatDate(item.dueDate)}). Terima kasih.`
                  );
                  return (
                    <tr key={item.customerId} className="hover:bg-slate-50/60">
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-slate-900">{item.customerName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {item.customerCode} {item.phone ? `· ${item.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-700">{item.packageName}</td>
                      <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap">
                        {formatDate(item.dueDate)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            item.daysOverdue > 0
                              ? 'text-rose-700'
                              : item.bucket === 'mendekati'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {item.daysOverdue > 0
                            ? `Lewat ${item.daysOverdue} hari`
                            : item.bucket === 'mendekati'
                            ? 'Mendekati JT'
                            : 'Belum JT'}
                        </span>
                        {item.networkStatus === 'diputus' && (
                          <span className="ml-1 text-[10px] font-semibold text-rose-600">(Diputus)</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(item.monthlyPrice)}
                      </td>
                      {!printMode && (
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              WA <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            '-'
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const activitySection = (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Pelanggan Baru */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Pelanggan Baru ({summary.newCustomersCount})
          </h4>
          <p className="text-[11px] text-slate-500">
            Potensi bulanan baru:{' '}
            <strong className="font-mono tabular-nums text-emerald-700">
              {formatRupiah(summary.newCustomersMonthlyPotential ?? 0)}
            </strong>
          </p>
        </div>
        {!summary.newCustomers || summary.newCustomers.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            Tidak ada pelanggan baru pada periode ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {summary.newCustomers.map((c) => (
              <div key={c.customerCode} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-900">{c.customerName}</div>
                  <div className="text-[11px] text-slate-500">
                    <span className="font-mono">{c.customerCode}</span> · {c.packageName} · Pasang{' '}
                    {formatDate(c.installedAt)}
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono font-semibold tabular-nums text-slate-800">
                  {formatRupiah(c.monthlyPrice)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Aktivitas Jaringan Putus / Sambung */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Aktivitas Putus & Sambung Jaringan
          </h4>
          <p className="text-[11px] text-slate-500">
            {summary.networkActivity?.disconnectCount ?? 0} pemutusan ·{' '}
            {summary.networkActivity?.reconnectCount ?? 0} penyambungan kembali
          </p>
        </div>
        {!summary.networkActivity || summary.networkActivity.logs.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            Tidak ada aktivitas pemutusan atau penyambungan pada periode ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {summary.networkActivity.logs.map((l, idx) => (
              <div key={`${l.customerCode}-${l.createdAt}-${idx}`} className="flex items-start gap-2.5 px-4 py-2.5 text-xs">
                <div className="mt-0.5 shrink-0">
                  {l.action === 'putus' ? (
                    <WifiOff className="h-3.5 w-3.5 text-rose-600" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900">
                    {l.customerName}{' '}
                    <span className={l.action === 'putus' ? 'text-rose-700' : 'text-emerald-700'}>
                      ({l.action === 'putus' ? 'Diputus' : 'Disambungkan'})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">{l.note}</div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    {l.actorName} · {formatDateTime(l.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (printMode) {
    return (
      <div className="space-y-4">
        {kpiStrip}
        {financeSection}
        {ledgerSection}
        {receivablesSection}
        {activitySection}
      </div>
    );
  }

  const tabs: Array<{ key: MemberReportDetailTab; label: string; count?: number }> = [
    { key: 'finance', label: 'Keuangan & Paket' },
    { key: 'ledger', label: 'Buku Kas Masuk', count: summary.payments.length },
    {
      key: 'receivables',
      label: 'Piutang & Tunggakan',
      count: summary.receivables?.length,
    },
    {
      key: 'activity',
      label: 'Pelanggan Baru & Jaringan',
      count: summary.newCustomersCount + (summary.networkActivity?.logs.length ?? 0),
    },
  ];

  return (
    <div className="space-y-4">
      {kpiStrip}

      <div className="overflow-x-auto border-b border-slate-200">
        <div className="flex min-w-max items-center gap-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`border-b-2 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className="ml-1.5 font-mono text-[11px] opacity-75">({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'finance' && financeSection}
      {activeTab === 'ledger' && ledgerSection}
      {activeTab === 'receivables' && receivablesSection}
      {activeTab === 'activity' && activitySection}
    </div>
  );
}
