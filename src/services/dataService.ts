import { createInitialDemoState, DEMO_UID } from '../lib/demoData';
import {
  AIUsageRecord,
  BusinessProfile,
  CalendarItem,
  ChatMessage,
  ChatSession,
  ContentFolder,
  ContentGeneration,
  InstagramAnalyticsData,
  Product,
  SavedContent,
  SocialChannel,
  UserProfile,
  YouTubeAnalyticsData,
} from '../types/marketscale';
import {
  assertOwnership,
  deleteUserDataById,
  deleteUserDataByIds,
  getUserDataById,
  listUserDataByType,
  notifyDatabaseChange,
  putUserData,
  putUserDataBatch,
  subscribeDatabaseChanges,
  UserDataRecord,
  UserDataType,
} from './databaseService';

function clamp(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

function clampList(list: string[] | undefined, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, maxItems)
    .map((s) => String(s || '').trim().slice(0, maxLen))
    .filter(Boolean);
}

function clampNumber(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const t = ts as { toDate?: () => Date; seconds?: number };
    if (typeof t.toDate === 'function') return t.toDate().getTime();
    if (typeof t.seconds === 'number') return t.seconds * 1000;
  }
  return 0;
}

function createRecordId(prefix: string): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

interface StoredChatMessage extends ChatMessage {
  sessionId: string;
}

function subscribeUserTypedCollection<T>(
  uid: string,
  dataType: UserDataType,
  sortFn: (a: T, b: T) => number,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;

  const refresh = async () => {
    try {
      const records = await listUserDataByType<T>(uid, dataType);
      const items = records.map((r) => r.data).sort(sortFn);
      if (active) onData(items);
    } catch (err) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error(`Gagal memuat data ${dataType}.`));
      }
    }
  };

  void refresh();

  const unsub = subscribeDatabaseChanges((ev) => {
    if (ev.userId && ev.userId !== uid) return;
    if (ev.scope === dataType || ev.scope === 'all') {
      void refresh();
    }
  });

  return () => {
    active = false;
    unsub();
  };
}

// =========================================================================
// DEMO WORKSPACE SEEDING INTO INDEXEDDB
// =========================================================================

