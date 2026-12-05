import { GoogleGenAI, Type } from '@google/genai';
import type { Schema } from '@google/genai';
import {
  getProviderDefinition,
  isValidAIProviderId,
  normalizeProviderBaseUrl,
} from '../lib/aiProviders.ts';
import type { AIProviderId } from '../lib/aiProviders.ts';

export interface ImageAttachment {
  mimeType: string;
  base64Data: string;
}

export interface RuntimeAIOptions {
  provider?: AIProviderId;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export interface AIGenerateStructuredParams {
  model?: string;
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  image?: ImageAttachment | null;
  images?: ImageAttachment[];
  runtimeConfig?: RuntimeAIOptions;
}

export interface AIGenerateResult<T> {
  data: T;
  rawText: string;
  model: string;
  provider: string;
  tokensInput: number;
  tokensOutput: number;
  durationMs: number;
}

export interface AIChatParams {
  model?: string;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  image?: ImageAttachment | null;
  runtimeConfig?: RuntimeAIOptions;
}

export interface AIChatResult {
  reply: string;
  model: string;
  provider: string;
  tokensInput: number;
  tokensOutput: number;
  durationMs: number;
}

export interface AIProvider {
  readonly id: string;
  generateStructured<T>(params: AIGenerateStructuredParams): Promise<AIGenerateResult<T>>;
  generateChat(params: AIChatParams): Promise<AIChatResult>;
}

export class AIProviderHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const BUILTIN_GEMINI_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

export function resolveGeminiModel(requested?: string, hasCustomKey?: boolean): string {
  const trimmed = (requested || '').trim();
  if (!trimmed) return 'gemini-4-hydrogen';
  if (DEPRECATED_GEMINI_MODELS.has(trimmed.toLowerCase())) {
    throw new AIProviderHttpError(
      400,
      `Model ${trimmed} sudah tidak didukung. Gunakan gemini-4-hydrogen, gemini-3.1-flash-lite, atau gemini-2.5-flash.`
    );
  }
  if (!hasCustomKey && !BUILTIN_GEMINI_MODELS.has(trimmed)) {
    return 'gemini-4-hydrogen';
  }
  return trimmed;
}

export function parseDataUrlToImageAttachment(dataUrl?: string | null): ImageAttachment | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Data = match[2];
  if (base64Data.length > 3_500_000) {
    throw new AIProviderHttpError(400, 'Ukuran gambar terlalu besar. Gunakan gambar di bawah 2 MB.');
  }
  return { mimeType, base64Data };
}

function resolveServerGeminiKey(): string {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return '';
  return key;
}

function resolveAppRefererUrl(): string {
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && /^https?:\/\//i.test(appUrl) && appUrl !== 'MY_APP_URL') {
    return appUrl;
  }
  return 'https://creatorscale.app';
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  if (
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host === '::'
  ) {
    return true;
  }
  return false;
}

export function validateSafeExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AIProviderHttpError(400, 'Format Base URL tidak valid. Pastikan diawali dengan https://');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AIProviderHttpError(400, 'Base URL hanya mendukung protokol https:// atau http://');
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new AIProviderHttpError(
      400,
      'Base URL tidak diizinkan mengarah ke alamat lokal atau jaringan privat.'
    );
  }
  return parsed;
}

function buildChatCompletionsUrl(baseUrl: string, providerId: AIProviderId): string {
  const normalized = normalizeProviderBaseUrl(providerId, baseUrl);
  const parsed = validateSafeExternalUrl(normalized);
  const clean = parsed.toString().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) {
    return clean;
  }
  return `${clean}/chat/completions`;
}

function buildModelsUrl(baseUrl: string, providerId: AIProviderId): string {
  const normalized = normalizeProviderBaseUrl(providerId, baseUrl);
  const parsed = validateSafeExternalUrl(normalized);
  const clean = parsed.toString().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) {
    return clean.replace(/\/chat\/completions$/, '/models');
  }
  if (clean.endsWith('/models')) {
    return clean;
  }
  return `${clean}/models`;
}

function stripReasoningThinkTags(text: string): string {
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return withoutThink || text.trim();
}

function extractJsonText(rawText: string): string {
  const withoutThink = stripReasoningThinkTags(rawText);
  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(withoutThink);
  const candidate = (fencedMatch ? fencedMatch[1] : withoutThink).trim();

  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    // Fall back to outermost braces/brackets
  }

  const firstObj = candidate.indexOf('{');
  const lastObj = candidate.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    return candidate.slice(firstObj, lastObj + 1);
  }

  const firstArr = candidate.indexOf('[');
  const lastArr = candidate.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    return candidate.slice(firstArr, lastArr + 1);
  }

  return candidate;
}

