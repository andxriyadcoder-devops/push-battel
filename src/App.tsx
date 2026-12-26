import { useCallback, useRef, useState } from 'react';
import { BattleRoomScreen } from './components/BattleRoomScreen';
import { HomeScreen } from './components/HomeScreen';
import { generateUniqueRoomCode } from './utils/roomCode';

type Screen = 'home' | 'room';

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

  if (screen === 'room' && roomCode) {
    return <BattleRoomScreen roomCode={roomCode} onBack={handleBackToHome} />;
  }

  return <HomeScreen onCreateRoom={handleCreateRoom} />;
}
