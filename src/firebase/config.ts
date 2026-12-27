import appletConfigJson from '../../firebase-applet-config.json';

export interface FirebaseAppConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export type FirebaseConfigSource = 'env' | 'applet-config' | 'none';

export interface FirebaseConfigResolution {
  config: FirebaseAppConfig | null;
  source: FirebaseConfigSource;
  missingFields: string[];
  errorMessage: string | null;
}

interface EnvLike {
  [key: string]: string | boolean | undefined;
}

const REQUIRED_ENV_MAPPING: ReadonlyArray<{
  envKey: string;
  configKey: keyof Pick<FirebaseAppConfig, 'apiKey' | 'authDomain' | 'projectId' | 'appId'>;
}> = [
  { envKey: 'VITE_FIREBASE_API_KEY', configKey: 'apiKey' },
  { envKey: 'VITE_FIREBASE_AUTH_DOMAIN', configKey: 'authDomain' },
  { envKey: 'VITE_FIREBASE_PROJECT_ID', configKey: 'projectId' },
  { envKey: 'VITE_FIREBASE_APP_ID', configKey: 'appId' },
];

const ALL_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_DATABASE_ID',
] as const;

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value: string): boolean {
  return value.length === 0 || value.startsWith('YOUR_') || value.startsWith('MY_');
}

export function validateFirebaseConfig(candidate: Partial<FirebaseAppConfig> | null): string[] {
  if (!candidate) {
    return REQUIRED_ENV_MAPPING.map((item) => item.envKey);
  }

  const missing: string[] = [];
  for (const item of REQUIRED_ENV_MAPPING) {
    const val = cleanString(candidate[item.configKey]);
    if (isPlaceholder(val)) {
      missing.push(item.envKey);
    }
  }
  return missing;
}

function normalizeDatabaseId(value: string): string | undefined {
  const cleaned = value.trim();
  if (!cleaned || cleaned === '(default)') {
    return undefined;
  }
  return cleaned;
}

function extractProjectFromHostedDomain(domain: string): string | null {
  const lower = domain.toLowerCase();
  const suffixes = ['.firebaseapp.com', '.web.app', '.firebasestorage.app', '.appspot.com'];
  for (const suffix of suffixes) {
    if (lower.endsWith(suffix)) {
      const prefix = domain.slice(0, -suffix.length);
      return prefix || null;
    }
  }
  return null;
}

/**
 * Ensures authDomain and storageBucket (when using standard Firebase domains)
 * do not belong to a different project than projectId.
 */
export function validateFirebaseProjectConsistency(config: FirebaseAppConfig): string[] {
  const issues: string[] = [];
  const projectId = config.projectId.trim();

  const authProject = extractProjectFromHostedDomain(config.authDomain);
  if (authProject && authProject !== projectId) {
    issues.push(
      `VITE_FIREBASE_AUTH_DOMAIN ("${config.authDomain}") does not match VITE_FIREBASE_PROJECT_ID ("${projectId}").`,
    );
  }

  if (config.storageBucket) {
    const bucketProject = extractProjectFromHostedDomain(config.storageBucket);
    if (bucketProject && bucketProject !== projectId) {
      issues.push(
        `VITE_FIREBASE_STORAGE_BUCKET ("${config.storageBucket}") does not match VITE_FIREBASE_PROJECT_ID ("${projectId}").`,
      );
    }
  }

  return issues;
}

function hasAnyConfiguredEnvValue(env: EnvLike): boolean {
  return ALL_FIREBASE_ENV_KEYS.some((key) => !isPlaceholder(cleanString(env[key])));
}

/**
 * Resolves Firebase configuration strictly from VITE_FIREBASE_* environment variables.
 * Does not silently fall back to or mix values from firebase-applet-config.json (grand-vim-r4flp).
 *
 * When a mismatched AI Studio named database ID belonging to another project is still
 * present in VITE_FIREBASE_DATABASE_ID, it is ignored so the app uses the target
 * project's default "(default)" Firestore database.
 */
