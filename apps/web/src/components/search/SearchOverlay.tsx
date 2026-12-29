import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader, Search, X } from 'lucide-react';
import { useDeferredSearch } from '../../hooks/useDeferredSearch.ts';
import { Skeleton } from '../common/Skeleton.tsx';
import { useSitePages } from '../../lib/sitePages.ts';

export interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
}

const quickLinks = [
  { to: '/movies', label: 'Movies' },
  { to: '/filmmaking', label: 'Filmmaking' },
  { to: '/news', label: 'Latest news' },
  { to: '/people', label: 'Gallery' },
];

export function SearchOverlay({ open, onClose }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { results, searching, total } = useDeferredSearch(query);
  const { isPathEnabled } = useSitePages();

  useEffect(() => {
    if (!open) {
      return;
    }

    setQuery('');
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const submit = () => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    onClose();
    void navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const typing = query.trim().length > 0 && query.trim().length < 2;

  return (
    <div className="fixed inset-0 z-60 flex flex-col">
      <button
        type="button"
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        className="relative mx-auto mt-0 flex max-h-[min(80vh,640px)] w-full max-w-3xl flex-col overflow-hidden border-b border-border bg-surface shadow-2xl sm:mt-20 sm:rounded-2xl sm:border"
      >
        <div className="flex items-center gap-3 border-b border-border/70 px-5 py-4">
          <Search size={19} aria-hidden="true" className="shrink-0 text-accent" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                submit();
              }
            }}
            placeholder="Search movies, filmmaking, people or news…"
            aria-label="Search query"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-base text-text placeholder:text-muted focus:outline-none"
          />
          {searching ? (
            <Loader size={17} aria-hidden="true" className="animate-spin text-muted" />
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {!query.trim() ? (
            <div>
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-muted">
                Quick links
              </p>
              <ul className="flex flex-wrap gap-2">
                {quickLinks.filter((link) => isPathEnabled(link.to)).map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      onClick={onClose}
                      className="inline-flex rounded-full border border-border bg-surface-2/60 px-4 py-2 text-sm text-muted transition-colors hover:border-accent/50 hover:text-text"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : typing ? (
            <p className="py-6 text-center text-sm text-muted">Type at least 2 characters…</p>
          ) : searching && total === 0 ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-4/5" />
            </div>
          ) : total === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No results for “{query.trim()}”.</p>
          ) : (
            <div className="space-y-7">
              {results.movies.length > 0 ? (
                <section aria-labelledby="search-movies">
                  <h2
                    id="search-movies"
                    className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent"
                  >
                    Movies
                  </h2>
                  <ul className="space-y-1">
                    {results.movies.slice(0, 6).map((movie) => (
                      <li key={movie.id}>
                        <Link
                          to={`/movies/${movie.slug}`}
                          onClick={onClose}
                          className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2"
                        >
                          <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-surface-2">
                            {movie.poster ? (
                              <img
                                src={movie.poster}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <span className="min-w-0">
                            <span className="block truncate text-sm text-text">{movie.title}</span>
                            {movie.meta ? (
                              <span className="block truncate text-xs text-muted">{movie.meta}</span>
                            ) : null}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {results.people.length > 0 ? (
                <section aria-labelledby="search-people">
                  <h2
                    id="search-people"
                    className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent"
                  >
                    People
                  </h2>
                  <ul className="space-y-1">
                    {results.people.slice(0, 6).map((person) => (
                      <li key={person.id}>
                        <Link
                          to={`/people/${person.slug}`}
                          onClick={onClose}
                          className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-surface-2">
                            {person.portrait ? (
                              <img
                                src={person.portrait}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <span className="min-w-0">
                            <span className="block truncate text-sm text-text">{person.name}</span>
                            {person.meta ? (
                              <span className="block truncate text-xs text-muted">{person.meta}</span>
                            ) : null}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {results.news.length > 0 ? (
                <section aria-labelledby="search-news">
                  <h2
                    id="search-news"
                    className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent"
                  >
                    News
                  </h2>
                  <ul className="space-y-1">
                    {results.news.slice(0, 5).map((article) => (
                      <li key={article.id}>
                        <Link
                          to={`/news/${article.slug}`}
                          onClick={onClose}
                          className="block rounded-xl p-2 transition-colors hover:bg-surface-2"
                        >
                          <span className="block text-sm leading-snug text-text">{article.title}</span>
                          <span className="mt-0.5 block text-xs text-muted">{article.meta}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {results.filmmaking.length > 0 ? (
                <section aria-labelledby="search-filmmaking">
                  <h2
                    id="search-filmmaking"
                    className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent"
                  >
                    Filmmaking
                  </h2>
                  <ul className="space-y-1">
                    {results.filmmaking.slice(0, 5).map((item) => (
                      <li key={item.id}>
                        <Link
                          to={`/filmmaking/video/${item.slug}`}
                          onClick={onClose}
                          className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2"
                        >
                          <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-surface-2">
                            {item.thumbnail ? (
                              <img
                                src={item.thumbnail}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <span className="min-w-0">
                            <span className="block truncate text-sm text-text">{item.title}</span>
                            {item.meta ? (
                              <span className="block truncate text-xs text-muted">{item.meta}</span>
                            ) : null}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <div className="border-t border-border/60 pt-4">
                <button
                  type="button"
                  onClick={submit}
                  className="inline-flex items-center gap-1.5 text-sm text-accent transition-opacity hover:opacity-80"
                >
                  View all results for “{query.trim()}”
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
