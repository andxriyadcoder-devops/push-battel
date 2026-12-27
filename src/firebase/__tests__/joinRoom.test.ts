import { describe, expect, it } from 'vitest';
import {
  AppFirebaseError,
  getJoinRoomErrorMessage,
} from '../errors';
import {
  buildDefaultGuestDisplayName,
  joinBattleRoomTransaction,
  type JoinRoomTransactionAdapter,
  type JoinedRoomResult,
  type PlayerDocument,
  type RoomDocument,
} from '../roomService';

interface InMemoryStore {
  rooms: Map<string, { data: RoomDocument<number>; version: number }>;
  players: Map<string, PlayerDocument<number>>;
  clock: number;
}

function createInMemoryStore(initialRoom?: RoomDocument<number>, initialPlayers: PlayerDocument<number>[] = []): InMemoryStore {
  const rooms = new Map<string, { data: RoomDocument<number>; version: number }>();
  const players = new Map<string, PlayerDocument<number>>();

  if (initialRoom) {
    rooms.set(initialRoom.roomCode, { data: { ...initialRoom }, version: 1 });
  }
  for (const player of initialPlayers) {
    players.set(`${initialRoom?.roomCode ?? '000000'}/${player.uid}`, { ...player });
  }

  return { rooms, players, clock: 1000 };
}

function makeRoom(overrides: Partial<RoomDocument<number>> = {}): RoomDocument<number> {
  return {
    roomCode: '482917',
    hostUid: 'host-uid-01',
    status: 'waiting',
    maxPlayers: 2,
    createdAt: 100,
    updatedAt: 100,
    ...overrides,
  };
}

function runTransactionalAgainstStore(
  store: InMemoryStore,
  roomCode: string,
  guestUid: string,
  executor: (tx: JoinRoomTransactionAdapter<number>) => Promise<JoinedRoomResult>,
): Promise<JoinedRoomResult> {
  const executeWithRetry = async (attempt = 0): Promise<JoinedRoomResult> => {
    const startEntry = store.rooms.get(roomCode);
    const readVersion = startEntry?.version ?? 0;

    const staged: {
      claim: { guestUid: string; updatedAt: number } | null;
      player: PlayerDocument<number> | null;
    } = { claim: null, player: null };

    const result = await executor({
      getRoom: async () => {
        await Promise.resolve();
        const entry = store.rooms.get(roomCode);
        return entry ? { ...entry.data } : null;
      },
      getPlayer: async () => {
        await Promise.resolve();
        const existing = store.players.get(`${roomCode}/${guestUid}`);
        return existing ? { ...existing } : null;
      },
      claimGuestSlot: (params) => {
        staged.claim = params;
      },
      createGuestPlayer: (payload) => {
        staged.player = payload;
      },
      createTimestamp: () => {
        store.clock += 1;
        return store.clock;
      },
    });

    // Simulate Firestore optimistic concurrency control on the room document
    const currentEntry = store.rooms.get(roomCode);
    const currentVersion = currentEntry?.version ?? 0;
    if (currentVersion !== readVersion) {
      if (attempt >= 5) {
        throw new Error('Transaction aborted due to too much contention.');
      }
      return executeWithRetry(attempt + 1);
    }

    if (currentEntry && staged.claim && staged.player) {
      store.rooms.set(roomCode, {
        data: {
          ...currentEntry.data,
          guestUid: staged.claim.guestUid,
          updatedAt: staged.claim.updatedAt,
        },
        version: currentEntry.version + 1,
      });
      store.players.set(`${roomCode}/${guestUid}`, staged.player);
    }

    return result;
  };

  return executeWithRetry();
}

