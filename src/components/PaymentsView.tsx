import React, { useCallback, useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Receipt,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  buildReceiptWaUrl,
  formatDate,
  formatPeriodLabel,
  formatRupiah,
} from '../lib/format';
import type { CompanyProfile, CustomerView, PaymentView, UserPublic } from '../types';
import { ConfirmDialog, EmptyState, Modal, ProofImage, TableSkeleton } from './CommonUI';
import { PaymentFormModal } from './PaymentFormModal';
import { ReceiptModal } from './ReceiptModal';

interface PaymentsViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  period: string;
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function PaymentsView({
  currentUser,
  company,
  period,
  onDataChanged,
  onNotify,
}: PaymentsViewProps) {
  const isSuper = currentUser.role === 'super_user';

  const [payments, setPayments] = useState<PaymentView[]>([]);
  const [customers, setCustomers] = useState<CustomerView[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterAllPeriods, setFilterAllPeriods] = useState(true);
  const [methodFilter, setMethodFilter] = useState<'all' | 'transfer' | 'tunai'>('all');
  const [search, setSearch] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentView | null>(null);
  const [proofPayment, setProofPayment] = useState<PaymentView | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<PaymentView | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (!filterAllPeriods) qs.set('period', period);
      if (methodFilter !== 'all') qs.set('method', methodFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [payList, custList] = await Promise.all([
        apiRequest<PaymentView[]>(`/api/payments?${qs.toString()}`),
        apiRequest<CustomerView[]>(`/api/customers?period=${encodeURIComponent(period)}`),
      ]);
      setPayments(payList);
      setCustomers(custList);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat riwayat pembayaran.');
    } finally {
      setLoading(false);
    }
  }, [filterAllPeriods, period, methodFilter, search, onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadData, 120);
    return () => clearTimeout(timer);
  }, [loadData]);

  const totalAmount = payments.reduce((sum, p) => sum + p.amount, 0);

  async function handleDelete() {
    if (!deletingPayment) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/payments/${deletingPayment.id}`, { method: 'DELETE' });
      onNotify('success', `Nota ${deletingPayment.receiptNumber} berhasil dihapus.`);
      setDeletingPayment(null);
      loadData();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus pembayaran.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari no. nota atau pelanggan..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setFilterAllPeriods(true)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterAllPeriods ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Bulan
              </button>
              <button
                type="button"
                onClick={() => setFilterAllPeriods(false)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  !filterAllPeriods ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {formatPeriodLabel(period, true)}
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['all', 'transfer', 'tunai'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethodFilter(m)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    methodFilter === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m === 'all' ? 'Semua Metode' : m === 'transfer' ? 'Transfer' : 'Tunai'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            disabled={customers.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Catat Pembayaran
          </button>
        </div>

        <div className="flex items-center gap-4 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums">
          <span>
            {payments.length} transaksi
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Total: <strong className="font-mono font-semibold text-slate-900">{formatRupiah(totalAmount)}</strong>
          </span>
        </div>
      </div>

      {/* Payments table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="Belum ada riwayat pembayaran"
            description="Catat pembayaran tunai atau transfer pelanggan lengkap dengan upload bukti transfer."
            actionLabel={customers.length > 0 ? 'Catat Pembayaran' : undefined}
            onAction={customers.length > 0 ? () => setShowAdd(true) : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">No. Nota & Tanggal</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Metode & Bukti</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const waUrl = buildReceiptWaUrl(p, company);
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {p.receiptNumber}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {formatDate(p.paidAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{p.customerName}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {p.customerCode} · {p.packageName}
                        </div>
                        {isSuper && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Pengelola:{' '}
                            <span className="font-medium text-slate-700">
                              {p.memberId === currentUser.id ? 'Super User (Anda)' : p.memberName}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 tabular-nums">
                        {formatPeriodLabel(p.period)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-800">
                          {p.method === 'transfer' ? 'Transfer Bank' : 'Tunai'}
                        </div>
                        {p.proofUrl ? (
                          <button
                            type="button"
                            onClick={() => setProofPayment(p)}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                          >
                            <ImageIcon className="h-3 w-3" />
                            Lihat foto bukti
                          </button>
                        ) : p.method === 'transfer' ? (
                          <span className="mt-0.5 block text-xs text-slate-400">Tanpa foto</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {formatRupiah(p.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(p)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Cetak Nota
                          </button>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50"
                              title="Kirim nota via WhatsApp"
                              aria-label={`Kirim nota WhatsApp ke ${p.customerName}`}
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeletingPayment(p)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            title="Hapus pembayaran"
                            aria-label={`Hapus nota ${p.receiptNumber}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      {showAdd && (
        <PaymentFormModal
          customers={customers}
          defaultPeriod={period}
          company={company}
          onClose={() => setShowAdd(false)}
          onSaved={(created) => {
            setShowAdd(false);
            setReceiptPayment(created);
            onNotify('success', `Pembayaran ${created.receiptNumber} berhasil dicatat.`);
            loadData();
            onDataChanged();
          }}
        />
      )}

      {receiptPayment && (
        <ReceiptModal
          payment={receiptPayment}
          company={company}
          onClose={() => setReceiptPayment(null)}
        />
      )}

      {proofPayment && proofPayment.proofUrl && (
        <Modal
          title="Foto Bukti Transfer"
          subtitle={`${proofPayment.receiptNumber} · ${proofPayment.customerName} · ${formatRupiah(proofPayment.amount)}`}
          onClose={() => setProofPayment(null)}
          maxWidthClass="max-w-lg"
        >
          <ProofImage
            url={proofPayment.proofUrl}
            alt={`Bukti transfer ${proofPayment.receiptNumber}`}
          />
          {proofPayment.notes && (
            <p className="mt-3 text-xs text-slate-600">Catatan: {proofPayment.notes}</p>
          )}
        </Modal>
      )}

      {deletingPayment && (
        <ConfirmDialog
          title="Hapus Riwayat Pembayaran"
          message={`Hapus nota ${deletingPayment.receiptNumber} (${deletingPayment.customerName}, ${formatRupiah(deletingPayment.amount)})? Status tagihan bulan ${formatPeriodLabel(deletingPayment.period)} akan kembali belum lunas.`}
          confirmLabel="Hapus Nota"
          busy={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeletingPayment(null)}
        />
      )}
    </div>
  );
}
