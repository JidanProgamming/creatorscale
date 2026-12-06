import { DEMO_UID } from './demoData';
import { recordGenerationAndUsage } from '../services/dataService';
import { getActiveSession } from '../services/sessionService';
import { sanitizeAssistantPlainText } from './textSanitizer';
import {
  getActiveRuntimeAIConfig,
  getProviderDefinition,
  normalizeProviderBaseUrl,
  RuntimeAIConfigPayload,
} from './aiProviders';
import {
  BusinessProfile,
  InstagramAnalyticsData,
  InstagramIntegrationStatus,
  PlatformIntegrationStatusSummary,
  Product,
  SocialChannel,
  YouTubeAnalyticsData,
  YouTubeIntegrationStatus,
} from '../types/marketscale';
import {
  clearBrowserIntegrationVaults,
  directDisconnectInstagram,
  directDisconnectYouTube,
  directGetAllPlatformStatuses,
  directSaveInstagramConfig,
  directSaveYouTubeConfig,
  directSyncInstagramAnalytics,
  directSyncYouTubeAnalytics,
  directTestInstagramConnection,
  directTestYouTubeConnection,
  IntegrationApiError,
} from './directPlatformClients';

export { IntegrationApiError };

export interface AIResponseEnvelope<T> {
  result: T;
  meta: {
    model: string;
    provider: string;
    tokensInput: number;
    tokensOutput: number;
    durationMs: number;
  };
}

class LocalApiSessionError extends Error {
  backendUnavailable: boolean;
  status?: number;
  noRetry?: boolean;

  constructor(
    message: string,
    opts: { backendUnavailable: boolean; status?: number; noRetry?: boolean }
  ) {
    super(message);
    this.name = 'LocalApiSessionError';
    this.backendUnavailable = opts.backendUnavailable;
    this.status = opts.status;
    this.noRetry = opts.noRetry;
  }
}

// Short-lived API tokens held strictly in JS memory (never localStorage)
let cachedDemoToken: { baseUrl: string; token: string; expiresAtMs: number } | null = null;
let cachedLocalToken: { baseUrl: string; uid: string; token: string; expiresAtMs: number } | null = null;

export function clearApiClientTokenCache(): void {
  cachedDemoToken = null;
  cachedLocalToken = null;
  clearBrowserIntegrationVaults();
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readResponsePayload(res: Response): Promise<{
  json: Record<string, unknown> | null;
  rawText: string;
  looksLikeHtml: boolean;
}> {
  const rawText = await res.text().catch(() => '');
  const trimmed = rawText.trim();
  const looksLikeHtml =
    /^\s*</.test(trimmed) || /<!doctype|<html/i.test(trimmed.slice(0, 300));
  if (!trimmed || looksLikeHtml) {
    return { json: null, rawText, looksLikeHtml };
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === 'object') {
      return { json: parsed as Record<string, unknown>, rawText, looksLikeHtml: false };
    }
  } catch {
    // non-JSON response
  }
  return { json: null, rawText, looksLikeHtml: false };
}

function isRetryableGatewayStatus(status: number, hasJsonError: boolean): boolean {
  if (hasJsonError) return false;
  return status === 502 || status === 503 || status === 504;
}

