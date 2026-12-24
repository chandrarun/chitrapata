import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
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
      if (event.key === '/' && !isTypingTarget(event.target)) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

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
        <Outlet context={{ openSearch }} />
      </main>

      {/* Extra bottom space clears the fixed mobile nav (md:hidden) */}
      <div className="pb-24 md:pb-0">
        <Footer />
      </div>
      <MobileNavigation />
      <InstallPrompt />
      <SearchOverlay open={searchOpen} onClose={closeSearch} />
      <LoginModal />
    </div>
  );
}