export async function seedDemoWorkspaceToIndexedDB(forceReset = false): Promise<void> {
  if (!forceReset) {
    const existingProfile = await getUserDataById<UserProfile>(`profile_${DEMO_UID}`);
    const existingBusinesses = await listUserDataByType<BusinessProfile>(DEMO_UID, 'business');
    if (existingProfile && existingBusinesses.length > 0) {
      return;
    }
  }

  const allTypes: UserDataType[] = [
    'profile',
    'business',
    'product',
    'generation',
    'ai_usage',
    'folder',
    'saved_content',
    'calendar_item',
    'chat_session',
    'chat_message',
    'social_channel',
  ];

  if (forceReset) {
    const idsToRemove: string[] = [];
    for (const type of allTypes) {
      const rows = await listUserDataByType(DEMO_UID, type);
      rows.forEach((r) => idsToRemove.push(r.id));
    }
    if (idsToRemove.length > 0) {
      await deleteUserDataByIds(idsToRemove, DEMO_UID);
    }
  }

  const seed = createInitialDemoState();
  const nowIso = new Date().toISOString();
  const records: UserDataRecord<unknown>[] = [];

  records.push({
    id: `profile_${DEMO_UID}`,
    userId: DEMO_UID,
    dataType: 'profile',
    data: seed.profile,
    createdAt: String(seed.profile.createdAt || nowIso),
    updatedAt: String(seed.profile.updatedAt || nowIso),
  });

  for (const biz of seed.businesses) {
    records.push({
      id: biz.id,
      userId: DEMO_UID,
      dataType: 'business',
      data: biz,
      createdAt: String(biz.createdAt || nowIso),
      updatedAt: String(biz.updatedAt || nowIso),
    });
  }

  for (const prod of seed.products) {
    records.push({
      id: prod.id,
      userId: DEMO_UID,
      dataType: 'product',
      data: prod,
      createdAt: String(prod.createdAt || nowIso),
      updatedAt: String(prod.updatedAt || nowIso),
    });
  }

  for (const gen of seed.generations) {
    records.push({
      id: gen.id,
      userId: DEMO_UID,
      dataType: 'generation',
      data: gen,
      createdAt: String(gen.createdAt || nowIso),
      updatedAt: String(gen.createdAt || nowIso),
    });
  }

  for (const usage of seed.aiUsage) {
    records.push({
      id: usage.id,
      userId: DEMO_UID,
      dataType: 'ai_usage',
      data: usage,
      createdAt: String(usage.createdAt || nowIso),
      updatedAt: String(usage.createdAt || nowIso),
    });
  }

  for (const folder of seed.folders) {
    records.push({
      id: folder.id,
      userId: DEMO_UID,
      dataType: 'folder',
      data: folder,
      createdAt: String(folder.createdAt || nowIso),
      updatedAt: String(folder.createdAt || nowIso),
    });
  }

  for (const saved of seed.savedContents) {
    records.push({
      id: saved.id,
      userId: DEMO_UID,
      dataType: 'saved_content',
      data: saved,
      createdAt: String(saved.createdAt || nowIso),
      updatedAt: String(saved.updatedAt || nowIso),
    });
  }

  for (const cal of seed.calendarItems) {
    records.push({
      id: cal.id,
      userId: DEMO_UID,
      dataType: 'calendar_item',
      data: cal,
      createdAt: String(cal.createdAt || nowIso),
      updatedAt: String(cal.updatedAt || nowIso),
    });
  }

  for (const session of seed.chatSessions) {
    records.push({
      id: session.id,
      userId: DEMO_UID,
      dataType: 'chat_session',
      data: session,
      createdAt: String(session.createdAt || nowIso),
      updatedAt: String(session.updatedAt || nowIso),
    });
  }

  for (const [sessionId, messages] of Object.entries(seed.chatMessages)) {
    for (const msg of messages) {
      records.push({
        id: msg.id,
        userId: DEMO_UID,
        dataType: 'chat_message',
        data: { ...msg, sessionId } satisfies StoredChatMessage,
        createdAt: String(msg.createdAt || nowIso),
        updatedAt: String(msg.createdAt || nowIso),
      });
    }
  }

  for (const ch of seed.socialChannels) {
    records.push({
      id: ch.id,
      userId: DEMO_UID,
      dataType: 'social_channel',
      data: ch,
      createdAt: String(ch.createdAt || nowIso),
      updatedAt: String(ch.updatedAt || nowIso),
    });
  }

  await putUserDataBatch(records);
  notifyDatabaseChange({ scope: 'all', userId: DEMO_UID });
}

// =========================================================================
// BUSINESSES
// =========================================================================

