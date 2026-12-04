import { DEMO_CREDENTIALS, DEMO_UID, isDemoCredentialPair } from '../lib/demoData';
import { seedDemoWorkspaceToIndexedDB } from './dataService';
import { getUserByEmail, getUserById, LocalUserRecord, normalizeEmail, putUser } from './databaseService';
import { clearActiveSession, createSession, getActiveSession } from './sessionService';
import { ensureUserProfile } from './userService';

export interface LocalAuthUser {
  uid: string;
  id: string;
  username: string;
  displayName: string;
  email: string;
  photoURL: string;
  isDemo: boolean;
}

export const DEMO_AUTH_USER: LocalAuthUser = {
  uid: DEMO_UID,
  id: DEMO_UID,
  username: DEMO_CREDENTIALS.name,
  displayName: DEMO_CREDENTIALS.name,
  email: DEMO_CREDENTIALS.email,
  photoURL: '',
  isDemo: true,
};

const PBKDF2_ITERATIONS = 120_000;
const PBKDF2_KEY_BITS = 256;
const SALT_BYTE_LENGTH = 16;

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API tidak tersedia di browser ini untuk mengamankan kata sandi.');
  }
  return globalThis.crypto.subtle;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) {
    throw new Error('Format hex tidak valid.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    out[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return out;
}

function generateRandomSaltHex(): string {
  const bytes = new Uint8Array(SALT_BYTE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function generateLocalUserId(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return `usr_${bytesToHex(bytes)}`;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(
  password: string,
  saltHex = generateRandomSaltHex(),
  iterations = PBKDF2_ITERATIONS
): Promise<{ hashHex: string; saltHex: string; iterations: number }> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);

  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
    },
    keyMaterial,
    PBKDF2_KEY_BITS
  );

  return {
    hashHex: bytesToHex(new Uint8Array(derivedBits)),
    saltHex,
    iterations,
  };
}

export async function verifyPassword(
  password: string,
  expectedHashHex: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<boolean> {
  if (!password || !expectedHashHex || !saltHex) return false;
  try {
    const derived = await hashPassword(password, saltHex, iterations);
    return constantTimeEqualBytes(hexToBytes(derived.hashHex), hexToBytes(expectedHashHex));
  } catch {
    return false;
  }
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function toLocalAuthUser(record: LocalUserRecord): LocalAuthUser {
  return {
    uid: record.id,
    id: record.id,
    username: record.username,
    displayName: record.username,
    email: record.email,
    photoURL: '',
    isDemo: false,
  };
}

export async function registerAccount(params: {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<LocalAuthUser> {
  const cleanUsername = params.username.trim().slice(0, 100);
  const normalizedEmail = normalizeEmail(params.email);
  const password = params.password;
  const confirmPassword = params.confirmPassword;

  if (!cleanUsername || cleanUsername.length < 2) {
    throw new Error('Nama pengguna minimal terdiri dari 2 karakter.');
  }
  if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (normalizedEmail === normalizeEmail(DEMO_CREDENTIALS.email)) {
    throw new Error('Email ini digunakan untuk Akun Demo. Silakan gunakan tombol Login atau Masuk Akun Demo.');
  }
  if (!password || password.length < 6) {
    throw new Error('Kata sandi minimal terdiri dari 6 karakter.');
  }
  if (password !== confirmPassword) {
    throw new Error('Konfirmasi kata sandi tidak cocok.');
  }

  const existing = await getUserByEmail(normalizedEmail);
  if (existing) {
    throw new Error('Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.');
  }

  const { hashHex, saltHex, iterations } = await hashPassword(password);
  const nowIso = new Date().toISOString();
  const userId = generateLocalUserId();

  const newUser: LocalUserRecord = {
    id: userId,
    username: cleanUsername,
    email: normalizedEmail,
    passwordHash: hashHex,
    passwordSalt: saltHex,
    iterations,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUser(newUser);
  await ensureUserProfile(userId, cleanUsername, normalizedEmail, '');
  await createSession(userId, true);

  return toLocalAuthUser(newUser);
}

export async function loginWithCredentials(params: {
  email: string;
  password: string;
  rememberMe?: boolean;
}): Promise<LocalAuthUser> {
  const normalizedEmail = normalizeEmail(params.email);
  const password = params.password;
  const rememberMe = params.rememberMe ?? true;

  if (!normalizedEmail || !password) {
    throw new Error('Email dan kata sandi wajib diisi.');
  }

  if (isDemoCredentialPair(normalizedEmail, password)) {
    return loginAsDemo(rememberMe);
  }

  if (!isValidEmailFormat(normalizedEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }

  const userRecord = await getUserByEmail(normalizedEmail);
  if (!userRecord) {
    throw new Error('Email atau kata sandi tidak sesuai.');
  }

  const ok = await verifyPassword(
    password,
    userRecord.passwordHash,
    userRecord.passwordSalt,
    userRecord.iterations
  );
  if (!ok) {
    throw new Error('Email atau kata sandi tidak sesuai.');
  }

  await ensureUserProfile(userRecord.id, userRecord.username, userRecord.email, '');
  await createSession(userRecord.id, rememberMe);

  return toLocalAuthUser(userRecord);
}

export async function loginAsDemo(rememberMe = true): Promise<LocalAuthUser> {
  await seedDemoWorkspaceToIndexedDB(false);
  await createSession(DEMO_UID, rememberMe);
  return DEMO_AUTH_USER;
}

export async function resetDemoWorkspace(): Promise<void> {
  await seedDemoWorkspaceToIndexedDB(true);
}

export async function restoreAuthenticatedUser(): Promise<LocalAuthUser | null> {
  const session = await getActiveSession();
  if (!session) return null;

  if (session.userId === DEMO_UID) {
    await seedDemoWorkspaceToIndexedDB(false);
    return DEMO_AUTH_USER;
  }

  const userRecord = await getUserById(session.userId);
  if (!userRecord) {
    await clearActiveSession();
    return null;
  }

  await ensureUserProfile(userRecord.id, userRecord.username, userRecord.email, '');
  return toLocalAuthUser(userRecord);
}

export async function logoutAccount(): Promise<void> {
  await clearActiveSession();
}
