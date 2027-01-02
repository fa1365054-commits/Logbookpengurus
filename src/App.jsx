import { useState } from 'react';
import { BarChart3, BookOpen, CalendarCheck, CalendarClock, CalendarRange, ClipboardList, CloudOff, Database, FileText, FolderOpen, HelpCircle, Home, KeyRound, LogOut, User, Wifi, WifiOff } from 'lucide-react';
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
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';

const staffTabs = [
  ['Beranda', Home, DashboardPage],
  ['Logbook', ClipboardList, PengurusLogbookPage],
  ['Absen Piket', CalendarClock, PiketAttendancePage],
  ['Jadwal Piket', CalendarRange, PiketPlanningPage],
  ['Arsip & SOP', BookOpen, ArsipDokumenPage],
  ['Panduan', HelpCircle, PanduanPengurusPage],
  ['Profil', User, ProfilePage],
];
const evaluatorTabs = [
  ['Beranda', Home, DashboardPage],
  ['Logbook', ClipboardList, PengurusLogbookPage],
  ['Absen Piket', CalendarClock, PiketAttendancePage],
  ['Jadwal Piket', CalendarRange, PiketPlanningPage],
  ['Dashboard', BarChart3, AdminDashboardPage],
  ['Master Data', Database, MasterDataPage],
  ['Arsip & SOP', BookOpen, ArsipDokumenPage],
  ['Panduan', HelpCircle, PanduanPengurusPage],
  ['Profil', User, ProfilePage],
];
function ProtectedDashboard({ unlocked, onUnlock, onLock, onGoToGuide }) {
  const { sekreConfig } = useLogbook();
  return unlocked
    ? <AdminDashboardPage onLockDashboard={onLock} onGoToGuide={onGoToGuide} />
    : <AdminLockGate expectedPin={sekreConfig.adminPin} onUnlockSuccess={onUnlock} onCancelBack={onLock} />;
}

