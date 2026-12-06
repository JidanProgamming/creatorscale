import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Instagram,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquare,
  PlugZap,
  Save,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Video,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { getActiveRuntimeAIConfig, getProviderDefinition } from '../lib/aiProviders';
import {
  callAIEndpoint,
  toBusinessPayload,
  toProductPayload,
} from '../lib/apiClient';
import { createSocialChannel, deleteSocialChannel, updateSocialChannel } from '../services/dataService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  SocialChannel,
  SocialChannelAnalysisOutput,
  SocialPlatform,
  StudioToolId,
} from '../types/marketscale';

const GENERATOR_SHORTCUTS: Array<{
  tool: StudioToolId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { tool: 'ideas', label: 'Ide Konten', desc: 'Topik segar sesuai niche channel', icon: Lightbulb },
  { tool: 'caption', label: 'Caption Generator', desc: 'Tiru gaya bahasa & CTA channel', icon: FileText },
  { tool: 'video-script', label: 'Video Script', desc: 'Alur adegan & voiceover selaras', icon: Video },
  { tool: 'hooks', label: 'Hook Generator', desc: 'Pola pembuka 3 detik efektif', icon: Zap },
  { tool: 'headline-cta', label: 'Headline & CTA', desc: 'Judul & ajakan bertindak kuat', icon: TypeIcon },
  { tool: 'design-brief', label: 'Poster Brief', desc: 'Arahan desain & carousel visual', icon: ImageIcon },
];

function detectPlatformFromUrl(rawUrl: string): SocialPlatform | null {
  const lower = rawUrl.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('instagram.com')) return 'instagram';
  return null;
}

function sourceLabel(method: SocialChannel['sourceMethod']): string {
  switch (method) {
    case 'url-and-carousel':
      return 'URL + Slide Carousel';
    case 'youtube-api-sync':
      return 'YouTube Data API v3';
    case 'instagram-api-sync':
      return 'Instagram Graph API';
    default:
      return 'Analisis URL';
  }
}

