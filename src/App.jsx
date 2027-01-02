import { useState } from 'react';
import { BarChart3, BookOpen, CalendarClock, CalendarRange, ClipboardList, CloudOff, Database, HelpCircle, KeyRound, LogOut, Wifi, WifiOff } from 'lucide-react';
import { AuthProvider, useAuth, useLogbook } from './context/AuthContext';
import useOfflineQueue from './hooks/useOfflineQueue';
import LoginPage from './pages/LoginPage';
import PengurusLogbookPage from './pages/PengurusLogbookPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import PiketAttendancePage from './pages/PiketAttendancePage';
import PiketPlanningPage from './pages/PiketPlanningPage';
import MasterDataPage from './pages/MasterDataPage';
import AdminLockGate from './components/AdminLockGate';
import OnDutyPiketWidget from './components/OnDutyPiketWidget';
import BrandHeader from './components/BrandHeader';
import ChangePasswordModal from './components/ChangePasswordModal';
import InstallAppButton from './components/InstallAppButton';
import ArsipDokumenPage from './pages/ArsipDokumenPage';
import PanduanPengurusPage from './pages/PanduanPengurusPage';

const staffTabs = [
  ['Logbook', ClipboardList, PengurusLogbookPage],
  ['Absen Piket', CalendarClock, PiketAttendancePage],
  ['Jadwal Piket', CalendarRange, PiketPlanningPage],
  ['Arsip & SOP', BookOpen, ArsipDokumenPage],
  ['Panduan', HelpCircle, PanduanPengurusPage],
];
const evaluatorTabs = [
  ['Logbook', ClipboardList, PengurusLogbookPage],
  ['Absen Piket', CalendarClock, PiketAttendancePage],
  ['Jadwal Piket', CalendarRange, PiketPlanningPage],
  ['Dashboard', BarChart3, AdminDashboardPage],
  ['Master Data', Database, MasterDataPage],
  ['Arsip & SOP', BookOpen, ArsipDokumenPage],
  ['Panduan', HelpCircle, PanduanPengurusPage],
];
function ProtectedDashboard({ unlocked, onUnlock, onLock, onGoToGuide }) {
  const { sekreConfig } = useLogbook();
  return unlocked
    ? <AdminDashboardPage onLockDashboard={onLock} onGoToGuide={onGoToGuide} />
    : <AdminLockGate expectedPin={sekreConfig.adminPin} onUnlockSuccess={onUnlock} onCancelBack={onLock} />;
}

