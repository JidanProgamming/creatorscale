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
  ComposioConnectionItem,
  ComposioStatusInfo,
  ComposioToolkitSlug,
  Product,
  SocialChannel,
  SocialChannelAnalysisOutput,
} from '../types/marketscale';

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

  constructor(message: string, opts: { backendUnavailable: boolean; status?: number }) {
    super(message);
    this.name = 'LocalApiSessionError';
    this.backendUnavailable = opts.backendUnavailable;
    this.status = opts.status;
  }
}

class ComposioCorsError extends Error {
  corsBlocked = true;

  constructor(message: string) {
    super(message);
    this.name = 'ComposioCorsError';
  }
}

// Short-lived API tokens held strictly in JS memory (never localStorage)
let cachedDemoToken: { baseUrl: string; token: string; expiresAtMs: number } | null = null;
let cachedLocalToken: { baseUrl: string; uid: string; token: string; expiresAtMs: number } | null = null;

export function clearApiClientTokenCache(): void {
  cachedDemoToken = null;
  cachedLocalToken = null;
}

function isLocalhostBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

export function validateBackendBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL Server Backend tidak valid. Contoh: https://backend-anda.run.app');
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error(
      'URL Server Backend harus menggunakan https:// (atau http://localhost / http://127.0.0.1 untuk pengembangan lokal).'
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL Server Backend tidak boleh menyertakan kredensial.');
  }
  return parsed.origin;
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
          { backendUnavailable: true, status: res.status }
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
        if (!err.backendUnavailable || attempt >= retryDelaysMs.length) {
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

const COMPOSIO_KEY_STORAGE_PREFIX = 'creatorscale_composio_key_v1_';
const COMPOSIO_USER_ID_STORAGE_PREFIX = 'creatorscale_composio_user_id_v1_';
const COMPOSIO_BACKEND_URL_STORAGE_PREFIX = 'creatorscale_composio_backend_url_v1_';
const COMPOSIO_DIRECT_BASE_URL = 'https://backend.composio.dev/api/v3.1';

export function loadStoredComposioApiKey(uid?: string): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${COMPOSIO_KEY_STORAGE_PREFIX}${uid}`) || '';
  } catch {
    return '';
  }
}

export function saveStoredComposioApiKey(uid: string, apiKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      window.localStorage.setItem(`${COMPOSIO_KEY_STORAGE_PREFIX}${uid}`, trimmed);
    } else {
      window.localStorage.removeItem(`${COMPOSIO_KEY_STORAGE_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadStoredComposioUserId(uid?: string): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${COMPOSIO_USER_ID_STORAGE_PREFIX}${uid}`) || '';
  } catch {
    return '';
  }
}

export function saveStoredComposioUserId(uid: string, composioUserId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = composioUserId.trim();
    if (trimmed) {
      window.localStorage.setItem(`${COMPOSIO_USER_ID_STORAGE_PREFIX}${uid}`, trimmed);
    } else {
      window.localStorage.removeItem(`${COMPOSIO_USER_ID_STORAGE_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadStoredComposioBackendUrl(uid?: string): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    const stored = window.localStorage.getItem(`${COMPOSIO_BACKEND_URL_STORAGE_PREFIX}${uid}`) || '';
    return stored ? validateBackendBaseUrl(stored) : '';
  } catch {
    return '';
  }
}

export function saveStoredComposioBackendUrl(uid: string, rawUrl: string): string {
  const normalized = validateBackendBaseUrl(rawUrl);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(`${COMPOSIO_BACKEND_URL_STORAGE_PREFIX}${uid}`, normalized);
      } else {
        window.localStorage.removeItem(`${COMPOSIO_BACKEND_URL_STORAGE_PREFIX}${uid}`);
      }
    } catch {
      // ignore storage errors
    }
  }
  clearApiClientTokenCache();
  return normalized;
}

