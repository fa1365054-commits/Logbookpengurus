import { useState } from 'react';
import { Landmark } from 'lucide-react';
import { ORG_CONFIG } from '../data/initialData';

function LogoSlot({ src, alt, sizeClass }) {
  const [unavailable, setUnavailable] = useState(false);
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl border border-slate-700/70 bg-slate-800/90 p-1.5 shadow-inner ${sizeClass}`}>
      {unavailable
        ? <Landmark aria-hidden="true" className="size-6 text-sky-400" />
        : <img src={src} alt={alt} onError={() => setUnavailable(true)} className="h-full w-full object-contain" />}
    </span>
  );
}

export default function BrandHeader({ className = '' }) {
  return (
    <div className={`flex min-w-0 items-center gap-2.5 sm:gap-3 ${className}`}>
      <div className="flex shrink-0 items-center gap-1.5">
        <LogoSlot src="/logo-himesbang.png" alt="Logo HIMESBANG" sizeClass="size-10 sm:size-11" />
        <LogoSlot src="/logo-unsoed.png" alt="Logo Universitas Jenderal Soedirman" sizeClass="size-8 sm:size-9" />
      </div>
      <div className="min-w-0 leading-tight">
        <h1 className="text-base font-extrabold tracking-wide text-white sm:text-lg">Sistem Informasi HIMESBANG</h1>
        <p className="mt-0.5 text-[10px] font-semibold leading-snug text-slate-100 sm:text-xs">{ORG_CONFIG.namaLengkap}</p>
        <p className="mt-0.5 text-[9px] leading-snug text-sky-300 sm:text-[11px]">{ORG_CONFIG.fakultas} · {ORG_CONFIG.universitas}</p>
      </div>
    </div>
  );
}
