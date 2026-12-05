export type AIProviderId =
  | 'google-gemini'
  | 'openrouter'
  | 'sumopod'
  | 'maia-router'
  | 'nararouter'
  | 'custom-proxy';

export interface AIProviderDefinition {
  id: AIProviderId;
  name: string;
  badgeText: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: Array<{ id: string; label: string }>;
  apiKeyRequired: boolean;
  apiKeyPlaceholder: string;
  baseUrlPlaceholder: string;
  modelPlaceholder: string;
  docsUrl?: string;
  modelsUrl?: string;
}

export const AI_PROVIDERS: AIProviderDefinition[] = [
  {
    id: 'google-gemini',
    name: 'Google Gemini',
    badgeText: 'SDK Resmi',
    description: 'Model Gemini bawaan server atau gunakan API Key Google Gemini / endpoint kustom Anda sendiri.',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: [
      { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Rekomendasi Bawaan)' },
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite (Respons Cepat)' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (API Key Kustom)' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (API Key Kustom)' },
    ],
    apiKeyRequired: false,
    apiKeyPlaceholder: 'Opsional — kosongkan untuk memakai kunci bawaan server',
    baseUrlPlaceholder: 'https://generativelanguage.googleapis.com',
    modelPlaceholder: 'gemini-4-hydrogen',
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    modelsUrl: 'https://ai.google.dev/gemini-api/docs/models',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    badgeText: 'Multi-Model',
    description: 'Akses ratusan model (GPT-4o, Claude, Gemini, DeepSeek, Llama) lewat 1 API Key OpenRouter.',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: [
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
      { id: 'openrouter/free', label: 'openrouter/free (Model Gratis Otomatis)' },
      { id: 'openrouter/auto', label: 'openrouter/auto (Auto Router)' },
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash' },
      { id: 'anthropic/claude-3.5-sonnet', label: 'anthropic/claude-3.5-sonnet' },
      { id: 'deepseek/deepseek-chat', label: 'deepseek/deepseek-chat' },
      { id: 'meta-llama/llama-3.3-70b-instruct', label: 'meta-llama/llama-3.3-70b-instruct' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-or-v1-...',
    baseUrlPlaceholder: 'https://openrouter.ai/api/v1',
    modelPlaceholder: 'openai/gpt-4o-mini',
    docsUrl: 'https://openrouter.ai/api',
    modelsUrl: 'https://openrouter.ai/models',
  },
  {
    id: 'sumopod',
    name: 'Sumopod',
    badgeText: 'Router ID',
    description: 'Gateway AI kompatibel OpenAI dari Sumopod (ai.sumopod.com/v1) dengan dukungan model populer.',
    defaultBaseUrl: 'https://ai.sumopod.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { id: 'claude-3-5-sonnet', label: 'claude-3-5-sonnet' },
      { id: 'deepseek-chat', label: 'deepseek-chat' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-...',
    baseUrlPlaceholder: 'https://ai.sumopod.com/v1',
    modelPlaceholder: 'gpt-4o-mini',
    docsUrl: 'https://sumopod.com/dashboard/ai/quickstart',
    modelsUrl: 'https://sumopod.com/dashboard/ai/models',
  },
  {
    id: 'maia-router',
    name: 'Maia Router',
    badgeText: 'Router',
    description: 'Endpoint AI terpadu Maia Router (api.maiarouter.ai/v1) kompatibel OpenAI Chat Completions.',
    defaultBaseUrl: 'https://api.maiarouter.ai/v1',
    defaultModel: 'maia-auto',
    suggestedModels: [
      { id: 'maia-auto', label: 'maia-auto (Auto Router Maia)' },
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
      { id: 'maia/gemini-2.5-flash', label: 'maia/gemini-2.5-flash' },
      { id: 'anthropic/claude-3.5-sonnet', label: 'anthropic/claude-3.5-sonnet' },
      { id: 'deepseek/deepseek-chat', label: 'deepseek/deepseek-chat' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-maia-... atau API Key Maia Router',
    baseUrlPlaceholder: 'https://api.maiarouter.ai/v1',
    modelPlaceholder: 'maia-auto',
    docsUrl: 'https://maiarouter.ai',
    modelsUrl: 'https://maiarouter.ai',
  },
  {
    id: 'nararouter',
    name: 'NaraRouter',
    badgeText: 'Router ID',
    description: 'Router API kompatibel OpenAI dari NaraRouter (router.bynara.id/v1) untuk berbagai model AI.',
    defaultBaseUrl: 'https://router.bynara.id/v1',
    defaultModel: 'deepseek-v4.1-flash',
    suggestedModels: [
      { id: 'deepseek-v4.1-flash', label: 'deepseek-v4.1-flash' },
      { id: 'gpt-5.6-luna', label: 'gpt-5.6-luna' },
      { id: 'gpt-6-astra', label: 'gpt-6-astra' },
      { id: 'claude-sonnet-5.5', label: 'claude-sonnet-5.5' },
      { id: 'qwen3.8-flash', label: 'qwen3.8-flash' },
      { id: 'glm-5.4', label: 'glm-5.4' },
      { id: 'auto/bynara', label: 'auto/bynara' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-nry-...',
    baseUrlPlaceholder: 'https://router.bynara.id/v1',
    modelPlaceholder: 'deepseek-v4.1-flash',
    docsUrl: 'https://router.bynara.id/integrations',
    modelsUrl: 'https://router.bynara.id/models',
  },
  {
    id: 'custom-proxy',
    name: 'Custom Proxy',
    badgeText: 'Kustom',
    description: 'Sambungkan Base URL proxy OpenAI-compatible milik Anda sendiri (LiteLLM, Cloudflare AI Gateway, dll).',
    defaultBaseUrl: '',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'deepseek-chat', label: 'deepseek-chat' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
    ],
    apiKeyRequired: false,
    apiKeyPlaceholder: 'Bearer API Key proxy Anda (jika diperlukan)',
    baseUrlPlaceholder: 'https://proxy-anda.domain.com/v1',
    modelPlaceholder: 'Masukkan ID model AI chat (contoh: gpt-4o-mini)',
  },
];

export const AI_PROVIDER_IDS = AI_PROVIDERS.map((p) => p.id) as AIProviderId[];

export function isValidAIProviderId(val: unknown): val is AIProviderId {
  return typeof val === 'string' && AI_PROVIDER_IDS.includes(val as AIProviderId);
}

export function getProviderDefinition(id?: string | null): AIProviderDefinition {
  return AI_PROVIDERS.find((p) => p.id === id) || AI_PROVIDERS[0];
}

/**
 * Normalizes common user-entered Base URLs (such as docs URLs or missing /v1 suffixes)
 * into clean API Base URLs for each of the 6 supported providers.
 */
export function normalizeProviderBaseUrl(providerId: AIProviderId, rawBaseUrl: string): string {
  const def = getProviderDefinition(providerId);
  const trimmed = (rawBaseUrl || '').trim();
  if (!trimmed) return def.defaultBaseUrl;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed.replace(/\/+$/, '');
  }

  const host = parsed.hostname.toLowerCase();
  const pathClean = parsed.pathname.replace(/\/+$/, '');
  const origin = `${parsed.protocol}//${parsed.host}`;

  if (providerId === 'google-gemini') {
    if (host === 'generativelanguage.googleapis.com') {
      if (!pathClean || pathClean === '/v1beta' || pathClean === '/v1') {
        return 'https://generativelanguage.googleapis.com';
      }
    }
    return `${origin}${pathClean}`;
  }

  if (providerId === 'openrouter') {
    if (host === 'openrouter.ai' || host === 'www.openrouter.ai') {
      if (
        !pathClean ||
        pathClean === '/api' ||
        pathClean === '/v1' ||
        pathClean === '/models' ||
        pathClean === '/docs'
      ) {
        return 'https://openrouter.ai/api/v1';
      }
      if (pathClean === '/api/v1/chat/completions') {
        return 'https://openrouter.ai/api/v1';
      }
    }
    return `${origin}${pathClean.replace(/\/chat\/completions$/i, '')}`;
  }

  if (providerId === 'sumopod') {
    if (host === 'sumopod.com' || host === 'www.sumopod.com' || host === 'ai.sumopod.com') {
      if (
        host !== 'ai.sumopod.com' ||
        !pathClean ||
        pathClean === '/chat/completions' ||
        pathClean === '/v1/chat/completions'
      ) {
        return 'https://ai.sumopod.com/v1';
      }
    }
    return `${origin}${pathClean.replace(/\/chat\/completions$/i, '')}`;
  }

  if (providerId === 'nararouter') {
    if (host === 'router.bynara.id') {
      if (
        !pathClean ||
        pathClean === '/integrations' ||
        pathClean === '/models' ||
        pathClean === '/api' ||
        pathClean === '/v1/chat/completions' ||
        pathClean === '/chat/completions'
      ) {
        return 'https://router.bynara.id/v1';
      }
    }
    return `${origin}${pathClean.replace(/\/chat\/completions$/i, '')}`;
  }

  if (providerId === 'maia-router') {
    if (host === 'maiarouter.ai' || host === 'www.maiarouter.ai' || host === 'api.maiarouter.ai') {
      if (
        host !== 'api.maiarouter.ai' ||
        !pathClean ||
        pathClean === '/v1/chat/completions' ||
        pathClean === '/chat/completions'
      ) {
        return 'https://api.maiarouter.ai/v1';
      }
    }
    return `${origin}${pathClean.replace(/\/chat\/completions$/i, '')}`;
  }

  // custom-proxy: preserve custom base path, strip trailing slash
  return `${origin}${pathClean}`;
}

export interface AIProviderEntryConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface StoredAIConfigState {
  activeProvider: AIProviderId;
  providers: Record<AIProviderId, AIProviderEntryConfig>;
}

export interface RuntimeAIConfigPayload {
  provider: AIProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const STORAGE_PREFIX = 'creatorscale_ai_config_v1_';
const configListeners = new Set<() => void>();
const memoryAIConfigByUid = new Map<string, StoredAIConfigState>();

export function subscribeAIConfigChanges(fn: () => void): () => void {
  configListeners.add(fn);
  const onStorage = (ev: StorageEvent) => {
    if (!ev.key || ev.key.startsWith(STORAGE_PREFIX)) {
      fn();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    configListeners.delete(fn);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function createDefaultStoredAIConfig(): StoredAIConfigState {
  const providers = {} as Record<AIProviderId, AIProviderEntryConfig>;
  for (const def of AI_PROVIDERS) {
    providers[def.id] = {
      baseUrl: def.defaultBaseUrl,
      model: def.defaultModel,
      apiKey: '',
    };
  }
  return {
    activeProvider: 'google-gemini',
    providers,
  };
}

export function hasPersistedAIConfig(uid?: string | null): boolean {
  if (!uid) return false;
  if (memoryAIConfigByUid.has(uid)) return true;
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`));
  } catch {
    return false;
  }
}

export function loadStoredAIConfig(uid?: string | null): StoredAIConfigState {
  const fallback = createDefaultStoredAIConfig();
  if (!uid) return fallback;

  let parsed: Partial<StoredAIConfigState> | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
      if (raw) {
        parsed = JSON.parse(raw) as Partial<StoredAIConfigState>;
      }
    } catch {
      parsed = null;
    }
  }

  if (!parsed && memoryAIConfigByUid.has(uid)) {
    parsed = memoryAIConfigByUid.get(uid) || null;
  }

  if (!parsed) return fallback;

  const activeProvider = isValidAIProviderId(parsed.activeProvider)
    ? parsed.activeProvider
    : 'google-gemini';

  const mergedProviders = { ...fallback.providers };
  if (parsed.providers && typeof parsed.providers === 'object') {
    for (const def of AI_PROVIDERS) {
      const entry = parsed.providers[def.id];
      if (entry && typeof entry === 'object') {
        const rawBase = typeof entry.baseUrl === 'string' ? entry.baseUrl : def.defaultBaseUrl;
        mergedProviders[def.id] = {
          baseUrl: normalizeProviderBaseUrl(def.id, rawBase),
          model: typeof entry.model === 'string' && entry.model.trim() ? entry.model.trim() : def.defaultModel,
          apiKey: typeof entry.apiKey === 'string' ? entry.apiKey : '',
        };
      }
    }
  }

  return {
    activeProvider,
    providers: mergedProviders,
  };
}

export function saveStoredAIConfig(uid: string, state: StoredAIConfigState): void {
  if (!uid) return;
  const normalizedProviders = {} as Record<AIProviderId, AIProviderEntryConfig>;
  for (const def of AI_PROVIDERS) {
    const entry = state.providers[def.id] || {
      baseUrl: def.defaultBaseUrl,
      model: def.defaultModel,
      apiKey: '',
    };
    normalizedProviders[def.id] = {
      baseUrl: normalizeProviderBaseUrl(def.id, entry.baseUrl),
      model: (entry.model || def.defaultModel).trim(),
      apiKey: (entry.apiKey || '').trim(),
    };
  }
  const cleanState: StoredAIConfigState = {
    activeProvider: isValidAIProviderId(state.activeProvider) ? state.activeProvider : 'google-gemini',
    providers: normalizedProviders,
  };

  memoryAIConfigByUid.set(uid, cleanState);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(cleanState));
    } catch {
      // in-memory cache still preserves config for the active session
    }
  }
  configListeners.forEach((fn) => fn());
}

export function getActiveRuntimeAIConfig(
  uid?: string | null,
  profileFallback?: { aiProvider?: AIProviderId; aiBaseUrl?: string; preferredModel?: string } | null
): RuntimeAIConfigPayload {
  const stored = loadStoredAIConfig(uid);
  const hasStoredKey = hasPersistedAIConfig(uid);

  const activeProvider =
    hasStoredKey || !isValidAIProviderId(profileFallback?.aiProvider)
      ? stored.activeProvider
      : profileFallback!.aiProvider!;

  const def = getProviderDefinition(activeProvider);
  const entry = stored.providers[activeProvider] || {
    baseUrl: def.defaultBaseUrl,
    model: def.defaultModel,
    apiKey: '',
  };

  const rawBaseUrl =
    (entry.baseUrl || (!hasStoredKey ? profileFallback?.aiBaseUrl : '') || def.defaultBaseUrl).trim();
  const baseUrl = normalizeProviderBaseUrl(activeProvider, rawBaseUrl);
  const model =
    (entry.model || (!hasStoredKey ? profileFallback?.preferredModel : '') || def.defaultModel).trim();

  return {
    provider: activeProvider,
    baseUrl,
    model,
    apiKey: (entry.apiKey || '').trim(),
  };
}
