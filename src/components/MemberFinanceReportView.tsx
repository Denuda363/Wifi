import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Loader2, Printer, Send } from 'lucide-react';
import { apiRequest, downloadProtectedCsv } from '../lib/api';
import { formatDate, formatDateTime, formatRupiah, getCurrentPeriod } from '../lib/format';
import type {
  CompanyProfile,
  MemberReportSummary,
  ReportPeriodType,
  UserPublic,
} from '../types';
import {
  EmptyState,
  ExecutiveReportHeader,
  ExecutiveSignatureBlock,
  Modal,
  SearchableSelect,
} from './CommonUI';
import { MemberReportDetailPanel } from './MemberReportDetailPanel';

interface MemberFinanceReportViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  period: string;
  onChangePeriod: (next: string) => void;
  onNavigateSubmitReport: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function MemberFinanceReportView({
  currentUser,
  company,
  period,
  onChangePeriod,
  onNavigateSubmitReport,
  onNotify,
}: MemberFinanceReportViewProps) {
  const currentYear = String(new Date().getFullYear());
  const [periodType, setPeriodType] = useState<ReportPeriodType>('bulanan');
  const [dateValue, setDateValue] = useState(new Date().toISOString().slice(0, 10));
  const [yearValue, setYearValue] = useState(period.slice(0, 4) || currentYear);
  const [summary, setSummary] = useState<MemberReportSummary | null>(null);
  const [resolvedKey, setResolvedKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const activeKey =
    periodType === 'harian' || periodType === 'mingguan'
      ? dateValue
      : periodType === 'tahunan'
      ? yearValue
      : period || getCurrentPeriod();

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ key: string; summary: MemberReportSummary }>(
        `/api/member-reports/preview?type=${periodType}&key=${encodeURIComponent(activeKey)}`
      );
      setResolvedKey(res.key);
      setSummary(res.summary);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat laporan keuangan.');
    } finally {
      setLoading(false);
    }
  }, [periodType, activeKey, onNotify]);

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

  async function handleExportCsv() {
    try {
      const key = resolvedKey || activeKey;
      await downloadProtectedCsv(
        `/api/member-reports/export?type=${periodType}&key=${encodeURIComponent(key)}`,
        `laporan-keuangan-${currentUser.username}-${key}.csv`
      );
      onNotify('success', 'Laporan keuangan CSV berhasil diunduh.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor CSV.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Laporan Keuangan Member
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {summary
              ? `${summary.label} (${formatDate(summary.startDate)} – ${formatDate(summary.endDate)})`
              : 'Memuat data keuangan akun Anda...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            disabled={!summary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / PDF
          </button>
          <button
            type="button"
            onClick={onNavigateSubmitReport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Kirim ke Super User
          </button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {(['harian', 'mingguan', 'bulanan', 'tahunan'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setPeriodType(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                periodType === t ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {(periodType === 'harian' || periodType === 'mingguan') && (
          <input
            type="date"
            value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs tabular-nums focus:border-emerald-600 focus:outline-none"
          />
        )}
        {periodType === 'bulanan' && (
          <input
            type="month"
            value={period}
            onChange={(e) => onChangePeriod(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs tabular-nums focus:border-emerald-600 focus:outline-none"
          />
        )}
        {periodType === 'tahunan' && (
          <div className="w-36">
            <SearchableSelect
              value={yearValue}
              onChange={setYearValue}
              options={yearOptions}
              placeholder="Pilih tahun"
              searchPlaceholder="Cari tahun..."
              buttonClassName="py-1.5 text-xs"
            />
          </div>
        )}

        {summary && (
          <div className="ml-auto hidden sm:flex items-center gap-3 text-xs text-slate-500">
            <span>
              Setoran Tunai:{' '}
              <strong className="font-mono tabular-nums text-amber-800">
                {formatRupiah(summary.tunaiAmount)}
              </strong>
            </span>
            <span>·</span>
            <span>
              Piutang:{' '}
              <strong className="font-mono tabular-nums text-rose-700">
                {formatRupiah(summary.totalReceivables ?? 0)}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Detailed Panel */}
      {loading && !summary ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
          <span className="text-sm">Menghitung laporan keuangan...</span>
        </div>
      ) : !summary ? (
        <EmptyState
          title="Laporan tidak tersedia"
          description="Gagal memuat laporan keuangan akun Anda. Silakan coba muat ulang."
        />
      ) : (
        <MemberReportDetailPanel summary={summary} company={company} />
      )}

      {/* Printable PDF Modal */}
      {showPrintModal && summary && (
        <Modal
          title="Pratinjau Laporan Keuangan Profesional (PDF)"
          subtitle={summary.label}
          onClose={() => setShowPrintModal(false)}
          maxWidthClass="max-w-4xl"
          headerRight={
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak / Simpan PDF
            </button>
          }
        >
          <div className="print-scroll-visible space-y-5 rounded-lg border border-slate-200 bg-white p-6 sm:p-8 print:border-0 print:p-0">
            <ExecutiveReportHeader
              company={company}
              documentTitle="Laporan Keuangan & Operasional Member"
              documentType="LAPORAN RESMI MEMBER"
              documentNumber={`FIN-${currentUser.username.toUpperCase()}-${(resolvedKey || activeKey).replace(/-/g, '')}`}
              periodLabel={summary.label}
              dateRangeText={`${formatDate(summary.startDate)} s/d ${formatDate(summary.endDate)}`}
              preparedBy={`${currentUser.fullName} (@${currentUser.username})`}
              printedAtText={formatDateTime(new Date().toISOString())}
            />

            <MemberReportDetailPanel summary={summary} company={company} printMode />

            <ExecutiveSignatureBlock
              companyName={company?.name || 'NetKelola WiFi'}
              leftTitle="Disusun & Dilaporkan oleh (Member),"
              leftName={currentUser.fullName}
              leftSubtitle={`@${currentUser.username}`}
              rightTitle="Diperiksa & Disetujui oleh (Super User),"
              rightName={company?.name || 'Pemilik Usaha'}
              rightSubtitle="Manajemen / Super User"
              printedAtText={formatDateTime(new Date().toISOString())}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
