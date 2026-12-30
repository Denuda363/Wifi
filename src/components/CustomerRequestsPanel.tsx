import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit2,
  Loader2,
  Trash2,
  Upload,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, readFileAsDataUrl } from '../lib/api';
import { formatDate, formatDateTime, formatRupiah, getRequestStatusMeta } from '../lib/format';
import type {
  CustomerRequestType,
  CustomerRequestView,
  CustomerView,
  UserPublic,
  WifiPackage,
} from '../types';
import { EmptyState, Modal, ProofImage, SearchableSelect, TableSkeleton } from './CommonUI';

interface CustomerRequestsPanelProps {
  currentUser: UserPublic;
  requests: CustomerRequestView[];
  loading: boolean;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onOpenSubmit: () => void;
}

interface FieldDiff {
  label: string;
  before: string;
  after: string;
}

function getRequestTypeMeta(type?: CustomerRequestType) {
  const t: CustomerRequestType = type || 'baru';
  if (t === 'ubah') {
    return {
      key: 'ubah' as const,
      label: 'Perubahan Data',
      shortLabel: 'Ubah',
      textClass: 'text-amber-700',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Edit2 className="h-3.5 w-3.5" />,
    };
  }
  if (t === 'hapus') {
    return {
      key: 'hapus' as const,
      label: 'Hapus Data',
      shortLabel: 'Hapus',
      textClass: 'text-rose-700',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: <Trash2 className="h-3.5 w-3.5" />,
    };
  }
  return {
    key: 'baru' as const,
    label: 'Pelanggan Baru',
    shortLabel: 'Baru',
    textClass: 'text-emerald-700',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <UserPlus className="h-3.5 w-3.5" />,
  };
}

function computeEditDiffs(r: CustomerRequestView): FieldDiff[] {
  const prev = r.previousSnapshot;
  if (!prev) return [];
  const diffs: FieldDiff[] = [];
  if (prev.name !== r.name) {
    diffs.push({ label: 'Nama', before: prev.name || '-', after: r.name || '-' });
  }
  if (prev.phone !== r.phone) {
    diffs.push({ label: 'No. HP', before: prev.phone || '-', after: r.phone || '-' });
  }
  if ((prev.address || '') !== (r.address || '')) {
    diffs.push({ label: 'Alamat', before: prev.address || '-', after: r.address || '-' });
  }
  if ((prev.ktpNumber || '') !== (r.ktpNumber || '')) {
    diffs.push({ label: 'No. KTP', before: prev.ktpNumber || '-', after: r.ktpNumber || '-' });
  }
  if (prev.packageId !== r.packageId) {
    diffs.push({
      label: 'Paket',
      before: `${prev.packageName} (${formatRupiah(prev.monthlyPrice)})`,
      after: `${r.packageName} (${formatRupiah(r.monthlyPrice)})`,
    });
  }
  if (prev.dueDay !== r.dueDay) {
    diffs.push({
      label: 'Jatuh Tempo',
      before: `Tgl ${prev.dueDay}`,
      after: `Tgl ${r.dueDay}`,
    });
  }
  if ((prev.installedAt || '') !== (r.installedAt || '')) {
    diffs.push({
      label: 'Tgl Pasang',
      before: prev.installedAt ? formatDate(prev.installedAt) : '-',
      after: r.installedAt ? formatDate(r.installedAt) : '-',
    });
  }
  if ((prev.notes || '') !== (r.notes || '')) {
    diffs.push({ label: 'Catatan', before: prev.notes || '-', after: r.notes || '-' });
  }
  if (r.removeKtpPhoto && prev.hasKtpPhoto) {
    diffs.push({ label: 'Foto KTP', before: 'Ada foto', after: 'Dihapus' });
  } else if (!r.removeKtpPhoto && Boolean(r.ktpPhotoUrl) !== prev.hasKtpPhoto) {
    diffs.push({
      label: 'Foto KTP',
      before: prev.hasKtpPhoto ? 'Ada foto' : 'Kosong',
      after: r.ktpPhotoUrl ? 'Foto baru' : 'Kosong',
    });
  }
  return diffs;
}

type RequestFilterKey = 'all' | 'menunggu' | 'baru' | 'ubah' | 'hapus';