function validateClientComposioUserId(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z0-9._@:-]{1,128}$/.test(trimmed)) {
    throw new Error(
      'Format COMPOSIO_USER_ID tidak valid. Gunakan 1-128 karakter (huruf, angka, titik, garis bawah, strip, @, atau titik dua).'
    );
  }
  return trimmed;
}

async function resolveEffectiveComposioUserId(customUserId?: string): Promise<string> {
  const validatedCustom = validateClientComposioUserId(customUserId);
  if (validatedCustom) return validatedCustom;
  const session = await getActiveSession();
  return session?.userId || 'default';
}

async function resolveComposioBackendBaseUrl(overrideUrl?: string): Promise<string> {
  if (overrideUrl !== undefined) {
    return validateBackendBaseUrl(overrideUrl);
  }
  const session = await getActiveSession();
  return loadStoredComposioBackendUrl(session?.userId);
}

async function composioAuthorizedFetch(
  endpoint: string,
  options: {
    method: 'GET' | 'POST' | 'DELETE';
    body?: Record<string, unknown>;
    customApiKey?: string;
    customUserId?: string;
    customBackendUrl?: string;
  }
): Promise<{ res: Response; json: Record<string, unknown> | null }> {
  const backendBaseUrl = await resolveComposioBackendBaseUrl(options.customBackendUrl);
  const session = await resolveAuthSession(backendBaseUrl);
  const targetUrl = backendBaseUrl ? `${backendBaseUrl}${endpoint}` : endpoint;
  const buildHeaders = (authHeader: string) => {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: authHeader,
    };
    if (options.customApiKey?.trim()) {
      h['x-composio-api-key'] = options.customApiKey.trim();
    }
    if (options.customUserId?.trim()) {
      h['x-composio-user-id'] = options.customUserId.trim();
    }
    return h;
  };

  let res: Response;
  try {
    res = await fetch(targetUrl, {
      method: options.method,
      credentials: backendBaseUrl ? 'omit' : 'same-origin',
      headers: buildHeaders(session.authHeaderValue),
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    throw new LocalApiSessionError(
      err instanceof Error ? err.message : 'Server API lokal tidak dapat dihubungi.',
      { backendUnavailable: true }
    );
  }

  if (res.status === 401) {
    const refreshedHeader = session.usingDemo
      ? `Demo ${await fetchDemoToken(true, backendBaseUrl)}`
      : `Bearer ${await fetchLocalApiToken(session.activeUid, true, backendBaseUrl)}`;
    res = await fetch(targetUrl, {
      method: options.method,
      credentials: backendBaseUrl ? 'omit' : 'same-origin',
      headers: buildHeaders(refreshedHeader),
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  }

  const { json, looksLikeHtml } = await readResponsePayload(res);
  if (res.status === 404 || res.status === 405 || res.status === 501 || looksLikeHtml) {
    throw new LocalApiSessionError(
      `Endpoint ${endpoint} tidak tersedia (HTTP ${res.status}).`,
      { backendUnavailable: true, status: res.status }
    );
  }

  return { res, json };
}

function extractComposioErrorText(data: Record<string, unknown>, fallback: string): string {
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (typeof data.error === 'string' && data.error.trim()) return data.error;
  if (data.error && typeof data.error === 'object' && 'message' in data.error) {
    const msg = (data.error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function getDirectComposioCorsBlockedMessage(): string {
  return 'Server API lokal (/api) tidak aktif pada alamat hosting ini (HTTP 404), dan server Composio memblokir permintaan browser langsung (CORS preflight) pada domain HTTPS publik. Jalankan/deploy ulang dengan server backend Node (`npm start` / `node server.ts`), atau masukkan URL Server Backend `/api` Anda di bawah.';
}

async function directComposioFetch<T>(
  path: string,
  apiKey: string,
  init?: RequestInit
): Promise<{ status: number; ok: boolean; data: T }> {
  try {
    const res = await fetch(`${COMPOSIO_DIRECT_BASE_URL}${path}`, {
      ...init,
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init?.headers || {}),
      },
    });
    const raw = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      parsed = { raw };
    }
    return { status: res.status, ok: res.ok, data: parsed as T };
  } catch (err) {
    if (err instanceof TypeError) {
      if (!isLocalhostBrowser()) {
        throw new ComposioCorsError(getDirectComposioCorsBlockedMessage());
      }
      throw new Error(
        'Gagal terhubung ke server Composio dari localhost. Periksa koneksi internet Anda.'
      );
    }
    throw err;
  }
}

function normalizeClientConnectedAccount(raw: Record<string, unknown>): ComposioConnectionItem {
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

async function directGetComposioStatus(
  customApiKey?: string,
  customUserId?: string
): Promise<ComposioStatusInfo> {
  const effectiveUserId = await resolveEffectiveComposioUserId(customUserId);
  const apiKey = (customApiKey || '').trim();
  const isPublicHttps = !isLocalhostBrowser();

  if (!apiKey) {
    return {
      configured: false,
      source: 'none',
      reachable: false,
      effectiveUserId,
      backendUnavailable: true,
      corsBlocked: isPublicHttps,
      message: isPublicHttps
        ? 'Server API lokal (/api) tidak tersedia pada alamat ini (HTTP 404). Untuk menghubungkan Composio dari domain publik, deploy dengan backend Node (`node server.ts` / `npm start`) atau masukkan URL Server Backend `/api` Anda di bawah, lalu isi COMPOSIO_API_KEY dan COMPOSIO_USER_ID.'
        : 'Masukkan COMPOSIO_API_KEY dan COMPOSIO_USER_ID Anda di bawah untuk menghubungkan YouTube, Instagram, dan Google Sheets.',
    };
  }

  try {
    const res = await directComposioFetch<Record<string, unknown>>('/auth_configs?limit=1', apiKey, {
      method: 'GET',
    });
    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        source: 'custom-key',
        reachable: false,
        effectiveUserId,
        backendUnavailable: true,
        corsBlocked: false,
        message: 'COMPOSIO_API_KEY tidak valid atau ditolak. Periksa kembali Project API Key Anda.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        source: 'custom-key',
        reachable: false,
        effectiveUserId,
        backendUnavailable: true,
        corsBlocked: false,
        message: extractComposioErrorText(res.data, `Server Composio mengembalikan HTTP ${res.status}.`),
      };
    }
    return {
      configured: true,
      source: 'custom-key',
      reachable: true,
      effectiveUserId,
      backendUnavailable: true,
      corsBlocked: false,
      message: `Terhubung langsung ke Composio API v3.1 (User ID: ${effectiveUserId}).`,
    };
  } catch (err) {
    const corsBlocked = err instanceof ComposioCorsError;
    return {
      configured: true,
      source: 'custom-key',
      reachable: false,
      effectiveUserId,
      backendUnavailable: true,
      corsBlocked,
      message: err instanceof Error ? err.message : 'Gagal memverifikasi koneksi Composio.',
    };
  }
}

async function directListComposioConnections(
  customApiKey?: string,
  customUserId?: string
): Promise<ComposioConnectionItem[]> {
  const apiKey = (customApiKey || '').trim();
  if (!apiKey) return [];
  const targetUserId = await resolveEffectiveComposioUserId(customUserId);

  const res = await directComposioFetch<{ items?: Array<Record<string, unknown>> } & Record<string, unknown>>(
    `/connected_accounts?user_ids=${encodeURIComponent(targetUserId)}&limit=50`,
    apiKey,
    { method: 'GET' }
  );

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('COMPOSIO_API_KEY tidak valid atau tidak memiliki izin.');
    }
    throw new Error(
      extractComposioErrorText(res.data, 'Gagal mengambil daftar akun terhubung dari Composio.')
    );
  }

  const items = Array.isArray(res.data.items)
    ? res.data.items
    : Array.isArray(res.data)
    ? (res.data as unknown as Array<Record<string, unknown>>)
    : [];

  return items
    .map(normalizeClientConnectedAccount)
    .filter((item) => item.id && (!item.userId || item.userId === targetUserId));
}