function schemaToExampleSkeleton(schema: Schema, depth = 0): unknown {
  if (depth > 5) return '...';
  switch (schema.type) {
    case Type.STRING:
      return 'string';
    case Type.INTEGER:
    case Type.NUMBER:
      return 0;
    case Type.BOOLEAN:
      return true;
    case Type.ARRAY:
      return schema.items ? [schemaToExampleSkeleton(schema.items, depth + 1)] : [];
    case Type.OBJECT: {
      const obj: Record<string, unknown> = {};
      if (schema.properties) {
        for (const [key, propSchema] of Object.entries(schema.properties)) {
          obj[key] = schemaToExampleSkeleton(propSchema, depth + 1);
        }
      }
      return obj;
    }
    default:
      return null;
  }
}

function extractOpenAIMessageText(payload: Record<string, unknown>): string {
  const choices = payload.choices as Array<Record<string, unknown>> | undefined;
  const firstChoice = choices?.[0];
  if (firstChoice) {
    const message = firstChoice.message as Record<string, unknown> | undefined;
    if (message) {
      const content = message.content;
      if (typeof content === 'string' && content.trim()) {
        return stripReasoningThinkTags(content);
      }
      if (Array.isArray(content)) {
        const joined = content
          .map((part) => {
            if (typeof part === 'string') return part;
            if (part && typeof part === 'object') {
              const p = part as Record<string, unknown>;
              if (typeof p.text === 'string') return p.text;
              if (typeof p.output_text === 'string') return p.output_text;
              if (typeof p.content === 'string') return p.content;
            }
            return '';
          })
          .join('\n')
          .trim();
        if (joined) return stripReasoningThinkTags(joined);
      }
      if (typeof message.reasoning_content === 'string' && message.reasoning_content.trim()) {
        return stripReasoningThinkTags(message.reasoning_content);
      }
      if (typeof message.reasoning === 'string' && message.reasoning.trim()) {
        return stripReasoningThinkTags(message.reasoning);
      }
    }

    if (typeof firstChoice.text === 'string' && firstChoice.text.trim()) {
      return stripReasoningThinkTags(firstChoice.text);
    }
  }

  // Fallback for Responses API style payloads
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return stripReasoningThinkTags(payload.output_text);
  }
  if (Array.isArray(payload.output)) {
    const pieces: string[] = [];
    for (const item of payload.output) {
      if (item && typeof item === 'object' && Array.isArray((item as Record<string, unknown>).content)) {
        for (const c of (item as { content: unknown[] }).content) {
          if (c && typeof c === 'object' && typeof (c as { text?: unknown }).text === 'string') {
            pieces.push((c as { text: string }).text);
          }
        }
      }
    }
    const joined = pieces.join('\n').trim();
    if (joined) return stripReasoningThinkTags(joined);
  }

  return '';
}

function parseSseResponseToCompletionJson(rawBody: string): Record<string, unknown> | null {
  const lines = rawBody.split('\n');
  const deltas: string[] = [];
  let sawData = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) continue;
    sawData = true;
    const dataStr = line.slice('data:'.length).trim();
    if (!dataStr || dataStr === '[DONE]') continue;
    try {
      const chunk = JSON.parse(dataStr) as {
        choices?: Array<{ delta?: { content?: string }; message?: { content?: string }; text?: string }>;
      };
      const choice = chunk.choices?.[0];
      const text = choice?.delta?.content ?? choice?.message?.content ?? choice?.text ?? '';
      if (typeof text === 'string' && text) {
        deltas.push(text);
      }
    } catch {
      // ignore malformed SSE chunk
    }
  }

  if (!sawData || deltas.length === 0) return null;
  return {
    choices: [{ message: { role: 'assistant', content: deltas.join('') } }],
  };
}

function extractUpstreamErrorMessage(rawBody: string): string {
  if (!rawBody) return '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; metadata?: { raw?: string } } | string;
      message?: string;
      detail?: string;
      title?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error === 'object') {
      const base = parsed.error.message || '';
      const rawMeta = parsed.error.metadata?.raw || '';
      return rawMeta ? `${base} (${rawMeta})` : base;
    }
    if (typeof parsed.message === 'string') return parsed.message;
    if (typeof parsed.title === 'string' && typeof parsed.detail === 'string') {
      return `${parsed.title}: ${parsed.detail}`;
    }
    if (typeof parsed.detail === 'string') return parsed.detail;
    if (typeof parsed.title === 'string') return parsed.title;
  } catch {
    // non-JSON body
  }

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(rawBody);
  if (titleMatch && titleMatch[1].trim()) {
    return titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 220);
  }

  return rawBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260);
}

