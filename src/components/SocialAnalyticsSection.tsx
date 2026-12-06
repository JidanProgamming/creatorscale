import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ExternalLink,
  Filter,
  Loader2,
  PlugZap,
  RefreshCw,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import {
  fetchIntegrationsStatus,
  syncInstagramAnalytics,
  syncYouTubeAnalytics,
} from '../lib/apiClient';
import { saveInstagramAnalytics, saveYouTubeAnalytics } from '../services/dataService';
import {
  InstagramMediaItem,
  PlatformIntegrationStatusSummary,
  YouTubeVideoItem,
} from '../types/marketscale';

type PlatformFilter = 'all' | 'youtube' | 'instagram';
type DateRangeFilter = 7 | 30 | 90 | 'all';
type YouTubeListTab = 'top' | 'latest' | 'shorts';
type InstagramListTab = 'top' | 'latest';

function formatMetric(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/A';
  }
  return value.toLocaleString('id-ID');
}

function formatDateId(isoString?: string): string {
  if (!isoString) return 'N/A';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return 'N/A';
  return new Date(parsed).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isWithinDateRange(isoString: string | undefined, range: DateRangeFilter): boolean {
  if (range === 'all') return true;
  if (!isoString) return false;
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return false;
  const cutoff = Date.now() - range * 24 * 60 * 60 * 1000;
  return parsed >= cutoff;
}

function truncateLabel(text: string, maxLen = 20): string {
  const clean = (text || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function SocialAnalyticsSection() {
  const {
    user,
    youtubeAnalytics,
    instagramAnalytics,
    setActiveNav,
    notify,
  } = useMarketScale();

  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>(30);
  const [ytListTab, setYtListTab] = useState<YouTubeListTab>('top');
  const [igListTab, setIgListTab] = useState<InstagramListTab>('top');

  const [statusSummary, setStatusSummary] = useState<PlatformIntegrationStatusSummary | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [syncingPlatform, setSyncingPlatform] = useState<'all' | 'youtube' | 'instagram' | null>(null);
  const [syncError, setSyncError] = useState<string>('');

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const summary = await fetchIntegrationsStatus();
      setStatusSummary(summary);
    } catch {
      // Do not block cached dashboard display if status check fails silently
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus, user?.uid]);

  const handleSyncYouTube = async () => {
    if (!user?.uid) return;
    setSyncingPlatform('youtube');
    setSyncError('');
    try {
      const res = await syncYouTubeAnalytics({ maxVideos: 24 });
      await saveYouTubeAnalytics(user.uid, res.analytics);
      setStatusSummary((prev) => (prev ? { ...prev, youtube: res.integration } : prev));
      notify(`Analitik YouTube (${res.analytics.channel.channelName}) diperbarui.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan data YouTube.';
      setSyncError(msg);
      notify(msg, 'error');
    } finally {
      setSyncingPlatform(null);
    }
  };

  const handleSyncInstagram = async () => {
    if (!user?.uid) return;
    setSyncingPlatform('instagram');
    setSyncError('');
    try {
      const res = await syncInstagramAnalytics({ days: dateRange === 'all' ? 30 : Math.min(dateRange, 30) });
      await saveInstagramAnalytics(user.uid, res.analytics);
      setStatusSummary((prev) => (prev ? { ...prev, instagram: res.integration } : prev));
      notify(
        `Analitik Instagram (@${res.analytics.profile.username || res.analytics.profile.userId}) diperbarui.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan data Instagram.';
      setSyncError(msg);
      notify(msg, 'error');
    } finally {
      setSyncingPlatform(null);
    }
  };

  const handleSyncVisiblePlatforms = async () => {
    if (!user?.uid) return;
    const ytReady = Boolean(statusSummary?.youtube.configured);
    const igReady = Boolean(statusSummary?.instagram.configured);

    if (platformFilter === 'youtube') {
      await handleSyncYouTube();
      return;
    }
    if (platformFilter === 'instagram') {
      await handleSyncInstagram();
      return;
    }

    if (!ytReady && !igReady) {
      setActiveNav('integrations');
      return;
    }

    setSyncingPlatform('all');
    setSyncError('');
    const errors: string[] = [];

    if (ytReady) {
      try {
        const res = await syncYouTubeAnalytics({ maxVideos: 24 });
        await saveYouTubeAnalytics(user.uid, res.analytics);
        setStatusSummary((prev) => (prev ? { ...prev, youtube: res.integration } : prev));
      } catch (err) {
        errors.push(`YouTube: ${err instanceof Error ? err.message : 'Gagal sinkronisasi'}`);
      }
    }

    if (igReady) {
      try {
        const res = await syncInstagramAnalytics({ days: dateRange === 'all' ? 30 : Math.min(dateRange, 30) });
        await saveInstagramAnalytics(user.uid, res.analytics);
        setStatusSummary((prev) => (prev ? { ...prev, instagram: res.integration } : prev));
      } catch (err) {
        errors.push(`Instagram: ${err instanceof Error ? err.message : 'Gagal sinkronisasi'}`);
      }
    }

    if (errors.length > 0) {
      const combined = errors.join(' | ');
      setSyncError(combined);
      notify(combined, 'error');
    } else {
      notify('Seluruh data YouTube & Instagram berhasil disinkronkan.', 'success');
    }

    setSyncingPlatform(null);
  };

  // Filtered YouTube datasets
  const filteredYouTubeVideos = useMemo<YouTubeVideoItem[]>(() => {
    if (!youtubeAnalytics?.videos) return [];
    return youtubeAnalytics.videos.filter((v) => isWithinDateRange(v.publishedAt, dateRange));
  }, [youtubeAnalytics, dateRange]);

  const filteredYouTubeShorts = useMemo<YouTubeVideoItem[]>(() => {
    if (!youtubeAnalytics?.shorts) return [];
    return youtubeAnalytics.shorts.filter((v) => isWithinDateRange(v.publishedAt, dateRange));
  }, [youtubeAnalytics, dateRange]);

  const displayedYouTubeRows = useMemo<YouTubeVideoItem[]>(() => {
    if (ytListTab === 'shorts') {
      return [...filteredYouTubeShorts].sort((a, b) => (b.viewCount ?? -1) - (a.viewCount ?? -1));
    }
    if (ytListTab === 'latest') {
      return [...filteredYouTubeVideos].sort(
        (a, b) => Date.parse(b.publishedAt || '0') - Date.parse(a.publishedAt || '0')
      );
    }
    return [...filteredYouTubeVideos].sort((a, b) => (b.viewCount ?? -1) - (a.viewCount ?? -1));
  }, [filteredYouTubeVideos, filteredYouTubeShorts, ytListTab]);

  const youtubeSnapshotSeries = useMemo(() => {
    const snaps = youtubeAnalytics?.snapshots || [];
    return snaps
      .filter((s) => isWithinDateRange(s.timestamp, dateRange))
      .map((s) => ({
        label: s.dateLabel,
        views: s.viewCount ?? 0,
        subscribers: s.subscriberCount ?? 0,
        avgViews: s.averageViews ?? 0,
      }));
  }, [youtubeAnalytics, dateRange]);

  const youtubeBarSeries = useMemo(() => {
    return [...filteredYouTubeVideos]
      .sort((a, b) => (b.viewCount ?? -1) - (a.viewCount ?? -1))
      .slice(0, 8)
      .map((v) => ({
        name: truncateLabel(v.title, 18),
        fullTitle: v.title,
        views: v.viewCount ?? 0,
        likes: v.likeCount ?? 0,
      }));
  }, [filteredYouTubeVideos]);

  // Filtered Instagram datasets
  const filteredInstagramPosts = useMemo<InstagramMediaItem[]>(() => {
    if (!instagramAnalytics?.posts) return [];
    return instagramAnalytics.posts.filter((p) => isWithinDateRange(p.timestamp, dateRange));
  }, [instagramAnalytics, dateRange]);

  const displayedInstagramRows = useMemo<InstagramMediaItem[]>(() => {
    if (igListTab === 'latest') {
      return [...filteredInstagramPosts].sort(
        (a, b) => Date.parse(b.timestamp || '0') - Date.parse(a.timestamp || '0')
      );
    }
    return [...filteredInstagramPosts].sort((a, b) => {
      const scoreB = b.engagementCount ?? (b.likeCount ?? 0) + (b.commentsCount ?? 0);
      const scoreA = a.engagementCount ?? (a.likeCount ?? 0) + (a.commentsCount ?? 0);
      return scoreB - scoreA;
    });
  }, [filteredInstagramPosts, igListTab]);

  const instagramLineSeries = useMemo(() => {
    const daily = (instagramAnalytics?.dailyTrend || []).filter((pt) =>
      isWithinDateRange(pt.date, dateRange)
    );
    if (daily.length > 0) {
      return daily.map((pt) => ({
        label: pt.label,
        reach: pt.reach ?? 0,
        followers: pt.followers ?? 0,
      }));
    }
    return (instagramAnalytics?.snapshots || [])
      .filter((s) => isWithinDateRange(s.timestamp, dateRange))
      .map((s) => ({
        label: s.dateLabel,
        reach: s.reach ?? 0,
        followers: s.followersCount ?? 0,
      }));
  }, [instagramAnalytics, dateRange]);

  const instagramBarSeries = useMemo(() => {
    return [...filteredInstagramPosts]
      .sort((a, b) => (b.engagementCount ?? 0) - (a.engagementCount ?? 0))
      .slice(0, 8)
      .map((p, idx) => ({
        name: truncateLabel(p.caption || `Post #${idx + 1}`, 16),
        likes: p.likeCount ?? 0,
        comments: p.commentsCount ?? 0,
      }));
  }, [filteredInstagramPosts]);

  const showYouTube = platformFilter === 'all' || platformFilter === 'youtube';
  const showInstagram = platformFilter === 'all' || platformFilter === 'instagram';

  const ytConnected = statusSummary?.youtube.status === 'connected';
  const igConnected = statusSummary?.instagram.status === 'connected';

  return (
    <section className="space-y-5">
      {/* Section Header + Platform & Date Filters */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-[#1B2230]">
              Analitik Performa YouTube &amp; Instagram
            </h2>
            <span
              className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                ytConnected
                  ? 'bg-emerald-50 text-[#059669]'
                  : 'bg-[#F4F7FA] text-[#5A667A]'
              }`}
            >
              YouTube: {ytConnected ? 'Connected' : statusSummary?.youtube.status === 'error' ? 'Error' : 'Disconnected'}
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                igConnected
                  ? 'bg-emerald-50 text-[#059669]'
                  : 'bg-[#F4F7FA] text-[#5A667A]'
              }`}
            >
              Instagram: {igConnected ? 'Connected' : statusSummary?.instagram.status === 'error' ? 'Error' : 'Disconnected'}
            </span>
          </div>
          <p className="text-xs text-[#5A667A]">
            Data resmi diambil langsung melalui YouTube Data API v3 dan Instagram Graph API tanpa perantara pihak ketiga. Metrik yang tidak tersedia dari API ditampilkan sebagai N/A.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Platform Filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
            <Filter className="w-3.5 h-3.5 text-[#5A667A] ml-1.5 mr-0.5" />
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'youtube', label: 'YouTube' },
                { id: 'instagram', label: 'Instagram' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPlatformFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  platformFilter === opt.id
                    ? 'bg-white text-[#1B2230] shadow-xs border border-[#DCE3EC]'
                    : 'text-[#5A667A] hover:text-[#1B2230]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Date Filter */}
          <select
            aria-label="Filter rentang tanggal analitik"
            value={String(dateRange)}
            onChange={(e) => {
              const v = e.target.value;
              setDateRange(v === 'all' ? 'all' : (Number(v) as 7 | 30 | 90));
            }}
            className="px-3 py-1.5 text-xs font-medium bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg text-[#1B2230] focus:outline-none focus:border-[#0C7D9B]"
          >
            <option value="7">7 Hari Terakhir</option>
            <option value="30">30 Hari Terakhir</option>
            <option value="90">90 Hari Terakhir</option>
            <option value="all">Semua Waktu</option>
          </select>

          <button
            type="button"
            disabled={syncingPlatform !== null || loadingStatus}
            onClick={() => void handleSyncVisiblePlatforms()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60"
          >
            {syncingPlatform !== null ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {syncingPlatform !== null ? 'Menyinkronkan...' : 'Sinkronkan Data'}
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('integrations')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#09647D] bg-[#E6F6FA] hover:bg-[#D2EEF6] rounded-lg transition-colors"
          >
            <PlugZap className="w-3.5 h-3.5" />
            Integrasi Platform
          </button>
        </div>
      </div>

      {/* Sync Error Banner with Retry */}
      {syncError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Sinkronisasi API Gagal</p>
              <p className="mt-0.5">{syncError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleSyncVisiblePlatforms()}
              className="px-3 py-1.5 font-semibold bg-white border border-red-300 text-red-700 rounded-lg hover:bg-red-100"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('integrations')}
              className="px-3 py-1.5 font-semibold bg-white border border-red-200 text-[#1B2230] rounded-lg hover:bg-slate-50"
            >
              Periksa Kredensial
            </button>
          </div>
        </div>
      )}

      {/* ==================== YOUTUBE ANALYTICS ==================== */}
      {showYouTube && (
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DCE3EC] pb-4">
            <div className="flex items-center gap-3">
              {youtubeAnalytics?.channel?.avatarUrl ? (
                <img
                  src={youtubeAnalytics.channel.avatarUrl}
                  alt={youtubeAnalytics.channel.channelName}
                  className="w-11 h-11 rounded-full object-cover border border-[#DCE3EC] shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center font-bold text-sm border border-red-100 shrink-0">
                  YT
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[#1B2230]">
                    YouTube Analytics
                    {youtubeAnalytics?.channel?.channelName
                      ? ` · ${youtubeAnalytics.channel.channelName}`
                      : ''}
                  </h3>
                  {youtubeAnalytics?.channel?.handle && (
                    <span className="text-xs font-mono text-[#09647D]">
                      {youtubeAnalytics.channel.handle}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5A667A] truncate">
                  {youtubeAnalytics
                    ? `Channel ID: ${youtubeAnalytics.channel.channelId} · Dibuat ${formatDateId(
                        youtubeAnalytics.channel.publishedAt
                      )} · Sinkronisasi terakhir ${formatDateId(youtubeAnalytics.syncedAt)}`
                    : 'Hubungkan YouTube Data API v3 di Integrasi Platform untuk memuat statistik channel & video.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {statusSummary?.youtube.configured && (
                <button
                  type="button"
                  disabled={syncingPlatform !== null}
                  onClick={() => void handleSyncYouTube()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#09647D] bg-[#E6F6FA] hover:bg-[#D2EEF6] rounded-lg disabled:opacity-60"
                >
                  {syncingPlatform === 'youtube' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Sinkronkan YouTube
                </button>
              )}
            </div>
          </div>

          {!youtubeAnalytics ? (
            <div className="border border-dashed border-[#DCE3EC] rounded-xl p-8 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#1B2230]">
                Belum Ada Data Analitik YouTube Tersimpan
              </p>
              <p className="text-xs text-[#5A667A] max-w-md mx-auto">
                {statusSummary?.youtube.configured
                  ? 'API Key YouTube sudah aktif. Klik tombol "Sinkronkan YouTube" di atas untuk mengambil data channel, video, dan Shorts terbaru.'
                  : 'Tambahkan YOUTUBE_API_KEY dan Channel ID di halaman Integrasi Platform untuk mulai menampilkan data real-time dari YouTube.'}
              </p>
              <div className="pt-1 flex justify-center gap-2">
                {statusSummary?.youtube.configured ? (
                  <button
                    type="button"
                    disabled={syncingPlatform !== null}
                    onClick={() => void handleSyncYouTube()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
                  >
                    Tarik Data YouTube Sekarang
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveNav('integrations')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
                  >
                    Hubungkan YouTube Data API
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* YouTube 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Subscribers</p>
                  <p className="text-xl font-bold text-[#1B2230] mt-1.5 tabular-nums">
                    {youtubeAnalytics.channel.hiddenSubscriberCount
                      ? 'N/A'
                      : formatMetric(youtubeAnalytics.channel.subscriberCount)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">
                    {youtubeAnalytics.channel.hiddenSubscriberCount
                      ? 'Disembunyikan pemilik channel'
                      : 'Data resmi channel'}
                  </p>
                </div>

                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Views</p>
                  <p className="text-xl font-bold text-[#1B2230] mt-1.5 tabular-nums">
                    {formatMetric(youtubeAnalytics.channel.viewCount)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">Akumulasi tayangan channel</p>
                </div>

                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Videos</p>
                  <p className="text-xl font-bold text-[#1B2230] mt-1.5 tabular-nums">
                    {formatMetric(youtubeAnalytics.channel.videoCount)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">
                    {filteredYouTubeShorts.length} Shorts terdeteksi pada rentang filter
                  </p>
                </div>

                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Average Views</p>
                  <p className="text-xl font-bold text-[#09647D] mt-1.5 tabular-nums">
                    {formatMetric(youtubeAnalytics.averageViews)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">
                    Rata-rata per video ({youtubeAnalytics.videos.length} sampel)
                  </p>
                </div>
              </div>

              {/* YouTube Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* LineChart: Historical Snapshots */}
                <div className="border border-[#DCE3EC] rounded-xl p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#1B2230]">
                      Perkembangan Performa Historis Channel
                    </h4>
                    <p className="text-[11px] text-[#5A667A]">
                      Tercatat otomatis setiap kali sinkronisasi dijalankan ({youtubeSnapshotSeries.length} titik data).
                    </p>
                  </div>
                  <div className="h-[230px]">
                    {youtubeSnapshotSeries.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-[#5A667A] border border-dashed border-[#DCE3EC] rounded-lg p-4 text-center">
                        Belum ada snapshot historis pada rentang waktu ini.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={230}>
                        <LineChart data={youtubeSnapshotSeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#DCE3EC" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5A667A' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#5A667A' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #DCE3EC',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Line
                            type="monotone"
                            dataKey="subscribers"
                            name="Subscribers"
                            stroke="#0C7D9B"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="avgViews"
                            name="Avg Views"
                            stroke="#059669"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* BarChart: Top Performing Video Comparison */}
                <div className="border border-[#DCE3EC] rounded-xl p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#1B2230]">
                      Perbandingan Performa Video Teratas
                    </h4>
                    <p className="text-[11px] text-[#5A667A]">
                      Perbandingan Views &amp; Likes video dalam rentang tanggal terpilih.
                    </p>
                  </div>
                  <div className="h-[230px]">
                    {youtubeBarSeries.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-[#5A667A] border border-dashed border-[#DCE3EC] rounded-lg p-4 text-center">
                        Tidak ada video yang diterbitkan pada rentang filter tanggal ini.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={230}>
                        <BarChart data={youtubeBarSeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#DCE3EC" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#5A667A' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#5A667A' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #DCE3EC',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="views" name="Views" fill="#0C7D9B" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="likes" name="Likes" fill="#3BC2DF" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              {/* YouTube Videos & Shorts Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg p-1">
                    {(
                      [
                        { id: 'top', label: `Top Performing Videos (${filteredYouTubeVideos.length})` },
                        { id: 'latest', label: 'Latest Videos' },
                        { id: 'shorts', label: `YouTube Shorts (${filteredYouTubeShorts.length})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setYtListTab(tab.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          ytListTab === tab.id
                            ? 'bg-white text-[#1B2230] shadow-xs border border-[#DCE3EC]'
                            : 'text-[#5A667A] hover:text-[#1B2230]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {displayedYouTubeRows.length === 0 ? (
                  <div className="border border-dashed border-[#DCE3EC] rounded-xl p-6 text-center text-xs text-[#5A667A]">
                    Tidak ada {ytListTab === 'shorts' ? 'YouTube Shorts' : 'video'} yang cocok dengan filter rentang tanggal.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#DCE3EC] rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F4F7FA] border-b border-[#DCE3EC] text-[#5A667A]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Video</th>
                          <th className="px-3.5 py-2.5 font-semibold">Format</th>
                          <th className="px-3.5 py-2.5 font-semibold">Durasi</th>
                          <th className="px-3.5 py-2.5 font-semibold">Tanggal</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Views</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Likes</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Komentar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE3EC]">
                        {displayedYouTubeRows.slice(0, 15).map((vid) => (
                          <tr key={vid.videoId} className="hover:bg-[#F4F7FA]/60">
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-3 min-w-[220px]">
                                {vid.thumbnailUrl && (
                                  <img
                                    src={vid.thumbnailUrl}
                                    alt={vid.title}
                                    className="w-16 h-9 rounded object-cover border border-[#DCE3EC] shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <a
                                    href={vid.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-[#1B2230] hover:text-[#0C7D9B] inline-flex items-center gap-1 line-clamp-2"
                                  >
                                    <span>{vid.title}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap" title={vid.shortClassificationNote}>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                                  vid.isShort
                                    ? 'bg-red-50 text-red-700'
                                    : 'bg-[#E6F6FA] text-[#09647D]'
                                }`}
                              >
                                {vid.isShort ? 'Shorts' : 'Video'}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[#5A667A] whitespace-nowrap">
                              {vid.durationFormatted || 'N/A'}
                            </td>
                            <td className="px-3.5 py-2.5 text-[#5A667A] whitespace-nowrap">
                              {formatDateId(vid.publishedAt)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-[#1B2230]">
                              {formatMetric(vid.viewCount)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#5A667A]">
                              {formatMetric(vid.likeCount)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#5A667A]">
                              {formatMetric(vid.commentCount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== INSTAGRAM ANALYTICS ==================== */}
      {showInstagram && (
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DCE3EC] pb-4">
            <div className="flex items-center gap-3">
              {instagramAnalytics?.profile?.profilePictureUrl ? (
                <img
                  src={instagramAnalytics.profile.profilePictureUrl}
                  alt={instagramAnalytics.profile.username || 'Instagram'}
                  className="w-11 h-11 rounded-full object-cover border border-[#DCE3EC] shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-pink-50 text-pink-600 flex items-center justify-center font-bold text-sm border border-pink-100 shrink-0">
                  IG
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[#1B2230]">
                    Instagram Analytics
                    {instagramAnalytics?.profile?.username
                      ? ` · @${instagramAnalytics.profile.username}`
                      : ''}
                  </h3>
                  {instagramAnalytics?.profile?.name && (
                    <span className="text-xs text-[#5A667A]">{instagramAnalytics.profile.name}</span>
                  )}
                </div>
                <p className="text-xs text-[#5A667A] truncate">
                  {instagramAnalytics
                    ? `User ID: ${instagramAnalytics.profile.userId} · Mengikuti: ${formatMetric(
                        instagramAnalytics.profile.followsCount
                      )} · Sinkronisasi terakhir ${formatDateId(instagramAnalytics.syncedAt)}`
                    : 'Hubungkan Instagram Graph API di Integrasi Platform untuk memuat followers, posts, reach, dan engagement.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {statusSummary?.instagram.configured && (
                <button
                  type="button"
                  disabled={syncingPlatform !== null}
                  onClick={() => void handleSyncInstagram()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#09647D] bg-[#E6F6FA] hover:bg-[#D2EEF6] rounded-lg disabled:opacity-60"
                >
                  {syncingPlatform === 'instagram' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Sinkronkan Instagram
                </button>
              )}
            </div>
          </div>

          {!instagramAnalytics ? (
            <div className="border border-dashed border-[#DCE3EC] rounded-xl p-8 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#1B2230]">
                Belum Ada Data Analitik Instagram Tersimpan
              </p>
              <p className="text-xs text-[#5A667A] max-w-md mx-auto">
                {statusSummary?.instagram.configured
                  ? 'Kredensial Instagram Graph API sudah aktif. Klik "Sinkronkan Instagram" di atas untuk menarik profil, postingan, dan metrik insights akun Anda.'
                  : 'Tambahkan INSTAGRAM_ACCESS_TOKEN dan INSTAGRAM_USER_ID di halaman Integrasi Platform untuk mulai memantau performa Instagram.'}
              </p>
              <div className="pt-1 flex justify-center gap-2">
                {statusSummary?.instagram.configured ? (
                  <button
                    type="button"
                    disabled={syncingPlatform !== null}
                    onClick={() => void handleSyncInstagram()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
                  >
                    Tarik Data Instagram Sekarang
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveNav('integrations')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
                  >
                    Hubungkan Instagram Graph API
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Instagram 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Followers</p>
                  <p className="text-xl font-bold text-[#1B2230] mt-1.5 tabular-nums">
                    {formatMetric(instagramAnalytics.profile.followersCount)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">Pengikut akun saat ini</p>
                </div>

                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Posts</p>
                  <p className="text-xl font-bold text-[#1B2230] mt-1.5 tabular-nums">
                    {formatMetric(instagramAnalytics.profile.mediaCount)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">
                    {filteredInstagramPosts.length} postingan pada rentang filter
                  </p>
                </div>

                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Reach</p>
                  <p className="text-xl font-bold text-[#1B2230] mt-1.5 tabular-nums">
                    {formatMetric(instagramAnalytics.insights.reach)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">
                    Impressions: {formatMetric(instagramAnalytics.insights.impressions)}
                  </p>
                </div>

                <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl">
                  <p className="text-xs font-medium text-[#5A667A]">Total Engagement</p>
                  <p className="text-xl font-bold text-[#09647D] mt-1.5 tabular-nums">
                    {formatMetric(instagramAnalytics.insights.engagement)}
                  </p>
                  <p className="text-[11px] text-[#5A667A] mt-0.5">
                    Profile Views: {formatMetric(instagramAnalytics.insights.profileViews)} · Accounts Engaged:{' '}
                    {formatMetric(instagramAnalytics.insights.accountsEngaged)}
                  </p>
                </div>
              </div>

              {instagramAnalytics.insights.unavailableNotes.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 text-[11px] text-amber-900">
                  Catatan Insights Graph API: {instagramAnalytics.insights.unavailableNotes.join(' ')}
                </div>
              )}

              {/* Instagram Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* LineChart: Daily Reach & Follower Trend */}
                <div className="border border-[#DCE3EC] rounded-xl p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#1B2230]">
                      Tren Reach &amp; Followers Instagram
                    </h4>
                    <p className="text-[11px] text-[#5A667A]">
                      Menampilkan tren harian dari Graph API Insights atau riwayat sinkronisasi.
                    </p>
                  </div>
                  <div className="h-[230px]">
                    {instagramLineSeries.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-[#5A667A] border border-dashed border-[#DCE3EC] rounded-lg p-4 text-center">
                        Data tren harian belum tersedia (memerlukan izin instagram_manage_insights).
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={230}>
                        <LineChart data={instagramLineSeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#DCE3EC" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5A667A' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#5A667A' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #DCE3EC',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Line
                            type="monotone"
                            dataKey="reach"
                            name="Reach"
                            stroke="#0C7D9B"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="followers"
                            name="Followers"
                            stroke="#E11D48"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* BarChart: Top Posts Comparison */}
                <div className="border border-[#DCE3EC] rounded-xl p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#1B2230]">
                      Perbandingan Interaksi Postingan Teratas
                    </h4>
                    <p className="text-[11px] text-[#5A667A]">
                      Perbandingan Likes &amp; Komentar postingan dalam rentang filter tanggal.
                    </p>
                  </div>
                  <div className="h-[230px]">
                    {instagramBarSeries.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-[#5A667A] border border-dashed border-[#DCE3EC] rounded-lg p-4 text-center">
                        Tidak ada postingan Instagram pada rentang filter tanggal ini.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={230}>
                        <BarChart data={instagramBarSeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#DCE3EC" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#5A667A' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#5A667A' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #DCE3EC',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="likes" name="Likes" fill="#0C7D9B" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="comments" name="Komentar" fill="#3BC2DF" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              {/* Instagram Posts Table */}
              <div className="space-y-3">
                <div className="inline-flex bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg p-1">
                  {(
                    [
                      { id: 'top', label: `Top Performing Posts (${filteredInstagramPosts.length})` },
                      { id: 'latest', label: 'Latest Posts' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setIgListTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        igListTab === tab.id
                          ? 'bg-white text-[#1B2230] shadow-xs border border-[#DCE3EC]'
                          : 'text-[#5A667A] hover:text-[#1B2230]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {displayedInstagramRows.length === 0 ? (
                  <div className="border border-dashed border-[#DCE3EC] rounded-xl p-6 text-center text-xs text-[#5A667A]">
                    Tidak ada postingan Instagram yang cocok dengan filter rentang tanggal.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#DCE3EC] rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F4F7FA] border-b border-[#DCE3EC] text-[#5A667A]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Postingan</th>
                          <th className="px-3.5 py-2.5 font-semibold">Tipe Media</th>
                          <th className="px-3.5 py-2.5 font-semibold">Tanggal</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Likes</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Komentar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE3EC]">
                        {displayedInstagramRows.slice(0, 15).map((post) => {
                          const preview = post.thumbnailUrl || post.mediaUrl;
                          return (
                            <tr key={post.mediaId} className="hover:bg-[#F4F7FA]/60">
                              <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-3 min-w-[230px]">
                                  {preview && (
                                    <img
                                      src={preview}
                                      alt="Instagram media"
                                      className="w-11 h-11 rounded object-cover border border-[#DCE3EC] shrink-0"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-[#1B2230] font-medium line-clamp-2">
                                      {post.caption || '(Tanpa caption)'}
                                    </p>
                                    {post.permalink && (
                                      <a
                                        href={post.permalink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[11px] text-[#0C7D9B] hover:underline inline-flex items-center gap-1 mt-0.5"
                                      >
                                        Buka Postingan
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5 whitespace-nowrap">
                                <span className="px-2 py-0.5 text-[11px] font-semibold bg-pink-50 text-pink-700 rounded">
                                  {post.mediaType || 'POST'}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-[#5A667A] whitespace-nowrap">
                                {formatDateId(post.timestamp)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-[#1B2230]">
                                {formatMetric(post.likeCount)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#5A667A]">
                                {formatMetric(post.commentsCount)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
