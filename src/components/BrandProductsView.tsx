import React, { useState } from 'react';
import {
  Briefcase,
  Copy,
  Edit3,
  ImagePlus,
  Package,
  Plus,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import {
  createBusiness,
  createProduct,
  deleteBusiness,
  deleteProduct,
  updateBusiness,
  updateProduct,
} from '../services/dataService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { formatIDR } from '../lib/exportUtils';
import { BusinessProfile, Product } from '../types/marketscale';

const BUSINESS_CATEGORIES = [
  'Food & Beverage',
  'Fashion',
  'Beauty & Skincare',
  'Retail',
  'Digital Products',
  'Services',
  'Lifestyle',
  'Other',
];

const BRAND_VOICES = [
  'Santai',
  'Profesional',
  'Friendly',
  'Lucu',
  'Persuasif',
  'Elegan',
  'Gen Z',
  'Soft Selling',
  'Hard Selling',
  'Premium',
];

const PLATFORMS = ['Instagram', 'TikTok', 'WhatsApp', 'Facebook', 'Threads', 'Marketplace'];

export function BrandProductsView() {
  const {
    user,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    products,
    setSelectedProductId,
    openStudioWithTool,
    notify,
  } = useMarketScale();

  const [activeTab, setActiveTab] = useState<'products' | 'business'>('products');

  // Business Modal State
  const [bizModalOpen, setBizModalOpen] = useState(false);
  const [editingBiz, setEditingBiz] = useState<BusinessProfile | null>(null);
  const [bizForm, setBizForm] = useState({
    businessName: '',
    businessCategory: 'Food & Beverage',
    businessType: 'UMKM',
    description: '',
    targetAudience: '',
    brandVoice: ['Friendly', 'Santai'] as string[],
    brandColors: ['#0C7D9B'] as string[],
    primaryPlatform: 'Instagram',
    marketingGoals: '',
    usp: '',
    contactInfo: '',
    socialLink: '',
    logoDataUrl: '',
  });
  const [savingBiz, setSavingBiz] = useState(false);

  // Product Modal State
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [prodForm, setProdForm] = useState({
    businessId: '',
    name: '',
    category: 'Food & Beverage',
    description: '',
    price: '',
    promoPrice: '',
    targetAudience: '',
    features: '',
    benefits: '',
    usp: '',
    additionalInfo: '',
    imageDataUrl: '',
    status: 'active' as Product['status'],
  });
  const [savingProd, setSavingProd] = useState(false);

  const openNewBusiness = () => {
    setEditingBiz(null);
    setBizForm({
      businessName: '',
      businessCategory: 'Food & Beverage',
      businessType: 'UMKM',
      description: '',
      targetAudience: '',
      brandVoice: ['Friendly'],
      brandColors: ['#0C7D9B'],
      primaryPlatform: 'Instagram',
      marketingGoals: '',
      usp: '',
      contactInfo: '',
      socialLink: '',
      logoDataUrl: '',
    });
    setBizModalOpen(true);
  };

  const openEditBusiness = (b: BusinessProfile) => {
    setEditingBiz(b);
    setBizForm({
      businessName: b.businessName,
      businessCategory: b.businessCategory,
      businessType: b.businessType || 'UMKM',
      description: b.description || '',
      targetAudience: b.targetAudience || '',
      brandVoice: b.brandVoice?.length ? b.brandVoice : ['Friendly'],
      brandColors: b.brandColors?.length ? b.brandColors : ['#0C7D9B'],
      primaryPlatform: b.primaryPlatform || 'Instagram',
      marketingGoals: b.marketingGoals || '',
      usp: b.usp || '',
      contactInfo: b.contactInfo || '',
      socialLink: b.socialLink || '',
      logoDataUrl: b.logoDataUrl || '',
    });
    setBizModalOpen(true);
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !bizForm.businessName.trim()) {
      notify('Nama bisnis wajib diisi.', 'error');
      return;
    }
    setSavingBiz(true);
    try {
      if (editingBiz) {
        await updateBusiness(user.uid, editingBiz.id, bizForm);
        notify('Profil bisnis diperbarui.', 'success');
      } else {
        const id = await createBusiness(user.uid, bizForm);
        setSelectedBusinessId(id);
        notify('Profil bisnis ditambahkan.', 'success');
      }
      setBizModalOpen(false);
    } catch (err) {
      console.error(err);
      notify('Gagal menyimpan profil bisnis.', 'error');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleDeleteBusiness = async (b: BusinessProfile) => {
    if (!user) return;
    try {
      await deleteBusiness(user.uid, b.id);
      notify(`Bisnis "${b.businessName}" dihapus.`, 'info');
    } catch {
      notify('Gagal menghapus bisnis.', 'error');
    }
  };

  const openNewProduct = () => {
    setEditingProd(null);
    setProdForm({
      businessId: selectedBusinessId || businesses[0]?.id || '',
      name: '',
      category: businesses.find((b) => b.id === selectedBusinessId)?.businessCategory || 'Food & Beverage',
      description: '',
      price: '',
      promoPrice: '',
      targetAudience: '',
      features: '',
      benefits: '',
      usp: '',
      additionalInfo: '',
      imageDataUrl: '',
      status: 'active',
    });
    setProdModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProd(p);
    setProdForm({
      businessId: p.businessId || '',
      name: p.name,
      category: p.category,
      description: p.description || '',
      price: p.price ? String(p.price) : '',
      promoPrice: p.promoPrice ? String(p.promoPrice) : '',
      targetAudience: p.targetAudience || '',
      features: p.features || '',
      benefits: p.benefits || '',
      usp: p.usp || '',
      additionalInfo: p.additionalInfo || '',
      imageDataUrl: p.imageDataUrl || '',
      status: p.status || 'active',
    });
    setProdModalOpen(true);
  };

  const handleDuplicateProduct = async (p: Product) => {
    if (!user) return;
    try {
      await createProduct(user.uid, {
        businessId: p.businessId || '',
        name: `${p.name} (Salinan)`,
        category: p.category,
        description: p.description,
        price: p.price,
        promoPrice: p.promoPrice,
        targetAudience: p.targetAudience,
        features: p.features,
        benefits: p.benefits,
        usp: p.usp,
        additionalInfo: p.additionalInfo,
        imageDataUrl: p.imageDataUrl,
        status: 'draft',
      });
      notify('Produk berhasil diduplikasi.', 'success');
    } catch {
      notify('Gagal menduplikasi produk.', 'error');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !prodForm.name.trim()) {
      notify('Nama produk wajib diisi.', 'error');
      return;
    }
    setSavingProd(true);
    try {
      const payload = {
        businessId: prodForm.businessId,
        name: prodForm.name.trim(),
        category: prodForm.category.trim() || 'Umum',
        description: prodForm.description.trim(),
        price: Number(prodForm.price) || 0,
        promoPrice: Number(prodForm.promoPrice) || 0,
        targetAudience: prodForm.targetAudience.trim(),
        features: prodForm.features.trim(),
        benefits: prodForm.benefits.trim(),
        usp: prodForm.usp.trim(),
        additionalInfo: prodForm.additionalInfo.trim(),
        imageDataUrl: prodForm.imageDataUrl,
        status: prodForm.status,
      };
      if (editingProd) {
        await updateProduct(user.uid, editingProd.id, payload);
        notify('Data produk diperbarui.', 'success');
      } else {
        const id = await createProduct(user.uid, payload);
        setSelectedProductId(id);
        notify('Produk berhasil ditambahkan.', 'success');
      }
      setProdModalOpen(false);
    } catch (err) {
      console.error(err);
      notify('Gagal menyimpan produk.', 'error');
    } finally {
      setSavingProd(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!user) return;
    try {
      await deleteProduct(user.uid, p.id);
      notify(`Produk "${p.name}" dihapus.`, 'info');
    } catch {
      notify('Gagal menghapus produk.', 'error');
    }
  };

  const handleUploadImage = async (
    file: File | undefined,
    target: 'product' | 'logo'
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, target === 'logo' ? 400 : 840, target === 'logo' ? 180_000 : 350_000);
      if (target === 'product') {
        setProdForm((prev) => ({ ...prev, imageDataUrl: dataUrl }));
      } else {
        setBizForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      }
      notify('Gambar berhasil diunggah dan dioptimalkan.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengunggah gambar.', 'error');
    }
  };

  const toggleBizVoice = (v: string) => {
    setBizForm((prev) => ({
      ...prev,
      brandVoice: prev.brandVoice.includes(v)
        ? prev.brandVoice.filter((item) => item !== v)
        : prev.brandVoice.length < 10
        ? [...prev.brandVoice, v]
        : prev.brandVoice,
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1B2230]">Brand & Katalog Produk</h1>
          <p className="text-sm text-[#5A667A] mt-0.5">
            Konteks bisnis dan produk digunakan AI sebagai sumber fakta utama saat menulis konten.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE3EC] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'products' ? 'bg-[#E6F6FA] text-[#09647D]' : 'text-[#5A667A] hover:text-[#1B2230]'
              }`}
            >
              Produk ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('business')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'business' ? 'bg-[#E6F6FA] text-[#09647D]' : 'text-[#5A667A] hover:text-[#1B2230]'
              }`}
            >
              Profil Bisnis ({businesses.length})
            </button>
          </div>

          <button
            type="button"
            onClick={activeTab === 'products' ? openNewProduct : openNewBusiness}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {activeTab === 'products' ? 'Tambah Produk' : 'Tambah Bisnis'}
          </button>
        </div>
      </div>

      {/* Products Tab */}
      {activeTab === 'products' && (
        <>
          {products.length === 0 ? (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center mx-auto">
                <Package className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1B2230]">Belum Ada Produk</h2>
              <p className="text-sm text-[#5A667A] max-w-md mx-auto">
                Tambahkan produk agar AI dapat membuat konten yang lebih relevan.
              </p>
              <button
                type="button"
                onClick={openNewProduct}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Tambah Produk
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[#F4F7FA] border-b border-[#DCE3EC] relative overflow-hidden flex items-center justify-center">
                      {product.imageDataUrl ? (
                        <img
                          src={product.imageDataUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center p-4 text-[#5A667A]">
                          <Package className="w-8 h-8 mx-auto mb-1.5 opacity-40" />
                          <p className="text-xs">Belum ada foto produk</p>
                        </div>
                      )}
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#5A667A]">
                        <span>{product.category}</span>
                        <span>
                          {product.status === 'active'
                            ? 'Aktif'
                            : product.status === 'draft'
                            ? 'Draft'
                            : 'Diarsipkan'}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-[#1B2230] leading-snug">{product.name}</h3>

                      <div className="flex items-baseline gap-2 tabular-nums">
                        {product.promoPrice > 0 ? (
                          <>
                            <span className="text-sm font-bold text-[#059669]">
                              {formatIDR(product.promoPrice)}
                            </span>
                            <span className="text-xs text-[#5A667A] line-through">
                              {formatIDR(product.price)}
                            </span>
                          </>
                        ) : (
                          <span className="text-sm font-semibold text-[#1B2230]">
                            {product.price > 0 ? formatIDR(product.price) : 'Harga belum diatur'}
                          </span>
                        )}
                      </div>

                      {product.description && (
                        <p className="text-xs text-[#5A667A] line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-[#DCE3EC] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProductId(product.id);
                        openStudioWithTool('caption');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Buat Konten
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditProduct(product)}
                        title="Edit produk"
                        className="p-1.5 text-[#5A667A] hover:text-[#1B2230] hover:bg-[#F4F7FA] rounded-lg"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateProduct(product)}
                        title="Duplikat produk"
                        className="p-1.5 text-[#5A667A] hover:text-[#1B2230] hover:bg-[#F4F7FA] rounded-lg"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        title="Hapus produk"
                        className="p-1.5 text-[#5A667A] hover:text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Business Tab */}
      {activeTab === 'business' && (
        <>
          {businesses.length === 0 ? (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center mx-auto">
                <Briefcase className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1B2230]">Belum Ada Profil Bisnis</h2>
              <p className="text-sm text-[#5A667A] max-w-md mx-auto">
                Tambahkan profil bisnis agar gaya bahasa, target pelanggan, dan USP selalu konsisten di setiap konten.
              </p>
              <button
                type="button"
                onClick={openNewBusiness}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Buat Profil Bisnis
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {businesses.map((biz) => {
                const isSelected = biz.id === selectedBusinessId;
                return (
                  <div
                    key={biz.id}
                    className={`bg-white border rounded-xl p-5 space-y-4 ${
                      isSelected ? 'border-[#0C7D9B]' : 'border-[#DCE3EC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        {biz.logoDataUrl ? (
                          <img
                            src={biz.logoDataUrl}
                            alt={biz.businessName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover border border-[#DCE3EC] shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center font-bold text-lg shrink-0">
                            {biz.businessName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-[#5A667A]">
                            {biz.businessCategory} · {biz.primaryPlatform || 'Instagram'}
                          </p>
                          <h3 className="text-base font-bold text-[#1B2230] truncate">{biz.businessName}</h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditBusiness(biz)}
                          className="p-1.5 text-[#5A667A] hover:text-[#1B2230] hover:bg-[#F4F7FA] rounded-lg"
                          title="Edit bisnis"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBusiness(biz)}
                          className="p-1.5 text-[#5A667A] hover:text-red-600 hover:bg-red-50 rounded-lg"
                          title="Hapus bisnis"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {biz.description && (
                      <p className="text-xs text-[#5A667A] leading-relaxed">{biz.description}</p>
                    )}

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#DCE3EC] text-xs">
                      <div>
                        <p className="text-[#5A667A]">Target Pelanggan</p>
                        <p className="font-medium text-[#1B2230] mt-0.5">{biz.targetAudience || '-'}</p>
                      </div>
                      <div>
                        <p className="text-[#5A667A]">Brand Voice</p>
                        <p className="font-medium text-[#1B2230] mt-0.5">
                          {biz.brandVoice?.length ? biz.brandVoice.join(' · ') : '-'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBusinessId(biz.id);
                          notify(`Konteks aktif: ${biz.businessName}`, 'info');
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-[#E6F6FA] border-[#0C7D9B] text-[#09647D]'
                            : 'bg-white border-[#DCE3EC] text-[#1B2230] hover:bg-[#F4F7FA]'
                        }`}
                      >
                        {isSelected ? 'Sedang Aktif' : 'Jadikan Konteks Aktif'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBusinessId(biz.id);
                          openStudioWithTool('ideas');
                        }}
                        className="text-xs font-medium text-[#0C7D9B] hover:text-[#09647D]"
                      >
                        Buat Ide untuk Bisnis Ini →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Business Form Modal */}
      {bizModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl max-w-2xl w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3EC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1B2230]">
                {editingBiz ? 'Edit Profil Bisnis' : 'Tambah Profil Bisnis'}
              </h2>
              <button
                type="button"
                onClick={() => setBizModalOpen(false)}
                className="p-1 text-[#5A667A] hover:text-[#1B2230]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBusiness} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Bisnis *</label>
                  <input
                    type="text"
                    required
                    value={bizForm.businessName}
                    onChange={(e) => setBizForm((p) => ({ ...p, businessName: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Kategori Bisnis</label>
                  <select
                    value={bizForm.businessCategory}
                    onChange={(e) => setBizForm((p) => ({ ...p, businessCategory: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                  >
                    {BUSINESS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Jenis Usaha</label>
                  <input
                    type="text"
                    value={bizForm.businessType}
                    onChange={(e) => setBizForm((p) => ({ ...p, businessType: e.target.value }))}
                    placeholder="Contoh: Kedai Kopi / Brand Hijab / Reseller"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Platform Utama</label>
                  <select
                    value={bizForm.primaryPlatform}
                    onChange={(e) => setBizForm((p) => ({ ...p, primaryPlatform: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                  >
                    {PLATFORMS.map((pl) => (
                      <option key={pl} value={pl}>
                        {pl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Deskripsi Bisnis</label>
                <textarea
                  rows={2}
                  value={bizForm.description}
                  onChange={(e) => setBizForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Target Audience</label>
                  <input
                    type="text"
                    value={bizForm.targetAudience}
                    onChange={(e) => setBizForm((p) => ({ ...p, targetAudience: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Tujuan Marketing</label>
                  <input
                    type="text"
                    value={bizForm.marketingGoals}
                    onChange={(e) => setBizForm((p) => ({ ...p, marketingGoals: e.target.value }))}
                    placeholder="Contoh: Naikkan repeat order & awareness"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Unique Selling Proposition (USP)</label>
                <input
                  type="text"
                  value={bizForm.usp}
                  onChange={(e) => setBizForm((p) => ({ ...p, usp: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Kontak / WhatsApp Order</label>
                  <input
                    type="text"
                    value={bizForm.contactInfo}
                    onChange={(e) => setBizForm((p) => ({ ...p, contactInfo: e.target.value }))}
                    placeholder="Contoh: WA 0812-xxxx-xxxx"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Website / Media Sosial</label>
                  <input
                    type="text"
                    value={bizForm.socialLink}
                    onChange={(e) => setBizForm((p) => ({ ...p, socialLink: e.target.value }))}
                    placeholder="@namabrand"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1.5">Brand Voice</label>
                <div className="flex flex-wrap gap-1.5">
                  {BRAND_VOICES.map((v) => {
                    const active = bizForm.brandVoice.includes(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => toggleBizVoice(v)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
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

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1.5">Logo Brand (Opsional)</label>
                <div className="flex items-center gap-3">
                  {bizForm.logoDataUrl && (
                    <img
                      src={bizForm.logoDataUrl}
                      alt="Logo"
                      className="w-12 h-12 rounded-lg object-cover border border-[#DCE3EC]"
                    />
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    {bizForm.logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e.target.files?.[0], 'logo')}
                    />
                  </label>
                  {bizForm.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setBizForm((p) => ({ ...p, logoDataUrl: '' }))}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#DCE3EC] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBizModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#5A667A] hover:text-[#1B2230]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingBiz}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60"
                >
                  {savingBiz ? 'Menyimpan...' : 'Simpan Profil Bisnis'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Form Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl max-w-2xl w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3EC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1B2230]">
                {editingProd ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                className="p-1 text-[#5A667A] hover:text-[#1B2230]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Photo upload */}
              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1.5">
                  Foto Produk (JPG / PNG / WEBP — untuk referensi AI multimodal)
                </label>
                <div className="flex items-center gap-4">
                  {prodForm.imageDataUrl ? (
                    <img
                      src={prodForm.imageDataUrl}
                      alt="Preview produk"
                      className="w-20 h-20 rounded-lg object-cover border border-[#DCE3EC]"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-lg bg-[#F4F7FA] border border-dashed border-[#DCE3EC] flex items-center justify-center text-[#5A667A]">
                      <Package className="w-6 h-6 opacity-50" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg cursor-pointer">
                      <ImagePlus className="w-4 h-4" />
                      {prodForm.imageDataUrl ? 'Ganti Foto' : 'Upload Foto Produk'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e.target.files?.[0], 'product')}
                      />
                    </label>
                    {prodForm.imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setProdForm((p) => ({ ...p, imageDataUrl: '' }))}
                        className="block text-xs text-red-600 hover:underline"
                      >
                        Hapus foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Produk *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Contoh: Es Kopi Susu Gula Aren 250ml"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Kategori Produk *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.category}
                    onChange={(e) => setProdForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Harga Normal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={prodForm.price}
                    onChange={(e) => setProdForm((p) => ({ ...p, price: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Harga Promo (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={prodForm.promoPrice}
                    onChange={(e) => setProdForm((p) => ({ ...p, promoPrice: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Status</label>
                  <select
                    value={prodForm.status}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, status: e.target.value as Product['status'] }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                  >
                    <option value="active">Aktif</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Diarsipkan</option>
                  </select>
                </div>
              </div>

              {businesses.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Bisnis Pemilik Produk</label>
                  <select
                    value={prodForm.businessId}
                    onChange={(e) => setProdForm((p) => ({ ...p, businessId: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                  >
                    <option value="">-- Pilih Bisnis --</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.businessName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Deskripsi Produk</label>
                <textarea
                  rows={2}
                  value={prodForm.description}
                  onChange={(e) => setProdForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Fitur / Komposisi Nyata</label>
                  <textarea
                    rows={2}
                    value={prodForm.features}
                    onChange={(e) => setProdForm((p) => ({ ...p, features: e.target.value }))}
                    placeholder="Contoh: Espresso arabika, susu segar, gula aren organik"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Manfaat untuk Pelanggan</label>
                  <textarea
                    rows={2}
                    value={prodForm.benefits}
                    onChange={(e) => setProdForm((p) => ({ ...p, benefits: e.target.value }))}
                    placeholder="Contoh: Bantu tetap fokus saat kerja tanpa rasa pahit berlebih"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Keunggulan Produk (USP)</label>
                  <input
                    type="text"
                    value={prodForm.usp}
                    onChange={(e) => setProdForm((p) => ({ ...p, usp: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Target Pembeli Spesifik</label>
                  <input
                    type="text"
                    value={prodForm.targetAudience}
                    onChange={(e) => setProdForm((p) => ({ ...p, targetAudience: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Informasi Tambahan</label>
                <input
                  type="text"
                  value={prodForm.additionalInfo}
                  onChange={(e) => setProdForm((p) => ({ ...p, additionalInfo: e.target.value }))}
                  placeholder="Contoh: Tersedia di GoFood, GrabFood, & Shopee"
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>

              <div className="pt-3 border-t border-[#DCE3EC] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProdModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#5A667A] hover:text-[#1B2230]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProd}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg transition-colors disabled:opacity-60"
                >
                  {savingProd ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
