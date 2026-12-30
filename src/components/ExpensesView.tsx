import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, downloadProtectedCsv, readFileAsDataUrl } from '../lib/api';
import { formatDate, formatPeriodLabel, formatRupiah, getCurrentPeriod, shiftPeriod } from '../lib/format';
import type { AccountType, ChartOfAccountItem, ExpenseView, PaymentMethod } from '../types';
import { ConfirmDialog, EmptyState, Modal, ProofImage, SearchableSelect, TableSkeleton } from './CommonUI';

interface ExpensesViewProps {
  period: string;
  onChangePeriod: (next: string) => void;
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  aset: 'Aset / Kas',
  pendapatan: 'Pendapatan',
  hpp: 'HPP / Beban Pokok',
  beban: 'Beban Operasional',
  pajak: 'Pajak & Perizinan',
};

const UNIT_PRESETS = ['unit', 'bulan', 'paket', 'roll', 'meter', 'pcs', 'liter', 'orang', 'set', 'kali'];

interface ExpenseFormModalProps {
  accounts: ChartOfAccountItem[];
  editingExpense?: ExpenseView | null;
  defaultDate?: string;
  onClose: () => void;
  onSaved: (saved: ExpenseView) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function ExpenseFormModal({
  accounts,
  editingExpense = null,
  defaultDate,
  onClose,
  onSaved,
  onNotify,
}: ExpenseFormModalProps) {
  const expenseAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'hpp' || a.type === 'beban' || a.type === 'pajak'),
    [accounts]
  );

  const initialDate =
    editingExpense?.date || defaultDate || new Date().toISOString().slice(0, 10);

  const [date, setDate] = useState(initialDate);
  const [accountCode, setAccountCode] = useState(
    editingExpense?.accountCode || expenseAccounts[0]?.code || '5101'
  );
  const [title, setTitle] = useState(editingExpense?.title || '');
  const [vendor, setVendor] = useState(editingExpense?.vendor || '');
  const [quantity, setQuantity] = useState(
    editingExpense ? String(editingExpense.quantity) : '1'
  );
  const [unit, setUnit] = useState(editingExpense?.unit || 'unit');
  const [unitPrice, setUnitPrice] = useState(
    editingExpense ? String(editingExpense.unitPrice) : ''
  );
  const [taxAmount, setTaxAmount] = useState(
    editingExpense ? String(editingExpense.taxAmount || 0) : '0'
  );
  const [method, setMethod] = useState<PaymentMethod>(editingExpense?.method || 'transfer');
  const [referenceNumber, setReferenceNumber] = useState(editingExpense?.referenceNumber || '');
  const [notes, setNotes] = useState(editingExpense?.notes || '');
  const [receiptPhotoDataUrl, setReceiptPhotoDataUrl] = useState<string | null>(null);
  const [removeReceiptPhoto, setRemoveReceiptPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingExpense && expenseAccounts.length > 0 && !expenseAccounts.some((a) => a.code === accountCode)) {
      setAccountCode(expenseAccounts[0].code);
    }
  }, [expenseAccounts, editingExpense, accountCode]);

  const qtyNum = Math.max(0.01, Number(quantity.replace(',', '.')) || 0);
  const unitPriceNum = Math.max(0, Math.round(Number(unitPrice) || 0));
  const taxNum = Math.max(0, Math.round(Number(taxAmount) || 0));
  const subtotalNum = Math.round(qtyNum * unitPriceNum);
  const totalNum = subtotalNum + taxNum;

  const accountOptions = useMemo(
    () =>
      expenseAccounts.map((acc) => ({
        value: acc.code,
        label: `${acc.code} — ${acc.name}`,
        sublabel: `${ACCOUNT_TYPE_LABELS[acc.type]} · ${acc.description}`,
        keywords: `${acc.code} ${acc.name} ${acc.type} ${ACCOUNT_TYPE_LABELS[acc.type]}`,
      })),
    [expenseAccounts]
  );

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setReceiptPhotoDataUrl(dataUrl);
      setRemoveReceiptPhoto(false);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file foto nota.');
    }
  }

  function applyPpn11() {
    if (subtotalNum <= 0) return;
    setTaxAmount(String(Math.round(subtotalNum * 0.11)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!accountCode) {
      setError('Pilih kategori akun beban terlebih dahulu.');
      return;
    }
    if (!title.trim()) {
      setError('Deskripsi pengeluaran wajib diisi.');
      return;
    }
    if (totalNum < 100) {
      setError('Nominal total pengeluaran minimal Rp 100.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        date,
        accountCode,
        title: title.trim(),
        vendor: vendor.trim(),
        quantity: Number(qtyNum.toFixed(2)),
        unit: unit.trim() || 'unit',
        unitPrice: unitPriceNum,
        subtotal: subtotalNum,
        taxAmount: taxNum,
        method,
        referenceNumber: referenceNumber.trim(),
        notes: notes.trim(),
        ...(receiptPhotoDataUrl ? { receiptPhotoDataUrl } : {}),
        ...(removeReceiptPhoto ? { removeReceiptPhoto: true } : {}),
      };

      const saved = editingExpense
        ? await apiRequest<ExpenseView>(`/api/expenses/${editingExpense.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<ExpenseView>('/api/expenses', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      onNotify(
        'success',
        editingExpense
          ? `Pengeluaran ${saved.voucherNumber} berhasil diperbarui.`
          : `Pengeluaran ${saved.voucherNumber} berhasil dicatat.`
      );
      onSaved(saved);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran.');
    } finally {
      setSubmitting(false);
    }
  }

  const hasExistingPhoto = Boolean(editingExpense?.receiptPhotoUrl) && !removeReceiptPhoto && !receiptPhotoDataUrl;

  return (
    <Modal
      title={editingExpense ? `Edit Pengeluaran · ${editingExpense.voucherNumber}` : 'Catat Pengeluaran Usaha'}
      subtitle="Data ini otomatis masuk ke Jurnal Umum, Buku Besar, Arus Kas, dan Laporan Laba Rugi."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Tanggal Transaksi <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Metode Pembayaran <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(['transfer', 'tunai'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                    method === m
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m === 'transfer' ? 'Transfer / Bank' : 'Kas Tunai'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Kategori / Akun Beban (Chart of Accounts) <span className="text-rose-500">*</span>
          </label>
          <SearchableSelect
            value={accountCode}
            onChange={setAccountCode}
            options={accountOptions}
            placeholder="Pilih akun beban..."
            searchPlaceholder="Cari kode atau nama akun beban..."
            emptyMessage="Akun beban tidak ditemukan."
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Deskripsi / Keperluan <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="cth: Pembelian kabel dropcore 1000m"
              maxLength={160}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Pemasok / Vendor / Penerima
            </label>
            <input
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="cth: PT Telkom / Toko Jaringan"
              maxLength={100}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Detail Perhitungan Biaya */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">Rincian Nominal</span>
            <button
              type="button"
              onClick={applyPpn11}
              className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap"
            >
              Hitung PPN 11% otomatis
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Qty</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Satuan</label>
              <input
                type="text"
                list="expense-unit-presets"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="unit"
                maxLength={24}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <datalist id="expense-unit-presets">
                {UNIT_PRESETS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Harga Satuan (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0"
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Pajak / PPN (Rp)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
            <div className="flex items-center gap-4 text-slate-600">
              <span>
                Subtotal:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(subtotalNum)}
                </strong>
              </span>
              <span>
                Pajak:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(taxNum)}
                </strong>
              </span>
            </div>
            <div className="text-sm font-semibold text-emerald-800">
              Total:{' '}
              <span className="font-mono tabular-nums text-base">{formatRupiah(totalNum)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              No. Referensi / Faktur / Invoice
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="cth: INV-2026-0091"
              maxLength={80}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Catatan Tambahan
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Keterangan lokasi, teknisi, atau detail lain"
              maxLength={400}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Upload Foto Nota / Struk */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Foto Nota / Struk Pembelian (Opsional)
          </label>
          {receiptPhotoDataUrl ? (
            <div className="relative flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <img
                src={receiptPhotoDataUrl}
                alt="Pratinjau nota"
                className="h-16 w-16 rounded-md border border-slate-200 object-cover"
              />
              <div className="min-w-0 flex-1 text-xs text-slate-600">
                <div className="font-medium text-slate-900">Foto nota siap diunggah</div>
                <div>Akan disimpan aman dan hanya bisa dilihat oleh Super User.</div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptPhotoDataUrl(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                aria-label="Hapus foto baru"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : hasExistingPhoto && editingExpense?.receiptPhotoUrl ? (
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="h-16 w-16 overflow-hidden rounded-md border border-slate-200 bg-white">
                <ProofImage
                  url={editingExpense.receiptPhotoUrl}
                  alt="Foto nota tersimpan"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 text-xs text-slate-600">
                <div className="font-medium text-slate-900">Foto nota sudah terlampir</div>
                <label className="mt-1 inline-block cursor-pointer font-medium text-emerald-700 hover:underline">
                  Ganti foto nota
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFileChange} />
                </label>
              </div>
              <button
                type="button"
                onClick={() => setRemoveReceiptPhoto(true)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap"
              >
                Hapus
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-xs text-slate-600 transition-colors hover:border-emerald-400 hover:bg-emerald-50/40">
              <Upload className="h-4 w-4 text-emerald-600" />
              <span>Unggah foto nota / kuitansi (JPG, PNG, WebP · maks 5 MB)</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFileChange} />
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? 'Menyimpan...' : editingExpense ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ExpensesView({ period, onChangePeriod, onDataChanged, onNotify }: ExpensesViewProps) {
  const [accounts, setAccounts] = useState<ChartOfAccountItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseView[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllPeriods, setShowAllPeriods] = useState(false);
  const [search, setSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | 'transfer' | 'tunai'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseView | null>(null);
  const [previewExpense, setPreviewExpense] = useState<ExpenseView | null>(null);
  const [deleting, setDeleting] = useState<ExpenseView | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (showAllPeriods) {
        qs.set('all', '1');
      } else {
        qs.set('period', period);
      }
      if (accountFilter) qs.set('accountCode', accountFilter);
      if (methodFilter !== 'all') qs.set('method', methodFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [accData, expData] = await Promise.all([
        accounts.length === 0 ? apiRequest<ChartOfAccountItem[]>('/api/accounts') : Promise.resolve(accounts),
        apiRequest<ExpenseView[]>(`/api/expenses?${qs.toString()}`),
      ]);
      if (accounts.length === 0) setAccounts(accData);
      setExpenses(expData);
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data pengeluaran.');
    } finally {
      setLoading(false);
    }
  }, [period, showAllPeriods, accountFilter, methodFilter, search, accounts, onNotify]);

  useEffect(() => {
    const t = setTimeout(loadData, search ? 200 : 0);
    return () => clearTimeout(t);
  }, [loadData, search]);

  const expenseAccountOptions = useMemo(() => {
    const list = accounts.filter((a) => a.type === 'hpp' || a.type === 'beban' || a.type === 'pajak');
    return [
      { value: '', label: 'Semua Akun Beban', sublabel: 'Tampilkan seluruh kategori pengeluaran' },
      ...list.map((a) => ({
        value: a.code,
        label: `${a.code} — ${a.name}`,
        sublabel: ACCOUNT_TYPE_LABELS[a.type],
        keywords: `${a.code} ${a.name} ${a.type}`,
      })),
    ];
  }, [accounts]);

  const stats = useMemo(() => {
    let total = 0;
    let hpp = 0;
    let opex = 0;
    let tax = 0;
    let transfer = 0;
    let tunai = 0;
    for (const e of expenses) {
      total += e.totalAmount;
      if (e.accountType === 'hpp') hpp += e.subtotal;
      else if (e.accountType === 'pajak') tax += e.subtotal;
      else opex += e.subtotal;
      tax += e.taxAmount;
      if (e.method === 'transfer') transfer += e.totalAmount;
      else tunai += e.totalAmount;
    }
    return { total, hpp, opex, tax, transfer, tunai, count: expenses.length };
  }, [expenses]);

  async function handleExportCsv() {
    try {
      const qs = new URLSearchParams();
      if (showAllPeriods) qs.set('all', '1');
      else qs.set('period', period);
      if (accountFilter) qs.set('accountCode', accountFilter);
      if (methodFilter !== 'all') qs.set('method', methodFilter);
      if (search.trim()) qs.set('search', search.trim());
      const label = showAllPeriods ? 'semua' : period;
      await downloadProtectedCsv(`/api/expenses/export?${qs.toString()}`, `pengeluaran-wifi-${label}.csv`);
      onNotify('success', 'File CSV pengeluaran berhasil diunduh.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor CSV pengeluaran.');
    }
  }

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/expenses/${deleting.id}`, { method: 'DELETE' });
      onNotify('success', `Pengeluaran ${deleting.voucherNumber} telah dihapus.`);
      setDeleting(null);
      loadData();
      onDataChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus pengeluaran.');
    } finally {
      setDeleteBusy(false);
    }
  }

  const defaultDateForModal = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (!showAllPeriods && period !== getCurrentPeriod()) {
      return `${period}-01`;
    }
    return today;
  }, [period, showAllPeriods]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Pengeluaran Usaha {showAllPeriods ? '· Semua Periode' : `· ${formatPeriodLabel(period)}`}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Pencatatan biaya operasional, HPP bandwidth, perangkat, gaji, dan pajak usaha WiFi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Pengeluaran
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 min-[420px]:col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Total Pengeluaran</div>
          <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-rose-700">
            {formatRupiah(stats.total)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{stats.count} transaksi tercatat</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">HPP / Beban Pokok</div>
          <div className="mt-1.5 font-mono text-base font-bold tabular-nums text-slate-900">
            {formatRupiah(stats.hpp)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Bandwidth & jaringan</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Beban Operasional</div>
          <div className="mt-1.5 font-mono text-base font-bold tabular-nums text-slate-900">
            {formatRupiah(stats.opex)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Gaji, listrik, perangkat</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Pajak & PPN</div>
          <div className="mt-1.5 font-mono text-base font-bold tabular-nums text-slate-900">
            {formatRupiah(stats.tax)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Akun 5301 & PPN nota</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Transfer / Tunai</div>
          <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
            {formatRupiah(stats.transfer)}
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            Tunai: {formatRupiah(stats.tunai)}
          </div>
        </div>
      </div>

      {/* Filters & Period Control */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setShowAllPeriods(false)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  !showAllPeriods ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => setShowAllPeriods(true)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  showAllPeriods ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Bulan
              </button>
            </div>

            {!showAllPeriods && (
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => onChangePeriod(shiftPeriod(period, -1))}
                  className="p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[126px] px-2 text-center text-xs font-semibold text-slate-900">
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
                  onClick={() => setMethodFilter(m.key)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    methodFilter === m.key
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="w-full sm:w-64">
              <SearchableSelect
                value={accountFilter}
                onChange={setAccountFilter}
                options={expenseAccountOptions}
                placeholder="Semua Akun Beban"
                searchPlaceholder="Cari kode atau nama akun..."
                buttonClassName="py-1.5 text-xs"
              />
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari voucher, deskripsi, vendor..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-5 w-5" />}
            title="Belum ada pengeluaran tercatat"
            description={
              showAllPeriods
                ? 'Catat biaya operasional, pembelian perangkat, bandwidth, atau pajak agar laporan akuntansi lengkap.'
                : `Tidak ada transaksi pengeluaran untuk periode ${formatPeriodLabel(period)}.`
            }
            actionLabel="Catat Pengeluaran Pertama"
            onAction={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Voucher & Tanggal</th>
                  <th className="px-4 py-3">Akun Beban</th>
                  <th className="px-4 py-3">Deskripsi & Pemasok</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">Pajak</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">{exp.voucherNumber}</div>
                      <div className="mt-0.5 text-slate-500">{formatDate(exp.date)}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">
                        <span className="font-mono text-emerald-700">{exp.accountCode}</span> · {exp.accountName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {ACCOUNT_TYPE_LABELS[exp.accountType]}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">{exp.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        {exp.vendor && <span>Pemasok: {exp.vendor}</span>}
                        <span className="font-mono tabular-nums">
                          {exp.quantity} {exp.unit} × {formatRupiah(exp.unitPrice)}
                        </span>
                        {exp.referenceNumber && (
                          <span className="font-mono">Ref: {exp.referenceNumber}</span>
                        )}
                      </div>
                      {exp.notes && (
                        <div className="mt-0.5 text-[11px] text-slate-500">{exp.notes}</div>
                      )}
                      {exp.receiptPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewExpense(exp)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"
                        >
                          <Eye className="h-3 w-3" />
                          Lihat nota
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span className="font-medium text-slate-700">
                        {exp.method === 'transfer' ? 'Transfer' : 'Tunai'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right align-top font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatRupiah(exp.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-right align-top font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {exp.taxAmount > 0 ? formatRupiah(exp.taxAmount) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right align-top font-mono font-bold tabular-nums text-rose-700 whitespace-nowrap">
                      {formatRupiah(exp.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(exp);
                            setFormOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-700"
                          title="Edit pengeluaran"
                          aria-label={`Edit ${exp.voucherNumber}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(exp)}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          title="Hapus pengeluaran"
                          aria-label={`Hapus ${exp.voucherNumber}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-900">
                  <td colSpan={6} className="px-4 py-3 text-right text-xs uppercase tracking-wide text-slate-600">
                    Total Pengeluaran ({stats.count} transaksi)
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-rose-700 whitespace-nowrap">
                    {formatRupiah(stats.total)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <ExpenseFormModal
          accounts={accounts}
          editingExpense={editing}
          defaultDate={defaultDateForModal}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSaved={() => {
            setFormOpen(false);
            setEditing(null);
            loadData();
            onDataChanged();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Preview Foto Nota */}
      {previewExpense && previewExpense.receiptPhotoUrl && (
        <Modal
          title={`Nota Pengeluaran · ${previewExpense.voucherNumber}`}
          subtitle={`${previewExpense.title} · ${formatRupiah(previewExpense.totalAmount)} (${formatDate(previewExpense.date)})`}
          onClose={() => setPreviewExpense(null)}
          maxWidthClass="max-w-xl"
        >
          <ProofImage
            url={previewExpense.receiptPhotoUrl}
            alt={`Nota ${previewExpense.voucherNumber}`}
          />
        </Modal>
      )}

      {/* Confirm Delete */}
      {deleting && (
        <ConfirmDialog
          title="Hapus Transaksi Pengeluaran?"
          message={`Voucher ${deleting.voucherNumber} (${deleting.title}) sebesar ${formatRupiah(deleting.totalAmount)} akan dihapus dari buku kas dan laporan akuntansi.`}
          confirmLabel="Ya, Hapus"
          confirmVariant="danger"
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
