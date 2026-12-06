import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import {
  disconnectInstagramIntegration,
  disconnectYouTubeIntegration,
  fetchIntegrationsStatus,
  IntegrationApiError,
  saveInstagramConfig,
  saveYouTubeConfig,
  syncInstagramAnalytics,
  syncYouTubeAnalytics,
  testInstagramConnection,
  testYouTubeConnection,
} from '../lib/apiClient';
import { saveInstagramAnalytics, saveYouTubeAnalytics } from '../services/dataService';
import {
  InstagramIntegrationStatus,
  IntegrationConnectionStatus,
  YouTubeIntegrationStatus,
} from '../types/marketscale';

function YouTubeOfficialLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#FF0000"
        d="M23.498 6.186a2.999 2.999 0 0 0-2.112-2.123C19.524 3.5 12 3.5 12 3.5s-7.524 0-9.386.563A2.999 2.999 0 0 0 .502 6.186C0 8.06 0 12 0 12s0 3.94.502 5.814a2.999 2.999 0 0 0 2.112 2.123C4.476 20.5 12 20.5 12 20.5s7.524 0 9.386-.563a2.999 2.999 0 0 0 2.112-2.123C24 15.94 24 12 24 12s0-3.94-.502-5.814z"
      />
      <path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

function InstagramOfficialLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="igGradIntegration" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FD5949" />
          <stop offset="50%" stopColor="#D6249F" />
          <stop offset="100%" stopColor="#285AEB" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#igGradIntegration)" />
      <rect
        x="5.25"
        y="5.25"
        width="13.5"
        height="13.5"
        rx="4"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      <circle cx="12" cy="12" r="3.25" fill="none" stroke="#FFFFFF" strokeWidth="1.75" />
      <circle cx="16.4" cy="7.6" r="1.05" fill="#FFFFFF" />
    </svg>
  );
}

