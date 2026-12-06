import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Type } from '@google/genai';
import {
  requireAuth,
  issueDemoToken,
  issueLocalToken,
  sanitizeLocalUid,
  DEMO_USER_UID,
} from './src/server/authMiddleware.ts';
import type { AuthRequest } from './src/server/authMiddleware.ts';
import {
  AIProviderHttpError,
  fetchAvailableModels,
  getAIProvider,
  parseDataUrlToImageAttachment,
} from './src/server/aiProvider.ts';
import type { RuntimeAIOptions } from './src/server/aiProvider.ts';
import { sanitizeAssistantPlainText } from './src/lib/textSanitizer.ts';
import {
  buildContextBlock,
  SYSTEM_MARKETING_INSTRUCTION,
  formatCurrencyIDR,
} from './src/server/prompts.ts';
import type {
  BusinessContextInput,
  ProductContextInput,
  ChannelContextInput,
} from './src/server/prompts.ts';
import { analyzeSocialChannel } from './src/server/socialAnalyzer.ts';
import {
  disconnectInstagramForUser,
  disconnectYouTubeForUser,
  getAllPlatformStatusesForUser,
  getInstagramStatusForUser,
  getYouTubeStatusForUser,
  resolveInstagramCredentials,
  resolveYouTubeCredentials,
  saveInstagramConfigForUser,
  saveYouTubeConfigForUser,
  setInstagramTestStateForUser,
  setYouTubeTestStateForUser,
} from './src/server/platformStore.ts';
import {
  fetchYouTubeChannelAnalytics,
  parseYouTubeChannelInput,
  testYouTubeApiConnection,
  validateYouTubeApiKeyFormat,
} from './src/server/youtubeService.ts';
import {
  fetchInstagramAccountAnalytics,
  testInstagramApiConnection,
  validateInstagramCredentialsInput,
} from './src/server/instagramService.ts';
import type { SocialPlatform } from './src/types/marketscale.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '12mb' }));

// Origin-validated CORS for /api routes when frontend and backend are served on separate origins (never wildcard *)
function isAllowedCorsOrigin(origin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    (host === 'localhost' || host === '127.0.0.1')
  ) {
    return true;
  }
  const allowedList: string[] = [];
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      allowedList.push(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  const extra = (process.env.CORS_ALLOWED_ORIGINS || '').split(',');
  for (const item of extra) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      allowedList.push(new URL(trimmed).origin);
    } catch {
      // ignore invalid origin
    }
  }
  return allowedList.includes(parsed.origin);
}

app.use('/api', (req: Request, res: Response, next: () => void) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && isAllowedCorsOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

// Simple per-user / per-IP in-memory rate limiting
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function checkRateLimit(uid: string, req?: Request, customLimit?: number): boolean {
  const now = Date.now();
  const isDemo = uid === DEMO_USER_UID;
  const limit = customLimit ?? (isDemo ? 15 : 60);
  const key = isDemo && req ? `demo:${getClientIp(req)}` : uid;
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}

function mapAIErrorMessage(err: unknown): { status: number; message: string } {
  if (err instanceof AIProviderHttpError) {
    return { status: err.status, message: err.message };
  }

  const msg = err instanceof Error ? err.message : String(err);
  console.error('CreatorScale AI route error:', msg);

  if (msg.includes('Ukuran gambar terlalu besar')) {
    return { status: 400, message: msg };
  }
  if (
    msg.includes('API Key') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('401') ||
    msg.includes('403')
  ) {
    return {
      status: 401,
      message: 'API Key tidak valid atau belum memiliki akses. Periksa API Key pada menu Settings atau Secrets server.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Kuota permintaan AI sementara penuh. Silakan tunggu sebentar dan coba kembali.',
    };
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 400,
      message: 'Model AI atau endpoint tidak tersedia. Periksa Base URL dan nama Model AI Chat di Settings.',
    };
  }
  if (msg.includes('INVALID_ARGUMENT') || msg.includes('400')) {
    return {
      status: 400,
      message: `Permintaan tidak valid oleh provider AI. Periksa kembali Model AI Chat dan Base URL (${msg.slice(0, 140)}).`,
    };
  }
  if (
    msg.includes('fetch failed') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('ETIMEDOUT')
  ) {
    return {
      status: 502,
      message: 'Tidak dapat terhubung ke server provider AI. Periksa kembali Base URL dan koneksi jaringan.',
    };
  }
  return {
    status: 500,
    message: 'AI sedang mengalami kendala. Silakan coba kembali beberapa saat.',
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', app: 'CreatorScale', provider: 'multi-provider' });
});

