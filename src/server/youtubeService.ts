import { AIProviderHttpError } from './aiProvider.ts';
import type {
  YouTubeAnalyticsData,
  YouTubeChannelStats,
  YouTubeVideoItem,
} from '../types/marketscale.ts';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

export function validateYouTubeApiKeyFormat(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new AIProviderHttpError(400, 'YOUTUBE_API_KEY wajib diisi.');
  }
  if (!/^[a-zA-Z0-9_-]{15,200}$/.test(trimmed)) {
    throw new AIProviderHttpError(
      400,
      'Format YOUTUBE_API_KEY tidak valid. Periksa kembali key dari Google Cloud Console.'
    );
  }
  return trimmed;
}

export function parseYouTubeChannelInput(raw?: string): {
  mode: 'id' | 'handle' | 'username' | 'none';
  value: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { mode: 'none', value: '' };

  // Full YouTube URL parsing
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
      // fall through to direct format checks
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

  throw new AIProviderHttpError(
    400,
    'Format YouTube Channel ID atau Handle tidak valid. Gunakan ID UC... atau @handle channel.'
  );
}

interface YouTubeApiErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

function mapYouTubeApiError(status: number, data: YouTubeApiErrorPayload): AIProviderHttpError {
  const reason = data?.error?.errors?.[0]?.reason || '';
  const apiMsg = data?.error?.message || '';

  if (
    reason === 'keyInvalid' ||
    reason === 'API_KEY_INVALID' ||
    /API key not valid/i.test(apiMsg) ||
    status === 400 && /key/i.test(apiMsg)
  ) {
    return new AIProviderHttpError(
      401,
      'API Key YouTube tidak valid. Periksa kembali YOUTUBE_API_KEY Anda.'
    );
  }
  if (
    reason === 'quotaExceeded' ||
    reason === 'dailyLimitExceeded' ||
    reason === 'rateLimitExceeded' ||
    status === 429
  ) {
    return new AIProviderHttpError(
      429,
      'Kuota YouTube Data API v3 terlampaui (quota exceeded). Silakan coba lagi setelah kuota direset.'
    );
  }
  if (reason === 'accessNotConfigured' || /has not been used in project|disabled/i.test(apiMsg)) {
    return new AIProviderHttpError(
      403,
      'YouTube Data API v3 belum diaktifkan pada project Google Cloud untuk API Key ini.'
    );
  }
  if (status === 403) {
    return new AIProviderHttpError(
      403,
      `Akses YouTube Data API v3 ditolak: ${apiMsg || 'Periksa pembatasan API Key Anda.'}`
    );
  }
  if (status === 404) {
    return new AIProviderHttpError(404, 'Resource YouTube tidak ditemukan.');
  }
  return new AIProviderHttpError(
    status >= 500 ? 502 : 400,
    apiMsg || `YouTube Data API v3 mengembalikan error HTTP ${status}.`
  );
}

async function youtubeApiGet<T>(
  path: string,
  params: Record<string, string>,
  apiKey: string
): Promise<T> {
  const qs = new URLSearchParams({ ...params, key: apiKey });
  const url = `${YT_API_BASE}${path}?${qs.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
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
      throw new AIProviderHttpError(502, 'YouTube API mengembalikan respons tidak valid.');
    }
    if (!res.ok) {
      throw mapYouTubeApiError(res.status, parsed as YouTubeApiErrorPayload);
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof AIProviderHttpError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AIProviderHttpError(504, 'Koneksi ke YouTube Data API v3 melebihi batas waktu.');
    }
    throw new AIProviderHttpError(502, 'Koneksi internet atau server YouTube Data API v3 gagal.');
  } finally {
    clearTimeout(timer);
  }
}

export function parseIso8601Duration(iso: string): { seconds: number; formatted: string } {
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

/**
 * Verifies if a candidate short-duration video is actually a YouTube Short without blindly
 * assuming all vertical videos are Shorts. YouTube's /shorts/{id} route returns HTTP 200
 * for genuine Shorts and redirects (HTTP 303) to /watch?v= for standard videos.
 */
async function checkIfOfficialYouTubeShort(
  videoId: string,
  durationSeconds: number,
  title: string,
  description: string,
  tags: string[]
): Promise<{ isShort: boolean; note: string }> {
  if (durationSeconds <= 0 || durationSeconds > 180) {
    return { isShort: false, note: 'Durasi di atas batas Shorts' };
  }

  const combinedText = `${title} ${description} ${tags.join(' ')}`.toLowerCase();
  const hasExplicitShortTag = /(^|\s)#shorts?(\s|$)/i.test(combinedText);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${encodeURIComponent(videoId)}`, {
      method: 'HEAD',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CreatorScaleAnalytics/1.0)',
      },
      signal: controller.signal,
    });
    if (res.status === 200) {
      return { isShort: true, note: 'Terverifikasi sebagai YouTube Shorts (/shorts)' };
    }
    if (res.status >= 300 && res.status < 400) {
      const location = (res.headers.get('location') || '').toLowerCase();
      if (location.includes('/watch')) {
        return { isShort: false, note: 'Video reguler (bukan feed Shorts)' };
      }
    }
  } catch {
    // Network check unavailable; fall back conservatively to explicit tag + <=60s only
  } finally {
    clearTimeout(timer);
  }

  if (hasExplicitShortTag && durationSeconds <= 65) {
    return { isShort: true, note: 'Teridentifikasi dari tag #shorts & durasi <= 65 detik' };
  }
  return { isShort: false, note: 'Video reguler' };
}

