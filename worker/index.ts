import { httpServerHandler } from 'cloudflare:node';
import { DurableObject } from 'cloudflare:workers';
import { createNetKelolaApp } from '../server/app.ts';
import type { NetKelolaRuntime, UploadEntry } from '../server/runtime.ts';

type SecretName = 'vault_key' | 'session_secret' | 'vapid_keys';

interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}

interface DurableObjectIdLike {
  toString(): string;
}

interface DurableObjectStubLike {
  getState(knownVersion: number): Promise<StoreStateResponse>;
  saveDbRaw(json: string): Promise<number>;
  setSecret(key: SecretName, value: string): Promise<number>;
  putUpload(filename: string, contentType: string, data: Uint8Array): Promise<void>;
  getUpload(filename: string): Promise<UploadEntry | null>;
  deleteUpload(filename: string): Promise<void>;
}

interface DurableObjectNamespaceLike {
  idFromName(name: string): DurableObjectIdLike;
  get(id: DurableObjectIdLike): DurableObjectStubLike;
}

interface WorkerEnv {
  ASSETS: FetcherLike;
  NETKELOLA_STORE: DurableObjectNamespaceLike;
  NODE_ENV?: string;
  SUPER_USER_USERNAME?: string;
  SUPER_USER_PASSWORD?: string;
  SESSION_SECRET?: string;
  CREDENTIAL_VAULT_KEY?: string;
  DEV_MODE_USERNAME?: string;
  DEV_MODE_PASSWORD?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  [key: string]: unknown;
}

interface StoreStateResponse {
  changed: boolean;
  version: number;
  dbRaw: string | null;
  dbBytes: number;
  secrets: Partial<Record<SecretName, string>>;
}

const DB_CHUNK_SIZE = 400_000;
const UPLOAD_CHUNK_SIZE = 400_000;
const EXPRESS_PORT = 3000;
const UPLOAD_PATH_RE = /^\/api\/uploads\/(?:logo|proof|ktp|expense)\/([^/?#]+)$/;

function isValidFilename(name: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(name) && name.length <= 160;
}

function toUint8Array(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value)) return new Uint8Array(value);
  return new Uint8Array(0);
}

/**
 * SQLite-backed Durable Object storing the full NetKelola database, secrets,
 * and uploaded images across all devices with strong consistency.
 * Works on the Cloudflare Workers Free plan via `new_sqlite_classes`.
 */
export class NetKelolaStore extends DurableObject<WorkerEnv> {
  constructor(ctx: DurableObject['ctx'], env: WorkerEnv) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS db_chunks (
        idx INTEGER PRIMARY KEY,
        chunk TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS uploads (
        filename TEXT PRIMARY KEY,
        content_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        chunk_count INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS upload_chunks (
        filename TEXT NOT NULL,
        idx INTEGER NOT NULL,
        data BLOB NOT NULL,
        PRIMARY KEY (filename, idx)
      );
    `);
  }

  private getVersion(): number {
    const rows = this.ctx.storage.sql
      .exec(`SELECT value FROM meta WHERE key = 'version'`)
      .toArray();
    if (rows.length === 0) return 0;
    const parsed = Number(rows[0].value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private bumpVersion(): number {
    const next = this.getVersion() + 1;
    this.ctx.storage.sql.exec(
      `INSERT INTO meta (key, value) VALUES ('version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      String(next)
    );
    return next;
  }

  async getState(knownVersion: number): Promise<StoreStateResponse> {
    const version = this.getVersion();
    if (knownVersion > 0 && version === knownVersion) {
      return {
        changed: false,
        version,
        dbRaw: null,
        dbBytes: 0,
        secrets: {},
      };
    }

    const chunkRows = this.ctx.storage.sql
      .exec(`SELECT chunk FROM db_chunks ORDER BY idx ASC`)
      .toArray();
    const dbRaw =
      chunkRows.length > 0
        ? chunkRows.map((row) => String(row.chunk ?? '')).join('')
        : null;

    const sizeRows = this.ctx.storage.sql
      .exec(`SELECT value FROM meta WHERE key = 'db_bytes'`)
      .toArray();
    const dbBytes =
      sizeRows.length > 0 ? Number(sizeRows[0].value) || 0 : dbRaw ? dbRaw.length : 0;

    const secretRows = this.ctx.storage.sql
      .exec(`SELECT key, value FROM kv`)
      .toArray();
    const secrets: Partial<Record<SecretName, string>> = {};
    for (const row of secretRows) {
      const k = String(row.key);
      if (k === 'vault_key' || k === 'session_secret' || k === 'vapid_keys') {
        secrets[k] = String(row.value);
      }
    }

    return {
      changed: true,
      version,
      dbRaw,
      dbBytes,
      secrets,
    };
  }

  async saveDbRaw(json: string): Promise<number> {
    const bytes = new TextEncoder().encode(json).byteLength;
    return this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(`DELETE FROM db_chunks`);
      let idx = 0;
      for (let offset = 0; offset < json.length; offset += DB_CHUNK_SIZE) {
        const piece = json.slice(offset, offset + DB_CHUNK_SIZE);
        this.ctx.storage.sql.exec(
          `INSERT INTO db_chunks (idx, chunk) VALUES (?, ?)`,
          idx,
          piece
        );
        idx += 1;
      }
      this.ctx.storage.sql.exec(
        `INSERT INTO meta (key, value) VALUES ('db_bytes', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        String(bytes)
      );
      return this.bumpVersion();
    });
  }

  async setSecret(key: SecretName, value: string): Promise<number> {
    return this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        `INSERT INTO kv (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        key,
        value
      );
      return this.bumpVersion();
    });
  }

