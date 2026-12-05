import { DEMO_UID } from './demoData';
import { recordGenerationAndUsage } from '../services/dataService';
import { getActiveSession } from '../services/sessionService';
import { getActiveRuntimeAIConfig, RuntimeAIConfigPayload } from './aiProviders';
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

// Short-lived API tokens held strictly in JS memory (never localStorage)
let cachedDemoToken: { token: string; expiresAtMs: number } | null = null;
let cachedLocalToken: { uid: string; token: string; expiresAtMs: number } | null = null;

export function clearApiClientTokenCache(): void {
  cachedDemoToken = null;
  cachedLocalToken = null;
}

async function fetchDemoToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedDemoToken && cachedDemoToken.expiresAtMs - 60_000 > now) {
    return cachedDemoToken.token;
  }
  const res = await fetch('/api/auth/demo-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; expiresInSec?: number; error?: string };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Gagal memulai sesi AI akun demo.');
  }
  cachedDemoToken = {
    token: data.token,
    expiresAtMs: now + (data.expiresInSec || 7200) * 1000,
  };
  return data.token;
}

async function fetchLocalApiToken(uid: string, forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedLocalToken &&
    cachedLocalToken.uid === uid &&
    cachedLocalToken.expiresAtMs - 60_000 > now
  ) {
    return cachedLocalToken.token;
  }
  const res = await fetch('/api/auth/local-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: uid }),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; expiresInSec?: number; error?: string };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Gagal memulai sesi API lokal.');
  }
  cachedLocalToken = {
    uid,
    token: data.token,
    expiresAtMs: now + (data.expiresInSec || 7200) * 1000,
  };
  return data.token;
}

async function resolveAuthSession(): Promise<{
  activeUid: string;
  usingDemo: boolean;
  authHeaderValue: string;
}> {
  const session = await getActiveSession();
  if (!session) {
    throw new Error('Silakan masuk terlebih dahulu untuk menggunakan AI.');
  }

  const activeUid = session.userId;
  if (activeUid === DEMO_UID) {
    const demoToken = await fetchDemoToken();
    return { activeUid, usingDemo: true, authHeaderValue: `Demo ${demoToken}` };
  }

  const localToken = await fetchLocalApiToken(activeUid);
  return { activeUid, usingDemo: false, authHeaderValue: `Bearer ${localToken}` };
}

async function postAuthorizedJson(
  endpoint: string,
  body: Record<string, unknown>,
  session: { activeUid: string; usingDemo: boolean; authHeaderValue: string }
): Promise<Response> {
  let res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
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
      headers: {
        'Content-Type': 'application/json',
        Authorization: refreshedHeader,
      },
      body: JSON.stringify(body),
    });
  }

  return res;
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
  const session = await resolveAuthSession();
  const res = await postAuthorizedJson(
    '/api/ai/test-connection',
    {
      aiConfig,
      model: aiConfig.model,
    },
    session
  );

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || 'Koneksi ke provider AI gagal. Periksa Base URL, Model AI Chat, dan API Key.');
  }
  return payload as AIResponseEnvelope<{ reply: string }>;
}

export async function fetchProviderModels(
  aiConfig: RuntimeAIConfigPayload
): Promise<string[]> {
  const session = await resolveAuthSession();
  const res = await postAuthorizedJson(
    '/api/ai/models',
    { aiConfig },
    session
  );

  const payload = (await res.json().catch(() => ({}))) as { models?: string[]; error?: string };
  if (!res.ok) {
    throw new Error(payload?.error || 'Gagal memuat daftar model dari provider.');
  }
  return Array.isArray(payload.models) ? payload.models : [];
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
  const session = await resolveAuthSession();
  const activeAiConfig = params.aiConfig || getActiveRuntimeAIConfig(session.activeUid);
  const requestBody: Record<string, unknown> = {
    ...params.body,
    aiConfig: activeAiConfig,
    model: activeAiConfig.model || params.body.model,
  };

  const res = await postAuthorizedJson(params.endpoint, requestBody, session);

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = payload?.error || 'Konten gagal dibuat. Data yang Anda masukkan tetap tersimpan.';
    if (!params.skipHistory) {
      await recordGenerationAndUsage({
        uid: session.activeUid,
        businessId: params.businessId || '',
        productId: params.productId || '',
        toolType: params.toolType,
        platform: params.platform,
        title: params.title,
        inputSummary: params.inputSummary,
        outputData: { error: errMsg },
        model: String(activeAiConfig.model || params.body.model || 'gemini-4-hydrogen'),
        provider: activeAiConfig.provider || 'google-gemini',
        tokensInput: 0,
        tokensOutput: 0,
        durationMs: 0,
        status: 'failed',
        errorMessage: errMsg,
      }).catch(() => {});
    }
    throw new Error(errMsg);
  }

  const data = payload as AIResponseEnvelope<T>;
  if (!params.skipHistory) {
    await recordGenerationAndUsage({
      uid: session.activeUid,
      businessId: params.businessId || '',
      productId: params.productId || '',
      toolType: params.toolType,
      platform: params.platform,
      title: params.title,
      inputSummary: params.inputSummary,
      outputData: (data.result as Record<string, unknown>) || {},
      model: data.meta.model,
      provider: data.meta.provider,
      tokensInput: data.meta.tokensInput,
      tokensOutput: data.meta.tokensOutput,
      durationMs: data.meta.durationMs,
      status: 'success',
    }).catch((err) => {
      console.error('Failed to record AI generation history:', err);
    });
  }

  return data;
}

