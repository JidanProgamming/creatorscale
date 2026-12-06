import type {
  InstagramAnalyticsData,
  InstagramDailyTrendPoint,
  InstagramInsightsMetrics,
  InstagramIntegrationStatus,
  InstagramMediaItem,
  InstagramProfileStats,
  IntegrationConnectionStatus,
  PlatformIntegrationStatusSummary,
  YouTubeAnalyticsData,
  YouTubeChannelStats,
  YouTubeIntegrationStatus,
  YouTubeVideoItem,
} from '../types/marketscale';

export class IntegrationApiError extends Error {
  status?: number;
  integration?: YouTubeIntegrationStatus | InstagramIntegrationStatus;

  constructor(
    message: string,
    opts?: { status?: number; integration?: YouTubeIntegrationStatus | InstagramIntegrationStatus }
  ) {
    super(message);
    this.name = 'IntegrationApiError';
    this.status = opts?.status;
    this.integration = opts?.integration;
  }
}

interface BrowserYouTubeMemoryEntry {
  apiKey: string;
  channelId: string;
  disconnected: boolean;
  lastStatus?: IntegrationConnectionStatus;
  lastMessage?: string;
  lastTestedAt?: string;
}

interface BrowserInstagramMemoryEntry {
  accessToken: string;
  igUserId: string;
  disconnected: boolean;
  lastStatus?: IntegrationConnectionStatus;
  lastMessage?: string;
  lastTestedAt?: string;
}

// Held strictly in JS memory per authenticated userId for the active browser session.
// Never written to localStorage, sessionStorage, or IndexedDB.
const browserYouTubeMemoryVault = new Map<string, BrowserYouTubeMemoryEntry>();
const browserInstagramMemoryVault = new Map<string, BrowserInstagramMemoryEntry>();

export function clearBrowserIntegrationVaults(): void {
  browserYouTubeMemoryVault.clear();
  browserInstagramMemoryVault.clear();
}

function maskSecretPreviewClient(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

// ============================================================================
// YouTube Data API v3 (Direct Browser HTTPS Fallback)
// ============================================================================

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

function validateYouTubeApiKeyFormatClient(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new IntegrationApiError('YOUTUBE_API_KEY wajib diisi.', { status: 400 });
  }
  if (!/^[a-zA-Z0-9_-]{15,200}$/.test(trimmed)) {
    throw new IntegrationApiError(
      'Format YOUTUBE_API_KEY tidak valid. Periksa kembali key dari Google Cloud Console.',
      { status: 400 }
    );
  }
  return trimmed;
}

function parseYouTubeChannelInputClient(raw?: string): {
  mode: 'id' | 'handle' | 'username' | 'none';
  value: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { mode: 'none', value: '' };

  if (/^https?:\/\//i.test(trimmed) || /youtube\.com/i.test(trimmed)) {
    try {
      const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] === 'channel' && parts[1] && /^UC[a-zA-Z0-9_-]{15,40}$/.test(parts[1])) {
        return { mode: 'id', value: parts[1] };
      }
      if (parts[0]?.startsWith('@')) {
        return { mode: 'handle', value: parts[0] };
      }
      if ((parts[0] === 'user' || parts[0] === 'c') && parts[1]) {
        return { mode: 'username', value: parts[1] };
      }
    } catch {
      // fall through
    }
  }

  if (/^UC[a-zA-Z0-9_-]{15,40}$/.test(trimmed)) {
    return { mode: 'id', value: trimmed };
  }
  if (/^@[a-zA-Z0-9._-]{2,80}$/.test(trimmed)) {
    return { mode: 'handle', value: trimmed };
  }
  if (/^[a-zA-Z0-9._-]{2,80}$/.test(trimmed)) {
    return { mode: 'handle', value: `@${trimmed}` };
  }

  throw new IntegrationApiError(
    'Format YouTube Channel ID atau Handle tidak valid. Gunakan ID UC... atau @handle channel.',
    { status: 400 }
  );
}

interface YouTubeApiErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

function mapYouTubeApiErrorClient(status: number, data: YouTubeApiErrorPayload): IntegrationApiError {
  const reason = data?.error?.errors?.[0]?.reason || '';
  const apiMsg = data?.error?.message || '';

  if (
    reason === 'keyInvalid' ||
    reason === 'API_KEY_INVALID' ||
    /API key not valid/i.test(apiMsg) ||
    (status === 400 && /key/i.test(apiMsg))
  ) {
    return new IntegrationApiError(
      'API Key YouTube tidak valid. Periksa kembali YOUTUBE_API_KEY Anda.',
      { status: 401 }
    );
  }
  if (
    reason === 'quotaExceeded' ||
    reason === 'dailyLimitExceeded' ||
    reason === 'rateLimitExceeded' ||
    status === 429
  ) {
    return new IntegrationApiError(
      'Kuota YouTube Data API v3 terlampaui (quota exceeded). Silakan coba lagi setelah kuota direset.',
      { status: 429 }
    );
  }
  if (reason === 'accessNotConfigured' || /has not been used in project|disabled/i.test(apiMsg)) {
    return new IntegrationApiError(
      'YouTube Data API v3 belum diaktifkan pada project Google Cloud untuk API Key ini.',
      { status: 403 }
    );
  }
  if (status === 403) {
    return new IntegrationApiError(
      `Akses YouTube Data API v3 ditolak: ${apiMsg || 'Periksa pembatasan HTTP referrer atau izin API Key Anda.'}`,
      { status: 403 }
    );
  }
  if (status === 404) {
    return new IntegrationApiError('Resource YouTube tidak ditemukan.', { status: 404 });
  }
  return new IntegrationApiError(
    apiMsg || `YouTube Data API v3 mengembalikan error HTTP ${status}.`,
    { status: status >= 500 ? 502 : 400 }
  );
}

