import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MarketScaleProvider, useMarketScale } from './context/MarketScaleContext';
import { AuthGuard } from './components/AuthGuard';
import { OnboardingModal } from './components/OnboardingModal';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { BrandProductsView } from './components/BrandProductsView';
import { ChannelAnalyzerView } from './components/ChannelAnalyzerView';
import { IntegrasiPlatformView } from './components/IntegrasiPlatformView';
import { ContentStudioView } from './components/ContentStudioView';
import { AIAssistantView } from './components/AIAssistantView';
import { ContentCalendarView } from './components/ContentCalendarView';
import { SavedContentView } from './components/SavedContentView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';

function MarketScaleWorkspace() {
  const { user, userProfile, businesses, activeNav } = useMarketScale();
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  useEffect(() => {
    if (!user) {
      setOnboardingDismissed(false);
    }
  }, [user]);

  const showOnboarding =
    !onboardingDismissed &&
    userProfile !== null &&
    userProfile.onboardingCompleted === false &&
    businesses.length === 0;

  const renderSection = () => {
    switch (activeNav) {
      case 'dashboard':
        return <DashboardView />;
      case 'brand-products':
        return <BrandProductsView />;
      case 'channels':
        return <ChannelAnalyzerView />;
      case 'integrations':
        return <IntegrasiPlatformView />;
      case 'studio':
      case 'ideas':
      case 'caption':
      case 'video-script':
      case 'hooks':
      case 'headline-cta':
      case 'promo':
      case 'design-brief':
        return <ContentStudioView />;
      case 'assistant':
        return <AIAssistantView />;
      case 'calendar':
        return <ContentCalendarView />;
      case 'saved':
        return <SavedContentView />;
      case 'history':
        return <HistoryView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <AuthGuard>
      <Layout>
        {renderSection()}
        {showOnboarding && <OnboardingModal onClose={() => setOnboardingDismissed(true)} />}
      </Layout>
    </AuthGuard>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketScaleProvider>
        <MarketScaleWorkspace />
      </MarketScaleProvider>
    </ErrorBoundary>
  );
}
