export interface BusinessContextInput {
  businessName?: string;
  businessCategory?: string;
  businessType?: string;
  description?: string;
  targetAudience?: string;
  brandVoice?: string[];
  primaryPlatform?: string;
  marketingGoals?: string;
  usp?: string;
  contactInfo?: string;
}

export interface ProductContextInput {
  name?: string;
  category?: string;
  description?: string;
  price?: number;
  promoPrice?: number;
  targetAudience?: string;
  features?: string;
  benefits?: string;
  usp?: string;
  additionalInfo?: string;
}

export interface ChannelContextInput {
  platform?: string;
  channelName?: string;
  handle?: string;
  url?: string;
  niche?: string;
  subNiche?: string;
  videoTopics?: string[];
  languageStyle?: string;
  carouselAnalysis?: string;
  visualStyle?: string;
  targetAudience?: string;
  contentPillars?: string[];
  hookPatterns?: string[];
  ctaPatterns?: string[];
}

export function formatCurrencyIDR(val?: number): string {
  if (typeof val !== 'number' || Number.isNaN(val) || val <= 0) return '-';
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val);
}

export function buildContextBlock(
  business?: BusinessContextInput | null,
  product?: ProductContextInput | null,
  hasImage?: boolean,
  channel?: ChannelContextInput | null
): string {
  const lines: string[] = [];

  if (business && business.businessName) {
    lines.push('=== PROFIL BISNIS ===');
    lines.push(`Nama Bisnis: ${business.businessName}`);
    if (business.businessCategory) lines.push(`Kategori: ${business.businessCategory}`);
    if (business.businessType) lines.push(`Jenis Usaha: ${business.businessType}`);
    if (business.description) lines.push(`Deskripsi: ${business.description}`);
    if (business.targetAudience) lines.push(`Target Audience Utama: ${business.targetAudience}`);
    if (business.brandVoice?.length) lines.push(`Gaya Bahasa (Brand Voice): ${business.brandVoice.join(', ')}`);
    if (business.primaryPlatform) lines.push(`Platform Utama: ${business.primaryPlatform}`);
    if (business.marketingGoals) lines.push(`Tujuan Marketing: ${business.marketingGoals}`);
    if (business.usp) lines.push(`USP Bisnis: ${business.usp}`);
    if (business.contactInfo) lines.push(`Kontak/Order: ${business.contactInfo}`);
  }

  if (product && product.name) {
    lines.push('');
    lines.push('=== DATA PRODUK (SUMBER KEBENARAN UTAMA) ===');
    lines.push(`Nama Produk: ${product.name}`);
    if (product.category) lines.push(`Kategori Produk: ${product.category}`);
    if (product.description) lines.push(`Deskripsi Produk: ${product.description}`);
    if (typeof product.price === 'number' && product.price > 0) {
      lines.push(`Harga Normal: ${formatCurrencyIDR(product.price)}`);
    }
    if (typeof product.promoPrice === 'number' && product.promoPrice > 0) {
      lines.push(`Harga Promo: ${formatCurrencyIDR(product.promoPrice)}`);
    }
    if (product.targetAudience) lines.push(`Target Pembeli Produk: ${product.targetAudience}`);
    if (product.features) lines.push(`Fitur/Komposisi/Detail: ${product.features}`);
    if (product.benefits) lines.push(`Manfaat Produk: ${product.benefits}`);
    if (product.usp) lines.push(`Keunggulan/USP Produk: ${product.usp}`);
    if (product.additionalInfo) lines.push(`Informasi Tambahan: ${product.additionalInfo}`);
  }

  if (channel && (channel.channelName || channel.niche)) {
    lines.push('');
    lines.push('=== REFERENSI ANALISIS CHANNEL YOUTUBE / INSTAGRAM ===');
    if (channel.platform) lines.push(`Platform Referensi: ${channel.platform.toUpperCase()}`);
    if (channel.channelName) lines.push(`Nama Channel/Akun: ${channel.channelName}${channel.handle ? ` (${channel.handle})` : ''}`);
    if (channel.niche) lines.push(`Niche: ${channel.niche}${channel.subNiche ? ` — ${channel.subNiche}` : ''}`);
    if (channel.targetAudience) lines.push(`Audiens Channel: ${channel.targetAudience}`);
    if (channel.videoTopics?.length) lines.push(`Topik Video/Konten Dominan: ${channel.videoTopics.join('; ')}`);
    if (channel.languageStyle) lines.push(`Gaya Bahasa Channel: ${channel.languageStyle}`);
    if (channel.carouselAnalysis) lines.push(`Pola Konten Gambar Carousel & Visual: ${channel.carouselAnalysis}`);
    if (channel.visualStyle) lines.push(`Arahan Visual Channel: ${channel.visualStyle}`);
    if (channel.contentPillars?.length) lines.push(`Pilar Konten: ${channel.contentPillars.join(', ')}`);
    if (channel.hookPatterns?.length) lines.push(`Pola Hook Efektif: ${channel.hookPatterns.join(' | ')}`);
    if (channel.ctaPatterns?.length) lines.push(`Pola CTA Efektif: ${channel.ctaPatterns.join(' | ')}`);
    lines.push('INSTRUKSI KONTEKS CHANNEL: Adaptasikan ide, gaya bahasa, struktur hook, skrip video, CTA, serta arahan visual/poster agar selaras dengan karakteristik channel referensi di atas tanpa menjiplak mentah-mentah dan tetap akurat terhadap produk pengguna.');
  }

  if (hasImage) {
    lines.push('');
    lines.push('=== FOTO PRODUK TERLAMPIR ===');
    lines.push('Gunakan foto produk terlampir untuk mengamati bentuk, warna, kemasan, dan nuansa visual yang nyata. Jangan mengarang komposisi, kandungan, atau klaim yang tidak terlihat pada gambar maupun data teks.');
  }

  return lines.join('\n');
}

export const SYSTEM_MARKETING_INSTRUCTION = `Anda adalah CreatorScale, ahli digital marketing & copywriting profesional khusus UMKM dan brand lokal Indonesia.

ATURAN WAJIB KUALITAS & KEAMANAN:
1. Tulis dalam Bahasa Indonesia yang natural, segar, persuasif, relevan dengan pasar Indonesia, dan tidak terasa kaku atau seperti template AI.
2. JANGAN pernah mengarang harga, diskon, komposisi, bahan, sertifikasi, atau klaim kesehatan/hasil yang tidak tercantum dalam data produk/bisnis pengguna.
3. Khusus kategori Skincare/Beauty/F&B/Kesehatan: hindari klaim medis berlebihan atau janji hasil instan yang tidak didukung data pengguna.
4. Sesuaikan struktur penulisan dengan platform target (Instagram, TikTok, WhatsApp, Facebook, Threads, Marketplace).
5. Berikan output yang langsung siap pakai oleh pemilik usaha tanpa jargon rumit.`;