async function fetchSessionToken(params: {
  endpoint: string;
  baseUrl?: string;
  body?: Record<string, unknown>;
  fallbackError: string;
}): Promise<{ token: string; expiresInSec: number }> {
  const retryDelaysMs = [350, 800];
  let lastError: LocalApiSessionError | null = null;
  const targetUrl = params.baseUrl ? `${params.baseUrl}${params.endpoint}` : params.endpoint;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        credentials: params.baseUrl ? 'omit' : 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: params.body ? JSON.stringify(params.body) : undefined,
      });

      const { json, looksLikeHtml } = await readResponsePayload(res);
      const token = typeof json?.token === 'string' ? json.token : '';
      const expiresInSec = typeof json?.expiresInSec === 'number' ? json.expiresInSec : 7200;
      const serverError = typeof json?.error === 'string' ? json.error.trim() : '';

      if (res.ok && token) {
        return { token, expiresInSec };
      }

      if (res.status === 404 || res.status === 405 || res.status === 501 || looksLikeHtml) {
        throw new LocalApiSessionError(
          `Server API lokal tidak tersedia pada alamat ini (HTTP ${res.status}${looksLikeHtml ? ', halaman HTML diterima' : ''}).`,
          { backendUnavailable: true, status: res.status, noRetry: true }
        );
      }

      if (attempt < retryDelaysMs.length && isRetryableGatewayStatus(res.status, Boolean(serverError))) {
        await waitMs(retryDelaysMs[attempt]);
        continue;
      }

      const isGatewayDown = !serverError && (res.status === 502 || res.status === 503 || res.status === 504);
      throw new LocalApiSessionError(
        serverError || `${params.fallbackError} (HTTP ${res.status}).`,
        { backendUnavailable: isGatewayDown, status: res.status }
      );
    } catch (err) {
      if (err instanceof LocalApiSessionError) {
        lastError = err;
        if (!err.backendUnavailable || err.noRetry || attempt >= retryDelaysMs.length) {
          throw err;
        }
      } else {
        const msg = err instanceof Error ? err.message : 'Koneksi jaringan gagal.';
        lastError = new LocalApiSessionError(
          `Tidak dapat menghubungi server API lokal (${msg}).`,
          { backendUnavailable: true }
        );
        if (attempt >= retryDelaysMs.length) {
          throw lastError;
        }
      }
      await waitMs(retryDelaysMs[attempt]);
    }
  }

  throw lastError || new LocalApiSessionError(params.fallbackError, { backendUnavailable: true });
}

async function fetchDemoToken(forceRefresh = false, baseUrl = ''): Promise<string> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedDemoToken &&
    cachedDemoToken.baseUrl === baseUrl &&
    cachedDemoToken.expiresAtMs - 60_000 > now
  ) {
    return cachedDemoToken.token;
  }
  const { token, expiresInSec } = await fetchSessionToken({
    endpoint: '/api/auth/demo-token',
    baseUrl,
    fallbackError: 'Gagal memulai sesi AI akun demo',
  });
  cachedDemoToken = {
    baseUrl,
    token,
    expiresAtMs: now + expiresInSec * 1000,
  };
  return token;
}

async function fetchLocalApiToken(uid: string, forceRefresh = false, baseUrl = ''): Promise<string> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedLocalToken &&
    cachedLocalToken.baseUrl === baseUrl &&
    cachedLocalToken.uid === uid &&
    cachedLocalToken.expiresAtMs - 60_000 > now
  ) {
    return cachedLocalToken.token;
  }
  const { token, expiresInSec } = await fetchSessionToken({
    endpoint: '/api/auth/local-token',
    baseUrl,
    body: { userId: uid },
    fallbackError: 'Gagal memulai sesi API lokal',
  });
  cachedLocalToken = {
    baseUrl,
    uid,
    token,
    expiresAtMs: now + expiresInSec * 1000,
  };
  return token;
}

async function resolveAuthSession(baseUrl = ''): Promise<{
  activeUid: string;
  usingDemo: boolean;
  authHeaderValue: string;
  baseUrl: string;
}> {
  const session = await getActiveSession();
  if (!session) {
    throw new Error('Silakan masuk terlebih dahulu untuk menggunakan AI.');
  }

  const activeUid = session.userId;
  if (activeUid === DEMO_UID) {
    const demoToken = await fetchDemoToken(false, baseUrl);
    return { activeUid, usingDemo: true, authHeaderValue: `Demo ${demoToken}`, baseUrl };
  }

  const localToken = await fetchLocalApiToken(activeUid, false, baseUrl);
  return { activeUid, usingDemo: false, authHeaderValue: `Bearer ${localToken}`, baseUrl };
}

async function postAuthorizedJson(
  endpoint: string,
  body: Record<string, unknown>,
  session: { activeUid: string; usingDemo: boolean; authHeaderValue: string }
): Promise<Response> {
  let res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: session.authHeaderValue,
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    const refreshedHeader = session.usingDemo
      ? `Demo ${await fetchDemoToken(true)}`
      : `Bearer ${await fetchLocalApiToken(session.activeUid, true)}`;
    res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: refreshedHeader,
      },
      body: JSON.stringify(body),
    });
  }

  return res;
}