  async putUpload(filename: string, contentType: string, data: Uint8Array): Promise<void> {
    if (!isValidFilename(filename)) return;
    const raw = toUint8Array(data);
    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(`DELETE FROM upload_chunks WHERE filename = ?`, filename);
      let idx = 0;
      for (let offset = 0; offset < raw.byteLength; offset += UPLOAD_CHUNK_SIZE) {
        const slice = raw.slice(offset, Math.min(offset + UPLOAD_CHUNK_SIZE, raw.byteLength));
        this.ctx.storage.sql.exec(
          `INSERT INTO upload_chunks (filename, idx, data) VALUES (?, ?, ?)`,
          filename,
          idx,
          slice
        );
        idx += 1;
      }
      this.ctx.storage.sql.exec(
        `INSERT INTO uploads (filename, content_type, byte_size, chunk_count) VALUES (?, ?, ?, ?)
         ON CONFLICT(filename) DO UPDATE SET
           content_type = excluded.content_type,
           byte_size = excluded.byte_size,
           chunk_count = excluded.chunk_count`,
        filename,
        contentType || 'image/jpeg',
        raw.byteLength,
        idx
      );
    });
  }

  async getUpload(filename: string): Promise<UploadEntry | null> {
    if (!isValidFilename(filename)) return null;
    const metaRows = this.ctx.storage.sql
      .exec(`SELECT content_type, byte_size FROM uploads WHERE filename = ?`, filename)
      .toArray();
    if (metaRows.length === 0) return null;

    const contentType = String(metaRows[0].content_type || 'image/jpeg');
    const chunkRows = this.ctx.storage.sql
      .exec(`SELECT data FROM upload_chunks WHERE filename = ? ORDER BY idx ASC`, filename)
      .toArray();

    const chunks = chunkRows.map((row) => toUint8Array(row.data));
    const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return {
      contentType,
      data: merged,
    };
  }

  async deleteUpload(filename: string): Promise<void> {
    if (!isValidFilename(filename)) return;
    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(`DELETE FROM upload_chunks WHERE filename = ?`, filename);
      this.ctx.storage.sql.exec(`DELETE FROM uploads WHERE filename = ?`, filename);
    });
  }
}

// Isolate-scoped state synchronized with NetKelolaStore before & after every /api/* request
let activeEnv: WorkerEnv | null = null;
let hydratedVersion = 0;
let hasHydratedOnce = false;
let cachedDbRaw: string | null = null;
let cachedDbBytes = 0;
let cachedSecrets: Partial<Record<SecretName, string>> = {};
let uploadCache = new Map<string, UploadEntry>();

let pendingDbWrite: string | null = null;
let pendingSecrets = new Map<SecretName, string>();
let pendingUploadPuts = new Map<string, UploadEntry>();
let pendingUploadDeletes = new Set<string>();

let requestQueue: Promise<void> = Promise.resolve();

