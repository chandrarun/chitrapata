import { useCallback, useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { Button } from './Button.tsx';
import { brand } from '../../lib/labels.ts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'chitrapata:install-dismissed';

export function InstallPrompt() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(DISMISS_KEY) === '1') {
      return;
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onInstalled = () => {
      setVisible(false);
      setInstallEvent(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = useCallback(() => {
    setVisible(false);
    localStorage.setItem(DISMISS_KEY, '1');
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) {
      return;
    }
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === 'accepted') {
      localStorage.setItem(DISMISS_KEY, '1');
    }
    setVisible(false);
    setInstallEvent(null);
  }, [installEvent]);

  if (!visible || !installEvent) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-label="ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ"
      className="fixed inset-x-4 z-50 mx-auto max-w-md rounded-2xl border border-border bg-surface/95 p-5 shadow-2xl shadow-black/60 backdrop-blur-md bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="ಮುಚ್ಚಿ"
        className="absolute top-3 right-3 rounded-full p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <X size={16} aria-hidden="true" />
      </button>
      <p className="font-kannada text-base font-semibold text-text">
        {brand.name} ಅನ್ನು ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ
      </p>
      <p className="mt-1.5 font-kannada text-sm leading-relaxed text-muted">
        ಆಫ್‌ಲೈನ್‌ನಲ್ಲೂ ಸುದ್ದಿ ಓದಿ, ಫೋನ್‌ನಲ್ಲಿ ಆ್ಯಪ್‌ನಂತೆ ಬಳಸಿ.
      </p>
      <div className="mt-4 flex items-center gap-3">
        <Button
          size="sm"
          onClick={() => {
            void install();
          }}
          icon={<Download size={15} aria-hidden="true" />}
        >
          <span className="font-kannada">ಇನ್‌ಸ್ಟಾಲ್</span>
        </Button>
        <Button size="sm" variant="ghost" onClick={dismiss}>
          <span className="font-kannada">ಬೇಡ</span>
        </Button>
      </div>
    </div>
  );
}
