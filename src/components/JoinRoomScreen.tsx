import { ArrowLeft, Loader2, LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { validateJoinRoomCode } from '../utils/roomCode';
import { BrandMark } from './BrandMark';

interface JoinRoomScreenProps {
  onBack: () => void;
  onSubmitJoin: (roomCode: string) => Promise<void> | void;
  isJoining?: boolean;
  isAuthReady?: boolean;
  isAuthLoading?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
}

export function JoinRoomScreen({
  onBack,
  onSubmitJoin,
  isJoining = false,
  isAuthReady = true,
  isAuthLoading = false,
  errorMessage = null,
  onClearError,
}: JoinRoomScreenProps) {
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeError = validationError || errorMessage;
  const isBusy = isJoining || isAuthLoading;
  const isSubmitDisabled = isBusy || !isAuthReady;

  const handleChange = (nextRaw: string) => {
    setInputValue(nextRaw);
    if (validationError) {
      setValidationError(null);
    }
    if (errorMessage && onClearError) {
      onClearError();
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitDisabled) return;

    const validation = validateJoinRoomCode(inputValue);
    if (!validation.valid) {
      setValidationError(validation.error);
      return;
    }

    setValidationError(null);
    void onSubmitJoin(validation.code);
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

      {/* Centered Room Code Entry Card */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-8 sm:px-8 sm:py-12">
        <section
          aria-labelledby="join-room-title"
          className="relative w-full max-w-[520px] pb-animate-fade-up"
        >
          {/* Precision corner ticks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -left-1.5 z-20 h-5 w-5 border-t border-l border-blue-500/70 sm:-top-2 sm:-left-2 sm:h-6 sm:w-6"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 h-5 w-5 border-b border-r border-red-600/65 sm:-bottom-2 sm:-right-2 sm:h-6 sm:w-6"
          />

          <div className="relative overflow-hidden rounded-xl border border-slate-700/50 bg-[#0B1426]/95 px-6 py-8 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] sm:px-10 sm:py-11">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-blue-500/75 via-blue-400/20 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-slate-500/25 to-red-600/65"
            />

            <div className="flex flex-col items-center text-center">
              <div className="flex items-center gap-2 text-xs font-medium tracking-[0.02em] text-slate-400">
                <span>Battle Lobby</span>
                <span aria-hidden="true">·</span>
                <span>Join Room</span>
              </div>

              <h1
                id="join-room-title"
                className="font-bn mt-2.5 text-[clamp(1.85rem,4.8vw,2.65rem)] font-bold leading-[1.15] text-slate-50"
              >
                রুম জয়েন করো
              </h1>

              <div
                aria-hidden="true"
                className="pb-animate-rule-center mx-auto mt-4 h-[2px] w-20 bg-gradient-to-r from-[#2563EB] via-slate-400/70 to-[#DC2626]"
              />

              <p className="font-bn mt-4 max-w-[34ch] text-sm leading-relaxed text-slate-300">
                বন্ধুর শেয়ার করা ৬ সংখ্যার রুম কোডটি লিখুন।
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-7 flex flex-col items-center">
              <label
                htmlFor="join-room-code-input"
                className="font-bn text-xs font-medium tracking-[0.01em] text-slate-400"
              >
                ৬ সংখ্যার রুম কোড
              </label>

              <input
                id="join-room-code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={12}
                placeholder="482 917"
                value={inputValue}
                onChange={(event) => handleChange(event.target.value)}
                aria-invalid={activeError ? 'true' : 'false'}
                aria-describedby={activeError ? 'join-room-error' : 'join-room-hint'}
                disabled={isBusy}
                className="mt-3 w-full max-w-[340px] rounded-lg border border-slate-600/75 bg-[#070D1A] px-5 py-4 text-center font-display text-[clamp(2rem,7vw,2.9rem)] font-bold tracking-[0.18em] text-slate-50 tabular-nums placeholder:text-slate-600/80 transition-colors duration-150 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:cursor-not-allowed disabled:opacity-65"
              />

              <p
                id="join-room-hint"
                className="font-bn mt-2.5 text-center text-xs text-slate-500"
              >
                যেমন: 482917 অথবা 482 917
              </p>

              {activeError && (
                <p
                  id="join-room-error"
                  role="alert"
                  className="font-bn mt-4 max-w-[36ch] text-center text-xs font-medium leading-relaxed text-red-300"
                >
                  {activeError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitDisabled}
                aria-busy={isBusy || undefined}
                className="pb-btn-sheen group relative mt-6 inline-flex min-h-[52px] w-full max-w-[280px] cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-lg border border-blue-400/35 bg-gradient-to-b from-[#2E6EF2] to-[#1D4ED8] px-8 py-3 text-white shadow-[0_10px_28px_-12px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-blue-300/55 hover:from-[#3B7BFA] hover:to-[#2256E6] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1426] disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
              >
                {isBusy ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-[1.0625rem] w-[1.0625rem] shrink-0 animate-spin text-blue-100 motion-reduce:animate-none"
                    strokeWidth={2.25}
                  />
                ) : (
                  <LogIn
                    aria-hidden="true"
                    className="h-[1.0625rem] w-[1.0625rem] shrink-0 text-blue-100"
                    strokeWidth={2.2}
                  />
                )}
                <span className="font-bn whitespace-nowrap shrink-0 text-[1.0625rem] font-semibold">
                  {isJoining ? 'জয়েন হচ্ছে...' : isAuthLoading ? 'প্রস্তুত হচ্ছে...' : 'জয়েন করো'}
                </span>
              </button>
            </form>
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
