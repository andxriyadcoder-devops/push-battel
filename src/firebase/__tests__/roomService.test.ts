import { describe, expect, it, vi } from 'vitest';
import {
  AppFirebaseError,
  RoomCodeCollisionError,
  toUserFacingFirebaseError,
} from '../errors';
import { buildDefaultHostDisplayName, createBattleRoomWithRetry } from '../roomService';

describe('roomService unit tests', () => {
  it('builds a clean host display name from uid suffix', () => {
    expect(buildDefaultHostDisplayName('user_abc1234')).toBe('Host-1234');
    expect(buildDefaultHostDisplayName('a-b')).toBe('Host-AB');
    expect(buildDefaultHostDisplayName('!!!')).toBe('Host');
  });

  it('creates a room on the first attempt when no collision occurs', async () => {
    const runCreateAttempt = vi.fn().mockResolvedValue(undefined);

    const result = await createBattleRoomWithRetry({
      hostUid: 'uid-host-01',
      generateCode: () => '482917',
      runCreateAttempt,
    });

    expect(runCreateAttempt).toHaveBeenCalledTimes(1);
    expect(runCreateAttempt).toHaveBeenCalledWith({
      roomCode: '482917',
      hostUid: 'uid-host-01',
      displayName: 'Host-ST01',
    });
    expect(result).toEqual({
      roomCode: '482917',
      hostUid: 'uid-host-01',
      displayName: 'Host-ST01',
    });
  });

  it('retries cleanly when a room code collision occurs and succeeds on a free code', async () => {
    const codes = ['111111', '222222', '333333'];
    let idx = 0;

    const runCreateAttempt = vi.fn(async ({ roomCode }: { roomCode: string }) => {
      if (roomCode !== '333333') {
        throw new RoomCodeCollisionError(roomCode);
      }
    });

    const result = await createBattleRoomWithRetry({
      hostUid: 'uid-host-02',
      displayName: 'Player One',
      maxAttempts: 5,
      generateCode: () => codes[idx++],
      runCreateAttempt,
    });

    expect(runCreateAttempt).toHaveBeenCalledTimes(3);
    expect(result.roomCode).toBe('333333');
    expect(result.displayName).toBe('Player One');
  });

  it('throws room-code-collision AppFirebaseError after exhausting maxAttempts', async () => {
    const runCreateAttempt = vi.fn(async ({ roomCode }: { roomCode: string }) => {
      throw new RoomCodeCollisionError(roomCode);
    });

    await expect(
      createBattleRoomWithRetry({
        hostUid: 'uid-host-03',
        maxAttempts: 3,
        generateCode: () => '999999',
        runCreateAttempt,
      }),
    ).rejects.toMatchObject({
      name: 'AppFirebaseError',
      code: 'room-code-collision',
    });

    expect(runCreateAttempt).toHaveBeenCalledTimes(3);
  });

  it('rejects empty hostUid without invoking transaction attempt', async () => {
    const runCreateAttempt = vi.fn();

    await expect(
      createBattleRoomWithRetry({
        hostUid: '   ',
        runCreateAttempt,
      }),
    ).rejects.toMatchObject({
      name: 'AppFirebaseError',
      code: 'auth-failed',
    });

    expect(runCreateAttempt).not.toHaveBeenCalled();
  });

  it('rejects invalid generated room codes before attempting a write', async () => {
    const runCreateAttempt = vi.fn();

    await expect(
      createBattleRoomWithRetry({
        hostUid: 'uid-host-04',
        generateCode: () => '12AB56',
        runCreateAttempt,
      }),
    ).rejects.toMatchObject({
      name: 'AppFirebaseError',
      code: 'invalid-room-code',
    });

    expect(runCreateAttempt).not.toHaveBeenCalled();
  });

  it('maps permission-denied and network unavailable errors without retrying', async () => {
    const permissionError = Object.assign(new Error('Missing or insufficient permissions.'), {
      code: 'permission-denied',
    });
    const runPermissionFail = vi.fn().mockRejectedValue(permissionError);

    await expect(
      createBattleRoomWithRetry({
        hostUid: 'uid-host-05',
        generateCode: () => '456789',
        runCreateAttempt: runPermissionFail,
      }),
    ).rejects.toMatchObject({
      code: 'permission-denied',
    });
    expect(runPermissionFail).toHaveBeenCalledTimes(1);

    const offlineError = Object.assign(new Error('Failed to get document because the client is offline.'), {
      code: 'unavailable',
    });
    const mappedOffline = toUserFacingFirebaseError(offlineError);
    expect(mappedOffline).toBeInstanceOf(AppFirebaseError);
    expect(mappedOffline.code).toBe('unavailable');

    const missingDbError = Object.assign(
      new Error('The database wrong-db does not exist for project pushbattle-ai'),
      { code: 'not-found' },
    );
    const mappedMissingDb = toUserFacingFirebaseError(missingDbError);
    expect(mappedMissingDb).toBeInstanceOf(AppFirebaseError);
    expect(mappedMissingDb.code).toBe('database-not-found');
    expect(mappedMissingDb.message).toContain('VITE_FIREBASE_DATABASE_ID');
  });
});
