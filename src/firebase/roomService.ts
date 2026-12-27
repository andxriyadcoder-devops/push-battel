import {
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  generateRoomCodeCandidate,
  isValidRoomCode,
  normalizeRoomCodeInput,
} from '../utils/roomCode';
import {
  AppFirebaseError,
  OperationType,
  RoomCodeCollisionError,
  handleFirestoreError,
  toUserFacingFirebaseError,
} from './errors';
import { getFirebaseServices } from './firebase';

export type RoomStatus = 'waiting' | 'countdown' | 'active' | 'finished';
export type PlayerRole = 'host' | 'guest';

export interface RoomDocument<TTimestamp = unknown> {
  roomCode: string;
  hostUid: string;
  guestUid?: string | null;
  status: RoomStatus;
  maxPlayers: number;
  createdAt: TTimestamp;
  updatedAt: TTimestamp;
}

export interface PlayerDocument<TTimestamp = unknown> {
  uid: string;
  role: PlayerRole;
  displayName: string;
  count: number;
  ready: boolean;
  joinedAt: TTimestamp;
  lastSeenAt: TTimestamp;
}

export interface CreatedRoomResult {
  roomCode: string;
  hostUid: string;
  displayName: string;
}

export interface JoinedRoomResult {
  roomCode: string;
  hostUid: string;
  guestUid: string;
  displayName: string;
  role: 'guest';
}

export interface CreateRoomWithRetryOptions {
  hostUid: string;
  displayName?: string;
  maxAttempts?: number;
  generateCode?: () => string;
  runCreateAttempt: (params: {
    roomCode: string;
    hostUid: string;
    displayName: string;
  }) => Promise<void>;
}

export interface JoinRoomTransactionAdapter<TTimestamp = unknown> {
  getRoom: () => Promise<RoomDocument<TTimestamp> | null>;
  getPlayer: () => Promise<PlayerDocument<TTimestamp> | null>;
  claimGuestSlot: (params: { guestUid: string; updatedAt: TTimestamp }) => void;
  createGuestPlayer: (payload: PlayerDocument<TTimestamp>) => void;
  createTimestamp: () => TTimestamp;
}

export interface JoinBattleRoomLogicOptions<TTimestamp = unknown> {
  rawRoomCode: string;
  guestUid: string;
  displayName?: string;
  runInTransaction: (
    roomCode: string,
    guestUid: string,
    executor: (tx: JoinRoomTransactionAdapter<TTimestamp>) => Promise<JoinedRoomResult>,
  ) => Promise<JoinedRoomResult>;
}

const DEFAULT_MAX_COLLISION_RETRIES = 8;

function buildDefaultDisplayName(prefix: 'Host' | 'Guest', uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
  const label = clean ? `${prefix}-${clean}` : prefix;
  return label.slice(0, 40);
}

export function buildDefaultHostDisplayName(uid: string): string {
  return buildDefaultDisplayName('Host', uid);
}

export function buildDefaultGuestDisplayName(uid: string): string {
  return buildDefaultDisplayName('Guest', uid);
}

/**
 * Orchestrates unique 6-digit room creation with safe retry on room-code collisions.
 * Purely injectable so retry and error semantics can be thoroughly unit-tested.
 */
export async function createBattleRoomWithRetry({
  hostUid,
  displayName,
  maxAttempts = DEFAULT_MAX_COLLISION_RETRIES,
  generateCode = generateRoomCodeCandidate,
  runCreateAttempt,
}: CreateRoomWithRetryOptions): Promise<CreatedRoomResult> {
  const cleanUid = hostUid.trim();
  if (!cleanUid) {
    throw new AppFirebaseError('auth-failed', 'Sign in is required before creating a room.');
  }

  const resolvedName = (displayName?.trim() || buildDefaultHostDisplayName(cleanUid)).slice(0, 40);
  const attempts = Math.max(1, maxAttempts);

  let lastCollision: RoomCodeCollisionError | null = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const roomCode = generateCode();
    if (!isValidRoomCode(roomCode)) {
      throw new AppFirebaseError('invalid-room-code', 'Generated room code format is invalid.');
    }

    try {
      await runCreateAttempt({ roomCode, hostUid: cleanUid, displayName: resolvedName });
      return {
        roomCode,
        hostUid: cleanUid,
        displayName: resolvedName,
      };
    } catch (error) {
      if (error instanceof RoomCodeCollisionError) {
        lastCollision = error;
        continue;
      }
      throw toUserFacingFirebaseError(error);
    }
  }

  throw new AppFirebaseError(
    'room-code-collision',
    'Could not reserve a unique 6-digit room code after multiple attempts. Please try again.',
    { cause: lastCollision ?? undefined },
  );
}

