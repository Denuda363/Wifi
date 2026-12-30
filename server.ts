import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as webpush from 'web-push';
import type {
  AccountingMonthlyTrend,
  AccountingReportData,
  ActivityLogCategory,
  ActivityLogItem,
  BankAccount,
  BillingStatus,
  ChartOfAccountItem,
  ChatThreadSummary,
  CompanyProfile,
  CustomerRequestSnapshot,
  CustomerRequestType,
  CustomerRequestView,
  CustomerView,
  DashboardData,
  DevDashboardData,
  DirectMessageItem,
  ErrorLogItem,
  ErrorLogLevel,
  ErrorLogSource,
  ExpenseView,
  IncomeStatementLine,
  JournalEntryGroup,
  JournalLineItem,
  LedgerAccountGroup,
  MemberRankingEntry,
  MemberRankingsResponse,
  MemberReportSummary,
  MemberReportView,
  MonthlyRevenuePoint,
  NetworkLogView,
  NetworkRequestView,
  NetworkStatus,
  NotificationItem,
  PaymentMethod,
  PaymentView,
  ReceivableItem,
  ReportAgingBucket,
  ReportNetworkLogItem,
  ReportNewCustomerItem,
  ReportPackageBreakdownItem,
  ReportPaymentItem,
  ReportPeriodType,
  ReportReceivableItem,
  ReportTimelinePoint,
  RequestStatus,
  RequestType,
  TrialBalanceRow,
  UserPublic,
  UserRole,
  WifiPackage,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'db.json');
const VAULT_KEY_FILE = path.resolve(DATA_DIR, '.vault.key');
const VAPID_KEYS_FILE = path.resolve(DATA_DIR, '.vapid.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface UserRecord {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  passwordSalt: string;
  passwordHash: string;
  passwordEncrypted?: string;
  tokenVersion: number;
  createdAt: string;
}

interface CustomerRecord {
  id: string;
  code: string;
  memberId: string;
  packageId: string;
  name: string;
  phone: string;
  address: string;
  ktpNumber: string;
  ktpPhotoFile: string | null;
  dueDay: number;
  installedAt: string;
  networkStatus: NetworkStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface CustomerRequestRecord {
  id: string;
  requestType?: CustomerRequestType;
  targetCustomerId?: string | null;
  targetCustomerCode?: string | null;
  reason?: string;
  removeKtpPhoto?: boolean;
  previousSnapshot?: CustomerRequestSnapshot | null;
  memberId: string;
  packageId: string;
  name: string;
  phone: string;
  address: string;
  ktpNumber: string;
  ktpPhotoFile: string | null;
  dueDay: number;
  installedAt: string;
  notes: string;
  status: RequestStatus;
  decisionNote: string;
  decidedById: string | null;
  createdCustomerId: string | null;
  createdAt: string;
  decidedAt: string | null;
}

interface MemberReportRecord {
  id: string;
  reportNumber: string;
  memberId: string;
  type: ReportPeriodType;
  periodKey: string;
  label: string;
  note: string;
  status: 'terkirim' | 'dikonfirmasi';
  superUserReply: string;
  confirmedById: string | null;
  summary: MemberReportSummary;
  createdAt: string;
  confirmedAt: string | null;
}

interface PaymentRecord {
  id: string;
  receiptNumber: string;
  customerId: string;
  memberId: string;
  period: string;
  amount: number;
  method: PaymentMethod;
  proofFile: string | null;
  paidAt: string;
  notes: string;
  recordedById: string;
}

interface NetworkRequestRecord {
  id: string;
  customerId: string;
  memberId: string;
  type: RequestType;
  reason: string;
  status: RequestStatus;
  decisionNote: string;
  decidedById: string | null;
  createdAt: string;
  decidedAt: string | null;
}

interface NetworkLogRecord {
  id: string;
  customerId: string;
  memberId: string;
  action: 'putus' | 'sambung';
  actorName: string;
  note: string;
  createdAt: string;
}

interface ExpenseRecord {
  id: string;
  voucherNumber: string;
  date: string;
  period: string;
  accountCode: string;
  title: string;
  vendor: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  method: PaymentMethod;
  referenceNumber: string;
  notes: string;
  receiptPhotoFile: string | null;
  recordedById: string;
  createdAt: string;
  updatedAt: string;
}

const CHART_OF_ACCOUNTS: ChartOfAccountItem[] = [
  { code: '1101', name: 'Kas Tunai', type: 'aset', normalBalance: 'debit', description: 'Uang tunai di kasir/kantor usaha WiFi' },
  { code: '1102', name: 'Kas Bank / Transfer', type: 'aset', normalBalance: 'debit', description: 'Saldo kas masuk & keluar melalui rekening bank' },
  { code: '4101', name: 'Pendapatan Langganan WiFi', type: 'pendapatan', normalBalance: 'kredit', description: 'Pendapatan tagihan bulanan pelanggan internet' },
  { code: '5101', name: 'Beban Bandwidth Upstream', type: 'hpp', normalBalance: 'debit', description: 'Biaya langganan ISP pusat / dedicated bandwidth' },
  { code: '5102', name: 'Sewa Tiang & Tower / BTS', type: 'hpp', normalBalance: 'debit', description: 'Sewa lokasi tiang, tower, atau titik ODP/BTS' },
  { code: '5201', name: 'Gaji Teknisi & Karyawan', type: 'beban', normalBalance: 'debit', description: 'Upah teknisi lapangan, admin, dan operasional' },
  { code: '5202', name: 'Komisi & Bagi Hasil Member', type: 'beban', normalBalance: 'debit', description: 'Insentif atau komisi penagihan akun Member' },
  { code: '5203', name: 'Peralatan, Kabel & ONT', type: 'beban', normalBalance: 'debit', description: 'Pembelian kabel FO/UTP, router, ONT, splitter, konektor' },
  { code: '5204', name: 'Listrik, Air & Utilitas', type: 'beban', normalBalance: 'debit', description: 'Tagihan listrik server, NOC, dan kantor' },
  { code: '5205', name: 'Transportasi & BBM', type: 'beban', normalBalance: 'debit', description: 'Ongkos bensin, servis kendaraan operasional teknisi' },
  { code: '5206', name: 'Promosi & Pemasaran', type: 'beban', normalBalance: 'debit', description: 'Spanduk, brosur, iklan digital, dan promosi area' },
  { code: '5207', name: 'Administrasi & Kantor', type: 'beban', normalBalance: 'debit', description: 'ATK, cetak nota, software, dan kebutuhan kantor' },
  { code: '5208', name: 'Perawatan & Perbaikan Jaringan', type: 'beban', normalBalance: 'debit', description: 'Maintenance rutin, ganti adaptor, splicer, dsb.' },
  { code: '5301', name: 'Pajak & Perizinan', type: 'pajak', normalBalance: 'debit', description: 'PPN pembelian, pajak usaha, dan retribusi izin' },
  { code: '5901', name: 'Beban Operasional Lain-lain', type: 'beban', normalBalance: 'debit', description: 'Pengeluaran lain yang belum masuk kategori utama' },
];

const EXPENSE_ACCOUNT_CODES = new Set(
  CHART_OF_ACCOUNTS.filter((a) => a.type === 'hpp' || a.type === 'beban' || a.type === 'pajak').map((a) => a.code)
);

function getAccountMeta(code: string): ChartOfAccountItem {
  return CHART_OF_ACCOUNTS.find((a) => a.code === code) || CHART_OF_ACCOUNTS[CHART_OF_ACCOUNTS.length - 1];
}

interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent: string;
  isStandalone: boolean;
  createdAt: string;
  updatedAt: string;
}

interface DevAccountRecord {
  username: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
  overridesEnv?: boolean;
}

interface DatabaseSchema {
  version: number;
  counters: {
    customer: number;
    receipt: number;
    report: number;
    expense: number;
  };
  companyProfile: CompanyProfile;
  users: UserRecord[];
  packages: WifiPackage[];
  customers: CustomerRecord[];
  customerRequests: CustomerRequestRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  networkRequests: NetworkRequestRecord[];
  networkLogs: NetworkLogRecord[];
  memberReports: MemberReportRecord[];
  messages: DirectMessageItem[];
  notifications: NotificationItem[];
  pushSubscriptions: PushSubscriptionRecord[];
  devAccount: DevAccountRecord | null;
  activityLogs: ActivityLogItem[];
  errorLogs: ErrorLogItem[];
}

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function createInitialDb(): DatabaseSchema {
  const now = new Date().toISOString();
  return {
    version: 1,
    counters: {
      customer: 1,
      receipt: 1,
      report: 1,
      expense: 1,
    },
    companyProfile: {
      name: 'NetKelola WiFi',
      tagline: 'Koneksi Internet Cepat & Stabil',
      address: '',
      phone: '',
      whatsapp: '',
      receiptFooter: 'Terima kasih telah berlangganan layanan WiFi kami.',
      logoFile: null,
      logoUrl: null,
      bankAccounts: [],
      updatedAt: now,
    },
    users: [],
    packages: [
      {
        id: crypto.randomUUID(),
        name: 'Home 10 Mbps',
        speedMbps: 10,
        price: 150000,
        description: 'Cocok untuk kebutuhan harian dan rumah tangga kecil.',
        isActive: true,
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: 'Family 20 Mbps',
        speedMbps: 20,
        price: 220000,
        description: 'Ideal untuk keluarga, streaming HD, dan belajar online.',
        isActive: true,
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: 'Pro 50 Mbps',
        speedMbps: 50,
        price: 350000,
        description: 'Kecepatan tinggi untuk kantor kecil, toko, atau banyak perangkat.',
        isActive: true,
        createdAt: now,
      },
    ],
    customers: [],
    customerRequests: [],
    payments: [],
    expenses: [],
    networkRequests: [],
    networkLogs: [],
    memberReports: [],
    messages: [],
    notifications: [],
    pushSubscriptions: [],
    devAccount: null,
    activityLogs: [],
    errorLogs: [],
  };
}

let db: DatabaseSchema = loadDb();

function loadDb(): DatabaseSchema {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const base = createInitialDb();
    return {
      ...base,
      ...parsed,
      counters: { ...base.counters, ...(parsed.counters || {}) },
      companyProfile: { ...base.companyProfile, ...(parsed.companyProfile || {}) },
      users: Array.isArray(parsed.users) ? parsed.users : [],
      packages: Array.isArray(parsed.packages) ? parsed.packages : base.packages,
      customers: Array.isArray(parsed.customers)
        ? parsed.customers.map((c) => ({
            ...c,
            ktpNumber: typeof c.ktpNumber === 'string' ? c.ktpNumber : '',
            ktpPhotoFile: typeof c.ktpPhotoFile === 'string' ? c.ktpPhotoFile : null,
          }))
        : [],
      customerRequests: Array.isArray(parsed.customerRequests) ? parsed.customerRequests : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      networkRequests: Array.isArray(parsed.networkRequests) ? parsed.networkRequests : [],
      networkLogs: Array.isArray(parsed.networkLogs) ? parsed.networkLogs : [],
      memberReports: Array.isArray(parsed.memberReports) ? parsed.memberReports : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
      devAccount:
        parsed.devAccount &&
        typeof parsed.devAccount === 'object' &&
        typeof parsed.devAccount.username === 'string' &&
        typeof parsed.devAccount.passwordHash === 'string' &&
        typeof parsed.devAccount.passwordSalt === 'string'
          ? parsed.devAccount
          : null,
      activityLogs: Array.isArray(parsed.activityLogs)
        ? parsed.activityLogs.filter(
            (a) => a && a.category !== 'developer' && a.actorRole !== 'developer'
          )
        : [],
      errorLogs: Array.isArray(parsed.errorLogs) ? parsed.errorLogs : [],
    };
  } catch (err) {
    console.error('Failed to read database file, starting fresh:', err);
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
}

function saveDb(nextDb: DatabaseSchema = db): void {
  ensureDirs();
  const tmpPath = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextDb, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const finalSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, finalSalt, 64).toString('hex');
  return { salt: finalSalt, hash };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getVaultKey(): Buffer {
  const envKey = process.env.CREDENTIAL_VAULT_KEY;
  if (envKey && envKey.trim().length > 0) {
    return crypto.createHash('sha256').update(envKey.trim()).digest();
  }
  ensureDirs();
  if (fs.existsSync(VAULT_KEY_FILE)) {
    const raw = fs.readFileSync(VAULT_KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(VAULT_KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

const VAULT_KEY = getVaultKey();

function encryptPassword(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptPassword(payload: string | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', VAULT_KEY, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function normalizeKtpNumber(raw: unknown): string {
  return String(raw ?? '').replace(/[^\d]/g, '').slice(0, 16);
}

function normalizeUsername(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username);
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? '').trim().slice(0, maxLen);
}

function sanitizeEnvSuperUser(): void {
  const envPass = process.env.SUPER_USER_PASSWORD;
  if (!envPass || envPass.trim().length < 6) return;
  const envUser = normalizeUsername(process.env.SUPER_USER_USERNAME || 'admin');
  if (!isValidUsername(envUser)) return;
  const { salt, hash } = hashPassword(envPass);
  const existing = db.users.find((u) => u.role === 'super_user' && u.username === envUser);
  if (existing) {
    existing.passwordSalt = salt;
    existing.passwordHash = hash;
    existing.isActive = true;
  } else {
    db.users.push({
      id: crypto.randomUUID(),
      username: envUser,
      fullName: 'Super User',
      phone: '',
      role: 'super_user',
      isActive: true,
      passwordSalt: salt,
      passwordHash: hash,
      tokenVersion: 1,
      createdAt: new Date().toISOString(),
    });
  }
  saveDb();
}

sanitizeEnvSuperUser();

interface TokenPayload {
  sub: string;
  role: UserRole;
  ver: number;
  exp: number;
}

function signToken(user: UserRecord): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    ver: user.tokenVersion,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function toUserPublic(u: UserRecord): UserPublic {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
    hasViewablePassword: Boolean(u.passwordEncrypted),
  };
}

function getCurrentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function isValidPeriod(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period);
}

function shiftPeriod(period: string, deltaMonths: number): string {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthShort(period: string): string {
  const [y, m] = period.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'short',
    year: '2-digit',
  });
}

function getDueDateString(period: string, dueDay: number): string {
  const [y, m] = period.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const clamped = Math.max(1, Math.min(dueDay || 10, lastDay));
  return `${y}-${String(m).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

function computeBillingStatus(
  customer: CustomerRecord,
  period: string,
  hasPaid: boolean
): BillingStatus {
  if (hasPaid) return 'lunas';
  if (customer.networkStatus === 'diputus') return 'diputus';

  const todayStr = new Date().toISOString().slice(0, 10);
  const dueStr = getDueDateString(period, customer.dueDay);
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const dueMs = Date.parse(`${dueStr}T00:00:00Z`);
  const diffDays = Math.round((dueMs - todayMs) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) return 'menunggak';
  if (diffDays <= 3) return 'mendekati';
  return 'belum_bayar';
}

function formatPaymentView(p: PaymentRecord): PaymentView {
  const customer = db.customers.find((c) => c.id === p.customerId);
  const pkg = customer ? db.packages.find((k) => k.id === customer.packageId) : null;
  const member = db.users.find((u) => u.id === p.memberId);
  const recorder = db.users.find((u) => u.id === p.recordedById);
  return {
    id: p.id,
    receiptNumber: p.receiptNumber,
    customerId: p.customerId,
    customerCode: customer?.code || '-',
    customerName: customer?.name || 'Pelanggan dihapus',
    customerPhone: customer?.phone || '',
    customerAddress: customer?.address || '',
    packageName: pkg?.name || '-',
    speedMbps: pkg?.speedMbps || 0,
    memberId: p.memberId,
    memberName: member?.fullName || '-',
    period: p.period,
    amount: p.amount,
    method: p.method,
    proofFile: p.proofFile,
    proofUrl: p.proofFile ? `/api/uploads/proof/${encodeURIComponent(p.proofFile)}` : null,
    paidAt: p.paidAt,
    notes: p.notes,
    recordedByName: recorder?.fullName || '-',
  };
}

function formatRequestView(r: NetworkRequestRecord): NetworkRequestView {
  const customer = db.customers.find((c) => c.id === r.customerId);
  const pkg = customer ? db.packages.find((k) => k.id === customer.packageId) : null;
  const member = db.users.find((u) => u.id === r.memberId);
  const decider = r.decidedById ? db.users.find((u) => u.id === r.decidedById) : null;
  return {
    id: r.id,
    customerId: r.customerId,
    customerCode: customer?.code || '-',
    customerName: customer?.name || 'Pelanggan dihapus',
    customerPhone: customer?.phone || '',
    customerAddress: customer?.address || '',
    packageName: pkg?.name || '-',
    monthlyPrice: pkg?.price || 0,
    customerNetworkStatus: customer?.networkStatus || 'aktif',
    memberId: r.memberId,
    memberName: member?.fullName || '-',
    type: r.type,
    reason: r.reason,
    status: r.status,
    decisionNote: r.decisionNote,
    decidedByName: decider?.fullName || null,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
  };
}

function formatLogView(l: NetworkLogRecord): NetworkLogView {
  const customer = db.customers.find((c) => c.id === l.customerId);
  const member = db.users.find((u) => u.id === l.memberId);
  return {
    id: l.id,
    customerId: l.customerId,
    customerCode: customer?.code || '-',
    customerName: customer?.name || 'Pelanggan dihapus',
    customerPhone: customer?.phone || '',
    memberId: l.memberId,
    memberName: member?.fullName || '-',
    action: l.action,
    actorName: l.actorName,
    note: l.note,
    createdAt: l.createdAt,
  };
}

function formatCustomerView(c: CustomerRecord, period: string): CustomerView {
  const member = db.users.find((u) => u.id === c.memberId);
  const pkg = db.packages.find((p) => p.id === c.packageId);
  const payment = db.payments
    .filter((p) => p.customerId === c.id && p.period === period)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
  const pendingReq = db.networkRequests.find(
    (r) => r.customerId === c.id && r.status === 'menunggu'
  );
  return {
    id: c.id,
    code: c.code,
    memberId: c.memberId,
    memberName: member?.fullName || '-',
    memberUsername: member?.username || '-',
    packageId: c.packageId,
    packageName: pkg?.name || '-',
    speedMbps: pkg?.speedMbps || 0,
    monthlyPrice: pkg?.price || 0,
    name: c.name,
    phone: c.phone,
    address: c.address,
    ktpNumber: c.ktpNumber || '',
    ktpPhotoFile: c.ktpPhotoFile || null,
    ktpPhotoUrl: c.ktpPhotoFile ? `/api/uploads/ktp/${encodeURIComponent(c.ktpPhotoFile)}` : null,
    dueDay: c.dueDay,
    installedAt: c.installedAt,
    networkStatus: c.networkStatus,
    notes: c.notes,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    period,
    billingStatus: computeBillingStatus(c, period, Boolean(payment)),
    dueDateForPeriod: getDueDateString(period, c.dueDay),
    paymentForPeriod: payment ? formatPaymentView(payment) : null,
    pendingRequest: pendingReq ? formatRequestView(pendingReq) : null,
  };
}

function buildCustomerSnapshot(c: CustomerRecord): CustomerRequestSnapshot {
  const pkg = db.packages.find((p) => p.id === c.packageId);
  return {
    name: c.name,
    phone: c.phone,
    address: c.address,
    ktpNumber: c.ktpNumber || '',
    packageId: c.packageId,
    packageName: pkg?.name || '-',
    monthlyPrice: pkg?.price || 0,
    dueDay: c.dueDay,
    installedAt: c.installedAt,
    notes: c.notes,
    hasKtpPhoto: Boolean(c.ktpPhotoFile),
  };
}

function isKtpFileReferenced(filename: string | null | undefined): boolean {
  if (!filename) return false;
  return (
    db.customers.some((c) => c.ktpPhotoFile === filename) ||
    db.customerRequests.some((r) => r.ktpPhotoFile === filename)
  );
}

function formatCustomerRequestView(r: CustomerRequestRecord): CustomerRequestView {
  const member = db.users.find((u) => u.id === r.memberId);
  const pkg = db.packages.find((p) => p.id === r.packageId);
  const decider = r.decidedById ? db.users.find((u) => u.id === r.decidedById) : null;
  const reqType: CustomerRequestType = r.requestType || 'baru';
  return {
    id: r.id,
    requestType: reqType,
    targetCustomerId: r.targetCustomerId || null,
    targetCustomerCode: r.targetCustomerCode || null,
    reason: r.reason || '',
    removeKtpPhoto: Boolean(r.removeKtpPhoto),
    previousSnapshot: r.previousSnapshot || null,
    memberId: r.memberId,
    memberName: member?.fullName || '-',
    memberUsername: member?.username || '-',
    packageId: r.packageId,
    packageName: pkg?.name || '-',
    speedMbps: pkg?.speedMbps || 0,
    monthlyPrice: pkg?.price || 0,
    name: r.name,
    phone: r.phone,
    address: r.address,
    ktpNumber: r.ktpNumber || '',
    ktpPhotoFile: r.ktpPhotoFile || null,
    ktpPhotoUrl: r.ktpPhotoFile ? `/api/uploads/ktp/${encodeURIComponent(r.ktpPhotoFile)}` : null,
    dueDay: r.dueDay,
    installedAt: r.installedAt,
    notes: r.notes,
    status: r.status,
    decisionNote: r.decisionNote,
    decidedByName: decider?.fullName || null,
    createdCustomerId: r.createdCustomerId,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
  };
}

function formatMemberReportView(r: MemberReportRecord): MemberReportView {
  const member = db.users.find((u) => u.id === r.memberId);
  const confirmer = r.confirmedById ? db.users.find((u) => u.id === r.confirmedById) : null;
  return {
    id: r.id,
    reportNumber: r.reportNumber,
    memberId: r.memberId,
    memberName: member?.fullName || '-',
    memberUsername: member?.username || '-',
    memberPhone: member?.phone || '',
    type: r.type,
    periodKey: r.periodKey,
    label: r.label,
    note: r.note,
    status: r.status,
    superUserReply: r.superUserReply,
    confirmedByName: confirmer?.fullName || null,
    summary: r.summary,
    createdAt: r.createdAt,
    confirmedAt: r.confirmedAt,
  };
}

function nextReportNumber(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const num = db.counters.report++;
  return `LP-${ym}-${String(num).padStart(4, '0')}`;
}

function getCompanyPublic(): CompanyProfile {
  return {
    ...db.companyProfile,
    logoUrl: db.companyProfile.logoFile
      ? `/api/uploads/logo/${encodeURIComponent(db.companyProfile.logoFile)}`
      : null,
  };
}

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

function loadOrCreateVapidKeys(): VapidKeyPair {
  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv };
  }
  ensureDirs();
  if (fs.existsSync(VAPID_KEYS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VAPID_KEYS_FILE, 'utf8')) as Partial<VapidKeyPair>;
      if (typeof parsed.publicKey === 'string' && typeof parsed.privateKey === 'string' && parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    } catch {
      // Regenerate below if unreadable
    }
  }
  const generated = webpush.generateVAPIDKeys();
  const pair: VapidKeyPair = { publicKey: generated.publicKey, privateKey: generated.privateKey };
  try {
    fs.writeFileSync(VAPID_KEYS_FILE, JSON.stringify(pair, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn('Could not persist VAPID keys to disk:', err);
  }
  return pair;
}

const VAPID_KEYS = loadOrCreateVapidKeys();
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:notifikasi@netkelola.local';
try {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_KEYS.publicKey, VAPID_KEYS.privateKey);
} catch (err) {
  console.warn('Failed to initialize web-push VAPID details:', err);
}

function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length < 12 || endpoint.length > 2048) return false;
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function sendWebPushToUser(
  userId: string,
  payload: { title: string; body: string; kind: NotificationItem['kind']; tag: string; url?: string }
): Promise<void> {
  const targets = db.pushSubscriptions.filter((s) => s.userId === userId);
  if (targets.length === 0) return;

  const unreadCount = db.notifications.filter((n) => n.userId === userId && !n.isRead).length;
  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    kind: payload.kind,
    tag: payload.tag,
    url: payload.url || '/',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    unreadCount,
  });

  const staleIds = new Set<string>();
  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          },
          serialized,
          { TTL: 24 * 60 * 60, urgency: 'high' }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.add(sub.id);
        }
      }
    })
  );

  if (staleIds.size > 0) {
    db.pushSubscriptions = db.pushSubscriptions.filter((s) => !staleIds.has(s.id));
    saveDb();
  }
}

function addNotification(
  userId: string,
  title: string,
  message: string,
  kind: NotificationItem['kind'],
  relatedCustomerId?: string
): NotificationItem {
  const item: NotificationItem = {
    id: crypto.randomUUID(),
    userId,
    title: title.slice(0, 120),
    message: message.slice(0, 400),
    kind,
    relatedCustomerId,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(item);
  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }
  void sendWebPushToUser(userId, {
    title: item.title,
    body: item.message,
    kind: item.kind,
    tag: `nk-${item.id}`,
    url: '/',
  }).catch(() => null);
  return item;
}

function saveBase64Image(
  dataUrl: unknown,
  prefix: 'logo' | 'proof' | 'ktp' | 'expense'
): { filename: string } | { error: string } {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return { error: 'Format file tidak valid. Gunakan gambar JPG, PNG, atau WebP.' };
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    return { error: 'Hanya gambar JPG, PNG, atau WebP yang diperbolehkan.' };
  }
  const mime = match[1];
  const base64Body = match[2];
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return { error: 'Ukuran gambar maksimal 5 MB.' };
  }

  let ext = '.jpg';
  if (mime === 'image/jpeg') {
    const validJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!validJpeg) return { error: 'Isi file bukan gambar JPEG yang valid.' };
    ext = '.jpg';
  } else if (mime === 'image/png') {
    const validPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (!validPng) return { error: 'Isi file bukan gambar PNG yang valid.' };
    ext = '.png';
  } else if (mime === 'image/webp') {
    const validWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!validWebp) return { error: 'Isi file bukan gambar WebP yang valid.' };
    ext = '.webp';
  }

  const filename = `${prefix}-${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return { error: 'Lokasi penyimpanan file tidak valid.' };
  }
  fs.writeFileSync(targetPath, buffer);
  return { filename };
}

