import { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';

export default function ChangePasswordModal({ onClose }) {
  const { updateOwnPassword } = useLogbook();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    if (form.next !== form.confirm) {
      setError('Konfirmasi password baru tidak sama.');
      return;
    }
    setSaving(true);
    try {
      const result = await updateOwnPassword(form.current, form.next);
      if (result.status === 'error') {
        setError(result.message);
        return;
      }
      setForm({ current: '', next: '', confirm: '' });
      setMessage('Password berhasil diubah. Sesi Anda tetap aktif.');
    } catch (reason) {
      setError(reason.message || 'Password gagal diperbarui.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="change-password-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><KeyRound size={19} /></span>
            <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Keamanan akun</p><h2 id="change-password-title" className="font-extrabold text-slate-900">Ubah Password</h2></div>
          </div>
          <button type="button" className="grid size-11 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Tutup"><X size={18} /></button>
        </header>
        <form className="mt-5 space-y-3" onSubmit={submit}>
          <label className="block text-sm font-bold text-slate-700">Password saat ini<input required type="password" autoComplete="current-password" className="field mt-1.5" value={form.current} onChange={(event) => setForm({ ...form, current: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Password baru<input required minLength={8} type="password" autoComplete="new-password" className="field mt-1.5" value={form.next} onChange={(event) => setForm({ ...form, next: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Konfirmasi password baru<input required minLength={8} type="password" autoComplete="new-password" className="field mt-1.5" value={form.confirm} onChange={(event) => setForm({ ...form, confirm: event.target.value })} /></label>
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error}</p>}
          {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{message}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn border border-slate-200 bg-white text-slate-700 hover:bg-slate-50" onClick={onClose}>Tutup</button>
            <button disabled={saving} className="btn primary disabled:opacity-60">{saving ? 'Menyimpan…' : 'Simpan Password'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
