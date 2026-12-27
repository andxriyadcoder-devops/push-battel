import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { ensureAnonymousSignIn } from '../firebase/auth';
import { toUserFacingFirebaseError } from '../firebase/errors';
import { getFirebaseServices } from '../firebase/firebase';

export type AuthStatus = 'loading' | 'ready' | 'error';

export interface AuthState {
  user: User | null;
  status: AuthStatus;
  error: string | null;
  retry: () => void;
}

/**
 * Automatically establishes and persists an anonymous Firebase Auth session on startup.
 * Gates room creation until authentication is ready.
 */
export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    setStatus('loading');
    setError(null);

    try {
      const { auth } = getFirebaseServices();

      unsubscribe = onAuthStateChanged(
        auth,
        (nextUser) => {
          if (!active) return;
          if (nextUser) {
            setUser(nextUser);
            setStatus('ready');
            setError(null);
          }
        },
        (listenerError) => {
          if (!active) return;
          setError(toUserFacingFirebaseError(listenerError).message);
          setStatus('error');
        },
      );

      void ensureAnonymousSignIn(auth)
        .then((signedInUser) => {
          if (!active) return;
          setUser(signedInUser);
          setStatus('ready');
          setError(null);
        })
        .catch((authError) => {
          if (!active) return;
          setUser(null);
          setError(toUserFacingFirebaseError(authError).message);
          setStatus('error');
        });
    } catch (initError) {
      if (!active) return;
      setUser(null);
      setError(toUserFacingFirebaseError(initError).message);
      setStatus('error');
    }

    return () => {
      active = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [attempt]);

  return { user, status, error, retry };
}
