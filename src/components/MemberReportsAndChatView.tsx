import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  MessageCircle,
  MessageSquare,
  Printer,
  Send,
  Wifi,
} from 'lucide-react';
import { apiRequest, downloadProtectedCsv } from '../lib/api';
import {
  buildWhatsAppUrl,
  formatDate,
  formatDateTime,
  formatRupiah,
  getCurrentPeriod,
} from '../lib/format';
import type {
  ChatThreadSummary,
  CompanyProfile,
  DirectMessageItem,
  MemberReportSummary,
  MemberReportView,
  ReportPeriodType,
  UserPublic,
} from '../types';
import {
  EmptyState,
  ExecutiveReportHeader,
  ExecutiveSignatureBlock,
  Modal,
  SearchableSelect,
  TableSkeleton,
} from './CommonUI';
import { MemberReportDetailPanel } from './MemberReportDetailPanel';

interface MemberReportsAndChatViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  members: UserPublic[];
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function MemberReportsAndChatView({
  currentUser,
  company,
  members,
  onDataChanged,
  onNotify,
}: MemberReportsAndChatViewProps) {
  const isSuper = currentUser.role === 'super_user';
  const [subTab, setSubTab] = useState<'reports' | 'chat'>('reports');

  // Preview / generate state (for Member)
  const [periodType, setPeriodType] = useState<ReportPeriodType>('bulanan');
  const [dateValue, setDateValue] = useState(new Date().toISOString().slice(0, 10));
  const [monthValue, setMonthValue] = useState(getCurrentPeriod());
  const [yearValue, setYearValue] = useState(String(new Date().getFullYear()));
  const [previewSummary, setPreviewSummary] = useState<MemberReportSummary | null>(null);
  const [previewKey, setPreviewKey] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [reportNote, setReportNote] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Saved reports list
  const [reports, setReports] = useState<MemberReportView[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [filterMemberId, setFilterMemberId] = useState('all');
  const [filterType, setFilterType] = useState('all');

  // Interactive detail modal
  const [detailTarget, setDetailTarget] = useState<MemberReportView | null>(null);

  // PDF print preview modal
  const [printData, setPrintData] = useState<{
    title: string;
    reportNumber?: string;
    memberName: string;
    note?: string;
    reply?: string;
    summary: MemberReportSummary;
  } | null>(null);

  // Super User ack modal
  const [ackTarget, setAckTarget] = useState<MemberReportView | null>(null);
  const [ackReply, setAckReply] = useState('');
  const [ackBusy, setAckBusy] = useState(false);

  // Direct chat state
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string>(isSuper ? '' : currentUser.id);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeKey =
    periodType === 'harian' || periodType === 'mingguan'
      ? dateValue
      : periodType === 'tahunan'
      ? yearValue
      : monthValue;

  const loadPreview = useCallback(async () => {
    if (isSuper) return;
    setPreviewLoading(true);
    try {
      const res = await apiRequest<{ key: string; summary: MemberReportSummary }>(
        `/api/member-reports/preview?type=${periodType}&key=${encodeURIComponent(activeKey)}`
      );
      setPreviewKey(res.key);
      setPreviewSummary(res.summary);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat rekap laporan.');
    } finally {
      setPreviewLoading(false);
    }
  }, [isSuper, periodType, activeKey, onNotify]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (isSuper && filterMemberId !== 'all') qs.set('memberId', filterMemberId);
      if (filterType !== 'all') qs.set('type', filterType);
      const list = await apiRequest<MemberReportView[]>(`/api/member-reports?${qs.toString()}`);
      setReports(list);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat daftar laporan.');
    } finally {
      setReportsLoading(false);
    }
  }, [isSuper, filterMemberId, filterType, onNotify]);

  const loadThreads = useCallback(async () => {
    try {
      const list = await apiRequest<ChatThreadSummary[]>('/api/messages/threads');
      setThreads(list);
      if (isSuper && !selectedThreadId && list.length > 0) {
        setSelectedThreadId(list[0].memberId);
      }
    } catch {
      // silent
    }
  }, [isSuper, selectedThreadId]);

  const loadMessages = useCallback(async () => {
    const targetId = isSuper ? selectedThreadId : currentUser.id;
    if (!targetId) {
      setMessages([]);
      return;
    }
    try {
      const list = await apiRequest<DirectMessageItem[]>(
        `/api/messages?memberId=${encodeURIComponent(targetId)}`
      );
      setMessages(list);
      await apiRequest('/api/messages/read', {
        method: 'POST',
        body: JSON.stringify({ memberId: targetId }),
      }).catch(() => null);
    } catch {
      // silent
    }
  }, [isSuper, selectedThreadId, currentUser.id]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (subTab === 'chat') {
      loadMessages();
    }
  }, [subTab, loadMessages]);

  useEffect(() => {
    if (subTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, subTab]);

  async function handleSubmitReport() {
    if (!previewSummary) return;
    setSubmittingReport(true);
    try {
      const created = await apiRequest<MemberReportView>('/api/member-reports', {
        method: 'POST',
        body: JSON.stringify({
          type: periodType,
          key: previewKey || activeKey,
          note: reportNote.trim(),
        }),
      });
      setReportNote('');
      onNotify('success', `Laporan ${created.reportNumber} berhasil dikirim ke Super User.`);
      loadReports();
      loadThreads();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setSubmittingReport(false);
    }
  }

  async function handleAckReport(e: React.FormEvent) {
    e.preventDefault();
    if (!ackTarget) return;
    setAckBusy(true);
    try {
      await apiRequest(`/api/member-reports/${ackTarget.id}/ack`, {
        method: 'POST',
        body: JSON.stringify({ reply: ackReply.trim() }),
      });
      onNotify('success', `Laporan ${ackTarget.reportNumber} telah dikonfirmasi.`);
      setAckTarget(null);
      setAckReply('');
      loadReports();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengonfirmasi laporan.');
    } finally {
      setAckBusy(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!msgBody.trim()) return;
    const targetId = isSuper ? selectedThreadId : currentUser.id;
    if (!targetId) return;
    setSendingMsg(true);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          memberId: targetId,
          body: msgBody.trim(),
        }),
      });
      setMsgBody('');
      await loadMessages();
      loadThreads();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleExportPreviewCsv(target?: { type: ReportPeriodType; key: string; memberId?: string; slug?: string }) {
    try {
      const t = target?.type || periodType;
      const k = target?.key || previewKey || activeKey;
      const qs = new URLSearchParams({ type: t, key: k });
      if (isSuper && target?.memberId) qs.set('memberId', target.memberId);
      const slug = target?.slug || currentUser.username;
      await downloadProtectedCsv(
        `/api/member-reports/export?${qs.toString()}`,
        `laporan-member-${slug}-${k}.csv`
      );
      onNotify('success', 'Laporan detail CSV berhasil diunduh.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor CSV.');
    }
  }

  const totalUnreadChat = threads.reduce((sum, t) => sum + t.unreadCount, 0);
  const superWaUrl =
    !isSuper && company && (company.whatsapp || company.phone) && previewSummary
      ? buildWhatsAppUrl(
          company.whatsapp || company.phone,
          `Halo Super User ${company.name},\n\n` +
            `Saya ${currentUser.fullName} (@${currentUser.username}) mengirimkan rekap laporan *${previewSummary.label}*:\n` +
            `- Total Pemasukan: *${formatRupiah(previewSummary.totalRevenue)}* (${previewSummary.paidCount} trx)\n` +
            `- Transfer (Bank): ${formatRupiah(previewSummary.transferAmount)} (${previewSummary.transferCount ?? 0} trx)\n` +
            `- Tunai (Wajib Setor): ${formatRupiah(previewSummary.tunaiAmount)} (${previewSummary.tunaiCount ?? 0} trx)\n` +
            `- Target Tagihan: ${formatRupiah(previewSummary.expectedRevenue ?? 0)} (Kolektibilitas ${previewSummary.collectionRatePct ?? 0}%)\n` +
            `- Total Piutang Belum Lunas: ${formatRupiah(previewSummary.totalReceivables ?? 0)}\n` +
            `- Menunggak: ${previewSummary.overdueCount} plg (${formatRupiah(previewSummary.overdueReceivables ?? 0)})\n` +
            `- Total Pelanggan: ${previewSummary.totalCustomers} (Aktif: ${previewSummary.activeCustomers}, Diputus: ${previewSummary.disconnectedCustomers}, Baru: ${previewSummary.newCustomersCount})` +
            (reportNote.trim() ? `\n\nCatatan: ${reportNote.trim()}` : '')
        )
      : '';

  return (
    <div className="space-y-5">
      {/* Sub tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            {isSuper ? 'Laporan Masuk dari Member' : 'Rekap & Kirim Laporan'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'chat' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {isSuper ? 'Chat dengan Member' : 'Chat Langsung Super User'}
            {totalUnreadChat > 0 && (
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                {totalUnreadChat}
              </span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'reports' ? (
        <div className="space-y-5">
          {/* Member report generator */}
          {!isSuper && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Buat Rekap Laporan</h3>
                  <p className="text-xs text-slate-500">
                    Pilih periode harian, mingguan, bulanan, atau tahunan lalu export PDF atau kirim langsung ke Super User.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    {(['harian', 'mingguan', 'bulanan', 'tahunan'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPeriodType(t)}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                          periodType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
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
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs tabular-nums focus:border-emerald-600 focus:outline-none"
                    />
                  )}
                  {periodType === 'bulanan' && (
                    <input
                      type="month"
                      value={monthValue}
                      onChange={(e) => setMonthValue(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs tabular-nums focus:border-emerald-600 focus:outline-none"
                    />
                  )}
                  {periodType === 'tahunan' && (
                    <input
                      type="number"
                      min={2020}
                      max={2100}
                      value={yearValue}
                      onChange={(e) => setYearValue(e.target.value)}
                      className="w-24 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs tabular-nums focus:border-emerald-600 focus:outline-none"
                    />
                  )}
                </div>
              </div>

              {previewLoading || !previewSummary ? (
                <div className="flex h-32 items-center justify-center text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
                  Menghitung rekap laporan...
                </div>
              ) : (
                <>
                  <MemberReportDetailPanel summary={previewSummary} company={company} />

                  <div className="border-t border-slate-100 pt-4">
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Catatan / Pesan Tambahan untuk Super User (opsional)
                    </label>
                    <input
                      type="text"
                      value={reportNote}
                      onChange={(e) => setReportNote(e.target.value)}
                      placeholder="Contoh: Setoran tunai akan diserahkan sore ini."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportPreviewCsv()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setPrintData({
                          title: previewSummary.label,
                          memberName: `${currentUser.fullName} (@${currentUser.username})`,
                          note: reportNote.trim(),
                          summary: previewSummary,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Export / Cetak PDF
                    </button>

                    {superWaUrl && (
                      <a
                        href={superWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Kirim via WhatsApp
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleSubmitReport}
                      disabled={submittingReport}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                    >
                      {submittingReport ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Kirim Laporan ke Super User
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Submitted reports table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isSuper ? 'Daftar Laporan Masuk dari Member' : 'Riwayat Laporan Terkirim'}
                </h3>
                <p className="text-xs text-slate-500">
                  {reports.length} laporan tersimpan
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {isSuper && (
                  <SearchableSelect
                    value={filterMemberId}
                    onChange={setFilterMemberId}
                    ariaLabel="Filter laporan berdasarkan Member"
                    searchPlaceholder="Cari member..."
                    className="w-full sm:w-auto sm:min-w-[180px]"
                    buttonClassName="py-1.5 text-xs"
                    options={[
                      { value: 'all', label: 'Semua Member' },
                      ...members.map((m) => ({
                        value: m.id,
                        label: m.fullName,
                        sublabel: `@${m.username}`,
                        keywords: `${m.fullName} ${m.username}`,
                      })),
                    ]}
                  />
                )}
                <SearchableSelect
                  value={filterType}
                  onChange={setFilterType}
                  ariaLabel="Filter jenis periode laporan"
                  searchPlaceholder="Cari periode..."
                  className="w-full sm:w-auto sm:min-w-[150px]"
                  buttonClassName="py-1.5 text-xs"
                  options={[
                    { value: 'all', label: 'Semua Periode' },
                    { value: 'harian', label: 'Harian' },
                    { value: 'mingguan', label: 'Mingguan' },
                    { value: 'bulanan', label: 'Bulanan' },
                    { value: 'tahunan', label: 'Tahunan' },
                  ]}
                />
              </div>
            </div>

            {reportsLoading ? (
              <TableSkeleton rows={4} cols={5} />
            ) : reports.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="Belum ada laporan terkirim"
                description={
                  isSuper
                    ? 'Laporan harian, mingguan, bulanan, atau tahunan yang dikirimkan oleh akun Member akan muncul di sini.'
                    : 'Pilih periode di atas dan klik Kirim Laporan ke Super User untuk mulai melapor.'
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-4 py-3">Nomor & Tanggal</th>
                      <th className="px-4 py-3">Member & Periode</th>
                      <th className="px-4 py-3 text-right">Pemasukan & Setoran</th>
                      <th className="px-4 py-3 text-right">Kolektibilitas & Piutang</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reports.map((rep) => (
                      <tr key={rep.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {rep.reportNumber}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {formatDateTime(rep.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="font-medium text-slate-900">{rep.label}</div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {rep.memberName} · {rep.summary.paidCount} trx · {rep.summary.newCustomersCount} baru
                          </div>
                          {rep.note && (
                            <div className="mt-0.5 text-xs text-slate-500">Catatan: {rep.note}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                          <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatRupiah(rep.summary.totalRevenue)}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                            Tf {formatRupiah(rep.summary.transferAmount)}
                          </div>
                          <div className="font-mono text-[11px] text-amber-800 tabular-nums">
                            Tunai {formatRupiah(rep.summary.tunaiAmount)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                          {rep.summary.collectionRatePct !== undefined ? (
                            <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                              {rep.summary.collectionRatePct.toFixed(1)}%
                            </div>
                          ) : (
                            <div className="text-xs text-slate-400">-</div>
                          )}
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                            Piutang {formatRupiah(rep.summary.totalReceivables ?? 0)}
                          </div>
                          <div className="text-[11px] text-rose-700 tabular-nums">
                            {rep.summary.overdueCount} menunggak
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div
                            className={`text-xs font-semibold ${
                              rep.status === 'dikonfirmasi' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {rep.status === 'dikonfirmasi' ? 'Dikonfirmasi' : 'Terkirim'}
                          </div>
                          {rep.superUserReply && (
                            <div className="mt-0.5 max-w-[160px] truncate text-xs text-slate-500">
                              {rep.superUserReply}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailTarget(rep)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Rincian
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPrintData({
                                  title: rep.label,
                                  reportNumber: rep.reportNumber,
                                  memberName: `${rep.memberName} (@${rep.memberUsername})`,
                                  note: rep.note,
                                  reply: rep.superUserReply,
                                  summary: rep.summary,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleExportPreviewCsv({
                                  type: rep.type,
                                  key: rep.periodKey,
                                  memberId: rep.memberId,
                                  slug: rep.memberUsername,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              title="Export CSV"
                              aria-label={`Export CSV ${rep.reportNumber}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            {isSuper && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedThreadId(rep.memberId);
                                  setSubTab('chat');
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Chat
                              </button>
                            )}
                            {isSuper && rep.status !== 'dikonfirmasi' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAckTarget(rep);
                                  setAckReply('');
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Konfirmasi
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Direct Chat Panel */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 min-h-[480px]">
          {isSuper && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-4 flex flex-col">
              <div className="border-b border-slate-100 px-4 py-3.5">
                <h3 className="text-sm font-semibold text-slate-900">Percakapan Member</h3>
              </div>
              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[440px]">
                {threads.length === 0 ? (
                  <div className="px-4 py-10 text-center text-xs text-slate-500">
                    Belum ada akun Member terdaftar.
                  </div>
                ) : (
                  threads.map((t) => (
                    <button
                      key={t.memberId}
                      type="button"
                      onClick={() => setSelectedThreadId(t.memberId)}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        selectedThreadId === t.memberId ? 'bg-emerald-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-slate-900">
                          {t.memberName}
                        </span>
                        {t.unreadCount > 0 && (
                          <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                            {t.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {t.lastMessage || 'Belum ada pesan'}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          <div
            className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white ${
              isSuper ? 'lg:col-span-8' : 'lg:col-span-12'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isSuper
                    ? threads.find((t) => t.memberId === selectedThreadId)?.memberName || 'Pilih Member'
                    : 'Chat Langsung dengan Super User'}
                </h3>
                <p className="text-xs text-slate-500">
                  Pesan bersifat pribadi antara akun Member ini dan Super User.
                </p>
              </div>
              {!isSuper && company && (company.whatsapp || company.phone) && (
                <a
                  href={buildWhatsAppUrl(
                    company.whatsapp || company.phone,
                    `Halo Super User ${company.name}, saya ${currentUser.fullName} (@${currentUser.username}).`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-5 max-h-[380px] min-h-[260px]">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center py-14 text-xs text-slate-500">
                  Belum ada pesan dalam percakapan ini.
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.senderId === currentUser.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-line ${
                          isMine
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-800'
                        }`}
                      >
                        <div className={`text-[11px] font-medium ${isMine ? 'text-emerald-100' : 'text-slate-500'}`}>
                          {m.senderName}
                        </div>
                        <div className="mt-0.5 leading-relaxed">{m.body}</div>
                        <div className={`mt-1 text-[10px] tabular-nums ${isMine ? 'text-emerald-100/80' : 'text-slate-400'}`}>
                          {formatDateTime(m.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={handleSendMessage}
              className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
            >
              <input
                type="text"
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Ketik pesan..."
                disabled={isSuper && !selectedThreadId}
                className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={sendingMsg || !msgBody.trim() || (isSuper && !selectedThreadId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                {sendingMsg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Kirim
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Detailed Report Modal */}
      {detailTarget && (
        <Modal
          title={`Rincian Laporan · ${detailTarget.reportNumber}`}
          subtitle={`${detailTarget.label} · ${detailTarget.memberName} (@${detailTarget.memberUsername})`}
          onClose={() => setDetailTarget(null)}
          maxWidthClass="max-w-5xl"
          headerRight={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleExportPreviewCsv({
                    type: detailTarget.type,
                    key: detailTarget.periodKey,
                    memberId: detailTarget.memberId,
                    slug: detailTarget.memberUsername,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailTarget;
                  setDetailTarget(null);
                  setPrintData({
                    title: target.label,
                    reportNumber: target.reportNumber,
                    memberName: `${target.memberName} (@${target.memberUsername})`,
                    note: target.note,
                    reply: target.superUserReply,
                    summary: target.summary,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                PDF
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <MemberReportDetailPanel summary={detailTarget.summary} company={company} />
            {(detailTarget.note || detailTarget.superUserReply) && (
              <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                {detailTarget.note && (
                  <div>
                    <strong>Catatan Member:</strong> {detailTarget.note}
                  </div>
                )}
                {detailTarget.superUserReply && (
                  <div>
                    <strong>Balasan Super User:</strong> {detailTarget.superUserReply}
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Printable PDF Report Modal */}
      {printData && (
        <Modal
          title="Pratinjau Laporan PDF Profesional"
          subtitle={printData.reportNumber || printData.title}
          onClose={() => setPrintData(null)}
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
              documentNumber={printData.reportNumber || `RPT-${printData.summary.startDate.replace(/-/g, '')}`}
              periodLabel={printData.title}
              dateRangeText={`${formatDate(printData.summary.startDate)} s/d ${formatDate(printData.summary.endDate)}`}
              preparedBy={printData.memberName}
              printedAtText={formatDateTime(new Date().toISOString())}
            />

            <MemberReportDetailPanel summary={printData.summary} company={company} printMode />

            {(printData.note || printData.reply) && (
              <div className="print-section space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Catatan & Verifikasi
                </div>
                {printData.note && (
                  <div>
                    <strong>Catatan Member:</strong> {printData.note}
                  </div>
                )}
                {printData.reply && (
                  <div>
                    <strong>Balasan Super User:</strong> {printData.reply}
                  </div>
                )}
              </div>
            )}

            <ExecutiveSignatureBlock
              companyName={company?.name || 'NetKelola WiFi'}
              leftTitle="Disusun & Dilaporkan oleh (Member),"
              leftName={printData.memberName}
              rightTitle="Diperiksa & Disetujui oleh (Super User),"
              rightName={company?.name || 'Pemilik Usaha'}
              rightSubtitle="Manajemen / Super User"
              printedAtText={formatDateTime(new Date().toISOString())}
            />
          </div>
        </Modal>
      )}

      {/* Super User Ack Modal */}
      {ackTarget && (
        <Modal
          title="Konfirmasi Laporan Member"
          subtitle={`${ackTarget.reportNumber} · ${ackTarget.memberName}`}
          onClose={() => setAckTarget(null)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleAckReport} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Catatan Balasan untuk Member (opsional)
              </label>
              <textarea
                rows={3}
                value={ackReply}
                onChange={(e) => setAckReply(e.target.value)}
                placeholder="Contoh: Laporan diterima, setoran sudah cocok."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAckTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={ackBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {ackBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Konfirmasi Laporan
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