async function youtubeDirectGet<T>(
  path: string,
  params: Record<string, string>,
  apiKey: string
): Promise<T> {
  const qs = new URLSearchParams({ ...params, key: apiKey });
  const url = `${YT_API_BASE}${path}?${qs.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const raw = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      throw new IntegrationApiError('YouTube Data API mengembalikan respons tidak valid.', {
        status: 502,
      });
    }
    if (!res.ok) {
      throw mapYouTubeApiErrorClient(res.status, parsed as YouTubeApiErrorPayload);
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof IntegrationApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new IntegrationApiError('Koneksi ke YouTube Data API v3 melebihi batas waktu.', {
        status: 504,
      });
    }
    throw new IntegrationApiError(
      'Gagal menghubungi YouTube Data API v3 langsung dari browser. Periksa koneksi internet atau ekstensi pemblokir jaringan Anda.',
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseIso8601DurationClient(iso: string): { seconds: number; formatted: string } {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec((iso || '').trim());
  if (!match) return { seconds: 0, formatted: '0:00' };
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatted =
    hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
  return { seconds: totalSeconds, formatted };
}

function classifyYouTubeShortClient(
  durationSeconds: number,
  title: string,
  description: string,
  tags: string[]
): { isShort: boolean; note: string } {
  if (durationSeconds <= 0 || durationSeconds > 180) {
    return { isShort: false, note: 'Durasi di atas batas Shorts' };
  }
  const combinedText = `${title} ${description} ${tags.join(' ')}`.toLowerCase();
  const hasExplicitShortTag = /(^|\s)#shorts?(\s|$)/i.test(combinedText);
  if (hasExplicitShortTag && durationSeconds <= 65) {
    return { isShort: true, note: 'Teridentifikasi dari tag #shorts & durasi <= 65 detik' };
  }
  return { isShort: false, note: 'Video reguler' };
}

export function directGetYouTubeStatus(uid: string): YouTubeIntegrationStatus {
  const entry = browserYouTubeMemoryVault.get(uid);
  if (!entry || entry.disconnected || !entry.apiKey) {
    return {
      configured: false,
      status: entry?.lastStatus === 'error' ? 'error' : 'disconnected',
      source: 'none',
      channelId: entry?.channelId || '',
      maskedKeyPreview: '',
      message:
        entry?.lastMessage ||
        'Mode browser langsung aktif. Masukkan YOUTUBE_API_KEY (dan Channel ID opsional) lalu klik Simpan atau Test Connection.',
      lastTestedAt: entry?.lastTestedAt,
      directBrowserMode: true,
    };
  }

  return {
    configured: true,
    status: entry.lastStatus || 'connected',
    source: 'user-saved',
    channelId: entry.channelId,
    maskedKeyPreview: maskSecretPreviewClient(entry.apiKey),
    message:
      entry.lastMessage ||
      'Kredensial YouTube Data API aktif dalam memori sesi browser (mode HTTPS langsung).',
    lastTestedAt: entry.lastTestedAt,
    directBrowserMode: true,
  };
}

export function directSaveYouTubeConfig(
  uid: string,
  params: { apiKey?: string; channelId?: string }
): YouTubeIntegrationStatus {
  const prev = browserYouTubeMemoryVault.get(uid);
  const incomingKey = typeof params.apiKey === 'string' ? params.apiKey.trim() : '';
  let validKey = prev?.disconnected ? '' : prev?.apiKey || '';

  if (incomingKey) {
    validKey = validateYouTubeApiKeyFormatClient(incomingKey);
  }
  if (!validKey) {
    throw new IntegrationApiError('YOUTUBE_API_KEY wajib diisi.', { status: 400 });
  }

  if (typeof params.channelId === 'string') {
    parseYouTubeChannelInputClient(params.channelId);
  }
  const nextChannel =
    typeof params.channelId === 'string' ? params.channelId.trim() : prev?.channelId || '';

  browserYouTubeMemoryVault.set(uid, {
    apiKey: validKey,
    channelId: nextChannel,
    disconnected: false,
  });

  return directGetYouTubeStatus(uid);
}

export async function directTestYouTubeConnection(
  uid: string,
  params?: { apiKey?: string; channelId?: string }
): Promise<{
  ok: boolean;
  integration: YouTubeIntegrationStatus;
  channelPreview?: { channelId: string; channelName: string };
}> {
  const prev = browserYouTubeMemoryVault.get(uid);
  const incomingKey = typeof params?.apiKey === 'string' ? params.apiKey.trim() : '';
  const apiKeyToUse = incomingKey || (prev?.disconnected ? '' : prev?.apiKey || '');
  const validKey = validateYouTubeApiKeyFormatClient(apiKeyToUse);

  const channelInput =
    typeof params?.channelId === 'string'
      ? params.channelId.trim()
      : prev?.channelId || '';
  const parsedTarget = parseYouTubeChannelInputClient(channelInput);

  // Persist candidate credentials in session memory (mirrors server flow)
  browserYouTubeMemoryVault.set(uid, {
    apiKey: validKey,
    channelId: channelInput,
    disconnected: false,
    lastStatus: prev?.lastStatus,
    lastMessage: prev?.lastMessage,
    lastTestedAt: prev?.lastTestedAt,
  });

  try {
    if (parsedTarget.mode !== 'none') {
      const channelQuery: Record<string, string> = { part: 'snippet,statistics' };
      if (parsedTarget.mode === 'id') channelQuery.id = parsedTarget.value;
      else if (parsedTarget.mode === 'handle') channelQuery.forHandle = parsedTarget.value;
      else channelQuery.forUsername = parsedTarget.value;

      const chRes = await youtubeDirectGet<{
        items?: Array<{ id?: string; snippet?: { title?: string } }>;
      }>('/channels', channelQuery, validKey);

      const ch = chRes.items?.[0];
      if (!ch?.id) {
        throw new IntegrationApiError(
          `API Key YouTube valid, namun channel "${channelInput}" tidak ditemukan.`,
          { status: 404 }
        );
      }

      const channelName = ch.snippet?.title || ch.id;
      const msg = `Terhubung ke YouTube Data API v3 · Channel "${channelName}" (${ch.id}).`;
      browserYouTubeMemoryVault.set(uid, {
        apiKey: validKey,
        channelId: ch.id,
        disconnected: false,
        lastStatus: 'connected',
        lastMessage: msg,
        lastTestedAt: new Date().toISOString(),
      });

      return {
        ok: true,
        integration: directGetYouTubeStatus(uid),
        channelPreview: { channelId: ch.id, channelName },
      };
    }

    const probeRes = await youtubeDirectGet<{ items?: Array<{ id?: string }> }>(
      '/videos',
      {
        part: 'id',
        chart: 'mostPopular',
        regionCode: 'ID',
        maxResults: '1',
      },
      validKey
    );

    if (!probeRes || !Array.isArray(probeRes.items)) {
      throw new IntegrationApiError('YouTube API mengembalikan respons kosong.', { status: 502 });
    }

    const msg =
      'API Key YouTube Data API v3 valid dan aktif. Masukkan YouTube Channel ID (UC...) atau @handle untuk mengambil analitik channel.';
    browserYouTubeMemoryVault.set(uid, {
      apiKey: validKey,
      channelId: channelInput,
      disconnected: false,
      lastStatus: 'connected',
      lastMessage: msg,
      lastTestedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      integration: directGetYouTubeStatus(uid),
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Uji koneksi YouTube Data API gagal.';
    const status = err instanceof IntegrationApiError ? err.status : 400;
    browserYouTubeMemoryVault.set(uid, {
      apiKey: validKey,
      channelId: channelInput,
      disconnected: false,
      lastStatus: 'error',
      lastMessage: errMsg,
      lastTestedAt: new Date().toISOString(),
    });
    throw new IntegrationApiError(errMsg, {
      status,
      integration: directGetYouTubeStatus(uid),
    });
  }
}

export function directDisconnectYouTube(uid: string): YouTubeIntegrationStatus {
  browserYouTubeMemoryVault.set(uid, {
    apiKey: '',
    channelId: '',
    disconnected: true,
    lastStatus: 'disconnected',
    lastMessage: 'Integrasi YouTube Data API diputuskan dari sesi browser Anda.',
    lastTestedAt: new Date().toISOString(),
  });
  return directGetYouTubeStatus(uid);
}

export async function directSyncYouTubeAnalytics(
  uid: string,
  params?: { channelId?: string; maxVideos?: number }
): Promise<{
  analytics: YouTubeAnalyticsData;
  integration: YouTubeIntegrationStatus;
}> {
  const entry = browserYouTubeMemoryVault.get(uid);
  const apiKey = !entry?.disconnected ? entry?.apiKey || '' : '';
  if (!apiKey) {
    throw new IntegrationApiError(
      'YOUTUBE_API_KEY belum dikonfigurasi pada sesi ini. Simpan key terlebih dahulu di Integrasi Platform.',
      { status: 400 }
    );
  }

  const targetChannel = (params?.channelId || entry?.channelId || '').trim();
  const parsedTarget = parseYouTubeChannelInputClient(targetChannel);
  if (parsedTarget.mode === 'none') {
    throw new IntegrationApiError(
      'YouTube Channel ID (UC...) atau @handle wajib diisi sebelum sinkronisasi.',
      { status: 400 }
    );
  }

  const validKey = validateYouTubeApiKeyFormatClient(apiKey);
  const channelQuery: Record<string, string> = { part: 'snippet,statistics,contentDetails' };
  if (parsedTarget.mode === 'id') channelQuery.id = parsedTarget.value;
  else if (parsedTarget.mode === 'handle') channelQuery.forHandle = parsedTarget.value;
  else channelQuery.forUsername = parsedTarget.value;

  try {
    const chPayload = await youtubeDirectGet<{
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          description?: string;
          publishedAt?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
        statistics?: {
          subscriberCount?: string;
          hiddenSubscriberCount?: boolean;
          videoCount?: string;
          viewCount?: string;
        };
        contentDetails?: {
          relatedPlaylists?: {
            uploads?: string;
          };
        };
      }>;
    }>('/channels', channelQuery, validKey);

    const chItem = chPayload.items?.[0];
    if (!chItem?.id) {
      throw new IntegrationApiError(
        `Channel YouTube "${targetChannel}" tidak ditemukan. Periksa kembali Channel ID atau @handle.`,
        { status: 404 }
      );
    }

    const hiddenSubs = Boolean(chItem.statistics?.hiddenSubscriberCount);
    const channelStats: YouTubeChannelStats = {
      channelId: chItem.id,
      channelName: chItem.snippet?.title || 'Channel YouTube',
      handle: chItem.snippet?.customUrl || '',
      description: chItem.snippet?.description || '',
      avatarUrl:
        chItem.snippet?.thumbnails?.high?.url ||
        chItem.snippet?.thumbnails?.medium?.url ||
        chItem.snippet?.thumbnails?.default?.url ||
        '',
      publishedAt: chItem.snippet?.publishedAt || '',
      subscriberCount:
        !hiddenSubs && chItem.statistics?.subscriberCount !== undefined
          ? Number(chItem.statistics.subscriberCount)
          : null,
      hiddenSubscriberCount: hiddenSubs,
      videoCount:
        chItem.statistics?.videoCount !== undefined ? Number(chItem.statistics.videoCount) : null,
      viewCount: chItem.statistics?.viewCount !== undefined ? Number(chItem.statistics.viewCount) : null,
    };

    const limit = Math.min(Math.max(params?.maxVideos ?? 24, 5), 40);
    const uploadsPlaylistId = chItem.contentDetails?.relatedPlaylists?.uploads || '';
    const videoIds: string[] = [];

    if (uploadsPlaylistId) {
      try {
        const plPayload = await youtubeDirectGet<{
          items?: Array<{
            contentDetails?: { videoId?: string };
            snippet?: { resourceId?: { videoId?: string } };
          }>;
        }>(
          '/playlistItems',
          {
            part: 'snippet,contentDetails',
            playlistId: uploadsPlaylistId,
            maxResults: String(limit),
          },
          validKey
        );
        for (const item of plPayload.items || []) {
          const vid = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || '';
          if (vid && !videoIds.includes(vid)) videoIds.push(vid);
        }
      } catch {
        // Fallback to search.list
      }
    }

    if (videoIds.length === 0) {
      const searchPayload = await youtubeDirectGet<{
        items?: Array<{ id?: { videoId?: string } }>;
      }>(
        '/search',
        {
          part: 'snippet',
          channelId: chItem.id,
          type: 'video',
          order: 'date',
          maxResults: String(Math.min(limit, 25)),
        },
        validKey
      );
      for (const item of searchPayload.items || []) {
        const vid = item.id?.videoId || '';
        if (vid && !videoIds.includes(vid)) videoIds.push(vid);
      }
    }

    const videos: YouTubeVideoItem[] = [];
    if (videoIds.length > 0) {
      const vidPayload = await youtubeDirectGet<{
        items?: Array<{
          id?: string;
          snippet?: {
            title?: string;
            description?: string;
            publishedAt?: string;
            tags?: string[];
            thumbnails?: {
              maxres?: { url?: string };
              high?: { url?: string };
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
          contentDetails?: { duration?: string };
          statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
        }>;
      }>(
        '/videos',
        {
          part: 'snippet,contentDetails,statistics',
          id: videoIds.slice(0, 50).join(','),
        },
        validKey
      );

      for (const v of vidPayload.items || []) {
        const vid = v.id || '';
        if (!vid) continue;
        const dur = parseIso8601DurationClient(v.contentDetails?.duration || '');
        const title = v.snippet?.title || 'Video Tanpa Judul';
        const description = v.snippet?.description || '';
        const tags = Array.isArray(v.snippet?.tags) ? v.snippet.tags : [];
        const shortCheck = classifyYouTubeShortClient(dur.seconds, title, description, tags);

        videos.push({
          videoId: vid,
          title,
          description,
          thumbnailUrl:
            v.snippet?.thumbnails?.maxres?.url ||
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.default?.url ||
            '',
          url: shortCheck.isShort
            ? `https://www.youtube.com/shorts/${vid}`
            : `https://www.youtube.com/watch?v=${vid}`,
          publishedAt: v.snippet?.publishedAt || '',
          viewCount: v.statistics?.viewCount !== undefined ? Number(v.statistics.viewCount) : null,
          likeCount: v.statistics?.likeCount !== undefined ? Number(v.statistics.likeCount) : null,
          commentCount:
            v.statistics?.commentCount !== undefined ? Number(v.statistics.commentCount) : null,
          durationIso: v.contentDetails?.duration || '',
          durationSeconds: dur.seconds,
          durationFormatted: dur.formatted,
          isShort: shortCheck.isShort,
          shortClassificationNote: shortCheck.note,
        });
      }
    }

    videos.sort((a, b) => Date.parse(b.publishedAt || '') - Date.parse(a.publishedAt || ''));

    const videosWithViews = videos.filter((v) => typeof v.viewCount === 'number');
    const averageViews =
      videosWithViews.length > 0
        ? Math.round(
            videosWithViews.reduce((acc, v) => acc + (v.viewCount || 0), 0) / videosWithViews.length
          )
        : channelStats.viewCount !== null &&
          channelStats.videoCount !== null &&
          channelStats.videoCount > 0
        ? Math.round(channelStats.viewCount / channelStats.videoCount)
        : null;

    const shorts = videos.filter((v) => v.isShort);
    const nowIso = new Date().toISOString();

    const analytics: YouTubeAnalyticsData = {
      channel: channelStats,
      videos,
      shorts,
      averageViews,
      syncedAt: nowIso,
      snapshots: [
        {
          timestamp: nowIso,
          dateLabel: nowIso.slice(0, 10),
          subscriberCount: channelStats.subscriberCount,
          viewCount: channelStats.viewCount,
          videoCount: channelStats.videoCount,
          averageViews,
        },
      ],
    };

    browserYouTubeMemoryVault.set(uid, {
      apiKey: validKey,
      channelId: channelStats.channelId,
      disconnected: false,
      lastStatus: 'connected',
      lastMessage: `Data channel ${channelStats.channelName} berhasil disinkronkan.`,
      lastTestedAt: nowIso,
    });

    return {
      analytics,
      integration: directGetYouTubeStatus(uid),
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Gagal menyinkronkan analitik YouTube.';
    const status = err instanceof IntegrationApiError ? err.status : 400;
    browserYouTubeMemoryVault.set(uid, {
      apiKey: validKey,
      channelId: targetChannel,
      disconnected: false,
      lastStatus: 'error',
      lastMessage: errMsg,
      lastTestedAt: new Date().toISOString(),
    });
    throw new IntegrationApiError(errMsg, {
      status,
      integration: directGetYouTubeStatus(uid),
    });
  }
}

