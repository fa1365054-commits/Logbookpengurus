import { useState } from 'react';
import { FileText, HeartPulse, LoaderCircle, Upload, X } from 'lucide-react';
import { compressImage, formatFileSize, readFileAsDataUrl } from '../lib/imageCompressor';

const reasons = ['Sakit', 'Jadwal Kuliah Pengganti / Akademik', 'Keperluan Keluarga / Mendesak'];

export default function FormIzinModal({ sessions, onClose, onSubmit }) {
  const [form, setForm] = useState({ sessionId: sessions[0]?.id || '', kategori: reasons[0], alasan: '', bukti: null, namaFile: '' });
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [isImageFile, setIsImageFile] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    if (!isImage && file.type !== 'application/pdf') {
      setError('Lampiran harus berupa gambar atau dokumen PDF.');
      return;
    }
    if (!isImage && file.size > 4 * 1024 * 1024) {
      setError('Ukuran lampiran PDF maksimal 4 MB.');
      return;
    }
    setError('');
    setCompressing(isImage);
    try {
      const processedFile = isImage ? await compressImage(file) : file;
      if (processedFile.size > 4 * 1024 * 1024) {
        setError('Ukuran lampiran maksimal 4 MB setelah optimasi.');
        return;
      }
      const bukti = await readFileAsDataUrl(processedFile);
      setForm((current) => ({ ...current, bukti, namaFile: processedFile.name }));
      setFileSizeBytes(processedFile.size);
      setIsImageFile(isImage);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setCompressing(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.sessionId || !form.alasan.trim() || !form.bukti) {
      setError('Pilih sesi, isi alasan, dan lampirkan bukti pendukung.');
      return;
    }
    setSubmitting(true);
    setError('');
    let completedStatus = '';
    try {
      const result = await onSubmit({ ...form, alasan: form.alasan.trim(), submittedAt: Date.now() });
      if (!result?.status || result.status === 'error') {
        setError(result?.message || 'Pengajuan belum dapat disimpan.');
        return;
      }
      completedStatus = result.status;
    } catch (reason) {
      setError(reason.message || 'Pengajuan belum dapat disimpan.');
    } finally {
      setSubmitting(false);
    }
    if (completedStatus) onClose(completedStatus);
  };

  return (
    <div role="presentation" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="leave-title" className="my-auto w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-700"><HeartPulse size={20} /></div><div><h2 id="leave-title" className="font-extrabold text-slate-900">Pengajuan Izin / Sakit</h2><p className="mt-1 text-sm text-slate-500">Pengajuan tercatat sebagai izin resmi untuk evaluasi kehadiran.</p></div></div><button className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Tutup form" onClick={() => onClose()}><X size={19} /></button></div>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm font-bold text-slate-700">Sesi kegiatan<select required className="field mt-1.5" value={form.sessionId} onChange={(event) => setForm({ ...form, sessionId: event.target.value })}><option value="">Pilih sesi kegiatan</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.judul} · deadline {new Date(session.deadline).toLocaleString('id-ID')}</option>)}</select></label>
          <label className="block text-sm font-bold text-slate-700">Kategori ketidakhadiran<select className="field mt-1.5" value={form.kategori} onChange={(event) => setForm({ ...form, kategori: event.target.value })}>{reasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label>
          <label className="block text-sm font-bold text-slate-700">Alasan singkat<textarea required maxLength={500} className="field mt-1.5 min-h-24 resize-y" placeholder="Jelaskan alasan tidak dapat mengikuti kegiatan" value={form.alasan} onChange={(event) => setForm({ ...form, alasan: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Lampiran bukti <span className="font-medium text-slate-400">(gambar atau PDF, foto dikompres otomatis)</span>
            <span className="mt-1.5 flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"><Upload size={17} className="text-sky-700" />{form.namaFile || 'Pilih surat dokter, jadwal kuliah, atau bukti lain'}<input required={!form.bukti} type="file" accept="image/*,application/pdf" className="sr-only" onChange={selectFile} disabled={compressing} /></span>
          </label>
          {compressing && <p role="status" className="flex items-center gap-2 text-xs font-semibold text-sky-700"><LoaderCircle size={15} className="animate-spin" />Mengoptimalkan ukuran foto...</p>}
          {!compressing && form.bukti && isImageFile && <img src={form.bukti} alt="Pratinjau lampiran bukti" className="max-h-40 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain" />}
          {!compressing && form.namaFile && <p className="flex items-center gap-2 text-xs font-semibold text-emerald-700"><FileText size={15} />{isImageFile ? `Foto siap (${formatFileSize(fileSizeBytes)}) · ${form.namaFile}` : `${form.namaFile} (${formatFileSize(fileSizeBytes)}) siap dilampirkan.`}</p>}
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <div className="grid grid-cols-2 gap-2 pt-1"><button type="button" className="btn ghost" onClick={() => onClose()}>Batal</button><button className="btn primary" disabled={submitting || compressing}>{submitting ? 'Menyimpan…' : 'Kirim Pengajuan'}</button></div>
        </form>
      </section>
    </div>
  );
}
