import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldAlert } from 'lucide-react';

export default function AdminLockGate({ expectedPin, onUnlockSuccess, onCancelBack }) {
  const [pin, setPin] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const submit = (event) => {
    event.preventDefault();
    if (cooldown) return;
    if (pin === String(expectedPin || '202701')) {
      setError('');
      setAttempts(0);
      setPin('');
      onUnlockSuccess();
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setPin('');
    if (nextAttempts >= 5) {
      setAttempts(0);
      setCooldown(30);
      setError('Terlalu banyak percobaan. Coba kembali dalam 30 detik.');
    } else {
      setError(`PIN tidak sesuai (${nextAttempts}/5 percobaan).`);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4">
      <section className="overflow-hidden rounded-2xl border border-blue-800/70 bg-[#0B1D3A] text-white shadow-2xl">
        <div className="border-b border-blue-800/60 bg-gradient-to-b from-[#102A52] to-[#0B1D3A] px-6 py-7 text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl border border-sky-300/30 bg-sky-400/10 text-sky-200"><Lock size={26} /></div>
          <span className="rounded-full border border-sky-300/30 bg-sky-400/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-200">Akses Evaluator</span>
          <h2 className="mt-3 text-lg font-extrabold">Dashboard Admin Terkunci</h2>
          <p className="mt-1 text-sm leading-relaxed text-blue-200">Masukkan PIN untuk membuka verifikasi, rekap, manajemen jadwal piket, dan pengaturan sekretariat.</p>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
          <label className="block text-sm font-bold text-blue-100">PIN Dashboard
            <span className="relative mt-1.5 block"><KeyRound size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-sky-300" /><input autoFocus required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} type={visible ? 'text' : 'password'} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} className="min-h-11 w-full rounded-xl border border-blue-700/70 bg-[#071326] py-3 pl-10 pr-11 font-mono tracking-[.35em] text-white outline-none focus:border-sky-400" placeholder="6 digit" /></span>
          </label>
          <button type="button" aria-label={visible ? 'Sembunyikan PIN' : 'Tampilkan PIN'} onClick={() => setVisible((value) => !value)} className="-mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-white">{visible ? <EyeOff size={14} /> : <Eye size={14} />}{visible ? 'Sembunyikan PIN' : 'Tampilkan PIN'}</button>
          {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2.5 text-xs text-rose-200"><ShieldAlert size={16} className="shrink-0" />{error}{cooldown ? ` (${cooldown} detik)` : ''}</p>}
          <button disabled={cooldown > 0 || pin.length !== 6} className="btn w-full bg-sky-500 text-white hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"><Lock size={16} />{cooldown ? `Terkunci ${cooldown} detik` : 'Buka Dashboard Admin'}</button>
          <button type="button" onClick={onCancelBack} className="btn w-full border border-blue-800/70 bg-[#071326] text-blue-200 hover:bg-blue-900/40">Kembali ke Logbook</button>
        </form>
      </section>
    </div>
  );
}
