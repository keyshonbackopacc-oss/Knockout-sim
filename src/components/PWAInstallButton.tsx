import { useState } from 'react';
import { Download, RotateCw, WifiOff } from 'lucide-react';
import { lockLandscapeOrientation, useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-1.5 border border-[#D8B566]/60 bg-[#D8B566]/12 px-3 py-1.5 text-xs font-semibold text-[#D8B566] hover:bg-[#D8B566]/20 whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#CBD2DC] hover:text-white whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Install
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-5">
            <div className="w-full max-w-sm border border-white/15 bg-[#12161E] p-6">
              <h3 className="font-display text-2xl font-bold text-white">Install Ringside</h3>
              <p className="mt-2 text-sm text-[#9BA3B0]">
                Tap the <strong className="text-white">Share</strong> button in Safari, then select{' '}
                <strong className="text-white">Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full bg-[#C82333] py-2 text-sm font-semibold text-white"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed left-4 top-16 z-40 flex items-center gap-2 border border-[#D8B566]/45 bg-[#141820]/95 px-3 py-1.5 text-xs font-medium text-[#D8B566]">
      <WifiOff className="h-3.5 w-3.5" />
      Offline Mode · AI Bouts Ready
    </div>
  );
}

export function RotateLandscapePrompt() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090B0F] px-6 text-center landscape:hidden md:hidden">
      <RotateCw className="h-10 w-10 text-[#D8B566]" />
      <h2 className="mt-4 font-display text-4xl font-bold tracking-wide text-white">
        Rotate to Landscape
      </h2>
      <p className="mt-2 max-w-xs text-sm text-[#9BA3B0]">
        Turn your device sideways for the full first-person ring view, left joystick, and fight controls.
      </p>
      <button
        onClick={lockLandscapeOrientation}
        className="mt-6 bg-[#C82333] px-6 py-2.5 text-sm font-semibold text-white"
      >
        Lock Landscape View
      </button>
    </div>
  );
}