// ============================================================================
// Direct Browser Fallback (strictly ONLY when /api backend is unavailable AND
// user provided their OWN custom API key — never uses any server secret)
// ============================================================================

function parseDataUrlParts(dataUrl?: string): { mimeType: string; base64Data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return {
    mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
    base64Data: match[2],
  };
}

function isGeminiNativeMode(aiConfig: RuntimeAIConfigPayload): boolean {
  if (aiConfig.provider !== 'google-gemini') return false;
  const base = normalizeProviderBaseUrl('google-gemini', aiConfig.baseUrl || '');
  return (
    !base ||
    base === 'https://generativelanguage.googleapis.com' ||
    (!base.endsWith('/v1') && !base.endsWith('/chat/completions') && !base.endsWith('/openai'))
  );
}

function extractDirectErrorText(rawBody: string): string {
  if (!rawBody) return '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string } | string;
      message?: string;
      detail?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error === 'object' && parsed.error.message) {
      return parsed.error.message;
    }
    if (typeof parsed.message === 'string') return parsed.message;
    if (typeof parsed.detail === 'string') return parsed.detail;
  } catch {
    // non-json
  }
  return rawBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
}

async function directFetchProviderChat(params: {
  aiConfig: RuntimeAIConfigPayload;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  imageDataUrl?: string;
}): Promise<AIResponseEnvelope<{ reply: string }>> {
  const start = Date.now();
  const def = getProviderDefinition(params.aiConfig.provider);
  const apiKey = (params.aiConfig.apiKey || '').trim();
  if (!apiKey) {
    throw new Error(
      `Server backend /api tidak tersedia pada deployment ini. Masukkan API Key ${def.name} Anda sendiri di Settings untuk terhubung langsung.`
    );
  }

  const normalizedBase = normalizeProviderBaseUrl(
    params.aiConfig.provider,
    params.aiConfig.baseUrl || def.defaultBaseUrl
  );
  const model = (params.aiConfig.model || def.defaultModel).trim();
  if (!normalizedBase || !model) {
    throw new Error(`Lengkapi Base URL dan Model AI Chat untuk ${def.name} terlebih dahulu.`);
  }

  const img = parseDataUrlParts(params.imageDataUrl);

  try {
    if (isGeminiNativeMode(params.aiConfig)) {
      const cleanBase = normalizedBase.replace(/\/+$/, '');
      const endpoint = `${cleanBase}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const historyText = params.history
        .slice(-10)
        .map((m) => `${m.role === 'user' ? 'Pengguna' : 'CreatorScale AI'}: ${m.content}`)
        .join('\n\n');
      const fullPrompt = historyText
        ? `Riwayat Percakapan Sebelumnya:\n${historyText}\n\nPertanyaan/Instruksi Terbaru Pengguna:\n${params.message}`
        : params.message;

      const parts: Array<Record<string, unknown>> = [];
      if (img) {
        parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64Data } });
      }
      parts.push({ text: fullPrompt });

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemInstruction }] },
          contents: [{ role: 'user', parts }],
        }),
      });

      const raw = await res.text();
      if (!res.ok) {
        throw new Error(
          `Gagal menghubungi ${def.name} (HTTP ${res.status}): ${extractDirectErrorText(raw) || 'Periksa API Key dan nama model.'}`
        );
      }

      const json = JSON.parse(raw) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const reply = (json.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('\n')
        .trim();
      if (!reply) {
        throw new Error(`Model ${model} pada ${def.name} tidak mengembalikan jawaban.`);
      }

      return {
        result: { reply },
        meta: {
          model,
          provider: params.aiConfig.provider,
          tokensInput: Number(json.usageMetadata?.promptTokenCount ?? 0) || 0,
          tokensOutput: Number(json.usageMetadata?.candidatesTokenCount ?? 0) || 0,
          durationMs: Date.now() - start,
        },
      };
    }

    const cleanBase = normalizedBase.replace(/\/+$/, '');
    const endpoint = cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : `${cleanBase}/chat/completions`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    if (params.aiConfig.provider === 'openrouter') {
      headers['X-Title'] = 'CreatorScale';
    }

    const latestContent: unknown = img
      ? [
          { type: 'text', text: params.message },
          {
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.base64Data}` },
          },
        ]
      : params.message;

    const messages = [
      { role: 'system', content: params.systemInstruction },
      ...params.history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: latestContent },
    ];

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model, messages, stream: false }),
    });

    const raw = await res.text();
    if (!res.ok) {
      throw new Error(
        `Gagal menghubungi ${def.name} (HTTP ${res.status}): ${extractDirectErrorText(raw) || 'Periksa Base URL, Model AI Chat, dan API Key.'}`
      );
    }

    const json = JSON.parse(raw) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> }; text?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string } | string;
    };
    if (json.error) {
      throw new Error(extractDirectErrorText(raw) || `Provider ${def.name} mengembalikan error.`);
    }

    const content = json.choices?.[0]?.message?.content;
    const reply = (
      typeof content === 'string'
        ? content
        : Array.isArray(content)
        ? content.map((p) => p.text || '').join('\n')
        : json.choices?.[0]?.text || ''
    ).trim();

    if (!reply) {
      throw new Error(`Model ${model} pada ${def.name} tidak mengembalikan jawaban.`);
    }

    return {
      result: { reply },
      meta: {
        model,
        provider: params.aiConfig.provider,
        tokensInput: Number(json.usage?.prompt_tokens ?? 0) || 0,
        tokensOutput: Number(json.usage?.completion_tokens ?? 0) || 0,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        `Server backend /api tidak aktif dan browser memblokir koneksi langsung ke ${def.name} (CORS). Pastikan aplikasi dijalankan dengan server Node (npm start).`
      );
    }
    throw err;
  }
}

