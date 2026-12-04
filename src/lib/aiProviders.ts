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
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Rekomendasi Utama)' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Respons Cepat)' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (API Key Kustom)' },
    ],
    apiKeyRequired: false,
    apiKeyPlaceholder: 'Opsional — kosongkan untuk memakai kunci bawaan server',
    baseUrlPlaceholder: 'https://generativelanguage.googleapis.com',
    modelPlaceholder: 'gemini-4-hydrogen',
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
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash' },
      { id: 'anthropic/claude-3.5-sonnet', label: 'anthropic/claude-3.5-sonnet' },
      { id: 'deepseek/deepseek-chat', label: 'deepseek/deepseek-chat' },
      { id: 'meta-llama/llama-3.3-70b-instruct', label: 'meta-llama/llama-3.3-70b-instruct' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-or-v1-...',
    baseUrlPlaceholder: 'https://openrouter.ai/api/v1',
    modelPlaceholder: 'openai/gpt-4o-mini',
  },
  {
    id: 'sumopod',
    name: 'Sumopod',
    badgeText: 'Router ID',
    description: 'Gateway AI kompatibel OpenAI dari Sumopod dengan dukungan model populer.',
    defaultBaseUrl: 'https://ai.sumopod.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { id: 'claude-3-5-sonnet', label: 'claude-3-5-sonnet' },
      { id: 'deepseek-chat', label: 'deepseek-chat' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-...',
    baseUrlPlaceholder: 'https://ai.sumopod.com/v1',
    modelPlaceholder: 'gpt-4o-mini',
  },
  {
    id: 'maia-router',
    name: 'Maia Router',
    badgeText: 'Router',
    description: 'Endpoint AI terpadu Maia Router dengan format kompatibel OpenAI Chat Completions.',
    defaultBaseUrl: 'https://api.maiarouter.ai/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: [
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
      { id: 'maia/gemini-2.5-flash', label: 'maia/gemini-2.5-flash' },
      { id: 'anthropic/claude-3.5-sonnet', label: 'anthropic/claude-3.5-sonnet' },
      { id: 'deepseek/deepseek-chat', label: 'deepseek/deepseek-chat' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-maia-... atau API Key Maia Router',
    baseUrlPlaceholder: 'https://api.maiarouter.ai/v1',
    modelPlaceholder: 'openai/gpt-4o-mini',
  },
  {
    id: 'nararouter',
    name: 'NaraRouter',
    badgeText: 'Router ID',
    description: 'Router API kompatibel OpenAI dari NaraRouter (router.bynara.id) untuk berbagai model AI.',
    defaultBaseUrl: 'https://router.bynara.id/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { id: 'claude-3-5-sonnet', label: 'claude-3-5-sonnet' },
      { id: 'deepseek-chat', label: 'deepseek-chat' },
    ],
    apiKeyRequired: true,
    apiKeyPlaceholder: 'sk-nry-...',
    baseUrlPlaceholder: 'https://router.bynara.id/v1',
    modelPlaceholder: 'gpt-4o-mini',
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

export function subscribeAIConfigChanges(fn: () => void): () => void {
  configListeners.add(fn);
  return () => {
    configListeners.delete(fn);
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

export function loadStoredAIConfig(uid?: string | null): StoredAIConfigState {
  const fallback = createDefaultStoredAIConfig();
  if (typeof window === 'undefined' || !uid) return fallback;

  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredAIConfigState>;
    const activeProvider = isValidAIProviderId(parsed.activeProvider)
      ? parsed.activeProvider
      : 'google-gemini';

    const mergedProviders = { ...fallback.providers };
    if (parsed.providers && typeof parsed.providers === 'object') {
      for (const def of AI_PROVIDERS) {
        const entry = parsed.providers[def.id];
        if (entry && typeof entry === 'object') {
          mergedProviders[def.id] = {
            baseUrl: typeof entry.baseUrl === 'string' ? entry.baseUrl : def.defaultBaseUrl,
            model: typeof entry.model === 'string' && entry.model.trim() ? entry.model : def.defaultModel,
            apiKey: typeof entry.apiKey === 'string' ? entry.apiKey : '',
          };
        }
      }
    }
    return {
      activeProvider,
      providers: mergedProviders,
    };
  } catch {
    return fallback;
  }
}

export function saveStoredAIConfig(uid: string, state: StoredAIConfigState): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
  configListeners.forEach((fn) => fn());
}

export function getActiveRuntimeAIConfig(
  uid?: string | null,
  profileFallback?: { aiProvider?: AIProviderId; aiBaseUrl?: string; preferredModel?: string } | null
): RuntimeAIConfigPayload {
  const stored = loadStoredAIConfig(uid);
  const hasStoredKey =
    typeof window !== 'undefined' && Boolean(uid && window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`));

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

  const baseUrl =
    (entry.baseUrl || (!hasStoredKey ? profileFallback?.aiBaseUrl : '') || def.defaultBaseUrl).trim();
  const model =
    (entry.model || (!hasStoredKey ? profileFallback?.preferredModel : '') || def.defaultModel).trim();

  return {
    provider: activeProvider,
    baseUrl,
    model,
    apiKey: (entry.apiKey || '').trim(),
  };
}