// ============================================================================
// Instagram Graph API v22.0 (Direct Browser HTTPS Fallback)
// ============================================================================

const IG_FB_GRAPH_BASE = 'https://graph.facebook.com/v22.0';
const IG_DIRECT_GRAPH_BASE = 'https://graph.instagram.com/v22.0';

function validateInstagramCredentialsClient(params: {
  accessToken: string;
  igUserId: string;
}): { accessToken: string; igUserId: string } {
  const accessToken = (params.accessToken || '').trim();
  const igUserId = (params.igUserId || '').trim();

  if (!accessToken) {
    throw new IntegrationApiError('INSTAGRAM_ACCESS_TOKEN wajib diisi.', { status: 400 });
  }
  if (accessToken.length < 20 || accessToken.length > 1000 || /\s/.test(accessToken)) {
    throw new IntegrationApiError(
      'Format INSTAGRAM_ACCESS_TOKEN tidak valid. Pastikan token disalin utuh tanpa spasi.',
      { status: 400 }
    );
  }
  if (!igUserId) {
    throw new IntegrationApiError('INSTAGRAM_USER_ID wajib diisi.', { status: 400 });
  }
  if (!/^[a-zA-Z0-9._-]{3,64}$/.test(igUserId)) {
    throw new IntegrationApiError(
      'Format INSTAGRAM_USER_ID tidak valid. Gunakan ID numerik/alfanumerik akun Instagram Business/Creator.',
      { status: 400 }
    );
  }

  return { accessToken, igUserId };
}

