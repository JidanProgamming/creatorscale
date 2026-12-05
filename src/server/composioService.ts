import { AIProviderHttpError } from './aiProvider.ts';
import type {
  ComposioConnectionItem,
  ComposioStatusInfo,
  ComposioToolkitSlug,
} from '../types/marketscale.ts';

const COMPOSIO_BASE_URL = 'https://backend.composio.dev/api/v3.1';
const ALLOWED_TOOLKITS = new Set<ComposioToolkitSlug>(['youtube', 'instagram', 'googlesheets', 'notion']);

export function validateToolkitSlug(slug: string): ComposioToolkitSlug {
  const normalized = (slug || '').trim().toLowerCase() as ComposioToolkitSlug;
  if (!ALLOWED_TOOLKITS.has(normalized)) {
    throw new AIProviderHttpError(
      400,
      'Toolkit Composio tidak didukung. Gunakan youtube, instagram, googlesheets, atau notion.'
    );
  }
  return normalized;
}

export function sanitizeComposioUserId(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z0-9._@:-]{1,128}$/.test(trimmed)) {
    throw new AIProviderHttpError(
      400,
      'Format COMPOSIO_USER_ID tidak valid. Gunakan 1-128 karakter (huruf, angka, titik, garis bawah, strip, @, atau titik dua).'
    );
  }
  return trimmed;
}

export function resolveComposioUserId(
  authenticatedUid: string,
  customUserIdOverride?: string
): string {
  const custom = sanitizeComposioUserId(customUserIdOverride);
  if (custom) return custom;
  const envUid = (process.env.COMPOSIO_USER_ID || '').trim();
  if (envUid && envUid !== 'MY_COMPOSIO_USER_ID') {
    return sanitizeComposioUserId(envUid) || authenticatedUid;
  }
  return authenticatedUid;
}

export function resolveComposioApiKey(customKeyOverride?: string): {
  apiKey: string;
  source: 'server-env' | 'custom-key' | 'none';
} {
  const custom = (customKeyOverride || '').trim();
  if (custom) {
    return { apiKey: custom, source: 'custom-key' };
  }
  const serverKey = (process.env.COMPOSIO_API_KEY || '').trim();
  if (serverKey && serverKey !== 'MY_COMPOSIO_API_KEY') {
    return { apiKey: serverKey, source: 'server-env' };
  }
  return { apiKey: '', source: 'none' };
}

