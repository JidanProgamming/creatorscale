import { AIProviderHttpError } from './aiProvider.ts';
import type {
  InstagramAnalyticsData,
  InstagramDailyTrendPoint,
  InstagramInsightsMetrics,
  InstagramMediaItem,
  InstagramProfileStats,
} from '../types/marketscale.ts';

const IG_FB_GRAPH_BASE = 'https://graph.facebook.com/v22.0';
const IG_DIRECT_GRAPH_BASE = 'https://graph.instagram.com/v22.0';

export function validateInstagramCredentialsInput(params: {
  accessToken: string;
  igUserId: string;
}): { accessToken: string; igUserId: string } {
  const accessToken = (params.accessToken || '').trim();
  const igUserId = (params.igUserId || '').trim();

  if (!accessToken) {
    throw new AIProviderHttpError(400, 'INSTAGRAM_ACCESS_TOKEN wajib diisi.');
  }
  if (accessToken.length < 20 || accessToken.length > 1000 || /\s/.test(accessToken)) {
    throw new AIProviderHttpError(
      400,
      'Format INSTAGRAM_ACCESS_TOKEN tidak valid. Pastikan token disalin utuh tanpa spasi.'
    );
  }
  if (!igUserId) {
    throw new AIProviderHttpError(400, 'INSTAGRAM_USER_ID wajib diisi.');
  }
  if (!/^[a-zA-Z0-9._-]{3,64}$/.test(igUserId)) {
    throw new AIProviderHttpError(
      400,
      'Format INSTAGRAM_USER_ID tidak valid. Gunakan ID numerik/alfanumerik akun Instagram Business/Creator.'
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

function resolveGraphBaseCandidates(accessToken: string): string[] {
  // Instagram Login API tokens typically begin with "IG", while Facebook Login Graph tokens begin with "EAA"
  if (/^IG/i.test(accessToken.trim())) {
    return [IG_DIRECT_GRAPH_BASE, IG_FB_GRAPH_BASE];
  }
  return [IG_FB_GRAPH_BASE, IG_DIRECT_GRAPH_BASE];
}

function mapInstagramGraphError(status: number, body: GraphErrorBody): AIProviderHttpError {
  const code = body?.error?.code;
  const subcode = body?.error?.error_subcode;
  const msg = body?.error?.message || '';

  if (code === 190 || subcode === 463 || subcode === 467 || /expired|invalid oauth access token/i.test(msg)) {
    return new AIProviderHttpError(
      401,
      'Access Token Instagram telah kedaluwarsa atau tidak valid. Perbarui INSTAGRAM_ACCESS_TOKEN Anda.'
    );
  }
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) {
    return new AIProviderHttpError(
      429,
      'Batas permintaan Instagram Graph API tercapai (rate limit). Silakan coba lagi beberapa menit lagi.'
    );
  }
  if (code === 10 || code === 200 || /permission|requires|not authorized/i.test(msg)) {
    return new AIProviderHttpError(
      403,
      `Permission Instagram Graph API tidak mencukupi: ${msg || 'Pastikan izin instagram_basic & instagram_manage_insights aktif.'}`
    );
  }
  if (
    code === 803 ||
    (code === 100 && /does not exist|unsupported get request|cannot be loaded due to missing permissions/i.test(msg)) ||
    status === 404
  ) {
    return new AIProviderHttpError(
      404,
      'INSTAGRAM_USER_ID tidak ditemukan atau tidak memiliki akses ke akun Business/Creator tersebut.'
    );
  }
  return new AIProviderHttpError(
    status >= 500 ? 502 : 400,
    msg || `Instagram Graph API mengembalikan error HTTP ${status}.`
  );
}

async function instagramGraphGet<T>(
  baseUrl: string,
  path: string,
  params: Record<string, string>,
  accessToken: string
): Promise<T> {
  const qs = new URLSearchParams(params);
  const url = `${baseUrl}${path}?${qs.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
    });
    const raw = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      throw new AIProviderHttpError(502, 'Instagram Graph API mengembalikan respons tidak valid.');
    }
    if (!res.ok) {
      throw mapInstagramGraphError(res.status, parsed as GraphErrorBody);
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof AIProviderHttpError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AIProviderHttpError(504, 'Permintaan ke Instagram Graph API melebihi batas waktu.');
    }
    throw new AIProviderHttpError(502, 'Koneksi ke server Instagram Graph API gagal.');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchProfileWithFallback(
  igUserId: string,
  accessToken: string
): Promise<{ profile: InstagramProfileStats; workingBase: string }> {
  const fieldSets = [
    'id,username,name,profile_picture_url,biography,followers_count,follows_count,media_count',
    'id,username,name,profile_picture_url,biography,followers_count,media_count',
    'id,username,followers_count,media_count',
    'id,username',
  ];

  const baseCandidates = resolveGraphBaseCandidates(accessToken);
  let lastError: AIProviderHttpError | null = null;

  for (const baseUrl of baseCandidates) {
    for (const fields of fieldSets) {
      try {
        const raw = await instagramGraphGet<{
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
          throw new AIProviderHttpError(502, 'Instagram Graph API mengembalikan profil kosong.');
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
        if (err instanceof AIProviderHttpError) {
          lastError = err;
          // Non-existing field on this account type -> try narrower fieldSet
          if (err.status === 400 && /nonexisting field/i.test(err.message)) {
            continue;
          }
          // Token rejected by one host -> try alternate Graph host once
          if (err.status === 401 && baseCandidates.indexOf(baseUrl) === 0) {
            break;
          }
          throw err;
        }
        throw err;
      }
    }
  }

  throw lastError || new AIProviderHttpError(502, 'Gagal mengambil profil Instagram Graph API.');
}

export async function testInstagramApiConnection(params: {
  accessToken: string;
  igUserId: string;
}): Promise<{
  ok: boolean;
  username: string;
  name: string;
  igUserId: string;
  message: string;
}> {
  const valid = validateInstagramCredentialsInput(params);
  const { profile } = await fetchProfileWithFallback(valid.igUserId, valid.accessToken);

  return {
    ok: true,
    username: profile.username,
    name: profile.name,
    igUserId: profile.userId,
    message: `Terhubung ke Instagram Graph API · @${profile.username || profile.userId}${
      profile.followersCount !== null
        ? ` (${profile.followersCount.toLocaleString('id-ID')} followers)`
        : ''
    }.`,
  };
}

interface RawIgInsightItem {
  name?: string;
  period?: string;
  total_value?: { value?: number };
  values?: Array<{ value?: number; end_time?: string }>;
}

async function fetchSingleMetricTotal(
  baseUrl: string,
  igUserId: string,
  accessToken: string,
  metric: string,
  sinceSec: number,
  untilSec: number
): Promise<{ ok: boolean; value: number | null; note?: string }> {
  try {
    const res = await instagramGraphGet<{ data?: RawIgInsightItem[] }>(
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

export async function fetchInstagramAccountAnalytics(params: {
  accessToken: string;
  igUserId: string;
  days?: number;
}): Promise<InstagramAnalyticsData> {
  const valid = validateInstagramCredentialsInput(params);
  const { profile, workingBase } = await fetchProfileWithFallback(valid.igUserId, valid.accessToken);

  // 1. Fetch media posts cleanly (with graceful fallback if like_count/comments_count restricted)
  const mediaFieldSets = [
    'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',
    'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp',
  ];

  let posts: InstagramMediaItem[] = [];
  for (const fields of mediaFieldSets) {
    try {
      const mediaRes = await instagramGraphGet<{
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
        err instanceof AIProviderHttpError &&
        err.status === 400 &&
        mediaFieldSets.indexOf(fields) === 0
      ) {
        continue;
      }
      // If media endpoint itself lacks permission, fail clearly or keep partial? Throw clear error so user knows.
      throw err;
    }
  }

  // 2. Fetch Instagram Insights (supported Graph API v22 metrics without assuming all metrics exist)
  const lookbackDays = Math.min(Math.max(params.days ?? 30, 7), 30);
  const untilSec = Math.floor(Date.now() / 1000);
  const sinceSec = untilSec - lookbackDays * 86400;

  const unavailableNotes: string[] = [];
  const dailyMap = new Map<string, InstagramDailyTrendPoint>();

  // Daily time series for reach & follower_count
  let anyInsightSuccess = false;
  try {
    const dailyRes = await instagramGraphGet<{ data?: RawIgInsightItem[] }>(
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

  // Individual total_value metrics (graceful per-metric lookup so deprecated/unpermitted metrics stay null -> N/A)
  const [reachRes, viewsRes, impressionsRes, interactionsRes, accountsEngagedRes, profileViewsRes] =
    await Promise.all([
      fetchSingleMetricTotal(workingBase, valid.igUserId, valid.accessToken, 'reach', sinceSec, untilSec),
      fetchSingleMetricTotal(workingBase, valid.igUserId, valid.accessToken, 'views', sinceSec, untilSec),
      fetchSingleMetricTotal(
        workingBase,
        valid.igUserId,
        valid.accessToken,
        'impressions',
        sinceSec,
        untilSec
      ),
      fetchSingleMetricTotal(
        workingBase,
        valid.igUserId,
        valid.accessToken,
        'total_interactions',
        sinceSec,
        untilSec
      ),
      fetchSingleMetricTotal(
        workingBase,
        valid.igUserId,
        valid.accessToken,
        'accounts_engaged',
        sinceSec,
        untilSec
      ),
      fetchSingleMetricTotal(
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

  return {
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
}
