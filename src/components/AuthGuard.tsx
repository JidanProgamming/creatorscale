import React, { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { verifyAuthAccess } from '../services/authGuard';
import { AuthScreen } from './AuthScreen';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, authLoading, activeNav, syncSessionGuard } = useMarketScale();

  useEffect(() => {
    if (!user || authLoading) return;

    let cancelled = false;
    const validate = async () => {
      const result = await verifyAuthAccess();
      if (!cancelled && !result.authenticated) {
        await syncSessionGuard();
      }
    };

    void validate();

    const onFocus = () => {
      void validate();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus);
    }

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocus);
      }
    };
  }, [user, authLoading, activeNav, syncSessionGuard]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#050D1A] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-[#9AB0C9]">
          <Loader2 className="w-4 h-4 animate-spin text-[#2ED3F4]" />
          <span>Memuat CreatorScale...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return <>{children}</>;
}
