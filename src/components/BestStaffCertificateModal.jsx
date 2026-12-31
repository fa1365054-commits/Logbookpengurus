import { useEffect, useMemo, useState } from 'react';
import { Award, Download, FileImage, FileText, X } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import { certificateDateParts, downloadCertificatePdf, downloadCertificatePng, renderCertificateCanvas } from '../utils/certificateGenerator';

const romanMonths = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export default function BestStaffCertificateModal({ candidate, period, awardCategory, onClose }) {
  const { certificates, issueCertificate } = useLogbook();
  const [namaSekum, setNamaSekum] = useState('Sekretaris Umum HIMESBANG');
  const [namaPersonalia, setNamaPersonalia] = useState('Kepala Bidang Personalia');
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const category = awardCategory || candidate.judulPenghargaan || 'BEST STAFF OF THE MONTH';
  const existing = certificates.find((certificate) => certificate.period === period
    && certificate.memberId === candidate.id
    && (certificate.judulPenghargaan || 'BEST STAFF OF THE MONTH') === category);
  const dateParts = certificateDateParts(period);
  const certificateCode = category.includes('KABID') ? 'BK' : 'BS';
  const previewCertificate = useMemo(() => ({
    ...candidate,
    judulPenghargaan: category,
    ...dateParts,
    nomor: existing?.nomor || `${String(certificates.length + 1).padStart(3, '0')}/SERT-${certificateCode}/HIMESBANG/${romanMonths[Number(period.split('-')[1])]}/${period.slice(0, 4)}`,
    namaSekum: existing?.signatories?.namaSekum || namaSekum,
    namaPersonalia: existing?.signatories?.namaPersonalia || namaPersonalia,
  }), [candidate, category, certificateCode, dateParts, existing, certificates.length, period, namaSekum, namaPersonalia]);

  useEffect(() => {
    try {
      const canvas = renderCertificateCanvas(previewCertificate);
      setPreviewUrl(canvas.toDataURL('image/png'));
      setError('');
    } catch (reason) {
      setError(reason.message || 'Pratinjau sertifikat tidak dapat dibuat.');
    }
  }, [previewCertificate]);

  const download = async (format) => {
    setDownloading(true);
    setError('');
    try {
      const result = issueCertificate(candidate, period, { namaSekum, namaPersonalia }, category);
      if (result.error) {
        setError(result.error);
        return;
      }
      const issued = {
        ...result.certificate,
        ...certificateDateParts(period),
        namaSekum: result.certificate.signatories?.namaSekum || namaSekum,
        namaPersonalia: result.certificate.signatories?.namaPersonalia || namaPersonalia,
      };
      const canvas = renderCertificateCanvas(issued);
      if (format === 'pdf') await downloadCertificatePdf(canvas, issued.nomor, category);
      else downloadCertificatePng(canvas, issued.nomor, category);
    } catch (reason) {
      setError(reason.message || 'Sertifikat gagal diunduh.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div role="presentation" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="certificate-title" className="my-auto max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700"><Award size={21} /></div><div><h2 id="certificate-title" className="font-extrabold text-slate-900">Sertifikat {category === 'BEST KABID OF THE MONTH' ? 'Best Kabid' : 'Best Staff'} of the Month</h2><p className="mt-1 text-sm text-slate-500">{candidate.nama} · {dateParts.namaBulan} {dateParts.tahun}</p></div></div><button aria-label="Tutup pratinjau" className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" onClick={onClose}><X size={19} /></button></div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">{previewUrl ? <img src={previewUrl} alt={`Pratinjau sertifikat ${candidate.nama}`} className="w-full" /> : <div className="grid min-h-48 place-items-center text-sm text-slate-500">Membuat pratinjau sertifikat…</div>}</div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="block text-xs font-bold text-slate-600">Nama penandatangan Sekretaris Umum<input className="field mt-1.5" value={namaSekum} onChange={(event) => setNamaSekum(event.target.value)} disabled={Boolean(existing)} /></label>
          <label className="block text-xs font-bold text-slate-600">Nama penandatangan Personalia<input className="field mt-1.5" value={namaPersonalia} onChange={(event) => setNamaPersonalia(event.target.value)} disabled={Boolean(existing)} /></label>
        </div>
        <p className="mt-3 text-xs text-slate-500">Nomor sertifikat: <b className="text-slate-700">{previewCertificate.nomor}</b>. Satu sertifikat per kategori penghargaan diterbitkan untuk setiap bulan.</p>
        {error && <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          <button className="btn ghost" onClick={() => download('png')} disabled={downloading}><FileImage size={17} />{downloading ? 'Menyiapkan…' : 'Download PNG'}</button>
          <button className="btn primary" onClick={() => download('pdf')} disabled={downloading}><FileText size={17} /><Download size={16} />{downloading ? 'Menyiapkan…' : 'Download PDF'}</button>
        </div>
      </section>
    </div>
  );
}
