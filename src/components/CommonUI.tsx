import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ImageOff, Loader2, Search, X } from 'lucide-react';
import { fetchAuthenticatedBlob } from '../lib/api';

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  headerRight?: React.ReactNode;
  sheetClassName?: string;
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
  headerRight,
  sheetClassName = '',
}: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="nk-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 pt-10 backdrop-blur-[2px] sm:items-center sm:p-4 print-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`nk-modal-enter flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-h-[90dvh] sm:rounded-xl print-receipt-sheet ${maxWidthClass} ${sheetClassName}`}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300/80 sm:hidden no-print" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4 no-print">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
              aria-label="Tutup dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5">{children}</div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  confirmVariant?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  confirmVariant = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
            confirmVariant === 'danger'
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

interface ProofImageProps {
  url: string;
  alt: string;
  className?: string;
}

export function ProofImage({ url, alt, className = 'max-h-[65vh] w-full rounded-lg object-contain' }: ProofImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);

    fetchAuthenticatedBlob(url)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat foto bukti transfer.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [url]);

  if (loading) {
    return (
      <div className="flex h-56 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        <span className="text-sm">Memuat bukti transfer...</span>
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <div className="flex h-48 w-full flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
        <ImageOff className="h-6 w-6 text-slate-400" />
        <span className="text-xs">{error || 'Gambar tidak tersedia.'}</span>
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} referrerPolicy="no-referrer" className={className} />;
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { type: 'success' | 'error'; message: string } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div className="nk-toast-enter fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-[60] sm:left-auto sm:right-5 sm:max-w-sm lg:bottom-5 no-print">
      <div
        className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
          toast.type === 'success'
            ? 'border-emerald-200 bg-white text-slate-900'
            : 'border-rose-200 bg-white text-rose-800'
        }`}
      >
        <span className={toast.type === 'success' ? 'text-emerald-800 font-medium' : 'font-medium'}>
          {toast.message}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          className="text-slate-400 hover:text-slate-700 shrink-0"
          aria-label="Tutup notifikasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse">
        <tbody>
          {Array.from({ length: rows }).map((_, rIdx) => (
            <tr key={rIdx} className="border-b border-slate-100">
              {Array.from({ length: cols }).map((__, cIdx) => (
                <td key={cIdx} className="px-4 py-3.5">
                  <div className="h-4 w-full max-w-[140px] animate-pulse rounded bg-slate-100" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && (
        <div className="nk-float-gentle mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  required?: boolean;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'Pilih opsi...',
  searchPlaceholder = 'Cari pilihan...',
  emptyMessage = 'Pilihan tidak ditemukan.',
  disabled = false,
  className = '',
  buttonClassName = '',
  ariaLabel,
  allowClear = false,
  required = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.sublabel || ''} ${opt.keywords || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  const updatePosition = useMemo(
    () => () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const viewportW = window.innerWidth;
      const estimatedHeight = 290;
      const spaceBelow = viewportH - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
      const desiredWidth = Math.max(rect.width, 220);
      const maxWidth = Math.min(desiredWidth, viewportW - 24);
      const left = Math.min(Math.max(12, rect.left), viewportW - maxWidth - 12);

      setPopoverStyle({
        position: 'fixed',
        left,
        width: maxWidth,
        ...(openUpward
          ? { bottom: viewportH - rect.top + 6, maxHeight: Math.min(300, spaceAbove) }
          : { top: rect.bottom + 6, maxHeight: Math.min(300, spaceBelow) }),
        zIndex: 80,
      });
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const t = setTimeout(() => searchInputRef.current?.focus(), 0);

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleWindowChange() {
      updatePosition();
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
    };
  }, [open, updatePosition]);

  function handleSelect(val: string) {
    onChange(val);
    setOpen(false);
    setQuery('');
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(Math.max(filteredOptions.length - 1, 0), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      const target = filteredOptions[highlightIndex];
      if (target) handleSelect(target.value);
    }
  }

  return (
    <div className={`relative ${className}`}>
      {required && (
        <input
          type="text"
          value={value}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0"
        />
      )}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            if (prev) setQuery('');
            return !prev;
          });
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm transition-colors focus:border-emerald-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
          open ? 'border-emerald-600 ring-1 ring-emerald-600/20' : 'border-slate-200 hover:border-slate-300'
        } ${buttonClassName}`}
      >
        <span className={`truncate ${selectedOption ? 'text-slate-900' : 'text-slate-400'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {allowClear && selectedOption && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Hapus pilihan"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180 text-emerald-600' : ''}`}
          />
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={popoverStyle}
            onKeyDown={handleKeyDown}
            className="nk-popover-enter flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                  aria-label="Bersihkan pencarian"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div role="listbox" className="max-h-56 overflow-y-auto py-1">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500">
                  {emptyMessage}
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-emerald-50 text-emerald-900'
                          : isHighlighted
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className={`truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                          {opt.label}
                        </div>
                        {opt.sublabel && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

interface ExecutiveReportHeaderProps {
  company: {
    name?: string;
    tagline?: string;
    address?: string;
    phone?: string;
    whatsapp?: string;
    logoUrl?: string | null;
  } | null;
  documentTitle: string;
  documentType?: string;
  documentNumber?: string;
  periodLabel: string;
  dateRangeText?: string;
  preparedBy?: string;
  printedAtText: string;
}

export function ExecutiveReportHeader({
  company,
  documentTitle,
  documentType = 'DOKUMEN KEUANGAN RESMI',
  documentNumber,
  periodLabel,
  dateRangeText,
  preparedBy,
  printedAtText,
}: ExecutiveReportHeaderProps) {
  const brandName = company?.name || 'NetKelola WiFi';
  const contactLine = [company?.phone ? `Telp: ${company.phone}` : '', company?.whatsapp ? `WA: ${company.whatsapp}` : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="print-section mb-5">
      {/* Top Emerald accent rule */}
      <div className="h-1.5 w-full bg-emerald-700 mb-4 rounded-xs" />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b-2 border-slate-900 pb-4">
        <div className="flex items-start gap-3.5">
          {company?.logoUrl ? (
            <img
              src={company.logoUrl}
              alt={brandName}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-contain p-1 bg-white"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-lg font-bold text-white">
              {brandName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 leading-tight">
              {brandName}
            </h2>
            {company?.tagline && (
              <p className="text-[11px] font-medium text-emerald-700 mt-0.5">{company.tagline}</p>
            )}
            {company?.address && (
              <p className="text-[11px] text-slate-600 mt-0.5 max-w-md">{company.address}</p>
            )}
            {contactLine && (
              <p className="text-[11px] text-slate-500 mt-0.5">{contactLine}</p>
            )}
          </div>
        </div>

        <div className="sm:text-right shrink-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
            {documentType}
          </div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 uppercase tracking-tight">
            {documentTitle}
          </div>
          {documentNumber && (
            <div className="mt-1 font-mono text-xs font-semibold text-slate-800">
              No. {documentNumber}
            </div>
          )}
        </div>
      </div>

      {/* Formal metadata strip */}
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-[11px] sm:grid-cols-4">
        <div>
          <div className="uppercase tracking-wide text-[10px] text-slate-400 font-semibold">Periode</div>
          <div className="font-semibold text-slate-900 mt-0.5">{periodLabel}</div>
        </div>
        <div>
          <div className="uppercase tracking-wide text-[10px] text-slate-400 font-semibold">Rentang Tanggal</div>
          <div className="font-medium text-slate-800 mt-0.5 tabular-nums">{dateRangeText || '-'}</div>
        </div>
        <div>
          <div className="uppercase tracking-wide text-[10px] text-slate-400 font-semibold">Disusun / Dilaporkan</div>
          <div className="font-medium text-slate-800 mt-0.5 truncate">{preparedBy || brandName}</div>
        </div>
        <div>
          <div className="uppercase tracking-wide text-[10px] text-slate-400 font-semibold">Tanggal Cetak</div>
          <div className="font-medium text-slate-800 mt-0.5 tabular-nums">{printedAtText}</div>
        </div>
      </div>
    </div>
  );
}

interface ExecutiveSignatureBlockProps {
  companyName: string;
  leftTitle?: string;
  leftName?: string;
  leftSubtitle?: string;
  rightTitle: string;
  rightName: string;
  rightSubtitle?: string;
  printedAtText: string;
  singleColumn?: boolean;
}

export function ExecutiveSignatureBlock({
  companyName,
  leftTitle = 'Disusun oleh,',
  leftName,
  leftSubtitle,
  rightTitle,
  rightName,
  rightSubtitle,
  printedAtText,
  singleColumn = false,
}: ExecutiveSignatureBlockProps) {
  return (
    <div className="print-section mt-8 pt-4 border-t border-slate-200">
      <div className={`grid gap-8 text-center text-xs text-slate-700 ${singleColumn ? 'grid-cols-1 sm:justify-items-end' : 'grid-cols-2'}`}>
        {!singleColumn && (
          <div>
            <div className="text-[11px] text-slate-500">{leftTitle}</div>
            <div className="h-16" />
            <div className="mx-auto w-52 border-t border-slate-800 pt-1.5 font-semibold text-slate-900">
              {leftName || '-'}
            </div>
            {leftSubtitle && <div className="text-[11px] text-slate-500">{leftSubtitle}</div>}
          </div>
        )}
        <div className={singleColumn ? 'w-60' : ''}>
          <div className="text-[11px] text-slate-500">{rightTitle}</div>
          <div className="h-16" />
          <div className="mx-auto w-52 border-t border-slate-800 pt-1.5 font-semibold text-slate-900">
            {rightName}
          </div>
          {rightSubtitle && <div className="text-[11px] text-slate-500">{rightSubtitle}</div>}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-2.5 text-[10px] text-slate-400">
        <span>Dokumen resmi ini dihasilkan secara otomatis oleh sistem administrasi {companyName}.</span>
        <span className="font-mono tabular-nums">Dicetak: {printedAtText}</span>
      </div>
    </div>
  );
}


