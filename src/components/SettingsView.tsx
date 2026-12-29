import React, { useEffect, useState } from 'react';
import {
  Building2,
  Copy,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Package,
  Plus,
  Trash2,
  Upload,
  Users,
  Wifi,
} from 'lucide-react';
import { apiRequest, readFileAsDataUrl, setAuthToken } from '../lib/api';
import { formatRupiah } from '../lib/format';
import type { BankAccount, CompanyProfile, UserPublic, WifiPackage } from '../types';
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
  const [tab, setTab] = useState<'company' | 'packages' | 'members' | 'password'>(
    isSuper ? 'company' : 'password'
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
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
  const [editing, setEditing] = useState<UserPublic | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserPublic | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleting, setDeleting] = useState<UserPublic | null>(null);
  const [busy, setBusy] = useState(false);

  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);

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

  async function handleCopyPassword(pw: string, uname: string) {
    try {
      await navigator.clipboard.writeText(pw);
      onNotify('success', `Password @${uname} disalin ke clipboard.`);
    } catch {
      onNotify('error', 'Gagal menyalin password ke clipboard.');
    }
  }

  function openNew() {
    setEditing(null);
    setUsername('');
    setFullName('');
    setPhone('');
    setPassword('');
    setIsActive(true);
    setShowForm(true);
  }

  function openEdit(m: UserPublic) {
    setEditing(m);
    setUsername(m.username);
    setFullName(m.fullName);
    setPhone(m.phone);
    setPassword('');
    setIsActive(m.isActive);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await apiRequest(`/api/members/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            username: username.trim().toLowerCase(),
            fullName: fullName.trim(),
            phone: phone.trim(),
            isActive,
          }),
        });
        onNotify('success', `Akun Member ${username} diperbarui.`);
      } else {
        await apiRequest('/api/members', {
          method: 'POST',
          body: JSON.stringify({
            username: username.trim().toLowerCase(),
            fullName: fullName.trim(),
            phone: phone.trim(),
            password,
          }),
        });
        onNotify('success', `Akun Member ${username} berhasil dibuat.`);
      }
      setShowForm(false);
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
    setBusy(true);
    try {
      await apiRequest(`/api/members/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onNotify('success', `Password akun ${resetTarget.username} berhasil direset.`);
      const targetId = resetTarget.id;
      setRevealedPasswords((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setResetTarget(null);
      setNewPassword('');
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
      onNotify('success', `Akun Member ${deleting.username} dihapus.`);
      setDeleting(null);
      onChanged();
    } catch (err: unknown) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus akun Member.');
    } finally {
      setBusy(false);
    }
  }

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
                    <div className="font-medium text-slate-900">{m.fullName}</div>
                    <div className="font-mono text-xs text-slate-500">@{m.username}</div>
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
          title={editing ? 'Edit Akun Member' : 'Tambah Akun Member Baru'}
          subtitle="Login menggunakan username dan password (tanpa email)."
          onClose={() => setShowForm(false)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Nama Lengkap</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Andi Area Timur"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Username Login</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="contoh: andi_timur"
                autoCapitalize="none"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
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
              />
            </div>
            {!editing && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Password Awal</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  required
                />
              </div>
            )}
            {editing && (
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                Akun aktif (dapat login ke aplikasi)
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
                Simpan Member
              </button>
            </div>
          </form>
        </Modal>
      )}

      {resetTarget && (
        <Modal
          title="Reset Password Member"
          subtitle={`Akun: ${resetTarget.fullName} (@${resetTarget.username})`}
          onClose={() => setResetTarget(null)}
          maxWidthClass="max-w-sm"
        >
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Password Baru (minimal 6 karakter)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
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
                Reset Password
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