async function directFetchProviderModels(aiConfig: RuntimeAIConfigPayload): Promise<string[]> {
  const def = getProviderDefinition(aiConfig.provider);
  const apiKey = (aiConfig.apiKey || '').trim();
  if (!apiKey) {
    throw new Error(
      `Server backend /api tidak tersedia. Masukkan API Key ${def.name} terlebih dahulu untuk memuat model.`
    );
  }

  const normalizedBase = normalizeProviderBaseUrl(
    aiConfig.provider,
    aiConfig.baseUrl || def.defaultBaseUrl
  );
  if (!normalizedBase) {
    throw new Error(`Base URL untuk ${def.name} belum diisi.`);
  }

  try {
    if (isGeminiNativeMode(aiConfig)) {
      const cleanBase = normalizedBase.replace(/\/+$/, '');
      const res = await fetch(`${cleanBase}/v1beta/models`, {
        headers: { Accept: 'application/json', 'x-goog-api-key': apiKey },
      });
      if (!res.ok) {
        const raw = await res.text();
        throw new Error(extractDirectErrorText(raw) || `Gagal memuat model Gemini (HTTP ${res.status}).`);
      }
      const json = (await res.json()) as { models?: Array<{ name?: string }> };
      const ids = (json.models || [])
        .map((m) => (m.name || '').replace(/^models\//, '').trim())
        .filter(Boolean);
      return ids.length > 0 ? ids.slice(0, 80) : def.suggestedModels.map((m) => m.id);
    }

    const cleanBase = normalizedBase.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    const modelsUrl = cleanBase.endsWith('/models') ? cleanBase : `${cleanBase}/models`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    if (aiConfig.provider === 'openrouter') {
      headers['X-Title'] = 'CreatorScale';
    }
    const res = await fetch(modelsUrl, { headers });
    const raw = await res.text();
    if (!res.ok) {
      throw new Error(extractDirectErrorText(raw) || `Gagal memuat model ${def.name} (HTTP ${res.status}).`);
    }
    const parsed = JSON.parse(raw) as { data?: Array<{ id?: string }>; models?: Array<{ id?: string; name?: string }> };
    const list = Array.isArray(parsed.data)
      ? parsed.data.map((m) => m?.id || '')
      : Array.isArray(parsed.models)
      ? parsed.models.map((m) => m?.id || m?.name || '')
      : [];
    const cleaned = Array.from(new Set(list.map((s) => s.trim()).filter(Boolean)));
    return cleaned.length > 0 ? cleaned.slice(0, 150) : def.suggestedModels.map((m) => m.id);
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        `Server backend /api tidak aktif dan browser memblokir permintaan daftar model ke ${def.name} (CORS).`
      );
    }
    throw err;
  }
}