function withRequestLock<T>(task: () => Promise<T>): Promise<T> {
  const result = requestQueue.then(task, task);
  requestQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

const workerRuntime: NetKelolaRuntime = {
  isWorker: true,
  getEnv: (key) => {
    const val = activeEnv?.[key];
    return typeof val === 'string' ? val : undefined;
  },
  readDbRaw: () => cachedDbRaw,
  writeDbRaw: (json) => {
    cachedDbRaw = json;
    cachedDbBytes = new TextEncoder().encode(json).byteLength;
    if (hasHydratedOnce) {
      pendingDbWrite = json;
    }
  },
  getDbSizeBytes: () => cachedDbBytes,
  readSecret: (name) => cachedSecrets[name] ?? null,
  writeSecret: (name, value) => {
    cachedSecrets[name] = value;
    if (hasHydratedOnce) {
      pendingSecrets.set(name, value);
    }
  },
  writeUpload: (filename, data, contentType) => {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const entry: UploadEntry = { data: copy, contentType };
    uploadCache.set(filename, entry);
    pendingUploadDeletes.delete(filename);
    pendingUploadPuts.set(filename, entry);
  },
  readUpload: (filename) => uploadCache.get(filename) ?? null,
  deleteUpload: (filename) => {
    uploadCache.delete(filename);
    pendingUploadPuts.delete(filename);
    pendingUploadDeletes.add(filename);
  },
};

const appHandle = createNetKelolaApp(workerRuntime);
appHandle.app.listen(EXPRESS_PORT);
const expressHandler = httpServerHandler({ port: EXPRESS_PORT });

function getStore(env: WorkerEnv): DurableObjectStubLike {
  const id = env.NETKELOLA_STORE.idFromName('primary');
  return env.NETKELOLA_STORE.get(id);
}

async function hydrateFromStore(store: DurableObjectStubLike): Promise<void> {
  const state = await store.getState(hasHydratedOnce ? hydratedVersion : 0);
  const isFirstHydration = !hasHydratedOnce;
  hasHydratedOnce = true;

  if (state.changed) {
    hydratedVersion = state.version;
    cachedDbBytes = state.dbBytes;
    cachedSecrets = { ...state.secrets };

    if (state.dbRaw) {
      cachedDbRaw = state.dbRaw;
    } else {
      cachedDbRaw = null;
    }

    // Ensure persisted secrets exist so sessions and encrypted passwords survive restarts
    appHandle.refreshRuntimeSecrets();
    appHandle.reloadDb();
  } else if (isFirstHydration) {
    appHandle.refreshRuntimeSecrets();
    appHandle.reloadDb();
  }
}

async function flushPendingWrites(store: DurableObjectStubLike): Promise<void> {
  for (const [key, value] of pendingSecrets.entries()) {
    hydratedVersion = await store.setSecret(key, value);
  }
  pendingSecrets.clear();

  for (const filename of pendingUploadDeletes.values()) {
    await store.deleteUpload(filename);
  }
  pendingUploadDeletes.clear();

  for (const [filename, entry] of pendingUploadPuts.entries()) {
    await store.putUpload(filename, entry.contentType, entry.data);
  }
  pendingUploadPuts.clear();

  if (pendingDbWrite !== null) {
    const json = pendingDbWrite;
    pendingDbWrite = null;
    hydratedVersion = await store.saveDbRaw(json);
  }

  // Keep isolate RAM low after flushing persisted image uploads
  uploadCache.clear();
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown): Promise<Response> {
    const url = new URL(request.url);

    // Static assets & SPA navigation are served directly by Cloudflare Assets binding
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    return withRequestLock(async () => {
      activeEnv = env;
      pendingDbWrite = null;
      pendingSecrets.clear();
      pendingUploadPuts.clear();
      pendingUploadDeletes.clear();

      const store = getStore(env);
      try {
        await hydrateFromStore(store);

        // Prefetch requested upload file from SQLite Durable Object so Express serves it synchronously
        if (request.method === 'GET' || request.method === 'HEAD') {
          const uploadMatch = UPLOAD_PATH_RE.exec(url.pathname);
          if (uploadMatch) {
            let decodedName = uploadMatch[1];
            try {
              decodedName = decodeURIComponent(uploadMatch[1]);
            } catch {
              decodedName = uploadMatch[1];
            }
            if (isValidFilename(decodedName)) {
              const found = await store.getUpload(decodedName);
              if (found) {
                uploadCache.set(decodedName, found);
              }
            }
          }
        }

        const response = await expressHandler.fetch(request, env, ctx);
        await flushPendingWrites(store);
        return response;
      } catch (err) {
        uploadCache.clear();
        const message = err instanceof Error ? err.message : 'Terjadi gangguan pada server Cloudflare.';
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    });
  },
};
