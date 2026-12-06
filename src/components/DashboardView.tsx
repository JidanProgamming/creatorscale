import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Calendar,
  FileText,
  Lightbulb,
  Percent,
  Plus,
  Share2,
  Video,
  Zap,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { timestampToDate } from '../lib/exportUtils';
import { StudioToolId } from '../types/marketscale';
import { SocialAnalyticsSection } from './SocialAnalyticsSection';

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

const INSPIRATION_CATEGORIES = [
  {
    category: 'Edukasi',
    tool: 'caption' as StudioToolId,
    titleTemplate: (p: string) => `3 cara memaksimalkan manfaat ${p} untuk keseharian`,
    hint: 'Bahas tips praktis yang langsung relevan dengan masalah pelanggan tanpa terkesan menggurui.',
  },
  {
    category: 'Promosi',
    tool: 'promo' as StudioToolId,
    titleTemplate: (p: string) => `Penawaran paket hemat ${p} khusus akhir pekan`,
    hint: 'Tonjolkan nilai lebih atau bundling agar pembeli merasa untung tanpa memangkas harga ekstrem.',
  },
  {
    category: 'Storytelling',
    tool: 'caption' as StudioToolId,
    titleTemplate: (p: string) => `Cerita di balik pemilihan bahan dan proses ${p}`,
    hint: 'Ceritakan alasan bisnis Anda menjaga kualitas sehingga membangun kedekatan emosional.',
  },
  {
    category: 'Entertainment',
    tool: 'hooks' as StudioToolId,
    titleTemplate: (p: string) => `Ekspektasi vs realita saat pertama kali coba ${p}`,
    hint: 'Gunakan format ringan dan relatable yang mudah memicu komentar serta share.',
  },
  {
    category: 'Behind the Scenes',
    tool: 'video-script' as StudioToolId,
    titleTemplate: (p: string) => `Intip proses penyiapan & pengemasan ${p} sebelum dikirim`,
    hint: 'Tunjukkan kebersihan, ketelitian, dan kesungguhan tim Anda dalam melayani pesanan.',
  },
  {
    category: 'Customer Engagement',
    tool: 'ideas' as StudioToolId,
    titleTemplate: (p: string) => `Polling varian atau cara favorit menikmati ${p}`,
    hint: 'Ajak pengikut memilih atau berbagi pengalaman mereka di kolom komentar.',
  },
];

