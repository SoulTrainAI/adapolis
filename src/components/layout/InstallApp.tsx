'use client';

import { useEffect, useState } from 'react';
import { MoreVertical, Share, Smartphone, SquarePlus, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __adapolisInstall?: BeforeInstallPromptEvent | null;
  }
  interface Navigator {
    standalone?: boolean;
  }
}

type Platform = 'ios' | 'android' | 'other';

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac; touch support gives it away.
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}

function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

/** "Add ADApolis to your home screen" entry for the mobile menu. Hidden once running as the installed app. */
export function InstallApp({ onDone }: { onDone?: () => void }) {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [platform, setPlatform] = useState<Platform>('other');
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform());
    setInstalled(isInstalled());
    setCanPrompt(Boolean(window.__adapolisInstall));
    setReady(true);
    const onInstallable = () => setCanPrompt(true);
    const onInstalled = () => {
      setInstalled(true);
      setCanPrompt(false);
    };
    window.addEventListener('adapolis:installable', onInstallable);
    window.addEventListener('adapolis:installed', onInstalled);
    return () => {
      window.removeEventListener('adapolis:installable', onInstallable);
      window.removeEventListener('adapolis:installed', onInstalled);
    };
  }, []);

  if (!ready || installed) return null;

  const install = async () => {
    const evt = window.__adapolisInstall;
    if (!evt) {
      setShowHelp((s) => !s);
      return;
    }
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    // The browser only allows one prompt per event; a new one arrives if the user can still install.
    window.__adapolisInstall = null;
    setCanPrompt(false);
    if (outcome === 'accepted') onDone?.();
  };

  return (
    <div className="border-b border-slate-800/80 py-2">
      <button
        type="button"
        onClick={install}
        aria-expanded={canPrompt ? undefined : showHelp}
        className="flex min-h-[52px] w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-slate-800"
      >
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-violet-600/25 text-brand-gold">
          <Smartphone className="h-5 w-5" aria-hidden />
        </span>
        <span className="flex flex-col">
          <span className="text-base font-semibold text-white">{canPrompt ? 'Install the app' : 'Add to Home Screen'}</span>
          <span className="text-xs text-slate-400">Open ADApolis from your phone like an app</span>
        </span>
      </button>

      {showHelp && !canPrompt && (
        <div className="relative mx-2 mb-2 mt-1 rounded-xl border border-slate-700 bg-slate-900 p-4 pr-10 text-sm text-slate-200">
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            aria-label="Close instructions"
            className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
          {platform === 'ios' ? (
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Tap the <Share className="inline h-4 w-4 align-[-2px]" aria-label="Share" /> <strong>Share</strong> button
                (bottom of Safari, or top-right in Chrome).
              </li>
              <li>
                Scroll down and tap <SquarePlus className="inline h-4 w-4 align-[-2px]" aria-hidden />{' '}
                <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong>. ADApolis will appear with your apps.
              </li>
            </ol>
          ) : platform === 'android' ? (
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Open your browser menu <MoreVertical className="inline h-4 w-4 align-[-2px]" aria-label="menu" /> (top-right,
                or bottom in Samsung Internet).
              </li>
              <li>
                Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </li>
              <li>
                Confirm. ADApolis will appear with your apps.
              </li>
            </ol>
          ) : (
            <p>
              Open your browser menu and choose <strong>Install ADApolis</strong> or <strong>Add to Home Screen</strong>. On
              a phone, open adapolis.net in Safari (iPhone) or Chrome (Android) for the quickest install.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
