import { useCallback, useRef, useState } from 'react';
import { BattleRoomScreen } from './components/BattleRoomScreen';
import { HomeScreen } from './components/HomeScreen';
import { JoinRoomScreen } from './components/JoinRoomScreen';
import { PoseCameraScreen } from './components/PoseCameraScreen';
import { getJoinRoomErrorMessage, toUserFacingFirebaseError } from './firebase/errors';
import { createBattleRoom, joinBattleRoom } from './firebase/roomService';
import { useAuth } from './hooks/useAuth';

type Screen = 'home' | 'join' | 'room' | 'camera';

interface ActiveRoomState {
  roomCode: string;
  hostDisplayName?: string;
}

export default function App() {
  const auth = useAuth();
  const [screen, setScreen] = useState<Screen>('home');
  const [activeRoom, setActiveRoom] = useState<ActiveRoomState | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const creatingRef = useRef(false);
  const joiningRef = useRef(false);

  const handleCreateRoom = useCallback(async () => {
    if (creatingRef.current || auth.status !== 'ready' || !auth.user) {
      return;
    }

    creatingRef.current = true;
    setIsCreatingRoom(true);
    setRoomError(null);

    try {
      const room = await createBattleRoom(auth.user.uid);
      setActiveRoom({
        roomCode: room.roomCode,
        hostDisplayName: room.displayName,
      });
      setScreen('room');
    } catch (error) {
      setRoomError(toUserFacingFirebaseError(error).message);
    } finally {
      creatingRef.current = false;
      setIsCreatingRoom(false);
    }
  }, [auth.status, auth.user]);

  const handleOpenJoinRoom = useCallback(() => {
    setRoomError(null);
    setJoinError(null);
    setScreen('join');
  }, []);

  const handleJoinRoom = useCallback(
    async (roomCode: string) => {
      if (joiningRef.current || auth.status !== 'ready' || !auth.user) {
        return;
      }

      joiningRef.current = true;
      setIsJoiningRoom(true);
      setJoinError(null);

      try {
        const joined = await joinBattleRoom(roomCode, auth.user.uid);
        setActiveRoom({
          roomCode: joined.roomCode,
        });
        setScreen('room');
      } catch (error) {
        setJoinError(getJoinRoomErrorMessage(error));
      } finally {
        joiningRef.current = false;
        setIsJoiningRoom(false);
      }
    },
    [auth.status, auth.user],
  );

  const handleClearJoinError = useCallback(() => {
    setJoinError(null);
  }, []);

  const handleBackToHome = useCallback(() => {
    setRoomError(null);
    setJoinError(null);
    setScreen('home');
  }, []);

  const handleOpenCameraTest = useCallback(() => {
    setScreen('camera');
  }, []);

  const handleBackToRoom = useCallback(() => {
    setScreen('room');
  }, []);

  if (screen === 'camera') {
    return <PoseCameraScreen onBack={handleBackToRoom} />;
  }

  if (screen === 'join') {
    return (
      <JoinRoomScreen
        onBack={handleBackToHome}
        onSubmitJoin={handleJoinRoom}
        isJoining={isJoiningRoom}
        isAuthReady={auth.status === 'ready' && Boolean(auth.user)}
        isAuthLoading={auth.status === 'loading'}
        errorMessage={joinError || (auth.status === 'error' ? auth.error : null)}
        onClearError={handleClearJoinError}
      />
    );
  }

  if (screen === 'room' && activeRoom) {
    return (
      <BattleRoomScreen
        roomCode={activeRoom.roomCode}
        hostDisplayName={activeRoom.hostDisplayName}
        currentUid={auth.user?.uid}
        onBack={handleBackToHome}
        onOpenCameraTest={handleOpenCameraTest}
      />
    );
  }

  return (
    <HomeScreen
      onCreateRoom={handleCreateRoom}
      onJoinRoom={handleOpenJoinRoom}
      isAuthReady={auth.status === 'ready' && Boolean(auth.user)}
      isAuthLoading={auth.status === 'loading'}
      isCreatingRoom={isCreatingRoom}
      authError={auth.status === 'error' ? auth.error : null}
      errorMessage={roomError}
      onRetryAuth={auth.retry}
    />
  );
}