function mapUpstreamStatusToUserError(
  providerLabel: string,
  status: number,
  upstreamMsg: string
): AIProviderHttpError {
  const lower = upstreamMsg.toLowerCase();
  if (status === 401 || lower.includes('invalid api key') || lower.includes('unauthorized') || lower.includes('invalid_api_key')) {
    return new AIProviderHttpError(
      401,
      `API Key untuk ${providerLabel} tidak valid atau ditolak. Periksa API Key Anda di menu Settings.`
    );
  }
  if (status === 403) {
    if (lower.includes('cloudflare') || lower.includes('just a moment') || lower.includes('attention required')) {
      return new AIProviderHttpError(
        502,
        `Akses ke ${providerLabel} diblokir oleh proteksi firewall/Cloudflare endpoint. Periksa Base URL atau coba kembali beberapa saat.`
      );
    }
    return new AIProviderHttpError(
      401,
      `Akses ditolak oleh ${providerLabel} (HTTP 403). Periksa izin API Key atau saldo akun Anda di Settings.`
    );
  }
  if (status === 402 || lower.includes('insufficient') || lower.includes('balance') || lower.includes('credit')) {
    return new AIProviderHttpError(
      402,
      `Saldo atau kredit akun ${providerLabel} Anda tidak mencukupi. Silakan isi saldo provider Anda atau ganti provider lain di Settings.`
    );
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('does not exist') || lower.includes('unknown model')) {
    return new AIProviderHttpError(
      400,
      `Endpoint atau Model AI pada ${providerLabel} tidak ditemukan (${upstreamMsg || '404'}). Periksa Base URL dan nama Model AI Chat di menu Settings.`
    );
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return new AIProviderHttpError(
      429,
      `Batas permintaan (rate limit) ${providerLabel} sementara tercapai. Tunggu beberapa saat lalu coba kembali.`
    );
  }
  if (status >= 520 && status <= 526) {
    return new AIProviderHttpError(
      502,
      `Server asal ${providerLabel} sedang tidak dapat dijangkau (HTTP ${status}${upstreamMsg ? `: ${upstreamMsg}` : ''}). Pastikan Base URL benar atau layanan provider sedang online.`
    );
  }
  if (status >= 500) {
    return new AIProviderHttpError(
      502,
      `Server ${providerLabel} sedang mengalami gangguan sementara (HTTP ${status}${upstreamMsg ? `: ${upstreamMsg}` : ''}). Silakan coba lagi beberapa saat.`
    );
  }
  return new AIProviderHttpError(
    status >= 400 && status < 500 ? 400 : 500,
    `Gagal menjalankan AI di ${providerLabel}: ${upstreamMsg || `HTTP ${status}`}.`
  );
}

class GeminiAIProvider implements AIProvider {
  public readonly id = 'google-gemini';

  private createClient(runtimeConfig?: RuntimeAIOptions): { client: GoogleGenAI; hasCustomKey: boolean } {
    const customKey = (runtimeConfig?.apiKey || '').trim();
    const apiKey = customKey || resolveServerGeminiKey();
    if (!apiKey) {
      throw new AIProviderHttpError(
        503,
        'API Key Google Gemini belum dikonfigurasi. Isi API Key di Settings atau Secrets server.'
      );
    }

    const normalizedBaseUrl = normalizeProviderBaseUrl('google-gemini', runtimeConfig?.baseUrl || '');
    const defaultBaseUrl = 'https://generativelanguage.googleapis.com';
    const httpOptions: { baseUrl?: string; headers: Record<string, string> } = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };
    if (normalizedBaseUrl && normalizedBaseUrl !== defaultBaseUrl) {
      validateSafeExternalUrl(normalizedBaseUrl);
      httpOptions.baseUrl = normalizedBaseUrl;
    }

