import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, MeDTO } from '@nusa/shared';
import { API_URL_MISSING } from '../../config';
import { ApiError, api, setSessionLostHandler } from '../../services/api';
import { registerForPush, unregisterPush } from '../../services/push';
import { disconnectSocket } from '../../services/socket';
import * as tokenStore from '../../services/tokenStore';
import { clearKeys, initKeys } from '../e2ee/keys';

export type AuthStatus = 'loading' | 'error' | 'signedOut' | 'needsProfile' | 'ready';

interface AuthValue {
  status: AuthStatus;
  user: MeDTO | null;
  signInWithGoogle: (idToken: string) => Promise<void>;
  /** Development builds only; the server rejects this route in production. */
  signInDev: (email: string, name: string) => Promise<void>;
  setUser: (user: MeDTO) => void;
  signOut: () => Promise<void>;
  retry: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUserState] = useState<MeDTO | null>(null);

  const apply = useCallback((me: MeDTO) => {
    setUserState(me);
    setStatus(me.needsProfile ? 'needsProfile' : 'ready');
  }, []);

  const boot = useCallback(async () => {
    setStatus('loading');
    if (API_URL_MISSING) {
      setStatus('error');
      return;
    }
    try {
      await tokenStore.loadTokens();
      if (!tokenStore.getRefreshToken()) {
        setStatus('signedOut');
        return;
      }
      const me = await api<MeDTO>('/users/me');
      await initKeys(me.id);
      apply(me);
    } catch (err) {
      // A rejected session means sign in again; anything else (offline, server down) can be retried.
      if (err instanceof ApiError && err.status === 401) setStatus('signedOut');
      else setStatus('error');
    }
  }, [apply]);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    setSessionLostHandler(() => {
      disconnectSocket();
      clearKeys();
      qc.clear();
      setUserState(null);
      setStatus('signedOut');
    });
    return () => setSessionLostHandler(null);
  }, [qc]);

  useEffect(() => {
    if (status === 'ready') void registerForPush();
  }, [status]);

  const finishLogin = useCallback(
    async (res: AuthResponse) => {
      await tokenStore.saveTokens(res);
      qc.clear();
      await initKeys(res.user.id);
      apply(res.user);
    },
    [apply, qc],
  );

  const signInWithGoogle = useCallback(
    async (idToken: string) => finishLogin(await api<AuthResponse>('/auth/google', { method: 'POST', body: { idToken }, auth: false })),
    [finishLogin],
  );

  const signInDev = useCallback(
    async (email: string, name: string) => finishLogin(await api<AuthResponse>('/auth/dev', { method: 'POST', body: { email, name }, auth: false })),
    [finishLogin],
  );

  const signOut = useCallback(async () => {
    const refreshToken = tokenStore.getRefreshToken();
    await unregisterPush();
    if (refreshToken) {
      await api('/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }).catch(() => undefined);
    }
    disconnectSocket();
    await tokenStore.clearTokens();
    clearKeys();
    qc.clear();
    setUserState(null);
    setStatus('signedOut');
  }, [qc]);

  const setUser = useCallback((me: MeDTO) => apply(me), [apply]);

  const value = useMemo<AuthValue>(
    () => ({ status, user, signInWithGoogle, signInDev, setUser, signOut, retry: () => void boot() }),
    [status, user, signInWithGoogle, signInDev, setUser, signOut, boot],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
