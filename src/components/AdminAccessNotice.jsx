import { LockKeyhole } from 'lucide-react';

export default function AdminAccessNotice({ message }) {
  return (
    <div role="alert" className="rounded-2xl border border-rose-800/70 bg-[#0F172A] p-6 text-center text-slate-100 shadow-lg">
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full border border-rose-700/60 bg-rose-950/80 text-rose-400">
        <LockKeyhole size={22} />
      </div>
      <h3 className="text-base font-bold text-white">Akses Dibatasi</h3>
      <p className="mt-1 text-sm text-slate-300">{message}</p>
    </div>
  );
}
