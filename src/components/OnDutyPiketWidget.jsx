import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Clock3, Users } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import {
  SEKRETARIAT_CONFIG, getDaftarPengurusOnDuty, getJadwalPiketAktif, getNamaHariIni,
  isHariOperasionalPiket,
} from '../data/initialData';

const formatCountdown = (seconds) => {
  const safeSeconds = Math.max(0, seconds);
  const hours = String(Math.floor(safeSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((safeSeconds % 3600) / 60)).padStart(2, '0');
  const remainder = String(safeSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${remainder}`;
};

const formatEntryTime = (timestamp) => new Date(timestamp).toLocaleTimeString('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});

export default function OnDutyPiketWidget({ onBukaTabPiket }) {
  const { piketAllMembers } = useLogbook();
  const [onDuty, setOnDuty] = useState(getDaftarPengurusOnDuty);
  const [weeklySchedule, setWeeklySchedule] = useState(getJadwalPiketAktif);
  const [now, setNow] = useState(Date.now);
  const refresh = useCallback(() => {
    setOnDuty(getDaftarPengurusOnDuty());
    setWeeklySchedule(getJadwalPiketAktif());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    window.addEventListener('storage', refresh);
    window.addEventListener('piket-status-updated', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('piket-status-updated', refresh);
    };
  }, [refresh]);

  const todayName = getNamaHariIni(new Date(now));
  const todayIsOperational = isHariOperasionalPiket(new Date(now));
  const todayRoster = (todayIsOperational ? weeklySchedule[todayName] || [] : []).map((memberId) =>
    piketAllMembers.find((member) => member.id === memberId)).filter(Boolean);
  const requiredSeconds = SEKRETARIAT_CONFIG.minDurationMinutes * 60;

  return (
    <section className="rounded-2xl border border-blue-900/60 bg-[#0F172A] p-4 text-slate-100 shadow-lg sm:p-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-blue-900/70 pb-3">
        <div className="flex items-center gap-3">
          <span className="relative grid size-3 place-items-center">
            {onDuty.length > 0 && <span className="absolute size-3 animate-ping rounded-full bg-emerald-400/70" />}
            <span className={`relative size-2.5 rounded-full ${onDuty.length > 0 ? 'bg-emerald-400' : 'bg-slate-500'}`} />
          </span>
          <div>
            <h2 className="font-extrabold text-white">Sedang Bertugas Piket</h2>
            <p className="text-xs text-blue-200">{todayIsOperational ? `On-Duty · ${todayName}` : `Hari libur operasional · ${todayName}`}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-700/70 bg-blue-950 px-3 py-1 text-xs font-bold text-blue-100"><Users size={14} />{onDuty.length} aktif</span>
          {onBukaTabPiket && <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-600" onClick={onBukaTabPiket}>Absen Piket<ArrowRight size={14} /></button>}
        </div>
      </header>

      {onDuty.length ? <div className="space-y-3">
        {onDuty.map((member) => {
          const elapsed = Math.max(0, Math.floor((now - member.waktuMasuk) / 1000));
          const remaining = Math.max(0, requiredSeconds - elapsed);
          const completed = remaining === 0;
          const progress = Math.min(100, Math.round((elapsed / requiredSeconds) * 100));
          return <article key={member.userId || member.nama} className="rounded-xl border border-blue-800/70 bg-blue-950/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {member.fotoMasuk
                  ? <img src={member.fotoMasuk} alt={`Bukti masuk ${member.nama}`} className="size-11 shrink-0 rounded-lg border border-blue-700 object-cover" />
                  : <div className="grid size-11 shrink-0 place-items-center rounded-lg border border-blue-700 bg-blue-900 font-extrabold text-blue-100">{member.nama?.slice(0, 2).toUpperCase() || 'P'}</div>}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{member.nama}</p>
                  <p className="truncate text-xs text-blue-200">{member.divisi || 'Pengurus'} · Masuk {formatEntryTime(member.waktuMasuk)} WIB</p>
                  {member.jenisPiket === 'PENGGANTI' && member.namaDigantikan && <span className="mt-1 inline-flex rounded-md border border-amber-700/70 bg-amber-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-200">Pengganti · a.n. {member.namaDigantikan}</span>}
                </div>
              </div>
              <div className="text-right">
                {completed
                  ? <span className="inline-flex rounded-full border border-emerald-700 bg-emerald-950 px-2.5 py-1 text-xs font-bold text-emerald-200">Target 2 Jam Tercapai</span>
                  : <><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Sisa shift</p><p className="font-mono text-sm font-extrabold text-amber-300">{formatCountdown(remaining)}</p></>}
              </div>
            </div>
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-[10px] font-semibold text-slate-400"><span>Progres shift 2 jam</span><span>{progress}%</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full ${completed ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${progress}%` }} /></div>
            </div>
          </article>;
        })}
      </div> : <p className="rounded-xl border border-dashed border-blue-800 bg-slate-950/50 p-4 text-center text-sm text-slate-300">Belum ada pengurus yang sedang bertugas.</p>}

      {todayRoster.length > 0 && <div className="mt-4 border-t border-blue-900/70 pt-3">
        <p className="mb-2 text-xs font-bold text-slate-300">Roster hari ini · {todayName}</p>
        <div className="flex flex-wrap gap-2">
          {todayRoster.map((member) => {
            const present = onDuty.some((active) => active.userId === member.id);
            return <span key={member.id} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${present ? 'border-emerald-700 bg-emerald-950 text-emerald-200' : 'border-slate-700 bg-slate-800 text-slate-300'}`}>
              <span className={`size-1.5 rounded-full ${present ? 'bg-emerald-400' : 'bg-slate-500'}`} />{member.nama} · {present ? 'Hadir' : 'Belum hadir'}
            </span>;
          })}
        </div>
      </div>}
    </section>
  );
}
