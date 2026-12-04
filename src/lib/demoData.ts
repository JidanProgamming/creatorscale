import {
  AIUsageRecord,
  BusinessProfile,
  CalendarItem,
  ChatMessage,
  ChatSession,
  ContentFolder,
  ContentGeneration,
  Product,
  SavedContent,
  SocialChannel,
  UserProfile,
} from '../types/marketscale';

export const DEMO_UID = 'demo-creatorscale-user';
export const DEMO_CREDENTIALS = {
  email: 'demo@creatorscale.id',
  password: 'DemoUMKM2026',
  name: 'Raka Pratama (Akun Demo)',
};

export interface DemoWorkspaceState {
  profile: UserProfile;
  businesses: BusinessProfile[];
  products: Product[];
  generations: ContentGeneration[];
  folders: ContentFolder[];
  savedContents: SavedContent[];
  calendarItems: CalendarItem[];
  aiUsage: AIUsageRecord[];
  chatSessions: ChatSession[];
  chatMessages: Record<string, ChatMessage[]>;
  socialChannels: SocialChannel[];
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function dateOffsetYmd(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function createProductSvgThumbnail(bgHex: string, accentHex: string, label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgHex}"/>
        <stop offset="100%" stop-color="#1B202C"/>
      </linearGradient>
    </defs>
    <rect width="400" height="300" fill="url(#g)"/>
    <circle cx="310" cy="70" r="65" fill="${accentHex}" fill-opacity="0.16"/>
    <circle cx="95" cy="235" r="55" fill="${accentHex}" fill-opacity="0.12"/>
    <rect x="145" y="72" width="110" height="145" rx="16" fill="#FFFFFF" fill-opacity="0.1" stroke="${accentHex}" stroke-opacity="0.65" stroke-width="2"/>
    <rect x="172" y="54" width="56" height="18" rx="6" fill="${accentHex}"/>
    <rect x="163" y="122" width="74" height="44" rx="8" fill="${accentHex}" fill-opacity="0.22"/>
    <text x="200" y="252" text-anchor="middle" fill="#E2E8F0" font-family="sans-serif" font-size="14" font-weight="600">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createInitialDemoState(): DemoWorkspaceState {
  const nowIso = new Date().toISOString();

  const bizKopiId = 'demo-biz-kopi-senja';
  const bizBakeryId = 'demo-biz-senja-bakery';

  const prodKopiId = 'demo-prod-kopi-aren';
  const prodBundleId = 'demo-prod-bundling-sore';
  const prodMatchaId = 'demo-prod-matcha-oat';
  const prodCroissantId = 'demo-prod-croissant';

  const folderPromoId = 'demo-folder-promo';
  const folderVideoId = 'demo-folder-video';
  const folderWaId = 'demo-folder-wa';

  const chat1Id = 'demo-chat-1';
  const chat2Id = 'demo-chat-2';

  return {
    profile: {
      uid: DEMO_UID,
      name: DEMO_CREDENTIALS.name,
      email: DEMO_CREDENTIALS.email,
      avatarUrl: '',
      plan: 'free',
      preferredModel: 'gemini-4-hydrogen',
      onboardingCompleted: true,
      createdAt: daysAgoIso(18),
      updatedAt: nowIso,
    },
    businesses: [
      {
        id: bizKopiId,
        userId: DEMO_UID,
        businessName: 'Kopi Senja Nusantara',
        businessCategory: 'Food & Beverage',
        businessType: 'Kedai Kopi & Minuman Botolan',
        description:
          'Kedai kopi lokal yang menyajikan racikan espresso arabika Gayo dan gula aren organik dalam kemasan botolan siap minum untuk menemani aktivitas kerja.',
        targetAudience: 'Pekerja kantoran muda, freelancer, dan mahasiswa usia 20–35 tahun di area perkotaan',
        brandVoice: ['Santai', 'Friendly', 'Storytelling'],
        brandColors: ['#0C7D9B', '#3BC2DF', '#1B202C'],
        primaryPlatform: 'Instagram',
        marketingGoals: 'Meningkatkan repeat order kopi botolan dan penjualan paket bundling sore',
        usp: '100% espresso arabika Gayo fresh-brewed & gula aren organik tanpa pemanis buatan',
        contactInfo: 'WhatsApp 0812-8890-4411',
        socialLink: '@kopisenja.nusantara',
        logoDataUrl: '',
        createdAt: daysAgoIso(18),
        updatedAt: daysAgoIso(1),
      },
      {
        id: bizBakeryId,
        userId: DEMO_UID,
        businessName: 'Senja Bakehouse',
        businessCategory: 'Food & Beverage',
        businessType: 'Artisan Bakery Rumahan',
        description:
          'Bakery rumahan yang memproduksi croissant dan pastry berlapis renyah setiap pagi menggunakan mentega murni tanpa bahan pengawet.',
        targetAudience: 'Keluarga muda dan pecinta pastry pendamping kopi',
        brandVoice: ['Elegan', 'Friendly', 'Soft Selling'],
        brandColors: ['#0C7D9B', '#F59E0B'],
        primaryPlatform: 'TikTok',
        marketingGoals: 'Meningkatkan pre-order harian sarapan dan hampers akhir pekan',
        usp: 'Dipanggang fresh tiap pagi dengan 100% pure butter tanpa pengawet',
        contactInfo: 'WhatsApp 0812-8890-4412',
        socialLink: '@senjabakehouse',
        logoDataUrl: '',
        createdAt: daysAgoIso(12),
        updatedAt: daysAgoIso(2),
      },
    ],
    products: [
      {
        id: prodKopiId,
        userId: DEMO_UID,
        businessId: bizKopiId,
        name: 'Es Kopi Susu Gula Aren 250ml',
        category: 'Minuman Kopi Botolan',
        description:
          'Perpaduan double shot espresso arabika Gayo, susu segar pasteurisasi, dan sirup gula aren organik dalam botol higienis 250ml.',
        price: 22000,
        promoPrice: 18000,
        targetAudience: 'Karyawan & mahasiswa yang butuh kopi praktis sebelum kerja atau kuliah',
        features: 'Double shot arabika Gayo, susu segar UHT full cream, gula aren organik asli, tahan 3 hari di kulkas',
        benefits: 'Bantu jaga fokus kerja tanpa rasa terlalu manis atau getir berlebih, tinggal tuang es batu',
        usp: 'Rasa creamy seimbang dengan gula aren murni tanpa sirup sintetik',
        additionalInfo: 'Tersedia level gula normal dan less sugar; dikirim dingin dengan ice gel',
        imageDataUrl: createProductSvgThumbnail('#0E2F44', '#3BC2DF', 'Kopi Susu Gula Aren 250ml'),
        status: 'active',
        createdAt: daysAgoIso(16),
        updatedAt: daysAgoIso(1),
      },
      {
        id: prodBundleId,
        userId: DEMO_UID,
        businessId: bizKopiId,
        name: 'Paket Bundling Kerja Sore (2 Kopi + 1 Croissant)',
        category: 'Paket Hemat',
        description:
          'Paket combo berisi 2 botol Es Kopi Susu Gula Aren 250ml dan 1 Butter Croissant panggang pagi untuk teman lembur atau kerja bareng rekan.',
        price: 65000,
        promoPrice: 52000,
        targetAudience: 'Tim kantor kecil, pasangan WFH, dan mahasiswa tugas kelompok',
        features: '2 botol kopi 250ml bebas pilih varian + 1 butter croissant fresh + kemasan box aman kirim',
        benefits: 'Lebih hemat Rp13.000 dibanding beli satuan, praktis untuk camilan sore bareng teman',
        usp: 'Kombinasi kopi fresh-brewed dan pastry renyah siap santap dalam 1 pengiriman',
        additionalInfo: 'Berlaku pemesanan jam 13.00–17.00 setiap hari kerja',
        imageDataUrl: createProductSvgThumbnail('#122B3F', '#22D3EE', 'Bundling Kerja Sore'),
        status: 'active',
        createdAt: daysAgoIso(10),
        updatedAt: daysAgoIso(1),
      },
      {
        id: prodMatchaId,
        userId: DEMO_UID,
        businessId: bizKopiId,
        name: 'Matcha Oat Latte Artisan 250ml',
        category: 'Minuman Non-Kopi',
        description:
          'Matcha ceremonial grade dikocok halus bersama susu oat creamy yang ramah di lambung dan bebas laktosa.',
        price: 28000,
        promoPrice: 0,
        targetAudience: 'Pecinta matcha dan pelanggan yang menghindari susu sapi atau kafein tinggi',
        features: 'Pure Uji matcha powder, oat milk creamy, tanpa perisa buatan',
        benefits: 'Energi tenang lebih lama tanpa berdebar, aman untuk lambung sensitif',
        usp: 'Menggunakan pure Uji matcha tanpa campuran krimer nabati berlebih',
        additionalInfo: 'Cocok diminum dingin langsung dari kulkas',
        imageDataUrl: createProductSvgThumbnail('#0D3B3E', '#34D399', 'Matcha Oat Latte 250ml'),
        status: 'active',
        createdAt: daysAgoIso(8),
        updatedAt: daysAgoIso(3),
      },
      {
        id: prodCroissantId,
        userId: DEMO_UID,
        businessId: bizBakeryId,
        name: 'Butter Croissant Panggang Harian',
        category: 'Pastry & Bakery',
        description:
          'Croissant klasik dengan 27 lapisan adonan renyah di luar dan lembut berongga di dalam menggunakan mentega murni.',
        price: 24000,
        promoPrice: 0,
        targetAudience: 'Pencinta sarapan ringan, kopi pagi, dan pembeli hampers',
        features: 'Pure unsalted butter, fermentasi adonan 24 jam, dipanggang setiap pukul 06.00',
        benefits: 'Aroma butter autentik dan tekstur renyah tahan lama meski dipanaskan ulang',
        usp: 'Tanpa margarin campuran dan tanpa pengembang instan',
        additionalInfo: 'Pre-order H-1 untuk pembelian box isi 6',
        imageDataUrl: createProductSvgThumbnail('#27221B', '#F59E0B', 'Butter Croissant'),
        status: 'draft',
        createdAt: daysAgoIso(5),
        updatedAt: daysAgoIso(2),
      },
    ],
    generations: [
      {
        id: 'demo-gen-1',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodKopiId,
        toolType: 'caption',
        platform: 'Instagram',
        title: 'Caption Instagram — Es Kopi Susu Gula Aren 250ml',
        inputSummary: 'Instagram · Soft Selling · Sedang',
        model: 'gemini-4-hydrogen',
        provider: 'google-gemini',
        durationMs: 2100,
        status: 'success',
        createdAt: daysAgoIso(0),
        outputData: {
          openingLine: 'Jam 2 siang mulai ngantuk di depan laptop, tapi malas keluar cari kopi?',
          body: 'Simpan stok Es Kopi Susu Gula Aren 250ml dari Kopi Senja Nusantara di kulkas kamu. Dibuat dari espresso arabika Gayo yang di-brew fresh setiap pagi, dipadu susu segar dan gula aren organik tanpa pemanis buatan.\n\nRasanya pas—creamy, tidak terlalu manis, dan praktis tinggal tuang ke gelas es batu.',
          cta: 'Stok hari ini lagi promo Rp18.000/botol (normal Rp22.000). Chat WhatsApp 0812-8890-4411 sekarang sebelum batch sore habis!',
          hashtags: ['#KopiSenjaNusantara', '#EsKopiSusuGulaAren', '#KopiBotolan', '#TemanKerja', '#KopiUMKM'],
          fullCaption:
            'Jam 2 siang mulai ngantuk di depan laptop, tapi malas keluar cari kopi?\n\nSimpan stok Es Kopi Susu Gula Aren 250ml dari Kopi Senja Nusantara di kulkas kamu. Dibuat dari espresso arabika Gayo yang di-brew fresh setiap pagi, dipadu susu segar dan gula aren organik tanpa pemanis buatan.\n\nRasanya pas—creamy, tidak terlalu manis, dan praktis tinggal tuang ke gelas es batu.\n\nStok hari ini lagi promo Rp18.000/botol (normal Rp22.000). Chat WhatsApp 0812-8890-4411 sekarang sebelum batch sore habis!\n\n#KopiSenjaNusantara #EsKopiSusuGulaAren #KopiBotolan #TemanKerja #KopiUMKM',
          alternatives: [
            'Rahasia fokus kerja sampai sore tanpa drama kemanisan: Es Kopi Susu Gula Aren 250ml dengan arabika Gayo & gula aren murni. Lagi promo Rp18.000 hari ini!',
            'Buka kulkas, tuang es batu, langsung siap kerja. Cobain kopi botolan Kopi Senja Nusantara dengan gula aren organik asli—pesan via WA 0812-8890-4411.',
          ],
        },
      },
      {
        id: 'demo-gen-2',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodBundleId,
        toolType: 'video-script',
        platform: 'TikTok',
        title: 'Script Video 30 detik — Paket Bundling Kerja Sore',
        inputSummary: 'TikTok · Product Promotion · 30 detik',
        model: 'gemini-4-hydrogen',
        provider: 'google-gemini',
        durationMs: 2850,
        status: 'success',
        createdAt: daysAgoIso(1),
        outputData: {
          title: 'Paket Bundling Kerja Sore Hemat Rp13.000',
          totalDuration: '30 detik',
          platform: 'TikTok',
          scenes: [
            {
              sceneNumber: 1,
              sectionLabel: 'Hook (0–3 detik)',
              duration: '3 detik',
              visual: 'Close-up tangan menuang es kopi susu ke gelas penuh es batu, lalu membelah butter croissant hangat.',
              cameraDirection: 'Angle 45 derajat dari atas, pencahayaan alami dekat jendela.',
              voiceover: 'Kerja sore paling enak ditemenin kopi dingin plus croissant renyah, tapi tetap hemat?',
              onScreenText: 'Combo Kerja Sore Hemat Rp13.000!',
              transitionSuggestion: 'Cut cepat mengikuti suara es batu jatuh',
              soundSuggestion: 'Suara ASMR es batu & rekahan croissant',
            },
            {
              sceneNumber: 2,
              sectionLabel: 'Isi Paket & Keunggulan (4–20 detik)',
              duration: '17 detik',
              visual: 'Tunjukkan 2 botol Es Kopi Susu Gula Aren 250ml dan 1 box Butter Croissant berjejer rapi di meja kerja.',
              cameraDirection: 'Panning halus dari botol kopi ke laptop yang menyala.',
              voiceover:
                'Di Paket Bundling Kerja Sore Kopi Senja, kamu dapat 2 botol kopi arabika Gayo gula aren murni plus 1 butter croissant yang dipanggang fresh tiap pagi.',
              onScreenText: '2 Kopi 250ml + 1 Butter Croissant = Rp52.000',
              transitionSuggestion: 'Swipe kiri ke foto harga promo',
              soundSuggestion: 'Musik lo-fi akustik santai volume rendah',
            },
            {
              sceneNumber: 3,
              sectionLabel: 'CTA Penutup (21–30 detik)',
              duration: '10 detik',
              visual: 'Box paket ditutup rapi dengan stiker brand, siap dikirim.',
              cameraDirection: 'Medium shot dengan teks harga dicoret Rp65.000 menjadi Rp52.000.',
              voiceover: 'Normalnya 65 ribu, khusus jam 1 sampai 5 sore cuma 52 ribu. Klik link bio atau chat WhatsApp kami sekarang!',
              onScreenText: 'Order Jam 13.00–17.00 · WA 0812-8890-4411',
              transitionSuggestion: 'Fade out dengan logo Kopi Senja',
              soundSuggestion: 'Bell notification ringan di akhir',
            },
          ],
          fullVoiceover:
            'Kerja sore paling enak ditemenin kopi dingin plus croissant renyah, tapi tetap hemat? Di Paket Bundling Kerja Sore Kopi Senja, kamu dapat 2 botol kopi arabika Gayo gula aren murni plus 1 butter croissant yang dipanggang fresh tiap pagi. Normalnya 65 ribu, khusus jam 1 sampai 5 sore cuma 52 ribu. Klik link bio atau chat WhatsApp kami sekarang!',
          closingNotes: 'Rekam di dekat jendela pukul 15.00 untuk pencahayaan hangat yang mendukung nuansa senja.',
        },
      },
      {
        id: 'demo-gen-3',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodKopiId,
        toolType: 'ideas',
        platform: 'Instagram',
        title: '5 Ide Konten — Es Kopi Susu Gula Aren 250ml',
        inputSummary: 'Instagram · 5 ide · Educational, Promotional, Product Showcase',
        model: 'gemini-4-hydrogen',
        provider: 'google-gemini',
        durationMs: 2400,
        status: 'success',
        createdAt: daysAgoIso(2),
        outputData: {
          ideas: [
            {
              title: 'Kenapa Gula Aren Asli Beda Rasanya dari Sirup Biasa?',
              pillar: 'Educational',
              concept: 'Bandingkan tekstur dan aroma gula aren organik cair vs sirup gula biasa saat dituang ke espresso.',
              hook: 'Pernah minum kopi gula aren tapi rasanya cuma manis doang?',
              format: 'Reels / Carousel 5 Slide',
              recommendedPlatform: 'Instagram',
              goal: 'Membangun persepsi kualitas bahan baku premium',
              cta: 'Cobain bedanya di batch besok pagi, pesan via WhatsApp!',
              brief: 'Foto close-up gula aren cair yang kental saat dituangkan sebelum dicampur susu.',
            },
            {
              title: 'Cara Simpan Kopi Botolan Biar Tetap Enak Sampai 3 Hari',
              pillar: 'Tips & Tricks',
              concept: 'Tips praktis menyimpan kopi di rak tengah kulkas dan cara mengocok sebelum dituang ke es batu.',
              hook: 'Beli kopi botolan buat stok seminggu? Ini cara nyimpannya biar rasanya tetap fresh!',
              format: 'Reels 20 detik',
              recommendedPlatform: 'Instagram',
              goal: 'Mendorong pembelian lebih dari 1 botol per order',
              cta: 'Save video ini & order stok mingguanmu sekarang.',
              brief: 'Rekam membuka kulkas yang tertata rapi dengan 4 botol Es Kopi Susu.',
            },
            {
              title: 'POV: Morning Routine Sebelum Meeting Pukul 9',
              pillar: 'Lifestyle',
              concept: 'Video singkat menyiapkan meja kerja, menuang kopi dingin, dan langsung fokus kerja.',
              hook: 'Modal 30 detik sebelum meeting pagi, mood langsung aman.',
              format: 'TikTok / Reels',
              recommendedPlatform: 'TikTok',
              goal: 'Menampilkan produk secara natural dalam rutinitas pembeli',
              cta: 'Cek bio untuk pesan kopi pagi kamu hari ini.',
              brief: 'Gunakan suara gelas, es batu, dan ketikan keyboard.',
            },
            {
              title: 'Behind The Scenes: Seduh Batch Pagi Jam 06.30',
              pillar: 'Behind the Scenes',
              concept: 'Proses menggiling biji arabika Gayo, ekstraksi espresso, dan penyegelan botol higienis.',
              hook: 'Ini yang terjadi di dapur kami setiap jam 6 pagi sebelum kopimu dikirim.',
              format: 'Reels 30 detik',
              recommendedPlatform: 'Instagram',
              goal: 'Menumbuhkan kepercayaan terhadap kebersihan dan kesegaran produk',
              cta: 'Mau ikut batch pengiriman jam 10? Balas STORY ini!',
              brief: 'Ambil 4–5 klip pendek berdurasi 2 detik per langkah produksi.',
            },
            {
              title: 'Promo Hemat Akhir Pekan: Beli Paket Kerja Sore Lebih Untung',
              pillar: 'Promotional',
              concept: 'Breakdown harga satuan Rp65.000 vs harga bundling Rp52.000 dengan visual perbandingan jelas.',
              hook: 'Stop beli satuan kalau bisa hemat Rp13.000 buat ngopi sore berdua!',
              format: 'Single Poster / Carousel',
              recommendedPlatform: 'Instagram',
              goal: 'Meningkatkan rata-rata nilai transaksi',
              cta: 'Ketik "PAKET SORE" di WhatsApp 0812-8890-4411.',
              brief: 'Tampilkan 2 botol kopi + 1 croissant dengan angka penghematan jelas.',
            },
          ],
        },
      },
      {
        id: 'demo-gen-4',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodMatchaId,
        toolType: 'hooks',
        platform: 'TikTok',
        title: '5 Hook 3 Detik — Matcha Oat Latte Artisan 250ml',
        inputSummary: 'TikTok · Product Showcase',
        model: 'gemini-3.1-flash-lite',
        provider: 'google-gemini',
        durationMs: 1150,
        status: 'success',
        createdAt: daysAgoIso(3),
        outputData: {
          hooks: [
            {
              hookLine: 'Suka matcha tapi selalu enek atau kemanisan kalau beli di luar?',
              hookType: 'Problem-Solution',
              openingVisual: 'Menuang matcha hijau pekat perlahan ke atas susu oat putih dengan es batu.',
              sceneMovement: 'Slow motion close-up pusaran warna hijau dan putih.',
              hookGoal: 'Menarik penikmat matcha yang kecewa dengan rasa bubuk instan manis.',
            },
            {
              hookLine: 'Pengen fokus kerja tapi lambung nggak kuat minum kopi?',
              hookType: 'Relatable',
              openingVisual: 'Ekspresi memegang gelas kopi lalu digeser diganti botol Matcha Oat Latte.',
              sceneMovement: 'Hand-swap cepat di meja kerja.',
              hookGoal: 'Menyasar pekerja sensitif kafein/asam lambung.',
            },
            {
              hookLine: 'Ini beda warna Uji matcha murni vs campuran krimer yang sering kamu temui.',
              hookType: 'Unexpected Fact',
              openingVisual: 'Tunjukkan bubuk Uji matcha hijau cerah saat dikocok dengan chasen.',
              sceneMovement: 'Zoom-in ke tekstur busa halus matcha.',
              hookGoal: 'Mengedukasi kualitas bahan secara visual.',
            },
          ],
        },
      },
      {
        id: 'demo-gen-5',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodBundleId,
        toolType: 'promo',
        platform: 'Instagram, TikTok & WhatsApp',
        title: 'Strategi Promo Bundling — Paket Kerja Sore',
        inputSummary: 'Bundling · Akhir pekan & Jam 13.00–17.00',
        model: 'gemini-4-hydrogen',
        provider: 'google-gemini',
        durationMs: 1950,
        status: 'success',
        createdAt: daysAgoIso(4),
        outputData: {
          promoName: 'Bundling Kerja Sore Hemat Rp13.000',
          concept: 'Menggabungkan produk kopi terlaris dengan bakery margin sehat untuk menaikkan nilai order tanpa memangkas harga satuan kopi secara ekstrem.',
          mechanism: '2 botol Es Kopi Susu Gula Aren 250ml + 1 Butter Croissant seharga Rp52.000 (harga normal gabungan Rp65.000), berlaku pukul 13.00–17.00.',
          period: 'Setiap Senin–Jumat pukul 13.00–17.00',
          targetAudience: 'Karyawan kantor, tim kerja hybrid, dan mahasiswa',
          goal: 'Meningkatkan rata-rata nilai pesanan di jam sepi siang-sore',
          safetyWarning: 'Skema bundling menjaga margin tetap sehat karena biaya pengiriman dan pengemasan digabung dalam satu transaksi senilai Rp52.000.',
          headline: 'Jam Kritis Mulai Mengantuk? Paket Kerja Sore Cuma Rp52.000!',
          promoCopy: 'Dapat 2 botol Es Kopi Susu Gula Aren 250ml + 1 Butter Croissant panggang pagi. Hemat Rp13.000 dibanding beli satuan.',
          caption: 'Kerja sore sendirian atau bareng partner makin nikmat tanpa bikin dompet tipis! Pesan Paket Bundling Kerja Sore Rp52.000 (isi 2 kopi + 1 croissant) lewat WhatsApp 0812-8890-4411.',
          cta: 'Chat WA 0812-8890-4411 dengan format: PAKET SORE',
          visualIdea: 'Foto meja kerja kayu dengan 2 botol kopi dingin berembun, 1 croissant belah dua, dan badge harga Rp52.000.',
          recommendedChannels: ['Instagram Story', 'WhatsApp Broadcast', 'TikTok Video'],
        },
      },
      {
        id: 'demo-gen-6',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodKopiId,
        toolType: 'design-brief',
        platform: 'Instagram',
        title: 'Poster Brief (Instagram Feed) — Es Kopi Susu Gula Aren',
        inputSummary: 'Instagram Feed · 1080x1350 px · Modern Bersih',
        model: 'gemini-4-hydrogen',
        provider: 'google-gemini',
        durationMs: 2250,
        status: 'success',
        createdAt: daysAgoIso(5),
        outputData: {
          designConcept: 'Poster editorial bersih dengan fokus botol kopi berembun di tengah atas latar batu travertine dan bayangan senja hangat.',
          visualDirection: 'Komposisi minimalis yang memberi ruang napas luas agar harga promo Rp18.000 langsung terbaca dalam 2 detik.',
          layoutStructure: 'Sepertiga atas: Headline bold; Tengah: Produk utama; Sepertiga bawah: Detail bahan & bar CTA WhatsApp.',
          colorPalette: [
            { hex: '#1B202C', role: 'Teks Utama & Latar Elemen Kontras' },
            { hex: '#0C7D9B', role: 'Aksen CTA & Highlight Harga' },
            { hex: '#F4F7FA', role: 'Latar Bersih' },
          ],
          typographyDirection: 'Sans-serif tebal geometris untuk headline, sans-serif rapi untuk sub-teks harga.',
          productPlacement: 'Posisi tengah sedikit condong ke kanan dengan es batu dan biji kopi utuh di alasnya.',
          backgroundDirection: 'Permukaan meja batu natural terang dengan bayangan sinar matahari sore diagonal.',
          headline: 'Fokus Kerja Tanpa Ribet',
          supportingText: 'Es Kopi Susu Gula Aren 250ml · Arabika Gayo & Gula Aren Asli · Promo Rp18.000',
          ctaPlacement: 'Tombol/strip kontras di kanan bawah: Pesan WA 0812-8890-4411',
          elementHierarchy: ['Headline Utama', 'Foto Produk Botol 250ml', 'Harga Promo Rp18.000', 'Logo & Kontak WA'],
          imageGenerationPrompt:
            'Commercial product photography of a chilled 250ml glass bottle of Indonesian iced palm sugar milk coffee with water condensation, resting on clean light travertine stone with scattered roasted Arabica beans, warm late afternoon window shadows, minimalist editorial composition with clean negative space at top and bottom for typography, 4:5 vertical framing, 8k crisp lighting.',
        },
      },
    ],
    aiUsage: [
      {
        id: 'demo-usage-1',
        userId: DEMO_UID,
        generationId: 'demo-gen-1',
        toolType: 'caption',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        tokensInput: 640,
        tokensOutput: 410,
        durationMs: 2100,
        usageStatus: 'success',
        errorMessage: '',
        createdAt: daysAgoIso(0),
      },
      {
        id: 'demo-usage-2',
        userId: DEMO_UID,
        generationId: 'demo-gen-2',
        toolType: 'video-script',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        tokensInput: 780,
        tokensOutput: 690,
        durationMs: 2850,
        usageStatus: 'success',
        errorMessage: '',
        createdAt: daysAgoIso(1),
      },
      {
        id: 'demo-usage-3',
        userId: DEMO_UID,
        generationId: 'demo-gen-3',
        toolType: 'ideas',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        tokensInput: 610,
        tokensOutput: 820,
        durationMs: 2400,
        usageStatus: 'success',
        errorMessage: '',
        createdAt: daysAgoIso(2),
      },
      {
        id: 'demo-usage-4',
        userId: DEMO_UID,
        generationId: 'demo-gen-4',
        toolType: 'hooks',
        provider: 'google-gemini',
        model: 'gemini-3.1-flash-lite',
        tokensInput: 510,
        tokensOutput: 390,
        durationMs: 1150,
        usageStatus: 'success',
        errorMessage: '',
        createdAt: daysAgoIso(3),
      },
      {
        id: 'demo-usage-5',
        userId: DEMO_UID,
        generationId: 'demo-gen-5',
        toolType: 'promo',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        tokensInput: 590,
        tokensOutput: 480,
        durationMs: 1950,
        usageStatus: 'success',
        errorMessage: '',
        createdAt: daysAgoIso(4),
      },
      {
        id: 'demo-usage-6',
        userId: DEMO_UID,
        generationId: 'demo-gen-6',
        toolType: 'design-brief',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        tokensInput: 620,
        tokensOutput: 540,
        durationMs: 2250,
        usageStatus: 'success',
        errorMessage: '',
        createdAt: daysAgoIso(5),
      },
    ],
    folders: [
      {
        id: folderPromoId,
        userId: DEMO_UID,
        name: 'Promo Gajian & Akhir Pekan',
        color: '#0C7D9B',
        createdAt: daysAgoIso(10),
      },
      {
        id: folderVideoId,
        userId: DEMO_UID,
        name: 'Konten TikTok & Reels',
        color: '#059669',
        createdAt: daysAgoIso(9),
      },
      {
        id: folderWaId,
        userId: DEMO_UID,
        name: 'Broadcast WhatsApp Pelanggan',
        color: '#F59E0B',
        createdAt: daysAgoIso(7),
      },
    ],
    savedContents: [
      {
        id: 'demo-saved-1',
        userId: DEMO_UID,
        generationId: 'demo-gen-1',
        folderId: folderPromoId,
        title: 'Caption Soft Selling Kopi Susu Gula Aren',
        contentType: 'caption',
        platform: 'Instagram',
        contentText:
          'Jam 2 siang mulai ngantuk di depan laptop, tapi malas keluar cari kopi?\n\nSimpan stok Es Kopi Susu Gula Aren 250ml dari Kopi Senja Nusantara di kulkas kamu. Dibuat dari espresso arabika Gayo yang di-brew fresh setiap pagi, dipadu susu segar dan gula aren organik tanpa pemanis buatan.\n\nStok hari ini lagi promo Rp18.000/botol (normal Rp22.000). Chat WhatsApp 0812-8890-4411 sekarang sebelum batch sore habis!',
        structuredData: {},
        createdAt: daysAgoIso(0),
        updatedAt: daysAgoIso(0),
      },
      {
        id: 'demo-saved-2',
        userId: DEMO_UID,
        generationId: 'demo-gen-2',
        folderId: folderVideoId,
        title: 'Script Video 30s — Paket Bundling Kerja Sore',
        contentType: 'video-script',
        platform: 'TikTok',
        contentText:
          '[Scene 1 - Hook 0-3s]\nVisual: Tuang es kopi ke gelas es batu + belah croissant hangat.\nVoiceover: Kerja sore paling enak ditemenin kopi dingin plus croissant renyah, tapi tetap hemat?\n\n[Scene 2 - Produk 4-20s]\nVoiceover: Di Paket Bundling Kerja Sore Kopi Senja, kamu dapat 2 botol kopi arabika Gayo gula aren murni plus 1 butter croissant yang dipanggang fresh tiap pagi.\n\n[Scene 3 - CTA 21-30s]\nVoiceover: Normalnya 65 ribu, khusus jam 1 sampai 5 sore cuma 52 ribu. Chat WA 0812-8890-4411 sekarang!',
        structuredData: {},
        createdAt: daysAgoIso(1),
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'demo-saved-3',
        userId: DEMO_UID,
        generationId: '',
        folderId: folderWaId,
        title: 'Broadcast WhatsApp Pelanggan Lama (Payday)',
        contentType: 'caption',
        platform: 'WhatsApp',
        contentText:
          'Halo Kak! Kabar baik dari Kopi Senja Nusantara ☕\n\nMinggu ini ada Paket Bundling Kerja Sore (2 botol Kopi Susu Gula Aren 250ml + 1 Butter Croissant) cuma Rp52.000 (hemat Rp13.000).\n\nKalau Kakak mau dikirim untuk stok di rumah atau kantor sore ini, cukup balas chat ini dengan jumlah paketnya ya. Pengiriman batch sore berangkat pukul 15.00 WIB. Terima kasih banyak Kak!',
        structuredData: {},
        createdAt: daysAgoIso(3),
        updatedAt: daysAgoIso(2),
      },
      {
        id: 'demo-saved-4',
        userId: DEMO_UID,
        generationId: 'demo-gen-6',
        folderId: folderPromoId,
        title: 'Poster Brief Feed Promo Rp18.000',
        contentType: 'design-brief',
        platform: 'Instagram',
        contentText:
          'Headline: Fokus Kerja Tanpa Ribet\nSub-teks: Es Kopi Susu Gula Aren 250ml · Arabika Gayo & Gula Aren Asli · Promo Rp18.000\nCTA: Pesan WA 0812-8890-4411\n\nPrompt AI: Commercial product photography of a chilled 250ml glass bottle of Indonesian iced palm sugar milk coffee with water condensation on light travertine stone.',
        structuredData: {},
        createdAt: daysAgoIso(5),
        updatedAt: daysAgoIso(5),
      },
    ],
    calendarItems: [
      {
        id: 'demo-cal-1',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodKopiId,
        title: 'Reels: Kenapa Gula Aren Asli Beda Rasanya',
        contentType: 'Reels',
        contentPillar: 'Educational',
        platform: 'Instagram',
        hook: 'Pernah minum kopi gula aren tapi rasanya cuma manis doang?',
        caption: 'Rahasianya ada di gula aren organik tanpa campuran sirup buatan + double shot arabika Gayo.',
        script: '',
        cta: 'Coba bedanya sekarang via WA 0812-8890-4411',
        publishDate: dateOffsetYmd(-2),
        publishTime: '11:30',
        status: 'published',
        notes: 'Performa bagus, banyak yang tanya level gula.',
        campaign: 'Edukasi Bahan Baku',
        createdAt: daysAgoIso(4),
        updatedAt: daysAgoIso(2),
      },
      {
        id: 'demo-cal-2',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodBundleId,
        title: 'TikTok: Paket Bundling Kerja Sore Rp52.000',
        contentType: 'Short Video',
        contentPillar: 'Promotional',
        platform: 'TikTok',
        hook: 'Kerja sore paling enak ditemenin kopi dingin plus croissant renyah, tapi tetap hemat?',
        caption: '2 Kopi 250ml + 1 Butter Croissant cuma Rp52.000 khusus jam 13.00–17.00!',
        script: '',
        cta: 'Klik link bio atau WA 0812-8890-4411',
        publishDate: dateOffsetYmd(0),
        publishTime: '14:00',
        status: 'scheduled',
        notes: 'Posting tepat setelah jam makan siang.',
        campaign: 'Bundling Kerja Sore',
        createdAt: daysAgoIso(2),
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'demo-cal-3',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodMatchaId,
        title: 'Video Tuang Matcha Oat Latte Slow-Mo',
        contentType: 'Short Video',
        contentPillar: 'Product Showcase',
        platform: 'TikTok',
        hook: 'Suka matcha tapi selalu enek atau kemanisan kalau beli di luar?',
        caption: 'Pure Uji matcha ketemu susu oat creamy—nyaman di lambung dan nggak kemanisan.',
        script: '',
        cta: 'Order batch pagi via WhatsApp.',
        publishDate: dateOffsetYmd(1),
        publishTime: '16:00',
        status: 'ready',
        notes: 'Video sudah selesai diedit.',
        campaign: 'Non-Coffee Series',
        createdAt: daysAgoIso(2),
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'demo-cal-4',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodKopiId,
        title: 'Carousel: Cara Simpan Kopi Botolan 3 Hari',
        contentType: 'Carousel',
        contentPillar: 'Educational',
        platform: 'Instagram',
        hook: 'Beli kopi botolan buat stok seminggu? Ini cara nyimpannya biar tetap fresh!',
        caption: 'Simpan di rak tengah kulkas (bukan pintu kulkas) agar suhu stabil dan rasa tetap creamy.',
        script: '',
        cta: 'Save tips ini dan stok botolmu sekarang!',
        publishDate: dateOffsetYmd(2),
        publishTime: '10:00',
        status: 'ready',
        notes: '5 slide desain sudah siap.',
        campaign: 'Edukasi Pelanggan',
        createdAt: daysAgoIso(2),
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'demo-cal-5',
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodBundleId,
        title: 'Broadcast WhatsApp Promo Payday Akhir Pekan',
        contentType: 'Broadcast',
        contentPillar: 'Promotional',
        platform: 'WhatsApp',
        hook: 'Kabar baik khusus pelanggan setia Kopi Senja!',
        caption: 'Khusus akhir pekan ini, pesan Bundling Kerja Sore gratis tambah es batu cup & sedotan ramah lingkungan.',
        script: '',
        cta: 'Balas chat ini untuk pesan batch jam 15.00.',
        publishDate: dateOffsetYmd(4),
        publishTime: '11:00',
        status: 'draft',
        notes: 'Kirim ke daftar pelanggan repeat order.',
        campaign: 'Payday Promo',
        createdAt: daysAgoIso(1),
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'demo-cal-6',
        userId: DEMO_UID,
        businessId: bizBakeryId,
        productId: prodCroissantId,
        title: 'BTS: Proses Panggang Butter Croissant Jam 06.00',
        contentType: 'Reels',
        contentPillar: 'Storytelling',
        platform: 'Instagram',
        hook: 'Aroma mentega murni jam 6 pagi di dapur Senja Bakehouse.',
        caption: 'Tanpa margarin campuran, setiap lapis croissant kami difermentasi 24 jam sebelum dipanggang.',
        script: '',
        cta: 'Pre-order H-1 untuk pengiriman sarapan.',
        publishDate: dateOffsetYmd(6),
        publishTime: '08:00',
        status: 'idea',
        notes: 'Ambil suara oven & tekstur renyah saat baru matang.',
        campaign: 'Fresh Morning Bake',
        createdAt: daysAgoIso(1),
        updatedAt: daysAgoIso(1),
      },
    ],
    chatSessions: [
      {
        id: chat1Id,
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodBundleId,
        title: 'Strategi Promo Bundling Tanpa Merusak Margin',
        createdAt: daysAgoIso(2),
        updatedAt: daysAgoIso(1),
      },
      {
        id: chat2Id,
        userId: DEMO_UID,
        businessId: bizKopiId,
        productId: prodKopiId,
        title: 'Ide Konten TikTok Jam Makan Siang',
        createdAt: daysAgoIso(4),
        updatedAt: daysAgoIso(4),
      },
    ],
    chatMessages: {
      [chat1Id]: [
        {
          id: 'demo-msg-1',
          userId: DEMO_UID,
          role: 'user',
          content:
            'Bagaimana cara membuat promo Paket Bundling Kerja Sore agar menarik pembeli kantor tapi margin tetap aman?',
          hasImage: false,
          createdAt: daysAgoIso(2),
        },
        {
          id: 'demo-msg-2',
          userId: DEMO_UID,
          role: 'assistant',
          content:
            'Untuk Kopi Senja Nusantara, pendekatan yang paling efektif adalah menerapkan strategi Bundling Berbasis Waktu dan Efisiensi Pengiriman:\n\n1. Batasi Jam Promo (13.00 hingga 17.00 WIB): Skema ini menargetkan segmen pekerja kantor pada jam produktif siang menjelang sore tanpa menurunkan nilai penjualan harga normal pada jam sibuk pagi hari.\n2. Gabungkan Produk Utama dengan Pastry: Paket berisi 2 botol Es Kopi Susu Gula Aren dan 1 Butter Croissant dengan harga Rp52.000 memberikan nilai hemat Rp13.000 bagi pelanggan, sementara biaya pengemasan dan pengiriman tetap terhitung dalam satu transaksi.\n3. Tekankan Proposisi Nilai Tambah: Hindari istilah potongan harga yang terlalu agresif, dan gunakan narasi penawaran yang lebih elegan seperti Paket Pas Berdua untuk Teman Kerja Sore dengan hemat Rp13.000.',
          hasImage: false,
          createdAt: daysAgoIso(2),
        },
      ],
      [chat2Id]: [
        {
          id: 'demo-msg-3',
          userId: DEMO_UID,
          role: 'user',
          content: 'Buatkan 2 konsep video pendek 15 detik untuk Es Kopi Susu Gula Aren 250ml.',
          hasImage: false,
          createdAt: daysAgoIso(4),
        },
        {
          id: 'demo-msg-4',
          userId: DEMO_UID,
          role: 'assistant',
          content:
            'Berikut dua konsep video berdurasi 15 detik yang praktis diproduksi menggunakan kamera ponsel:\n\nKonsep 1: Perspektif Menyiapkan Kopi di Ruang Kerja\n1. Detik 0 hingga 3: Ambil gambar membuka lemari pendingin dan mengeluarkan satu botol Es Kopi Susu Gula Aren yang masih berembun.\n2. Detik 4 hingga 10: Rekam proses menuangkan kopi ke gelas berisi es batu dengan menonjolkan audio alami yang jernih.\n3. Detik 11 hingga 15: Tampilkan informasi singkat pada layar bahwa stok kopi arabika Gayo dengan gula aren murni tersedia seharga Rp18.000 dan dapat dipesan melalui WhatsApp resmi.\n\nKonsep 2: Perbandingan Efisiensi Waktu Kerja\n1. Detik 0 hingga 3: Tampilkan suasana meja kerja pukul 14.00 yang mulai kehilangan fokus.\n2. Detik 4 hingga 15: Perlihatkan kemudahan membuka botol kopi dingin yang sudah tersedia di kulkas sehingga pelanggan tetap dapat bekerja tanpa perlu menunggu antrean pengiriman.',
          hasImage: false,
          createdAt: daysAgoIso(4),
        },
      ],
    },
    socialChannels: [
      {
        id: 'demo-ch-ig-kopisenja',
        userId: DEMO_UID,
        businessId: bizKopiId,
        platform: 'instagram',
        url: 'https://www.instagram.com/kopisenja.nusantara/',
        channelName: 'Kopi Senja Nusantara Official',
        handle: '@kopisenja.nusantara',
        niche: 'Kuliner & Kopi Lokal Kekinian (F&B)',
        subNiche: 'Kopi Botolan Praktis & Teman Kerja Produktif',
        summary:
          'Akun Instagram yang memadukan edukasi ringan seputar kopi arabika Gayo dan gula aren organik dengan konten gaya hidup pekerja muda serta penawaran bundling jam kerja sore.',
        videoTopics: [
          'Cara membedakan gula aren organik asli dengan sirup pemanis biasa',
          'Tips menyimpan kopi botolan di kulkas agar rasa tetap fresh 3 hari',
          'Momen persiapan kerja pagi ditemani es kopi dingin sebelum meeting',
          'Promo hemat bundling kopi dan pastry untuk jam kritis pukul 14.00',
        ],
        languageStyle:
          'Santai, hangat, akrab menggunakan sapaan "kamu", kalimat pendek mudah dibaca di layar ponsel, menghindari istilah teknis barista yang rumit, dan selalu menutup dengan ajakan pesan via WhatsApp.',
        carouselAnalysis:
          'Slide 1 memakai headline besar maksimal 7 kata berlatar foto kopi berembun dan kontras teks gelap/cyan. Slide 2–4 membagi 1 poin edukasi per slide dengan ruang kosong bersih agar nyaman di-swipe. Slide penutup menampilkan ringkasan manfaat serta kotak CTA jelas menuju link bio atau WhatsApp.',
        visualStyle:
          'Pencahayaan sore hangat (golden hour), permukaan meja batu terang atau kayu natural, palet warna bersih biru cyan (#0C7D9B) berpadu warna kopi karamel.',
        targetAudience:
          'Pekerja kantoran, freelancer WFH, dan mahasiswa usia 20–34 tahun yang butuh kopi enak tanpa repot mengantre.',
        contentPillars: ['Edukasi Bahan Baku', 'Daily Office Routine', 'Behind the Scenes', 'Promo Bundling'],
        hookPatterns: [
          'Jam 2 siang mulai ngantuk di depan laptop, tapi malas keluar cari kopi?',
          'Pernah minum kopi gula aren tapi rasanya cuma manis doang?',
          'Stop beli satuan kalau bisa hemat Rp13.000 buat ngopi sore berdua!',
        ],
        ctaPatterns: [
          'Chat WhatsApp 0812-8890-4411 sebelum batch sore habis!',
          'Save tips ini dan stok botolmu untuk seminggu ke depan.',
        ],
        recentTopicsObserved: [
          'Carousel 5 Slide: Cara Simpan Kopi Botolan Biar Tetap Fresh 3 Hari',
          'Reels: Kenapa Gula Aren Asli Beda Rasanya dari Sirup Biasa',
          'Feed Promo: Paket Bundling Kerja Sore Rp52.000',
        ],
        sourceMethod: 'url-and-carousel',
        createdAt: daysAgoIso(6),
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'demo-ch-yt-kopisenja',
        userId: DEMO_UID,
        businessId: bizKopiId,
        platform: 'youtube',
        url: 'https://www.youtube.com/@KopiSenjaNusantara',
        channelName: 'Kopi Senja Nusantara TV',
        handle: '@KopiSenjaNusantara',
        niche: 'Edukasi Kopi Rumahan & Cerita UMKM F&B',
        subNiche: 'Shorts Racikan Kopi & Vlog Dapur Produksi',
        summary:
          'Channel YouTube & Shorts yang menonjolkan proses penyeduhan kopi batch pagi, cerita petani arabika Gayo, dan trik menikmati kopi botolan ala kafe di rumah.',
        videoTopics: [
          'Behind The Scenes seduh espresso batch pagi jam 06.30',
          'Resep 30 detik meracik es kopi susu creamy pakai stok botolan',
          'Perbandingan rasa arabika Gayo vs robusta untuk peminum kopi pemula',
          'Review jujur pelanggan kantor tentang Paket Bundling Kerja Sore',
        ],
        languageStyle:
          'Storytelling runtut, informatif namun tetap ramah, banyak memakai pertanyaan retoris di 3 detik pertama, intonasi optimis tanpa nada menggurui.',
        carouselAnalysis:
          'Thumbnail video dan YouTube Shorts memakai close-up tuangan kopi dengan 3–4 kata teks besar kuning/putih di pojok atas serta ekspresi natural atau detail tekstur es batu.',
        visualStyle:
          'Angle kamera 45 derajat di meja bar, audio ASMR suara es batu dan mesin espresso, transisi cut cepat setiap 2–3 detik.',
        targetAudience:
          'Penikmat kopi kasual, pekerja hybrid, dan calon pelanggan baru yang ingin memastikan higienitas proses produksi.',
        contentPillars: ['Behind The Scenes', 'Resep & Tutorial', 'Edukasi Kopi', 'Product Highlight'],
        hookPatterns: [
          'Ini yang terjadi di dapur kami setiap jam 6 pagi sebelum kopimu dikirim.',
          'Modal 30 detik di meja kerja, kopi ala kafe langsung siap diminum.',
          '3 alasan kenapa kopi gula aren botolan kami tetap creamy sampai hari ketiga.',
        ],
        ctaPatterns: [
          'Cek link di deskripsi atau pesan langsung via WhatsApp kami.',
          'Tulis di komentar, varian kopi apa yang paling sering kamu stok di rumah?',
        ],
        recentTopicsObserved: [
          'Seduh Espresso Arabika Gayo Batch Pagi (YouTube Shorts)',
          'Cara Bikin Es Kopi Oat Tanpa Mesin Espresso di Rumah',
          'Unboxing Paket Bundling Kerja Sore Bersama Tim Kantor',
        ],
        sourceMethod: 'url-metadata',
        createdAt: daysAgoIso(8),
        updatedAt: daysAgoIso(2),
      },
    ],
  };
}

export function isDemoCredentialPair(email: string, password: string): boolean {
  return (
    email.trim().toLowerCase() === DEMO_CREDENTIALS.email.toLowerCase() &&
    password === DEMO_CREDENTIALS.password
  );
}
