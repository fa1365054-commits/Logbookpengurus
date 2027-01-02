import { CalendarDays } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import { HARI_PIKET } from '../data/initialData';
import ScrollReveal from '../components/ScrollReveal';

export default function PiketPlanningPage() {
  const { bidang, jadwalPiket, piketAllMembers } = useLogbook();
  const membersById = new Map(piketAllMembers.map((member) => [member.id, member]));
  const totalAssignments = HARI_PIKET.reduce((sum, day) => sum + (jadwalPiket[day] || []).length, 0);

  return (
    <div className="space-y-5">
      <ScrollReveal><section className="card space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><CalendarDays size={19} /></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Roster aktif</p><h2 className="font-extrabold text-slate-900">Jadwal Piket Mingguan</h2><p className="text-sm text-slate-500">Jadwal aktif seluruh pengurus · durasi minimal piket 2 jam.</p></div></div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0F294A]">{totalAssignments} penugasan</span>
        </header>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {HARI_PIKET.map((day) => {
            const dayMembers = (jadwalPiket[day] || []).map((memberId) => membersById.get(memberId)).filter(Boolean);
            return <article key={day} className="overflow-hidden rounded-xl border border-slate-200">
              <header className="flex items-center justify-between bg-[#0F294A] px-4 py-3 text-white"><h3 className="font-extrabold">{day}</h3><span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold">{dayMembers.length}</span></header>
              {dayMembers.length ? <ul className="divide-y divide-slate-100">{dayMembers.map((member) => <li key={member.id} className="px-4 py-3"><p className="font-bold text-slate-800">{member.nama}</p><p className="text-xs text-slate-500">{bidang.find((item) => item.id === member.bidangId)?.nama || member.bidang || 'Bidang belum ditentukan'}</p></li>)}</ul>
                : <p className="p-4 text-sm text-slate-500">Belum ada petugas terjadwal.</p>}
            </article>;
          })}
        </div>
      </section></ScrollReveal>
    </div>
  );
}