    return {
      client: new GoogleGenAI({ apiKey, httpOptions }),
      hasCustomKey: Boolean(customKey),
    };
  }

  private async runWithModelFallback<T>(
    model: string,
    hasCustomKey: boolean,
    fn: (activeModel: string) => Promise<T>
  ): Promise<T> {
    try {
      return await fn(model);
    } catch (err) {
      if (err instanceof AIProviderHttpError && err.status < 500) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('INVALID_ARGUMENT') ||
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('404')
      ) {
        throw err;
      }
      if (!hasCustomKey && model !== 'gemini-3.1-flash-lite') {
        return await fn('gemini-3.1-flash-lite');
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        throw err;
      }
      if (
        msg.includes('fetch failed') ||
        msg.includes('ENOTFOUND') ||
        msg.includes('ECONNREFUSED')
      ) {
        throw new AIProviderHttpError(
          502,
          `Tidak dapat terhubung ke endpoint Google Gemini (${msg}). Periksa kembali Base URL Anda di Settings.`
        );
      }
      await new Promise((r) => setTimeout(r, 600));
      return await fn(model);
    }
  }

  async generateStructured<T>(params: AIGenerateStructuredParams): Promise<AIGenerateResult<T>> {
    const start = Date.now();
    const { client, hasCustomKey } = this.createClient(params.runtimeConfig);
    const requestedModel = params.runtimeConfig?.model || params.model;
    const model = resolveGeminiModel(requestedModel, hasCustomKey);

    const allImages: ImageAttachment[] = [
      ...(params.image ? [params.image] : []),
      ...(params.images || []),
    ].slice(0, 6);

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    for (const img of allImages) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      });
    }
    parts.push({ text: params.prompt });

    return this.runWithModelFallback(model, hasCustomKey, async (activeModel) => {
      const response = await client.models.generateContent({
        model: activeModel,
        contents: { parts },
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('AI tidak mengembalikan hasil. Silakan coba kembali.');
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as T;
      return {
        data: parsed,
        rawText,
        model: activeModel,
        provider: this.id,
        tokensInput: response.usageMetadata?.promptTokenCount ?? 0,
        tokensOutput: response.usageMetadata?.candidatesTokenCount ?? 0,
        durationMs: Date.now() - start,
      };
    });
  }

  async generateChat(params: AIChatParams): Promise<AIChatResult> {
    const start = Date.now();
    const { client, hasCustomKey } = this.createClient(params.runtimeConfig);
    const requestedModel = params.runtimeConfig?.model || params.model;
    const model = resolveGeminiModel(requestedModel, hasCustomKey);

    const historyText = params.history
      .slice(-10)
      .map((m) => `${m.role === 'user' ? 'Pengguna' : 'CreatorScale AI'}: ${m.content}`)
      .join('\n\n');

    const fullPrompt = historyText
      ? `Riwayat Percakapan Sebelumnya:\n${historyText}\n\nPertanyaan/Instruksi Terbaru Pengguna:\n${params.message}`
      : params.message;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (params.image) {
      parts.push({
        inlineData: {
          mimeType: params.image.mimeType,
          data: params.image.base64Data,
        },
      });
    }
    parts.push({ text: fullPrompt });

    return this.runWithModelFallback(model, hasCustomKey, async (activeModel) => {
      const response = await client.models.generateContent({
        model: activeModel,
        contents: { parts },
        config: {
          systemInstruction: params.systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        throw new Error('AI tidak mengembalikan jawaban. Silakan coba lagi.');
      }

      return {
        reply,
        model: activeModel,
        provider: this.id,
        tokensInput: response.usageMetadata?.promptTokenCount ?? 0,
        tokensOutput: response.usageMetadata?.candidatesTokenCount ?? 0,
        durationMs: Date.now() - start,
      };
    });
  }
}

class OpenAICompatibleProvider implements AIProvider {
  public readonly id: AIProviderId;

  constructor(id: AIProviderId) {
    this.id = id;
  }

  private resolveConfig(runtimeConfig?: RuntimeAIOptions, fallbackModel?: string) {
    const def = getProviderDefinition(this.id);
    const rawBaseUrl = (runtimeConfig?.baseUrl || def.defaultBaseUrl || '').trim();
    const baseUrl = normalizeProviderBaseUrl(this.id, rawBaseUrl);
    if (!baseUrl) {
      throw new AIProviderHttpError(
        400,
        `Base URL untuk ${def.name} belum diisi. Silakan lengkapi Base URL di menu Settings.`
      );
    }

    const endpointUrl = buildChatCompletionsUrl(baseUrl, this.id);
    const model = (runtimeConfig?.model || fallbackModel || def.defaultModel || '').trim();
    if (!model) {
      throw new AIProviderHttpError(
        400,
        `Model AI Chat untuk ${def.name} belum diisi. Silakan isi nama model di menu Settings.`
      );
    }

    let apiKey = (runtimeConfig?.apiKey || '').trim();
    if (this.id === 'google-gemini' && !apiKey) {
      apiKey = resolveServerGeminiKey();
    }

    if (def.apiKeyRequired && !apiKey) {
      throw new AIProviderHttpError(
        400,
        `API Key untuk ${def.name} wajib diisi. Silakan masukkan API Key Anda di menu Settings.`
      );
    }

    return { def, endpointUrl, model, apiKey };
  }

  private async postCompletion(params: {
    endpointUrl: string;
    apiKey: string;
    model: string;
    providerName: string;
    messages: Array<Record<string, unknown>>;
    preferJsonObject: boolean;
  }): Promise<{ text: string; tokensInput: number; tokensOutput: number }> {
    const executeFetch = async (
      targetUrl: string,
      messagesPayload: Array<Record<string, unknown>>,
      useJsonFormat: boolean
    ): Promise<Record<string, unknown>> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'CreatorScale/1.0',
      };
      if (params.apiKey) {
        headers.Authorization = `Bearer ${params.apiKey}`;
      }
      if (this.id === 'openrouter') {
        headers['HTTP-Referer'] = resolveAppRefererUrl();
        headers['X-Title'] = 'CreatorScale';
      }

      const bodyPayload: Record<string, unknown> = {
        model: params.model,
        messages: messagesPayload,
        stream: false,
      };
      if (useJsonFormat) {
        bodyPayload.response_format = { type: 'json_object' };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90_000);

      try {
        const res = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(bodyPayload),
          signal: controller.signal,
        });
        const rawBody = await res.text();

        if (!res.ok) {
          const upstreamMsg = extractUpstreamErrorMessage(rawBody);
          throw { isHttpError: true, status: res.status, upstreamMsg };
        }

        let parsedJson: Record<string, unknown> | null = null;
        try {
          parsedJson = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          parsedJson = parseSseResponseToCompletionJson(rawBody);
          if (!parsedJson) {
            throw new AIProviderHttpError(
              502,
              `Respons dari ${params.providerName} bukan JSON yang valid. Periksa kembali Base URL endpoint Anda.`
            );
          }
        }

        // Some routers return HTTP 200 with an embedded error object
        if (parsedJson.error) {
          const upstreamMsg = extractUpstreamErrorMessage(rawBody);
          const embeddedStatus =
            typeof (parsedJson.error as { code?: number })?.code === 'number'
              ? Number((parsedJson.error as { code?: number }).code)
              : 400;
          throw { isHttpError: true, status: embeddedStatus, upstreamMsg };
        }

        return parsedJson;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw new AIProviderHttpError(
            504,
            `Permintaan ke ${params.providerName} melebihi batas waktu (timeout). Coba ulangi atau pilih model yang lebih cepat.`
          );
        }
        throw err;
      } finally {
        clearTimeout(timeout);
      }
    };

    const isUpstreamHttpError = (
      val: unknown
    ): val is { isHttpError: true; status: number; upstreamMsg: string } => {
      return Boolean(
        val &&
          typeof val === 'object' &&
          'isHttpError' in val &&
          (val as Record<string, unknown>).isHttpError === true &&
          'status' in val &&
          'upstreamMsg' in val
      );
    };

    const runWithCompatibilityFallbacks = async (
      targetUrl: string,
      messagesToSend: Array<Record<string, unknown>>,
      useJson: boolean,
      triedSystemMerge = false,
      triedV1Prefix = false
    ): Promise<Record<string, unknown>> => {
      const stillHasImagePart = messagesToSend.some((m) => Array.isArray(m.content));
      const hasSystemMessage = messagesToSend.some((m) => m.role === 'system');
      try {
        return await executeFetch(targetUrl, messagesToSend, useJson);
      } catch (err: unknown) {
        if (isUpstreamHttpError(err)) {
          const httpErr = err;
          const lower = httpErr.upstreamMsg.toLowerCase();
          const isAuthOrQuotaErr =
            httpErr.status === 401 ||
            httpErr.status === 402 ||
            httpErr.status === 403 ||
            httpErr.status === 404 ||
            lower.includes('invalid api key') ||
            lower.includes('unauthorized') ||
            lower.includes('insufficient') ||
            lower.includes('credit') ||
            lower.includes('balance') ||
            lower.includes('model_not_found') ||
            lower.includes('does not exist');

          // Fallback 0: Custom proxy entered without /v1 path returning 404
          if (
            this.id === 'custom-proxy' &&
            !triedV1Prefix &&
            httpErr.status === 404 &&
            !targetUrl.includes('/v1/chat/completions') &&
            targetUrl.endsWith('/chat/completions')
          ) {
            const v1Target = targetUrl.replace(/\/chat\/completions$/, '/v1/chat/completions');
            return await runWithCompatibilityFallbacks(
              v1Target,
              messagesToSend,
              useJson,
              triedSystemMerge,
              true
            );
          }

          // Fallback 1: Model does not support multimodal image_url array content
          if (
            stillHasImagePart &&
            (httpErr.status === 400 || httpErr.status === 422) &&
            (lower.includes('image') ||
              lower.includes('vision') ||
              lower.includes('multimodal') ||
              lower.includes('content') ||
              lower.includes('string'))
          ) {
            const textOnlyMessages = messagesToSend.map((msg) => {
              if (!Array.isArray(msg.content)) return msg;
              const textParts = (msg.content as Array<{ type?: string; text?: string }>)
                .filter((p) => p.type === 'text' && typeof p.text === 'string')
                .map((p) => p.text!)
                .join('\n');
              return {
                ...msg,
                content: `${textParts}\n\n[Catatan: Lampiran foto produk tidak diproses karena model ${params.model} hanya menerima teks.]`,
              };
            });
            return await runWithCompatibilityFallbacks(
              targetUrl,
              textOnlyMessages,
              useJson,
              triedSystemMerge,
              triedV1Prefix
            );
          }

          // Fallback 2: Model/provider rejected role: 'system' (common on reasoning/gemma adapters)
          if (
            hasSystemMessage &&
            !triedSystemMerge &&
            (httpErr.status === 400 || httpErr.status === 422) &&
            (lower.includes('system') || lower.includes('developer') || lower.includes('role'))
          ) {
            const sysTexts = messagesToSend
              .filter((m) => m.role === 'system' && typeof m.content === 'string')
              .map((m) => String(m.content));
            const rest = messagesToSend.filter((m) => m.role !== 'system');
            if (sysTexts.length > 0 && rest.length > 0) {
              const mergedRest = rest.map((m, idx) => {
                if (idx !== 0 || m.role !== 'user') return m;
                const sysBlock = `Instruksi Sistem:\n${sysTexts.join('\n')}\n\n`;
                if (typeof m.content === 'string') {
                  return { ...m, content: `${sysBlock}${m.content}` };
                }
                if (Array.isArray(m.content)) {
                  return {
                    ...m,
                    content: [{ type: 'text', text: sysBlock }, ...(m.content as unknown[])],
                  };
                }
                return m;
              });
              return await runWithCompatibilityFallbacks(
                targetUrl,
                mergedRest,
                useJson,
                true,
                triedV1Prefix
              );
            }
          }

          // Fallback 3: Model/provider rejected response_format=json_object
          const isResponseFormatRejection =
            useJson &&
            !isAuthOrQuotaErr &&
            (httpErr.status === 400 ||
              httpErr.status === 422 ||
              ((httpErr.status === 500 || httpErr.status === 501) &&
                (lower.includes('response_format') || lower.includes('json_object') || lower.includes('structured'))));

          if (isResponseFormatRejection) {
            return await runWithCompatibilityFallbacks(
              targetUrl,
              messagesToSend,
              false,
              triedSystemMerge,
              triedV1Prefix
            );
          }

          // Fallback 4: Brief transient retry for 429 / 502 / 503 / 504 (skip 520-526 origin-down errors)
          if (httpErr.status === 429 || (httpErr.status >= 502 && httpErr.status <= 504)) {
            await new Promise((r) => setTimeout(r, 700));
            try {
              return await executeFetch(targetUrl, messagesToSend, useJson);
            } catch (retryErr) {
              if (isUpstreamHttpError(retryErr)) {
                throw mapUpstreamStatusToUserError(
                  params.providerName,
                  retryErr.status,
                  retryErr.upstreamMsg
                );
              }
              throw retryErr;
            }
          }

          throw mapUpstreamStatusToUserError(params.providerName, httpErr.status, httpErr.upstreamMsg);
        }

        if (err instanceof AIProviderHttpError) throw err;

        const msg = err instanceof Error ? err.message : String(err);
        throw new AIProviderHttpError(
          502,
          `Tidak dapat terhubung ke ${params.providerName}. Periksa koneksi atau Base URL (${msg}).`
        );
      }
    };

    const json = await runWithCompatibilityFallbacks(
      params.endpointUrl,
      params.messages,
      params.preferJsonObject
    );
    const text = extractOpenAIMessageText(json);
    if (!text) {
      throw new AIProviderHttpError(
        502,
        `Model pada ${params.providerName} tidak mengembalikan teks jawaban. Coba pilih model lain.`
      );
    }

    const usage = (json.usage || {}) as {
      prompt_tokens?: number;
      completion_tokens?: number;
      input_tokens?: number;
      output_tokens?: number;
    };

    return {
      text,
      tokensInput: Number(usage.prompt_tokens ?? usage.input_tokens ?? 0) || 0,
      tokensOutput: Number(usage.completion_tokens ?? usage.output_tokens ?? 0) || 0,
    };
  }

  async generateStructured<T>(params: AIGenerateStructuredParams): Promise<AIGenerateResult<T>> {
    const start = Date.now();
    const { def, endpointUrl, model, apiKey } = this.resolveConfig(params.runtimeConfig, params.model);
    const skeleton = JSON.stringify(schemaToExampleSkeleton(params.responseSchema), null, 2);

    const structuredInstruction = `${params.systemInstruction}

ATURAN FORMAT OUTPUT (WAJIB):
Kembalikan HANYA satu objek JSON yang valid (tanpa blok markdown \`\`\`json dan tanpa penjelasan tambahan di luar JSON) mengikuti struktur kunci persis seperti contoh berikut:
${skeleton}`;

    const allImages: ImageAttachment[] = [
      ...(params.image ? [params.image] : []),
      ...(params.images || []),
    ].slice(0, 6);

    const userContent: unknown = allImages.length > 0
      ? [
          { type: 'text', text: params.prompt },
          ...allImages.map((img) => ({
            type: 'image_url',
            image_url: {
              url: `data:${img.mimeType};base64,${img.base64Data}`,
            },
          })),
        ]
      : params.prompt;

    const result = await this.postCompletion({
      endpointUrl,
      apiKey,
      model,
      providerName: def.name,
      messages: [
        { role: 'system', content: structuredInstruction },
        { role: 'user', content: userContent },
      ],
      preferJsonObject: true,
    });

    const jsonCandidate = extractJsonText(result.text);
    let parsed: T;
    try {
      parsed = JSON.parse(jsonCandidate) as T;
    } catch {
      throw new AIProviderHttpError(
        502,
        `Model "${model}" di ${def.name} mengembalikan format JSON yang tidak sesuai. Coba ulangi atau pilih model chat standar pada ${def.name}.`
      );
    }

    return {
      data: parsed,
      rawText: result.text,
      model,
      provider: this.id,
      tokensInput: result.tokensInput,
      tokensOutput: result.tokensOutput,
      durationMs: Date.now() - start,
    };
  }

  async generateChat(params: AIChatParams): Promise<AIChatResult> {
    const start = Date.now();
    const { def, endpointUrl, model, apiKey } = this.resolveConfig(params.runtimeConfig, params.model);

    const messages: Array<Record<string, unknown>> = [
      { role: 'system', content: params.systemInstruction },
      ...params.history.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ];

    const latestContent: unknown = params.image
      ? [
          { type: 'text', text: params.message },
          {
            type: 'image_url',
            image_url: {
              url: `data:${params.image.mimeType};base64,${params.image.base64Data}`,
            },
          },
        ]
      : params.message;

    messages.push({ role: 'user', content: latestContent });

    const result = await this.postCompletion({
      endpointUrl,
      apiKey,
      model,
      providerName: def.name,
      messages,
      preferJsonObject: false,
    });

    return {
      reply: result.text,
      model,
      provider: this.id,
      tokensInput: result.tokensInput,
      tokensOutput: result.tokensOutput,
      durationMs: Date.now() - start,
    };
  }
}

