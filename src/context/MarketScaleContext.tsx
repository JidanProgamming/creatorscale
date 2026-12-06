import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  LocalAuthUser,
  loginAsDemo as authLoginAsDemo,
  loginWithCredentials,
  logoutAccount,
  registerAccount,
  resetDemoWorkspace,
  restoreAuthenticatedUser,
} from '../services/authService';
import {
  subscribeAIUsage,
  subscribeBusinesses,
  subscribeCalendarItems,
  subscribeChatSessions,
  subscribeFolders,
  subscribeGenerations,
  subscribeInstagramAnalytics,
  subscribeProducts,
  subscribeSavedContents,
  subscribeSocialChannels,
  subscribeYouTubeAnalytics,
} from '../services/dataService';
import { subscribeUserProfile } from '../services/userService';
import { clearApiClientTokenCache } from '../lib/apiClient';
import {
  AIUsageRecord,
  BusinessProfile,
  CalendarItem,
  ChatSession,
  ContentFolder,
  ContentGeneration,
  InstagramAnalyticsData,
  NavSection,
  Product,
  SavedContent,
  SocialChannel,
  StudioToolId,
  UserProfile,
  YouTubeAnalyticsData,
} from '../types/marketscale';
import { ToastContainer, ToastMessage } from '../components/Toast';

export type AppUser = LocalAuthUser;

export interface StudioPrefill {
  tool: StudioToolId;
  promptHint?: string;
  hookLine?: string;
  title?: string;
  platform?: string;
  pillar?: string;
  sourceText?: string;
  reopenData?: Record<string, unknown>;
}

interface MarketScaleContextValue {
  user: AppUser | null;
  isDemoMode: boolean;
  authLoading: boolean;
  userProfile: UserProfile | null;
  businesses: BusinessProfile[];
  selectedBusinessId: string;
  setSelectedBusinessId: (id: string) => void;
  selectedBusiness: BusinessProfile | null;
  products: Product[];
  selectedProductId: string;
  setSelectedProductId: (id: string) => void;
  selectedProduct: Product | null;
  channels: SocialChannel[];
  selectedChannelId: string;
  setSelectedChannelId: (id: string) => void;
  selectedChannel: SocialChannel | null;
  generations: ContentGeneration[];
  folders: ContentFolder[];
  savedContents: SavedContent[];
  calendarItems: CalendarItem[];
  aiUsage: AIUsageRecord[];
  chatSessions: ChatSession[];
  youtubeAnalytics: YouTubeAnalyticsData | null;
  instagramAnalytics: InstagramAnalyticsData | null;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  studioTool: StudioToolId;
  setStudioTool: (tool: StudioToolId) => void;
  studioPrefill: StudioPrefill | null;
  setStudioPrefill: (prefill: StudioPrefill | null) => void;
  openStudioWithTool: (tool: StudioToolId, prefill?: Omit<StudioPrefill, 'tool'>) => void;
  signInWithEmail: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
    confirmPassword: string
  ) => Promise<void>;
  loginAsDemo: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  logout: () => Promise<void>;
  syncSessionGuard: () => Promise<void>;
  notify: (message: string, type?: ToastMessage['type']) => void;
  dataError: string | null;
}

const MarketScaleContext = createContext<MarketScaleContextValue | null>(null);

