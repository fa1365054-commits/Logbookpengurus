import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Camera, Clock3, HeartPulse, MapPin, RotateCcw, Save, Settings2, Wifi, WifiOff } from 'lucide-react';
import FormIzinPiketModal from '../components/FormIzinPiketModal';
import PiketProofCamera from '../components/PiketProofCamera';
import PanelTukarJadwalPiket from '../components/PanelTukarJadwalPiket';
import ScrollReveal from '../components/ScrollReveal';
import { useLogbook } from '../context/AuthContext';
import {
  KOORDINAT_STORAGE_KEY, RADIUS_STORAGE_KEY, SEKRETARIAT_CONFIG,
  bisaKelolaPengaturanPiket, formatTanggalLengkapID, getDaftarJadwalTerlewat,
  getTanggalOperasionalTerdekat, isHariOperasionalPiket,
  getKoordinatSekretariat, getKandidatDigantikanHariIni, simpanRiwayatPiketSelesai,
  tandaiJadwalTerlewatLunas,
} from '../data/initialData';
import useOfflineQueue from '../hooks/useOfflineQueue';
import { haversineDistance } from '../utils/geoValidator';

const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const localDateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const clock = (seconds) => `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
const getInitialRadius = (fallback) => {
  const storedRadius = localStorage.getItem(RADIUS_STORAGE_KEY);
  const parsedRadius = Number(storedRadius);
  return storedRadius !== null && Number.isFinite(parsedRadius) && parsedRadius >= 5 && parsedRadius <= 500
    ? parsedRadius
    : Number(fallback) || 10;
};

export default function PiketAttendancePage() {
  const {
    user, isAdminEvaluator, piketConfig, piketRosterHariIni, piketPengurusOptions,
    piketSubstitutions, piketReports, piketPermissions, activePiket, bidang,
    sekreConfig, updateSekreConfig, storageError,
    savePiketCheckIn, savePiketCheckOut, submitPiketPermission, syncOfflineNow,
  } = useLogbook();
  const offline = useOfflineQueue(user.id);
  const [now, setNow] = useState(Date.now());
  const [location, setLocation] = useState(null);
  const [simulateSekreLocation, setSimulateSekreLocation] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [cameraAction, setCameraAction] = useState('');
  const [jenisPiket, setJenisPiket] = useState('BIASA');
  const [sumberPengganti, setSumberPengganti] = useState('HARI_INI');
  const [tanggalPengganti, setTanggalPengganti] = useState(() => getTanggalOperasionalTerdekat());
  const [idTerlewatDipilih, setIdTerlewatDipilih] = useState('');
  const [refreshTerlewat, setRefreshTerlewat] = useState(0);
  const [pilihanRekan, setPilihanRekan] = useState('');
  const [namaDigantikan, setNamaDigantikan] = useState('');
  const [catatanPengganti, setCatatanPengganti] = useState('');
  const [izinOpen, setIzinOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [radiusMax, setRadiusMax] = useState(() => getInitialRadius(piketConfig.radiusMeters));
  const [radiusDraft, setRadiusDraft] = useState('');
  const [radiusEditorOpen, setRadiusEditorOpen] = useState(false);
  const [radiusNotice, setRadiusNotice] = useState('');
  const [koordinatSekretariat, setKoordinatSekretariat] = useState(getKoordinatSekretariat);
  const [coordinateNotice, setCoordinateNotice] = useState('');
  const canEditRadius = bisaKelolaPengaturanPiket(user.role);
  const date = new Date(now);
  const todayKey = localDateKey(date);
  const todayName = WEEKDAYS[date.getDay()];
  const hariIniOperasional = isHariOperasionalPiket(date);
  const tanggalPenggantiValid = isHariOperasionalPiket(tanggalPengganti);
  const locationSimulated = import.meta.env.DEV && simulateSekreLocation;
  const currentLocation = locationSimulated ? {
    latitude: koordinatSekretariat.latitude,
    longitude: koordinatSekretariat.longitude,
    accuracy: 0,
  } : location;
  const distanceMeters = useMemo(() => currentLocation ? haversineDistance(
    { latitude: currentLocation.latitude, longitude: currentLocation.longitude },
    koordinatSekretariat,
  ) : null, [
    currentLocation?.latitude, currentLocation?.longitude,
    koordinatSekretariat.latitude, koordinatSekretariat.longitude,
  ]);
  const withinRadius = distanceMeters !== null && distanceMeters <= radiusMax;
  const isOnRoster = piketRosterHariIni.some((member) => member.id === user.id);
  const approvedLeave = piketPermissions.some((request) =>
    request.tanggalKey === todayKey && request.pengurusId === user.id && request.status === 'Disetujui');
  const approvedSubstitutionRequest = piketSubstitutions.find((request) =>
    request.tanggalKey === todayKey && request.penggantiId === user.id && request.status === 'Disetujui');
  const approvedSubstitution = Boolean(approvedSubstitutionRequest);
  const kandidatDigantikan = useMemo(
    () => getKandidatDigantikanHariIni(todayName, user.nama),
    [todayName, user.nama, piketReports, piketPermissions, piketRosterHariIni],
  );
  const daftarJadwalTerlewat = useMemo(() => {
    void refreshTerlewat;
    return getDaftarJadwalTerlewat(30).sort((first, second) => {
      const firstOwn = first.nama.toLocaleLowerCase('id-ID') === user.nama.toLocaleLowerCase('id-ID');
      const secondOwn = second.nama.toLocaleLowerCase('id-ID') === user.nama.toLocaleLowerCase('id-ID');
      return Number(secondOwn) - Number(firstOwn);
    });
  }, [refreshTerlewat, user.nama]);
  const detailTerlewatTerpilih = daftarJadwalTerlewat.find((item) => item.id === idTerlewatDipilih) || null;
  const selectedReplacementName = sumberPengganti === 'TERLEWAT'
    ? detailTerlewatTerpilih?.nama || ''
    : pilihanRekan === '__MANUAL__' ? namaDigantikan.trim() : pilihanRekan.trim();
  const selectedReplacementAllowed = sumberPengganti === 'TERLEWAT'
    ? Boolean(detailTerlewatTerpilih)
    : kandidatDigantikan.some((candidate) =>
      candidate.nama.toLocaleLowerCase('id-ID') === selectedReplacementName.toLocaleLowerCase('id-ID'))
      || (approvedSubstitution && (
        approvedSubstitutionRequest.namaPengurus?.toLocaleLowerCase('id-ID')
          === selectedReplacementName.toLocaleLowerCase('id-ID')
        || piketPengurusOptions.some((person) =>
          person.id === approvedSubstitutionRequest.pengurusId
          && person.nama.toLocaleLowerCase('id-ID') === selectedReplacementName.toLocaleLowerCase('id-ID'))
      ))
      || (pilihanRekan === '__MANUAL__' && Boolean(selectedReplacementName));
  const canAttend = jenisPiket === 'BIASA'
    ? hariIniOperasional && !approvedLeave && isOnRoster
    : hariIniOperasional && tanggalPenggantiValid && !approvedLeave
      && Boolean(selectedReplacementName) && selectedReplacementAllowed;
  const bolehMasuk = !activePiket && withinRadius && (canAttend || locationSimulated);
  const statusJenisPiket = activePiket?.jenisPiket || jenisPiket;
  const elapsedSeconds = activePiket ? Math.max(0, Math.floor((now - new Date(activePiket.waktuMasuk).getTime()) / 1000)) : 0;
  const requiredSeconds = Number(piketConfig.minDurasiMenit) * 60;
  const canClockOut = Boolean(activePiket && hariIniOperasional && elapsedSeconds >= requiredSeconds);
  const todayPermission = piketPermissions.find((request) =>
    request.pengurusId === user.id && request.tanggalKey === todayKey && request.status !== 'Ditolak');
  const personalReports = useMemo(() => piketReports
    .filter((report) => report.memberId === user.id)
    .sort((a, b) => new Date(b.waktuMasuk).getTime() - new Date(a.waktuMasuk).getTime()), [piketReports, user.id]);

  useEffect(() => {
    if (!activePiket && approvedSubstitution && !isOnRoster && approvedSubstitutionRequest.namaPengurus) {
      setJenisPiket('PENGGANTI');
      setPilihanRekan(approvedSubstitutionRequest.namaPengurus);
      setNamaDigantikan(approvedSubstitutionRequest.namaPengurus);
    }
  }, [activePiket, approvedSubstitution, approvedSubstitutionRequest, isOnRoster]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new Event('piket-status-updated'));
  }, [activePiket]);

  useEffect(() => {
    const refresh = () => setRefreshTerlewat((value) => value + 1);
    window.addEventListener('piket-status-updated', refresh);
    return () => window.removeEventListener('piket-status-updated', refresh);
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError('Perangkat tidak mendukung layanan GPS.');
      return undefined;
    }
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setGpsError('');
      },
      (error) => setGpsError(error.message || 'Izinkan akses lokasi untuk membaca GPS.'),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const confirmCapture = async (proof) => {
    const piketProof = cameraAction === 'masuk'
      ? {
        ...proof,
        jenisPiket,
        sumberPengganti: jenisPiket === 'PENGGANTI'
          ? sumberPengganti === 'TERLEWAT'
            ? 'TERLEWAT'
            : pilihanRekan === '__MANUAL__' ? 'HARI_INI_MANUAL' : 'HARI_INI'
          : '',
        namaDigantikan: jenisPiket === 'PENGGANTI' ? selectedReplacementName : '',
        catatanPengganti: jenisPiket === 'PENGGANTI' ? catatanPengganti.trim() : '',
        tanggalPengganti: jenisPiket === 'PENGGANTI' ? tanggalPengganti : todayKey,
        tanggalPenggantiFormatted: formatTanggalLengkapID(
          jenisPiket === 'PENGGANTI' ? tanggalPengganti : todayKey,
        ),
        idJadwalTerlewat: jenisPiket === 'PENGGANTI' && sumberPengganti === 'TERLEWAT'
          ? detailTerlewatTerpilih?.id || ''
          : '',
        jadwalAsalTerlewat: jenisPiket === 'PENGGANTI' && sumberPengganti === 'TERLEWAT'
          ? detailTerlewatTerpilih
          : null,
      }
      : proof;
    const action = cameraAction;
    const result = cameraAction === 'masuk'
      ? await savePiketCheckIn(piketProof)
      : await savePiketCheckOut(piketProof);
    setCameraAction('');
    if (result.status === 'error') {
      setMessage(result.message);
      return;
    }
    let completionWarning = '';
    if (action === 'pulang' && result.record) {
      if (!simpanRiwayatPiketSelesai({
        memberId: result.record.memberId,
        nama: result.record.nama,
        tanggalIso: result.record.tanggalKey,
        waktuPulang: result.record.waktuPulang,
        jenisPiket: result.record.jenisPiket,
        idJadwalTerlewat: result.record.idJadwalTerlewat || '',
      })) {
        completionWarning = ' Riwayat piket selesai gagal disimpan pada perangkat.';
      }
      if (result.record.idJadwalTerlewat && !tandaiJadwalTerlewatLunas(result.record.idJadwalTerlewat, {
        digantikanOleh: user.nama,
        tanggalPengganti: result.record.tanggalPengganti,
        tanggalPenggantiFormatted: result.record.tanggalPenggantiFormatted,
        reportId: result.record.id,
      })) {
        completionWarning += ' Jadwal terlewat belum dapat ditandai lunas; periksa penyimpanan browser.';
      }
      setRefreshTerlewat((value) => value + 1);
    }
    setMessage((action === 'masuk'
      ? result.status === 'queued' ? 'Absen masuk tersimpan di antrean offline.' : 'Absen masuk berhasil. Timer piket dimulai.'
      : result.status === 'queued' ? 'Absen pulang tersimpan di antrean offline.' : 'Absen pulang berhasil dan poin piket tercatat.') + completionWarning);
    await offline.refresh();
  };

  const submitLeave = async (form) => {
    const result = await submitPiketPermission(form);
    if (result.status !== 'error') await offline.refresh();
    return result;
  };

  const synchronize = async () => {
    setSyncing(true);
    try {
      const result = await syncOfflineNow();
      await offline.refresh();
      setMessage(result.synced
        ? `${result.synced} bukti piket disinkronkan${result.failed ? `; ${result.failed} masih mengantre` : ''}.`
        : result.failed ? `${result.failed} bukti piket masih mengantre.` : 'Tidak ada bukti piket yang perlu disinkronkan.');
    } finally {
      setSyncing(false);
    }
  };

  const saveRadius = (requestedRadius = radiusDraft) => {
    const nextRadius = Number(requestedRadius);
    if (!Number.isInteger(nextRadius) || nextRadius < 5 || nextRadius > 500) {
      setRadiusNotice('Masukkan radius bilangan bulat antara 5 dan 500 meter.');
      return;
    }

    const previousRadius = localStorage.getItem(RADIUS_STORAGE_KEY);
    try {
      localStorage.setItem(RADIUS_STORAGE_KEY, String(nextRadius));
    } catch (error) {
      setRadiusNotice(`Radius gagal disimpan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return;
    }

    if (!updateSekreConfig({ ...sekreConfig, radiusMeters: nextRadius })) {
      try {
        if (previousRadius === null) localStorage.removeItem(RADIUS_STORAGE_KEY);
        else localStorage.setItem(RADIUS_STORAGE_KEY, previousRadius);
      } catch (error) {
        setRadiusNotice(`Pengaturan radius gagal disimpan dan nilai lokal lama tidak dapat dipulihkan: ${error.message || 'kesalahan penyimpanan.'}`);
        return;
      }
      setRadiusNotice(storageError || 'Pengaturan radius gagal disimpan.');
      return;
    }

    setRadiusMax(nextRadius);
    setRadiusDraft(String(nextRadius));
    setRadiusNotice(`Radius piket disimpan: ${nextRadius} meter.`);
    setRadiusEditorOpen(false);
  };

  const calibrateFromCurrentGps = () => {
    if (!location) {
      setCoordinateNotice('Koordinat GPS perangkat belum tersedia.');
      return;
    }
    const nextCoordinates = { latitude: location.latitude, longitude: location.longitude };
    try {
      localStorage.setItem(KOORDINAT_STORAGE_KEY, JSON.stringify(nextCoordinates));
    } catch (error) {
      setCoordinateNotice(`Koordinat gagal disimpan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return;
    }
    setKoordinatSekretariat(nextCoordinates);
    setSimulateSekreLocation(false);
    setCoordinateNotice('Titik sekretariat berhasil dikalibrasi dari GPS perangkat.');
    window.dispatchEvent(new Event('piket-status-updated'));
  };

  const resetCoordinates = () => {
    try {
      localStorage.removeItem(KOORDINAT_STORAGE_KEY);
    } catch (error) {
      setCoordinateNotice(`Koordinat default gagal dipulihkan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return;
    }
    const defaultCoordinates = {
      latitude: SEKRETARIAT_CONFIG.latitude,
      longitude: SEKRETARIAT_CONFIG.longitude,
    };
    setKoordinatSekretariat(defaultCoordinates);
    setSimulateSekreLocation(false);
    setCoordinateNotice('Titik koordinat sekretariat dikembalikan ke nilai default.');
    window.dispatchEvent(new Event('piket-status-updated'));
  };

  return (
    <div className="space-y-5">
      <ScrollReveal direction="fade" duration={400}><header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Piket Sekretariat</p><h2 className="mt-1 text-xl font-extrabold text-slate-900">Absen Piket Pengurus</h2><p className="mt-1 text-sm text-slate-500">Bukti masuk dan pulang wajib diambil langsung dari kamera perangkat.</p></div>
        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${offline.online ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{offline.online ? <Wifi size={14} /> : <WifiOff size={14} />}{offline.online ? 'Online' : 'Mode Offline'}{offline.count > 0 && ` · ${offline.count} antrean`}</span>
      </header></ScrollReveal>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)]">
      <ScrollReveal>
      <section className="card space-y-4">
        <div className="flex items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><CalendarDays size={19} /></div><div><h3 className="font-extrabold text-slate-900">Jadwal Hari Ini · {todayName}</h3><p className="text-sm text-slate-500">{date.toLocaleDateString('id-ID', { dateStyle: 'full' })} · {piketConfig.namaSekretariat}</p></div></div>{canEditRadius && <button type="button" className="btn min-h-11 shrink-0 border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F294A] hover:bg-slate-50" onClick={() => { setRadiusEditorOpen((open) => !open); setRadiusDraft(String(radiusMax)); setRadiusNotice(''); }}><Settings2 size={15} />{radiusEditorOpen ? 'Tutup' : 'Edit Radius'}</button>}</div>
        {canEditRadius && radiusEditorOpen && <div className="rounded-xl border border-blue-100 bg-slate-50 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-40 flex-1 text-sm font-bold text-slate-700">Batas radius (meter)
              <input type="number" min="5" max="500" step="1" value={radiusDraft} onChange={(event) => setRadiusDraft(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-900 outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-900/15" />
            </label>
            <div className="flex flex-wrap gap-2" aria-label="Preset radius">
              {[10, 15, 25, 50].map((preset) => <button key={preset} type="button" className={`min-h-11 rounded-lg border px-3 text-xs font-bold ${Number(radiusDraft) === preset ? 'border-blue-900 bg-blue-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-blue-50'}`} onClick={() => setRadiusDraft(String(preset))}>{preset} m</button>)}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn min-h-11 bg-[#0F294A] px-4 text-sm text-white hover:bg-blue-900" onClick={() => saveRadius()}><Save size={15} />Simpan Radius</button>
            <button type="button" className="btn min-h-11 border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-100" onClick={() => { setRadiusDraft('10'); saveRadius(10); }}><RotateCcw size={15} />Reset ke 10m</button>
          </div>
          {radiusNotice && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{radiusNotice}</p>}
          <section className="mt-5 border-t border-slate-200 pt-4">
            <h4 className="font-extrabold text-[#0F294A]">Kalibrasi Titik Koordinat Sekretariat</h4>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Koordinat sekretariat aktif</p>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-800">{koordinatSekretariat.latitude.toFixed(6)}, {koordinatSekretariat.longitude.toFixed(6)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">GPS perangkat saat ini</p>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-800">{location ? `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}` : 'Menunggu koordinat GPS…'}</p>
                <p className="mt-1 text-xs text-slate-500">{location ? `Akurasi ±${Math.round(location.accuracy)} meter` : 'Akurasi belum tersedia'}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn min-h-11 bg-[#0F294A] px-3 text-xs text-white hover:bg-blue-900" disabled={!location} onClick={calibrateFromCurrentGps}><MapPin size={15} />Kalibrasi dari GPS Sekarang</button>
              <button type="button" className="btn min-h-11 border border-slate-300 bg-white px-3 text-xs text-slate-700 hover:bg-slate-100" onClick={resetCoordinates}><RotateCcw size={15} />Reset Koordinat Default</button>
            </div>
            {coordinateNotice && <p role="status" className="mt-3 text-sm font-semibold text-slate-700">{coordinateNotice}</p>}
          </section>
        </div>}
        {piketRosterHariIni.length ? <div className="flex flex-wrap gap-2">{piketRosterHariIni.map((member) => <span key={member.id} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${member.id === user.id ? 'border-blue-200 bg-blue-50 text-[#0F294A]' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>{member.nama}{member.id === user.id ? ' · Anda' : ''}</span>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Belum ada roster yang ditetapkan untuk hari ini.</p>}
        {approvedSubstitution && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Izin pengganti Anda telah disetujui. Anda dapat melakukan absen untuk jadwal ini.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500"><MapPin size={14} className="mr-1 inline" />Jarak dari sekretariat</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{distanceMeters === null ? '—' : `${Math.round(distanceMeters)} m`}</p>
              </div>
              {import.meta.env.DEV && <button type="button" className={`min-h-11 rounded-lg border px-2.5 py-2 text-[10px] font-bold ${locationSimulated ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`} onClick={() => { setSimulateSekreLocation((active) => !active); setMessage(''); }}>
                {locationSimulated ? 'Kembali ke GPS langsung' : 'Simulasi Lokasi di Sekre (Testing)'}
              </button>}
            </div>
            <p className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${withinRadius ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{withinRadius ? `Dalam radius ${radiusMax} m` : `Batas radius ${radiusMax} m`}</p>
            {currentLocation && <p className="mt-1 text-xs text-slate-500">Akurasi GPS ±{Math.round(currentLocation.accuracy)} m</p>}
            {locationSimulated && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-800">Mode testing aktif: koordinat disimulasikan di sekretariat. Bukti akan ditandai sebagai simulasi.</p>}
            {gpsError && <p role="alert" className="mt-2 text-xs text-rose-700">{gpsError}</p>}
          </div>
          {!activePiket && <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1.5 md:col-span-2" role="group" aria-label="Pilih jenis piket">
            {[
              ['BIASA', 'Piket Biasa'],
              ['PENGGANTI', 'Piket Pengganti'],
            ].map(([value, label]) => <button key={value} type="button" onClick={() => setJenisPiket(value)}
              className={`min-h-11 rounded-lg px-3 text-xs font-extrabold transition sm:text-sm ${jenisPiket === value ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-slate-900'}`}>
              {label}
            </button>)}
          </div>}
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500"><Clock3 size={14} className="mr-1 inline" />Status piket · {statusJenisPiket === 'PENGGANTI' ? 'Piket Pengganti' : 'Piket Biasa'}</p>
            {activePiket ? <>
              <p className="mt-1 font-extrabold text-[#0F294A]">Piket berlangsung · {clock(elapsedSeconds)}</p>
              {activePiket.jenisPiket === 'PENGGANTI' && <p className="mt-1 inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800">Pengganti · a.n. {activePiket.namaDigantikan}</p>}
              <p className="mt-1 text-xs text-slate-500">{elapsedSeconds >= requiredSeconds ? 'Durasi minimum tercapai.' : `Sisa ${Math.ceil((requiredSeconds - elapsedSeconds) / 60)} menit dari minimum ${piketConfig.minDurasiMenit} menit.`}</p>
              {!hariIniOperasional && <p role="alert" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Operasional piket libur Sabtu dan Minggu. Absen Pulang tersedia kembali pada hari Senin–Jumat.</p>}
            </> : <>
              {jenisPiket === 'BIASA' ? <>
                {!hariIniOperasional
                  ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-sm font-extrabold text-[#0F172A]">Tidak Ada Jadwal Piket (Hari Libur / Akhir Pekan — Jadwal piket hanya Senin–Jumat)</p>
                    {!locationSimulated && <p className="mt-1 text-xs text-slate-700">Untuk mencoba atau melaksanakan piket di luar jadwal reguler, pilih tab Piket Pengganti.</p>}
                  </div>
                  : <>
                    <p className={`mt-1 font-extrabold ${canAttend ? 'text-emerald-700' : 'text-slate-800'}`}>{canAttend ? `Jadwal Piket Aktif (${todayName})` : 'Tidak ada jadwal piket aktif'}</p>
                    <p className="mt-1 text-xs text-slate-500">{canAttend ? 'Anda terdaftar pada roster hari ini. Pastikan GPS berada di dalam radius sekretariat.' : approvedLeave ? 'Izin Anda disetujui; pilih Piket Pengganti jika akan mengambil shift rekan.' : 'Pilih Piket Pengganti untuk membantu pengurus yang terjadwal hari ini.'}</p>
                  </>}
              </> : <div className="mt-3 space-y-3">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
                  <label className="block text-xs font-bold text-[#0F172A]">Tanggal Pelaksanaan Piket Pengganti
                    <input type="date" required value={tanggalPengganti} onChange={(event) => setTanggalPengganti(event.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-blue-950/15" />
                  </label>
                  <p className="mt-1.5 text-xs font-semibold text-blue-900">Terpilih: {formatTanggalLengkapID(tanggalPengganti)}</p>
                  {!tanggalPenggantiValid && <p role="alert" className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700">Jadwal piket hanya berlaku hari Senin sampai Jumat. Silakan pilih tanggal pada hari kerja.</p>}
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  <button type="button" onClick={() => { setSumberPengganti('TERLEWAT'); setPilihanRekan(''); }}
                    className={`min-h-11 rounded-lg px-2 text-xs font-extrabold transition ${sumberPengganti === 'TERLEWAT' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>
                    Tebus / Ganti Jadwal Piket Terlewat
                  </button>
                  <button type="button" onClick={() => { setSumberPengganti('HARI_INI'); setIdTerlewatDipilih(''); }}
                    className={`min-h-11 rounded-lg px-2 text-xs font-extrabold transition ${sumberPengganti === 'HARI_INI' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>
                    Gantikan Jadwal Hari Ini / Input Manual
                  </button>
                </div>
                {sumberPengganti === 'TERLEWAT' ? <div>
                  <label className="block text-xs font-bold text-slate-700">Jadwal Piket yang Terlewat
                    <select value={idTerlewatDipilih} onChange={(event) => setIdTerlewatDipilih(event.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-900 outline-none focus:border-[#0F172A] focus:bg-white focus:ring-2 focus:ring-blue-950/15">
                      <option value="">Pilih jadwal yang akan ditebus</option>
                      {daftarJadwalTerlewat.map((item) => {
                        const ownSchedule = item.nama.toLocaleLowerCase('id-ID') === user.nama.toLocaleLowerCase('id-ID');
                        return <option key={item.id} value={item.id}>
                          {ownSchedule ? '[Jadwal Anda] ' : ''}{item.nama} — {item.tanggalLengkap}
                        </option>;
                      })}
                    </select>
                  </label>
                  {detailTerlewatTerpilih
                    ? <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">
                      <p className="font-bold">{detailTerlewatTerpilih.nama.toLocaleLowerCase('id-ID') === user.nama.toLocaleLowerCase('id-ID')
                        ? 'Menebus jadwal Anda yang terlewat'
                        : `Menggantikan jadwal ${detailTerlewatTerpilih.nama} yang terlewat`}</p>
                      <p className="mt-1">Asal: <span className="font-semibold">{detailTerlewatTerpilih.hari}, {detailTerlewatTerpilih.tanggalLengkap}</span></p>
                      <p>Pelaksanaan: <span className="font-semibold">{formatTanggalLengkapID(tanggalPengganti)}</span></p>
                    </div>
                    : <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      {daftarJadwalTerlewat.length ? 'Pilih jadwal terlewat milik Anda atau rekan pengurus.' : 'Tidak ada jadwal terlewat yang masih menjadi tanggungan dalam 30 hari terakhir.'}
                    </p>}
                </div> : kandidatDigantikan.length === 0 ? <label className="block text-xs font-bold text-slate-700">Ketik Nama Pengurus yang Digantikan ({todayName})
                  <input value={namaDigantikan} onChange={(event) => {
                    setPilihanRekan('__MANUAL__');
                    setNamaDigantikan(event.target.value);
                  }} placeholder="Ketik nama pengurus yang digantikan..." className="field mt-1.5 min-h-11" />
                </label> : <>
                  <label className="block text-xs font-bold text-slate-700">Pengurus yang Digantikan · {todayName}
                    <select value={pilihanRekan} onChange={(event) => {
                      setPilihanRekan(event.target.value);
                      setNamaDigantikan(event.target.value === '__MANUAL__' ? '' : event.target.value);
                    }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-900 outline-none focus:border-[#0F172A] focus:bg-white focus:ring-2 focus:ring-blue-950/15">
                      <option value="">Pilih nama pengurus</option>
                      {kandidatDigantikan.map((candidate) => <option key={candidate.id} value={candidate.nama}>
                        {candidate.nama}{candidate.sedangIzin ? ' · Izin hari ini' : ''}
                      </option>)}
                      {approvedSubstitution && approvedSubstitutionRequest.namaPengurus
                        && !kandidatDigantikan.some((candidate) => candidate.nama === approvedSubstitutionRequest.namaPengurus)
                        && <option value={approvedSubstitutionRequest.namaPengurus}>{approvedSubstitutionRequest.namaPengurus} · Disetujui</option>}
                      <option value="__MANUAL__">+ Input nama pengurus lain secara manual</option>
                    </select>
                  </label>
                  {pilihanRekan === '__MANUAL__' && <label className="block text-xs font-bold text-slate-700">Nama pengurus
                    <input value={namaDigantikan} onChange={(event) => setNamaDigantikan(event.target.value)} placeholder="Nama pengurus yang digantikan" className="field mt-1.5 min-h-11" />
                  </label>}
                </>}
                <label className="block text-xs font-bold text-slate-700">Keterangan pengganti · opsional
                  <input value={catatanPengganti} onChange={(event) => setCatatanPengganti(event.target.value)} placeholder="Contoh: rekan sedang ada kuliah pengganti" className="field mt-1.5 min-h-11" />
                </label>
                {sumberPengganti === 'HARI_INI' && piketRosterHariIni.length > 0 && !kandidatDigantikan.length && !approvedSubstitution
                  && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Tidak ada pengurus terjadwal yang belum hadir untuk dipilih. Anda dapat menggunakan input nama manual.</p>}
                {approvedLeave && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">Izin piket Anda telah disetujui; Anda tidak dapat mengambil shift lain hari ini.</p>}
                {selectedReplacementName && selectedReplacementAllowed && !approvedLeave
                  && <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">Siap absen sebagai pengganti {selectedReplacementName}.</p>}
              </div>}
            </>}
          </div>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          <div className="space-y-2">
            {!activePiket
              ? <button className="btn min-h-12 w-full bg-[#0F172A] text-white hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50" disabled={!bolehMasuk} onClick={() => { setMessage(''); setCameraAction('masuk'); }}><Camera size={18} />{jenisPiket === 'PENGGANTI' ? 'Masuk · Piket Pengganti' : 'Masuk'}</button>
              : <button className="btn min-h-12 w-full bg-emerald-600 text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50" disabled={!canClockOut} onClick={() => { setMessage(''); setCameraAction('pulang'); }}><Camera size={18} />Pulang</button>}
            {currentLocation && !withinRadius && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold leading-relaxed text-rose-800">Jarak dari sekretariat {Math.round(distanceMeters)} m (batas {radiusMax} m). Akses kamera akan terbuka; pengambilan bukti hanya dapat dikonfirmasi di dalam radius.</p>}
          </div>
          <button className="btn border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" onClick={() => setIzinOpen(true)}><HeartPulse size={17} />Form Izin Piket</button>
        </div>
        {message && <p role="status" className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5 text-sm font-semibold text-sky-900">{message}</p>}
        {offline.error && <p role="alert" className="text-sm text-rose-700">{offline.error}</p>}
        {offline.count > 0 && <button className="btn ghost w-full" disabled={!offline.online || syncing} onClick={synchronize}>{syncing ? 'Menyinkronkan…' : 'Sinkronkan Bukti Piket Sekarang'}</button>}
        {isAdminEvaluator && <p className="text-xs text-slate-400">Anda melihat jadwal sebagai evaluator; data poin piket tidak ditampilkan pada halaman absen.</p>}
      </section>
      </ScrollReveal>

      <ScrollReveal>
      <section className="card">
        <div className="mb-3"><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Riwayat pribadi</p><h3 className="mt-1 font-extrabold text-slate-900">Bukti Piket</h3></div>
        <div className="space-y-3">
          {personalReports.map((report) => <article key={report.id} className="rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold text-slate-800">{report.hari} · {report.tanggalKey}</h4>{report.simulasiLokasi && <span className="my-1 inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">SIMULASI TESTING · BUKAN BUKTI AKTUAL</span>}<p className="text-xs text-slate-500">Masuk {new Date(report.waktuMasuk).toLocaleString('id-ID')}{report.waktuPulang ? ` · Pulang ${new Date(report.waktuPulang).toLocaleString('id-ID')}` : ''}</p></div><span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${report.status === 'Disetujui' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-sky-200 bg-sky-50 text-sky-700'}`}>{report.status === 'Disetujui' ? 'Selesai' : 'Sedang Berjalan'}</span></div>
            <div className="mt-3 grid grid-cols-2 gap-2">{report.fotoMasukUrl && <a href={report.fotoMasukUrl} target="_blank" rel="noreferrer" className="block"><img src={report.fotoMasukUrl} alt="Bukti foto masuk piket" className="h-28 w-full rounded-lg bg-slate-100 object-cover" /><span className="mt-1 block text-xs font-semibold text-slate-500">Bukti Masuk</span></a>}{report.fotoPulangUrl && <a href={report.fotoPulangUrl} target="_blank" rel="noreferrer" className="block"><img src={report.fotoPulangUrl} alt="Bukti foto pulang piket" className="h-28 w-full rounded-lg bg-slate-100 object-cover" /><span className="mt-1 block text-xs font-semibold text-slate-500">Bukti Pulang</span></a>}</div>
          </article>)}
          {!personalReports.length && <p className="py-6 text-center text-sm text-slate-500">Belum ada riwayat piket.</p>}
        </div>
      </section>
      </ScrollReveal>
      </div>

      {piketPermissions.filter((request) => request.pengurusId === user.id).length > 0 && <section className="card space-y-3"><h3 className="font-extrabold text-slate-900">Riwayat Izin Piket</h3>{piketPermissions.filter((request) => request.pengurusId === user.id).map((request) => <article key={request.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap justify-between gap-2"><p className="font-bold text-slate-800">{request.hari} · {request.kategoriAlasan}</p><span className="text-xs font-bold text-sky-700">{request.status}</span></div><div className="mt-2 grid gap-2 md:grid-cols-2"><div><p className="text-xs font-semibold text-slate-500">Pemohon</p><p className="font-bold text-slate-800">{request.namaPengurus || user.nama}</p><span className="mt-1 inline-flex rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900">{request.bidangPengurus || request.bidang || user.bidang}</span></div><div><p className="text-xs font-semibold text-slate-500">Pengurus Pengganti</p><p className="font-bold text-slate-800">{request.namaPengganti}</p><span className="mt-1 inline-flex rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900">{request.bidangPengganti || '-'}</span></div></div><p className="mt-2 text-sm text-slate-600">{request.alasanIzin || request.alasanDetail}</p>{request.catatanAdmin && <p className="mt-1 text-xs text-slate-500">Catatan evaluator: {request.catatanAdmin}</p>}</article>)}</section>}

      <PanelTukarJadwalPiket />
      {izinOpen && <FormIzinPiketModal currentUser={user} pengurusOptions={piketPengurusOptions} bidangOptions={bidang} onSubmit={submitLeave} onClose={(status) => { setIzinOpen(false); if (status) setMessage(status === 'queued' ? 'Pengajuan izin disimpan offline untuk ditinjau.' : 'Pengajuan izin dikirim untuk ditinjau Personalia/Sekum.'); }} />}
      {cameraAction && <PiketProofCamera
        user={user}
        action={cameraAction}
        location={currentLocation ? { ...currentLocation, distanceMeters } : null}
        locationSimulated={locationSimulated}
        config={{ ...piketConfig, lat: koordinatSekretariat.latitude, lng: koordinatSekretariat.longitude, radiusMeters: radiusMax }}
        shiftDetails={cameraAction === 'masuk'
          ? {
            jenisPiket,
            namaDigantikan: jenisPiket === 'PENGGANTI' ? selectedReplacementName : '',
            tanggalPenggantiFormatted: formatTanggalLengkapID(
              jenisPiket === 'PENGGANTI' ? tanggalPengganti : todayKey,
            ),
          }
          : {
            jenisPiket: activePiket?.jenisPiket || jenisPiket,
            namaDigantikan: activePiket?.namaDigantikan || '',
            tanggalPenggantiFormatted: activePiket?.tanggalPenggantiFormatted
              || formatTanggalLengkapID(activePiket?.tanggalPengganti || todayKey),
          }}
        onConfirm={confirmCapture}
        onCancel={() => setCameraAction('')}
      />}
    </div>
  );
}