const geminiProvider = new GeminiAIProvider();
const openAICompatibleProviders: Record<AIProviderId, OpenAICompatibleProvider> = {
  'google-gemini': new OpenAICompatibleProvider('google-gemini'),
  openrouter: new OpenAICompatibleProvider('openrouter'),
  sumopod: new OpenAICompatibleProvider('sumopod'),
  'maia-router': new OpenAICompatibleProvider('maia-router'),
  nararouter: new OpenAICompatibleProvider('nararouter'),
  'custom-proxy': new OpenAICompatibleProvider('custom-proxy'),
};

export function getAIProvider(runtimeConfig?: RuntimeAIOptions): AIProvider {
  const providerId = runtimeConfig?.provider;
  if (providerId && isValidAIProviderId(providerId)) {
    if (providerId === 'google-gemini') {
      const customBase = normalizeProviderBaseUrl('google-gemini', runtimeConfig?.baseUrl || '');
      if (
        customBase &&
        customBase !== 'https://generativelanguage.googleapis.com' &&
        (customBase.endsWith('/v1') || customBase.endsWith('/chat/completions') || customBase.endsWith('/openai'))
      ) {
        return openAICompatibleProviders['google-gemini'];
      }
      return geminiProvider;
    }
    return openAICompatibleProviders[providerId];
  }
  return geminiProvider;
}

