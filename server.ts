import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as webpush from 'web-push';
import { createNetKelolaApp } from './server/app.ts';
import type { NetKelolaRuntime, VapidKeyPair } from './server/runtime.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'db.json');
const VAULT_KEY_FILE = path.resolve(DATA_DIR, '.vault.key');
const VAPID_KEYS_FILE = path.resolve(DATA_DIR, '.vapid.json');
const SESSION_SECRET_FILE = path.resolve(DATA_DIR, '.session.key');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getSecretPath(name: 'vault_key' | 'session_secret' | 'vapid_keys'): string {
  if (name === 'vault_key') return VAULT_KEY_FILE;
  if (name === 'vapid_keys') return VAPID_KEYS_FILE;
  return SESSION_SECRET_FILE;
}

function getMimeByFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

const nodeRuntime: NetKelolaRuntime = {
  isWorker: false,
  getEnv: (key) => process.env[key],
  readDbRaw: () => {
    ensureDirs();
    if (!fs.existsSync(DB_FILE)) return null;
    return fs.readFileSync(DB_FILE, 'utf8');
  },
  writeDbRaw: (json) => {
    ensureDirs();
    const tmpPath = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, json, 'utf8');
    fs.renameSync(tmpPath, DB_FILE);
  },
  getDbSizeBytes: () => {
    try {
      if (fs.existsSync(DB_FILE)) {
        return fs.statSync(DB_FILE).size;
      }
    } catch {
      return 0;
    }
    return 0;
  },
  readSecret: (name) => {
    ensureDirs();
    const target = getSecretPath(name);
    if (!fs.existsSync(target)) return null;
    try {
      return fs.readFileSync(target, 'utf8');
    } catch {
      return null;
    }
  },
  writeSecret: (name, value) => {
    ensureDirs();
    const target = getSecretPath(name);
    fs.writeFileSync(target, value, { encoding: 'utf8', mode: 0o600 });
  },
  writeUpload: (filename, data) => {
    ensureDirs();
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      throw new Error('Nama file upload tidak valid.');
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      throw new Error('Lokasi penyimpanan file tidak valid.');
    }
    fs.writeFileSync(targetPath, data);
  },
  readUpload: (filename) => {
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      return null;
    }
    return {
      data: fs.readFileSync(targetPath),
      contentType: getMimeByFilename(filename),
    };
  },
  deleteUpload: (filename) => {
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
  },
  generateVapidKeys: () => {
    const generated = webpush.generateVAPIDKeys();
    return { publicKey: generated.publicKey, privateKey: generated.privateKey };
  },
  initWebPush: (subject: string, keys: VapidKeyPair) => {
    webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  },
  sendWebPushNotification: async (subscription, payload) => {
    await webpush.sendNotification(subscription, payload, {
      TTL: 24 * 60 * 60,
      urgency: 'high',
    });
  },
  getSystemInfo: () => {
    const mem = process.memoryUsage();
    return {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      pid: process.pid,
      uptimeSeconds: Math.floor(process.uptime()),
      memory: {
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
      },
    };
  },
  registerProcessErrorHandlers: (onUnhandledRejection, onUncaughtException) => {
    process.on('unhandledRejection', onUnhandledRejection);
    process.on('uncaughtException', onUncaughtException);
  },
};

const { app } = createNetKelolaApp(nodeRuntime);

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
