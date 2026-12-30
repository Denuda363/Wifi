let authToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOnUnauthorized(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb;
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401 && onUnauthorizedCallback && !path.includes('/api/auth/login')) {
    onUnauthorizedCallback();
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = 'Terjadi kesalahan pada server.';
    let errorData: Record<string, unknown> | undefined;
    if (contentType.includes('application/json')) {
      const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (body) {
        errorData = body;
        if (typeof body.error === 'string' && body.error) message = body.error;
      }
    } else {
      const text = await res.text().catch(() => '');
      if (text) message = text.slice(0, 160);
    }
    throw new ApiError(message, res.status, errorData);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  if (path.startsWith('/api/') && contentType.includes('text/html')) {
    throw new ApiError(
      'Server backend API (/api) tidak aktif di hosting ini. Pastikan aplikasi dijalankan dengan server Node.js (server.ts), bukan hanya file statis.',
      503
    );
  }
  return (await res.text()) as unknown as T;
}

export async function fetchAuthenticatedBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(path, { headers });
  if (!res.ok) {
    throw new ApiError('Gagal memuat berkas terproteksi.', res.status);
  }
  return res.blob();
}

export async function readFileAsDataUrl(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Format gambar harus JPG, PNG, atau WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran gambar maksimal 5 MB.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export async function downloadProtectedCsv(path: string, filename: string): Promise<void> {
  const blob = await fetchAuthenticatedBlob(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
