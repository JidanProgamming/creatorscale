import React, { useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  Eye,
  EyeOff,
  FileEdit,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Play,
  Sparkles,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { APP_BRANDING } from '../config/branding';
import { useMarketScale } from '../context/MarketScaleContext';
import { DEMO_CREDENTIALS } from '../lib/demoData';

export function AuthScreen() {
  const { signInWithEmail, registerWithEmail, loginAsDemo } = useMarketScale();

  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [showRegConfirmPw, setShowRegConfirmPw] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Legal modal
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  const loginEmailRef = useRef<HTMLInputElement>(null);
  const regNameRef = useRef<HTMLInputElement>(null);

  const switchTab = (tab: 'login' | 'register') => {
    setActiveTab(tab);
    setTimeout(() => {
      if (tab === 'login') loginEmailRef.current?.focus();
      else regNameRef.current?.focus();
    }, 30);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      await signInWithEmail(loginEmail, loginPassword, rememberMe);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    if (regPassword !== regConfirmPassword) {
      setRegError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setRegLoading(true);
    try {
      await registerWithEmail(regName, regEmail, regPassword, regConfirmPassword);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleFillDemo = () => {
    setActiveTab('login');
    setLoginEmail(DEMO_CREDENTIALS.email);
    setLoginPassword(DEMO_CREDENTIALS.password);
    setLoginError(null);
    loginEmailRef.current?.focus();
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#050D1A] text-white flex items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
      {/* Layered Dark Navy & Cyan Aurora Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-44 -left-32 w-[560px] h-[560px] rounded-full bg-[#0EA5E9]/14 blur-[120px]" />
        <div className="absolute -bottom-36 left-1/4 w-[640px] h-[340px] rounded-full bg-[#2ED3F4]/16 blur-[110px]" />
        <div className="absolute top-1/4 -right-32 w-[520px] h-[520px] rounded-full bg-[#0891B2]/16 blur-[120px]" />
        <svg
          className="absolute inset-0 w-full h-full opacity-55"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="waveCyan1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0891B2" stopOpacity="0.12" />
              <stop offset="50%" stopColor="#2ED3F4" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="waveCyan2" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#3CE6FF" stopOpacity="0.36" />
              <stop offset="60%" stopColor="#0891B2" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#050D1A" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M-60,120 C240,260 520,20 960,120 C1220,180 1360,80 1520,30 L1520,-40 L-60,-40 Z"
            fill="url(#waveCyan1)"
          />
          <path
            d="M-80,790 C220,680 470,830 840,760 C1120,705 1300,790 1520,730 L1520,940 L-80,940 Z"
            fill="url(#waveCyan2)"
          />
          <path
            d="M-40,775 C260,670 540,835 900,765 C1150,715 1340,795 1500,745"
            fill="none"
            stroke="#3CE6FF"
            strokeOpacity="0.4"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
        {/* LEFT COLUMN — Brand, Value Props & Growth Visual */}
        <section className="lg:col-span-5 flex flex-col justify-between space-y-8">
          <div className="space-y-6">
            {/* CreatorScale Logo */}
            <div className="inline-flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#151A28] border border-[#2ED3F4]/35 shadow-[0_0_24px_rgba(46,211,244,0.2)] shrink-0">
                <img
                  src={APP_BRANDING.logoUrl}
                  alt="CreatorScale"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center scale-[1.35]"
                />
              </div>
              <span className="text-2xl font-bold text-white tracking-tight">
                Creator<span className="text-[#2ED3F4]">Scale</span>
              </span>
            </div>

            {/* Hero Headline */}
            <div className="space-y-3.5">
              <h1 className="text-3xl sm:text-4xl xl:text-[42px] font-bold text-white leading-[1.15] tracking-tight">
                Kembangkan Konten,
                <br />
                Percepat <span className="text-[#2ED3F4]">Pertumbuhan</span>
              </h1>
              <p className="text-sm sm:text-[15px] text-[#9BB0CA] leading-relaxed max-w-md">
                Platform AI untuk membuat konten marketing yang lebih cepat, kreatif, dan efektif.
              </p>
            </div>

            {/* Feature Highlights */}
            <ul className="space-y-3.5 pt-1">
              <li className="flex items-center gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-[#0A1F36]/90 border border-[#2ED3F4]/40 flex items-center justify-center text-[#2ED3F4] shadow-[0_0_18px_rgba(46,211,244,0.18)] shrink-0">
                  <FileEdit className="w-4 h-4" />
                </span>
                <span className="text-sm sm:text-[15px] font-medium text-[#E8F1FC]">
                  Generate Caption
                </span>
              </li>
              <li className="flex items-center gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-[#0A1F36]/90 border border-[#2ED3F4]/40 flex items-center justify-center text-[#2ED3F4] shadow-[0_0_18px_rgba(46,211,244,0.18)] shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </span>
                <span className="text-sm sm:text-[15px] font-medium text-[#E8F1FC]">
                  Ide Konten &amp; Kalender
                </span>
              </li>
              <li className="flex items-center gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-[#0A1F36]/90 border border-[#2ED3F4]/40 flex items-center justify-center text-[#2ED3F4] shadow-[0_0_18px_rgba(46,211,244,0.18)] shrink-0">
                  <Play className="w-4 h-4" />
                </span>
                <span className="text-sm sm:text-[15px] font-medium text-[#E8F1FC]">
                  Script Video &amp; Hook
                </span>
              </li>
            </ul>
          </div>

          {/* Bottom-Left Glowing Growth Chart & Content Card Graphic */}
          <div className="hidden sm:block pt-2" aria-hidden="true">
            <div className="relative max-w-[360px] h-[165px]">
              <div className="absolute bottom-2 left-6 w-64 h-12 rounded-full bg-[#2ED3F4]/25 blur-2xl" />
              <svg viewBox="0 0 360 165" className="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="barGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#67F0FF" />
                    <stop offset="100%" stopColor="#0891B2" stopOpacity="0.85" />
                  </linearGradient>
                  <linearGradient id="cardGlass" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#123452" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#091B2E" stopOpacity="0.88" />
                  </linearGradient>
                  <linearGradient id="arrowSweep" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2ED3F4" stopOpacity="0.2" />
                    <stop offset="50%" stopColor="#67F0FF" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#BDF8FF" />
                  </linearGradient>
                </defs>

                {/* Base reflection */}
                <ellipse cx="180" cy="148" rx="150" ry="10" fill="#2ED3F4" fillOpacity="0.14" />

                {/* Floating Post Card */}
                <g transform="translate(26, 48)">
                  <rect
                    x="0"
                    y="0"
                    width="136"
                    height="88"
                    rx="10"
                    fill="url(#cardGlass)"
                    stroke="#3CE6FF"
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                  />
                  <rect
                    x="14"
                    y="18"
                    width="48"
                    height="46"
                    rx="6"
                    fill="#2ED3F4"
                    fillOpacity="0.2"
                    stroke="#3CE6FF"
                    strokeOpacity="0.45"
                  />
                  <path
                    d="M21 53 L31 41 L40 49 L47 43 L56 53 Z"
                    fill="#3CE6FF"
                    fillOpacity="0.7"
                  />
                  <circle cx="30" cy="30" r="4" fill="#67F0FF" fillOpacity="0.85" />
                  <rect x="72" y="21" width="48" height="7" rx="3.5" fill="#3CE6FF" fillOpacity="0.7" />
                  <rect x="72" y="36" width="42" height="6" rx="3" fill="#94B8D8" fillOpacity="0.45" />
                  <rect x="72" y="49" width="34" height="6" rx="3" fill="#94B8D8" fillOpacity="0.35" />
                </g>

                {/* Ascending Cyan Growth Bars */}
                <rect x="182" y="76" width="28" height="62" rx="4" fill="url(#barGlow)" />
                <rect x="220" y="54" width="28" height="84" rx="4" fill="url(#barGlow)" />
                <rect x="258" y="34" width="28" height="104" rx="4" fill="url(#barGlow)" />

                {/* Curved Upward Arrow */}
                <path
                  d="M112 118 C172 112 222 72 288 18"
                  fill="none"
                  stroke="url(#arrowSweep)"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path d="M270 14 L296 11 L291 37 Z" fill="#67F0FF" />

                {/* Orbital Accent Ring */}
                <path
                  d="M128 128 C210 148 312 115 304 62"
                  fill="none"
                  stroke="#3CE6FF"
                  strokeOpacity="0.42"
                  strokeWidth="1.5"
                />
              </svg>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN — Dual Auth Glassmorphic Panel + Demo Account */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-[#2ED3F4]/25 bg-[#091526]/85 backdrop-blur-xl p-4 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65),0_0_45px_rgba(46,211,244,0.08)]">
            {/* Top Segmented Switcher */}
            <div
              role="tablist"
              aria-label="Mode Autentikasi"
              className="grid grid-cols-2 rounded-full bg-[#0E1E34] border border-[#1E3552] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'login'}
                onClick={() => switchTab('login')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-sm transition-all ${
                  activeTab === 'login'
                    ? 'bg-gradient-to-r from-[#3CE6FF] to-[#0891B2] text-white font-semibold shadow-[0_0_24px_rgba(46,211,244,0.4)]'
                    : 'text-[#B5C6DC] hover:text-white font-medium'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Login</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'register'}
                onClick={() => switchTab('register')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-sm transition-all ${
                  activeTab === 'register'
                    ? 'bg-gradient-to-r from-[#3CE6FF] to-[#0891B2] text-white font-semibold shadow-[0_0_24px_rgba(46,211,244,0.4)]'
                    : 'text-[#B5C6DC] hover:text-white font-medium'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Daftar</span>
              </button>
            </div>

            {/* Dual Inner Cards (side-by-side on md+, tab-switched on mobile) */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* LEFT CARD: LOGIN */}
              <div
                onClick={() => setActiveTab('login')}
                className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${
                  activeTab === 'login'
                    ? 'border-[#2ED3F4]/50 bg-[#0B192C]/90 shadow-[0_0_24px_rgba(46,211,244,0.08)]'
                    : 'hidden md:flex border-[#1B304A] bg-[#0A1628]/75'
                }`}
              >
                <div>
                  <h2 className="text-lg font-bold text-white">Selamat Datang Kembali!</h2>
                  <p className="text-xs text-[#9AB0C9] mt-1">Masuk ke akun CreatorScale Anda</p>

                  {loginError && (
                    <div className="mt-3 px-3 py-2 rounded-lg bg-red-500/15 border border-red-400/35 text-xs text-red-200 leading-relaxed">
                      {loginError}
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3.5">
                    <div>
                      <label htmlFor="login-email" className="block text-xs font-medium text-[#D6E2F0] mb-1.5">
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#7D96B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={loginEmailRef}
                          id="login-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="Masukkan email Anda"
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg bg-[#0D1F35] border border-[#213A58] text-white placeholder:text-[#6E86A3] focus:outline-none focus:border-[#2ED3F4] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="login-password" className="block text-xs font-medium text-[#D6E2F0] mb-1.5">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#7D96B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-password"
                          type={showLoginPw ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Masukkan kata sandi Anda"
                          className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm rounded-lg bg-[#0D1F35] border border-[#213A58] text-white placeholder:text-[#6E86A3] focus:outline-none focus:border-[#2ED3F4] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPw((v) => !v)}
                          aria-label={showLoginPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D96B5] hover:text-white p-0.5"
                        >
                          {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs text-[#C4D3E6]">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={rememberMe}
                          onClick={() => setRememberMe((v) => !v)}
                          className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                            rememberMe
                              ? 'bg-[#0EA5E9] border-[#2ED3F4] text-white'
                              : 'bg-[#0D1F35] border-[#2C486B]'
                          }`}
                        >
                          {rememberMe && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <span>Ingat saya</span>
                      </label>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          switchTab('register');
                        }}
                        className="text-xs text-[#2ED3F4] hover:text-[#67F0FF] hover:underline"
                      >
                        Belum punya akun? Daftar
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-gradient-to-r from-[#3CE6FF] to-[#0891B2] hover:from-[#5BEBFF] hover:to-[#0EA5C6] text-white text-sm font-semibold shadow-[0_8px_24px_rgba(6,182,212,0.32)] transition-all disabled:opacity-60"
                    >
                      {loginLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      <span>{loginLoading ? 'Memproses...' : 'Login'}</span>
                    </button>
                  </form>
                </div>

                <p className="mt-4 text-[11px] text-[#7D96B5] leading-relaxed">
                  Sesi dan data workspace Anda tersimpan lokal secara privat di browser dan terisolasi per akun.
                </p>
              </div>

              {/* RIGHT CARD: DAFTAR */}
              <div
                onClick={() => setActiveTab('register')}
                className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${
                  activeTab === 'register'
                    ? 'border-[#2ED3F4]/50 bg-[#0B192C]/90 shadow-[0_0_24px_rgba(46,211,244,0.08)]'
                    : 'hidden md:flex border-[#1B304A] bg-[#0A1628]/75'
                }`}
              >
                <div>
                  <h2 className="text-lg font-bold text-white">Buat Akun</h2>
                  <p className="text-xs text-[#9AB0C9] mt-1 leading-relaxed">
                    Daftar sekarang dan mulai mengembangkan bisnis Anda
                  </p>

                  {regError && (
                    <div className="mt-3 px-3 py-2 rounded-lg bg-red-500/15 border border-red-400/35 text-xs text-red-200 leading-relaxed">
                      {regError}
                    </div>
                  )}

                  <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="reg-name" className="block text-xs font-medium text-[#D6E2F0] mb-1">
                        Nama Pengguna
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-[#7D96B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={regNameRef}
                          id="reg-name"
                          type="text"
                          required
                          autoComplete="name"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="Masukkan nama pengguna"
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg bg-[#0D1F35] border border-[#213A58] text-white placeholder:text-[#6E86A3] focus:outline-none focus:border-[#2ED3F4] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-medium text-[#D6E2F0] mb-1">
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#7D96B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reg-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="Masukkan email Anda"
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg bg-[#0D1F35] border border-[#213A58] text-white placeholder:text-[#6E86A3] focus:outline-none focus:border-[#2ED3F4] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-password" className="block text-xs font-medium text-[#D6E2F0] mb-1">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#7D96B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reg-password"
                          type={showRegPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm rounded-lg bg-[#0D1F35] border border-[#213A58] text-white placeholder:text-[#6E86A3] focus:outline-none focus:border-[#2ED3F4] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPw((v) => !v)}
                          aria-label={showRegPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D96B5] hover:text-white p-0.5"
                        >
                          {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-confirm-password" className="block text-xs font-medium text-[#D6E2F0] mb-1">
                        Konfirmasi Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#7D96B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reg-confirm-password"
                          type={showRegConfirmPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi Anda"
                          className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm rounded-lg bg-[#0D1F35] border border-[#213A58] text-white placeholder:text-[#6E86A3] focus:outline-none focus:border-[#2ED3F4] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirmPw((v) => !v)}
                          aria-label={showRegConfirmPw ? 'Sembunyikan konfirmasi kata sandi' : 'Lihat konfirmasi kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D96B5] hover:text-white p-0.5"
                        >
                          {showRegConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={regLoading}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-gradient-to-r from-[#3CE6FF] to-[#0891B2] hover:from-[#5BEBFF] hover:to-[#0EA5C6] text-white text-sm font-semibold shadow-[0_8px_24px_rgba(6,182,212,0.32)] transition-all disabled:opacity-60 mt-2"
                    >
                      {regLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )}
                      <span>{regLoading ? 'Mendaftarkan...' : 'Daftar'}</span>
                    </button>
                  </form>
                </div>

                <p className="mt-4 text-[11px] text-center text-[#8CA4C0] leading-relaxed">
                  Dengan mendaftar, Anda menyetujui{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLegalModal('terms');
                    }}
                    className="text-[#2ED3F4] hover:underline"
                  >
                    Syarat &amp; Ketentuan
                  </button>{' '}
                  dan{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLegalModal('privacy');
                    }}
                    className="text-[#2ED3F4] hover:underline"
                  >
                    Kebijakan Privasi
                  </button>{' '}
                  kami.
                </p>
              </div>
            </div>

            {/* DEMO ACCOUNT SHOWCASE BOX */}
            <div className="mt-4 rounded-xl border border-[#2ED3F4]/35 bg-[#07182B]/90 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2ED3F4] shrink-0" />
                  <p className="text-xs font-semibold text-white">
                    Contoh Akun Demo (Workspace UMKM Terisi Lengkap)
                  </p>
                </div>
                <p className="text-[11px] text-[#9AB0C9] leading-relaxed">
                  Email:{' '}
                  <span className="font-mono text-[#67F0FF] select-all">{DEMO_CREDENTIALS.email}</span>
                  {' · '}Sandi:{' '}
                  <span className="font-mono text-[#67F0FF] select-all">{DEMO_CREDENTIALS.password}</span>
                </p>
                <p className="text-[11px] text-[#7D96B5]">
                  Sudah berisi 2 profil UMKM (Kopi Senja Nusantara &amp; Senja Bakehouse), 4 produk, riwayat AI, kalender konten, dan arsip tersimpan.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleFillDemo}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#2C4766] bg-[#0B1F36] hover:border-[#2ED3F4]/60 text-[#D6E2F0] hover:text-white transition-colors whitespace-nowrap"
                >
                  Isi Form
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void loginAsDemo();
                  }}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2ED3F4] hover:bg-[#5BEBFF] text-[#05101F] transition-colors whitespace-nowrap"
                >
                  Masuk Akun Demo
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Terms / Privacy Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#2ED3F4]/30 bg-[#0B192C] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {legalModal === 'terms' ? 'Syarat & Ketentuan CreatorScale' : 'Kebijakan Privasi CreatorScale'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Tutup modal"
                className="p-1 text-[#8CA4C0] hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-[#A8B8CE] space-y-2.5 leading-relaxed max-h-[60vh] overflow-y-auto pr-1">
              {legalModal === 'terms' ? (
                <>
                  <p>
                    1. CreatorScale disediakan gratis sebagai workspace pemasaran digital berbasis AI untuk membantu UMKM dan kreator menyusun materi promosi.
                  </p>
                  <p>
                    2. Anda bertanggung jawab penuh atas keakuratan informasi harga, promo, dan klaim produk yang dimasukkan serta dipublikasikan ke media sosial Anda.
                  </p>
                  <p>
                    3. Dilarang menggunakan layanan AI CreatorScale untuk menyebarkan penipuan, konten ilegal, atau pelanggaran hak cipta pihak lain.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    1. Data profil bisnis, katalog produk, kalender konten, dan riwayat generasi AI tersimpan secara lokal di browser Anda dan terisolasi per akun pengguna.
                  </p>
                  <p>
                    2. Informasi bisnis dan foto produk hanya dikirimkan ke model AI saat Anda meminta pembuatan konten dan tidak dibagikan kepada pengguna lain.
                  </p>
                  <p>
                    3. Pada Mode Akun Demo, seluruh data contoh disimpan di database lokal browser Anda dan dapat direset kapan saja melalui menu Settings.
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#2ED3F4] text-[#05101F]"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