app.post('/api/ai/test-connection', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan tes koneksi. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const { aiConfig, model } = req.body as {
      aiConfig?: RuntimeAIOptions;
      model?: string;
    };

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateChat({
      model: aiConfig?.model || model,
      systemInstruction: 'Anda adalah asisten verifikasi koneksi API. Balas singkat dalam 1 kalimat.',
      history: [],
      message: 'Halo, balas singkat saja: Koneksi AI berhasil.',
      runtimeConfig: aiConfig,
    });

    res.json({
      ok: true,
      result: { reply: result.reply },
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/models', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 25)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan daftar model. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const { aiConfig } = req.body as { aiConfig?: RuntimeAIOptions };
    const models = await fetchAvailableModels(aiConfig);
    res.json({ models });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/auth/demo-token', (req: Request, res: Response) => {
  const ipKey = `demo-token:${getClientIp(req)}`;
  if (!checkRateLimit(ipKey, req, 30)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan sesi demo. Mohon tunggu sebentar.' });
    return;
  }
  res.json(issueDemoToken());
});

app.post('/api/auth/local-token', (req: Request, res: Response) => {
  const ipKey = `local-token:${getClientIp(req)}`;
  if (!checkRateLimit(ipKey, req, 40)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan token sesi lokal. Mohon tunggu sebentar.' });
    return;
  }
  const safeUid = sanitizeLocalUid((req.body as { userId?: unknown })?.userId);
  if (!safeUid) {
    res.status(400).json({ error: 'ID pengguna lokal tidak valid.' });
    return;
  }
  res.json(issueLocalToken(safeUid));
});

// 1. Daily Content Idea Generator
app.post('/api/ai/ideas', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      imageDataUrl,
      platform = 'Instagram',
      targetAudience = '',
      goal = 'Meningkatkan kesadaran & penjualan',
      pillars = [],
      tone = 'Friendly & Persuasif',
      count = 5,
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      imageDataUrl?: string;
      platform?: string;
      targetAudience?: string;
      goal?: string;
      pillars?: string[];
      tone?: string;
      count?: number;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const safeCount = Math.min(Math.max(Number(count) || 5, 3), 30);
    const image = parseDataUrlToImageAttachment(imageDataUrl);
    const contextBlock = buildContextBlock(business, product, Boolean(image), channel);

    const prompt = `${contextBlock}

TUGAS: Buat tepat ${safeCount} ide konten pemasaran harian yang variatif, segar, dan praktis dieksekusi oleh pemilik UMKM.
- Platform Utama: ${platform}
- Target Audience Tambahan: ${targetAudience || 'Sesuai profil bisnis/produk'}
- Tujuan Konten: ${goal}
- Content Pillars Prioritas: ${pillars.length ? pillars.join(', ') : 'Campuran Edukasi, Promosi, Storytelling, Behind the Scenes, Social Proof, Tips & Tricks'}
- Gaya Bahasa (Tone): ${tone}

Pastikan setiap ide memiliki sudut pandang berbeda (tidak berulang), hook yang tajam, dan brief singkat yang langsung bisa dieksekusi.`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<{ ideas: unknown[] }>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      image,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ideas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                pillar: { type: Type.STRING },
                concept: { type: Type.STRING },
                hook: { type: Type.STRING },
                format: { type: Type.STRING },
                recommendedPlatform: { type: Type.STRING },
                goal: { type: Type.STRING },
                cta: { type: Type.STRING },
                brief: { type: Type.STRING },
              },
              required: ['title', 'pillar', 'concept', 'hook', 'format', 'recommendedPlatform', 'goal', 'cta', 'brief'],
            },
          },
        },
        required: ['ideas'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 2. 30-Day Content Plan Generator
app.post('/api/ai/content-plan', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      platform = 'Instagram & TikTok',
      targetAudience = '',
      goal = 'Konsistensi brand & peningkatan penjualan',
      campaign = '',
      tone = 'Friendly & Persuasif',
      frequency = 'Setiap hari (30 hari)',
      startDate = new Date().toISOString().slice(0, 10),
      distribution = { edukasi: 30, showcase: 20, entertainment: 15, storytelling: 15, engagement: 10, promotional: 10 },
      additionalInfo = '',
      daysCount = 30,
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      platform?: string;
      targetAudience?: string;
      goal?: string;
      campaign?: string;
      tone?: string;
      frequency?: string;
      startDate?: string;
      distribution?: Record<string, number>;
      additionalInfo?: string;
      daysCount?: number;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const safeDays = Math.min(Math.max(Number(daysCount) || 30, 7), 30);
    const contextBlock = buildContextBlock(business, product, false, channel);

    const prompt = `${contextBlock}

TUGAS: Susun rencana kalender konten pemasaran terstruktur untuk ${safeDays} hari mulai tanggal ${startDate}.
- Platform: ${platform}
- Target Audience: ${targetAudience || 'Sesuai profil'}
- Tujuan Marketing: ${goal}
- Nama Campaign: ${campaign || 'Pertumbuhan Organik & Promosi'}
- Tone of Voice: ${tone}
- Frekuensi Posting: ${frequency}
- Distribusi Pilar Konten: Edukasi ${distribution.edukasi ?? 30}%, Product Showcase ${distribution.showcase ?? 20}%, Entertainment ${distribution.entertainment ?? 15}%, Storytelling ${distribution.storytelling ?? 15}%, Engagement ${distribution.engagement ?? 10}%, Promotional ${distribution.promotional ?? 10}%
- Catatan Tambahan: ${additionalInfo || '-'}

Hasilkan tepat ${safeDays} entri berurutan dari hari ke-1 sampai hari ke-${safeDays} dengan tanggal berformat YYYY-MM-DD mulai ${startDate}.`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<{ planTitle: string; summary: string; days: unknown[] }>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          planTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          days: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                day: { type: Type.INTEGER },
                date: { type: Type.STRING },
                title: { type: Type.STRING },
                idea: { type: Type.STRING },
                pillar: { type: Type.STRING },
                format: { type: Type.STRING },
                platform: { type: Type.STRING },
                hook: { type: Type.STRING },
                shortCaption: { type: Type.STRING },
                cta: { type: Type.STRING },
                goal: { type: Type.STRING },
              },
              required: ['day', 'date', 'title', 'idea', 'pillar', 'format', 'platform', 'hook', 'shortCaption', 'cta', 'goal'],
            },
          },
        },
        required: ['planTitle', 'summary', 'days'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 3. Caption Generator
app.post('/api/ai/caption', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      imageDataUrl,
      platform = 'Instagram',
      tone = 'Friendly',
      style = 'Soft Selling',
      goal = 'Meningkatkan interaksi & pembelian',
      ctaPreference = 'Pesan via WhatsApp / link bio',
      emojiPreference = 'Secukupnya',
      hashtagPreference = '5-8 hashtag relevan',
      captionLength = 'Sedang',
      customContext = '',
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      imageDataUrl?: string;
      platform?: string;
      tone?: string;
      style?: string;
      goal?: string;
      ctaPreference?: string;
      emojiPreference?: string;
      hashtagPreference?: string;
      captionLength?: string;
      customContext?: string;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const image = parseDataUrlToImageAttachment(imageDataUrl);
    const contextBlock = buildContextBlock(business, product, Boolean(image), channel);

    const prompt = `${contextBlock}

TUGAS: Buat caption pemasaran siap posting untuk platform ${platform}.
- Gaya Caption (Style): ${style}
- Tone of Voice: ${tone}
- Tujuan Posting: ${goal}
- Preferensi CTA: ${ctaPreference}
- Penggunaan Emoji: ${emojiPreference}
- Preferensi Hashtag: ${hashtagPreference}
- Panjang Caption: ${captionLength}
- Konteks Tambahan / Promo: ${customContext || '-'}

ATURAN PLATFORM (${platform}):
- Instagram: Opening line kuat, paragraf rapi mudah dibaca di mobile, CTA jelas, hashtag relevan.
- TikTok: Natural, ringkas, conversational, mengundang komentar/klik keranjang.
- Facebook: Hangat, informatif, mendorong diskusi.
- WhatsApp: Personal, ringkas, sopan, tidak terkesan spam massal.
- Threads / Marketplace: Padat, jelas manfaat & harga jika tersedia.

Sertakan juga 2 alternatif variasi caption singkat dengan sudut pandang berbeda.`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<Record<string, unknown>>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      image,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          openingLine: { type: Type.STRING },
          body: { type: Type.STRING },
          cta: { type: Type.STRING },
          hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          fullCaption: { type: Type.STRING },
          alternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['openingLine', 'body', 'cta', 'hashtags', 'fullCaption', 'alternatives'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 4. 3-Second Video Hook Generator
app.post('/api/ai/hooks', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      imageDataUrl,
      theme = '',
      platform = 'TikTok / Reels',
      goal = 'Menahan penonton di 3 detik pertama',
      tone = 'Natural & Penasaran',
      videoType = 'Product Showcase',
      categories = [],
      count = 12,
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      imageDataUrl?: string;
      theme?: string;
      platform?: string;
      goal?: string;
      tone?: string;
      videoType?: string;
      categories?: string[];
      count?: number;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const safeCount = Math.min(Math.max(Number(count) || 12, 5), 20);
    const image = parseDataUrlToImageAttachment(imageDataUrl);
    const contextBlock = buildContextBlock(business, product, Boolean(image), channel);

    const prompt = `${contextBlock}

TUGAS: Buat ${safeCount} kalimat Hook 3 Detik Pertama untuk video pendek di ${platform}.
- Tema Video: ${theme || 'Promosi & edukasi produk'}
- Tipe Video: ${videoType}
- Tujuan Video: ${goal}
- Tone: ${tone}
- Kategori Hook Prioritas: ${categories.length ? categories.join(', ') : 'Curiosity, Problem-Solution, Relatable, Question, Unexpected Fact, Bold Statement, Storytelling, Mistake, Tutorial, Product Reveal'}

Setiap hook harus menyertakan: kalimat hook lisan/teks layar, jenis hook, konsep visual pembuka (3 detik pertama), ide gerakan/scene kamera, dan tujuan hook.`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<{ hooks: unknown[] }>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      image,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          hooks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hookLine: { type: Type.STRING },
                hookType: { type: Type.STRING },
                openingVisual: { type: Type.STRING },
                sceneMovement: { type: Type.STRING },
                hookGoal: { type: Type.STRING },
              },
              required: ['hookLine', 'hookType', 'openingVisual', 'sceneMovement', 'hookGoal'],
            },
          },
        },
        required: ['hooks'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 5. Video Script Generator
app.post('/api/ai/video-script', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      imageDataUrl,
      platform = 'TikTok & Instagram Reels',
      videoType = 'Product Promotion',
      duration = '30 detik',
      tone = 'Natural & Meyakinkan',
      goal = 'Mendorong penonton klik link / order',
      cta = 'Cek keranjang kuning atau chat WhatsApp sekarang!',
      additionalInfo = '',
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      imageDataUrl?: string;
      platform?: string;
      videoType?: string;
      duration?: string;
      tone?: string;
      goal?: string;
      cta?: string;
      additionalInfo?: string;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const image = parseDataUrlToImageAttachment(imageDataUrl);
    const contextBlock = buildContextBlock(business, product, Boolean(image), channel);

    const prompt = `${contextBlock}

TUGAS: Buat script video pendek scene-by-scene yang mudah direkam oleh pemilik UMKM hanya bermodalkan HP.
- Platform: ${platform}
- Tipe Video: ${videoType}
- Durasi Target: ${duration}
- Tone: ${tone}
- Tujuan: ${goal}
- CTA yang diinginkan: ${cta}
- Arahan Tambahan / Hook Pilihan: ${additionalInfo || '-'}

Pecah script menjadi beberapa scene berurutan (misal: Hook 0-3 detik, Masalah/Konteks, Showcase Produk, Manfaat/Bukti, CTA Penutup) dengan durasi proporsional agar pas dengan ${duration}.`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<Record<string, unknown>>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      image,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          totalDuration: { type: Type.STRING },
          platform: { type: Type.STRING },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sceneNumber: { type: Type.INTEGER },
                sectionLabel: { type: Type.STRING },
                duration: { type: Type.STRING },
                visual: { type: Type.STRING },
                cameraDirection: { type: Type.STRING },
                voiceover: { type: Type.STRING },
                onScreenText: { type: Type.STRING },
                transitionSuggestion: { type: Type.STRING },
                soundSuggestion: { type: Type.STRING },
              },
              required: [
                'sceneNumber',
                'sectionLabel',
                'duration',
                'visual',
                'cameraDirection',
                'voiceover',
                'onScreenText',
                'transitionSuggestion',
                'soundSuggestion',
              ],
            },
          },
          fullVoiceover: { type: Type.STRING },
          closingNotes: { type: Type.STRING },
        },
        required: ['title', 'totalDuration', 'platform', 'scenes', 'fullVoiceover', 'closingNotes'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 6. Headline & CTA Generator
app.post('/api/ai/headline-cta', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      platform = 'Instagram & Landing Page',
      goal = 'Meningkatkan klik & konversi',
      tone = 'Persuasif',
      headlineType = 'Benefit-focused & Curiosity',
      ctaType = 'Order Now / Chat WhatsApp',
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      platform?: string;
      goal?: string;
      tone?: string;
      headlineType?: string;
      ctaType?: string;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const contextBlock = buildContextBlock(business, product, false, channel);

    const prompt = `${contextBlock}

TUGAS: Buat 10 variasi Headline dan 10 variasi Call-To-Action (CTA), beserta 5 pasangan kombinasi terbaik (Headline + CTA).
- Platform: ${platform}
- Tujuan: ${goal}
- Tone: ${tone}
- Fokus Jenis Headline: ${headlineType}
- Fokus Jenis CTA: ${ctaType}`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<Record<string, unknown>>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headlines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                type: { type: Type.STRING },
                angle: { type: Type.STRING },
              },
              required: ['text', 'type', 'angle'],
            },
          },
          ctas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                type: { type: Type.STRING },
              },
              required: ['text', 'type'],
            },
          },
          recommendedPairs: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                cta: { type: Type.STRING },
                bestFor: { type: Type.STRING },
              },
              required: ['headline', 'cta', 'bestFor'],
            },
          },
        },
        required: ['headlines', 'ctas', 'recommendedPairs'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 7. Promo Generator (with Business Safety check)
app.post('/api/ai/promo', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      promoType = 'Bundling',
      goal = 'Meningkatkan nilai transaksi rata-rata',
      period = 'Akhir pekan ini (Jumat - Minggu)',
      platform = 'Instagram, TikTok & WhatsApp',
      budgetNote = '',
      minSafePrice = 0,
      targetDiscountPercent = 0,
      additionalInfo = '',
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      promoType?: string;
      goal?: string;
      period?: string;
      platform?: string;
      budgetNote?: string;
      minSafePrice?: number;
      targetDiscountPercent?: number;
      additionalInfo?: string;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const contextBlock = buildContextBlock(business, product, false, channel);
    const productPrice = Number(product?.price || 0);
    const minPrice = Number(minSafePrice || 0);
    const discountPct = Number(targetDiscountPercent || 0);

    let safetyContext = 'Tidak ada batas harga minimum yang diinput pengguna.';
    if (productPrice > 0 && minPrice > 0) {
      const estimatedPromoPrice = discountPct > 0 ? productPrice * (1 - discountPct / 100) : product?.promoPrice || productPrice;
      safetyContext = `Harga Normal: ${formatCurrencyIDR(productPrice)}. Batas Harga Aman Minimum: ${formatCurrencyIDR(minPrice)}. Estimasi Harga Setelah Diskon: ${formatCurrencyIDR(estimatedPromoPrice)}.`;
    }

    const prompt = `${contextBlock}

TUGAS: Rancang strategi promo yang realistis, menguntungkan, dan relevan untuk UMKM.
- Jenis Promo: ${promoType}
- Tujuan Promo: ${goal}
- Periode Promo: ${period}
- Platform Promosi: ${platform}
- Anggaran/Catatan Margin: ${budgetNote || '-'}
- Keamanan Bisnis (Business Safety): ${safetyContext}
- Informasi Tambahan: ${additionalInfo || '-'}

ATURAN KEAMANAN BISNIS:
- Jangan merekomendasikan potongan harga di bawah batas harga aman minimum (${minPrice > 0 ? formatCurrencyIDR(minPrice) : 'jika ditentukan'}).
- Jika rencana diskon melebihi batas aman atau berisiko menggerus margin terlalu dalam, wajib isi field "safetyWarning" dengan peringatan jelas dan tawarkan alternatif seperti bundling, free gift bernilai tambah, atau minimum pembelian.
- Jika aman, isi "safetyWarning" dengan catatan singkat bahwa skema berada dalam batas harga aman (tanpa mengklaim angka profit pasti jika data biaya modal tidak tersedia).`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<Record<string, unknown>>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          promoName: { type: Type.STRING },
          concept: { type: Type.STRING },
          mechanism: { type: Type.STRING },
          period: { type: Type.STRING },
          targetAudience: { type: Type.STRING },
          goal: { type: Type.STRING },
          safetyWarning: { type: Type.STRING },
          headline: { type: Type.STRING },
          promoCopy: { type: Type.STRING },
          caption: { type: Type.STRING },
          cta: { type: Type.STRING },
          visualIdea: { type: Type.STRING },
          recommendedChannels: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'promoName',
          'concept',
          'mechanism',
          'period',
          'targetAudience',
          'goal',
          'safetyWarning',
          'headline',
          'promoCopy',
          'caption',
          'cta',
          'visualIdea',
          'recommendedChannels',
        ],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 8. Poster & Design Brief Generator
app.post('/api/ai/design-brief', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      business,
      product,
      channel,
      imageDataUrl,
      designType = 'Instagram Feed',
      goal = 'Menarik perhatian calon pembeli',
      platform = 'Instagram',
      size = '1080x1350 px (4:5)',
      theme = 'Modern Clean Lokal',
      colorPreference = 'Sesuai warna brand',
      tone = 'Elegan & Menggugah',
      headline = '',
      promoText = '',
      cta = 'Pesan Sekarang',
      additionalInfo = '',
      model,
      aiConfig,
    } = req.body as {
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      imageDataUrl?: string;
      designType?: string;
      goal?: string;
      platform?: string;
      size?: string;
      theme?: string;
      colorPreference?: string;
      tone?: string;
      headline?: string;
      promoText?: string;
      cta?: string;
      additionalInfo?: string;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const image = parseDataUrlToImageAttachment(imageDataUrl);
    const contextBlock = buildContextBlock(business, product, Boolean(image), channel);

    const prompt = `${contextBlock}

TUGAS: Buat Design Brief lengkap dan Prompt Visual terstruktur untuk desainer atau alat pembuat gambar AI.
- Jenis Desain: ${designType}
- Platform: ${platform}
- Ukuran/Rasio: ${size}
- Tema Visual: ${theme}
- Preferensi Warna: ${colorPreference}
- Tone Desain: ${tone}
- Tujuan: ${goal}
- Headline yang diinginkan: ${headline || 'Buatkan headline paling cocok'}
- Info Promo/Harga: ${promoText || (product?.promoPrice ? formatCurrencyIDR(product.promoPrice) : product?.price ? formatCurrencyIDR(product.price) : '-')}
- CTA: ${cta}
- Catatan Tambahan: ${additionalInfo || '-'}

Pada field "imageGenerationPrompt", tulis prompt gambar dalam bahasa Inggris yang detail, terstruktur (menjelaskan posisi produk, pencahayaan, latar belakang, mood, komposisi ukuran ${size}, dan menjaga teks minimal agar bersih untuk ditempeli headline).`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<Record<string, unknown>>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      image,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          designConcept: { type: Type.STRING },
          visualDirection: { type: Type.STRING },
          layoutStructure: { type: Type.STRING },
          colorPalette: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hex: { type: Type.STRING },
                role: { type: Type.STRING },
              },
              required: ['hex', 'role'],
            },
          },
          typographyDirection: { type: Type.STRING },
          productPlacement: { type: Type.STRING },
          backgroundDirection: { type: Type.STRING },
          headline: { type: Type.STRING },
          supportingText: { type: Type.STRING },
          ctaPlacement: { type: Type.STRING },
          elementHierarchy: { type: Type.ARRAY, items: { type: Type.STRING } },
          imageGenerationPrompt: { type: Type.STRING },
        },
        required: [
          'designConcept',
          'visualDirection',
          'layoutStructure',
          'colorPalette',
          'typographyDirection',
          'productPlacement',
          'backgroundDirection',
          'headline',
          'supportingText',
          'ctaPlacement',
          'elementHierarchy',
          'imageGenerationPrompt',
        ],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 9. Rewrite / Improve Editor Action