function removeUploadedFile(filename: string | null): void {
  if (!filename) return;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) return;
  if (fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // ignore cleanup error
    }
  }
}

function getMimeByFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function csvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function nextCustomerCode(): string {
  const num = db.counters.customer++;
  return `PLG-${String(num).padStart(4, '0')}`;
}

function nextReceiptNumber(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const num = db.counters.receipt++;
  return `NT-${ym}-${String(num).padStart(4, '0')}`;
}

declare global {
  namespace Express {
    interface Request {
      user?: UserRecord;
    }
  }
}

const SERVER_STARTED_AT = new Date().toISOString();
const ACTIVITY_LOG_LIMIT = 2000;
const ERROR_LOG_LIMIT = 500;
const SENSITIVE_META_KEY_RE =
  /password|token|authorization|secret|cookie|vault|apikey|api_key|credential|p256dh|authkey|privatekey/i;

function sanitizeLogMeta(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 3) return '[trimmed]';
  if (typeof value === 'string') {
    return value.length > 360 ? `${value.slice(0, 360)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogMeta(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 30)) {
      if (SENSITIVE_META_KEY_RE.test(k)) {
        out[k] = '[disembunyikan]';
      } else {
        out[k] = sanitizeLogMeta(v, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 120);
}

function getClientIp(req?: express.Request | null): string {
  if (!req) return 'system';
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function parseUserAgentSummary(uaRaw?: string | null): string {
  const ua = String(uaRaw || '');
  if (!ua) return 'Tidak diketahui';
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/curl\//i.test(ua)) browser = 'curl';

  let os = 'Perangkat';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone/i.test(ua)) os = 'iPhone (iOS)';
  else if (/iPad/i.test(ua)) os = 'iPad (iPadOS)';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';
  return `${browser} · ${os}`;
}

function logActivity(params: {
  category: ActivityLogCategory;
  action: string;
  description: string;
  req?: express.Request;
  actor?: UserRecord | null;
  actorOverride?: {
    id?: string | null;
    name: string;
    username: string;
    role: UserRole | 'developer' | 'system' | 'anonymous';
  };
  targetType?: string | null;
  targetId?: string | null;
  targetLabel?: string | null;
  status?: 'success' | 'warning' | 'error';
  metadata?: Record<string, unknown>;
  persist?: boolean;
}): ActivityLogItem {
  const actorInfo = params.actorOverride
    ? {
        id: params.actorOverride.id ?? null,
        name: params.actorOverride.name,
        username: params.actorOverride.username,
        role: params.actorOverride.role,
      }
    : params.actor
    ? {
        id: params.actor.id,
        name: params.actor.fullName,
        username: params.actor.username,
        role: params.actor.role,
      }
    : params.req?.user
    ? {
        id: params.req.user.id,
        name: params.req.user.fullName,
        username: params.req.user.username,
        role: params.req.user.role,
      }
    : {
        id: null,
        name: 'Sistem / Publik',
        username: 'system',
        role: 'anonymous' as const,
      };

  const entry: ActivityLogItem = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    category: params.category,
    action: cleanText(params.action, 80),
    actorId: actorInfo.id,
    actorName: cleanText(actorInfo.name, 80),
    actorUsername: cleanText(actorInfo.username, 64),
    actorRole: actorInfo.role,
    targetType: params.targetType ? cleanText(params.targetType, 40) : null,
    targetId: params.targetId ? cleanText(params.targetId, 80) : null,
    targetLabel: params.targetLabel ? cleanText(params.targetLabel, 120) : null,
    description: cleanText(params.description, 420),
    status: params.status || 'success',
    ip: getClientIp(params.req),
    deviceSummary: parseUserAgentSummary(params.req?.headers?.['user-agent'] as string | undefined),
    metadata: params.metadata
      ? (sanitizeLogMeta(params.metadata) as Record<string, unknown>)
      : undefined,
  };

  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > ACTIVITY_LOG_LIMIT) {
    db.activityLogs.length = ACTIVITY_LOG_LIMIT;
  }
  if (params.persist) {
    try {
      saveDb();
    } catch {
      // Never break business flow if audit flush fails
    }
  }
  return entry;
}

function logError(params: {
  level?: ErrorLogLevel;
  source: ErrorLogSource;
  message: string;
  stack?: string | null;
  route?: string | null;
  method?: string | null;
  statusCode?: number | null;
  req?: express.Request;
  actorUsername?: string | null;
  deviceSummary?: string;
  metadata?: Record<string, unknown>;
  persist?: boolean;
}): ErrorLogItem {
  const entry: ErrorLogItem = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level: params.level || 'error',
    source: params.source,
    message: String(params.message || 'Unknown error').slice(0, 600),
    stack: params.stack ? String(params.stack).slice(0, 4000) : null,
    route: params.route ? String(params.route).slice(0, 200) : null,
    method: params.method ? String(params.method).slice(0, 16) : null,
    statusCode: typeof params.statusCode === 'number' ? params.statusCode : null,
    actorUsername: params.actorUsername
      ? cleanText(params.actorUsername, 64)
      : params.req?.user?.username || null,
    ip: getClientIp(params.req),
    deviceSummary:
      params.deviceSummary ||
      parseUserAgentSummary(params.req?.headers?.['user-agent'] as string | undefined),
    metadata: params.metadata
      ? (sanitizeLogMeta(params.metadata) as Record<string, unknown>)
      : undefined,
  };

  db.errorLogs.unshift(entry);
  if (db.errorLogs.length > ERROR_LOG_LIMIT) {
    db.errorLogs.length = ERROR_LOG_LIMIT;
  }
  if (params.persist !== false) {
    try {
      saveDb();
    } catch {
      // Swallow error to avoid recursive logging
    }
  }
  return entry;
}

// Developer Mode session store (strictly in-memory; never persisted or logged)
const DEV_SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const DEV_LOGIN_MAX_ATTEMPTS = 5;
const DEV_LOGIN_LOCKOUT_MS = 60 * 1000;
const devSessions = new Map<
  string,
  { username: string; createdAt: number; expiresAt: number }
>();
const devLoginAttempts = new Map<
  string,
  { failedAttempts: number; lockedUntil: number; lastAttemptAt: number }
>();
const clientErrorLimiter = new Map<string, { count: number; resetAt: number }>();

function getDevEnvCreds(): { username: string; password: string } | null {
  const username = (process.env.DEV_MODE_USERNAME || '').trim().toLowerCase();
  const password = process.env.DEV_MODE_PASSWORD || '';
  if (username && password.length >= 6) {
    return { username, password };
  }
  return null;
}

function getActiveDevAuthSource(): 'db' | 'env' | 'none' {
  if (db.devAccount?.overridesEnv) return 'db';
  if (getDevEnvCreds()) return 'env';
  if (db.devAccount) return 'db';
  return 'none';
}

function safeEqualText(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function pruneDevSessions(now: number): void {
  for (const [token, sess] of devSessions.entries()) {
    if (sess.expiresAt <= now) {
      devSessions.delete(token);
    }
  }
}

function issueDevSession(username: string): { token: string; expiresAt: string } {
  const now = Date.now();
  pruneDevSessions(now);
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = now + DEV_SESSION_TTL_MS;
  devSessions.set(token, { username, createdAt: now, expiresAt });
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

function requireDevAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi Mode Developer diperlukan.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const now = Date.now();
  pruneDevSessions(now);
  const sess = devSessions.get(token);
  if (!sess || sess.expiresAt <= now) {
    res.status(401).json({ error: 'Sesi Mode Developer berakhir. Silakan login kembali.' });
    return;
  }
  (req as express.Request & { devUser?: string }).devUser = sess.username;
  next();
}

const apiTelemetry = {
  totalRequests: 0,
  status2xx: 0,
  status4xx: 0,
  status5xx: 0,
  latencySumMs: 0,
  latencyCount: 0,
  maxLatencyMs: 0,
  lastRequestAt: null as string | null,
};

process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logError({
    level: 'error',
    source: 'server',
    message: `Unhandled Rejection: ${err.message}`,
    stack: err.stack || null,
    route: 'process',
    method: 'ASYNC',
    persist: true,
  });
});

process.on('uncaughtException', (err) => {
  logError({
    level: 'fatal',
    source: 'server',
    message: `Uncaught Exception: ${err.message}`,
    stack: err.stack || null,
    route: 'process',
    method: 'FATAL',
    persist: true,
  });
  console.error('Uncaught Exception:', err);
});

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Lightweight API telemetry & automatic 5xx error logging
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) {
    next();
    return;
  }
  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Math.max(0, Date.now() - start);
    const code = res.statusCode;
    apiTelemetry.totalRequests += 1;
    apiTelemetry.latencySumMs += durationMs;
    apiTelemetry.latencyCount += 1;
    if (durationMs > apiTelemetry.maxLatencyMs) {
      apiTelemetry.maxLatencyMs = durationMs;
    }
    apiTelemetry.lastRequestAt = new Date().toISOString();
    if (code >= 200 && code < 400) apiTelemetry.status2xx += 1;
    else if (code >= 400 && code < 500) apiTelemetry.status4xx += 1;
    else if (code >= 500) {
      apiTelemetry.status5xx += 1;
      if (!(req as express.Request & { _errorLogged?: boolean })._errorLogged) {
        logError({
          level: 'error',
          source: 'server',
          message: `HTTP ${code} pada ${req.method} ${req.path}`,
          route: req.path,
          method: req.method,
          statusCode: code,
          req,
          metadata: { durationMs },
          persist: true,
        });
      }
    }
  });
  next();
});

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi login telah berakhir. Silakan login kembali.' });
    return;
  }
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.ver) {
    res.status(401).json({ error: 'Akun tidak aktif atau sesi tidak valid.' });
    return;
  }
  req.user = user;
  next();
}

function requireSuperUser(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!req.user || req.user.role !== 'super_user') {
    res.status(403).json({ error: 'Akses ini khusus untuk Super User.' });
    return;
  }
  next();
}

// Public auth status & branding
app.get('/api/auth/status', (_req, res) => {
  const hasSuperUser = db.users.some((u) => u.role === 'super_user');
  const envConfigured = Boolean(process.env.SUPER_USER_PASSWORD && process.env.SUPER_USER_PASSWORD.trim().length >= 6);
  const comp = getCompanyPublic();
  res.json({
    needsSetup: !hasSuperUser && !envConfigured,
    company: {
      name: comp.name,
      tagline: comp.tagline,
      logoUrl: comp.logoUrl,
    },
  });
});

// One-time first-run Super User setup
app.post('/api/auth/setup', (req, res) => {
  const hasSuperUser = db.users.some((u) => u.role === 'super_user');
  const envConfigured = Boolean(process.env.SUPER_USER_PASSWORD && process.env.SUPER_USER_PASSWORD.trim().length >= 6);
  if (hasSuperUser || envConfigured) {
    res.status(403).json({ error: 'Akun Super User utama sudah dikonfigurasi.' });
    return;
  }

  const username = normalizeUsername(req.body?.username);
  const fullName = cleanText(req.body?.fullName, 80) || 'Super User';
  const phone = cleanText(req.body?.phone, 24);
  const password = String(req.body?.password || '');
  const companyName = cleanText(req.body?.companyName, 80);

  if (!isValidUsername(username)) {
    res.status(400).json({
      error: 'Username minimal 3–32 karakter (hanya huruf kecil, angka, titik, garis bawah, atau strip).',
    });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const newUser: UserRecord = {
    id: crypto.randomUUID(),
    username,
    fullName,
    phone,
    role: 'super_user',
    isActive: true,
    passwordSalt: salt,
    passwordHash: hash,
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  if (companyName) {
    db.companyProfile.name = companyName;
    db.companyProfile.updatedAt = new Date().toISOString();
  }
  logActivity({
    category: 'auth',
    action: 'SETUP_SUPER_USER',
    description: `Inisialisasi pertama akun Super User @${newUser.username} untuk "${db.companyProfile.name}".`,
    req,
    actor: newUser,
    targetType: 'user',
    targetId: newUser.id,
    targetLabel: `@${newUser.username}`,
    metadata: { companyName: db.companyProfile.name },
  });
  saveDb();

  const token = signToken(newUser);
  res.status(201).json({
    token,
    user: toUserPublic(newUser),
  });
});

// Server-side login attempt throttling (5 wrong attempts -> 30s cooldown)
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 30 * 1000;
const LOGIN_ENTRY_TTL_MS = 15 * 60 * 1000;
const loginAttempts = new Map<
  string,
  { failedAttempts: number; lockedUntil: number; lastAttemptAt: number }
>();

function pruneLoginAttempts(now: number) {
  if (loginAttempts.size < 200) return;
  for (const [k, v] of loginAttempts.entries()) {
    if (now - v.lastAttemptAt > LOGIN_ENTRY_TTL_MS && now >= v.lockedUntil) {
      loginAttempts.delete(k);
    }
  }
}

// Username & password login
app.post('/api/auth/login', (req, res) => {
  const now = Date.now();
  pruneLoginAttempts(now);

  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password || '');

  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }

  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const attemptKey = `${clientIp}::${username}`;
  const current = loginAttempts.get(attemptKey);

  if (current && current.lockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.lockedUntil - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: `Terlalu banyak percobaan login salah. Tunggu ${retryAfterSeconds} detik sebelum mencoba lagi.`,
      lockedUntil: current.lockedUntil,
      retryAfterSeconds,
      failedAttempts: LOGIN_MAX_ATTEMPTS,
      remainingAttempts: 0,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    });
    return;
  }

  // If previous lockout expired, start fresh
  const priorFails =
    current && current.lockedUntil > 0 && current.lockedUntil <= now
      ? 0
      : current && now - current.lastAttemptAt <= LOGIN_ENTRY_TTL_MS
      ? current.failedAttempts
      : 0;

  const user = db.users.find((u) => u.username === username);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    const failedAttempts = priorFails + 1;
    if (failedAttempts >= LOGIN_MAX_ATTEMPTS) {
      const lockedUntil = now + LOGIN_LOCKOUT_MS;
      loginAttempts.set(attemptKey, { failedAttempts: LOGIN_MAX_ATTEMPTS, lockedUntil, lastAttemptAt: now });
      logActivity({
        category: 'auth',
        action: 'LOGIN_LOCKED',
        description: `Login akun @${username} dikunci sementara 30 detik setelah 5 kali percobaan gagal.`,
        req,
        actorOverride: { id: user?.id || null, name: user?.fullName || username, username, role: user?.role || 'anonymous' },
        status: 'error',
        metadata: { failedAttempts: LOGIN_MAX_ATTEMPTS },
        persist: true,
      });
      res.setHeader('Retry-After', String(Math.ceil(LOGIN_LOCKOUT_MS / 1000)));
      res.status(429).json({
        error: 'Percobaan login salah mencapai batas 5 kali. Silakan tunggu 30 detik sebelum mencoba kembali.',
        lockedUntil,
        retryAfterSeconds: Math.ceil(LOGIN_LOCKOUT_MS / 1000),
        failedAttempts: LOGIN_MAX_ATTEMPTS,
        remainingAttempts: 0,
        maxAttempts: LOGIN_MAX_ATTEMPTS,
      });
      return;
    }

    loginAttempts.set(attemptKey, { failedAttempts, lockedUntil: 0, lastAttemptAt: now });
    const remainingAttempts = LOGIN_MAX_ATTEMPTS - failedAttempts;
    logActivity({
      category: 'auth',
      action: 'LOGIN_FAILED',
      description: `Percobaan login gagal untuk username @${username} (${failedAttempts}/${LOGIN_MAX_ATTEMPTS}).`,
      req,
      actorOverride: { id: user?.id || null, name: user?.fullName || username, username, role: user?.role || 'anonymous' },
      status: 'warning',
      metadata: { failedAttempts, remainingAttempts },
      persist: true,
    });
    res.status(401).json({
      error: `Username atau password salah. Sisa ${remainingAttempts} percobaan sebelum jeda keamanan 30 detik.`,
      failedAttempts,
      remainingAttempts,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    });
    return;
  }
  if (!user.isActive) {
    logActivity({
      category: 'auth',
      action: 'LOGIN_BLOCKED_INACTIVE',
      description: `Percobaan login ke akun nonaktif @${user.username}.`,
      req,
      actor: user,
      status: 'warning',
      persist: true,
    });
    res.status(403).json({ error: 'Akun ini sedang dinonaktifkan oleh Super User.' });
    return;
  }

  // Reset counter on successful login
  loginAttempts.delete(attemptKey);
  logActivity({
    category: 'auth',
    action: 'LOGIN_SUCCESS',
    description: `${user.fullName} (@${user.username}) berhasil masuk sebagai ${user.role === 'super_user' ? 'Super User' : 'Member'}.`,
    req,
    actor: user,
    targetType: 'user',
    targetId: user.id,
    targetLabel: `@${user.username}`,
    persist: true,
  });

  const token = signToken(user);
  res.json({
    token,
    user: toUserPublic(user),
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = req.user!;
  const unreadNotificationsCount = db.notifications.filter(
    (n) => n.userId === user.id && !n.isRead
  ).length;
  const pendingRequestsCount =
    user.role === 'super_user'
      ? db.networkRequests.filter((r) => r.status === 'menunggu').length
      : db.networkRequests.filter((r) => r.memberId === user.id && r.status === 'menunggu').length;
  res.json({
    user: toUserPublic(user),
    company: getCompanyPublic(),
    unreadNotificationsCount,
    pendingRequestsCount,
  });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const user = req.user!;
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
    res.status(400).json({ error: 'Password lama tidak sesuai.' });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }

  const { salt, hash } = hashPassword(newPassword);
  user.passwordSalt = salt;
  user.passwordHash = hash;
  user.passwordEncrypted = encryptPassword(newPassword);
  user.tokenVersion += 1;
  logActivity({
    category: 'auth',
    action: 'CHANGE_PASSWORD',
    description: `${user.fullName} (@${user.username}) memperbarui password akun sendiri.`,
    req,
    actor: user,
    targetType: 'user',
    targetId: user.id,
    targetLabel: `@${user.username}`,
  });
  saveDb();

  const token = signToken(user);
  res.json({ message: 'Password berhasil diperbarui.', token });
});

// Public company logo (strictly validated filename matching active logoFile)
app.get('/api/uploads/logo/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename) || filename !== db.companyProfile.logoFile) {
    res.status(404).json({ error: 'Logo tidak ditemukan.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'Logo tidak ditemukan.' });
    return;
  }
  res.setHeader('Content-Type', getMimeByFilename(filename));
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(targetPath);
});

// Protected payment proof image (Super User or owning Member only!)
app.get('/api/uploads/proof/:filename', requireAuth, (req, res) => {
  const user = req.user!;
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Nama file tidak valid.' });
    return;
  }
  const payment = db.payments.find((p) => p.proofFile === filename);
  if (!payment) {
    res.status(404).json({ error: 'Bukti pembayaran tidak ditemukan.' });
    return;
  }
  if (user.role !== 'super_user' && payment.memberId !== user.id) {
    res.status(403).json({ error: 'Anda tidak memiliki izin melihat bukti pembayaran ini.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'File bukti pembayaran tidak ditemukan.' });
    return;
  }
  res.setHeader('Content-Type', getMimeByFilename(filename));
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(targetPath);
});

// Protected KTP photo image (Super User or owning Member only!)
app.get('/api/uploads/ktp/:filename', requireAuth, (req, res) => {
  const user = req.user!;
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Nama file tidak valid.' });
    return;
  }
  const customer = db.customers.find((c) => c.ktpPhotoFile === filename);
  const request = db.customerRequests.find((r) => r.ktpPhotoFile === filename);
  const ownerId = customer?.memberId || request?.memberId;
  if (!ownerId) {
    res.status(404).json({ error: 'Foto KTP tidak ditemukan.' });
    return;
  }
  if (user.role !== 'super_user' && ownerId !== user.id) {
    res.status(403).json({ error: 'Anda tidak memiliki izin melihat foto KTP ini.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'File foto KTP tidak ditemukan.' });
    return;
  }
  res.setHeader('Content-Type', getMimeByFilename(filename));
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(targetPath);
});

app.get('/api/uploads/expense/:filename', requireAuth, requireSuperUser, (req, res) => {
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Nama file tidak valid.' });
    return;
  }
  const expense = db.expenses.find((e) => e.receiptPhotoFile === filename);
  if (!expense) {
    res.status(404).json({ error: 'Foto nota pengeluaran tidak ditemukan.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'File nota pengeluaran tidak ditemukan.' });
    return;
  }
  res.setHeader('Content-Type', getMimeByFilename(filename));
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(targetPath);
});

// Company profile
app.get('/api/company', requireAuth, (_req, res) => {
  res.json(getCompanyPublic());
});

app.put('/api/company', requireAuth, requireSuperUser, (req, res) => {
  const name = cleanText(req.body?.name, 80);
  if (!name) {
    res.status(400).json({ error: 'Nama perusahaan wajib diisi.' });
    return;
  }
  const rawBanks = Array.isArray(req.body?.bankAccounts) ? req.body.bankAccounts : [];
  const bankAccounts: BankAccount[] = rawBanks
    .slice(0, 10)
    .map((b: Record<string, unknown>) => ({
      id: cleanText(b?.id, 64) || crypto.randomUUID(),
      bankName: cleanText(b?.bankName, 40),
      accountNumber: cleanText(b?.accountNumber, 40),
      accountHolder: cleanText(b?.accountHolder, 80),
    }))
    .filter((b: BankAccount) => b.bankName && b.accountNumber && b.accountHolder);

  db.companyProfile = {
    ...db.companyProfile,
    name,
    tagline: cleanText(req.body?.tagline, 120),
    address: cleanText(req.body?.address, 240),
    phone: cleanText(req.body?.phone, 32),
    whatsapp: cleanText(req.body?.whatsapp, 32),
    receiptFooter: cleanText(req.body?.receiptFooter, 240),
    bankAccounts,
    updatedAt: new Date().toISOString(),
  };
  logActivity({
    category: 'company',
    action: 'COMPANY_UPDATE',
    description: `Profil perusahaan "${name}" diperbarui.`,
    req,
    targetType: 'company',
    targetLabel: name,
    metadata: { bankCount: bankAccounts.length, hasWhatsapp: Boolean(req.body?.whatsapp) },
  });
  saveDb();
  res.json(getCompanyPublic());
});

app.post('/api/company/logo', requireAuth, requireSuperUser, (req, res) => {
  const saved = saveBase64Image(req.body?.imageDataUrl, 'logo');
  if ('error' in saved) {
    res.status(400).json({ error: saved.error });
    return;
  }
  const prevFile = db.companyProfile.logoFile;
  db.companyProfile.logoFile = saved.filename;
  db.companyProfile.logoUrl = `/api/uploads/logo/${encodeURIComponent(saved.filename)}`;
  db.companyProfile.updatedAt = new Date().toISOString();
  logActivity({
    category: 'company',
    action: 'COMPANY_LOGO_UPDATE',
    description: 'Logo perusahaan diperbarui.',
    req,
    targetType: 'company',
    targetLabel: db.companyProfile.name,
  });
  saveDb();
  if (prevFile && prevFile !== saved.filename) {
    removeUploadedFile(prevFile);
  }
  res.json(getCompanyPublic());
});

app.delete('/api/company/logo', requireAuth, requireSuperUser, (req, res) => {
  const prevFile = db.companyProfile.logoFile;
  db.companyProfile.logoFile = null;
  db.companyProfile.logoUrl = null;
  db.companyProfile.updatedAt = new Date().toISOString();
  logActivity({
    category: 'company',
    action: 'COMPANY_LOGO_DELETE',
    description: 'Logo perusahaan dihapus.',
    req,
    targetType: 'company',
    targetLabel: db.companyProfile.name,
  });
  saveDb();
  removeUploadedFile(prevFile);
  res.json(getCompanyPublic());
});

// Members management (Super User only)
app.get('/api/members', requireAuth, requireSuperUser, (req, res) => {
  const periodParam = cleanText(req.query.period, 7);
  const period = isValidPeriod(periodParam) ? periodParam : getCurrentPeriod();

  const members = db.users
    .filter((u) => u.role === 'member')
    .map((u) => {
      const custs = db.customers.filter((c) => c.memberId === u.id);
      const paidTotal = db.payments
        .filter((p) => p.memberId === u.id && p.period === period)
        .reduce((sum, p) => sum + p.amount, 0);
      return {
        ...toUserPublic(u),
        customerCount: custs.length,
        activeCustomerCount: custs.filter((c) => c.networkStatus === 'aktif').length,
        disconnectedCustomerCount: custs.filter((c) => c.networkStatus === 'diputus').length,
        monthlyPaidTotal: paidTotal,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  res.json(members);
});

app.post('/api/members', requireAuth, requireSuperUser, (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const fullName = cleanText(req.body?.fullName, 80);
  const phone = cleanText(req.body?.phone, 24);
  const password = String(req.body?.password || '');

  if (!isValidUsername(username)) {
    res.status(400).json({
      error: 'Username minimal 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
    });
    return;
  }
  if (!fullName) {
    res.status(400).json({ error: 'Nama lengkap Member wajib diisi.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }
  if (db.users.some((u) => u.username === username)) {
    res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const member: UserRecord = {
    id: crypto.randomUUID(),
    username,
    fullName,
    phone,
    role: 'member',
    isActive: true,
    passwordSalt: salt,
    passwordHash: hash,
    passwordEncrypted: encryptPassword(password),
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
  };
  db.users.push(member);
  logActivity({
    category: 'member',
    action: 'MEMBER_CREATE',
    description: `Menambahkan akun Member baru: ${member.fullName} (@${member.username}).`,
    req,
    targetType: 'member',
    targetId: member.id,
    targetLabel: `${member.fullName} (@${member.username})`,
  });
  saveDb();
  res.status(201).json(toUserPublic(member));
});

app.put('/api/members/:id', requireAuth, requireSuperUser, (req, res) => {
  const member = db.users.find((u) => u.id === req.params.id && u.role === 'member');
  if (!member) {
    res.status(404).json({ error: 'Akun Member tidak ditemukan.' });
    return;
  }
  const username = normalizeUsername(req.body?.username ?? member.username);
  const fullName = cleanText(req.body?.fullName ?? member.fullName, 80);
  const phone = cleanText(req.body?.phone ?? member.phone, 24);
  const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : member.isActive;

  if (!isValidUsername(username)) {
    res.status(400).json({ error: 'Format username tidak valid.' });
    return;
  }
  if (!fullName) {
    res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    return;
  }
  if (db.users.some((u) => u.id !== member.id && u.username === username)) {
    res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
    return;
  }

  const statusChangedToInactive = member.isActive && !isActive;
  const prevStatus = member.isActive;
  member.username = username;
  member.fullName = fullName;
  member.phone = phone;
  member.isActive = isActive;
  if (statusChangedToInactive) {
    member.tokenVersion += 1;
  }
  logActivity({
    category: 'member',
    action: statusChangedToInactive ? 'MEMBER_DEACTIVATE' : 'MEMBER_UPDATE',
    description: `Memperbarui akun Member ${fullName} (@${username})${prevStatus !== isActive ? ` · Status: ${isActive ? 'Aktif' : 'Nonaktif'}` : ''}.`,
    req,
    targetType: 'member',
    targetId: member.id,
    targetLabel: `${fullName} (@${username})`,
    metadata: { isActive, statusChanged: prevStatus !== isActive },
  });
  saveDb();
  res.json(toUserPublic(member));
});

app.post('/api/members/:id/reset-password', requireAuth, requireSuperUser, (req, res) => {
  const member = db.users.find((u) => u.id === req.params.id && u.role === 'member');
  if (!member) {
    res.status(404).json({ error: 'Akun Member tidak ditemukan.' });
    return;
  }
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }
  const { salt, hash } = hashPassword(newPassword);
  member.passwordSalt = salt;
  member.passwordHash = hash;
  member.passwordEncrypted = encryptPassword(newPassword);
  member.tokenVersion += 1;
  logActivity({
    category: 'member',
    action: 'MEMBER_RESET_PASSWORD',
    description: `Mereset password akun Member ${member.fullName} (@${member.username}).`,
    req,
    targetType: 'member',
    targetId: member.id,
    targetLabel: `@${member.username}`,
    status: 'warning',
  });
  saveDb();
  res.json({ message: `Password akun ${member.username} berhasil direset.` });
});

// Super User: view decrypted Member password on explicit click
app.get('/api/members/:id/password', requireAuth, requireSuperUser, (req, res) => {
  const member = db.users.find((u) => u.id === req.params.id && u.role === 'member');
  if (!member) {
    res.status(404).json({ error: 'Akun Member tidak ditemukan.' });
    return;
  }
  const decrypted = decryptPassword(member.passwordEncrypted);
  if (decrypted === null) {
    res.status(404).json({
      error: 'Password akun ini dibuat sebelum fitur lihat password aktif. Silakan klik Reset Password sekali agar password tersimpan dan dapat dilihat.',
    });
    return;
  }
  logActivity({
    category: 'member',
    action: 'MEMBER_VIEW_PASSWORD',
    description: `Membuka tampilan password tersimpan milik Member @${member.username}.`,
    req,
    targetType: 'member',
    targetId: member.id,
    targetLabel: `@${member.username}`,
    status: 'warning',
    persist: true,
  });
  res.json({ username: member.username, password: decrypted });
});

app.delete('/api/members/:id', requireAuth, requireSuperUser, (req, res) => {
  const idx = db.users.findIndex((u) => u.id === req.params.id && u.role === 'member');
  if (idx === -1) {
    res.status(404).json({ error: 'Akun Member tidak ditemukan.' });
    return;
  }
  const target = db.users[idx];
  const hasCustomers = db.customers.some((c) => c.memberId === target.id);
  if (hasCustomers) {
    res.status(400).json({
      error: 'Akun Member ini masih memiliki pelanggan. Pindahkan atau hapus pelanggannya terlebih dahulu.',
    });
    return;
  }
  db.users.splice(idx, 1);
  db.notifications = db.notifications.filter((n) => n.userId !== target.id);
  db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.userId !== target.id);
  logActivity({
    category: 'member',
    action: 'MEMBER_DELETE',
    description: `Menghapus akun Member ${target.fullName} (@${target.username}).`,
    req,
    targetType: 'member',
    targetId: target.id,
    targetLabel: `${target.fullName} (@${target.username})`,
    status: 'warning',
  });
  saveDb();
  res.json({ message: 'Akun Member berhasil dihapus.' });
});

// WiFi packages
app.get('/api/packages', requireAuth, (req, res) => {
  const user = req.user!;
  const items = db.packages.map((p) => ({
    ...p,
    customerCount: db.customers.filter(
      (c) => c.packageId === p.id && (user.role === 'super_user' || c.memberId === user.id)
    ).length,
  }));
  res.json(items.sort((a, b) => a.price - b.price));
});

app.post('/api/packages', requireAuth, requireSuperUser, (req, res) => {
  const name = cleanText(req.body?.name, 60);
  const speedMbps = Math.round(Number(req.body?.speedMbps));
  const price = Math.round(Number(req.body?.price));
  const description = cleanText(req.body?.description, 200);

  if (!name) {
    res.status(400).json({ error: 'Nama paket wajib diisi.' });
    return;
  }
  if (!Number.isFinite(speedMbps) || speedMbps < 1 || speedMbps > 10000) {
    res.status(400).json({ error: 'Kecepatan Mbps harus antara 1 sampai 10.000.' });
    return;
  }
  if (!Number.isFinite(price) || price < 1000 || price > 100000000) {
    res.status(400).json({ error: 'Harga paket tidak valid.' });
    return;
  }

  const pkg: WifiPackage = {
    id: crypto.randomUUID(),
    name,
    speedMbps,
    price,
    description,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  db.packages.push(pkg);
  logActivity({
    category: 'package',
    action: 'PACKAGE_CREATE',
    description: `Menambahkan paket WiFi "${pkg.name}" (${pkg.speedMbps} Mbps · Rp ${pkg.price.toLocaleString('id-ID')}).`,
    req,
    targetType: 'package',
    targetId: pkg.id,
    targetLabel: pkg.name,
    metadata: { speedMbps: pkg.speedMbps, price: pkg.price },
  });
  saveDb();
  res.status(201).json(pkg);
});

app.put('/api/packages/:id', requireAuth, requireSuperUser, (req, res) => {
  const pkg = db.packages.find((p) => p.id === req.params.id);
  if (!pkg) {
    res.status(404).json({ error: 'Paket tidak ditemukan.' });
    return;
  }
  const name = cleanText(req.body?.name ?? pkg.name, 60);
  const speedMbps = Math.round(Number(req.body?.speedMbps ?? pkg.speedMbps));
  const price = Math.round(Number(req.body?.price ?? pkg.price));
  const description = cleanText(req.body?.description ?? pkg.description, 200);
  const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : pkg.isActive;

  if (!name) {
    res.status(400).json({ error: 'Nama paket wajib diisi.' });
    return;
  }
  if (!Number.isFinite(speedMbps) || speedMbps < 1 || speedMbps > 10000) {
    res.status(400).json({ error: 'Kecepatan Mbps tidak valid.' });
    return;
  }
  if (!Number.isFinite(price) || price < 1000 || price > 100000000) {
    res.status(400).json({ error: 'Harga paket tidak valid.' });
    return;
  }

  pkg.name = name;
  pkg.speedMbps = speedMbps;
  pkg.price = price;
  pkg.description = description;
  pkg.isActive = isActive;
  logActivity({
    category: 'package',
    action: 'PACKAGE_UPDATE',
    description: `Memperbarui paket WiFi "${pkg.name}" (${pkg.speedMbps} Mbps · Rp ${pkg.price.toLocaleString('id-ID')}).`,
    req,
    targetType: 'package',
    targetId: pkg.id,
    targetLabel: pkg.name,
    metadata: { speedMbps: pkg.speedMbps, price: pkg.price, isActive: pkg.isActive },
  });
  saveDb();
  res.json(pkg);
});

app.delete('/api/packages/:id', requireAuth, requireSuperUser, (req, res) => {
  const idx = db.packages.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Paket tidak ditemukan.' });
    return;
  }
  const pkg = db.packages[idx];
  if (db.customers.some((c) => c.packageId === pkg.id)) {
    res.status(400).json({
      error: 'Paket ini masih digunakan pelanggan. Ubah paket pelanggan atau nonaktifkan saja.',
    });
    return;
  }
  db.packages.splice(idx, 1);
  logActivity({
    category: 'package',
    action: 'PACKAGE_DELETE',
    description: `Menghapus paket WiFi "${pkg.name}".`,
    req,
    targetType: 'package',
    targetId: pkg.id,
    targetLabel: pkg.name,
    status: 'warning',
  });
  saveDb();
  res.json({ message: 'Paket berhasil dihapus.' });
});

// Customers (strict Member isolation!)
function filterCustomersForUser(
  user: UserRecord,
  period: string,
  statusFilter: string,
  search: string,
  memberIdFilter: string
): CustomerView[] {
  let list = db.customers.filter((c) => user.role === 'super_user' || c.memberId === user.id);

  if (user.role === 'super_user' && memberIdFilter && memberIdFilter !== 'all') {
    list = list.filter((c) => c.memberId === memberIdFilter);
  }

  let views = list.map((c) => formatCustomerView(c, period));

  if (search) {
    const q = search.toLowerCase();
    views = views.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.ktpNumber.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.memberName.toLowerCase().includes(q) ||
        c.memberUsername.toLowerCase().includes(q) ||
        c.packageName.toLowerCase().includes(q)
    );
  }

  if (statusFilter && statusFilter !== 'all') {
    if (statusFilter === 'aktif' || statusFilter === 'diputus') {
      views = views.filter((c) => c.networkStatus === statusFilter);
    } else if (statusFilter === 'belum_lunas') {
      views = views.filter((c) => c.billingStatus !== 'lunas');
    } else {
      views = views.filter((c) => c.billingStatus === statusFilter);
    }
  }

  return views.sort((a, b) => a.name.localeCompare(b.name));
}

app.get('/api/customers', requireAuth, (req, res) => {
  const user = req.user!;
  const periodParam = cleanText(req.query.period, 7);
  const period = isValidPeriod(periodParam) ? periodParam : getCurrentPeriod();
  const statusFilter = cleanText(req.query.status, 24);
  const search = cleanText(req.query.search, 80);
  const memberIdFilter = cleanText(req.query.memberId, 64);

  res.json(filterCustomersForUser(user, period, statusFilter, search, memberIdFilter));
});

app.get('/api/customers/export', requireAuth, (req, res) => {
  const user = req.user!;
  const periodParam = cleanText(req.query.period, 7);
  const period = isValidPeriod(periodParam) ? periodParam : getCurrentPeriod();
  const statusFilter = cleanText(req.query.status, 24);
  const search = cleanText(req.query.search, 80);
  const memberIdFilter = cleanText(req.query.memberId, 64);

  const rows = filterCustomersForUser(user, period, statusFilter, search, memberIdFilter);
  const headers = [
    'Kode',
    'Nama Pelanggan',
    'No KTP',
    'No HP / WA',
    'Alamat',
    'Paket',
    'Kecepatan (Mbps)',
    'Harga Bulanan (Rp)',
    'Jatuh Tempo (Tgl)',
    'Tanggal Jatuh Tempo Periode',
    'Status Jaringan',
    `Status Tagihan (${period})`,
    'Tanggal Bayar',
    'Metode Bayar',
    'Pemilik Akun',
    'Catatan',
  ];

  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((c) =>
      [
        c.code,
        c.name,
        c.ktpNumber ? `'${c.ktpNumber}` : '',
        c.phone,
        c.address,
        c.packageName,
        c.speedMbps,
        c.monthlyPrice,
        c.dueDay,
        c.dueDateForPeriod,
        c.networkStatus === 'aktif' ? 'Aktif' : 'Diputus',
        c.billingStatus,
        c.paymentForPeriod ? c.paymentForPeriod.paidAt.slice(0, 10) : '',
        c.paymentForPeriod ? c.paymentForPeriod.method : '',
        c.memberName,
        c.notes,
      ]
        .map(csvCell)
        .join(',')
    ),
  ];

  const bomCsv = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="pelanggan-wifi-${period}.csv"`);
  res.send(bomCsv);
});

// Direct customer creation is Super User only (Members must submit customer requests!)
app.post('/api/customers', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const name = cleanText(req.body?.name, 80);
  const phone = cleanText(req.body?.phone, 24);
  const address = cleanText(req.body?.address, 240);
  const ktpNumber = normalizeKtpNumber(req.body?.ktpNumber);
  const packageId = cleanText(req.body?.packageId, 64);
  const dueDay = Math.round(Number(req.body?.dueDay ?? 10));
  const installedAt = cleanText(req.body?.installedAt, 10) || new Date().toISOString().slice(0, 10);
  const notes = cleanText(req.body?.notes, 240);

  if (!name) {
    res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
    return;
  }
  if (!phone) {
    res.status(400).json({ error: 'Nomor HP/WhatsApp pelanggan wajib diisi.' });
    return;
  }
  if (ktpNumber && ktpNumber.length !== 16) {
    res.status(400).json({ error: 'Nomor KTP (NIK) harus 16 digit angka.' });
    return;
  }
  if (!db.packages.some((p) => p.id === packageId)) {
    res.status(400).json({ error: 'Silakan pilih paket WiFi yang valid.' });
    return;
  }
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 28) {
    res.status(400).json({ error: 'Tanggal jatuh tempo harus antara 1 sampai 28.' });
    return;
  }

  let ownerId = user.id;
  if (req.body?.memberId) {
    const requestedOwner = db.users.find((u) => u.id === String(req.body.memberId));
    if (!requestedOwner) {
      res.status(400).json({ error: 'Akun pemilik yang dipilih tidak ditemukan.' });
      return;
    }
    ownerId = requestedOwner.id;
  }

  let ktpPhotoFile: string | null = null;
  if (req.body?.ktpPhotoDataUrl) {
    const saved = saveBase64Image(req.body.ktpPhotoDataUrl, 'ktp');
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    ktpPhotoFile = saved.filename;
  }

  const now = new Date().toISOString();
  const customer: CustomerRecord = {
    id: crypto.randomUUID(),
    code: nextCustomerCode(),
    memberId: ownerId,
    packageId,
    name,
    phone,
    address,
    ktpNumber,
    ktpPhotoFile,
    dueDay,
    installedAt,
    networkStatus: 'aktif',
    notes,
    createdAt: now,
    updatedAt: now,
  };

  db.customers.push(customer);
  logActivity({
    category: 'customer',
    action: 'CUSTOMER_CREATE',
    description: `Menambahkan pelanggan baru ${customer.name} (${customer.code}).`,
    req,
    targetType: 'customer',
    targetId: customer.id,
    targetLabel: `${customer.name} (${customer.code})`,
    metadata: { dueDay: customer.dueDay, ownerId: customer.memberId, packageId: customer.packageId },
  });
  saveDb();
  res.status(201).json(formatCustomerView(customer, getCurrentPeriod()));
});

app.put('/api/customers/:id', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }

  const name = cleanText(req.body?.name ?? customer.name, 80);
  const phone = cleanText(req.body?.phone ?? customer.phone, 24);
  const address = cleanText(req.body?.address ?? customer.address, 240);
  const ktpNumber =
    req.body?.ktpNumber !== undefined ? normalizeKtpNumber(req.body.ktpNumber) : customer.ktpNumber || '';
  const packageId = cleanText(req.body?.packageId ?? customer.packageId, 64);
  const dueDay = Math.round(Number(req.body?.dueDay ?? customer.dueDay));
  const installedAt = cleanText(req.body?.installedAt ?? customer.installedAt, 10);
  const notes = cleanText(req.body?.notes ?? customer.notes, 240);

  if (!name || !phone) {
    res.status(400).json({ error: 'Nama dan nomor HP pelanggan wajib diisi.' });
    return;
  }
  if (ktpNumber && ktpNumber.length !== 16) {
    res.status(400).json({ error: 'Nomor KTP (NIK) harus 16 digit angka.' });
    return;
  }
  if (!db.packages.some((p) => p.id === packageId)) {
    res.status(400).json({ error: 'Paket WiFi tidak valid.' });
    return;
  }
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 28) {
    res.status(400).json({ error: 'Tanggal jatuh tempo harus antara 1 sampai 28.' });
    return;
  }

  if (req.body?.ktpPhotoDataUrl) {
    const saved = saveBase64Image(req.body.ktpPhotoDataUrl, 'ktp');
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    const prevKtp = customer.ktpPhotoFile;
    customer.ktpPhotoFile = saved.filename;
    if (prevKtp && !db.customerRequests.some((r) => r.ktpPhotoFile === prevKtp)) {
      removeUploadedFile(prevKtp);
    }
  } else if (req.body?.removeKtpPhoto === true) {
    const prevKtp = customer.ktpPhotoFile;
    customer.ktpPhotoFile = null;
    if (prevKtp && !db.customerRequests.some((r) => r.ktpPhotoFile === prevKtp)) {
      removeUploadedFile(prevKtp);
    }
  }

  if (user.role === 'super_user' && req.body?.memberId) {
    const newOwner = db.users.find((u) => u.id === String(req.body.memberId));
    if (!newOwner) {
      res.status(400).json({ error: 'Akun pemilik tidak ditemukan.' });
      return;
    }
    customer.memberId = newOwner.id;
  }

  customer.name = name;
  customer.phone = phone;
  customer.address = address;
  customer.ktpNumber = ktpNumber;
  customer.packageId = packageId;
  customer.dueDay = dueDay;
  customer.installedAt = installedAt || customer.installedAt;
  customer.notes = notes;
  customer.updatedAt = new Date().toISOString();
  logActivity({
    category: 'customer',
    action: 'CUSTOMER_UPDATE',
    description: `Memperbarui data pelanggan ${customer.name} (${customer.code}).`,
    req,
    targetType: 'customer',
    targetId: customer.id,
    targetLabel: `${customer.name} (${customer.code})`,
    metadata: { dueDay: customer.dueDay, ownerId: customer.memberId, packageId: customer.packageId },
  });
  saveDb();
  res.json(formatCustomerView(customer, getCurrentPeriod()));
});

app.delete('/api/customers/:id', requireAuth, requireSuperUser, (req, res) => {
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }
  const customer = db.customers[idx];

  const customerPayments = db.payments.filter((p) => p.customerId === customer.id);
  for (const p of customerPayments) {
    removeUploadedFile(p.proofFile);
  }
  if (
    customer.ktpPhotoFile &&
    !db.customerRequests.some((r) => r.ktpPhotoFile === customer.ktpPhotoFile)
  ) {
    removeUploadedFile(customer.ktpPhotoFile);
  }
  db.payments = db.payments.filter((p) => p.customerId !== customer.id);
  db.networkRequests = db.networkRequests.filter((r) => r.customerId !== customer.id);
  db.networkLogs = db.networkLogs.filter((l) => l.customerId !== customer.id);
  db.customers.splice(idx, 1);
  logActivity({
    category: 'customer',
    action: 'CUSTOMER_DELETE',
    description: `Menghapus pelanggan ${customer.name} (${customer.code}) beserta ${customerPayments.length} pembayaran terkait.`,
    req,
    targetType: 'customer',
    targetId: customer.id,
    targetLabel: `${customer.name} (${customer.code})`,
    status: 'warning',
    metadata: { deletedPaymentsCount: customerPayments.length },
  });
  saveDb();
  res.json({ message: 'Pelanggan berhasil dihapus.' });
});

// Customer approval requests: new ('baru'), edit ('ubah'), and delete ('hapus')
// Members submit requests here; Super User reviews and ACC/Rejects
app.get('/api/customer-requests', requireAuth, (req, res) => {
  const user = req.user!;
  const statusFilter = cleanText(req.query.status, 24);
  const typeFilter = cleanText(req.query.type, 16);
  let list = db.customerRequests.filter((r) => user.role === 'super_user' || r.memberId === user.id);
  if (statusFilter === 'menunggu' || statusFilter === 'disetujui' || statusFilter === 'ditolak') {
    list = list.filter((r) => r.status === statusFilter);
  }
  if (typeFilter === 'baru' || typeFilter === 'ubah' || typeFilter === 'hapus') {
    list = list.filter((r) => (r.requestType || 'baru') === typeFilter);
  }
  res.json(
    list.map(formatCustomerRequestView).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  );
});

app.post('/api/customer-requests', requireAuth, (req, res) => {
  const user = req.user!;
  const rawType = cleanText(req.body?.requestType, 16);
  const requestType: CustomerRequestType =
    rawType === 'ubah' ? 'ubah' : rawType === 'hapus' ? 'hapus' : 'baru';
  const now = new Date().toISOString();

  if (requestType === 'ubah' || requestType === 'hapus') {
    const targetCustomerId = cleanText(req.body?.targetCustomerId, 64);
    const reason = cleanText(req.body?.reason, 300);
    if (!targetCustomerId) {
      res.status(400).json({ error: 'Pelanggan tujuan wajib dipilih.' });
      return;
    }
    const customer = db.customers.find((c) => c.id === targetCustomerId);
    if (!customer) {
      res.status(404).json({ error: 'Data pelanggan tidak ditemukan.' });
      return;
    }
    if (user.role !== 'super_user' && customer.memberId !== user.id) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke pelanggan ini.' });
      return;
    }
    if (!reason || reason.length < 4) {
      res.status(400).json({
        error:
          requestType === 'ubah'
            ? 'Alasan perubahan data pelanggan wajib diisi (minimal 4 karakter).'
            : 'Alasan penghapusan pelanggan wajib diisi (minimal 4 karakter).',
      });
      return;
    }
    const existingPending = db.customerRequests.find(
      (r) =>
        r.status === 'menunggu' &&
        r.targetCustomerId === customer.id &&
        ((r.requestType || 'baru') === 'ubah' || (r.requestType || 'baru') === 'hapus')
    );
    if (existingPending) {
      res.status(400).json({
        error:
          'Sudah ada pengajuan perubahan atau hapus data yang sedang menunggu ACC Super User untuk pelanggan ini.',
      });
      return;
    }

    const previousSnapshot = buildCustomerSnapshot(customer);

    if (requestType === 'hapus') {
      const record: CustomerRequestRecord = {
        id: crypto.randomUUID(),
        requestType: 'hapus',
        targetCustomerId: customer.id,
        targetCustomerCode: customer.code,
        reason,
        previousSnapshot,
        memberId: customer.memberId,
        packageId: customer.packageId,
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        ktpNumber: customer.ktpNumber || '',
        ktpPhotoFile: customer.ktpPhotoFile || null,
        dueDay: customer.dueDay,
        installedAt: customer.installedAt,
        notes: customer.notes,
        status: 'menunggu',
        decisionNote: '',
        decidedById: null,
        createdCustomerId: null,
        createdAt: now,
        decidedAt: null,
      };
      db.customerRequests.push(record);

      const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
      for (const su of superUsers) {
        addNotification(
          su.id,
          `Pengajuan Hapus Pelanggan: ${customer.name}`,
          `${user.fullName} mengajukan penghapusan pelanggan "${customer.name}" (${customer.code}). Alasan: ${reason}`,
          'pelanggan',
          customer.id
        );
      }
      logActivity({
        category: 'customer',
        action: 'CUSTOMER_REQ_DELETE',
        description: `${user.fullName} mengajukan hapus pelanggan ${customer.name} (${customer.code}). Alasan: ${reason}`,
        req,
        targetType: 'customer_request',
        targetId: record.id,
        targetLabel: `${customer.name} (${customer.code})`,
        metadata: { requestType: 'hapus', reason },
      });
      saveDb();
      res.status(201).json(formatCustomerRequestView(record));
      return;
    }

    // requestType === 'ubah'
    const name = cleanText(req.body?.name ?? customer.name, 80);
    const phone = cleanText(req.body?.phone ?? customer.phone, 24);
    const address = cleanText(req.body?.address ?? customer.address, 240);
    const ktpNumber =
      req.body?.ktpNumber !== undefined
        ? normalizeKtpNumber(req.body.ktpNumber)
        : customer.ktpNumber || '';
    const packageId = cleanText(req.body?.packageId ?? customer.packageId, 64);
    const dueDay = Math.round(Number(req.body?.dueDay ?? customer.dueDay));
    const installedAt = cleanText(req.body?.installedAt ?? customer.installedAt, 10) || customer.installedAt;
    const notes = cleanText(req.body?.notes ?? customer.notes, 240);
    const removeKtpPhoto = req.body?.removeKtpPhoto === true;

    if (!name) {
      res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
      return;
    }
    if (!phone) {
      res.status(400).json({ error: 'Nomor HP/WhatsApp pelanggan wajib diisi.' });
      return;
    }
    if (ktpNumber && ktpNumber.length !== 16) {
      res.status(400).json({ error: 'Nomor KTP (NIK) harus 16 digit angka.' });
      return;
    }
    if (!db.packages.some((p) => p.id === packageId)) {
      res.status(400).json({ error: 'Silakan pilih paket WiFi yang valid.' });
      return;
    }
    if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 28) {
      res.status(400).json({ error: 'Tanggal jatuh tempo harus antara 1 sampai 28.' });
      return;
    }

    let ktpPhotoFile: string | null = removeKtpPhoto ? null : customer.ktpPhotoFile || null;
    if (req.body?.ktpPhotoDataUrl) {
      const saved = saveBase64Image(req.body.ktpPhotoDataUrl, 'ktp');
      if ('error' in saved) {
        res.status(400).json({ error: saved.error });
        return;
      }
      ktpPhotoFile = saved.filename;
    }

    const record: CustomerRequestRecord = {
      id: crypto.randomUUID(),
      requestType: 'ubah',
      targetCustomerId: customer.id,
      targetCustomerCode: customer.code,
      reason,
      removeKtpPhoto: req.body?.ktpPhotoDataUrl ? false : removeKtpPhoto,
      previousSnapshot,
      memberId: customer.memberId,
      packageId,
      name,
      phone,
      address,
      ktpNumber,
      ktpPhotoFile,
      dueDay,
      installedAt,
      notes,
      status: 'menunggu',
      decisionNote: '',
      decidedById: null,
      createdCustomerId: null,
      createdAt: now,
      decidedAt: null,
    };
    db.customerRequests.push(record);

    const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
    for (const su of superUsers) {
      addNotification(
        su.id,
        `Pengajuan Perubahan Data: ${customer.name}`,
        `${user.fullName} mengajukan perubahan data pelanggan "${customer.name}" (${customer.code}). Alasan: ${reason}`,
        'pelanggan',
        customer.id
      );
    }
    logActivity({
      category: 'customer',
      action: 'CUSTOMER_REQ_UPDATE',
      description: `${user.fullName} mengajukan perubahan data pelanggan ${customer.name} (${customer.code}). Alasan: ${reason}`,
      req,
      targetType: 'customer_request',
      targetId: record.id,
      targetLabel: `${customer.name} (${customer.code})`,
      metadata: { requestType: 'ubah', reason },
    });
    saveDb();
    res.status(201).json(formatCustomerRequestView(record));
    return;
  }

  // requestType === 'baru'
  const name = cleanText(req.body?.name, 80);
  const phone = cleanText(req.body?.phone, 24);
  const address = cleanText(req.body?.address, 240);
  const ktpNumber = normalizeKtpNumber(req.body?.ktpNumber);
  const packageId = cleanText(req.body?.packageId, 64);
  const dueDay = Math.round(Number(req.body?.dueDay ?? 10));
  const installedAt = cleanText(req.body?.installedAt, 10) || now.slice(0, 10);
  const notes = cleanText(req.body?.notes, 240);

  if (!name) {
    res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
    return;
  }
  if (!phone) {
    res.status(400).json({ error: 'Nomor HP/WhatsApp pelanggan wajib diisi.' });
    return;
  }
  if (ktpNumber && ktpNumber.length !== 16) {
    res.status(400).json({ error: 'Nomor KTP (NIK) harus 16 digit angka.' });
    return;
  }
  if (!db.packages.some((p) => p.id === packageId)) {
    res.status(400).json({ error: 'Silakan pilih paket WiFi yang valid.' });
    return;
  }
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 28) {
    res.status(400).json({ error: 'Tanggal jatuh tempo harus antara 1 sampai 28.' });
    return;
  }

  let ktpPhotoFile: string | null = null;
  if (req.body?.ktpPhotoDataUrl) {
    const saved = saveBase64Image(req.body.ktpPhotoDataUrl, 'ktp');
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    ktpPhotoFile = saved.filename;
  }

  const record: CustomerRequestRecord = {
    id: crypto.randomUUID(),
    requestType: 'baru',
    memberId: user.id,
    packageId,
    name,
    phone,
    address,
    ktpNumber,
    ktpPhotoFile,
    dueDay,
    installedAt,
    notes,
    status: 'menunggu',
    decisionNote: '',
    decidedById: null,
    createdCustomerId: null,
    createdAt: now,
    decidedAt: null,
  };
  db.customerRequests.push(record);

  const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
  for (const su of superUsers) {
    addNotification(
      su.id,
      `Pengajuan Pelanggan Baru: ${name}`,
      `${user.fullName} mengajukan pelanggan baru "${name}"${ktpNumber ? ` (KTP ${ktpNumber})` : ''}. Silakan periksa dan ACC atau Tolak.`,
      'pelanggan'
    );
  }
  logActivity({
    category: 'customer',
    action: 'CUSTOMER_REQ_NEW',
    description: `${user.fullName} mengajukan pelanggan baru "${name}".`,
    req,
    targetType: 'customer_request',
    targetId: record.id,
    targetLabel: name,
    metadata: { requestType: 'baru', packageId, dueDay },
  });
  saveDb();
  res.status(201).json(formatCustomerRequestView(record));
});

app.post('/api/customer-requests/:id/decide', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const record = db.customerRequests.find((r) => r.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Pengajuan pelanggan tidak ditemukan.' });
    return;
  }
  if (record.status !== 'menunggu') {
    res.status(400).json({ error: 'Pengajuan ini sudah diproses sebelumnya.' });
    return;
  }
  const decision =
    req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
  if (!decision) {
    res.status(400).json({ error: 'Keputusan tidak valid.' });
    return;
  }
  const reqType: CustomerRequestType = record.requestType || 'baru';
  const decisionNote = cleanText(req.body?.decisionNote, 240);
  const now = new Date().toISOString();
  const noteSuffix = decisionNote ? ` Catatan: ${decisionNote}` : '';

  if (decision === 'approve') {
    if (reqType === 'baru') {
      const newCustomer: CustomerRecord = {
        id: crypto.randomUUID(),
        code: nextCustomerCode(),
        memberId: record.memberId,
        packageId: record.packageId,
        name: record.name,
        phone: record.phone,
        address: record.address,
        ktpNumber: record.ktpNumber,
        ktpPhotoFile: record.ktpPhotoFile,
        dueDay: record.dueDay,
        installedAt: record.installedAt || now.slice(0, 10),
        networkStatus: 'aktif',
        notes: record.notes,
        createdAt: now,
        updatedAt: now,
      };
      db.customers.push(newCustomer);
      record.createdCustomerId = newCustomer.id;
      record.status = 'disetujui';
      record.decisionNote = decisionNote;
      record.decidedById = user.id;
      record.decidedAt = now;

      addNotification(
        record.memberId,
        `Pelanggan Baru Disetujui: ${newCustomer.name}`,
        `Pengajuan pelanggan "${newCustomer.name}" telah di-ACC oleh ${user.fullName} dan terdaftar dengan kode ${newCustomer.code}.${noteSuffix}`,
        'pelanggan',
        newCustomer.id
      );
    } else if (reqType === 'ubah') {
      const target = db.customers.find((c) => c.id === record.targetCustomerId);
      if (!target) {
        res.status(404).json({ error: 'Pelanggan tujuan sudah tidak ditemukan atau telah dihapus.' });
        return;
      }
      const prevKtp = target.ktpPhotoFile;
      target.name = record.name;
      target.phone = record.phone;
      target.address = record.address;
      target.ktpNumber = record.ktpNumber || '';
      target.packageId = record.packageId;
      target.dueDay = record.dueDay;
      target.installedAt = record.installedAt || target.installedAt;
      target.notes = record.notes;
      if (record.removeKtpPhoto) {
        target.ktpPhotoFile = null;
      } else if (record.ktpPhotoFile && record.ktpPhotoFile !== prevKtp) {
        target.ktpPhotoFile = record.ktpPhotoFile;
      }
      target.updatedAt = now;

      record.status = 'disetujui';
      record.decisionNote = decisionNote;
      record.decidedById = user.id;
      record.decidedAt = now;

      if (prevKtp && prevKtp !== target.ktpPhotoFile && !isKtpFileReferenced(prevKtp)) {
        removeUploadedFile(prevKtp);
      }

      addNotification(
        record.memberId,
        `Perubahan Data Disetujui: ${target.name}`,
        `Pengajuan perubahan data pelanggan "${target.name}" (${target.code}) telah di-ACC oleh ${user.fullName}.${noteSuffix}`,
        'pelanggan',
        target.id
      );
    } else if (reqType === 'hapus') {
      const idx = db.customers.findIndex((c) => c.id === record.targetCustomerId);
      if (idx === -1) {
        res.status(404).json({ error: 'Pelanggan tujuan sudah tidak ditemukan atau telah dihapus.' });
        return;
      }
      const target = db.customers[idx];
      const targetName = target.name;
      const targetCode = target.code;
      const targetKtp = target.ktpPhotoFile;

      const customerPayments = db.payments.filter((p) => p.customerId === target.id);
      for (const p of customerPayments) {
        removeUploadedFile(p.proofFile);
      }
      db.payments = db.payments.filter((p) => p.customerId !== target.id);
      db.networkRequests = db.networkRequests.filter((r) => r.customerId !== target.id);
      db.networkLogs = db.networkLogs.filter((l) => l.customerId !== target.id);
      db.customers.splice(idx, 1);

      record.status = 'disetujui';
      record.decisionNote = decisionNote;
      record.decidedById = user.id;
      record.decidedAt = now;

      if (targetKtp && !isKtpFileReferenced(targetKtp)) {
        removeUploadedFile(targetKtp);
      }

      addNotification(
        record.memberId,
        `Hapus Pelanggan Disetujui: ${targetName}`,
        `Pengajuan penghapusan pelanggan "${targetName}" (${targetCode}) telah di-ACC oleh ${user.fullName}.${noteSuffix}`,
        'pelanggan'
      );
    }
  } else {
    record.status = 'ditolak';
    record.decisionNote = decisionNote;
    record.decidedById = user.id;
    record.decidedAt = now;

    // Clean up newly uploaded KTP photo if a rejected edit request had replaced it
    if (
      reqType === 'ubah' &&
      record.ktpPhotoFile &&
      !db.customers.some((c) => c.ktpPhotoFile === record.ktpPhotoFile)
    ) {
      const oldFile = record.ktpPhotoFile;
      record.ktpPhotoFile = null;
      if (!isKtpFileReferenced(oldFile)) {
        removeUploadedFile(oldFile);
      }
    }

    const label =
      reqType === 'ubah'
        ? `Perubahan Data Ditolak: ${record.name}`
        : reqType === 'hapus'
        ? `Hapus Pelanggan Ditolak: ${record.name}`
        : `Pelanggan Baru Ditolak: ${record.name}`;
    const desc =
      reqType === 'ubah'
        ? `Pengajuan perubahan data pelanggan "${record.name}"${record.targetCustomerCode ? ` (${record.targetCustomerCode})` : ''} ditolak oleh ${user.fullName}.${noteSuffix}`
        : reqType === 'hapus'
        ? `Pengajuan penghapusan pelanggan "${record.name}"${record.targetCustomerCode ? ` (${record.targetCustomerCode})` : ''} ditolak oleh ${user.fullName}.${noteSuffix}`
        : `Pengajuan pelanggan baru "${record.name}" ditolak oleh ${user.fullName}.${noteSuffix}`;

    addNotification(record.memberId, label, desc, 'tolak', record.targetCustomerId || undefined);
  }

  logActivity({
    category: 'customer',
    action: decision === 'approve' ? `CUSTOMER_REQ_${reqType.toUpperCase()}_ACC` : `CUSTOMER_REQ_${reqType.toUpperCase()}_REJECT`,
    description: `${user.fullName} ${decision === 'approve' ? 'menyetujui' : 'menolak'} pengajuan ${reqType} pelanggan "${record.name}".`,
    req,
    targetType: 'customer_request',
    targetId: record.id,
    targetLabel: record.name,
    status: decision === 'approve' ? 'success' : 'warning',
    metadata: { reqType, decision, decisionNote: decisionNote || undefined },
  });
  saveDb();
  res.json(formatCustomerRequestView(record));
});

// Direct network status toggle (Super User only)
app.post('/api/customers/:id/network-status', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }
  const action = req.body?.action === 'putus' ? 'putus' : req.body?.action === 'sambung' ? 'sambung' : null;
  if (!action) {
    res.status(400).json({ error: 'Aksi jaringan tidak valid.' });
    return;
  }
  const note = cleanText(req.body?.note, 240) || (action === 'putus' ? 'Diputus langsung oleh Super User' : 'Disambungkan langsung oleh Super User');
  const now = new Date().toISOString();

  customer.networkStatus = action === 'putus' ? 'diputus' : 'aktif';
  customer.updatedAt = now;

  // Close any matching pending requests automatically
  for (const pending of db.networkRequests) {
    if (pending.customerId === customer.id && pending.status === 'menunggu' && pending.type === action) {
      pending.status = 'disetujui';
      pending.decisionNote = note;
      pending.decidedById = user.id;
      pending.decidedAt = now;
    }
  }

  db.networkLogs.unshift({
    id: crypto.randomUUID(),
    customerId: customer.id,
    memberId: customer.memberId,
    action,
    actorName: user.fullName,
    note,
    createdAt: now,
  });

  addNotification(
    customer.memberId,
    action === 'putus' ? `Jaringan Diputus: ${customer.name}` : `Jaringan Disambungkan: ${customer.name}`,
    action === 'putus'
      ? `${user.fullName} telah memutuskan jaringan pelanggan ${customer.name} (${customer.code}). Catatan: ${note}`
      : `${user.fullName} telah menyambungkan kembali jaringan pelanggan ${customer.name} (${customer.code}). Catatan: ${note}`,
    action,
    customer.id
  );

  logActivity({
    category: 'network',
    action: action === 'putus' ? 'NETWORK_DISCONNECT_DIRECT' : 'NETWORK_RECONNECT_DIRECT',
    description: `${user.fullName} ${action === 'putus' ? 'memutus' : 'menyambungkan kembali'} jaringan ${customer.name} (${customer.code}).`,
    req,
    targetType: 'customer',
    targetId: customer.id,
    targetLabel: `${customer.name} (${customer.code})`,
    status: action === 'putus' ? 'warning' : 'success',
    metadata: { action, note },
  });
  saveDb();
  res.json(formatCustomerView(customer, getCurrentPeriod()));
});

// Payments (strict Member isolation + proof upload)
app.get('/api/payments', requireAuth, (req, res) => {
  const user = req.user!;
  const periodParam = cleanText(req.query.period, 7);
  const customerId = cleanText(req.query.customerId, 64);
  const method = cleanText(req.query.method, 16);
  const search = cleanText(req.query.search, 80);

  let list = db.payments.filter((p) => user.role === 'super_user' || p.memberId === user.id);
  if (isValidPeriod(periodParam)) {
    list = list.filter((p) => p.period === periodParam);
  }
  if (customerId) {
    list = list.filter((p) => p.customerId === customerId);
  }
  if (method === 'tunai' || method === 'transfer') {
    list = list.filter((p) => p.method === method);
  }

  let views = list
    .map(formatPaymentView)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  if (search) {
    const q = search.toLowerCase();
    views = views.filter(
      (p) =>
        p.receiptNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.customerCode.toLowerCase().includes(q) ||
        p.memberName.toLowerCase().includes(q)
    );
  }
  res.json(views);
});

app.post('/api/payments', requireAuth, (req, res) => {
  const user = req.user!;
  const customerId = cleanText(req.body?.customerId, 64);
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }
  if (user.role !== 'super_user' && customer.memberId !== user.id) {
    res.status(403).json({ error: 'Anda tidak memiliki akses mencatat pembayaran pelanggan ini.' });
    return;
  }

  const period = cleanText(req.body?.period, 7) || getCurrentPeriod();
  if (!isValidPeriod(period)) {
    res.status(400).json({ error: 'Format periode bulan tidak valid (YYYY-MM).' });
    return;
  }
  const method: PaymentMethod = req.body?.method === 'transfer' ? 'transfer' : 'tunai';
  const amount = Math.round(Number(req.body?.amount));
  if (!Number.isFinite(amount) || amount < 1000 || amount > 100000000) {
    res.status(400).json({ error: 'Nominal pembayaran tidak valid.' });
    return;
  }
  const notes = cleanText(req.body?.notes, 240);
  const paidAtInput = cleanText(req.body?.paidAt, 32);
  const paidAt = paidAtInput && !Number.isNaN(Date.parse(paidAtInput))
    ? new Date(paidAtInput).toISOString()
    : new Date().toISOString();

  // Check duplicate period payment
  const duplicate = db.payments.find((p) => p.customerId === customer.id && p.period === period);
  if (duplicate) {
    res.status(409).json({
      error: `Pelanggan ini sudah memiliki pembayaran tercatat untuk periode ${period} (Nota ${duplicate.receiptNumber}).`,
    });
    return;
  }

  let proofFile: string | null = null;
  if (method === 'transfer' && req.body?.proofImageDataUrl) {
    const saved = saveBase64Image(req.body.proofImageDataUrl, 'proof');
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    proofFile = saved.filename;
  }

  const payment: PaymentRecord = {
    id: crypto.randomUUID(),
    receiptNumber: nextReceiptNumber(),
    customerId: customer.id,
    memberId: customer.memberId,
    period,
    amount,
    method,
    proofFile,
    paidAt,
    notes,
    recordedById: user.id,
  };
  db.payments.push(payment);
  if (customer.memberId !== user.id) {
    addNotification(
      customer.memberId,
      `Pembayaran Diterima: ${customer.name}`,
      `${user.fullName} mencatat pembayaran ${payment.receiptNumber} sebesar Rp ${amount.toLocaleString('id-ID')} (${method === 'transfer' ? 'Transfer' : 'Tunai'}) untuk periode ${period}.`,
      'pembayaran',
      customer.id
    );
  }
  if (user.role === 'member') {
    const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
    for (const su of superUsers) {
      addNotification(
        su.id,
        `Pembayaran Masuk: ${customer.name}`,
        `Member ${user.fullName} mencatat ${payment.receiptNumber} sebesar Rp ${amount.toLocaleString('id-ID')} (${method === 'transfer' ? 'Transfer' : 'Tunai'}) periode ${period}.`,
        'pembayaran',
        customer.id
      );
    }
  }
  logActivity({
    category: 'payment',
    action: 'PAYMENT_CREATE',
    description: `Mencatat pembayaran ${payment.receiptNumber} sebesar Rp ${amount.toLocaleString('id-ID')} (${method}) untuk ${customer.name} periode ${period}.`,
    req,
    targetType: 'payment',
    targetId: payment.id,
    targetLabel: `${payment.receiptNumber} · ${customer.name}`,
    metadata: { amount, method, period, hasProof: Boolean(proofFile) },
  });
  saveDb();

  res.status(201).json(formatPaymentView(payment));
});

app.delete('/api/payments/:id', requireAuth, (req, res) => {
  const user = req.user!;
  const idx = db.payments.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Data pembayaran tidak ditemukan.' });
    return;
  }
  const payment = db.payments[idx];
  if (user.role !== 'super_user' && payment.memberId !== user.id) {
    res.status(403).json({ error: 'Anda tidak memiliki akses menghapus pembayaran ini.' });
    return;
  }
  removeUploadedFile(payment.proofFile);
  db.payments.splice(idx, 1);
  logActivity({
    category: 'payment',
    action: 'PAYMENT_DELETE',
    description: `Menghapus pembayaran ${payment.receiptNumber} sebesar Rp ${payment.amount.toLocaleString('id-ID')} periode ${payment.period}.`,
    req,
    targetType: 'payment',
    targetId: payment.id,
    targetLabel: payment.receiptNumber,
    status: 'warning',
    metadata: { amount: payment.amount, period: payment.period },
  });
  saveDb();
  res.json({ message: 'Pembayaran berhasil dihapus.' });
});

// Network disconnect / reconnect requests
app.get('/api/network-requests', requireAuth, (req, res) => {
  const user = req.user!;
  const statusFilter = cleanText(req.query.status, 24);
  let list = db.networkRequests.filter((r) => user.role === 'super_user' || r.memberId === user.id);
  if (statusFilter === 'menunggu' || statusFilter === 'disetujui' || statusFilter === 'ditolak') {
    list = list.filter((r) => r.status === statusFilter);
  }
  const views = list.map(formatRequestView).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(views);
});

app.post('/api/network-requests', requireAuth, (req, res) => {
  const user = req.user!;
  const customerId = cleanText(req.body?.customerId, 64);
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }
  if (user.role !== 'super_user' && customer.memberId !== user.id) {
    res.status(403).json({ error: 'Anda tidak memiliki akses mengajukan pelanggan ini.' });
    return;
  }

  const type: RequestType = req.body?.type === 'sambung' ? 'sambung' : 'putus';
  const reason = cleanText(req.body?.reason, 280);
  if (!reason) {
    res.status(400).json({ error: 'Alasan pengajuan wajib diisi.' });
    return;
  }
  if (type === 'putus' && customer.networkStatus === 'diputus') {
    res.status(400).json({ error: 'Jaringan pelanggan ini sudah dalam status diputus.' });
    return;
  }
  if (type === 'sambung' && customer.networkStatus === 'aktif') {
    res.status(400).json({ error: 'Jaringan pelanggan ini sudah aktif.' });
    return;
  }
  if (db.networkRequests.some((r) => r.customerId === customer.id && r.status === 'menunggu')) {
    res.status(409).json({ error: 'Masih ada pengajuan menunggu ACC untuk pelanggan ini.' });
    return;
  }

  const requestRecord: NetworkRequestRecord = {
    id: crypto.randomUUID(),
    customerId: customer.id,
    memberId: customer.memberId,
    type,
    reason,
    status: 'menunggu',
    decisionNote: '',
    decidedById: null,
    createdAt: new Date().toISOString(),
    decidedAt: null,
  };
  db.networkRequests.push(requestRecord);

  // Notify all active Super Users (except actor)
  const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
  for (const su of superUsers) {
    addNotification(
      su.id,
      type === 'putus'
        ? `Pengajuan Putus: ${customer.name}`
        : `Pengajuan Sambung Kembali: ${customer.name}`,
      `${user.fullName} mengajukan ${type === 'putus' ? 'pemutusan' : 'penyambungan kembali'} untuk ${customer.name} (${customer.code}). Alasan: ${reason}`,
      'pengajuan',
      customer.id
    );
  }

  logActivity({
    category: 'network',
    action: type === 'putus' ? 'NETWORK_REQ_DISCONNECT' : 'NETWORK_REQ_RECONNECT',
    description: `${user.fullName} mengajukan ${type === 'putus' ? 'pemutusan' : 'penyambungan kembali'} jaringan ${customer.name} (${customer.code}).`,
    req,
    targetType: 'network_request',
    targetId: requestRecord.id,
    targetLabel: `${customer.name} (${customer.code})`,
    metadata: { type, reason },
  });
  saveDb();
  res.status(201).json(formatRequestView(requestRecord));
});

app.post('/api/network-requests/:id/decide', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const requestRecord = db.networkRequests.find((r) => r.id === req.params.id);
  if (!requestRecord) {
    res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
    return;
  }
  if (requestRecord.status !== 'menunggu') {
    res.status(400).json({ error: 'Pengajuan ini sudah diproses sebelumnya.' });
    return;
  }
  const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
  if (!decision) {
    res.status(400).json({ error: 'Keputusan tidak valid.' });
    return;
  }
  const decisionNote = cleanText(req.body?.decisionNote, 240);
  const now = new Date().toISOString();
  const customer = db.customers.find((c) => c.id === requestRecord.customerId);

  requestRecord.status = decision === 'approve' ? 'disetujui' : 'ditolak';
  requestRecord.decisionNote = decisionNote;
  requestRecord.decidedById = user.id;
  requestRecord.decidedAt = now;

  if (customer && decision === 'approve') {
    customer.networkStatus = requestRecord.type === 'putus' ? 'diputus' : 'aktif';
    customer.updatedAt = now;

    db.networkLogs.unshift({
      id: crypto.randomUUID(),
      customerId: customer.id,
      memberId: customer.memberId,
      action: requestRecord.type,
      actorName: user.fullName,
      note: decisionNote || requestRecord.reason,
      createdAt: now,
    });
  }

  const label = customer ? `${customer.name} (${customer.code})` : 'pelanggan';
  const noteSuffix = decisionNote ? ` Catatan: ${decisionNote}` : '';
  if (decision === 'approve') {
    addNotification(
      requestRecord.memberId,
      requestRecord.type === 'putus'
        ? `ACC Pemutusan: ${customer?.name || 'Pelanggan'}`
        : `ACC Sambung Kembali: ${customer?.name || 'Pelanggan'}`,
      requestRecord.type === 'putus'
        ? `Jaringan ${label} telah resmi DIPUTUS oleh Super User (${user.fullName}).${noteSuffix}`
        : `Jaringan ${label} telah resmi DISAMBUNGKAN KEMBALI oleh Super User (${user.fullName}).${noteSuffix}`,
      requestRecord.type,
      requestRecord.customerId
    );
  } else {
    addNotification(
      requestRecord.memberId,
      `Pengajuan Ditolak: ${customer?.name || 'Pelanggan'}`,
      `Pengajuan ${requestRecord.type === 'putus' ? 'pemutusan' : 'penyambungan kembali'} untuk ${label} ditolak oleh ${user.fullName}.${noteSuffix}`,
      'tolak',
      requestRecord.customerId
    );
  }

  logActivity({
    category: 'network',
    action: decision === 'approve' ? `NETWORK_REQ_${requestRecord.type.toUpperCase()}_ACC` : `NETWORK_REQ_${requestRecord.type.toUpperCase()}_REJECT`,
    description: `${user.fullName} ${decision === 'approve' ? 'menyetujui' : 'menolak'} pengajuan ${requestRecord.type} jaringan ${label}.`,
    req,
    targetType: 'network_request',
    targetId: requestRecord.id,
    targetLabel: label,
    status: decision === 'approve' ? 'success' : 'warning',
    metadata: { type: requestRecord.type, decision, decisionNote: decisionNote || undefined },
  });
  saveDb();
  res.json(formatRequestView(requestRecord));
});

// Network change logs (strictly isolated)
app.get('/api/network-logs', requireAuth, (req, res) => {
  const user = req.user!;
  const list = db.networkLogs
    .filter((l) => user.role === 'super_user' || l.memberId === user.id)
    .slice(0, 200)
    .map(formatLogView);
  res.json(list);
});

// Daily automatic billing reminder notifications (deduplicated per user per day)
function syncDueDateNotificationsForUser(user: UserRecord): void {
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentPeriod = getCurrentPeriod();
  const visibleCustomers = db.customers.filter(
    (c) => user.role === 'super_user' || c.memberId === user.id
  );
  if (visibleCustomers.length === 0) return;

  const views = visibleCustomers.map((c) => formatCustomerView(c, currentPeriod));
  const overdue = views.filter((v) => v.billingStatus === 'menunggak');
  const dueSoon = views.filter((v) => v.billingStatus === 'mendekati');

  let changed = false;
  if (overdue.length > 0) {
    const overdueTitle = 'Pengingat Tagihan Menunggak';
    const alreadySent = db.notifications.some(
      (n) =>
        n.userId === user.id &&
        n.title === overdueTitle &&
        n.createdAt.slice(0, 10) === todayStr
    );
    if (!alreadySent) {
      const totalAmt = overdue.reduce((s, v) => s + v.monthlyPrice, 0);
      addNotification(
        user.id,
        overdueTitle,
        `Terdapat ${overdue.length} pelanggan dengan tagihan menunggak periode ${currentPeriod} (total Rp ${totalAmt.toLocaleString('id-ID')}). Segera kirim pengingat WhatsApp.`,
        'info'
      );
      changed = true;
    }
  }

  if (dueSoon.length > 0) {
    const soonTitle = 'Pengingat Jatuh Tempo Terdekat';
    const alreadySent = db.notifications.some(
      (n) =>
        n.userId === user.id &&
        n.title === soonTitle &&
        n.createdAt.slice(0, 10) === todayStr
    );
    if (!alreadySent) {
      const totalAmt = dueSoon.reduce((s, v) => s + v.monthlyPrice, 0);
      addNotification(
        user.id,
        soonTitle,
        `${dueSoon.length} pelanggan mendekati tanggal jatuh tempo periode ${currentPeriod} (total Rp ${totalAmt.toLocaleString('id-ID')}).`,
        'info'
      );
      changed = true;
    }
  }

  if (changed) saveDb();
}

// Notifications
app.get('/api/notifications', requireAuth, (req, res) => {
  const user = req.user!;
  syncDueDateNotificationsForUser(user);
  const list = db.notifications
    .filter((n) => n.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
  res.json(list);
});

app.post('/api/notifications/test', requireAuth, (req, res) => {
  const user = req.user!;
  const notif = addNotification(
    user.id,
    'Notifikasi Aktif',
    `Pengujian notifikasi untuk akun ${user.fullName} (@${user.username}) berhasil. Sistem pemberitahuan berjalan normal.`,
    'info'
  );
  logActivity({
    category: 'system',
    action: 'NOTIFICATION_TEST',
    description: `${user.fullName} mengirim pengujian notifikasi perangkat.`,
    req,
    targetType: 'notification',
    targetId: notif.id,
  });
  saveDb();
  res.status(201).json(notif);
});

app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
  const user = req.user!;
  const notif = db.notifications.find((n) => n.id === req.params.id && n.userId === user.id);
  if (notif) {
    notif.isRead = true;
    saveDb();
  }
  const unreadCount = db.notifications.filter((n) => n.userId === user.id && !n.isRead).length;
  res.json({ ok: true, unreadCount });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  const user = req.user!;
  let changed = false;
  for (const n of db.notifications) {
    if (n.userId === user.id && !n.isRead) {
      n.isRead = true;
      changed = true;
    }
  }
  if (changed) saveDb();
  res.json({ ok: true, unreadCount: 0 });
});

// Web Push Notifications (strictly scoped to the authenticated user!)
app.get('/api/push/public-key', requireAuth, (_req, res) => {
  res.json({ publicKey: VAPID_KEYS.publicKey, supported: true });
});

app.get('/api/push/status', requireAuth, (req, res) => {
  const user = req.user!;
  const endpoint = cleanText(req.query.endpoint, 2048);
  const mine = db.pushSubscriptions.filter((s) => s.userId === user.id);
  const hasEndpoint = endpoint ? mine.some((s) => s.endpoint === endpoint) : false;
  res.json({ subscribedCount: mine.length, hasEndpoint });
});

app.post('/api/push/subscribe', requireAuth, (req, res) => {
  const user = req.user!;
  const body = (req.body || {}) as {
    subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    isStandalone?: unknown;
  };
  const sub = body.subscription;
  if (!sub || !isValidPushEndpoint(sub.endpoint)) {
    res.status(400).json({ error: 'Endpoint Web Push tidak valid.' });
    return;
  }
  const p256dh = typeof sub.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
  const authKey = typeof sub.keys?.auth === 'string' ? sub.keys.auth.trim() : '';
  if (!p256dh || !authKey || p256dh.length > 512 || authKey.length > 512) {
    res.status(400).json({ error: 'Kunci enkripsi Web Push tidak lengkap.' });
    return;
  }

  const now = new Date().toISOString();
  const userAgent = cleanText(req.headers['user-agent'], 260);
  const isStandalone = Boolean(body.isStandalone);

  // Deduplicate by endpoint and ALWAYS bind to the currently logged-in user
  // so account switching on the same device never leaks notifications.
  const existing = db.pushSubscriptions.find((s) => s.endpoint === sub.endpoint);
  if (existing) {
    existing.userId = user.id;
    existing.keys = { p256dh, auth: authKey };
    existing.userAgent = userAgent;
    existing.isStandalone = isStandalone;
    existing.updatedAt = now;
  } else {
    db.pushSubscriptions.push({
      id: crypto.randomUUID(),
      userId: user.id,
      endpoint: sub.endpoint,
      keys: { p256dh, auth: authKey },
      userAgent,
      isStandalone,
      createdAt: now,
      updatedAt: now,
    });
  }
  // Keep subscription store bounded per user (latest 12 devices)
  const userSubs = db.pushSubscriptions.filter((s) => s.userId === user.id);
  if (userSubs.length > 12) {
    const removeIds = new Set(
      userSubs
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(12)
        .map((s) => s.id)
    );
    db.pushSubscriptions = db.pushSubscriptions.filter((s) => !removeIds.has(s.id));
  }
  logActivity({
    category: 'system',
    action: 'PUSH_SUBSCRIBE',
    description: `${user.fullName} mengaktifkan langganan Web Push di perangkat${isStandalone ? ' (PWA)' : ''}.`,
    req,
    targetType: 'push',
    metadata: { isStandalone },
  });
  saveDb();
  res.status(201).json({
    ok: true,
    subscribedCount: db.pushSubscriptions.filter((s) => s.userId === user.id).length,
  });
});

app.post('/api/push/unsubscribe', requireAuth, (req, res) => {
  const user = req.user!;
  const body = (req.body || {}) as { endpoint?: unknown };
  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
  const before = db.pushSubscriptions.length;
  if (endpoint) {
    db.pushSubscriptions = db.pushSubscriptions.filter(
      (s) => !(s.userId === user.id && s.endpoint === endpoint)
    );
  }
  if (db.pushSubscriptions.length !== before) {
    saveDb();
  }
  res.json({ ok: true });
});

// Member rankings (anonymizes other members when requested by a Member to keep data strictly private!)
app.get('/api/rankings', requireAuth, (req, res) => {
  const user = req.user!;
  const periodParam = cleanText(req.query.period, 7);
  const period = isValidPeriod(periodParam) ? periodParam : getCurrentPeriod();
  const isSuper = user.role === 'super_user';

  const memberUsers = db.users.filter((u) => u.role === 'member');
  const rawStats = memberUsers.map((m) => {
    const custs = db.customers.filter((c) => c.memberId === m.id);
    const periodPayments = db.payments.filter((p) => p.memberId === m.id && p.period === period);
    const newCustomersCount = custs.filter(
      (c) => (c.createdAt || '').slice(0, 7) === period || (c.installedAt || '').slice(0, 7) === period
    ).length;
    return {
      memberId: m.id,
      fullName: m.fullName,
      username: m.username,
      totalCustomers: custs.length,
      monthlyRevenue: periodPayments.reduce((sum, p) => sum + p.amount, 0),
      newCustomersCount,
      paidCount: periodPayments.length,
    };
  });

  function buildList(
    sortFn: (a: (typeof rawStats)[number], b: (typeof rawStats)[number]) => number
  ): MemberRankingEntry[] {
    const sorted = [...rawStats].sort(sortFn);
    let anonCounter = 1;
    return sorted.map((row, idx) => {
      const isSelf = row.memberId === user.id;
      const shouldHide = !isSuper && !isSelf;
      const label = shouldHide ? `Member Lain #${anonCounter++}` : row.fullName;
      return {
        rank: idx + 1,
        memberId: shouldHide ? `anon-${idx + 1}` : row.memberId,
        displayName: isSelf && !isSuper ? `${row.fullName} (Anda)` : label,
        username: shouldHide ? '' : row.username,
        isSelf,
        isAnonymous: shouldHide,
        totalCustomers: shouldHide ? 0 : row.totalCustomers,
        monthlyRevenue: shouldHide ? 0 : row.monthlyRevenue,
        newCustomersCount: shouldHide ? 0 : row.newCustomersCount,
        paidCount: shouldHide ? 0 : row.paidCount,
      };
    });
  }

  const response: MemberRankingsResponse = {
    period,
    byCustomers: buildList(
      (a, b) => b.totalCustomers - a.totalCustomers || b.monthlyRevenue - a.monthlyRevenue
    ),
    byRevenue: buildList(
      (a, b) => b.monthlyRevenue - a.monthlyRevenue || b.totalCustomers - a.totalCustomers
    ),
    byNewCustomers: buildList(
      (a, b) => b.newCustomersCount - a.newCustomersCount || b.totalCustomers - a.totalCustomers
    ),
  };
  res.json(response);
});