describe('Stage 2 room joining transaction logic', () => {
  it('builds a clean default guest display name from UID suffix', () => {
    expect(buildDefaultGuestDisplayName('guest_xy99')).toBe('Guest-XY99');
    expect(buildDefaultGuestDisplayName('---')).toBe('Guest');
  });

  it('allows an authenticated non-host guest to claim slot 2 atomically', async () => {
    const store = createInMemoryStore(makeRoom(), [
      {
        uid: 'host-uid-01',
        role: 'host',
        displayName: 'Host-01',
        count: 0,
        ready: false,
        joinedAt: 100,
        lastSeenAt: 100,
      },
    ]);

    const result = await joinBattleRoomTransaction<number>({
      rawRoomCode: ' 482 917 ',
      guestUid: 'guest-uid-02',
      runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
    });

    expect(result).toEqual({
      roomCode: '482917',
      hostUid: 'host-uid-01',
      guestUid: 'guest-uid-02',
      displayName: 'Guest-ID02',
      role: 'guest',
    });

    const updatedRoom = store.rooms.get('482917')?.data;
    expect(updatedRoom?.guestUid).toBe('guest-uid-02');
    expect(updatedRoom?.status).toBe('waiting');
    expect(updatedRoom?.hostUid).toBe('host-uid-01');

    const guestDoc = store.players.get('482917/guest-uid-02');
    expect(guestDoc).toMatchObject({
      uid: 'guest-uid-02',
      role: 'guest',
      displayName: 'Guest-ID02',
      count: 0,
      ready: false,
    });
    expect(guestDoc?.joinedAt).toBe(guestDoc?.lastSeenAt);
  });

  it('rejects invalid room codes before invoking any transaction', async () => {
    let called = false;

    await expect(
      joinBattleRoomTransaction<number>({
        rawRoomCode: '12A456',
        guestUid: 'guest-uid-02',
        runInTransaction: async () => {
          called = true;
          throw new Error('Should not be called');
        },
      }),
    ).rejects.toMatchObject({ code: 'invalid-room-code' });

    expect(called).toBe(false);
  });

  it('rejects joining a missing room with room-not-found', async () => {
    const store = createInMemoryStore();

    await expect(
      joinBattleRoomTransaction<number>({
        rawRoomCode: '482917',
        guestUid: 'guest-uid-02',
        runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
      }),
    ).rejects.toMatchObject({ code: 'room-not-found' });
  });

  it('rejects joining a full room with room-full', async () => {
    const store = createInMemoryStore(makeRoom({ guestUid: 'existing-guest-01' }));

    await expect(
      joinBattleRoomTransaction<number>({
        rawRoomCode: '482917',
        guestUid: 'guest-uid-02',
        runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
      }),
    ).rejects.toMatchObject({ code: 'room-full' });
  });

  it('rejects joining when battle status is no longer waiting', async () => {
    for (const status of ['countdown', 'active', 'finished'] as const) {
      const store = createInMemoryStore(makeRoom({ status }));

      await expect(
        joinBattleRoomTransaction<number>({
          rawRoomCode: '482917',
          guestUid: 'guest-uid-02',
          runInTransaction: (code, uid, exec) =>
            runTransactionalAgainstStore(store, code, uid, exec),
        }),
      ).rejects.toMatchObject({ code: 'battle-started' });
    }
  });

  it('prevents the host from joining their own room as a guest', async () => {
    const store = createInMemoryStore(makeRoom());

    await expect(
      joinBattleRoomTransaction<number>({
        rawRoomCode: '482917',
        guestUid: 'host-uid-01',
        runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
      }),
    ).rejects.toMatchObject({ code: 'self-join' });
  });

  it('prevents duplicate guest player creation for the same UID', async () => {
    const store = createInMemoryStore(makeRoom({ guestUid: 'guest-uid-02' }), [
      {
        uid: 'guest-uid-02',
        role: 'guest',
        displayName: 'Guest-ID02',
        count: 0,
        ready: false,
        joinedAt: 101,
        lastSeenAt: 101,
      },
    ]);

    await expect(
      joinBattleRoomTransaction<number>({
        rawRoomCode: '482917',
        guestUid: 'guest-uid-02',
        runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
      }),
    ).rejects.toMatchObject({ code: 'already-joined' });
  });

  it('allows only one winner when two guests race for the final slot simultaneously', async () => {
    const store = createInMemoryStore(makeRoom(), [
      {
        uid: 'host-uid-01',
        role: 'host',
        displayName: 'Host-01',
        count: 0,
        ready: false,
        joinedAt: 100,
        lastSeenAt: 100,
      },
    ]);

    const outcomes = await Promise.allSettled([
      joinBattleRoomTransaction<number>({
        rawRoomCode: '482917',
        guestUid: 'guest-alpha',
        runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
      }),
      joinBattleRoomTransaction<number>({
        rawRoomCode: '482917',
        guestUid: 'guest-beta',
        runInTransaction: (code, uid, exec) => runTransactionalAgainstStore(store, code, uid, exec),
      }),
    ]);

    const fulfilled = outcomes.filter(
      (item): item is PromiseFulfilledResult<JoinedRoomResult> => item.status === 'fulfilled',
    );
    const rejected = outcomes.filter(
      (item): item is PromiseRejectedResult => item.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({ code: 'room-full' });

    const winnerUid = fulfilled[0].value.guestUid;
    expect(store.rooms.get('482917')?.data.guestUid).toBe(winnerUid);
    // Host + 1 winning guest = strictly 2 player documents total
    expect(store.players.size).toBe(2);
  });

  it('maps join errors into clear Bengali user-facing messages', () => {
    expect(getJoinRoomErrorMessage(new AppFirebaseError('invalid-room-code', 'bad'))).toContain('৬ সংখ্যার');
    expect(getJoinRoomErrorMessage(new AppFirebaseError('room-not-found', 'missing'))).toContain('পাওয়া যায়নি');
    expect(getJoinRoomErrorMessage(new AppFirebaseError('room-full', 'full'))).toContain('পূর্ণ');
    expect(getJoinRoomErrorMessage(new AppFirebaseError('battle-started', 'started'))).toContain('শুরু');
    expect(getJoinRoomErrorMessage(new AppFirebaseError('self-join', 'self'))).toContain('নিজের তৈরি রুমে');
    expect(getJoinRoomErrorMessage(new AppFirebaseError('already-joined', 'dup'))).toContain('ইতিমধ্যেই');
    expect(getJoinRoomErrorMessage({ code: 'unavailable' })).toContain('ইন্টারনেট');
    expect(getJoinRoomErrorMessage({ code: 'permission-denied' })).toContain('অনুমতি');
  });
});