async function directCreateComposioConnectLink(params: {
  toolkitSlug: ComposioToolkitSlug;
  authConfigId?: string;
  callbackUrl?: string;
  customApiKey?: string;
  customUserId?: string;
}): Promise<{ redirectUrl: string; linkId: string; authConfigId: string; toolkitSlug: string }> {
  const apiKey = (params.customApiKey || '').trim();
  if (!apiKey) {
    throw new Error('Masukkan COMPOSIO_API_KEY terlebih dahulu.');
  }

  const targetUserId = await resolveEffectiveComposioUserId(params.customUserId);
  let authConfigId = (params.authConfigId || '').trim();

  if (!authConfigId) {
    const lookupRes = await directComposioFetch<
      { items?: Array<{ id?: string; status?: string; toolkit?: { slug?: string } }> } & Record<string, unknown>
    >(`/auth_configs?toolkit_slug=${encodeURIComponent(params.toolkitSlug)}`, apiKey, {
      method: 'GET',
    });

    if (!lookupRes.ok) {
      if (lookupRes.status === 401 || lookupRes.status === 403) {
        throw new Error('COMPOSIO_API_KEY tidak valid.');
      }
      throw new Error(
        extractComposioErrorText(lookupRes.data, `Gagal memeriksa auth config ${params.toolkitSlug} di Composio.`)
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
      const toolkitNames: Record<ComposioToolkitSlug, string> = {
        youtube: 'YouTube Managed Auth',
        instagram: 'Instagram Managed Auth',
        googlesheets: 'Google Sheets Managed Auth',
        notion: 'Notion Managed Auth',
      };
      const createRes = await directComposioFetch<
        { id?: string; auth_config?: { id?: string } } & Record<string, unknown>
      >('/auth_configs', apiKey, {
        method: 'POST',
        body: JSON.stringify({
          toolkit: { slug: params.toolkitSlug },
          auth_config: {
            type: 'use_composio_managed_auth',
            name: `CreatorScale ${toolkitNames[params.toolkitSlug]}`,
          },
        }),
      });

      if (!createRes.ok) {
        throw new Error(
          extractComposioErrorText(
            createRes.data,
            `Toolkit ${params.toolkitSlug} memerlukan Auth Config di dashboard Composio (atau masukkan Auth Config ID ac_... Anda).`
          )
        );
      }

      authConfigId = String(createRes.data.id || createRes.data.auth_config?.id || '');
    }
  }

  if (!authConfigId) {
    throw new Error(`Auth Config ID untuk ${params.toolkitSlug} tidak ditemukan.`);
  }

  const linkBody: Record<string, unknown> = {
    auth_config_id: authConfigId,
    user_id: targetUserId,
  };
  if (params.callbackUrl && /^https:\/\//i.test(params.callbackUrl)) {
    linkBody.callback_url = params.callbackUrl;
  }

  const linkRes = await directComposioFetch<
    { id?: string; redirect_url?: string } & Record<string, unknown>
  >('/connected_accounts/link', apiKey, {
    method: 'POST',
    body: JSON.stringify(linkBody),
  });

  if (!linkRes.ok || !linkRes.data.redirect_url) {
    throw new Error(
      extractComposioErrorText(linkRes.data, `Gagal membuat tautan otorisasi Composio untuk ${params.toolkitSlug}.`)
    );
  }

  return {
    redirectUrl: String(linkRes.data.redirect_url),
    linkId: String(linkRes.data.id || ''),
    authConfigId,
    toolkitSlug: params.toolkitSlug,
  };
}

async function directRemoveComposioConnection(
  connectionId: string,
  customApiKey?: string,
  customUserId?: string
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(connectionId)) {
    throw new Error('ID koneksi Composio tidak valid.');
  }
  const apiKey = (customApiKey || '').trim();
  if (!apiKey) {
    throw new Error('COMPOSIO_API_KEY belum tersedia.');
  }
  const conns = await directListComposioConnections(apiKey, customUserId);
  if (!conns.some((c) => c.id === connectionId)) {
    throw new Error('Koneksi Composio tidak ditemukan pada User ID ini.');
  }

  const delRes = await directComposioFetch<Record<string, unknown>>(
    `/connected_accounts/${encodeURIComponent(connectionId)}?revoke_on_delete=true`,
    apiKey,
    { method: 'DELETE' }
  );
  if (!delRes.ok) {
    throw new Error(extractComposioErrorText(delRes.data, 'Gagal memutus koneksi akun di Composio.'));
  }
}