function Application() {
  const { user, isAuthenticated, isAdminEvaluator, cloudStatus, logout } = useAuth();
  const [tab, setTab] = useState('Beranda');
  const [gateRevision, setGateRevision] = useState(0);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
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
    setTab('Beranda');
    setGateRevision((revision) => revision + 1);
  };
  const handleLogout = () => {
    sessionStorage.removeItem(lockKey);
    setTab('Beranda');
    setProfileMenuOpen(false);
    logout();
  };
  const navigate = (nextTab) => {
    setProfileMenuOpen(false);
    setTab(nextTab);
  };
  const mobileTabs = [
    ['Beranda', Home],
    ['Absen Piket', CalendarCheck],
    ['Logbook', FileText],
    ['Arsip & SOP', FolderOpen],
  ];
  const profileRouteActive = profileMenuOpen
    || !mobileTabs.some(([name]) => name === currentTab[0]);

  return (
    <div className="min-h-screen min-w-0 pb-24 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0F172A] text-white shadow-lg shadow-slate-950/10">
        <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-6 md:px-8">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <BrandHeader className="flex-1" />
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
            {tabs.filter(([name]) => name !== 'Profil').map(([name, Icon]) => <button key={name} onClick={() => setTab(name)} aria-current={currentTab[0] === name ? 'page' : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${currentTab[0] === name ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-200 hover:bg-white/10 hover:text-white'}`}><Icon size={16} />{name}</button>)}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button className="btn !min-h-11 !px-3 !py-2 text-xs text-blue-100 hover:bg-white/10" onClick={() => setPasswordOpen(true)}><KeyRound size={15} />Ubah Password</button>
              <button className="btn !min-h-11 !px-3 !py-2 text-xs text-blue-100 hover:bg-white/10" onClick={handleLogout}><LogOut size={15} />Keluar</button>
            </div>
          </nav>
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 sm:py-7 md:px-8">
        <div className="mb-5 hidden md:block"><p className="text-sm font-semibold text-sky-700">Ruang kerja / {currentTab[0]}</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{currentTab[0] === 'Beranda' ? 'Ringkasan aktivitas pengurus' : currentTab[0] === 'Logbook' ? 'Catat kegiatan pengurus' : currentTab[0] === 'Dashboard' ? 'Monitoring, verifikasi & evaluasi' : currentTab[0] === 'Absen Piket' ? 'Absensi dan bukti piket sekretariat' : currentTab[0] === 'Jadwal Piket' ? 'Jadwal, penugasan & pertukaran piket' : currentTab[0] === 'Arsip & SOP' ? 'Pusat arsip dokumen organisasi' : currentTab[0] === 'Panduan' ? 'Panduan orientasi pengurus' : currentTab[0] === 'Profil' ? 'Kelola foto profil pengurus' : 'Kelola data organisasi'}</h2></div>
        {currentTab[0] !== 'Beranda' && <div className="mb-5"><OnDutyPiketWidget onBukaTabPiket={() => navigate('Absen Piket')} /></div>}
        {Page === AdminDashboardPage
          ? <ProtectedDashboard key={`${user.id}-${currentTab[0]}-${gateRevision}`} unlocked={dashboardUnlocked} onUnlock={unlockDashboard} onLock={lockDashboard} onGoToGuide={() => navigate('Panduan')} />
            : <Page key={`${user.id}-${currentTab[0]}`} onNavigate={navigate} />}
      </main>
      <footer className="mx-auto mt-10 flex max-w-7xl flex-col items-center gap-3 border-t border-blue-900/50 px-4 py-4 text-center text-xs text-slate-400 sm:px-6 md:px-8">
        <InstallAppButton className="w-full max-w-xs sm:w-auto" />
        <p>© 2027 • Developed by <span className="font-semibold text-sky-700">HIMESBANG FEB Unsoed</span></p>
      </footer>
      {profileMenuOpen && <div className="fixed right-3 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl md:hidden" style={{ bottom: 'calc(4.75rem + env(safe-area-inset-bottom))' }} role="menu" aria-label="Menu Profil">
        <div className="border-b border-slate-100 px-3 py-2"><p className="truncate text-sm font-extrabold text-slate-900">{user.nama}</p><p className="text-xs text-slate-500">{user.jabatan} · {user.bidang}</p></div>
        {[
          ['Profil', User],
          ['Panduan', HelpCircle],
          ['Jadwal Piket', CalendarRange],
          ...(isAdminEvaluator ? [['Dashboard', BarChart3], ['Master Data', Database]] : []),
        ].map(([name, Icon]) => <button key={name} type="button" role="menuitem" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#1e3a8a]" onClick={() => navigate(name)}><Icon size={17} />{name}</button>)}
        <button type="button" role="menuitem" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => { setProfileMenuOpen(false); setPasswordOpen(true); }}><KeyRound size={17} />Ubah Password</button>
        <button type="button" role="menuitem" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50" onClick={handleLogout}><LogOut size={17} />Keluar</button>
      </div>}
      <nav aria-label="Navigasi utama" className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,41,74,0.08)] backdrop-blur-md md:hidden">
        {mobileTabs.map(([name, Icon]) => {
          const active = currentTab[0] === name;
          return <button key={name} type="button" onClick={() => navigate(name)} aria-current={active ? 'page' : undefined}
            className={`flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center text-[9px] leading-tight ${active ? 'font-semibold text-[#1e3a8a]' : 'text-slate-500'}`}><Icon size={20} strokeWidth={1.75} /><span className="mt-1 text-center">{name === 'Absen Piket' ? 'Piket' : name}</span>{active && <span aria-hidden="true" className="mt-1 h-0.5 w-5 rounded-full bg-[#1e3a8a]" />}</button>;
        })}
        <button type="button" aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen((open) => !open)}
          className={`flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center text-[9px] leading-tight ${profileRouteActive ? 'font-semibold text-[#1e3a8a]' : 'text-slate-500'}`}><User size={20} strokeWidth={1.75} /><span className="mt-1">Profil</span>{profileRouteActive && <span aria-hidden="true" className="mt-1 h-0.5 w-5 rounded-full bg-[#1e3a8a]" />}</button>
      </nav>
      {passwordOpen && <ChangePasswordModal onClose={() => setPasswordOpen(false)} />}
    </div>
  );
}

export default function App() {
  return <AuthProvider><Application /></AuthProvider>;
}
