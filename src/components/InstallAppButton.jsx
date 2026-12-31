import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

function isIosSafari() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua)
    || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  return isIos && isSafari;
}

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)')?.matches
    || window.navigator.standalone === true;
}

export default function InstallAppButton({ variant = 'light', className = '' }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installed, setInstalled] = useState(isStandaloneMode);
  const [iosSafari] = useState(isIosSafari);

  useEffect(() => {
    const onBeforeInstall = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || (!deferredPrompt && !iosSafari)) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') setInstalled(true);
      setDeferredPrompt(null);
      return;
    }
    if (iosSafari) {
      setShowIosGuide((open) => !open);
    }
  };

  const buttonStyle = variant === 'dark'
    ? 'border border-white/20 bg-white/10 text-blue-100 hover:bg-white/20'
    : 'border border-blue-200 bg-blue-50 text-[#0F294A] hover:bg-blue-100';

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        className={`btn !min-h-11 w-full justify-center px-3 text-xs font-bold sm:w-auto ${buttonStyle}`}
      >
        {deferredPrompt ? <Download size={15} /> : <Share size={15} />}
        <span>Instal Aplikasi di HP</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-label="Panduan instalasi iPhone"
          className="mt-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-left text-xs leading-relaxed text-slate-700 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-[#0F294A]">Instal di iPhone / iPad (Safari)</p>
            <button
              type="button"
              aria-label="Tutup panduan instalasi"
              onClick={() => setShowIosGuide(false)}
              className="rounded-md p-1 text-slate-500 hover:bg-white"
            >
              <X size={14} />
            </button>
          </div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>Ketuk tombol <span className="font-bold">Share</span> (ikon kotak dengan panah ke atas) di Safari.</li>
            <li>Gulir ke bawah lalu pilih <span className="font-bold">Add to Home Screen</span>.</li>
            <li>Ketuk <span className="font-bold">Add</span> agar ikon HIMESBANG muncul di layar utama.</li>
          </ol>
        </div>
      )}
    </div>
  );
}
