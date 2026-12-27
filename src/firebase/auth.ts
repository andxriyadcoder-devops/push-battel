import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInAnonymously,
  type Auth,
  type User,
} from 'firebase/auth';

function waitForInitialAuthUser(auth: Auth): Promise<User | null> {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        unsubscribe();
        resolve(user);
      },
      (error) => {
        unsubscribe();
        reject(error);
      },
    );
  });
}

let inFlightSignIn: Promise<User> | null = null;

/**
 * Ensures the browser has a stable anonymous Firebase Auth session persisted in local storage.
 * Waits for any restored session before calling signInAnonymously so refreshes keep the same UID.
 */
export async function ensureAnonymousSignIn(auth: Auth): Promise<User> {
  if (inFlightSignIn) {
    return inFlightSignIn;
  }

  inFlightSignIn = (async () => {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      // Fallback safely if browser privacy mode blocks localStorage persistence
    }

    const existingUser = auth.currentUser ?? (await waitForInitialAuthUser(auth));
    if (existingUser) {
      return existingUser;
    }

    const credential = await signInAnonymously(auth);
    return credential.user;
  })();

  try {
    return await inFlightSignIn;
  } finally {
    inFlightSignIn = null;
  }
}