export async function testYouTubeApiConnection(params: {
  apiKey: string;
  channelId?: string;
}): Promise<{
  ok: boolean;
  message: string;
  resolvedChannelId?: string;
  channelName?: string;
}> {
  const validKey = validateYouTubeApiKeyFormat(params.apiKey);
  const parsedTarget = parseYouTubeChannelInput(params.channelId);

  if (parsedTarget.mode !== 'none') {
    const channelQuery: Record<string, string> = {
      part: 'snippet,statistics',
    };
    if (parsedTarget.mode === 'id') channelQuery.id = parsedTarget.value;
    else if (parsedTarget.mode === 'handle') channelQuery.forHandle = parsedTarget.value;
    else channelQuery.forUsername = parsedTarget.value;

    const chRes = await youtubeApiGet<{
      items?: Array<{ id?: string; snippet?: { title?: string } }>;
    }>('/channels', channelQuery, validKey);

    const ch = chRes.items?.[0];
    if (!ch?.id) {
      throw new AIProviderHttpError(
        404,
        `API Key YouTube valid, namun channel "${params.channelId}" tidak ditemukan.`
      );
    }

    return {
      ok: true,
      resolvedChannelId: ch.id,
      channelName: ch.snippet?.title || ch.id,
      message: `Terhubung ke YouTube Data API v3 · Channel "${ch.snippet?.title || ch.id}" (${ch.id}).`,
    };
  }

  // Quota-minimal (1 unit) API key verification when no specific Channel ID is entered yet
  const probeRes = await youtubeApiGet<{ items?: Array<{ id?: string }> }>(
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
    throw new AIProviderHttpError(502, 'YouTube API mengembalikan respons kosong.');
  }

  return {
    ok: true,
    message:
      'API Key YouTube Data API v3 valid dan aktif. Masukkan YouTube Channel ID (UC...) atau @handle untuk mengambil analitik channel.',
  };
}

export async function fetchYouTubeChannelAnalytics(params: {
  apiKey: string;
  channelId: string;
  maxVideos?: number;
}): Promise<YouTubeAnalyticsData> {
  const validKey = validateYouTubeApiKeyFormat(params.apiKey);
  const parsedTarget = parseYouTubeChannelInput(params.channelId);
  if (parsedTarget.mode === 'none') {
    throw new AIProviderHttpError(
      400,
      'YouTube Channel ID (UC...) atau @handle wajib diisi untuk menarik analitik channel.'
    );
  }

  const channelQuery: Record<string, string> = {
    part: 'snippet,statistics,contentDetails',
  };
  if (parsedTarget.mode === 'id') channelQuery.id = parsedTarget.value;
  else if (parsedTarget.mode === 'handle') channelQuery.forHandle = parsedTarget.value;
  else channelQuery.forUsername = parsedTarget.value;

  const chPayload = await youtubeApiGet<{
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
    throw new AIProviderHttpError(
      404,
      `Channel YouTube "${params.channelId}" tidak ditemukan. Periksa kembali Channel ID atau @handle.`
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

  const limit = Math.min(Math.max(params.maxVideos ?? 24, 5), 40);
  const uploadsPlaylistId = chItem.contentDetails?.relatedPlaylists?.uploads || '';
  const videoIds: string[] = [];

  if (uploadsPlaylistId) {
    try {
      const plPayload = await youtubeApiGet<{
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
      // Fallback to search.list if playlistItems fails (e.g. empty uploads playlist)
    }
  }

  if (videoIds.length === 0) {
    const searchPayload = await youtubeApiGet<{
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
    const vidPayload = await youtubeApiGet<{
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
        contentDetails?: {
          duration?: string;
        };
        statistics?: {
          viewCount?: string;
          likeCount?: string;
          commentCount?: string;
        };
      }>;
    }>(
      '/videos',
      {
        part: 'snippet,contentDetails,statistics',
        id: videoIds.slice(0, 50).join(','),
      },
      validKey
    );

    const rawItems = vidPayload.items || [];
    let shortChecksRemaining = 12;

    const classified = await Promise.all(
      rawItems.map(async (v) => {
        const vid = v.id || '';
        if (!vid) return null;
        const dur = parseIso8601Duration(v.contentDetails?.duration || '');
        const title = v.snippet?.title || 'Video Tanpa Judul';
        const description = v.snippet?.description || '';
        const tags = Array.isArray(v.snippet?.tags) ? v.snippet.tags : [];

        let shortCheck = { isShort: false, note: 'Video reguler' };
        if (dur.seconds > 0 && dur.seconds <= 180 && shortChecksRemaining > 0) {
          shortChecksRemaining -= 1;
          shortCheck = await checkIfOfficialYouTubeShort(
            vid,
            dur.seconds,
            title,
            description,
            tags
          );
        } else if (dur.seconds > 180) {
          shortCheck = { isShort: false, note: 'Durasi di atas batas Shorts' };
        }

        const item: YouTubeVideoItem = {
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
        };
        return item;
      })
    );

    for (const item of classified) {
      if (item) videos.push(item);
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

  return {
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
}