export async function fetchAvailableModels(runtimeConfig?: RuntimeAIOptions): Promise<string[]> {
  const providerId: AIProviderId =
    runtimeConfig?.provider && isValidAIProviderId(runtimeConfig.provider)
      ? runtimeConfig.provider
      : 'google-gemini';
  const def = getProviderDefinition(providerId);
  const normalizedBase = normalizeProviderBaseUrl(providerId, runtimeConfig?.baseUrl || def.defaultBaseUrl);
  const apiKey = (runtimeConfig?.apiKey || '').trim();

  if (
    providerId === 'google-gemini' &&
    (!normalizedBase || normalizedBase === 'https://generativelanguage.googleapis.com')
  ) {
    const key = apiKey || resolveServerGeminiKey();
    if (!key) {
      return def.suggestedModels.map((m) => m.id);
    }
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'CreatorScale/1.0' },
          signal: AbortSignal.timeout(12_000),
        }
      );
      if (!res.ok) {
        const raw = await res.text();
        throw mapUpstreamStatusToUserError(def.name, res.status, extractUpstreamErrorMessage(raw));
      }
      const json = (await res.json()) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      };
      const liveIds = (json.models || [])
        .filter(
          (m) =>
            m.name &&
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes('generateContent')
        )
        .map((m) => m.name!.replace(/^models\//, ''))
        .filter((id) => !DEPRECATED_GEMINI_MODELS.has(id.toLowerCase()));

      const merged = Array.from(new Set([...def.suggestedModels.map((m) => m.id), ...liveIds]));
      return merged.slice(0, 80);
    } catch (err) {
      if (err instanceof AIProviderHttpError) throw err;
      return def.suggestedModels.map((m) => m.id);
    }
  }

  if (!normalizedBase) {
    throw new AIProviderHttpError(
      400,
      `Base URL untuk ${def.name} belum diisi. Silakan lengkapi Base URL terlebih dahulu.`
    );
  }

  const modelsUrl = buildModelsUrl(normalizedBase, providerId);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'CreatorScale/1.0',
  };
  const effectiveKey =
    apiKey || (providerId === 'google-gemini' ? resolveServerGeminiKey() : '');
  if (effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  }
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = resolveAppRefererUrl();
    headers['X-Title'] = 'CreatorScale';
  }

  let res: Response;
  try {
    res = await fetch(modelsUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new AIProviderHttpError(
      502,
      `Tidak dapat memuat daftar model dari ${def.name} (${msg}).`
    );
  }

  const rawBody = await res.text();
  if (!res.ok) {
    throw mapUpstreamStatusToUserError(def.name, res.status, extractUpstreamErrorMessage(rawBody));
  }

  let parsed: { data?: Array<{ id?: string }>; models?: Array<{ id?: string; name?: string }> };
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new AIProviderHttpError(
      502,
      `Endpoint daftar model ${def.name} tidak mengembalikan JSON yang valid.`
    );
  }

  const rawList = Array.isArray(parsed.data)
    ? parsed.data.map((m) => m?.id || '')
    : Array.isArray(parsed.models)
    ? parsed.models.map((m) => m?.id || m?.name || '')
    : [];

  const cleaned = Array.from(new Set(rawList.map((id) => id.trim()).filter(Boolean)));
  if (cleaned.length === 0) {
    return def.suggestedModels.map((m) => m.id);
  }
  return cleaned.slice(0, 150);
}

export async function fetchGroundedUrlContext(
  targetUrl: string,
  platform: 'youtube' | 'instagram',
  runtimeConfig?: RuntimeAIOptions
): Promise<string> {
  const customGeminiKey =
    runtimeConfig?.provider === 'google-gemini' ? (runtimeConfig.apiKey || '').trim() : '';
  const apiKey = customGeminiKey || resolveServerGeminiKey();
  if (!apiKey) return '';

  try {
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await client.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Kumpulkan informasi faktual publik mengenai channel/akun ${platform === 'youtube' ? 'YouTube' : 'Instagram'} pada URL berikut: ${targetUrl}. Sebutkan nama channel/akun, niche, topik video atau konten utama yang sering diangkat, gaya bahasa penyampaian, dan format visual atau carousel jika terlihat dari sumber publik.`,
      config: {
        tools: [{ urlContext: {} }, { googleSearch: {} }],
      },
    });
    return (response.text || '').trim().slice(0, 3500);
  } catch {
    return '';
  }
}
