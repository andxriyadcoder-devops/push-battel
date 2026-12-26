import { AthleteHeroMedia } from './AthleteHeroMedia';
import { BrandMark } from './BrandMark';
import { PrimaryActionButton } from './PrimaryActionButton';

interface HomeScreenProps {
  onCreateRoom?: () => void;
}

export function HomeScreen({ onCreateRoom }: HomeScreenProps) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-clip bg-[#070D1A] text-slate-50">
      {/* Restrained atmospheric lighting — clean dark navy with cool blue and subtle crimson depth */}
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

      {/* Clean single-row top brand bar */}
      <header className="relative z-10 w-full">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-center px-5 sm:h-[68px] sm:px-8 lg:h-[76px] lg:justify-between lg:px-10 xl:px-12">
          <BrandMark />
        </div>
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-slate-700/45 to-transparent"
        />
      </header>

      {/* Main responsive esports battle hero */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center">
        <section
          aria-label="PushBattle AI Home"
          className="mx-auto grid w-full max-w-[1240px] grid-cols-1 items-center gap-6 px-5 py-6 sm:gap-8 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-14 lg:px-10 lg:py-12 xl:gap-16 xl:px-12"
        >
          {/* Athlete showcase: leads visually on mobile/tablet, anchors right on desktop */}
          <div className="order-1 w-full lg:order-2">
            <AthleteHeroMedia />
          </div>

          {/* Brand hero copy and single primary action */}
          <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:items-start lg:text-left">
            <h1 className="pb-animate-fade-up font-display text-[clamp(2.5rem,6.4vw,4.85rem)] font-bold leading-[0.94] tracking-[0.02em] text-slate-50 [text-wrap:balance]">
              PushBattle <span className="text-[#3B82F6]">AI</span>
            </h1>

            {/* Crisp two-tone athletic divider rule (blue → neutral → subtle red) */}
            <div
              aria-hidden="true"
              className="pb-animate-rule mx-auto mt-4 h-[2px] w-20 bg-gradient-to-r from-[#2563EB] via-slate-400/70 to-[#DC2626] sm:mt-5 sm:w-24 lg:mx-0 lg:mt-6 lg:w-28"
            />

            <p className="pb-animate-fade-up pb-animate-delay-1 mt-4 max-w-[30ch] text-[1.0625rem] font-medium leading-[1.45] tracking-[0.005em] text-slate-200 sm:mt-5 sm:max-w-[34ch] sm:text-[1.25rem] lg:mt-6 lg:text-[1.375rem]">
              Challenge Yourself. Beat Your Friends.
            </p>

            <div className="pb-animate-fade-up pb-animate-delay-2 mt-6 flex w-full justify-center sm:mt-8 lg:mt-9 lg:justify-start">
              <PrimaryActionButton label="রুম বানাও" onClick={onCreateRoom} />
            </div>
          </div>
        </section>
      </main>

      {/* Quiet, minimal footer */}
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
