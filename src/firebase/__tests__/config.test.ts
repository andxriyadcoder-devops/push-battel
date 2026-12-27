import { describe, expect, it, vi } from 'vitest';
import {
  resolveFirebaseConfig,
  validateFirebaseConfig,
  validateFirebaseProjectConsistency,
  type FirebaseAppConfig,
} from '../config';

const VALID_FALLBACK: FirebaseAppConfig = {
  apiKey: 'fallback-api-key',
  authDomain: 'grand-vim-r4flp.firebaseapp.com',
  projectId: 'grand-vim-r4flp',
  storageBucket: 'grand-vim-r4flp.firebasestorage.app',
  appId: '1:123:web:abc',
  firestoreDatabaseId: 'ai-studio-pushbattleai-985c3c5f-55e6-45cd-be6f-88aa3c36d5ff',
};

describe('Firebase configuration validation and resolution', () => {
  it('flags missing and placeholder fields in validateFirebaseConfig', () => {
    expect(validateFirebaseConfig(null)).toEqual([
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_APP_ID',
    ]);

    expect(
      validateFirebaseConfig({
        apiKey: 'YOUR_API_KEY',
        authDomain: 'pushbattle-ai.firebaseapp.com',
        projectId: 'MY_PROJECT_ID',
        appId: '   ',
      }),
    ).toEqual([
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_APP_ID',
    ]);

    expect(validateFirebaseConfig(VALID_FALLBACK)).toEqual([]);
  });

  it('resolves complete pushbattle-ai env config using the default Firestore database', () => {
    const result = resolveFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'test-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'pushbattle-ai.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'pushbattle-ai',
      VITE_FIREBASE_STORAGE_BUCKET: 'pushbattle-ai.firebasestorage.app',
      VITE_FIREBASE_APP_ID: '1:999:web:pushbattle',
      VITE_FIREBASE_DATABASE_ID: '',
    });

    expect(result.source).toBe('env');
    expect(result.errorMessage).toBeNull();
    expect(result.missingFields).toEqual([]);
    expect(result.config).toEqual({
      apiKey: 'test-api-key',
      authDomain: 'pushbattle-ai.firebaseapp.com',
      projectId: 'pushbattle-ai',
      storageBucket: 'pushbattle-ai.firebasestorage.app',
      messagingSenderId: undefined,
      appId: '1:999:web:pushbattle',
      firestoreDatabaseId: undefined,
    });
  });

  it('does not silently fall back to grand-vim-r4flp when env vars are missing by default', () => {
    const result = resolveFirebaseConfig({});

    expect(result.source).toBe('none');
    expect(result.config).toBeNull();
    expect(result.missingFields).toEqual([
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_APP_ID',
    ]);
  });

  it('never mixes or falls back to grand-vim-r4flp when env vars are partially configured', () => {
    const result = resolveFirebaseConfig(
      {
        VITE_FIREBASE_PROJECT_ID: 'pushbattle-ai',
        VITE_FIREBASE_API_KEY: 'partial-key',
      },
      VALID_FALLBACK,
    );

    expect(result.source).toBe('none');
    expect(result.config).toBeNull();
    expect(result.missingFields).toEqual([
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_APP_ID',
    ]);
    expect(result.errorMessage).toContain('VITE_FIREBASE_AUTH_DOMAIN');
    expect(result.errorMessage).toContain('VITE_FIREBASE_APP_ID');
  });

  it('rejects authDomain and storageBucket that belong to a different project', () => {
    const issues = validateFirebaseProjectConsistency({
      apiKey: 'test-api-key',
      authDomain: 'grand-vim-r4flp.firebaseapp.com',
      projectId: 'pushbattle-ai',
      storageBucket: 'grand-vim-r4flp.firebasestorage.app',
      appId: '1:555:web:user',
    });

    expect(issues).toHaveLength(2);
    expect(issues[0]).toContain('VITE_FIREBASE_AUTH_DOMAIN');
    expect(issues[1]).toContain('VITE_FIREBASE_STORAGE_BUCKET');

    const result = resolveFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'test-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'grand-vim-r4flp.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'pushbattle-ai',
      VITE_FIREBASE_STORAGE_BUCKET: 'grand-vim-r4flp.firebasestorage.app',
      VITE_FIREBASE_APP_ID: '1:555:web:user',
    });

    expect(result.source).toBe('none');
    expect(result.config).toBeNull();
    expect(result.errorMessage).toContain('Firebase configuration mismatch detected');
  });

  it('strips mismatched grand-vim-r4flp named database ID so pushbattle-ai uses default Firestore DB', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = resolveFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'test-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'pushbattle-ai.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'pushbattle-ai',
      VITE_FIREBASE_STORAGE_BUCKET: 'pushbattle-ai.firebasestorage.app',
      VITE_FIREBASE_APP_ID: '1:555:web:user',
      VITE_FIREBASE_DATABASE_ID: 'ai-studio-pushbattleai-985c3c5f-55e6-45cd-be6f-88aa3c36d5ff',
    });

    expect(result.source).toBe('env');
    expect(result.config?.projectId).toBe('pushbattle-ai');
    expect(result.config?.firestoreDatabaseId).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('grand-vim-r4flp');

    warnSpy.mockRestore();
  });

  it('normalizes "(default)" VITE_FIREBASE_DATABASE_ID to undefined', () => {
    const result = resolveFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'test-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'pushbattle-ai.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'pushbattle-ai',
      VITE_FIREBASE_APP_ID: '1:555:web:user',
      VITE_FIREBASE_DATABASE_ID: '(default)',
    });

    expect(result.source).toBe('env');
    expect(result.config?.firestoreDatabaseId).toBeUndefined();
  });
});
