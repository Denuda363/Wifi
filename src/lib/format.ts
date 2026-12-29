import type { BillingStatus, CompanyProfile, CustomerView, PaymentView, RequestStatus } from '../types';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(value) ? value : 0);
}

export function getCurrentPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatPeriodLabel(period: string, short = false): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const date = new Date(year, month, 1);
  return date.toLocaleDateString('id-ID', {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  });
}

export function formatDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '-';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function shiftPeriod(period: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return getCurrentPeriod();
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getBillingStatusMeta(status: BillingStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'lunas':
      return { label: 'Lunas', textClass: 'text-emerald-700' };
    case 'mendekati':
      return { label: 'Mendekati jatuh tempo', textClass: 'text-amber-700' };
    case 'menunggak':
      return { label: 'Menunggak', textClass: 'text-rose-700' };
    case 'diputus':
      return { label: 'Diputus', textClass: 'text-rose-700' };
    default:
      return { label: 'Belum bayar', textClass: 'text-slate-600' };
  }
}

export function getRequestStatusMeta(status: RequestStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'disetujui':
      return { label: 'Disetujui', textClass: 'text-emerald-700' };
    case 'ditolak':
      return { label: 'Ditolak', textClass: 'text-rose-700' };
    default:
      return { label: 'Menunggu ACC', textClass: 'text-amber-700' };
  }
}

export function normalizeWaPhone(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWaPhone(phone);
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildBillingMessage(customer: CustomerView, company: CompanyProfile | null): string {
  const companyName = company?.name || 'Layanan WiFi';
  const bankInfo =
    company && company.bankAccounts.length > 0
      ? `\n\nTransfer ke:\n${company.bankAccounts
          .map((b) => `- ${b.bankName}: ${b.accountNumber} a.n. ${b.accountHolder}`)
          .join('\n')}`
      : '';

  if (customer.networkStatus === 'diputus') {
    return (
      `Halo ${customer.name},\n\n` +
      `Kami dari ${companyName} menginformasikan bahwa layanan WiFi Anda saat ini sedang *DIPUTUS* sementara.\n` +
      `Paket: ${customer.packageName} (${customer.speedMbps} Mbps)\n` +
      `Tagihan: ${formatRupiah(customer.monthlyPrice)} / bulan${bankInfo}\n\n` +
      `Silakan konfirmasi jika sudah melakukan pembayaran agar jaringan dapat segera disambungkan kembali. Terima kasih.`
    );
  }

  return (
    `Halo ${customer.name},\n\n` +
    `Pengingat tagihan WiFi ${companyName} periode *${formatPeriodLabel(customer.period)}*:\n` +
    `Kode Pelanggan: ${customer.code}\n` +
    `Paket: ${customer.packageName} (${customer.speedMbps} Mbps)\n` +
    `Nominal: ${formatRupiah(customer.monthlyPrice)}\n` +
    `Jatuh Tempo: ${formatDate(customer.dueDateForPeriod)}${bankInfo}\n\n` +
    `Mohon kirimkan bukti transfer setelah pembayaran. Terima kasih.`
  );
}

export function buildNetworkNoticeMessage(
  customerName: string,
  phone: string,
  action: 'putus' | 'sambung',
  company: CompanyProfile | null,
  note?: string
): string {
  const companyName = company?.name || 'Layanan WiFi';
  const noteLine = note?.trim() ? `\nCatatan: ${note.trim()}` : '';
  const body =
    action === 'putus'
      ? `Halo ${customerName},\n\nKami dari ${companyName} menginformasikan bahwa jaringan WiFi Anda telah *DIPUTUS* sementara.${noteLine}\n\nUntuk penyambungan kembali, silakan selesaikan pembayaran dan hubungi petugas kami. Terima kasih.`
      : `Halo ${customerName},\n\nKabar baik! Jaringan WiFi Anda di ${companyName} telah *DISAMBUNGKAN KEMBALI* dan aktif normal.${noteLine}\n\nJika koneksi belum muncul, silakan restart router Anda. Terima kasih.`;
  return buildWhatsAppUrl(phone, body);
}

export function buildReceiptWaUrl(payment: PaymentView, company: CompanyProfile | null): string {
  const companyName = company?.name || 'Layanan WiFi';
  const msg =
    `Halo ${payment.customerName},\n\n` +
    `Terima kasih! Pembayaran WiFi *${companyName}* telah kami terima.\n` +
    `No. Nota: ${payment.receiptNumber}\n` +
    `Periode: ${formatPeriodLabel(payment.period)}\n` +
    `Paket: ${payment.packageName}\n` +
    `Nominal: ${formatRupiah(payment.amount)} (${payment.method === 'transfer' ? 'Transfer' : 'Tunai'})\n` +
    `Tanggal Bayar: ${formatDate(payment.paidAt)}\n\n` +
    `${company?.receiptFooter || 'Terima kasih atas kepercayaan Anda.'}`;
  return buildWhatsAppUrl(payment.customerPhone, msg);
}
