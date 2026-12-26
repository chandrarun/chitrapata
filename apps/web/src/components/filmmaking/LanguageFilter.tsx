import { FILMMAKING_LANGUAGES } from '../../api/filmmakingHooks.ts';
import { cn } from '../../lib/cn.ts';

const OPTIONS = [{ value: '', label: 'All languages' }, ...FILMMAKING_LANGUAGES];

/** Normalises a `?language=` value to one of the supported filter values ('' = all). */
export function parseLanguageParam(value: string | null): string {
  const upper = (value ?? '').trim().toUpperCase();
  return FILMMAKING_LANGUAGES.some((l) => l.value === upper) ? upper : '';
}

export function languageName(value: string): string {
  return FILMMAKING_LANGUAGES.find((l) => l.value === value)?.label ?? value;
}

export function LanguageFilter({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Video language"
      className={cn('flex gap-2 overflow-x-auto scrollbar-hide', className)}
    >
      {OPTIONS.map((opt) => (
        <button
          key={opt.value || 'all'}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'shrink-0 rounded-full border px-3 py-1.5 text-xs transition',
            value === opt.value
              ? 'border-accent bg-accent font-semibold text-[#14241c]'
              : 'border-border bg-surface text-muted hover:border-accent/50',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