function collectDirectSyncedItems(
  obj: unknown,
  topicsOut: string[],
  captionsOut: string[],
  imagesOut: string[],
  depth = 0
): void {
  if (depth > 6 || !obj) return;
  if (Array.isArray(obj)) {
    for (const item of obj.slice(0, 20)) {
      collectDirectSyncedItems(item, topicsOut, captionsOut, imagesOut, depth + 1);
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
      collectDirectSyncedItems(val, topicsOut, captionsOut, imagesOut, depth + 1);
    }
  }
}

async function directSyncComposioChannelAnalysis(params: {
  connectedAccountId: string;
  toolkitSlug: 'youtube' | 'instagram';
  channelUrl?: string;
  business?: BusinessProfile | null;
  product?: Product | null;
  aiConfig: RuntimeAIConfigPayload;
  customApiKey?: string;
  customUserId?: string;
}): Promise<AIResponseEnvelope<SocialChannelAnalysisOutput>> {
  const apiKey = (params.customApiKey || '').trim();
  if (!apiKey) {
    throw new Error('COMPOSIO_API_KEY belum tersedia.');
  }
  if (!params.aiConfig.apiKey?.trim()) {
    throw new Error(
      'Server API lokal tidak aktif. Untuk analisis otomatis di mode browser langsung, masukkan juga API Key AI Anda di menu Settings.'
    );
  }

  const targetUserId = await resolveEffectiveComposioUserId(params.customUserId);
  const conns = await directListComposioConnections(apiKey, targetUserId);
  const targetConn = conns.find((c) => c.id === params.connectedAccountId);
  if (!targetConn) {
    throw new Error('Akun Composio tidak ditemukan pada User ID ini.');
  }

  const toolsRes = await directComposioFetch<{ items?: Array<{ slug?: string; name?: string }> }>(
    `/tools?toolkit_slug=${encodeURIComponent(params.toolkitSlug)}&limit=60`,
    apiKey,
    { method: 'GET' }
  );
  const availableTools =
    toolsRes.ok && Array.isArray(toolsRes.data.items)
      ? toolsRes.data.items.map((t) => String(t.slug || t.name || '').trim()).filter(Boolean)
      : [];

  const execTool = async (toolSlug: string, args: Record<string, unknown>) => {
    const r = await directComposioFetch<{ data?: Record<string, unknown> } & Record<string, unknown>>(
      `/tools/execute/${encodeURIComponent(toolSlug)}`,
      apiKey,
      {
        method: 'POST',
        body: JSON.stringify({
          connected_account_id: params.connectedAccountId,
          user_id: targetUserId,
          arguments: args,
        }),
      }
    );
    return r.ok ? (r.data.data as Record<string, unknown>) || r.data : null;
  };

  const topics: string[] = [];
  const captions: string[] = [];
  const mediaUrls: string[] = [];
  let channelNameHint = targetConn.accountLabel || '';
  let resolvedUrl = (params.channelUrl || '').trim();

  if (params.toolkitSlug === 'youtube') {
    const chTool =
      availableTools.find((t) => /GET_CHANNEL|LIST_CHANNELS|CHANNEL_INFO|MY_CHANNEL/i.test(t)) ||
      'YOUTUBE_GET_CHANNEL_INFO';
    const vidTool =
      availableTools.find((t) => /LIST_VIDEOS|CHANNEL_VIDEOS|LIST_ACTIVITIES|SEARCH/i.test(t)) ||
      'YOUTUBE_LIST_CHANNEL_VIDEOS';

    const chData = await execTool(chTool, { mine: true, part: 'snippet,statistics' });
    if (chData) {
      collectDirectSyncedItems(chData, topics, captions, mediaUrls);
      const rawJson = JSON.stringify(chData);
      const handleMatch = /"customUrl":"(@[^"]+)"/.exec(rawJson);
      const titleMatch = /"title":"([^"]{2,100})"/.exec(rawJson);
      if (titleMatch?.[1]) channelNameHint = titleMatch[1];
      if (!resolvedUrl && handleMatch?.[1]) resolvedUrl = `https://www.youtube.com/${handleMatch[1]}`;
    }
    const vidData = await execTool(vidTool, { mine: true, maxResults: 10, part: 'snippet' });
    if (vidData) collectDirectSyncedItems(vidData, topics, captions, mediaUrls);
    if (!resolvedUrl) resolvedUrl = 'https://www.youtube.com/';
  } else {
    const profTool =
      availableTools.find((t) => /GET_USER_INFO|GET_PROFILE|USER_DETAILS|ME/i.test(t)) ||
      'INSTAGRAM_GET_USER_INFO';
    const mediaTool =
      availableTools.find((t) => /GET_USER_MEDIA|LIST_MEDIA|GET_MEDIA/i.test(t)) ||
      'INSTAGRAM_GET_USER_MEDIA';

    const profData = await execTool(profTool, {});
    if (profData) {
      const rawJson = JSON.stringify(profData);
      const userMatch = /"username":"([^"]{2,60})"/.exec(rawJson);
      const nameMatch = /"name":"([^"]{2,100})"/.exec(rawJson);
      if (nameMatch?.[1]) channelNameHint = nameMatch[1];
      else if (userMatch?.[1]) channelNameHint = `@${userMatch[1]}`;
      if (!resolvedUrl && userMatch?.[1]) resolvedUrl = `https://www.instagram.com/${userMatch[1]}/`;
    }
    const mediaData = await execTool(mediaTool, { limit: 10 });
    if (mediaData) collectDirectSyncedItems(mediaData, topics, captions, mediaUrls);
    if (!resolvedUrl) resolvedUrl = 'https://www.instagram.com/';
  }

  const prompt = `Analisis akun/channel ${params.toolkitSlug.toUpperCase()} berikut dalam Bahasa Indonesia dan kembalikan HANYA JSON valid sesuai struktur:
{
  "channelName": "string",
  "handle": "string",
  "niche": "string",
  "subNiche": "string",
  "summary": "string",
  "videoTopics": ["string"],
  "languageStyle": "string",
  "carouselAnalysis": "string",
  "visualStyle": "string",
  "targetAudience": "string",
  "contentPillars": ["string"],
  "hookPatterns": ["string"],
  "ctaPatterns": ["string"],
  "recentTopicsObserved": ["string"]
}

URL: ${resolvedUrl}
Nama Channel Hint: ${channelNameHint || '-'}
Bisnis Pengguna: ${params.business?.businessName || '-'}
Produk Pengguna: ${params.product?.name || '-'}
Topik Teramati: ${topics.join('; ') || '-'}
Sampel Caption: ${captions.join('\n') || '-'}`;

  const chatRes = await directFetchProviderChat({
    aiConfig: params.aiConfig,
    systemInstruction:
      'Anda adalah ahli strategi konten YouTube & Instagram. Jawab HANYA dengan satu objek JSON valid tanpa teks tambahan.',
    history: [],
    message: prompt,
  });

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(chatRes.result.reply);
  const candidate = (fenced ? fenced[1] : chatRes.result.reply).trim();
  const parsed = JSON.parse(candidate.slice(candidate.indexOf('{'), candidate.lastIndexOf('}') + 1)) as Partial<SocialChannelAnalysisOutput>;

  return {
    result: {
      platform: params.toolkitSlug,
      url: resolvedUrl,
      channelName: parsed.channelName || channelNameHint || `Channel ${params.toolkitSlug}`,
      handle: parsed.handle || '',
      niche: parsed.niche || 'Konten Kreator & Bisnis',
      subNiche: parsed.subNiche || '',
      summary: parsed.summary || 'Analisis channel berhasil disinkronkan dari Composio.',
      videoTopics: Array.isArray(parsed.videoTopics) ? parsed.videoTopics : topics.slice(0, 6),
      languageStyle: parsed.languageStyle || 'Santai, informatif, dan persuasif',
      carouselAnalysis: parsed.carouselAnalysis || '',
      visualStyle: parsed.visualStyle || '',
      targetAudience: parsed.targetAudience || '',
      contentPillars: Array.isArray(parsed.contentPillars) ? parsed.contentPillars : [],
      hookPatterns: Array.isArray(parsed.hookPatterns) ? parsed.hookPatterns : [],
      ctaPatterns: Array.isArray(parsed.ctaPatterns) ? parsed.ctaPatterns : [],
      recentTopicsObserved: Array.isArray(parsed.recentTopicsObserved) ? parsed.recentTopicsObserved : topics.slice(0, 6),
      sourceMethod: 'composio-sync',
    },
    meta: chatRes.meta,
  };
}

