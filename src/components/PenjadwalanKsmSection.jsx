import { useMemo, useState } from 'react';
import { CalendarRange, Download, FileUp, LoaderCircle, Sparkles, Trash2 } from 'lucide-react';
import AdminAccessNotice from './AdminAccessNotice';
import { useLogbook } from '../context/AuthContext';
import {
  HARI_PIKET_OPERASIONAL, KSM_DATA_STORAGE_KEY, bisaAksesAdmin, cariSlotKosongMin2Jam,
  generateJadwalPiketOtomatis, parseTeksKsmSIAKAD,
} from '../data/initialData';
import { compressImage, formatFileSize } from '../lib/imageCompressor';
import { exportRowsToCsv } from '../utils/exportCsv';

const WORKDAYS = HARI_PIKET_OPERASIONAL;
const normalizeName = (value) => String(value || '').trim().toLocaleLowerCase('id-ID');

function readKsmRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KSM_DATA_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fileAsData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = () => reject(new Error('File KSM tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
}

export default function PenjadwalanKsmSection() {
  const { user } = useLogbook();
  if (!bisaAksesAdmin(user)) {
    return <AdminAccessNotice message="Penjadwalan Piket Berbasis KSM hanya dapat diakses oleh Admin." />;
  }
  return <PenjadwalanKsmAdminContent />;
}

function PenjadwalanKsmAdminContent() {
  const {
    piketAllMembers, jadwalPiket, replacePiketSchedule, storageError,
  } = useLogbook();
  const [ksmRecords, setKsmRecords] = useState(readKsmRecords);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [rawText, setRawText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [compressing, setCompressing] = useState(false);
  const [geminiConsent, setGeminiConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [generated, setGenerated] = useState(null);
  const [message, setMessage] = useState('');
  const selectedMember = piketAllMembers.find((member) => member.id === selectedMemberId);
  const geminiApiKey = import.meta.env.VITE_GEMINI_API_KEY;

  const previews = useMemo(() => ksmRecords.map((record) => ({
    ...record,
    freeSlots: Object.fromEntries(WORKDAYS.map((day) => [
      day,
      cariSlotKosongMin2Jam((record.jadwalKuliah || []).filter((item) => item.hari === day)),
    ])),
  })), [ksmRecords]);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0] || null;
    setSelectedFile(null);
    setMessage('');
    if (!file) return;
    if (/\.(txt|csv)$/i.test(file.name)) {
      setSelectedFile(file);
      try {
        setRawText(await file.text());
        setMessage('Teks KSM dimuat. Periksa hasil ekstraksi sebelum menyimpan.');
      } catch (error) {
        setMessage(error.message || 'File teks KSM gagal dibaca.');
      }
      return;
    }
    const isImage = file.type.startsWith('image/');
    setCompressing(isImage);
    try {
      const processedFile = isImage ? await compressImage(file) : file;
      setSelectedFile(processedFile);
      const sizeInfo = isImage ? ` Foto siap (${formatFileSize(processedFile.size)}).` : '';
      setMessage(geminiApiKey
        ? `Untuk mengekstrak PDF/gambar, setujui pengiriman file ke Google Gemini lalu tekan Ekstrak.${sizeInfo}`
        : `PDF/gambar dipilih. Tempel teks jadwal SIAKAD di bawah untuk parsing lokal.${sizeInfo}`);
    } catch (error) {
      setMessage(error.message || 'Gambar KSM gagal dioptimalkan.');
    } finally {
      setCompressing(false);
    }
  };

  const extractWithGemini = async () => {
    if (!selectedFile || !geminiApiKey || !geminiConsent) return;
    setBusy(true);
    setMessage('');
    try {
      const base64Data = await fileAsData(selectedFile);
      const mimeType = selectedFile.type || (selectedFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiApiKey },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: 'Extract every class schedule from this KSM. Return only JSON array: [{"hari":"Senin","jamMulai":"08:00","jamSelesai":"10:00","mataKuliah":"..."}]. Use weekdays Senin through Jumat, 24-hour time, and do not infer missing values.' },
              { inlineData: { mimeType, data: base64Data } },
            ],
          }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message || 'Ekstraksi Gemini gagal.');
      const modelText = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
      if (!modelText) throw new Error('Gemini tidak mengembalikan jadwal yang dapat dibaca.');
      const parsed = JSON.parse(modelText.replace(/^```(?:json)?\s*|\s*```$/gm, '').trim());
      if (!Array.isArray(parsed)) throw new Error('Hasil ekstraksi tidak berbentuk daftar jadwal.');
      const lines = parsed.map((item) => `${item.hari || ''} ${item.jamMulai || ''} - ${item.jamSelesai || ''} ${item.mataKuliah || ''}`);
      setRawText(lines.join('\n'));
      setMessage('Jadwal berhasil diekstrak. Tinjau teksnya sebelum menyimpan.');
    } catch (error) {
      setMessage(error.message || 'File KSM gagal diekstrak. Anda dapat menempel teks SIAKAD secara manual.');
    } finally {
      setBusy(false);
    }
  };

  const saveKsm = () => {
    if (!selectedMember) {
      setMessage('Pilih nama pengurus aktif terlebih dahulu.');
      return;
    }
    const jadwalKuliah = parseTeksKsmSIAKAD(rawText);
    if (!jadwalKuliah.length) {
      setMessage('Tidak ada jadwal kuliah yang dikenali. Pastikan hari dan rentang jam ditulis dengan jelas.');
      return;
    }
    const record = {
      id: selectedMember.id,
      memberId: selectedMember.id,
      nama: selectedMember.nama,
      divisi: selectedMember.bidang,
      bidangId: selectedMember.bidangId,
      namaFile: selectedFile?.name || '',
      jadwalKuliah,
      diperbaruiPada: new Date().toISOString(),
    };
    const nextRecords = [...ksmRecords.filter((item) => item.memberId !== record.memberId), record];
    try {
      localStorage.setItem(KSM_DATA_STORAGE_KEY, JSON.stringify(nextRecords));
      setKsmRecords(nextRecords);
      setGenerated(null);
      setMessage(`Data KSM ${record.nama} tersimpan (${jadwalKuliah.length} jadwal kuliah).`);
      window.dispatchEvent(new Event('piket-status-updated'));
    } catch (error) {
      setMessage(`Data KSM gagal disimpan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
    }
  };

  const removeKsm = (memberId) => {
    const nextRecords = ksmRecords.filter((item) => item.memberId !== memberId);
    try {
      localStorage.setItem(KSM_DATA_STORAGE_KEY, JSON.stringify(nextRecords));
      setKsmRecords(nextRecords);
      setGenerated(null);
      setMessage('Data KSM pengurus dihapus.');
      window.dispatchEvent(new Event('piket-status-updated'));
    } catch (error) {
      setMessage(`Data KSM gagal diperbarui: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
    }
  };

  const resetKsm = () => {
    try {
      localStorage.removeItem(KSM_DATA_STORAGE_KEY);
      setKsmRecords([]);
      setGenerated(null);
      setMessage('Daftar KSM lokal berhasil direset.');
      window.dispatchEvent(new Event('piket-status-updated'));
    } catch (error) {
      setMessage(`Reset KSM gagal: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
    }
  };

  const generate = () => {
    if (!ksmRecords.length) {
      setMessage('Unggah data KSM minimal satu pengurus sebelum membuat jadwal.');
      return;
    }
    setGenerated(generateJadwalPiketOtomatis(ksmRecords));
    setMessage('Rekomendasi jadwal Senin–Jumat berhasil dibuat.');
  };

  const applyGeneratedSchedule = () => {
    if (!generated) return;
    const knownMemberIds = new Set(piketAllMembers.map((member) => member.id));
    const missingMembers = Object.values(generated.jadwalPerHari).flat().filter((id) => !knownMemberIds.has(id));
    if (missingMembers.length) {
      setMessage('Jadwal tidak dapat diterapkan karena ada pengurus KSM yang tidak ditemukan pada master pengurus.');
      return;
    }
    const nextSchedule = { ...jadwalPiket };
    WORKDAYS.forEach((day) => {
      nextSchedule[day] = generated.jadwalPerHari[day] || [];
    });
    if (replacePiketSchedule(nextSchedule)) {
      window.dispatchEvent(new Event('piket-status-updated'));
      setMessage('Jadwal hasil generate diterapkan ke jadwal piket aktif.');
    } else {
      setMessage(storageError || 'Jadwal gagal diterapkan.');
    }
  };

  const downloadCsv = () => {
    if (!generated) return;
    const rows = WORKDAYS.flatMap((day) => (generated.detailPenempatan[day] || []).map((assignment) => [
      day, assignment.nama, assignment.divisi, assignment.rekomendasiJam, assignment.durasiKosongMenit,
    ]));
    exportRowsToCsv('himesbang-feb-unsoed-rekomendasi-jadwal-piket-ksm.csv',
      ['Hari', 'Nama Pengurus', 'Divisi', 'Rekomendasi Jam', 'Durasi Slot Kosong (menit)'], rows);
  };

  return (
    <section className="card space-y-5">
      <header className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><CalendarRange size={19} /></div>
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Penjadwalan berbasis KSM</p><h2 className="font-extrabold text-slate-900">Penjadwalan Piket Otomatis</h2><p className="text-sm text-slate-500">Rekomendasi jam piket tidak bentrok kuliah dan memenuhi durasi minimal 2 jam.</p></div>
      </header>

      <>
        <div className="grid gap-3 rounded-xl border border-blue-100 bg-slate-50 p-4 md:grid-cols-2">
          <label className="text-sm font-bold text-slate-700">Nama Pengurus
            <select className="field mt-1.5 min-h-11" value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)}><option value="">Pilih pengurus dari master</option>{piketAllMembers.map((member) => <option key={member.id} value={member.id}>{member.nama}</option>)}</select>
          </label>
          <label className="text-sm font-bold text-slate-700">Divisi
            <input readOnly className="field mt-1.5 min-h-11 bg-slate-100" value={selectedMember?.bidang || ''} placeholder="Terisi dari master pengurus" />
          </label>
          <label className="text-sm font-bold text-slate-700 md:col-span-2">File KSM (PDF, JPG, PNG, TXT, CSV)
            <input type="file" disabled={compressing} accept=".pdf,.jpg,.jpeg,.png,.txt,.csv,application/pdf,text/plain,text/csv,image/jpeg,image/png" className="field mt-1.5 min-h-11 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1 file:font-bold file:text-[#0F294A]" onChange={handleFileChange} />
            {compressing && <span role="status" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-700"><LoaderCircle size={14} className="animate-spin" />Mengoptimalkan ukuran foto...</span>}
            {!compressing && selectedFile && selectedFile.type.startsWith('image/') && <span className="mt-1.5 block text-xs font-semibold text-emerald-700">Foto siap ({formatFileSize(selectedFile.size)}) · {selectedFile.name}</span>}
          </label>
          {geminiApiKey && <div className="md:col-span-2">
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Ekstraksi PDF/gambar hanya berjalan setelah Anda menekan tombol dan menyetujui pengiriman file ke Google Gemini. VITE_GEMINI_API_KEY tertanam di browser; gunakan backend proxy untuk produksi.</p>
            <label className="mt-2 flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" className="mt-0.5 accent-[#0F294A]" checked={geminiConsent} onChange={(event) => setGeminiConsent(event.target.checked)} />Saya memahami file KSM akan dikirim ke Google Gemini untuk diekstrak.</label>
            <button type="button" className="btn mt-2 min-h-11 border border-blue-200 bg-white px-3 text-xs font-bold text-[#0F294A]" disabled={!selectedFile || !geminiConsent || busy || /\.(txt|csv)$/i.test(selectedFile?.name || '')} onClick={extractWithGemini}><Sparkles size={14} />{busy ? 'Mengekstrak…' : 'Ekstrak PDF/Gambar dengan Gemini Flash'}</button>
          </div>}
          <label className="text-sm font-bold text-slate-700 md:col-span-2">Tempel teks jadwal SIAKAD
            <textarea className="field mt-1.5 min-h-28 resize-y font-mono text-xs" placeholder={'Contoh:\nSenin, Matematika, 08:00 - 10:00\nSelasa, Praktikum, 13.00 - 15.00'} value={rawText} onChange={(event) => setRawText(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <button type="button" className="btn primary min-h-11" onClick={saveKsm}><FileUp size={15} />Simpan Data KSM</button>
            <button type="button" className="btn ghost min-h-11" disabled={!ksmRecords.length} onClick={resetKsm}><Trash2 size={15} />Reset Daftar KSM</button>
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-extrabold text-slate-900">Data KSM Pengurus</h3><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0F294A]">{ksmRecords.length} berkas</span></div>
          <div className="space-y-3">
            {previews.map((record) => <article key={record.memberId} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-bold text-slate-900">{record.nama}</p><span className="inline-flex rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900">{record.divisi}</span>{record.namaFile && <p className="mt-1 text-xs text-slate-500">{record.namaFile}</p>}</div><button type="button" className="btn min-h-11 border border-rose-200 bg-white px-2.5 text-xs text-rose-700 hover:bg-rose-50" onClick={() => removeKsm(record.memberId)}>Hapus</button></div>
              <div className="mt-3 flex flex-wrap gap-2">{WORKDAYS.map((day) => <span key={day} className={`rounded-lg border px-2 py-1 text-[11px] ${record.freeSlots[day].length ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-500'}`}><b>{day}</b>: {record.freeSlots[day].length ? record.freeSlots[day].map((slot) => `${slot.mulai}–${slot.selesai}`).join(', ') : '—'}</span>)}</div>
            </article>)}
            {!ksmRecords.length && <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">Belum ada data KSM yang disimpan.</p>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn bg-[#0F294A] text-white hover:bg-blue-900" disabled={!ksmRecords.length} onClick={generate}><Sparkles size={16} />Generate Jadwal Otomatis</button>
          {generated && <>
            <button type="button" className="btn border border-blue-200 bg-white text-[#0F294A] hover:bg-blue-50" onClick={applyGeneratedSchedule}>Terapkan ke Jadwal Aktif</button>
            <button type="button" className="btn ghost" onClick={downloadCsv}><Download size={16} />Unduh CSV</button>
          </>}
        </div>

        {generated && <div className="space-y-3">
          <h3 className="font-extrabold text-slate-900">Rekomendasi Jadwal Senin–Jumat</h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-[640px] w-full text-left text-sm">
              <thead className="bg-[#0F294A] text-white"><tr><th className="px-3 py-2">Hari</th><th className="px-3 py-2">Pengurus</th><th className="px-3 py-2">Divisi</th><th className="px-3 py-2">Rekomendasi jam</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{WORKDAYS.map((day) => <tr key={day}><td className="px-3 py-2 font-bold text-slate-800">{day}</td><td className="px-3 py-2">{generated.detailPenempatan[day].map((item) => item.nama).join(', ') || '—'}</td><td className="px-3 py-2">{generated.detailPenempatan[day].map((item) => item.divisi).join(', ') || '—'}</td><td className="px-3 py-2">{generated.detailPenempatan[day].map((item) => `${item.nama}: ${item.rekomendasiJam}`).join('; ') || '—'}</td></tr>)}</tbody>
            </table>
          </div>
          {generated.belumTerjadwal.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="font-bold text-amber-900">Belum dapat dijadwalkan</p>{generated.belumTerjadwal.map((member) => <p key={member.nama} className="mt-1 text-sm text-amber-800">{member.nama} · {member.alasan}</p>)}</div>}
        </div>}
      </>
      {message && <p role="status" className="text-sm font-semibold text-sky-800">{message}</p>}
      {storageError && <p role="alert" className="text-sm text-rose-700">{storageError}</p>}
    </section>
  );
}
