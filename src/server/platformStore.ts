import crypto from 'crypto';
import type {
  IntegrationConnectionStatus,
  IntegrationCredentialSource,
  InstagramIntegrationStatus,
  PlatformIntegrationStatusSummary,
  YouTubeIntegrationStatus,
} from '../types/marketscale.ts';

// Ephemeral per-process AES-256-GCM encryption key for server-side runtime credential vault.
// User-submitted credentials remain strictly in server memory (never written to browser localStorage/IndexedDB
// and never sent back in API responses). Server-wide secrets use process.env.
const VAULT_KEY = crypto
  .createHash('sha256')
  .update(
    process.env.INTEGRATION_ENCRYPTION_KEY ||
      process.env.LOCAL_TOKEN_SECRET ||
      crypto.randomBytes(32).toString('hex')
  )
  .digest();

interface EncryptedBlob {
  iv: string;
  tag: string;
  ciphertext: string;
}

interface UserYouTubeVaultEntry {
  encryptedApiKey?: EncryptedBlob;
  channelId?: string;
  disconnected: boolean;
  lastStatus?: IntegrationConnectionStatus;
  lastMessage?: string;
  lastTestedAt?: string;
}

interface UserInstagramVaultEntry {
  encryptedAccessToken?: EncryptedBlob;
  igUserId?: string;
  disconnected: boolean;
  lastStatus?: IntegrationConnectionStatus;
  lastMessage?: string;
  lastTestedAt?: string;
}

const youtubeVault = new Map<string, UserYouTubeVaultEntry>();
const instagramVault = new Map<string, UserInstagramVaultEntry>();

