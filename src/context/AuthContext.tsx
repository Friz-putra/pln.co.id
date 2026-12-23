import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  ensureWorkspaceInitialized,
  migrateLegacyUserData,
} from '../services/workspaceService';

interface AuthContextType {
  user: User | null;
  authReady: boolean;
  workspaceReady: boolean;
  migratedCount: number;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [migratedCount, setMigratedCount] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const initializedForUidRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setWorkspaceReady(false);
        setMigratedCount(0);
        initializedForUidRef.current = null;
        return;
      }

      if (initializedForUidRef.current === firebaseUser.uid) {
        setWorkspaceReady(true);
        return;
      }

      try {
        // Initialize shared workspace/main once if not yet seeded (no users/{uid} storage!)
        await ensureWorkspaceInitialized(firebaseUser.uid);

        // Migrate any legacy per-user assets into workspace/main/assets and clean up users/{uid}
        const count = await migrateLegacyUserData(firebaseUser.uid);
        if (count > 0) {
          setMigratedCount(count);
        }

        initializedForUidRef.current = firebaseUser.uid;
        setAuthError(null);
        setWorkspaceReady(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyiapkan workspace bersama.';
        setAuthError(
          msg.includes('Quota exceeded')
            ? 'Kuota harian Firestore tercapai. Silakan coba kembali besok.'
            : 'Gagal menyambungkan ke database workspace bersama.'
        );
        setWorkspaceReady(false);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Login dibatalkan. Silakan klik tombol Masuk dengan Google lagi.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('Domain ini belum terdaftar di Firebase Authorized Domains.');
      } else {
        setAuthError('Gagal masuk dengan akun Google. Silakan coba beberapa saat lagi.');
      }
      console.error('Google Sign-In error:', err);
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setWorkspaceReady(false);
      initializedForUidRef.current = null;
    } catch (err) {
      console.error('Sign-Out error:', err);
      setAuthError('Gagal keluar dari akun.');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        workspaceReady,
        migratedCount,
        authError,
        isSigningIn,
        signInWithGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
