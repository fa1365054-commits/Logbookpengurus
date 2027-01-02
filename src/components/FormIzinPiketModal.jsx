import { useState } from 'react';
import { HeartPulse, X } from 'lucide-react';
import {
  getTanggalOperasionalTerdekat, isHariOperasionalPiket, JENIS_ALASAN_IZIN_PIKET,
  SESI_PIKET_OPTIONS,
} from '../data/initialData';

export default function FormIzinPiketModal({ currentUser, pengurusOptions, bidangOptions, onClose, onSubmit }) {
  const [form, setForm] = useState({
    kategoriAlasan: JENIS_ALASAN_IZIN_PIKET[0],
    alasanDetail: '',
    penggantiId: '',
    tanggalKey: getTanggalOperasionalTerdekat(),
    sesiPiket: SESI_PIKET_OPTIONS[0].id,
  });
  const [bidangPenggantiId, setBidangPenggantiId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const filteredReplacementOptions = pengurusOptions.filter((member) =>
    member.id !== currentUser.id && (!bidangPenggantiId || member.bidangId === bidangPenggantiId));

  const changeReplacementDepartment = (departmentId) => {
    setBidangPenggantiId(departmentId);
    const selectedReplacement = pengurusOptions.find((member) => member.id === form.penggantiId);
    if (departmentId && selectedReplacement?.bidangId !== departmentId) {
      setForm({ ...form, penggantiId: '' });
    }
  };

  const changeReplacement = (replacementId) => {
    const replacement = pengurusOptions.find((member) => member.id === replacementId);
    setForm({ ...form, penggantiId: replacementId });
    if (!bidangPenggantiId && replacement?.bidangId) {
      setBidangPenggantiId(replacement.bidangId);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!isHariOperasionalPiket(form.tanggalKey)) {
      setError('Tanggal izin harus jatuh pada hari Senin sampai Jumat.');
      return;
    }
    if (form.tanggalKey < getTanggalOperasionalTerdekat()) {
      setError('Pilih tanggal piket berikutnya, bukan tanggal yang sudah lewat.');
      return;
    }
    if (!form.penggantiId || !form.alasanDetail.trim()) {
      setError('Pilih pengurus pengganti dan isi alasan izin.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await onSubmit(form);
      if (result?.status === 'error') {
        setError(result.message || 'Pengajuan izin belum dapat disimpan.');
        return;
      }
      onClose(result?.status || 'saved');
    } catch (reason) {
      setError(reason.message || 'Pengajuan izin belum dapat disimpan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div role="presentation" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="piket-leave-title" className="my-auto w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-700"><HeartPulse size={20} /></div><div><h2 id="piket-leave-title" className="font-extrabold text-slate-900">Form Izin Piket</h2><p className="mt-1 text-sm text-slate-500">Pilih pengganti dan tuliskan alasan. Pengajuan ditinjau evaluator.</p></div></div><button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Tutup form izin" onClick={() => onClose()}><X size={19} /></button></div>
        <form className="space-y-4" onSubmit={submit}>
          <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-extrabold text-[#0F294A]">Data Pengaju Izin</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700">Nama Pengurus<input readOnly className="field mt-1.5 min-h-11 bg-slate-50 text-slate-700" value={currentUser.nama} /></label>
              <label className="block text-sm font-bold text-slate-700">Bidang<input readOnly className="field mt-1.5 min-h-11 bg-slate-50 text-slate-700" value={currentUser.bidang} /></label>
            </div>
          </fieldset>
          <label className="block text-sm font-bold text-slate-700">Tanggal jadwal yang dimintakan izin
            <input type="date" required min={getTanggalOperasionalTerdekat()} className="field mt-1.5 min-h-11"
              value={form.tanggalKey} onChange={(event) => setForm({ ...form, tanggalKey: event.target.value })} />
            <span className="mt-1 block text-xs font-medium text-slate-500">
              {form.tanggalKey && isHariOperasionalPiket(form.tanggalKey)
                ? `Terpilih: ${new Date(`${form.tanggalKey}T12:00:00`).toLocaleDateString('id-ID', { dateStyle: 'full' })}`
                : 'Pilih hari operasional Senin–Jumat.'}
            </span>
          </label>
          <label className="block text-sm font-bold text-slate-700">Sesi piket<select className="field mt-1.5 min-h-11" value={form.sesiPiket} onChange={(event) => setForm({ ...form, sesiPiket: event.target.value })}>{SESI_PIKET_OPTIONS.map((session) => <option key={session.id} value={session.id}>{session.label} · {session.rentangJam} WIB</option>)}</select></label>
          <label className="block text-sm font-bold text-slate-700">Kategori alasan<select className="field mt-1.5" value={form.kategoriAlasan} onChange={(event) => setForm({ ...form, kategoriAlasan: event.target.value })}>{JENIS_ALASAN_IZIN_PIKET.map((reason) => <option key={reason}>{reason}</option>)}</select></label>
          <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-extrabold text-[#0F294A]">Pengurus Pengganti</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700">Bidang Pengganti<select className="field mt-1.5 min-h-11" value={bidangPenggantiId} onChange={(event) => changeReplacementDepartment(event.target.value)}><option value="">Semua Bidang</option>{bidangOptions.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}</select></label>
              <label className="block text-sm font-bold text-slate-700">Nama Pengurus Pengganti<select required className="field mt-1.5 min-h-11" value={form.penggantiId} onChange={(event) => changeReplacement(event.target.value)}><option value="">Pilih nama pengurus</option>{filteredReplacementOptions.map((member) => <option key={member.id} value={member.id}>{member.nama}</option>)}</select></label>
            </div>
          </fieldset>
          <label className="block text-sm font-bold text-slate-700">Alasan izin<textarea required maxLength={500} className="field mt-1.5 min-h-24 resize-y" placeholder="Jelaskan alasan berhalangan piket" value={form.alasanDetail} onChange={(event) => setForm({ ...form, alasanDetail: event.target.value })} /></label>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <div className="grid grid-cols-2 gap-2"><button type="button" className="btn ghost" onClick={() => onClose()}>Batal</button><button className="btn primary" disabled={submitting || !pengurusOptions.length}>{submitting ? 'Mengirim…' : 'Ajukan Izin'}</button></div>
        </form>
      </section>
    </div>
  );
}
