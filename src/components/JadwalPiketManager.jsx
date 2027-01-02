import { useMemo, useState } from 'react';
import { CalendarDays, Check, HeartPulse, Search, Shuffle, UserPlus, X } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import { HARI_PIKET, SESI_PIKET_OPTIONS } from '../data/initialData';

const emptySchedule = () => Object.fromEntries(HARI_PIKET.map((hari) => [hari, []]));

export default function JadwalPiketManager() {
  const { members, bidang, jadwalPiket, replacePiketSchedule, piketPermissions, verifyPiketPermission, piketReports, storageError } = useLogbook();
  const [hariDipilih, setHariDipilih] = useState(HARI_PIKET[0]);
  const [bidangDipilih, setBidangDipilih] = useState('');
  const [pencarian, setPencarian] = useState('');
  const [pilihan, setPilihan] = useState([]);
  const [message, setMessage] = useState('');
  const [reject, setReject] = useState({ id: '', note: '' });
  const [riwayatSearch, setRiwayatSearch] = useState('');
  const [riwayatBidang, setRiwayatBidang] = useState('');
  const [riwayatSesi, setRiwayatSesi] = useState('');
  const [riwayatStatus, setRiwayatStatus] = useState('');
  const schedule = jadwalPiket || emptySchedule();
  const activeMembers = members.filter((member) => member.aktif);

  const assignedDays = useMemo(() => {
    const assignments = new Map();
    HARI_PIKET.forEach((hari) => {
      (schedule[hari] || []).forEach((memberId) => {
        assignments.set(memberId, [...(assignments.get(memberId) || []), hari]);
      });
    });
    return assignments;
  }, [schedule]);

  const filteredMembers = activeMembers.filter((member) => {
    const departmentMatch = !bidangDipilih || member.bidangId === bidangDipilih;
    const searchMatch = `${member.nama} ${member.username}`.toLocaleLowerCase('id-ID')
      .includes(pencarian.trim().toLocaleLowerCase('id-ID'));
    return departmentMatch && searchMatch;
  });
  const getSessionId = (record) => {
    if (record.sesiPiket) return record.sesiPiket;
    const time = new Date(record.waktuMasuk).getHours() * 60 + new Date(record.waktuMasuk).getMinutes();
    if (time >= 9 * 60 && time < 11 * 60) return 'PAGI';
    if (time >= 13 * 60 && time < 15 * 60) return 'SIANG';
    if (time >= 15 * 60 && time < 17 * 60) return 'SORE';
    return '';
  };
  const getAttendanceStatus = (report) => {
    if (report.status === 'Berjalan') return 'BELUM_PULANG';
    const sessionId = getSessionId(report);
    const session = SESI_PIKET_OPTIONS.find((option) => option.id === sessionId);
    if (!session) return 'HADIR';
    const startTime = session.rentangJam.split(' - ')[0].replace('.', ':');
    const [startHour, startMinute] = startTime.split(':').map(Number);
    const actualTime = new Date(report.waktuMasuk);
    return actualTime.getHours() * 60 + actualTime.getMinutes() > startHour * 60 + startMinute + 15
      ? 'TERLAMBAT'
      : 'HADIR';
  };
  const hasRiwayatFilter = Boolean(riwayatSearch.trim() || riwayatBidang || riwayatSesi || riwayatStatus);
  const filteredAttendanceReports = useMemo(() => {
    const search = riwayatSearch.trim().toLocaleLowerCase('id-ID');
    return piketReports.filter((report) => {
      const attendanceStatus = getAttendanceStatus(report);
      return (!search || `${report.nama} ${report.hari}`.toLocaleLowerCase('id-ID').includes(search))
        && (!riwayatBidang || report.bidangId === riwayatBidang || report.bidang === bidang.find((item) => item.id === riwayatBidang)?.nama)
        && (!riwayatSesi || getSessionId(report) === riwayatSesi)
        && riwayatStatus !== 'IZIN'
        && (!riwayatStatus || attendanceStatus === riwayatStatus);
    });
  }, [piketReports, bidang, riwayatSearch, riwayatBidang, riwayatSesi, riwayatStatus]);
  const filteredPiketPermissions = useMemo(() => {
    const search = riwayatSearch.trim().toLocaleLowerCase('id-ID');
    return piketPermissions.filter((request) => (
      (!search || `${request.namaPengurus} ${request.namaPengganti} ${request.alasanIzin || request.alasanDetail || ''}`.toLocaleLowerCase('id-ID').includes(search))
      && (!riwayatBidang || request.bidangPengurus === bidang.find((item) => item.id === riwayatBidang)?.nama
        || request.bidang === bidang.find((item) => item.id === riwayatBidang)?.nama)
      && (!riwayatSesi || request.sesiPiket === riwayatSesi)
      && (!riwayatStatus || riwayatStatus === 'IZIN')
    ));
  }, [piketPermissions, bidang, riwayatSearch, riwayatBidang, riwayatSesi, riwayatStatus]);
  const resetRiwayatFilters = () => {
    setRiwayatSearch('');
    setRiwayatBidang('');
    setRiwayatSesi('');
    setRiwayatStatus('');
  };

  const toggleMember = (memberId) => {
    setPilihan((current) => current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId]);
    setMessage('');
  };

  const addSelected = () => {
    if (!pilihan.length) {
      setMessage('Pilih minimal satu pengurus terlebih dahulu.');
      return;
    }
    const next = {
      ...emptySchedule(),
      ...schedule,
      [hariDipilih]: [...new Set([...(schedule[hariDipilih] || []), ...pilihan])],
    };
    if (replacePiketSchedule(next)) {
      setMessage(`${pilihan.length} pengurus ditambahkan ke jadwal ${hariDipilih}.`);
      setPilihan([]);
    } else {
      setMessage('Jadwal gagal disimpan.');
    }
  };

  const distributeSelected = () => {
    if (!pilihan.length) {
      setMessage('Pilih pengurus yang akan dibagikan ke jadwal.');
      return;
    }
    const next = Object.fromEntries(HARI_PIKET.map((hari) => [hari, [...(schedule[hari] || [])]]));
    let placed = 0;
    pilihan.forEach((memberId) => {
      const availableDays = HARI_PIKET
        .map((hari, order) => ({ hari, order, count: next[hari].length }))
        .filter(({ hari }) => !next[hari].includes(memberId))
        .sort((a, b) => a.count - b.count || a.order - b.order);
      if (!availableDays.length) return;
      next[availableDays[0].hari].push(memberId);
      placed += 1;
    });
    if (!placed) {
      setMessage('Semua pengurus terpilih sudah memiliki jadwal pada setiap hari.');
      return;
    }
    if (replacePiketSchedule(next)) {
      setMessage(`${placed} pengurus dibagikan merata ke hari dengan jumlah petugas paling sedikit.${placed < pilihan.length ? ` ${pilihan.length - placed} tidak ditambahkan karena seluruh harinya sudah terisi.` : ''}`);
      setPilihan([]);
    } else {
      setMessage('Pembagian jadwal gagal disimpan.');
    }
  };

  const removeAssignment = (hari, memberId) => {
    const next = {
      ...emptySchedule(),
      ...schedule,
      [hari]: (schedule[hari] || []).filter((id) => id !== memberId),
    };
    if (replacePiketSchedule(next)) setMessage('Pengurus dihapus dari jadwal piket.');
    else setMessage('Perubahan jadwal gagal disimpan.');
  };

  const totalAssignments = HARI_PIKET.reduce((sum, hari) => sum + (schedule[hari] || []).length, 0);
  const reviewPermission = (requestId, status, note = '') => {
    if (verifyPiketPermission(requestId, status, note)) {
      setMessage(status === 'Disetujui' ? 'Pengajuan izin piket disetujui.' : 'Pengajuan izin piket ditolak.');
      setReject({ id: '', note: '' });
    } else {
      setMessage('Status izin piket gagal disimpan.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,.8fr)_minmax(0,1.2fr)]">
      <section className="card space-y-4">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><UserPlus size={19} /></div>
          <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pengaturan evaluator</p><h2 className="text-lg font-extrabold text-slate-900">Tambah Jadwal Piket</h2><p className="text-sm text-slate-500">Pilih beberapa pengurus untuk satu hari atau bagikan otomatis ke hari dengan petugas paling sedikit.</p></div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-bold text-slate-600">Hari piket<select className="field mt-1.5" value={hariDipilih} onChange={(event) => setHariDipilih(event.target.value)}>{HARI_PIKET.map((hari) => <option key={hari}>{hari}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-600">Filter bidang<select className="field mt-1.5" value={bidangDipilih} onChange={(event) => setBidangDipilih(event.target.value)}><option value="">Semua bidang</option>{bidang.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}</select></label>
          <label className="relative block md:col-span-2"><span className="sr-only">Cari nama atau username pengurus</span><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="field pl-10" placeholder="Cari nama atau username pengurus" value={pencarian} onChange={(event) => setPencarian(event.target.value)} /></label>
        </div>

        <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200">
          {filteredMembers.map((member) => {
            const assigned = assignedDays.get(member.id) || [];
            const alreadyOnDay = (schedule[hariDipilih] || []).includes(member.id);
            return <label key={member.id} className={`flex min-h-14 items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0 ${alreadyOnDay ? 'bg-slate-50' : 'hover:bg-blue-50/50'}`}>
              <input type="checkbox" checked={pilihan.includes(member.id)} disabled={alreadyOnDay} onChange={() => toggleMember(member.id)} className="size-4 accent-[#0F294A]" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{member.nama}</span><span className="block truncate text-xs text-slate-500">{bidang.find((item) => item.id === member.bidangId)?.nama || 'Bidang belum ditentukan'}</span></span>
              <span className={`max-w-[45%] text-right text-[10px] font-semibold ${alreadyOnDay ? 'text-emerald-700' : assigned.length ? 'text-amber-700' : 'text-slate-400'}`}>
                {alreadyOnDay ? `Sudah tugas ${hariDipilih}` : assigned.length ? `Jadwal: ${assigned.join(', ')}` : 'Belum ada jadwal'}
              </span>
            </label>;
          })}
          {!filteredMembers.length && <p className="p-6 text-center text-sm text-slate-500">Tidak ada pengurus aktif yang sesuai pencarian.</p>}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-semibold text-slate-500">{pilihan.length} pengurus dipilih · {totalAssignments} penugasan tersusun</p>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button type="button" className="btn ghost" onClick={distributeSelected}><Shuffle size={16} />Bagi Merata Senin–Jumat</button>
            <button type="button" className="btn primary" onClick={addSelected}><Check size={16} />Tambah ke {hariDipilih}</button>
          </div>
        </div>
        {message && <p role="status" className="text-sm font-semibold text-sky-800">{message}</p>}
        {storageError && <p role="alert" className="text-sm text-rose-700">{storageError}</p>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Roster mingguan</p><h2 className="mt-1 text-lg font-extrabold text-slate-900">Jadwal Piket</h2></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0F294A]">{totalAssignments} penugasan</span></div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {HARI_PIKET.map((hari, index) => {
            const dayMembers = schedule[hari] || [];
            return <article key={hari} className="card !p-0">
              <button type="button" className="flex w-full items-center justify-between rounded-t-2xl bg-[#0F294A] px-4 py-3 text-left text-white hover:bg-blue-900" onClick={() => setHariDipilih(hari)}>
                <span className="flex items-center gap-2 font-extrabold"><CalendarDays size={16} />{hari}</span><span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold">{dayMembers.length} petugas</span>
              </button>
              <ul className="divide-y divide-slate-100">
                {dayMembers.map((memberId) => {
                  const member = members.find((item) => item.id === memberId);
                  return <li key={memberId} className="flex items-center gap-2 px-4 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-xs font-extrabold text-sky-800">{member?.nama?.charAt(0) || '?'}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{member?.nama || 'Pengurus tidak ditemukan'}</span><span className="block truncate text-xs text-slate-500">{bidang.find((item) => item.id === member?.bidangId)?.nama || 'Bidang tidak tersedia'}</span></span>
                    <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Hapus ${member?.nama || 'pengurus'} dari jadwal ${hari}`} onClick={() => removeAssignment(hari, memberId)}><X size={16} /></button>
                  </li>;
                })}
                {!dayMembers.length && <li className="px-4 py-7 text-center text-xs text-slate-400">{index === 0 ? 'Belum ada petugas terjadwal.' : 'Tambahkan pengurus ke roster hari ini.'}</li>}
              </ul>
            </article>;
          })}
        </div>
      </section>
      </div>

      <section className="card space-y-3">
        <div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700"><HeartPulse size={19} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Tinjauan evaluator</p><h2 className="font-extrabold text-slate-900">Antrean Form Izin Piket</h2><p className="text-sm text-slate-500">Pengganti baru dapat menggantikan jadwal setelah izin disetujui.</p></div></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="relative"><span className="sr-only">Cari nama pengurus</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="field min-h-[44px] pl-9" placeholder="Cari nama pengurus..." value={riwayatSearch} onChange={(event) => setRiwayatSearch(event.target.value)} /></label>
          <select className="field min-h-[44px]" aria-label="Filter bidang riwayat piket" value={riwayatBidang} onChange={(event) => setRiwayatBidang(event.target.value)}><option value="">Semua Bidang</option>{bidang.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}</select>
          <select className="field min-h-[44px]" aria-label="Filter sesi piket" value={riwayatSesi} onChange={(event) => setRiwayatSesi(event.target.value)}><option value="">Semua Sesi</option>{SESI_PIKET_OPTIONS.map((session) => <option key={session.id} value={session.id}>{session.label.replace(' : ', ' / ')}</option>)}</select>
          <select className="field min-h-[44px]" aria-label="Filter status kehadiran" value={riwayatStatus} onChange={(event) => setRiwayatStatus(event.target.value)}><option value="">Semua Status</option><option value="HADIR">Hadir / Tepat Waktu</option><option value="TERLAMBAT">Terlambat</option><option value="IZIN">Izin</option><option value="BELUM_PULANG">Belum Pulang</option></select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-semibold text-slate-500">Menampilkan {filteredPiketPermissions.length + (riwayatStatus === 'IZIN' ? 0 : filteredAttendanceReports.length)} dari {piketPermissions.length + piketReports.length} data piket & izin</span>{hasRiwayatFilter && <button type="button" className="btn ghost !min-h-9 !px-3 !py-1.5 text-xs" onClick={resetRiwayatFilters}>Reset Filter</button>}</div>
        {(riwayatStatus === '' || riwayatStatus === 'IZIN') && filteredPiketPermissions.map((request) => <article key={request.id} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-extrabold text-slate-900">{request.namaPengurus}</h3><span className="mt-1 inline-flex rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-900">{request.bidangPengurus || request.bidang || '-'}</span><p className="mt-1 text-xs text-slate-500">{request.hari}, {request.tanggal || request.tanggalKey}</p><p className="mt-1 text-sm font-semibold text-slate-700">{request.kategoriAlasan}</p></div><span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${request.status === 'Disetujui' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : request.status === 'Ditolak' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{request.status}</span></div>
          <p className="mt-2 text-sm text-slate-700">{request.alasanIzin || request.alasanDetail}</p>
          <div className="mt-3 rounded-xl bg-slate-50 p-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Pengurus Pengganti</p><p className="mt-1 font-bold text-slate-800">{request.namaPengganti}</p><span className="mt-1 inline-flex rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-900">{request.bidangPengganti || '-'}</span>{request.jabatanPengganti && <p className="mt-1 text-xs text-slate-500">{request.jabatanPengganti}</p>}</div>
          {request.status === 'Menunggu Tinjauan' ? reject.id === request.id
            ? <div className="mt-3 flex flex-col gap-2 sm:flex-row"><input autoFocus className="field" placeholder="Catatan penolakan (wajib)" value={reject.note} onChange={(event) => setReject({ id: request.id, note: event.target.value })} /><button className="btn ghost" onClick={() => setReject({ id: '', note: '' })}>Batal</button><button className="btn bg-rose-600 text-white hover:bg-rose-700" disabled={!reject.note.trim()} onClick={() => reviewPermission(request.id, 'Ditolak', reject.note)}>Tolak Izin</button></div>
            : <div className="mt-3 flex gap-2"><button className="btn border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" onClick={() => setReject({ id: request.id, note: '' })}><X size={16} />Tolak</button><button className="btn bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => reviewPermission(request.id, 'Disetujui')}><Check size={16} />Setujui Izin</button></div>
            : <p className="mt-3 text-xs text-slate-500">Ditinjau oleh {request.ditinjauOleh || 'Evaluator'}{request.catatanAdmin ? ` · ${request.catatanAdmin}` : ''}</p>}
        </article>)}
        {!filteredPiketPermissions.length && (riwayatStatus === '' || riwayatStatus === 'IZIN') && <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">{hasRiwayatFilter ? 'Tidak ada data yang cocok dengan filter yang dipilih' : 'Belum ada pengajuan izin piket.'}</p>}
      </section>

      <section className="card space-y-3">
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Rekap kamera</p><h2 className="mt-1 font-extrabold text-slate-900">Bukti Absen Piket Terbaru</h2></div>
        {filteredAttendanceReports.slice(0, 10).map((report) => <article key={report.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center">
          <div className="flex gap-2">{report.fotoMasukUrl && <img src={report.fotoMasukUrl} alt={`Bukti masuk ${report.nama}`} className="size-20 rounded-lg bg-slate-100 object-cover" />}{report.fotoPulangUrl && <img src={report.fotoPulangUrl} alt={`Bukti pulang ${report.nama}`} className="size-20 rounded-lg bg-slate-100 object-cover" />}</div>
          <div className="min-w-0 flex-1"><h3 className="font-bold text-slate-800">{report.nama} · {report.hari} {report.tanggalKey}</h3>{report.simulasiLokasi && <span className="my-1 inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">SIMULASI TESTING · BUKAN BUKTI AKTUAL</span>}<p className="text-xs text-slate-500">Masuk {new Date(report.waktuMasuk).toLocaleString('id-ID')}{report.waktuPulang ? ` · Pulang ${new Date(report.waktuPulang).toLocaleString('id-ID')}` : ''}</p>{report.durasiMenit && <p className="text-xs text-slate-500">Durasi {report.durasiMenit} menit</p>}</div>
          <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${report.status === 'Disetujui' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-sky-200 bg-sky-50 text-sky-700'}`}>{report.status === 'Berjalan' ? 'Berjalan' : 'Selesai'}</span>
        </article>)}
        {!filteredAttendanceReports.length && (riwayatStatus !== 'IZIN') && <div className="space-y-2 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500"><p>{hasRiwayatFilter ? 'Tidak ada data yang cocok dengan filter yang dipilih' : 'Belum ada bukti absen piket.'}</p>{hasRiwayatFilter && <button type="button" className="btn ghost mx-auto !min-h-11" onClick={resetRiwayatFilters}>Reset Filter</button>}</div>}
      </section>
    </div>
  );
}