export async function fetchComposioStatus(
  customApiKey?: string,
  customUserId?: string,
  customBackendUrl?: string
): Promise<ComposioStatusInfo> {
  const effectiveBackendUrl = await resolveComposioBackendBaseUrl(customBackendUrl);
  try {
    const { res, json } = await composioAuthorizedFetch('/api/composio/status', {
      method: 'GET',
      customApiKey,
      customUserId,
      customBackendUrl: effectiveBackendUrl,
    });
    const payload = (json || {}) as Partial<ComposioStatusInfo> & { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || `Gagal memeriksa status Composio (HTTP ${res.status}).`);
    }
    return payload as ComposioStatusInfo;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      if (effectiveBackendUrl) {
        const effectiveUserId = await resolveEffectiveComposioUserId(customUserId);
        return {
          configured: Boolean((customApiKey || '').trim()),
          source: (customApiKey || '').trim() ? 'custom-key' : 'none',
          reachable: false,
          effectiveUserId,
          backendUnavailable: true,
          corsBlocked: !isLocalhostBrowser(),
          message: `Server Backend ${effectiveBackendUrl} tidak merespons atau memblokir origin ini. Pastikan server node server.ts aktif dan menambahkan origin website ini ke CORS_ALLOWED_ORIGINS.`,
        };
      }
      return await directGetComposioStatus(customApiKey, customUserId);
    }
    throw err;
  }
}