function encryptSecret(plaintext: string): EncryptedBlob {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptSecret(blob?: EncryptedBlob): string {
  if (!blob) return '';
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      VAULT_KEY,
      Buffer.from(blob.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(blob.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(blob.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecretPreview(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

function isPlaceholderSecret(val: string, placeholders: string[]): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return placeholders.some((p) => trimmed === p);
}

export function getEnvYouTubeApiKey(): string {
  const raw = (process.env.YOUTUBE_API_KEY || '').trim();
  return isPlaceholderSecret(raw, ['YOUR_NEW_YOUTUBE_API_KEY', 'MY_YOUTUBE_API_KEY']) ? '' : raw;
}

export function getEnvYouTubeChannelId(): string {
  return (process.env.YOUTUBE_CHANNEL_ID || '').trim();
}

export function getEnvInstagramAccessToken(): string {
  const raw = (process.env.INSTAGRAM_ACCESS_TOKEN || '').trim();
  return isPlaceholderSecret(raw, ['YOUR_NEW_INSTAGRAM_ACCESS_TOKEN', 'MY_INSTAGRAM_ACCESS_TOKEN'])
    ? ''
    : raw;
}

export function getEnvInstagramUserId(): string {
  const raw = (process.env.INSTAGRAM_USER_ID || process.env.INSTAGRAM_IG_USER_ID || '').trim();
  return isPlaceholderSecret(raw, ['YOUR_INSTAGRAM_USER_ID', 'MY_INSTAGRAM_USER_ID']) ? '' : raw;
}

export function resolveYouTubeCredentials(uid: string): {
  apiKey: string;
  channelId: string;
  source: IntegrationCredentialSource;
  disconnected: boolean;
} {
  const userEntry = youtubeVault.get(uid);
  if (userEntry?.disconnected) {
    return {
      apiKey: '',
      channelId: userEntry.channelId || '',
      source: 'none',
      disconnected: true,
    };
  }

  const userKey = decryptSecret(userEntry?.encryptedApiKey);
  if (userKey) {
    return {
      apiKey: userKey,
      channelId: userEntry?.channelId || getEnvYouTubeChannelId(),
      source: 'user-saved',
      disconnected: false,
    };
  }

  const envKey = getEnvYouTubeApiKey();
  if (envKey) {
    return {
      apiKey: envKey,
      channelId: userEntry?.channelId || getEnvYouTubeChannelId(),
      source: 'server-env',
      disconnected: false,
    };
  }

  return {
    apiKey: '',
    channelId: userEntry?.channelId || getEnvYouTubeChannelId(),
    source: 'none',
    disconnected: false,
  };
}

export function saveYouTubeConfigForUser(
  uid: string,
  params: { apiKey?: string; channelId?: string }
): void {
  const prev = youtubeVault.get(uid) || { disconnected: false };
  const next: UserYouTubeVaultEntry = {
    ...prev,
    disconnected: false,
  };

  if (typeof params.apiKey === 'string' && params.apiKey.trim()) {
    next.encryptedApiKey = encryptSecret(params.apiKey.trim());
  }
  if (typeof params.channelId === 'string') {
    next.channelId = params.channelId.trim();
  }

  // Clear stale error status when credentials are updated
  next.lastStatus = undefined;
  next.lastMessage = undefined;
  youtubeVault.set(uid, next);
}

export function setYouTubeTestStateForUser(
  uid: string,
  state: { status: IntegrationConnectionStatus; message: string; channelId?: string }
): void {
  const prev = youtubeVault.get(uid) || { disconnected: false };
  youtubeVault.set(uid, {
    ...prev,
    disconnected: state.status === 'disconnected' ? true : false,
    channelId: state.channelId !== undefined ? state.channelId : prev.channelId,
    lastStatus: state.status,
    lastMessage: state.message,
    lastTestedAt: new Date().toISOString(),
  });
}

export function disconnectYouTubeForUser(uid: string): void {
  youtubeVault.set(uid, {
    disconnected: true,
    encryptedApiKey: undefined,
    channelId: '',
    lastStatus: 'disconnected',
    lastMessage: 'Integrasi YouTube Data API diputuskan untuk sesi akun ini.',
    lastTestedAt: new Date().toISOString(),
  });
}

export function getYouTubeStatusForUser(uid: string): YouTubeIntegrationStatus {
  const entry = youtubeVault.get(uid);
  const creds = resolveYouTubeCredentials(uid);

  if (creds.disconnected || !creds.apiKey) {
    return {
      configured: false,
      status: entry?.lastStatus === 'error' ? 'error' : 'disconnected',
      source: 'none',
      channelId: creds.channelId,
      maskedKeyPreview: '',
      message:
        entry?.lastMessage ||
        'Belum terhubung. Masukkan YOUTUBE_API_KEY (dan Channel ID opsional) lalu klik Simpan atau Test Connection.',
      lastTestedAt: entry?.lastTestedAt,
    };
  }

  return {
    configured: true,
    status: entry?.lastStatus || 'connected',
    source: creds.source,
    channelId: creds.channelId,
    maskedKeyPreview: maskSecretPreview(creds.apiKey),
    message:
      entry?.lastMessage ||
      (creds.source === 'server-env'
        ? 'Terhubung menggunakan YOUTUBE_API_KEY dari Environment Variables server.'
        : 'Kredensial YouTube Data API tersimpan aman di server.'),
    lastTestedAt: entry?.lastTestedAt,
  };
}

export function resolveInstagramCredentials(uid: string): {
  accessToken: string;
  igUserId: string;
  source: IntegrationCredentialSource;
  disconnected: boolean;
} {
  const userEntry = instagramVault.get(uid);
  if (userEntry?.disconnected) {
    return {
      accessToken: '',
      igUserId: '',
      source: 'none',
      disconnected: true,
    };
  }

  const userToken = decryptSecret(userEntry?.encryptedAccessToken);
  if (userToken) {
    return {
      accessToken: userToken,
      igUserId: userEntry?.igUserId || getEnvInstagramUserId(),
      source: 'user-saved',
      disconnected: false,
    };
  }

  const envToken = getEnvInstagramAccessToken();
  if (envToken) {
    return {
      accessToken: envToken,
      igUserId: userEntry?.igUserId || getEnvInstagramUserId(),
      source: 'server-env',
      disconnected: false,
    };
  }

  return {
    accessToken: '',
    igUserId: userEntry?.igUserId || getEnvInstagramUserId(),
    source: 'none',
    disconnected: false,
  };
}

export function saveInstagramConfigForUser(
  uid: string,
  params: { accessToken?: string; igUserId?: string }
): void {
  const prev = instagramVault.get(uid) || { disconnected: false };
  const next: UserInstagramVaultEntry = {
    ...prev,
    disconnected: false,
  };

  if (typeof params.accessToken === 'string' && params.accessToken.trim()) {
    next.encryptedAccessToken = encryptSecret(params.accessToken.trim());
  }
  if (typeof params.igUserId === 'string') {
    next.igUserId = params.igUserId.trim();
  }

  next.lastStatus = undefined;
  next.lastMessage = undefined;
  instagramVault.set(uid, next);
}

export function setInstagramTestStateForUser(
  uid: string,
  state: { status: IntegrationConnectionStatus; message: string; igUserId?: string }
): void {
  const prev = instagramVault.get(uid) || { disconnected: false };
  instagramVault.set(uid, {
    ...prev,
    disconnected: state.status === 'disconnected' ? true : false,
    igUserId: state.igUserId !== undefined ? state.igUserId : prev.igUserId,
    lastStatus: state.status,
    lastMessage: state.message,
    lastTestedAt: new Date().toISOString(),
  });
}

export function disconnectInstagramForUser(uid: string): void {
  instagramVault.set(uid, {
    disconnected: true,
    encryptedAccessToken: undefined,
    igUserId: '',
    lastStatus: 'disconnected',
    lastMessage: 'Integrasi Instagram Graph API diputuskan untuk sesi akun ini.',
    lastTestedAt: new Date().toISOString(),
  });
}

export function getInstagramStatusForUser(uid: string): InstagramIntegrationStatus {
  const entry = instagramVault.get(uid);
  const creds = resolveInstagramCredentials(uid);

  if (creds.disconnected || !creds.accessToken || !creds.igUserId) {
    const missingIdOnly = Boolean(creds.accessToken && !creds.igUserId && !creds.disconnected);
    return {
      configured: false,
      status: entry?.lastStatus === 'error' ? 'error' : 'disconnected',
      source: 'none',
      igUserId: creds.igUserId,
      maskedTokenPreview: creds.accessToken ? maskSecretPreview(creds.accessToken) : '',
      message:
        entry?.lastMessage ||
        (missingIdOnly
          ? 'INSTAGRAM_ACCESS_TOKEN tersedia, namun INSTAGRAM_USER_ID belum diisi.'
          : 'Belum terhubung. Masukkan INSTAGRAM_ACCESS_TOKEN dan INSTAGRAM_USER_ID lalu klik Simpan atau Test Connection.'),
      lastTestedAt: entry?.lastTestedAt,
    };
  }

  return {
    configured: true,
    status: entry?.lastStatus || 'connected',
    source: creds.source,
    igUserId: creds.igUserId,
    maskedTokenPreview: maskSecretPreview(creds.accessToken),
    message:
      entry?.lastMessage ||
      (creds.source === 'server-env'
        ? 'Terhubung menggunakan INSTAGRAM_ACCESS_TOKEN & INSTAGRAM_USER_ID dari Environment Variables server.'
        : 'Kredensial Instagram Graph API tersimpan aman di server.'),
    lastTestedAt: entry?.lastTestedAt,
  };
}

export function getAllPlatformStatusesForUser(uid: string): PlatformIntegrationStatusSummary {
  return {
    youtube: getYouTubeStatusForUser(uid),
    instagram: getInstagramStatusForUser(uid),
  };
}
