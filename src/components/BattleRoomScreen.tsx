import { ArrowLeft, Camera, Check, CheckCircle2, Copy, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useBattleRoom } from '../hooks/useBattleRoom';
import { formatRoomCode } from '../utils/roomCode';
import { BrandMark } from './BrandMark';

interface BattleRoomScreenProps {
  roomCode: string;
  hostDisplayName?: string;
  currentUid?: string;
  onBack: () => void;
  onOpenCameraTest?: () => void;
}

function copyTextFallback(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function BattleRoomScreen({
  roomCode,
  hostDisplayName,
  currentUid,
  onBack,
  onOpenCameraTest,
}: BattleRoomScreenProps) {
  const { hostPlayer, guestPlayer, isLoading, error: liveError } = useBattleRoom(roomCode, true);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const resetTimerRef = useRef<number | null>(null);

  const resolvedHostName = hostPlayer?.displayName || hostDisplayName || 'Host';
  const isCurrentUserHost = Boolean(currentUid && hostPlayer?.uid === currentUid);
  const isCurrentUserGuest = Boolean(currentUid && guestPlayer?.uid === currentUid);
  const hasOpponentJoined = Boolean(guestPlayer);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleCopyCode = async () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }

    let success = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(roomCode);
        success = true;
      } catch {
        success = copyTextFallback(roomCode);
      }
    } else {
      success = copyTextFallback(roomCode);
    }

    setCopyState(success ? 'copied' : 'error');
    resetTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      resetTimerRef.current = null;
    }, 2200);
  };

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-clip bg-[#070D1A] text-slate-50">
      {/* Matching restrained atmospheric arena backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute -top-44 left-[8%] h-[540px] w-[700px] rounded-full opacity-[0.2]"
          style={{
            background: 'radial-gradient(closest-side, #1D4ED8 0%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-44 right-[4%] h-[480px] w-[600px] rounded-full opacity-[0.13]"
          style={{
            background: 'radial-gradient(closest-side, #B91C1C 0%, transparent 72%)',
          }}
        />
        <div className="pb-arena-grid absolute inset-0" />
      </div>

      {/* Consistent single-row top bar with Back action */}
      <header className="relative z-10 w-full">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-4 px-5 sm:h-[68px] sm:px-8 lg:h-[76px] lg:px-10 xl:px-12">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-300 transition-colors duration-150 hover:bg-slate-800/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap shrink-0"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.25} />
            <span>Back</span>
          </button>

          <BrandMark />
        </div>
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-slate-700/45 to-transparent"
        />
      </header>

      {/* Main centered Battle Room prototype panel */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-8 sm:px-8 sm:py-12">
        <section
          aria-labelledby="battle-room-title"
          className="relative w-full max-w-[660px] pb-animate-fade-up"
        >
          {/* Precision corner ticks matching AthleteHeroMedia */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -left-1.5 z-20 h-5 w-5 border-t border-l border-blue-500/70 sm:-top-2 sm:-left-2 sm:h-6 sm:w-6"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 h-5 w-5 border-b border-r border-red-600/65 sm:-bottom-2 sm:-right-2 sm:h-6 sm:w-6"
          />

          <div className="relative overflow-hidden rounded-xl border border-slate-700/50 bg-[#0B1426]/95 px-6 py-8 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] sm:px-10 sm:py-11">
            {/* Restrained blue/red hairline accents */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-blue-500/75 via-blue-400/20 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-slate-500/25 to-red-600/65"
            />

            {/* Room header */}
            <div className="flex flex-col items-center text-center">
              <div className="flex items-center gap-2 text-xs font-medium tracking-[0.02em] text-slate-400">
                <span>Battle Lobby</span>
                <span aria-hidden="true">·</span>
                <span>Live Room</span>
              </div>

              <h1
                id="battle-room-title"
                className="mt-2 font-display text-[clamp(2.25rem,5.4vw,3.5rem)] font-bold leading-[0.98] tracking-[0.03em] text-slate-50"
              >
                Battle Room
              </h1>

              <div
                aria-hidden="true"
                className="pb-animate-rule-center mx-auto mt-4 h-[2px] w-20 bg-gradient-to-r from-[#2563EB] via-slate-400/70 to-[#DC2626]"
              />
            </div>

            {/* Prominent 6-digit Room Code stage */}
            <div className="mt-7 flex flex-col items-center sm:mt-8">
              <p className="text-sm font-medium text-slate-400">Room Code</p>

              <div
                aria-label={`Room code ${roomCode.split('').join(' ')}`}
                className="mt-3 w-full max-w-[440px] rounded-lg bg-[#070D1A] px-5 py-5 text-center sm:py-6"
              >
                <span className="select-all font-display text-[clamp(2.75rem,9vw,4.5rem)] font-bold leading-none tracking-[0.18em] text-slate-50 tabular-nums">
                  {formatRoomCode(roomCode)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                aria-live="polite"
                className="pb-btn-sheen group relative mt-5 inline-flex min-h-[50px] w-full max-w-[260px] cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-lg border border-blue-400/35 bg-gradient-to-b from-[#2E6EF2] to-[#1D4ED8] px-7 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-blue-300/55 hover:from-[#3B7BFA] hover:to-[#2256E6] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1426] sm:min-h-[52px]"
              >
                {copyState === 'copied' ? (
                  <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-100" strokeWidth={2.5} />
                ) : (
                  <Copy aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-100" strokeWidth={2.25} />
                )}
                <span className="whitespace-nowrap shrink-0">
                  {copyState === 'copied'
                    ? 'Code Copied'
                    : copyState === 'error'
                      ? 'Copy Failed — Select Code'
                      : 'Copy Code'}
                </span>
              </button>
            </div>

            {/* Clean hairline divider */}
            <div
              aria-hidden="true"
              className="my-7 h-px w-full bg-gradient-to-r from-transparent via-slate-700/60 to-transparent sm:my-8"
            />

            {/* Live Firestore matchup slots */}
            <div className="grid grid-cols-1 items-center gap-4 text-center sm:grid-cols-[1fr_auto_1fr] sm:gap-6">
              <div className="flex flex-col items-center sm:items-start sm:text-left">
                <span className="text-xs font-medium text-blue-400">Player 1 · Host</span>
                <span className="mt-1 text-base font-semibold text-slate-100">
                  {resolvedHostName}
                  {isCurrentUserHost && (
                    <span className="font-bn ml-1.5 text-xs font-medium text-blue-300/90">
                      (আপনি)
                    </span>
                  )}
                </span>
              </div>

              <span className="font-display text-lg font-bold tracking-[0.14em] text-slate-500">
                VS
              </span>

              <div className="flex flex-col items-center sm:items-end sm:text-right">
                <span className="text-xs font-medium text-red-400/90">Player 2 · Guest</span>
                {guestPlayer ? (
                  <span className="mt-1 text-base font-semibold text-slate-100">
                    {guestPlayer.displayName}
                    {isCurrentUserGuest && (
                      <span className="font-bn ml-1.5 text-xs font-medium text-red-300/90">
                        (আপনি)
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="font-bn mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400">
                    {isLoading ? 'লোড হচ্ছে...' : 'অপোনেন্টের অপেক্ষায়...'}
                  </span>
                )}
              </div>
            </div>

            {/* Live room status */}
            <div
              role="status"
              aria-live="polite"
              className="mt-6 flex items-center justify-center gap-2.5 text-sm font-medium text-slate-200 sm:mt-7"
            >
              {hasOpponentJoined ? (
                <>
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-emerald-400"
                    strokeWidth={2.25}
                  />
                  <span>Opponent Joined</span>
                </>
              ) : (
                <>
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 animate-spin text-blue-400 motion-reduce:animate-none"
                    strokeWidth={2.25}
                  />
                  <span>Waiting for Opponent</span>
                </>
              )}
            </div>

            {/* Honest Stage 2 status note */}
            <p className="font-bn mt-3 text-center text-xs leading-relaxed text-slate-400/90">
              {hasOpponentJoined
                ? 'দুজন প্লেয়ারই রুমে যুক্ত হয়েছে। পরবর্তী ধাপে কাউন্টডাউন ও লাইভ স্কোর সিঙ্ক যোগ হবে।'
                : 'বন্ধুকে রুম কোডটি পাঠাও। সে জয়েন করলেই এখানে সাথে সাথে দেখা যাবে।'}
            </p>

            {liveError && (
              <p
                role="alert"
                className="font-bn mt-3 text-center text-xs font-medium text-red-300"
              >
                {liveError}
              </p>
            )}

            {/* Entry point to the local AI Camera & Pose Detection testing module */}
            {onOpenCameraTest && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={onOpenCameraTest}
                  className="inline-flex min-h-[44px] w-full max-w-[260px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-600/60 bg-slate-900/50 px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors duration-150 hover:border-blue-400/60 hover:bg-slate-800/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1426] whitespace-nowrap shrink-0"
                >
                  <Camera aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-400" strokeWidth={2.1} />
                  <span>Test Pose Camera</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Consistent quiet footer */}
      <footer className="relative z-10 w-full pb-[env(safe-area-inset-bottom)]">
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-slate-800/70 to-transparent"
        />
        <div className="mx-auto flex h-12 max-w-[1240px] items-center justify-center px-5 text-xs text-slate-500 sm:h-14 sm:justify-between sm:px-8 lg:px-10 xl:px-12">
          <span className="whitespace-nowrap">© 2026 PushBattle AI</span>
          <span className="hidden whitespace-nowrap text-slate-500/80 sm:inline">
            Head-to-Head Push-Up Arena
          </span>
        </div>
      </footer>
    </div>
  );
}
