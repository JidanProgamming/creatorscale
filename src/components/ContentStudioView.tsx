import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Calendar,
  CalendarPlus,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Lightbulb,
  Loader2,
  Percent,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type as TypeIcon,
  Video,
  Zap,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { callAIEndpoint, toBusinessPayload, toChannelPayload, toProductPayload } from '../lib/apiClient';
import {
  getActiveRuntimeAIConfig,
  getProviderDefinition,
  subscribeAIConfigChanges,
} from '../lib/aiProviders';
import { createCalendarItem, saveContentItem } from '../services/dataService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { exportCalendarAsCsv, formatIDR } from '../lib/exportUtils';
import {
  CaptionOutput,
  ContentIdeaItem,
  ContentPlanDayItem,
  DesignBriefOutput,
  HeadlineCtaOutput,
  PromoOutput,
  StudioToolId,
  VideoHookItem,
  VideoScriptOutput,
} from '../types/marketscale';
import { RichOutputEditor } from './RichOutputEditor';

const STUDIO_TOOLS: Array<{
  id: StudioToolId;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ideas', label: 'Ide Konten', shortDesc: '5–30 ide harian', icon: Lightbulb },
  { id: 'content-plan', label: 'Rencana 30 Hari', shortDesc: 'Kalender strategis', icon: Calendar },
  { id: 'caption', label: 'Caption', shortDesc: 'Multi-platform', icon: FileText },
  { id: 'hooks', label: 'Hook 3 Detik', shortDesc: 'Pembuka video', icon: Zap },
  { id: 'video-script', label: 'Script Video', shortDesc: 'Scene-by-scene', icon: Video },
  { id: 'headline-cta', label: 'Headline & CTA', shortDesc: 'Judul & ajakan', icon: TypeIcon },
  { id: 'promo', label: 'Promo', shortDesc: 'Strategi & aman margin', icon: Percent },
  { id: 'design-brief', label: 'Poster Brief', shortDesc: 'Brief & prompt visual', icon: ImageIcon },
];

const PLATFORMS = ['Instagram', 'TikTok', 'WhatsApp', 'Facebook', 'Threads', 'Marketplace', 'Generic Social Media'];
const CONTENT_PILLARS = [
  'Educational',
  'Promotional',
  'Entertainment',
  'Storytelling',
  'Product Showcase',
  'Behind the Scenes',
  'Customer Problem',
  'Tips & Tricks',
  'Engagement',
  'Brand Awareness',
  'Lifestyle',
  'Social Proof',
];
const CAPTION_STYLES = [
  'Soft Selling',
  'Hard Selling',
  'Storytelling',
  'Informative',
  'Funny',
  'Casual',
  'Professional',
  'Aesthetic',
  'FOMO',
  'Emotional',
  'Minimalist',
];
const HOOK_CATEGORIES = [
  'Curiosity',
  'Problem-Solution',
  'Relatable',
  'Question',
  'Unexpected Fact',
  'Bold Statement',
  'Storytelling',
  'Mistake',
  'Tutorial',
  'Product Reveal',
];
const VIDEO_TYPES = [
  'Product Promotion',
  'Product Review',
  'Storytelling',
  'Problem & Solution',
  'Tutorial',
  'Behind the Scenes',
  'Product Launch',
  'Customer FAQ',
  'Brand Awareness',
  'Educational Content',
  'Soft Selling',
  'Hard Selling',
];
const PROMO_TYPES = [
  'Discount',
  'Bundling',
  'Flash Sale',
  'Buy 1 Get 1',
  'Buy More Save More',
  'Limited Offer',
  'Free Gift',
  'Seasonal Promo',
  'Payday Promo',
  'Launching Promo',
  'Loyalty Promo',
  'Repeat Order Promo',
];
const DESIGN_TYPES = [
  'Poster Promo',
  'Instagram Feed',
  'Instagram Story',
  'TikTok Cover',
  'Banner',
  'Product Launch',
  'Flash Sale',
  'Menu',
  'Product Catalog',
  'Marketplace Banner',
];