app.post('/api/ai/rewrite', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      contentText,
      action = 'improve',
      targetPlatform = '',
      targetTone = '',
      business,
      product,
      channel,
      model,
      aiConfig,
    } = req.body as {
      contentText: string;
      action: string;
      targetPlatform?: string;
      targetTone?: string;
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    if (!contentText || !contentText.trim()) {
      res.status(400).json({ error: 'Teks konten tidak boleh kosong.' });
      return;
    }

    const actionMap: Record<string, string> = {
      shorten: 'Persingkat teks ini agar lebih padat, punchy, dan langsung ke inti tanpa kehilangan pesan utamanya.',
      expand: 'Kembangkan teks ini dengan detail manfaat yang relevan dan alur cerita yang lebih kaya tanpa bertele-tele.',
      rewrite: 'Tulis ulang dengan sudut pandang dan susunan kalimat yang segar sambil mempertahankan fakta produk.',
      improve: 'Tingkatkan kualitas copywriting agar lebih mengalir, rapi, dan kuat daya tariknya.',
      more_persuasive: 'Ubah menjadi lebih persuasif dengan fokus pada manfaat nyata bagi pembeli dan dorongan bertindak yang elegan.',
      more_natural: 'Buat bahasanya terasa jauh lebih natural seperti obrolan sehari-hari orang Indonesia, hilangkan kesan kaku.',
      more_casual: 'Ubah gaya bahasa menjadi lebih santai, akrab, dan ringan.',
      more_professional: 'Ubah gaya bahasa menjadi lebih profesional, kredibel, dan rapi.',
      add_cta: 'Tambahkan kalimat Call-To-Action (CTA) yang jelas, sopan, dan mendorong interaksi/pembelian di akhir teks.',
      remove_cta: 'Hapus ajakan bertindak (CTA) promosi dan jadikan konten fokus memberi nilai atau cerita saja.',
      change_tone: `Ubah tone tulisan menjadi: ${targetTone || 'Friendly & Elegan'}.`,
      convert_platform: `Adaptasikan format dan gaya penulisan konten ini agar optimal untuk platform ${targetPlatform || 'TikTok'}.`,
    };

    const instruction = actionMap[action] || actionMap.improve;
    const contextBlock = buildContextBlock(business, product, false, channel);

    const prompt = `${contextBlock}

TEKS ASLI:
"""
${contentText.slice(0, 15000)}
"""

INSTRUKSI PENYUNTINGAN:
${instruction}

Kembalikan teks hasil penyuntingan yang siap langsung digunakan, beserta catatan singkat perubahan yang dilakukan.`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateStructured<{ editedText: string; changeNote: string }>({
      model,
      systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
      prompt,
      runtimeConfig: aiConfig,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          editedText: { type: Type.STRING },
          changeNote: { type: Type.STRING },
        },
        required: ['editedText', 'changeNote'],
      },
    });

    res.json({
      result: result.data,
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 10. AI Marketing Assistant Chat
app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan dalam 1 menit. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      message,
      history = [],
      business,
      product,
      channel,
      imageDataUrl,
      model,
      aiConfig,
    } = req.body as {
      message: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      business?: BusinessContextInput;
      product?: ProductContextInput;
      channel?: ChannelContextInput;
      imageDataUrl?: string;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const image = parseDataUrlToImageAttachment(imageDataUrl);
    const contextBlock = buildContextBlock(business, product, Boolean(image), channel);

    const systemInstruction = `${SYSTEM_MARKETING_INSTRUCTION}

PERAN & GAYA KOMUNIKASI AI ASSISTANT:
Anda berperan sebagai Konsultan Pemasaran Senior yang profesional di dalam workspace CreatorScale.
1. Jawab setiap pertanyaan dan prompt pengguna menggunakan Bahasa Indonesia yang profesional, sopan, objektif, strategis, dan terstruktur dengan baik.
2. Sesuaikan seluruh analisis, ide, dan rekomendasi dengan konteks bisnis serta produk pengguna agar langsung dapat diterapkan secara nyata.
3. ATURAN FORMAT TEKS POLOS (WAJIB DIPATUHI):
   - DILARANG KERAS menggunakan simbol Markdown atau simbol pemformatan AI apa pun, termasuk tanda bintang (* atau **), tanda pagar (#), tanda hubung daftar (-), tanda kutip sudut (>), backtick (\`), tilde (~), garis bawah (_), garis pemisah (---), maupun pemisah tabel (|).
   - Untuk menyusun poin atau langkah kerja, gunakan penomoran angka rapi (1., 2., 3.) atau subjudul teks biasa yang diakhiri tanda titik dua (:), dipisahkan antar paragraf dengan rapi tanpa simbol dekoratif atau emoji berlebihan.

KONTEKS BISNIS & PRODUK PENGGUNA:
${contextBlock || '(Pengguna belum mengisi profil bisnis/produk; tetap berikan arahan profesional disertai pertanyaan klarifikasi singkat yang relevan).'}`;

    const provider = getAIProvider(aiConfig);
    const result = await provider.generateChat({
      model,
      systemInstruction,
      history,
      message: message.trim().slice(0, 8000),
      image,
      runtimeConfig: aiConfig,
    });

    const cleanReply = sanitizeAssistantPlainText(result.reply) || result.reply;

    res.json({
      result: { reply: cleanReply },
      meta: {
        model: result.model,
        provider: result.provider,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        durationMs: result.durationMs,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 11. YouTube & Instagram Channel / Carousel Analyzer
app.post('/api/ai/analyze-channel', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan analisis channel. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const {
      url,
      platform,
      sampleCaptions,
      carouselNotes,
      carouselImages,
      business,
      product,
      model,
      aiConfig,
    } = req.body as {
      url: string;
      platform?: SocialPlatform;
      sampleCaptions?: string;
      carouselNotes?: string;
      carouselImages?: string[];
      business?: BusinessContextInput;
      product?: ProductContextInput;
      model?: string;
      aiConfig?: RuntimeAIOptions;
    };

    const { analysis, meta } = await analyzeSocialChannel({
      url,
      platform,
      sampleCaptions,
      carouselNotes,
      carouselImages,
      business,
      product,
      model,
      aiConfig,
    });

    res.json({ result: analysis, meta });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 12. Official YouTube Data API v3 & Instagram Graph API Integration Routes
app.get('/api/integrations/status', requireAuth, (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 60)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan status integrasi. Mohon tunggu sebentar.' });
    return;
  }
  res.json(getAllPlatformStatusesForUser(uid));
});

app.post('/api/integrations/youtube/config', requireAuth, (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan konfigurasi YouTube.' });
    return;
  }

  try {
    const body = (req.body || {}) as { apiKey?: string; channelId?: string };
    const existing = resolveYouTubeCredentials(uid);
    const nextKeyRaw = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const nextChannelRaw = typeof body.channelId === 'string' ? body.channelId.trim() : '';

    if (nextKeyRaw) {
      validateYouTubeApiKeyFormat(nextKeyRaw);
    } else if (!existing.apiKey) {
      res.status(400).json({ error: 'YOUTUBE_API_KEY wajib diisi.' });
      return;
    }

    if (nextChannelRaw) {
      parseYouTubeChannelInput(nextChannelRaw);
    }

    saveYouTubeConfigForUser(uid, {
      apiKey: nextKeyRaw || undefined,
      channelId: typeof body.channelId === 'string' ? nextChannelRaw : undefined,
    });

    res.json(getYouTubeStatusForUser(uid));
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/integrations/youtube/test', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan koneksi YouTube.' });
    return;
  }

  try {
    const body = (req.body || {}) as { apiKey?: string; channelId?: string };
    const existing = resolveYouTubeCredentials(uid);
    const apiKey = (typeof body.apiKey === 'string' ? body.apiKey.trim() : '') || existing.apiKey;
    const channelId =
      typeof body.channelId === 'string' ? body.channelId.trim() : existing.channelId;

    if (!apiKey) {
      res.status(400).json({
        error: 'YOUTUBE_API_KEY belum tersedia. Masukkan API Key YouTube terlebih dahulu.',
      });
      return;
    }

    const testResult = await testYouTubeApiConnection({ apiKey, channelId });
    saveYouTubeConfigForUser(uid, {
      apiKey: typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : undefined,
      channelId: testResult.resolvedChannelId || channelId,
    });
    setYouTubeTestStateForUser(uid, {
      status: 'connected',
      message: testResult.message,
      channelId: testResult.resolvedChannelId || channelId,
    });

    res.json({
      ok: true,
      integration: getYouTubeStatusForUser(uid),
      channelPreview: testResult.resolvedChannelId
        ? {
            channelId: testResult.resolvedChannelId,
            channelName: testResult.channelName || '',
          }
        : undefined,
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    setYouTubeTestStateForUser(uid, {
      status: 'error',
      message: mapped.message,
    });
    res.status(mapped.status).json({
      error: mapped.message,
      integration: getYouTubeStatusForUser(uid),
    });
  }
});

app.post('/api/integrations/youtube/disconnect', requireAuth, (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan pemutusan integrasi YouTube.' });
    return;
  }
  disconnectYouTubeForUser(uid);
  res.json(getYouTubeStatusForUser(uid));
});

app.post('/api/integrations/youtube/sync', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan sinkronisasi YouTube. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const body = (req.body || {}) as { channelId?: string; maxVideos?: number };
    const creds = resolveYouTubeCredentials(uid);
    if (!creds.apiKey) {
      res.status(400).json({
        error: 'YouTube Data API belum terhubung. Atur YOUTUBE_API_KEY di halaman Integrasi Platform.',
      });
      return;
    }

    const targetChannel =
      (typeof body.channelId === 'string' ? body.channelId.trim() : '') || creds.channelId;
    if (!targetChannel) {
      res.status(400).json({
        error:
          'YouTube Channel ID atau @handle belum diisi. Masukkan di halaman Integrasi Platform atau pada filter YouTube.',
      });
      return;
    }

    const analytics = await fetchYouTubeChannelAnalytics({
      apiKey: creds.apiKey,
      channelId: targetChannel,
      maxVideos: typeof body.maxVideos === 'number' ? body.maxVideos : 24,
    });

    setYouTubeTestStateForUser(uid, {
      status: 'connected',
      message: `Tersinkronisasi dengan channel "${analytics.channel.channelName}" (${analytics.channel.channelId}).`,
      channelId: analytics.channel.channelId,
    });

    res.json({
      analytics,
      integration: getYouTubeStatusForUser(uid),
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    setYouTubeTestStateForUser(uid, {
      status: 'error',
      message: mapped.message,
    });
    res.status(mapped.status).json({
      error: mapped.message,
      integration: getYouTubeStatusForUser(uid),
    });
  }
});

app.post('/api/integrations/instagram/config', requireAuth, (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan konfigurasi Instagram.' });
    return;
  }

  try {
    const body = (req.body || {}) as { accessToken?: string; igUserId?: string };
    const existing = resolveInstagramCredentials(uid);
    const accessToken =
      (typeof body.accessToken === 'string' ? body.accessToken.trim() : '') || existing.accessToken;
    const igUserId =
      (typeof body.igUserId === 'string' ? body.igUserId.trim() : '') || existing.igUserId;

    validateInstagramCredentialsInput({ accessToken, igUserId });

    saveInstagramConfigForUser(uid, {
      accessToken:
        typeof body.accessToken === 'string' && body.accessToken.trim()
          ? body.accessToken.trim()
          : undefined,
      igUserId,
    });

    res.json(getInstagramStatusForUser(uid));
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/integrations/instagram/test', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan koneksi Instagram.' });
    return;
  }

  try {
    const body = (req.body || {}) as { accessToken?: string; igUserId?: string };
    const existing = resolveInstagramCredentials(uid);
    const accessToken =
      (typeof body.accessToken === 'string' ? body.accessToken.trim() : '') || existing.accessToken;
    const igUserId =
      (typeof body.igUserId === 'string' ? body.igUserId.trim() : '') || existing.igUserId;

    if (!accessToken || !igUserId) {
      res.status(400).json({
        error: 'INSTAGRAM_ACCESS_TOKEN dan INSTAGRAM_USER_ID wajib diisi untuk menguji koneksi.',
      });
      return;
    }

    const testResult = await testInstagramApiConnection({ accessToken, igUserId });
    saveInstagramConfigForUser(uid, {
      accessToken:
        typeof body.accessToken === 'string' && body.accessToken.trim()
          ? body.accessToken.trim()
          : undefined,
      igUserId: testResult.igUserId,
    });
    setInstagramTestStateForUser(uid, {
      status: 'connected',
      message: testResult.message,
      igUserId: testResult.igUserId,
    });

    res.json({
      ok: true,
      integration: getInstagramStatusForUser(uid),
      profilePreview: {
        username: testResult.username,
        name: testResult.name,
        igUserId: testResult.igUserId,
      },
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    setInstagramTestStateForUser(uid, {
      status: 'error',
      message: mapped.message,
    });
    res.status(mapped.status).json({
      error: mapped.message,
      integration: getInstagramStatusForUser(uid),
    });
  }
});

app.post('/api/integrations/instagram/disconnect', requireAuth, (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan pemutusan integrasi Instagram.' });
    return;
  }
  disconnectInstagramForUser(uid);
  res.json(getInstagramStatusForUser(uid));
});

