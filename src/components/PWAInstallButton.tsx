import React, { useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'landing';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide completely when already running as an installed app
  if (isInstalled) {
    return null;
  }

  const buttonClasses =
    variant === 'header'
      ? 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#F5D67B]/45 bg-[#C9971C]/20 px-2.5 py-1.5 text-xs font-semibold text-[#F5D67B] transition-colors hover:bg-[#C9971C]/35'
      : 'inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#0B2545]/20 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] transition-colors hover:bg-[#EBF1FA]';

  // Native Chromium / Android / Desktop install prompt
  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonClasses}>
        <Download className="h-3.5 w-3.5" />
        <span className={variant === 'header' ? 'hidden sm:inline' : ''}>Install App</span>
      </button>
    );
  }

  // iOS Safari guided flow (WebKit does not emit beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowGuide(true)} className={buttonClasses}>
          <Share2 className="h-3.5 w-3.5" />
          <span className={variant === 'header' ? 'hidden sm:inline' : ''}>Install App</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white text-[#0B1C33] shadow-2xl">
              <div className="flex items-center justify-between border-b-2 border-[#C9971C] bg-[#0B2545] px-5 py-3.5 text-white">
                <h3 id="ios-install-title" className="text-sm font-bold text-[#F5D67B]">
                  Install sa iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="rounded p-1 text-slate-200 hover:bg-white/15 hover:text-white"
                  aria-label="Close install instructions"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3 p-5 text-sm leading-relaxed text-slate-600">
                <p>
                  1. Buksan ang link sa <strong className="text-[#0B2545]">Safari</strong>.
                </p>
                <p>
                  2. I-tap ang <strong className="text-[#0B2545]">Share</strong> button sa baba.
                </p>
                <p>
                  3. Mag-scroll pababa at i-tap ang{' '}
                  <strong className="text-[#0B2545]">Add to Home Screen</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="mt-2 w-full rounded-lg bg-[#0B2545] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#133A6E]"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