function Application() {
  const { user, isAuthenticated, isAdminEvaluator, cloudStatus, logout } = useAuth();
  const [tab, setTab] = useState('Logbook');
  const [gateRevision, setGateRevision] = useState(0);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const offline = useOfflineQueue(user?.id);

  if (!isAuthenticated) return <LoginPage />;

  const tabs = isAdminEvaluator ? evaluatorTabs : staffTabs;
  const currentTab = tabs.find((entry) => entry[0] === tab) || tabs[0];
  const [, , Page] = currentTab;
  const lockKey = `logbook-dashboard-unlocked-v1-${user.id}`;
  const dashboardUnlocked = isAdminEvaluator && sessionStorage.getItem(lockKey) === 'true';
  const unlockDashboard = () => {
    sessionStorage.setItem(lockKey, 'true');
    setGateRevision((revision) => revision + 1);
  };
  const lockDashboard = () => {
    sessionStorage.removeItem(lockKey);
    setTab('Logbook');
    setGateRevision((revision) => revision + 1);
  };
  const handleLogout = () => {
    sessionStorage.removeItem(lockKey);
    setTab('Logbook');
    logout();
  };

  return (
    <div className="min-h-screen min-w-0 pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0F172A] text-white shadow-lg shadow-slate-950/10">
        <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-6 md:px-8">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <BrandHeader className="flex-1" />
            <div className="flex shrink-0 items-center gap-1 md:hidden">
              <button aria-label="Ubah Password" title="Ubah Password" className="btn !min-h-11 !px-2.5 !py-2 text-xs text-blue-100 hover:bg-white/10" onClick={() => setPasswordOpen(true)}><KeyRound size={17} /></button>
              <button aria-label="Keluar (Logout)" className="btn !min-h-11 !px-2.5 !py-2 text-xs text-blue-100 hover:bg-white/10" onClick={handleLogout}><LogOut size={17} /><span className="hidden sm:inline">Keluar</span></button>
            </div>
            <div className="hidden min-w-0 items-center gap-2 md:flex">
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold sm:px-2.5 sm:text-xs ${offline.online ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100' : 'border-amber-300/40 bg-amber-400/10 text-amber-100'}`}>
                {offline.online ? <Wifi size={13} /> : <WifiOff size={13} />}{offline.online ? 'Online' : 'Mode Offline'}
                {offline.count > 0 && <span className="ml-1 inline-flex items-center gap-1 border-l border-current/30 pl-1.5"><CloudOff size={12} />{offline.count}</span>}
              </span>
              {cloudStatus === 'connected' && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2 py-1 text-[10px] font-bold text-emerald-100 sm:px-2.5 sm:text-xs"><Database size={13} />Cloud Terhubung</span>}
              {cloudStatus === 'syncing' && <span className="inline-flex items-center gap-1 rounded-full border border-sky-300/30 bg-sky-400/10 px-2 py-1 text-[10px] font-bold text-sky-100 sm:px-2.5 sm:text-xs"><Database size={13} />Menyinkronkan Cloud</span>}
              <div className="hidden max-w-52 text-right lg:block"><p className="truncate text-sm font-bold">{user.nama}</p><p className="truncate text-[11px] text-blue-200">{isAdminEvaluator ? `${user.jabatan} · Evaluator` : `${user.jabatan} · ${user.bidang}`}</p></div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 overflow-x-auto md:hidden">
            <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold ${offline.online ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100' : 'border-amber-300/40 bg-amber-400/10 text-amber-100'}`}>
              {offline.online ? <Wifi size={13} /> : <WifiOff size={13} />}{offline.online ? 'Online' : 'Mode Offline'}
              {offline.count > 0 && <span className="ml-1 inline-flex items-center gap-1 border-l border-current/30 pl-1.5"><CloudOff size={12} />{offline.count}</span>}
            </span>
            {cloudStatus === 'connected' && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2 py-1 text-[10px] font-bold text-emerald-100"><Database size={13} />Cloud Terhubung</span>}
            {cloudStatus === 'syncing' && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-300/30 bg-sky-400/10 px-2 py-1 text-[10px] font-bold text-sky-100"><Database size={13} />Menyinkronkan Cloud</span>}
          </div>
          <nav aria-label="Navigasi desktop" className="mt-3 hidden min-w-0 flex-wrap items-center gap-1 md:flex">
            {tabs.map(([name, Icon]) => <button key={name} onClick={() => setTab(name)} aria-current={currentTab[0] === name ? 'page' : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${currentTab[0] === name ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-200 hover:bg-white/10 hover:text-white'}`}><Icon size={16} />{name}</button>)}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button className="btn !min-h-11 !px-3 !py-2 text-xs text-blue-100 hover:bg-white/10" onClick={() => setPasswordOpen(true)}><KeyRound size={15} />Ubah Password</button>
              <button className="btn !min-h-11 !px-3 !py-2 text-xs text-blue-100 hover:bg-white/10" onClick={handleLogout}><LogOut size={15} />Keluar</button>
            </div>
          </nav>
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 sm:py-7 md:px-8">
        <div className="mb-5 hidden md:block"><p className="text-sm font-semibold text-sky-700">Ruang kerja / {currentTab[0]}</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{currentTab[0] === 'Logbook' ? 'Catat kegiatan pengurus' : currentTab[0] === 'Dashboard' ? 'Monitoring, verifikasi & evaluasi' : currentTab[0] === 'Absen Piket' ? 'Absensi dan bukti piket sekretariat' : currentTab[0] === 'Jadwal Piket' ? 'Jadwal, penugasan & pertukaran piket' : currentTab[0] === 'Arsip & SOP' ? 'Pusat arsip dokumen organisasi' : currentTab[0] === 'Panduan' ? 'Panduan orientasi pengurus' : 'Kelola data organisasi'}</h2></div>
        <div className="mb-5"><OnDutyPiketWidget onBukaTabPiket={() => setTab('Absen Piket')} /></div>
        {Page === AdminDashboardPage
          ? <ProtectedDashboard key={`${user.id}-${currentTab[0]}-${gateRevision}`} unlocked={dashboardUnlocked} onUnlock={unlockDashboard} onLock={lockDashboard} onGoToGuide={() => setTab('Panduan')} />
            : <Page key={`${user.id}-${currentTab[0]}`} />}
      </main>
      <footer className="mx-auto mt-10 flex max-w-7xl flex-col items-center gap-3 border-t border-blue-900/50 px-4 py-4 text-center text-xs text-slate-400 sm:px-6 md:px-8">
        <InstallAppButton className="w-full max-w-xs sm:w-auto" />
        <p>© 2027 • Developed by <span className="font-semibold text-sky-700">HIMESBANG FEB Unsoed</span></p>
      </footer>
      <nav aria-label="Navigasi utama" className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,41,74,0.08)] backdrop-blur md:hidden">
        {tabs.map(([name, Icon]) => <button key={name} onClick={() => setTab(name)} aria-current={currentTab[0] === name ? 'page' : undefined}
          className={`flex min-h-11 min-w-[68px] flex-1 flex-col items-center justify-center gap-1 px-1 py-2.5 text-[9px] font-bold ${currentTab[0] === name ? 'text-[#0F294A]' : 'text-slate-400'}`}><Icon size={19} strokeWidth={currentTab[0] === name ? 2.5 : 2} />{name}</button>)}
      </nav>
      {passwordOpen && <ChangePasswordModal onClose={() => setPasswordOpen(false)} />}
    </div>
  );
}

export default function App() {
  return <AuthProvider><Application /></AuthProvider>;
}
