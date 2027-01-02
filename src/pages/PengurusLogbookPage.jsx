import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Camera, CheckCircle2, ClipboardList, HeartPulse, MapPin, RotateCcw, Search, Send, X } from 'lucide-react';
import FormIzinModal from '../components/FormIzinModal';
import GmapsCamera from '../components/GmapsCamera';
import ScrollReveal from '../components/ScrollReveal';
import { useLogbook } from '../context/AuthContext';
import useOfflineQueue from '../hooks/useOfflineQueue';
import { estimateDataUrlBytes, formatFileSize } from '../lib/imageCompressor';

const statusLabel = { Menunggu: 'Menunggu Verifikasi', Disetujui: 'Disetujui', Ditolak: 'Ditolak' };
const statusStyle = {
  Menunggu: 'border-amber-200 bg-amber-50 text-amber-700',
  Disetujui: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Ditolak: 'border-rose-200 bg-rose-50 text-rose-700',
  offline: 'border-orange-200 bg-orange-50 text-orange-800',
};
const countdown = (deadline, now) => {
  const left = new Date(deadline).getTime() - now;
  if (left <= 0) return 'Deadline terlewati';
  const days = Math.floor(left / 86400000);
  const hours = Math.floor((left % 86400000) / 3600000);
  const minutes = Math.floor((left % 3600000) / 60000);
  return `${days ? `${days} hari ` : ''}${hours} jam ${minutes} menit`;
};

