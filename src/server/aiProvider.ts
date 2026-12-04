import { GoogleGenAI, Schema, Type } from '@google/genai';
import {
  AIProviderId,
  getProviderDefinition,
  isValidAIProviderId,
} from '../lib/aiProviders.ts';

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
      `Model ${trimmed} sudah tidak didukung. Gunakan gemini-4-hydrogen atau gemini-3.1-flash-lite.`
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
  // IPv4 private/loopback/link-local ranges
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
  // IPv6 loopback/link-local/ULA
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

function buildChatCompletionsUrl(baseUrl: string): string {
  const parsed = validateSafeExternalUrl(baseUrl);
  const clean = parsed.toString().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) {
    return clean;
  }
  return `${clean}/chat/completions`;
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
  if (!firstChoice) return '';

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
          if (part && typeof part === 'object' && 'text' in part && typeof (part as { text?: unknown }).text === 'string') {
            return (part as { text: string }).text;
          }
          return '';
        })
        .join('\n')
        .trim();
      if (joined) return stripReasoningThinkTags(joined);
    }
  }

  if (typeof firstChoice.text === 'string' && firstChoice.text.trim()) {
    return stripReasoningThinkTags(firstChoice.text);
  }
  return '';
}

function extractUpstreamErrorMessage(rawBody: string): string {
  if (!rawBody) return '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; metadata?: { raw?: string } } | string;
      message?: string;
      detail?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error === 'object') {
      const base = parsed.error.message || '';
      const rawMeta = parsed.error.metadata?.raw || '';
      return rawMeta ? `${base} (${rawMeta})` : base;
    }
    if (typeof parsed.message === 'string') return parsed.message;
    if (typeof parsed.detail === 'string') return parsed.detail;
  } catch {
    // non-JSON body
  }
  return rawBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260);
}

function mapUpstreamStatusToUserError(
  providerLabel: string,
  status: number,
  upstreamMsg: string
): AIProviderHttpError {
  const lower = upstreamMsg.toLowerCase();
  if (status === 401 || status === 403 || lower.includes('invalid api key') || lower.includes('unauthorized')) {
    return new AIProviderHttpError(
      401,
      `API Key untuk ${providerLabel} tidak valid atau tidak memiliki izin akses. Periksa API Key Anda di menu Settings.`
    );
  }
  if (status === 402 || lower.includes('insufficient') || lower.includes('balance') || lower.includes('credit')) {
    return new AIProviderHttpError(
      402,
      `Saldo atau kredit akun ${providerLabel} Anda tidak mencukupi. Silakan isi saldo provider Anda atau ganti provider lain di Settings.`
    );
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('does not exist')) {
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
  if (status >= 500) {
    return new AIProviderHttpError(
      502,
      `Server ${providerLabel} sedang mengalami gangguan sementara (HTTP ${status}). Silakan coba lagi beberapa saat.`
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
    const apiKey = customKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new AIProviderHttpError(
        503,
        'API Key Google Gemini belum dikonfigurasi. Isi API Key di Settings atau Secrets server.'
      );
    }

    const customBaseUrl = (runtimeConfig?.baseUrl || '').trim().replace(/\/+$/, '');
    const defaultBaseUrl = 'https://generativelanguage.googleapis.com';
    const httpOptions: { baseUrl?: string; headers: Record<string, string> } = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };
    if (customBaseUrl && customBaseUrl !== defaultBaseUrl) {
      validateSafeExternalUrl(customBaseUrl);
      httpOptions.baseUrl = customBaseUrl;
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
    const baseUrl = (runtimeConfig?.baseUrl || def.defaultBaseUrl || '').trim();
    if (!baseUrl) {
      throw new AIProviderHttpError(
        400,
        `Base URL untuk ${def.name} belum diisi. Silakan lengkapi Base URL di menu Settings.`
      );
    }

    const endpointUrl = buildChatCompletionsUrl(baseUrl);
    const model = (runtimeConfig?.model || fallbackModel || def.defaultModel || '').trim();
    if (!model) {
      throw new AIProviderHttpError(
        400,
        `Model AI Chat untuk ${def.name} belum diisi. Silakan isi nama model di menu Settings.`
      );
    }

    const apiKey = (runtimeConfig?.apiKey || '').trim();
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
      messagesPayload: Array<Record<string, unknown>>,
      useJsonFormat: boolean
    ): Promise<Record<string, unknown>> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (params.apiKey) {
        headers.Authorization = `Bearer ${params.apiKey}`;
      }
      if (this.id === 'openrouter') {
        headers['HTTP-Referer'] = process.env.APP_URL || 'https://creatorscale.app';
        headers['X-Title'] = 'CreatorScale';
      }

      const bodyPayload: Record<string, unknown> = {
        model: params.model,
        messages: messagesPayload,
      };
      if (useJsonFormat) {
        bodyPayload.response_format = { type: 'json_object' };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90_000);

      try {
        const res = await fetch(params.endpointUrl, {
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

        let parsedJson: Record<string, unknown>;
        try {
          parsedJson = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          throw new AIProviderHttpError(
            502,
            `Respons dari ${params.providerName} bukan JSON yang valid. Periksa kembali Base URL endpoint Anda.`
          );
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
      messagesToSend: Array<Record<string, unknown>>,
      useJson: boolean
    ): Promise<Record<string, unknown>> => {
      const stillHasImagePart = messagesToSend.some((m) => Array.isArray(m.content));
      try {
        return await executeFetch(messagesToSend, useJson);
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
            return await runWithCompatibilityFallbacks(textOnlyMessages, useJson);
          }

          // Fallback 2: Model/provider rejected response_format=json_object
          if (
            useJson &&
            !isAuthOrQuotaErr &&
            (httpErr.status === 400 || httpErr.status === 422)
          ) {
            return await runWithCompatibilityFallbacks(messagesToSend, false);
          }

          // Fallback 3: Brief transient retry for 429 / 502 / 503 / 504
          if (httpErr.status === 429 || httpErr.status >= 502) {
            await new Promise((r) => setTimeout(r, 700));
            try {
              return await executeFetch(messagesToSend, useJson);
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

    const json = await runWithCompatibilityFallbacks(params.messages, params.preferJsonObject);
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
        `Model "${model}" di ${def.name} mengembalikan format JSON yang tidak sesuai. Coba ulangi atau pilih model seperti gpt-4o-mini / gemini-2.5-flash.`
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
const openAICompatibleProviders: Record<Exclude<AIProviderId, 'google-gemini'>, OpenAICompatibleProvider> = {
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
      const customBase = (runtimeConfig?.baseUrl || '').trim().replace(/\/+$/, '');
      if (
        customBase &&
        customBase !== 'https://generativelanguage.googleapis.com' &&
        (customBase.endsWith('/v1') || customBase.endsWith('/chat/completions') || customBase.endsWith('/openai'))
      ) {
        return openAICompatibleProviders['custom-proxy'];
      }
      return geminiProvider;
    }
    return openAICompatibleProviders[providerId];
  }
  return geminiProvider;
}

export async function fetchGroundedUrlContext(
  targetUrl: string,
  platform: 'youtube' | 'instagram',
  runtimeConfig?: RuntimeAIOptions
): Promise<string> {
  const customGeminiKey =
    runtimeConfig?.provider === 'google-gemini' ? (runtimeConfig.apiKey || '').trim() : '';
  const apiKey = customGeminiKey || (process.env.GEMINI_API_KEY || '').trim();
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