async function composioFetch<T>(
  path: string,
  apiKey: string,
  init?: RequestInit
): Promise<{ status: number; ok: boolean; data: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${COMPOSIO_BASE_URL}${path}`, {
      ...init,
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init?.headers || {}),
      },
      signal: controller.signal,
    });
    const raw = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      parsed = { raw };
    }
    return {
      status: res.status,
      ok: res.ok,
      data: parsed as T,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AIProviderHttpError(504, 'Permintaan ke API Composio melebihi batas waktu (timeout).');
    }
    throw new AIProviderHttpError(502, 'Gagal menghubungi server Composio.');
  } finally {
    clearTimeout(timer);
  }
}

function extractComposioError(data: Record<string, unknown>, fallback: string): string {
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (typeof data.error === 'string' && data.error.trim()) return data.error;
  if (data.error && typeof data.error === 'object' && 'message' in data.error) {
    const msg = (data.error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export async function getComposioStatus(
  customKeyOverride?: string,
  authenticatedUid = '',
  customUserIdOverride?: string
): Promise<ComposioStatusInfo> {
  const effectiveUserId = authenticatedUid
    ? resolveComposioUserId(authenticatedUid, customUserIdOverride)
    : sanitizeComposioUserId(customUserIdOverride) || undefined;
  const { apiKey, source } = resolveComposioApiKey(customKeyOverride);
  if (!apiKey) {
    return {
      configured: false,
      source: 'none',
      reachable: false,
      effectiveUserId,
      message:
        'COMPOSIO_API_KEY belum terpasang di Secrets server. Masukkan COMPOSIO_API_KEY dan COMPOSIO_USER_ID Anda untuk mengaktifkan koneksi YouTube, Instagram, dan Google Sheets.',
    };
  }

  try {
    const res = await composioFetch<Record<string, unknown>>('/auth_configs?limit=1', apiKey, {
      method: 'GET',
    });
    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        source,
        reachable: false,
        effectiveUserId,
        message: 'Composio API Key tidak valid atau ditolak. Periksa kembali Project API Key Anda.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        source,
        reachable: false,
        effectiveUserId,
        message: extractComposioError(res.data, `Server Composio mengembalikan HTTP ${res.status}.`),
      };
    }
    return {
      configured: true,
      source,
      reachable: true,
      effectiveUserId,
      message: `Terhubung ke Composio API v3.1${effectiveUserId ? ` (User ID: ${effectiveUserId})` : ''}.`,
    };
  } catch (err) {
    return {
      configured: true,
      source,
      reachable: false,
      effectiveUserId,
      message: err instanceof Error ? err.message : 'Gagal memverifikasi koneksi Composio.',
    };
  }
}

function normalizeConnectedAccount(raw: Record<string, unknown>): ComposioConnectionItem {
  const toolkitObj = raw.toolkit as { slug?: string; name?: string } | undefined;
  const authConfigObj = raw.auth_config as { id?: string } | undefined;
  const dataObj = raw.data as Record<string, unknown> | undefined;
  const metaObj = raw.meta as Record<string, unknown> | undefined;

  const accountLabel =
    (typeof raw.member === 'object' && raw.member && 'email' in raw.member
      ? String((raw.member as { email?: string }).email || '')
      : '') ||
    (typeof dataObj?.username === 'string' ? `@${dataObj.username}` : '') ||
    (typeof dataObj?.channel_title === 'string' ? dataObj.channel_title : '') ||
    (typeof metaObj?.label === 'string' ? metaObj.label : '') ||
    String(raw.id || '');

  return {
    id: String(raw.id || ''),
    toolkitSlug: String(toolkitObj?.slug || raw.toolkit_slug || raw.appName || '').toLowerCase(),
    status: String(raw.status || 'UNKNOWN'),
    userId: String(raw.user_id || raw.entity_id || ''),
    authConfigId: String(authConfigObj?.id || raw.auth_config_id || ''),
    createdAt: String(raw.created_at || ''),
    accountLabel,
  };
}

export async function listComposioConnections(
  uid: string,
  customKeyOverride?: string,
  customUserIdOverride?: string
): Promise<ComposioConnectionItem[]> {
  const { apiKey } = resolveComposioApiKey(customKeyOverride);
  if (!apiKey) return [];

  const targetUserId = resolveComposioUserId(uid, customUserIdOverride);

  const res = await composioFetch<{ items?: Array<Record<string, unknown>> } & Record<string, unknown>>(
    `/connected_accounts?user_ids=${encodeURIComponent(targetUserId)}&limit=50`,
    apiKey,
    { method: 'GET' }
  );

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new AIProviderHttpError(401, 'Composio API Key tidak valid atau tidak memiliki izin.');
    }
    throw new AIProviderHttpError(
      502,
      extractComposioError(res.data, 'Gagal mengambil daftar akun terhubung dari Composio.')
    );
  }

  const items = Array.isArray(res.data.items)
    ? res.data.items
    : Array.isArray(res.data)
    ? (res.data as unknown as Array<Record<string, unknown>>)
    : [];

  return items
    .map(normalizeConnectedAccount)
    .filter((item) => item.id && (!item.userId || item.userId === targetUserId));
}

export async function createComposioConnectLink(params: {
  uid: string;
  toolkitSlug: ComposioToolkitSlug;
  authConfigId?: string;
  callbackUrl?: string;
  customKeyOverride?: string;
  customUserIdOverride?: string;
}): Promise<{
  redirectUrl: string;
  linkId: string;
  authConfigId: string;
  toolkitSlug: ComposioToolkitSlug;
}> {
  const { apiKey } = resolveComposioApiKey(params.customKeyOverride);
  if (!apiKey) {
    throw new AIProviderHttpError(
      400,
      'COMPOSIO_API_KEY belum diisi. Masukkan Composio Project API Key terlebih dahulu.'
    );
  }

  const targetUserId = resolveComposioUserId(params.uid, params.customUserIdOverride);
  let authConfigId = (params.authConfigId || '').trim();

  if (!authConfigId) {
    // 1. Check existing auth configs for this toolkit slug
    const lookupRes = await composioFetch<{ items?: Array<{ id?: string; status?: string; toolkit?: { slug?: string } }> } & Record<string, unknown>>(
      `/auth_configs?toolkit_slug=${encodeURIComponent(params.toolkitSlug)}`,
      apiKey,
      { method: 'GET' }
    );

    if (!lookupRes.ok) {
      if (lookupRes.status === 401 || lookupRes.status === 403) {
        throw new AIProviderHttpError(401, 'Composio API Key tidak valid.');
      }
      throw new AIProviderHttpError(
        502,
        extractComposioError(lookupRes.data, `Gagal memeriksa auth config ${params.toolkitSlug} di Composio.`)
      );
    }

    const existingItems = Array.isArray(lookupRes.data.items) ? lookupRes.data.items : [];
    const matched =
      existingItems.find(
        (it) =>
          it.id &&
          (!it.toolkit?.slug || it.toolkit.slug.toLowerCase() === params.toolkitSlug) &&
          (!it.status || it.status.toUpperCase() === 'ENABLED')
      ) ||
      existingItems.find(
        (it) => it.id && (!it.toolkit?.slug || it.toolkit.slug.toLowerCase() === params.toolkitSlug)
      );
    if (matched?.id) {
      authConfigId = matched.id;
    } else {
      // 2. Create Composio Managed Auth Config automatically
      const toolkitNames: Record<ComposioToolkitSlug, string> = {
        youtube: 'YouTube Managed Auth',
        instagram: 'Instagram Managed Auth',
        googlesheets: 'Google Sheets Managed Auth',
        notion: 'Notion Managed Auth',
      };
      const createRes = await composioFetch<{ id?: string; auth_config?: { id?: string } } & Record<string, unknown>>(
        '/auth_configs',
        apiKey,
        {
          method: 'POST',
          body: JSON.stringify({
            toolkit: { slug: params.toolkitSlug },
            auth_config: {
              type: 'use_composio_managed_auth',
              name: `CreatorScale ${toolkitNames[params.toolkitSlug]}`,
            },
          }),
        }
      );

      if (!createRes.ok) {
        throw new AIProviderHttpError(
          400,
          extractComposioError(
            createRes.data,
            `Toolkit ${params.toolkitSlug} memerlukan Auth Config di dashboard Composio (atau masukkan Auth Config ID ac_... Anda).`
          )
        );
      }

      authConfigId = String(createRes.data.id || createRes.data.auth_config?.id || '');
    }
  }

  if (!authConfigId) {
    throw new AIProviderHttpError(400, `Auth Config ID untuk ${params.toolkitSlug} tidak ditemukan.`);
  }

  // 3. Generate Connect Link session
  const linkBody: Record<string, unknown> = {
    auth_config_id: authConfigId,
    user_id: targetUserId,
  };
  if (params.callbackUrl && /^https:\/\//i.test(params.callbackUrl)) {
    linkBody.callback_url = params.callbackUrl;
  }

  const linkRes = await composioFetch<{ id?: string; redirect_url?: string } & Record<string, unknown>>(
    '/connected_accounts/link',
    apiKey,
    {
      method: 'POST',
      body: JSON.stringify(linkBody),
    }
  );

  if (!linkRes.ok || !linkRes.data.redirect_url) {
    throw new AIProviderHttpError(
      400,
      extractComposioError(linkRes.data, `Gagal membuat tautan otorisasi Composio untuk ${params.toolkitSlug}.`)
    );
  }

  return {
    redirectUrl: String(linkRes.data.redirect_url),
    linkId: String(linkRes.data.id || ''),
    authConfigId,
    toolkitSlug: params.toolkitSlug,
  };
}

export async function disconnectComposioAccount(
  uid: string,
  connectionId: string,
  customKeyOverride?: string,
  customUserIdOverride?: string
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(connectionId)) {
    throw new AIProviderHttpError(400, 'ID koneksi Composio tidak valid.');
  }
  const { apiKey } = resolveComposioApiKey(customKeyOverride);
  if (!apiKey) {
    throw new AIProviderHttpError(400, 'COMPOSIO_API_KEY belum tersedia.');
  }

  // Verify account belongs to the caller before deleting
  const userConnections = await listComposioConnections(uid, customKeyOverride, customUserIdOverride);
  if (!userConnections.some((c) => c.id === connectionId)) {
    throw new AIProviderHttpError(403, 'Koneksi Composio tidak ditemukan pada akun Anda.');
  }

  const delRes = await composioFetch<Record<string, unknown>>(
    `/connected_accounts/${encodeURIComponent(connectionId)}?revoke_on_delete=true`,
    apiKey,
    { method: 'DELETE' }
  );

  if (!delRes.ok) {
    throw new AIProviderHttpError(
      502,
      extractComposioError(delRes.data, 'Gagal memutus koneksi akun di Composio.')
    );
  }
}

interface ComposioToolSummary {
  slug?: string;
  name?: string;
}

async function discoverToolkitTools(
  toolkitSlug: string,
  apiKey: string
): Promise<string[]> {
  const res = await composioFetch<{ items?: ComposioToolSummary[] } & Record<string, unknown>>(
    `/tools?toolkit_slug=${encodeURIComponent(toolkitSlug)}&limit=60`,
    apiKey,
    { method: 'GET' }
  );
  if (!res.ok || !Array.isArray(res.data.items)) return [];
  return res.data.items
    .map((item) => String(item.slug || item.name || '').trim())
    .filter(Boolean);
}

async function executeComposioTool(params: {
  toolSlug: string;
  connectedAccountId: string;
  userId: string;
  argumentsPayload?: Record<string, unknown>;
  apiKey: string;
}): Promise<Record<string, unknown> | null> {
  const res = await composioFetch<{ successful?: boolean; data?: Record<string, unknown> } & Record<string, unknown>>(
    `/tools/execute/${encodeURIComponent(params.toolSlug)}`,
    params.apiKey,
    {
      method: 'POST',
      body: JSON.stringify({
        connected_account_id: params.connectedAccountId,
        user_id: params.userId,
        arguments: params.argumentsPayload || {},
      }),
    }
  );
  if (!res.ok) return null;
  if (res.data && typeof res.data === 'object') {
    return (res.data.data as Record<string, unknown>) || res.data;
  }
  return null;
}

function collectStringsAndImagesFromPayload(
  obj: unknown,
  topicsOut: string[],
  captionsOut: string[],
  imagesOut: string[],
  depth = 0
) {
  if (depth > 6 || !obj) return;
  if (Array.isArray(obj)) {
    for (const item of obj.slice(0, 20)) {
      collectStringsAndImagesFromPayload(item, topicsOut, captionsOut, imagesOut, depth + 1);
    }
    return;
  }
  if (typeof obj !== 'object') return;
  const rec = obj as Record<string, unknown>;

  const title = typeof rec.title === 'string' ? rec.title.trim() : '';
  const caption = typeof rec.caption === 'string' ? rec.caption.trim() : '';
  const description = typeof rec.description === 'string' ? rec.description.trim() : '';
  const mediaType = typeof rec.media_type === 'string' ? rec.media_type : '';
  const mediaUrl = typeof rec.media_url === 'string' ? rec.media_url : '';
  const thumbUrl = typeof rec.thumbnail_url === 'string' ? rec.thumbnail_url : '';

  if (title && topicsOut.length < 12) {
    topicsOut.push(description ? `${title} (${description.slice(0, 120)})` : title);
  }
  if (caption && captionsOut.length < 10) {
    const prefix = mediaType ? `[${mediaType}] ` : '';
    captionsOut.push(`${prefix}${caption.slice(0, 350)}`);
    if (!title && topicsOut.length < 12) {
      topicsOut.push(`${prefix}${caption.split('\n')[0].slice(0, 140)}`);
    }
  }
  if (mediaUrl && imagesOut.length < 4 && /^https:\/\//i.test(mediaUrl)) {
    imagesOut.push(mediaUrl);
  }
  if (thumbUrl && imagesOut.length < 4 && /^https:\/\//i.test(thumbUrl)) {
    imagesOut.push(thumbUrl);
  }

  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') {
      collectStringsAndImagesFromPayload(val, topicsOut, captionsOut, imagesOut, depth + 1);
    }
  }
}

export async function syncSocialDataViaComposio(params: {
  uid: string;
  connectedAccountId: string;
  toolkitSlug: 'youtube' | 'instagram';
  channelUrl?: string;
  customKeyOverride?: string;
  customUserIdOverride?: string;
}): Promise<{
  channelUrl: string;
  channelNameHint: string;
  recentTopics: string[];
  sampleCaptions: string;
  mediaUrls: string[];
}> {
  const { apiKey } = resolveComposioApiKey(params.customKeyOverride);
  if (!apiKey) {
    throw new AIProviderHttpError(400, 'COMPOSIO_API_KEY belum tersedia.');
  }

  const targetUserId = resolveComposioUserId(params.uid, params.customUserIdOverride);
  const userConnections = await listComposioConnections(
    params.uid,
    params.customKeyOverride,
    params.customUserIdOverride
  );
  const targetConn = userConnections.find((c) => c.id === params.connectedAccountId);
  if (!targetConn) {
    throw new AIProviderHttpError(403, 'Akun Composio tidak ditemukan atau bukan milik Anda.');
  }

  const availableTools = await discoverToolkitTools(params.toolkitSlug, apiKey);
  const topics: string[] = [];
  const captions: string[] = [];
  const mediaUrls: string[] = [];
  let channelNameHint = targetConn.accountLabel || '';
  let resolvedUrl = (params.channelUrl || '').trim();

  if (params.toolkitSlug === 'youtube') {
    const channelTool =
      availableTools.find((t) => /GET_CHANNEL|LIST_CHANNELS|CHANNEL_INFO|MY_CHANNEL/i.test(t)) ||
      'YOUTUBE_GET_CHANNEL_INFO';
    const videoListTool =
      availableTools.find((t) => /LIST_VIDEOS|CHANNEL_VIDEOS|LIST_ACTIVITIES|SEARCH/i.test(t)) ||
      'YOUTUBE_LIST_CHANNEL_VIDEOS';

    const channelData = await executeComposioTool({
      toolSlug: channelTool,
      connectedAccountId: params.connectedAccountId,
      userId: targetUserId,
      argumentsPayload: { mine: true, part: 'snippet,statistics' },
      apiKey,
    });
    if (channelData) {
      collectStringsAndImagesFromPayload(channelData, topics, captions, mediaUrls);
      const rawJson = JSON.stringify(channelData);
      const handleMatch = /"customUrl":"(@[^"]+)"/.exec(rawJson);
      const titleMatch = /"title":"([^"]{2,100})"/.exec(rawJson);
      if (titleMatch?.[1]) channelNameHint = titleMatch[1];
      if (!resolvedUrl && handleMatch?.[1]) {
        resolvedUrl = `https://www.youtube.com/${handleMatch[1]}`;
      }
    }

    const videosData = await executeComposioTool({
      toolSlug: videoListTool,
      connectedAccountId: params.connectedAccountId,
      userId: targetUserId,
      argumentsPayload: { mine: true, maxResults: 10, part: 'snippet' },
      apiKey,
    });
    if (videosData) {
      collectStringsAndImagesFromPayload(videosData, topics, captions, mediaUrls);
    }

    if (!resolvedUrl) {
      resolvedUrl = 'https://www.youtube.com/';
    }
  } else {
    const profileTool =
      availableTools.find((t) => /GET_USER_INFO|GET_PROFILE|USER_DETAILS|ME/i.test(t)) ||
      'INSTAGRAM_GET_USER_INFO';
    const mediaTool =
      availableTools.find((t) => /GET_USER_MEDIA|LIST_MEDIA|GET_MEDIA/i.test(t)) ||
      'INSTAGRAM_GET_USER_MEDIA';

    const profileData = await executeComposioTool({
      toolSlug: profileTool,
      connectedAccountId: params.connectedAccountId,
      userId: targetUserId,
      argumentsPayload: {},
      apiKey,
    });
    if (profileData) {
      const rawJson = JSON.stringify(profileData);
      const userMatch = /"username":"([^"]{2,60})"/.exec(rawJson);
      const nameMatch = /"name":"([^"]{2,100})"/.exec(rawJson);
      if (nameMatch?.[1]) channelNameHint = nameMatch[1];
      else if (userMatch?.[1]) channelNameHint = `@${userMatch[1]}`;
      if (!resolvedUrl && userMatch?.[1]) {
        resolvedUrl = `https://www.instagram.com/${userMatch[1]}/`;
      }
    }

    const mediaData = await executeComposioTool({
      toolSlug: mediaTool,
      connectedAccountId: params.connectedAccountId,
      userId: targetUserId,
      argumentsPayload: { limit: 10 },
      apiKey,
    });
    if (mediaData) {
      collectStringsAndImagesFromPayload(mediaData, topics, captions, mediaUrls);
    }

    if (!resolvedUrl) {
      resolvedUrl = 'https://www.instagram.com/';
    }
  }

  return {
    channelUrl: resolvedUrl,
    channelNameHint,
    recentTopics: topics.slice(0, 12),
    sampleCaptions: captions.join('\n\n'),
    mediaUrls: mediaUrls.slice(0, 4),
  };
}

