import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Clapperboard, LogIn, LogOut, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn.ts';
import { brand } from '../../lib/labels.ts';
import { primaryNav } from '../../lib/navigation.ts';
import { useAuthStore } from '../../stores/authStore.ts';
import { NotificationBell } from '../notifications/NotificationBell.tsx';

export interface HeaderProps {
  onOpenSearch: () => void;
}

export function Header({ onOpenSearch }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const { t } = useTranslation();
  const admin = useAuthStore((s) => s.admin);
  const setLoginOpen = useAuthStore((s) => s.setLoginOpen);
  const clearSession = useAuthStore((s) => s.clearSession);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'safe-pt sticky top-0 z-40 transition-[background,box-shadow,border-color] duration-300',
        scrolled
          ? 'border-b border-border bg-bg/95 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl'
          : 'border-b border-transparent bg-bg/80 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-4 px-4 sm:px-6 lg:h-16 lg:gap-6 lg:px-8">
        <Link to="/" className="group flex min-w-0 shrink items-center gap-2" aria-label={brand.latin}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent ring-1 ring-accent/40">
            <Clapperboard size={18} aria-hidden="true" strokeWidth={2} />
          </span>
          <span className="truncate text-base font-bold tracking-tight text-accent sm:text-lg">{brand.latin}</span>
          <span className="hidden font-kannada text-sm text-muted lg:inline">{brand.name}</span>
        </Link>

        <nav aria-label="Main" className="hidden flex-1 lg:block">
          <ul className="flex items-center justify-center gap-0.5">
            {primaryNav.map((item) => (
              <li key={`${item.to}-${item.label}`}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'rounded-md px-2.5 py-2 text-base font-medium transition-colors whitespace-nowrap',
                      isActive ? 'text-accent' : 'text-muted hover:text-text',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={t('nav.search')}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-2 text-muted transition-colors hover:border-accent/50 hover:text-text sm:w-40 sm:justify-start sm:gap-2 sm:px-3 lg:w-52"
          >
            <Search size={16} aria-hidden="true" />
            <span className="hidden truncate text-sm sm:inline">{t('nav.search')}</span>
          </button>

          <NotificationBell />

          {admin ? (
            <>
              <Link
                to="/admin"
                className="hidden h-10 items-center rounded-full border border-border px-3 text-sm font-medium text-muted transition hover:border-accent/40 hover:text-text sm:inline-flex"
              >
                Admin
              </Link>
              <Link
                to="/admin/analytics"
                className="hidden h-10 items-center rounded-full border border-border px-3 text-sm font-medium text-muted transition hover:border-accent/40 hover:text-text md:inline-flex"
              >
                Analytics
              </Link>
              <Link
                to="/admin/intelligence"
                className="inline-flex h-10 max-w-[9.5rem] items-center truncate rounded-full border border-accent/40 bg-accent/10 px-3 text-sm font-medium text-accent transition hover:bg-accent/20"
              >
                Intelligence
              </Link>
              <Link
                to="/admin/agents"
                className="hidden h-10 items-center rounded-full border border-border px-3 text-sm font-medium text-muted transition hover:border-accent/40 hover:text-text lg:inline-flex"
              >
                Agents
              </Link>
              <button
                type="button"
                onClick={() => clearSession()}
                aria-label="Log out"
                title={`Signed in as ${admin.username}`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted transition hover:border-accent/40 hover:text-text sm:w-auto sm:gap-1.5 sm:px-3 sm:text-sm"
              >
                <LogOut size={15} aria-hidden="true" />
                <span className="hidden max-w-28 truncate sm:inline">{admin.username}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              aria-label="Login"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted transition hover:border-accent/40 hover:text-text sm:w-auto sm:gap-1.5 sm:px-3 sm:text-sm sm:font-medium"
            >
              <LogIn size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Login</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