export function toBusinessPayload(b?: BusinessProfile | null) {
  if (!b) return undefined;
  return {
    businessName: b.businessName,
    businessCategory: b.businessCategory,
    businessType: b.businessType,
    description: b.description,
    targetAudience: b.targetAudience,
    brandVoice: b.brandVoice,
    primaryPlatform: b.primaryPlatform,
    marketingGoals: b.marketingGoals,
    usp: b.usp,
    contactInfo: b.contactInfo,
  };
}

export function toProductPayload(p?: Product | null) {
  if (!p) return undefined;
  return {
    name: p.name,
    category: p.category,
    description: p.description,
    price: p.price,
    promoPrice: p.promoPrice,
    targetAudience: p.targetAudience,
    features: p.features,
    benefits: p.benefits,
    usp: p.usp,
    additionalInfo: p.additionalInfo,
  };
}

export function toChannelPayload(ch?: SocialChannel | null) {
  if (!ch) return undefined;
  return {
    platform: ch.platform,
    channelName: ch.channelName,
    handle: ch.handle,
    url: ch.url,
    niche: ch.niche,
    subNiche: ch.subNiche,
    videoTopics: ch.videoTopics,
    languageStyle: ch.languageStyle,
    carouselAnalysis: ch.carouselAnalysis,
    visualStyle: ch.visualStyle,
    targetAudience: ch.targetAudience,
    contentPillars: ch.contentPillars,
    hookPatterns: ch.hookPatterns,
    ctaPatterns: ch.ctaPatterns,
  };
}

export async function testAIConnection(
  aiConfig: RuntimeAIConfigPayload
): Promise<AIResponseEnvelope<{ reply: string }>> {
  try {
    const session = await resolveAuthSession();
    const res = await postAuthorizedJson(
      '/api/ai/test-connection',
      {
        aiConfig,
        model: aiConfig.model,
      },
      session
    );

    const { json, looksLikeHtml } = await readResponsePayload(res);
    if (res.status === 404 || res.status === 405 || res.status === 501 || looksLikeHtml) {
      throw new LocalApiSessionError(
        `Endpoint /api/ai/test-connection tidak tersedia (HTTP ${res.status}).`,
        { backendUnavailable: true, status: res.status }
      );
    }
    if (!res.ok) {
      const serverErr = typeof json?.error === 'string' ? json.error : '';
      throw new Error(
        serverErr ||
          `Koneksi ke provider AI gagal (HTTP ${res.status}). Periksa Base URL, Model AI Chat, dan API Key.`
      );
    }
    return json as unknown as AIResponseEnvelope<{ reply: string }>;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable && aiConfig.apiKey?.trim()) {
      return await directFetchProviderChat({
        aiConfig,
        systemInstruction: 'Anda adalah asisten verifikasi koneksi API. Balas singkat dalam 1 kalimat.',
        history: [],
        message: 'Halo, balas singkat saja: Koneksi AI berhasil.',
      });
    }
    throw err;
  }
}

export async function fetchProviderModels(
  aiConfig: RuntimeAIConfigPayload
): Promise<string[]> {
  try {
    const session = await resolveAuthSession();
    const res = await postAuthorizedJson(
      '/api/ai/models',
      { aiConfig },
      session
    );

    const { json, looksLikeHtml } = await readResponsePayload(res);
    if (res.status === 404 || res.status === 405 || res.status === 501 || looksLikeHtml) {
      throw new LocalApiSessionError(
        `Endpoint /api/ai/models tidak tersedia (HTTP ${res.status}).`,
        { backendUnavailable: true, status: res.status }
      );
    }
    if (!res.ok) {
      const serverErr = typeof json?.error === 'string' ? json.error : '';
      throw new Error(serverErr || `Gagal memuat daftar model dari provider (HTTP ${res.status}).`);
    }
    const models = (json as { models?: unknown } | null)?.models;
    return Array.isArray(models) ? (models as string[]) : [];
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable && aiConfig.apiKey?.trim()) {
      return await directFetchProviderModels(aiConfig);
    }
    throw err;
  }
}