export function resolveFirebaseConfig(
  env: EnvLike = import.meta.env as EnvLike,
  fallbackConfig: Partial<FirebaseAppConfig> | null = null,
): FirebaseConfigResolution {
  const envProjectId = cleanString(env.VITE_FIREBASE_PROJECT_ID);
  const rawEnvDatabaseId = normalizeDatabaseId(cleanString(env.VITE_FIREBASE_DATABASE_ID));

  const referenceProjectId = cleanString(fallbackConfig?.projectId || appletConfigJson.projectId);
  const referenceDatabaseId = normalizeDatabaseId(
    cleanString(fallbackConfig?.firestoreDatabaseId || appletConfigJson.firestoreDatabaseId),
  );

  // Guard against copying AI Studio's provisioned named database ID onto a different Firebase project.
  const isCrossProjectDatabaseMismatch = Boolean(
    rawEnvDatabaseId &&
      referenceDatabaseId &&
      envProjectId &&
      referenceProjectId &&
      envProjectId !== referenceProjectId &&
      rawEnvDatabaseId === referenceDatabaseId,
  );

  if (isCrossProjectDatabaseMismatch) {
    console.warn(
      `VITE_FIREBASE_DATABASE_ID ("${rawEnvDatabaseId}") belongs to project "${referenceProjectId}", not "${envProjectId}". Using the default Firestore database for "${envProjectId}" instead. Clear VITE_FIREBASE_DATABASE_ID in your environment variables.`,
    );
  }

  const fromEnv: Partial<FirebaseAppConfig> = {
    apiKey: cleanString(env.VITE_FIREBASE_API_KEY),
    authDomain: cleanString(env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: envProjectId,
    storageBucket: cleanString(env.VITE_FIREBASE_STORAGE_BUCKET) || undefined,
    messagingSenderId: cleanString(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || undefined,
    appId: cleanString(env.VITE_FIREBASE_APP_ID),
    firestoreDatabaseId: isCrossProjectDatabaseMismatch ? undefined : rawEnvDatabaseId,
  };

  const envMissing = validateFirebaseConfig(fromEnv);
  if (envMissing.length === 0) {
    const resolvedEnv = fromEnv as FirebaseAppConfig;
    const consistencyIssues = validateFirebaseProjectConsistency(resolvedEnv);
    if (consistencyIssues.length > 0) {
      return {
        config: null,
        source: 'none',
        missingFields: [],
        errorMessage: `Firebase configuration mismatch detected: ${consistencyIssues.join(' ')}`,
      };
    }

    return {
      config: resolvedEnv,
      source: 'env',
      missingFields: [],
      errorMessage: null,
    };
  }

  // Never fall back to another project when any VITE_FIREBASE_* env variable is already set.
  if (!hasAnyConfiguredEnvValue(env) && fallbackConfig) {
    const fallbackMissing = validateFirebaseConfig(fallbackConfig);
    if (fallbackMissing.length === 0) {
      return {
        config: {
          apiKey: cleanString(fallbackConfig.apiKey),
          authDomain: cleanString(fallbackConfig.authDomain),
          projectId: cleanString(fallbackConfig.projectId),
          storageBucket: cleanString(fallbackConfig.storageBucket) || undefined,
          messagingSenderId: cleanString(fallbackConfig.messagingSenderId) || undefined,
          appId: cleanString(fallbackConfig.appId),
          firestoreDatabaseId: normalizeDatabaseId(cleanString(fallbackConfig.firestoreDatabaseId)),
        },
        source: 'applet-config',
        missingFields: [],
        errorMessage: null,
      };
    }
  }

  return {
    config: null,
    source: 'none',
    missingFields: envMissing,
    errorMessage: `Firebase configuration is incomplete. Missing: ${envMissing.join(', ')}.`,
  };
}