const COMPOSIO_KEY_STORAGE_PREFIX = 'creatorscale_composio_key_v1_';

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

async function composioAuthorizedFetch(
  endpoint: string,
  options: { method: 'GET' | 'POST' | 'DELETE'; body?: Record<string, unknown>; customApiKey?: string }
): Promise<Response> {
  const session = await resolveAuthSession();
  const buildHeaders = (authHeader: string) => {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    };
    if (options.customApiKey?.trim()) {
      h['x-composio-api-key'] = options.customApiKey.trim();
    }
    return h;
  };

  let res = await fetch(endpoint, {
    method: options.method,
    headers: buildHeaders(session.authHeaderValue),
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401) {
    const refreshedHeader = session.usingDemo
      ? `Demo ${await fetchDemoToken(true)}`
      : `Bearer ${await fetchLocalApiToken(session.activeUid, true)}`;
    res = await fetch(endpoint, {
      method: options.method,
      headers: buildHeaders(refreshedHeader),
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  }
  return res;
}

export async function fetchComposioStatus(customApiKey?: string): Promise<ComposioStatusInfo> {
  const res = await composioAuthorizedFetch('/api/composio/status', {
    method: 'GET',
    customApiKey,
  });
  const payload = (await res.json().catch(() => ({}))) as ComposioStatusInfo & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Gagal memeriksa status Composio.');
  }
  return payload;
}

export async function fetchComposioConnections(customApiKey?: string): Promise<ComposioConnectionItem[]> {
  const res = await composioAuthorizedFetch('/api/composio/connections', {
    method: 'GET',
    customApiKey,
  });
  const payload = (await res.json().catch(() => ({}))) as {
    connections?: ComposioConnectionItem[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Gagal memuat daftar koneksi Composio.');
  }
  return payload.connections || [];
}

export async function initiateComposioConnect(params: {
  toolkitSlug: ComposioToolkitSlug;
  authConfigId?: string;
  callbackUrl?: string;
  customApiKey?: string;
}): Promise<{ redirectUrl: string; linkId: string; authConfigId: string; toolkitSlug: string }> {
  const res = await composioAuthorizedFetch('/api/composio/connect', {
    method: 'POST',
    body: {
      toolkitSlug: params.toolkitSlug,
      authConfigId: params.authConfigId,
      callbackUrl: params.callbackUrl,
    },
    customApiKey: params.customApiKey,
  });
  const payload = (await res.json().catch(() => ({}))) as {
    redirectUrl?: string;
    linkId?: string;
    authConfigId?: string;
    toolkitSlug?: string;
    error?: string;
  };
  if (!res.ok || !payload.redirectUrl) {
    throw new Error(payload.error || 'Gagal membuat tautan koneksi Composio.');
  }
  return {
    redirectUrl: payload.redirectUrl,
    linkId: payload.linkId || '',
    authConfigId: payload.authConfigId || '',
    toolkitSlug: payload.toolkitSlug || params.toolkitSlug,
  };
}

export async function removeComposioConnection(connectionId: string, customApiKey?: string): Promise<void> {
  const res = await composioAuthorizedFetch(`/api/composio/connections/${encodeURIComponent(connectionId)}`, {
    method: 'DELETE',
    customApiKey,
  });
  const payload = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Gagal memutus akun Composio.');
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
}): Promise<AIResponseEnvelope<SocialChannelAnalysisOutput>> {
  const session = await resolveAuthSession();
  const activeAiConfig = params.aiConfig || getActiveRuntimeAIConfig(session.activeUid);
  const res = await composioAuthorizedFetch('/api/composio/sync-channel', {
    method: 'POST',
    body: {
      connectedAccountId: params.connectedAccountId,
      toolkitSlug: params.toolkitSlug,
      channelUrl: params.channelUrl,
      business: toBusinessPayload(params.business),
      product: toProductPayload(params.product),
      aiConfig: activeAiConfig,
      model: activeAiConfig.model,
    },
    customApiKey: params.customApiKey,
  });
  const payload = (await res.json().catch(() => ({}))) as AIResponseEnvelope<SocialChannelAnalysisOutput> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Gagal menyinkronkan data channel dari Composio.');
  }
  return payload;
}