export function DashboardView() {
  const {
    user,
    userProfile,
    selectedBusiness,
    selectedProduct,
    channels,
    generations,
    savedContents,
    calendarItems,
    setActiveNav,
    openStudioWithTool,
  } = useMarketScale();

  const [activityDays, setActivityDays] = useState<7 | 30 | 90>(7);

  const displayName = userProfile?.name || user?.username || user?.displayName || 'Pemilik Bisnis';
  const greeting = getGreetingByHour();

  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonthCount = generations.filter((g) => {
      const d = timestampToDate(g.createdAt);
      return d && d >= monthStart;
    }).length;

    const ideaCount = generations.filter((g) => g.toolType === 'ideas' || g.toolType === 'content-plan').length;

    return {
      totalGenerations: generations.length,
      totalSaved: savedContents.length,
      ideaCount,
      thisMonthCount,
    };
  }, [generations, savedContents]);

  const activityData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const counts = new Map<string, number>();
    for (let i = activityDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      counts.set(key, 0);
    }

    generations.forEach((g) => {
      const d = timestampToDate(g.createdAt);
      if (!d) return;
      const key = d.toISOString().slice(0, 10);
      if (counts.has(key)) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });

    return Array.from(counts.entries()).map(([date, total]) => ({
      date,
      label: date.slice(5).replace('-', '/'),
      total,
    }));
  }, [generations, activityDays]);

  const subjectName = selectedProduct?.name || selectedBusiness?.businessName || 'produk unggulanmu';

  const quickActions: Array<{
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [
    {
      label: 'Generate Caption',
      desc: 'Instagram, TikTok, WA',
      icon: FileText,
      onClick: () => openStudioWithTool('caption'),
    },
    {
      label: 'Ide Konten',
      desc: 'Harian & rencana 30 hari',
      icon: Lightbulb,
      onClick: () => openStudioWithTool('ideas'),
    },
    {
      label: 'Script Video',
      desc: 'Scene-by-scene siap rekam',
      icon: Video,
      onClick: () => openStudioWithTool('video-script'),
    },
    {
      label: 'Hook Video',
      desc: 'Pembuka 3 detik pertama',
      icon: Zap,
      onClick: () => openStudioWithTool('hooks'),
    },
    {
      label: 'Buat Promo',
      desc: 'Bundling & flash sale aman',
      icon: Percent,
      onClick: () => openStudioWithTool('promo'),
    },
    {
      label: 'Content Calendar',
      desc: `${calendarItems.length} konten terjadwal`,
      icon: Calendar,
      onClick: () => setActiveNav('calendar'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#0C7D9B]">
            {selectedBusiness ? `${selectedBusiness.businessName} · ${selectedBusiness.businessCategory}` : 'Workspace Aktif'}
          </p>
          <h1 className="text-2xl font-bold text-[#1B2230] tracking-tight">
            {greeting}, {displayName}
          </h1>
          <p className="text-sm text-[#5A667A]">
            Siap membuat konten yang menarik untuk bisnismu hari ini?
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => openStudioWithTool('ideas')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1B2230] bg-white border border-[#DCE3EC] hover:bg-[#F4F7FA] rounded-lg transition-colors whitespace-nowrap"
          >
            <Lightbulb className="w-4 h-4 text-[#0C7D9B]" />
            Generate Ide Konten
          </button>
          <button
            type="button"
            onClick={() => openStudioWithTool('caption')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Buat Konten Baru
          </button>
        </div>
      </section>

      {/* Setup Banner if Business or Product missing */}
      {(!selectedBusiness || !selectedProduct) && (
        <section className="bg-[#E6F6FA] border border-[#0C7D9B]/20 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[#1B2230]">
              Lengkapi {!selectedBusiness ? 'Profil Bisnis' : 'Katalog Produk'} Anda
            </h2>
            <p className="text-xs text-[#5A667A]">
              Data bisnis dan produk membuat hasil AI jauh lebih akurat, natural, dan sesuai harga asli.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('brand-products')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Atur Brand & Produk
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Channel Reference & Official Platform Integrations Banner */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center shrink-0">
            <Share2 className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[#1B2230]">
              Analisis Channel YouTube &amp; Instagram ({channels.length} Channel Referensi)
            </h2>
            <p className="text-xs text-[#5A667A]">
              Analisis niche, topik video, gaya bahasa, dan slide carousel Instagram dari URL atau pantau metrik langsung lewat YouTube Data API v3 &amp; Instagram Graph API.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveNav('integrations')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B2230] bg-[#F4F7FA] hover:bg-slate-200/70 border border-[#DCE3EC] rounded-lg transition-colors whitespace-nowrap"
          >
            Integrasi Platform
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('channels')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors whitespace-nowrap"
          >
            Kelola Analisis Channel
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A667A]">Total Konten Dibuat</p>
          <p className="text-2xl font-bold text-[#1B2230] mt-2 tabular-nums">{stats.totalGenerations}</p>
          <p className="text-xs text-[#5A667A] mt-1">Riwayat generasi AI</p>
        </div>
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A667A]">Konten Disimpan</p>
          <p className="text-2xl font-bold text-[#1B2230] mt-2 tabular-nums">{stats.totalSaved}</p>
          <p className="text-xs text-[#5A667A] mt-1">Tersimpan di folder</p>
        </div>
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A667A]">Sesi Ide Konten</p>
          <p className="text-2xl font-bold text-[#1B2230] mt-2 tabular-nums">{stats.ideaCount}</p>
          <p className="text-xs text-[#5A667A] mt-1">Ide harian & rencana</p>
        </div>
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5">
          <p className="text-xs font-medium text-[#5A667A]">Konten Bulan Ini</p>
          <p className="text-2xl font-bold text-[#1B2230] mt-2 tabular-nums">{stats.thisMonthCount}</p>
          <p className="text-xs text-[#5A667A] mt-1">Aktivitas bulan berjalan</p>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#1B2230]">Aksi Cepat</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.label}
                type="button"
                onClick={qa.onClick}
                className="text-left bg-white border border-[#DCE3EC] hover:border-[#0C7D9B] rounded-xl p-4 transition-colors group"
              >
                <div className="w-8 h-8 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center mb-3">
                  <Icon className="w-4 h-4" />
                </div>
                <p className="text-sm font-semibold text-[#1B2230] group-hover:text-[#09647D]">{qa.label}</p>
                <p className="text-xs text-[#5A667A] mt-0.5">{qa.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Activity Chart & Today's Idea */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Content Activity Chart */}
        <div className="lg:col-span-8 bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1B2230]">Aktivitas Pembuatan Konten</h2>
              <p className="text-xs text-[#5A667A] mt-0.5">
                Jumlah materi yang dihasilkan dari akun Anda berdasarkan waktu.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
              {([7, 30, 90] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setActivityDays(days)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activityDays === days
                      ? 'bg-white text-[#1B2230] shadow-xs border border-[#DCE3EC]'
                      : 'text-[#5A667A] hover:text-[#1B2230]'
                  }`}
                >
                  {days} hari
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-[240px]">
            {generations.length === 0 ? (
              <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-[#DCE3EC] rounded-lg p-6">
                <p className="text-sm font-medium text-[#1B2230]">Belum ada aktivitas generasi AI</p>
                <p className="text-xs text-[#5A667A] mt-1 max-w-sm">
                  Grafik ini akan menampilkan aktivitas nyata setiap kali Anda membuat ide, caption, atau skrip video.
                </p>
                <button
                  type="button"
                  onClick={() => openStudioWithTool('caption')}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors"
                >
                  Buat Konten Pertama
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={activityData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="marketScaleArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0C7D9B" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0C7D9B" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCE3EC" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5A667A' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5A667A' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #DCE3EC',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [`${val ?? 0} konten`, 'Total']}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#0C7D9B"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#marketScaleArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Today's Content Idea */}
        <div className="lg:col-span-4 bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#5A667A]">
              <span className="font-semibold text-[#0C7D9B]">Ide Konten Hari Ini</span>
              <span>{selectedBusiness?.primaryPlatform || 'Instagram / TikTok'}</span>
            </div>
            <h3 className="text-base font-bold text-[#1B2230] leading-snug">
              Tunjukkan sisi paling menarik dari {subjectName} dalam 15 detik
            </h3>
            <p className="text-xs text-[#5A667A] leading-relaxed">
              {selectedProduct?.usp
                ? `Soroti keunggulan "${selectedProduct.usp}" dengan pembuka pertanyaan yang relevan bagi ${
                    selectedProduct.targetAudience || selectedBusiness?.targetAudience || 'calon pelanggan'
                  }.`
                : 'Mulai dengan masalah sehari-hari calon pembeli, lalu perkenalkan produk Anda sebagai solusi praktisnya.'}
            </p>
          </div>

          <div className="pt-3 border-t border-[#DCE3EC] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                openStudioWithTool('video-script', {
                  promptHint: `Tunjukkan keunggulan ${subjectName} dalam 15 detik`,
                  title: `Video 15 Detik ${subjectName}`,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors"
            >
              Buat Script Video Sekarang
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Official YouTube Data API v3 & Instagram Graph API Dashboard Analytics */}
      <SocialAnalyticsSection />

      {/* Content Inspiration */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#1B2230]">Inspirasi Konten Berdasarkan Kategori</h2>
            <p className="text-xs text-[#5A667A] mt-0.5">
              Pilih sudut pandang untuk langsung dibuka di AI Content Studio.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {INSPIRATION_CATEGORIES.map((item) => {
            const generatedTitle = item.titleTemplate(subjectName);
            return (
              <div
                key={item.category}
                className="bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#0C7D9B]">{item.category}</p>
                  <h3 className="text-sm font-semibold text-[#1B2230] leading-snug">{generatedTitle}</h3>
                  <p className="text-xs text-[#5A667A] leading-relaxed">{item.hint}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openStudioWithTool(item.tool, {
                      title: generatedTitle,
                      promptHint: `${item.category}: ${generatedTitle}. ${item.hint}`,
                      pillar: item.category,
                    })
                  }
                  className="inline-flex items-center justify-between w-full px-3 py-2 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] hover:bg-[#E6F6FA] hover:text-[#09647D] border border-[#DCE3EC] rounded-lg transition-colors"
                >
                  <span>Buat Konten</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
