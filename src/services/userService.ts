import { isValidAIProviderId } from '../lib/aiProviders';
import { UserProfile } from '../types/marketscale';
import {
  assertOwnership,
  getUserById,
  getUserDataById,
  putUser,
  putUserData,
  subscribeDatabaseChanges,
  UserDataRecord,
} from './databaseService';

function getProfileRecordId(uid: string): string {
  return `profile_${uid}`;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;
  const record = await getUserDataById<UserProfile>(getProfileRecordId(uid));
  if (!record || record.userId !== uid) return null;
  return record.data;
}

export async function ensureUserProfile(
  uid: string,
  name: string,
  email: string,
  avatarUrl = ''
): Promise<UserProfile> {
  if (!uid) {
    throw new Error('User ID wajib tersedia untuk profil.');
  }

  const recordId = getProfileRecordId(uid);
  const existing = await getUserDataById<UserProfile>(recordId);
  const nowIso = new Date().toISOString();

  if (existing) {
    assertOwnership(existing, uid);
    const current = existing.data;
    const nextName = current.name || (name || 'Pemilik Bisnis').slice(0, 100);
    const nextEmail = current.email || (email || '').slice(0, 120);
    const nextAvatar = current.avatarUrl || (avatarUrl || '').slice(0, 500);

    if (nextName !== current.name || nextEmail !== current.email || nextAvatar !== current.avatarUrl) {
      const updatedProfile: UserProfile = {
        ...current,
        name: nextName,
        email: nextEmail,
        avatarUrl: nextAvatar,
        updatedAt: nowIso,
      };
      await putUserData<UserProfile>({
        ...existing,
        data: updatedProfile,
        updatedAt: nowIso,
      });
      return updatedProfile;
    }

    return current;
  }

  const initialProfile: UserProfile = {
    uid,
    name: (name || 'Pemilik Bisnis').slice(0, 100),
    email: (email || '').slice(0, 120),
    avatarUrl: (avatarUrl || '').slice(0, 500),
    plan: 'free',
    preferredModel: 'gemini-4-hydrogen',
    onboardingCompleted: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const record: UserDataRecord<UserProfile> = {
    id: recordId,
    userId: uid,
    dataType: 'profile',
    data: initialProfile,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await putUserData(record);
  return initialProfile;
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'name' | 'avatarUrl' | 'plan' | 'preferredModel' | 'aiProvider' | 'aiBaseUrl' | 'onboardingCompleted'
    >
  >
): Promise<UserProfile> {
  if (!uid) {
    throw new Error('User ID wajib tersedia.');
  }

  const recordId = getProfileRecordId(uid);
  let existing = await getUserDataById<UserProfile>(recordId);
  if (!existing) {
    await ensureUserProfile(uid, updates.name || 'Pemilik Bisnis', '', updates.avatarUrl || '');
    existing = await getUserDataById<UserProfile>(recordId);
  }
  assertOwnership(existing, uid);

  const nowIso = new Date().toISOString();
  const current = existing!.data;
  const nextProfile: UserProfile = {
    ...current,
    updatedAt: nowIso,
  };

  if (typeof updates.name === 'string') {
    nextProfile.name = updates.name.trim().slice(0, 100) || current.name;
  }
  if (typeof updates.avatarUrl === 'string') {
    nextProfile.avatarUrl = updates.avatarUrl.slice(0, 500);
  }
  if (updates.plan === 'free' || updates.plan === 'pro') {
    nextProfile.plan = updates.plan;
  }
  if (typeof updates.preferredModel === 'string') {
    nextProfile.preferredModel = updates.preferredModel.slice(0, 100);
  }
  if (typeof updates.aiProvider === 'string' && isValidAIProviderId(updates.aiProvider)) {
    nextProfile.aiProvider = updates.aiProvider;
  }
  if (typeof updates.aiBaseUrl === 'string') {
    nextProfile.aiBaseUrl = updates.aiBaseUrl.slice(0, 300);
  }
  if (typeof updates.onboardingCompleted === 'boolean') {
    nextProfile.onboardingCompleted = updates.onboardingCompleted;
  }

  await putUserData<UserProfile>({
    ...existing!,
    data: nextProfile,
    updatedAt: nowIso,
  });

  if (typeof updates.name === 'string' && updates.name.trim()) {
    const userRecord = await getUserById(uid);
    if (userRecord) {
      await putUser({
        ...userRecord,
        username: nextProfile.name,
        updatedAt: nowIso,
      });
    }
  }

  return nextProfile;
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;

  const refresh = async () => {
    try {
      const profile = await getUserProfile(uid);
      if (active) onData(profile);
    } catch (err) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error('Gagal memuat profil pengguna.'));
      }
    }
  };

  void refresh();

  const unsub = subscribeDatabaseChanges((ev) => {
    if (ev.userId && ev.userId !== uid) return;
    if (ev.scope === 'profile' || ev.scope === 'all' || ev.scope === 'user') {
      void refresh();
    }
  });

  return () => {
    active = false;
    unsub();
  };
}
