import { useState } from 'react';
import { BookOpen, ChevronDown, CircleHelp, ClipboardList, FileText, MapPin, RotateCcw, ShieldCheck } from 'lucide-react';
import ScrollReveal from '../components/ScrollReveal';

const checklist = [
  'Login menggunakan akun yang diberikan Sekretaris Umum / Personalia.',
  'Instal Sistem Informasi HIMESBANG ke layar utama HP (PWA / Add to Home Screen).',
  'Cek jadwal piket mingguan (Sesi 1 Pagi, Sesi 2 Siang, atau Sesi 3 Sore).',
  'Pahami aturan presensi piket GPS radius 10 meter di Sekretariat HIMESBANG & dokumentasi foto.',
  'Isi logbook setiap selesai melaksanakan program kerja atau kegiatan bidang.',
];
const workflows = [
  { title: 'Cara Presensi Piket (Masuk & Pulang)', Icon: MapPin, body: 'Presensi dilakukan di radius 10 meter dari Sekretariat HIMESBANG FEB Unsoed. Aktifkan GPS/Lokasi pada browser dan ambil foto bukti saat masuk maupun pulang. Tombol pulang tersedia setelah durasi piket minimum terpenuhi.' },
  { title: 'Cara Mengisi Logbook Kegiatan', Icon: ClipboardList, body: 'Pilih sesi kegiatan yang masih aktif, isi judul kegiatan dan tanggal sesuai sesi, tambahkan deskripsi atau catatan, lalu lampirkan dokumentasi menggunakan kamera pada halaman Logbook.' },
  { title: 'Cara Mengajukan Izin / Sakit', Icon: ShieldCheck, body: 'Tekan tombol “Ajukan Izin / Sakit” di Logbook atau “Form Izin Piket” pada halaman Absen Piket. Pilih sesi, sampaikan alasan, dan lampirkan bukti jika diperlukan; pengajuan menunggu verifikasi.' },
  { title: 'Akses Arsip Notulensi & SOP', Icon: FileText, body: 'Buka menu Arsip & SOP untuk mencari dokumen berdasarkan judul, kategori, atau bidang. Gunakan Buka Dokumen untuk membuka tautan sumber, atau Salin Link untuk membagikannya.' },
];
const faqs = [
  { question: 'Kenapa tombol Masuk/Pulang Piket terkunci atau radius terbaca jauh?', answer: 'Keluar sebentar ke area terbuka di depan sekre, aktifkan Akurasi Tinggi GPS, lalu muat ulang lokasi. Pastikan jarak berada dalam radius yang ditetapkan.' },
  { question: 'Kenapa kamera atau lokasi diblokir di browser?', answer: 'Izinkan akses Lokasi & Kamera melalui ikon gembok di samping alamat URL portal-himesbang.vercel.app, lalu muat ulang halaman.' },
  { question: 'Bagaimana cara menginstal portal ini menjadi aplikasi di HP Android / iPhone?', answer: 'Di Chrome Android, pilih menu lalu Instal Aplikasi atau Tambahkan ke layar utama. Di Safari iPhone, pilih Bagikan → Tambah ke Layar Utama.' },
  { question: 'Siapa yang dihubungi jika lupa kata sandi atau jadwal piket bentrok kuliah?', answer: 'Hubungi Personalia atau Sekretaris Umum untuk bantuan akun dan koordinasi jadwal piket.' },
];

const CHECKLIST_KEY = 'himesbang-pengurus-onboarding-v1';
const readChecklist = () => {
  try {
    const value = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || '[]');
    return Array.isArray(value)
      ? [...new Set(value.filter((index) => Number.isInteger(index) && index >= 0 && index < checklist.length))].sort()
      : [];
  } catch (error) {
    console.error('Gagal membaca checklist orientasi:', error);
    return [];
  }
};

export default function PanduanPengurusPage() {
  const [checked, setChecked] = useState(readChecklist);
  const [openFaq, setOpenFaq] = useState(-1);
  const updateChecklist = (next) => {
    setChecked(next);
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(next));
    } catch (error) {
      console.error('Gagal menyimpan checklist orientasi:', error);
    }
  };
  const progress = Math.round((checked.length / checklist.length) * 100);

  return (
    <div className="space-y-5">
      <ScrollReveal direction="fade" duration={400}>
        <header className="card bg-[#0F172A] text-white"><p className="text-xs font-bold uppercase tracking-[.12em] text-blue-200">Pusat bantuan HIMESBANG</p><h2 className="mt-1 text-2xl font-extrabold">Panduan Pengurus Baru</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-blue-100">Mulai dari langkah orientasi, pahami alur kerja, dan temukan solusi kendala umum dengan cepat.</p></header>
      </ScrollReveal>

      <ScrollReveal>
        <section className="card space-y-4">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Langkah pertama</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">Checklist orientasi</h3></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-900">{checked.length}/{checklist.length} · {progress}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-800 transition-all" style={{ width: `${progress}%` }} /></div>
          <ul className="space-y-2">{checklist.map((item, index) => {
            const isChecked = checked.includes(index);
            return <li key={item}><label className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${isChecked ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}><input className="mt-1 size-4 accent-blue-900" type="checkbox" checked={isChecked} onChange={() => updateChecklist(isChecked ? checked.filter((entry) => entry !== index) : [...checked, index].sort())} /><span className={`text-sm leading-6 ${isChecked ? 'text-emerald-900' : 'text-slate-700'}`}>{item}</span></label></li>;
          })}</ul>
          {checked.length > 0 && <button className="btn ghost !min-h-10 !px-3 text-xs" onClick={() => updateChecklist([])}><RotateCcw size={14} />Reset Checklist</button>}
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="space-y-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Alur kerja</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">Panduan praktis</h3></div><div className="grid gap-3 md:grid-cols-2">
          {workflows.map(({ title, Icon, body }, index) => <ScrollReveal key={title} delay={index * 70}><article className="card h-full"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1E3A8A]"><Icon size={19} /></div><h4 className="font-extrabold text-slate-900">{title}</h4></div><p className="mt-3 text-sm leading-6 text-slate-600">{body}</p></article></ScrollReveal>)}
        </div></section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="card space-y-3">
          <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-900"><CircleHelp size={20} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Bantuan</p><h3 className="font-extrabold text-slate-900">Tanya Jawab & Kendala Umum</h3></div></div>
          {faqs.map((faq, index) => <div key={faq.question} className="overflow-hidden rounded-xl border border-slate-200"><button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold text-slate-800" aria-expanded={openFaq === index} onClick={() => setOpenFaq(openFaq === index ? -1 : index)}>{faq.question}<ChevronDown size={17} className={`shrink-0 transition-transform ${openFaq === index ? 'rotate-180' : ''}`} /></button>{openFaq === index && <p className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">{faq.answer}</p>}</div>)}
        </section>
      </ScrollReveal>
    </div>
  );
}
