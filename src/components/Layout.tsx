import React, { useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Calendar,
  FileText,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  PlugZap,
  Plus,
  Settings,
  Share2,
  Type as TypeIcon,
  Video,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { APP_BRANDING } from '../config/branding';
import { useMarketScale } from '../context/MarketScaleContext';
import { NavSection } from '../types/marketscale';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Utama',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'brand-products', label: 'Brand & Produk', icon: Briefcase },
      { id: 'channels', label: 'Analisis Channel', icon: Share2 },
      { id: 'integrations', label: 'Integrasi Platform', icon: PlugZap },
      { id: 'studio', label: 'AI Content Studio', icon: Wand2 },
    ],
  },
  {
    title: 'Generator AI',
    items: [
      { id: 'ideas', label: 'Ide Konten', icon: Lightbulb },
      { id: 'caption', label: 'Caption Generator', icon: FileText },
      { id: 'video-script', label: 'Video Script', icon: Video },
      { id: 'hooks', label: 'Hook Generator', icon: Zap },
      { id: 'headline-cta', label: 'Headline & CTA', icon: TypeIcon },
      { id: 'promo', label: 'Promo Generator', icon: Percent },
      { id: 'design-brief', label: 'Poster Brief', icon: ImageIcon },
      { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
    ],
  },
  {
    title: 'Perencanaan & Arsip',
    items: [
      { id: 'calendar', label: 'Content Calendar', icon: Calendar },
      { id: 'saved', label: 'Saved Content', icon: Bookmark },
      { id: 'history', label: 'History', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const NAV_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  'brand-products': 'Brand & Produk',
  channels: 'Analisis Channel',
  integrations: 'Integrasi Platform',
  studio: 'AI Content Studio',
  ideas: 'Ide Konten',
  caption: 'Caption Generator',
  'video-script': 'Video Script',
  hooks: 'Hook Generator',
  'headline-cta': 'Headline & CTA',
  promo: 'Promo Generator',
  'design-brief': 'Poster Brief',
  assistant: 'AI Assistant',
  calendar: 'Content Calendar',
  saved: 'Saved Content',
  history: 'History',
  settings: 'Settings',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    user,
    isDemoMode,
    userProfile,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    products,
    selectedProductId,
    setSelectedProductId,
    activeNav,
    setActiveNav,
    openStudioWithTool,
    logout,
    dataError,
  } = useMarketScale();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelectNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileOpen(false);
  };

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-3.5 border-b border-[#2D3548] flex items-center justify-between gap-2 shrink-0">
        {!collapsed || isMobile ? (
          <button
            type="button"
            onClick={() => handleSelectNav('dashboard')}
            aria-label="CreatorScale Dashboard"
            className="flex items-center gap-2.5 min-w-0 shrink-0 focus:outline-none group"
          >
            <span className="w-9 h-9 rounded-lg overflow-hidden bg-[#151A28] border border-[#2D3548] shrink-0 block">
              <img
                src={APP_BRANDING.logoUrl}
                alt="CreatorScale"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center scale-[1.35]"
              />
            </span>
            <span className="font-bold text-[17px] tracking-tight text-white whitespace-nowrap">
              Creator<span className="text-[#3BC2DF]">Scale</span>
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSelectNav('dashboard')}
            title={APP_BRANDING.name}
            aria-label="CreatorScale Dashboard"
            className="w-8 h-8 rounded-lg overflow-hidden bg-[#151A28] border border-[#2D3548] shrink-0"
          >
            <img
              src={APP_BRANDING.logoUrl}
              alt="CreatorScale"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center scale-[1.35]"
            />
          </button>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
            className="p-2 text-[#A3B1C6] hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="p-1.5 text-[#A3B1C6] hover:text-white hover:bg-[#2C3344] rounded-lg transition-colors shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            {(!collapsed || isMobile) && (
              <p className="px-2.5 pb-1 text-[11px] font-medium text-[#7D8BA1]">{group.title}</p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2E3647] text-[#3BC2DF]'
                      : 'text-[#A3B1C6] hover:text-white hover:bg-[#2B3242]'
                  } ${collapsed && !isMobile ? 'justify-center' : ''}`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#3BC2DF]' : ''}`} />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom User Block */}
      <div className="p-3 border-t border-[#333A4B] shrink-0">
        {!collapsed || isMobile ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">
                {userProfile?.name || user?.username || user?.displayName || 'Pemilik Bisnis'}
              </p>
              <p className="text-[11px] text-[#94A3B8] truncate">
                {isDemoMode ? 'Akun Demo · demo@creatorscale.id' : user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title={isDemoMode ? 'Keluar dari Mode Demo' : 'Keluar'}
              aria-label={isDemoMode ? 'Keluar dari Mode Demo' : 'Keluar dari akun'}
              className="p-2 text-[#94A3B8] hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={logout}
            title="Keluar"
            aria-label="Keluar dari akun"
            className="w-full flex justify-center p-2 text-[#94A3B8] hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#1B2230] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#1B202C] border-r border-[#2D3548] shrink-0 transition-all duration-150 sticky top-0 h-screen ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/45" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#1B202C] h-full border-r border-[#2D3548] z-10">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#DCE3EC] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 text-[#5A667A] hover:text-[#1B2230] rounded-lg border border-[#DCE3EC]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#5A667A] hidden sm:inline whitespace-nowrap">{APP_BRANDING.name}</span>
              <span className="text-[#DCE3EC] hidden sm:inline">/</span>
              <span className="font-semibold text-[#1B2230] truncate">{NAV_LABELS[activeNav]}</span>
              {isDemoMode && (
                <>
                  <span className="text-[#DCE3EC] hidden sm:inline">·</span>
                  <span className="text-xs font-semibold text-[#0C7D9B] whitespace-nowrap">
                    Mode Demo
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {businesses.length > 0 && (
              <select
                aria-label="Pilih bisnis aktif"
                value={selectedBusinessId}
                onChange={(e) => setSelectedBusinessId(e.target.value)}
                className="hidden md:block max-w-[160px] px-2.5 py-1.5 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.businessName}
                  </option>
                ))}
              </select>
            )}

            {products.length > 0 && (
              <select
                aria-label="Pilih produk aktif"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="hidden xl:block max-w-[170px] px-2.5 py-1.5 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => openStudioWithTool('caption')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Konten
            </button>
          </div>
        </header>

        {dataError && (
          <div className="mx-4 sm:mx-6 mt-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
            {dataError}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
