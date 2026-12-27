import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  OperationType,
  handleFirestoreError,
  toUserFacingFirebaseError,
} from '../firebase/errors';
import { getFirebaseServices } from '../firebase/firebase';
import type { PlayerDocument, RoomDocument } from '../firebase/roomService';
import { isValidRoomCode } from '../utils/roomCode';

export interface BattleRoomLiveState {
  room: RoomDocument | null;
  players: PlayerDocument[];
  hostPlayer: PlayerDocument | null;
  guestPlayer: PlayerDocument | null;
  isLoading: boolean;
  error: string | null;
}

/**
 * Subscribes in real time to a battle room document and its (at most 2) players.
 * Keeps listener cleanup strict and avoids unnecessary reads via limit(2).
 */
export function useBattleRoom(roomCode: string, enabled = true): BattleRoomLiveState {
  const [room, setRoom] = useState<RoomDocument | null>(null);
  const [players, setPlayers] = useState<PlayerDocument[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(enabled && isValidRoomCode(roomCode));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !isValidRoomCode(roomCode)) {
      setIsLoading(false);
      return;
    }

    let active = true;
    let roomLoaded = false;
    let playersLoaded = false;
    let unsubscribeRoom: (() => void) | null = null;
    let unsubscribePlayers: (() => void) | null = null;

    setIsLoading(true);
    setError(null);
    setRoom(null);
    setPlayers([]);

    const markLoaded = () => {
      if (active && roomLoaded && playersLoaded) {
        setIsLoading(false);
      }
    };

    try {
      const { db, auth, config } = getFirebaseServices();
      const target = {
        projectId: config.projectId,
        databaseId: config.firestoreDatabaseId ?? '(default)',
      };
      const roomPath = `rooms/${roomCode}`;
      const playersPath = `${roomPath}/players`;
      const roomRef = doc(db, 'rooms', roomCode);
      const playersQuery = query(collection(db, 'rooms', roomCode, 'players'), limit(2));

      unsubscribeRoom = onSnapshot(
        roomRef,
        (snapshot) => {
          if (!active) return;
          roomLoaded = true;
          if (snapshot.exists()) {
            setRoom(snapshot.data() as RoomDocument);
          } else {
            setRoom(null);
            setError('এই রুমটি আর পাওয়া যাচ্ছে না।');
          }
          markLoaded();
        },
        (listenerError) => {
          if (!active) return;
          roomLoaded = true;
          try {
            handleFirestoreError(listenerError, OperationType.GET, roomPath, auth, target);
          } catch {
            setError(toUserFacingFirebaseError(listenerError).message);
          }
          setIsLoading(false);
        },
      );

      unsubscribePlayers = onSnapshot(
        playersQuery,
        (snapshot) => {
          if (!active) return;
          playersLoaded = true;
          const nextPlayers = snapshot.docs.map((item) => item.data() as PlayerDocument);
          setPlayers(nextPlayers);
          markLoaded();
        },
        (listenerError) => {
          if (!active) return;
          playersLoaded = true;
          try {
            handleFirestoreError(listenerError, OperationType.LIST, playersPath, auth, target);
          } catch {
            setError(toUserFacingFirebaseError(listenerError).message);
          }
          setIsLoading(false);
        },
      );
    } catch (initError) {
      if (!active) return;
      setError(toUserFacingFirebaseError(initError).message);
      setIsLoading(false);
    }

    return () => {
      active = false;
      if (unsubscribeRoom) unsubscribeRoom();
      if (unsubscribePlayers) unsubscribePlayers();
    };
  }, [roomCode, enabled]);

  const hostPlayer = players.find((p) => p.role === 'host') ?? null;
  const guestPlayer = players.find((p) => p.role === 'guest') ?? null;

  return {
    room,
    players,
    hostPlayer,
    guestPlayer,
    isLoading,
    error,
  };
}