// Helper: compute date range and summary for Harian / Mingguan / Bulanan / Tahunan Member reports
function computeReportDateRange(
  type: ReportPeriodType,
  rawKey: string
): { key: string; label: string; startDate: string; endDate: string; billingPeriod: string } {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  if (type === 'harian') {
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawKey) ? rawKey : todayStr;
    const d = new Date(`${dateStr}T00:00:00`);
    const label = d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    return {
      key: dateStr,
      label: `Harian — ${label}`,
      startDate: dateStr,
      endDate: dateStr,
      billingPeriod: dateStr.slice(0, 7),
    };
  }

  if (type === 'mingguan') {
    const anchorStr = /^\d{4}-\d{2}-\d{2}$/.test(rawKey) ? rawKey : todayStr;
    const anchor = new Date(`${anchorStr}T00:00:00`);
    const day = anchor.getDay(); // 0=Sun..6=Sat
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(anchor);
    start.setDate(anchor.getDate() + diffToMon);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    const endStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    const fmt = (dt: Date) =>
      dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    return {
      key: startStr,
      label: `Mingguan — ${fmt(start)} s/d ${fmt(end)}`,
      startDate: startStr,
      endDate: endStr,
      billingPeriod: endStr.slice(0, 7),
    };
  }

  if (type === 'tahunan') {
    const yearStr = /^\d{4}$/.test(rawKey) ? rawKey : String(now.getFullYear());
    return {
      key: yearStr,
      label: `Tahunan — Tahun ${yearStr}`,
      startDate: `${yearStr}-01-01`,
      endDate: `${yearStr}-12-31`,
      billingPeriod: getCurrentPeriod().startsWith(yearStr) ? getCurrentPeriod() : `${yearStr}-12`,
    };
  }

  // bulanan
  const periodStr = isValidPeriod(rawKey) ? rawKey : getCurrentPeriod();
  const [y, m] = periodStr.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const monthLabel = new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
  return {
    key: periodStr,
    label: `Bulanan — ${monthLabel}`,
    startDate: `${periodStr}-01`,
    endDate: `${periodStr}-${String(lastDay).padStart(2, '0')}`,
    billingPeriod: periodStr,
  };
}