export async function callAIEndpoint<T>(params: {
  endpoint: string;
  body: Record<string, unknown>;
  toolType: string;
  platform: string;
  title: string;
  inputSummary: string;
  businessId?: string;
  productId?: string;
  skipHistory?: boolean;
  aiConfig?: RuntimeAIConfigPayload;
}): Promise<AIResponseEnvelope<T>> {
  const localSession = await getActiveSession();
  if (!localSession) {
    throw new Error('Silakan masuk terlebih dahulu untuk menggunakan AI.');
  }
  const activeUid = localSession.userId;
  const activeAiConfig = params.aiConfig || getActiveRuntimeAIConfig(activeUid);

  const recordUsage = async (status: 'success' | 'failed', errMsg?: string, envelope?: AIResponseEnvelope<T>) => {
    if (params.skipHistory) return;
    await recordGenerationAndUsage({
      uid: activeUid,
      businessId: params.businessId || '',
      productId: params.productId || '',
      toolType: params.toolType,
      platform: params.platform,
      title: params.title,
      inputSummary: params.inputSummary,
      outputData:
        status === 'success'
          ? ((envelope?.result as Record<string, unknown>) || {})
          : { error: errMsg || 'Gagal' },
      model: envelope?.meta.model || String(activeAiConfig.model || params.body.model || 'gemini-4-hydrogen'),
      provider: envelope?.meta.provider || activeAiConfig.provider || 'google-gemini',
      tokensInput: envelope?.meta.tokensInput || 0,
      tokensOutput: envelope?.meta.tokensOutput || 0,
      durationMs: envelope?.meta.durationMs || 0,
      status,
      errorMessage: errMsg,
    }).catch((err) => {
      console.error('Failed to record AI generation history:', err);
    });
  };

  try {
    const session = await resolveAuthSession();
    const requestBody: Record<string, unknown> = {
      ...params.body,
      aiConfig: activeAiConfig,
      model: activeAiConfig.model || params.body.model,
    };

    const res = await postAuthorizedJson(params.endpoint, requestBody, session);
    const { json, looksLikeHtml } = await readResponsePayload(res);

    if (res.status === 404 || res.status === 405 || res.status === 501 || looksLikeHtml) {
      throw new LocalApiSessionError(
        `Endpoint ${params.endpoint} tidak tersedia (HTTP ${res.status}).`,
        { backendUnavailable: true, status: res.status }
      );
    }

    if (!res.ok) {
      const serverErr = typeof json?.error === 'string' ? json.error : '';
      const errMsg =
        serverErr || `Konten gagal dibuat (HTTP ${res.status}). Data yang Anda masukkan tetap tersimpan.`;
      await recordUsage('failed', errMsg);
      throw new Error(errMsg);
    }

    const data = json as unknown as AIResponseEnvelope<T>;
    await recordUsage('success', undefined, data);
    return data;
  } catch (err) {
    // Allow AI Assistant chat to continue working directly if /api backend is unavailable and user supplied an API key
    if (
      params.endpoint === '/api/ai/chat' &&
      err instanceof LocalApiSessionError &&
      err.backendUnavailable &&
      activeAiConfig.apiKey?.trim()
    ) {
      try {
        const directRes = await directFetchProviderChat({
          aiConfig: activeAiConfig,
          systemInstruction:
            'Anda adalah CreatorScale, asisten marketing profesional untuk UMKM Indonesia. Jawab dalam bahasa Indonesia yang jelas dan rapi tanpa simbol Markdown.',
          history: Array.isArray(params.body.history)
            ? (params.body.history as Array<{ role: 'user' | 'assistant'; content: string }>)
            : [],
          message: String(params.body.message || ''),
          imageDataUrl: typeof params.body.imageDataUrl === 'string' ? params.body.imageDataUrl : undefined,
        });
        const cleanEnvelope = {
          result: { reply: sanitizeAssistantPlainText(directRes.result.reply) },
          meta: directRes.meta,
        } as unknown as AIResponseEnvelope<T>;
        await recordUsage('success', undefined, cleanEnvelope);
        return cleanEnvelope;
      } catch (directErr) {
        const msg = directErr instanceof Error ? directErr.message : 'Gagal menghubungi AI.';
        await recordUsage('failed', msg);
        throw directErr;
      }
    }

    throw err;
  }
}

