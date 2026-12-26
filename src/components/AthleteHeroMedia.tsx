import { useState } from 'react';

const HERO_IMAGE_SRC = '/src/assets/images/pushbattle_hero_athlete_1798300910851.jpg';

export function AthleteHeroMedia() {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="relative mx-auto w-full max-w-[640px] lg:max-w-none pb-animate-media">
      {/* Precision corner frame ticks — restrained blue vs subtle red battle motif */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-1.5 -left-1.5 z-20 h-5 w-5 border-t border-l border-blue-500/70 sm:-top-2 sm:-left-2 sm:h-6 sm:w-6"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 h-5 w-5 border-b border-r border-red-600/65 sm:-bottom-2 sm:-right-2 sm:h-6 sm:w-6"
      />

      {/* Primary athlete showcase frame */}
      <div className="group relative overflow-hidden rounded-xl border border-slate-700/45 bg-[#0B1426] aspect-[16/10] sm:aspect-[16/9] lg:aspect-[16/10] max-h-[42vh] sm:max-h-[48vh] lg:max-h-[min(62vh,520px)] w-full shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)]">
        {!imageFailed ? (
          <img
            src={HERO_IMAGE_SRC}
            alt="Athlete performing a strict-form push-up inside a dark training arena"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.025]"
            decoding="async"
            fetchPriority="high"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0E1A33] via-[#091224] to-[#1A1018] p-8 text-center"
            role="img"
            aria-label="PushBattle AI training arena visual"
          >
            <div className="flex flex-col items-center gap-3">
              <div className="h-px w-16 bg-gradient-to-r from-blue-500 via-slate-300 to-red-600" />
              <span className="font-display text-2xl font-bold tracking-[0.06em] text-slate-200">
                PushBattle AI
              </span>
            </div>
          </div>
        )}

        {/* Measured dark-navy edge scrims to ground photography into the arena canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070D1A]/80 via-[#070D1A]/10 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070D1A]/55 via-transparent to-[#070D1A]/20"
        />

        {/* Ultra-subtle top cool-blue and bottom muted-red hairline accent strips */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-blue-500/70 via-blue-400/20 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-slate-500/25 to-red-600/65"
        />
      </div>
    </div>
  );
}
