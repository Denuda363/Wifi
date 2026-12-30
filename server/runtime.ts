export interface UploadEntry {
  data: Uint8Array;
  contentType: string;
}

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface RuntimeSystemInfo {
  nodeVersion: string;
  platform: string;
  arch: string;
  pid: number;
  uptimeSeconds: number;
  memory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    externalBytes: number;
  };
}

export interface NetKelolaRuntime {
  isWorker: boolean;
  getEnv: (key: string) => string | undefined;
  readDbRaw: () => string | null;
  writeDbRaw: (json: string) => void;
  getDbSizeBytes: () => number;
  readSecret: (name: 'vault_key' | 'session_secret' | 'vapid_keys') => string | null;
  writeSecret: (name: 'vault_key' | 'session_secret' | 'vapid_keys', value: string) => void;
  writeUpload: (filename: string, data: Uint8Array, contentType: string) => void;
  readUpload: (filename: string) => UploadEntry | null;
  deleteUpload: (filename: string) => void;
  generateVapidKeys?: () => VapidKeyPair | null;
  initWebPush?: (subject: string, keys: VapidKeyPair) => void;
  sendWebPushNotification?: (
    subscription: PushSubscriptionInput,
    payload: string
  ) => Promise<void>;
  getSystemInfo?: () => RuntimeSystemInfo;
  registerProcessErrorHandlers?: (
    onUnhandledRejection: (reason: unknown) => void,
    onUncaughtException: (err: Error) => void
  ) => void;
}