function buildMemberReportSummary(
  memberId: string,
  type: ReportPeriodType,
  rawKey: string
): { key: string; summary: MemberReportSummary } {
  const range = computeReportDateRange(type, rawKey);
  const custs = db.customers.filter((c) => c.memberId === memberId);
  const views = custs.map((c) => formatCustomerView(c, range.billingPeriod));

  // Previous period comparison range
  let prevKey = '';
  if (type === 'harian') {
    const dt = new Date(`${range.startDate}T00:00:00`);
    dt.setDate(dt.getDate() - 1);
    prevKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  } else if (type === 'mingguan') {
    const dt = new Date(`${range.startDate}T00:00:00`);
    dt.setDate(dt.getDate() - 7);
    prevKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  } else if (type === 'tahunan') {
    prevKey = String(Number(range.key) - 1);
  } else {
    prevKey = shiftPeriod(range.key, -1);
  }
  const prevRange = computeReportDateRange(type, prevKey);

  const filterPaymentsForRange = (r: ReturnType<typeof computeReportDateRange>) =>
    db.payments.filter((p) => {
      if (p.memberId !== memberId) return false;
      if (type === 'bulanan') {
        return (
          p.period === r.key ||
          (p.paidAt.slice(0, 10) >= r.startDate && p.paidAt.slice(0, 10) <= r.endDate)
        );
      }
      const d = p.paidAt.slice(0, 10);
      return d >= r.startDate && d <= r.endDate;
    });

  const memberPaymentsAsc = filterPaymentsForRange(range).sort((a, b) =>
    a.paidAt.localeCompare(b.paidAt)
  );
  const prevPayments = filterPaymentsForRange(prevRange);
  const previousRevenue = prevPayments.reduce((sum, p) => sum + p.amount, 0);
  const previousPaidCount = prevPayments.length;

  const tunaiPayments = memberPaymentsAsc.filter((p) => p.method === 'tunai');
  const transferPayments = memberPaymentsAsc.filter((p) => p.method === 'transfer');
  const tunaiAmount = tunaiPayments.reduce((sum, p) => sum + p.amount, 0);
  const transferAmount = transferPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalRevenue = tunaiAmount + transferAmount;
  const revenueGrowthAmount = totalRevenue - previousRevenue;
  const revenueGrowthPct =
    previousRevenue > 0
      ? Number(((revenueGrowthAmount / previousRevenue) * 100).toFixed(1))
      : totalRevenue > 0
      ? 100
      : 0;

  // Compute running balance chronologically then present newest first
  let running = 0;
  const itemsAsc: ReportPaymentItem[] = memberPaymentsAsc.map((p) => {
    running += p.amount;
    const cust = db.customers.find((c) => c.id === p.customerId);
    const pkg = cust ? db.packages.find((k) => k.id === cust.packageId) : null;
    const recorder = db.users.find((u) => u.id === p.recordedById);
    return {
      receiptNumber: p.receiptNumber,
      customerName: cust?.name || 'Pelanggan dihapus',
      customerCode: cust?.code || '-',
      customerPhone: cust?.phone || '',
      packageName: pkg?.name || '-',
      period: p.period,
      method: p.method,
      amount: p.amount,
      paidAt: p.paidAt,
      notes: p.notes || '',
      recordedByName: recorder?.fullName || '-',
      runningTotal: running,
    };
  });
  const items = itemsAsc.reverse();

  // New customers during range
  const newCustomerRecords = custs
    .filter((c) => {
      const d = (c.installedAt || c.createdAt || '').slice(0, 10);
      return d >= range.startDate && d <= range.endDate;
    })
    .sort((a, b) => (b.installedAt || b.createdAt).localeCompare(a.installedAt || a.createdAt));

  const newCustomers: ReportNewCustomerItem[] = newCustomerRecords.map((c) => {
    const pkg = db.packages.find((k) => k.id === c.packageId);
    return {
      customerCode: c.code,
      customerName: c.name,
      phone: c.phone,
      packageName: pkg?.name || '-',
      monthlyPrice: pkg?.price || 0,
      installedAt: c.installedAt || c.createdAt.slice(0, 10),
      networkStatus: c.networkStatus,
    };
  });
  const newCustomersMonthlyPotential = newCustomers.reduce((sum, c) => sum + c.monthlyPrice, 0);

  // Expected revenue, collection rate & AR aging for billingPeriod
  const expectedRevenue = views.reduce((sum, v) => sum + v.monthlyPrice, 0);
  const paidCustomerViews = views.filter((v) => v.billingStatus === 'lunas');
  const unpaidCustomerViews = views.filter((v) => v.billingStatus !== 'lunas');
  const paidCustomersRevenue = paidCustomerViews.reduce((sum, v) => sum + v.monthlyPrice, 0);
  const collectionRatePct =
    expectedRevenue > 0
      ? Number(Math.min(100, (paidCustomersRevenue / expectedRevenue) * 100).toFixed(1))
      : 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const receivables: ReportReceivableItem[] = unpaidCustomerViews
    .map((v) => {
      const due = new Date(`${v.dueDateForPeriod}T00:00:00`);
      const diffMs = today.getTime() - due.getTime();
      const daysOverdue = Math.floor(diffMs / 86_400_000);
      let bucket: ReportReceivableItem['bucket'] = 'belum_jt';
      if (daysOverdue > 30) bucket = 'd30_plus';
      else if (daysOverdue >= 15) bucket = 'd15_30';
      else if (daysOverdue >= 1) bucket = 'd1_14';
      else if (daysOverdue >= -5) bucket = 'mendekati';
      return {
        customerId: v.id,
        customerCode: v.code,
        customerName: v.name,
        phone: v.phone,
        address: v.address,
        packageName: v.packageName,
        monthlyPrice: v.monthlyPrice,
        dueDate: v.dueDateForPeriod,
        daysOverdue: Math.max(0, daysOverdue),
        billingStatus: v.billingStatus,
        networkStatus: v.networkStatus,
        bucket,
      };
    })
    .sort((a, b) => b.daysOverdue - a.daysOverdue || a.customerName.localeCompare(b.customerName));

  const bucketDefs: Array<{ key: ReportReceivableItem['bucket']; label: string }> = [
    { key: 'belum_jt', label: 'Belum Jatuh Tempo' },
    { key: 'mendekati', label: 'Mendekati (≤ 5 hari)' },
    { key: 'd1_14', label: 'Menunggak 1–14 hari' },
    { key: 'd15_30', label: 'Menunggak 15–30 hari' },
    { key: 'd30_plus', label: 'Menunggak > 30 hari' },
  ];
  const agingBuckets: ReportAgingBucket[] = bucketDefs.map((b) => {
    const matched = receivables.filter((r) => r.bucket === b.key);
    return {
      key: b.key,
      label: b.label,
      count: matched.length,
      amount: matched.reduce((sum, r) => sum + r.monthlyPrice, 0),
    };
  });

  const totalReceivables = receivables.reduce((sum, r) => sum + r.monthlyPrice, 0);
  const overdueReceivables = receivables
    .filter((r) => r.bucket === 'd1_14' || r.bucket === 'd15_30' || r.bucket === 'd30_plus')
    .reduce((sum, r) => sum + r.monthlyPrice, 0);
  const dueSoonReceivables = receivables
    .filter((r) => r.bucket === 'mendekati')
    .reduce((sum, r) => sum + r.monthlyPrice, 0);
  const unpaidNotDueReceivables = receivables
    .filter((r) => r.bucket === 'belum_jt')
    .reduce((sum, r) => sum + r.monthlyPrice, 0);

  // Financial breakdown per WiFi package
  const packageMap = new Map<string, ReportPackageBreakdownItem>();
  for (const v of views) {
    const pkg = db.packages.find((k) => k.id === v.packageId);
    let entry = packageMap.get(v.packageId);
    if (!entry) {
      entry = {
        packageId: v.packageId,
        packageName: v.packageName,
        speedMbps: pkg?.speedMbps || v.speedMbps,
        price: v.monthlyPrice,
        customerCount: 0,
        paidCount: 0,
        unpaidCount: 0,
        potentialRevenue: 0,
        realizedRevenue: 0,
        outstandingAmount: 0,
      };
      packageMap.set(v.packageId, entry);
    }
    entry.customerCount += 1;
    entry.potentialRevenue += v.monthlyPrice;
    if (v.billingStatus === 'lunas') {
      entry.paidCount += 1;
      entry.realizedRevenue += v.paymentForPeriod?.amount || v.monthlyPrice;
    } else {
      entry.unpaidCount += 1;
      entry.outstandingAmount += v.monthlyPrice;
    }
  }
  const packageBreakdown = Array.from(packageMap.values()).sort(
    (a, b) => b.potentialRevenue - a.potentialRevenue
  );

  // Timeline (daily / monthly breakdown of cash inflow)
  const timelineMap = new Map<string, ReportTimelinePoint>();
  if (type === 'tahunan') {
    const yearStr = range.key;
    for (let m = 1; m <= 12; m++) {
      const k = `${yearStr}-${String(m).padStart(2, '0')}`;
      const label = new Date(Number(yearStr), m - 1, 1).toLocaleDateString('id-ID', {
        month: 'short',
      });
      timelineMap.set(k, { key: k, label, count: 0, transferAmount: 0, tunaiAmount: 0, totalAmount: 0 });
    }
    for (const p of memberPaymentsAsc) {
      const k = p.paidAt.slice(0, 7);
      const bucket = timelineMap.get(k);
      if (!bucket) continue;
      bucket.count += 1;
      if (p.method === 'transfer') bucket.transferAmount += p.amount;
      else bucket.tunaiAmount += p.amount;
      bucket.totalAmount += p.amount;
    }
  } else {
    for (const p of memberPaymentsAsc) {
      const d = p.paidAt.slice(0, 10);
      let bucket = timelineMap.get(d);
      if (!bucket) {
        const dt = new Date(`${d}T00:00:00`);
        const label = dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
        bucket = { key: d, label, count: 0, transferAmount: 0, tunaiAmount: 0, totalAmount: 0 };
        timelineMap.set(d, bucket);
      }
      bucket.count += 1;
      if (p.method === 'transfer') bucket.transferAmount += p.amount;
      else bucket.tunaiAmount += p.amount;
      bucket.totalAmount += p.amount;
    }
  }
  const timeline = Array.from(timelineMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  // Network activity logs in period
  const memberCustIds = new Set(custs.map((c) => c.id));
  const netLogs: ReportNetworkLogItem[] = db.networkLogs
    .filter((l) => {
      if (!memberCustIds.has(l.customerId)) return false;
      const d = l.createdAt.slice(0, 10);
      return d >= range.startDate && d <= range.endDate;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((l) => {
      const cust = custs.find((c) => c.id === l.customerId);
      return {
        customerCode: cust?.code || '-',
        customerName: cust?.name || 'Pelanggan',
        action: l.action,
        note: l.note,
        actorName: l.actorName || '-',
        createdAt: l.createdAt,
      };
    });

  // Pending requests for this member
  const disconnectRequests = db.networkRequests.filter(
    (r) => r.memberId === memberId && r.status === 'menunggu' && r.type === 'putus'
  ).length;
  const reconnectRequests = db.networkRequests.filter(
    (r) => r.memberId === memberId && r.status === 'menunggu' && r.type === 'sambung'
  ).length;
  const newCustomerRequests = db.customerRequests.filter(
    (r) => r.memberId === memberId && r.status === 'menunggu' && (r.requestType || 'baru') === 'baru'
  ).length;

  const activeCustomers = custs.filter((c) => c.networkStatus === 'aktif').length;
  const disconnectedCustomers = custs.filter((c) => c.networkStatus === 'diputus').length;
  const avgPaymentAmount =
    memberPaymentsAsc.length > 0 ? Math.round(totalRevenue / memberPaymentsAsc.length) : 0;
  const arpu = activeCustomers > 0 ? Math.round(totalRevenue / activeCustomers) : 0;
  const transferPct =
    totalRevenue > 0 ? Number(((transferAmount / totalRevenue) * 100).toFixed(1)) : 0;
  const tunaiPct = totalRevenue > 0 ? Number(((tunaiAmount / totalRevenue) * 100).toFixed(1)) : 0;

  return {
    key: range.key,
    summary: {
      type,
      label: range.label,
      startDate: range.startDate,
      endDate: range.endDate,
      totalCustomers: custs.length,
      activeCustomers,
      disconnectedCustomers,
      newCustomersCount: newCustomers.length,
      paidCount: memberPaymentsAsc.length,
      overdueCount: receivables.filter(
        (r) => r.bucket === 'd1_14' || r.bucket === 'd15_30' || r.bucket === 'd30_plus'
      ).length,
      tunaiAmount,
      transferAmount,
      totalRevenue,
      payments: items,
      billingPeriod: range.billingPeriod,
      previousPeriodLabel: prevRange.label,
      previousRevenue,
      previousPaidCount,
      revenueGrowthAmount,
      revenueGrowthPct,
      expectedRevenue,
      collectionRatePct,
      avgPaymentAmount,
      arpu,
      transferCount: transferPayments.length,
      tunaiCount: tunaiPayments.length,
      transferPct,
      tunaiPct,
      paidCustomersCount: paidCustomerViews.length,
      unpaidCustomersCount: unpaidCustomerViews.length,
      dueSoonCount: receivables.filter((r) => r.bucket === 'mendekati').length,
      unpaidNotDueCount: receivables.filter((r) => r.bucket === 'belum_jt').length,
      totalReceivables,
      overdueReceivables,
      dueSoonReceivables,
      unpaidNotDueReceivables,
      newCustomersMonthlyPotential,
      packageBreakdown,
      receivables,
      agingBuckets,
      newCustomers,
      networkActivity: {
        disconnectCount: netLogs.filter((l) => l.action === 'putus').length,
        reconnectCount: netLogs.filter((l) => l.action === 'sambung').length,
        logs: netLogs,
      },
      pendingRequests: {
        disconnectRequests,
        reconnectRequests,
        newCustomerRequests,
      },
      timeline,
    },
  };
}

app.get('/api/member-reports/preview', requireAuth, (req, res) => {
  const user = req.user!;
  const rawType = cleanText(req.query.type, 16) as ReportPeriodType;
  const type: ReportPeriodType =
    rawType === 'harian' || rawType === 'mingguan' || rawType === 'tahunan' ? rawType : 'bulanan';
  const key = cleanText(req.query.key, 16);
  const targetMemberId =
    user.role === 'super_user' && req.query.memberId
      ? cleanText(req.query.memberId, 64)
      : user.id;

  const built = buildMemberReportSummary(targetMemberId, type, key);
  res.json(built);
});

app.get('/api/member-reports/export', requireAuth, (req, res) => {
  const user = req.user!;
  const rawType = cleanText(req.query.type, 16) as ReportPeriodType;
  const type: ReportPeriodType =
    rawType === 'harian' || rawType === 'mingguan' || rawType === 'tahunan' ? rawType : 'bulanan';
  const key = cleanText(req.query.key, 16);
  const targetMemberId =
    user.role === 'super_user' && req.query.memberId
      ? cleanText(req.query.memberId, 64)
      : user.id;
  const targetMember = db.users.find((u) => u.id === targetMemberId);
  const { summary } = buildMemberReportSummary(targetMemberId, type, key);

  const rows: Array<Array<string | number>> = [
    ['LAPORAN KEUANGAN & OPERASIONAL MEMBER'],
    ['Member', targetMember ? `${targetMember.fullName} (@${targetMember.username})` : '-'],
    ['Periode', summary.label],
    ['Rentang Tanggal', `${summary.startDate} s/d ${summary.endDate}`],
    [],
    ['RINGKASAN KEUANGAN', 'NILAI'],
    ['Total Pemasukan (Rp)', summary.totalRevenue],
    ['Pemasukan Transfer / Bank (Rp)', summary.transferAmount],
    ['Pemasukan Tunai / Wajib Setor (Rp)', summary.tunaiAmount],
    ['Periode Sebelumnya (Rp)', summary.previousRevenue ?? 0],
    ['Pertumbuhan (Rp)', summary.revenueGrowthAmount ?? 0],
    ['Pertumbuhan (%)', `${summary.revenueGrowthPct ?? 0}%`],
    ['Target Tagihan Periode (Rp)', summary.expectedRevenue ?? 0],
    ['Kolektibilitas (%)', `${summary.collectionRatePct ?? 0}%`],
    ['Total Piutang Belum Lunas (Rp)', summary.totalReceivables ?? 0],
    ['Piutang Menunggak (Rp)', summary.overdueReceivables ?? 0],
    ['Total Pelanggan', summary.totalCustomers],
    ['Pelanggan Aktif / Diputus', `${summary.activeCustomers} / ${summary.disconnectedCustomers}`],
    ['Pelanggan Baru', summary.newCustomersCount],
    ['Transaksi Lunas', summary.paidCount],
    [],
    ['REKAP PER PAKET WIFI', 'Kecepatan (Mbps)', 'Harga/Bln (Rp)', 'Pelanggan', 'Lunas', 'Belum Bayar', 'Target (Rp)', 'Realisasi (Rp)', 'Piutang (Rp)'],
    ...(summary.packageBreakdown || []).map((p) => [
      p.packageName,
      p.speedMbps,
      p.price,
      p.customerCount,
      p.paidCount,
      p.unpaidCount,
      p.potentialRevenue,
      p.realizedRevenue,
      p.outstandingAmount,
    ]),
    [],
    ['BUKU KAS MASUK (PEMBAYARAN)', 'Tanggal', 'Kode Plg', 'Nama Pelanggan', 'Paket', 'Metode', 'Nominal (Rp)', 'Saldo Berjalan (Rp)', 'Catatan'],
    ...summary.payments.map((p) => [
      p.receiptNumber,
      p.paidAt.slice(0, 10),
      p.customerCode,
      p.customerName,
      p.packageName,
      p.method === 'transfer' ? 'Transfer' : 'Tunai',
      p.amount,
      p.runningTotal ?? '',
      p.notes || '',
    ]),
    [],
    ['DAFTAR PIUTANG & TUNGGAKAN', 'Nama Pelanggan', 'No. HP', 'Paket', 'Jatuh Tempo', 'Lewat (Hari)', 'Status Jaringan', 'Nominal (Rp)'],
    ...(summary.receivables || []).map((r) => [
      r.customerCode,
      r.customerName,
      r.phone,
      r.packageName,
      r.dueDate,
      r.daysOverdue,
      r.networkStatus,
      r.monthlyPrice,
    ]),
  ];

  const safeSlug = (targetMember?.username || 'member').replace(/[^a-zA-Z0-9_-]/g, '');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="laporan-member-${safeSlug}-${key || type}.csv"`);
  res.send('\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
});

app.get('/api/member-reports', requireAuth, (req, res) => {
  const user = req.user!;
  const memberIdFilter = cleanText(req.query.memberId, 64);
  const typeFilter = cleanText(req.query.type, 16);

  let list = db.memberReports.filter((r) => user.role === 'super_user' || r.memberId === user.id);
  if (user.role === 'super_user' && memberIdFilter && memberIdFilter !== 'all') {
    list = list.filter((r) => r.memberId === memberIdFilter);
  }
  if (
    typeFilter === 'harian' ||
    typeFilter === 'mingguan' ||
    typeFilter === 'bulanan' ||
    typeFilter === 'tahunan'
  ) {
    list = list.filter((r) => r.type === typeFilter);
  }

  res.json(list.map(formatMemberReportView).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

app.post('/api/member-reports', requireAuth, (req, res) => {
  const user = req.user!;
  const rawType = cleanText(req.body?.type, 16) as ReportPeriodType;
  const type: ReportPeriodType =
    rawType === 'harian' || rawType === 'mingguan' || rawType === 'tahunan' ? rawType : 'bulanan';
  const rawKey = cleanText(req.body?.key, 16);
  const note = cleanText(req.body?.note, 400);

  const built = buildMemberReportSummary(user.id, type, rawKey);
  const report: MemberReportRecord = {
    id: crypto.randomUUID(),
    reportNumber: nextReportNumber(),
    memberId: user.id,
    type,
    periodKey: built.key,
    label: built.summary.label,
    note,
    status: 'terkirim',
    superUserReply: '',
    confirmedById: null,
    summary: built.summary,
    createdAt: new Date().toISOString(),
    confirmedAt: null,
  };
  db.memberReports.unshift(report);

  // Also post into direct chat thread if note exists or as summary notice
  const chatText =
    `Mengirim Laporan ${report.reportNumber} (${report.label}). ` +
    `Total pemasukan: Rp ${built.summary.totalRevenue.toLocaleString('id-ID')} (${built.summary.paidCount} transaksi).` +
    (note ? `\nCatatan: ${note}` : '');
  db.messages.push({
    id: crypto.randomUUID(),
    memberId: user.id,
    senderId: user.id,
    senderName: user.fullName,
    senderRole: user.role,
    body: chatText.slice(0, 1000),
    reportId: report.id,
    readBySuperUser: user.role === 'super_user',
    readByMember: true,
    createdAt: report.createdAt,
  });

  const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
  for (const su of superUsers) {
    addNotification(
      su.id,
      `Laporan ${type.charAt(0).toUpperCase() + type.slice(1)} dari ${user.fullName}`,
      `${report.reportNumber} · ${report.label}. Pemasukan Rp ${built.summary.totalRevenue.toLocaleString('id-ID')}.`,
      'laporan'
    );
  }
  logActivity({
    category: 'report',
    action: 'MEMBER_REPORT_SUBMIT',
    description: `${user.fullName} mengirim laporan ${report.reportNumber} (${report.label}) sebesar Rp ${built.summary.totalRevenue.toLocaleString('id-ID')}.`,
    req,
    targetType: 'report',
    targetId: report.id,
    targetLabel: report.reportNumber,
    metadata: { type, periodKey: built.key, totalRevenue: built.summary.totalRevenue },
  });
  saveDb();
  res.status(201).json(formatMemberReportView(report));
});

app.post('/api/member-reports/:id/ack', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const report = db.memberReports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    return;
  }
  const reply = cleanText(req.body?.reply, 400);
  report.status = 'dikonfirmasi';
  report.superUserReply = reply;
  report.confirmedById = user.id;
  report.confirmedAt = new Date().toISOString();

  if (report.memberId !== user.id) {
    addNotification(
      report.memberId,
      `Laporan Dikonfirmasi: ${report.reportNumber}`,
      `Super User (${user.fullName}) telah memeriksa dan mengonfirmasi laporan ${report.label}.${reply ? ` Balasan: ${reply}` : ''}`,
      'laporan'
    );
  }
  logActivity({
    category: 'report',
    action: 'MEMBER_REPORT_ACK',
    description: `${user.fullName} mengonfirmasi laporan ${report.reportNumber} (${report.label}).`,
    req,
    targetType: 'report',
    targetId: report.id,
    targetLabel: report.reportNumber,
  });
  saveDb();
  res.json(formatMemberReportView(report));
});

// Direct chat between Member and Super User (strict thread isolation per Member!)
app.get('/api/messages/threads', requireAuth, (req, res) => {
  const user = req.user!;
  if (user.role === 'super_user') {
    const members = db.users.filter((u) => u.role === 'member');
    const threads: ChatThreadSummary[] = members
      .map((m) => {
        const msgs = db.messages.filter((msg) => msg.memberId === m.id);
        const last = msgs.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const unreadCount = msgs.filter((msg) => msg.senderRole === 'member' && !msg.readBySuperUser).length;
        return {
          memberId: m.id,
          memberName: m.fullName,
          memberUsername: m.username,
          memberPhone: m.phone,
          lastMessage: last?.body || '',
          lastMessageAt: last?.createdAt || null,
          unreadCount,
        };
      })
      .sort((a, b) => (b.lastMessageAt || '').localeCompare(a.lastMessageAt || '') || a.memberName.localeCompare(b.memberName));
    res.json(threads);
    return;
  }

  const msgs = db.messages.filter((msg) => msg.memberId === user.id);
  const last = msgs.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const unreadCount = msgs.filter((msg) => msg.senderRole === 'super_user' && !msg.readByMember).length;
  res.json([
    {
      memberId: user.id,
      memberName: 'Super User',
      memberUsername: 'admin',
      memberPhone: db.companyProfile.whatsapp || db.companyProfile.phone || '',
      lastMessage: last?.body || '',
      lastMessageAt: last?.createdAt || null,
      unreadCount,
    },
  ]);
});

app.get('/api/messages', requireAuth, (req, res) => {
  const user = req.user!;
  const targetMemberId =
    user.role === 'super_user' ? cleanText(req.query.memberId, 64) : user.id;

  if (!targetMemberId) {
    res.json([]);
    return;
  }
  const list = db.messages
    .filter((m) => m.memberId === targetMemberId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-200);
  res.json(list);
});

app.post('/api/messages', requireAuth, (req, res) => {
  const user = req.user!;
  const body = cleanText(req.body?.body, 1000);
  if (!body) {
    res.status(400).json({ error: 'Isi pesan tidak boleh kosong.' });
    return;
  }
  const targetMemberId =
    user.role === 'super_user' ? cleanText(req.body?.memberId, 64) : user.id;
  if (!targetMemberId) {
    res.status(400).json({ error: 'Pilih akun Member tujuan.' });
    return;
  }
  if (user.role === 'super_user' && !db.users.some((u) => u.id === targetMemberId && u.role === 'member')) {
    res.status(404).json({ error: 'Akun Member tidak ditemukan.' });
    return;
  }

  const msg: DirectMessageItem = {
    id: crypto.randomUUID(),
    memberId: targetMemberId,
    senderId: user.id,
    senderName: user.fullName,
    senderRole: user.role,
    body,
    reportId: req.body?.reportId ? cleanText(req.body.reportId, 64) : null,
    readBySuperUser: user.role === 'super_user',
    readByMember: user.role === 'member',
    createdAt: new Date().toISOString(),
  };
  db.messages.push(msg);

  if (user.role === 'member') {
    const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive && u.id !== user.id);
    for (const su of superUsers) {
      addNotification(su.id, `Pesan dari ${user.fullName}`, body.slice(0, 140), 'pesan');
    }
  } else if (targetMemberId !== user.id) {
    addNotification(targetMemberId, `Balasan Super User`, body.slice(0, 140), 'pesan');
  }
  logActivity({
    category: 'message',
    action: 'MESSAGE_SEND',
    description: `${user.fullName} mengirim pesan chat ke ${user.role === 'super_user' ? 'Member' : 'Super User'}.`,
    req,
    targetType: 'message',
    targetId: msg.id,
    metadata: { length: body.length, hasReportRef: Boolean(msg.reportId) },
  });
  saveDb();
  res.status(201).json(msg);
});

app.post('/api/messages/read', requireAuth, (req, res) => {
  const user = req.user!;
  const targetMemberId =
    user.role === 'super_user' ? cleanText(req.body?.memberId, 64) : user.id;
  if (!targetMemberId) {
    res.json({ ok: true });
    return;
  }
  let changed = false;
  for (const m of db.messages) {
    if (m.memberId !== targetMemberId) continue;
    if (user.role === 'super_user' && !m.readBySuperUser) {
      m.readBySuperUser = true;
      changed = true;
    } else if (user.role === 'member' && !m.readByMember) {
      m.readByMember = true;
      changed = true;
    }
  }
  if (changed) saveDb();
  res.json({ ok: true });
});

// Dashboard & Financial report aggregation
app.get('/api/dashboard', requireAuth, (req, res) => {
  const user = req.user!;
  const periodParam = cleanText(req.query.period, 7);
  const period = isValidPeriod(periodParam) ? periodParam : getCurrentPeriod();
  const monthsCount = Math.max(3, Math.min(12, Math.round(Number(req.query.months) || 6)));

  const scopedCustomers = db.customers.filter((c) => user.role === 'super_user' || c.memberId === user.id);
  const customerViews = scopedCustomers.map((c) => formatCustomerView(c, period));
  const scopedPayments = db.payments.filter((p) => user.role === 'super_user' || p.memberId === user.id);
  const periodPayments = scopedPayments.filter((p) => p.period === period);

  const monthlyRevenue = periodPayments.reduce((s, p) => s + p.amount, 0);
  const monthlyTunai = periodPayments.filter((p) => p.method === 'tunai').reduce((s, p) => s + p.amount, 0);
  const monthlyTransfer = periodPayments.filter((p) => p.method === 'transfer').reduce((s, p) => s + p.amount, 0);
  const expectedRevenue = customerViews
    .filter((c) => c.networkStatus === 'aktif')
    .reduce((s, c) => s + c.monthlyPrice, 0);

  const paidCount = customerViews.filter((c) => c.billingStatus === 'lunas').length;
  const overdueCount = customerViews.filter((c) => c.billingStatus === 'menunggak').length;
  const dueSoonCount = customerViews.filter((c) => c.billingStatus === 'mendekati').length;
  const disconnectedCustomers = customerViews.filter((c) => c.networkStatus === 'diputus').length;
  const activeCustomers = customerViews.filter((c) => c.networkStatus === 'aktif').length;
  const unpaidCount = customerViews.filter((c) => c.billingStatus !== 'lunas').length;

  const monthlySeries: MonthlyRevenuePoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const p = shiftPeriod(period, -i);
    const slice = scopedPayments.filter((pay) => pay.period === p);
    const tunai = slice.filter((pay) => pay.method === 'tunai').reduce((s, pay) => s + pay.amount, 0);
    const transfer = slice.filter((pay) => pay.method === 'transfer').reduce((s, pay) => s + pay.amount, 0);
    monthlySeries.push({
      period: p,
      label: formatMonthShort(p),
      tunai,
      transfer,
      total: tunai + transfer,
      count: slice.length,
    });
  }

  const memberBreakdown =
    user.role === 'super_user'
      ? db.users
          .filter((u) => u.role === 'member' || scopedCustomers.some((c) => c.memberId === u.id))
          .map((u) => {
            const custs = customerViews.filter((c) => c.memberId === u.id);
            const rev = periodPayments.filter((p) => p.memberId === u.id).reduce((s, p) => s + p.amount, 0);
            return {
              memberId: u.id,
              fullName: u.role === 'super_user' ? `${u.fullName} (Super User)` : u.fullName,
              username: u.username,
              customerCount: custs.length,
              paidCount: custs.filter((c) => c.billingStatus === 'lunas').length,
              overdueCount: custs.filter((c) => c.billingStatus === 'menunggak').length,
              disconnectedCount: custs.filter((c) => c.networkStatus === 'diputus').length,
              revenue: rev,
            };
          })
          .sort((a, b) => b.revenue - a.revenue || b.customerCount - a.customerCount)
      : [];

  const packageBreakdown = db.packages.map((pkg) => {
    const custs = customerViews.filter((c) => c.packageId === pkg.id);
    return {
      packageId: pkg.id,
      name: pkg.name,
      speedMbps: pkg.speedMbps,
      price: pkg.price,
      customerCount: custs.length,
      monthlyPotential: custs.filter((c) => c.networkStatus === 'aktif').length * pkg.price,
    };
  });

  const attentionCustomers = customerViews
    .filter((c) => c.billingStatus === 'menunggak' || c.billingStatus === 'mendekati' || c.networkStatus === 'diputus')
    .sort((a, b) => {
      const rank = { menunggak: 0, diputus: 1, mendekati: 2, belum_bayar: 3, lunas: 4 };
      return rank[a.billingStatus] - rank[b.billingStatus] || a.dueDateForPeriod.localeCompare(b.dueDateForPeriod);
    })
    .slice(0, 8);

  const recentLogs = db.networkLogs
    .filter((l) => user.role === 'super_user' || l.memberId === user.id)
    .slice(0, 6)
    .map(formatLogView);

  const data: DashboardData = {
    period,
    summary: {
      totalCustomers: customerViews.length,
      activeCustomers,
      disconnectedCustomers,
      paidCount,
      unpaidCount,
      overdueCount,
      dueSoonCount,
      monthlyRevenue,
      monthlyTunai,
      monthlyTransfer,
      expectedRevenue,
      pendingRequestsCount: db.networkRequests.filter(
        (r) => r.status === 'menunggu' && (user.role === 'super_user' || r.memberId === user.id)
      ).length,
      pendingCustomerRequestsCount: db.customerRequests.filter(
        (r) => r.status === 'menunggu' && (user.role === 'super_user' || r.memberId === user.id)
      ).length,
      unreadReportsCount:
        user.role === 'super_user'
          ? db.memberReports.filter((r) => r.status === 'terkirim').length
          : 0,
      unreadMessagesCount:
        user.role === 'super_user'
          ? db.messages.filter((m) => m.senderRole === 'member' && !m.readBySuperUser).length
          : db.messages.filter((m) => m.memberId === user.id && m.senderRole === 'super_user' && !m.readByMember).length,
      unreadNotificationsCount: db.notifications.filter((n) => n.userId === user.id && !n.isRead).length,
      memberCount: db.users.filter((u) => u.role === 'member').length,
    },
    monthlySeries,
    memberBreakdown,
    packageBreakdown,
    attentionCustomers,
    recentLogs,
  };
  res.json(data);
});

// ============================================================
// Super User Expenses (Pengeluaran Usaha Detail) & Full Accounting
// ============================================================
function nextExpenseVoucher(dateStr: string): string {
  const yyyymm = dateStr.slice(0, 7).replace('-', '') || getCurrentPeriod().replace('-', '');
  const seq = db.counters.expense || 1;
  db.counters.expense = seq + 1;
  return `EXP-${yyyymm}-${String(seq).padStart(4, '0')}`;
}

function formatExpenseView(e: ExpenseRecord): ExpenseView {
  const acct = getAccountMeta(e.accountCode);
  const recorder = db.users.find((u) => u.id === e.recordedById);
  return {
    id: e.id,
    voucherNumber: e.voucherNumber,
    date: e.date,
    period: e.period,
    accountCode: acct.code,
    accountName: acct.name,
    accountType: acct.type,
    title: e.title,
    vendor: e.vendor,
    quantity: e.quantity,
    unit: e.unit,
    unitPrice: e.unitPrice,
    subtotal: e.subtotal,
    taxAmount: e.taxAmount,
    totalAmount: e.totalAmount,
    method: e.method,
    referenceNumber: e.referenceNumber,
    notes: e.notes,
    receiptPhotoFile: e.receiptPhotoFile,
    receiptPhotoUrl: e.receiptPhotoFile
      ? `/api/uploads/expense/${encodeURIComponent(e.receiptPhotoFile)}`
      : null,
    recordedById: e.recordedById,
    recordedByName: recorder?.fullName || 'Super User',
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

function filterExpensesForQuery(query: express.Request['query']): ExpenseView[] {
  const all = query.all === '1' || query.all === 'true';
  const periodParam = cleanText(query.period, 7);
  const accountCode = cleanText(query.accountCode, 16);
  const method = cleanText(query.method, 16);
  const search = cleanText(query.search, 80).toLowerCase();

  let list = [...db.expenses];
  if (!all && isValidPeriod(periodParam)) {
    list = list.filter((e) => e.period === periodParam);
  }
  if (accountCode && accountCode !== 'all') {
    list = list.filter((e) => e.accountCode === accountCode);
  }
  if (method === 'tunai' || method === 'transfer') {
    list = list.filter((e) => e.method === method);
  }
  let views = list.map(formatExpenseView);
  if (search) {
    views = views.filter(
      (e) =>
        e.voucherNumber.toLowerCase().includes(search) ||
        e.title.toLowerCase().includes(search) ||
        e.vendor.toLowerCase().includes(search) ||
        e.accountName.toLowerCase().includes(search) ||
        e.accountCode.toLowerCase().includes(search) ||
        e.referenceNumber.toLowerCase().includes(search) ||
        e.notes.toLowerCase().includes(search)
    );
  }
  return views.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

app.get('/api/accounts', requireAuth, requireSuperUser, (_req, res) => {
  res.json(CHART_OF_ACCOUNTS);
});

app.get('/api/expenses', requireAuth, requireSuperUser, (req, res) => {
  res.json(filterExpensesForQuery(req.query));
});

app.get('/api/expenses/export', requireAuth, requireSuperUser, (req, res) => {
  const rows = filterExpensesForQuery(req.query);
  const headers = [
    'No. Voucher',
    'Tanggal',
    'Periode',
    'Kode Akun',
    'Kategori / Akun Beban',
    'Deskripsi Pengeluaran',
    'Pemasok / Penerima',
    'Qty',
    'Satuan',
    'Harga Satuan (Rp)',
    'Subtotal (Rp)',
    'Pajak / PPN (Rp)',
    'Total (Rp)',
    'Metode Bayar',
    'No. Referensi / Invoice',
    'Catatan',
    'Dicatat Oleh',
  ];
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((e) =>
      [
        e.voucherNumber,
        e.date,
        e.period,
        e.accountCode,
        e.accountName,
        e.title,
        e.vendor,
        e.quantity,
        e.unit,
        e.unitPrice,
        e.subtotal,
        e.taxAmount,
        e.totalAmount,
        e.method === 'transfer' ? 'Transfer' : 'Tunai',
        e.referenceNumber,
        e.notes,
        e.recordedByName,
      ]
        .map(csvCell)
        .join(',')
    ),
  ];
  const label = req.query.all === '1' ? 'semua' : cleanText(req.query.period, 7) || getCurrentPeriod();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="pengeluaran-wifi-${label}.csv"`);
  res.send('\uFEFF' + lines.join('\r\n'));
});

app.post('/api/expenses', requireAuth, requireSuperUser, (req, res) => {
  const user = req.user!;
  const rawDate = cleanText(req.body?.date, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
  const period = date.slice(0, 7);
  const accountCode = cleanText(req.body?.accountCode, 16);
  const title = cleanText(req.body?.title, 160);
  const vendor = cleanText(req.body?.vendor, 100);
  const unit = cleanText(req.body?.unit, 24) || 'unit';
  const referenceNumber = cleanText(req.body?.referenceNumber, 80);
  const notes = cleanText(req.body?.notes, 400);
  const method: PaymentMethod = req.body?.method === 'tunai' ? 'tunai' : 'transfer';

  if (!EXPENSE_ACCOUNT_CODES.has(accountCode)) {
    res.status(400).json({ error: 'Pilih kategori akun beban yang valid.' });
    return;
  }
  if (!title) {
    res.status(400).json({ error: 'Deskripsi pengeluaran wajib diisi.' });
    return;
  }

  const quantity = Math.max(0.01, Number(req.body?.quantity ?? 1));
  const unitPrice = Math.max(0, Math.round(Number(req.body?.unitPrice ?? 0)));
  const taxAmount = Math.max(0, Math.round(Number(req.body?.taxAmount ?? 0)));
  const computedSubtotal = Math.round(quantity * unitPrice);
  const providedSubtotal =
    req.body?.subtotal !== undefined ? Math.max(0, Math.round(Number(req.body.subtotal))) : computedSubtotal;
  const subtotal = unitPrice > 0 ? computedSubtotal : providedSubtotal;
  const totalAmount = subtotal + taxAmount;

  if (!Number.isFinite(totalAmount) || totalAmount < 100) {
    res.status(400).json({ error: 'Nominal pengeluaran tidak valid (minimal Rp 100).' });
    return;
  }

  let receiptPhotoFile: string | null = null;
  if (req.body?.receiptPhotoDataUrl) {
    const saved = saveBase64Image(req.body.receiptPhotoDataUrl, 'expense');
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    receiptPhotoFile = saved.filename;
  }

  const now = new Date().toISOString();
  const record: ExpenseRecord = {
    id: crypto.randomUUID(),
    voucherNumber: nextExpenseVoucher(date),
    date,
    period,
    accountCode,
    title,
    vendor,
    quantity: Number(quantity.toFixed(2)),
    unit,
    unitPrice: unitPrice > 0 ? unitPrice : subtotal,
    subtotal,
    taxAmount,
    totalAmount,
    method,
    referenceNumber,
    notes,
    receiptPhotoFile,
    recordedById: user.id,
    createdAt: now,
    updatedAt: now,
  };
  db.expenses.push(record);
  logActivity({
    category: 'expense',
    action: 'EXPENSE_CREATE',
    description: `Mencatat pengeluaran ${record.voucherNumber} (${record.title}) sebesar Rp ${record.totalAmount.toLocaleString('id-ID')}.`,
    req,
    targetType: 'expense',
    targetId: record.id,
    targetLabel: `${record.voucherNumber} · ${record.title}`,
    metadata: { totalAmount: record.totalAmount, accountCode: record.accountCode, method: record.method },
  });
  saveDb();
  res.status(201).json(formatExpenseView(record));
});

app.put('/api/expenses/:id', requireAuth, requireSuperUser, (req, res) => {
  const record = db.expenses.find((e) => e.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Data pengeluaran tidak ditemukan.' });
    return;
  }
  const rawDate = cleanText(req.body?.date ?? record.date, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : record.date;
  const accountCode = cleanText(req.body?.accountCode ?? record.accountCode, 16);
  const title = cleanText(req.body?.title ?? record.title, 160);
  if (!EXPENSE_ACCOUNT_CODES.has(accountCode)) {
    res.status(400).json({ error: 'Kategori akun beban tidak valid.' });
    return;
  }
  if (!title) {
    res.status(400).json({ error: 'Deskripsi pengeluaran wajib diisi.' });
    return;
  }

  const quantity = Math.max(0.01, Number(req.body?.quantity ?? record.quantity));
  const unitPrice = Math.max(0, Math.round(Number(req.body?.unitPrice ?? record.unitPrice)));
  const taxAmount = Math.max(0, Math.round(Number(req.body?.taxAmount ?? record.taxAmount)));
  const subtotal = unitPrice > 0 ? Math.round(quantity * unitPrice) : Math.max(0, Math.round(Number(req.body?.subtotal ?? record.subtotal)));
  const totalAmount = subtotal + taxAmount;
  if (!Number.isFinite(totalAmount) || totalAmount < 100) {
    res.status(400).json({ error: 'Nominal pengeluaran tidak valid.' });
    return;
  }

  if (req.body?.receiptPhotoDataUrl) {
    const saved = saveBase64Image(req.body.receiptPhotoDataUrl, 'expense');
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    const prev = record.receiptPhotoFile;
    record.receiptPhotoFile = saved.filename;
    if (prev) removeUploadedFile(prev);
  } else if (req.body?.removeReceiptPhoto === true) {
    if (record.receiptPhotoFile) removeUploadedFile(record.receiptPhotoFile);
    record.receiptPhotoFile = null;
  }

  record.date = date;
  record.period = date.slice(0, 7);
  record.accountCode = accountCode;
  record.title = title;
  record.vendor = cleanText(req.body?.vendor ?? record.vendor, 100);
  record.quantity = Number(quantity.toFixed(2));
  record.unit = cleanText(req.body?.unit ?? record.unit, 24) || 'unit';
  record.unitPrice = unitPrice > 0 ? unitPrice : subtotal;
  record.subtotal = subtotal;
  record.taxAmount = taxAmount;
  record.totalAmount = totalAmount;
  record.method = req.body?.method === 'tunai' ? 'tunai' : 'transfer';
  record.referenceNumber = cleanText(req.body?.referenceNumber ?? record.referenceNumber, 80);
  record.notes = cleanText(req.body?.notes ?? record.notes, 400);
  record.updatedAt = new Date().toISOString();

  logActivity({
    category: 'expense',
    action: 'EXPENSE_UPDATE',
    description: `Memperbarui pengeluaran ${record.voucherNumber} (${record.title}) sebesar Rp ${record.totalAmount.toLocaleString('id-ID')}.`,
    req,
    targetType: 'expense',
    targetId: record.id,
    targetLabel: `${record.voucherNumber} · ${record.title}`,
    metadata: { totalAmount: record.totalAmount, accountCode: record.accountCode },
  });
  saveDb();
  res.json(formatExpenseView(record));
});

app.delete('/api/expenses/:id', requireAuth, requireSuperUser, (req, res) => {
  const idx = db.expenses.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Data pengeluaran tidak ditemukan.' });
    return;
  }
  const [removed] = db.expenses.splice(idx, 1);
  if (removed.receiptPhotoFile) removeUploadedFile(removed.receiptPhotoFile);
  logActivity({
    category: 'expense',
    action: 'EXPENSE_DELETE',
    description: `Menghapus pengeluaran ${removed.voucherNumber} (${removed.title}) sebesar Rp ${removed.totalAmount.toLocaleString('id-ID')}.`,
    req,
    targetType: 'expense',
    targetId: removed.id,
    targetLabel: `${removed.voucherNumber} · ${removed.title}`,
    status: 'warning',
    metadata: { totalAmount: removed.totalAmount },
  });
  saveDb();
  res.json({ ok: true });
});

function resolveAccountingRange(query: express.Request['query']): {
  scope: 'monthly' | 'yearly' | 'range' | 'all';
  label: string;
  startDate: string;
  endDate: string;
  billingPeriod: string;
  prevLabel: string;
  prevStartDate: string;
  prevEndDate: string;
} {
  const rawScope = cleanText(query.scope, 16);
  const scope: 'monthly' | 'yearly' | 'range' | 'all' =
    rawScope === 'yearly' || rawScope === 'range' || rawScope === 'all' ? rawScope : 'monthly';
  const periodParam = cleanText(query.period, 7);
  const period = isValidPeriod(periodParam) ? periodParam : getCurrentPeriod();

  if (scope === 'yearly') {
    const rawYear = cleanText(query.year, 4);
    const year = /^\d{4}$/.test(rawYear) ? Number(rawYear) : Number(period.slice(0, 4));
    const prevYear = year - 1;
    return {
      scope,
      label: `Tahun ${year}`,
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      billingPeriod: `${year}-12`,
      prevLabel: `Tahun ${prevYear}`,
      prevStartDate: `${prevYear}-01-01`,
      prevEndDate: `${prevYear}-12-31`,
    };
  }
  if (scope === 'range') {
    const startRaw = cleanText(query.startDate, 10);
    const endRaw = cleanText(query.endDate, 10);
    const todayStr = new Date().toISOString().slice(0, 10);
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(startRaw) ? startRaw : `${period}-01`;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(endRaw) && endRaw >= startDate ? endRaw : todayStr >= startDate ? todayStr : startDate;
    const dStart = new Date(`${startDate}T00:00:00Z`);
    const dEnd = new Date(`${endDate}T00:00:00Z`);
    const spanDays = Math.max(1, Math.round((dEnd.getTime() - dStart.getTime()) / 86400000) + 1);
    const prevEnd = new Date(dStart.getTime() - 86400000);
    const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86400000);
    return {
      scope,
      label: `${startDate} s/d ${endDate}`,
      startDate,
      endDate,
      billingPeriod: endDate.slice(0, 7),
      prevLabel: `${prevStart.toISOString().slice(0, 10)} s/d ${prevEnd.toISOString().slice(0, 10)}`,
      prevStartDate: prevStart.toISOString().slice(0, 10),
      prevEndDate: prevEnd.toISOString().slice(0, 10),
    };
  }
  if (scope === 'all') {
    const allDates = [
      ...db.payments.map((p) => p.paidAt.slice(0, 10)),
      ...db.expenses.map((e) => e.date),
    ].sort();
    const todayStr = new Date().toISOString().slice(0, 10);
    return {
      scope,
      label: 'Seluruh Periode',
      startDate: allDates[0] || `${period}-01`,
      endDate: allDates[allDates.length - 1] || todayStr,
      billingPeriod: getCurrentPeriod(),
      prevLabel: '—',
      prevStartDate: '1900-01-01',
      prevEndDate: '1900-01-01',
    };
  }

  // Monthly
  const [y, m] = period.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const prevP = shiftPeriod(period, -1);
  const [py, pm] = prevP.split('-').map(Number);
  const prevLastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  return {
    scope: 'monthly',
    label: formatMonthShort(period),
    startDate: `${period}-01`,
    endDate: `${period}-${String(lastDay).padStart(2, '0')}`,
    billingPeriod: period,
    prevLabel: formatMonthShort(prevP),
    prevStartDate: `${prevP}-01`,
    prevEndDate: `${prevP}-${String(prevLastDay).padStart(2, '0')}`,
  };
}

function buildDoubleEntryJournal(
  payments: PaymentRecord[],
  expenses: ExpenseRecord[]
): JournalEntryGroup[] {
  const entries: JournalEntryGroup[] = [];

  for (const p of payments) {
    const cust = db.customers.find((c) => c.id === p.customerId);
    const cashCode = p.method === 'transfer' ? '1102' : '1101';
    const cashAcct = getAccountMeta(cashCode);
    const revAcct = getAccountMeta('4101');
    const dateStr = p.paidAt.slice(0, 10);
    const desc = `Pembayaran WiFi ${cust?.name || 'Pelanggan'} (${cust?.code || '-'}) — Periode ${p.period}`;
    const lines: JournalLineItem[] = [
      {
        id: `${p.id}-d`,
        entryDate: dateStr,
        entryNumber: p.receiptNumber,
        sourceType: 'pembayaran',
        sourceId: p.id,
        accountCode: cashAcct.code,
        accountName: cashAcct.name,
        accountType: cashAcct.type,
        description: desc,
        counterparty: cust?.name || '-',
        method: p.method,
        debit: p.amount,
        kredit: 0,
      },
      {
        id: `${p.id}-k`,
        entryDate: dateStr,
        entryNumber: p.receiptNumber,
        sourceType: 'pembayaran',
        sourceId: p.id,
        accountCode: revAcct.code,
        accountName: revAcct.name,
        accountType: revAcct.type,
        description: desc,
        counterparty: cust?.name || '-',
        method: p.method,
        debit: 0,
        kredit: p.amount,
      },
    ];
    entries.push({
      entryNumber: p.receiptNumber,
      date: dateStr,
      sourceType: 'pembayaran',
      sourceId: p.id,
      description: desc,
      counterparty: cust?.name || '-',
      method: p.method,
      totalDebit: p.amount,
      totalKredit: p.amount,
      lines,
    });
  }

  for (const e of expenses) {
    const expAcct = getAccountMeta(e.accountCode);
    const cashCode = e.method === 'transfer' ? '1102' : '1101';
    const cashAcct = getAccountMeta(cashCode);
    const taxAcct = getAccountMeta('5301');
    const lines: JournalLineItem[] = [
      {
        id: `${e.id}-d`,
        entryDate: e.date,
        entryNumber: e.voucherNumber,
        sourceType: 'pengeluaran',
        sourceId: e.id,
        accountCode: expAcct.code,
        accountName: expAcct.name,
        accountType: expAcct.type,
        description: `${e.title}${e.vendor ? ` — ${e.vendor}` : ''}`,
        counterparty: e.vendor || '-',
        method: e.method,
        debit: e.subtotal,
        kredit: 0,
      },
    ];
    if (e.taxAmount > 0) {
      lines.push({
        id: `${e.id}-tax`,
        entryDate: e.date,
        entryNumber: e.voucherNumber,
        sourceType: 'pengeluaran',
        sourceId: e.id,
        accountCode: taxAcct.code,
        accountName: taxAcct.name,
        accountType: taxAcct.type,
        description: `Pajak / PPN atas ${e.title}`,
        counterparty: e.vendor || '-',
        method: e.method,
        debit: e.taxAmount,
        kredit: 0,
      });
    }
    lines.push({
      id: `${e.id}-k`,
      entryDate: e.date,
      entryNumber: e.voucherNumber,
      sourceType: 'pengeluaran',
      sourceId: e.id,
      accountCode: cashAcct.code,
      accountName: cashAcct.name,
      accountType: cashAcct.type,
      description: `Pembayaran ${e.method === 'transfer' ? 'transfer' : 'tunai'} — ${e.title}`,
      counterparty: e.vendor || '-',
      method: e.method,
      debit: 0,
      kredit: e.totalAmount,
    });
    entries.push({
      entryNumber: e.voucherNumber,
      date: e.date,
      sourceType: 'pengeluaran',
      sourceId: e.id,
      description: e.title,
      counterparty: e.vendor || '-',
      method: e.method,
      totalDebit: e.subtotal + e.taxAmount,
      totalKredit: e.totalAmount,
      lines,
    });
  }

  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.entryNumber.localeCompare(b.entryNumber));
}

function computeAccountingData(query: express.Request['query']): AccountingReportData {
  const range = resolveAccountingRange(query);

  const inRange = (d: string) => d >= range.startDate && d <= range.endDate;
  const inPrevRange = (d: string) => d >= range.prevStartDate && d <= range.prevEndDate;

  const periodPayments = db.payments.filter((p) => inRange(p.paidAt.slice(0, 10)));
  const periodExpenses = db.expenses.filter((e) => inRange(e.date));
  const prevPayments = db.payments.filter((p) => inPrevRange(p.paidAt.slice(0, 10)));
  const prevExpenses = db.expenses.filter((e) => inPrevRange(e.date));

  const journalEntries = buildDoubleEntryJournal(periodPayments, periodExpenses);
  const allLines = journalEntries.flatMap((g) => g.lines);
  const journalTotalDebit = allLines.reduce((s, l) => s + l.debit, 0);
  const journalTotalKredit = allLines.reduce((s, l) => s + l.kredit, 0);

  // Build General Ledger per account
  const ledger: LedgerAccountGroup[] = CHART_OF_ACCOUNTS.map((acct) => {
    const txLines = allLines
      .filter((l) => l.accountCode === acct.code)
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryNumber.localeCompare(b.entryNumber));
    let running = 0;
    let totalDebit = 0;
    let totalKredit = 0;
    const transactions = txLines.map((l) => {
      totalDebit += l.debit;
      totalKredit += l.kredit;
      running += acct.normalBalance === 'debit' ? l.debit - l.kredit : l.kredit - l.debit;
      return { ...l, runningBalance: running };
    });
    return {
      accountCode: acct.code,
      accountName: acct.name,
      accountType: acct.type,
      normalBalance: acct.normalBalance,
      totalDebit,
      totalKredit,
      endingBalance: running,
      transactions,
    };
  });

  // Trial Balance (Neraca Saldo)
  const trialBalance: TrialBalanceRow[] = ledger.map((lg) => {
    const diff = lg.totalDebit - lg.totalKredit;
    return {
      accountCode: lg.accountCode,
      accountName: lg.accountName,
      accountType: lg.accountType,
      normalBalance: lg.normalBalance,
      periodDebit: lg.totalDebit,
      periodKredit: lg.totalKredit,
      endingDebit: diff > 0 ? diff : 0,
      endingKredit: diff < 0 ? Math.abs(diff) : 0,
    };
  });
  const trialBalanceTotals = {
    periodDebit: trialBalance.reduce((s, r) => s + r.periodDebit, 0),
    periodKredit: trialBalance.reduce((s, r) => s + r.periodKredit, 0),
    endingDebit: trialBalance.reduce((s, r) => s + r.endingDebit, 0),
    endingKredit: trialBalance.reduce((s, r) => s + r.endingKredit, 0),
    isBalanced:
      trialBalance.reduce((s, r) => s + r.periodDebit, 0) ===
      trialBalance.reduce((s, r) => s + r.periodKredit, 0),
  };

  // Income Statement (Laba Rugi)
  const sumExpByCode = (list: ExpenseRecord[], code: string) =>
    list.reduce((s, e) => {
      let amt = e.accountCode === code ? e.subtotal : 0;
      if (code === '5301' && e.taxAmount > 0) amt += e.taxAmount;
      return s + amt;
    }, 0);

  const totalRevenue = periodPayments.reduce((s, p) => s + p.amount, 0);
  const prevTotalRevenue = prevPayments.reduce((s, p) => s + p.amount, 0);
  const revTransfer = periodPayments.filter((p) => p.method === 'transfer').reduce((s, p) => s + p.amount, 0);
  const revTunai = periodPayments.filter((p) => p.method === 'tunai').reduce((s, p) => s + p.amount, 0);
  const prevRevTransfer = prevPayments.filter((p) => p.method === 'transfer').reduce((s, p) => s + p.amount, 0);
  const prevRevTunai = prevPayments.filter((p) => p.method === 'tunai').reduce((s, p) => s + p.amount, 0);

  const mkLine = (code: string, name: string, amount: number, prevAmount: number): IncomeStatementLine => ({
    accountCode: code,
    accountName: name,
    amount,
    prevAmount,
    diffAmount: amount - prevAmount,
    pctOfRevenue: totalRevenue > 0 ? Number(((amount / totalRevenue) * 100).toFixed(1)) : 0,
  });

  const revenueLines: IncomeStatementLine[] = [
    mkLine('4101-T', 'Pendapatan Langganan WiFi (Transfer Bank)', revTransfer, prevRevTransfer),
    mkLine('4101-C', 'Pendapatan Langganan WiFi (Tunai)', revTunai, prevRevTunai),
  ];

  const cogsLines = CHART_OF_ACCOUNTS.filter((a) => a.type === 'hpp').map((a) =>
    mkLine(a.code, a.name, sumExpByCode(periodExpenses, a.code), sumExpByCode(prevExpenses, a.code))
  );
  const totalCogs = cogsLines.reduce((s, l) => s + l.amount, 0);
  const prevTotalCogs = cogsLines.reduce((s, l) => s + l.prevAmount, 0);
  const grossProfit = totalRevenue - totalCogs;
  const prevGrossProfit = prevTotalRevenue - prevTotalCogs;

  const opexLines = CHART_OF_ACCOUNTS.filter((a) => a.type === 'beban').map((a) =>
    mkLine(a.code, a.name, sumExpByCode(periodExpenses, a.code), sumExpByCode(prevExpenses, a.code))
  );
  const totalOpex = opexLines.reduce((s, l) => s + l.amount, 0);
  const prevTotalOpex = opexLines.reduce((s, l) => s + l.prevAmount, 0);
  const operatingProfit = grossProfit - totalOpex;
  const prevOperatingProfit = prevGrossProfit - prevTotalOpex;

  const taxLines = CHART_OF_ACCOUNTS.filter((a) => a.type === 'pajak').map((a) =>
    mkLine(a.code, a.name, sumExpByCode(periodExpenses, a.code), sumExpByCode(prevExpenses, a.code))
  );
  const totalTax = taxLines.reduce((s, l) => s + l.amount, 0);
  const prevTotalTax = taxLines.reduce((s, l) => s + l.prevAmount, 0);

  const netProfit = operatingProfit - totalTax;
  const prevNetProfit = prevOperatingProfit - prevTotalTax;
  const totalExpense = totalCogs + totalOpex + totalTax;

  // Cash Flow (Arus Kas)
  const outflowTransfer = periodExpenses.filter((e) => e.method === 'transfer').reduce((s, e) => s + e.totalAmount, 0);
  const outflowTunai = periodExpenses.filter((e) => e.method === 'tunai').reduce((s, e) => s + e.totalAmount, 0);
  const cumulativeInTransfer = db.payments
    .filter((p) => p.paidAt.slice(0, 10) <= range.endDate && p.method === 'transfer')
    .reduce((s, p) => s + p.amount, 0);
  const cumulativeInTunai = db.payments
    .filter((p) => p.paidAt.slice(0, 10) <= range.endDate && p.method === 'tunai')
    .reduce((s, p) => s + p.amount, 0);
  const cumulativeOutTransfer = db.expenses
    .filter((e) => e.date <= range.endDate && e.method === 'transfer')
    .reduce((s, e) => s + e.totalAmount, 0);
  const cumulativeOutTunai = db.expenses
    .filter((e) => e.date <= range.endDate && e.method === 'tunai')
    .reduce((s, e) => s + e.totalAmount, 0);

  const outflowByAccount = CHART_OF_ACCOUNTS.filter(
    (a) => a.type === 'hpp' || a.type === 'beban' || a.type === 'pajak'
  )
    .map((a) => {
      const amount = sumExpByCode(periodExpenses, a.code);
      const count = periodExpenses.filter(
        (e) => e.accountCode === a.code || (a.code === '5301' && e.taxAmount > 0)
      ).length;
      return { accountCode: a.code, accountName: a.name, amount, count };
    })
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  // Accounts Receivable Aging for billingPeriod
  const customerViews = db.customers.map((c) => formatCustomerView(c, range.billingPeriod));
  const todayMidnight = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  const receivables: ReceivableItem[] = customerViews
    .filter((c) => c.billingStatus !== 'lunas')
    .map((c) => {
      const dueMs = new Date(`${c.dueDateForPeriod}T00:00:00Z`).getTime();
      const diffDays = Math.round((todayMidnight - dueMs) / 86400000);
      let bucket: ReceivableItem['bucket'] = 'belum_jt';
      if (diffDays > 30) bucket = 'd30_plus';
      else if (diffDays >= 15) bucket = 'd15_30';
      else if (diffDays >= 1) bucket = 'd1_14';
      else if (diffDays >= -5) bucket = 'mendekati';
      return {
        customerId: c.id,
        customerCode: c.code,
        customerName: c.name,
        phone: c.phone,
        memberId: c.memberId,
        memberName: c.memberName,
        packageName: c.packageName,
        amount: c.monthlyPrice,
        dueDate: c.dueDateForPeriod,
        daysOverdue: Math.max(0, diffDays),
        bucket,
        networkStatus: c.networkStatus,
      };
    })
    .sort((a, b) => b.daysOverdue - a.daysOverdue || b.amount - a.amount);

  const bucketDefs: Array<{ key: ReceivableItem['bucket']; label: string }> = [
    { key: 'belum_jt', label: 'Belum Jatuh Tempo' },
    { key: 'mendekati', label: 'Mendekati (≤ 5 hari)' },
    { key: 'd1_14', label: 'Menunggak 1–14 hari' },
    { key: 'd15_30', label: 'Menunggak 15–30 hari' },
    { key: 'd30_plus', label: 'Menunggak > 30 hari' },
  ];
  const receivableBuckets = bucketDefs.map((b) => {
    const slice = receivables.filter((r) => r.bucket === b.key);
    return { key: b.key, label: b.label, count: slice.length, amount: slice.reduce((s, r) => s + r.amount, 0) };
  });

  // 12-month trend ending at billingPeriod
  const monthlyTrend: AccountingMonthlyTrend[] = [];
  for (let i = 11; i >= 0; i--) {
    const p = shiftPeriod(range.billingPeriod, -i);
    const pPay = db.payments.filter((x) => x.period === p);
    const pExp = db.expenses.filter((x) => x.period === p);
    const rev = pPay.reduce((s, x) => s + x.amount, 0);
    const cogs = pExp
      .filter((x) => getAccountMeta(x.accountCode).type === 'hpp')
      .reduce((s, x) => s + x.subtotal, 0);
    const opex = pExp
      .filter((x) => getAccountMeta(x.accountCode).type === 'beban')
      .reduce((s, x) => s + x.subtotal, 0);
    const tax = pExp.reduce(
      (s, x) => s + (getAccountMeta(x.accountCode).type === 'pajak' ? x.subtotal : 0) + x.taxAmount,
      0
    );
    const totExp = cogs + opex + tax;
    monthlyTrend.push({
      period: p,
      label: formatMonthShort(p),
      revenue: rev,
      cogs,
      opex,
      tax,
      totalExpense: totExp,
      netProfit: rev - totExp,
      netCashFlow: rev - pExp.reduce((s, x) => s + x.totalAmount, 0),
    });
  }

  const activeCustomers = customerViews.filter((c) => c.networkStatus === 'aktif').length;
  const expectedRevenue = customerViews
    .filter((c) => c.networkStatus === 'aktif')
    .reduce((s, c) => s + c.monthlyPrice, 0);

  const memberBreakdown = db.users
    .filter((u) => u.role === 'member' || db.customers.some((c) => c.memberId === u.id))
    .map((u) => {
      const custs = customerViews.filter((c) => c.memberId === u.id);
      const rev = periodPayments.filter((p) => p.memberId === u.id).reduce((s, p) => s + p.amount, 0);
      return {
        memberId: u.id,
        fullName: u.role === 'super_user' ? `${u.fullName} (Super User)` : u.fullName,
        username: u.username,
        customerCount: custs.length,
        paidCount: custs.filter((c) => c.billingStatus === 'lunas').length,
        overdueCount: custs.filter((c) => c.billingStatus === 'menunggak').length,
        disconnectedCount: custs.filter((c) => c.networkStatus === 'diputus').length,
        revenue: rev,
        expectedRevenue: custs.filter((c) => c.networkStatus === 'aktif').reduce((s, c) => s + c.monthlyPrice, 0),
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.customerCount - a.customerCount);

  const packageBreakdown = db.packages.map((pkg) => {
    const custs = customerViews.filter((c) => c.packageId === pkg.id);
    const realized = periodPayments
      .filter((p) => {
        const cust = db.customers.find((c) => c.id === p.customerId);
        return cust?.packageId === pkg.id;
      })
      .reduce((s, p) => s + p.amount, 0);
    return {
      packageId: pkg.id,
      name: pkg.name,
      speedMbps: pkg.speedMbps,
      price: pkg.price,
      customerCount: custs.length,
      monthlyPotential: custs.filter((c) => c.networkStatus === 'aktif').reduce((s, c) => s + c.monthlyPrice, 0),
      realizedRevenue: realized,
    };
  });

  return {
    scope: range.scope,
    label: range.label,
    startDate: range.startDate,
    endDate: range.endDate,
    billingPeriod: range.billingPeriod,
    prevLabel: range.prevLabel,
    accounts: CHART_OF_ACCOUNTS,
    kpis: {
      totalRevenue,
      totalCogs,
      grossProfit,
      grossMarginPct: totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0,
      totalOpex,
      totalTax,
      totalExpense,
      netProfit,
      netMarginPct: totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0,
      expenseRatioPct: totalRevenue > 0 ? Number(((totalExpense / totalRevenue) * 100).toFixed(1)) : 0,
      expectedRevenue,
      collectionRatePct: expectedRevenue > 0 ? Math.min(100, Math.round((totalRevenue / expectedRevenue) * 100)) : 0,
      totalReceivables: receivables.reduce((s, r) => s + r.amount, 0),
      overdueReceivables: receivables
        .filter((r) => r.daysOverdue > 0)
        .reduce((s, r) => s + r.amount, 0),
      paymentCount: periodPayments.length,
      expenseCount: periodExpenses.length,
      avgRevenuePerCustomer: activeCustomers > 0 ? Math.round(totalRevenue / activeCustomers) : 0,
      totalCustomers: customerViews.length,
      activeCustomers,
    },
    incomeStatement: {
      revenueLines,
      totalRevenue,
      prevTotalRevenue,
      cogsLines,
      totalCogs,
      prevTotalCogs,
      grossProfit,
      prevGrossProfit,
      grossMarginPct: totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0,
      opexLines,
      totalOpex,
      prevTotalOpex,
      operatingProfit,
      prevOperatingProfit,
      taxLines,
      totalTax,
      prevTotalTax,
      netProfit,
      prevNetProfit,
      netMarginPct: totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0,
    },
    cashFlow: {
      inflowTransfer: revTransfer,
      inflowTunai: revTunai,
      totalInflow: totalRevenue,
      outflowTransfer,
      outflowTunai,
      totalOutflow: outflowTransfer + outflowTunai,
      netCashTransfer: revTransfer - outflowTransfer,
      netCashTunai: revTunai - outflowTunai,
      netCashFlow: totalRevenue - (outflowTransfer + outflowTunai),
      cumulativeCashTransfer: cumulativeInTransfer - cumulativeOutTransfer,
      cumulativeCashTunai: cumulativeInTunai - cumulativeOutTunai,
      cumulativeCashTotal: cumulativeInTransfer + cumulativeInTunai - (cumulativeOutTransfer + cumulativeOutTunai),
      outflowByAccount,
    },
    journalEntries,
    journalTotals: {
      totalDebit: journalTotalDebit,
      totalKredit: journalTotalKredit,
      isBalanced: journalTotalDebit === journalTotalKredit,
    },
    ledger,
    trialBalance,
    trialBalanceTotals,
    monthlyTrend,
    receivables,
    receivableBuckets,
    memberBreakdown,
    packageBreakdown,
  };
}

app.get('/api/accounting', requireAuth, requireSuperUser, (req, res) => {
  res.json(computeAccountingData(req.query));
});

app.get('/api/accounting/export', requireAuth, requireSuperUser, (req, res) => {
  const report = computeAccountingData(req.query);
  const type = cleanText(req.query.exportType, 24) || 'journal';

  if (type === 'pnl') {
    const is = report.incomeStatement;
    const rows: Array<Array<string | number>> = [
      ['POS / KODE AKUN', 'NAMA AKUN', 'PERIODE INI (Rp)', `PERIODE SEBELUMNYA (${report.prevLabel})`, 'SELISIH (Rp)', '% DARI PENDAPATAN'],
      ['PENDAPATAN USAHA', '', '', '', '', ''],
      ...is.revenueLines.map((l) => [l.accountCode, l.accountName, l.amount, l.prevAmount, l.diffAmount, `${l.pctOfRevenue}%`]),
      ['', 'TOTAL PENDAPATAN', is.totalRevenue, is.prevTotalRevenue, is.totalRevenue - is.prevTotalRevenue, '100%'],
      ['BEBAN POKOK / HPP', '', '', '', '', ''],
      ...is.cogsLines.map((l) => [l.accountCode, l.accountName, l.amount, l.prevAmount, l.diffAmount, `${l.pctOfRevenue}%`]),
      ['', 'TOTAL HPP', is.totalCogs, is.prevTotalCogs, is.totalCogs - is.prevTotalCogs, ''],
      ['', 'LABA KOTOR', is.grossProfit, is.prevGrossProfit, is.grossProfit - is.prevGrossProfit, `${is.grossMarginPct}%`],
      ['BEBAN OPERASIONAL', '', '', '', '', ''],
      ...is.opexLines.map((l) => [l.accountCode, l.accountName, l.amount, l.prevAmount, l.diffAmount, `${l.pctOfRevenue}%`]),
      ['', 'TOTAL BEBAN OPERASIONAL', is.totalOpex, is.prevTotalOpex, is.totalOpex - is.prevTotalOpex, ''],
      ['', 'LABA OPERASIONAL (EBIT)', is.operatingProfit, is.prevOperatingProfit, is.operatingProfit - is.prevOperatingProfit, ''],
      ['PAJAK & PERIZINAN', '', '', '', '', ''],
      ...is.taxLines.map((l) => [l.accountCode, l.accountName, l.amount, l.prevAmount, l.diffAmount, `${l.pctOfRevenue}%`]),
      ['', 'TOTAL PAJAK', is.totalTax, is.prevTotalTax, is.totalTax - is.prevTotalTax, ''],
      ['', 'LABA / RUGI BERSIH', is.netProfit, is.prevNetProfit, is.netProfit - is.prevNetProfit, `${is.netMarginPct}%`],
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laba-rugi-${report.startDate}.csv"`);
    res.send('\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
    return;
  }

  if (type === 'trial_balance') {
    const rows: Array<Array<string | number>> = [
      ['KODE AKUN', 'NAMA AKUN', 'TIPE', 'MUTASI DEBIT (Rp)', 'MUTASI KREDIT (Rp)', 'SALDO DEBIT (Rp)', 'SALDO KREDIT (Rp)'],
      ...report.trialBalance.map((r) => [
        r.accountCode,
        r.accountName,
        r.accountType.toUpperCase(),
        r.periodDebit,
        r.periodKredit,
        r.endingDebit,
        r.endingKredit,
      ]),
      [
        '',
        'TOTAL',
        '',
        report.trialBalanceTotals.periodDebit,
        report.trialBalanceTotals.periodKredit,
        report.trialBalanceTotals.endingDebit,
        report.trialBalanceTotals.endingKredit,
      ],
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="neraca-saldo-${report.startDate}.csv"`);
    res.send('\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
    return;
  }

  // Default: General Journal
  const rows: Array<Array<string | number>> = [
    ['TANGGAL', 'NO. BUKTI', 'SUMBER', 'KODE AKUN', 'NAMA AKUN', 'KETERANGAN', 'PIHAK TERKAIT', 'METODE', 'DEBIT (Rp)', 'KREDIT (Rp)'],
    ...report.journalEntries.flatMap((g) =>
      g.lines.map((l) => [
        l.entryDate,
        l.entryNumber,
        l.sourceType === 'pembayaran' ? 'Pembayaran' : 'Pengeluaran',
        l.accountCode,
        l.accountName,
        l.description,
        l.counterparty,
        l.method === 'transfer' ? 'Transfer' : 'Tunai',
        l.debit,
        l.kredit,
      ])
    ),
    ['', '', '', '', '', 'TOTAL JURNAL', '', '', report.journalTotals.totalDebit, report.journalTotals.totalKredit],
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="jurnal-umum-${report.startDate}.csv"`);
  res.send('\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
});

// =========================================================================
// Super User: Detailed Activity Logs (strictly Super User only!)
// =========================================================================
app.get('/api/activity-logs', requireAuth, requireSuperUser, (req, res) => {
  const category = cleanText(req.query.category, 32);
  const actorId = cleanText(req.query.actorId, 80);
  const status = cleanText(req.query.status, 16);
  const q = cleanText(req.query.q, 120).toLowerCase();
  const limitRaw = Number(req.query.limit || 300);
  const limit = Number.isFinite(limitRaw) ? Math.min(1000, Math.max(10, Math.round(limitRaw))) : 300;

  const nonDevLogs = db.activityLogs.filter(
    (a) => a.category !== 'developer' && a.actorRole !== 'developer'
  );
  let items = nonDevLogs;
  if (category && category !== 'all') {
    items = items.filter((a) => a.category === category);
  }
  if (actorId && actorId !== 'all') {
    items = items.filter((a) => a.actorId === actorId || a.actorUsername === actorId);
  }
  if (status === 'success' || status === 'warning' || status === 'error') {
    items = items.filter((a) => a.status === status);
  }
  if (q) {
    items = items.filter(
      (a) =>
        a.description.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.actorUsername.toLowerCase().includes(q) ||
        (a.targetLabel || '').toLowerCase().includes(q) ||
        a.ip.toLowerCase().includes(q)
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const summary = {
    total: nonDevLogs.length,
    todayCount: nonDevLogs.filter((a) => a.timestamp.startsWith(today)).length,
    warningOrErrorCount: nonDevLogs.filter((a) => a.status !== 'success').length,
    uniqueActors: new Set(nonDevLogs.map((a) => a.actorUsername)).size,
  };

  res.json({ items: items.slice(0, limit), totalMatched: items.length, summary });
});

app.get('/api/activity-logs/export', requireAuth, requireSuperUser, (req, res) => {
  const category = cleanText(req.query.category, 32);
  const actorId = cleanText(req.query.actorId, 80);
  const q = cleanText(req.query.q, 120).toLowerCase();

  let items = db.activityLogs.filter(
    (a) => a.category !== 'developer' && a.actorRole !== 'developer'
  );
  if (category && category !== 'all') {
    items = items.filter((a) => a.category === category);
  }
  if (actorId && actorId !== 'all') {
    items = items.filter((a) => a.actorId === actorId || a.actorUsername === actorId);
  }
  if (q) {
    items = items.filter(
      (a) =>
        a.description.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.actorUsername.toLowerCase().includes(q) ||
        (a.targetLabel || '').toLowerCase().includes(q)
    );
  }

  const rows: unknown[][] = [
    ['Waktu (ISO)', 'Kategori', 'Aksi', 'Status', 'Nama Aktor', 'Username', 'Peran', 'Target', 'Deskripsi', 'IP', 'Perangkat'],
    ...items.map((a) => [
      a.timestamp,
      a.category,
      a.action,
      a.status,
      a.actorName,
      a.actorUsername,
      a.actorRole,
      a.targetLabel || '-',
      a.description,
      a.ip,
      a.deviceSummary,
    ]),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="log-aktivitas-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
});

// =========================================================================
// Hidden Secret Developer Mode Endpoints (isolated in-memory Bearer session)
// =========================================================================
app.get('/api/dev/status', (_req, res) => {
  const source = getActiveDevAuthSource();
  const hasSuperUser = db.users.some((u) => u.role === 'super_user');
  res.json({
    needsSetup: source === 'none',
    envConfigured: source === 'env',
    hasSuperUser,
  });
});

app.post('/api/dev/setup', (req, res) => {
  const envCreds = getDevEnvCreds();
  if (envCreds || db.devAccount) {
    res.status(403).json({ error: 'Akun Mode Developer sudah dikonfigurasi.' });
    return;
  }

  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password || '');
  const superUserPassword = String(req.body?.superUserPassword || '');

  if (!isValidUsername(username)) {
    res.status(400).json({
      error: 'Username developer 3–32 karakter (huruf kecil, angka, titik, _, atau -).',
    });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password Mode Developer minimal 8 karakter.' });
    return;
  }

  const superUsers = db.users.filter((u) => u.role === 'super_user' && u.isActive);
  if (superUsers.length > 0) {
    const matched = superUsers.some((su) =>
      verifyPassword(superUserPassword, su.passwordSalt, su.passwordHash)
    );
    if (!matched) {
      res.status(401).json({ error: 'Password Super User saat ini tidak cocok untuk verifikasi awal.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const { salt, hash } = hashPassword(password);
  db.devAccount = {
    username,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
    lastLoginAt: now,
  };
  saveDb();

  const sess = issueDevSession(username);
  res.status(201).json({ token: sess.token, username, expiresAt: sess.expiresAt });
});

app.post('/api/dev/login', (req, res) => {
  const now = Date.now();
  const ip = getClientIp(req);
  const attempt = devLoginAttempts.get(ip);

  if (attempt && attempt.lockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((attempt.lockedUntil - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: `Terlalu banyak percobaan gagal Mode Developer. Coba lagi dalam ${retryAfterSeconds} detik.`,
      retryAfterSeconds,
    });
    return;
  }

  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password || '');
  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password developer wajib diisi.' });
    return;
  }

  const source = getActiveDevAuthSource();
  const envCreds = getDevEnvCreds();
  let ok = false;
  if (source === 'env' && envCreds) {
    ok =
      safeEqualText(username, envCreds.username) &&
      safeEqualText(password, envCreds.password);
  } else if (source === 'db' && db.devAccount) {
    ok =
      safeEqualText(username, db.devAccount.username) &&
      verifyPassword(password, db.devAccount.passwordSalt, db.devAccount.passwordHash);
  } else {
    res.status(400).json({ error: 'Mode Developer belum diaktifkan. Silakan lakukan aktivasi pertama.' });
    return;
  }

  if (!ok) {
    const prior = attempt && attempt.lockedUntil <= now && now - attempt.lastAttemptAt < 15 * 60 * 1000
      ? attempt.failedAttempts
      : 0;
    const failedAttempts = prior + 1;
    const lockedUntil = failedAttempts >= DEV_LOGIN_MAX_ATTEMPTS ? now + DEV_LOGIN_LOCKOUT_MS : 0;
    devLoginAttempts.set(ip, { failedAttempts, lockedUntil, lastAttemptAt: now });
    if (lockedUntil) {
      res.setHeader('Retry-After', String(Math.ceil(DEV_LOGIN_LOCKOUT_MS / 1000)));
      res.status(429).json({
        error: 'Akses Mode Developer dikunci sementara 60 detik karena 5 kali gagal.',
        retryAfterSeconds: Math.ceil(DEV_LOGIN_LOCKOUT_MS / 1000),
      });
      return;
    }
    res.status(401).json({
      error: `Kredensial developer salah. Sisa ${DEV_LOGIN_MAX_ATTEMPTS - failedAttempts} percobaan.`,
    });
    return;
  }

  devLoginAttempts.delete(ip);
  if (source === 'db' && db.devAccount) {
    db.devAccount.lastLoginAt = new Date().toISOString();
    saveDb();
  }

  const sess = issueDevSession(username);
  res.json({ token: sess.token, username, expiresAt: sess.expiresAt });
});

app.post('/api/dev/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    devSessions.delete(token);
  }
  res.json({ ok: true });
});

app.put('/api/dev/credentials', requireDevAuth, (req, res) => {
  const source = getActiveDevAuthSource();
  const envCreds = getDevEnvCreds();
  if (source === 'none') {
    res.status(404).json({ error: 'Akun Mode Developer belum dikonfigurasi.' });
    return;
  }

  const currentPassword = String(req.body?.currentPassword || '');
  const rawNewUsername = req.body?.newUsername;
  const newPassword = String(req.body?.newPassword || '');

  if (!currentPassword) {
    res.status(400).json({ error: 'Password saat ini wajib diisi untuk konfirmasi.' });
    return;
  }

  const currentValid =
    source === 'env' && envCreds
      ? safeEqualText(currentPassword, envCreds.password)
      : Boolean(
          db.devAccount &&
            verifyPassword(currentPassword, db.devAccount.passwordSalt, db.devAccount.passwordHash)
        );

  if (!currentValid) {
    res.status(400).json({ error: 'Password saat ini tidak sesuai.' });
    return;
  }

  const prevUsername =
    source === 'env' && envCreds ? envCreds.username : db.devAccount!.username;
  const nextUsername =
    rawNewUsername !== undefined && String(rawNewUsername).trim() !== ''
      ? normalizeUsername(rawNewUsername)
      : prevUsername;

  if (!isValidUsername(nextUsername)) {
    res.status(400).json({
      error: 'Username baru harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
    });
    return;
  }

  if (newPassword && newPassword.length < 8) {
    res.status(400).json({ error: 'Password baru minimal 8 karakter.' });
    return;
  }

  const usernameChanged = nextUsername !== prevUsername;
  const passwordChanged = newPassword.length > 0;

  if (!usernameChanged && !passwordChanged) {
    res.status(400).json({ error: 'Tidak ada perubahan username atau password yang dimasukkan.' });
    return;
  }

  const now = new Date().toISOString();
  const passwordToHash = passwordChanged ? newPassword : currentPassword;
  if (source === 'env' || !db.devAccount) {
    const { salt, hash } = hashPassword(passwordToHash);
    db.devAccount = {
      username: nextUsername,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: now,
      lastLoginAt: now,
      overridesEnv: Boolean(envCreds),
    };
  } else {
    db.devAccount.username = nextUsername;
    if (passwordChanged) {
      const { salt, hash } = hashPassword(newPassword);
      db.devAccount.passwordSalt = salt;
      db.devAccount.passwordHash = hash;
    }
    db.devAccount.overridesEnv = Boolean(envCreds) || db.devAccount.overridesEnv;
    db.devAccount.lastLoginAt = now;
  }

  // Rotate all developer sessions so any other active session is revoked immediately
  devSessions.clear();
  const sess = issueDevSession(nextUsername);

  const changeParts: string[] = [];
  if (usernameChanged) changeParts.push(`username (@${prevUsername} → @${nextUsername})`);
  if (passwordChanged) changeParts.push('password');

  saveDb();

  res.json({
    ok: true,
    username: nextUsername,
    token: sess.token,
    expiresAt: sess.expiresAt,
    message: `Berhasil memperbarui ${changeParts.join(' dan ')} Mode Developer.`,
  });
});

app.get('/api/dev/dashboard', requireDevAuth, (_req, res) => {
  const mem = process.memoryUsage();
  let dbSizeBytes = 0;
  try {
    if (fs.existsSync(DB_FILE)) {
      dbSizeBytes = fs.statSync(DB_FILE).size;
    }
  } catch {
    dbSizeBytes = 0;
  }
  const activeSource = getActiveDevAuthSource();
  const payload: DevDashboardData = {
    server: {
      uptimeSeconds: Math.floor(process.uptime()),
      startedAt: SERVER_STARTED_AT,
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      pid: process.pid,
      memory: {
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
      },
      dbSizeBytes,
      envMode: process.env.NODE_ENV || 'development',
      vapidReady: Boolean(VAPID_KEYS?.publicKey),
      devAccountSource: activeSource === 'env' ? 'env' : 'db',
      devAccountLastLoginAt: db.devAccount?.lastLoginAt || null,
    },
    counts: {
      users: db.users.length,
      superUsers: db.users.filter((u) => u.role === 'super_user').length,
      members: db.users.filter((u) => u.role === 'member').length,
      packages: db.packages.length,
      customers: db.customers.length,
      customerRequests: db.customerRequests.length,
      payments: db.payments.length,
      expenses: db.expenses.length,
      networkRequests: db.networkRequests.length,
      networkLogs: db.networkLogs.length,
      memberReports: db.memberReports.length,
      messages: db.messages.length,
      notifications: db.notifications.length,
      pushSubscriptions: db.pushSubscriptions.length,
      activityLogs: db.activityLogs.length,
      errorLogs: db.errorLogs.length,
    },
    apiMetrics: {
      totalRequests: apiTelemetry.totalRequests,
      status2xx: apiTelemetry.status2xx,
      status4xx: apiTelemetry.status4xx,
      status5xx: apiTelemetry.status5xx,
      avgLatencyMs:
        apiTelemetry.latencyCount > 0
          ? Number((apiTelemetry.latencySumMs / apiTelemetry.latencyCount).toFixed(1))
          : 0,
      maxLatencyMs: apiTelemetry.maxLatencyMs,
      lastRequestAt: apiTelemetry.lastRequestAt,
    },
    errorBreakdown: {
      total: db.errorLogs.length,
      fatal: db.errorLogs.filter((e) => e.level === 'fatal').length,
      error: db.errorLogs.filter((e) => e.level === 'error').length,
      warn: db.errorLogs.filter((e) => e.level === 'warn').length,
      server: db.errorLogs.filter((e) => e.source === 'server').length,
      client: db.errorLogs.filter((e) => e.source === 'client').length,
    },
    activeSessions: {
      developerSessions: devSessions.size,
    },
  };
  res.json(payload);
});

app.get('/api/dev/errors', requireDevAuth, (req, res) => {
  const level = cleanText(req.query.level, 16);
  const source = cleanText(req.query.source, 16);
  const q = cleanText(req.query.q, 120).toLowerCase();
  const limitRaw = Number(req.query.limit || 200);
  const limit = Number.isFinite(limitRaw) ? Math.min(500, Math.max(10, Math.round(limitRaw))) : 200;

  let items = db.errorLogs;
  if (level === 'error' || level === 'warn' || level === 'fatal') {
    items = items.filter((e) => e.level === level);
  }
  if (source === 'server' || source === 'client') {
    items = items.filter((e) => e.source === source);
  }
  if (q) {
    items = items.filter(
      (e) =>
        e.message.toLowerCase().includes(q) ||
        (e.stack || '').toLowerCase().includes(q) ||
        (e.route || '').toLowerCase().includes(q) ||
        (e.actorUsername || '').toLowerCase().includes(q)
    );
  }
  res.json({ items: items.slice(0, limit), totalMatched: items.length, totalStored: db.errorLogs.length });
});

app.delete('/api/dev/errors', requireDevAuth, (_req, res) => {
  const cleared = db.errorLogs.length;
  db.errorLogs = [];
  saveDb();
  res.json({ ok: true, cleared });
});

app.get('/api/dev/activity', requireDevAuth, (req, res) => {
  const q = cleanText(req.query.q, 120).toLowerCase();
  const category = cleanText(req.query.category, 32);
  let items = db.activityLogs;
  if (category && category !== 'all') {
    items = items.filter((a) => a.category === category);
  }
  if (q) {
    items = items.filter(
      (a) =>
        a.description.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.actorUsername.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q)
    );
  }
  res.json({ items: items.slice(0, 400), totalMatched: items.length });
});

// Rate-limited client error telemetry intake (strictly sanitized & bounded)
app.post('/api/dev/client-error', (req, res) => {
  const now = Date.now();
  const ip = getClientIp(req);
  const bucket = clientErrorLimiter.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    clientErrorLimiter.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    bucket.count += 1;
    if (bucket.count > 25) {
      res.status(429).json({ ok: false });
      return;
    }
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const rawLevel = String(body.level || 'error');
  const level: ErrorLogLevel = rawLevel === 'warn' || rawLevel === 'fatal' ? rawLevel : 'error';
  const message = String(body.message || '').trim().slice(0, 600);
  if (!message) {
    res.status(400).json({ ok: false });
    return;
  }

  logError({
    level,
    source: 'client',
    message,
    stack: typeof body.stack === 'string' ? body.stack.slice(0, 4000) : null,
    route: typeof body.route === 'string' ? body.route.slice(0, 200) : null,
    method: typeof body.component === 'string' ? body.component.slice(0, 40) : 'UI',
    req,
    metadata:
      body.meta && typeof body.meta === 'object'
        ? (body.meta as Record<string, unknown>)
        : undefined,
    persist: true,
  });

  res.status(201).json({ ok: true });
});

// Unknown API routes return JSON 404
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Centralized Express error handler (captures stack traces privately without leaking to clients)
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  (req as express.Request & { _errorLogged?: boolean })._errorLogged = true;
  logError({
    level: 'error',
    source: 'server',
    message: err?.message || 'Internal Server Error',
    stack: err?.stack || null,
    route: req.path,
    method: req.method,
    statusCode: 500,
    req,
    persist: true,
  });
  if (!res.headersSent) {
    res.status(500).json({ error: 'Terjadi gangguan pada server. Detail teknis telah dicatat.' });
  }
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // In Vite 8 middlewareMode with HMR disabled behind a reverse proxy,
    // @vite/client still runs transport.connect() to port 24678 and throws
    // "WebSocket closed without opened.". Preserve all client exports while
    // disabling only the WebSocket connection attempt.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in proxy environment */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NetKelola server berjalan pada port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
