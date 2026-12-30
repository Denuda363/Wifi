import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Edit2,
  Loader2,
  MessageCircle,
  Plus,
  Receipt,
  Search,
  Trash2,
  Upload,
  Users,
  Wifi,
  WifiOff,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest, downloadProtectedCsv, readFileAsDataUrl } from '../lib/api';
import {
  buildBillingMessage,
  buildWhatsAppUrl,
  formatDate,
  formatPeriodLabel,
  formatRupiah,
  getBillingStatusMeta,
  shiftPeriod,
} from '../lib/format';
import type {
  CompanyProfile,
  CustomerRequestView,
  CustomerView,
  PaymentView,
  UserPublic,
  WifiPackage,
} from '../types';
import { ConfirmDialog, EmptyState, Modal, ProofImage, SearchableSelect, TableSkeleton } from './CommonUI';
import {
  CustomerRequestsPanel,
  SubmitCustomerDeleteRequestModal,
  SubmitCustomerEditRequestModal,
  SubmitCustomerRequestModal,
} from './CustomerRequestsPanel';
import { PaymentFormModal } from './PaymentFormModal';
import { ReceiptModal } from './ReceiptModal';

interface CustomersViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  packages: WifiPackage[];
  members: UserPublic[];
  period: string;
  onChangePeriod: (p: string) => void;
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  initialFilter?: string;
  initialSubTab?: 'list' | 'requests';
}

