import React, { useMemo, useState } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import { apiRequest, readFileAsDataUrl } from '../lib/api';
import { formatRupiah } from '../lib/format';
import type { CompanyProfile, CustomerView, PaymentMethod, PaymentView } from '../types';
import { Modal, SearchableSelect } from './CommonUI';

interface PaymentFormModalProps {
  customers: CustomerView[];
  initialCustomer?: CustomerView | null;
  defaultPeriod: string;
  company: CompanyProfile | null;
  onClose: () => void;
  onSaved: (payment: PaymentView) => void;
}

export function PaymentFormModal({
  customers,
  initialCustomer,
  defaultPeriod,
  company,
  onClose,
  onSaved,
}: PaymentFormModalProps) {
  const [customerId, setCustomerId] = useState(initialCustomer?.id || customers[0]?.id || '');
  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || initialCustomer || null,
    [customers, customerId, initialCustomer]
  );

  const [period, setPeriod] = useState(defaultPeriod);
  const [amount, setAmount] = useState(String(initialCustomer?.monthlyPrice || selectedCustomer?.monthlyPrice || 150000));
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [proofDataUrl, setProofDataUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleCustomerChange(newId: string) {
    setCustomerId(newId);
    const match = customers.find((c) => c.id === newId);
    if (match) {
      setAmount(String(match.monthlyPrice));
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setProofDataUrl(dataUrl);
      setProofName(file.name);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat foto bukti transfer.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!customerId) {
      setError('Silakan pilih pelanggan.');
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1000) {
      setError('Nominal pembayaran tidak valid.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<PaymentView>('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          period,
          amount: parsedAmount,
          method,
          paidAt: `${paidAt}T12:00:00`,
          notes: notes.trim(),
          proofImageDataUrl: method === 'transfer' ? proofDataUrl : null,
        }),
      });
      onSaved(created);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pembayaran.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="Catat Pembayaran Pelanggan"
      subtitle="Status tagihan periode terpilih otomatis berubah menjadi Lunas."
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
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Pelanggan</label>
          <SearchableSelect
            value={customerId}
            onChange={handleCustomerChange}
            disabled={Boolean(initialCustomer)}
            required
            placeholder="Pilih pelanggan..."
            searchPlaceholder="Cari nama, kode, paket, atau pengelola..."
            emptyMessage="Pelanggan tidak ditemukan."
            options={customers.map((c) => ({
              value: c.id,
              label: `${c.name} (${c.code})`,
              sublabel: `${c.packageName} · ${formatRupiah(c.monthlyPrice)} · ${c.memberName}`,
              keywords: `${c.name} ${c.code} ${c.phone} ${c.ktpNumber || ''} ${c.packageName} ${c.memberName} ${c.memberUsername}`,
            }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Periode Bulan</label>
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Tanggal Bayar</label>
            <input
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Nominal Pembayaran (Rp)</label>
          <input
            type="number"
            min={1000}
            step={500}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Metode Pembayaran</label>
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMethod('transfer')}
              className={`rounded-md py-2 text-xs font-medium transition-colors ${
                method === 'transfer'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Transfer Bank
            </button>
            <button
              type="button"
              onClick={() => setMethod('tunai')}
              className={`rounded-md py-2 text-xs font-medium transition-colors ${
                method === 'tunai'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tunai
            </button>
          </div>
        </div>

        {method === 'transfer' && (
          <div className="space-y-2.5">
            {company && company.bankAccounts.length > 0 && (
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="font-medium text-slate-700">Rekening tujuan:</span>{' '}
                {company.bankAccounts
                  .map((b) => `${b.bankName} ${b.accountNumber} (${b.accountHolder})`)
                  .join(' · ')}
              </div>
            )}

            <label className="block text-xs font-medium text-slate-700">
              Upload Foto Bukti Transfer (JPG/PNG/WebP, maks. 5 MB)
            </label>
            {proofDataUrl ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2 pb-2">
                  <span className="truncate text-xs font-medium text-slate-700">{proofName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setProofDataUrl(null);
                      setProofName('');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
                <img
                  src={proofDataUrl}
                  alt="Pratinjau bukti transfer"
                  className="max-h-48 w-full rounded-md object-contain bg-slate-50"
                />
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40">
                <Upload className="mb-1.5 h-5 w-5 text-emerald-700" />
                <span className="text-xs font-medium text-slate-700">Klik untuk pilih foto bukti transfer</span>
                <span className="mt-0.5 text-[11px] text-slate-500">JPG, PNG, atau WebP hingga 5 MB</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Catatan (opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Transfer via m-banking BCA"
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
            Simpan Pembayaran
          </button>
        </div>
      </form>
    </Modal>
  );
}
