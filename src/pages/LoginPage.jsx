import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, UserRound } from 'lucide-react';
import { demoAccounts, getDetailJadwalReminder, getNamaHariIni } from '../data/initialData';
import { useAuth } from '../context/AuthContext';
import BrandHeader from '../components/BrandHeader';

export default function LoginPage() {
  const { login } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [tetapMasuk, setTetapMasuk] = useState(true);
  const [jadwalHariIni, setJadwalHariIni] = useState(() => getDetailJadwalReminder(getNamaHariIni()));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const refreshSchedule = () => setJadwalHariIni(getDetailJadwalReminder(getNamaHariIni()));
    window.addEventListener('storage', refreshSchedule);
    window.addEventListener('piket-status-updated', refreshSchedule);
    return () => {
      window.removeEventListener('storage', refreshSchedule);
      window.removeEventListener('piket-status-updated', refreshSchedule);
    };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      if (!await login(form.username, form.password, tetapMasuk)) {
        setError('Username atau password salah, akun nonaktif, atau layanan cloud belum tersedia.');
        return;
      }
      setError('');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (account) => {
    setSubmitting(true);
    try {
      if (!await login(account.username, account.password, tetapMasuk)) {
        setError('Login demo gagal. Periksa konfigurasi cloud atau data awal aplikasi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-slate-50 md:grid-cols-[minmax(0,1.05fr)_minmax(420px,.95fr)]">
      <section className="relative hidden overflow-hidden bg-[#0F172A] p-10 text-white md:flex md:flex-col md:justify-between lg:p-16">
        <div className="absolute -right-32 -top-32 size-96 rounded-full border-[48px] border-white/5" />
        <BrandHeader className="relative" />
        <div className="relative max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-sky-200"><ShieldCheck size={15} />Platform pengelolaan organisasi</span>
          <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight lg:text-5xl">Kegiatan tercatat.<br />Kontribusi terukur.</h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">Dokumentasikan setiap agenda, program kerja, dan piket sekretariat pengurus <span className="font-semibold text-white">HIMESBANG FEB Unsoed</span> dengan bukti foto, waktu, serta lokasi. Seluruh evaluasi dan verifikasi keaktifan dikelola secara objektif oleh Personalia dan Sekretaris Umum.</p>
        </div>
        <div className="relative">
          <p className="text-xs text-slate-300">Logbook &amp; Evaluasi Keaktifan Pengurus HIMESBANG</p>
          <p className="mt-3 border-t border-slate-800/80 pt-3 text-xs text-slate-400">Developed by HIMESBANG • FEB Universitas Jenderal Soedirman</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-7 rounded-2xl bg-[#0F172A] p-3 md:hidden"><BrandHeader /></div>
          <div className="card !p-6 sm:!p-8">
            <p className="text-xs font-bold uppercase tracking-[.14em] text-sky-700">Selamat datang</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">Masuk ke akun Anda</h2>
            <p className="mt-1 text-sm text-slate-500">Gunakan username dan password yang diberikan organisasi.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-sm font-bold text-slate-700">NIM / Username
                <span className="relative mt-1.5 block"><UserRound size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input autoComplete="username" required className="field pl-10" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="Masukkan username" /></span>
              </label>
              <label className="block text-sm font-bold text-slate-700">Password
                <span className="relative mt-1.5 block"><KeyRound size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input autoComplete="current-password" required type="password" className="field pl-10" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Masukkan password" /></span>
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={tetapMasuk} onChange={(event) => setTetapMasuk(event.target.checked)} className="size-4 rounded border-slate-300 accent-[#0F172A]" />
                Tetap masuk di perangkat ini (Auto-Login)
              </label>
              {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>}
              <button disabled={submitting} className="btn primary w-full py-3.5 disabled:opacity-60">{submitting ? 'Menghubungkan…' : 'Masuk'} <ArrowRight size={17} /></button>
            </form>

            <div className="my-6 flex items-center gap-3"><div className="h-px flex-1 bg-slate-200" /><span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Demo cepat</span><div className="h-px flex-1 bg-slate-200" /></div>
            <div className="space-y-2">
              {demoAccounts.map((account) => (
                <button key={account.username} type="button" disabled={submitting} onClick={() => quickLogin(account)}
                  className="flex min-h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 text-left text-sm font-bold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50">
                  {account.label}<ArrowRight size={16} className="text-sky-700" />
                </button>
              ))}
            </div>
            <p className="mt-5 text-center text-[11px] leading-5 text-slate-400">Mode demo tersimpan di browser ini. Untuk penggunaan produksi, autentikasi dan data harus dipindahkan ke server dengan kontrol akses.</p>
          </div>
          <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-[11px] font-bold uppercase tracking-[.12em] text-sky-700">Informasi sekretariat</p><h2 className="mt-1 font-extrabold text-slate-900">Jadwal Piket Hari Ini · {getNamaHariIni()}</h2></div>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#0F294A]">{jadwalHariIni.length} petugas</span>
            </div>
            {jadwalHariIni.length
              ? <ul className="mt-3 space-y-2">{jadwalHariIni.map((person) => <li key={`${person.no}-${person.nama}`} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                <span className="text-sm font-bold text-slate-800">{person.nama}</span><span className="text-right text-xs font-medium text-slate-500">{person.divisi}</span>
              </li>)}</ul>
              : <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum ada pengurus terjadwal hari ini.</p>}
          </section>
        </div>
      </section>
    </main>
  );
}
