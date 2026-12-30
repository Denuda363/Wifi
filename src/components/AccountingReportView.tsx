import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Printer,
  Scale,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { apiRequest, downloadProtectedCsv } from '../lib/api';
import {
  buildWhatsAppUrl,
  formatDate,
  formatDateTime,
  formatPeriodLabel,
  formatRupiah,
  shiftPeriod,
} from '../lib/format';
import type {
  AccountingMonthlyTrend,
  AccountingReportData,
  CompanyProfile,
  IncomeStatementLine,
  ReceivableItem,
  UserPublic,
} from '../types';
import {
  EmptyState,
  ExecutiveReportHeader,
  ExecutiveSignatureBlock,
  SearchableSelect,
} from './CommonUI';
import { ExpenseFormModal } from './ExpensesView';

interface AccountingReportViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  period: string;
  onChangePeriod: (next: string) => void;
  onNavigateExpenses: () => void;
  onNavigateCustomers: (filter?: string) => void;
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

type AccountingScope = 'monthly' | 'yearly' | 'range' | 'all';
type AccountingTab = 'overview' | 'pnl' | 'cashflow' | 'journal' | 'ledger' | 'receivables';

function formatShortRupiah(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${abs}`;
}

function formatDiffPct(current: number, previous: number): string {
  if (previous === 0) return current === 0 ? '0%' : '+100%';
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function ProfitLossChart({ series }: { series: AccountingMonthlyTrend[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center text-xs text-slate-400">
        Belum ada data tren keuangan.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...series.flatMap((s) => [s.revenue, s.totalExpense, Math.abs(s.netProfit)])
  );
  const chartW = 760;
  const chartH = 220;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const stepX = innerW / series.length;
  const barW = Math.min(18, Math.max(6, (stepX - 10) / 3));

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Pendapatan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
            Pengeluaran
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" />
            Laba / Rugi Bersih
          </span>
        </div>

        {hovered && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] text-slate-700">
            <span className="font-semibold text-slate-900">{hovered.label}</span>
            <span>
              Pendapatan:{' '}
              <strong className="font-mono tabular-nums text-emerald-700">
                {formatRupiah(hovered.revenue)}
              </strong>
            </span>
            <span>
              Pengeluaran:{' '}
              <strong className="font-mono tabular-nums text-rose-700">
                {formatRupiah(hovered.totalExpense)}
              </strong>
            </span>
            <span>
              Laba Bersih:{' '}
              <strong
                className={`font-mono tabular-nums ${
                  hovered.netProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                }`}
              >
                {formatRupiah(hovered.netProfit)}
              </strong>
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-auto w-full min-w-[540px]">
          {gridTicks.map((t) => {
            const y = padT + innerH - t * innerH;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={chartW - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {formatShortRupiah(maxVal * t)}
                </text>
              </g>
            );
          })}

          {series.map((s, idx) => {
            const centerX = padL + stepX * idx + stepX / 2;
            const revH = (s.revenue / maxVal) * innerH;
            const expH = (s.totalExpense / maxVal) * innerH;
            const netH = (Math.abs(s.netProfit) / maxVal) * innerH;
            const isHovered = hoveredIdx === idx;
            const startX = centerX - (barW * 3 + 4) / 2;

            return (
              <g
                key={s.period}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padL + stepX * idx + 2}
                  y={padT}
                  width={Math.max(0, stepX - 4)}
                  height={innerH}
                  rx={4}
                  fill={isHovered ? '#f1f5f9' : 'transparent'}
                />
                <rect
                  x={startX}
                  y={padT + innerH - revH}
                  width={barW}
                  height={Math.max(revH > 0 ? 2 : 0, revH)}
                  rx={2}
                  fill="#059669"
                />
                <rect
                  x={startX + barW + 2}
                  y={padT + innerH - expH}
                  width={barW}
                  height={Math.max(expH > 0 ? 2 : 0, expH)}
                  rx={2}
                  fill="#f43f5e"
                />
                <rect
                  x={startX + (barW + 2) * 2}
                  y={padT + innerH - netH}
                  width={barW}
                  height={Math.max(netH > 0 ? 2 : 0, netH)}
                  rx={2}
                  fill={s.netProfit >= 0 ? '#1e293b' : '#b91c1c'}
                  opacity={s.netProfit >= 0 ? 1 : 0.75}
                />
                <text
                  x={centerX}
                  y={chartH - 12}
                  textAnchor="middle"
                  className={`text-[10px] ${
                    isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                  }`}
                >
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function AccountingReportView({
  currentUser,
  company,
  period,
  onChangePeriod,
  onNavigateExpenses,
  onNavigateCustomers,
  onDataChanged,
  onNotify,
}: AccountingReportViewProps) {
  const currentYear = String(new Date().getFullYear());
  const [scope, setScope] = useState<AccountingScope>('monthly');
  const [year, setYear] = useState<string>(period.slice(0, 4) || currentYear);
  const [startDate, setStartDate] = useState<string>(`${period}-01`);
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [activeTab, setActiveTab] = useState<AccountingTab>('overview');

  const [report, setReport] = useState<AccountingReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showExpenseModal, setShowExpenseModal] = useState(false);

  // Filters inside tabs
  const [journalSource, setJournalSource] = useState<'all' | 'pembayaran' | 'pengeluaran'>('all');
  const [journalSearch, setJournalSearch] = useState('');
  const [selectedLedgerAccount, setSelectedLedgerAccount] = useState('1102');
  const [receivableBucketFilter, setReceivableBucketFilter] = useState<ReceivableItem['bucket'] | 'all'>('all');
  const [receivableSearch, setReceivableSearch] = useState('');

  const buildQueryString = useCallback(() => {
    const qs = new URLSearchParams();
    qs.set('scope', scope);
    if (scope === 'monthly') qs.set('period', period);
    else if (scope === 'yearly') qs.set('year', year);
    else if (scope === 'range') {
      qs.set('startDate', startDate);
      qs.set('endDate', endDate);
    }
    return qs.toString();
  }, [scope, period, year, startDate, endDate]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<AccountingReportData>(`/api/accounting?${buildQueryString()}`);
      setReport(data);
      if (data.ledger.length > 0 && !data.ledger.some((l) => l.accountCode === selectedLedgerAccount)) {
        setSelectedLedgerAccount(data.ledger[0].accountCode);
      }
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat laporan akuntansi.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, onNotify, selectedLedgerAccount]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const yearOptions = useMemo(() => {
    const base = Number(currentYear);
    return Array.from({ length: 6 }, (_, i) => {
      const y = String(base - i);
      return { value: y, label: `Tahun ${y}` };
    });
  }, [currentYear]);

  async function handleExportCsv(exportType: 'journal' | 'pnl' | 'trial_balance') {
    try {
      const fileMap = {
        journal: 'jurnal-umum',
        pnl: 'laba-rugi',
        trial_balance: 'neraca-saldo',
      };
      await downloadProtectedCsv(
        `/api/accounting/export?exportType=${exportType}&${buildQueryString()}`,
        `${fileMap[exportType]}-${report?.startDate || period}.csv`
      );
      onNotify('success', `Export CSV ${fileMap[exportType].replace('-', ' ')} berhasil diunduh.`);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor CSV.');
    }
  }

  const filteredJournal = useMemo(() => {
    if (!report) return [];
    const q = journalSearch.trim().toLowerCase();
    return report.journalEntries.filter((g) => {
      if (journalSource !== 'all' && g.sourceType !== journalSource) return false;
      if (!q) return true;
      return (
        g.entryNumber.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.counterparty.toLowerCase().includes(q) ||
        g.lines.some((l) => l.accountCode.includes(q) || l.accountName.toLowerCase().includes(q))
      );
    });
  }, [report, journalSource, journalSearch]);

  const ledgerOptions = useMemo(() => {
    if (!report) return [];
    return report.ledger.map((acc) => ({
      value: acc.accountCode,
      label: `${acc.accountCode} — ${acc.accountName}`,
      sublabel: `${acc.transactions.length} transaksi · Saldo: ${formatRupiah(acc.endingBalance)}`,
      keywords: `${acc.accountCode} ${acc.accountName} ${acc.accountType}`,
    }));
  }, [report]);

  const activeLedgerGroup = useMemo(
    () => report?.ledger.find((l) => l.accountCode === selectedLedgerAccount) || null,
    [report, selectedLedgerAccount]
  );

  const filteredReceivables = useMemo(() => {
    if (!report) return [];
    const q = receivableSearch.trim().toLowerCase();
    return report.receivables.filter((r) => {
      if (receivableBucketFilter !== 'all' && r.bucket !== receivableBucketFilter) return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerCode.toLowerCase().includes(q) ||
        r.memberName.toLowerCase().includes(q) ||
        r.packageName.toLowerCase().includes(q)
      );
    });
  }, [report, receivableBucketFilter, receivableSearch]);

  const tabs: Array<{ key: AccountingTab; label: string }> = [
    { key: 'overview', label: 'Ringkasan & Grafik' },
    { key: 'pnl', label: 'Laba Rugi' },
    { key: 'cashflow', label: 'Arus Kas' },
    { key: 'journal', label: 'Jurnal Umum' },
    { key: 'ledger', label: 'Buku Besar & Neraca Saldo' },
    { key: 'receivables', label: 'Piutang Usaha' },
  ];

  function renderPnlRows(lines: IncomeStatementLine[], prefix: string, isExpense = false) {
    if (lines.length === 0) {
      return (
        <tr>
          <td colSpan={6} className="px-4 py-2.5 pl-8 text-xs italic text-slate-400">
            Belum ada transaksi pada kelompok {prefix.toLowerCase()}.
          </td>
        </tr>
      );
    }
    return lines.map((line) => (
      <tr key={line.accountCode} className="hover:bg-slate-50/70">
        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{line.accountCode}</td>
        <td className="px-4 py-2.5 text-xs text-slate-800">{line.accountName}</td>
        <td className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums ${isExpense && line.amount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
          {formatRupiah(line.amount)}
        </td>
        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">
          {formatRupiah(line.prevAmount)}
        </td>
        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600">
          {line.diffAmount === 0 ? '-' : `${line.diffAmount > 0 ? '+' : ''}${formatRupiah(line.diffAmount)}`}
        </td>
        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">
          {line.pctOfRevenue.toFixed(1)}%
        </td>
      </tr>
    ));
  }

  return (
    <div className="space-y-5">
      {/* Print-only Executive Kop Surat */}
      <div className="hidden print-only">
        <ExecutiveReportHeader
          company={company}
          documentTitle={`Laporan Keuangan & Akuntansi — ${tabs.find((t) => t.key === activeTab)?.label || 'Ringkasan'}`}
          documentType="LAPORAN KEUANGAN PERUSAHAAN"
          documentNumber={`ACC-${report?.startDate?.replace(/-/g, '') || period.replace(/-/g, '')}`}
          periodLabel={report?.label || formatPeriodLabel(period)}
          dateRangeText={report ? `${formatDate(report.startDate)} s/d ${formatDate(report.endDate)}` : '-'}
          preparedBy={`${currentUser.fullName} (Super User)`}
          printedAtText={formatDateTime(new Date().toISOString())}
        />
      </div>

      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between no-print">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Laporan Keuangan & Akuntansi
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {report ? `${report.label} (${formatDate(report.startDate)} – ${formatDate(report.endDate)})` : 'Memuat periode akuntansi...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Pengeluaran
          </button>
          <button
            type="button"
            onClick={onNavigateExpenses}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            Kelola Pengeluaran
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / PDF
          </button>
        </div>
      </div>

      {/* Scope & Export Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-center xl:justify-between no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                { key: 'monthly', label: 'Bulanan' },
                { key: 'yearly', label: 'Tahunan' },
                { key: 'range', label: 'Rentang Tanggal' },
                { key: 'all', label: 'Semua' },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setScope(s.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === s.key ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {scope === 'monthly' && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => onChangePeriod(shiftPeriod(period, -1))}
                className="p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[130px] px-2 text-center text-xs font-semibold text-slate-900">
                {formatPeriodLabel(period)}
              </span>
              <button
                type="button"
                onClick={() => onChangePeriod(shiftPeriod(period, 1))}
                className="p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {scope === 'yearly' && (
            <div className="w-36">
              <SearchableSelect
                value={year}
                onChange={setYear}
                options={yearOptions}
                placeholder="Pilih tahun"
                searchPlaceholder="Cari tahun..."
                buttonClassName="py-1.5 text-xs"
              />
            </div>
          )}

          {scope === 'range' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <span className="text-slate-400">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-slate-400">Export CSV:</span>
          <button
            type="button"
            onClick={() => handleExportCsv('pnl')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            Laba Rugi
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv('journal')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            Jurnal
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv('trial_balance')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            Neraca Saldo
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="overflow-x-auto border-b border-slate-200 no-print">
        <div className="flex min-w-max items-center gap-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      {loading && !report ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
          <span className="text-sm">Menghitung laporan akuntansi...</span>
        </div>
      ) : !report ? (
        <EmptyState
          title="Laporan tidak tersedia"
          description="Gagal memuat data akuntansi. Silakan coba muat ulang."
        />
      ) : (
        <div className="space-y-5">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Total Pendapatan Usaha</div>
                  <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-700 break-words">
                    {formatRupiah(report.kpis.totalRevenue)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                    <span>{report.kpis.paymentCount} transaksi bayar</span>
                    <span>ARPU {formatRupiah(report.kpis.avgRevenuePerCustomer)}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Total Pengeluaran (HPP + Beban + Pajak)</div>
                  <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-rose-700">
                    {formatRupiah(report.kpis.totalExpense)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                    <span>{report.kpis.expenseCount} voucher keluar</span>
                    <span>Rasio beban {report.kpis.expenseRatioPct.toFixed(1)}%</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Laba / Rugi Bersih</span>
                    {report.kpis.netProfit >= 0 ? (
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-rose-600" />
                    )}
                  </div>
                  <div
                    className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                      report.kpis.netProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                    }`}
                  >
                    {formatRupiah(report.kpis.netProfit)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                    <span>Margin bersih {report.kpis.netMarginPct.toFixed(1)}%</span>
                    <span>vs {report.prevLabel}: {formatDiffPct(report.incomeStatement.netProfit, report.incomeStatement.prevNetProfit)}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Laba Kotor (Gross Profit)</div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {formatRupiah(report.kpis.grossProfit)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Margin kotor {report.kpis.grossMarginPct.toFixed(1)}% · HPP {formatRupiah(report.kpis.totalCogs)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Rasio Kolektibilitas</div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {report.kpis.collectionRatePct.toFixed(1)}%
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{ width: `${Math.min(100, Math.max(0, report.kpis.collectionRatePct))}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Target bulanan {formatRupiah(report.kpis.expectedRevenue)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Total Piutang Usaha</div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-amber-700">
                    {formatRupiah(report.kpis.totalReceivables)}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Menunggak: {formatRupiah(report.kpis.overdueReceivables)}</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('receivables')}
                      className="font-medium text-emerald-700 hover:underline no-print"
                    >
                      Rincian →
                    </button>
                  </div>
                </div>
              </div>

              {/* 12-Month Trend Chart */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Grafik Pendapatan, Pengeluaran & Laba Bersih (12 Bulan)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Arahkan kursor pada batang grafik untuk melihat rincian nominal tiap bulan.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    {report.journalTotals.isBalanced ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Jurnal Seimbang</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-4 w-4 text-rose-600" />
                        <span className="text-rose-600">Periksa Selisih Jurnal</span>
                      </>
                    )}
                  </div>
                </div>
                <ProfitLossChart series={report.monthlyTrend} />
              </div>

              {/* Breakdown Tables */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Kinerja per Pengelola / Member
                    </h2>
                    <p className="text-xs text-slate-500">Realisasi pendapatan dibanding target tagihan.</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-2.5">Pengelola</th>
                          <th className="px-3 py-2.5 text-right">Plg</th>
                          <th className="px-3 py-2.5 text-right">Lunas</th>
                          <th className="px-4 py-2.5 text-right">Realisasi</th>
                          <th className="px-4 py-2.5 text-right">Target</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.memberBreakdown.map((m) => {
                          const pct = m.expectedRevenue > 0 ? Math.round((m.revenue / m.expectedRevenue) * 100) : 0;
                          return (
                            <tr key={m.memberId} className="hover:bg-slate-50/60">
                              <td className="px-4 py-2.5">
                                <div className="font-medium text-slate-900">{m.fullName}</div>
                                <div className="text-[11px] text-slate-500">
                                  @{m.username} · {pct}% terkumpul
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                {m.customerCount}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                                {m.paidCount}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                                {formatRupiah(m.revenue)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                                {formatRupiah(m.expectedRevenue)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Kinerja per Paket WiFi
                    </h2>
                    <p className="text-xs text-slate-500">Potensi bulanan dan realisasi pendapatan.</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-2.5">Paket</th>
                          <th className="px-3 py-2.5 text-right">Plg</th>
                          <th className="px-4 py-2.5 text-right">Potensi/Bln</th>
                          <th className="px-4 py-2.5 text-right">Realisasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.packageBreakdown.map((p) => (
                          <tr key={p.packageId} className="hover:bg-slate-50/60">
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {p.speedMbps} Mbps · {formatRupiah(p.price)}/bln
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                              {p.customerCount}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                              {formatRupiah(p.monthlyPotential)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-700">
                              {formatRupiah(p.realizedRevenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: LABA RUGI (INCOME STATEMENT) */}
          {activeTab === 'pnl' && (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Laporan Laba Rugi (Income Statement)</h2>
                  <p className="text-xs text-slate-500">
                    Perbandingan {report.label} terhadap {report.prevLabel}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportCsv('pnl')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 no-print"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Laba Rugi
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 w-24">Kode</th>
                      <th className="px-4 py-3">Pos Akun</th>
                      <th className="px-4 py-3 text-right">Periode Ini</th>
                      <th className="px-4 py-3 text-right">Sebelumnya</th>
                      <th className="px-4 py-3 text-right">Selisih (Rp)</th>
                      <th className="px-4 py-3 text-right">% Pend.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-slate-50/80">
                      <td colSpan={6} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                        I. Pendapatan Usaha
                      </td>
                    </tr>
                    {renderPnlRows(report.incomeStatement.revenueLines, 'Pendapatan')}
                    <tr className="bg-emerald-50/60 font-semibold text-emerald-900">
                      <td colSpan={2} className="px-4 py-2.5 text-xs">Total Pendapatan Usaha</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatRupiah(report.incomeStatement.totalRevenue)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-800/80">{formatRupiah(report.incomeStatement.prevTotalRevenue)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatDiffPct(report.incomeStatement.totalRevenue, report.incomeStatement.prevTotalRevenue)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">100.0%</td>
                    </tr>

                    <tr className="bg-slate-50/80">
                      <td colSpan={6} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                        II. Beban Pokok Pendapatan (HPP)
                      </td>
                    </tr>
                    {renderPnlRows(report.incomeStatement.cogsLines, 'HPP', true)}
                    <tr className="bg-slate-100/70 font-semibold text-slate-900">
                      <td colSpan={2} className="px-4 py-2.5 text-xs">Total HPP</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700">{formatRupiah(report.incomeStatement.totalCogs)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{formatRupiah(report.incomeStatement.prevTotalCogs)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatDiffPct(report.incomeStatement.totalCogs, report.incomeStatement.prevTotalCogs)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {report.incomeStatement.totalRevenue > 0 ? ((report.incomeStatement.totalCogs / report.incomeStatement.totalRevenue) * 100).toFixed(1) : '0.0'}%
                      </td>
                    </tr>

                    <tr className="border-y border-slate-200 bg-emerald-50/40 font-bold text-slate-900">
                      <td colSpan={2} className="px-4 py-3 text-xs uppercase tracking-wide">Laba Kotor (Gross Profit)</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800">{formatRupiah(report.incomeStatement.grossProfit)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">{formatRupiah(report.incomeStatement.prevGrossProfit)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {formatDiffPct(report.incomeStatement.grossProfit, report.incomeStatement.prevGrossProfit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800">
                        {report.incomeStatement.grossMarginPct.toFixed(1)}%
                      </td>
                    </tr>

                    <tr className="bg-slate-50/80">
                      <td colSpan={6} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                        III. Beban Operasional (OPEX)
                      </td>
                    </tr>
                    {renderPnlRows(report.incomeStatement.opexLines, 'Beban Operasional', true)}
                    <tr className="bg-slate-100/70 font-semibold text-slate-900">
                      <td colSpan={2} className="px-4 py-2.5 text-xs">Total Beban Operasional</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700">{formatRupiah(report.incomeStatement.totalOpex)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{formatRupiah(report.incomeStatement.prevTotalOpex)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatDiffPct(report.incomeStatement.totalOpex, report.incomeStatement.prevTotalOpex)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {report.incomeStatement.totalRevenue > 0 ? ((report.incomeStatement.totalOpex / report.incomeStatement.totalRevenue) * 100).toFixed(1) : '0.0'}%
                      </td>
                    </tr>

                    <tr className="border-y border-slate-200 bg-slate-50 font-semibold text-slate-900">
                      <td colSpan={2} className="px-4 py-2.5 text-xs">Laba Operasional (EBIT)</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatRupiah(report.incomeStatement.operatingProfit)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{formatRupiah(report.incomeStatement.prevOperatingProfit)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatDiffPct(report.incomeStatement.operatingProfit, report.incomeStatement.prevOperatingProfit)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {report.incomeStatement.totalRevenue > 0 ? ((report.incomeStatement.operatingProfit / report.incomeStatement.totalRevenue) * 100).toFixed(1) : '0.0'}%
                      </td>
                    </tr>

                    <tr className="bg-slate-50/80">
                      <td colSpan={6} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                        IV. Pajak & Perizinan
                      </td>
                    </tr>
                    {renderPnlRows(report.incomeStatement.taxLines, 'Pajak', true)}
                    <tr className="bg-slate-100/70 font-semibold text-slate-900">
                      <td colSpan={2} className="px-4 py-2.5 text-xs">Total Pajak & PPN</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700">{formatRupiah(report.incomeStatement.totalTax)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{formatRupiah(report.incomeStatement.prevTotalTax)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatDiffPct(report.incomeStatement.totalTax, report.incomeStatement.prevTotalTax)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {report.incomeStatement.totalRevenue > 0 ? ((report.incomeStatement.totalTax / report.incomeStatement.totalRevenue) * 100).toFixed(1) : '0.0'}%
                      </td>
                    </tr>

                    <tr className={`${report.incomeStatement.netProfit >= 0 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'} font-bold`}>
                      <td colSpan={2} className="px-4 py-3.5 text-sm uppercase tracking-wide">
                        Laba / Rugi Bersih (Net Profit)
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums">
                        {formatRupiah(report.incomeStatement.netProfit)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums opacity-90">
                        {formatRupiah(report.incomeStatement.prevNetProfit)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums opacity-90">
                        {formatDiffPct(report.incomeStatement.netProfit, report.incomeStatement.prevNetProfit)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums">
                        {report.incomeStatement.netMarginPct.toFixed(1)}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: ARUS KAS (CASH FLOW) */}
          {activeTab === 'cashflow' && (
            <div className="space-y-5">
              <div className="nk-kpi-stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Total Kas Masuk</div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-emerald-700">
                    {formatRupiah(report.cashFlow.totalInflow)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Transfer {formatRupiah(report.cashFlow.inflowTransfer)} · Tunai {formatRupiah(report.cashFlow.inflowTunai)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Total Kas Keluar</div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-rose-700">
                    {formatRupiah(report.cashFlow.totalOutflow)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Transfer {formatRupiah(report.cashFlow.outflowTransfer)} · Tunai {formatRupiah(report.cashFlow.outflowTunai)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Arus Kas Bersih Periode</div>
                  <div className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${report.cashFlow.netCashFlow >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>
                    {formatRupiah(report.cashFlow.netCashFlow)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Transfer {formatRupiah(report.cashFlow.netCashTransfer)} · Tunai {formatRupiah(report.cashFlow.netCashTunai)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <div className="text-xs font-medium text-emerald-800">Saldo Kas Kumulatif</div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-emerald-900">
                    {formatRupiah(report.cashFlow.cumulativeCashTotal)}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-800/80">
                    Bank {formatRupiah(report.cashFlow.cumulativeCashTransfer)} · Tunai {formatRupiah(report.cashFlow.cumulativeCashTunai)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-slate-900">Rincian Posisi Kas (Bank vs Tunai)</h2>
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2.5 text-left">Komponen</th>
                        <th className="px-4 py-2.5 text-right">Bank / Transfer</th>
                        <th className="px-4 py-2.5 text-right">Kas Tunai</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-800">Arus Kas Masuk (Pembayaran)</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">{formatRupiah(report.cashFlow.inflowTransfer)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">{formatRupiah(report.cashFlow.inflowTunai)}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700">{formatRupiah(report.cashFlow.totalInflow)}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-800">Arus Kas Keluar (Pengeluaran)</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-700">-{formatRupiah(report.cashFlow.outflowTransfer)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-700">-{formatRupiah(report.cashFlow.outflowTunai)}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-rose-700">-{formatRupiah(report.cashFlow.totalOutflow)}</td>
                      </tr>
                      <tr className="bg-slate-50 font-semibold">
                        <td className="px-4 py-3 text-slate-900">Perubahan Kas Bersih</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.cashFlow.netCashTransfer)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.cashFlow.netCashTunai)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.cashFlow.netCashFlow)}</td>
                      </tr>
                      <tr className="bg-emerald-50/60 font-bold text-emerald-900">
                        <td className="px-4 py-3">Saldo Kas Kumulatif (s/d akhir periode)</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.cashFlow.cumulativeCashTransfer)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.cashFlow.cumulativeCashTunai)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.cashFlow.cumulativeCashTotal)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-semibold text-slate-900">Distribusi Kas Keluar per Akun</h2>
                  <p className="mb-4 text-xs text-slate-500">Proporsi pengeluaran pada {report.label}.</p>
                  {report.cashFlow.outflowByAccount.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Belum ada arus kas keluar pada periode ini.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {report.cashFlow.outflowByAccount.map((item) => {
                        const pct = report.cashFlow.totalOutflow > 0 ? (item.amount / report.cashFlow.totalOutflow) * 100 : 0;
                        return (
                          <div key={item.accountCode}>
                            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-medium text-slate-800">
                                <span className="font-mono text-slate-500">{item.accountCode}</span> · {item.accountName}{' '}
                                <span className="text-slate-400">({item.count}×)</span>
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                                {formatRupiah(item.amount)} ({pct.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-rose-500"
                                style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: JURNAL UMUM */}
          {activeTab === 'journal' && (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Jurnal Umum (Double-Entry)</h2>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                      <span>{filteredJournal.length} entri jurnal</span>
                      <span>·</span>
                      {report.journalTotals.isBalanced ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <Scale className="h-3 w-3" /> Seimbang (Balance)
                        </span>
                      ) : (
                        <span className="font-semibold text-rose-600">Tidak Seimbang</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    {(
                      [
                        { key: 'all', label: 'Semua' },
                        { key: 'pembayaran', label: 'Pembayaran' },
                        { key: 'pengeluaran', label: 'Pengeluaran' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setJournalSource(s.key)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          journalSource === s.key ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-56">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={journalSearch}
                      onChange={(e) => setJournalSearch(e.target.value)}
                      placeholder="Cari no. bukti, akun..."
                      className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {filteredJournal.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title="Belum ada entri jurnal"
                  description="Setiap pembayaran pelanggan dan catatan pengeluaran otomatis menghasilkan jurnal Debit & Kredit."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-3 w-28">Tanggal</th>
                        <th className="px-4 py-3 w-36">No. Bukti</th>
                        <th className="px-4 py-3">Kode & Nama Akun</th>
                        <th className="px-4 py-3">Keterangan</th>
                        <th className="px-4 py-3 w-20">Metode</th>
                        <th className="px-4 py-3 text-right w-32">Debit (Rp)</th>
                        <th className="px-4 py-3 text-right w-32">Kredit (Rp)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredJournal.map((group) => (
                        <React.Fragment key={group.entryNumber}>
                          {group.lines.map((line, lineIdx) => (
                            <tr
                              key={line.id}
                              className={`${
                                lineIdx === 0 ? 'border-t border-slate-200' : 'border-t border-slate-100'
                              } hover:bg-slate-50/60`}
                            >
                              <td className="px-4 py-2 align-top text-slate-600 whitespace-nowrap">
                                {lineIdx === 0 ? formatDate(group.date) : ''}
                              </td>
                              <td className="px-4 py-2 align-top font-mono text-[11px] font-semibold text-slate-900 whitespace-nowrap">
                                {lineIdx === 0 ? group.entryNumber : ''}
                              </td>
                              <td className={`px-4 py-2 align-top ${line.kredit > 0 ? 'pl-10 text-slate-600' : 'font-medium text-slate-900'}`}>
                                <span className="font-mono text-emerald-700">{line.accountCode}</span> · {line.accountName}
                              </td>
                              <td className="px-4 py-2 align-top text-slate-600">
                                {lineIdx === 0 ? (
                                  <>
                                    <div>{group.description}</div>
                                    {group.counterparty && (
                                      <div className="text-[11px] text-slate-400">{group.counterparty}</div>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    {line.sourceType === 'pembayaran' ? 'Pembayaran pelanggan' : 'Voucher pengeluaran'}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2 align-top text-slate-600 whitespace-nowrap">
                                {lineIdx === 0 ? (group.method === 'transfer' ? 'Transfer' : 'Tunai') : ''}
                              </td>
                              <td className="px-4 py-2 text-right align-top font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                {line.debit > 0 ? formatRupiah(line.debit) : '-'}
                              </td>
                              <td className="px-4 py-2 text-right align-top font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                {line.kredit > 0 ? formatRupiah(line.kredit) : '-'}
                              </td>
                            </tr>
                          ))}
                        </React.Fragment>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <td colSpan={5} className="px-4 py-3 text-right uppercase tracking-wide text-xs">
                          Total Jurnal (Seluruh Periode Terpilih)
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                          {formatRupiah(report.journalTotals.totalDebit)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                          {formatRupiah(report.journalTotals.totalKredit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: BUKU BESAR & NERACA SALDO */}
          {activeTab === 'ledger' && (
            <div className="space-y-5">
              {/* Buku Besar */}
              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Buku Besar (General Ledger)</h2>
                    <p className="text-xs text-slate-500">Mutasi debit, kredit, dan saldo berjalan per akun.</p>
                  </div>
                  <div className="w-full sm:w-80 no-print">
                    <SearchableSelect
                      value={selectedLedgerAccount}
                      onChange={setSelectedLedgerAccount}
                      options={ledgerOptions}
                      placeholder="Pilih akun buku besar..."
                      searchPlaceholder="Cari kode atau nama akun..."
                    />
                  </div>
                </div>

                {activeLedgerGroup ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
                      <div>
                        <span className="font-mono font-bold text-emerald-700">{activeLedgerGroup.accountCode}</span>{' '}
                        <span className="font-semibold text-slate-900">{activeLedgerGroup.accountName}</span>{' '}
                        <span className="text-slate-500">
                          · Saldo Normal: <strong className="uppercase">{activeLedgerGroup.normalBalance}</strong>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-slate-600">
                          Mutasi Debit:{' '}
                          <strong className="font-mono tabular-nums text-slate-900">
                            {formatRupiah(activeLedgerGroup.totalDebit)}
                          </strong>
                        </span>
                        <span className="text-slate-600">
                          Mutasi Kredit:{' '}
                          <strong className="font-mono tabular-nums text-slate-900">
                            {formatRupiah(activeLedgerGroup.totalKredit)}
                          </strong>
                        </span>
                        <span className="text-emerald-800">
                          Saldo Akhir:{' '}
                          <strong className="font-mono tabular-nums">
                            {formatRupiah(activeLedgerGroup.endingBalance)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {activeLedgerGroup.transactions.length === 0 ? (
                      <div className="px-5 py-10 text-center text-xs text-slate-400">
                        Belum ada mutasi pada akun ini untuk periode {report.label}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              <th className="px-4 py-2.5">Tanggal</th>
                              <th className="px-4 py-2.5">No. Bukti</th>
                              <th className="px-4 py-2.5">Keterangan</th>
                              <th className="px-4 py-2.5 text-right">Debit</th>
                              <th className="px-4 py-2.5 text-right">Kredit</th>
                              <th className="px-4 py-2.5 text-right">Saldo Berjalan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeLedgerGroup.transactions.map((tx) => (
                              <tr key={tx.id} className="hover:bg-slate-50/60">
                                <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{formatDate(tx.entryDate)}</td>
                                <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-slate-900 whitespace-nowrap">{tx.entryNumber}</td>
                                <td className="px-4 py-2.5 text-slate-700">
                                  <div>{tx.description}</div>
                                  {tx.counterparty && <div className="text-[11px] text-slate-400">{tx.counterparty}</div>}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                  {tx.debit > 0 ? formatRupiah(tx.debit) : '-'}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                  {tx.kredit > 0 ? formatRupiah(tx.kredit) : '-'}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-800 whitespace-nowrap">
                                  {formatRupiah(tx.runningBalance)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                ) : null}
              </div>

              {/* Neraca Saldo */}
              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Neraca Saldo (Trial Balance)</h2>
                    <p className="text-xs text-slate-500">
                      Ringkasan mutasi dan saldo akhir seluruh akun ·{' '}
                      <strong className={report.trialBalanceTotals.isBalanced ? 'text-emerald-700' : 'text-rose-600'}>
                        {report.trialBalanceTotals.isBalanced ? 'Seimbang (Balance)' : 'Tidak Seimbang'}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExportCsv('trial_balance')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 no-print"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Neraca Saldo
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-3">Kode</th>
                        <th className="px-4 py-3">Nama Akun</th>
                        <th className="px-4 py-3">Tipe</th>
                        <th className="px-4 py-3 text-right">Mutasi Debit</th>
                        <th className="px-4 py-3 text-right">Mutasi Kredit</th>
                        <th className="px-4 py-3 text-right">Saldo Debit</th>
                        <th className="px-4 py-3 text-right">Saldo Kredit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.trialBalance.map((row) => (
                        <tr
                          key={row.accountCode}
                          onClick={() => setSelectedLedgerAccount(row.accountCode)}
                          className="cursor-pointer hover:bg-emerald-50/40"
                        >
                          <td className="px-4 py-2.5 font-mono font-semibold text-emerald-700">{row.accountCode}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{row.accountName}</td>
                          <td className="px-4 py-2.5 uppercase text-[11px] text-slate-500">{row.accountType}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{row.periodDebit > 0 ? formatRupiah(row.periodDebit) : '-'}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{row.periodKredit > 0 ? formatRupiah(row.periodKredit) : '-'}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">{row.endingDebit > 0 ? formatRupiah(row.endingDebit) : '-'}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">{row.endingKredit > 0 ? formatRupiah(row.endingKredit) : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <td colSpan={3} className="px-4 py-3 text-right uppercase tracking-wide">Total Neraca Saldo</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.trialBalanceTotals.periodDebit)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(report.trialBalanceTotals.periodKredit)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800">{formatRupiah(report.trialBalanceTotals.endingDebit)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-800">{formatRupiah(report.trialBalanceTotals.endingKredit)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: PIUTANG USAHA (AR AGING) */}
          {activeTab === 'receivables' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                {report.receivableBuckets.map((b) => {
                  const selected = receivableBucketFilter === b.key;
                  const isLate = b.key === 'd1_14' || b.key === 'd15_30' || b.key === 'd30_plus';
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setReceivableBucketFilter(selected ? 'all' : b.key)}
                      className={`rounded-xl border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-slate-600">{b.label}</div>
                      <div className={`mt-1 font-mono text-base font-bold tabular-nums ${isLate && b.amount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                        {formatRupiah(b.amount)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{b.count} pelanggan</div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Umur Piutang Pelanggan (Aging Schedule · {formatPeriodLabel(report.billingPeriod)})
                    </h2>
                    <p className="text-xs text-slate-500">
                      {filteredReceivables.length} tagihan belum lunas · Total{' '}
                      <strong className="font-mono tabular-nums text-slate-900">
                        {formatRupiah(filteredReceivables.reduce((s, r) => s + r.amount, 0))}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    {receivableBucketFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setReceivableBucketFilter('all')}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Reset filter
                      </button>
                    )}
                    <div className="relative w-56">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={receivableSearch}
                        onChange={(e) => setReceivableSearch(e.target.value)}
                        placeholder="Cari pelanggan / pengelola..."
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {filteredReceivables.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 className="h-5 w-5" />}
                    title="Tidak ada piutang pada filter ini"
                    description="Semua tagihan pelanggan sesuai filter sudah terbayar lunas."
                    actionLabel="Buka Data Pelanggan"
                    onAction={() => onNavigateCustomers('all')}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-3">Pelanggan</th>
                          <th className="px-4 py-3">Pengelola</th>
                          <th className="px-4 py-3">Paket</th>
                          <th className="px-4 py-3">Jatuh Tempo</th>
                          <th className="px-4 py-3">Umur / Status</th>
                          <th className="px-4 py-3 text-right">Nominal</th>
                          <th className="px-4 py-3 text-right no-print">Ingatkan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredReceivables.map((item) => {
                          const waUrl = buildWhatsAppUrl(
                            item.phone,
                            `Halo ${item.customerName},\nPengingat tagihan WiFi ${company?.name || 'NetKelola WiFi'} periode ${formatPeriodLabel(report.billingPeriod)} sebesar ${formatRupiah(item.amount)} (jatuh tempo ${formatDate(item.dueDate)}). Terima kasih.`
                          );
                          return (
                            <tr key={item.customerId} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="font-medium text-slate-900">{item.customerName}</div>
                                <div className="font-mono text-[11px] text-slate-500">{item.customerCode}</div>
                              </td>
                              <td className="px-4 py-3 text-slate-700">{item.memberName}</td>
                              <td className="px-4 py-3 text-slate-700">{item.packageName}</td>
                              <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{formatDate(item.dueDate)}</td>
                              <td className="px-4 py-3 whitespace-nowrap">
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
                                    ? 'Mendekati jatuh tempo'
                                    : 'Belum jatuh tempo'}
                                </span>
                                {item.networkStatus === 'diputus' && (
                                  <span className="ml-1.5 text-[11px] text-rose-600">(Diputus)</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                                {formatRupiah(item.amount)}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                                {waUrl ? (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                                  >
                                    WhatsApp
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Print-only executive signature footer */}
      <div className="hidden print-only">
        <ExecutiveSignatureBlock
          companyName={company?.name || 'NetKelola WiFi'}
          rightTitle={`Mengetahui & Menyetujui,`}
          rightName={currentUser.fullName}
          rightSubtitle={`Super User / Pemilik · ${company?.name || 'NetKelola WiFi'}`}
          printedAtText={formatDateTime(new Date().toISOString())}
          singleColumn
        />
      </div>

      {/* Quick Add Expense Modal */}
      {showExpenseModal && report && (
        <ExpenseFormModal
          accounts={report.accounts}
          defaultDate={scope === 'monthly' ? `${period}-01` : new Date().toISOString().slice(0, 10)}
          onClose={() => setShowExpenseModal(false)}
          onSaved={() => {
            setShowExpenseModal(false);
            loadReport();
            onDataChanged();
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
