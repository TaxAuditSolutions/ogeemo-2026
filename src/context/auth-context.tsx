'use client';

import type { User, Auth } from 'firebase/auth';
import { createContext, useState, useContext, ReactNode, useEffect, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { GoogleAuthProvider, signInWithPopup, signOut, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirebaseServices } from '@/firebase';
import type { AccessLevel } from '@/core/user-profile-service';
import { getUserProfile, updateUserProfile } from '@/core/user-profile-service';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
] as const;

// Strictly in-memory Google Workspace OAuth access token cache (never localStorage or sessionStorage).
let cachedGoogleAccessToken: string | null = null;
let isWorkspaceSigningIn = false;
// Track an active popup sign-in promise so concurrent clicks reuse it instead of triggering auth/cancelled-popup-request.
let pendingWorkspaceSignInPromise: Promise<string | null> | null = null;

export function getInMemoryGoogleAccessToken(): string | null {
  return cachedGoogleAccessToken;
}

export function clearInMemoryGoogleAccessToken(): void {
  cachedGoogleAccessToken = null;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  accessToken: string | null;
  accessLevel: AccessLevel | null;
  isMasterTenant: boolean;
  isOrgAdmin: boolean;
  isEditor: boolean;
  isViewer: boolean;
  auth: Auth | null;
  firebaseServices: ReturnType<typeof getFirebaseServices> | null;
  logout: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  connectGoogleWorkspace: () => Promise<string | null>;
  clearGoogleAccessToken: () => void;
  getGoogleAccessToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const authEntryPaths = ['/login', '/register'];
const emailActionPaths = ['/reset-password'];
const marketingPaths = [
  '/website',
  '/features',
  '/for-small-businesses',
  '/for-consultants',
  '/for-accountants',
  '/for-bookkeepers',
  '/for-virtual-assistants',
  '/for-lawyers',
  '/for-paralegals',
  '/blog',
  '/about',
  '/contact',
  '/privacy',
  '/terms'
];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [accessLevel, setAccessLevel] = useState<AccessLevel | null>(null);
  const [isMasterTenant, setIsMasterTenant] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [firebaseAuth, setFirebaseAuth] = useState<Auth | null>(null);
  const [firebaseServices, setFirebaseServices] = useState<ReturnType<typeof getFirebaseServices> | null>(null);

  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    try {
      const services = getFirebaseServices();
      setFirebaseAuth(services.auth);
      setFirebaseServices(services);
    } catch (error) {
      console.warn('Auth Context: Firebase services unavailable during prerender or build.', error);
      setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!firebaseAuth) {
      return;
    }

    // Hard fail-safe: if Firebase auth never responds, stop showing the loading screen
    // after 10 seconds and let the routing logic redirect to /login.
    const authTimeout = setTimeout(() => {
      setIsAuthLoading(false);
      console.warn("Auth: onAuthStateChanged did not fire within 10s. Forcing auth load complete.");
    }, 10000);

    setPersistence(firebaseAuth, browserLocalPersistence).catch((error: any) => {
      console.error('Firebase persistence error:', error);
    });

    const unsubscribe = firebaseAuth.onAuthStateChanged(async (currentUser: User | null) => {
      clearTimeout(authTimeout); // Auth responded — cancel the hard timeout

      if (currentUser) {
        if (cachedGoogleAccessToken) {
          setAccessToken(cachedGoogleAccessToken);
        } else if (!isWorkspaceSigningIn) {
          cachedGoogleAccessToken = null;
          setAccessToken(null);
        }
        // Force refresh to reduce stale custom-claims reads during auth migration.
        const idToken = await currentUser.getIdToken(true);
        let tokenResult;
        try {
          tokenResult = await currentUser.getIdTokenResult();
        } catch (tokenError) {
          console.warn('Auth Context: Unable to refresh token claims; falling back to cached claims/profile data.', tokenError);
          tokenResult = { claims: {} } as Awaited<ReturnType<typeof currentUser.getIdTokenResult>>;
        }
        const tokenAccessLevel = tokenResult.claims.accessLevel;
        const tokenOrgId = tokenResult.claims.orgId;
        const normalizedTokenAccessLevel =
          tokenAccessLevel === 'super_admin' || tokenAccessLevel === 'org_admin' || tokenAccessLevel === 'editor' || tokenAccessLevel === 'viewer'
            ? tokenAccessLevel
            : null;
        setAccessLevel(
          normalizedTokenAccessLevel
        );
        setIsMasterTenant(tokenResult.claims.isMasterTenant === true);

        // This creates the server-side session cookie.
        // A 5s timeout ensures a hanging call never blocks the login redirect.
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 5000);
          await fetch('/api/auth/session', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
            signal: controller.signal,
          });
          clearTimeout(timeout);
        } catch (e) {
          console.warn("Auth: Session cookie sync failed or timed out.", e);
        }

        // Expose authenticated user only after the server session cookie is synced
        // so downstream useEffect Server Actions (e.g., listMyOrgMemberships) have a valid cookie.
        setUser(currentUser);

        // --- High-Fidelity Profile Provisioning ---
        // Ensure that a Firestore profile exists for every authenticated user.
        // A 5s timeout prevents a Firestore hang from blocking the login redirect.
        try {
          const timeout = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Profile provisioning timed out')), 5000)
          );
          const profile = await Promise.race([getUserProfile(currentUser.uid), timeout]);
          if (!normalizedTokenAccessLevel && profile?.accessLevel) {
            setAccessLevel(profile.accessLevel);
          }
          const needsProvisioning = !profile;
          const missingAccessLevel = !!profile && !profile.accessLevel;
          const missingOrgId = !!profile && !profile.orgId;

          if (needsProvisioning || missingAccessLevel || missingOrgId) {
            console.log(`Auth Context: Provisioning/backfilling profile for ${currentUser.email}`);
            const effectiveAccessLevel: AccessLevel =
              normalizedTokenAccessLevel || profile?.accessLevel || 'viewer';
            const effectiveOrgId =
              (typeof tokenOrgId === 'string' && tokenOrgId.trim() ? tokenOrgId : undefined) ||
              profile?.orgId;

            await Promise.race([
              updateUserProfile(currentUser.uid, currentUser.email!, {
                displayName: currentUser.displayName || profile?.displayName || '',
                accessLevel: effectiveAccessLevel,
                orgId: effectiveOrgId,
              }),
              new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('Profile update timed out')), 5000)
              ),
            ]);

            if (!normalizedTokenAccessLevel) {
              setAccessLevel(effectiveAccessLevel);
            }
          }
        } catch (error) {
          console.error("Auth Context: Failed to provision user profile.", error);
        }

      } else {
        // Clear everything on sign out
        cachedGoogleAccessToken = null;
        setUser(null);
        setAccessToken(null);
        setAccessLevel(null);
        setIsMasterTenant(false);
        fetch('/api/auth/session', { method: 'DELETE', credentials: 'include' }).catch(() => { });
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, [firebaseAuth]);


  useEffect(() => {
    if (!isAuthLoading && pathname) {
      const isAuthEntryPath = authEntryPaths.some(p => pathname.startsWith(p));
      const isPublicPath = isAuthEntryPath || emailActionPaths.some(p => pathname.startsWith(p));
      const isMarketingPath = marketingPaths.some(p => pathname.startsWith(p)) || pathname === '/';

      // Authenticated users may still need to process an emailed account action.
      if (user && isAuthEntryPath) {
        router.push('/event-manager');
      }

      // If the user is NOT authenticated and NOT on a allowed path, send them to login
      if (!user && !isPublicPath && !isMarketingPath) {
        router.push('/login');
      }
    }
  }, [user, isAuthLoading, pathname, router]);

  const clearGoogleAccessToken = useCallback(() => {
    cachedGoogleAccessToken = null;
    setAccessToken(null);
  }, []);

  const connectGoogleWorkspace = useCallback(async (): Promise<string | null> => {
    if (!firebaseAuth) {
      throw new Error('Firebase auth has not been initialized yet.');
    }

    if (pendingWorkspaceSignInPromise) {
      return pendingWorkspaceSignInPromise;
    }

    const provider = new GoogleAuthProvider();
    for (const scope of GOOGLE_WORKSPACE_SCOPES) {
      provider.addScope(scope);
    }
    provider.setCustomParameters({ prompt: 'select_account' });

    isWorkspaceSigningIn = true;
    const runSignIn = (async () => {
      try {
        const result = await signInWithPopup(firebaseAuth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const token = credential?.accessToken ?? null;
        if (!token) {
          throw new Error('Google sign-in succeeded, but no Google Workspace access token was returned.');
        }
        cachedGoogleAccessToken = token;
        setAccessToken(token);
        return token;
      } catch (error: any) {
        const code = error?.code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return null;
        }
        throw error;
      } finally {
        isWorkspaceSigningIn = false;
        pendingWorkspaceSignInPromise = null;
      }
    })();

    pendingWorkspaceSignInPromise = runSignIn;
    return runSignIn;
  }, [firebaseAuth]);

  const signInWithGoogle = useCallback(async () => {
    await connectGoogleWorkspace();
  }, [connectGoogleWorkspace]);

  const getGoogleAccessToken = useCallback(async (): Promise<string | null> => {
    if (cachedGoogleAccessToken) {
      return cachedGoogleAccessToken;
    }
    try {
      return await connectGoogleWorkspace();
    } catch (error) {
      console.error('Failed to sign in to get Google Access Token', error);
      return null;
    }
  }, [connectGoogleWorkspace]);

  const logout = useCallback(async () => {
    await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => { });
    if (firebaseAuth) {
      await signOut(firebaseAuth);
    }
    cachedGoogleAccessToken = null;
    setUser(null);
    setAccessToken(null);
    setAccessLevel(null);
    setIsMasterTenant(false);
    router.push('/login');
  }, [router, firebaseAuth]);

  const isOrgAdmin = accessLevel === 'org_admin' || accessLevel === 'super_admin';
  const isEditor = accessLevel === 'editor' || isOrgAdmin;
  const isViewer = accessLevel === 'viewer' || isEditor;

  const value = {
    user,
    isLoading: isAuthLoading,
    accessToken,
    accessLevel,
    isMasterTenant,
    isOrgAdmin,
    isEditor,
    isViewer,
    auth: firebaseAuth,
    firebaseServices,
    logout,
    signInWithGoogle,
    connectGoogleWorkspace,
    clearGoogleAccessToken,
    getGoogleAccessToken,
  };

  return (
    <AuthContext.Provider value={value}>
      {/* Always render children to prevent hydration mismatches and "Rendered more hooks" errors */}
      {children}

      {/* Render loading overlay on top if needed */}
      {isAuthLoading && (
        <div className="fixed inset-0 z-50 flex h-screen w-screen items-center justify-center bg-background">
          <div className="text-center">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent mb-4"></div>
            <p className="font-semibold">Starting app...</p>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
