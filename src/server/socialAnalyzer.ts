import { Type } from '@google/genai';
import {
  AIProviderHttpError,
  fetchGroundedUrlContext,
  getAIProvider,
  parseDataUrlToImageAttachment,
} from './aiProvider.ts';
import type { ImageAttachment, RuntimeAIOptions } from './aiProvider.ts';
import { buildContextBlock, SYSTEM_MARKETING_INSTRUCTION } from './prompts.ts';
import type { BusinessContextInput, ProductContextInput } from './prompts.ts';
import type { ChannelSourceMethod, SocialChannelAnalysisOutput, SocialPlatform } from '../types/marketscale.ts';

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'studio.youtube.com',
]);

const INSTAGRAM_ALLOWED_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
]);

const SAFE_IMAGE_HOST_SUFFIXES = [
  '.ytimg.com',
  'i.ytimg.com',
  '.ggpht.com',
  '.googleusercontent.com',
  '.cdninstagram.com',
  '.fbcdn.net',
];

export interface ParsedSocialUrl {
  platform: SocialPlatform;
  normalizedUrl: string;
  handleGuess: string;
}

export function validateAndNormalizeSocialUrl(
  rawUrl: string,
  preferredPlatform?: SocialPlatform
): ParsedSocialUrl {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new AIProviderHttpError(400, 'URL channel YouTube atau akun Instagram wajib diisi.');
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new AIProviderHttpError(400, 'Format URL tidak valid. Contoh: https://www.youtube.com/@namachannel atau https://www.instagram.com/username/');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AIProviderHttpError(400, 'URL hanya mendukung protokol https://');
  }
  parsed.protocol = 'https:';

  const host = parsed.hostname.toLowerCase();
  const isYouTube = YOUTUBE_ALLOWED_HOSTS.has(host);
  const isInstagram = INSTAGRAM_ALLOWED_HOSTS.has(host);

  if (!isYouTube && !isInstagram) {
    throw new AIProviderHttpError(
      400,
      'URL harus berasal dari domain resmi YouTube (youtube.com / youtu.be) atau Instagram (instagram.com).'
    );
  }

  const platform: SocialPlatform = isYouTube ? 'youtube' : 'instagram';
  if (preferredPlatform && preferredPlatform !== platform) {
    // Allow automatic correction when user pastes an IG link while YT tab is selected or vice versa,
    // keeping platform aligned with actual host.
  }

  const pathParts = parsed.pathname.split('/').filter(Boolean);
  let handleGuess = '';
  if (platform === 'youtube') {
    if (pathParts[0]?.startsWith('@')) {
      handleGuess = pathParts[0];
    } else if (pathParts[0] === 'c' || pathParts[0] === 'user') {
      handleGuess = pathParts[1] ? `@${pathParts[1]}` : '';
    } else if (pathParts[0] === 'channel' && pathParts[1]) {
      handleGuess = pathParts[1];
    }
  } else {
    const first = pathParts[0] || '';
    if (first && !['p', 'reel', 'reels', 'stories', 'explore', 'tv'].includes(first.toLowerCase())) {
      handleGuess = `@${first.replace(/^@/, '')}`;
    }
  }

  return {
    platform,
    normalizedUrl: parsed.toString(),
    handleGuess,
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTag(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i');
  const m1 = re1.exec(html);
  if (m1?.[1]) return decodeHtmlEntities(m1[1]);

  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
  const m2 = re2.exec(html);
  if (m2?.[1]) return decodeHtmlEntities(m2[1]);
  return '';
}

function isAllowedMediaImageUrl(rawImgUrl: string): boolean {
  try {
    const parsed = new URL(rawImgUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return SAFE_IMAGE_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
    );
  } catch {
    return false;
  }
}

async function fetchSafeText(url: string, timeoutMs = 8000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: controller.signal,
    });
    if (!res.ok) return '';
    const text = await res.text();
    return text.slice(0, 350_000);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSafeRemoteImageAsAttachment(imageUrl: string): Promise<ImageAttachment | null> {
  if (!isAllowedMediaImageUrl(imageUrl)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(imageUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(contentType)) {
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 2_200_000) return null;
    return {
      mimeType: contentType === 'image/jpg' ? 'image/jpeg' : contentType,
      base64Data: buf.toString('base64'),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface ScrapedChannelMetadata {
  title: string;
  authorName: string;
  description: string;
  keywords: string;
  recentTopics: string[];
  thumbnailUrls: string[];
}

async function fetchYouTubeMetadata(url: string): Promise<ScrapedChannelMetadata> {
  const result: ScrapedChannelMetadata = {
    title: '',
    authorName: '',
    description: '',
    keywords: '',
    recentTopics: [],
    thumbnailUrls: [],
  };

  // 1. YouTube oEmbed (works cleanly for videos/shorts)
  try {
    const oembedRaw = await fetchSafeText(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      6000
    );
    if (oembedRaw) {
      const parsed = JSON.parse(oembedRaw) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (parsed.title) result.title = parsed.title;
      if (parsed.author_name) result.authorName = parsed.author_name;
      if (parsed.thumbnail_url && isAllowedMediaImageUrl(parsed.thumbnail_url)) {
        result.thumbnailUrls.push(parsed.thumbnail_url);
      }
    }
  } catch {
    // non-video channel URLs may 400 on oEmbed; continue to HTML + RSS
  }

  // 2. HTML Meta & Channel ID discovery
  const html = await fetchSafeText(url, 8000);
  if (html) {
    const ogTitle = extractMetaTag(html, 'og:title') || extractMetaTag(html, 'title');
    const ogDesc = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
    const keywords = extractMetaTag(html, 'keywords');
    const ogImage = extractMetaTag(html, 'og:image');

    if (ogTitle && !result.title) result.title = ogTitle;
    if (ogTitle && !result.authorName) result.authorName = ogTitle.replace(/\s*-\s*YouTube$/i, '').trim();
    if (ogDesc) result.description = ogDesc;
    if (keywords) result.keywords = keywords;
    if (ogImage && isAllowedMediaImageUrl(ogImage) && !result.thumbnailUrls.includes(ogImage)) {
      result.thumbnailUrls.push(ogImage);
    }

    // Discover channelId to fetch Atom RSS feed with up to 10 recent videos
    const cidMatch =
      /"externalId":"(UC[a-zA-Z0-9_-]{20,})"/.exec(html) ||
      /"channelId":"(UC[a-zA-Z0-9_-]{20,})"/.exec(html) ||
      /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,})/.exec(html);

    if (cidMatch?.[1]) {
      const feedXml = await fetchSafeText(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cidMatch[1])}`,
        7000
      );
      if (feedXml) {
        const feedAuthor = /<author>\s*<name>([^<]+)<\/name>/i.exec(feedXml)?.[1];
        if (feedAuthor) result.authorName = decodeHtmlEntities(feedAuthor);

        const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
        let match: RegExpExecArray | null;
        while ((match = entryRegex.exec(feedXml)) !== null && result.recentTopics.length < 10) {
          const entryBlock = match[1];
          const vidTitle = /<title>([^<]+)<\/title>/i.exec(entryBlock)?.[1];
          const vidDesc = /<media:description>([\s\S]*?)<\/media:description>/i.exec(entryBlock)?.[1];
          if (vidTitle) {
            const cleanTitle = decodeHtmlEntities(vidTitle);
            const cleanDesc = vidDesc ? decodeHtmlEntities(vidDesc).slice(0, 140) : '';
            result.recentTopics.push(cleanDesc ? `${cleanTitle} (${cleanDesc})` : cleanTitle);
          }
        }
      }
    }
  }

  return result;
}

async function fetchInstagramMetadata(url: string): Promise<ScrapedChannelMetadata> {
  const result: ScrapedChannelMetadata = {
    title: '',
    authorName: '',
    description: '',
    keywords: '',
    recentTopics: [],
    thumbnailUrls: [],
  };

  const html = await fetchSafeText(url, 8000);
  if (html) {
    const ogTitle = extractMetaTag(html, 'og:title');
    const ogDesc = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
    const ogImage = extractMetaTag(html, 'og:image');

    if (ogTitle) {
      result.title = ogTitle;
      const authorMatch = /^([^(•]+?)(?:\s*\(@[^)]+\))?\s*(?:•|on Instagram|$)/i.exec(ogTitle);
      if (authorMatch?.[1]) {
        result.authorName = authorMatch[1].trim();
      }
    }
    if (ogDesc) result.description = ogDesc;
    if (ogImage && isAllowedMediaImageUrl(ogImage)) {
      result.thumbnailUrls.push(ogImage);
    }
  }

  return result;
}

export interface AnalyzeChannelParams {
  url: string;
  platform?: SocialPlatform;
  sampleCaptions?: string;
  carouselNotes?: string;
  carouselImages?: string[];
  remoteMediaUrls?: string[];
  sourceMethodOverride?: ChannelSourceMethod;
  channelNameHint?: string;
  recentTopicsFromSync?: string[];
  business?: BusinessContextInput;
  product?: ProductContextInput;
  aiConfig?: RuntimeAIOptions;
  model?: string;
}

export async function analyzeSocialChannel(params: AnalyzeChannelParams): Promise<{
  analysis: SocialChannelAnalysisOutput;
  meta: {
    model: string;
    provider: string;
    tokensInput: number;
    tokensOutput: number;
    durationMs: number;
  };
}> {
  const parsed = validateAndNormalizeSocialUrl(params.url, params.platform);
  const scraped =
    parsed.platform === 'youtube'
      ? await fetchYouTubeMetadata(parsed.normalizedUrl)
      : await fetchInstagramMetadata(parsed.normalizedUrl);

  // Collect user-uploaded carousel slide images (up to 5) + safe remote thumbnails (up to 2)
  const uploadedAttachments: ImageAttachment[] = [];
  if (Array.isArray(params.carouselImages)) {
    for (const dataUrl of params.carouselImages.slice(0, 5)) {
      const parsedImg = parseDataUrlToImageAttachment(dataUrl);
      if (parsedImg) uploadedAttachments.push(parsedImg);
    }
  }

  const remoteCandidateUrls = [
    ...(Array.isArray(params.remoteMediaUrls) ? params.remoteMediaUrls : []),
    ...scraped.thumbnailUrls,
  ].slice(0, 3);

  const remoteAttachments: ImageAttachment[] = [];
  for (const mediaUrl of remoteCandidateUrls) {
    if (uploadedAttachments.length + remoteAttachments.length >= 6) break;
    const img = await fetchSafeRemoteImageAsAttachment(mediaUrl);
    if (img) remoteAttachments.push(img);
  }

  const allImages = [...uploadedAttachments, ...remoteAttachments].slice(0, 6);

  // Optional grounded enrichment if public HTML yielded minimal detail
  const hasRichScrapedData =
    Boolean(scraped.description) ||
    scraped.recentTopics.length > 0 ||
    Boolean(params.recentTopicsFromSync?.length) ||
    Boolean(params.sampleCaptions?.trim());

  let groundedSummary = '';
  if (!hasRichScrapedData) {
    groundedSummary = await fetchGroundedUrlContext(
      parsed.normalizedUrl,
      parsed.platform,
      params.aiConfig
    );
  }

  const combinedRecentTopics = [
    ...(params.recentTopicsFromSync || []),
    ...scraped.recentTopics,
  ].slice(0, 12);

  const sourceMethod: ChannelSourceMethod =
    params.sourceMethodOverride ||
    (uploadedAttachments.length > 0 ? 'url-and-carousel' : 'url-metadata');

  const businessContext = buildContextBlock(params.business, params.product, false);

  const evidenceLines = [
    `Platform Target: ${parsed.platform === 'youtube' ? 'YouTube' : 'Instagram'}`,
    `URL Channel / Konten: ${parsed.normalizedUrl}`,
    `Perkiraan Handle: ${parsed.handleGuess || '-'}`,
    `Nama Channel dari Metadata/Sync: ${params.channelNameHint || scraped.authorName || scraped.title || '-'}`,
    `Judul Halaman / Konten: ${scraped.title || '-'}`,
    `Bio / Deskripsi Publik: ${scraped.description || '-'}`,
    `Kata Kunci Metadata: ${scraped.keywords || '-'}`,
    combinedRecentTopics.length
      ? `Daftar Topik / Video / Postingan Aktual yang Ditemukan:\n${combinedRecentTopics.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
      : 'Daftar Topik Aktual: (Tidak terbaca otomatis dari halaman publik; analisis berdasarkan URL, gambar terlampir, catatan caption, serta konteks penelusuran)',
    params.sampleCaptions?.trim()
      ? `Contoh Caption / Transkrip / Deskripsi dari Pengguna:\n${params.sampleCaptions.trim().slice(0, 4000)}`
      : '',
    params.carouselNotes?.trim()
      ? `Catatan Struktur Konten Carousel / Visual:\n${params.carouselNotes.trim().slice(0, 2000)}`
      : '',
    groundedSummary ? `Ringkasan Konteks Publik Tambahan:\n${groundedSummary}` : '',
    uploadedAttachments.length > 0
      ? `Jumlah Slide Gambar Carousel / Visual Terlampir: ${uploadedAttachments.length} gambar (amati tipografi, headline slide pembuka, alur konten antar-slide, warna dominan, elemen desain, serta pola CTA penutup).`
      : remoteAttachments.length > 0
      ? `Tersedia ${remoteAttachments.length} gambar preview/thumbnail publik dari URL untuk diamati gaya visualnya.`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const prompt = `${businessContext ? `${businessContext}\n\n` : ''}=== DATA CHANNEL / AKUN YANG DIANALISIS ===
${evidenceLines}

TUGAS ANALISIS CHANNEL:
Lakukan analisis mendalam terhadap channel ${parsed.platform === 'youtube' ? 'YouTube' : 'Instagram'} di atas dalam Bahasa Indonesia yang praktis, tajam, dan siap dipakai sebagai acuan produksi konten di Content Studio (Ide Konten, Caption Generator, Video Script, Hook Generator, Headline & CTA, dan Poster Brief).

Fokus wajib yang harus Anda petakan secara detail:
1. "channelName" & "handle": Nama channel/akun dan handle (@...) yang paling akurat.
2. "niche" & "subNiche": Niche utama dan sub-niche spesifik channel tersebut.
3. "summary": Ringkasan positioning channel dan alasan gaya kontennya efektif menarik audiens.
4. "videoTopics": 4–8 topik video/konten unggulan yang paling relevan dengan channel tersebut.
5. "languageStyle": Penjelasan lengkap gaya bahasa (tone of voice, sapaan audiens seperti Kak/Bestie/Teman/Anda, panjang kalimat, tempo penyampaian, diksi khas).
6. "carouselAnalysis": ${
    parsed.platform === 'instagram'
      ? 'Analisis detail konten gambar carousel Instagram (struktur Slide 1 cover hook, pola penyampaian isi di Slide 2–4, gaya tipografi, komposisi visual, palet nuansa warna, serta gaya Slide penutup & CTA). Jika gambar carousel dilampirkan, jabarkan temuan visual nyata dari slide-slide tersebut!'
      : 'Analisis pola kemasan visual, struktur thumbnail, teks overlay layar, dan gaya penyampaian visual video YouTube/Shorts agar mudah diadaptasi ke Poster Brief dan Carousel.'
  }
7. "visualStyle": Karakteristik warna, pencahayaan, tipografi, dan estetika visual keseluruhan.
8. "targetAudience": Profil audiens utama yang paling responsif terhadap channel ini.
9. "contentPillars": 3–6 pilar konten utama.
10. "hookPatterns": 3–5 contoh pola hook pembuka (3 detik pertama / headline slide 1) khas channel ini.
11. "ctaPatterns": 3–5 pola ajakan bertindak (CTA) khas channel ini.
12. "recentTopicsObserved": Ringkasan maksimal 8 topik video/postingan aktual yang terdeteksi (atau topik referensi inti jika URL berupa profil umum).`;

  const provider = getAIProvider(params.aiConfig);
  const result = await provider.generateStructured<Omit<SocialChannelAnalysisOutput, 'platform' | 'url' | 'sourceMethod'>>({
    model: params.model,
    systemInstruction: SYSTEM_MARKETING_INSTRUCTION,
    prompt,
    images: allImages,
    runtimeConfig: params.aiConfig,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        channelName: { type: Type.STRING },
        handle: { type: Type.STRING },
        niche: { type: Type.STRING },
        subNiche: { type: Type.STRING },
        summary: { type: Type.STRING },
        videoTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
        languageStyle: { type: Type.STRING },
        carouselAnalysis: { type: Type.STRING },
        visualStyle: { type: Type.STRING },
        targetAudience: { type: Type.STRING },
        contentPillars: { type: Type.ARRAY, items: { type: Type.STRING } },
        hookPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
        ctaPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
        recentTopicsObserved: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'channelName',
        'handle',
        'niche',
        'subNiche',
        'summary',
        'videoTopics',
        'languageStyle',
        'carouselAnalysis',
        'visualStyle',
        'targetAudience',
        'contentPillars',
        'hookPatterns',
        'ctaPatterns',
        'recentTopicsObserved',
      ],
    },
  });

  const data = result.data;
  const cleanChannelName =
    (data.channelName || params.channelNameHint || scraped.authorName || parsed.handleGuess || 'Channel Referensi').trim();

  const analysis: SocialChannelAnalysisOutput = {
    platform: parsed.platform,
    url: parsed.normalizedUrl,
    channelName: cleanChannelName.slice(0, 160),
    handle: (data.handle || parsed.handleGuess || '').trim().slice(0, 120),
    niche: (data.niche || 'Konten Digital & Pemasaran').trim().slice(0, 200),
    subNiche: (data.subNiche || '').trim().slice(0, 200),
    summary: (data.summary || '').trim().slice(0, 3000),
    videoTopics: Array.isArray(data.videoTopics) ? data.videoTopics.slice(0, 12) : [],
    languageStyle: (data.languageStyle || '').trim().slice(0, 2000),
    carouselAnalysis: (data.carouselAnalysis || '').trim().slice(0, 4000),
    visualStyle: (data.visualStyle || '').trim().slice(0, 2000),
    targetAudience: (data.targetAudience || '').trim().slice(0, 1000),
    contentPillars: Array.isArray(data.contentPillars) ? data.contentPillars.slice(0, 10) : [],
    hookPatterns: Array.isArray(data.hookPatterns) ? data.hookPatterns.slice(0, 10) : [],
    ctaPatterns: Array.isArray(data.ctaPatterns) ? data.ctaPatterns.slice(0, 10) : [],
    recentTopicsObserved:
      Array.isArray(data.recentTopicsObserved) && data.recentTopicsObserved.length > 0
        ? data.recentTopicsObserved.slice(0, 12)
        : combinedRecentTopics.slice(0, 10),
    sourceMethod,
  };

  return {
    analysis,
    meta: {
      model: result.model,
      provider: result.provider,
      tokensInput: result.tokensInput,
      tokensOutput: result.tokensOutput,
      durationMs: result.durationMs,
    },
  };
}