export function CustomerRequestsPanel({
  currentUser,
  requests,
  loading,
  onChanged,
  onNotify,
  onOpenSubmit,
}: CustomerRequestsPanelProps) {
  const isSuper = currentUser.role === 'super_user';
  const [filterKey, setFilterKey] = useState<RequestFilterKey>('all');
  const [ktpPreview, setKtpPreview] = useState<CustomerRequestView | null>(null);
  const [deciding, setDeciding] = useState<{
    item: CustomerRequestView;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    return {
      all: requests.length,
      menunggu: requests.filter((r) => r.status === 'menunggu').length,
      baru: requests.filter((r) => (r.requestType || 'baru') === 'baru').length,
      ubah: requests.filter((r) => r.requestType === 'ubah').length,
      hapus: requests.filter((r) => r.requestType === 'hapus').length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (filterKey === 'all') return requests;
    if (filterKey === 'menunggu') return requests.filter((r) => r.status === 'menunggu');
    return requests.filter((r) => (r.requestType || 'baru') === filterKey);
  }, [requests, filterKey]);

  async function handleDecide(e: React.FormEvent) {
    e.preventDefault();
    if (!deciding) return;
    setBusy(true);
    try {
      const reqType = deciding.item.requestType || 'baru';
      await apiRequest(`/api/customer-requests/${deciding.item.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision: deciding.decision,
          decisionNote: decisionNote.trim(),
        }),
      });
      const successMessage =
        deciding.decision === 'approve'
          ? reqType === 'ubah'
            ? `Perubahan data ${deciding.item.name} di-ACC dan telah diterapkan.`
            : reqType === 'hapus'
            ? `Penghapusan pelanggan ${deciding.item.name} di-ACC dan data telah dihapus.`
            : `Pengajuan pelanggan baru ${deciding.item.name} di-ACC dan resmi terdaftar.`
          : reqType === 'ubah'
          ? `Pengajuan perubahan data ${deciding.item.name} ditolak.`
          : reqType === 'hapus'
          ? `Pengajuan hapus pelanggan ${deciding.item.name} ditolak.`
          : `Pengajuan pelanggan baru ${deciding.item.name} ditolak.`;
      onNotify('success', successMessage);
      setDeciding(null);
      setDecisionNote('');
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses keputusan.');
    } finally {
      setBusy(false);
    }
  }

  const filterTabs: Array<{ key: RequestFilterKey; label: string; count: number }> = [
    { key: 'all', label: 'Semua', count: counts.all },
    { key: 'menunggu', label: 'Menunggu ACC', count: counts.menunggu },
    { key: 'baru', label: 'Pelanggan Baru', count: counts.baru },
    { key: 'ubah', label: 'Perubahan Data', count: counts.ubah },
    { key: 'hapus', label: 'Hapus Data', count: counts.hapus },
  ];

  const decidingType = deciding ? getRequestTypeMeta(deciding.item.requestType) : null;
  const decidingDiffs = deciding && deciding.item.requestType === 'ubah' ? computeEditDiffs(deciding.item) : [];

  return (
    <div className="space-y-4">
      <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterKey(tab.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filterKey === tab.key
                ? 'bg-emerald-50 text-emerald-800'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {tab.label}
            {tab.count > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  tab.key === 'menunggu'
                    ? 'bg-amber-100 text-amber-800'
                    : filterKey === tab.key
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : filteredRequests.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title={
              filterKey === 'all'
                ? 'Belum ada pengajuan data pelanggan'
                : 'Tidak ada pengajuan pada kategori ini'
            }
            description={
              isSuper
                ? 'Seluruh pengajuan pelanggan baru, perubahan data, dan hapus pelanggan dari akun Member akan tampil di sini untuk Anda ACC atau Tolak.'
                : 'Ajukan pelanggan baru, perubahan data, atau hapus pelanggan dengan alasan jelas untuk ditinjau Super User.'
            }
            actionLabel={!isSuper && filterKey === 'all' ? 'Ajukan Pelanggan Baru' : undefined}
            onAction={!isSuper && filterKey === 'all' ? onOpenSubmit : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Jenis & Pelanggan</th>
                  <th className="px-4 py-3">Rincian / Alasan Pengajuan</th>
                  <th className="px-4 py-3">Paket & KTP</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((r) => {
                  const statusMeta = getRequestStatusMeta(r.status);
                  const typeMeta = getRequestTypeMeta(r.requestType);
                  const diffs = r.requestType === 'ubah' ? computeEditDiffs(r) : [];
                  return (
                    <tr key={r.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.icon}
                          {typeMeta.label}
                        </span>
                        <div className="mt-1.5 font-medium text-slate-900">
                          {r.name}
                          {r.targetCustomerCode && (
                            <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                              ({r.targetCustomerCode})
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {r.phone}
                          {isSuper && ` · Oleh ${r.memberName}`}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          Diajukan {formatDateTime(r.createdAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top max-w-[300px]">
                        {r.reason && (
                          <div className="text-xs text-slate-700 leading-relaxed">
                            <span className="font-semibold text-slate-900">Alasan:</span> {r.reason}
                          </div>
                        )}
                        {r.requestType === 'ubah' && diffs.length > 0 && (
                          <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600">
                            {diffs.slice(0, 3).map((d) => (
                              <li key={d.label} className="flex flex-wrap items-center gap-1">
                                <span className="font-medium text-slate-700">{d.label}:</span>
                                <span className="line-through text-slate-400 max-w-[110px] truncate">
                                  {d.before}
                                </span>
                                <ArrowRight className="h-3 w-3 shrink-0 text-amber-600" />
                                <span className="font-medium text-slate-900 max-w-[120px] truncate">
                                  {d.after}
                                </span>
                              </li>
                            ))}
                            {diffs.length > 3 && (
                              <li className="text-[11px] text-amber-700 font-medium">
                                +{diffs.length - 3} perubahan lainnya (klik ACC untuk rincian)
                              </li>
                            )}
                          </ul>
                        )}
                        {r.requestType === 'ubah' && diffs.length === 0 && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Cek detail foto KTP atau catatan pada konfirmasi.
                          </div>
                        )}
                        {r.requestType === 'hapus' && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-rose-700">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            Menghapus data, tagihan & riwayat pelanggan
                          </div>
                        )}
                        {(!r.requestType || r.requestType === 'baru') && r.address && (
                          <div className="text-xs text-slate-600 leading-relaxed">{r.address}</div>
                        )}
                        {(!r.requestType || r.requestType === 'baru') && r.notes && (
                          <div className="mt-0.5 text-[11px] text-slate-400">Catatan: {r.notes}</div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="text-xs font-medium text-slate-900">
                          {r.packageName} · {formatRupiah(r.monthlyPrice)}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          Jatuh tempo tgl {r.dueDay}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-700 tabular-nums">
                          KTP: {r.ktpNumber || 'Belum diisi'}
                        </div>
                        {r.ktpPhotoUrl && (
                          <button
                            type="button"
                            onClick={() => setKtpPreview(r)}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                          >
                            <CreditCard className="h-3 w-3" />
                            Lihat foto KTP
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className={`text-xs font-semibold ${statusMeta.textClass}`}>
                          {statusMeta.label}
                        </div>
                        {r.decisionNote && (
                          <div className="mt-0.5 max-w-[200px] text-xs text-slate-500 leading-relaxed">
                            {r.decisionNote}
                          </div>
                        )}
                        {r.decidedByName && (
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Oleh {r.decidedByName}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top text-right">
                        {isSuper && r.status === 'menunggu' ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDeciding({ item: r, decision: 'approve' });
                                setDecisionNote('');
                              }}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-white whitespace-nowrap ${
                                r.requestType === 'hapus'
                                  ? 'bg-rose-600 hover:bg-rose-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700'
                              }`}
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
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {r.status === 'disetujui'
                              ? r.requestType === 'ubah'
                                ? 'Data diperbarui'
                                : r.requestType === 'hapus'
                                ? 'Sudah dihapus'
                                : 'Sudah terdaftar'
                              : r.status === 'ditolak'
                              ? 'Ditolak'
                              : 'Menunggu ACC'}
                          </span>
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

      {ktpPreview && ktpPreview.ktpPhotoUrl && (
        <Modal
          title="Foto KTP Pelanggan"
          subtitle={`${ktpPreview.name}${ktpPreview.ktpNumber ? ` · NIK ${ktpPreview.ktpNumber}` : ''}`}
          onClose={() => setKtpPreview(null)}
          maxWidthClass="max-w-lg"
        >
          <ProofImage url={ktpPreview.ktpPhotoUrl} alt={`Foto KTP ${ktpPreview.name}`} />
        </Modal>
      )}

      {deciding && decidingType && (
        <Modal
          title={
            deciding.decision === 'approve'
              ? `ACC Pengajuan ${decidingType.label}`
              : `Tolak Pengajuan ${decidingType.label}`
          }
          subtitle={`${deciding.item.name}${deciding.item.targetCustomerCode ? ` (${deciding.item.targetCustomerCode})` : ''} · Member: ${deciding.item.memberName}`}
          onClose={() => setDeciding(null)}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleDecide} className="space-y-4">
            {deciding.item.reason && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                <strong className="text-slate-900">Alasan Member:</strong> {deciding.item.reason}
              </div>
            )}

            {deciding.item.requestType === 'ubah' && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                <div className="mb-2 text-xs font-semibold text-amber-900">
                  Perbandingan Perubahan (Sebelum → Sesudah)
                </div>
                {decidingDiffs.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    Tidak ada perbedaan teks terdeteksi. Silakan periksa foto KTP jika diperbarui.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {decidingDiffs.map((d) => (
                      <div
                        key={d.label}
                        className="grid grid-cols-1 gap-1 rounded-md bg-white px-2.5 py-2 sm:grid-cols-[100px_1fr]"
                      >
                        <div className="font-semibold text-slate-700">{d.label}</div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-400 line-through">{d.before}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-amber-600" />
                          <span className="font-medium text-slate-900">{d.after}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {deciding.item.requestType === 'hapus' && deciding.decision === 'approve' && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  Menyetujui pengajuan ini akan <strong>menghapus permanen</strong> data pelanggan{' '}
                  <strong>{deciding.item.name}</strong> beserta seluruh riwayat pembayaran dan log
                  jaringannya.
                </div>
              </div>
            )}

            {(!deciding.item.requestType || deciding.item.requestType === 'baru') && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                <div>
                  <strong>Paket:</strong> {deciding.item.packageName} ({formatRupiah(deciding.item.monthlyPrice)})
                </div>
                <div className="mt-1 tabular-nums">
                  <strong>No. KTP:</strong> {deciding.item.ktpNumber || '-'}
                </div>
                {deciding.item.address && (
                  <div className="mt-1">
                    <strong>Alamat:</strong> {deciding.item.address}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Catatan Keputusan (opsional)
              </label>
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={
                  deciding.decision === 'approve'
                    ? 'Contoh: Pengajuan telah diperiksa dan disetujui.'
                    : 'Contoh: Mohon lampirkan alasan atau data pendukung yang lebih jelas.'
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeciding(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                  deciding.decision === 'approve'
                    ? deciding.item.requestType === 'hapus'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {deciding.decision === 'approve'
                  ? deciding.item.requestType === 'hapus'
                    ? 'ACC & Hapus Pelanggan'
                    : 'Konfirmasi ACC'
                  : 'Konfirmasi Tolak'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

interface SubmitCustomerRequestModalProps {
  packages: WifiPackage[];
  onClose: () => void;
  onSubmitted: () => void;
}

export function SubmitCustomerRequestModal({
  packages,
  onClose,
  onSubmitted,
}: SubmitCustomerRequestModalProps) {
  const activePackages = packages.filter((p) => p.isActive);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [ktpNumber, setKtpNumber] = useState('');
  const [ktpPhotoDataUrl, setKtpPhotoDataUrl] = useState<string | null>(null);
  const [ktpPhotoName, setKtpPhotoName] = useState('');
  const [packageId, setPackageId] = useState(activePackages[0]?.id || '');
  const [dueDay, setDueDay] = useState('10');
  const [installedAt, setInstalledAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setKtpPhotoDataUrl(dataUrl);
      setKtpPhotoName(file.name);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal membaca foto KTP.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanNik = ktpNumber.replace(/[^\d]/g, '');
    if (cleanNik && cleanNik.length !== 16) {
      setError('Nomor KTP (NIK) harus terdiri dari 16 digit angka.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/customer-requests', {
        method: 'POST',
        body: JSON.stringify({
          requestType: 'baru',
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          ktpNumber: cleanNik,
          ktpPhotoDataUrl,
          packageId,
          dueDay: Number(dueDay),
          installedAt,
          notes: notes.trim(),
        }),
      });
      onSubmitted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan pelanggan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="Ajukan Pelanggan Baru"
      subtitle="Data & foto KTP akan dikirim ke Super User untuk disetujui sebelum pelanggan aktif."
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Nama Pelanggan</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sesuai KTP"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">No. HP / WhatsApp</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Nomor KTP / NIK (16 digit)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={16}
            value={ktpNumber}
            onChange={(e) => setKtpNumber(e.target.value.replace(/[^\d]/g, '').slice(0, 16))}
            placeholder="3201xxxxxxxxxxxx"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Upload Foto KTP (JPG/PNG/WebP, maks. 5 MB)
          </label>
          {ktpPhotoDataUrl ? (
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2 pb-2">
                <span className="truncate text-xs font-medium text-slate-700">{ktpPhotoName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setKtpPhotoDataUrl(null);
                    setKtpPhotoName('');
                  }}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
              <img
                src={ktpPhotoDataUrl}
                alt="Pratinjau foto KTP"
                className="max-h-40 w-full rounded-md bg-slate-50 object-contain"
              />
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40">
              <Upload className="mb-1 h-5 w-5 text-emerald-700" />
              <span className="text-xs font-medium text-slate-700">Pilih foto KTP pelanggan</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Alamat Pemasangan</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Jl. Mawar No. 12, RT 03/02"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Paket WiFi</label>
            <SearchableSelect
              value={packageId}
              onChange={setPackageId}
              required
              placeholder="Pilih paket WiFi..."
              searchPlaceholder="Cari nama paket, kecepatan, harga..."
              options={activePackages.map((p) => ({
                value: p.id,
                label: `${p.name} — ${formatRupiah(p.price)}`,
                sublabel: `${p.speedMbps} Mbps`,
                keywords: `${p.name} ${p.speedMbps} ${p.price}`,
              }))}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Tgl Jatuh Tempo</label>
            <input
              type="number"
              min={1}
              max={28}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Rencana Tgl Pasang</label>
            <input
              type="date"
              value={installedAt}
              onChange={(e) => setInstalledAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Catatan (opsional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: dekat pertigaan"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Kirim Pengajuan ke Super User
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface SubmitCustomerEditRequestModalProps {
  customer: CustomerView;
  packages: WifiPackage[];
  onClose: () => void;
  onSubmitted: () => void;
}

export function SubmitCustomerEditRequestModal({
  customer,
  packages,
  onClose,
  onSubmitted,
}: SubmitCustomerEditRequestModalProps) {
  const activePackages = packages.filter((p) => p.isActive || p.id === customer.packageId);
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone);
  const [ktpNumber, setKtpNumber] = useState(customer.ktpNumber || '');
  const [ktpPhotoDataUrl, setKtpPhotoDataUrl] = useState<string | null>(null);
  const [removeKtpPhoto, setRemoveKtpPhoto] = useState(false);
  const [ktpReading, setKtpReading] = useState(false);
  const [address, setAddress] = useState(customer.address || '');
  const [packageId, setPackageId] = useState(customer.packageId);
  const [dueDay, setDueDay] = useState(String(customer.dueDay));
  const [installedAt, setInstalledAt] = useState(customer.installedAt);
  const [notes, setNotes] = useState(customer.notes || '');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleKtpFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran foto KTP maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    setKtpReading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setKtpPhotoDataUrl(dataUrl);
      setRemoveKtpPhoto(false);
    } catch {
      setError('Gagal membaca file foto KTP.');
    } finally {
      setKtpReading(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanNik = ktpNumber.replace(/[^\d]/g, '');
    if (cleanNik && cleanNik.length !== 16) {
      setError('Nomor KTP (NIK) harus terdiri dari 16 digit angka.');
      return;
    }
    if (reason.trim().length < 4) {
      setError('Alasan perubahan data wajib diisi (minimal 4 karakter).');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/customer-requests', {
        method: 'POST',
        body: JSON.stringify({
          requestType: 'ubah',
          targetCustomerId: customer.id,
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          ktpNumber: cleanNik,
          ...(ktpPhotoDataUrl ? { ktpPhotoDataUrl } : {}),
          ...(removeKtpPhoto ? { removeKtpPhoto: true } : {}),
          packageId,
          dueDay: Number(dueDay),
          installedAt,
          notes: notes.trim(),
          reason: reason.trim(),
        }),
      });
      onSubmitted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan perubahan data.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="Ajukan Perubahan Data Pelanggan"
      subtitle={`${customer.name} (${customer.code}) · Perubahan aktif setelah di-ACC Super User.`}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-800">
            Alasan Perubahan Data <span className="text-rose-600">*</span>
          </label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Pelanggan pindah alamat dan upgrade paket ke 30 Mbps."
            className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Nama Pelanggan</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">No. HP / WhatsApp</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Nomor KTP / NIK (16 digit)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={16}
            value={ktpNumber}
            onChange={(e) => setKtpNumber(e.target.value.replace(/[^\d]/g, '').slice(0, 16))}
            placeholder="3201xxxxxxxxxxxx"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Foto KTP (opsional jika ingin ganti/hapus)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
              {ktpReading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {ktpPhotoDataUrl || (customer.ktpPhotoUrl && !removeKtpPhoto) ? 'Ganti Foto KTP' : 'Upload Foto KTP'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleKtpFileChange}
                className="hidden"
                disabled={ktpReading}
              />
            </label>
            {(ktpPhotoDataUrl || (customer.ktpPhotoUrl && !removeKtpPhoto)) && (
              <button
                type="button"
                onClick={() => {
                  setKtpPhotoDataUrl(null);
                  setRemoveKtpPhoto(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                <X className="h-3.5 w-3.5" />
                Hapus Foto
              </button>
            )}
          </div>
          {ktpPhotoDataUrl && (
            <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
              <img src={ktpPhotoDataUrl} alt="Pratinjau foto KTP baru" className="max-h-36 w-full rounded object-contain" />
            </div>
          )}
          {!ktpPhotoDataUrl && customer.ktpPhotoUrl && !removeKtpPhoto && (
            <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
              <ProofImage
                url={customer.ktpPhotoUrl}
                alt={`Foto KTP ${customer.name}`}
                className="max-h-36 w-full rounded object-contain"
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Alamat Pemasangan</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Paket WiFi</label>
            <SearchableSelect
              value={packageId}
              onChange={setPackageId}
              required
              placeholder="Pilih paket WiFi..."
              searchPlaceholder="Cari nama paket, kecepatan, harga..."
              options={activePackages.map((p) => ({
                value: p.id,
                label: `${p.name} — ${formatRupiah(p.price)}`,
                sublabel: `${p.speedMbps} Mbps`,
                keywords: `${p.name} ${p.speedMbps} ${p.price}`,
              }))}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Tgl Jatuh Tempo</label>
            <input
              type="number"
              min={1}
              max={28}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Tanggal Pasang</label>
            <input
              type="date"
              value={installedAt}
              onChange={(e) => setInstalledAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Catatan (opsional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Kirim Pengajuan Perubahan
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface SubmitCustomerDeleteRequestModalProps {
  customer: CustomerView;
  onClose: () => void;
  onSubmitted: () => void;
}

export function SubmitCustomerDeleteRequestModal({
  customer,
  onClose,
  onSubmitted,
}: SubmitCustomerDeleteRequestModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (reason.trim().length < 4) {
      setError('Alasan penghapusan wajib diisi (minimal 4 karakter).');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/customer-requests', {
        method: 'POST',
        body: JSON.stringify({
          requestType: 'hapus',
          targetCustomerId: customer.id,
          reason: reason.trim(),
        }),
      });
      onSubmitted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan hapus pelanggan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="Ajukan Hapus Data Pelanggan"
      subtitle={`${customer.name} (${customer.code}) · ${customer.packageName}`}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          Akun Member tidak dapat menghapus data pelanggan secara langsung. Pengajuan ini akan
          dikirim ke Super User untuk diperiksa dan di-ACC atau ditolak.
        </div>

        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
          <div>
            <strong>Nama:</strong> {customer.name}
          </div>
          <div>
            <strong>Kode / HP:</strong> {customer.code} · {customer.phone}
          </div>
          <div>
            <strong>Paket:</strong> {customer.packageName} ({formatRupiah(customer.monthlyPrice)})
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-800">
            Alasan Penghapusan <span className="text-rose-600">*</span>
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Pelanggan pindah ke luar kota dan sudah berhenti berlangganan."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            required
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Kirim Pengajuan Hapus
          </button>
        </div>
      </form>
    </Modal>
  );
}
