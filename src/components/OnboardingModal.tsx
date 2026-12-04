import React, { useState } from 'react';
import { Check, ChevronRight, X } from 'lucide-react';
import { createBusiness, createProduct } from '../services/dataService';
import { updateUserProfile } from '../services/userService';
import { useMarketScale } from '../context/MarketScaleContext';
import { APP_BRANDING } from '../config/branding';

const CATEGORIES = [
  'Food & Beverage',
  'Fashion',
  'Beauty & Skincare',
  'Retail',
  'Digital Products',
  'Services',
  'Lifestyle',
  'Other',
];

const VOICES = [
  'Santai',
  'Friendly',
  'Profesional',
  'Persuasif',
  'Lucu',
  'Elegan',
  'Gen Z',
  'Soft Selling',
  'Hard Selling',
  'Premium',
];

const PLATFORMS = ['Instagram', 'TikTok', 'WhatsApp', 'Facebook', 'Threads', 'Marketplace'];

export function OnboardingModal({ onClose }: { onClose: () => void }) {
  const { user, notify, setSelectedBusinessId, setSelectedProductId } = useMarketScale();
  const [step, setStep] = useState<1 | 2>(1);
  const [saving, setSaving] = useState(false);

  // Business step
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('Food & Beverage');
  const [description, setDescription] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [brandVoice, setBrandVoice] = useState<string[]>(['Friendly', 'Santai']);
  const [primaryPlatform, setPrimaryPlatform] = useState('Instagram');
  const [usp, setUsp] = useState('');

  // Product step
  const [productName, setProductName] = useState('');
  const [price, setPrice] = useState('');
  const [benefits, setBenefits] = useState('');
  const [productDesc, setProductDesc] = useState('');

  const toggleVoice = (v: string) => {
    setBrandVoice((prev) =>
      prev.includes(v) ? prev.filter((item) => item !== v) : prev.length < 5 ? [...prev, v] : prev
    );
  };

  const handleSkip = async () => {
    if (!user) return;
    try {
      await updateUserProfile(user.uid, { onboardingCompleted: true });
      onClose();
    } catch {
      onClose();
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!businessName.trim()) {
      notify('Nama bisnis wajib diisi.', 'error');
      setStep(1);
      return;
    }

    setSaving(true);
    try {
      const bId = await createBusiness(user.uid, {
        businessName: businessName.trim(),
        businessCategory,
        businessType: 'UMKM',
        description: description.trim(),
        targetAudience: targetAudience.trim(),
        brandVoice: brandVoice.length ? brandVoice : ['Friendly'],
        brandColors: ['#0C7D9B'],
        primaryPlatform,
        marketingGoals: 'Meningkatkan awareness dan penjualan',
        usp: usp.trim(),
        contactInfo: '',
        socialLink: '',
        logoDataUrl: '',
      });
      setSelectedBusinessId(bId);

      if (productName.trim()) {
        const pId = await createProduct(user.uid, {
          businessId: bId,
          name: productName.trim(),
          category: businessCategory,
          description: productDesc.trim(),
          price: Number(price) || 0,
          promoPrice: 0,
          targetAudience: targetAudience.trim(),
          features: '',
          benefits: benefits.trim(),
          usp: usp.trim(),
          additionalInfo: '',
          imageDataUrl: '',
          status: 'active',
        });
        setSelectedProductId(pId);
      }

      await updateUserProfile(user.uid, { onboardingCompleted: true });
      notify('Profil bisnis berhasil disimpan! Siap membuat konten.', 'success');
      onClose();
    } catch (err) {
      console.error(err);
      notify('Gagal menyimpan data onboarding. Silakan coba lagi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-[#DCE3EC] rounded-xl max-w-xl w-full overflow-hidden">
        <div className="px-6 py-4 bg-[#1B202C] border-b border-[#2D3548] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#1B202C] border border-[#2D3548] shrink-0">
              <img
                src={APP_BRANDING.logoUrl}
                alt="CreatorScale"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-left scale-[2.45] origin-[40%_50%]"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#3BC2DF]">Langkah {step} dari 2 · Setup {APP_BRANDING.name}</p>
              <h2 className="text-lg font-bold text-white mt-0.5 truncate">
                {step === 1 ? 'Kenalkan Bisnis Anda ke AI' : 'Tambahkan Produk Pertama'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="text-xs text-[#CBD5E1] hover:text-white flex items-center gap-1 px-2 py-1 rounded shrink-0"
          >
            Lewati
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleComplete} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {step === 1 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Bisnis / Brand *</label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Contoh: Kopi Senja Nusantara"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Kategori Bisnis</label>
                  <select
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Deskripsi Singkat Bisnis</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan apa yang Anda jual dan ciri khas usaha Anda..."
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Target Pelanggan</label>
                  <input
                    type="text"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    placeholder="Misal: Pekerja muda & mahasiswa 18-35 th"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Platform Utama</label>
                  <select
                    value={primaryPlatform}
                    onChange={(e) => setPrimaryPlatform(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Keunggulan Utama (USP)</label>
                <input
                  type="text"
                  value={usp}
                  onChange={(e) => setUsp(e.target.value)}
                  placeholder="Misal: 100% gula aren murni tanpa pengawet"
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1.5">
                  Gaya Bahasa Brand (pilih maks 5)
                </label>
                <div className="flex flex-wrap gap-2">
                  {VOICES.map((v) => {
                    const active = brandVoice.includes(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => toggleVoice(v)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#E6F6FA] border-[#0C7D9B] text-[#09647D]'
                            : 'bg-white border-[#DCE3EC] text-[#5A667A] hover:text-[#1B2230]'
                        }`}
                      >
                        {v}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!businessName.trim()) {
                      notify('Masukkan nama bisnis terlebih dahulu.', 'error');
                      return;
                    }
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors"
                >
                  Lanjut ke Produk
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Produk (Opsional)</label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Contoh: Es Kopi Susu Gula Aren"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Harga Normal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="18000"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Deskripsi Produk</label>
                <textarea
                  rows={2}
                  value={productDesc}
                  onChange={(e) => setProductDesc(e.target.value)}
                  placeholder="Jelaskan detail produk, varian ukuran, atau bahan utama..."
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Manfaat untuk Pembeli</label>
                <input
                  type="text"
                  value={benefits}
                  onChange={(e) => setBenefits(e.target.value)}
                  placeholder="Misal: Praktis dibawa kerja, rasa creamy tidak terlalu manis"
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-sm font-medium text-[#5A667A] hover:text-[#1B2230]"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Selesai & Masuk Dashboard'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