function StatusBadge({ status }: { status: IntegrationConnectionStatus }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 text-[#059669] border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Connected
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-red-50 text-red-700 border border-red-200">
        <AlertCircle className="w-3.5 h-3.5" />
        Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-[#F4F7FA] text-[#5A667A] border border-[#DCE3EC]">
      Disconnected
    </span>
  );
}

function sourceLabel(
  source: YouTubeIntegrationStatus['source'],
  directBrowserMode?: boolean
): string {
  switch (source) {
    case 'user-saved':
      return directBrowserMode
        ? 'Memori Sesi Browser (HTTPS Langsung)'
        : 'Kredensial Server Terenkripsi (Sesi Akun Anda)';
    case 'server-env':
      return 'Environment Variable Server';
    default:
      return directBrowserMode
        ? 'Mode Browser Langsung · Belum Dikonfigurasi'
        : 'Belum Dikonfigurasi';
  }
}

export function IntegrasiPlatformView() {
  const { user, notify, setActiveNav, youtubeAnalytics, instagramAnalytics } = useMarketScale();

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusLoadError, setStatusLoadError] = useState('');

  // YouTube state
  const [ytStatus, setYtStatus] = useState<YouTubeIntegrationStatus>({
    configured: false,
    status: 'disconnected',
    source: 'none',
    channelId: '',
    maskedKeyPreview: '',
    message: 'Memuat status YouTube Data API...',
  });
  const [ytApiKeyInput, setYtApiKeyInput] = useState('');
  const [ytChannelIdInput, setYtChannelIdInput] = useState('');
  const [showYtKey, setShowYtKey] = useState(false);
  const [ytFeedback, setYtFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [ytBusy, setYtBusy] = useState<'save' | 'test' | 'disconnect' | 'sync' | null>(null);

  // Instagram state
  const [igStatus, setIgStatus] = useState<InstagramIntegrationStatus>({
    configured: false,
    status: 'disconnected',
    source: 'none',
    igUserId: '',
    maskedTokenPreview: '',
    message: 'Memuat status Instagram Graph API...',
  });
  const [igTokenInput, setIgTokenInput] = useState('');
  const [igUserIdInput, setIgUserIdInput] = useState('');
  const [showIgToken, setShowIgToken] = useState(false);
  const [igFeedback, setIgFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [igBusy, setIgBusy] = useState<'save' | 'test' | 'disconnect' | 'sync' | null>(null);

  const loadStatuses = useCallback(async () => {
    setLoadingStatus(true);
    setStatusLoadError('');
    try {
      const summary = await fetchIntegrationsStatus();
      setYtStatus(summary.youtube);
      setYtChannelIdInput((prev) => prev || summary.youtube.channelId || '');
      setIgStatus(summary.instagram);
      setIgUserIdInput((prev) => prev || summary.instagram.igUserId || '');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat status integrasi platform.';
      setStatusLoadError(msg);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses, user?.uid]);

  // YouTube handlers
  const handleSaveYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = ytApiKeyInput.trim();
    const cleanChannel = ytChannelIdInput.trim();

    if (!cleanKey && !ytStatus.configured) {
      const msg = 'Masukkan YOUTUBE_API_KEY terlebih dahulu.';
      setYtFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
      return;
    }

    setYtBusy('save');
    setYtFeedback(null);
    try {
      const nextStatus = await saveYouTubeConfig({
        apiKey: cleanKey || undefined,
        channelId: cleanChannel,
      });
      setYtStatus(nextStatus);
      setYtChannelIdInput(nextStatus.channelId);
      setYtApiKeyInput('');
      setShowYtKey(false);
      setYtFeedback({
        type: 'success',
        message: nextStatus.directBrowserMode
          ? 'Konfigurasi YouTube Data API disimpan dalam memori sesi browser (mode HTTPS langsung, key disamarkan).'
          : 'Konfigurasi YouTube Data API disimpan di server dengan aman (key disamarkan).',
      });
      notify('Konfigurasi YouTube berhasil disimpan.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi YouTube.';
      setYtFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setYtBusy(null);
    }
  };

  const handleTestYouTube = async () => {
    const cleanKey = ytApiKeyInput.trim();
    const cleanChannel = ytChannelIdInput.trim();

    if (!cleanKey && !ytStatus.configured) {
      const msg = 'Masukkan YOUTUBE_API_KEY terlebih dahulu untuk menguji koneksi.';
      setYtFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
      return;
    }

    setYtBusy('test');
    setYtFeedback(null);
    try {
      const res = await testYouTubeConnection({
        apiKey: cleanKey || undefined,
        channelId: cleanChannel,
      });
      setYtStatus(res.integration);
      setYtChannelIdInput(res.integration.channelId || cleanChannel);
      setYtApiKeyInput('');
      setShowYtKey(false);
      const previewInfo = res.channelPreview?.channelName
        ? ` Channel terverifikasi: ${res.channelPreview.channelName} (${res.channelPreview.channelId}).`
        : '';
      setYtFeedback({
        type: 'success',
        message: `${res.integration.message}${previewInfo}`,
      });
      notify('Koneksi YouTube Data API v3 berhasil diverifikasi!', 'success');
    } catch (err) {
      if (err instanceof IntegrationApiError && err.integration) {
        setYtStatus(err.integration as YouTubeIntegrationStatus);
      }
      const msg = err instanceof Error ? err.message : 'Uji koneksi YouTube gagal.';
      setYtFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setYtBusy(null);
    }
  };

  const handleSyncYouTube = async () => {
    if (!user?.uid) return;
    setYtBusy('sync');
    setYtFeedback(null);
    try {
      const cleanChannel = ytChannelIdInput.trim() || ytStatus.channelId;
      const res = await syncYouTubeAnalytics({
        channelId: cleanChannel || undefined,
        maxVideos: 24,
      });
      await saveYouTubeAnalytics(user.uid, res.analytics);
      setYtStatus(res.integration);
      setYtChannelIdInput(res.analytics.channel.channelId);
      setYtFeedback({
        type: 'success',
        message: `Data channel "${res.analytics.channel.channelName}" (${res.analytics.videos.length} video, ${res.analytics.shorts.length} Shorts) berhasil disinkronkan ke Dashboard.`,
      });
      notify('Analitik YouTube berhasil disinkronkan ke Dashboard.', 'success');
    } catch (err) {
      if (err instanceof IntegrationApiError && err.integration) {
        setYtStatus(err.integration as YouTubeIntegrationStatus);
      }
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan analitik YouTube.';
      setYtFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setYtBusy(null);
    }
  };

  const handleDisconnectYouTube = async () => {
    setYtBusy('disconnect');
    setYtFeedback(null);
    try {
      const nextStatus = await disconnectYouTubeIntegration();
      setYtStatus(nextStatus);
      setYtApiKeyInput('');
      setYtChannelIdInput('');
      setYtFeedback({
        type: 'info',
        message: 'Integrasi YouTube Data API telah diputuskan dari sesi Anda.',
      });
      notify('Koneksi YouTube diputuskan.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memutuskan integrasi YouTube.';
      setYtFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setYtBusy(null);
    }
  };

  // Instagram handlers
  const handleSaveInstagram = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanToken = igTokenInput.trim();
    const cleanUserId = igUserIdInput.trim();

    if (!cleanToken && !igStatus.configured) {
      const msg = 'Masukkan INSTAGRAM_ACCESS_TOKEN terlebih dahulu.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
      return;
    }
    if (!cleanUserId) {
      const msg = 'INSTAGRAM_USER_ID wajib diisi.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
      return;
    }

    setIgBusy('save');
    setIgFeedback(null);
    try {
      const nextStatus = await saveInstagramConfig({
        accessToken: cleanToken || undefined,
        igUserId: cleanUserId,
      });
      setIgStatus(nextStatus);
      setIgUserIdInput(nextStatus.igUserId);
      setIgTokenInput('');
      setShowIgToken(false);
      setIgFeedback({
        type: 'success',
        message: nextStatus.directBrowserMode
          ? 'Konfigurasi Instagram Graph API disimpan dalam memori sesi browser (mode HTTPS langsung, token disamarkan).'
          : 'Konfigurasi Instagram Graph API disimpan di server dengan aman (token disamarkan).',
      });
      notify('Konfigurasi Instagram berhasil disimpan.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi Instagram.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setIgBusy(null);
    }
  };

  const handleTestInstagram = async () => {
    const cleanToken = igTokenInput.trim();
    const cleanUserId = igUserIdInput.trim();

    if (!cleanToken && !igStatus.configured) {
      const msg = 'Masukkan INSTAGRAM_ACCESS_TOKEN terlebih dahulu untuk menguji koneksi.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
      return;
    }
    if (!cleanUserId && !igStatus.igUserId) {
      const msg = 'Masukkan INSTAGRAM_USER_ID terlebih dahulu.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
      return;
    }

    setIgBusy('test');
    setIgFeedback(null);
    try {
      const res = await testInstagramConnection({
        accessToken: cleanToken || undefined,
        igUserId: cleanUserId || igStatus.igUserId,
      });
      setIgStatus(res.integration);
      setIgUserIdInput(res.integration.igUserId || cleanUserId);
      setIgTokenInput('');
      setShowIgToken(false);
      setIgFeedback({
        type: 'success',
        message: `${res.integration.message}${
          res.profilePreview?.username ? ` Akun: @${res.profilePreview.username}.` : ''
        }`,
      });
      notify('Koneksi Instagram Graph API berhasil diverifikasi!', 'success');
    } catch (err) {
      if (err instanceof IntegrationApiError && err.integration) {
        setIgStatus(err.integration as InstagramIntegrationStatus);
      }
      const msg = err instanceof Error ? err.message : 'Uji koneksi Instagram gagal.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setIgBusy(null);
    }
  };

  const handleSyncInstagram = async () => {
    if (!user?.uid) return;
    setIgBusy('sync');
    setIgFeedback(null);
    try {
      const res = await syncInstagramAnalytics({ days: 30 });
      await saveInstagramAnalytics(user.uid, res.analytics);
      setIgStatus(res.integration);
      setIgUserIdInput(res.analytics.profile.userId);
      setIgFeedback({
        type: 'success',
        message: `Data akun @${res.analytics.profile.username || res.analytics.profile.userId} (${res.analytics.posts.length} postingan) berhasil disinkronkan ke Dashboard.`,
      });
      notify('Analitik Instagram berhasil disinkronkan ke Dashboard.', 'success');
    } catch (err) {
      if (err instanceof IntegrationApiError && err.integration) {
        setIgStatus(err.integration as InstagramIntegrationStatus);
      }
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan analitik Instagram.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setIgBusy(null);
    }
  };

  const handleDisconnectInstagram = async () => {
    setIgBusy('disconnect');
    setIgFeedback(null);
    try {
      const nextStatus = await disconnectInstagramIntegration();
      setIgStatus(nextStatus);
      setIgTokenInput('');
      setIgUserIdInput('');
      setIgFeedback({
        type: 'info',
        message: 'Integrasi Instagram Graph API telah diputuskan dari sesi Anda.',
      });
      notify('Koneksi Instagram diputuskan.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memutuskan integrasi Instagram.';
      setIgFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setIgBusy(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1B2230]">Integrasi Platform</h1>
          <p className="text-sm text-[#5A667A] mt-0.5">
            Hubungkan API resmi YouTube Data API v3 dan Instagram Graph API secara langsung untuk menampilkan metrik channel, video, Shorts, postingan, dan insights di Dashboard.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={loadingStatus}
            onClick={() => void loadStatuses()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1B2230] bg-white hover:bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            Perbarui Status
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('dashboard')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors"
          >
            Lihat Analytics Dashboard
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Security Guarantee Notice */}
      <section className="bg-[#E6F6FA] border border-[#0C7D9B]/25 rounded-xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#0C7D9B] shrink-0 mt-0.5" />
        <div className="text-xs text-[#1B2230] space-y-1">
          <p className="font-semibold">Keamanan Kredensial &amp; Komunikasi API Resmi</p>
          <p className="text-[#5A667A] leading-relaxed">
            {ytStatus.directBrowserMode || igStatus.directBrowserMode ? (
              <>
                Mode browser langsung aktif: permintaan dikirim lewat HTTPS resmi ke YouTube Data API v3 dan Instagram Graph API, sementara API Key &amp; Access Token hanya disimpan di memori sesi aktif (tidak pernah ditulis ke{' '}
                <span className="font-mono">localStorage</span> / <span className="font-mono">IndexedDB</span>) dan otomatis terhapus saat keluar atau halaman dimuat ulang.
              </>
            ) : (
              <>
                Seluruh API Key YouTube dan Access Token Instagram diproses melalui server proxy backend CreatorScale menggunakan HTTPS dan tidak pernah disimpan di browser (
                <span className="font-mono">localStorage</span> / <span className="font-mono">IndexedDB</span>) maupun ditampilkan ulang secara penuh. Hanya data analitik terstruktur yang disimpan per akun Anda.
              </>
            )}
          </p>
        </div>
      </section>

      {/* Server Load Error Banner with Retry */}
      {statusLoadError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Gagal Memeriksa Status Integrasi</p>
              <p className="mt-0.5">{statusLoadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadStatuses()}
            className="px-3 py-1.5 text-xs font-semibold bg-white text-red-700 border border-red-300 rounded-lg hover:bg-red-100 shrink-0 self-start sm:self-center"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Two Official Platform Integration Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Card 1: YouTube Integration */}
        <section className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-[#DCE3EC] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                <YouTubeOfficialLogo className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1B2230]">YouTube Integration</h2>
                <p className="text-xs text-[#5A667A]">YouTube Data API v3 Resmi</p>
              </div>
            </div>
            <StatusBadge status={ytStatus.status} />
          </div>

          {/* Current Masked Server Credential Summary */}
          <div className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#1B2230] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0C7D9B]" />
                {ytStatus.directBrowserMode ? 'Status Kredensial Sesi' : 'Status Kredensial Server'}
              </span>
              <span className="text-[11px] text-[#5A667A]">
                {sourceLabel(ytStatus.source, ytStatus.directBrowserMode)}
              </span>
            </div>
            <p className="text-[#5A667A]">{ytStatus.message}</p>
            {ytStatus.maskedKeyPreview && (
              <p className="text-[11px] font-mono text-[#09647D]">
                YOUTUBE_API_KEY aktif: {ytStatus.maskedKeyPreview}
              </p>
            )}
            {youtubeAnalytics?.channel?.channelName && (
              <p className="text-[11px] text-[#059669]">
                Sinkronisasi terakhir: {youtubeAnalytics.channel.channelName} ({youtubeAnalytics.videos.length} video)
              </p>
            )}
          </div>

          <form onSubmit={handleSaveYouTube} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                YOUTUBE_API_KEY {ytStatus.configured ? '(Isi hanya jika ingin memperbarui key)' : '(Wajib)'}
              </label>
              <div className="relative">
                <input
                  type={showYtKey ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={ytApiKeyInput}
                  onChange={(e) => setYtApiKeyInput(e.target.value)}
                  placeholder={
                    ytStatus.maskedKeyPreview
                      ? `Tersimpan (${ytStatus.maskedKeyPreview}) — ketik key baru untuk mengganti`
                      : 'Masukkan YouTube Data API v3 Key (mis. AIza...)'
                  }
                  className="w-full pl-3 pr-10 py-2 text-xs font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
                <button
                  type="button"
                  onClick={() => setShowYtKey((v) => !v)}
                  aria-label={showYtKey ? 'Sembunyikan API Key YouTube' : 'Tampilkan API Key YouTube'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A667A] hover:text-[#1B2230]"
                >
                  {showYtKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#5A667A] mt-1">
                {ytStatus.directBrowserMode
                  ? 'Key otomatis dihapus dari kolom input setelah disimpan dan dijaga di memori sesi aktif saja.'
                  : 'Key otomatis dihapus dari kolom input setelah disimpan dan disimpan terenkripsi per sesi akun di server.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                YouTube Channel ID / @Handle / URL Channel (Opsional saat Test)
              </label>
              <input
                type="text"
                value={ytChannelIdInput}
                onChange={(e) => setYtChannelIdInput(e.target.value)}
                placeholder="UCxxxxxxxxxxxxxxxxxxxxxx atau @namachannel"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
              />
              <p className="text-[11px] text-[#5A667A] mt-1">
                Mendukung Channel ID (<span className="font-mono">UC...</span>), handle (<span className="font-mono">@nama</span>), atau URL channel resmi YouTube.
              </p>
            </div>

            {ytFeedback && (
              <div
                className={`rounded-lg border p-3 text-xs flex items-start justify-between gap-3 ${
                  ytFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : ytFeedback.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-[#F4F7FA] border-[#DCE3EC] text-[#1B2230]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {ytFeedback.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                  )}
                  <p className="break-words leading-relaxed">{ytFeedback.message}</p>
                </div>
                {ytFeedback.type === 'error' && (
                  <button
                    type="button"
                    onClick={() => void handleTestYouTube()}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-red-300 text-red-700 rounded hover:bg-red-100 shrink-0"
                  >
                    Coba Lagi
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={ytBusy !== null}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {ytBusy === 'save' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan
              </button>

              <button
                type="button"
                disabled={ytBusy !== null}
                onClick={() => void handleTestYouTube()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09647D] bg-white hover:bg-[#E6F6FA] border border-[#0C7D9B] rounded-lg transition-colors disabled:opacity-60"
              >
                {ytBusy === 'test' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <PlugZap className="w-3.5 h-3.5" />
                )}
                Test Connection
              </button>

              {ytStatus.configured && (
                <button
                  type="button"
                  disabled={ytBusy !== null}
                  onClick={() => void handleSyncYouTube()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B2230] bg-[#F4F7FA] hover:bg-slate-200/70 border border-[#DCE3EC] rounded-lg transition-colors disabled:opacity-60"
                >
                  {ytBusy === 'sync' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-[#0C7D9B]" />
                  )}
                  Sinkronkan Data
                </button>
              )}

              {ytStatus.configured && (
                <button
                  type="button"
                  disabled={ytBusy !== null}
                  onClick={() => void handleDisconnectYouTube()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 bg-white hover:bg-red-50 border border-[#DCE3EC] rounded-lg transition-colors disabled:opacity-60 ml-auto"
                >
                  {ytBusy === 'disconnect' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Unlink className="w-3.5 h-3.5" />
                  )}
                  Disconnect
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Card 2: Instagram Integration */}
        <section className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-[#DCE3EC] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-pink-50 border border-pink-100 flex items-center justify-center shrink-0">
                <InstagramOfficialLogo className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1B2230]">Instagram Integration</h2>
                <p className="text-xs text-[#5A667A]">Instagram Graph API Resmi (v22.0)</p>
              </div>
            </div>
            <StatusBadge status={igStatus.status} />
          </div>

          {/* Current Masked Server Credential Summary */}
          <div className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#1B2230] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0C7D9B]" />
                {igStatus.directBrowserMode ? 'Status Kredensial Sesi' : 'Status Kredensial Server'}
              </span>
              <span className="text-[11px] text-[#5A667A]">
                {sourceLabel(igStatus.source, igStatus.directBrowserMode)}
              </span>
            </div>
            <p className="text-[#5A667A]">{igStatus.message}</p>
            {igStatus.maskedTokenPreview && (
              <p className="text-[11px] font-mono text-[#09647D]">
                INSTAGRAM_ACCESS_TOKEN aktif: {igStatus.maskedTokenPreview}
              </p>
            )}
            {instagramAnalytics?.profile?.userId && (
              <p className="text-[11px] text-[#059669]">
                Sinkronisasi terakhir: @{instagramAnalytics.profile.username || instagramAnalytics.profile.userId} ({instagramAnalytics.posts.length} postingan)
              </p>
            )}
          </div>

          <form onSubmit={handleSaveInstagram} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                INSTAGRAM_ACCESS_TOKEN {igStatus.configured ? '(Isi hanya jika ingin memperbarui token)' : '(Wajib)'}
              </label>
              <div className="relative">
                <input
                  type={showIgToken ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={igTokenInput}
                  onChange={(e) => setIgTokenInput(e.target.value)}
                  placeholder={
                    igStatus.maskedTokenPreview
                      ? `Tersimpan (${igStatus.maskedTokenPreview}) — ketik token baru untuk mengganti`
                      : 'Masukkan Access Token Graph API (EAA... atau IG...)'
                  }
                  className="w-full pl-3 pr-10 py-2 text-xs font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
                <button
                  type="button"
                  onClick={() => setShowIgToken((v) => !v)}
                  aria-label={showIgToken ? 'Sembunyikan Token Instagram' : 'Tampilkan Token Instagram'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A667A] hover:text-[#1B2230]"
                >
                  {showIgToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#5A667A] mt-1">
                Membutuhkan akun Instagram Business / Creator dengan izin <span className="font-mono">instagram_basic</span> dan <span className="font-mono">instagram_manage_insights</span> untuk metrik insights penuh.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                INSTAGRAM_USER_ID (Wajib)
              </label>
              <input
                type="text"
                value={igUserIdInput}
                onChange={(e) => setIgUserIdInput(e.target.value)}
                placeholder="Contoh: 17841400000000000"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
              />
              <p className="text-[11px] text-[#5A667A] mt-1">
                ID numerik akun Instagram Business/Creator dari Meta Graph API Explorer atau Business Suite.
              </p>
            </div>

            {igFeedback && (
              <div
                className={`rounded-lg border p-3 text-xs flex items-start justify-between gap-3 ${
                  igFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : igFeedback.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-[#F4F7FA] border-[#DCE3EC] text-[#1B2230]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {igFeedback.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                  )}
                  <p className="break-words leading-relaxed">{igFeedback.message}</p>
                </div>
                {igFeedback.type === 'error' && (
                  <button
                    type="button"
                    onClick={() => void handleTestInstagram()}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-red-300 text-red-700 rounded hover:bg-red-100 shrink-0"
                  >
                    Coba Lagi
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={igBusy !== null}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {igBusy === 'save' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan
              </button>

              <button
                type="button"
                disabled={igBusy !== null}
                onClick={() => void handleTestInstagram()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09647D] bg-white hover:bg-[#E6F6FA] border border-[#0C7D9B] rounded-lg transition-colors disabled:opacity-60"
              >
                {igBusy === 'test' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <PlugZap className="w-3.5 h-3.5" />
                )}
                Test Connection
              </button>

              {igStatus.configured && (
                <button
                  type="button"
                  disabled={igBusy !== null}
                  onClick={() => void handleSyncInstagram()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B2230] bg-[#F4F7FA] hover:bg-slate-200/70 border border-[#DCE3EC] rounded-lg transition-colors disabled:opacity-60"
                >
                  {igBusy === 'sync' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-[#0C7D9B]" />
                  )}
                  Sinkronkan Data
                </button>
              )}

              {igStatus.configured && (
                <button
                  type="button"
                  disabled={igBusy !== null}
                  onClick={() => void handleDisconnectInstagram()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 bg-white hover:bg-red-50 border border-[#DCE3EC] rounded-lg transition-colors disabled:opacity-60 ml-auto"
                >
                  {igBusy === 'disconnect' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Unlink className="w-3.5 h-3.5" />
                  )}
                  Disconnect
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