export async function fetchComposioConnections(
  customApiKey?: string,
  customUserId?: string,
  customBackendUrl?: string
): Promise<ComposioConnectionItem[]> {
  try {
    const { res, json } = await composioAuthorizedFetch('/api/composio/connections', {
      method: 'GET',
      customApiKey,
      customUserId,
      customBackendUrl,
    });
    const payload = (json || {}) as {
      connections?: ComposioConnectionItem[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(payload.error || `Gagal memuat daftar koneksi Composio (HTTP ${res.status}).`);
    }
    return payload.connections || [];
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      return await directListComposioConnections(customApiKey, customUserId);
    }
    throw err;
  }
}

export async function initiateComposioConnect(params: {
  toolkitSlug: ComposioToolkitSlug;
  authConfigId?: string;
  callbackUrl?: string;
  customApiKey?: string;
  customUserId?: string;
  customBackendUrl?: string;
}): Promise<{ redirectUrl: string; linkId: string; authConfigId: string; toolkitSlug: string }> {
  try {
    const { res, json } = await composioAuthorizedFetch('/api/composio/connect', {
      method: 'POST',
      body: {
        toolkitSlug: params.toolkitSlug,
        authConfigId: params.authConfigId,
        callbackUrl: params.callbackUrl,
        composioUserId: params.customUserId,
      },
      customApiKey: params.customApiKey,
      customUserId: params.customUserId,
      customBackendUrl: params.customBackendUrl,
    });
    const payload = (json || {}) as {
      redirectUrl?: string;
      linkId?: string;
      authConfigId?: string;
      toolkitSlug?: string;
      error?: string;
    };
    if (!res.ok || !payload.redirectUrl) {
      throw new Error(payload.error || `Gagal membuat tautan koneksi Composio (HTTP ${res.status}).`);
    }
    return {
      redirectUrl: payload.redirectUrl,
      linkId: payload.linkId || '',
      authConfigId: payload.authConfigId || '',
      toolkitSlug: payload.toolkitSlug || params.toolkitSlug,
    };
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      return await directCreateComposioConnectLink(params);
    }
    throw err;
  }
}

