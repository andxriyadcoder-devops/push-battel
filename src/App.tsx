import { useCallback, useRef, useState } from 'react';
import { BattleRoomScreen } from './components/BattleRoomScreen';
import { HomeScreen } from './components/HomeScreen';
import { PoseCameraScreen } from './components/PoseCameraScreen';
import { generateUniqueRoomCode } from './utils/roomCode';

type Screen = 'home' | 'room' | 'camera';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [roomCode, setRoomCode] = useState<string>('');
  const usedCodesRef = useRef<Set<string>>(new Set());

  const handleCreateRoom = useCallback(() => {
    const nextCode = generateUniqueRoomCode(usedCodesRef.current);
    setRoomCode(nextCode);
    setScreen('room');
  }, []);

  const handleBackToHome = useCallback(() => {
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

  if (screen === 'room' && roomCode) {
    return (
      <BattleRoomScreen
        roomCode={roomCode}
        onBack={handleBackToHome}
        onOpenCameraTest={handleOpenCameraTest}
      />
    );
  }

  return <HomeScreen onCreateRoom={handleCreateRoom} />;
}
