export type UserRole = 'super_user' | 'member';

export interface UserPublic {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  customerCount?: number;
  activeCustomerCount?: number;
  disconnectedCustomerCount?: number;
  monthlyPaidTotal?: number;
  hasViewablePassword?: boolean;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface CompanyProfile {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  whatsapp: string;
  receiptFooter: string;
  logoFile: string | null;
  logoUrl: string | null;
  bankAccounts: BankAccount[];
  updatedAt: string;
}

export interface WifiPackage {
  id: string;
  name: string;
  speedMbps: number;
  price: number;
  description: string;
  isActive: boolean;
  createdAt: string;
  customerCount?: number;
}

export type NetworkStatus = 'aktif' | 'diputus';
export type BillingStatus = 'lunas' | 'mendekati' | 'menunggak' | 'belum_bayar' | 'diputus';

export interface CustomerView {
  id: string;
  code: string;
  memberId: string;
  memberName: string;
  memberUsername: string;
  packageId: string;
  packageName: string;
  speedMbps: number;
  monthlyPrice: number;
  name: string;
  phone: string;
  address: string;
  ktpNumber: string;
  ktpPhotoFile: string | null;
  ktpPhotoUrl: string | null;
  dueDay: number;
  installedAt: string;
  networkStatus: NetworkStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
  period: string;
  billingStatus: BillingStatus;
  dueDateForPeriod: string;
  paymentForPeriod: PaymentView | null;
  pendingRequest: NetworkRequestView | null;
}

export type CustomerRequestType = 'baru' | 'ubah' | 'hapus';

export interface CustomerRequestSnapshot {
  name: string;
  phone: string;
  address: string;
  ktpNumber: string;
  packageId: string;
  packageName: string;
  monthlyPrice: number;
  dueDay: number;
  installedAt: string;
  notes: string;
  hasKtpPhoto: boolean;
}

export interface CustomerRequestView {
  id: string;
  requestType?: CustomerRequestType;
  targetCustomerId?: string | null;
  targetCustomerCode?: string | null;
  reason?: string;
  removeKtpPhoto?: boolean;
  previousSnapshot?: CustomerRequestSnapshot | null;
  memberId: string;
  memberName: string;
  memberUsername: string;
  packageId: string;
  packageName: string;
  speedMbps: number;
  monthlyPrice: number;
  name: string;
  phone: string;
  address: string;
  ktpNumber: string;
  ktpPhotoFile: string | null;
  ktpPhotoUrl: string | null;
  dueDay: number;
  installedAt: string;
  notes: string;
  status: RequestStatus;
  decisionNote: string;
  decidedByName: string | null;
  createdCustomerId: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export type PaymentMethod = 'tunai' | 'transfer';

export interface PaymentView {
  id: string;
  receiptNumber: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  packageName: string;
  speedMbps: number;
  memberId: string;
  memberName: string;
  period: string;
  amount: number;
  method: PaymentMethod;
  proofFile: string | null;
  proofUrl: string | null;
  paidAt: string;
  notes: string;
  recordedByName: string;
}

export type RequestType = 'putus' | 'sambung';
export type RequestStatus = 'menunggu' | 'disetujui' | 'ditolak';

export interface NetworkRequestView {
  id: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  packageName: string;
  monthlyPrice: number;
  customerNetworkStatus: NetworkStatus;
  memberId: string;
  memberName: string;
  type: RequestType;
  reason: string;
  status: RequestStatus;
  decisionNote: string;
  decidedByName: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface NetworkLogView {
  id: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerPhone: string;
  memberId: string;
  memberName: string;
  action: 'putus' | 'sambung';
  actorName: string;
  note: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  kind: 'info' | 'putus' | 'sambung' | 'pengajuan' | 'tolak' | 'pelanggan' | 'laporan' | 'pesan' | 'pembayaran';
  relatedCustomerId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface MemberRankingEntry {
  rank: number;
  memberId: string;
  displayName: string;
  username: string;
  isSelf: boolean;
  isAnonymous: boolean;
  totalCustomers: number;
  monthlyRevenue: number;
  newCustomersCount: number;
  paidCount: number;
}

export interface MemberRankingsResponse {
  period: string;
  byCustomers: MemberRankingEntry[];
  byRevenue: MemberRankingEntry[];
  byNewCustomers: MemberRankingEntry[];
}

export type ReportPeriodType = 'harian' | 'mingguan' | 'bulanan' | 'tahunan';

export interface ReportPaymentItem {
  receiptNumber: string;
  customerName: string;
  customerCode: string;
  customerPhone?: string;
  packageName: string;
  period: string;
  method: PaymentMethod;
  amount: number;
  paidAt: string;
  notes?: string;
  recordedByName?: string;
  runningTotal?: number;
}

export interface ReportPackageBreakdownItem {
  packageId: string;
  packageName: string;
  speedMbps: number;
  price: number;
  customerCount: number;
  paidCount: number;
  unpaidCount: number;
  potentialRevenue: number;
  realizedRevenue: number;
  outstandingAmount: number;
}

export interface ReportReceivableItem {
  customerId: string;
  customerCode: string;
  customerName: string;
  phone: string;
  address: string;
  packageName: string;
  monthlyPrice: number;
  dueDate: string;
  daysOverdue: number;
  billingStatus: BillingStatus;
  networkStatus: NetworkStatus;
  bucket: 'belum_jt' | 'mendekati' | 'd1_14' | 'd15_30' | 'd30_plus';
}

export interface ReportAgingBucket {
  key: ReportReceivableItem['bucket'];
  label: string;
  count: number;
  amount: number;
}

export interface ReportNewCustomerItem {
  customerCode: string;
  customerName: string;
  phone: string;
  packageName: string;
  monthlyPrice: number;
  installedAt: string;
  networkStatus: NetworkStatus;
}

export interface ReportNetworkLogItem {
  customerCode: string;
  customerName: string;
  action: 'putus' | 'sambung';
  note: string;
  actorName: string;
  createdAt: string;
}

export interface ReportTimelinePoint {
  key: string;
  label: string;
  count: number;
  transferAmount: number;
  tunaiAmount: number;
  totalAmount: number;
}

export interface MemberReportSummary {
  type: ReportPeriodType;
  label: string;
  startDate: string;
  endDate: string;
  totalCustomers: number;
  activeCustomers: number;
  disconnectedCustomers: number;
  newCustomersCount: number;
  paidCount: number;
  overdueCount: number;
  tunaiAmount: number;
  transferAmount: number;
  totalRevenue: number;
  payments: ReportPaymentItem[];
  // Extended detailed financial fields (optional for legacy saved reports)
  billingPeriod?: string;
  previousPeriodLabel?: string;
  previousRevenue?: number;
  previousPaidCount?: number;
  revenueGrowthAmount?: number;
  revenueGrowthPct?: number;
  expectedRevenue?: number;
  collectionRatePct?: number;
  avgPaymentAmount?: number;
  arpu?: number;
  transferCount?: number;
  tunaiCount?: number;
  transferPct?: number;
  tunaiPct?: number;
  paidCustomersCount?: number;
  unpaidCustomersCount?: number;
  dueSoonCount?: number;
  unpaidNotDueCount?: number;
  totalReceivables?: number;
  overdueReceivables?: number;
  dueSoonReceivables?: number;
  unpaidNotDueReceivables?: number;
  newCustomersMonthlyPotential?: number;
  packageBreakdown?: ReportPackageBreakdownItem[];
  receivables?: ReportReceivableItem[];
  agingBuckets?: ReportAgingBucket[];
  newCustomers?: ReportNewCustomerItem[];
  networkActivity?: {
    disconnectCount: number;
    reconnectCount: number;
    logs: ReportNetworkLogItem[];
  };
  pendingRequests?: {
    disconnectRequests: number;
    reconnectRequests: number;
    newCustomerRequests: number;
  };
  timeline?: ReportTimelinePoint[];
}

export interface MemberReportView {
  id: string;
  reportNumber: string;
  memberId: string;
  memberName: string;
  memberUsername: string;
  memberPhone: string;
  type: ReportPeriodType;
  periodKey: string;
  label: string;
  note: string;
  status: 'terkirim' | 'dikonfirmasi';
  superUserReply: string;
  confirmedByName: string | null;
  summary: MemberReportSummary;
  createdAt: string;
  confirmedAt: string | null;
}

export interface DirectMessageItem {
  id: string;
  memberId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  reportId?: string | null;
  readBySuperUser: boolean;
  readByMember: boolean;
  createdAt: string;
}

export interface ChatThreadSummary {
  memberId: string;
  memberName: string;
  memberUsername: string;
  memberPhone: string;
  lastMessage: string;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface MonthlyRevenuePoint {
  period: string;
  label: string;
  tunai: number;
  transfer: number;
  total: number;
  count: number;
}

export interface DashboardData {
  period: string;
  summary: {
    totalCustomers: number;
    activeCustomers: number;
    disconnectedCustomers: number;
    paidCount: number;
    unpaidCount: number;
    overdueCount: number;
    dueSoonCount: number;
    monthlyRevenue: number;
    monthlyTunai: number;
    monthlyTransfer: number;
    expectedRevenue: number;
    pendingRequestsCount: number;
    pendingCustomerRequestsCount: number;
    unreadReportsCount: number;
    unreadMessagesCount: number;
    unreadNotificationsCount: number;
    memberCount: number;
  };
  monthlySeries: MonthlyRevenuePoint[];
  memberBreakdown: Array<{
    memberId: string;
    fullName: string;
    username: string;
    customerCount: number;
    paidCount: number;
    overdueCount: number;
    disconnectedCount: number;
    revenue: number;
  }>;
  packageBreakdown: Array<{
    packageId: string;
    name: string;
    speedMbps: number;
    price: number;
    customerCount: number;
    monthlyPotential: number;
  }>;
  attentionCustomers: CustomerView[];
  recentLogs: NetworkLogView[];
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  company: {
    name: string;
    tagline: string;
    logoUrl: string | null;
  };
}

export type AccountType = 'aset' | 'pendapatan' | 'hpp' | 'beban' | 'pajak';

export interface ChartOfAccountItem {
  code: string;
  name: string;
  type: AccountType;
  normalBalance: 'debit' | 'kredit';
  description: string;
}

export interface ExpenseView {
  id: string;
  voucherNumber: string;
  date: string;
  period: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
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
  receiptPhotoUrl: string | null;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalLineItem {
  id: string;
  entryDate: string;
  entryNumber: string;
  sourceType: 'pembayaran' | 'pengeluaran';
  sourceId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  description: string;
  counterparty: string;
  method: PaymentMethod;
  debit: number;
  kredit: number;
}

export interface JournalEntryGroup {
  entryNumber: string;
  date: string;
  sourceType: 'pembayaran' | 'pengeluaran';
  sourceId: string;
  description: string;
  counterparty: string;
  method: PaymentMethod;
  totalDebit: number;
  totalKredit: number;
  lines: JournalLineItem[];
}

export interface LedgerTransactionRow extends JournalLineItem {
  runningBalance: number;
}

export interface LedgerAccountGroup {
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  normalBalance: 'debit' | 'kredit';
  totalDebit: number;
  totalKredit: number;
  endingBalance: number;
  transactions: LedgerTransactionRow[];
}

export interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  normalBalance: 'debit' | 'kredit';
  periodDebit: number;
  periodKredit: number;
  endingDebit: number;
  endingKredit: number;
}

export interface IncomeStatementLine {
  accountCode: string;
  accountName: string;
  amount: number;
  prevAmount: number;
  diffAmount: number;
  pctOfRevenue: number;
}

export interface IncomeStatementView {
  revenueLines: IncomeStatementLine[];
  totalRevenue: number;
  prevTotalRevenue: number;
  cogsLines: IncomeStatementLine[];
  totalCogs: number;
  prevTotalCogs: number;
  grossProfit: number;
  prevGrossProfit: number;
  grossMarginPct: number;
  opexLines: IncomeStatementLine[];
  totalOpex: number;
  prevTotalOpex: number;
  operatingProfit: number;
  prevOperatingProfit: number;
  taxLines: IncomeStatementLine[];
  totalTax: number;
  prevTotalTax: number;
  netProfit: number;
  prevNetProfit: number;
  netMarginPct: number;
}

export interface CashFlowView {
  inflowTransfer: number;
  inflowTunai: number;
  totalInflow: number;
  outflowTransfer: number;
  outflowTunai: number;
  totalOutflow: number;
  netCashTransfer: number;
  netCashTunai: number;
  netCashFlow: number;
  cumulativeCashTransfer: number;
  cumulativeCashTunai: number;
  cumulativeCashTotal: number;
  outflowByAccount: Array<{ accountCode: string; accountName: string; amount: number; count: number }>;
}

export interface ReceivableItem {
  customerId: string;
  customerCode: string;
  customerName: string;
  phone: string;
  memberId: string;
  memberName: string;
  packageName: string;
  amount: number;
  dueDate: string;
  daysOverdue: number;
  bucket: 'belum_jt' | 'mendekati' | 'd1_14' | 'd15_30' | 'd30_plus';
  networkStatus: NetworkStatus;
}

export interface AccountingMonthlyTrend {
  period: string;
  label: string;
  revenue: number;
  cogs: number;
  opex: number;
  tax: number;
  totalExpense: number;
  netProfit: number;
  netCashFlow: number;
}

export interface AccountingReportData {
  scope: 'monthly' | 'yearly' | 'range' | 'all';
  label: string;
  startDate: string;
  endDate: string;
  billingPeriod: string;
  prevLabel: string;
  accounts: ChartOfAccountItem[];
  kpis: {
    totalRevenue: number;
    totalCogs: number;
    grossProfit: number;
    grossMarginPct: number;
    totalOpex: number;
    totalTax: number;
    totalExpense: number;
    netProfit: number;
    netMarginPct: number;
    expenseRatioPct: number;
    expectedRevenue: number;
    collectionRatePct: number;
    totalReceivables: number;
    overdueReceivables: number;
    paymentCount: number;
    expenseCount: number;
    avgRevenuePerCustomer: number;
    totalCustomers: number;
    activeCustomers: number;
  };
  incomeStatement: IncomeStatementView;
  cashFlow: CashFlowView;
  journalEntries: JournalEntryGroup[];
  journalTotals: {
    totalDebit: number;
    totalKredit: number;
    isBalanced: boolean;
  };
  ledger: LedgerAccountGroup[];
  trialBalance: TrialBalanceRow[];
  trialBalanceTotals: {
    periodDebit: number;
    periodKredit: number;
    endingDebit: number;
    endingKredit: number;
    isBalanced: boolean;
  };
  monthlyTrend: AccountingMonthlyTrend[];
  receivables: ReceivableItem[];
  receivableBuckets: Array<{
    key: ReceivableItem['bucket'];
    label: string;
    count: number;
    amount: number;
  }>;
  memberBreakdown: Array<{
    memberId: string;
    fullName: string;
    username: string;
    customerCount: number;
    paidCount: number;
    overdueCount: number;
    disconnectedCount: number;
    revenue: number;
    expectedRevenue: number;
  }>;
  packageBreakdown: Array<{
    packageId: string;
    name: string;
    speedMbps: number;
    price: number;
    customerCount: number;
    monthlyPotential: number;
    realizedRevenue: number;
  }>;
}

export type ActivityLogCategory =
  | 'auth'
  | 'customer'
  | 'payment'
  | 'expense'
  | 'network'
  | 'member'
  | 'package'
  | 'company'
  | 'report'
  | 'message'
  | 'system'
  | 'developer';

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  category: ActivityLogCategory;
  action: string;
  actorId: string | null;
  actorName: string;
  actorUsername: string;
  actorRole: UserRole | 'developer' | 'system' | 'anonymous';
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  description: string;
  status: 'success' | 'warning' | 'error';
  ip: string;
  deviceSummary: string;
  metadata?: Record<string, unknown>;
}

export type ErrorLogLevel = 'error' | 'warn' | 'fatal';
export type ErrorLogSource = 'server' | 'client';

export interface ErrorLogItem {
  id: string;
  timestamp: string;
  level: ErrorLogLevel;
  source: ErrorLogSource;
  message: string;
  stack: string | null;
  route: string | null;
  method: string | null;
  statusCode: number | null;
  actorUsername: string | null;
  ip: string;
  deviceSummary: string;
  metadata?: Record<string, unknown>;
}

export interface DevAuthStatusResponse {
  needsSetup: boolean;
  envConfigured: boolean;
  hasSuperUser: boolean;
}

export interface DevDashboardData {
  server: {
    uptimeSeconds: number;
    startedAt: string;
    nodeVersion: string;
    platform: string;
    arch: string;
    pid: number;
    memory: {
      rssBytes: number;
      heapUsedBytes: number;
      heapTotalBytes: number;
      externalBytes: number;
    };
    dbSizeBytes: number;
    envMode: string;
    vapidReady: boolean;
    devAccountSource: 'env' | 'db';
    devAccountLastLoginAt: string | null;
  };
  counts: {
    users: number;
    superUsers: number;
    members: number;
    packages: number;
    customers: number;
    customerRequests: number;
    payments: number;
    expenses: number;
    networkRequests: number;
    networkLogs: number;
    memberReports: number;
    messages: number;
    notifications: number;
    pushSubscriptions: number;
    activityLogs: number;
    errorLogs: number;
  };
  apiMetrics: {
    totalRequests: number;
    status2xx: number;
    status4xx: number;
    status5xx: number;
    avgLatencyMs: number;
    maxLatencyMs: number;
    lastRequestAt: string | null;
  };
  errorBreakdown: {
    total: number;
    fatal: number;
    error: number;
    warn: number;
    server: number;
    client: number;
  };
  activeSessions: {
    developerSessions: number;
  };
}
