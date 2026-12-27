import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import { resolveFirebaseConfig, type FirebaseAppConfig, type FirebaseConfigSource } from './config';
import { AppFirebaseError } from './errors';

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  config: FirebaseAppConfig;
  source: FirebaseConfigSource;
}

let cachedServices: FirebaseServices | null = null;
let connectionProbeStarted = false;

async function testConnection(db: Firestore): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore client is offline).');
    }
  }
}

/**
 * Lazily initializes and returns singleton Firebase App, Auth, and Firestore instances.
 * Throws AppFirebaseError('config-missing', ...) with clear guidance when configuration is incomplete.
 */
export function getFirebaseServices(): FirebaseServices {
  if (cachedServices) {
    return cachedServices;
  }

  const resolution = resolveFirebaseConfig();
  if (!resolution.config) {
    throw new AppFirebaseError(
      'config-missing',
      resolution.errorMessage ??
        'Firebase is not configured yet. Set the required VITE_FIREBASE_* environment variables and reload.',
    );
  }

  const { config, source } = resolution;
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  const auth = getAuth(app);
  const db = config.firestoreDatabaseId
    ? getFirestore(app, config.firestoreDatabaseId)
    : getFirestore(app);

  cachedServices = { app, auth, db, config, source };

  if (!connectionProbeStarted) {
    connectionProbeStarted = true;
    void testConnection(db);
  }

  return cachedServices;
}