export function subscribeBusinesses(
  uid: string,
  onData: (items: BusinessProfile[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<BusinessProfile>(
    uid,
    'business',
    (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt),
    onData,
    onError
  );
}

export async function createBusiness(
  uid: string,
  input: Omit<BusinessProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk membuat profil bisnis.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('biz');
  const business: BusinessProfile = {
    id,
    userId: uid,
    businessName: clamp(input.businessName, 120) || 'Bisnis Saya',
    businessCategory: clamp(input.businessCategory, 80) || 'Lainnya',
    businessType: clamp(input.businessType, 120),
    description: clamp(input.description, 1500),
    targetAudience: clamp(input.targetAudience, 600),
    brandVoice: clampList(input.brandVoice, 8, 50),
    brandColors: clampList(input.brandColors, 5, 20),
    primaryPlatform: clamp(input.primaryPlatform, 60) || 'Instagram',
    marketingGoals: clamp(input.marketingGoals, 500),
    usp: clamp(input.usp, 600),
    contactInfo: clamp(input.contactInfo, 300),
    socialLink: clamp(input.socialLink, 300),
    logoDataUrl: (input.logoDataUrl || '').slice(0, 600000),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'business',
    data: business,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function updateBusiness(
  uid: string,
  id: string,
  input: Partial<Omit<BusinessProfile, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const existing = await getUserDataById<BusinessProfile>(id);
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const cur = existing!.data;
  const updated: BusinessProfile = {
    ...cur,
    updatedAt: nowIso,
  };

  if (input.businessName !== undefined) updated.businessName = clamp(input.businessName, 120);
  if (input.businessCategory !== undefined) updated.businessCategory = clamp(input.businessCategory, 80);
  if (input.businessType !== undefined) updated.businessType = clamp(input.businessType, 120);
  if (input.description !== undefined) updated.description = clamp(input.description, 1500);
  if (input.targetAudience !== undefined) updated.targetAudience = clamp(input.targetAudience, 600);
  if (input.brandVoice !== undefined) updated.brandVoice = clampList(input.brandVoice, 8, 50);
  if (input.brandColors !== undefined) updated.brandColors = clampList(input.brandColors, 5, 20);
  if (input.primaryPlatform !== undefined) updated.primaryPlatform = clamp(input.primaryPlatform, 60);
  if (input.marketingGoals !== undefined) updated.marketingGoals = clamp(input.marketingGoals, 500);
  if (input.usp !== undefined) updated.usp = clamp(input.usp, 600);
  if (input.contactInfo !== undefined) updated.contactInfo = clamp(input.contactInfo, 300);
  if (input.socialLink !== undefined) updated.socialLink = clamp(input.socialLink, 300);
  if (input.logoDataUrl !== undefined) updated.logoDataUrl = (input.logoDataUrl || '').slice(0, 600000);

  await putUserData({
    ...existing!,
    data: updated,
    updatedAt: nowIso,
  });
}

export async function deleteBusiness(uid: string, id: string): Promise<void> {
  await deleteUserDataById(id, uid);
}

// =========================================================================
// PRODUCTS
// =========================================================================

export function subscribeProducts(
  uid: string,
  onData: (items: Product[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<Product>(
    uid,
    'product',
    (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt),
    onData,
    onError
  );
}

export async function createProduct(
  uid: string,
  input: Omit<Product, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk menambah produk.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('prod');
  const product: Product = {
    id,
    userId: uid,
    businessId: clamp(input.businessId, 120),
    name: clamp(input.name, 140) || 'Produk Baru',
    category: clamp(input.category, 80),
    description: clamp(input.description, 2000),
    price: clampNumber(input.price, 0),
    promoPrice: clampNumber(input.promoPrice, 0),
    targetAudience: clamp(input.targetAudience, 500),
    features: clamp(input.features, 1000),
    benefits: clamp(input.benefits, 1000),
    usp: clamp(input.usp, 600),
    additionalInfo: clamp(input.additionalInfo, 800),
    imageDataUrl: (input.imageDataUrl || '').slice(0, 700000),
    status: input.status === 'draft' ? 'draft' : 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'product',
    data: product,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function updateProduct(
  uid: string,
  id: string,
  input: Partial<Omit<Product, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const existing = await getUserDataById<Product>(id);
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const cur = existing!.data;
  const updated: Product = {
    ...cur,
    updatedAt: nowIso,
  };

  if (input.businessId !== undefined) updated.businessId = clamp(input.businessId, 120);
  if (input.name !== undefined) updated.name = clamp(input.name, 140);
  if (input.category !== undefined) updated.category = clamp(input.category, 80);
  if (input.description !== undefined) updated.description = clamp(input.description, 2000);
  if (input.price !== undefined) updated.price = clampNumber(input.price, 0);
  if (input.promoPrice !== undefined) updated.promoPrice = clampNumber(input.promoPrice, 0);
  if (input.targetAudience !== undefined) updated.targetAudience = clamp(input.targetAudience, 500);
  if (input.features !== undefined) updated.features = clamp(input.features, 1000);
  if (input.benefits !== undefined) updated.benefits = clamp(input.benefits, 1000);
  if (input.usp !== undefined) updated.usp = clamp(input.usp, 600);
  if (input.additionalInfo !== undefined) updated.additionalInfo = clamp(input.additionalInfo, 800);
  if (input.imageDataUrl !== undefined) updated.imageDataUrl = (input.imageDataUrl || '').slice(0, 700000);
  if (input.status !== undefined) updated.status = input.status === 'draft' ? 'draft' : 'active';

  await putUserData({
    ...existing!,
    data: updated,
    updatedAt: nowIso,
  });
}

export async function deleteProduct(uid: string, id: string): Promise<void> {
  await deleteUserDataById(id, uid);
}

// =========================================================================
// GENERATIONS & AI USAGE
// =========================================================================

export function subscribeGenerations(
  uid: string,
  onData: (items: ContentGeneration[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<ContentGeneration>(
    uid,
    'generation',
    (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt),
    onData,
    onError
  );
}

export function subscribeAIUsage(
  uid: string,
  onData: (items: AIUsageRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<AIUsageRecord>(
    uid,
    'ai_usage',
    (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt),
    onData,
    onError
  );
}

export async function recordGenerationAndUsage(params: {
  uid: string;
  businessId: string;
  productId: string;
  toolType: string;
  platform: string;
  title: string;
  inputSummary: string;
  outputData: Record<string, unknown>;
  model: string;
  provider?: string;
  tokensInput: number;
  tokensOutput: number;
  durationMs: number;
  status: 'success' | 'failed';
  errorMessage?: string;
}): Promise<string> {
  if (!params.uid) throw new Error('Autentikasi diperlukan untuk menyimpan riwayat AI.');
  const nowIso = new Date().toISOString();
  const genId = createRecordId('gen');
  const usageId = createRecordId('usage');

  const generation: ContentGeneration = {
    id: genId,
    userId: params.uid,
    businessId: clamp(params.businessId, 120),
    productId: clamp(params.productId, 120),
    toolType: clamp(params.toolType, 60),
    platform: clamp(params.platform, 80),
    title: clamp(params.title, 200) || 'Hasil Konten AI',
    inputSummary: clamp(params.inputSummary, 1000),
    outputData: params.outputData || {},
    model: clamp(params.model, 80) || 'gemini-4-hydrogen',
    provider: clamp(params.provider, 50) || 'google-gemini',
    durationMs: clampNumber(params.durationMs, 0),
    status: params.status === 'failed' ? 'failed' : 'success',
    createdAt: nowIso,
  };

  const usage: AIUsageRecord = {
    id: usageId,
    userId: params.uid,
    generationId: genId,
    toolType: clamp(params.toolType, 60),
    provider: clamp(params.provider, 50) || 'google-gemini',
    model: clamp(params.model, 80) || 'gemini-4-hydrogen',
    tokensInput: clampNumber(params.tokensInput, 0),
    tokensOutput: clampNumber(params.tokensOutput, 0),
    durationMs: clampNumber(params.durationMs, 0),
    usageStatus: params.status === 'failed' ? 'error' : 'success',
    errorMessage: clamp(params.errorMessage, 500),
    createdAt: nowIso,
  };

  const batch: UserDataRecord<unknown>[] = [
    {
      id: genId,
      userId: params.uid,
      dataType: 'generation',
      data: generation,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: usageId,
      userId: params.uid,
      dataType: 'ai_usage',
      data: usage,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  await putUserDataBatch<unknown>(batch);

  return genId;
}

export async function deleteGeneration(uid: string, id: string): Promise<void> {
  await deleteUserDataById(id, uid);
}

// =========================================================================
// FOLDERS & SAVED CONTENT
// =========================================================================

export function subscribeFolders(
  uid: string,
  onData: (items: ContentFolder[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<ContentFolder>(
    uid,
    'folder',
    (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt),
    onData,
    onError
  );
}

export async function createFolder(uid: string, name: string, color = '#0C7D9B'): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk membuat folder.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('folder');
  const folder: ContentFolder = {
    id,
    userId: uid,
    name: clamp(name, 80) || 'Folder Baru',
    color: clamp(color, 30) || '#0C7D9B',
    createdAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'folder',
    data: folder,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function deleteFolder(uid: string, id: string): Promise<void> {
  const existing = await getUserDataById<ContentFolder>(id);
  assertOwnership(existing, uid);
  await deleteUserDataById(id, uid);

  const savedRows = await listUserDataByType<SavedContent>(uid, 'saved_content');
  const updates: UserDataRecord<SavedContent>[] = [];
  const nowIso = new Date().toISOString();
  for (const row of savedRows) {
    if (row.data.folderId === id) {
      updates.push({
        ...row,
        data: { ...row.data, folderId: '', updatedAt: nowIso },
        updatedAt: nowIso,
      });
    }
  }
  if (updates.length > 0) {
    await putUserDataBatch(updates);
  }
}

export function subscribeSavedContents(
  uid: string,
  onData: (items: SavedContent[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<SavedContent>(
    uid,
    'saved_content',
    (a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt),
    onData,
    onError
  );
}

export async function saveContentItem(
  uid: string,
  input: Omit<SavedContent, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk menyimpan konten.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('saved');
  const item: SavedContent = {
    id,
    userId: uid,
    generationId: clamp(input.generationId, 120),
    folderId: clamp(input.folderId, 120),
    title: clamp(input.title, 200) || 'Konten Tersimpan',
    contentType: clamp(input.contentType, 60) || 'caption',
    platform: clamp(input.platform, 80) || 'Instagram',
    contentText: (input.contentText || '').slice(0, 20000),
    structuredData: input.structuredData || {},
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'saved_content',
    data: item,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function updateSavedContent(
  uid: string,
  id: string,
  input: Partial<Pick<SavedContent, 'title' | 'folderId' | 'platform' | 'contentText'>>
): Promise<void> {
  const existing = await getUserDataById<SavedContent>(id);
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const cur = existing!.data;
  const updated: SavedContent = {
    ...cur,
    updatedAt: nowIso,
  };

  if (input.title !== undefined) updated.title = clamp(input.title, 200);
  if (input.folderId !== undefined) updated.folderId = clamp(input.folderId, 120);
  if (input.platform !== undefined) updated.platform = clamp(input.platform, 80);
  if (input.contentText !== undefined) updated.contentText = input.contentText.slice(0, 20000);

  await putUserData({
    ...existing!,
    data: updated,
    updatedAt: nowIso,
  });
}

export async function deleteSavedContent(uid: string, id: string): Promise<void> {
  await deleteUserDataById(id, uid);
}

// =========================================================================
// CONTENT CALENDAR
// =========================================================================

export function subscribeCalendarItems(
  uid: string,
  onData: (items: CalendarItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<CalendarItem>(
    uid,
    'calendar_item',
    (a, b) => (a.publishDate || '').localeCompare(b.publishDate || ''),
    onData,
    onError
  );
}

export async function createCalendarItem(
  uid: string,
  input: Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk membuat jadwal konten.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('cal');
  const item: CalendarItem = {
    id,
    userId: uid,
    businessId: clamp(input.businessId, 120),
    productId: clamp(input.productId, 120),
    title: clamp(input.title, 200) || 'Jadwal Konten',
    contentType: clamp(input.contentType, 60) || 'Post',
    contentPillar: clamp(input.contentPillar, 80),
    platform: clamp(input.platform, 80) || 'Instagram',
    hook: clamp(input.hook, 500),
    caption: (input.caption || '').slice(0, 8000),
    script: (input.script || '').slice(0, 12000),
    cta: clamp(input.cta, 400),
    publishDate: clamp(input.publishDate, 20),
    publishTime: clamp(input.publishTime, 15) || '10:00',
    status: input.status || 'idea',
    notes: clamp(input.notes, 2000),
    campaign: clamp(input.campaign, 120),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'calendar_item',
    data: item,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function updateCalendarItem(
  uid: string,
  id: string,
  input: Partial<Omit<CalendarItem, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const existing = await getUserDataById<CalendarItem>(id);
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const cur = existing!.data;
  const updated: CalendarItem = {
    ...cur,
    updatedAt: nowIso,
  };

  if (input.title !== undefined) updated.title = clamp(input.title, 200);
  if (input.contentType !== undefined) updated.contentType = clamp(input.contentType, 60);
  if (input.contentPillar !== undefined) updated.contentPillar = clamp(input.contentPillar, 80);
  if (input.platform !== undefined) updated.platform = clamp(input.platform, 80);
  if (input.hook !== undefined) updated.hook = clamp(input.hook, 500);
  if (input.caption !== undefined) updated.caption = input.caption.slice(0, 8000);
  if (input.script !== undefined) updated.script = input.script.slice(0, 12000);
  if (input.cta !== undefined) updated.cta = clamp(input.cta, 400);
  if (input.publishDate !== undefined) updated.publishDate = clamp(input.publishDate, 20);
  if (input.publishTime !== undefined) updated.publishTime = clamp(input.publishTime, 15);
  if (input.status !== undefined) updated.status = input.status;
  if (input.notes !== undefined) updated.notes = clamp(input.notes, 2000);
  if (input.campaign !== undefined) updated.campaign = clamp(input.campaign, 120);

  await putUserData({
    ...existing!,
    data: updated,
    updatedAt: nowIso,
  });
}

export async function deleteCalendarItem(uid: string, id: string): Promise<void> {
  await deleteUserDataById(id, uid);
}

// =========================================================================
// AI ASSISTANT CHAT SESSIONS & MESSAGES
// =========================================================================

export function subscribeChatSessions(
  uid: string,
  onData: (items: ChatSession[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<ChatSession>(
    uid,
    'chat_session',
    (a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt),
    onData,
    onError
  );
}

export async function createChatSession(
  uid: string,
  title: string,
  businessId = '',
  productId = ''
): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk membuat sesi chat.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('chat');
  const session: ChatSession = {
    id,
    userId: uid,
    businessId: clamp(businessId, 120),
    productId: clamp(productId, 120),
    title: clamp(title, 120) || 'Sesi Konsultasi AI',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'chat_session',
    data: session,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function updateChatSession(
  uid: string,
  id: string,
  input: Partial<Pick<ChatSession, 'title' | 'businessId' | 'productId'>>
): Promise<void> {
  const existing = await getUserDataById<ChatSession>(id);
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const cur = existing!.data;
  const updated: ChatSession = {
    ...cur,
    updatedAt: nowIso,
  };

  if (input.title !== undefined) updated.title = clamp(input.title, 120);
  if (input.businessId !== undefined) updated.businessId = clamp(input.businessId, 120);
  if (input.productId !== undefined) updated.productId = clamp(input.productId, 120);

  await putUserData({
    ...existing!,
    data: updated,
    updatedAt: nowIso,
  });
}

export async function deleteChatSession(uid: string, id: string): Promise<void> {
  const existing = await getUserDataById<ChatSession>(id);
  assertOwnership(existing, uid);
  await deleteUserDataById(id, uid);

  const msgRows = await listUserDataByType<StoredChatMessage>(uid, 'chat_message');
  const msgIds = msgRows.filter((r) => r.data.sessionId === id).map((r) => r.id);
  if (msgIds.length > 0) {
    await deleteUserDataByIds(msgIds, uid);
  }
}

export function subscribeChatMessages(
  sessionId: string,
  uid: string,
  onData: (items: ChatMessage[]) => void
): () => void {
  let active = true;

  const refresh = async () => {
    try {
      const rows = await listUserDataByType<StoredChatMessage>(uid, 'chat_message');
      const items = rows
        .map((r) => r.data)
        .filter((m) => m.sessionId === sessionId)
        .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      if (active) onData(items);
    } catch {
      if (active) onData([]);
    }
  };

  void refresh();

  const unsub = subscribeDatabaseChanges((ev) => {
    if (ev.userId && ev.userId !== uid) return;
    if (ev.scope === 'chat_message' || ev.scope === 'all') {
      void refresh();
    }
  });

  return () => {
    active = false;
    unsub();
  };
}

export async function addChatMessage(
  sessionId: string,
  uid: string,
  role: 'user' | 'assistant',
  content: string,
  hasImage = false
): Promise<string> {
  if (!uid || !sessionId) throw new Error('Sesi chat tidak valid.');
  const sessionRow = await getUserDataById<ChatSession>(sessionId);
  assertOwnership(sessionRow, uid);

  const nowIso = new Date().toISOString();
  const id = createRecordId('msg');
  const msg: StoredChatMessage = {
    id,
    userId: uid,
    sessionId,
    role,
    content: content.slice(0, 20000),
    hasImage: Boolean(hasImage),
    createdAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'chat_message',
    data: msg,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await putUserData({
    ...sessionRow!,
    data: { ...sessionRow!.data, updatedAt: nowIso },
    updatedAt: nowIso,
  });

  return id;
}

// =========================================================================
// SOCIAL CHANNELS (YOUTUBE & INSTAGRAM ANALYZER)
// =========================================================================

export function subscribeSocialChannels(
  uid: string,
  onData: (items: SocialChannel[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<SocialChannel>(
    uid,
    'social_channel',
    (a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt),
    onData,
    onError
  );
}

export async function createSocialChannel(
  uid: string,
  input: Omit<SocialChannel, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk menyimpan channel.');
  const nowIso = new Date().toISOString();
  const id = createRecordId('ch');
  const channel: SocialChannel = {
    id,
    userId: uid,
    businessId: clamp(input.businessId, 120),
    platform: input.platform === 'instagram' ? 'instagram' : 'youtube',
    url: clamp(input.url, 500),
    channelName: clamp(input.channelName, 140) || 'Channel Baru',
    handle: clamp(input.handle, 120),
    niche: clamp(input.niche, 200),
    subNiche: clamp(input.subNiche, 200),
    summary: clamp(input.summary, 1800),
    videoTopics: clampList(input.videoTopics, 12, 200),
    languageStyle: clamp(input.languageStyle, 1000),
    carouselAnalysis: clamp(input.carouselAnalysis, 1500),
    visualStyle: clamp(input.visualStyle, 1000),
    targetAudience: clamp(input.targetAudience, 800),
    contentPillars: clampList(input.contentPillars, 10, 100),
    hookPatterns: clampList(input.hookPatterns, 10, 260),
    ctaPatterns: clampList(input.ctaPatterns, 8, 220),
    recentTopicsObserved: clampList(input.recentTopicsObserved, 12, 220),
    sourceMethod: input.sourceMethod || 'url-metadata',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData({
    id,
    userId: uid,
    dataType: 'social_channel',
    data: channel,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return id;
}

export async function updateSocialChannel(
  uid: string,
  id: string,
  input: Partial<Omit<SocialChannel, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const existing = await getUserDataById<SocialChannel>(id);
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const cur = existing!.data;
  const updated: SocialChannel = {
    ...cur,
    updatedAt: nowIso,
  };

  if (input.businessId !== undefined) updated.businessId = clamp(input.businessId, 120);
  if (input.platform !== undefined) updated.platform = input.platform === 'instagram' ? 'instagram' : 'youtube';
  if (input.url !== undefined) updated.url = clamp(input.url, 500);
  if (input.channelName !== undefined) updated.channelName = clamp(input.channelName, 140);
  if (input.handle !== undefined) updated.handle = clamp(input.handle, 120);
  if (input.niche !== undefined) updated.niche = clamp(input.niche, 200);
  if (input.subNiche !== undefined) updated.subNiche = clamp(input.subNiche, 200);
  if (input.summary !== undefined) updated.summary = clamp(input.summary, 1800);
  if (input.videoTopics !== undefined) updated.videoTopics = clampList(input.videoTopics, 12, 200);
  if (input.languageStyle !== undefined) updated.languageStyle = clamp(input.languageStyle, 1000);
  if (input.carouselAnalysis !== undefined) updated.carouselAnalysis = clamp(input.carouselAnalysis, 1500);
  if (input.visualStyle !== undefined) updated.visualStyle = clamp(input.visualStyle, 1000);
  if (input.targetAudience !== undefined) updated.targetAudience = clamp(input.targetAudience, 800);
  if (input.contentPillars !== undefined) updated.contentPillars = clampList(input.contentPillars, 10, 100);
  if (input.hookPatterns !== undefined) updated.hookPatterns = clampList(input.hookPatterns, 10, 260);
  if (input.ctaPatterns !== undefined) updated.ctaPatterns = clampList(input.ctaPatterns, 8, 220);
  if (input.recentTopicsObserved !== undefined) {
    updated.recentTopicsObserved = clampList(input.recentTopicsObserved, 12, 220);
  }
  if (input.sourceMethod !== undefined) updated.sourceMethod = input.sourceMethod;

  await putUserData({
    ...existing!,
    data: updated,
    updatedAt: nowIso,
  });
}

export async function deleteSocialChannel(uid: string, id: string): Promise<void> {
  await deleteUserDataById(id, uid);
}

// =========================================================================
// YOUTUBE & INSTAGRAM ANALYTICS CACHE + HISTORICAL SNAPSHOTS (NO CREDENTIALS)
// =========================================================================

export function subscribeYouTubeAnalytics(
  uid: string,
  onData: (data: YouTubeAnalyticsData | null) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<YouTubeAnalyticsData>(
    uid,
    'youtube_analytics',
    (a, b) => toMillis(b.syncedAt) - toMillis(a.syncedAt),
    (items) => onData(items[0] || null),
    onError
  );
}

export async function saveYouTubeAnalytics(
  uid: string,
  incoming: YouTubeAnalyticsData
): Promise<YouTubeAnalyticsData> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk menyimpan analitik YouTube.');
  const docId = `yt_analytics_${uid}`;
  const existing = await getUserDataById<YouTubeAnalyticsData>(docId);
  const nowIso = new Date().toISOString();

  const existingSnapshots =
    existing && existing.userId === uid && existing.data.channel.channelId === incoming.channel.channelId
      ? existing.data.snapshots || []
      : [];

  // Keep up to 60 chronological historical snapshots per channel without duplicating identical minute entries
  const mergedSnapshots = [...existingSnapshots];
  for (const snap of incoming.snapshots || []) {
    const duplicateIdx = mergedSnapshots.findIndex(
      (s) => s.dateLabel === snap.dateLabel && s.timestamp.slice(0, 16) === snap.timestamp.slice(0, 16)
    );
    if (duplicateIdx >= 0) {
      mergedSnapshots[duplicateIdx] = snap;
    } else {
      mergedSnapshots.push(snap);
    }
  }
  mergedSnapshots.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const cleanData: YouTubeAnalyticsData = {
    ...incoming,
    snapshots: mergedSnapshots.slice(-60),
  };

  await putUserData({
    id: docId,
    userId: uid,
    dataType: 'youtube_analytics',
    data: cleanData,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  return cleanData;
}

export async function clearYouTubeAnalytics(uid: string): Promise<void> {
  if (!uid) return;
  const docId = `yt_analytics_${uid}`;
  const existing = await getUserDataById<YouTubeAnalyticsData>(docId);
  if (existing && existing.userId === uid) {
    await deleteUserDataById(docId, uid);
  }
}

export function subscribeInstagramAnalytics(
  uid: string,
  onData: (data: InstagramAnalyticsData | null) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeUserTypedCollection<InstagramAnalyticsData>(
    uid,
    'instagram_analytics',
    (a, b) => toMillis(b.syncedAt) - toMillis(a.syncedAt),
    (items) => onData(items[0] || null),
    onError
  );
}

export async function saveInstagramAnalytics(
  uid: string,
  incoming: InstagramAnalyticsData
): Promise<InstagramAnalyticsData> {
  if (!uid) throw new Error('Autentikasi diperlukan untuk menyimpan analitik Instagram.');
  const docId = `ig_analytics_${uid}`;
  const existing = await getUserDataById<InstagramAnalyticsData>(docId);
  const nowIso = new Date().toISOString();

  const existingSnapshots =
    existing && existing.userId === uid && existing.data.profile.userId === incoming.profile.userId
      ? existing.data.snapshots || []
      : [];

  const mergedSnapshots = [...existingSnapshots];
  for (const snap of incoming.snapshots || []) {
    const duplicateIdx = mergedSnapshots.findIndex(
      (s) => s.dateLabel === snap.dateLabel && s.timestamp.slice(0, 16) === snap.timestamp.slice(0, 16)
    );
    if (duplicateIdx >= 0) {
      mergedSnapshots[duplicateIdx] = snap;
    } else {
      mergedSnapshots.push(snap);
    }
  }
  mergedSnapshots.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const cleanData: InstagramAnalyticsData = {
    ...incoming,
    snapshots: mergedSnapshots.slice(-60),
  };

  await putUserData({
    id: docId,
    userId: uid,
    dataType: 'instagram_analytics',
    data: cleanData,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  return cleanData;
}

export async function clearInstagramAnalytics(uid: string): Promise<void> {
  if (!uid) return;
  const docId = `ig_analytics_${uid}`;
  const existing = await getUserDataById<InstagramAnalyticsData>(docId);
  if (existing && existing.userId === uid) {
    await deleteUserDataById(docId, uid);
  }
}

