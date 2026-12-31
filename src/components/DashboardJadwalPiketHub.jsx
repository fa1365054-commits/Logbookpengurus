import { useState } from 'react';
import { CalendarDays, Image, Settings2 } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import { bisaAksesAdmin } from '../data/initialData';
import JadwalPiketManager from './JadwalPiketManager';
import PenjadwalanKsmSection from './PenjadwalanKsmSection';
import ReminderPiketPngSection from './ReminderPiketPngSection';

export default function DashboardJadwalPiketHub() {
  const { user } = useLogbook();
  if (!bisaAksesAdmin(user)) return null;
  return <DashboardJadwalPiketAdminContent />;
}

function DashboardJadwalPiketAdminContent() {
  const [subTab, setSubTab] = useState('manual');
  const subTabs = [
    { id: 'manual', label: 'Manual & Daftar Aktif', Icon: CalendarDays },
    { id: 'ksm', label: 'Auto-Schedule KSM', Icon: Settings2 },
    { id: 'reminder', label: 'Reminder PNG Kabinet', Icon: Image },
  ];

  return (
    <section className="card space-y-5">
      <header>
        <p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pengaturan evaluator · admin</p>
        <h2 className="mt-1 text-lg font-extrabold text-slate-900">Manajemen Jadwal Piket</h2>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Fitur admin jadwal piket">
        {subTabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition sm:text-sm ${
              subTab === id
                ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {subTab === 'manual' && <JadwalPiketManager />}
      {subTab === 'ksm' && <PenjadwalanKsmSection />}
      {subTab === 'reminder' && <ReminderPiketPngSection />}
    </section>
  );
}