interface GraphErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
  };
}

function resolveGraphBaseCandidatesClient(accessToken: string): string[] {
  if (/^IG/i.test(accessToken.trim())) {
    return [IG_DIRECT_GRAPH_BASE, IG_FB_GRAPH_BASE];
  }
  return [IG_FB_GRAPH_BASE, IG_DIRECT_GRAPH_BASE];
}

function mapInstagramGraphErrorClient(status: number, body: GraphErrorBody): IntegrationApiError {
  const code = body?.error?.code;
  const subcode = body?.error?.error_subcode;
  const msg = body?.error?.message || '';

  if (code === 190 || subcode === 463 || subcode === 467 || /expired|invalid oauth access token/i.test(msg)) {
    return new IntegrationApiError(
      'Access Token Instagram telah kedaluwarsa atau tidak valid. Perbarui INSTAGRAM_ACCESS_TOKEN Anda.',
      { status: 401 }
    );
  }
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) {
    return new IntegrationApiError(
      'Batas permintaan Instagram Graph API tercapai (rate limit). Silakan coba lagi beberapa menit lagi.',
      { status: 429 }
    );
  }
  if (code === 10 || code === 200 || /permission|requires|not authorized/i.test(msg)) {
    return new IntegrationApiError(
      `Permission Instagram Graph API tidak mencukupi: ${msg || 'Pastikan izin instagram_basic & instagram_manage_insights aktif.'}`,
      { status: 403 }
    );
  }
  if (
    code === 803 ||
    (code === 100 && /does not exist|unsupported get request|cannot be loaded due to missing permissions/i.test(msg)) ||
    status === 404
  ) {
    return new IntegrationApiError(
      'INSTAGRAM_USER_ID tidak ditemukan atau tidak memiliki akses ke akun Business/Creator tersebut.',
      { status: 404 }
    );
  }
  return new IntegrationApiError(
    msg || `Instagram Graph API mengembalikan error HTTP ${status}.`,
    { status: status >= 500 ? 502 : 400 }
  );
}