// ============================================================================
// Official YouTube Data API v3 & Instagram Graph API
// (Uses server proxy when available; falls back to direct browser HTTPS
// with strictly in-memory session credentials when deployed without /api server)
// ============================================================================

async function requireActiveLocalUid(): Promise<string> {
  const session = await getActiveSession();
  if (!session) {
    throw new IntegrationApiError('Silakan masuk terlebih dahulu untuk mengelola integrasi.', {
      status: 401,
    });
  }
  return session.userId;
}

async function integrationAuthorizedFetch(
  endpoint: string,
  options: {
    method: 'GET' | 'POST';
    body?: Record<string, unknown>;
  }
): Promise<{ res: Response; json: Record<string, unknown> | null }> {
  const session = await resolveAuthSession('');

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: options.method,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: session.authHeaderValue,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    throw new LocalApiSessionError(
      err instanceof Error
        ? `Tidak dapat menghubungi server backend lokal (${err.message}).`
        : 'Tidak dapat menghubungi server backend lokal.',
      { backendUnavailable: true }
    );
  }

  if (res.status === 401) {
    const refreshedHeader = session.usingDemo
      ? `Demo ${await fetchDemoToken(true)}`
      : `Bearer ${await fetchLocalApiToken(session.activeUid, true)}`;
    try {
      res = await fetch(endpoint, {
        method: options.method,
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: refreshedHeader,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch (err) {
      throw new LocalApiSessionError(
        err instanceof Error
          ? `Tidak dapat menghubungi server backend lokal (${err.message}).`
          : 'Tidak dapat menghubungi server backend lokal.',
        { backendUnavailable: true }
      );
    }
  }

  const { json, looksLikeHtml } = await readResponsePayload(res);
  if (res.status === 404 || res.status === 405 || res.status === 501 || looksLikeHtml) {
    throw new LocalApiSessionError(
      `Endpoint ${endpoint} tidak tersedia pada alamat ini (HTTP ${res.status}).`,
      { backendUnavailable: true, status: res.status }
    );
  }
  if (!json && (res.status === 502 || res.status === 503 || res.status === 504)) {
    throw new LocalApiSessionError(
      `Server backend API sementara tidak tersedia (HTTP ${res.status}).`,
      { backendUnavailable: true, status: res.status }
    );
  }

  return { res, json };
}

function extractIntegrationError(
  json: Record<string, unknown> | null,
  status: number,
  fallback: string
): IntegrationApiError {
  const serverErr = typeof json?.error === 'string' && json.error.trim() ? json.error.trim() : '';
  const integration =
    json?.integration && typeof json.integration === 'object'
      ? (json.integration as YouTubeIntegrationStatus | InstagramIntegrationStatus)
      : undefined;
  return new IntegrationApiError(serverErr || `${fallback} (HTTP ${status}).`, {
    status,
    integration,
  });
}

export async function fetchIntegrationsStatus(): Promise<PlatformIntegrationStatusSummary> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/status', {
      method: 'GET',
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal memuat status integrasi platform');
    }
    return json as unknown as PlatformIntegrationStatusSummary;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return directGetAllPlatformStatuses(uid);
    }
    throw err;
  }
}

export async function saveYouTubeConfig(params: {
  apiKey?: string;
  channelId?: string;
}): Promise<YouTubeIntegrationStatus> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/youtube/config', {
      method: 'POST',
      body: {
        apiKey: params.apiKey,
        channelId: params.channelId,
      },
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal menyimpan konfigurasi YouTube');
    }
    return json as unknown as YouTubeIntegrationStatus;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return directSaveYouTubeConfig(uid, params);
    }
    throw err;
  }
}

