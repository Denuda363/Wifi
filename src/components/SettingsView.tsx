import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Edit2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
  Wand2,
  Wifi,
} from 'lucide-react';
import { apiRequest, readFileAsDataUrl, setAuthToken } from '../lib/api';
import { formatRupiah } from '../lib/format';
import type { BankAccount, CompanyProfile, UserPublic, WifiPackage } from '../types';
import { ActivityLogsPanel } from './ActivityLogsPanel';
import { ConfirmDialog, EmptyState, Modal } from './CommonUI';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  currentUser: UserPublic;
  company: CompanyProfile | null;
  packages: WifiPackage[];
  members: UserPublic[];
  onCompanyUpdated: (company: CompanyProfile) => void;
  onRefreshAll: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function SettingsView({
  currentUser,
  company,
  packages,
  members,
  onCompanyUpdated,
  onRefreshAll,
  onNotify,
}: SettingsViewProps) {
  const isSuper = currentUser.role === 'super_user';
  const [tab, setTab] = useState<'company' | 'packages' | 'members' | 'activity' | 'password'>(
    isSuper ? 'company' : 'password'
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
        {isSuper && (
          <>
            <button
              type="button"
              onClick={() => setTab('company')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'company' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Profil Perusahaan
            </button>
            <button
              type="button"
              onClick={() => setTab('packages')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'packages' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Paket WiFi
            </button>
            <button
              type="button"
              onClick={() => setTab('members')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'members' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Akun Member
            </button>
            <button
              type="button"
              onClick={() => setTab('activity')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'activity' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Log Aktivitas
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setTab('password')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
            tab === 'password' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          Ganti Password
        </button>
      </div>

      {tab === 'company' && isSuper && (
        <CompanyProfilePanel
          company={company}
          onUpdated={onCompanyUpdated}
          onNotify={onNotify}
        />
      )}
      {tab === 'packages' && isSuper && (
        <PackagesPanel
          packages={packages}
          onChanged={onRefreshAll}
          onNotify={onNotify}
        />
      )}
      {tab === 'members' && isSuper && (
        <MembersPanel
          members={members}
          onChanged={onRefreshAll}
          onNotify={onNotify}
        />
      )}
      {tab === 'activity' && isSuper && (
        <ActivityLogsPanel
          currentUser={currentUser}
          members={members}
          onNotify={onNotify}
        />
      )}
      {tab === 'password' && <ChangePasswordPanel onNotify={onNotify} />}

      <PWAInstallButton variant="card" brandName={company?.name || 'NetKelola'} />
    </div>
  );
}

function CompanyProfilePanel({
  company,
  onUpdated,
  onNotify,
}: {
  company: CompanyProfile | null;
  onUpdated: (c: CompanyProfile) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [name, setName] = useState(company?.name || '');
  const [tagline, setTagline] = useState(company?.tagline || '');
  const [address, setAddress] = useState(company?.address || '');
  const [phone, setPhone] = useState(company?.phone || '');
  const [whatsapp, setWhatsapp] = useState(company?.whatsapp || '');
  const [receiptFooter, setReceiptFooter] = useState(company?.receiptFooter || '');
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>(company?.bankAccounts || []);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    if (!company) return;
    setName(company.name);
    setTagline(company.tagline);
    setAddress(company.address);
    setPhone(company.phone);
    setWhatsapp(company.whatsapp);
    setReceiptFooter(company.receiptFooter);
    setBankAccounts(company.bankAccounts || []);
    setLogoFailed(false);
  }, [company]);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoBusy(true);
    try {
      const imageDataUrl = await readFileAsDataUrl(file);
      const updated = await apiRequest<CompanyProfile>('/api/company/logo', {
        method: 'POST',
        body: JSON.stringify({ imageDataUrl }),
      });
      onUpdated(updated);
      setLogoFailed(false);
      onNotify('success', 'Logo perusahaan berhasil diperbarui.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengunggah logo.');
    } finally {
      setLogoBusy(false);
      e.target.value = '';
    }
  }

  async function handleLogoDelete() {
    setLogoBusy(true);
    try {
      const updated = await apiRequest<CompanyProfile>('/api/company/logo', {
        method: 'DELETE',
      });
      onUpdated(updated);
      onNotify('success', 'Logo perusahaan dihapus.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus logo.');
    } finally {
      setLogoBusy(false);
    }
  }

  function addBankRow() {
    setBankAccounts((prev) => [
      ...prev,
      { id: crypto.randomUUID(), bankName: '', accountNumber: '', accountHolder: '' },
    ]);
  }

  function updateBank(id: string, field: keyof BankAccount, value: string) {
    setBankAccounts((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  }

  function removeBank(id: string) {
    setBankAccounts((prev) => prev.filter((b) => b.id !== id));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest<CompanyProfile>('/api/company', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          tagline: tagline.trim(),
          address: address.trim(),
          phone: phone.trim(),
          whatsapp: whatsapp.trim(),
          receiptFooter: receiptFooter.trim(),
          bankAccounts: bankAccounts.filter(
            (b) => b.bankName.trim() && b.accountNumber.trim() && b.accountHolder.trim()
          ),
        }),
      });
      onUpdated(updated);
      onNotify('success', 'Profil perusahaan berhasil disimpan.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan profil perusahaan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="border-b border-slate-100 pb-4">
        <h3 className="text-base font-semibold text-slate-900">Pengaturan Profil Perusahaan</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Informasi ini ditampilkan di halaman login, kop nota pembayaran cetak, dan pesan WhatsApp tagihan.
        </p>
      </div>

      {/* Logo uploader */}
      <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 py-5">
        {company?.logoUrl && !logoFailed ? (
          <img
            src={company.logoUrl}
            alt="Logo perusahaan"
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="h-16 w-16 rounded-xl border border-slate-200 bg-white object-contain p-1.5"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Wifi className="h-7 w-7" />
          </div>
        )}
        <div>
          <div className="text-sm font-medium text-slate-900">Logo Perusahaan</div>
          <p className="mt-0.5 text-xs text-slate-500">Format JPG, PNG, atau WebP (maks. 5 MB)</p>
          <div className="mt-2 flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              {logoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Upload Logo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
                disabled={logoBusy}
              />
            </label>
            {company?.logoUrl && (
              <button
                type="button"
                onClick={handleLogoDelete}
                disabled={logoBusy}
                className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                Hapus Logo
              </button>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Nama Perusahaan</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Slogan / Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Contoh: Internet Cepat & Terpercaya"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Alamat Usaha</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Jl. Merdeka No. 45, Kota..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">No. Telepon Kantor</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">No. WhatsApp Layanan</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Bank Accounts */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-medium text-slate-900">Rekening Bank Transfer</h4>
              <p className="text-xs text-slate-500">
                Dicantumkan pada nota pembayaran dan pengingat WhatsApp tagihan pelanggan.
              </p>
            </div>
            <button
              type="button"
              onClick={addBankRow}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Rekening
            </button>
          </div>

          <div className="mt-3 space-y-2.5">
            {bankAccounts.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada rekening bank ditambahkan.</p>
            ) : (
              bankAccounts.map((b) => (
                <div key={b.id} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                  <input
                    type="text"
                    value={b.bankName}
                    onChange={(e) => updateBank(b.id, 'bankName', e.target.value)}
                    placeholder="Bank (BCA/BRI/Mandiri)"
                    className="sm:col-span-3 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={b.accountNumber}
                    onChange={(e) => updateBank(b.id, 'accountNumber', e.target.value)}
                    placeholder="Nomor Rekening"
                    className="sm:col-span-4 rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={b.accountHolder}
                    onChange={(e) => updateBank(b.id, 'accountHolder', e.target.value)}
                    placeholder="Atas Nama"
                    className="sm:col-span-4 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeBank(b.id)}
                    className="sm:col-span-1 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Hapus rekening"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Catatan Kaki Nota</label>
          <input
            type="text"
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
            placeholder="Terima kasih telah berlangganan layanan WiFi kami."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Simpan Profil Perusahaan
          </button>
        </div>
      </form>
    </div>
  );
}

function PackagesPanel({
  packages,
  onChanged,
  onNotify,
}: {
  packages: WifiPackage[];
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [editing, setEditing] = useState<WifiPackage | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleting, setDeleting] = useState<WifiPackage | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [name, setName] = useState('');
  const [speedMbps, setSpeedMbps] = useState('20');
  const [price, setPrice] = useState('200000');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  function openNew() {
    setEditing(null);
    setName('');
    setSpeedMbps('20');
    setPrice('200000');
    setDescription('');
    setIsActive(true);
    setShowForm(true);
  }

  function openEdit(pkg: WifiPackage) {
    setEditing(pkg);
    setName(pkg.name);
    setSpeedMbps(String(pkg.speedMbps));
    setPrice(String(pkg.price));
    setDescription(pkg.description);
    setIsActive(pkg.isActive);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        speedMbps: Number(speedMbps),
        price: Number(price),
        description: description.trim(),
        isActive,
      };
      if (editing) {
        await apiRequest(`/api/packages/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        onNotify('success', 'Paket WiFi diperbarui.');
      } else {
        await apiRequest('/api/packages', { method: 'POST', body: JSON.stringify(payload) });
        onNotify('success', 'Paket WiFi baru ditambahkan.');
      }
      setShowForm(false);
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan paket.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/packages/${deleting.id}`, { method: 'DELETE' });
      onNotify('success', `Paket ${deleting.name} dihapus.`);
      setDeleting(null);
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus paket.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Kelola Paket WiFi</h3>
          <p className="text-xs text-slate-500">Atur kecepatan dan harga tagihan bulanan.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Tambah Paket
        </button>
      </div>

      {packages.length === 0 ? (
        <EmptyState
          title="Belum ada paket WiFi"
          description="Tambahkan paket langganan untuk dipilih saat mendaftarkan pelanggan."
          actionLabel="Tambah Paket"
          onAction={openNew}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Nama Paket</th>
                <th className="px-5 py-3 text-right">Kecepatan</th>
                <th className="px-5 py-3 text-right">Harga / bln</th>
                <th className="px-5 py-3 text-right">Pelanggan</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {packages.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{p.name}</div>
                    {p.description && <div className="text-xs text-slate-500">{p.description}</div>}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {p.speedMbps} Mbps
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatRupiah(p.price)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-slate-600 tabular-nums">
                    {p.customerCount || 0}
                  </td>
                  <td className="px-5 py-3 text-xs font-medium">
                    <span className={p.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                      {p.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(p)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Hapus ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <Modal
          title={editing ? 'Edit Paket WiFi' : 'Tambah Paket WiFi'}
          onClose={() => setShowForm(false)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Nama Paket</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Family 20 Mbps"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Kecepatan (Mbps)</label>
                <input
                  type="number"
                  min={1}
                  value={speedMbps}
                  onChange={(e) => setSpeedMbps(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Harga Bulanan (Rp)</label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Deskripsi Singkat</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            {editing && (
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                Paket aktif dan dapat dipilih untuk pelanggan baru
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Hapus Paket WiFi"
          message={`Hapus paket "${deleting.name}"? Paket yang masih digunakan pelanggan tidak dapat dihapus.`}
          confirmLabel="Hapus Paket"
          busy={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function MembersPanel({
  members,
  onChanged,
  onNotify,
}: {
  members: UserPublic[];
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

  function getInitials(name: string): string {
    const parts = name
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'MB';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function slugifyUsername(name: string): string {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9._-]/g, '')
      .replace(/_+/g, '_')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 32);
  }

  function generateRandomPassword(length = 9): string {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnpqrstuvwxyz';
    const digits = '23456789';
    const pool = upper + lower + digits;
    const pick = (chars: string) => {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return chars[buf[0] % chars.length];
    };
    const chars = [pick(upper), pick(lower), pick(digits)];
    while (chars.length < length) {
      chars.push(pick(pool));
    }
    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      const j = buf[0] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  function getPasswordStrength(pw: string): {
    score: 0 | 1 | 2 | 3;
    label: string;
    textClass: string;
    barClass: string;
  } {
    if (!pw) {
      return { score: 0, label: 'Minimal 6 karakter', textClass: 'text-slate-400', barClass: 'bg-slate-200' };
    }
    if (pw.length < 6) {
      return { score: 1, label: 'Terlalu pendek', textClass: 'text-rose-600', barClass: 'bg-rose-500' };
    }
    let variety = 0;
    if (/[a-z]/.test(pw)) variety += 1;
    if (/[A-Z]/.test(pw)) variety += 1;
    if (/[0-9]/.test(pw)) variety += 1;
    if (/[^a-zA-Z0-9]/.test(pw)) variety += 1;

    if (pw.length >= 8 && variety >= 3) {
      return { score: 3, label: 'Kuat', textClass: 'text-emerald-700', barClass: 'bg-emerald-500' };
    }
    if (pw.length >= 6 && variety >= 2) {
      return { score: 2, label: 'Sedang', textClass: 'text-amber-700', barClass: 'bg-amber-500' };
    }
    return { score: 1, label: 'Lemah', textClass: 'text-rose-600', barClass: 'bg-rose-500' };
  }

  const [editing, setEditing] = useState<UserPublic | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserPublic | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [deleting, setDeleting] = useState<UserPublic | null>(null);
  const [busy, setBusy] = useState(false);

  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{
    fullName: string;
    username: string;
    password: string;
    phone: string;
  } | null>(null);
  const [showCreatedPw, setShowCreatedPw] = useState(true);

  const cleanUsername = username.trim().toLowerCase();
  const isUsernameValid = USERNAME_REGEX.test(cleanUsername);
  const pwStrength = getPasswordStrength(password);
  const newPwStrength = getPasswordStrength(newPassword);

  function markCopied(key: string) {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }

  async function toggleViewPassword(m: UserPublic) {
    if (revealedPasswords[m.id] !== undefined) {
      setRevealedPasswords((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
      return;
    }
    setRevealingId(m.id);
    try {
      const res = await apiRequest<{ username: string; password: string }>(`/api/members/${m.id}/password`);
      setRevealedPasswords((prev) => ({ ...prev, [m.id]: res.password }));
    } catch (err: unknown) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : 'Password akun lama belum tersimpan terenkripsi. Gunakan Reset Password sekali.'
      );
    } finally {
      setRevealingId(null);
    }
  }

  async function handleCopyText(text: string, successMsg: string, key?: string) {
    try {
      await navigator.clipboard.writeText(text);
      if (key) markCopied(key);
      onNotify('success', successMsg);
    } catch {
      onNotify('error', 'Gagal menyalin ke clipboard.');
    }
  }

  async function handleCopyPassword(pw: string, uname: string) {
    await handleCopyText(pw, `Password @${uname} disalin ke clipboard.`);
  }

  function resetFormFields() {
    setUsername('');
    setUsernameTouched(false);
    setFullName('');
    setPhone('');
    setPassword('');
    setShowPassword(false);
    setIsActive(true);
    setCreatedCreds(null);
    setShowCreatedPw(true);
  }

  function openNew() {
    setEditing(null);
    resetFormFields();
    setShowForm(true);
  }

  function openEdit(m: UserPublic) {
    setEditing(m);
    setUsername(m.username);
    setUsernameTouched(true);
    setFullName(m.fullName);
    setPhone(m.phone);
    setPassword('');
    setShowPassword(false);
    setIsActive(m.isActive);
    setCreatedCreds(null);
    setShowForm(true);
  }

  function handleFullNameChange(val: string) {
    setFullName(val);
    if (!editing && !usernameTouched) {
      setUsername(slugifyUsername(val));
    }
  }

  function handleUsernameChange(val: string) {
    setUsernameTouched(true);
    const cleaned = val
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 32);
    setUsername(cleaned);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      onNotify('error', 'Nama lengkap Member wajib diisi.');
      return;
    }
    if (!isUsernameValid) {
      onNotify('error', 'Username harus 3–32 karakter (huruf kecil, angka, titik, _, atau -).');
      return;
    }
    if (!editing && password.length < 6) {
      onNotify('error', 'Password awal minimal 6 karakter.');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await apiRequest(`/api/members/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            username: cleanUsername,
            fullName: fullName.trim(),
            phone: phone.trim(),
            isActive,
          }),
        });
        onNotify('success', `Akun Member @${cleanUsername} diperbarui.`);
        setShowForm(false);
      } else {
        await apiRequest('/api/members', {
          method: 'POST',
          body: JSON.stringify({
            username: cleanUsername,
            fullName: fullName.trim(),
            phone: phone.trim(),
            password,
          }),
        });
        onNotify('success', `Akun Member @${cleanUsername} berhasil dibuat.`);
        setCreatedCreds({
          fullName: fullName.trim(),
          username: cleanUsername,
          password,
          phone: phone.trim(),
        });
        setShowCreatedPw(true);
      }
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan akun Member.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 6) {
      onNotify('error', 'Password baru minimal 6 karakter.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/members/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onNotify('success', `Password akun @${resetTarget.username} berhasil direset.`);
      const targetId = resetTarget.id;
      setRevealedPasswords((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setResetTarget(null);
      setNewPassword('');
      setShowNewPassword(false);
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mereset password.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${deleting.id}`, { method: 'DELETE' });
      onNotify('success', `Akun Member @${deleting.username} dihapus.`);
      setDeleting(null);
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus akun Member.');
    } finally {
      setBusy(false);
    }
  }

  const shareText = createdCreds
    ? [
        `Akun Login Member NetKelola`,
        `Nama: ${createdCreds.fullName}`,
        `Username: ${createdCreds.username}`,
        `Password: ${createdCreds.password}`,
        `Link: ${typeof window !== 'undefined' ? window.location.origin : ''}`,
      ].join('\n')
    : '';

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Kelola Akun Member</h3>
          <p className="text-xs text-slate-500">
            Tiap Member login dengan username & password dan hanya melihat pelanggannya sendiri.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Tambah Member
        </button>
      </div>

      {members.length === 0 ? (
        <EmptyState
          title="Belum ada akun Member"
          description="Buat akun Member untuk agen atau teknisi area. Setiap Member memiliki daftar pelanggan terpisah."
          actionLabel="Tambah Member Pertama"
          onAction={openNew}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Nama & Username</th>
                <th className="px-5 py-3">Password</th>
                <th className="px-5 py-3">No. HP</th>
                <th className="px-5 py-3 text-right">Pelanggan</th>
                <th className="px-5 py-3 text-right">Pemasukan Bln Ini</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => {
                const revealed = revealedPasswords[m.id];
                const isRevealing = revealingId === m.id;
                return (
                <tr key={m.id}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-700 border border-emerald-100">
                        {getInitials(m.fullName)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{m.fullName}</div>
                        <div className="font-mono text-xs text-slate-500 truncate">@{m.username}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    {revealed !== undefined ? (
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-medium text-slate-900">
                          {revealed}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyPassword(revealed, m.username)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                          title="Salin password"
                          aria-label={`Salin password ${m.username}`}
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleViewPassword(m)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                          title="Sembunyikan password"
                          aria-label={`Sembunyikan password ${m.username}`}
                        >
                          <EyeOff className="h-3 w-3" />
                        </button>
                      </div>
                    ) : m.hasViewablePassword === false ? (
                      <span className="text-xs text-slate-400">
                        Perlu Reset 1x
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleViewPassword(m)}
                        disabled={isRevealing}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                      >
                        {isRevealing ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                        Lihat
                      </button>
                    )}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600 tabular-nums">
                    {m.phone || '-'}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {m.customerCount || 0}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {formatRupiah(m.monthlyPaidTotal || 0)}
                  </td>
                  <td className="px-5 py-3 text-xs font-medium">
                    <span className={m.isActive ? 'text-emerald-700' : 'text-rose-700'}>
                      {m.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(m);
                          setNewPassword('');
                          setShowNewPassword(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(m)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                        aria-label={`Edit ${m.username}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(m)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Hapus ${m.username}`}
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

      {showForm && (
        <Modal
          title={
            createdCreds
              ? 'Akun Member Berhasil Dibuat'
              : editing
              ? 'Edit Akun Member'
              : 'Tambah Akun Member Baru'
          }
          subtitle={
            createdCreds
              ? 'Bagikan informasi login di bawah ini kepada Member.'
              : 'Login menggunakan username dan password tanpa perlu email.'
          }
          onClose={() => {
            setShowForm(false);
            setCreatedCreds(null);
          }}
          maxWidthClass="max-w-xl"
        >
          {createdCreds ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-emerald-950 truncate">
                    {createdCreds.fullName}
                  </div>
                  <div className="text-xs text-emerald-800/90">
                    Akun sudah aktif dan siap digunakan login di semua perangkat.
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-xs font-medium text-slate-500">Username</span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 truncate">
                      {createdCreds.username}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(createdCreds.username, 'Username disalin.', 'created-user')
                      }
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      title="Salin username"
                      aria-label="Salin username"
                    >
                      {copiedKey === 'created-user' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-xs font-medium text-slate-500">Password</span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 truncate">
                      {showCreatedPw ? createdCreds.password : '••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCreatedPw((v) => !v)}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      title={showCreatedPw ? 'Sembunyikan' : 'Tampilkan'}
                      aria-label="Tampilkan atau sembunyikan password"
                    >
                      {showCreatedPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(createdCreds.password, 'Password disalin.', 'created-pw')
                      }
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      title="Salin password"
                      aria-label="Salin password"
                    >
                      {copiedKey === 'created-pw' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                {createdCreds.phone && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-xs font-medium text-slate-500">No. HP / WhatsApp</span>
                    <span className="text-sm font-medium text-slate-900 tabular-nums">
                      {createdCreds.phone}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    shareText,
                    'Info login disalin! Siap ditempel ke WhatsApp Member.',
                    'created-all'
                  )
                }
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                {copiedKey === 'created-all' ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-700" />
                    Info Login Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Salin Info Login untuk WhatsApp
                  </>
                )}
              </button>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    resetFormFields();
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Tambah Member Lagi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setCreatedCreds(null);
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Selesai
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-5">
              {/* Live member preview card */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 p-3.5 sm:p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-700 text-base font-bold text-white shadow-sm">
                    {getInitials(fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {fullName.trim() || 'Nama Member Baru'}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono text-slate-600 truncate">
                        @{cleanUsername || 'username'}
                      </span>
                      {phone.trim() && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums truncate">{phone.trim()}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    !editing || isActive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {!editing || isActive ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>

              {/* Main 2-column responsive form fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </span>
                    <span className="font-normal text-slate-400">Nama tampil di dashboard</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => handleFullNameChange(e.target.value)}
                      placeholder="Contoh: Andi Area Timur"
                      autoComplete="name"
                      autoFocus={!editing}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      Username Login <span className="text-rose-500">*</span>
                    </span>
                    {!editing && usernameTouched && fullName.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsername(slugifyUsername(fullName));
                          setUsernameTouched(false);
                        }}
                        className="font-medium text-emerald-700 hover:text-emerald-800"
                      >
                        Otomatis
                      </button>
                    )}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-400">
                      @
                    </span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      placeholder="andi_timur"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoComplete="off"
                      className={`min-h-[44px] w-full rounded-xl border bg-white pl-8 pr-9 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
                        username.length === 0
                          ? 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-500/15'
                          : isUsernameValid
                          ? 'border-emerald-300 focus:border-emerald-600 focus:ring-emerald-500/15'
                          : 'border-amber-300 focus:border-amber-500 focus:ring-amber-500/15'
                      }`}
                      required
                    />
                    {username.length > 0 && (
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                        {isUsernameValid ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-amber-500" />
                        )}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {username.length > 0 && !isUsernameValid
                      ? 'Minimal 3 karakter (huruf kecil, angka, ., _, -).'
                      : 'Huruf kecil tanpa spasi.'}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>No. HP / WhatsApp</span>
                    <span className="font-normal text-slate-400">Opsional</span>
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      autoComplete="tel"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 tabular-nums transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Untuk koordinasi lapangan & tagihan.
                  </p>
                </div>

                {!editing ? (
                  <div className="sm:col-span-2">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700">
                        Password Awal <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const gen = generateRandomPassword(9);
                            setPassword(gen);
                            setShowPassword(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                        >
                          <Wand2 className="h-3 w-3" />
                          Buat Acak
                        </button>
                        {password && (
                          <button
                            type="button"
                            onClick={() => handleCopyText(password, 'Password disalin.', 'form-pw')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                          >
                            {copiedKey === 'form-pw' ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Salin
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        autoComplete="new-password"
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-11 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {/* Password strength bar */}
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <div className="flex flex-1 gap-1.5">
                        {[1, 2, 3].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                              pwStrength.score >= step ? pwStrength.barClass : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className={`shrink-0 text-[11px] font-medium ${pwStrength.textClass}`}>
                        {pwStrength.label}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="sm:col-span-2">
                    <div className="mb-1.5 text-xs font-semibold text-slate-700">Status Akses Akun</div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      onClick={() => setIsActive((v) => !v)}
                      className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                        isActive
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${isActive ? 'text-emerald-950' : 'text-slate-700'}`}>
                          {isActive ? 'Akun Aktif' : 'Akun Nonaktif'}
                        </div>
                        <div className={`text-xs ${isActive ? 'text-emerald-800/80' : 'text-slate-500'}`}>
                          {isActive
                            ? 'Member dapat login dan mengelola pelanggan areanya.'
                            : 'Akses login Member dibekukan sementara.'}
                        </div>
                      </div>
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          isActive ? 'bg-emerald-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            isActive ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Privacy scope note */}
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Data pelanggan, laporan, dan notifikasi Web Push otomatis dipisahkan khusus untuk akun Member ini.
                </span>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  {editing ? 'Simpan Perubahan' : 'Buat Akun Member'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {resetTarget && (
        <Modal
          title="Reset Password Member"
          subtitle={`Perbarui akses login untuk @${resetTarget.username}`}
          onClose={() => {
            setResetTarget(null);
            setNewPassword('');
            setShowNewPassword(false);
          }}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
                {getInitials(resetTarget.fullName)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {resetTarget.fullName}
                </div>
                <div className="truncate font-mono text-xs text-slate-500">
                  @{resetTarget.username}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Password Baru <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const gen = generateRandomPassword(9);
                      setNewPassword(gen);
                      setShowNewPassword(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Wand2 className="h-3 w-3" />
                    Buat Acak
                  </button>
                  {newPassword && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(newPassword, 'Password baru disalin.', 'reset-pw')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === 'reset-pw' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Salin
                    </button>
                  )}
                </div>
              </div>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-11 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label={showNewPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="flex flex-1 gap-1.5">
                  {[1, 2, 3].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                        newPwStrength.score >= step ? newPwStrength.barClass : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <span className={`shrink-0 text-[11px] font-medium ${newPwStrength.textClass}`}>
                  {newPwStrength.label}
                </span>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setNewPassword('');
                  setShowNewPassword(false);
                }}
                className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Password Baru
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Hapus Akun Member"
          message={`Hapus akun "${deleting.fullName}" (@${deleting.username})? Member yang masih mengelola pelanggan tidak dapat dihapus sebelum pelanggannya dipindahkan.`}
          confirmLabel="Hapus Member"
          busy={busy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function ChangePasswordPanel({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      onNotify('error', 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('error', 'Konfirmasi password baru tidak cocok.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; token: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setAuthToken(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify('success', res.message || 'Password berhasil diperbarui.');
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengganti password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6">
      <div className="border-b border-slate-100 pb-4">
        <h3 className="text-base font-semibold text-slate-900">Ganti Password Akun</h3>
        <p className="text-xs text-slate-500">
          Perbarui password login Anda secara berkala untuk menjaga keamanan data.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Password Lama</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Password Baru</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">Ulangi Password Baru</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            required
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Perbarui Password
        </button>
      </form>
    </div>
  );
}
