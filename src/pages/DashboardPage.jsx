import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Camera, CalendarCheck, Clock3, FileText, FolderOpen, HeartPulse,
  HelpCircle, MapPin, Users,
} from 'lucide-react';
import ScrollReveal from '../components/ScrollReveal';
import { useLogbook } from '../context/AuthContext';
import { getKoordinatSekretariat, HARI_PIKET, SESI_PIKET_OPTIONS } from '../data/initialData';
import { loadArsipDokumen } from '../lib/data';
import { haversineDistance } from '../utils/geoValidator';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const getNextWorkday = (date) => {
  const next = new Date(date);
  do next.setDate(next.getDate() + 1);
  while (next.getDay() === 0 || next.getDay() === 6);
  return next;
};
const initials = (name) => String(name || 'P')
  .trim()
  .split(/\s+/)
  .slice(0, 2)
  .map((word) => word.charAt(0))
  .join('')
  .toLocaleUpperCase('id-ID');
const relativeLogTime = (timestamp) => {
  const date = new Date(timestamp);
  const now = new Date();
  const dayDifference = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate())
    - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);
  const relativeDay = dayDifference === 0
    ? 'Hari ini'
    : dayDifference === 1
      ? 'Kemarin'
      : date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  const time = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
  return `${relativeDay}, ${time} WIB`;
};
const activeSessionLabel = (now) => {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const sessions = SESI_PIKET_OPTIONS.map((session) => {
    const [start, end] = session.rentangJam.split(' - ').map((value) => {
      const [hour, minute] = value.split('.').map(Number);
      return hour * 60 + minute;
    });
    return { ...session, start, end };
  });
  const active = sessions.find((session) => currentMinutes >= session.start && currentMinutes < session.end);
  const upcoming = sessions.find((session) => session.start > currentMinutes);
  const next = active || upcoming || sessions[0];
  return `${next.label.replace(' : ', ' · ')} (${next.rentangJam} WIB)${active ? ' · Aktif' : upcoming ? ' · Berikutnya' : ' · Besok'}`;
};

const statStyles = [
  { Icon: CalendarCheck, icon: 'bg-emerald-50 text-emerald-700', valueText: 'text-emerald-800' },
  { Icon: FileText, icon: 'bg-indigo-50 text-indigo-700', valueText: 'text-indigo-800' },
  { Icon: FolderOpen, icon: 'bg-blue-50 text-blue-700', valueText: 'text-blue-800' },
  { Icon: HeartPulse, icon: 'bg-rose-50 text-rose-600', valueText: 'text-rose-700' },
];

