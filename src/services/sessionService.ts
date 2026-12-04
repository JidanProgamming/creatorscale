import { DEMO_UID } from '../lib/demoData';
import {
  deleteSessionRecord,
  getSessionRecord,
  getUserById,
  LocalSessionRecord,
  notifyDatabaseChange,
  putSessionRecord,
} from './databaseService';

const SESSION_POINTER_KEY = 'creatorscale_active_session_id';
const REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
const SESSION_ONLY_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

// In-memory fallback when browser Web Storage is unavailable (e.g. strict sandbox or tests)
let memorySessionIdPointer = '';

function generateSecureSessionId(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Web Crypto API tidak tersedia untuk membuat sesi yang aman.');
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `sess_${hex}`;
}

function writeSessionPointer(sessionId: string, rememberMe: boolean): void {
  memorySessionIdPointer = sessionId;
  if (typeof window === 'undefined') return;
  try {
    if (rememberMe) {
      window.localStorage.setItem(SESSION_POINTER_KEY, sessionId);
      window.sessionStorage.removeItem(SESSION_POINTER_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_POINTER_KEY, sessionId);
      window.localStorage.removeItem(SESSION_POINTER_KEY);
    }
  } catch {
    // fallback to in-memory pointer
  }
}

function readSessionPointer(): string {
  if (typeof window !== 'undefined') {
    try {
      const fromSession = window.sessionStorage.getItem(SESSION_POINTER_KEY);
      if (fromSession) return fromSession;
      const fromLocal = window.localStorage.getItem(SESSION_POINTER_KEY);
      if (fromLocal) return fromLocal;
    } catch {
      // fallback to in-memory pointer
    }
  }
  return memorySessionIdPointer;
}

function clearSessionPointer(): void {
  memorySessionIdPointer = '';
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_POINTER_KEY);
    window.localStorage.removeItem(SESSION_POINTER_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function createSession(userId: string, rememberMe = true): Promise<LocalSessionRecord> {
  if (!userId) {
    throw new Error('User ID wajib tersedia untuk membuat sesi.');
  }
  const now = Date.now();
  const ttl = rememberMe ? REMEMBER_TTL_MS : SESSION_ONLY_TTL_MS;
  const session: LocalSessionRecord = {
    sessionId: generateSecureSessionId(),
    userId,
    rememberMe,
    createdAt: now,
    expiresAt: now + ttl,
  };

  await putSessionRecord(session);
  writeSessionPointer(session.sessionId, rememberMe);
  return session;
}

export async function getActiveSession(): Promise<LocalSessionRecord | null> {
  const sessionId = readSessionPointer();
  if (!sessionId) return null;

  const session = await getSessionRecord(sessionId);
  if (!session) {
    clearSessionPointer();
    return null;
  }

  if (typeof session.expiresAt !== 'number' || session.expiresAt <= Date.now()) {
    await deleteSessionRecord(sessionId).catch(() => {});
    clearSessionPointer();
    return null;
  }

  if (session.userId !== DEMO_UID) {
    const user = await getUserById(session.userId);
    if (!user) {
      await deleteSessionRecord(sessionId).catch(() => {});
      clearSessionPointer();
      return null;
    }
  }

  return session;
}

export async function clearActiveSession(): Promise<void> {
  const sessionId = readSessionPointer();
  clearSessionPointer();
  if (sessionId) {
    await deleteSessionRecord(sessionId).catch(() => {});
  }
  notifyDatabaseChange({ scope: 'session' });
}