export async function removeComposioConnection(
  connectionId: string,
  customApiKey?: string,
  customUserId?: string,
  customBackendUrl?: string
): Promise<void> {
  try {
    const { res, json } = await composioAuthorizedFetch(
      `/api/composio/connections/${encodeURIComponent(connectionId)}`,
      {
        method: 'DELETE',
        customApiKey,
        customUserId,
        customBackendUrl,
      }
    );
    const payload = (json || {}) as { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || `Gagal memutus akun Composio (HTTP ${res.status}).`);
    }
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      await directRemoveComposioConnection(connectionId, customApiKey, customUserId);
      return;
    }
    throw err;
  }
}

export async function syncComposioChannelAnalysis(params: {
  connectedAccountId: string;
  toolkitSlug: 'youtube' | 'instagram';
  channelUrl?: string;
  business?: BusinessProfile | null;
  product?: Product | null;
  aiConfig?: RuntimeAIConfigPayload;
  customApiKey?: string;
  customUserId?: string;
  customBackendUrl?: string;
}): Promise<AIResponseEnvelope<SocialChannelAnalysisOutput>> {
  const session = await getActiveSession();
  if (!session) {
    throw new Error('Silakan masuk terlebih dahulu untuk menyinkronkan data channel.');
  }
  const activeAiConfig = params.aiConfig || getActiveRuntimeAIConfig(session.userId);

  try {
    const { res, json } = await composioAuthorizedFetch('/api/composio/sync-channel', {
      method: 'POST',
      body: {
        connectedAccountId: params.connectedAccountId,
        toolkitSlug: params.toolkitSlug,
        channelUrl: params.channelUrl,
        composioUserId: params.customUserId,
        business: toBusinessPayload(params.business),
        product: toProductPayload(params.product),
        aiConfig: activeAiConfig,
        model: activeAiConfig.model,
      },
      customApiKey: params.customApiKey,
      customUserId: params.customUserId,
      customBackendUrl: params.customBackendUrl,
    });
    const payload = (json || {}) as unknown as AIResponseEnvelope<SocialChannelAnalysisOutput> & {
      error?: string;
    };
    if (!res.ok) {
      throw new Error(payload.error || `Gagal menyinkronkan data channel dari Composio (HTTP ${res.status}).`);
    }
    return payload;
  } catch (err) {
    if (err instanceof LocalApiSessionError && err.backendUnavailable) {
      return await directSyncComposioChannelAnalysis({
        connectedAccountId: params.connectedAccountId,
        toolkitSlug: params.toolkitSlug,
        channelUrl: params.channelUrl,
        business: params.business,
        product: params.product,
        aiConfig: activeAiConfig,
        customApiKey: params.customApiKey,
        customUserId: params.customUserId,
      });
    }
    throw err;
  }
}
