import React, { useState } from 'react';
import { Printer, MessageCircle, Image as ImageIcon, Wifi } from 'lucide-react';
import { buildReceiptWaUrl, formatDate, formatPeriodLabel, formatRupiah } from '../lib/format';
import type { CompanyProfile, PaymentView } from '../types';
import { Modal, ProofImage } from './CommonUI';

interface ReceiptModalProps {
  payment: PaymentView;
  company: CompanyProfile | null;
  onClose: () => void;
}

export function ReceiptModal({ payment, company, onClose }: ReceiptModalProps) {
  const [showProof, setShowProof] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const waUrl = buildReceiptWaUrl(payment, company);

  return (
    <>
      <Modal
        title="Nota Pembayaran WiFi"
        subtitle={`No. ${payment.receiptNumber}`}
        onClose={onClose}
        maxWidthClass="max-w-xl"
        headerRight={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Nota
          </button>
        }
      >
        <div className="rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0">
          {/* Kop perusahaan */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-start gap-3">
              {company?.logoUrl && !logoFailed ? (
                <img
                  src={company.logoUrl}
                  alt={company.name}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-12 w-12 rounded-lg border border-slate-200 object-contain p-1"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Wifi className="h-6 w-6" />
                </div>
              )}
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {company?.name || 'NetKelola WiFi'}
                </h3>
                {company?.tagline && (
                  <p className="text-xs text-slate-500">{company.tagline}</p>
                )}
                {(company?.address || company?.phone) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {[company.address, company.phone].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-medium text-slate-500">LUNAS</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                {payment.receiptNumber}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {formatDate(payment.paidAt)}
              </div>
            </div>
          </div>

          {/* Info pelanggan */}
          <div className="grid grid-cols-1 gap-4 border-b border-slate-100 py-4 sm:grid-cols-2">
            <div>
              <div className="text-xs text-slate-500">Pelanggan</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                {payment.customerName}
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                {payment.customerCode}
                {payment.customerPhone ? ` · ${payment.customerPhone}` : ''}
              </div>
              {payment.customerAddress && (
                <div className="mt-0.5 text-xs text-slate-500">{payment.customerAddress}</div>
              )}
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-slate-500">Metode & Petugas</div>
              <div className="mt-0.5 text-sm font-medium text-slate-900">
                {payment.method === 'transfer' ? 'Transfer Bank' : 'Tunai'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Dicatat oleh {payment.recordedByName}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Unit/Member: {payment.memberName}
              </div>
            </div>
          </div>

          {/* Rincian pembayaran */}
          <table className="w-full border-collapse py-3">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <th className="py-2.5">Keterangan Layanan</th>
                <th className="py-2.5 text-right">Periode</th>
                <th className="py-2.5 text-right">Jumlah</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100 text-sm">
                <td className="py-3">
                  <div className="font-medium text-slate-900">{payment.packageName}</div>
                  {payment.speedMbps > 0 && (
                    <div className="text-xs text-slate-500">Kecepatan hingga {payment.speedMbps} Mbps</div>
                  )}
                </td>
                <td className="py-3 text-right text-slate-700 tabular-nums">
                  {formatPeriodLabel(payment.period)}
                </td>
                <td className="py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                  {formatRupiah(payment.amount)}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2} className="pt-3 text-sm font-semibold text-slate-900">
                  Total Dibayar
                </td>
                <td className="pt-3 text-right font-mono text-base font-bold text-emerald-700 tabular-nums">
                  {formatRupiah(payment.amount)}
                </td>
              </tr>
            </tfoot>
          </table>

          {payment.notes && (
            <div className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              Catatan: {payment.notes}
            </div>
          )}

          {company && company.bankAccounts.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <div className="font-medium text-slate-700">Rekening Pembayaran Resmi</div>
              <div className="mt-1 space-y-0.5">
                {company.bankAccounts.map((b) => (
                  <div key={b.id} className="tabular-nums">
                    {b.bankName} — {b.accountNumber} a.n. {b.accountHolder}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 border-t border-dashed border-slate-200 pt-3 text-center text-xs text-slate-500">
            {company?.receiptFooter || 'Terima kasih atas kepercayaan Anda.'}
          </div>
        </div>

        {/* Non-print quick actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2">
            {payment.proofUrl && (
              <button
                type="button"
                onClick={() => setShowProof(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Lihat Bukti Transfer
              </button>
            )}
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Kirim Nota ke WhatsApp
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      </Modal>

      {showProof && payment.proofUrl && (
        <Modal
          title="Foto Bukti Transfer"
          subtitle={`${payment.receiptNumber} · ${payment.customerName}`}
          onClose={() => setShowProof(false)}
          maxWidthClass="max-w-lg"
        >
          <ProofImage url={payment.proofUrl} alt={`Bukti transfer ${payment.receiptNumber}`} />
        </Modal>
      )}
    </>
  );
}
