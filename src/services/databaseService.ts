export type UserDataType =
  | 'profile'
  | 'business'
  | 'product'
  | 'generation'
  | 'ai_usage'
  | 'folder'
  | 'saved_content'
  | 'calendar_item'
  | 'chat_session'
  | 'chat_message';

export interface LocalUserRecord {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  iterations: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalSessionRecord {
  sessionId: string;
  userId: string;
  rememberMe: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface UserDataRecord<T = Record<string, unknown>> {
  id: string;
  userId: string;
  dataType: UserDataType;
  data: T;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseChangeEvent {
  scope: UserDataType | 'session' | 'user' | 'all';
  userId?: string;
}

const DB_NAME = 'creatorscale_local_db';
const DB_VERSION = 3;

export const STORE_USERS = 'users';
export const STORE_SESSIONS = 'user_sessions';
export const STORE_USER_DATA = 'user_data';

let dbPromise: Promise<IDBDatabase> | null = null;

type ChangeListener = (event: DatabaseChangeEvent) => void;
const changeListeners = new Set<ChangeListener>();

let syncChannel: BroadcastChannel | null = null;
function ensureSyncChannel(): BroadcastChannel | null {
  if (syncChannel) return syncChannel;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      syncChannel = new BroadcastChannel('creatorscale_local_db_sync');
      syncChannel.onmessage = (ev) => {
        const detail = (ev?.data || { scope: 'all' }) as DatabaseChangeEvent;
        changeListeners.forEach((fn) => fn(detail));
      };
    } catch {
      syncChannel = null;
    }
  }
  return syncChannel;
}

export function notifyDatabaseChange(event: DatabaseChangeEvent = { scope: 'all' }): void {
  changeListeners.forEach((fn) => {
    try {
      fn(event);
    } catch (err) {
      console.error('Database subscriber callback error:', err);
    }
  });
  const ch = ensureSyncChannel();
  if (ch) {
    try {
      ch.postMessage(event);
    } catch {
      // ignore cross-tab broadcast failures
    }
  }
}

export function subscribeDatabaseChanges(listener: ChangeListener): () => void {
  ensureSyncChannel();
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

export function resetDatabaseConnection(): void {
  dbPromise = null;
}

function ensureSchema(db: IDBDatabase, tx: IDBTransaction | null): void {
  let userStore: IDBObjectStore;
  if (!db.objectStoreNames.contains(STORE_USERS)) {
    userStore = db.createObjectStore(STORE_USERS, { keyPath: 'id' });
  } else if (tx) {
    userStore = tx.objectStore(STORE_USERS);
  } else {
    throw new Error('Transaksi upgrade tidak tersedia untuk store users.');
  }
  if (!userStore.indexNames.contains('by_email')) {
    userStore.createIndex('by_email', 'email', { unique: true });
  }

  let sessionStore: IDBObjectStore;
  if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
    sessionStore = db.createObjectStore(STORE_SESSIONS, { keyPath: 'sessionId' });
  } else if (tx) {
    sessionStore = tx.objectStore(STORE_SESSIONS);
  } else {
    throw new Error('Transaksi upgrade tidak tersedia untuk store user_sessions.');
  }
  if (!sessionStore.indexNames.contains('by_userId')) {
    sessionStore.createIndex('by_userId', 'userId', { unique: false });
  }

  let dataStore: IDBObjectStore;
  if (!db.objectStoreNames.contains(STORE_USER_DATA)) {
    dataStore = db.createObjectStore(STORE_USER_DATA, { keyPath: 'id' });
  } else if (tx) {
    dataStore = tx.objectStore(STORE_USER_DATA);
  } else {
    throw new Error('Transaksi upgrade tidak tersedia untuk store user_data.');
  }
  if (!dataStore.indexNames.contains('by_userId')) {
    dataStore.createIndex('by_userId', 'userId', { unique: false });
  }
  if (!dataStore.indexNames.contains('by_userId_type')) {
    dataStore.createIndex('by_userId_type', ['userId', 'dataType'], { unique: false });
  }

  // Purge obsolete social_channel / youtube_analytics / instagram_analytics records while keeping all other user data intact
  if (tx) {
    const legacyTypes = new Set(['social_channel', 'youtube_analytics', 'instagram_analytics']);
    const cursorReq = dataStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      const val = cursor.value as { dataType?: string } | undefined;
      if (val?.dataType && legacyTypes.has(val.dataType)) {
        cursor.delete();
      }
      cursor.continue();
    };
  }
}

