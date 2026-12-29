import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  Loader2,
  MessageCircle,
  Plus,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  buildNetworkNoticeMessage,
  formatDateTime,
  formatRupiah,
  getRequestStatusMeta,
} from '../lib/format';
import type {
  CompanyProfile,
  CustomerView,
  NetworkLogView,
  NetworkRequestView,
  UserPublic,
} from '../types';
import { EmptyState, Modal, SearchableSelect, TableSkeleton } from './CommonUI';

interface NetworkRequestsViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  period: string;
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function NetworkRequestsView({
  currentUser,
  company,
  period,
  onDataChanged,
  onNotify,
}: NetworkRequestsViewProps) {
  const isSuper = currentUser.role === 'super_user';

  const [subTab, setSubTab] = useState<'requests' | 'logs'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | 'menunggu' | 'disetujui' | 'ditolak'>('all');
  const [requests, setRequests] = useState<NetworkRequestView[]>([]);
  const [logs, setLogs] = useState<NetworkLogView[]>([]);
  const [customers, setCustomers] = useState<CustomerView[]>([]);
  const [loading, setLoading] = useState(true);

  const [deciding, setDeciding] = useState<{
    item: NetworkRequestView;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [decideBusy, setDecideBusy] = useState(false);

  const [showNewRequest, setShowNewRequest] = useState(false);
  const [reqCustomerId, setReqCustomerId] = useState('');
  const [reqType, setReqType] = useState<'putus' | 'sambung'>('putus');
  const [reqReason, setReqReason] = useState('');
  const [reqBusy, setReqBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const [reqList, logList, custList] = await Promise.all([
        apiRequest<NetworkRequestView[]>(`/api/network-requests${qs}`),
        apiRequest<NetworkLogView[]>('/api/network-logs'),
        apiRequest<CustomerView[]>(`/api/customers?period=${encodeURIComponent(period)}`),
      ]);
      setRequests(reqList);
      setLogs(logList);
      setCustomers(custList);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data pengajuan jaringan.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, period, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleDecideSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!deciding) return;
    setDecideBusy(true);
    try {
      await apiRequest(`/api/network-requests/${deciding.item.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision: deciding.decision,
          decisionNote: decisionNote.trim(),
        }),
      });
      onNotify(
        'success',
        deciding.decision === 'approve'
          ? `Pengajuan ${deciding.item.type} untuk ${deciding.item.customerName} telah di-ACC. Pemberitahuan dikirim ke Member.`
          : `Pengajuan untuk ${deciding.item.customerName} telah ditolak. Pemberitahuan dikirim ke Member.`
      );
      setDeciding(null);
      setDecisionNote('');
      loadData();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses keputusan.');
    } finally {
      setDecideBusy(false);
    }
  }

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!reqCustomerId || !reqReason.trim()) return;
    setReqBusy(true);
    try {
      await apiRequest('/api/network-requests', {
        method: 'POST',
        body: JSON.stringify({
          customerId: reqCustomerId,
          type: reqType,
          reason: reqReason.trim(),
        }),
      });
      onNotify('success', 'Pengajuan berhasil dikirim ke Super User.');
      setShowNewRequest(false);
      setReqReason('');
      loadData();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim pengajuan.');
    } finally {
      setReqBusy(false);
    }
  }

  const eligibleCustomers = customers.filter((c) =>
    reqType === 'putus'
      ? c.networkStatus === 'aktif' && !c.pendingRequest
      : c.networkStatus === 'diputus' && !c.pendingRequest
  );

  const pendingCount = requests.filter((r) => r.status === 'menunggu').length;

  return (
    <div className="space-y-5">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('requests')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'requests' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengajuan Jaringan{pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('logs')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'logs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Riwayat Log Status ({logs.length})
            </button>
          </div>

          {subTab === 'requests' && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'menunggu', label: 'Menunggu' },
                  { key: 'disetujui', label: 'Disetujui' },
                  { key: 'ditolak', label: 'Ditolak' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            const firstActive = customers.find((c) => c.networkStatus === 'aktif' && !c.pendingRequest);
            setReqType('putus');
            setReqCustomerId(firstActive?.id || '');
            setReqReason('Pembayaran menunggak melewati jatuh tempo.');
            setShowNewRequest(true);
          }}
          disabled={customers.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Buat Pengajuan
        </button>
      </div>

      {/* Content */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : subTab === 'requests' ? (
          requests.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="Belum ada pengajuan jaringan"
              description={
                isSuper
                  ? 'Pengajuan pemutusan atau penyambungan kembali dari akun Member akan muncul di sini untuk di-ACC atau ditolak.'
                  : 'Anda dapat mengajukan pemutusan saat pelanggan menunggak atau sambung kembali setelah pembayaran lunas.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Pelanggan</th>
                    <th className="px-4 py-3">Jenis Pengajuan</th>
                    <th className="px-4 py-3">Alasan & Catatan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requests.map((r) => {
                    const meta = getRequestStatusMeta(r.status);
                    const waUrl = buildNetworkNoticeMessage(
                      r.customerName,
                      r.customerPhone,
                      r.type,
                      company,
                      r.decisionNote || r.reason
                    );
                    return (
                      <tr key={r.id} className="transition-colors hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{r.customerName}</div>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            <span className="font-mono">{r.customerCode}</span> · {r.packageName} ·{' '}
                            {formatRupiah(r.monthlyPrice)}
                          </div>
                          {isSuper && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              Pengelola:{' '}
                              <span className="font-medium text-slate-700">
                                {r.memberId === currentUser.id ? 'Super User (Anda)' : r.memberName}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              r.type === 'putus' ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {r.type === 'putus' ? (
                              <WifiOff className="h-3.5 w-3.5" />
                            ) : (
                              <Wifi className="h-3.5 w-3.5" />
                            )}
                            {r.type === 'putus' ? 'Pemutusan' : 'Sambung Kembali'}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                            {formatDateTime(r.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3 max-w-[300px]">
                          <p className="text-xs leading-relaxed text-slate-700">{r.reason}</p>
                          {r.decisionNote && (
                            <p className="mt-1 text-xs text-slate-500">
                              Keputusan: {r.decisionNote}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className={`text-xs font-semibold ${meta.textClass}`}>
                            {meta.label}
                          </div>
                          {r.decidedAt && (
                            <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                              {r.decidedByName || 'Super User'} · {formatDateTime(r.decidedAt)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {isSuper && r.status === 'menunggu' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeciding({ item: r, decision: 'approve' });
                                    setDecisionNote('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  ACC
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeciding({ item: r, decision: 'reject' });
                                    setDecisionNote('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Tolak
                                </button>
                              </>
                            )}
                            {r.status === 'disetujui' && waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                Info WA
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="Belum ada riwayat perubahan status jaringan"
            description="Setiap kali jaringan pelanggan diputuskan atau disambungkan kembali, log permanennya akan muncul di sini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Tindakan</th>
                  <th className="px-4 py-3">Pelaku & Catatan</th>
                  <th className="px-4 py-3 text-right">WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => {
                  const waUrl = buildNetworkNoticeMessage(
                    l.customerName,
                    l.customerPhone,
                    l.action,
                    company,
                    l.note
                  );
                  return (
                    <tr key={l.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(l.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{l.customerName}</div>
                        <div className="text-xs text-slate-500">
                          <span className="font-mono">{l.customerCode}</span>
                          {isSuper && (
                            <>
                              {' '}· Pengelola:{' '}
                              <span className="font-medium text-slate-700">
                                {l.memberId === currentUser.id ? 'Super User (Anda)' : l.memberName}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            l.action === 'putus' ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {l.action === 'putus' ? (
                            <WifiOff className="h-3.5 w-3.5" />
                          ) : (
                            <Wifi className="h-3.5 w-3.5" />
                          )}
                          {l.action === 'putus' ? 'Diputus' : 'Disambungkan Kembali'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-800">{l.actorName}</div>
                        <div className="text-xs text-slate-500">{l.note || '-'}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Kirim Info
                          </a>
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

      {/* Decision modal (Super User) */}
      {deciding && (
        <Modal
          title={
            deciding.decision === 'approve'
              ? `ACC ${deciding.item.type === 'putus' ? 'Pemutusan' : 'Sambung Kembali'}`
              : 'Tolak Pengajuan'
          }
          subtitle={`${deciding.item.customerName} (${deciding.item.customerCode}) · Member: ${deciding.item.memberName}`}
          onClose={() => setDeciding(null)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleDecideSubmit} className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              <span className="font-medium text-slate-900">Alasan pengajuan:</span>{' '}
              {deciding.item.reason}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Catatan Keputusan (akan dikirim di pemberitahuan)
              </label>
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={
                  deciding.decision === 'approve'
                    ? 'Contoh: Sudah dieksekusi di router/OLT pusat.'
                    : 'Contoh: Pelanggan sedang janji bayar minggu ini.'
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeciding(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={decideBusy}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                  deciding.decision === 'approve'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {decideBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {deciding.decision === 'approve' ? 'Konfirmasi ACC' : 'Konfirmasi Tolak'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Create request modal */}
      {showNewRequest && (
        <Modal
          title="Buat Pengajuan Jaringan Baru"
          subtitle="Ajukan pemutusan atau penyambungan kembali kepada Super User."
          onClose={() => setShowNewRequest(false)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleCreateRequest} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setReqType('putus');
                  const first = customers.find((c) => c.networkStatus === 'aktif' && !c.pendingRequest);
                  setReqCustomerId(first?.id || '');
                  setReqReason('Pembayaran menunggak melewati jatuh tempo.');
                }}
                className={`rounded-md py-2 text-xs font-medium ${
                  reqType === 'putus' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Ajukan Pemutusan
              </button>
              <button
                type="button"
                onClick={() => {
                  setReqType('sambung');
                  const first = customers.find((c) => c.networkStatus === 'diputus' && !c.pendingRequest);
                  setReqCustomerId(first?.id || '');
                  setReqReason('Pelanggan sudah melunasi tunggakan.');
                }}
                className={`rounded-md py-2 text-xs font-medium ${
                  reqType === 'sambung' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Ajukan Sambung Kembali
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Pilih Pelanggan</label>
              {eligibleCustomers.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                  Tidak ada pelanggan dengan status{' '}
                  {reqType === 'putus' ? 'aktif' : 'diputus'} yang siap diajukan saat ini.
                </p>
              ) : (
                <SearchableSelect
                  value={reqCustomerId}
                  onChange={setReqCustomerId}
                  required
                  placeholder="Pilih pelanggan..."
                  searchPlaceholder="Cari nama, kode, paket, atau pengelola..."
                  emptyMessage="Pelanggan tidak ditemukan."
                  options={eligibleCustomers.map((c) => ({
                    value: c.id,
                    label: `${c.name} (${c.code})`,
                    sublabel: `${c.packageName}${isSuper ? ` · Pengelola: ${c.memberId === currentUser.id ? 'Super User (Anda)' : c.memberName}` : ''}`,
                    keywords: `${c.name} ${c.code} ${c.phone} ${c.packageName} ${c.memberName} ${c.memberUsername}`,
                  }))}
                />
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Alasan Pengajuan</label>
              <textarea
                rows={3}
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowNewRequest(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={reqBusy || eligibleCustomers.length === 0 || !reqCustomerId}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {reqBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Kirim Pengajuan
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