export function ContentStudioView() {
  const {
    user,
    userProfile,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    selectedBusiness,
    products,
    selectedProductId,
    setSelectedProductId,
    selectedProduct,
    channels,
    selectedChannelId,
    setSelectedChannelId,
    selectedChannel,
    studioTool,
    setStudioTool,
    studioPrefill,
    setStudioPrefill,
    openStudioWithTool,
    setActiveNav,
    notify,
  } = useMarketScale();

  const [configTick, setConfigTick] = useState(0);
  useEffect(() => {
    return subscribeAIConfigChanges(() => setConfigTick((t) => t + 1));
  }, []);
  const activeAiConfig = getActiveRuntimeAIConfig(user?.uid, userProfile);
  const activeProviderDef = getProviderDefinition(activeAiConfig.provider);
  void configTick;

  // Ad-hoc photo override
  const [customImageDataUrl, setCustomImageDataUrl] = useState('');
  const activeImageDataUrl = customImageDataUrl || selectedProduct?.imageDataUrl || '';

  // Shared context fields
  const [platform, setPlatform] = useState('Instagram');
  const [tone, setTone] = useState('Friendly & Persuasif');
  const [targetAudience, setTargetAudience] = useState('');

  // Loading & Error
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tool-specific inputs & outputs
  // 1. Ideas
  const [ideasCount, setIdeasCount] = useState(5);
  const [ideasGoal, setIdeasGoal] = useState('Meningkatkan interaksi & penjualan');
  const [ideasPillars, setIdeasPillars] = useState<string[]>(['Educational', 'Promotional', 'Product Showcase']);
  const [ideasHint, setIdeasHint] = useState('');
  const [ideasResult, setIdeasResult] = useState<ContentIdeaItem[]>([]);

  // 2. 30-Day Content Plan
  const [planCampaign, setPlanCampaign] = useState('');
  const [planStartDate, setPlanStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [planFrequency, setPlanFrequency] = useState('Setiap hari');
  const [planDaysCount, setPlanDaysCount] = useState(30);
  const [planGoal, setPlanGoal] = useState('Membangun konsistensi konten dan mendorong penjualan');
  const [planNotes, setPlanNotes] = useState('');
  const [planDist, setPlanDist] = useState({
    edukasi: 30,
    showcase: 20,
    entertainment: 15,
    storytelling: 15,
    engagement: 10,
    promotional: 10,
  });
  const [planResult, setPlanResult] = useState<{ planTitle: string; summary: string; days: ContentPlanDayItem[] } | null>(
    null
  );
  const [addingAllToCal, setAddingAllToCal] = useState(false);

  // 3. Caption
  const [captionStyle, setCaptionStyle] = useState('Soft Selling');
  const [captionGoal, setCaptionGoal] = useState('Meningkatkan penjualan & chat masuk');
  const [captionCta, setCaptionCta] = useState('Order lewat WhatsApp atau link di bio');
  const [captionEmoji, setCaptionEmoji] = useState('Secukupnya');
  const [captionHashtag, setCaptionHashtag] = useState('5-8 hashtag relevan');
  const [captionLength, setCaptionLength] = useState('Sedang');
  const [captionContext, setCaptionContext] = useState('');
  const [captionResult, setCaptionResult] = useState<CaptionOutput | null>(null);
  const [captionEditorText, setCaptionEditorText] = useState('');

  // 4. Hooks
  const [hookTheme, setHookTheme] = useState('');
  const [hookVideoType, setHookVideoType] = useState('Product Showcase');
  const [hookGoal, setHookGoal] = useState('Menarik perhatian di 3 detik pertama');
  const [hookCategories, setHookCategories] = useState<string[]>(['Curiosity', 'Problem-Solution', 'Relatable']);
  const [hookCount, setHookCount] = useState(12);
  const [hooksResult, setHooksResult] = useState<VideoHookItem[]>([]);

  // 5. Video Script
  const [scriptVideoType, setScriptVideoType] = useState('Product Promotion');
  const [scriptDuration, setScriptDuration] = useState('30 detik');
  const [scriptCustomDuration, setScriptCustomDuration] = useState('');
  const [scriptGoal, setScriptGoal] = useState('Mendorong calon pembeli mencoba produk');
  const [scriptCta, setScriptCta] = useState('Yuk pesan hari ini lewat link bio atau WhatsApp!');
  const [scriptNotes, setScriptNotes] = useState('');
  const [scriptResult, setScriptResult] = useState<VideoScriptOutput | null>(null);

  // 6. Headline & CTA
  const [hcGoal, setHcGoal] = useState('Meningkatkan klik & penjualan');
  const [hcHeadlineType, setHcHeadlineType] = useState('Benefit-focused & Curiosity');
  const [hcCtaType, setHcCtaType] = useState('Order Now / Chat via WhatsApp');
  const [hcResult, setHcResult] = useState<HeadlineCtaOutput | null>(null);

  // 7. Promo
  const [promoType, setPromoType] = useState('Bundling');
  const [promoGoal, setPromoGoal] = useState('Meningkatkan nilai order rata-rata');
  const [promoPeriod, setPromoPeriod] = useState('Akhir pekan ini (Jumat - Minggu)');
  const [promoMinPrice, setPromoMinPrice] = useState('');
  const [promoDiscountPct, setPromoDiscountPct] = useState('');
  const [promoBudgetNote, setPromoBudgetNote] = useState('');
  const [promoNotes, setPromoNotes] = useState('');
  const [promoResult, setPromoResult] = useState<PromoOutput | null>(null);

  // 8. Poster Brief
  const [briefDesignType, setBriefDesignType] = useState('Instagram Feed');
  const [briefSize, setBriefSize] = useState('1080x1350 px (4:5)');
  const [briefTheme, setBriefTheme] = useState('Modern Bersih & Hangat');
  const [briefColors, setBriefColors] = useState('Sesuai warna brand');
  const [briefHeadline, setBriefHeadline] = useState('');
  const [briefPromoText, setBriefPromoText] = useState('');
  const [briefCta, setBriefCta] = useState('Pesan Sekarang');
  const [briefNotes, setBriefNotes] = useState('');
  const [briefResult, setBriefResult] = useState<DesignBriefOutput | null>(null);

  // Apply defaults from active business
  useEffect(() => {
    if (selectedBusiness) {
      if (selectedBusiness.primaryPlatform) setPlatform(selectedBusiness.primaryPlatform);
      if (selectedBusiness.brandVoice?.length) setTone(selectedBusiness.brandVoice.join(', '));
    }
  }, [selectedBusiness]);

  // Handle cross-tool prefill or History reopen
  useEffect(() => {
    if (!studioPrefill) return;
    if (studioPrefill.platform) setPlatform(studioPrefill.platform);

    if (studioPrefill.reopenData) {
      const data = studioPrefill.reopenData;
      if (studioPrefill.tool === 'ideas' && Array.isArray(data.ideas)) {
        setIdeasResult(data.ideas as ContentIdeaItem[]);
      } else if (studioPrefill.tool === 'content-plan' && Array.isArray(data.days)) {
        setPlanResult(data as { planTitle: string; summary: string; days: ContentPlanDayItem[] });
      } else if (studioPrefill.tool === 'caption' && typeof data.fullCaption === 'string') {
        const cap = data as unknown as CaptionOutput;
        setCaptionResult(cap);
        setCaptionEditorText(cap.fullCaption);
      } else if (studioPrefill.tool === 'hooks' && Array.isArray(data.hooks)) {
        setHooksResult(data.hooks as VideoHookItem[]);
      } else if (studioPrefill.tool === 'video-script' && Array.isArray(data.scenes)) {
        setScriptResult(data as unknown as VideoScriptOutput);
      } else if (studioPrefill.tool === 'headline-cta' && Array.isArray(data.headlines)) {
        setHcResult(data as unknown as HeadlineCtaOutput);
      } else if (studioPrefill.tool === 'promo' && typeof data.promoName === 'string') {
        setPromoResult(data as unknown as PromoOutput);
      } else if (studioPrefill.tool === 'design-brief' && typeof data.imageGenerationPrompt === 'string') {
        setBriefResult(data as unknown as DesignBriefOutput);
      }
      setStudioPrefill(null);
      return;
    }

    if (studioPrefill.promptHint) {
      if (studioPrefill.tool === 'caption') setCaptionContext(studioPrefill.promptHint);
      if (studioPrefill.tool === 'video-script') setScriptNotes(studioPrefill.promptHint);
      if (studioPrefill.tool === 'hooks') setHookTheme(studioPrefill.promptHint);
      if (studioPrefill.tool === 'ideas') setIdeasHint(studioPrefill.promptHint);
      if (studioPrefill.tool === 'design-brief') setBriefNotes(studioPrefill.promptHint);
      if (studioPrefill.tool === 'promo') setPromoNotes(studioPrefill.promptHint);
      if (studioPrefill.tool === 'headline-cta') setHcGoal(studioPrefill.promptHint.slice(0, 200));
    }
    if (studioPrefill.hookLine && studioPrefill.tool === 'video-script') {
      setScriptNotes(`Gunakan hook pembuka: "${studioPrefill.hookLine}"`);
    }
    setStudioPrefill(null);
  }, [studioPrefill, setStudioPrefill]);

  const handleUploadAdhocPhoto = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setCustomImageDataUrl(dataUrl);
      notify('Foto referensi produk siap dianalisis AI.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat foto.', 'error');
    }
  };

  const handleCopyText = async (val: string, msg = 'Disalin ke clipboard.') => {
    try {
      await navigator.clipboard.writeText(val);
      notify(msg, 'success');
    } catch {
      notify('Gagal menyalin teks.', 'error');
    }
  };

  const quickSave = async (title: string, contentType: string, contentText: string, structured: Record<string, unknown>) => {
    if (!user) return;
    try {
      await saveContentItem(user.uid, {
        generationId: '',
        folderId: '',
        title,
        contentType,
        platform,
        contentText,
        structuredData: structured,
      });
      notify('Berhasil disimpan ke Saved Content.', 'success');
    } catch {
      notify('Gagal menyimpan konten.', 'error');
    }
  };

  const quickAddToCalendar = async (params: {
    title: string;
    contentType: string;
    pillar: string;
    platformName: string;
    hook: string;
    caption: string;
    cta: string;
    date?: string;
  }) => {
    if (!user) return;
    try {
      await createCalendarItem(user.uid, {
        businessId: selectedBusiness?.id || '',
        productId: selectedProduct?.id || '',
        title: params.title,
        contentType: params.contentType,
        contentPillar: params.pillar,
        platform: params.platformName || platform,
        hook: params.hook,
        caption: params.caption,
        script: '',
        cta: params.cta,
        publishDate: params.date || new Date().toISOString().slice(0, 10),
        publishTime: '19:00',
        status: 'idea',
        notes: '',
        campaign: planCampaign || '',
      });
      notify('Ditambahkan ke Content Calendar.', 'success');
    } catch {
      notify('Gagal menambahkan ke kalender.', 'error');
    }
  };

  const runGenerate = async (toolOverride?: StudioToolId, extraHint?: string) => {
    const activeTool = toolOverride || studioTool;
    setGenerating(true);
    setErrorMsg(null);
    const runtimeConfig = getActiveRuntimeAIConfig(user?.uid, userProfile);
    const model = runtimeConfig.model || 'gemini-4-hydrogen';
    const businessPayload = toBusinessPayload(selectedBusiness);
    const productPayload = toProductPayload(selectedProduct);
    const channelPayload = toChannelPayload(selectedChannel);
    const subjectLabel = selectedProduct?.name || selectedBusiness?.businessName || 'Bisnis UMKM';

    try {
      if (activeTool === 'ideas') {
        const res = await callAIEndpoint<{ ideas: ContentIdeaItem[] }>({
          endpoint: '/api/ai/ideas',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            imageDataUrl: activeImageDataUrl || undefined,
            platform,
            targetAudience,
            goal: extraHint ? `${ideasGoal}. Fokus inspirasi: ${extraHint}` : `${ideasGoal}${ideasHint ? `. Tema: ${ideasHint}` : ''}`,
            pillars: ideasPillars,
            tone,
            count: ideasCount,
            model,
          },
          toolType: 'ideas',
          platform,
          title: `${ideasCount} Ide Konten — ${subjectLabel}`,
          inputSummary: `${platform} · ${ideasCount} ide · ${ideasPillars.join(', ')}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setIdeasResult(res.result.ideas || []);
        notify(`${res.result.ideas?.length || 0} ide konten berhasil dibuat.`, 'success');
      } else if (activeTool === 'content-plan') {
        const res = await callAIEndpoint<{ planTitle: string; summary: string; days: ContentPlanDayItem[] }>({
          endpoint: '/api/ai/content-plan',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            platform,
            targetAudience,
            goal: planGoal,
            campaign: planCampaign,
            tone,
            frequency: planFrequency,
            startDate: planStartDate,
            distribution: planDist,
            additionalInfo: planNotes,
            daysCount: planDaysCount,
            model,
          },
          toolType: 'content-plan',
          platform,
          title: `Rencana Konten ${planDaysCount} Hari — ${subjectLabel}`,
          inputSummary: `Mulai ${planStartDate} · ${planDaysCount} hari · ${platform}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setPlanResult(res.result);
        notify(`Rencana konten ${res.result.days?.length || 0} hari selesai disusun.`, 'success');
      } else if (activeTool === 'caption') {
        const res = await callAIEndpoint<CaptionOutput>({
          endpoint: '/api/ai/caption',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            imageDataUrl: activeImageDataUrl || undefined,
            platform,
            tone,
            style: captionStyle,
            goal: captionGoal,
            ctaPreference: captionCta,
            emojiPreference: captionEmoji,
            hashtagPreference: captionHashtag,
            captionLength,
            customContext: captionContext,
            model,
          },
          toolType: 'caption',
          platform,
          title: `Caption ${platform} — ${subjectLabel}`,
          inputSummary: `${platform} · ${captionStyle} · ${captionLength}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setCaptionResult(res.result);
        setCaptionEditorText(res.result.fullCaption);
        notify('Caption berhasil dibuat.', 'success');
      } else if (activeTool === 'hooks') {
        const res = await callAIEndpoint<{ hooks: VideoHookItem[] }>({
          endpoint: '/api/ai/hooks',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            imageDataUrl: activeImageDataUrl || undefined,
            theme: extraHint || hookTheme,
            platform,
            goal: hookGoal,
            tone,
            videoType: hookVideoType,
            categories: hookCategories,
            count: hookCount,
            model,
          },
          toolType: 'hooks',
          platform,
          title: `${hookCount} Hook 3 Detik — ${subjectLabel}`,
          inputSummary: `${platform} · ${hookVideoType}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setHooksResult(res.result.hooks || []);
        notify(`${res.result.hooks?.length || 0} hook video berhasil dibuat.`, 'success');
      } else if (activeTool === 'video-script') {
        const finalDur = scriptDuration === 'Custom' ? scriptCustomDuration || '45 detik' : scriptDuration;
        const res = await callAIEndpoint<VideoScriptOutput>({
          endpoint: '/api/ai/video-script',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            imageDataUrl: activeImageDataUrl || undefined,
            platform,
            videoType: scriptVideoType,
            duration: finalDur,
            tone,
            goal: scriptGoal,
            cta: scriptCta,
            additionalInfo: scriptNotes,
            model,
          },
          toolType: 'video-script',
          platform,
          title: `Script Video ${finalDur} — ${subjectLabel}`,
          inputSummary: `${platform} · ${scriptVideoType} · ${finalDur}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setScriptResult(res.result);
        notify('Script video berhasil dibuat.', 'success');
      } else if (activeTool === 'headline-cta') {
        const res = await callAIEndpoint<HeadlineCtaOutput>({
          endpoint: '/api/ai/headline-cta',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            platform,
            goal: hcGoal,
            tone,
            headlineType: hcHeadlineType,
            ctaType: hcCtaType,
            model,
          },
          toolType: 'headline-cta',
          platform,
          title: `Headline & CTA — ${subjectLabel}`,
          inputSummary: `${hcHeadlineType} · ${hcCtaType}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setHcResult(res.result);
        notify('Headline & CTA berhasil dibuat.', 'success');
      } else if (activeTool === 'promo') {
        const res = await callAIEndpoint<PromoOutput>({
          endpoint: '/api/ai/promo',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            promoType,
            goal: promoGoal,
            period: promoPeriod,
            platform,
            budgetNote: promoBudgetNote,
            minSafePrice: Number(promoMinPrice) || 0,
            targetDiscountPercent: Number(promoDiscountPct) || 0,
            additionalInfo: promoNotes,
            model,
          },
          toolType: 'promo',
          platform,
          title: `Strategi Promo ${promoType} — ${subjectLabel}`,
          inputSummary: `${promoType} · ${promoPeriod}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setPromoResult(res.result);
        notify('Strategi promo berhasil dirancang.', 'success');
      } else if (activeTool === 'design-brief') {
        const res = await callAIEndpoint<DesignBriefOutput>({
          endpoint: '/api/ai/design-brief',
          body: {
            business: businessPayload,
            product: productPayload,
            channel: channelPayload,
            imageDataUrl: activeImageDataUrl || undefined,
            designType: briefDesignType,
            goal: 'Menarik perhatian calon pembeli',
            platform,
            size: briefSize,
            theme: briefTheme,
            colorPreference: briefColors,
            tone,
            headline: briefHeadline,
            promoText: briefPromoText,
            cta: briefCta,
            additionalInfo: briefNotes,
            model,
          },
          toolType: 'design-brief',
          platform,
          title: `Poster Brief (${briefDesignType}) — ${subjectLabel}`,
          inputSummary: `${briefDesignType} · ${briefSize} · ${briefTheme}`,
          businessId: selectedBusiness?.id,
          productId: selectedProduct?.id,
          aiConfig: runtimeConfig,
        });
        setBriefResult(res.result);
        notify('Design brief & prompt visual berhasil dibuat.', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Konten gagal dibuat. Data yang Anda masukkan tetap tersimpan.';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddAllPlanToCalendar = async () => {
    if (!user || !planResult?.days?.length) return;
    setAddingAllToCal(true);
    try {
      for (const d of planResult.days) {
        await createCalendarItem(user.uid, {
          businessId: selectedBusiness?.id || '',
          productId: selectedProduct?.id || '',
          title: d.title,
          contentType: d.format || 'Post',
          contentPillar: d.pillar || 'Educational',
          platform: d.platform || platform,
          hook: d.hook,
          caption: d.shortCaption,
          script: '',
          cta: d.cta,
          publishDate: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : planStartDate,
          publishTime: '19:00',
          status: 'idea',
          notes: d.idea,
          campaign: planCampaign || planResult.planTitle,
        });
      }
      notify(`${planResult.days.length} jadwal konten berhasil dimasukkan ke Content Calendar.`, 'success');
    } catch {
      notify('Sebagian jadwal gagal ditambahkan. Silakan periksa kalender.', 'error');
    } finally {
      setAddingAllToCal(false);
    }
  };

  const toggleInList = (list: string[], val: string, setter: (next: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const formatScriptText = (s: VideoScriptOutput) => {
    const header = `${s.title}\nPlatform: ${s.platform} | Durasi: ${s.totalDuration}\n\n`;
    const body = s.scenes
      .map(
        (sc) =>
          `[Scene ${sc.sceneNumber} — ${sc.sectionLabel} (${sc.duration})]\nVisual: ${sc.visual}\nKamera: ${sc.cameraDirection}\nVoiceover: "${sc.voiceover}"\nTeks Layar: ${sc.onScreenText}\nTransisi: ${sc.transitionSuggestion} | Audio: ${sc.soundSuggestion}`
      )
      .join('\n\n');
    return `${header}${body}\n\nCatatan Produksi: ${s.closingNotes}`;
  };

  const formatPromoText = (p: PromoOutput) =>
    `Nama Promo: ${p.promoName}\nPeriode: ${p.period}\nMekanisme: ${p.mechanism}\n\nHeadline: ${p.headline}\n\nCopy Promosi:\n${p.promoCopy}\n\nCaption Siap Posting:\n${p.caption}\n\nCTA: ${p.cta}\nIde Visual: ${p.visualIdea}`;

  const formatBriefText = (b: DesignBriefOutput) =>
    `Konsep Desain: ${b.designConcept}\nArahan Visual: ${b.visualDirection}\nLayout: ${b.layoutStructure}\nTipografi: ${b.typographyDirection}\nPenempatan Produk: ${b.productPlacement}\nLatar Belakang: ${b.backgroundDirection}\n\nHeadline: ${b.headline}\nTeks Pendukung: ${b.supportingText}\nCTA: ${b.ctaPlacement}\n\nPrompt Gambar AI:\n${b.imageGenerationPrompt}`;

  return (
    <div className="space-y-5">
      {/* Shared Context Bar */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-[#5A667A] mb-1">Bisnis</label>
            <select
              value={selectedBusinessId}
              onChange={(e) => setSelectedBusinessId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            >
              <option value="">Tanpa profil bisnis</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.businessName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A667A] mb-1">Produk Referensi</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            >
              <option value="">Umum (semua produk)</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.price > 0 ? `(${formatIDR(p.promoPrice || p.price)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A667A] mb-1">Channel YT / IG</label>
            <select
              value={selectedChannelId}
              onChange={(e) => setSelectedChannelId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            >
              <option value="">Tanpa channel</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  [{ch.platform === 'youtube' ? 'YT' : 'IG'}] {ch.channelName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A667A] mb-1">Platform Target</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            >
              {PLATFORMS.map((pl) => (
                <option key={pl} value={pl}>
                  {pl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A667A] mb-1">Tone of Voice</label>
            <input
              type="text"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              placeholder="Friendly & Persuasif"
              className="w-full px-3 py-2 text-xs bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] hover:bg-[#E6F6FA] border border-[#DCE3EC] rounded-lg cursor-pointer truncate">
              <ImagePlus className="w-3.5 h-3.5 text-[#0C7D9B] shrink-0" />
              <span className="truncate">{activeImageDataUrl ? 'Ganti Foto' : 'Foto Produk'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleUploadAdhocPhoto(e.target.files?.[0])}
              />
            </label>
            {activeImageDataUrl && (
              <img
                src={activeImageDataUrl}
                alt="Referensi produk"
                className="w-8 h-8 rounded-lg object-cover border border-[#DCE3EC] shrink-0"
              />
            )}
          </div>
        </div>

        {selectedChannel && (
          <div className="pt-2.5 border-t border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-[#5A667A] min-w-0">
              <span className="font-semibold text-[#09647D]">
                Referensi {selectedChannel.platform === 'youtube' ? 'YouTube' : 'Instagram'}: {selectedChannel.channelName}
              </span>{' '}
              · Niche: <span className="text-[#1B2230]">{selectedChannel.niche}</span>
              {selectedChannel.languageStyle ? ` · Gaya: ${selectedChannel.languageStyle.slice(0, 75)}` : ''}
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('channels')}
              className="text-xs font-semibold text-[#0C7D9B] hover:underline shrink-0"
            >
              Kelola Channel &amp; Carousel
            </button>
          </div>
        )}
      </section>

      {/* Studio 3-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Tools Rail */}
        <aside className="lg:col-span-3 bg-white border border-[#DCE3EC] rounded-xl p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
          {STUDIO_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = studioTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setStudioTool(tool.id);
                  setErrorMsg(null);
                }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors shrink-0 lg:w-full ${
                  active ? 'bg-[#E6F6FA] text-[#09647D]' : 'text-[#5A667A] hover:text-[#1B2230] hover:bg-[#F4F7FA]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#0C7D9B]' : ''}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold whitespace-nowrap">{tool.label}</p>
                  <p className="text-[11px] opacity-80 hidden lg:block truncate">{tool.shortDesc}</p>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Form + Output Area */}
        <div className="lg:col-span-9 space-y-5">
          {/* Input Panel */}
          <section className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE3EC] pb-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#1B2230]">
                  {STUDIO_TOOLS.find((t) => t.id === studioTool)?.label}
                </h2>
                <p className="text-xs text-[#5A667A]">
                  {selectedProduct
                    ? `Produk: ${selectedProduct.name}`
                    : 'Tips: Pilih produk di atas agar hasil lebih spesifik.'}{' '}
                  · AI: <span className="font-semibold text-[#09647D]">{activeProviderDef.name}</span> (
                  <span className="font-mono text-[#1B2230]">{activeAiConfig.model}</span>)
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveNav('settings')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#09647D] bg-[#F4F7FA] hover:bg-[#E6F6FA] border border-[#DCE3EC] rounded-lg transition-colors"
                  title="Ganti Provider, Base URL, Model AI Chat, atau API Key"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Ganti API
                </button>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => runGenerate()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {generating ? 'Sedang Membuat...' : 'Generate dengan AI'}
                </button>
              </div>
            </div>

            {/* Tool Forms */}
            {studioTool === 'ideas' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Jumlah Ide</label>
                    <select
                      value={ideasCount}
                      onChange={(e) => setIdeasCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      <option value={5}>5 Ide</option>
                      <option value={10}>10 Ide</option>
                      <option value={15}>15 Ide</option>
                      <option value={30}>30 Ide</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Konten</label>
                    <input
                      type="text"
                      value={ideasGoal}
                      onChange={(e) => setIdeasGoal(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1.5">Content Pillars</label>
                  <div className="flex flex-wrap gap-1.5">
                    {CONTENT_PILLARS.map((p) => {
                      const active = ideasPillars.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => toggleInList(ideasPillars, p, setIdeasPillars)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'bg-[#E6F6FA] border-[#0C7D9B] text-[#09647D]'
                              : 'bg-white border-[#DCE3EC] text-[#5A667A] hover:text-[#1B2230]'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Tema / Catatan Tambahan (Opsional)</label>
                  <input
                    type="text"
                    value={ideasHint}
                    onChange={(e) => setIdeasHint(e.target.value)}
                    placeholder="Contoh: Fokus promo gajian atau konten edukasi bahan baku"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'content-plan' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Durasi Rencana</label>
                    <select
                      value={planDaysCount}
                      onChange={(e) => setPlanDaysCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      <option value={7}>7 Hari</option>
                      <option value={14}>14 Hari</option>
                      <option value={30}>30 Hari Penuh</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tanggal Mulai</label>
                    <input
                      type="date"
                      value={planStartDate}
                      onChange={(e) => setPlanStartDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Frekuensi Posting</label>
                    <input
                      type="text"
                      value={planFrequency}
                      onChange={(e) => setPlanFrequency(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Campaign</label>
                    <input
                      type="text"
                      value={planCampaign}
                      onChange={(e) => setPlanCampaign(e.target.value)}
                      placeholder="Contoh: Launching Menu Baru / Payday Sale"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Marketing</label>
                    <input
                      type="text"
                      value={planGoal}
                      onChange={(e) => setPlanGoal(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1.5">
                    Distribusi Pilar Konten (%)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {(
                      [
                        ['edukasi', 'Edukasi'],
                        ['showcase', 'Showcase'],
                        ['entertainment', 'Entertainment'],
                        ['storytelling', 'Storytelling'],
                        ['engagement', 'Engagement'],
                        ['promotional', 'Promotional'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg p-2">
                        <label className="block text-[11px] text-[#5A667A]">{label}</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={planDist[key]}
                          onChange={(e) =>
                            setPlanDist((prev) => ({ ...prev, [key]: Number(e.target.value) || 0 }))
                          }
                          className="w-full mt-0.5 text-sm font-semibold text-[#1B2230] bg-transparent focus:outline-none tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Catatan Tambahan</label>
                  <input
                    type="text"
                    value={planNotes}
                    onChange={(e) => setPlanNotes(e.target.value)}
                    placeholder="Contoh: Fokus promo setiap hari Jumat-Minggu"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'caption' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Gaya Caption</label>
                    <select
                      value={captionStyle}
                      onChange={(e) => setCaptionStyle(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      {CAPTION_STYLES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Panjang Caption</label>
                    <select
                      value={captionLength}
                      onChange={(e) => setCaptionLength(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      <option value="Singkat">Singkat (2-3 kalimat)</option>
                      <option value="Sedang">Sedang (seimbang)</option>
                      <option value="Panjang">Panjang (storytelling detail)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Penggunaan Emoji</label>
                    <select
                      value={captionEmoji}
                      onChange={(e) => setCaptionEmoji(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      <option value="Tanpa emoji">Tanpa emoji</option>
                      <option value="Secukupnya">Secukupnya</option>
                      <option value="Ekspresif">Ekspresif</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Posting</label>
                    <input
                      type="text"
                      value={captionGoal}
                      onChange={(e) => setCaptionGoal(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Ajakan Bertindak (CTA)</label>
                    <input
                      type="text"
                      value={captionCta}
                      onChange={(e) => setCaptionCta(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Preferensi Hashtag</label>
                    <input
                      type="text"
                      value={captionHashtag}
                      onChange={(e) => setCaptionHashtag(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Topik / Konteks Spesifik</label>
                  <textarea
                    rows={2}
                    value={captionContext}
                    onChange={(e) => setCaptionContext(e.target.value)}
                    placeholder="Contoh: Ceritakan promo bundling 2 gelas lebih hemat untuk teman kerja sore ini..."
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'hooks' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tipe Video</label>
                    <select
                      value={hookVideoType}
                      onChange={(e) => setHookVideoType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      {VIDEO_TYPES.map((vt) => (
                        <option key={vt} value={vt}>
                          {vt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Jumlah Hook</label>
                    <select
                      value={hookCount}
                      onChange={(e) => setHookCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      <option value={10}>10 Hook</option>
                      <option value={12}>12 Hook</option>
                      <option value={15}>15 Hook</option>
                      <option value={20}>20 Hook</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Video</label>
                    <input
                      type="text"
                      value={hookGoal}
                      onChange={(e) => setHookGoal(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1.5">Kategori Hook</label>
                  <div className="flex flex-wrap gap-1.5">
                    {HOOK_CATEGORIES.map((c) => {
                      const active = hookCategories.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => toggleInList(hookCategories, c, setHookCategories)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'bg-[#E6F6FA] border-[#0C7D9B] text-[#09647D]'
                              : 'bg-white border-[#DCE3EC] text-[#5A667A] hover:text-[#1B2230]'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Tema Video</label>
                  <input
                    type="text"
                    value={hookTheme}
                    onChange={(e) => setHookTheme(e.target.value)}
                    placeholder="Contoh: Review jujur rasa dan tekstur produk baru"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'video-script' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tipe Video</label>
                    <select
                      value={scriptVideoType}
                      onChange={(e) => setScriptVideoType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      {VIDEO_TYPES.map((vt) => (
                        <option key={vt} value={vt}>
                          {vt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Durasi</label>
                    <select
                      value={scriptDuration}
                      onChange={(e) => setScriptDuration(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      <option value="15 detik">15 detik</option>
                      <option value="30 detik">30 detik</option>
                      <option value="45 detik">45 detik</option>
                      <option value="60 detik">60 detik</option>
                      <option value="Custom">Custom</option>
                    </select>
                  </div>
                  {scriptDuration === 'Custom' ? (
                    <div>
                      <label className="block text-xs font-medium text-[#1B2230] mb-1">Durasi Custom</label>
                      <input
                        type="text"
                        value={scriptCustomDuration}
                        onChange={(e) => setScriptCustomDuration(e.target.value)}
                        placeholder="Misal: 90 detik"
                        className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Video</label>
                      <input
                        type="text"
                        value={scriptGoal}
                        onChange={(e) => setScriptGoal(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                      />
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">CTA Penutup</label>
                    <input
                      type="text"
                      value={scriptCta}
                      onChange={(e) => setScriptCta(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Target Audience Tambahan</label>
                    <input
                      type="text"
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                      placeholder="Opsional (otomatis ikut profil)"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Catatan / Hook Pilihan</label>
                  <textarea
                    rows={2}
                    value={scriptNotes}
                    onChange={(e) => setScriptNotes(e.target.value)}
                    placeholder="Contoh: Gunakan latar dapur rumah yang rapi, rekam pakai HP vertikal"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'headline-cta' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Jenis Headline</label>
                  <select
                    value={hcHeadlineType}
                    onChange={(e) => setHcHeadlineType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                  >
                    {[
                      'Benefit-focused & Curiosity',
                      'Promotional',
                      'Problem-focused',
                      'Emotional',
                      'Urgency',
                      'Product-focused',
                      'Educational',
                    ].map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Jenis CTA</label>
                  <select
                    value={hcCtaType}
                    onChange={(e) => setHcCtaType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                  >
                    {[
                      'Order Now / Chat via WhatsApp',
                      'Buy Now',
                      'Try Today',
                      'Learn More',
                      'Visit Store',
                      'Save This Post',
                      'Share This Content',
                      'Comment Below',
                    ].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan</label>
                  <input
                    type="text"
                    value={hcGoal}
                    onChange={(e) => setHcGoal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'promo' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Jenis Promo</label>
                    <select
                      value={promoType}
                      onChange={(e) => setPromoType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      {PROMO_TYPES.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Periode Promo</label>
                    <input
                      type="text"
                      value={promoPeriod}
                      onChange={(e) => setPromoPeriod(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Promo</label>
                    <input
                      type="text"
                      value={promoGoal}
                      onChange={(e) => setPromoGoal(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">
                      Batas Harga Aman Minimum (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={promoMinPrice}
                      onChange={(e) => setPromoMinPrice(e.target.value)}
                      placeholder="Misal: 14000"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Rencana Diskon (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={promoDiscountPct}
                      onChange={(e) => setPromoDiscountPct(e.target.value)}
                      placeholder="Misal: 15"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Anggaran / Catatan Margin</label>
                    <input
                      type="text"
                      value={promoBudgetNote}
                      onChange={(e) => setPromoBudgetNote(e.target.value)}
                      placeholder="Opsional"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Informasi Tambahan</label>
                  <input
                    type="text"
                    value={promoNotes}
                    onChange={(e) => setPromoNotes(e.target.value)}
                    placeholder="Contoh: Khusus pembelian minimal 2 pcs atau order lewat WA"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>
            )}

            {studioTool === 'design-brief' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Jenis Desain</label>
                    <select
                      value={briefDesignType}
                      onChange={(e) => setBriefDesignType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                    >
                      {DESIGN_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Ukuran / Rasio</label>
                    <input
                      type="text"
                      value={briefSize}
                      onChange={(e) => setBriefSize(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Tema Visual</label>
                    <input
                      type="text"
                      value={briefTheme}
                      onChange={(e) => setBriefTheme(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Preferensi Warna</label>
                    <input
                      type="text"
                      value={briefColors}
                      onChange={(e) => setBriefColors(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Headline Poster</label>
                    <input
                      type="text"
                      value={briefHeadline}
                      onChange={(e) => setBriefHeadline(e.target.value)}
                      placeholder="Opsional (AI buatkan jika kosong)"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Info Promo / Harga</label>
                    <input
                      type="text"
                      value={briefPromoText}
                      onChange={(e) => setBriefPromoText(e.target.value)}
                      placeholder="Contoh: Mulai Rp18.000"
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">CTA di Poster</label>
                    <input
                      type="text"
                      value={briefCta}
                      onChange={(e) => setBriefCta(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1B2230] mb-1">Catatan Tambahan</label>
                    <input
                      type="text"
                      value={briefNotes}
                      onChange={(e) => setBriefNotes(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Error Banner */}
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Gagal menghasilkan konten</p>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Loading Skeleton */}
          {generating && (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-3 animate-pulse">
              <div className="h-4 w-44 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-5/6 bg-slate-100 rounded" />
              <div className="h-3 w-4/6 bg-slate-100 rounded" />
            </div>
          )}

          {/* Results Area */}
          {!generating && studioTool === 'ideas' && ideasResult.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#1B2230]">
                Hasil Ide Konten ({ideasResult.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ideasResult.map((idea, idx) => (
                  <div
                    key={`${idea.title}-${idx}`}
                    className="bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <p className="text-xs text-[#5A667A]">
                        {idea.pillar} · {idea.recommendedPlatform} · {idea.format}
                      </p>
                      <h4 className="text-sm font-bold text-[#1B2230]">{idea.title}</h4>
                      <p className="text-xs text-[#09647D] font-medium">Hook: "{idea.hook}"</p>
                      <p className="text-xs text-[#5A667A] leading-relaxed">{idea.concept}</p>
                      <p className="text-xs text-[#1B2230]">
                        <span className="font-medium">Brief:</span> {idea.brief}
                      </p>
                      <p className="text-xs text-[#5A667A]">CTA: {idea.cta}</p>
                    </div>
                    <div className="pt-3 border-t border-[#DCE3EC] flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openStudioWithTool('caption', {
                            platform: idea.recommendedPlatform,
                            promptHint: `${idea.title} — ${idea.concept}. Hook: ${idea.hook}. CTA: ${idea.cta}`,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
                      >
                        Buat Caption
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openStudioWithTool('video-script', {
                            platform: idea.recommendedPlatform,
                            hookLine: idea.hook,
                            promptHint: `${idea.title}: ${idea.brief}`,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg"
                      >
                        Script Video
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openStudioWithTool('hooks', {
                            platform: idea.recommendedPlatform,
                            promptHint: idea.title,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg"
                      >
                        Hook
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          quickSave(
                            idea.title,
                            'ideas',
                            `Judul: ${idea.title}\nPillar: ${idea.pillar}\nHook: ${idea.hook}\nKonsep: ${idea.concept}\nBrief: ${idea.brief}\nCTA: ${idea.cta}`,
                            idea as unknown as Record<string, unknown>
                          )
                        }
                        className="px-2.5 py-1 text-xs font-medium text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          quickAddToCalendar({
                            title: idea.title,
                            contentType: idea.format,
                            pillar: idea.pillar,
                            platformName: idea.recommendedPlatform,
                            hook: idea.hook,
                            caption: idea.brief,
                            cta: idea.cta,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium text-[#09647D] bg-[#E6F6FA] rounded-lg"
                      >
                        + Kalender
                      </button>
                      <button
                        type="button"
                        onClick={() => runGenerate('ideas', idea.title)}
                        className="px-2.5 py-1 text-xs font-medium text-[#5A667A] hover:text-[#1B2230]"
                      >
                        Ide Serupa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!generating && studioTool === 'content-plan' && planResult && (
            <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
              <div className="p-5 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#1B2230]">{planResult.planTitle}</h3>
                  <p className="text-xs text-[#5A667A] mt-0.5">{planResult.summary}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportCalendarAsCsv(
                        planResult.days.map((d) => ({
                          publishDate: d.date,
                          publishTime: '19:00',
                          title: d.title,
                          platform: d.platform,
                          contentType: d.format,
                          contentPillar: d.pillar,
                          status: 'idea',
                          hook: d.hook,
                          caption: d.shortCaption,
                          cta: d.cta,
                          campaign: planCampaign || planResult.planTitle,
                        }))
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-[#1B2230] bg-white border border-[#DCE3EC] hover:bg-slate-50 rounded-lg"
                  >
                    Ekspor CSV
                  </button>
                  <button
                    type="button"
                    disabled={addingAllToCal}
                    onClick={handleAddAllPlanToCalendar}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-60"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    {addingAllToCal ? 'Memasukkan...' : 'Tambah Semua ke Kalender'}
                  </button>
                </div>
              </div>
              <div className="divide-y divide-[#DCE3EC]">
                {planResult.days.map((d) => (
                  <div key={`${d.day}-${d.date}`} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-xs text-[#5A667A] font-mono tabular-nums">
                        Hari {d.day} · {d.date} · {d.platform} · {d.pillar} · {d.format}
                      </p>
                      <h4 className="text-sm font-semibold text-[#1B2230]">{d.title}</h4>
                      <p className="text-xs text-[#09647D]">Hook: "{d.hook}"</p>
                      <p className="text-xs text-[#5A667A]">{d.shortCaption}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openStudioWithTool('caption', {
                            platform: d.platform,
                            promptHint: `${d.title}. Hook: ${d.hook}. Ide: ${d.idea}. CTA: ${d.cta}`,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg"
                      >
                        Buat Caption Penuh
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          quickAddToCalendar({
                            title: d.title,
                            contentType: d.format,
                            pillar: d.pillar,
                            platformName: d.platform,
                            hook: d.hook,
                            caption: d.shortCaption,
                            cta: d.cta,
                            date: d.date,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-[#09647D] bg-[#E6F6FA] rounded-lg"
                      >
                        + Kalender
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!generating && studioTool === 'caption' && captionResult && (
            <div className="space-y-4">
              <RichOutputEditor
                title={`Caption ${platform} — ${selectedProduct?.name || selectedBusiness?.businessName || 'Produk'}`}
                contentType="caption"
                platform={platform}
                initialText={captionEditorText}
                structuredData={captionResult as unknown as Record<string, unknown>}
                hook={captionResult.openingLine}
                cta={captionResult.cta}
                onRegenerate={() => runGenerate('caption')}
                regenerating={generating}
              />

              {captionResult.hashtags?.length > 0 && (
                <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#1B2230] flex flex-wrap gap-2">
                    <span className="font-semibold text-[#5A667A]">Hashtag Rekomendasi:</span>
                    {captionResult.hashtags.map((h) => (
                      <span key={h} className="text-[#09647D] font-medium">
                        {h}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(captionResult.hashtags.join(' '), 'Hashtag disalin.')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1B2230] border border-[#DCE3EC] rounded-lg hover:bg-slate-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Hashtag
                  </button>
                </div>
              )}

              {captionResult.alternatives?.length > 0 && (
                <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#1B2230]">Alternatif Variasi Caption</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {captionResult.alternatives.map((alt, i) => (
                      <div key={i} className="border border-[#DCE3EC] rounded-lg p-3.5 flex flex-col justify-between gap-3">
                        <p className="text-xs text-[#1B2230] whitespace-pre-line leading-relaxed">{alt}</p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCaptionEditorText(alt)}
                            className="px-2.5 py-1 text-xs font-medium text-[#09647D] bg-[#E6F6FA] rounded-lg"
                          >
                            Gunakan di Editor
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyText(alt)}
                            className="px-2.5 py-1 text-xs font-medium text-[#5A667A] border border-[#DCE3EC] rounded-lg"
                          >
                            Salin
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!generating && studioTool === 'hooks' && hooksResult.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1B2230]">
                  Hook 3 Detik Pertama ({hooksResult.length})
                </h3>
                <button
                  type="button"
                  onClick={() => runGenerate('hooks', 'Buat variasi hook yang lebih kuat dan memicu rasa penasaran')}
                  className="text-xs font-medium text-[#0C7D9B] hover:text-[#09647D]"
                >
                  Buat Variasi Lebih Kuat
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {hooksResult.map((hk, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs text-[#5A667A]">
                        {hk.hookType} · {hk.hookGoal}
                      </p>
                      <p className="text-sm font-bold text-[#1B2230]">"{hk.hookLine}"</p>
                      <p className="text-xs text-[#5A667A]">
                        <span className="font-medium text-[#1B2230]">Visual Pembuka:</span> {hk.openingVisual}
                      </p>
                      <p className="text-xs text-[#5A667A]">
                        <span className="font-medium text-[#1B2230]">Gerakan Kamera:</span> {hk.sceneMovement}
                      </p>
                    </div>
                    <div className="pt-2.5 border-t border-[#DCE3EC] flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyText(hk.hookLine)}
                        className="px-2.5 py-1 text-xs font-medium text-[#1B2230] border border-[#DCE3EC] rounded-lg hover:bg-slate-50"
                      >
                        Salin Hook
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openStudioWithTool('video-script', {
                            hookLine: hk.hookLine,
                            promptHint: `Gunakan hook: "${hk.hookLine}". Visual awal: ${hk.openingVisual}`,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
                      >
                        Konversi ke Script
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          quickSave(
                            hk.hookLine.slice(0, 80),
                            'hooks',
                            `Hook: ${hk.hookLine}\nTipe: ${hk.hookType}\nVisual: ${hk.openingVisual}\nGerakan: ${hk.sceneMovement}`,
                            hk as unknown as Record<string, unknown>
                          )
                        }
                        className="px-2.5 py-1 text-xs font-medium text-[#5A667A] border border-[#DCE3EC] rounded-lg"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          quickAddToCalendar({
                            title: hk.hookLine.slice(0, 80),
                            contentType: 'Short Video',
                            pillar: 'Entertainment',
                            platformName: platform,
                            hook: hk.hookLine,
                            caption: hk.openingVisual,
                            cta: '',
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium text-[#09647D] bg-[#E6F6FA] rounded-lg"
                      >
                        + Kalender
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!generating && studioTool === 'video-script' && scriptResult && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EC] pb-3">
                  <div>
                    <p className="text-xs text-[#5A667A]">
                      {scriptResult.platform} · {scriptResult.totalDuration}
                    </p>
                    <h3 className="text-base font-bold text-[#1B2230]">{scriptResult.title}</h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText(scriptResult.fullVoiceover, 'Seluruh voiceover disalin.')}
                      className="px-3 py-1.5 text-xs font-medium text-[#1B2230] border border-[#DCE3EC] rounded-lg hover:bg-slate-50"
                    >
                      Salin Voiceover
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openStudioWithTool('caption', {
                          platform: scriptResult.platform,
                          promptHint: `Buat caption pendamping untuk video berjudul "${scriptResult.title}" dengan isi: ${scriptResult.fullVoiceover}`,
                        })
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#09647D] bg-[#E6F6FA] rounded-lg"
                    >
                      Konversi ke Caption
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openStudioWithTool('design-brief', {
                          promptHint: `Cover video / thumbnail untuk "${scriptResult.title}"`,
                        })
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#1B2230] border border-[#DCE3EC] rounded-lg hover:bg-slate-50"
                    >
                      Buat Poster Brief
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[#DCE3EC]">
                  {scriptResult.scenes.map((sc) => (
                    <div key={sc.sceneNumber} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#0C7D9B] tabular-nums">
                          Scene {sc.sceneNumber} · {sc.sectionLabel} ({sc.duration})
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `Scene ${sc.sceneNumber} (${sc.duration})\nVisual: ${sc.visual}\nVO: ${sc.voiceover}`,
                              `Scene ${sc.sceneNumber} disalin.`
                            )
                          }
                          className="text-xs text-[#5A667A] hover:text-[#1B2230]"
                        >
                          Salin Scene
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="bg-[#F4F7FA] rounded-lg p-3 space-y-1">
                          <p>
                            <span className="font-semibold text-[#1B2230]">Visual:</span>{' '}
                            <span className="text-[#5A667A]">{sc.visual}</span>
                          </p>
                          <p>
                            <span className="font-semibold text-[#1B2230]">Kamera:</span>{' '}
                            <span className="text-[#5A667A]">{sc.cameraDirection}</span>
                          </p>
                          <p>
                            <span className="font-semibold text-[#1B2230]">Transisi & Audio:</span>{' '}
                            <span className="text-[#5A667A]">
                              {sc.transitionSuggestion} · {sc.soundSuggestion}
                            </span>
                          </p>
                        </div>
                        <div className="bg-[#F4F7FA] rounded-lg p-3 space-y-1">
                          <p>
                            <span className="font-semibold text-[#1B2230]">Voiceover:</span>{' '}
                            <span className="text-[#1B2230]">"{sc.voiceover}"</span>
                          </p>
                          <p>
                            <span className="font-semibold text-[#1B2230]">Teks di Layar:</span>{' '}
                            <span className="text-[#09647D] font-medium">{sc.onScreenText}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <RichOutputEditor
                title={scriptResult.title}
                contentType="video-script"
                platform={scriptResult.platform}
                initialText={formatScriptText(scriptResult)}
                structuredData={scriptResult as unknown as Record<string, unknown>}
                hook={scriptResult.scenes[0]?.voiceover || ''}
                cta={scriptCta}
                onRegenerate={() => runGenerate('video-script')}
                regenerating={generating}
              />
            </div>
          )}

          {!generating && studioTool === 'headline-cta' && hcResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#1B2230]">10 Rekomendasi Headline</h3>
                  <div className="divide-y divide-[#DCE3EC]">
                    {hcResult.headlines.map((h, i) => (
                      <div key={i} className="py-2.5 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#1B2230]">{h.text}</p>
                          <p className="text-[11px] text-[#5A667A]">
                            {h.type} · {h.angle}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(h.text)}
                          className="p-1 text-[#5A667A] hover:text-[#1B2230] shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#1B2230]">10 Variasi CTA</h3>
                  <div className="divide-y divide-[#DCE3EC]">
                    {hcResult.ctas.map((c, i) => (
                      <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#1B2230]">{c.text}</p>
                          <p className="text-[11px] text-[#5A667A]">{c.type}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(c.text)}
                          className="p-1 text-[#5A667A] hover:text-[#1B2230] shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#1B2230]">Kombinasi Terbaik (Headline + CTA)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {hcResult.recommendedPairs.map((pair, i) => (
                    <div key={i} className="border border-[#DCE3EC] rounded-lg p-3.5 space-y-1.5">
                      <p className="text-[11px] text-[#0C7D9B] font-medium">{pair.bestFor}</p>
                      <p className="text-xs font-bold text-[#1B2230]">{pair.headline}</p>
                      <p className="text-xs text-[#5A667A]">CTA: {pair.cta}</p>
                      <button
                        type="button"
                        onClick={() => handleCopyText(`${pair.headline}\n\n${pair.cta}`)}
                        className="text-xs font-medium text-[#09647D] hover:underline pt-1"
                      >
                        Salin Kombinasi
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <RichOutputEditor
                title={`Headline & CTA — ${selectedProduct?.name || selectedBusiness?.businessName || 'Produk'}`}
                contentType="headline-cta"
                platform={platform}
                initialText={hcResult.recommendedPairs
                  .map((p, i) => `${i + 1}. [${p.bestFor}]\nHeadline: ${p.headline}\nCTA: ${p.cta}`)
                  .join('\n\n')}
                structuredData={hcResult as unknown as Record<string, unknown>}
                onRegenerate={() => runGenerate('headline-cta')}
                regenerating={generating}
              />
            </div>
          )}

          {!generating && studioTool === 'promo' && promoResult && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3 p-3.5 rounded-lg bg-[#E6F6FA] border border-[#0C7D9B]/20 text-xs text-[#1B2230]">
                  <ShieldCheck className="w-4 h-4 text-[#0C7D9B] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Pemeriksaan Keamanan Bisnis</p>
                    <p className="text-[#5A667A] mt-0.5">{promoResult.safetyWarning}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-[#5A667A]">
                    {promoResult.period} · {promoResult.recommendedChannels.join(', ')}
                  </p>
                  <h3 className="text-lg font-bold text-[#1B2230]">{promoResult.promoName}</h3>
                  <p className="text-xs text-[#5A667A] leading-relaxed">{promoResult.concept}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#F4F7FA] rounded-lg p-3.5 space-y-1">
                    <p className="font-semibold text-[#1B2230]">Mekanisme Promo</p>
                    <p className="text-[#5A667A] leading-relaxed">{promoResult.mechanism}</p>
                  </div>
                  <div className="bg-[#F4F7FA] rounded-lg p-3.5 space-y-1">
                    <p className="font-semibold text-[#1B2230]">Ide Visual Poster / Konten</p>
                    <p className="text-[#5A667A] leading-relaxed">{promoResult.visualIdea}</p>
                  </div>
                </div>
              </div>

              <RichOutputEditor
                title={promoResult.promoName}
                contentType="promo"
                platform={platform}
                initialText={formatPromoText(promoResult)}
                structuredData={promoResult as unknown as Record<string, unknown>}
                hook={promoResult.headline}
                cta={promoResult.cta}
                onRegenerate={() => runGenerate('promo')}
                regenerating={generating}
              />
            </div>
          )}

          {!generating && studioTool === 'design-brief' && briefResult && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1B2230]">{briefResult.headline}</h3>
                  <p className="text-xs text-[#5A667A] mt-1">{briefResult.designConcept}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2 bg-[#F4F7FA] rounded-lg p-4">
                    <p>
                      <span className="font-semibold text-[#1B2230]">Arahan Visual:</span>{' '}
                      <span className="text-[#5A667A]">{briefResult.visualDirection}</span>
                    </p>
                    <p>
                      <span className="font-semibold text-[#1B2230]">Struktur Layout:</span>{' '}
                      <span className="text-[#5A667A]">{briefResult.layoutStructure}</span>
                    </p>
                    <p>
                      <span className="font-semibold text-[#1B2230]">Penempatan Produk:</span>{' '}
                      <span className="text-[#5A667A]">{briefResult.productPlacement}</span>
                    </p>
                    <p>
                      <span className="font-semibold text-[#1B2230]">Background:</span>{' '}
                      <span className="text-[#5A667A]">{briefResult.backgroundDirection}</span>
                    </p>
                  </div>

                  <div className="space-y-3 bg-[#F4F7FA] rounded-lg p-4">
                    <p>
                      <span className="font-semibold text-[#1B2230]">Tipografi:</span>{' '}
                      <span className="text-[#5A667A]">{briefResult.typographyDirection}</span>
                    </p>
                    <div>
                      <p className="font-semibold text-[#1B2230] mb-1.5">Palet Warna</p>
                      <div className="flex flex-wrap gap-3">
                        {briefResult.colorPalette.map((col, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span
                              className="w-5 h-5 rounded border border-[#DCE3EC] inline-block shrink-0"
                              style={{ backgroundColor: col.hex }}
                            />
                            <span className="text-[11px] font-mono text-[#1B2230]">
                              {col.hex} ({col.role})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="font-semibold text-[#1B2230] mb-1">Hierarki Elemen</p>
                      <ol className="list-decimal list-inside text-[#5A667A] space-y-0.5">
                        {briefResult.elementHierarchy.map((el, i) => (
                          <li key={i}>{el}</li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>

                {/* Copyable AI Image Prompt */}
                <div className="border border-[#DCE3EC] rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#1B2230]">Prompt Gambar AI Siap Pakai</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openStudioWithTool('caption', {
                            platform,
                            promptHint: `Caption pendamping poster dengan headline "${briefResult.headline}" (${briefResult.supportingText})`,
                          })
                        }
                        className="text-xs font-medium text-[#09647D] hover:underline"
                      >
                        Buat Caption Pendamping
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText(briefResult.imageGenerationPrompt, 'Prompt gambar disalin.')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1B2230] border border-[#DCE3EC] rounded-lg hover:bg-slate-50"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Salin Prompt
                      </button>
                    </div>
                  </div>
                  <p className="text-xs font-mono text-[#1B2230] bg-[#F4F7FA] p-3 rounded-lg leading-relaxed">
                    {briefResult.imageGenerationPrompt}
                  </p>
                </div>
              </div>

              <RichOutputEditor
                title={`Design Brief — ${briefResult.headline}`}
                contentType="design-brief"
                platform={platform}
                initialText={formatBriefText(briefResult)}
                structuredData={briefResult as unknown as Record<string, unknown>}
                cta={briefCta}
                onRegenerate={() => runGenerate('design-brief')}
                regenerating={generating}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