export default function DashboardPage({ onNavigate }) {
  const {
    user, logs, permohonanIzin, piketReports, piketPermissions, activePiket,
    jadwalPiket, piketAllMembers, piketRosterHariIni, piketConfig,
  } = useLogbook();
  const [now, setNow] = useState(() => new Date());
  const [archiveCount, setArchiveCount] = useState(0);
  const [archiveError, setArchiveError] = useState('');
  const [gpsState, setGpsState] = useState({ status: 'idle', distance: null, error: '' });
  const gpsWatchId = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => {
      window.clearInterval(timer);
      if (gpsWatchId.current !== null) navigator.geolocation?.clearWatch(gpsWatchId.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadArsipDokumen().then(({ documents }) => {
      if (active) setArchiveCount(documents.length);
    }).catch((error) => {
      if (active) setArchiveError(error.message || 'Jumlah arsip belum dapat dimuat.');
    });
    return () => { active = false; };
  }, []);

  const ownLogs = useMemo(() => logs
    .filter((log) => log.memberId === user.id)
    .sort((a, b) => new Date(b.waktu).getTime() - new Date(a.waktu).getTime()), [logs, user.id]);
  const ownPiketReports = useMemo(() => piketReports.filter((report) => report.memberId === user.id), [piketReports, user.id]);
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const attendanceStats = useMemo(() => {
    const userScheduleDays = new Set(HARI_PIKET.filter((day) => (jadwalPiket[day] || []).includes(user.id)));
    let scheduled = 0;
    for (let day = 1; day <= now.getDate(); day += 1) {
      const date = new Date(now.getFullYear(), now.getMonth(), day);
      if (userScheduleDays.has(DAY_NAMES[date.getDay()])) scheduled += 1;
    }
    const month = monthKey(now);
    const attended = ownPiketReports.filter((report) => (
      report.status === 'Disetujui'
      && String(report.tanggalKey || '').slice(0, 7) === month
      && String(report.tanggalKey || '') <= todayKey
    )).length;
    return {
      scheduled,
      rate: scheduled ? Math.min(100, Math.round((attended / scheduled) * 100)) : null,
    };
  }, [jadwalPiket, now, ownPiketReports, todayKey, user.id]);
  const ownLeaveCount = permohonanIzin.filter((request) => request.memberId === user.id).length
    + piketPermissions.filter((request) => request.pengurusId === user.id).length;
  const stats = [
    {
      title: 'Kehadiran Piket',
      value: attendanceStats.rate === null ? '—' : `${attendanceStats.rate}%`,
      badge: attendanceStats.rate === null ? 'Belum ada jadwal' : 'Bulan ini',
      ...statStyles[0],
    },
    {
      title: 'Logbook Kegiatan',
      value: ownLogs.length,
      badge: ownLogs.length ? 'Aktif' : 'Mulai catat',
      ...statStyles[1],
    },
    {
      title: 'Arsip & SOP',
      value: archiveCount,
      badge: 'Dokumen tersedia',
      ...statStyles[2],
      onClick: () => onNavigate('Arsip & SOP'),
    },
    {
      title: 'Status Izin',
      value: ownLeaveCount,
      badge: ownLeaveCount ? 'Tercatat' : 'Belum ada',
      ...statStyles[3],
      onClick: () => onNavigate('Absen Piket'),
    },
  ];
  const recentLogs = ownLogs.slice(0, 3);
  const nextWorkday = getNextWorkday(now);
  const tomorrowName = DAY_NAMES[nextWorkday.getDay()];
  const tomorrowRoster = (jadwalPiket[tomorrowName] || [])
    .map((memberId) => piketAllMembers.find((member) => member.id === memberId))
    .filter(Boolean);
  const userOnTomorrowRoster = tomorrowRoster.some((member) => member.id === user.id);
  const radius = Number(piketConfig.radiusMeters) || 10;
  const checkGpsRadius = () => {
    if (!navigator.geolocation) {
      setGpsState({ status: 'error', distance: null, error: 'Browser tidak mendukung GPS.' });
      return;
    }
    if (gpsWatchId.current !== null) navigator.geolocation.clearWatch(gpsWatchId.current);
    setGpsState({ status: 'loading', distance: null, error: '' });
    try {
      gpsWatchId.current = navigator.geolocation.watchPosition((position) => {
        const distance = haversineDistance({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }, getKoordinatSekretariat());
        setGpsState({ status: 'ready', distance, error: '' });
      }, (error) => {
        setGpsState({ status: 'error', distance: null, error: error.message || 'Lokasi tidak dapat diakses.' });
        if (gpsWatchId.current !== null) navigator.geolocation.clearWatch(gpsWatchId.current);
        gpsWatchId.current = null;
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    } catch (error) {
      setGpsState({ status: 'error', distance: null, error: error.message || 'GPS tidak dapat dimulai.' });
    }
  };
  const gpsWithinRadius = gpsState.status === 'ready' && gpsState.distance <= radius;
  const gpsPillClass = gpsState.status === 'ready'
    ? gpsWithinRadius
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : 'border-rose-200 bg-rose-50 text-rose-700'
    : gpsState.status === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-amber-200 bg-amber-50 text-amber-800';
  const gpsPillLabel = gpsState.status === 'loading'
    ? 'Memeriksa GPS…'
    : gpsState.status === 'ready'
      ? `${gpsWithinRadius ? 'Berada di Radius Sekre' : 'Di Luar Radius Sekre'} (${Math.round(gpsState.distance)} meter)`
      : gpsState.status === 'error'
        ? gpsState.error
        : `Cek Radius GPS · Batas ${radius} meter`;

  return (
    <div className="space-y-5">
      <ScrollReveal direction="fade" duration={400}>
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="min-w-0">
            <p className="text-lg font-bold text-slate-900">Halo, {user.nama}</p>
            <p className="mt-0.5 truncate text-sm text-slate-600">{user.jabatan || 'Pengurus'} · {user.bidang || 'Bidang belum ditentukan'} · Akun {user.aktif === false ? 'Nonaktif' : 'Aktif'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" aria-label="Buka Panduan Pengurus" title="Panduan Pengurus" className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-[#1E3A8A] shadow-sm hover:bg-blue-50" onClick={() => onNavigate('Panduan')}><HelpCircle size={19} /></button>
            <button type="button" aria-label="Buka menu Profil" title="Profil Pengurus" className="grid size-11 place-items-center rounded-full bg-[#1E3A8A] text-sm font-extrabold text-white shadow-sm" onClick={() => onNavigate('Profil')}><span aria-hidden="true">{initials(user.nama)}</span></button>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-md">
          <header className="bg-gradient-to-r from-[#0f172a] via-[#1e293b] to-[#312e81] p-4 text-white">
            <p className="text-xs font-bold uppercase tracking-[.12em] text-indigo-200">Presensi Sekretariat</p>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-lg font-extrabold">Presensi Piket Sekretariat (Piket Hari Ini)</h2>
              <span className="inline-flex w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold">{activeSessionLabel(now)}</span>
            </div>
          </header>
          <div className="space-y-3 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="font-bold text-slate-900">{piketConfig.namaSekretariat || 'Sekretariat HIMESBANG FEB Unsoed'}</p><p className="text-xs text-slate-500">{now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
              <button type="button" className={`inline-flex min-h-11 w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-left text-xs font-bold ${gpsPillClass}`} onClick={checkGpsRadius} aria-live="polite" title={gpsState.error || 'Periksa jarak GPS saat ini'}>
                <MapPin size={14} className="shrink-0" />{gpsPillLabel}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1e3a8a] px-3 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#172554]" onClick={() => onNavigate('Absen Piket')}><Camera size={17} />Presensi Masuk</button>
              <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50" onClick={() => onNavigate('Absen Piket')}><Clock3 size={17} />Presensi Pulang</button>
            </div>
            <p className="text-xs text-slate-500">{activePiket ? 'Presensi masuk Anda sedang berjalan.' : piketRosterHariIni.some((member) => member.id === user.id) ? 'Anda terdaftar pada roster hari ini.' : 'Pastikan jadwal Anda tersedia sebelum melakukan presensi.'} Validasi presensi tetap dilakukan pada halaman Absen Piket.</p>
          </div>
        </section>
      </ScrollReveal>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ title, value, badge, Icon, icon, valueText, onClick }, index) => {
          const Card = (
            <article className={`h-full rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition ${onClick ? 'cursor-pointer hover:border-blue-200 hover:shadow-md' : ''}`}>
              <div className="flex items-center justify-between gap-2"><span className={`grid size-10 place-items-center rounded-xl ${icon}`}><Icon size={19} /></span>{onClick && <ArrowRight size={15} className="text-slate-400" />}</div>
              <div className="mt-3 flex flex-wrap items-end gap-2"><p className={`text-2xl font-extrabold leading-none ${valueText}`}>{value}</p><span className="mb-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{badge}</span></div>
              <p className="mt-2 text-xs font-semibold text-slate-600">{title}</p>
            </article>
          );
          return <ScrollReveal key={title} delay={index * 70}>{onClick ? <button type="button" className="h-full w-full text-left" onClick={onClick}>{Card}</button> : Card}</ScrollReveal>;
        })}
      </section>
      {archiveError && <p role="status" className="text-xs text-amber-800">Jumlah arsip tidak dapat dimuat: {archiveError}</p>}

      <ScrollReveal>
        <section className="space-y-3">
          <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div><h2 className="text-lg font-extrabold text-slate-900">Logbook & Riwayat Pribadi</h2><p className="text-sm text-slate-500">Catat kegiatan harian & program kerja</p></div>
            <button type="button" className="hidden min-h-10 items-center gap-1 text-sm font-bold text-[#1E3A8A] hover:text-[#172554] sm:inline-flex" onClick={() => onNavigate('Logbook')}>Lihat semua logbook<ArrowRight size={15} /></button>
          </header>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#172554]" onClick={() => onNavigate('Logbook')}><FileText size={17} />+ Tambah Logbook Kegiatan</button>
            <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700" onClick={() => onNavigate('Logbook')}><HeartPulse size={17} />Ajukan Izin / Sakit</button>
          </div>
          <div className="space-y-2">
            {recentLogs.map((log) => <article key={log.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="min-w-0"><h3 className="break-words text-sm font-bold text-slate-900">{log.kegiatan}</h3><p className="mt-1 text-xs text-slate-500">{relativeLogTime(log.waktu)}</p></div>
              <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold ${log.status === 'Disetujui' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : log.status === 'Ditolak' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-sky-200 bg-sky-50 text-sky-700'}`}>{log.status === 'Disetujui' ? 'Disetujui' : log.status === 'Ditolak' ? 'Ditolak' : 'Tercatat'}</span>
            </article>)}
            {!recentLogs.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center"><FileText size={22} className="mx-auto text-slate-400" /><p className="mt-2 text-sm font-semibold text-slate-600">Belum ada logbook kegiatan.</p><button className="mt-2 text-sm font-bold text-[#1E3A8A]" onClick={() => onNavigate('Logbook')}>Mulai isi logbook <ArrowRight size={14} className="inline" /></button></div>}
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-indigo-700 shadow-sm"><Users size={19} /></span><div><h2 className="font-extrabold text-slate-900">Jadwal Piket Berikutnya · {tomorrowName}</h2><p className="mt-1 text-sm text-slate-600">{tomorrowRoster.length ? `${tomorrowRoster.length} pengurus terjadwal${userOnTomorrowRoster ? ' · Anda bertugas' : ''}` : 'Belum ada petugas pada roster hari tersebut.'}</p>{tomorrowRoster.length > 0 && <p className="mt-1 text-xs text-slate-500">{tomorrowRoster.slice(0, 4).map((member) => member.nama).join(' · ')}{tomorrowRoster.length > 4 ? ` · +${tomorrowRoster.length - 4} lainnya` : ''}</p>}</div></div>
          <button type="button" className="btn ghost !min-h-10 !px-3 text-xs" onClick={() => onNavigate('Jadwal Piket')}>Lihat Jadwal<ArrowRight size={14} /></button>
        </section>
      </ScrollReveal>
    </div>
  );
}
