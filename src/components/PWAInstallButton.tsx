import React, { useState } from 'react';
import { Download, Laptop, Share, Smartphone, PlusSquare, MoreVertical, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { DevicePlatform } from '../hooks/usePWAInstall';
import { Modal } from './CommonUI';

interface PWAInstallButtonProps {
  variant?: 'header' | 'inline' | 'card';
  brandName?: string;
}

export function PWAInstallButton({
  variant = 'header',
  brandName = 'NetKelola',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<DevicePlatform>(platform);

  if (isInstalled && variant !== 'card') {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setGuideTab(platform);
        setShowGuide(true);
      }
      return;
    }
    setGuideTab(platform);
    setShowGuide(true);
  }

  if (variant === 'card') {
    return (
      <>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Install {brandName} di Perangkat
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                  {isInstalled
                    ? 'Aplikasi sudah terpasang dan berjalan dalam mode layar penuh seperti aplikasi asli.'
                    : 'Pasang di Android, iPhone/iPad, Windows, atau Mac untuk akses cepat dari layar utama dan notifikasi perangkat.'}
                </p>
              </div>
            </div>
            {isInstalled ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                <CheckCircle2 className="h-4 w-4" />
                Sudah Terpasang
              </span>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleClick}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Install Aplikasi
                </button>
              </div>
            )}
          </div>
        </div>
        {showGuide && (
          <InstallGuideModal
            brandName={brandName}
            activeTab={guideTab}
            onTabChange={setGuideTab}
            onClose={() => setShowGuide(false)}
          />
        )}
      </>
    );
  }

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 sm:px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
          title={`Install ${brandName} di perangkat ini`}
          aria-label={`Install ${brandName}`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Install Aplikasi</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Install di Perangkat (HP / Laptop)
        </button>
      )}

      {showGuide && (
        <InstallGuideModal
          brandName={brandName}
          activeTab={guideTab}
          onTabChange={setGuideTab}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
}

function InstallGuideModal({
  brandName,
  activeTab,
  onTabChange,
  onClose,
}: {
  brandName: string;
  activeTab: DevicePlatform;
  onTabChange: (t: DevicePlatform) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={`Install ${brandName} di Perangkat`}
      subtitle="Ikuti langkah singkat sesuai perangkat Anda agar tampil seperti aplikasi asli."
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onTabChange('android')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
              activeTab === 'android'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Android
          </button>
          <button
            type="button"
            onClick={() => onTabChange('ios')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
              activeTab === 'ios'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            iPhone/iPad
          </button>
          <button
            type="button"
            onClick={() => onTabChange('desktop')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
              activeTab === 'desktop'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Laptop className="h-3.5 w-3.5" />
            PC / Mac
          </button>
        </div>

        {activeTab === 'android' && (
          <ol className="space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                1
              </span>
              <span>Buka aplikasi ini melalui browser <strong>Google Chrome</strong> atau <strong>Edge</strong>.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                2
              </span>
              <span className="flex flex-wrap items-center gap-1">
                Ketuk ikon menu titik tiga <MoreVertical className="inline h-4 w-4 text-slate-500" /> di pojok kanan atas browser.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                3
              </span>
              <span>Pilih <strong>Install aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>, lalu konfirmasi <strong>Install</strong>.</span>
            </li>
          </ol>
        )}

        {activeTab === 'ios' && (
          <ol className="space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                1
              </span>
              <span>Buka aplikasi ini melalui browser <strong>Safari</strong> di iPhone atau iPad.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                2
              </span>
              <span className="flex flex-wrap items-center gap-1">
                Ketuk tombol <strong>Bagikan / Share</strong> <Share className="inline h-4 w-4 text-slate-500" /> di bagian bawah layar.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                3
              </span>
              <span className="flex flex-wrap items-center gap-1">
                Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong> <PlusSquare className="inline h-4 w-4 text-slate-500" /> dan ketuk <strong>Tambah</strong>.
              </span>
            </li>
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Pada iPhone/iPad (iOS 16.4+), notifikasi perangkat akan aktif setelah aplikasi dibuka dari ikon di Layar Utama.
            </p>
          </ol>
        )}

        {activeTab === 'desktop' && (
          <ol className="space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                1
              </span>
              <span>Gunakan browser <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, atau <strong>Brave</strong>.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                2
              </span>
              <span>Klik ikon <strong>Install / Unduh</strong> di sebelah kanan kolom alamat (URL) browser, atau buka menu titik tiga → <strong>Cast, simpan, dan bagikan</strong> → <strong>Install halaman sebagai aplikasi</strong>.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                3
              </span>
              <span>Klik <strong>Install</strong> agar pintasan muncul di Desktop, Start Menu, atau Dock Anda.</span>
            </li>
          </ol>
        )}

        <p className="text-[11px] text-slate-500">
          Catatan: Jika aplikasi dibuka di dalam tampilan pratinjau/iframe, buka tautan aplikasi langsung di tab browser baru agar tombol install otomatis muncul.
        </p>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Mengerti
          </button>
        </div>
      </div>
    </Modal>
  );
}