export function ChannelAnalyzerView() {
  const {
    user,
    userProfile,
    businesses,
    selectedBusinessId,
    selectedBusiness,
    selectedProduct,
    channels,
    selectedChannelId,
    setSelectedChannelId,
    openStudioWithTool,
    setActiveNav,
    notify,
  } = useMarketScale();

  // Form Analyzer State
  const [urlInput, setUrlInput] = useState('');
  const [platformInput, setPlatformInput] = useState<SocialPlatform>('youtube');
  const [linkedBusinessId, setLinkedBusinessId] = useState(selectedBusinessId || '');
  const [sampleCaptions, setSampleCaptions] = useState('');
  const [carouselNotes, setCarouselNotes] = useState('');
  const [carouselImages, setCarouselImages] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);

  // Detail & Edit Channel State
  const [viewedChannelId, setViewedChannelId] = useState<string>('');
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    channelName: '',
    niche: '',
    subNiche: '',
    languageStyle: '',
    carouselAnalysis: '',
    visualStyle: '',
    targetAudience: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const activeAiConfig = getActiveRuntimeAIConfig(user?.uid, userProfile);
  const activeProviderDef = getProviderDefinition(activeAiConfig.provider);

  useEffect(() => {
    if (!linkedBusinessId && selectedBusinessId) {
      setLinkedBusinessId(selectedBusinessId);
    }
  }, [selectedBusinessId, linkedBusinessId]);

  useEffect(() => {
    if (viewedChannelId && channels.some((c) => c.id === viewedChannelId)) return;
    if (selectedChannelId && channels.some((c) => c.id === selectedChannelId)) {
      setViewedChannelId(selectedChannelId);
    } else if (channels.length > 0) {
      setViewedChannelId(channels[0].id);
    } else {
      setViewedChannelId('');
    }
  }, [channels, selectedChannelId, viewedChannelId]);

  const viewedChannel = useMemo(
    () => channels.find((c) => c.id === viewedChannelId) || null,
    [channels, viewedChannelId]
  );

  const handleUrlChange = (val: string) => {
    setUrlInput(val);
    const detected = detectPlatformFromUrl(val);
    if (detected) {
      setPlatformInput(detected);
    }
  };

  const handleUploadCarouselImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 5 - carouselImages.length;
    if (remaining <= 0) {
      notify('Maksimal 5 gambar slide carousel dapat diunggah per analisis.', 'info');
      return;
    }

    const selectedFiles = Array.from(files).slice(0, remaining);
    const nextImages: string[] = [];
    for (const file of selectedFiles) {
      try {
        const dataUrl = await compressImageToDataUrl(file, 900, 350_000);
        nextImages.push(dataUrl);
      } catch (err) {
        notify(err instanceof Error ? err.message : `Gagal memproses gambar ${file.name}.`, 'error');
      }
    }

    if (nextImages.length > 0) {
      setCarouselImages((prev) => [...prev, ...nextImages].slice(0, 5));
      if (platformInput !== 'instagram' && !detectPlatformFromUrl(urlInput)) {
        setPlatformInput('instagram');
      }
      notify(`${nextImages.length} slide carousel siap dianalisis oleh AI.`, 'success');
    }
  };

  const handleAnalyzeChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedUrl = urlInput.trim();
    if (!trimmedUrl) {
      notify('Masukkan URL channel YouTube atau profil/postingan Instagram terlebih dahulu.', 'error');
      return;
    }

    setAnalyzing(true);
    try {
      const targetBiz = businesses.find((b) => b.id === linkedBusinessId) || selectedBusiness;
      const res = await callAIEndpoint<SocialChannelAnalysisOutput>({
        endpoint: '/api/ai/analyze-channel',
        body: {
          url: trimmedUrl,
          platform: platformInput,
          sampleCaptions: sampleCaptions.trim() || undefined,
          carouselNotes: carouselNotes.trim() || undefined,
          carouselImages: carouselImages.length > 0 ? carouselImages : undefined,
          business: toBusinessPayload(targetBiz),
          product: toProductPayload(selectedProduct),
          model: activeAiConfig.model,
        },
        aiConfig: activeAiConfig,
        toolType: 'analyze-channel',
        platform: platformInput === 'instagram' ? 'Instagram' : 'YouTube',
        title: `Analisis Channel ${platformInput === 'instagram' ? 'Instagram' : 'YouTube'}`,
        inputSummary: trimmedUrl,
        businessId: targetBiz?.id || '',
        productId: selectedProduct?.id || '',
      });

      const a = res.result;
      const newId = await createSocialChannel(user.uid, {
        businessId: targetBiz?.id || '',
        platform: a.platform,
        url: a.url,
        channelName: a.channelName,
        handle: a.handle,
        niche: a.niche,
        subNiche: a.subNiche,
        summary: a.summary,
        videoTopics: a.videoTopics || [],
        languageStyle: a.languageStyle,
        carouselAnalysis: a.carouselAnalysis,
        visualStyle: a.visualStyle,
        targetAudience: a.targetAudience,
        contentPillars: a.contentPillars || [],
        hookPatterns: a.hookPatterns || [],
        ctaPatterns: a.ctaPatterns || [],
        recentTopicsObserved: a.recentTopicsObserved || [],
        sourceMethod: a.sourceMethod,
      });

      setSelectedChannelId(newId);
      setViewedChannelId(newId);
      setUrlInput('');
      setSampleCaptions('');
      setCarouselNotes('');
      setCarouselImages([]);
      notify(`Channel "${a.channelName}" berhasil dianalisis dan diaktifkan sebagai referensi.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menganalisis channel.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const startEditingChannel = (ch: SocialChannel) => {
    setEditingChannelId(ch.id);
    setEditForm({
      channelName: ch.channelName,
      niche: ch.niche,
      subNiche: ch.subNiche,
      languageStyle: ch.languageStyle,
      carouselAnalysis: ch.carouselAnalysis,
      visualStyle: ch.visualStyle,
      targetAudience: ch.targetAudience,
    });
  };

  const handleSaveChannelEdit = async () => {
    if (!user || !editingChannelId) return;
    setSavingEdit(true);
    try {
      await updateSocialChannel(user.uid, editingChannelId, editForm);
      setEditingChannelId(null);
      notify('Hasil analisis channel berhasil diperbarui.', 'success');
    } catch {
      notify('Gagal memperbarui data channel.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteChannel = async (ch: SocialChannel) => {
    if (!user) return;
    try {
      await deleteSocialChannel(user.uid, ch.id);
      if (selectedChannelId === ch.id) {
        setSelectedChannelId('');
      }
      if (viewedChannelId === ch.id) {
        setViewedChannelId('');
      }
      notify(`Channel "${ch.channelName}" dihapus.`, 'info');
    } catch {
      notify('Gagal menghapus channel.', 'error');
    }
  };

  const launchStudioFromChannel = (ch: SocialChannel, tool: StudioToolId) => {
    setSelectedChannelId(ch.id);
    const targetPlatform = ch.platform === 'instagram' ? 'Instagram' : 'TikTok';
    const topicHint = ch.videoTopics?.slice(0, 3).join(', ') || ch.niche;
    const hookHint = ch.hookPatterns?.[0] || '';
    const ctaHint = ch.ctaPatterns?.[0] || '';

    let promptHint = `Adaptasikan dari channel ${ch.channelName} (${ch.niche}). Topik utama: ${topicHint}. Gaya bahasa: ${ch.languageStyle}.`;
    if (tool === 'design-brief' && ch.carouselAnalysis) {
      promptHint = `Adaptasikan struktur visual & carousel dari ${ch.channelName}: ${ch.carouselAnalysis} Gaya visual: ${ch.visualStyle}.`;
    } else if (tool === 'hooks' && hookHint) {
      promptHint = `Terinspirasi pola hook ${ch.channelName} (${hookHint}) untuk topik ${topicHint}.`;
    } else if (tool === 'headline-cta') {
      promptHint = `Gaya headline & CTA khas ${ch.channelName} (${ch.languageStyle}). Contoh CTA referensi: ${ctaHint || ch.niche}.`;
    }

    openStudioWithTool(tool, {
      platform: targetPlatform,
      promptHint,
      hookLine: tool === 'video-script' ? hookHint : undefined,
      title: `${ch.channelName} — ${ch.niche}`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1B2230]">Analisis Channel YouTube &amp; Instagram</h1>
          <p className="text-sm text-[#5A667A] mt-0.5">
            Tambahkan URL channel atau unggah slide carousel Instagram agar seluruh generator AI meniru niche, topik, dan gaya bahasa yang tepat.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveNav('integrations')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09647D] bg-white hover:bg-[#E6F6FA] border border-[#0C7D9B] rounded-lg transition-colors self-start shrink-0"
        >
          <PlugZap className="w-3.5 h-3.5" />
          Integrasi API Resmi
        </button>
      </div>

      <div className="space-y-6">
          {/* Add & Analyze Form */}
          <form onSubmit={handleAnalyzeChannel} className="bg-white border border-[#DCE3EC] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE3EC] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#1B2230]">Tambah &amp; Analisis Channel Baru</h2>
                <p className="text-xs text-[#5A667A]">
                  Model aktif: <span className="font-semibold text-[#09647D]">{activeProviderDef.name}</span> ·{' '}
                  <span className="font-mono text-[#1B2230]">{activeAiConfig.model}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('settings')}
                className="text-xs font-medium text-[#0C7D9B] hover:underline"
              >
                Ubah Provider AI
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-6">
                <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                  URL Channel YouTube atau Profil / Carousel Instagram
                </label>
                <input
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  placeholder="Contoh: https://www.youtube.com/@namachannel atau https://www.instagram.com/akunbrand/"
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[#1B2230] mb-1">Platform</label>
                <select
                  value={platformInput}
                  onChange={(e) => setPlatformInput(e.target.value as SocialPlatform)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                >
                  <option value="youtube">YouTube (Channel / Video)</option>
                  <option value="instagram">Instagram (Akun / Carousel)</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[#1B2230] mb-1">Kaitkan dengan Bisnis</label>
                <select
                  value={linkedBusinessId}
                  onChange={(e) => setLinkedBusinessId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                >
                  <option value="">Umum (Semua Bisnis)</option>
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.businessName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Sample captions / notes */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                    Contoh Caption / Transkrip / Judul Video (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    value={sampleCaptions}
                    onChange={(e) => setSampleCaptions(e.target.value)}
                    placeholder="Tempel 1–3 contoh caption Instagram atau ringkasan judul video YouTube agar analisis gaya bahasa dan pola hook semakin akurat..."
                    className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                    Catatan Isi Slide Carousel (Opsional)
                  </label>
                  <input
                    type="text"
                    value={carouselNotes}
                    onChange={(e) => setCarouselNotes(e.target.value)}
                    placeholder="Misal: Slide 1 hook bold, Slide 2-4 tips step-by-step, Slide 5 ajakan save"
                    className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
              </div>

              {/* Instagram Carousel Image Upload */}
              <div className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#1B2230] flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#0C7D9B]" />
                      Upload Gambar Slide Carousel Instagram (Maks. 5 Slide)
                    </p>
                    <p className="text-[11px] text-[#5A667A] mt-0.5">
                      AI akan membaca teks visual, alur tiap slide, warna, layout, serta pola hook &amp; CTA pada slide carousel.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#09647D] bg-white hover:bg-[#E6F6FA] border border-[#0C7D9B] rounded-lg cursor-pointer shrink-0">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Pilih Gambar
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadCarouselImages(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {carouselImages.length > 0 ? (
                  <div className="grid grid-cols-5 gap-2">
                    {carouselImages.map((img, idx) => (
                      <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border border-[#DCE3EC] bg-white">
                        <img src={img} alt={`Slide ${idx + 1}`} className="w-full h-full object-cover" />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[10px] font-semibold bg-slate-900/75 text-white rounded">
                          S{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCarouselImages((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Hapus slide ${idx + 1}`}
                          className="absolute top-1 right-1 p-0.5 bg-red-600 text-white rounded opacity-90 hover:opacity-100"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border border-dashed border-[#DCE3EC] rounded-lg py-4 text-center text-[11px] text-[#5A667A]">
                    Belum ada gambar slide carousel diunggah (opsional untuk YouTube, sangat disarankan untuk Instagram Carousel).
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[#5A667A]">
                Mendukung URL YouTube (@handle, /channel/, /watch?v=, youtu.be) dan Instagram (profil, /p/, /reel/).
              </p>
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60"
              >
                {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {analyzing ? 'Menganalisis Channel & Konten...' : 'Analisis Channel dengan AI'}
              </button>
            </div>
          </form>

          {/* Saved Channels List & Detail Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left List */}
            <aside className="lg:col-span-4 bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DCE3EC] bg-[#F4F7FA] flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1B2230]">Channel Tersimpan ({channels.length})</h2>
                {selectedChannelId && (
                  <span className="text-[11px] font-semibold text-[#059669]">1 Aktif di Studio</span>
                )}
              </div>

              {channels.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#1B2230]">Belum Ada Channel Dianalisis</p>
                  <p className="text-xs text-[#5A667A]">
                    Masukkan URL YouTube atau Instagram di atas untuk menyimpan referensi niche, topik, gaya bahasa, dan carousel.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#DCE3EC]">
                  {channels.map((ch) => {
                    const isViewed = ch.id === viewedChannel?.id;
                    const isActiveRef = ch.id === selectedChannelId;
                    return (
                      <div
                        key={ch.id}
                        onClick={() => setViewedChannelId(ch.id)}
                        className={`p-4 cursor-pointer transition-colors space-y-2 ${
                          isViewed ? 'bg-[#E6F6FA]/70' : 'hover:bg-[#F4F7FA]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                ch.platform === 'youtube'
                                  ? 'bg-red-50 text-red-600'
                                  : 'bg-pink-50 text-pink-600'
                              }`}
                            >
                              {ch.platform === 'youtube' ? (
                                <Youtube className="w-4 h-4" />
                              ) : (
                                <Instagram className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#1B2230] truncate">{ch.channelName}</p>
                              <p className="text-[11px] text-[#5A667A] truncate">
                                {ch.handle || ch.platform.toUpperCase()} · {sourceLabel(ch.sourceMethod)}
                              </p>
                            </div>
                          </div>
                          {isActiveRef && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-[#059669] border border-emerald-200 rounded">
                              <Check className="w-3 h-3" />
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-[#09647D] line-clamp-1">{ch.niche}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Right Detail Panel */}
            <div className="lg:col-span-8">
              {!viewedChannel ? (
                <div className="bg-white border border-[#DCE3EC] rounded-xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#1B2230]">Pilih Channel untuk Melihat Hasil Analisis</p>
                  <p className="text-xs text-[#5A667A]">
                    Detail niche, topik video, gaya bahasa, dan analisis carousel akan tampil di sini beserta tombol generator AI.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 sm:p-6 space-y-5">
                  {/* Channel Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCE3EC] pb-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded ${
                            viewedChannel.platform === 'youtube'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-pink-50 text-pink-700'
                          }`}
                        >
                          {viewedChannel.platform === 'youtube' ? (
                            <Youtube className="w-3 h-3" />
                          ) : (
                            <Instagram className="w-3 h-3" />
                          )}
                          {viewedChannel.platform === 'youtube' ? 'YouTube' : 'Instagram'}
                        </span>
                        <span className="text-xs text-[#5A667A]">{viewedChannel.handle}</span>
                        <span className="text-xs text-[#5A667A]">· {sourceLabel(viewedChannel.sourceMethod)}</span>
                      </div>
                      <h2 className="text-lg font-bold text-[#1B2230]">{viewedChannel.channelName}</h2>
                      <a
                        href={viewedChannel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#0C7D9B] hover:underline break-all"
                      >
                        {viewedChannel.url}
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const alreadyActive = selectedChannelId === viewedChannel.id;
                          setSelectedChannelId(alreadyActive ? '' : viewedChannel.id);
                          notify(
                            alreadyActive
                              ? 'Referensi channel dinonaktifkan di Content Studio.'
                              : `Channel "${viewedChannel.channelName}" aktif sebagai referensi Content Studio & AI Assistant.`,
                            'success'
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                          selectedChannelId === viewedChannel.id
                            ? 'bg-emerald-50 border-emerald-300 text-[#059669]'
                            : 'bg-[#0C7D9B] border-[#0C7D9B] text-white hover:bg-[#09647D]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {selectedChannelId === viewedChannel.id ? 'Referensi Studio Aktif' : 'Gunakan di Studio'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          editingChannelId === viewedChannel.id
                            ? setEditingChannelId(null)
                            : startEditingChannel(viewedChannel)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] hover:bg-slate-100 border border-[#DCE3EC] rounded-lg"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {editingChannelId === viewedChannel.id ? 'Batal' : 'Edit'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteChannel(viewedChannel)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 bg-white hover:bg-red-50 border border-[#DCE3EC] rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>
                  </div>

                  {/* Edit Mode vs View Mode */}
                  {editingChannelId === viewedChannel.id ? (
                    <div className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Channel</label>
                          <input
                            type="text"
                            value={editForm.channelName}
                            onChange={(e) => setEditForm((f) => ({ ...f, channelName: e.target.value }))}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#1B2230] mb-1">Niche Utama</label>
                          <input
                            type="text"
                            value={editForm.niche}
                            onChange={(e) => setEditForm((f) => ({ ...f, niche: e.target.value }))}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#1B2230] mb-1">Sub-Niche</label>
                          <input
                            type="text"
                            value={editForm.subNiche}
                            onChange={(e) => setEditForm((f) => ({ ...f, subNiche: e.target.value }))}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#1B2230] mb-1">Target Audiens</label>
                          <input
                            type="text"
                            value={editForm.targetAudience}
                            onChange={(e) => setEditForm((f) => ({ ...f, targetAudience: e.target.value }))}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#1B2230] mb-1">Gaya Bahasa &amp; Tone</label>
                        <textarea
                          rows={2}
                          value={editForm.languageStyle}
                          onChange={(e) => setEditForm((f) => ({ ...f, languageStyle: e.target.value }))}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#1B2230] mb-1">Analisis Konten Carousel Instagram</label>
                        <textarea
                          rows={3}
                          value={editForm.carouselAnalysis}
                          onChange={(e) => setEditForm((f) => ({ ...f, carouselAnalysis: e.target.value }))}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#1B2230] mb-1">Gaya Visual</label>
                        <input
                          type="text"
                          value={editForm.visualStyle}
                          onChange={(e) => setEditForm((f) => ({ ...f, visualStyle: e.target.value }))}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingChannelId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#5A667A]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={handleSaveChannelEdit}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Niche & Audience */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg space-y-1">
                          <p className="text-[11px] font-semibold text-[#5A667A]">Niche &amp; Sub-Niche</p>
                          <p className="text-sm font-bold text-[#1B2230]">{viewedChannel.niche}</p>
                          {viewedChannel.subNiche && (
                            <p className="text-xs text-[#09647D]">{viewedChannel.subNiche}</p>
                          )}
                        </div>
                        <div className="p-3.5 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg space-y-1">
                          <p className="text-[11px] font-semibold text-[#5A667A]">Target Audiens Channel</p>
                          <p className="text-xs text-[#1B2230] leading-relaxed">
                            {viewedChannel.targetAudience || '-'}
                          </p>
                        </div>
                      </div>

                      {viewedChannel.summary && (
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#1B2230]">Ringkasan Karakteristik Channel</p>
                          <p className="text-xs text-[#5A667A] leading-relaxed">{viewedChannel.summary}</p>
                        </div>
                      )}

                      {/* Language Style & Carousel Analysis */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="border border-[#DCE3EC] rounded-lg p-3.5 space-y-1.5">
                          <p className="text-xs font-bold text-[#1B2230]">Gaya Bahasa &amp; Copywriting</p>
                          <p className="text-xs text-[#5A667A] leading-relaxed">{viewedChannel.languageStyle}</p>
                        </div>
                        <div className="border border-[#DCE3EC] rounded-lg p-3.5 space-y-1.5">
                          <p className="text-xs font-bold text-[#1B2230]">Analisis Konten Gambar Carousel (Instagram)</p>
                          <p className="text-xs text-[#5A667A] leading-relaxed">
                            {viewedChannel.carouselAnalysis || 'Tidak ada catatan carousel.'}
                          </p>
                        </div>
                      </div>

                      {viewedChannel.visualStyle && (
                        <div className="border border-[#DCE3EC] rounded-lg p-3.5 space-y-1">
                          <p className="text-xs font-bold text-[#1B2230]">Gaya Visual &amp; Identitas Desain</p>
                          <p className="text-xs text-[#5A667A] leading-relaxed">{viewedChannel.visualStyle}</p>
                        </div>
                      )}

                      {/* Video Topics & Pillars */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-[#1B2230]">Topik Video &amp; Konten Utama</p>
                          <ul className="space-y-1.5">
                            {(viewedChannel.videoTopics || []).map((topic, idx) => (
                              <li key={idx} className="text-xs text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg px-3 py-1.5">
                                {topic}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-3">
                          <div className="space-y-1.5">
                            <p className="text-xs font-bold text-[#1B2230]">Pilar Konten</p>
                            <div className="flex flex-wrap gap-1.5">
                              {(viewedChannel.contentPillars || []).map((pil, idx) => (
                                <span
                                  key={idx}
                                  className="px-2.5 py-1 text-[11px] font-medium bg-[#E6F6FA] text-[#09647D] rounded-md"
                                >
                                  {pil}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-xs font-bold text-[#1B2230]">Pola Hook Khas</p>
                            <ul className="space-y-1">
                              {(viewedChannel.hookPatterns || []).map((hk, idx) => (
                                <li key={idx} className="text-xs text-[#5A667A]">
                                  {idx + 1}. {hk}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-xs font-bold text-[#1B2230]">Pola CTA Efektif</p>
                            <ul className="space-y-1">
                              {(viewedChannel.ctaPatterns || []).map((ct, idx) => (
                                <li key={idx} className="text-xs text-[#5A667A]">
                                  {idx + 1}. {ct}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* 6-Generator Quick Launch Section */}
                  <div className="pt-4 border-t border-[#DCE3EC] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#1B2230]">Buat Konten Menggunakan Analisis Channel Ini</h3>
                        <p className="text-xs text-[#5A667A]">
                          Klik salah satu generator di bawah untuk langsung memproduksi konten dengan niche, topik, dan gaya bahasa channel ini.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedChannelId(viewedChannel.id);
                          setActiveNav('assistant');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Diskusi di AI Assistant
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {GENERATOR_SHORTCUTS.map((gs) => {
                        const Icon = gs.icon;
                        return (
                          <button
                            key={gs.tool}
                            type="button"
                            onClick={() => launchStudioFromChannel(viewedChannel, gs.tool)}
                            className="text-left p-3 bg-[#F4F7FA] hover:bg-[#E6F6FA] border border-[#DCE3EC] hover:border-[#0C7D9B] rounded-lg transition-colors group"
                          >
                            <div className="flex items-center gap-2">
                              <Icon className="w-4 h-4 text-[#0C7D9B] shrink-0" />
                              <span className="text-xs font-bold text-[#1B2230] group-hover:text-[#09647D]">
                                {gs.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5A667A] mt-1">{gs.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
      </div>
    </div>
  );
}