/**
 * Atomically creates a persistent battle room document (`rooms/{roomCode}`)
 * and its initial host player document (`rooms/{roomCode}/players/{hostUid}`)
 * inside a Firestore transaction, retrying safely if the generated 6-digit code exists.
 */
export async function createBattleRoom(
  hostUid: string,
  displayName?: string,
): Promise<CreatedRoomResult> {
  const { db, auth, config } = getFirebaseServices();
  const target = {
    projectId: config.projectId,
    databaseId: config.firestoreDatabaseId ?? '(default)',
  };

  return createBattleRoomWithRetry({
    hostUid,
    displayName,
    runCreateAttempt: async ({ roomCode, hostUid: uid, displayName: resolvedName }) => {
      const roomPath = `rooms/${roomCode}`;
      const playerPath = `${roomPath}/players/${uid}`;
      const roomRef = doc(db, 'rooms', roomCode);
      const playerRef = doc(db, 'rooms', roomCode, 'players', uid);
      let phase: 'get' | 'write' = 'get';

      try {
        await runTransaction(db, async (transaction) => {
          phase = 'get';
          const existingRoom = await transaction.get(roomRef);
          if (existingRoom.exists()) {
            throw new RoomCodeCollisionError(roomCode);
          }

          phase = 'write';
          const roomPayload: RoomDocument<ReturnType<typeof serverTimestamp>> = {
            roomCode,
            hostUid: uid,
            status: 'waiting',
            maxPlayers: 2,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          const hostPlayerPayload: PlayerDocument<ReturnType<typeof serverTimestamp>> = {
            uid,
            role: 'host',
            displayName: resolvedName,
            count: 0,
            ready: false,
            joinedAt: serverTimestamp(),
            lastSeenAt: serverTimestamp(),
          };

          transaction.set(roomRef, roomPayload);
          transaction.set(playerRef, hostPlayerPayload);
        });
      } catch (error) {
        if (error instanceof RoomCodeCollisionError) {
          throw error;
        }
        // Log structured non-secret context for rule diagnostics, then rethrow user-safe error
        try {
          handleFirestoreError(
            error,
            phase === 'get' ? OperationType.GET : OperationType.WRITE,
            phase === 'get' ? roomPath : `${roomPath} & ${playerPath}`,
            auth,
            target,
          );
        } catch {
          throw toUserFacingFirebaseError(error);
        }
      }
    },
  });
}

/**
 * Pure transactional room-joining logic (injectable for deterministic unit & race tests).
 * Enforces: valid 6-digit code, authenticated UID, room exists, status === "waiting",
 * non-host caller, no duplicate player doc, and single empty second slot.
 */
export async function joinBattleRoomTransaction<TTimestamp = unknown>({
  rawRoomCode,
  guestUid,
  displayName,
  runInTransaction,
}: JoinBattleRoomLogicOptions<TTimestamp>): Promise<JoinedRoomResult> {
  const cleanUid = guestUid.trim();
  if (!cleanUid) {
    throw new AppFirebaseError('auth-failed', 'Sign in is required before joining a room.');
  }

  const normalizedCode = normalizeRoomCodeInput(rawRoomCode);
  if (!isValidRoomCode(normalizedCode)) {
    throw new AppFirebaseError('invalid-room-code', 'Room code must be exactly 6 digits.');
  }

  const resolvedName = (displayName?.trim() || buildDefaultGuestDisplayName(cleanUid)).slice(0, 40);

  return runInTransaction(normalizedCode, cleanUid, async (tx) => {
    const room = await tx.getRoom();
    if (!room) {
      throw new AppFirebaseError('room-not-found', 'No battle room was found with that code.');
    }

    if (room.hostUid === cleanUid) {
      throw new AppFirebaseError('self-join', 'You cannot join your own battle room as a guest.');
    }

    const existingPlayer = await tx.getPlayer();
    if (existingPlayer || room.guestUid === cleanUid) {
      throw new AppFirebaseError('already-joined', 'You have already joined this battle room.');
    }

    if (room.status !== 'waiting') {
      throw new AppFirebaseError(
        'battle-started',
        'This battle has already started or finished.',
      );
    }

    const maxPlayers = typeof room.maxPlayers === 'number' ? room.maxPlayers : 2;
    if (maxPlayers < 2 || (typeof room.guestUid === 'string' && room.guestUid.length > 0)) {
      throw new AppFirebaseError('room-full', 'This battle room is already full.');
    }

    const timestamp = tx.createTimestamp();
    const guestPlayerPayload: PlayerDocument<TTimestamp> = {
      uid: cleanUid,
      role: 'guest',
      displayName: resolvedName,
      count: 0,
      ready: false,
      joinedAt: timestamp,
      lastSeenAt: timestamp,
    };

    // Atomically lock slot 2 on the room doc and create the guest player record
    tx.claimGuestSlot({ guestUid: cleanUid, updatedAt: timestamp });
    tx.createGuestPlayer(guestPlayerPayload);

    return {
      roomCode: normalizedCode,
      hostUid: room.hostUid,
      guestUid: cleanUid,
      displayName: resolvedName,
      role: 'guest',
    };
  });
}

/**
 * Joins an existing waiting battle room atomically via a Firestore transaction.
 * Locks `rooms/{roomCode}.guestUid` and creates `rooms/{roomCode}/players/{guestUid}`
 * in the same commit so two concurrent users cannot claim the final slot.
 */
export async function joinBattleRoom(
  rawRoomCode: string,
  guestUid: string,
  displayName?: string,
): Promise<JoinedRoomResult> {
  const { db, auth, config } = getFirebaseServices();
  const target = {
    projectId: config.projectId,
    databaseId: config.firestoreDatabaseId ?? '(default)',
  };

  return joinBattleRoomTransaction<ReturnType<typeof serverTimestamp>>({
    rawRoomCode,
    guestUid,
    displayName,
    runInTransaction: async (roomCode, uid, executor) => {
      const roomPath = `rooms/${roomCode}`;
      const playerPath = `${roomPath}/players/${uid}`;
      const roomRef = doc(db, 'rooms', roomCode);
      const playerRef = doc(db, 'rooms', roomCode, 'players', uid);
      const diag: { phase: 'get-room' | 'get-player' | 'write' } = { phase: 'get-room' };

      try {
        return await runTransaction(db, async (transaction) => {
          const result = await executor({
            getRoom: async () => {
              diag.phase = 'get-room';
              const snap = await transaction.get(roomRef);
              return snap.exists()
                ? (snap.data() as RoomDocument<ReturnType<typeof serverTimestamp>>)
                : null;
            },
            getPlayer: async () => {
              diag.phase = 'get-player';
              const snap = await transaction.get(playerRef);
              return snap.exists()
                ? (snap.data() as PlayerDocument<ReturnType<typeof serverTimestamp>>)
                : null;
            },
            claimGuestSlot: ({ guestUid: nextGuestUid, updatedAt }) => {
              diag.phase = 'write';
              transaction.update(roomRef, {
                guestUid: nextGuestUid,
                updatedAt,
              });
            },
            createGuestPlayer: (payload) => {
              diag.phase = 'write';
              transaction.set(playerRef, payload);
            },
            createTimestamp: () => serverTimestamp(),
          });
          return result;
        });
      } catch (error) {
        if (error instanceof AppFirebaseError) {
          throw error;
        }
        try {
          handleFirestoreError(
            error,
            diag.phase === 'write' ? OperationType.WRITE : OperationType.GET,
            diag.phase === 'get-room'
              ? roomPath
              : diag.phase === 'get-player'
                ? playerPath
                : `${roomPath} & ${playerPath}`,
            auth,
            target,
          );
        } catch {
          throw toUserFacingFirebaseError(error);
        }
      }
    },
  });
}
