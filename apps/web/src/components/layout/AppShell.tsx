import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { EyeOff } from 'lucide-react';
import { EmptyState } from '../common/EmptyState.tsx';
import { Skeleton } from '../common/Skeleton.tsx';
import { useSitePages } from '../../lib/sitePages.ts';
import { container } from '../../lib/layout.ts';
import { InstallPrompt } from '../common/InstallPrompt.tsx';
import { SearchOverlay } from '../search/SearchOverlay.tsx';
import { LoginModal } from '../auth/LoginModal.tsx';
import { Footer } from './Footer.tsx';
import { Header } from './Header.tsx';
import { MobileNavigation } from './MobileNavigation.tsx';
import { useAuthStore } from '../../stores/authStore.ts';
import { trackPageView } from '../../lib/analytics.ts';
import { useServerStatusStore } from '../../stores/serverStatusStore.ts';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const hydrate = useAuthStore((s) => s.hydrate);
  const serverWaking = useServerStatusStore((s) => s.slowRequests > 0);
  const isAdmin = useAuthStore((s) => Boolean(s.token));
  const { pages, isPathEnabled, isLoading: pagesLoading } = useSitePages();
  const pageHidden = !isPathEnabled(pathname);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const openSearch = useCallback(() => {
    setSearchOpen(true);
  }, []);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
  }, []);

  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);

  useEffect(() => {
    const id = decodeURIComponent(hash.replace(/^#/, ''));
    if (!id) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    // Pages are lazy-loaded, so the anchor may not exist on the first frame.
    let tries = 0;
    const timer = window.setInterval(() => {
      const el = document.getElementById(id);
      if (el || ++tries > 20) {
        window.clearInterval(timer);
        if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
        else window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [pathname, hash]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (pages.search && event.key === '/' && !isTypingTarget(event.target)) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pages.search]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only font-kannada focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-70 focus:rounded-full focus:bg-accent focus:px-5 focus:py-2.5 focus:text-sm focus:text-[#0a0a0a]"
      >
        Skip to main content
      </a>

      <Header onOpenSearch={openSearch} />
      {serverWaking ? (
        <div
          role="status"
          className="border-b border-accent/30 bg-accent/10 px-4 py-2 text-center text-xs text-accent"
        >
          Starting up the server — the first visit after a quiet spell can take up to a minute…
        </div>
      ) : null}

      <main id="main" className="flex-1">
        {!pageHidden ? (
          <Outlet context={{ openSearch }} />
        ) : isAdmin ? (
          <>
            <div className="border-b border-accent/30 bg-accent/10 px-4 py-2 text-center text-xs text-accent">
              This page is hidden from visitors.{' '}
              <Link to="/admin/settings" className="underline">
                Change in Configuration
              </Link>
            </div>
            <Outlet context={{ openSearch }} />
          </>
        ) : pagesLoading ? (
          <div className={`${container} py-10`}>
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <div className={`${container} py-16`}>
            <EmptyState
              icon={<EyeOff size={24} aria-hidden="true" />}
              title="This page is not available right now"
              action={
                <Link to="/" className="btn-gold">
                  Back to Home
                </Link>
              }
            />
          </div>
        )}
      </main>

      {/* Extra bottom space clears the fixed mobile nav (md:hidden) */}
      <div className="pb-24 md:pb-0">
        <Footer />
      </div>
      <MobileNavigation />
      <InstallPrompt />
      <SearchOverlay open={searchOpen && pages.search} onClose={closeSearch} />
      <LoginModal />
    </div>
  );
}