export function MarketScaleProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authTick, setAuthTick] = useState(0);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [businesses, setBusinesses] = useState<BusinessProfile[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [channels, setChannels] = useState<SocialChannel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [generations, setGenerations] = useState<ContentGeneration[]>([]);
  const [folders, setFolders] = useState<ContentFolder[]>([]);
  const [savedContents, setSavedContents] = useState<SavedContent[]>([]);
  const [calendarItems, setCalendarItems] = useState<CalendarItem[]>([]);
  const [aiUsage, setAIUsage] = useState<AIUsageRecord[]>([]);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [youtubeAnalytics, setYouTubeAnalytics] = useState<YouTubeAnalyticsData | null>(null);
  const [instagramAnalytics, setInstagramAnalytics] = useState<InstagramAnalyticsData | null>(null);

  const [activeNav, setActiveNavState] = useState<NavSection>('dashboard');
  const [studioTool, setStudioTool] = useState<StudioToolId>('caption');
  const [studioPrefill, setStudioPrefill] = useState<StudioPrefill | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);

  const notify = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearWorkspaceData = useCallback(() => {
    setUserProfile(null);
    setBusinesses([]);
    setSelectedBusinessId('');
    setProducts([]);
    setSelectedProductId('');
    setChannels([]);
    setSelectedChannelId('');
    setGenerations([]);
    setFolders([]);
    setSavedContents([]);
    setCalendarItems([]);
    setAIUsage([]);
    setChatSessions([]);
    setYouTubeAnalytics(null);
    setInstagramAnalytics(null);
  }, []);

  const setActiveNav = useCallback((nav: NavSection) => {
    setActiveNavState(nav);
    const toolMap: Partial<Record<NavSection, StudioToolId>> = {
      ideas: 'ideas',
      caption: 'caption',
      'video-script': 'video-script',
      hooks: 'hooks',
      'headline-cta': 'headline-cta',
      promo: 'promo',
      'design-brief': 'design-brief',
      assistant: 'assistant',
    };
    if (toolMap[nav]) {
      setStudioTool(toolMap[nav]!);
    }
  }, []);

  const openStudioWithTool = useCallback((tool: StudioToolId, prefill?: Omit<StudioPrefill, 'tool'>) => {
    setStudioTool(tool);
    if (prefill) {
      setStudioPrefill({ tool, ...prefill });
    } else {
      setStudioPrefill(null);
    }
    if (tool === 'assistant') {
      setActiveNavState('assistant');
    } else {
      setActiveNavState('studio');
    }
  }, []);

  // Restore active browser session from IndexedDB on mount
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const restored = await restoreAuthenticatedUser();
        if (!active) return;
        if (restored) {
          setUser(restored);
          setIsDemoMode(restored.isDemo);
        } else {
          setUser(null);
          setIsDemoMode(false);
          clearWorkspaceData();
        }
      } catch (err) {
        console.error('Failed to restore local session:', err);
        if (active) {
          setUser(null);
          setIsDemoMode(false);
          clearWorkspaceData();
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [clearWorkspaceData]);

  // Subscribe strictly to authenticated user's isolated IndexedDB collections
  useEffect(() => {
    if (!user) return;

    setDataError(null);
    const handleErr = (err: Error) => {
      console.error('Local database subscription error:', err);
      setDataError('Sebagian data lokal tidak dapat dimuat. Silakan muat ulang halaman.');
    };

    const unsubs = [
      subscribeUserProfile(user.uid, setUserProfile, handleErr),
      subscribeBusinesses(
        user.uid,
        (items) => {
          setBusinesses(items);
          setSelectedBusinessId((prev) => {
            if (prev && items.some((b) => b.id === prev)) return prev;
            return items[0]?.id || '';
          });
        },
        handleErr
      ),
      subscribeProducts(
        user.uid,
        (items) => {
          setProducts(items);
          setSelectedProductId((prev) => {
            if (prev && items.some((p) => p.id === prev)) return prev;
            return items[0]?.id || '';
          });
        },
        handleErr
      ),
      subscribeGenerations(user.uid, setGenerations, handleErr),
      subscribeFolders(user.uid, setFolders, handleErr),
      subscribeSavedContents(user.uid, setSavedContents, handleErr),
      subscribeCalendarItems(user.uid, setCalendarItems, handleErr),
      subscribeAIUsage(user.uid, setAIUsage, handleErr),
      subscribeChatSessions(user.uid, setChatSessions, handleErr),
      subscribeSocialChannels(
        user.uid,
        (items) => {
          setChannels(items);
          setSelectedChannelId((prev) => {
            if (prev && items.some((c) => c.id === prev)) return prev;
            return items[0]?.id || '';
          });
        },
        handleErr
      ),
      subscribeYouTubeAnalytics(user.uid, setYouTubeAnalytics, handleErr),
      subscribeInstagramAnalytics(user.uid, setInstagramAnalytics, handleErr),
    ];

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user, authTick]);

  const syncSessionGuard = useCallback(async () => {
    const restored = await restoreAuthenticatedUser();
    if (!restored) {
      clearApiClientTokenCache();
      setUser(null);
      setIsDemoMode(false);
      clearWorkspaceData();
    }
  }, [clearWorkspaceData]);

  const loginAsDemo = useCallback(async () => {
    try {
      clearApiClientTokenCache();
      clearWorkspaceData();
      const demoUser = await authLoginAsDemo(true);
      setUser(demoUser);
      setIsDemoMode(true);
      setActiveNavState('dashboard');
      setAuthTick((t) => t + 1);
      notify('Masuk ke Akun Demo CreatorScale (Kopi Senja Nusantara & Senja Bakehouse).', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuka Akun Demo.';
      notify(msg, 'error');
    }
  }, [clearWorkspaceData, notify]);

  const resetDemoData = useCallback(async () => {
    try {
      await resetDemoWorkspace();
      setAuthTick((t) => t + 1);
      notify('Data Akun Demo dikembalikan ke contoh awal.', 'info');
    } catch {
      notify('Gagal mereset data Akun Demo.', 'error');
    }
  }, [notify]);

  const signInWithEmail = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      try {
        clearApiClientTokenCache();
        clearWorkspaceData();
        const authenticatedUser = await loginWithCredentials({ email, password, rememberMe });
        setUser(authenticatedUser);
        setIsDemoMode(authenticatedUser.isDemo);
        setActiveNavState('dashboard');
        setAuthTick((t) => t + 1);
        if (authenticatedUser.isDemo) {
          notify('Masuk ke Akun Demo CreatorScale (Kopi Senja Nusantara & Senja Bakehouse).', 'success');
        } else {
          notify(`Selamat datang kembali, ${authenticatedUser.username}!`, 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal masuk ke akun.';
        notify(msg, 'error');
        throw new Error(msg);
      }
    },
    [clearWorkspaceData, notify]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string, confirmPassword: string) => {
      try {
        clearApiClientTokenCache();
        clearWorkspaceData();
        const registeredUser = await registerAccount({
          username: name,
          email,
          password,
          confirmPassword,
        });
        setUser(registeredUser);
        setIsDemoMode(false);
        setActiveNavState('dashboard');
        setAuthTick((t) => t + 1);
        notify('Pendaftaran berhasil! Selamat datang di CreatorScale.', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan akun.';
        notify(msg, 'error');
        throw new Error(msg);
      }
    },
    [clearWorkspaceData, notify]
  );

  const logout = useCallback(async () => {
    await logoutAccount();
    clearApiClientTokenCache();
    setIsDemoMode(false);
    setUser(null);
    clearWorkspaceData();
    setActiveNavState('dashboard');
    notify('Anda telah keluar dari akun.', 'info');
  }, [clearWorkspaceData, notify]);

  const selectedBusiness = useMemo(
    () => businesses.find((b) => b.id === selectedBusinessId) || businesses[0] || null,
    [businesses, selectedBusinessId]
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || null,
    [channels, selectedChannelId]
  );

  const value: MarketScaleContextValue = {
    user,
    isDemoMode,
    authLoading,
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
    generations,
    folders,
    savedContents,
    calendarItems,
    aiUsage,
    chatSessions,
    youtubeAnalytics,
    instagramAnalytics,
    activeNav,
    setActiveNav,
    studioTool,
    setStudioTool,
    studioPrefill,
    setStudioPrefill,
    openStudioWithTool,
    signInWithEmail,
    registerWithEmail,
    loginAsDemo,
    resetDemoData,
    logout,
    syncSessionGuard,
    notify,
    dataError,
  };

  return (
    <MarketScaleContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MarketScaleContext.Provider>
  );
}

export function useMarketScale() {
  const ctx = useContext(MarketScaleContext);
  if (!ctx) throw new Error('useMarketScale must be used within MarketScaleProvider');
  return ctx;
}
