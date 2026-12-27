import { ArrowRight, Loader2 } from 'lucide-react';

interface PrimaryActionButtonProps {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
}

/**
 * Primary Home Screen action button.
 */
export function PrimaryActionButton({
  label,
  onClick,
  disabled = false,
  loading = false,
}: PrimaryActionButtonProps) {
  const isInactive = disabled || loading;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isInactive}
      aria-busy={loading || undefined}
      className="pb-btn-sheen group relative inline-flex min-h-[52px] w-full max-w-[320px] cursor-pointer items-center justify-center gap-3 overflow-hidden rounded-lg border border-blue-400/35 bg-gradient-to-b from-[#2E6EF2] to-[#1D4ED8] px-8 py-3 text-white shadow-[0_10px_28px_-10px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-blue-300/55 hover:from-[#3B7BFA] hover:to-[#2256E6] hover:shadow-[0_14px_34px_-10px_rgba(37,99,235,0.68),inset_0_1px_0_rgba(255,255,255,0.3)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070D1A] disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0 disabled:hover:border-blue-400/35 disabled:hover:from-[#2E6EF2] disabled:hover:to-[#1D4ED8] disabled:hover:shadow-[0_10px_28px_-10px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] sm:min-h-[56px] sm:w-auto sm:min-w-[236px] sm:max-w-none sm:px-9 sm:py-3.5"
    >
      <span className="font-bn text-[1.0625rem] sm:text-[1.125rem] font-semibold tracking-[0.01em] whitespace-nowrap shrink-0">
        {label}
      </span>

      {loading ? (
        <Loader2
          aria-hidden="true"
          className="h-[1.125rem] w-[1.125rem] shrink-0 animate-spin text-blue-100 motion-reduce:animate-none"
          strokeWidth={2.25}
        />
      ) : (
        <ArrowRight
          aria-hidden="true"
          className="h-[1.125rem] w-[1.125rem] shrink-0 text-blue-100 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-disabled:translate-x-0"
          strokeWidth={2.25}
        />
      )}

      {/* Restrained crimson edge reveal on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-transparent transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-x-100 group-disabled:scale-x-0"
      />
    </button>
  );
}
