import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { fetchProviderModels, testAIConnection } from '../lib/apiClient';
import {
  AI_PROVIDERS,
  AIProviderId,
  getProviderDefinition,
  hasPersistedAIConfig,
  isValidAIProviderId,
  loadStoredAIConfig,
  normalizeProviderBaseUrl,
  saveStoredAIConfig,
  StoredAIConfigState,
} from '../lib/aiProviders';
import { updateUserProfile } from '../services/userService';
import { formatTimestampId } from '../lib/exportUtils';

interface TestResultState {
  status: 'idle' | 'testing' | 'success' | 'error';
  message: string;
  metaText?: string;
}

export function SettingsView() {
  const { user, isDemoMode, resetDemoData, userProfile, aiUsage, channels, setActiveNav, notify } = useMarketScale();

  const [name, setName] = useState(userProfile?.name || user?.username || user?.displayName || '');
  const [aiState, setAiState] = useState<StoredAIConfigState>(() => loadStoredAIConfig(user?.uid));
  const [showApiKey, setShowApiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testState, setTestState] = useState<TestResultState>({ status: 'idle', message: '' });
  const [liveModelsByProvider, setLiveModelsByProvider] = useState<Partial<Record<AIProviderId, string[]>>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const hydratedProfileUidRef = useRef<string>('');

  useEffect(() => {
    if (!user?.uid) {
      hydratedProfileUidRef.current = '';
      return;
    }
    const hasLocal = hasPersistedAIConfig(user.uid);
    if (hydratedProfileUidRef.current !== user.uid) {
      const loaded = loadStoredAIConfig(user.uid);
      if (!hasLocal && userProfile) {
        const profileProvider: AIProviderId = isValidAIProviderId(userProfile.aiProvider)
          ? userProfile.aiProvider
          : 'google-gemini';
        const def = getProviderDefinition(profileProvider);
        loaded.activeProvider = profileProvider;
        loaded.providers[profileProvider] = {
          ...loaded.providers[profileProvider],
          baseUrl: normalizeProviderBaseUrl(profileProvider, userProfile.aiBaseUrl || def.defaultBaseUrl),
          model: userProfile.preferredModel || def.defaultModel,
        };
      }
      setAiState(loaded);
      hydratedProfileUidRef.current = user.uid;
    }
  }, [user?.uid, userProfile]);

  useEffect(() => {
    if (userProfile?.name) {
      setName(userProfile.name);
    }
  }, [userProfile?.name]);

  const activeProviderDef = useMemo(
    () => getProviderDefinition(aiState.activeProvider),
    [aiState.activeProvider]
  );

  const activeEntry = aiState.providers[aiState.activeProvider] || {
    baseUrl: activeProviderDef.defaultBaseUrl,
    model: activeProviderDef.defaultModel,
    apiKey: '',
  };

  const mergedModelOptions = useMemo(() => {
    const presetIds = new Set(activeProviderDef.suggestedModels.map((m) => m.id));
    const liveIds = (liveModelsByProvider[aiState.activeProvider] || []).filter((id) => !presetIds.has(id));
    return [
      ...activeProviderDef.suggestedModels,
      ...liveIds.map((id) => ({ id, label: id })),
    ];
  }, [activeProviderDef.suggestedModels, aiState.activeProvider, liveModelsByProvider]);

  const updateActiveProviderField = (field: 'baseUrl' | 'model' | 'apiKey', value: string) => {
    setTestState({ status: 'idle', message: '' });
    setAiState((prev) => ({
      ...prev,
      providers: {
        ...prev.providers,
        [prev.activeProvider]: {
          ...prev.providers[prev.activeProvider],
          [field]: value,
        },
      },
    }));
  };

  const handleSelectProvider = (providerId: AIProviderId) => {
    setTestState({ status: 'idle', message: '' });
    setShowApiKey(false);
    setAiState((prev) => ({
      ...prev,
      activeProvider: providerId,
    }));
  };

  const handleResetDefaultBaseUrl = () => {
    updateActiveProviderField('baseUrl', activeProviderDef.defaultBaseUrl);
  };

  const buildValidatedAndNormalizedEntry = (): {
    error?: string;
    normalizedBaseUrl: string;
    model: string;
    apiKey: string;
  } => {
    const rawBase = activeEntry.baseUrl.trim() || activeProviderDef.defaultBaseUrl;
    const normalizedBaseUrl = normalizeProviderBaseUrl(aiState.activeProvider, rawBase);
    const model = activeEntry.model.trim();
    const apiKey = activeEntry.apiKey.trim();

    if (!normalizedBaseUrl) {
      return {
        error: `Base URL untuk ${activeProviderDef.name} tidak boleh kosong.`,
        normalizedBaseUrl: '',
        model,
        apiKey,
      };
    }

    try {
      const parsed = new URL(normalizedBaseUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return {
          error: 'Base URL harus diawali dengan https:// atau http://',
          normalizedBaseUrl,
          model,
          apiKey,
        };
      }
    } catch {
      return {
        error: `Format Base URL tidak valid. Contoh: ${activeProviderDef.baseUrlPlaceholder || 'https://openrouter.ai/api/v1'}`,
        normalizedBaseUrl,
        model,
        apiKey,
      };
    }

    if (!model) {
      return {
        error: `Nama Model AI Chat untuk ${activeProviderDef.name} wajib diisi.`,
        normalizedBaseUrl,
        model,
        apiKey,
      };
    }

    if (activeProviderDef.apiKeyRequired && !apiKey) {
      return {
        error: `API Key untuk ${activeProviderDef.name} wajib diisi terlebih dahulu.`,
        normalizedBaseUrl,
        model,
        apiKey,
      };
    }

    return { normalizedBaseUrl, model, apiKey };
  };

  const persistAIConfig = async (
    normalizedBaseUrl: string,
    model: string,
    apiKey: string,
    saveProfileName = false
  ): Promise<StoredAIConfigState> => {
    const cleanState: StoredAIConfigState = {
      ...aiState,
      providers: {
        ...aiState.providers,
        [aiState.activeProvider]: {
          baseUrl: normalizedBaseUrl,
          model,
          apiKey,
        },
      },
    };

    if (user?.uid) {
      saveStoredAIConfig(user.uid, cleanState);
      setAiState(cleanState);
      await updateUserProfile(user.uid, {
        ...(saveProfileName ? { name: name.trim() || 'Pemilik Bisnis' } : {}),
        preferredModel: model,
        aiProvider: cleanState.activeProvider,
        aiBaseUrl: normalizedBaseUrl,
      });
    } else {
      setAiState(cleanState);
    }

    return cleanState;
  };

  const handleLoadLiveModels = async () => {
    const rawBase = activeEntry.baseUrl.trim() || activeProviderDef.defaultBaseUrl;
    const normalizedBaseUrl = normalizeProviderBaseUrl(aiState.activeProvider, rawBase);
    if (!normalizedBaseUrl) {
      notify(`Isi Base URL ${activeProviderDef.name} terlebih dahulu untuk memuat daftar model.`, 'error');
      return;
    }
    setLoadingModels(true);
    try {
      const models = await fetchProviderModels({
        provider: aiState.activeProvider,
        baseUrl: normalizedBaseUrl,
        model: activeEntry.model.trim() || activeProviderDef.defaultModel,
        apiKey: activeEntry.apiKey.trim(),
      });
      setLiveModelsByProvider((prev) => ({
        ...prev,
        [aiState.activeProvider]: models,
      }));
      if (normalizedBaseUrl !== activeEntry.baseUrl.trim()) {
        updateActiveProviderField('baseUrl', normalizedBaseUrl);
      }
      notify(`Berhasil memuat ${models.length} model dari ${activeProviderDef.name}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat daftar model dari provider.', 'error');
    } finally {
      setLoadingModels(false);
    }
  };

  const handleTestConnection = async () => {
    const { error, normalizedBaseUrl, model, apiKey } = buildValidatedAndNormalizedEntry();
    if (error) {
      setTestState({ status: 'error', message: error });
      notify(error, 'error');
      return;
    }

    if (normalizedBaseUrl !== activeEntry.baseUrl.trim()) {
      updateActiveProviderField('baseUrl', normalizedBaseUrl);
    }

    setTestState({ status: 'testing', message: `Menguji koneksi ke ${activeProviderDef.name}...` });
    try {
      const res = await testAIConnection({
        provider: aiState.activeProvider,
        baseUrl: normalizedBaseUrl,
        model,
        apiKey,
      });

      await persistAIConfig(normalizedBaseUrl, model, apiKey, false);

      setTestState({
        status: 'success',
        message: `Terhubung & pengaturan tersimpan! Balasan AI: "${res.result.reply.slice(0, 100)}"`,
        metaText: `${activeProviderDef.name} · ${res.meta.model} · ${(res.meta.durationMs / 1000).toFixed(2)}s`,
      });
      notify(`Koneksi ${activeProviderDef.name} berhasil & otomatis disimpan untuk AI Assistant.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Koneksi gagal.';
      setTestState({ status: 'error', message: msg });
      notify(msg, 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const { error, normalizedBaseUrl, model, apiKey } = buildValidatedAndNormalizedEntry();
    if (error) {
      notify(error, 'error');
      return;
    }

    setSaving(true);
    try {
      await persistAIConfig(normalizedBaseUrl, model, apiKey, true);
      notify(`Pengaturan profil & API ${activeProviderDef.name} berhasil disimpan.`, 'success');
    } catch {
      notify('Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const usageStats = useMemo(() => {
    const total = aiUsage.length;
    const success = aiUsage.filter((u) => u.usageStatus === 'success').length;
    const tokens = aiUsage.reduce((acc, u) => acc + (u.tokensInput || 0) + (u.tokensOutput || 0), 0);
    const avgMs =
      success > 0
        ? Math.round(
            aiUsage.filter((u) => u.usageStatus === 'success').reduce((acc, u) => acc + (u.durationMs || 0), 0) /
              success
          )
        : 0;
    const rate = total > 0 ? Math.round((success / total) * 100) : 100;
    return { total, success, tokens, avgMs, rate };
  }, [aiUsage]);

  const isPresetModel = mergedModelOptions.some((m) => m.id === activeEntry.model.trim());

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-bold text-[#1B2230]">Settings &amp; Custom API AI</h1>
        <p className="text-sm text-[#5A667A] mt-0.5">
          Kelola profil akun, pilih provider AI, atur Base URL, Model AI Chat, API Key kustom, dan pantau penggunaan AI.
        </p>
      </div>

      {/* Profile & Custom AI API Form */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="text-base font-bold text-[#1B2230]">Profil Akun</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Pengguna</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1B2230] mb-1">Email Terhubung</label>
              <input
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full px-3 py-2 text-sm bg-[#F4F7FA] text-[#5A667A] border border-[#DCE3EC] rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-[#DCE3EC] pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1B2230]">Provider AI &amp; Custom API</h2>
              <p className="text-xs text-[#5A667A] mt-0.5">
                Pilih salah satu dari 6 provider di bawah untuk AI Marketing Assistant dan seluruh tool Content Studio.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#09647D]">
              Aktif: {activeProviderDef.name}
            </span>
          </div>

          {/* 6-Provider Selector Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {AI_PROVIDERS.map((prov) => {
              const selected = prov.id === aiState.activeProvider;
              const entry = aiState.providers[prov.id];
              const hasKey = Boolean(entry?.apiKey?.trim());
              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => handleSelectProvider(prov.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    selected
                      ? 'bg-[#E6F6FA] border-[#0C7D9B] ring-1 ring-[#0C7D9B]'
                      : 'bg-white border-[#DCE3EC] hover:border-[#0C7D9B]/50 hover:bg-[#F4F7FA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-bold ${selected ? 'text-[#09647D]' : 'text-[#1B2230]'}`}>
                      {prov.name}
                    </span>
                    <span className="text-[11px] font-medium text-[#5A667A]">{prov.badgeText}</span>
                  </div>
                  <p className="text-[11px] text-[#5A667A] mt-1 line-clamp-2 leading-relaxed">
                    {prov.description}
                  </p>
                  <div className="mt-2 text-[11px] font-mono text-[#09647D] truncate">
                    {entry?.model || prov.defaultModel}
                    {hasKey ? ' · Key tersimpan' : prov.apiKeyRequired ? ' · Perlu API Key' : ' · Bawaan/Opsional'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Provider Fields: Base URL, Model AI Chat, API Key */}
          <div className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-bold text-[#1B2230]">
                  Konfigurasi {activeProviderDef.name}
                </h3>
                {(activeProviderDef.docsUrl || activeProviderDef.modelsUrl) && (
                  <div className="flex items-center gap-2.5 text-[11px]">
                    {activeProviderDef.docsUrl && (
                      <a
                        href={activeProviderDef.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#0C7D9B] hover:underline"
                      >
                        Docs API
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {activeProviderDef.modelsUrl && activeProviderDef.modelsUrl !== activeProviderDef.docsUrl && (
                      <a
                        href={activeProviderDef.modelsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#0C7D9B] hover:underline"
                      >
                        Daftar Model
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
              {activeProviderDef.defaultBaseUrl &&
                activeEntry.baseUrl.trim() !== activeProviderDef.defaultBaseUrl && (
                  <button
                    type="button"
                    onClick={handleResetDefaultBaseUrl}
                    className="text-xs font-medium text-[#0C7D9B] hover:underline"
                  >
                    Reset Base URL Default
                  </button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Base URL */}
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                  Base URL
                </label>
                <input
                  type="url"
                  value={activeEntry.baseUrl}
                  onChange={(e) => updateActiveProviderField('baseUrl', e.target.value)}
                  placeholder={activeProviderDef.baseUrlPlaceholder}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
                <p className="text-[11px] text-[#5A667A] mt-1">
                  {aiState.activeProvider === 'google-gemini'
                    ? 'Default Google Gemini API (https://generativelanguage.googleapis.com) atau isi URL proxy kustom Anda (tambahkan /v1 atau /openai jika proxy memakai format OpenAI).'
                    : `Endpoint dasar provider (otomatis dinormalisasi dan dipanggil ke /chat/completions). Default: ${activeProviderDef.defaultBaseUrl || 'URL proxy kustom Anda'}.`}
                </p>
              </div>

              {/* Model AI Chat */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-[#1B2230]">
                    Model AI Chat
                  </label>
                  <button
                    type="button"
                    disabled={loadingModels}
                    onClick={handleLoadLiveModels}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0C7D9B] hover:underline disabled:opacity-60"
                  >
                    {loadingModels ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    Muat Model Live
                  </button>
                </div>
                <input
                  type="text"
                  value={activeEntry.model}
                  onChange={(e) => updateActiveProviderField('model', e.target.value)}
                  placeholder={activeProviderDef.modelPlaceholder}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
                <div className="mt-2">
                  <label className="block text-[11px] text-[#5A667A] mb-1">
                    Atau pilih cepat model {activeProviderDef.name}:
                  </label>
                  <select
                    value={isPresetModel ? activeEntry.model.trim() : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        updateActiveProviderField('model', e.target.value);
                      }
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  >
                    {mergedModelOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                    {!isPresetModel && (
                      <option value="__custom__">Model Kustom ({activeEntry.model || 'ketik di atas'})</option>
                    )}
                  </select>
                </div>
              </div>

              {/* API Key */}
              <div>
                <label className="block text-xs font-semibold text-[#1B2230] mb-1">
                  API Key {activeProviderDef.apiKeyRequired ? '(Wajib)' : '(Opsional)'}
                </label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    autoComplete="off"
                    value={activeEntry.apiKey}
                    onChange={(e) => updateActiveProviderField('apiKey', e.target.value)}
                    placeholder={activeProviderDef.apiKeyPlaceholder}
                    className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A667A] hover:text-[#1B2230]"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[#5A667A] mt-2 leading-relaxed">
                  {aiState.activeProvider === 'google-gemini'
                    ? 'Kosongkan API Key untuk langsung memakai layanan bawaan CreatorScale, atau isi API Key Google AI Anda sendiri.'
                    : `API Key disimpan lokal di browser Anda dan dikirim melalui server proxy CreatorScale saat menjalankan ${activeProviderDef.name}.`}
                </p>
              </div>
            </div>

            {/* Test Connection Banner */}
            {testState.status !== 'idle' && (
              <div
                className={`rounded-lg border p-3 text-xs flex items-start gap-2.5 ${
                  testState.status === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : testState.status === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-white border-[#DCE3EC] text-[#1B2230]'
                }`}
              >
                {testState.status === 'testing' && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#0C7D9B] shrink-0 mt-0.5" />
                )}
                {testState.status === 'success' && (
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                )}
                {testState.status === 'error' && (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-medium break-words">{testState.message}</p>
                  {testState.metaText && (
                    <p className="text-[11px] opacity-80 font-mono">{testState.metaText}</p>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-[#5A667A]">
                <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
                <span>Kredensial Anda aman — diproses lewat proxy server dan tidak dibagikan ke pengguna lain.</span>
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  disabled={testState.status === 'testing' || saving}
                  onClick={handleTestConnection}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09647D] bg-white hover:bg-[#E6F6FA] border border-[#0C7D9B] rounded-lg transition-colors disabled:opacity-60"
                >
                  {testState.status === 'testing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PlugZap className="w-3.5 h-3.5" />
                  )}
                  Uji Koneksi &amp; Simpan
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* AI Usage Analytics */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1B2230]">Statistik Penggunaan AI Aktual</h2>
          <p className="text-xs text-[#5A667A] mt-0.5">
            Catatan pemakaian nyata berdasarkan permintaan generasi konten dan chat dari akun Anda.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
            <p className="text-xs text-[#5A667A]">Total Permintaan AI</p>
            <p className="text-xl font-bold text-[#1B2230] mt-1 tabular-nums">{usageStats.total}</p>
          </div>
          <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
            <p className="text-xs text-[#5A667A]">Tingkat Keberhasilan</p>
            <p className="text-xl font-bold text-[#059669] mt-1 tabular-nums">{usageStats.rate}%</p>
          </div>
          <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
            <p className="text-xs text-[#5A667A]">Total Token Terpakai</p>
            <p className="text-xl font-bold text-[#1B2230] mt-1 tabular-nums">
              {usageStats.tokens.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="p-4 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
            <p className="text-xs text-[#5A667A]">Rata-rata Waktu</p>
            <p className="text-xl font-bold text-[#1B2230] mt-1 tabular-nums">
              {usageStats.avgMs > 0 ? `${(usageStats.avgMs / 1000).toFixed(1)} dtk` : '-'}
            </p>
          </div>
        </div>

        {aiUsage.length > 0 && (
          <div className="overflow-x-auto border border-[#DCE3EC] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] border-b border-[#DCE3EC] text-[#5A667A]">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Waktu</th>
                  <th className="px-3.5 py-2.5 font-medium">Tool</th>
                  <th className="px-3.5 py-2.5 font-medium">Provider</th>
                  <th className="px-3.5 py-2.5 font-medium">Model</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Token</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Durasi</th>
                  <th className="px-3.5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]">
                {aiUsage.slice(0, 10).map((u) => (
                  <tr key={u.id}>
                    <td className="px-3.5 py-2 text-[#5A667A] tabular-nums">{formatTimestampId(u.createdAt)}</td>
                    <td className="px-3.5 py-2 font-medium text-[#1B2230]">{u.toolType}</td>
                    <td className="px-3.5 py-2 text-[#5A667A]">
                      {getProviderDefinition(u.provider).name}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[#5A667A]">{u.model}</td>
                    <td className="px-3.5 py-2 text-right font-mono tabular-nums">
                      {(u.tokensInput + u.tokensOutput).toLocaleString('id-ID')}
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono tabular-nums">
                      {u.durationMs ? `${(u.durationMs / 1000).toFixed(1)}s` : '-'}
                    </td>
                    <td className="px-3.5 py-2">
                      <span className={u.usageStatus === 'success' ? 'text-[#059669] font-medium' : 'text-red-600 font-medium'}>
                        {u.usageStatus === 'success' ? 'Sukses' : 'Gagal'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Composio & Channel Integration Notice */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#1B2230] flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#0C7D9B]" />
            Integrasi Composio &amp; Channel YouTube / Instagram ({channels.length} Tersimpan)
          </h2>
          <p className="text-xs text-[#5A667A] leading-relaxed max-w-2xl">
            Hubungkan akun YouTube, Instagram, Google Sheets, dan Notion via Composio atau analisis URL channel serta slide carousel Instagram untuk memperkaya generator AI.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('channels')}
          className="inline-flex items-center px-4 py-2 rounded-lg bg-[#0C7D9B] hover:bg-[#09647D] text-white text-xs font-semibold shrink-0 self-start sm:self-center"
        >
          Buka Channel &amp; Composio
        </button>
      </section>

      {/* Free Access Notice */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#1B2230]">Akses Gratis Penuh</h2>
          <p className="text-xs text-[#5A667A] leading-relaxed max-w-2xl">
            Seluruh fitur CreatorScale — termasuk AI Content Studio, multi-bisnis, katalog produk, Content Calendar,
            AI Marketing Assistant, dan ekspor konten — dapat digunakan 100% gratis tanpa paket berbayar.
          </p>
        </div>
        <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#E6F6FA] text-[#09647D] text-xs font-semibold shrink-0 self-start sm:self-center">
          Gratis Semua Fitur
        </span>
      </section>

      {isDemoMode && (
        <section className="bg-white border border-[#0C7D9B]/35 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#1B2230]">Mode Akun Demo</h2>
            <p className="text-xs text-[#5A667A] leading-relaxed max-w-2xl">
              Anda sedang menjelajahi workspace contoh (Kopi Senja Nusantara &amp; Senja Bakehouse). Perubahan yang Anda buat tersimpan sementara di browser ini.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void resetDemoData();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0C7D9B] bg-[#E6F6FA] hover:bg-[#D2EEF6] rounded-lg transition-colors shrink-0 self-start sm:self-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Data Demo ke Awal
          </button>
        </section>
      )}
    </div>
  );
}
