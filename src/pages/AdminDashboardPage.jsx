import { useMemo, useState } from 'react';
import { Activity, BookOpen, CalendarDays, Camera, Check, Clock3, Download, HeartPulse, Lock, MapPin, RotateCcw, Search, Settings2, ShieldCheck, Users, X } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import { bisaAksesAdmin } from '../data/initialData';
import ScrollReveal from '../components/ScrollReveal';
import { exportRowsToCsv } from '../utils/exportCsv';
import SesiKegiatanManager from '../components/SesiKegiatanManager';
import DashboardJadwalPiketHub from '../components/DashboardJadwalPiketHub';
import BestStaffCertificateModal from '../components/BestStaffCertificateModal';
import ApresiasiBulananSection from '../components/ApresiasiBulananSection';
import VisualisasiAnalitikSection from '../components/VisualisasiAnalitikSection';
import AccountManagementSection from '../components/AccountManagementSection';

const pointLevel = (points) => points >= 75 ? 'Sangat Aktif' : points >= 50 ? 'Aktif' : points >= 25 ? 'Cukup' : 'Kurang Aktif';
const pointBadge = (points) => points >= 75
  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
  : points >= 50
    ? 'border-sky-200 bg-sky-50 text-sky-700'
    : points >= 25
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-rose-200 bg-rose-50 text-rose-700';
const statusBadge = (status) => status === 'Disetujui'
  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
  : status === 'Ditolak'
    ? 'border-rose-200 bg-rose-50 text-rose-700'
    : 'border-amber-200 bg-amber-50 text-amber-700';
