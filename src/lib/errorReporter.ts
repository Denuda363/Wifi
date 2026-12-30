type ClientErrorLevel = 'error' | 'warn' | 'fatal';

const recentSignatures = new Map<string, number>();
let installed = false;

const NOISE_PATTERNS = [
  /ResizeObserver loop/i,
  /WebSocket closed without opened/i,
  /SendBeforeConnectError/i,
  /AbortError/i,
];

function shouldIgnore(message: string): boolean {
  if (!message || message.trim().length < 2) return true;
  return NOISE_PATTERNS.some((re) => re.test(message));
}

export function reportClientError(params: {
  level?: ClientErrorLevel;
  message: string;
  stack?: string | null;
  component?: string;
  meta?: Record<string, unknown>;
}): void {
  if (typeof window === 'undefined') return;
  const message = String(params.message || '').trim().slice(0, 500);
  if (shouldIgnore(message)) return;

  const signature = `${params.level || 'error'}::${message}::${params.component || 'UI'}`;
  const now = Date.now();
  const last = recentSignatures.get(signature) || 0;
  if (now - last < 10_000) return;
  recentSignatures.set(signature, now);
  if (recentSignatures.size > 100) {
    for (const [k, ts] of recentSignatures.entries()) {
      if (now - ts > 30_000) recentSignatures.delete(k);
    }
  }

  const payload = {
    level: params.level || 'error',
    message,
    stack: params.stack ? String(params.stack).slice(0, 3500) : null,
    route: `${window.location.pathname}${window.location.search}`.slice(0, 200),
    component: params.component || 'UI',
    meta: {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      online: navigator.onLine,
      ...(params.meta || {}),
    },
  };

  try {
    void fetch('/api/dev/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Never recursively report transport errors
    });
  } catch {
    // Ignore
  }
}

export function installGlobalErrorCapture(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    const err = event.error instanceof Error ? event.error : null;
    const message = err?.message || event.message || 'Unhandled window error';
    reportClientError({
      level: 'error',
      message,
      stack: err?.stack || (event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : null),
      component: 'WindowError',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const err = reason instanceof Error ? reason : null;
    const message = err?.message || (typeof reason === 'string' ? reason : 'Unhandled promise rejection');
    reportClientError({
      level: 'error',
      message,
      stack: err?.stack || null,
      component: 'UnhandledPromise',
    });
  });
}