async function instagramDirectGet<T>(
  baseUrl: string,
  path: string,
  params: Record<string, string>,
  accessToken: string
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);

  const attemptFetch = async (useHeaderAuth: boolean): Promise<Response> => {
    const qs = new URLSearchParams(
      useHeaderAuth ? params : { ...params, access_token: accessToken }
    );
    const url = `${baseUrl}${path}?${qs.toString()}`;
    return fetch(url, {
      method: 'GET',
      headers: useHeaderAuth
        ? { Accept: 'application/json', Authorization: `Bearer ${accessToken}` }
        : { Accept: 'application/json' },
      signal: controller.signal,
    });
  };

  try {
    let res: Response;
    try {
      res = await attemptFetch(true);
    } catch (firstErr) {
      if (firstErr instanceof Error && firstErr.name === 'AbortError') {
        throw firstErr;
      }
      // Retry as simple CORS GET if Authorization preflight is rejected by Graph host
      res = await attemptFetch(false);
    }

    const raw = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      throw new IntegrationApiError('Instagram Graph API mengembalikan respons tidak valid.', {
        status: 502,
      });
    }
    if (!res.ok) {
      throw mapInstagramGraphErrorClient(res.status, parsed as GraphErrorBody);
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof IntegrationApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new IntegrationApiError('Permintaan ke Instagram Graph API melebihi batas waktu.', {
        status: 504,
      });
    }
    throw new IntegrationApiError(
      'Gagal menghubungi Instagram Graph API langsung dari browser. Periksa koneksi internet atau ekstensi pemblokir jaringan Anda.',
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function fetchIgProfileWithFallbackClient(
  igUserId: string,
  accessToken: string
): Promise<{ profile: InstagramProfileStats; workingBase: string }> {
  const fieldSets = [
    'id,username,name,profile_picture_url,biography,followers_count,follows_count,media_count',
    'id,username,name,profile_picture_url,biography,followers_count,media_count',
    'id,username,followers_count,media_count',
    'id,username',
  ];

  const baseCandidates = resolveGraphBaseCandidatesClient(accessToken);
  let lastError: IntegrationApiError | null = null;

  for (const baseUrl of baseCandidates) {
    for (const fields of fieldSets) {
      try {
        const raw = await instagramDirectGet<{
          id?: string;
          username?: string;
          name?: string;
          profile_picture_url?: string;
          biography?: string;
          followers_count?: number;
          follows_count?: number;
          media_count?: number;
        }>(baseUrl, `/${encodeURIComponent(igUserId)}`, { fields }, accessToken);

        if (!raw || !raw.id) {
          throw new IntegrationApiError('Instagram Graph API mengembalikan profil kosong.', {
            status: 502,
          });
        }

        return {
          workingBase: baseUrl,
          profile: {
            userId: String(raw.id),
            username: raw.username || '',
            name: raw.name || raw.username || 'Akun Instagram',
            profilePictureUrl: raw.profile_picture_url || '',
            biography: raw.biography || '',
            followersCount: typeof raw.followers_count === 'number' ? raw.followers_count : null,
            followsCount: typeof raw.follows_count === 'number' ? raw.follows_count : null,
            mediaCount: typeof raw.media_count === 'number' ? raw.media_count : null,
          },
        };
      } catch (err) {
        if (err instanceof IntegrationApiError) {
          lastError = err;
          if (err.status === 400 && /nonexisting field/i.test(err.message)) {
            continue;
          }
          if (err.status === 401 && baseCandidates.indexOf(baseUrl) === 0) {
            break;
          }
          throw err;
        }
        throw err;
      }
    }
  }

  throw lastError || new IntegrationApiError('Gagal mengambil profil Instagram Graph API.', { status: 502 });
}

interface RawIgInsightItem {
  name?: string;
  period?: string;
  total_value?: { value?: number };
  values?: Array<{ value?: number; end_time?: string }>;
}

async function fetchSingleMetricTotalClient(
  baseUrl: string,
  igUserId: string,
  accessToken: string,
  metric: string,
  sinceSec: number,
  untilSec: number
): Promise<{ ok: boolean; value: number | null; note?: string }> {
  try {
    const res = await instagramDirectGet<{ data?: RawIgInsightItem[] }>(
      baseUrl,
      `/${encodeURIComponent(igUserId)}/insights`,
      {
        metric,
        period: 'day',
        metric_type: 'total_value',
        since: String(sinceSec),
        until: String(untilSec),
      },
      accessToken
    );
    const first = res.data?.[0];
    if (!first) return { ok: true, value: null };
    if (typeof first.total_value?.value === 'number') {
      return { ok: true, value: first.total_value.value };
    }
    if (Array.isArray(first.values) && first.values.length > 0) {
      const sum = first.values.reduce((acc, v) => acc + (typeof v.value === 'number' ? v.value : 0), 0);
      return { ok: true, value: sum };
    }
    return { ok: true, value: null };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Metric tidak tersedia';
    return { ok: false, value: null, note: `${metric}: ${reason}` };
  }
}

export function directGetInstagramStatus(uid: string): InstagramIntegrationStatus {
  const entry = browserInstagramMemoryVault.get(uid);
  if (!entry || entry.disconnected || !entry.accessToken || !entry.igUserId) {
    const missingIdOnly = Boolean(entry?.accessToken && !entry?.igUserId && !entry?.disconnected);
    return {
      configured: false,
      status: entry?.lastStatus === 'error' ? 'error' : 'disconnected',
      source: 'none',
      igUserId: entry?.igUserId || '',
      maskedTokenPreview: entry?.accessToken ? maskSecretPreviewClient(entry.accessToken) : '',
      message:
        entry?.lastMessage ||
        (missingIdOnly
          ? 'INSTAGRAM_ACCESS_TOKEN tersedia, namun INSTAGRAM_USER_ID belum diisi.'
          : 'Mode browser langsung aktif. Masukkan INSTAGRAM_ACCESS_TOKEN dan INSTAGRAM_USER_ID lalu klik Simpan atau Test Connection.'),
      lastTestedAt: entry?.lastTestedAt,
      directBrowserMode: true,
    };
  }

  return {
    configured: true,
    status: entry.lastStatus || 'connected',
    source: 'user-saved',
    igUserId: entry.igUserId,
    maskedTokenPreview: maskSecretPreviewClient(entry.accessToken),
    message:
      entry.lastMessage ||
      'Kredensial Instagram Graph API aktif dalam memori sesi browser (mode HTTPS langsung).',
    lastTestedAt: entry.lastTestedAt,
    directBrowserMode: true,
  };
}

export function directSaveInstagramConfig(
  uid: string,
  params: { accessToken?: string; igUserId?: string }
): InstagramIntegrationStatus {
  const prev = browserInstagramMemoryVault.get(uid);
  const tokenToUse =
    (typeof params.accessToken === 'string' && params.accessToken.trim()) ||
    (!prev?.disconnected ? prev?.accessToken : '') ||
    '';
  const idToUse =
    (typeof params.igUserId === 'string' ? params.igUserId.trim() : '') ||
    (!prev?.disconnected ? prev?.igUserId : '') ||
    '';

  const valid = validateInstagramCredentialsClient({
    accessToken: tokenToUse,
    igUserId: idToUse,
  });

  browserInstagramMemoryVault.set(uid, {
    accessToken: valid.accessToken,
    igUserId: valid.igUserId,
    disconnected: false,
  });

  return directGetInstagramStatus(uid);
}

export async function directTestInstagramConnection(
  uid: string,
  params?: { accessToken?: string; igUserId?: string }
): Promise<{
  ok: boolean;
  integration: InstagramIntegrationStatus;
  profilePreview?: { username: string; name: string; igUserId: string };
}> {
  const prev = browserInstagramMemoryVault.get(uid);
  const tokenToUse =
    (typeof params?.accessToken === 'string' && params.accessToken.trim()) ||
    (!prev?.disconnected ? prev?.accessToken : '') ||
    '';
  const idToUse =
    (typeof params?.igUserId === 'string' && params.igUserId.trim()) ||
    (!prev?.disconnected ? prev?.igUserId : '') ||
    '';

  const valid = validateInstagramCredentialsClient({
    accessToken: tokenToUse,
    igUserId: idToUse,
  });

  browserInstagramMemoryVault.set(uid, {
    accessToken: valid.accessToken,
    igUserId: valid.igUserId,
    disconnected: false,
    lastStatus: prev?.lastStatus,
    lastMessage: prev?.lastMessage,
    lastTestedAt: prev?.lastTestedAt,
  });

  try {
    const { profile } = await fetchIgProfileWithFallbackClient(valid.igUserId, valid.accessToken);
    const msg = `Terhubung ke Instagram Graph API · @${profile.username || profile.userId}${
      profile.followersCount !== null
        ? ` (${profile.followersCount.toLocaleString('id-ID')} followers)`
        : ''
    }.`;

    browserInstagramMemoryVault.set(uid, {
      accessToken: valid.accessToken,
      igUserId: profile.userId || valid.igUserId,
      disconnected: false,
      lastStatus: 'connected',
      lastMessage: msg,
      lastTestedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      integration: directGetInstagramStatus(uid),
      profilePreview: {
        username: profile.username,
        name: profile.name,
        igUserId: profile.userId,
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Uji koneksi Instagram Graph API gagal.';
    const status = err instanceof IntegrationApiError ? err.status : 400;
    browserInstagramMemoryVault.set(uid, {
      accessToken: valid.accessToken,
      igUserId: valid.igUserId,
      disconnected: false,
      lastStatus: 'error',
      lastMessage: errMsg,
      lastTestedAt: new Date().toISOString(),
    });
    throw new IntegrationApiError(errMsg, {
      status,
      integration: directGetInstagramStatus(uid),
    });
  }
}

export function directDisconnectInstagram(uid: string): InstagramIntegrationStatus {
  browserInstagramMemoryVault.set(uid, {
    accessToken: '',
    igUserId: '',
    disconnected: true,
    lastStatus: 'disconnected',
    lastMessage: 'Integrasi Instagram Graph API diputuskan dari sesi browser Anda.',
    lastTestedAt: new Date().toISOString(),
  });
  return directGetInstagramStatus(uid);
}

export async function directSyncInstagramAnalytics(
  uid: string,
  params?: { days?: number }
): Promise<{
  analytics: InstagramAnalyticsData;
  integration: InstagramIntegrationStatus;
}> {
  const entry = browserInstagramMemoryVault.get(uid);
  const accessToken = !entry?.disconnected ? entry?.accessToken || '' : '';
  const igUserId = !entry?.disconnected ? entry?.igUserId || '' : '';

  if (!accessToken || !igUserId) {
    throw new IntegrationApiError(
      'INSTAGRAM_ACCESS_TOKEN atau INSTAGRAM_USER_ID belum dikonfigurasi pada sesi ini.',
      { status: 400 }
    );
  }

  const valid = validateInstagramCredentialsClient({ accessToken, igUserId });

  try {
    const { profile, workingBase } = await fetchIgProfileWithFallbackClient(
      valid.igUserId,
      valid.accessToken
    );

    const mediaFieldSets = [
      'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',
      'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp',
    ];

    let posts: InstagramMediaItem[] = [];
    for (const fields of mediaFieldSets) {
      try {
        const mediaRes = await instagramDirectGet<{
          data?: Array<{
            id?: string;
            caption?: string;
            media_type?: string;
            media_url?: string;
            thumbnail_url?: string;
            permalink?: string;
            timestamp?: string;
            like_count?: number;
            comments_count?: number;
          }>;
        }>(
          workingBase,
          `/${encodeURIComponent(valid.igUserId)}/media`,
          { fields, limit: '25' },
          valid.accessToken
        );
        posts = (mediaRes.data || [])
          .filter((m) => Boolean(m.id))
          .map((m) => {
            const likes = typeof m.like_count === 'number' ? m.like_count : null;
            const comments = typeof m.comments_count === 'number' ? m.comments_count : null;
            const engagementCount =
              likes !== null || comments !== null ? (likes || 0) + (comments || 0) : null;
            return {
              mediaId: String(m.id),
              caption: m.caption || '',
              mediaUrl: m.media_url || m.thumbnail_url || '',
              thumbnailUrl: m.thumbnail_url || m.media_url || '',
              permalink: m.permalink || '',
              mediaType: m.media_type || 'IMAGE',
              timestamp: m.timestamp || '',
              likeCount: likes,
              commentsCount: comments,
              engagementCount,
            };
          });
        break;
      } catch (err) {
        if (
          err instanceof IntegrationApiError &&
          err.status === 400 &&
          mediaFieldSets.indexOf(fields) === 0
        ) {
          continue;
        }
        throw err;
      }
    }

    const lookbackDays = Math.min(Math.max(params?.days ?? 30, 7), 30);
    const untilSec = Math.floor(Date.now() / 1000);
    const sinceSec = untilSec - lookbackDays * 86400;

    const unavailableNotes: string[] = [];
    const dailyMap = new Map<string, InstagramDailyTrendPoint>();

    let anyInsightSuccess = false;
    try {
      const dailyRes = await instagramDirectGet<{ data?: RawIgInsightItem[] }>(
        workingBase,
        `/${encodeURIComponent(valid.igUserId)}/insights`,
        {
          metric: 'reach,follower_count',
          period: 'day',
          since: String(sinceSec),
          until: String(untilSec),
        },
        valid.accessToken
      );
      for (const metricSeries of dailyRes.data || []) {
        anyInsightSuccess = true;
        for (const point of metricSeries.values || []) {
          const dateKey = (point.end_time || '').slice(0, 10);
          if (!dateKey) continue;
          const existing = dailyMap.get(dateKey) || {
            date: dateKey,
            label: dateKey.slice(5).replace('-', '/'),
            reach: null,
            followers: null,
          };
          if (metricSeries.name === 'reach' && typeof point.value === 'number') {
            existing.reach = point.value;
          } else if (metricSeries.name === 'follower_count' && typeof point.value === 'number') {
            existing.followers = point.value;
          }
          dailyMap.set(dateKey, existing);
        }
      }
    } catch (err) {
      unavailableNotes.push(
        err instanceof Error ? `Daily Insights: ${err.message}` : 'Daily Insights tidak tersedia.'
      );
    }

    const [reachRes, viewsRes, impressionsRes, interactionsRes, accountsEngagedRes, profileViewsRes] =
      await Promise.all([
        fetchSingleMetricTotalClient(workingBase, valid.igUserId, valid.accessToken, 'reach', sinceSec, untilSec),
        fetchSingleMetricTotalClient(workingBase, valid.igUserId, valid.accessToken, 'views', sinceSec, untilSec),
        fetchSingleMetricTotalClient(
          workingBase,
          valid.igUserId,
          valid.accessToken,
          'impressions',
          sinceSec,
          untilSec
        ),
        fetchSingleMetricTotalClient(
          workingBase,
          valid.igUserId,
          valid.accessToken,
          'total_interactions',
          sinceSec,
          untilSec
        ),
        fetchSingleMetricTotalClient(
          workingBase,
          valid.igUserId,
          valid.accessToken,
          'accounts_engaged',
          sinceSec,
          untilSec
        ),
        fetchSingleMetricTotalClient(
          workingBase,
          valid.igUserId,
          valid.accessToken,
          'profile_views',
          sinceSec,
          untilSec
        ),
      ]);

    if (
      reachRes.ok ||
      viewsRes.ok ||
      impressionsRes.ok ||
      interactionsRes.ok ||
      accountsEngagedRes.ok ||
      profileViewsRes.ok
    ) {
      anyInsightSuccess = true;
    }
    for (const res of [reachRes, viewsRes, interactionsRes, accountsEngagedRes]) {
      if (!res.ok && res.note) unavailableNotes.push(res.note);
    }

    const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const dailyReachSum = dailyTrend.some((d) => typeof d.reach === 'number')
      ? dailyTrend.reduce((acc, d) => acc + (d.reach || 0), 0)
      : null;
    const resolvedReach = reachRes.value ?? dailyReachSum;

    const postEngagementSum = posts.some((p) => typeof p.engagementCount === 'number')
      ? posts.reduce((acc, p) => acc + (p.engagementCount || 0), 0)
      : null;
    const resolvedInteractions = interactionsRes.value ?? null;
    const resolvedEngagement = resolvedInteractions ?? postEngagementSum;

    const insights: InstagramInsightsMetrics = {
      reach: resolvedReach,
      impressions: impressionsRes.value ?? viewsRes.value ?? null,
      engagement: resolvedEngagement,
      interactions: resolvedInteractions,
      profileViews: profileViewsRes.value ?? null,
      accountsEngaged: accountsEngagedRes.value ?? null,
      followerCount: profile.followersCount,
      insightsAvailable: anyInsightSuccess,
      unavailableNotes: Array.from(new Set(unavailableNotes)).slice(0, 4),
    };

    const nowIso = new Date().toISOString();
    const analytics: InstagramAnalyticsData = {
      profile,
      posts,
      insights,
      dailyTrend,
      syncedAt: nowIso,
      snapshots: [
        {
          timestamp: nowIso,
          dateLabel: nowIso.slice(0, 10),
          followersCount: profile.followersCount,
          mediaCount: profile.mediaCount,
          reach: insights.reach,
          engagement: insights.engagement,
        },
      ],
    };

    browserInstagramMemoryVault.set(uid, {
      accessToken: valid.accessToken,
      igUserId: profile.userId || valid.igUserId,
      disconnected: false,
      lastStatus: 'connected',
      lastMessage: `Data akun @${profile.username || profile.userId} berhasil disinkronkan.`,
      lastTestedAt: nowIso,
    });

    return {
      analytics,
      integration: directGetInstagramStatus(uid),
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Gagal menyinkronkan analitik Instagram.';
    const status = err instanceof IntegrationApiError ? err.status : 400;
    browserInstagramMemoryVault.set(uid, {
      accessToken: valid.accessToken,
      igUserId: valid.igUserId,
      disconnected: false,
      lastStatus: 'error',
      lastMessage: errMsg,
      lastTestedAt: new Date().toISOString(),
    });
    throw new IntegrationApiError(errMsg, {
      status,
      integration: directGetInstagramStatus(uid),
    });
  }
}

export function directGetAllPlatformStatuses(uid: string): PlatformIntegrationStatusSummary {
  return {
    youtube: directGetYouTubeStatus(uid),
    instagram: directGetInstagramStatus(uid),
  };
}
