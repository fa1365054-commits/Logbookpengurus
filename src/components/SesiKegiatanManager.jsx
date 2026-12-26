import { useEffect, useState } from 'react';
import { CalendarClock, Clock3, Plus, RotateCw, XCircle } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';

const localInputValue = (date) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};
const remainingTime = (deadline, now) => {
  const remaining = new Date(deadline).getTime() - now;
  if (remaining <= 0) return 'Kedaluwarsa';
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return `${days ? `${days} hari ` : ''}${hours}j ${minutes}m ${seconds}d`;
};
const sessionState = (session, now) => session.status === 'Tutup'
  ? 'Tutup'
  : new Date(session.deadline).getTime() <= now ? 'Kedaluwarsa' : 'Buka';

export default function SesiKegiatanManager() {
  const { user, jenisKegiatan, sesiKegiatan, replaceSessions, storageError } = useLogbook();
  const [now, setNow] = useState(Date.now());
  const [extendId, setExtendId] = useState('');
  const [extendValue, setExtendValue] = useState('');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState(() => {
    const start = new Date(Date.now() + 86400000);
    start.setMinutes(0, 0, 0);
    const deadline = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { judul: '', jenis: jenisKegiatan[0] || '', tanggalPelaksanaan: localInputValue(start), deadline: localInputValue(deadline) };
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const createSession = (event) => {
    event.preventDefault();
    const scheduledAt = new Date(form.tanggalPelaksanaan);
    const deadline = new Date(form.deadline);
    if (!form.judul.trim() || !Number.isFinite(scheduledAt.getTime()) || !Number.isFinite(deadline.getTime()) || deadline <= scheduledAt) {
      setMessage('Isi judul, jadwal kegiatan, dan deadline yang valid. Deadline harus setelah waktu kegiatan.');
      return;
    }
    const session = {
      id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      judul: form.judul.trim(),
      jenis: form.jenis,
      tanggalPelaksanaan: scheduledAt.toISOString(),
      deadline: deadline.toISOString(),
      status: 'Buka',
      dibuatOleh: user.nama,
      dibuatPada: Date.now(),
    };
    if (replaceSessions([...sesiKegiatan, session])) {
      setForm({ ...form, judul: '' });
      setMessage('Sesi berhasil dibuat dan dibuka untuk pengurus.');
    } else {
      setMessage('Sesi gagal disimpan.');
    }
  };

  const closeSession = (session) => {
    if (!window.confirm(`Tutup sesi "${session.judul}" sekarang? Pengurus tidak dapat mengirim laporan baru.`)) return;
    const updated = sesiKegiatan.map((item) => item.id === session.id ? { ...item, status: 'Tutup', closedAt: Date.now() } : item);
    if (replaceSessions(updated)) setMessage('Sesi berhasil ditutup.');
  };

  const extendSession = (session) => {
    const newDeadline = new Date(extendValue);
    if (!Number.isFinite(newDeadline.getTime()) || newDeadline.getTime() <= new Date(session.deadline).getTime()) {
      setMessage('Pilih waktu perpanjangan yang lebih akhir dari deadline sekarang.');
      return;
    }
    const updated = sesiKegiatan.map((item) => item.id === session.id ? {
      ...item,
      deadline: newDeadline.toISOString(),
      status: 'Buka',
      closedAt: null,
      diperpanjangOleh: user.nama,
      diperpanjangPada: Date.now(),
    } : item);
    if (replaceSessions(updated)) {
      setExtendId('');
      setExtendValue('');
      setMessage('Deadline diperpanjang dan sesi dibuka kembali.');
    }
  };

  return (
    <div className="space-y-5">
      <section className="card">
        <div className="mb-4 flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><CalendarClock size={20} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pengaturan evaluator</p><h2 className="text-lg font-extrabold text-slate-900">Buat Sesi Kegiatan</h2><p className="text-sm text-slate-500">Deadline awal disarankan maksimal 24 jam setelah kegiatan selesai.</p></div></div>
        <form onSubmit={createSession} className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-bold text-slate-700 sm:col-span-2">Judul kegiatan<input required maxLength={120} className="field mt-1.5" placeholder="Contoh: Rapat Pleno I" value={form.judul} onChange={(event) => setForm({ ...form, judul: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Jenis kegiatan<select className="field mt-1.5" value={form.jenis} onChange={(event) => setForm({ ...form, jenis: event.target.value })}>{jenisKegiatan.map((jenis) => <option key={jenis} value={jenis}>{jenis}</option>)}</select></label>
          <label className="block text-sm font-bold text-slate-700">Tanggal & jam kegiatan selesai<input required type="datetime-local" className="field mt-1.5" value={form.tanggalPelaksanaan} onChange={(event) => {
            const scheduledAt = new Date(event.target.value);
            setForm({ ...form, tanggalPelaksanaan: event.target.value, deadline: Number.isFinite(scheduledAt.getTime()) ? localInputValue(new Date(scheduledAt.getTime() + 86400000)) : form.deadline });
          }} /></label>
          <label className="block text-sm font-bold text-slate-700 sm:col-span-2">Batas waktu pengisian<input required type="datetime-local" className="field mt-1.5" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
          <button className="btn primary w-full sm:col-span-2"><Plus size={17} />Buat Sesi & Buka</button>
        </form>
        {message && <p role="status" className="mt-3 text-sm font-semibold text-sky-800">{message}</p>}
        {storageError && <p role="alert" className="mt-2 text-sm text-rose-700">{storageError}</p>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Jadwal & akses pengisian</p><h2 className="mt-1 text-lg font-extrabold text-slate-900">Daftar Sesi</h2></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">{sesiKegiatan.length}</span></div>
        {sesiKegiatan.map((session) => {
          const status = sessionState(session, now);
          return <article key={session.id} className="card space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-extrabold text-slate-900">{session.judul}</h3><p className="mt-1 text-xs text-slate-500">{session.jenis}{session.isDemo && ' · Data simulasi'}</p></div><span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${status === 'Buka' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : status === 'Tutup' ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{status}</span></div>
            <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2"><p><b>Pelaksanaan:</b> {new Date(session.tanggalPelaksanaan).toLocaleString('id-ID')}</p><p><b>Deadline:</b> {new Date(session.deadline).toLocaleString('id-ID')}</p></div>
            {status === 'Buka' && <p className="flex items-center gap-2 text-sm font-bold text-sky-700"><Clock3 size={16} />Sisa waktu pengisian: {remainingTime(session.deadline, now)}</p>}
            {session.diperpanjangOleh && <p className="text-xs text-slate-500">Deadline diperpanjang oleh {session.diperpanjangOleh}.</p>}
            {extendId === session.id ? <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row"><label className="flex-1 text-xs font-bold text-slate-500">Deadline baru<input type="datetime-local" className="field mt-1" min={localInputValue(new Date(new Date(session.deadline).getTime() + 60000))} value={extendValue} onChange={(event) => setExtendValue(event.target.value)} /></label><div className="flex items-end gap-2"><button className="btn primary flex-1" onClick={() => extendSession(session)}><RotateCw size={16} />Perpanjang</button><button className="btn ghost" onClick={() => setExtendId('')}>Batal</button></div></div>
              : <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3"><button className="btn ghost" onClick={() => { setExtendId(session.id); setExtendValue(localInputValue(new Date(new Date(session.deadline).getTime() + 86400000))); setMessage(''); }}><RotateCw size={16} />Extend Deadline</button>{status === 'Buka' && <button className="btn border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" onClick={() => closeSession(session)}><XCircle size={16} />Tutup Sesi</button>}</div>}
          </article>;
        })}
        {!sesiKegiatan.length && <div className="card py-8 text-center text-sm text-slate-500">Belum ada sesi kegiatan. Buat sesi agar pengurus dapat mengisi logbook.</div>}
      </section>
    </div>
  );
}