const monthKey = (timestamp) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export default function AdminDashboardPage({ onLockDashboard, onGoToGuide }) {
  const { user, logs, permohonanIzin, sesiKegiatan, members, bidang, jabatan, bobotPoin, certificates, sekreConfig, piketReports, jadwalPiket, updateSekreConfig, verifyLog, verifyPermission, updateWeights, storageError } = useLogbook();
  const [queueFilter, setQueueFilter] = useState('Menunggu');
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState('');
  const [reject, setReject] = useState({ id: '', alasan: '' });
  const [permissionReject, setPermissionReject] = useState({ id: '', alasan: '' });
  const [reportField, setReportField] = useState('');
  const [reportMonth, setReportMonth] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [adminView, setAdminView] = useState('monitoring');
  const [awardMonth, setAwardMonth] = useState(monthKey(Date.now()));
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [pinForm, setPinForm] = useState({ current: '', next: '', confirm: '' });
  const [pinMessage, setPinMessage] = useState('');
  const [permissionSearch, setPermissionSearch] = useState('');
  const [permissionField, setPermissionField] = useState('');
  const [permissionSession, setPermissionSession] = useState('');
  const [permissionStatus, setPermissionStatus] = useState('');
  const [showGuideBanner, setShowGuideBanner] = useState(() => localStorage.getItem('himesbang-guide-banner-dismissed') !== 'true');

  const filteredLogs = useMemo(() => logs.filter((log) =>
    (!reportField || log.bidangId === reportField)
    && (!reportMonth || monthKey(log.waktu) === reportMonth),
  ), [logs, reportField, reportMonth]);
  const filteredPiket = piketReports.filter((report) => report.status === 'Disetujui'
    && (!reportField || report.bidangId === reportField)
    && (!reportMonth || monthKey(report.waktuPulang) === reportMonth));
  const pendingCount = logs.filter((log) => log.status === 'Menunggu').length;
  const approvedCount = logs.filter((log) => log.status === 'Disetujui').length;
  const activeCount = members.filter((member) => member.aktif).length;
  const reportApproved = filteredLogs.filter((log) => log.status === 'Disetujui');
  const approvedPerformanceEntries = useMemo(() => {
    const normalizeEntry = (record, isPiket = false) => {
      const member = members.find((item) => item.id === record.memberId);
      const position = jabatan.find((item) => item.id === member?.jabatanId);
      const department = bidang.find((item) => item.id === record.bidangId)
        || bidang.find((item) => item.id === member?.bidangId);
      return {
        ...record,
        userId: record.memberId,
        nama: record.nama || member?.nama || '',
        jabatan: position?.nama || record.jabatan || '',
        divisi: department?.nama || record.bidang || 'Bidang belum ditentukan',
        bidang: department?.nama || record.bidang || 'Bidang belum ditentukan',
        poin: Number(record.poin) || 0,
        waktu: isPiket ? record.waktuPulang : record.waktu,
        jenis: isPiket ? 'Piket Sekretariat' : record.jenis || record.kategori || record.kegiatan,
      };
    };
    return [
      ...logs.filter((log) => log.status === 'Disetujui').map((log) => normalizeEntry(log)),
      ...piketReports.filter((report) => report.status === 'Disetujui' && !report.simulasiLokasi)
        .map((report) => normalizeEntry(report, true)),
    ];
  }, [logs, piketReports, members, bidang, jabatan]);
  const analyticsMembers = useMemo(() => members.map((member) => ({
    ...member,
    divisi: bidang.find((department) => department.id === member.bidangId)?.nama || member.bidang,
  })), [members, bidang]);
  const scores = members.map((member) => ({
    ...member,
    poin: reportApproved.filter((log) => log.memberId === member.id).reduce((sum, log) => sum + (Number(log.poin) || 0), 0)
      + filteredPiket.filter((report) => report.memberId === member.id).reduce((sum, report) => sum + (Number(report.poin) || 0), 0),
    kegiatan: reportApproved.filter((log) => log.memberId === member.id).length
      + filteredPiket.filter((report) => report.memberId === member.id).length,
  })).sort((first, second) => second.poin - first.poin || first.nama.localeCompare(second.nama, 'id'));
  const maximumFieldPoints = Math.max(1, ...bidang.map((department) =>
    reportApproved.filter((log) => log.bidangId === department.id).reduce((sum, log) => sum + (Number(log.poin) || 0), 0)
    + filteredPiket.filter((report) => report.bidangId === department.id).reduce((sum, report) => sum + (Number(report.poin) || 0), 0),
  ));
  const stats = [
    { title: 'Total laporan', value: logs.length, Icon: Activity, style: 'bg-blue-50 text-[#0F294A]' },
    { title: 'Menunggu verifikasi', value: pendingCount, Icon: Clock3, style: 'bg-amber-50 text-amber-700' },
    { title: 'Terverifikasi', value: approvedCount, Icon: ShieldCheck, style: 'bg-emerald-50 text-emerald-700' },
    { title: 'Pengurus aktif', value: activeCount, Icon: Users, style: 'bg-sky-50 text-sky-700' },
  ];
  const queue = [...logs]
    .filter((log) => queueFilter === 'Semua' || log.status === queueFilter)
    .filter((log) => `${log.nama} ${log.kegiatan}`.toLocaleLowerCase('id-ID').includes(search.trim().toLocaleLowerCase('id-ID')))
    .sort((a, b) => (b.status === 'Menunggu') - (a.status === 'Menunggu') || b.waktu - a.waktu);
  const filteredPermissions = useMemo(() => {
    const query = permissionSearch.trim().toLocaleLowerCase('id-ID');
    return permohonanIzin.filter((request) => (
      (!query || `${request.nama} ${request.sessionTitle} ${request.alasan}`.toLocaleLowerCase('id-ID').includes(query))
      && (!permissionField || request.bidangId === permissionField
        || request.bidang === bidang.find((department) => department.id === permissionField)?.nama)
      && (!permissionSession || request.sessionId === permissionSession)
      && (!permissionStatus || request.status === permissionStatus)
    ));
  }, [permohonanIzin, permissionSearch, permissionField, permissionSession, permissionStatus, bidang]);
  const hasPermissionFilters = Boolean(permissionSearch.trim() || permissionField || permissionSession || permissionStatus);
  const resetPermissionFilters = () => {
    setPermissionSearch('');
    setPermissionField('');
    setPermissionSession('');
    setPermissionStatus('');
  };
  const analyticsMonth = reportMonth || monthKey(Date.now());
  const [analyticsYear, analyticsMonthNumber] = analyticsMonth.split('-').map(Number);
  const daysInAnalyticsMonth = new Date(analyticsYear, analyticsMonthNumber, 0).getDate();
  const weekdays = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  let expectedPiketShifts = 0;
  for (let day = 1; day <= daysInAnalyticsMonth; day += 1) {
    const date = new Date(analyticsYear, analyticsMonthNumber - 1, day);
    if (date.getDay() > 0 && date.getDay() < 6) {
      expectedPiketShifts += (jadwalPiket[weekdays[date.getDay()]] || []).length;
    }
  }
  const completedPiketShifts = piketReports.filter((report) => report.status === 'Disetujui'
    && !report.simulasiLokasi && monthKey(report.waktuPulang) === analyticsMonth).length;
  const piketAttendanceRate = expectedPiketShifts
    ? Math.min(100, Math.round((completedPiketShifts / expectedPiketShifts) * 100))
    : null;
  const completedSessions = sesiKegiatan.filter((session) => new Date(session.deadline).getTime() <= Date.now() || session.status === 'Tutup');
  const attendanceBySession = completedSessions.map((session) => {
    const sessionLogs = logs.filter((log) => log.sessionId === session.id && log.status !== 'Ditolak');
    const sessionPermissions = permohonanIzin.filter((request) => request.sessionId === session.id);
    const approvedPermissions = sessionPermissions.filter((request) => request.status === 'Disetujui');
    const pendingPermissions = sessionPermissions.filter((request) => request.status === 'Menunggu');
    const coveredMemberIds = new Set([
      ...sessionLogs.map((log) => log.memberId),
      ...approvedPermissions.map((request) => request.memberId),
      ...pendingPermissions.map((request) => request.memberId),
    ]);
    return {
      session,
      hadir: new Set(sessionLogs.map((log) => log.memberId)).size,
      izin: new Set(approvedPermissions.map((request) => request.memberId)).size,
      menunggu: new Set(pendingPermissions.map((request) => request.memberId)).size,
      alfa: Math.max(0, members.filter((member) => member.aktif).length - coveredMemberIds.size),
    };
  });

  const exportReport = () => {
    const reportRows = scores.map((member, index) => [
      index + 1,
      member.nama,
      member.username,
      bidang.find((department) => department.id === member.bidangId)?.nama || '-',
      jabatan.find((position) => position.id === member.jabatanId)?.nama || '-',
      member.aktif ? pointLevel(member.poin) : 'Nonaktif',
      member.kegiatan,
      member.poin,
    ]);
    exportRowsToCsv(`himesbang-feb-unsoed-rekap-keaktifan-${reportMonth || 'semua-periode'}.csv`,
      ['Peringkat', 'Nama', 'Username', 'Bidang', 'Jabatan', 'Kategori', 'Kegiatan Disetujui', 'Poin'], reportRows);
  };

  const review = (logId, status, note = '') => {
    if (verifyLog(logId, status, note)) {
      setReviewMessage(status === 'Disetujui' ? 'Laporan disetujui.' : 'Laporan ditolak dengan catatan.');
      setReject({ id: '', alasan: '' });
    } else {
      setReviewMessage('Perubahan gagal disimpan. Periksa sesi dan kapasitas penyimpanan.');
    }
  };

  const reviewPermission = (requestId, status, note = '') => {
    if (verifyPermission(requestId, status, note)) {
      setReviewMessage(status === 'Disetujui' ? 'Pengajuan izin disetujui.' : 'Pengajuan izin ditolak dengan catatan.');
      setPermissionReject({ id: '', alasan: '' });
    } else {
      setReviewMessage('Perubahan status izin gagal disimpan.');
    }
  };

  const changeAdminPin = (event) => {
    event.preventDefault();
    if (pinForm.current !== sekreConfig.adminPin) {
      setPinMessage('PIN saat ini tidak sesuai.');
      return;
    }
    if (!/^\d{6}$/.test(pinForm.next) || pinForm.next !== pinForm.confirm) {
      setPinMessage('PIN baru harus terdiri dari 6 angka dan konfirmasi harus sama.');
      return;
    }
    if (!updateSekreConfig({ ...sekreConfig, adminPin: pinForm.next })) {
      setPinMessage('PIN gagal disimpan. Periksa penyimpanan browser.');
      return;
    }
    setPinForm({ current: '', next: '', confirm: '' });
    setPinMessage('PIN Dashboard berhasil diperbarui.');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:grid-cols-4" role="tablist" aria-label="Menu dashboard evaluator">
        <button role="tab" aria-selected={adminView === 'monitoring'} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-xs font-bold transition sm:text-sm ${adminView === 'monitoring' ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`} onClick={() => setAdminView('monitoring')}><ShieldCheck size={17} />Verifikasi & Evaluasi</button>
        <button role="tab" aria-selected={adminView === 'sessions'} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-xs font-bold transition sm:text-sm ${adminView === 'sessions' ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`} onClick={() => setAdminView('sessions')}><CalendarDays size={17} />Kelola Sesi Kegiatan</button>
        <button role="tab" aria-selected={adminView === 'piket'} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-xs font-bold transition sm:text-sm ${adminView === 'piket' ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`} onClick={() => setAdminView('piket')}><CalendarDays size={17} />Jadwal Piket</button>
        <button role="tab" aria-selected={adminView === 'secretariat'} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-xs font-bold transition sm:text-sm ${adminView === 'secretariat' ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`} onClick={() => setAdminView('secretariat')}><Settings2 size={17} />Atur Sekre</button>
      </div>
      {adminView === 'sessions' ? <SesiKegiatanManager />
        : adminView === 'piket' ? bisaAksesAdmin(user) ? <DashboardJadwalPiketHub /> : null
          : adminView === 'secretariat' ? <>
            <section className="card mx-auto max-w-2xl space-y-5">
              <div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><Lock size={19} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pengaturan keamanan</p><h2 className="text-lg font-extrabold text-slate-900">Atur PIN Dashboard</h2><p className="text-sm text-slate-500">PIN digunakan oleh akun evaluator yang sudah terverifikasi Personalia atau Sekum.</p></div></div>
              <form className="space-y-3" onSubmit={changeAdminPin}>
                <label className="block text-sm font-bold text-slate-700">PIN saat ini<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} type="password" autoComplete="current-password" className="field mt-1.5" value={pinForm.current} onChange={(event) => setPinForm({ ...pinForm, current: event.target.value.replace(/\D/g, '') })} /></label>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block text-sm font-bold text-slate-700">PIN baru<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} type="password" autoComplete="new-password" className="field mt-1.5" value={pinForm.next} onChange={(event) => setPinForm({ ...pinForm, next: event.target.value.replace(/\D/g, '') })} /></label>
                  <label className="block text-sm font-bold text-slate-700">Konfirmasi PIN baru<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} type="password" autoComplete="new-password" className="field mt-1.5" value={pinForm.confirm} onChange={(event) => setPinForm({ ...pinForm, confirm: event.target.value.replace(/\D/g, '') })} /></label>
                </div>
                <button className="btn primary w-full sm:w-auto"><Check size={16} />Simpan PIN Baru</button>
              </form>
              {pinMessage && <p role="status" className="text-sm font-semibold text-sky-800">{pinMessage}</p>}
              {storageError && <p role="alert" className="text-sm text-rose-700">{storageError}</p>}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-extrabold text-slate-800">Sesi Dashboard aktif</p><p className="text-xs text-slate-500">Kunci layar dashboard sebelum meninggalkan perangkat.</p></div><button type="button" className="btn border border-[#0F294A] bg-white text-[#0F294A] hover:bg-blue-50" onClick={onLockDashboard}><Lock size={16} />Kunci Dashboard</button></div>
            </section>
            <AccountManagementSection />
          </> : <>
      {showGuideBanner && <ScrollReveal direction="fade" duration={400}><div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:items-center sm:justify-between"><button type="button" className="flex min-h-11 items-center gap-2 text-left text-sm font-bold text-[#0F294A]" onClick={onGoToGuide}><BookOpen size={18} className="shrink-0" />Pengurus baru HIMESBANG? Baca Panduan Singkat & Checklist Orientasi →</button><button type="button" className="btn ghost !min-h-9 !px-3 text-xs" aria-label="Tutup banner panduan" onClick={() => { localStorage.setItem('himesbang-guide-banner-dismissed', 'true'); setShowGuideBanner(false); }}><X size={14} />Tutup</button></div></ScrollReveal>}
      <ScrollReveal>
      <section>
        <div className="mb-3"><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Evaluator · {user.nama}</p><h2 className="mt-1 text-xl font-extrabold text-slate-900">Ringkasan Pengelolaan</h2></div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {stats.map(({ title, value, Icon, style }, index) => <ScrollReveal key={title} delay={index * 100}><article className="card flex items-center gap-3 !p-4 sm:!p-5">
            <div className={`grid size-11 shrink-0 place-items-center rounded-xl ${style}`}><Icon size={21} /></div>
            <div><p className="text-2xl font-extrabold text-slate-900">{value}</p><p className="text-xs font-semibold text-slate-500">{title}</p></div>
          </article></ScrollReveal>)}
        </div>
      </section>
      </ScrollReveal>

      <ScrollReveal>
      <section className="card space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Panel verifikasi</p><h2 className="mt-1 text-lg font-extrabold text-slate-900">Antrean logbook</h2></div>
          <label className="relative block sm:w-72"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="field pl-10" placeholder="Cari nama atau kegiatan" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['Menunggu', 'Semua', 'Disetujui', 'Ditolak'].map((status) => <button key={status} onClick={() => setQueueFilter(status)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-xs font-bold ${queueFilter === status ? 'border-[#0F294A] bg-[#0F294A] text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
            {status === 'Menunggu' ? `Menunggu · ${pendingCount}` : status === 'Disetujui' ? 'Terverifikasi' : status}
          </button>)}
        </div>
        {reviewMessage && <p role="status" className="text-sm font-semibold text-emerald-700">{reviewMessage}</p>}
        <div className="space-y-3">
          {queue.map((log) => <article key={log.id} className="rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="relative h-48 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-32 sm:w-44">
                {log.foto ? <button className="h-full w-full" onClick={() => setZoom(log.foto)} aria-label={`Perbesar foto ${log.kegiatan}`}><img src={log.foto} alt={`Bukti foto ${log.kegiatan}`} className="h-full w-full object-cover" /></button> : <div className="grid h-full place-items-center text-center text-xs text-slate-400"><div><Camera size={22} className="mx-auto mb-1 text-slate-300" />Foto tidak tersedia</div></div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-extrabold text-slate-900">{log.kegiatan}</h3><p className="mt-1 text-sm font-semibold text-slate-600">{log.nama}</p></div><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusBadge(log.status)}`}>{log.status === 'Menunggu' ? 'Menunggu Verifikasi' : log.status}</span></div>
                <div className="mt-3 flex flex-wrap gap-2">{[log.bidang, log.jabatan, log.jenis, `${log.poin} poin`].map((chip, index) => <span key={`${chip}-${index}`} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${index === 3 ? 'bg-blue-50 text-[#0F294A]' : 'bg-slate-100 text-slate-600'}`}>{chip}</span>)}</div>
                <p className="mt-2 text-xs text-slate-500">{new Date(log.waktu).toLocaleString('id-ID')}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-xs text-slate-500"><p className="break-words">{log.alamat || 'Alamat tidak tersedia'}</p><a className="mt-1 inline-flex items-center gap-1 font-bold text-sky-700" href={`https://www.google.com/maps?q=${log.lat},${log.lng}`} target="_blank" rel="noreferrer"><MapPin size={14} />Buka koordinat di Google Maps</a></div>
              {log.status === 'Menunggu' ? reject.id === log.id ? (
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"><input autoFocus className="field sm:min-w-56" placeholder="Catatan penolakan (wajib)" value={reject.alasan} onChange={(event) => setReject({ id: log.id, alasan: event.target.value })} /><div className="flex gap-2"><button className="btn ghost flex-1" onClick={() => setReject({ id: '', alasan: '' })}>Batal</button><button className="btn bg-rose-600 text-white hover:bg-rose-700" disabled={!reject.alasan.trim()} onClick={() => review(log.id, 'Ditolak', reject.alasan)}>Tolak</button></div></div>
              ) : <div className="grid grid-cols-2 gap-2 sm:flex"><button className="btn border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" onClick={() => setReject({ id: log.id, alasan: '' })}><X size={16} />Tolak</button><button className="btn bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => review(log.id, 'Disetujui')}><Check size={16} />Setujui</button></div>
                : <p className="text-xs font-semibold text-slate-500">{log.verifikator ? `Diverifikasi oleh ${log.verifikator}` : ''}{log.alasan ? ` · Catatan: ${log.alasan}` : ''}</p>}
            </div>
            {log.catatan && <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">{log.catatan}</p>}
          </article>)}
          {!queue.length && <p className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">Tidak ada logbook pada filter ini.</p>}
        </div>
        {storageError && <p role="alert" className="text-sm text-rose-700">{storageError}</p>}
      </section>
      </ScrollReveal>

      <ScrollReveal>
      <section className="card space-y-4">
        <div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700"><HeartPulse size={20} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Bobot 0 poin</p><h2 className="text-lg font-extrabold text-slate-900">Antrean Izin / Sakit</h2><p className="text-sm text-slate-500">Izin resmi dipisahkan dari alfa tanpa keterangan.</p></div></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="relative"><span className="sr-only">Cari nama pengurus</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="field min-h-[44px] pl-9" placeholder="Cari nama pengurus..." value={permissionSearch} onChange={(event) => setPermissionSearch(event.target.value)} /></label>
          <select className="field min-h-[44px]" aria-label="Filter bidang pengajuan izin" value={permissionField} onChange={(event) => setPermissionField(event.target.value)}><option value="">Semua Bidang</option>{bidang.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}</select>
          <select className="field min-h-[44px]" aria-label="Filter sesi kegiatan" value={permissionSession} onChange={(event) => setPermissionSession(event.target.value)}><option value="">Semua Sesi</option>{sesiKegiatan.map((session) => <option key={session.id} value={session.id}>{session.judul}</option>)}</select>
          <select className="field min-h-[44px]" aria-label="Filter status izin" value={permissionStatus} onChange={(event) => setPermissionStatus(event.target.value)}><option value="">Semua Status</option><option>Menunggu</option><option>Disetujui</option><option>Ditolak</option></select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-semibold text-slate-500">Menampilkan {filteredPermissions.length} dari {permohonanIzin.length} pengajuan</span>{hasPermissionFilters && <button className="btn ghost !min-h-9 !px-3 !py-1.5 text-xs" onClick={resetPermissionFilters}><RotateCcw size={13} />Reset Filter</button>}</div>
        {filteredPermissions.map((request) => <article key={request.id} className="rounded-2xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-extrabold text-slate-900">{request.nama} · {request.kategori}</h3><p className="mt-1 text-sm text-slate-600">{request.sessionTitle} · {request.bidang}, {request.jabatan}</p><p className="mt-1 text-xs text-slate-500">Diajukan {new Date(request.waktu).toLocaleString('id-ID')}</p></div><span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusBadge(request.status)}`}>{request.status === 'Menunggu' ? 'Menunggu Verifikasi' : request.status}</span></div>
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">{request.alasan}</p>
          {request.bukti && <div className="mt-3">
            {request.bukti.startsWith('data:image/') ? <button className="flex items-center gap-2 text-sm font-bold text-sky-700" onClick={() => setZoom(request.bukti)}><img src={request.bukti} alt="Lampiran pengajuan izin" className="size-16 rounded-lg object-cover" />Perbesar lampiran · {request.namaFile}</button>
              : <a className="text-sm font-bold text-sky-700 underline" href={request.bukti} target="_blank" rel="noreferrer">Buka lampiran PDF · {request.namaFile}</a>}
          </div>}
          {request.status === 'Menunggu' ? permissionReject.id === request.id
            ? <div className="mt-3 flex flex-col gap-2 sm:flex-row"><input autoFocus className="field" placeholder="Catatan penolakan wajib" value={permissionReject.alasan} onChange={(event) => setPermissionReject({ id: request.id, alasan: event.target.value })} /><button className="btn ghost" onClick={() => setPermissionReject({ id: '', alasan: '' })}>Batal</button><button className="btn bg-rose-600 text-white hover:bg-rose-700" disabled={!permissionReject.alasan.trim()} onClick={() => reviewPermission(request.id, 'Ditolak', permissionReject.alasan)}>Tolak Izin</button></div>
            : <div className="mt-3 flex gap-2"><button className="btn border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" onClick={() => setPermissionReject({ id: request.id, alasan: '' })}><X size={16} />Tolak</button><button className="btn bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => reviewPermission(request.id, 'Disetujui')}><Check size={16} />Setujui Izin</button></div>
            : <p className="mt-3 text-xs font-semibold text-slate-500">{request.verifikator ? `Ditinjau oleh ${request.verifikator}` : ''}{request.alasanVerifikasi ? ` · ${request.alasanVerifikasi}` : ''}</p>}
        </article>)}
        {!filteredPermissions.length && <div className="space-y-2 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500"><p>{hasPermissionFilters ? 'Tidak ada data yang cocok dengan filter yang dipilih' : 'Belum ada pengajuan izin atau sakit.'}</p>{hasPermissionFilters && <button className="btn ghost mx-auto" onClick={resetPermissionFilters}>Reset Filter</button>}</div>}
        {reviewMessage && <p role="status" className="text-sm font-semibold text-sky-800">{reviewMessage}</p>}
      </section>
      </ScrollReveal>

      <section className="card space-y-4">
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Kehadiran kegiatan</p><h2 className="mt-1 text-lg font-extrabold text-slate-900">Izin Resmi & Alfa</h2><p className="mt-1 text-sm text-slate-500">Rekap sesi yang sudah ditutup atau melewati deadline.</p></div>
        {attendanceBySession.map(({ session, hadir, izin, menunggu, alfa }) => <article key={session.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-800">{session.judul}</h3><span className="text-xs text-slate-500">{new Date(session.deadline).toLocaleDateString('id-ID')}</span></div><div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4"><div className="rounded-lg bg-emerald-50 p-2 text-center"><p className="text-lg font-extrabold text-emerald-700">{hadir}</p><p className="text-[11px] font-semibold text-emerald-700">Hadir</p></div><div className="rounded-lg bg-sky-50 p-2 text-center"><p className="text-lg font-extrabold text-sky-700">{izin}</p><p className="text-[11px] font-semibold text-sky-700">Izin disetujui</p></div><div className="rounded-lg bg-amber-50 p-2 text-center"><p className="text-lg font-extrabold text-amber-700">{menunggu}</p><p className="text-[11px] font-semibold text-amber-700">Izin menunggu</p></div><div className="rounded-lg bg-rose-50 p-2 text-center"><p className="text-lg font-extrabold text-rose-700">{alfa}</p><p className="text-[11px] font-semibold text-rose-700">Alfa</p></div></div></article>)}
        {!attendanceBySession.length && <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">Rekap kehadiran tersedia setelah deadline sesi berakhir.</p>}
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Evaluasi keaktifan</p><h2 className="mt-1 text-xl font-extrabold text-slate-900">Rekapitulasi & Analitik</h2></div>
          <button className="btn primary w-full sm:w-auto" onClick={exportReport}><Download size={17} />Ekspor CSV / Excel</button>
        </div>
        <div className="card grid gap-3 md:grid-cols-2">
          <label className="text-xs font-bold text-slate-500">Bidang<select className="field mt-1.5" value={reportField} onChange={(event) => setReportField(event.target.value)}><option value="">Semua bidang</option>{bidang.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-500">Periode bulan<input type="month" className="field mt-1.5" value={reportMonth} onChange={(event) => setReportMonth(event.target.value)} /></label>
        </div>

        <VisualisasiAnalitikSection
          daftarLogbook={approvedPerformanceEntries}
          daftarPengurus={analyticsMembers}
          bulanFilter={analyticsMonth}
          tingkatKehadiranPiket={piketAttendanceRate}
        />

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {bidang.map((department) => {
            const departmentLogs = reportApproved.filter((log) => log.bidangId === department.id);
            const departmentPiket = filteredPiket.filter((report) => report.bidangId === department.id);
            const points = departmentLogs.reduce((sum, log) => sum + (Number(log.poin) || 0), 0)
              + departmentPiket.reduce((sum, report) => sum + (Number(report.poin) || 0), 0);
            return <article key={department.id} className="card !p-4"><div className="flex items-start justify-between gap-2"><h3 className="text-sm font-bold text-slate-700">{department.nama}</h3><CalendarDays size={17} className="text-sky-700" /></div><p className="mt-3 text-2xl font-extrabold text-[#0F294A]">{points}<span className="ml-1 text-xs font-semibold text-slate-500">poin</span></p><p className="text-xs text-slate-500">{departmentLogs.length + departmentPiket.length} kegiatan/piket disetujui</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-600" style={{ width: `${Math.min(100, (points / maximumFieldPoints) * 100)}%` }} /></div></article>;
          })}
        </div>

        <section className="card !p-0">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-5"><div><h3 className="font-extrabold text-slate-900">Peringkat pengurus</h3><p className="text-xs text-slate-500">{scores.length} akun · poin dari laporan disetujui</p></div><span className="hidden text-xs text-slate-400 sm:inline">Skala: 0–24 Kurang · 25–49 Cukup · 50–74 Aktif · 75+ Sangat Aktif</span></div>
          <div className="divide-y divide-slate-100 md:hidden">{scores.map((member, index) => <article key={member.id} className="flex items-center gap-3 px-4 py-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-extrabold text-slate-500">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{member.nama}</p><p className="truncate text-xs text-slate-500">{bidang.find((department) => department.id === member.bidangId)?.nama || '-'} · {member.kegiatan} kegiatan</p></div><div className="text-right"><p className="text-sm font-extrabold text-[#0F294A]">{member.poin} poin</p><span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${member.aktif ? pointBadge(member.poin) : 'border-slate-200 bg-slate-100 text-slate-500'}`}>{member.aktif ? pointLevel(member.poin) : 'Nonaktif'}</span></div></article>)}</div>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">#</th><th className="px-3 py-3">Pengurus</th><th className="px-3 py-3">Bidang & Jabatan</th><th className="px-3 py-3">Kegiatan</th><th className="px-3 py-3">Poin</th><th className="px-5 py-3">Status keaktifan</th></tr></thead><tbody>{scores.map((member, index) => <tr key={member.id} className="border-t border-slate-100"><td className="px-5 py-3 font-bold text-slate-400">{index + 1}</td><td className="px-3 py-3"><p className="font-bold text-slate-800">{member.nama}</p><p className="text-xs text-slate-500">{member.username}</p></td><td className="px-3 py-3 text-slate-600">{bidang.find((department) => department.id === member.bidangId)?.nama || '-'}<p className="text-xs text-slate-400">{jabatan.find((position) => position.id === member.jabatanId)?.nama || '-'}</p></td><td className="px-3 py-3">{member.kegiatan}</td><td className="px-3 py-3 font-extrabold text-[#0F294A]">{member.poin}</td><td className="px-5 py-3"><span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${member.aktif ? pointBadge(member.poin) : 'border-slate-200 bg-slate-100 text-slate-500'}`}>{member.aktif ? pointLevel(member.poin) : 'Nonaktif'}</span></td></tr>)}</tbody></table></div>
        </section>
      </section>

      <ApresiasiBulananSection
        daftarLogbook={approvedPerformanceEntries}
        bulanTerpilih={awardMonth}
        onBulanTerpilihChange={setAwardMonth}
        certificates={certificates}
        onBukaSertifikat={setSelectedCandidate}
      />

      <section className="card">
        <details>
          <summary className="cursor-pointer font-extrabold text-slate-800">Pengaturan bobot poin kegiatan</summary>
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-2">
            {Object.entries(bobotPoin).map(([activity, points]) => <label key={activity} className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-700">{activity}<span className="flex items-center gap-2"><input aria-label={`Bobot poin ${activity}`} type="number" min="0" className="field !w-24" value={points} onChange={(event) => updateWeights({ ...bobotPoin, [activity]: Math.max(0, Number(event.target.value)) })} /><span className="text-xs text-slate-400">poin</span></span></label>)}
          </div>
        </details>
      </section>

      {zoom && <button aria-label="Tutup foto bukti" onClick={() => setZoom('')} className="fixed inset-0 z-50 grid place-items-center bg-slate-950/90 p-3"><img src={zoom} alt="Pratinjau penuh foto bukti" className="max-h-full max-w-full rounded-xl object-contain" /><span className="absolute right-4 top-4 rounded-full bg-white/15 p-3 text-white"><X size={22} /></span></button>}
      {selectedCandidate && <BestStaffCertificateModal
        candidate={selectedCandidate}
        period={selectedCandidate.bulanTahun || awardMonth}
        awardCategory={selectedCandidate.judulPenghargaan}
        onClose={() => setSelectedCandidate(null)}
      />}
      </>}
    </div>
  );
}
