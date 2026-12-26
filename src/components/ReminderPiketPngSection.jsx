import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clipboard, Download, ImagePlus, Send } from 'lucide-react';
import AdminAccessNotice from './AdminAccessNotice';
import { useLogbook } from '../context/AuthContext';
import {
  bisaAksesReminderAdmin,
  formatTeksBroadcastPiket,
  getDetailJadwalReminder,
  getTanggalOperasionalTerdekat,
  HARI_PIKET_OPERASIONAL,
  isHariOperasionalPiket,
  ORG_CONFIG,
  SESI_PIKET_OPTIONS,
  SEKRETARIAT_CONFIG,
} from '../data/initialData';

const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEKDAY_OPTIONS = HARI_PIKET_OPERASIONAL;

function toDateInputValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getWeekday(dateValue) {
  return WEEKDAYS[new Date(`${dateValue}T12:00:00`).getDay()];
}

function nextWeekdayDate(weekday) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  const difference = (WEEKDAYS.indexOf(weekday) - date.getDay() + 7) % 7;
  date.setDate(date.getDate() + difference);
  return toDateInputValue(date);
}

function formatDate(dateValue) {
  return new Date(`${dateValue}T12:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function roundedRect(context, x, y, width, height, radius, fill, stroke) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.stroke();
  }
}

function drawFallbackBuilding(context, x, y, size) {
  context.save();
  context.strokeStyle = '#38BDF8';
  context.lineWidth = 5;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(x + 14, y + size - 13);
  context.lineTo(x + size - 14, y + size - 13);
  context.moveTo(x + 20, y + size - 18);
  context.lineTo(x + 20, y + 34);
  context.moveTo(x + size / 2, y + size - 18);
  context.lineTo(x + size / 2, y + 34);
  context.moveTo(x + size - 20, y + size - 18);
  context.lineTo(x + size - 20, y + 34);
  context.moveTo(x + 12, y + 29);
  context.lineTo(x + size / 2, y + 11);
  context.lineTo(x + size - 12, y + 29);
  context.stroke();
  context.restore();
}

function drawLogoSlot(context, image, x, y, size) {
  roundedRect(context, x, y, size, size, 17, '#1E293B', '#334155');
  if (image) {
    const scale = Math.min((size - 16) / image.width, (size - 16) / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, x + (size - width) / 2, y + (size - height) / 2, width, height);
  } else {
    drawFallbackBuilding(context, x + 12, y + 12, size - 24);
  }
}

function drawWrappedText(context, value, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(value).split(/\s+/);
  let line = '';
  let lineCount = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > maxWidth && line) {
      context.fillText(line, x, y);
      lineCount += 1;
      if (lineCount >= maxLines) return;
      line = word;
      y += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line && lineCount < maxLines) context.fillText(line, x, y);
}

function drawPoster(canvas, { day, date, session, note, people, logos }) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas tidak dapat digunakan untuk membuat poster PNG.');

  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#0F172A');
  gradient.addColorStop(1, '#1E3A8A');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(125, 211, 252, 0.07)';
  context.beginPath();
  context.arc(1040, 50, 230, 0, Math.PI * 2);
  context.fill();

  drawLogoSlot(context, logos.himesbang, 60, 54, 82);
  drawLogoSlot(context, logos.unsoed, 153, 54, 72);
  drawLogoSlot(context, logos.kabinet, 236, 54, 72);

  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#FFFFFF';
  context.font = '800 34px Arial, sans-serif';
  context.fillText(`${ORG_CONFIG.singkatan} FEB UNSOED`, 330, 93);
  context.fillStyle = '#BAE6FD';
  context.font = '600 19px Arial, sans-serif';
  context.fillText('Himpunan Mahasiswa Ilmu Ekonomi dan Studi Pembangunan', 330, 126, 680);
  context.fillStyle = '#CBD5E1';
  context.font = '500 16px Arial, sans-serif';
  context.fillText(`${ORG_CONFIG.fakultas} · ${ORG_CONFIG.universitas}`, 330, 153, 680);

  context.fillStyle = '#7DD3FC';
  context.font = '700 17px Arial, sans-serif';
  context.fillText('PENGUMUMAN RESMI', 62, 215);
  context.fillStyle = '#FFFFFF';
  context.font = '800 43px Arial, sans-serif';
  context.fillText('REMINDER PIKET', 60, 268);
  context.font = '700 24px Arial, sans-serif';
  context.fillStyle = '#E2E8F0';
  context.fillText('SEKRETARIAT HIMESBANG', 62, 304);

  roundedRect(context, 60, 331, 338, 58, 18, '#1D4ED8');
  context.fillStyle = '#FFFFFF';
  context.font = '800 21px Arial, sans-serif';
  context.fillText(`${day.toLocaleUpperCase('id-ID')} · ${date}`, 82, 367, 294);
  roundedRect(context, 414, 331, 606, 58, 18, '#0C4A6E');
  context.fillStyle = '#E0F2FE';
  context.font = '700 18px Arial, sans-serif';
  context.fillText(`${session.label} · ${session.rentangJam}`, 438, 367, 560);
  context.fillStyle = '#CBD5E1';
  context.font = '600 16px Arial, sans-serif';
  context.fillText(`Lokasi: ${SEKRETARIAT_CONFIG.namaLokasi}`, 64, 416, 950);

  roundedRect(context, 48, 443, 984, 600, 24, '#FFFFFF');
  roundedRect(context, 48, 443, 984, 74, 24, '#E2E8F0');
  context.fillStyle = '#0F172A';
  context.font = '800 23px Arial, sans-serif';
  context.fillText('DAFTAR PENGURUS BERTUGAS', 78, 489);

  if (!people.length) {
    context.fillStyle = '#64748B';
    context.font = '600 21px Arial, sans-serif';
    context.fillText('Belum ada pengurus terjadwal untuk hari ini.', 78, 570);
  } else {
    const rowHeight = Math.min(60, 500 / people.length);
    people.forEach((person, index) => {
      const top = 526 + index * rowHeight;
      if (index % 2 === 0) roundedRect(context, 64, top, 952, rowHeight, 12, '#F8FAFC');
      context.fillStyle = '#1E3A8A';
      context.font = '800 19px Arial, sans-serif';
      context.fillText(`${String(person.no).padStart(2, '0')}.`, 80, top + rowHeight / 2 + 7);
      context.fillStyle = '#0F172A';
      context.font = '700 19px Arial, sans-serif';
      context.fillText(person.nama, 142, top + rowHeight / 2 + 7, 485);
      context.fillStyle = '#64748B';
      context.font = '500 15px Arial, sans-serif';
      context.fillText(person.divisi, 142, top + rowHeight / 2 + 25, 485);
      roundedRect(context, 735, top + (rowHeight - 36) / 2, 258, 36, 12, '#E0F2FE');
      context.fillStyle = '#075985';
      context.font = '700 15px Arial, sans-serif';
      context.textAlign = 'center';
      context.fillText(person.slotJam, 864, top + rowHeight / 2 + 5, 230);
      context.textAlign = 'left';
    });
  }

  roundedRect(context, 48, 1064, 984, 174, 24, '#1E293B', '#475569');
  context.fillStyle = '#7DD3FC';
  context.font = '800 17px Arial, sans-serif';
  context.fillText('CATATAN SEKUM', 76, 1104);
  context.fillStyle = '#FFFFFF';
  context.font = '500 19px Arial, sans-serif';
  drawWrappedText(context, note.trim() || 'Mohon hadir tepat waktu dan mengisi absen piket sesuai jadwal.', 76, 1140, 920, 28, 3);
  context.fillStyle = '#CBD5E1';
  context.font = '500 14px Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText('HIMESBANG FEB Unsoed · Bersama menjaga sekretariat tetap produktif', 540, 1300);
  context.textAlign = 'left';
}

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gambar PNG tidak dapat dibuat dari poster.'));
    }, 'image/png');
  });
}

async function copyPngToClipboard(blob) {
  if (!navigator.clipboard?.write || !window.ClipboardItem) {
    throw new Error('Browser tidak mendukung salin gambar. Gunakan tombol Unduh PNG.');
  }
  await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
}

export default function ReminderPiketPngSection() {
  const { user } = useLogbook();
  if (!bisaAksesReminderAdmin(user)) {
    return <AdminAccessNotice message="Fitur Reminder Piket hanya dapat diakses oleh Admin." />;
  }
  return <ReminderPiketAdminContent />;
}

function ReminderPiketAdminContent() {
  const canvasRef = useRef(null);
  const [date, setDate] = useState(() => getTanggalOperasionalTerdekat());
  const [dayChoice, setDayChoice] = useState('NEXT_WORKDAY');
  const [sessionId, setSessionId] = useState('FULL');
  const [note, setNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dateValidationError, setDateValidationError] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [scheduleVersion, setScheduleVersion] = useState(0);
  const [logos, setLogos] = useState({ himesbang: null, unsoed: null, kabinet: null });
  const day = getWeekday(date);
  const selectedSession = SESI_PIKET_OPTIONS.find((option) => option.id === sessionId) || SESI_PIKET_OPTIONS[0];
  const people = useMemo(() => getDetailJadwalReminder(day), [day, scheduleVersion]);
  const dateLabel = formatDate(date);
  const broadcastText = useMemo(() => formatTeksBroadcastPiket({
    hari: day,
    tanggalFormatted: dateLabel,
    sesiLabel: selectedSession.label,
    rentangJam: selectedSession.rentangJam,
    daftarPetugas: people,
    catatanSekum: note,
  }), [day, dateLabel, selectedSession, people, note]);
  const fileName = `reminder-piket-himesbang-${day.toLocaleLowerCase('id-ID')}.png`;

  useEffect(() => {
    let active = true;
    Promise.all([
      loadImage('/logo-himesbang.png'),
      loadImage('/logo-unsoed.png'),
      loadImage('/logo-kabinet.png'),
    ]).then(([himesbang, unsoed, kabinet]) => {
      if (active) setLogos({ himesbang, unsoed, kabinet });
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const refreshSchedule = () => setScheduleVersion((version) => version + 1);
    window.addEventListener('piket-status-updated', refreshSchedule);
    window.addEventListener('storage', refreshSchedule);
    return () => {
      window.removeEventListener('piket-status-updated', refreshSchedule);
      window.removeEventListener('storage', refreshSchedule);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      drawPoster(canvas, {
        day,
        date: dateLabel,
        session: selectedSession,
        note,
        people,
        logos,
      });
      setPreviewUrl(canvas.toDataURL('image/png'));
      setError('');
    } catch (reason) {
      setError(reason.message || 'Poster reminder tidak dapat dibuat.');
    }
  }, [day, dateLabel, selectedSession, note, people, logos]);

  const changeDayChoice = (value) => {
    setDayChoice(value);
    setDate(value === 'NEXT_WORKDAY' ? getTanggalOperasionalTerdekat() : nextWeekdayDate(value));
    setDateValidationError('');
  };

  const changeDate = (value) => {
    if (!value || Number.isNaN(new Date(`${value}T12:00:00`).getTime())) return;
    if (!isHariOperasionalPiket(value)) {
      setDateValidationError('Reminder piket hanya dapat dibuat untuk hari Senin sampai Jumat.');
      return;
    }
    setDate(value);
    setDayChoice(getWeekday(value));
    setDateValidationError('');
  };

  const downloadPng = async () => {
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setMessage('Poster PNG berhasil diunduh.');
      setError('');
    } catch (reason) {
      setError(reason.message || 'Poster PNG gagal diunduh.');
    }
  };

  const copyImage = async () => {
    try {
      await copyPngToClipboard(await canvasToBlob(canvasRef.current));
      setMessage('Gambar PNG berhasil disalin. Tempelkan langsung di WhatsApp.');
      setError('');
    } catch (reason) {
      setError(reason.message || 'Gambar PNG gagal disalin.');
    }
  };

  const shareReminder = async () => {
    setMessage('');
    setError('');
    setWhatsappUrl('');
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const file = new File([blob], fileName, { type: 'image/png' });
      const shareData = { files: [file], title: 'Reminder Piket HIMESBANG FEB Unsoed', text: broadcastText };
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share(shareData);
        setMessage('Poster dan pengantar berhasil dibagikan.');
        return;
      }

      await copyPngToClipboard(blob);
      const url = `https://wa.me/?text=${encodeURIComponent(broadcastText)}`;
      setWhatsappUrl(url);
      window.open(url, '_blank', 'noopener,noreferrer');
      setMessage('Poster disalin ke clipboard. Tempelkan gambar di grup WhatsApp, lalu kirim pengantar yang sudah disiapkan.');
    } catch (reason) {
      setError(reason.name === 'AbortError'
        ? 'Proses berbagi dibatalkan.'
        : reason.message || 'Poster gagal dibagikan.');
    }
  };

  return (
    <section className="card space-y-5">
      <header className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1E3A8A]"><ImagePlus size={19} /></div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Siap kirim ke Grup Kabinet</p>
          <h2 className="font-extrabold text-slate-900">Reminder Piket PNG</h2>
          <p className="text-sm text-slate-500">Buat poster jadwal dengan roster aktif, rekomendasi slot KSM, dan catatan Sekum.</p>
        </div>
      </header>

      <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-bold text-slate-700">Hari piket
            <select className="field mt-1.5" value={dayChoice} onChange={(event) => changeDayChoice(event.target.value)}>
              <option value="NEXT_WORKDAY">Hari kerja terdekat ({getWeekday(date)})</option>
              {WEEKDAY_OPTIONS.map((weekday) => <option key={weekday} value={weekday}>{weekday}</option>)}
            </select>
          </label>
          <label className="text-sm font-bold text-slate-700">Tanggal pelaksanaan
            <input type="date" className="field mt-1.5" value={date} onChange={(event) => changeDate(event.target.value)} />
          </label>
          <label className="text-sm font-bold text-slate-700">Sesi piket
            <select className="field mt-1.5" value={sessionId} onChange={(event) => setSessionId(event.target.value)}>
              {SESI_PIKET_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label} · {option.rentangJam}</option>)}
            </select>
          </label>
          <div className="flex items-end">
            <p className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-sky-100 bg-sky-50 px-3 text-xs font-semibold text-sky-900"><CalendarDays size={16} />{day}, {dateLabel}</p>
          </div>
        </div>
        {dateValidationError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{dateValidationError}</p>}

        <label className="block text-sm font-bold text-slate-700">Catatan tambahan dari Sekum
          <textarea className="field mt-1.5 min-h-20 resize-y" maxLength={240} placeholder="Contoh: Mohon konfirmasi jika berhalangan hadir." value={note} onChange={(event) => setNote(event.target.value)} />
        </label>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(260px,.7fr)]">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
            {previewUrl
              ? <img src={previewUrl} alt={`Preview reminder piket ${day} ${dateLabel}`} className="mx-auto h-auto max-h-[720px] w-full rounded-xl object-contain" />
              : <p className="grid min-h-64 place-items-center text-sm text-slate-500">Menyiapkan poster…</p>}
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-extrabold text-slate-900">Pengantar WhatsApp</p>
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">{broadcastText}</pre>
            </div>
            <button type="button" className="btn primary w-full" onClick={shareReminder}><Send size={16} />Kirim Langsung ke Grup Kabinet</button>
            <button type="button" className="btn border border-[#1E3A8A] bg-white text-[#1E3A8A] hover:bg-blue-50 w-full" onClick={copyImage}><Clipboard size={16} />Salin Gambar PNG</button>
            <button type="button" className="btn ghost w-full" onClick={downloadPng}><Download size={16} />Unduh PNG</button>
            {whatsappUrl && <a className="block text-center text-sm font-bold text-sky-700 underline" href={whatsappUrl} target="_blank" rel="noreferrer">Buka WhatsApp dengan teks pengantar</a>}
            {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message}</p>}
            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
          </div>
        </div>
        <canvas ref={canvasRef} width={1080} height={1350} className="hidden" aria-hidden="true" />
      </>
    </section>
  );
}