function hasRequiredSchema(db: IDBDatabase): boolean {
  if (
    !db.objectStoreNames.contains(STORE_USERS) ||
    !db.objectStoreNames.contains(STORE_SESSIONS) ||
    !db.objectStoreNames.contains(STORE_USER_DATA)
  ) {
    return false;
  }
  try {
    const tx = db.transaction([STORE_USERS, STORE_SESSIONS, STORE_USER_DATA], 'readonly');
    const userStore = tx.objectStore(STORE_USERS);
    const sessionStore = tx.objectStore(STORE_SESSIONS);
    const dataStore = tx.objectStore(STORE_USER_DATA);
    return (
      userStore.indexNames.contains('by_email') &&
      sessionStore.indexNames.contains('by_userId') &&
      dataStore.indexNames.contains('by_userId') &&
      dataStore.indexNames.contains('by_userId_type')
    );
  } catch {
    return false;
  }
}

function openAttempt(targetVersion?: number): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request =
      typeof targetVersion === 'number'
        ? globalThis.indexedDB.open(DB_NAME, targetVersion)
        : globalThis.indexedDB.open(DB_NAME);

    request.onupgradeneeded = () => {
      ensureSchema(request.result, request.transaction);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error || new Error('Gagal membuka database lokal IndexedDB.'));
    };

    request.onblocked = () => {
      reject(
        new Error('Database lokal sedang digunakan oleh tab lain. Tutup tab lain atau muat ulang halaman.')
      );
    };
  });
}

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  if (typeof globalThis.indexedDB === 'undefined') {
    return Promise.reject(new Error('Browser Anda tidak mendukung penyimpanan IndexedDB lokal.'));
  }

  dbPromise = (async () => {
    let db: IDBDatabase;
    try {
      db = await openAttempt(DB_VERSION);
    } catch (err) {
      if ((err as { name?: string })?.name === 'VersionError') {
        db = await openAttempt();
      } else {
        throw err;
      }
    }

    if (!hasRequiredSchema(db)) {
      const nextVersion = Math.max(db.version + 1, DB_VERSION + 1);
      db.close();
      db = await openAttempt(nextVersion);
    }

    db.onversionchange = () => {
      db.close();
      dbPromise = null;
    };
    db.onclose = () => {
      dbPromise = null;
    };
    return db;
  })().catch((err) => {
    dbPromise = null;
    throw err;
  });

  return dbPromise;
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Operasi IndexedDB gagal.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaksi IndexedDB gagal.'));
    tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan.'));
  });
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assertOwnership<T>(record: UserDataRecord<T> | null | undefined, uid: string): UserDataRecord<T> {
  if (!uid || !record || record.userId !== uid) {
    throw new Error('Akses ditolak: Anda tidak memiliki izin untuk mengakses atau mengubah data ini.');
  }
  return record;
}

// Users Store Operations
export async function getUserById(id: string): Promise<LocalUserRecord | null> {
  if (!id) return null;
  const db = await openDatabase();
  const tx = db.transaction(STORE_USERS, 'readonly');
  const store = tx.objectStore(STORE_USERS);
  const res = await reqToPromise(store.get(id));
  await txDone(tx);
  return (res as LocalUserRecord | undefined) || null;
}

export async function getUserByEmail(email: string): Promise<LocalUserRecord | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const db = await openDatabase();
  const tx = db.transaction(STORE_USERS, 'readonly');
  const store = tx.objectStore(STORE_USERS);
  let res: LocalUserRecord | undefined;
  if (store.indexNames.contains('by_email')) {
    const index = store.index('by_email');
    res = (await reqToPromise(index.get(normalized))) as LocalUserRecord | undefined;
  } else {
    const allUsers = (await reqToPromise(store.getAll())) as LocalUserRecord[];
    res = allUsers.find((u) => normalizeEmail(u.email) === normalized);
  }
  await txDone(tx);
  return res || null;
}

export async function putUser(user: LocalUserRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_USERS, 'readwrite');
  const store = tx.objectStore(STORE_USERS);
  await reqToPromise(store.put({ ...user, email: normalizeEmail(user.email) }));
  await txDone(tx);
  notifyDatabaseChange({ scope: 'user', userId: user.id });
}

// Sessions Store Operations
export async function getSessionRecord(sessionId: string): Promise<LocalSessionRecord | null> {
  if (!sessionId) return null;
  const db = await openDatabase();
  const tx = db.transaction(STORE_SESSIONS, 'readonly');
  const store = tx.objectStore(STORE_SESSIONS);
  const res = await reqToPromise(store.get(sessionId));
  await txDone(tx);
  return (res as LocalSessionRecord | undefined) || null;
}

export async function putSessionRecord(session: LocalSessionRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  const store = tx.objectStore(STORE_SESSIONS);
  await reqToPromise(store.put(session));
  await txDone(tx);
  notifyDatabaseChange({ scope: 'session', userId: session.userId });
}