app.post('/api/integrations/instagram/sync', requireAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.user!.uid;
  if (!checkRateLimit(uid, req, 20)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan sinkronisasi Instagram. Mohon tunggu sebentar.' });
    return;
  }

  try {
    const body = (req.body || {}) as { days?: number };
    const creds = resolveInstagramCredentials(uid);
    if (!creds.accessToken || !creds.igUserId) {
      res.status(400).json({
        error:
          'Instagram Graph API belum terhubung. Atur INSTAGRAM_ACCESS_TOKEN dan INSTAGRAM_USER_ID di halaman Integrasi Platform.',
      });
      return;
    }

    const analytics = await fetchInstagramAccountAnalytics({
      accessToken: creds.accessToken,
      igUserId: creds.igUserId,
      days: typeof body.days === 'number' ? body.days : 30,
    });

    setInstagramTestStateForUser(uid, {
      status: 'connected',
      message: `Tersinkronisasi dengan akun @${analytics.profile.username || analytics.profile.userId}.`,
      igUserId: analytics.profile.userId,
    });

    res.json({
      analytics,
      integration: getInstagramStatusForUser(uid),
    });
  } catch (err) {
    const mapped = mapAIErrorMessage(err);
    setInstagramTestStateForUser(uid, {
      status: 'error',
      message: mapped.message,
    });
    res.status(mapped.status).json({
      error: mapped.message,
      integration: getInstagramStatusForUser(uid),
    });
  }
});

async function startServer() {
  // Ensure unknown /api routes and JSON parse errors always return JSON instead of HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });
  app.use((err: unknown, req: Request, res: Response, next: (err?: unknown) => void) => {
    if (req.path.startsWith('/api')) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 400;
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Permintaan ke server API tidak valid.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CreatorScale server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