export async function testYouTubeConnection(params?: {
  apiKey?: string;
  channelId?: string;
}): Promise<{
  ok: boolean;
  integration: YouTubeIntegrationStatus;
  channelPreview?: { channelId: string; channelName: string };
}> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/youtube/test', {
      method: 'POST',
      body: {
        apiKey: params?.apiKey,
        channelId: params?.channelId,
      },
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Uji koneksi YouTube Data API gagal');
    }
    return json as unknown as {
      ok: boolean;
      integration: YouTubeIntegrationStatus;
      channelPreview?: { channelId: string; channelName: string };
    };
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return await directTestYouTubeConnection(uid, params);
    }
    throw err;
  }
}

export async function disconnectYouTubeIntegration(): Promise<YouTubeIntegrationStatus> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/youtube/disconnect', {
      method: 'POST',
      body: {},
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal memutus koneksi YouTube');
    }
    return json as unknown as YouTubeIntegrationStatus;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return directDisconnectYouTube(uid);
    }
    throw err;
  }
}

export async function syncYouTubeAnalytics(params?: {
  channelId?: string;
  maxVideos?: number;
}): Promise<{
  analytics: YouTubeAnalyticsData;
  integration: YouTubeIntegrationStatus;
}> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/youtube/sync', {
      method: 'POST',
      body: {
        channelId: params?.channelId,
        maxVideos: params?.maxVideos ?? 24,
      },
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal menyinkronkan analitik YouTube');
    }
    return json as unknown as {
      analytics: YouTubeAnalyticsData;
      integration: YouTubeIntegrationStatus;
    };
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return await directSyncYouTubeAnalytics(uid, params);
    }
    throw err;
  }
}

export async function saveInstagramConfig(params: {
  accessToken?: string;
  igUserId?: string;
}): Promise<InstagramIntegrationStatus> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/instagram/config', {
      method: 'POST',
      body: {
        accessToken: params.accessToken,
        igUserId: params.igUserId,
      },
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal menyimpan konfigurasi Instagram');
    }
    return json as unknown as InstagramIntegrationStatus;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return directSaveInstagramConfig(uid, params);
    }
    throw err;
  }
}

export async function testInstagramConnection(params?: {
  accessToken?: string;
  igUserId?: string;
}): Promise<{
  ok: boolean;
  integration: InstagramIntegrationStatus;
  profilePreview?: { username: string; name: string; igUserId: string };
}> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/instagram/test', {
      method: 'POST',
      body: {
        accessToken: params?.accessToken,
        igUserId: params?.igUserId,
      },
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Uji koneksi Instagram Graph API gagal');
    }
    return json as unknown as {
      ok: boolean;
      integration: InstagramIntegrationStatus;
      profilePreview?: { username: string; name: string; igUserId: string };
    };
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return await directTestInstagramConnection(uid, params);
    }
    throw err;
  }
}

export async function disconnectInstagramIntegration(): Promise<InstagramIntegrationStatus> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/instagram/disconnect', {
      method: 'POST',
      body: {},
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal memutus koneksi Instagram');
    }
    return json as unknown as InstagramIntegrationStatus;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return directDisconnectInstagram(uid);
    }
    throw err;
  }
}

export async function syncInstagramAnalytics(params?: {
  days?: number;
}): Promise<{
  analytics: InstagramAnalyticsData;
  integration: InstagramIntegrationStatus;
}> {
  try {
    const { res, json } = await integrationAuthorizedFetch('/api/integrations/instagram/sync', {
      method: 'POST',
      body: {
        days: params?.days ?? 30,
      },
    });
    if (!res.ok) {
      throw extractIntegrationError(json, res.status, 'Gagal menyinkronkan analitik Instagram');
    }
    return json as unknown as {
      analytics: InstagramAnalyticsData;
      integration: InstagramIntegrationStatus;
    };
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      const uid = await requireActiveLocalUid();
      return await directSyncInstagramAnalytics(uid, params);
    }
    throw err;
  }
}
