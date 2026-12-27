import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Auth, User } from 'firebase/auth';

const setPersistenceMock = vi.fn();
const onAuthStateChangedMock = vi.fn();
const signInAnonymouslyMock = vi.fn();

vi.mock('firebase/auth', () => ({
  browserLocalPersistence: { type: 'LOCAL' },
  setPersistence: (...args: unknown[]) => setPersistenceMock(...args),
  onAuthStateChanged: (...args: unknown[]) => onAuthStateChangedMock(...args),
  signInAnonymously: (...args: unknown[]) => signInAnonymouslyMock(...args),
}));

import { ensureAnonymousSignIn } from '../auth';
import { toUserFacingFirebaseError } from '../errors';

describe('anonymous auth helper and error states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setPersistenceMock.mockResolvedValue(undefined);
  });

  it('reuses an existing persisted user without creating a new anonymous account', async () => {
    const existingUser = { uid: 'persisted-uid-1', isAnonymous: true } as User;
    const mockAuth = { currentUser: null } as unknown as Auth;

    onAuthStateChangedMock.mockImplementation((_auth, onNext: (u: User | null) => void) => {
      const unsubscribe = vi.fn();
      queueMicrotask(() => onNext(existingUser));
      return unsubscribe;
    });

    const user = await ensureAnonymousSignIn(mockAuth);
    expect(user).toBe(existingUser);
    expect(setPersistenceMock).toHaveBeenCalledTimes(1);
    expect(signInAnonymouslyMock).not.toHaveBeenCalled();
  });

  it('calls signInAnonymously when no persisted user is found', async () => {
    const createdUser = { uid: 'new-anon-uid-2', isAnonymous: true } as User;
    const mockAuth = { currentUser: null } as unknown as Auth;

    onAuthStateChangedMock.mockImplementation((_auth, onNext: (u: User | null) => void) => {
      const unsubscribe = vi.fn();
      queueMicrotask(() => onNext(null));
      return unsubscribe;
    });
    signInAnonymouslyMock.mockResolvedValue({ user: createdUser });

    const user = await ensureAnonymousSignIn(mockAuth);
    expect(user).toBe(createdUser);
    expect(signInAnonymouslyMock).toHaveBeenCalledTimes(1);
  });

  it('propagates anonymous auth failure when disabled in Firebase Console', async () => {
    const mockAuth = { currentUser: null } as unknown as Auth;
    const disabledError = Object.assign(new Error('Operation not allowed.'), {
      code: 'auth/operation-not-allowed',
    });

    onAuthStateChangedMock.mockImplementation((_auth, onNext: (u: User | null) => void) => {
      const unsubscribe = vi.fn();
      queueMicrotask(() => onNext(null));
      return unsubscribe;
    });
    signInAnonymouslyMock.mockRejectedValue(disabledError);

    await expect(ensureAnonymousSignIn(mockAuth)).rejects.toBe(disabledError);

    const userFacing = toUserFacingFirebaseError(disabledError);
    expect(userFacing.code).toBe('auth-disabled');
    expect(userFacing.message).toContain('Anonymous Authentication');
  });

  it('maps auth network and generic auth errors into safe messages', () => {
    const netError = toUserFacingFirebaseError({ code: 'auth/network-request-failed' });
    expect(netError.code).toBe('auth-network');
    expect(netError.message).toContain('internet connection');

    const genericError = toUserFacingFirebaseError({ code: 'auth/internal-error' });
    expect(genericError.code).toBe('auth-failed');
    expect(genericError.message).not.toContain('internal-error');
  });
});
