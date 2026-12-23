import { useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Mail, Send } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { Button } from '../common/Button.tsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface NewsletterSectionProps {
  className?: string;
}

export function NewsletterSection({ className }: NewsletterSectionProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = email.trim();

    if (!EMAIL_PATTERN.test(value)) {
      setError('Enter a valid email address.');
      return;
    }

    setError(null);
    setSubscribed(true);
    setEmail('');
  };

  return (
    <section
      aria-labelledby="newsletter-heading"
      className={cn(
        'relative overflow-hidden rounded-3xl border border-border/60 bg-surface/50 px-6 py-12 sm:px-12 sm:py-16',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-16 h-72 w-72 rounded-full bg-accent/8 blur-3xl"
      />

      <div className="relative grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.28em] text-accent uppercase">
            <Mail size={14} aria-hidden="true" />
            Newsletter
          </p>
          <h2
            id="newsletter-heading"
            className="mt-4 text-2xl leading-tight font-semibold text-text sm:text-3xl"
          >
            Kannada cinema, once a week in your inbox
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Releases, production updates, interviews and gallery picks — one letter, no spam.
          </p>
        </div>

        {subscribed ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-accent/30 bg-accent/8 p-5"
          >
            <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            <p className="text-sm leading-relaxed text-text">
              Thanks! You’re on the Chitrapata list. The next edition lands Friday.
            </p>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="w-full">
            <label htmlFor="newsletter-email" className="mb-2 block text-xs text-muted">
              Email address
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="newsletter-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError(null);
                }}
                placeholder="you@example.com"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'newsletter-error' : undefined}
                className={cn(
                  'h-11 min-w-0 flex-1 rounded-full border bg-surface-2 px-5 text-sm text-text placeholder:text-muted/70 focus:outline-none',
                  error ? 'border-red-500/70' : 'border-border focus:border-accent/60',
                )}
              />
              <Button type="submit" icon={<Send size={15} aria-hidden="true" />}>
                Subscribe
              </Button>
            </div>
            {error ? (
              <p id="newsletter-error" role="alert" className="mt-2.5 text-xs text-red-400">
                {error}
              </p>
            ) : (
              <p className="mt-2.5 text-xs text-muted">No spam. Unsubscribe anytime.</p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
