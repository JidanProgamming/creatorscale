import { LocalAuthUser, restoreAuthenticatedUser } from './authService';

export interface AuthGuardResult {
  authenticated: boolean;
  user: LocalAuthUser | null;
}

export async function verifyAuthAccess(): Promise<AuthGuardResult> {
  try {
    const user = await restoreAuthenticatedUser();
    if (!user) {
      return { authenticated: false, user: null };
    }
    return { authenticated: true, user };
  } catch {
    return { authenticated: false, user: null };
  }
}
