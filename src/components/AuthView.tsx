import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, Wifi } from 'lucide-react';
import { ApiError, apiRequest, setAuthToken } from '../lib/api';
import type { AuthStatusResponse, UserPublic } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

const LOGIN_ARTWORK_URL = '/src/assets/images/login_wifi_minimal_1798562769797.jpg';
const REMEMBER_USERNAME_KEY = 'netkelola_remembered_username';
const LOCKOUT_UNTIL_KEY = 'netkelola_login_lockout_until';
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_TOTAL_SECONDS = 30;

interface AuthViewProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (token: string, user: UserPublic) => void;
  onSecretTrigger?: () => void;
}

export function AuthView({ authStatus, onAuthenticated, onSecretTrigger }: AuthViewProps) {
  const isSetup = authStatus.needsSetup;

  const [username, setUsername] = useState(() => {
    if (isSetup || typeof window === 'undefined') return '';
    try {
      return localStorage.getItem(REMEMBER_USERNAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    if (isSetup || typeof window === 'undefined') return false;
    try {
      return Boolean(localStorage.getItem(REMEMBER_USERNAME_KEY));
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState(authStatus.company.name || 'NetKelola WiFi');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(() => {
    if (isSetup || typeof window === 'undefined') return 0;
    try {
      const saved = Number(sessionStorage.getItem(LOCKOUT_UNTIL_KEY) || '0');
      return saved > Date.now() ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [artworkFailed, setArtworkFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const isLocked = !isSetup && lockedUntil > nowMs;
  const remainingMs = isLocked ? Math.max(0, lockedUntil - nowMs) : 0;
  const remainingSeconds = isLocked ? Math.ceil(remainingMs / 1000) : 0;
  const progressFraction = isLocked
    ? Math.max(0, Math.min(1, remainingMs / (LOCKOUT_TOTAL_SECONDS * 1000)))
    : 0;

  // High-frequency tick while locked for butter-smooth SVG progress ring
  useEffect(() => {
    if (isSetup || lockedUntil <= 0) return;
    const interval = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= lockedUntil) {
        setLockedUntil(0);
        setFailedAttempts(0);
        setError(null);
        setJustUnlocked(true);
        try {
          sessionStorage.removeItem(LOCKOUT_UNTIL_KEY);
        } catch {
          // ignore
        }
        clearInterval(interval);
        setTimeout(() => setJustUnlocked(false), 3200);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [isSetup, lockedUntil]);

  function startLockout(untilTs: number) {
    setNowMs(Date.now());
    setLockedUntil(untilTs);
    setFailedAttempts(MAX_LOGIN_ATTEMPTS);
    setJustUnlocked(false);
    try {
      sessionStorage.setItem(LOCKOUT_UNTIL_KEY, String(untilTs));
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked) return;
    setError(null);
    setJustUnlocked(false);

    const cleanedUsername = username.trim().toLowerCase();
    if (!cleanedUsername) {
      setError('Username wajib diisi.');
      return;
    }
    if (isSetup) {
      if (!/^[a-z0-9._-]{3,32}$/.test(cleanedUsername)) {
        setError('Username minimal 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
    } else if (!password) {
      setError('Password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const payload = isSetup
        ? {
            username: cleanedUsername,
            fullName: fullName.trim() || 'Super User',
            phone: phone.trim(),
            password,
            companyName: companyName.trim() || 'NetKelola WiFi',
          }
        : {
            username: cleanedUsername,
            password,
          };

      const res = await apiRequest<{ token: string; user: UserPublic }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      // Remember ONLY the username (never password or auth token)
      try {
        if (!isSetup && rememberMe) {
          localStorage.setItem(REMEMBER_USERNAME_KEY, cleanedUsername);
        } else if (!isSetup && !rememberMe) {
          localStorage.removeItem(REMEMBER_USERNAME_KEY);
        }
        sessionStorage.removeItem(LOCKOUT_UNTIL_KEY);
      } catch {
        // ignore storage errors
      }

      setFailedAttempts(0);
      setLockedUntil(0);
      setAuthToken(res.token);
      onAuthenticated(res.token, res.user);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 429) {
        const retrySec = Number(err.data?.retryAfterSeconds || LOCKOUT_TOTAL_SECONDS);
        const serverUntil = Number(err.data?.lockedUntil || 0);
        const until =
          serverUntil > Date.now() ? serverUntil : Date.now() + retrySec * 1000;
        startLockout(until);
        setError(null);
      } else if (err instanceof ApiError && err.status === 401) {
        const fails = Number(err.data?.failedAttempts || 0);
        if (fails > 0) setFailedAttempts(Math.min(MAX_LOGIN_ATTEMPTS, fails));
        setShakeKey((k) => k + 1);
        setError(err.message);
      } else {
        setShakeKey((k) => k + 1);
        setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative z-[1] min-h-screen w-full bg-transparent lg:grid lg:grid-cols-12 items-stretch">
      {/* Left architectural showcase */}
      <div className="relative hidden lg:col-span-6 lg:flex lg:flex-col lg:justify-between overflow-hidden bg-emerald-900">
        {!artworkFailed ? (
          <img
            src={LOGIN_ARTWORK_URL}
            alt="Ruang kerja modern dengan jaringan WiFi"
            referrerPolicy="no-referrer"
            onError={() => setArtworkFailed(true)}
            className="nk-ken-burns absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-slate-950/30" />
        <div
          aria-hidden="true"
          className="nk-ambient-orb pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="nk-login-ring pointer-events-none absolute bottom-20 right-12 h-56 w-56 rounded-full border border-emerald-200/45"
        />
        <div
          aria-hidden="true"
          className="nk-login-ring pointer-events-none absolute bottom-28 right-20 h-36 w-36 rounded-full border border-white/30"
          style={{ animationDelay: '1.8s' }}
        />

        <div className="nk-page-enter relative z-10 flex items-center gap-3 p-10">
          {authStatus.company.logoUrl && !logoFailed ? (
            <img
              src={authStatus.company.logoUrl}
              alt={authStatus.company.name}
              referrerPolicy="no-referrer"
              onClick={onSecretTrigger}
              onError={() => setLogoFailed(true)}
              className="nk-icon-spring h-10 w-10 rounded-lg bg-white object-contain p-1 select-none"
            />
          ) : (
            <div
              onClick={onSecretTrigger}
              className="nk-icon-spring flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white select-none"
            >
              <Wifi className="h-5 w-5" />
            </div>
          )}
          <span className="text-lg font-semibold tracking-tight text-white">
            {authStatus.company.name}
          </span>
        </div>

        <div className="relative z-10 max-w-lg p-10">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white text-balance">
            Kelola pelanggan, tagihan, dan pemutusan jaringan WiFi dalam satu tempat.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-emerald-50/90">
            Data setiap akun Member terpisah penuh secara aman. Persetujuan putus atau sambung kembali tercatat rapi beserta bukti transfer dan nota siap cetak.
          </p>
        </div>
      </div>

      {/* Right auth form */}
      <div className="flex min-h-screen flex-col items-center justify-center bg-transparent px-6 py-12 lg:col-span-6 lg:px-14">
        <div className="nk-page-enter nk-stagger nk-3d-card-static w-full max-w-md rounded-2xl border border-white/80 bg-white/92 p-7 backdrop-blur-md sm:p-9">
          {/* Mobile brand mark */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            {authStatus.company.logoUrl && !logoFailed ? (
              <img
                src={authStatus.company.logoUrl}
                alt={authStatus.company.name}
                referrerPolicy="no-referrer"
                onClick={onSecretTrigger}
                onError={() => setLogoFailed(true)}
                className="h-9 w-9 rounded-lg border border-slate-200 object-contain p-0.5 select-none"
              />
            ) : (
              <div
                onClick={onSecretTrigger}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white select-none"
              >
                <Wifi className="h-4 w-4" />
              </div>
            )}
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              {authStatus.company.name}
            </span>
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
              {isSetup ? 'Penyiapan Awal Super User' : 'Masuk ke Akun Anda'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {isSetup
                ? 'Buat akun Super User utama menggunakan username dan password (tanpa email). Form ini otomatis terkunci setelah selesai.'
                : 'Gunakan username dan password yang diberikan untuk mengelola usaha WiFi.'}
            </p>
          </div>

          {isSetup && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Setelah akun Super User dibuat, Anda dapat menambahkan akun Member, paket WiFi, serta logo dan rekening perusahaan di menu Pengaturan.
              </span>
            </div>
          )}

          {/* Unique WiFi Radar Shield Cooldown Animation */}
          {isLocked && (
            <LockoutRadarCard
              remainingSeconds={remainingSeconds}
              progressFraction={progressFraction}
            />
          )}

          {/* Unlocked ready message */}
          {!isLocked && justUnlocked && (
            <div
              role="status"
              className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Jeda keamanan selesai. Anda dapat mencoba masuk kembali sekarang.</span>
            </div>
          )}

          {/* Wrong password alert + 5-dot attempt meter */}
          {!isLocked && error && (
            <div
              key={shakeKey}
              role="alert"
              className="anim-login-shake mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              <div>{error}</div>
              {!isSetup && failedAttempts > 0 && failedAttempts < MAX_LOGIN_ATTEMPTS && (
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5" aria-label={`Percobaan gagal ${failedAttempts} dari ${MAX_LOGIN_ATTEMPTS}`}>
                    {Array.from({ length: MAX_LOGIN_ATTEMPTS }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 w-6 rounded-full transition-colors ${
                          idx < failedAttempts ? 'bg-rose-500' : 'bg-rose-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-rose-700 tabular-nums">
                    {failedAttempts}/{MAX_LOGIN_ATTEMPTS}
                  </span>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSetup && (
              <>
                <div>
                  <label htmlFor="setup-company" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Nama Usaha / Perusahaan WiFi
                  </label>
                  <input
                    id="setup-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Contoh: Berkah Net WiFi"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="setup-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Nama Lengkap
                    </label>
                    <input
                      id="setup-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Pemilik Usaha"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-phone" className="mb-1.5 block text-xs font-medium text-slate-700">
                      No. HP / WA (opsional)
                    </label>
                    <input
                      id="setup-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-username" className="mb-1.5 block text-xs font-medium text-slate-700">
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                disabled={isLocked}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isSetup ? 'contoh: admin_wifi' : 'Masukkan username'}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                required
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  disabled={isLocked}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSetup ? 'Minimal 6 karakter' : 'Masukkan password'}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                  required
                />
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-slate-700 disabled:opacity-50"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!isSetup && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  disabled={isLocked}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberMe(checked);
                    if (!checked) {
                      try {
                        localStorage.removeItem(REMEMBER_USERNAME_KEY);
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-50"
                />
                <span>Ingat saya (simpan username saja di perangkat ini)</span>
              </label>
            )}

            {isSetup && (
              <div>
                <label htmlFor="auth-confirm" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Ulangi Password
                </label>
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none"
                  required
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || isLocked}
              className={`mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors ${
                isLocked
                  ? 'cursor-not-allowed bg-slate-800'
                  : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60'
              }`}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLocked ? (
                <>
                  <Lock className="h-4 w-4 text-amber-400" />
                  <span className="tabular-nums">Terkunci · Tunggu {remainingSeconds} detik</span>
                </>
              ) : isSetup ? (
                'Buat Akun Super User & Masuk'
              ) : (
                'Masuk'
              )}
            </button>
          </form>

          <div className="mt-6 flex justify-center">
            <PWAInstallButton variant="inline" brandName={authStatus.company.name} />
          </div>
        </div>
      </div>
    </div>
  );
}

function LockoutRadarCard({
  remainingSeconds,
  progressFraction,
}: {
  remainingSeconds: number;
  progressFraction: number;
}) {
  // Smooth color shift as cooldown finishes: rose -> amber -> emerald
  const phase = remainingSeconds <= 6 ? 'ready' : remainingSeconds <= 15 ? 'warming' : 'locked';

  const palette =
    phase === 'ready'
      ? {
          ring: '#059669',
          beam: 'rgba(16, 185, 129, 0.35)',
          sonar: 'border-emerald-400/60',
          dot: 'bg-emerald-400',
          bar: 'bg-emerald-500',
          text: 'text-emerald-300',
          label: 'Hampir siap dibuka kembali...',
        }
      : phase === 'warming'
      ? {
          ring: '#f59e0b',
          beam: 'rgba(245, 158, 11, 0.35)',
          sonar: 'border-amber-400/55',
          dot: 'bg-amber-400',
          bar: 'bg-amber-500',
          text: 'text-amber-300',
          label: 'Memulihkan akses sinyal keamanan...',
        }
      : {
          ring: '#f43f5e',
          beam: 'rgba(244, 63, 94, 0.38)',
          sonar: 'border-rose-400/55',
          dot: 'bg-rose-400',
          bar: 'bg-rose-500',
          text: 'text-rose-300',
          label: 'Batas 5× salah tercapai. Akses dijeda.',
        };

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressFraction);

  return (
    <div
      role="alert"
      aria-live="polite"
      className="relative mb-5 overflow-hidden rounded-2xl bg-slate-950 p-5 text-white shadow-lg"
    >
      {/* Subtle grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      <div className="relative z-10 flex items-center gap-5">
        {/* WiFi Radar Shield Gauge */}
        <div className="relative flex h-[112px] w-[112px] shrink-0 items-center justify-center">
          {/* Expanding concentric sonar rings */}
          <span
            aria-hidden="true"
            className={`anim-sonar-1 pointer-events-none absolute h-16 w-16 rounded-full border ${palette.sonar}`}
          />
          <span
            aria-hidden="true"
            className={`anim-sonar-2 pointer-events-none absolute h-16 w-16 rounded-full border ${palette.sonar}`}
          />
          <span
            aria-hidden="true"
            className={`anim-sonar-3 pointer-events-none absolute h-16 w-16 rounded-full border ${palette.sonar}`}
          />

          {/* Radar sweep beam */}
          <div
            aria-hidden="true"
            className="anim-radar-spin pointer-events-none absolute inset-2 rounded-full"
            style={{
              background: `conic-gradient(from 0deg, ${palette.beam} 0deg, transparent 78deg, transparent 360deg)`,
            }}
          />

          {/* Orbiting signal node */}
          <span
            aria-hidden="true"
            className={`anim-orbit-dot pointer-events-none absolute h-2 w-2 rounded-full shadow-sm ${palette.dot}`}
          />

          {/* Countdown SVG ring */}
          <svg className="h-[112px] w-[112px] -rotate-90" viewBox="0 0 112 112">
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="rgba(15, 23, 42, 0.72)"
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth="5"
            />
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke={palette.ring}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 100ms linear, stroke 450ms ease' }}
            />
          </svg>

          {/* Center pulsing icon + numeric second */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {phase === 'ready' ? (
              <Wifi className={`h-4 w-4 ${palette.text}`} />
            ) : (
              <Lock className={`h-4 w-4 ${palette.text}`} />
            )}
            <span
              key={remainingSeconds}
              className="anim-tick-pop mt-0.5 font-mono text-2xl font-bold leading-none text-white tabular-nums"
            >
              {String(remainingSeconds).padStart(2, '0')}
            </span>
            <span className="mt-0.5 text-[9px] font-medium uppercase tracking-widest text-slate-400">
              detik
            </span>
          </div>
        </div>

        {/* Status copy & scanning bar */}
        <div className="min-w-0 flex-1">
          <div className={`text-[11px] font-semibold uppercase tracking-wider ${palette.text}`}>
            Jeda Keamanan Aktif
          </div>
          <h3 className="mt-1 text-sm font-semibold leading-snug text-white">
            {palette.label}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Demi melindungi akun WiFi Anda, silakan tunggu hitungan radar selesai sebelum login kembali.
          </p>

          {/* Dual progress + scanning signal bar */}
          <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-100 ${palette.bar}`}
              style={{ width: `${Math.round((1 - progressFraction) * 100)}%` }}
            />
            <div
              aria-hidden="true"
              className="anim-signal-scan absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

