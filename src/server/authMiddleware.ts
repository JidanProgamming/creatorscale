import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

export const DEMO_USER_UID = 'demo-creatorscale-user';
const LOCAL_TOKEN_SECRET =
  process.env.LOCAL_TOKEN_SECRET ||
  process.env.DEMO_TOKEN_SECRET ||
  crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_SEC = 7200; // 2 hours

export interface AuthenticatedUser {
  uid: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  isDemo?: boolean;
}

export function sanitizeLocalUid(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{6,100}$/.test(trimmed)) return null;
  if (trimmed === DEMO_USER_UID) return null;
  return trimmed;
}

function signToken(uid: string, isDemo: boolean): { token: string; expiresInSec: number } {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SEC;
  const payloadObj = {
    uid,
    isDemo,
    exp,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', LOCAL_TOKEN_SECRET).update(payloadB64).digest('base64url');
  return {
    token: `${payloadB64}.${sig}`,
    expiresInSec: TOKEN_TTL_SEC,
  };
}

export function issueDemoToken(): { token: string; expiresInSec: number } {
  return signToken(DEMO_USER_UID, true);
}

export function issueLocalToken(uid: string): { token: string; expiresInSec: number } {
  const safeUid = sanitizeLocalUid(uid);
  if (!safeUid) {
    throw new Error('User ID lokal tidak valid.');
  }
  return signToken(safeUid, false);
}

export function verifySignedToken(
  token: string,
  expectedIsDemo: boolean
): { uid: string; isDemo: boolean } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', LOCAL_TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      isDemo?: boolean;
      exp?: number;
    };
    if (typeof parsed.uid !== 'string' || !parsed.uid || !parsed.exp) return null;
    if (Boolean(parsed.isDemo) !== expectedIsDemo) return null;
    if (expectedIsDemo && parsed.uid !== DEMO_USER_UID) return null;
    if (!expectedIsDemo && !sanitizeLocalUid(parsed.uid)) return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return { uid: parsed.uid, isDemo: Boolean(parsed.isDemo) };
  } catch {
    return null;
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }

  if (authHeader.startsWith('Demo ')) {
    const demoToken = authHeader.slice('Demo '.length).trim();
    const verified = demoToken ? verifySignedToken(demoToken, true) : null;
    if (!verified) {
      res.status(401).json({ error: 'Sesi demo telah berakhir. Silakan muat ulang atau coba kembali.' });
      return;
    }
    req.user = { uid: DEMO_USER_UID };
    req.isDemo = true;
    next();
    return;
  }

  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const verified = token ? verifySignedToken(token, false) : null;
  if (!verified) {
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk ulang.' });
    return;
  }

  req.user = { uid: verified.uid };
  req.isDemo = false;
  next();
}