export async function deleteSessionRecord(sessionId: string): Promise<void> {
  if (!sessionId) return;
  const db = await openDatabase();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  const store = tx.objectStore(STORE_SESSIONS);
  await reqToPromise(store.delete(sessionId));
  await txDone(tx);
  notifyDatabaseChange({ scope: 'session' });
}

export async function deleteSessionsForUser(userId: string): Promise<void> {
  if (!userId) return;
  const db = await openDatabase();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  const store = tx.objectStore(STORE_SESSIONS);
  let keys: IDBValidKey[] = [];
  if (store.indexNames.contains('by_userId')) {
    const index = store.index('by_userId');
    keys = await reqToPromise(index.getAllKeys(userId));
  } else {
    const allSessions = (await reqToPromise(store.getAll())) as LocalSessionRecord[];
    keys = allSessions.filter((s) => s.userId === userId).map((s) => s.sessionId);
  }
  for (const key of keys) {
    await reqToPromise(store.delete(key));
  }
  await txDone(tx);
  notifyDatabaseChange({ scope: 'session', userId });
}

// User Data Store Operations (strictly partitioned by userId)
export async function getUserDataById<T = Record<string, unknown>>(id: string): Promise<UserDataRecord<T> | null> {
  if (!id) return null;
  const db = await openDatabase();
  const tx = db.transaction(STORE_USER_DATA, 'readonly');
  const store = tx.objectStore(STORE_USER_DATA);
  const res = await reqToPromise(store.get(id));
  await txDone(tx);
  return (res as UserDataRecord<T> | undefined) || null;
}

export async function listUserDataByType<T = Record<string, unknown>>(
  userId: string,
  dataType: UserDataType
): Promise<UserDataRecord<T>[]> {
  if (!userId) return [];
  const db = await openDatabase();
  const tx = db.transaction(STORE_USER_DATA, 'readonly');
  const store = tx.objectStore(STORE_USER_DATA);
  let rows: UserDataRecord<T>[] = [];
  if (store.indexNames.contains('by_userId_type')) {
    const index = store.index('by_userId_type');
    rows = (await reqToPromise(index.getAll([userId, dataType]))) as UserDataRecord<T>[];
  } else if (store.indexNames.contains('by_userId')) {
    const index = store.index('by_userId');
    rows = (await reqToPromise(index.getAll(userId))) as UserDataRecord<T>[];
  } else {
    rows = (await reqToPromise(store.getAll())) as UserDataRecord<T>[];
  }
  await txDone(tx);
  // Defense-in-depth: strictly enforce userId isolation
  return (rows || []).filter((r) => r.userId === userId && r.dataType === dataType);
}

export async function putUserData<T = Record<string, unknown>>(record: UserDataRecord<T>): Promise<void> {
  if (!record.userId) {
    throw new Error('Data wajib memiliki userId yang valid.');
  }
  const db = await openDatabase();
  const tx = db.transaction(STORE_USER_DATA, 'readwrite');
  const store = tx.objectStore(STORE_USER_DATA);
  await reqToPromise(store.put(record));
  await txDone(tx);
  notifyDatabaseChange({ scope: record.dataType, userId: record.userId });
}

export async function putUserDataBatch<T = Record<string, unknown>>(records: UserDataRecord<T>[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openDatabase();
  const tx = db.transaction(STORE_USER_DATA, 'readwrite');
  const store = tx.objectStore(STORE_USER_DATA);
  for (const record of records) {
    if (!record.userId) {
      throw new Error('Semua record wajib memiliki userId yang valid.');
    }
    await reqToPromise(store.put(record));
  }
  await txDone(tx);
  notifyDatabaseChange({ scope: 'all', userId: records[0].userId });
}

export async function deleteUserDataById(id: string, userId: string): Promise<void> {
  if (!id || !userId) {
    throw new Error('ID data dan userId wajib diisi.');
  }
  const db = await openDatabase();
  const tx = db.transaction(STORE_USER_DATA, 'readwrite');
  const store = tx.objectStore(STORE_USER_DATA);
  const existing = (await reqToPromise(store.get(id))) as UserDataRecord | undefined;
  assertOwnership(existing, userId);
  await reqToPromise(store.delete(id));
  await txDone(tx);
  notifyDatabaseChange({ scope: existing!.dataType, userId });
}

export async function deleteUserDataByIds(ids: string[], userId: string): Promise<void> {
  if (!ids.length || !userId) return;
  const db = await openDatabase();
  const tx = db.transaction(STORE_USER_DATA, 'readwrite');
  const store = tx.objectStore(STORE_USER_DATA);
  for (const id of ids) {
    const existing = (await reqToPromise(store.get(id))) as UserDataRecord | undefined;
    if (existing && existing.userId === userId) {
      await reqToPromise(store.delete(id));
    }
  }
  await txDone(tx);
  notifyDatabaseChange({ scope: 'all', userId });
}