export function CustomersView({
  currentUser,
  company,
  packages,
  members,
  period,
  onChangePeriod,
  onDataChanged,
  onNotify,
  initialFilter = 'all',
  initialSubTab = 'list',
}: CustomersViewProps) {
  const isSuper = currentUser.role === 'super_user';

  const [subTab, setSubTab] = useState<'list' | 'requests'>(initialSubTab);
  const [customers, setCustomers] = useState<CustomerView[]>([]);
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<CustomerRequestView[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialFilter);
  const [memberFilter, setMemberFilter] = useState('all');
  const [exporting, setExporting] = useState(false);

  const [editingCustomer, setEditingCustomer] = useState<CustomerView | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showSubmitRequest, setShowSubmitRequest] = useState(false);
  const [requestEditCustomer, setRequestEditCustomer] = useState<CustomerView | null>(null);
  const [requestDeleteCustomer, setRequestDeleteCustomer] = useState<CustomerView | null>(null);
  const [ktpPreviewCustomer, setKtpPreviewCustomer] = useState<CustomerView | null>(null);
  const [payingCustomer, setPayingCustomer] = useState<CustomerView | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<PaymentView | null>(null);
  const [requestCustomer, setRequestCustomer] = useState<{
    customer: CustomerView;
    type: 'putus' | 'sambung';
  } | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerView | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    setStatusFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period });
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      if (isSuper && memberFilter !== 'all') qs.set('memberId', memberFilter);
      const list = await apiRequest<CustomerView[]>(`/api/customers?${qs.toString()}`);
      setCustomers(list);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat daftar pelanggan.');
    } finally {
      setLoading(false);
    }
  }, [period, statusFilter, search, isSuper, memberFilter, onNotify]);

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const list = await apiRequest<CustomerRequestView[]>('/api/customer-requests');
      setRequests(list);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat pengajuan pelanggan baru.');
    } finally {
      setLoadingRequests(false);
    }
  }, [onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadCustomers, 120);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const pendingRequestCount = requests.filter((r) => r.status === 'menunggu').length;
  const pendingDataRequestByCustomer = new Map<string, CustomerRequestView>();
  for (const r of requests) {
    if (
      r.status === 'menunggu' &&
      r.targetCustomerId &&
      (r.requestType === 'ubah' || r.requestType === 'hapus')
    ) {
      pendingDataRequestByCustomer.set(r.targetCustomerId, r);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const qs = new URLSearchParams({ period });
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      if (isSuper && memberFilter !== 'all') qs.set('memberId', memberFilter);
      await downloadProtectedCsv(`/api/customers/export?${qs.toString()}`, `pelanggan-wifi-${period}.csv`);
      onNotify('success', 'File CSV data pelanggan berhasil diunduh.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor CSV.');
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingCustomer) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/customers/${deletingCustomer.id}`, { method: 'DELETE' });
      onNotify('success', `Pelanggan ${deletingCustomer.name} berhasil dihapus.`);
      setDeletingCustomer(null);
      loadCustomers();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus pelanggan.');
    } finally {
      setDeleteBusy(false);
    }
  }

  const filterTabs = [
    { key: 'all', label: 'Semua' },
    { key: 'lunas', label: 'Lunas' },
    { key: 'mendekati', label: 'Mendekati' },
    { key: 'menunggak', label: 'Menunggak' },
    { key: 'belum_bayar', label: 'Belum bayar' },
    { key: 'diputus', label: 'Diputus' },
  ];

  return (
    <div className="space-y-5">
      {/* Top sub-tabs & primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'list'
                ? 'bg-emerald-50 text-emerald-800'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            Daftar Pelanggan
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'requests'
                ? 'bg-emerald-50 text-emerald-800'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            Pengajuan Data
            {pendingRequestCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 tabular-nums">
                {pendingRequestCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'list' && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Export CSV
            </button>
          )}
          {isSuper ? (
            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setShowForm(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah Pelanggan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowSubmitRequest(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Ajukan Pelanggan Baru
            </button>
          )}
        </div>
      </div>

      {subTab === 'requests' ? (
        <CustomerRequestsPanel
          currentUser={currentUser}
          requests={requests}
          loading={loadingRequests}
          onChanged={() => {
            loadRequests();
            loadCustomers();
            onDataChanged();
          }}
          onNotify={onNotify}
          onOpenSubmit={() => setShowSubmitRequest(true)}
        />
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              {/* Period stepper */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={() => onChangePeriod(shiftPeriod(period, -1))}
                  className="p-2 text-slate-600 transition-colors hover:text-slate-900"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[122px] text-center text-xs font-semibold text-slate-800 tabular-nums">
                  {formatPeriodLabel(period)}
                </span>
                <button
                  type="button"
                  onClick={() => onChangePeriod(shiftPeriod(period, 1))}
                  className="p-2 text-slate-600 transition-colors hover:text-slate-900"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Search */}
              <div className="relative w-full sm:w-64 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, kode, KTP, alamat..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none"
                />
              </div>

              {isSuper && (
                <SearchableSelect
                  value={memberFilter}
                  onChange={setMemberFilter}
                  ariaLabel="Filter berdasarkan Member"
                  searchPlaceholder="Cari member atau Super User..."
                  className="w-full sm:w-auto sm:min-w-[220px]"
                  options={[
                    { value: 'all', label: 'Semua Pengelola' },
                    {
                      value: currentUser.id,
                      label: `Milik Super User (${currentUser.fullName})`,
                      sublabel: `@${currentUser.username} · Pelanggan langsung`,
                      keywords: 'super user saya sendiri pemilik',
                    },
                    ...members.map((m) => ({
                      value: m.id,
                      label: m.fullName,
                      sublabel: `@${m.username} · Member`,
                      keywords: `${m.fullName} ${m.username} ${m.phone || ''}`,
                    })),
                  ]}
                />
              )}
            </div>

            {/* Interactive segmented filter tabs */}
            <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
              {filterTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === tab.key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Table card */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {loading ? (
              <TableSkeleton rows={6} cols={6} />
            ) : customers.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="Belum ada pelanggan ditemukan"
                description={
                  search || statusFilter !== 'all' || memberFilter !== 'all'
                    ? 'Coba ubah kata kunci pencarian atau filter status di atas.'
                    : isSuper
                    ? 'Tambahkan pelanggan WiFi pertama Anda untuk mulai memantau jatuh tempo dan pembayaran.'
                    : 'Ajukan calon pelanggan baru lengkap dengan data & foto KTP untuk disetujui oleh Super User.'
                }
                actionLabel={isSuper ? 'Tambah Pelanggan' : 'Ajukan Pelanggan Baru'}
                onAction={() => {
                  if (isSuper) {
                    setEditingCustomer(null);
                    setShowForm(true);
                  } else {
                    setShowSubmitRequest(true);
                  }
                }}
              />
            ) : (
          <div className="overflow-x-auto">
            <table className={`w-full ${isSuper ? 'min-w-[1040px]' : 'min-w-[920px]'} border-collapse text-left text-sm`}>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Pelanggan</th>
                  {isSuper && <th className="px-4 py-3">Pengelola</th>}
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3 text-right">Tagihan / bln</th>
                  <th className="px-4 py-3">Jatuh Tempo</th>
                  <th className="px-4 py-3">Status ({formatPeriodLabel(period, true)})</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => {
                  const statusMeta = getBillingStatusMeta(c.billingStatus);
                  const pendingDataReq = pendingDataRequestByCustomer.get(c.id);
                  const waUrl = buildWhatsAppUrl(c.phone, buildBillingMessage(c, company));

                  return (
                    <tr key={c.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{c.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          <span className="font-mono">{c.code}</span>
                          {c.phone && ` · ${c.phone}`}
                        </div>
                        {(c.ktpNumber || c.ktpPhotoUrl) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {c.ktpNumber && (
                              <span className="font-mono tabular-nums">KTP: {c.ktpNumber}</span>
                            )}
                            {c.ktpPhotoUrl && (
                              <button
                                type="button"
                                onClick={() => setKtpPreviewCustomer(c)}
                                className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                              >
                                <CreditCard className="h-3 w-3" />
                                Lihat foto KTP
                              </button>
                            )}
                          </div>
                        )}
                        {c.address && (
                          <div className="mt-0.5 max-w-[260px] truncate text-xs text-slate-400">
                            {c.address}
                          </div>
                        )}
                      </td>
                      {isSuper && (
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium text-slate-900">
                            {c.memberId === currentUser.id ? 'Super User (Anda)' : c.memberName}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            @{c.memberUsername}
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{c.packageName}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {c.speedMbps} Mbps
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatRupiah(c.monthlyPrice)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-800 tabular-nums">
                          {formatDate(c.dueDateForPeriod)}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          Setiap tgl {c.dueDay}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className={`text-xs font-semibold ${statusMeta.textClass}`}>
                          {statusMeta.label}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          Jaringan: {c.networkStatus === 'aktif' ? 'Aktif' : 'Diputus'}
                          {c.pendingRequest && (
                            <span className="text-amber-700">
                              {' '}· Pengajuan {c.pendingRequest.type} menunggu ACC
                            </span>
                          )}
                        </div>
                        {pendingDataReq && (
                          <div className="mt-0.5 text-[11px] font-medium text-amber-700">
                            Pengajuan {pendingDataReq.requestType === 'hapus' ? 'hapus data' : 'perubahan data'} menunggu ACC
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {c.paymentForPeriod ? (
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(c.paymentForPeriod)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                              title="Lihat & Cetak Nota"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              Nota
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPayingCustomer(c)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              Bayar
                            </button>
                          )}

                          {c.networkStatus === 'aktif' ? (
                            <button
                              type="button"
                              disabled={!isSuper && Boolean(c.pendingRequest)}
                              onClick={() => setRequestCustomer({ customer: c, type: 'putus' })}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-45 whitespace-nowrap"
                              title={isSuper ? 'Putuskan Jaringan' : 'Ajukan Pemutusan ke Super User'}
                            >
                              <WifiOff className="h-3.5 w-3.5" />
                              {isSuper ? 'Putus' : 'Ajukan Putus'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!isSuper && Boolean(c.pendingRequest)}
                              onClick={() => setRequestCustomer({ customer: c, type: 'sambung' })}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-45 whitespace-nowrap"
                              title={isSuper ? 'Sambungkan Kembali' : 'Ajukan Sambung Kembali ke Super User'}
                            >
                              <Wifi className="h-3.5 w-3.5" />
                              {isSuper ? 'Sambung' : 'Ajukan Sambung'}
                            </button>
                          )}

                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-emerald-700 transition-colors hover:bg-emerald-50"
                              title="Kirim info tagihan ke WhatsApp"
                              aria-label={`Kirim WhatsApp ke ${c.name}`}
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}

                          {isSuper ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCustomer(c);
                                  setShowForm(true);
                                }}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                                title="Edit pelanggan"
                                aria-label={`Edit ${c.name}`}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeletingCustomer(c)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                title="Hapus pelanggan"
                                aria-label={`Hapus ${c.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(pendingDataReq)}
                                onClick={() => setRequestEditCustomer(c)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-amber-200 bg-white text-amber-700 transition-colors hover:bg-amber-50 disabled:opacity-40"
                                title={
                                  pendingDataReq
                                    ? 'Pengajuan perubahan/hapus sedang menunggu ACC Super User'
                                    : 'Ajukan perubahan data ke Super User'
                                }
                                aria-label={`Ajukan ubah ${c.name}`}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={Boolean(pendingDataReq)}
                                onClick={() => setRequestDeleteCustomer(c)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 bg-white text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-40"
                                title={
                                  pendingDataReq
                                    ? 'Pengajuan perubahan/hapus sedang menunggu ACC Super User'
                                    : 'Ajukan hapus pelanggan ke Super User'
                                }
                                aria-label={`Ajukan hapus ${c.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
            )}
          </div>
        </>
      )}

      {/* Submit new customer request modal (for Member) */}
      {showSubmitRequest && (
        <SubmitCustomerRequestModal
          packages={packages}
          onClose={() => setShowSubmitRequest(false)}
          onSubmitted={() => {
            setShowSubmitRequest(false);
            setSubTab('requests');
            onNotify('success', 'Pengajuan pelanggan baru berhasil dikirim ke Super User.');
            loadRequests();
            onDataChanged();
          }}
        />
      )}

      {/* KTP Photo Preview Modal */}
      {ktpPreviewCustomer && ktpPreviewCustomer.ktpPhotoUrl && (
        <Modal
          title="Foto KTP Pelanggan"
          subtitle={`${ktpPreviewCustomer.name} (${ktpPreviewCustomer.code})${ktpPreviewCustomer.ktpNumber ? ` · No. KTP: ${ktpPreviewCustomer.ktpNumber}` : ''}`}
          onClose={() => setKtpPreviewCustomer(null)}
          maxWidthClass="max-w-lg"
        >
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
            <ProofImage
              url={ktpPreviewCustomer.ktpPhotoUrl}
              alt={`Foto KTP ${ktpPreviewCustomer.name}`}
              className="max-h-[70vh] w-full rounded object-contain"
            />
          </div>
        </Modal>
      )}

      {/* Add/Edit customer modal */}
      {showForm && (
        <CustomerFormModal
          currentUser={currentUser}
          packages={packages}
          members={members}
          customer={editingCustomer}
          onClose={() => {
            setShowForm(false);
            setEditingCustomer(null);
          }}
          onSaved={() => {
            setShowForm(false);
            setEditingCustomer(null);
            onNotify(
              'success',
              editingCustomer ? 'Data pelanggan berhasil diperbarui.' : 'Pelanggan baru berhasil ditambahkan.'
            );
            loadCustomers();
            onDataChanged();
          }}
        />
      )}

      {/* Pay customer modal */}
      {payingCustomer && (
        <PaymentFormModal
          customers={customers}
          initialCustomer={payingCustomer}
          defaultPeriod={period}
          company={company}
          onClose={() => setPayingCustomer(null)}
          onSaved={(createdPayment) => {
            setPayingCustomer(null);
            setReceiptPayment(createdPayment);
            onNotify('success', `Pembayaran ${createdPayment.customerName} tersimpan.`);
            loadCustomers();
            onDataChanged();
          }}
        />
      )}

      {/* Receipt modal */}
      {receiptPayment && (
        <ReceiptModal
          payment={receiptPayment}
          company={company}
          onClose={() => setReceiptPayment(null)}
        />
      )}

      {/* Network request / direct action modal */}
      {requestCustomer && (
        <NetworkActionModal
          isSuper={isSuper}
          customer={requestCustomer.customer}
          type={requestCustomer.type}
          onClose={() => setRequestCustomer(null)}
          onDone={(msg) => {
            setRequestCustomer(null);
            onNotify('success', msg);
            loadCustomers();
            onDataChanged();
          }}
        />
      )}

      {/* Submit edit customer request modal (for Member) */}
      {requestEditCustomer && (
        <SubmitCustomerEditRequestModal
          customer={requestEditCustomer}
          packages={packages}
          onClose={() => setRequestEditCustomer(null)}
          onSubmitted={() => {
            setRequestEditCustomer(null);
            setSubTab('requests');
            onNotify('success', 'Pengajuan perubahan data berhasil dikirim ke Super User.');
            loadRequests();
            onDataChanged();
          }}
        />
      )}

      {/* Submit delete customer request modal (for Member) */}
      {requestDeleteCustomer && (
        <SubmitCustomerDeleteRequestModal
          customer={requestDeleteCustomer}
          onClose={() => setRequestDeleteCustomer(null)}
          onSubmitted={() => {
            setRequestDeleteCustomer(null);
            setSubTab('requests');
            onNotify('success', 'Pengajuan hapus pelanggan berhasil dikirim ke Super User.');
            loadRequests();
            onDataChanged();
          }}
        />
      )}

      {/* Confirm delete (Super User only) */}
      {isSuper && deletingCustomer && (
        <ConfirmDialog
          title="Hapus Data Pelanggan"
          message={`Hapus pelanggan "${deletingCustomer.name}" (${deletingCustomer.code}) beserta seluruh riwayat pembayaran dan log jaringannya? Tindakan ini tidak dapat dibatalkan.`}
          confirmLabel="Hapus Pelanggan"
          busy={deleteBusy}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeletingCustomer(null)}
        />
      )}
    </div>
  );
}

function CustomerFormModal({
  currentUser,
  packages,
  members,
  customer,
  onClose,
  onSaved,
}: {
  currentUser: UserPublic;
  packages: WifiPackage[];
  members: UserPublic[];
  customer: CustomerView | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isSuper = currentUser.role === 'super_user';
  const activePackages = packages.filter((p) => p.isActive || p.id === customer?.packageId);

  const [name, setName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [ktpNumber, setKtpNumber] = useState(customer?.ktpNumber || '');
  const [ktpPhotoDataUrl, setKtpPhotoDataUrl] = useState<string | null>(null);
  const [removeKtpPhoto, setRemoveKtpPhoto] = useState(false);
  const [ktpReading, setKtpReading] = useState(false);
  const [address, setAddress] = useState(customer?.address || '');
  const [packageId, setPackageId] = useState(customer?.packageId || activePackages[0]?.id || '');
  const [dueDay, setDueDay] = useState(String(customer?.dueDay || 10));
  const [installedAt, setInstalledAt] = useState(
    customer?.installedAt || new Date().toISOString().slice(0, 10)
  );
  const [memberId, setMemberId] = useState(customer?.memberId || currentUser.id);
  const [notes, setNotes] = useState(customer?.notes || '');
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
    const cleanedKtp = ktpNumber.replace(/\D/g, '');
    if (cleanedKtp && cleanedKtp.length !== 16) {
      setError('Nomor KTP harus terdiri dari 16 digit angka (atau kosongkan jika belum ada).');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        ktpNumber: cleanedKtp,
        ...(ktpPhotoDataUrl ? { ktpPhotoDataUrl } : {}),
        ...(removeKtpPhoto ? { removeKtpPhoto: true } : {}),
        address: address.trim(),
        packageId,
        dueDay: Number(dueDay),
        installedAt,
        notes: notes.trim(),
        ...(isSuper ? { memberId } : {}),
      };
      if (customer) {
        await apiRequest(`/api/customers/${customer.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/customers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pelanggan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={customer ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
      subtitle={customer ? `Kode: ${customer.code}` : 'Kode pelanggan akan dibuat otomatis oleh sistem.'}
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
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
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
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            No. KTP (16 digit)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={16}
            value={ktpNumber}
            onChange={(e) => setKtpNumber(e.target.value.replace(/\D/g, '').slice(0, 16))}
            placeholder="3201xxxxxxxxxxxx"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Foto KTP (JPG/PNG/WebP, maks. 5 MB)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50">
              {ktpReading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {ktpPhotoDataUrl || (customer?.ktpPhotoUrl && !removeKtpPhoto) ? 'Ganti Foto KTP' : 'Upload Foto KTP'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleKtpFileChange}
                className="hidden"
                disabled={ktpReading}
              />
            </label>
            {(ktpPhotoDataUrl || (customer?.ktpPhotoUrl && !removeKtpPhoto)) && (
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
              <img src={ktpPhotoDataUrl} alt="Pratinjau KTP" className="max-h-40 w-full rounded object-contain" />
            </div>
          )}
          {!ktpPhotoDataUrl && customer?.ktpPhotoUrl && !removeKtpPhoto && (
            <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
              <ProofImage
                url={customer.ktpPhotoUrl}
                alt={`Foto KTP ${customer.name}`}
                className="max-h-40 w-full rounded object-contain"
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
            placeholder="Jl. Mawar No. 12, RT 03/02"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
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
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Tanggal Jatuh Tempo (1–28)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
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
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
            />
          </div>
          {isSuper && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Akun Pengelola</label>
              <SearchableSelect
                value={memberId}
                onChange={setMemberId}
                placeholder="Pilih akun pengelola..."
                searchPlaceholder="Cari nama atau username..."
                options={[
                  {
                    value: currentUser.id,
                    label: `Super User — ${currentUser.fullName} (Saya)`,
                    sublabel: `@${currentUser.username} · Pelanggan langsung milik Super User`,
                    keywords: 'super user saya sendiri pemilik',
                  },
                  ...members.map((m) => ({
                    value: m.id,
                    label: m.fullName,
                    sublabel: `@${m.username} · Member`,
                    keywords: `${m.fullName} ${m.username} ${m.phone || ''}`,
                  })),
                ]}
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Catatan (opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: ODP-03, tiang dekat mushola"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {customer ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NetworkActionModal({
  isSuper,
  customer,
  type,
  onClose,
  onDone,
}: {
  isSuper: boolean;
  customer: CustomerView;
  type: 'putus' | 'sambung';
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [reason, setReason] = useState(
    type === 'putus'
      ? 'Pembayaran menunggak melewati jatuh tempo.'
      : 'Pelanggan sudah melunasi tagihan.'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!reason.trim()) {
      setError('Alasan atau catatan wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      if (isSuper) {
        await apiRequest(`/api/customers/${customer.id}/network-status`, {
          method: 'POST',
          body: JSON.stringify({ action: type, note: reason.trim() }),
        });
        onDone(
          type === 'putus'
            ? `Jaringan ${customer.name} telah diputus dan pemberitahuan dikirim.`
            : `Jaringan ${customer.name} telah disambungkan kembali dan pemberitahuan dikirim.`
        );
      } else {
        await apiRequest('/api/network-requests', {
          method: 'POST',
          body: JSON.stringify({
            customerId: customer.id,
            type,
            reason: reason.trim(),
          }),
        });
        onDone(
          type === 'putus'
            ? `Pengajuan pemutusan ${customer.name} berhasil dikirim ke Super User.`
            : `Pengajuan sambung kembali ${customer.name} berhasil dikirim ke Super User.`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memproses permintaan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={
        isSuper
          ? type === 'putus'
            ? 'Putuskan Jaringan Pelanggan'
            : 'Sambungkan Kembali Jaringan'
          : type === 'putus'
          ? 'Ajukan Pemutusan Jaringan'
          : 'Ajukan Sambung Kembali'
      }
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
        <p className="text-xs leading-relaxed text-slate-600">
          {isSuper
            ? type === 'putus'
              ? 'Status jaringan akan langsung berubah menjadi Diputus, dicatat pada riwayat log, dan Member pemilik pelanggan menerima notifikasi.'
              : 'Status jaringan akan langsung aktif kembali, dicatat pada riwayat log, dan Member pemilik pelanggan menerima notifikasi.'
            : type === 'putus'
            ? 'Pengajuan ini akan dikirim ke Super User untuk di-ACC atau ditolak. Anda akan menerima pemberitahuan saat diproses.'
            : 'Pengajuan sambung kembali akan dikirim ke Super User untuk di-ACC setelah pembayaran diterima.'}
        </p>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            {isSuper ? 'Catatan Tindakan' : 'Alasan Pengajuan'}
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            required
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-60 whitespace-nowrap ${
              type === 'putus'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSuper
              ? type === 'putus'
                ? 'Putuskan Sekarang'
                : 'Sambungkan Sekarang'
              : 'Kirim Pengajuan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