const toMonthKey = (timestamp) => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export default function PengurusLogbookPage() {
  const {
    user, logs, permohonanIzin, sesiKegiatan, bidang, submitLog, submitPermission, syncOfflineNow, storageError,
  } = useLogbook();
  const offline = useOfflineQueue(user.id);
  const [form, setForm] = useState({ sessionId: '', kegiatan: '', catatan: '' });
  const [cameraOpen, setCameraOpen] = useState(false);
  const [proof, setProof] = useState(null);
  const [message, setMessage] = useState('');
  const [izinOpen, setIzinOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [historySearch, setHistorySearch] = useState('');
  const [historyField, setHistoryField] = useState('');
  const [historyMonth, setHistoryMonth] = useState('');
  const openSessions = useMemo(() => sesiKegiatan.filter((session) =>
    session.status === 'Buka' && new Date(session.deadline).getTime() > now,
  ), [sesiKegiatan, now]);
  const selectedSession = openSessions.find((session) => session.id === form.sessionId) || openSessions[0];
  const personalLogs = logs.filter((log) => log.memberId === user.id);
  const personalPermissions = permohonanIzin.filter((request) => request.memberId === user.id);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!openSessions.some((session) => session.id === form.sessionId)) {
      setForm((current) => ({ ...current, sessionId: openSessions[0]?.id || '' }));
    }
  }, [openSessions, form.sessionId]);

  const send = async () => {
    if (!selectedSession || !form.kegiatan.trim()) {
      setMessage('Pilih sesi kegiatan dan isi nama kegiatan sebelum mengirim logbook.');
      return;
    }
    if (!proof?.gpsValidated) {
      setMessage('Logbook hanya dapat dikirim setelah izin GPS diberikan dan koordinat berhasil divalidasi.');
      return;
    }
    const result = await submitLog({
      sessionId: selectedSession.id,
      sessionTitle: selectedSession.judul,
      jenis: selectedSession.jenis,
      kegiatan: form.kegiatan.trim(),
      catatan: form.catatan.trim(),
      ...proof,
      submittedAt: Date.now(),
    });
    if (result.status === 'error') {
      setMessage(result.message || 'Logbook belum dapat dikirim.');
      return;
    }
    setProof(null);
    setForm((current) => ({ ...current, kegiatan: '', catatan: '' }));
    setCameraOpen(false);
    setMessage(result.status === 'queued'
      ? 'Logbook disimpan offline. Kiriman akan disinkronkan saat koneksi kembali.'
      : 'Logbook berhasil dikirim dan menunggu verifikasi.');
    await offline.refresh();
  };

  const submitLeaveRequest = async (request) => {
    const result = await submitPermission(request);
    if (result.status === 'queued' || result.status === 'saved') await offline.refresh();
    return result;
  };

  const synchronize = async () => {
    setSyncing(true);
    const result = await syncOfflineNow();
    await offline.refresh();
    setSyncing(false);
    setMessage(result.synced
      ? `${result.synced} kiriman berhasil disinkronkan${result.failed ? `; ${result.failed} masih mengantre` : ''}.`
      : result.failed ? `${result.failed} kiriman masih mengantre. Periksa koneksi dan sesi kegiatan.` : 'Tidak ada kiriman yang perlu disinkronkan.');
  };

  const historyItems = useMemo(() => [
    ...personalLogs.map((log) => ({
      id: log.id,
      time: log.waktu,
      nama: log.nama || user.nama,
      bidangId: log.bidangId || user.bidangId || '',
      bidang: log.bidang || user.bidang || '',
      title: log.kegiatan,
      subtitle: `${log.sessionTitle || log.jenis} · ${new Date(log.waktu).toLocaleString('id-ID')}`,
      status: log.status,
      note: log.alasan,
      type: 'logbook',
    })),
    ...personalPermissions.map((request) => ({
      id: request.id,
      time: request.waktu,
      nama: request.nama || user.nama,
      bidangId: request.bidangId || user.bidangId || '',
      bidang: request.bidang || user.bidang || '',
      title: `Izin: ${request.kategori}`,
      subtitle: `${request.sessionTitle} · ${new Date(request.waktu).toLocaleString('id-ID')}`,
      status: request.status,
      note: request.alasanVerifikasi,
      type: 'permission',
    })),
    ...offline.items.map((queued) => ({
      id: queued.id,
      time: queued.payload?.waktu || queued.enqueuedAt,
      nama: queued.payload?.nama || user.nama,
      bidangId: queued.payload?.bidangId || user.bidangId || '',
      bidang: queued.payload?.bidang || user.bidang || '',
      title: queued.kind === 'permission' ? `Izin: ${queued.payload?.kategori || 'Pengajuan'}` : queued.payload?.kegiatan || 'Logbook offline',
      subtitle: `${queued.payload?.sessionTitle || 'Sesi kegiatan'} · ${new Date(queued.enqueuedAt).toLocaleString('id-ID')}`,
      status: 'offline',
      note: '',
      type: queued.kind,
    })),
  ].sort((a, b) => b.time - a.time), [personalLogs, personalPermissions, offline.items, user.nama, user.bidangId, user.bidang]);

  const hasHistoryFilter = Boolean(historySearch.trim() || historyField || historyMonth);
  const filteredHistoryItems = useMemo(() => {
    const query = historySearch.trim().toLocaleLowerCase('id-ID');
    return historyItems.filter((item) => {
      if (query && !`${item.nama} ${item.title} ${item.subtitle}`.toLocaleLowerCase('id-ID').includes(query)) {
        return false;
      }
      if (historyField && item.bidangId !== historyField && item.bidang !== bidang.find((entry) => entry.id === historyField)?.nama) {
        return false;
      }
      if (historyMonth && toMonthKey(item.time) !== historyMonth) {
        return false;
      }
      return true;
    });
  }, [historyItems, historySearch, historyField, historyMonth, bidang]);

  const resetHistoryFilters = () => {
    setHistorySearch('');
    setHistoryField('');
    setHistoryMonth('');
  };

  return (
    <div className="space-y-5">
      <ScrollReveal direction="fade" duration={400}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pengurus · Periode 2027</p><h2 className="mt-1 text-xl font-extrabold text-slate-900">Isi Logbook & Riwayat Pribadi</h2></div>
        <button type="button" className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 px-5 py-2.5 font-semibold text-rose-700 shadow-sm transition-all hover:border-rose-400 hover:bg-rose-100 active:bg-rose-200 sm:w-auto" onClick={() => setIzinOpen(true)}><HeartPulse size={17} />Ajukan Izin / Sakit</button>
      </div>
      </ScrollReveal>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
        <ScrollReveal className="space-y-5">
        <div className="space-y-5">
          <section className="card space-y-4">
            <div className="flex items-start gap-3 border-b border-slate-100 pb-4"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><ClipboardList size={20} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Laporan kegiatan</p><h3 className="text-lg font-extrabold text-slate-900">Isi Logbook</h3><p className="text-sm text-slate-500">Identitas otomatis mengikuti akun Anda. Hanya sesi aktif yang dapat dipilih.</p></div></div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700">Nama pengurus<input readOnly className="field mt-1.5 !bg-slate-50" value={user.nama} /></label>
              <label className="block text-sm font-bold text-slate-700">Bidang<input readOnly className="field mt-1.5 !bg-slate-50" value={user.bidang} /></label>
              <label className="block text-sm font-bold text-slate-700 md:col-span-2">Jabatan<input readOnly className="field mt-1.5 !bg-slate-50" value={user.jabatan} /></label>
            </div>
            <label className="block text-sm font-bold text-slate-700">Sesi kegiatan
              <select className="field mt-1.5" value={selectedSession?.id || ''} onChange={(event) => { setForm({ ...form, sessionId: event.target.value }); setProof(null); setCameraOpen(false); }} disabled={!openSessions.length}>
                {openSessions.map((session) => <option key={session.id} value={session.id}>{session.judul} · {session.jenis}</option>)}
                {!openSessions.length && <option value="">Belum ada sesi aktif</option>}
              </select>
            </label>
            {selectedSession && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5 text-xs"><span className="font-semibold text-slate-600"><CalendarClock size={14} className="mr-1 inline" />Pelaksanaan: {new Date(selectedSession.tanggalPelaksanaan).toLocaleString('id-ID')}</span><span className="font-extrabold text-sky-800">Sisa deadline {countdown(selectedSession.deadline, now)}</span></div>}
            <label className="block text-sm font-bold text-slate-700">Jenis kegiatan<input readOnly className="field mt-1.5 !bg-slate-50" value={selectedSession?.jenis || ''} /></label>
            <label className="block text-sm font-bold text-slate-700">Nama kegiatan<input required maxLength={120} className="field mt-1.5" placeholder="Contoh: Rapat koordinasi bidang" value={form.kegiatan} onChange={(event) => { setForm({ ...form, kegiatan: event.target.value }); setProof(null); setCameraOpen(false); }} /></label>
            <label className="block text-sm font-bold text-slate-700">Catatan <span className="font-medium text-slate-400">(opsional)</span><textarea className="field mt-1.5 min-h-20 resize-y" placeholder="Keterangan tambahan kegiatan" value={form.catatan} onChange={(event) => setForm({ ...form, catatan: event.target.value })} /></label>
          </section>

          <section className="card space-y-4">
            <div className="flex items-start gap-3 border-b border-slate-100 pb-4"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><MapPin size={20} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Bukti kamera langsung</p><h3 className="text-lg font-extrabold text-slate-900">Foto & Lokasi</h3><p className="text-sm text-slate-500">Tidak menggunakan galeri. Foto dilengkapi watermark permanen.</p></div></div>
            {proof ? <div className="space-y-3"><div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950"><img src={proof.foto} alt="Pratinjau bukti foto dengan watermark" className="max-h-[480px] w-full object-contain" /></div><p className="text-xs font-semibold text-emerald-700">Foto siap ({formatFileSize(proof.fotoSizeBytes || estimateDataUrlBytes(proof.foto))})</p><p className={`flex items-center gap-2 text-xs font-semibold ${proof.gpsValidated ? 'text-emerald-700' : 'text-amber-800'}`}><CheckCircle2 size={16} />{proof.gpsValidated ? 'Foto, waktu pengambilan, dan GPS tervalidasi.' : 'Foto tersimpan, tetapi GPS belum tervalidasi sehingga belum dapat dikirim.'}</p><div className="grid gap-2 md:grid-cols-2"><button className="btn ghost" onClick={() => { setProof(null); setCameraOpen(true); }}><RotateCcw size={17} />Ambil Ulang</button><button className="btn primary" disabled={!proof.gpsValidated || !selectedSession || !form.kegiatan.trim()} onClick={send}><Send size={17} />Kirim Logbook</button></div></div>
              : cameraOpen ? <GmapsCamera info={{ nama: user.nama, jabatan: user.jabatan, bidang: user.bidang, jenis: selectedSession?.jenis || 'Kegiatan Logbook', kegiatan: form.kegiatan.trim() }} onCapture={(captured) => { setProof(captured); setCameraOpen(false); }} />
                : <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-white text-[#0F294A] shadow-sm"><Camera size={25} /></div><h4 className="mt-3 font-extrabold text-slate-800">Ambil bukti kegiatan</h4><p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Kamera akan terbuka langsung; status GPS ditampilkan dan dicantumkan pada watermark foto.</p><button type="button" className="btn mt-4 w-full bg-[#0F172A] text-white hover:bg-[#1E3A8A] sm:w-auto" onClick={() => { setMessage(''); setCameraOpen(true); }}><Camera size={18} />Buka Kamera & GPS</button></div>}
            {message && <p role="status" className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${message.includes('berhasil') || message.includes('disimpan offline') ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>{message}</p>}
            {storageError && <p role="alert" className="text-sm text-rose-700">{storageError}</p>}
          </section>
        </div>
        </ScrollReveal>

        <ScrollReveal>
        <aside className="card h-fit">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pribadi</p><h3 className="mt-1 font-extrabold text-slate-900">Riwayat Kiriman</h3></div><div className="flex items-center gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{historyItems.length}</span>{offline.count > 0 && <button className="btn primary !min-h-11 !px-3 !py-2 text-xs" disabled={!offline.online || syncing} onClick={synchronize}>{syncing ? 'Menyinkronkan…' : 'Sinkronkan Sekarang'}</button>}</div></div>
          <div className="mb-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(event) => setHistorySearch(event.target.value)}
                  placeholder="Cari nama pengurus atau judul kegiatan..."
                  className="field min-h-[44px] pl-9 pr-9"
                  aria-label="Cari riwayat logbook"
                />
                {historySearch && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => setHistorySearch('')}
                    className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={historyField}
                  onChange={(event) => setHistoryField(event.target.value)}
                  className="field min-h-[44px]"
                  aria-label="Filter bidang"
                >
                  <option value="">Semua Bidang</option>
                  {bidang.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}
                </select>
                <input
                  type="month"
                  value={historyMonth}
                  onChange={(event) => setHistoryMonth(event.target.value)}
                  className="field min-h-[44px]"
                  aria-label="Filter bulan logbook"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600">Menampilkan {filteredHistoryItems.length} dari {historyItems.length} logbook</span>
              {hasHistoryFilter && (
                <button type="button" onClick={resetHistoryFilters} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-[#0F294A] hover:bg-blue-50">
                  <RotateCcw size={13} />Reset Filter
                </button>
              )}
            </div>
          </div>
          {offline.error && <p role="alert" className="mb-3 text-xs text-rose-700">{offline.error}</p>}
          <div className="divide-y divide-slate-100">
            {filteredHistoryItems.length ? filteredHistoryItems.map((item) => {
              const isOffline = item.status === 'offline';
              return <article key={`${item.type}-${item.id}`} className="py-3 first:pt-1 last:pb-0"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h4 className="break-words text-sm font-bold text-slate-800">{item.title}</h4><p className="mt-1 text-xs text-slate-500">{item.subtitle}</p></div><span className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-bold ${isOffline ? statusStyle.offline : statusStyle[item.status] || statusStyle.Menunggu}`}>{isOffline ? 'Menunggu Sinkronisasi (Offline)' : statusLabel[item.status] || item.status}</span></div>{item.note && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{item.type === 'permission' ? 'Catatan verifikator: ' : ''}{item.note}</p>}</article>;
            }) : (
              <div className="space-y-2.5 py-6 text-center">
                <p className="text-sm text-slate-500">{historyItems.length ? 'Tidak ada data yang cocok dengan filter yang dipilih' : 'Belum ada logbook atau pengajuan izin.'}</p>
                {hasHistoryFilter && <button type="button" onClick={resetHistoryFilters} className="btn ghost !min-h-11 mx-auto text-xs"><RotateCcw size={14} />Reset Filter</button>}
              </div>
            )}
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">Riwayat ini hanya menampilkan data milik akun Anda; nilai poin tidak ditampilkan.</p>
        </aside>
        </ScrollReveal>
      </div>
      {izinOpen && <FormIzinModal sessions={openSessions} onClose={(status) => { setIzinOpen(false); if (status) setMessage(status === 'queued' ? 'Pengajuan izin disimpan offline dan akan disinkronkan otomatis.' : 'Pengajuan izin berhasil dikirim untuk verifikasi.'); }} onSubmit={submitLeaveRequest} />}
    </div>
  );
}
