const bidang = [
  { id: 'bph', nama: 'Badan Pengurus Harian' },
  { id: 'personalia', nama: 'Personalia' },
  { id: 'psdm', nama: 'PSDM' },
  { id: 'kominfo', nama: 'Komunikasi dan Informasi' },
  { id: 'humas', nama: 'Hubungan Masyarakat' },
  { id: 'kewirausahaan', nama: 'Kewirausahaan' },
  { id: 'pengabdian', nama: 'Pengabdian Masyarakat' },
  { id: 'minat-bakat', nama: 'Minat dan Bakat' },
];

const jabatan = [
  { id: 'sekum', nama: 'Sekum', isAdminEvaluator: true },
  { id: 'personalia', nama: 'Personalia', isAdminEvaluator: true },
  { id: 'ketua', nama: 'Ketua Umum', isAdminEvaluator: false },
  { id: 'wakil', nama: 'Wakil Ketua', isAdminEvaluator: false },
  { id: 'kabid', nama: 'Kepala Bidang', isAdminEvaluator: false },
  { id: 'sekretaris', nama: 'Sekretaris Bidang', isAdminEvaluator: false },
  { id: 'bendahara', nama: 'Bendahara', isAdminEvaluator: false },
  { id: 'staf', nama: 'Staf', isAdminEvaluator: false },
];

const bobotPoin = {
  'Rapat Internal': 10,
  'Kepanitiaan / Event': 25,
  'Delegasi Eksternal': 20,
  'Piket / Administrasi': 15,
};

export const HARI_PIKET_OPERASIONAL = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
export const HARI_PIKET = HARI_PIKET_OPERASIONAL;
export const RADIUS_STORAGE_KEY = 'piket_radius_meters';
export const KOORDINAT_STORAGE_KEY = 'piket_sekretariat_coords';
export const KSM_DATA_STORAGE_KEY = 'piket_ksm_pengurus_list';
export const JADWAL_PIKET_STORAGE_KEY = 'piket_jadwal_mingguan';
export const TUKAR_JADWAL_STORAGE_KEY = 'piket_pengajuan_tukar_jadwal';
export const LOG_PIKET_SELESAI_KEY = 'piket_riwayat_selesai_v1';
export const PIKET_TERLEWAT_LUNAS_KEY = 'piket_terlewat_dilunasi_v1';
export const AUTH_SESSION_KEY = 'himesbang_active_session_v1';
export const ACCOUNTS_STORAGE_KEY = 'himesbang_user_accounts_v1';
export const APP_DATA_STORAGE_KEY = 'logbook-evaluasi-v2';

export const ADMIN_ROLES = ['admin', 'sekum', 'personalia'];
export const ADMIN_REMINDER_ROLES = ADMIN_ROLES;

export function bisaAksesAdmin(user) {
  if (!user) return false;
  if (user.isAdmin === true) return true;
  const role = String(user.role || '').toLowerCase().trim();
  return ADMIN_ROLES.includes(role);
}

export const bisaAksesReminderAdmin = bisaAksesAdmin;

export function bisaKelolaPengaturanPiket(userRole) {
  const role = String(userRole || '').trim().toLocaleLowerCase('id-ID');
  return role === 'personalia' || role === 'sekum';
}

export const JENIS_ALASAN_IZIN_PIKET = [
  'Jadwal Kuliah / Praktikum Pengganti',
  'Sakit / Pemulihan Kesehatan',
  'Keperluan Keluarga Mendesak',
  'Tugas Delegasi / Kepanitiaan Luar Kampus',
  'Alasan Lainnya',
];

export const INITIAL_JADWAL_PIKET = Object.fromEntries(
  HARI_PIKET.map((hari) => [hari, []]),
);

export const DEFAULT_SEKRE_CONFIG = {
  namaSekretariat: 'Sekretariat HIMESBANG FEB Unsoed',
  lat: -7.424312,
  lng: 109.239105,
  radiusMeters: 10,
  poinPerPiket: 5,
  minDurasiMenit: 120,
  adminPin: '202701',
};

export const ORG_CONFIG = {
  singkatan: 'HIMESBANG',
  namaLengkap: 'Himpunan Mahasiswa Ilmu Ekonomi dan Studi Pembangunan',
  fakultas: 'Fakultas Ekonomi dan Bisnis',
  universitas: 'Universitas Jenderal Soedirman',
  subJudulSingkat: 'FEB Universitas Jenderal Soedirman',
};

export const SEKRETARIAT_CONFIG = {
  namaLokasi: 'Sekretariat HIMESBANG FEB Unsoed',
  latitude: DEFAULT_SEKRE_CONFIG.lat,
  longitude: DEFAULT_SEKRE_CONFIG.lng,
  minDurationMinutes: DEFAULT_SEKRE_CONFIG.minDurasiMenit,
};

export const JADWAL_PIKET_HARIAN = INITIAL_JADWAL_PIKET;
export const SESI_PIKET_OPTIONS = [
  {
    id: 'FULL',
    label: 'Sesi Full Operasional',
    rentangJam: '08.00 – 16.00 WIB',
    keterangan: 'Wajib shift minimal 2 jam sesuai slot kosong kuliah',
  },
  {
    id: 'PAGI',
    label: 'Sesi 1 (Pagi)',
    rentangJam: '08.00 – 12.00 WIB',
    keterangan: 'Shift pagi minimal 2 jam di sekretariat',
  },
  {
    id: 'SIANG',
    label: 'Sesi 2 (Siang)',
    rentangJam: '12.00 – 16.00 WIB',
    keterangan: 'Shift siang minimal 2 jam di sekretariat',
  },
];

const normalizePiketName = (value) => String(value || '').trim().toLocaleLowerCase('id-ID');

export function getKoordinatSekretariat() {
  try {
    const saved = localStorage.getItem(KOORDINAT_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Number.isFinite(parsed?.latitude) && Number.isFinite(parsed?.longitude)
        && parsed.latitude >= -90 && parsed.latitude <= 90
        && parsed.longitude >= -180 && parsed.longitude <= 180) {
        return { latitude: parsed.latitude, longitude: parsed.longitude };
      }
    }
  } catch {
    // Use configured coordinates if stored data is malformed or unavailable.
  }
  return { latitude: SEKRETARIAT_CONFIG.latitude, longitude: SEKRETARIAT_CONFIG.longitude };
}

function isWeeklySchedule(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.values(value).every((members) => Array.isArray(members));
}

export function getJadwalPiketAktif() {
  const normalizeSchedule = (schedule) => Object.fromEntries(
    HARI_PIKET_OPERASIONAL.map((day) => [day, Array.isArray(schedule?.[day]) ? schedule[day] : []]),
  );
  try {
    const saved = localStorage.getItem(JADWAL_PIKET_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (isWeeklySchedule(parsed)) return normalizeSchedule(parsed);
    }
    const appData = JSON.parse(localStorage.getItem(APP_DATA_STORAGE_KEY) || 'null');
    if (isWeeklySchedule(appData?.jadwalPiket)) return normalizeSchedule(appData.jadwalPiket);
  } catch {
    // Fall back to the initial roster if browser data cannot be read.
  }
  return normalizeSchedule(JADWAL_PIKET_HARIAN);
}

export function getNamaHariIni(dateObj = new Date()) {
  return ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][dateObj.getDay()];
}

export function isHariOperasionalPiket(dateInput = new Date()) {
  const date = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? new Date(`${dateInput}T00:00:00`)
    : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return false;
  return date.getDay() >= 1 && date.getDay() <= 5;
}

export function getTanggalOperasionalTerdekat(dateInput = new Date()) {
  const date = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? new Date(`${dateInput}T00:00:00`)
    : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  if (date.getDay() === 6) date.setDate(date.getDate() + 2);
  else if (date.getDay() === 0) date.setDate(date.getDate() + 1);
  return localDateKey(date);
}

export function formatTanggalLengkapID(dateInput = new Date()) {
  const date = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? new Date(`${dateInput}T00:00:00`)
    : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '-';
  const formatted = date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toLocaleUpperCase('id-ID') + formatted.slice(1);
}

function readStorageArray(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getDaftarJadwalTerlewat(jumlahHariKebelakang = 30) {
  let appData = null;
  try {
    appData = JSON.parse(localStorage.getItem(APP_DATA_STORAGE_KEY) || 'null');
  } catch {
    appData = null;
  }
  const members = Array.isArray(appData?.members) ? appData.members : initialData.members;
  const reports = Array.isArray(appData?.piketReports) ? appData.piketReports : [];
  const completedLogs = readStorageArray(LOG_PIKET_SELESAI_KEY);
  const paidLogs = readStorageArray(PIKET_TERLEWAT_LUNAS_KEY);
  const roster = getJadwalPiketAktif();
  const weekdays = new Set(HARI_PIKET_OPERASIONAL);
  const missed = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const lookback = Number.isFinite(Number(jumlahHariKebelakang))
    ? Math.max(0, Math.floor(Number(jumlahHariKebelakang)))
    : 30;

  for (let daysAgo = 1; daysAgo <= lookback; daysAgo += 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - daysAgo);
    const hari = getNamaHariIni(date);
    if (!weekdays.has(hari)) continue;
    const tanggalIso = localDateKey(date);

    (roster[hari] || []).forEach((scheduledId) => {
      const member = members.find((item) => item.id === scheduledId
        || normalizePiketName(item.nama) === normalizePiketName(scheduledId));
      const nama = member?.nama || String(scheduledId);
      const id = `missed_${tanggalIso}_${member?.id || String(scheduledId)}`;
      const wasPaid = paidLogs.some((item) => item.idTerlewat === id);
      const hasCompletedReport = reports.some((report) =>
        (report.memberId === member?.id || normalizePiketName(report.nama) === normalizePiketName(nama))
        && report.tanggalKey === tanggalIso
        && report.status === 'Disetujui');
      const hasCompletedLog = completedLogs.some((log) =>
        (log.memberId === member?.id || normalizePiketName(log.nama) === normalizePiketName(nama))
        && (log.tanggalIso || log.tanggalKey) === tanggalIso);
      if (wasPaid || hasCompletedReport || hasCompletedLog) return;
      missed.push({
        id,
        memberId: member?.id || String(scheduledId),
        nama,
        hari,
        tanggalIso,
        tanggalLengkap: formatTanggalLengkapID(tanggalIso),
      });
    });
  }

  return missed;
}

export function tandaiJadwalTerlewatLunas(idTerlewat, infoPelunasan = {}) {
  if (!idTerlewat) return false;
  try {
    const paidLogs = readStorageArray(PIKET_TERLEWAT_LUNAS_KEY);
    if (paidLogs.some((item) => item.idTerlewat === idTerlewat)) return true;
    localStorage.setItem(PIKET_TERLEWAT_LUNAS_KEY, JSON.stringify([
      ...paidLogs,
      { idTerlewat, ...infoPelunasan, dilunasiPada: new Date().toISOString() },
    ]));
    return true;
  } catch {
    return false;
  }
}

export function simpanRiwayatPiketSelesai(entriLog) {
  try {
    const history = readStorageArray(LOG_PIKET_SELESAI_KEY);
    localStorage.setItem(LOG_PIKET_SELESAI_KEY, JSON.stringify([entriLog, ...history]));
    return true;
  } catch {
    return false;
  }
}

export function getDetailJadwalReminder(hariTarget) {
  if (!HARI_PIKET_OPERASIONAL.includes(hariTarget)) return [];
  const scheduledIds = getJadwalPiketAktif()[hariTarget] || [];
  let appData = null;
  let ksmRecords = [];
  try {
    appData = JSON.parse(localStorage.getItem(APP_DATA_STORAGE_KEY) || 'null');
    const savedKsm = JSON.parse(localStorage.getItem(KSM_DATA_STORAGE_KEY) || '[]');
    ksmRecords = Array.isArray(savedKsm) ? savedKsm : [];
  } catch {
    ksmRecords = [];
  }
  const members = Array.isArray(appData?.members) ? appData.members : initialData.members;
  const departments = Array.isArray(appData?.bidang) ? appData.bidang : initialData.bidang;

  return scheduledIds.map((scheduledId, index) => {
    const member = members.find((item) => item.id === scheduledId
      || normalizePiketName(item.nama) === normalizePiketName(scheduledId));
    const ksmRecord = ksmRecords.find((item) => item.memberId === member?.id
      || item.id === scheduledId
      || normalizePiketName(item.nama) === normalizePiketName(member?.nama || scheduledId));
    const classes = (ksmRecord?.jadwalKuliah || []).filter((item) => normalizeHari(item.hari) === normalizeHari(hariTarget));
    const freeSlots = cariSlotKosongMin2Jam(classes);
    const longestSlot = [...freeSlots].sort((first, second) => second.durasiMenit - first.durasiMenit)[0];
    const department = departments.find((item) => item.id === (member?.bidangId || ksmRecord?.bidangId));
    return {
      no: index + 1,
      nama: member?.nama || ksmRecord?.nama || String(scheduledId),
      divisi: department?.nama || member?.bidang || ksmRecord?.divisi || 'Pengurus',
      slotJam: longestSlot ? `${longestSlot.mulai}–${longestSlot.selesai}` : 'Min. 2 Jam',
    };
  });
}

export function formatTeksBroadcastPiket({
  hari, tanggalFormatted, sesiLabel, rentangJam, daftarPetugas = [], catatanSekum = '',
}) {
  const listText = daftarPetugas.length
    ? daftarPetugas.map((person) => `${person.no}. ${person.nama} (${person.divisi}) — ${person.slotJam}`).join('\n')
    : '- Belum ada pengurus terjadwal';
  return [
    `*REMINDER PIKET SEKRETARIAT ${ORG_CONFIG.singkatan} FEB Unsoed*`,
    `Hari/Tanggal: *${hari}, ${tanggalFormatted}*`,
    `Sesi: *${sesiLabel} (${rentangJam})*`,
    `Lokasi: ${SEKRETARIAT_CONFIG.namaLokasi}`,
    '',
    '*Daftar Pengurus Bertugas:*',
    listText,
    '',
    catatanSekum ? `Catatan Sekum: _${catatanSekum}_` : null,
    'Jangan lupa absen Masuk dan Pulang (minimal 2 jam) dengan foto watermark GPS di dalam radius sekretariat.',
  ].filter((line) => line !== null).join('\n');
}

export function getDaftarPengurusOnDuty() {
  const activeByMember = new Map();
  try {
    const appData = JSON.parse(localStorage.getItem(APP_DATA_STORAGE_KEY) || 'null');
    (Array.isArray(appData?.piketReports) ? appData.piketReports : [])
      .filter((report) => report.status === 'Berjalan' && report.waktuMasuk)
      .forEach((report) => activeByMember.set(report.memberId || report.nama, {
        userId: report.memberId,
        nama: report.nama,
        divisi: report.bidang,
        waktuMasuk: Number(report.waktuMasuk),
        fotoMasuk: report.fotoMasukUrl || '',
        jenisPiket: report.jenisPiket || 'BIASA',
        namaDigantikan: report.namaDigantikan || '',
        catatanPengganti: report.catatanPengganti || '',
      }));
  } catch {
    // Continue scanning standalone active-shift records.
  }
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith('piket_aktif_')) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || 'null');
        if (!parsed?.waktuMasuk) continue;
        const memberId = parsed.userId || parsed.memberId || parsed.nama || key;
        activeByMember.set(memberId, {
          ...parsed,
          userId: memberId,
          divisi: parsed.divisi || parsed.bidang || 'Pengurus',
          fotoMasuk: parsed.fotoMasuk || parsed.fotoMasukUrl || '',
          waktuMasuk: Number(parsed.waktuMasuk),
        });
      } catch {
        // Ignore malformed standalone active-shift records.
      }
    }
  } catch {
    // localStorage may be unavailable in restricted browser contexts.
  }
  return [...activeByMember.values()]
    .filter((member) => Number.isFinite(member.waktuMasuk))
    .sort((first, second) => first.waktuMasuk - second.waktuMasuk);
}

const localDateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function getKandidatDigantikanHariIni(hariIni, currentUserNama = '') {
  if (!HARI_PIKET_OPERASIONAL.includes(hariIni)) return [];
  const roster = getJadwalPiketAktif()[hariIni] || [];
  const onDuty = getDaftarPengurusOnDuty();
  let appData = null;
  let standaloneLeave = [];
  try {
    appData = JSON.parse(localStorage.getItem(APP_DATA_STORAGE_KEY) || 'null');
    const parsedLeave = JSON.parse(localStorage.getItem('piket_izin_list') || '[]');
    standaloneLeave = Array.isArray(parsedLeave) ? parsedLeave : [];
  } catch {
    standaloneLeave = [];
  }
  const sourceData = appData && Array.isArray(appData.members) ? appData : initialData;
  const dateKey = localDateKey();
  const utcDateKey = new Date().toISOString().slice(0, 10);
  const leaveRequests = [
    ...standaloneLeave,
    ...(Array.isArray(appData?.piketPermissions) ? appData.piketPermissions : []),
  ].filter((request) => {
    const requestDate = String(request.tanggalKey || request.tanggal || '').slice(0, 10);
    return (requestDate === dateKey || requestDate === utcDateKey) && request.status !== 'Ditolak';
  });

  return roster.map((scheduledId) => {
    const member = sourceData.members.find((item) => item.id === scheduledId
      || normalizePiketName(item.nama) === normalizePiketName(scheduledId));
    const nama = member?.nama || String(scheduledId);
    const sameNameAsCurrent = normalizePiketName(nama) === normalizePiketName(currentUserNama);
    const alreadyOnDuty = onDuty.some((person) =>
      (member?.id && person.userId === member.id)
      || normalizePiketName(person.nama) === normalizePiketName(nama));
    const permission = leaveRequests.find((request) =>
      (member?.id && (request.pengurusId === member.id || request.memberId === member.id))
      || normalizePiketName(request.nama || request.namaPengurus) === normalizePiketName(nama));
    return {
      id: member?.id || String(scheduledId),
      nama,
      sedangIzin: Boolean(permission),
      alasanIzin: permission?.alasanIzin || permission?.alasan || permission?.kategoriAlasan || '',
      alreadyOnDuty,
      sameNameAsCurrent,
    };
  }).filter((candidate) => !candidate.sameNameAsCurrent && !candidate.alreadyOnDuty)
    .map(({ alreadyOnDuty, sameNameAsCurrent, ...candidate }) => candidate);
}

export function getDaftarPengajuanTukar() {
  try {
    const saved = localStorage.getItem(TUKAR_JADWAL_STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function waktuKeMenit(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function menitKeWaktu(totalMinutes) {
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
}

function normalizeHari(value) {
  const normalized = String(value || '').toLocaleLowerCase('id-ID').replace(/['’]/g, '');
  return HARI_PIKET_OPERASIONAL.find((day) => day.toLocaleLowerCase('id-ID') === normalized)
    || (normalized === 'jumat' ? 'Jumat' : '');
}

export function parseTeksKsmSIAKAD(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return [];
  const results = [];
  const dayPattern = /\b(senin|selasa|rabu|kamis|jumat|jum['’]at)\b/i;
  const timePattern = /(\d{1,2}[:.]\d{2})\s*(?:-|–|—|s\/d|sd|sampai)\s*(\d{1,2}[:.]\d{2})/i;
  let currentDay = '';

  rawText.split(/\r?\n/).forEach((line) => {
    const dayMatch = line.match(dayPattern);
    if (dayMatch) currentDay = normalizeHari(dayMatch[1]);
    const timeMatch = line.match(timePattern);
    if (!currentDay || !timeMatch) return;
    const startMinutes = waktuKeMenit(timeMatch[1]);
    const endMinutes = waktuKeMenit(timeMatch[2]);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) return;
    const subject = line.replace(dayPattern, '').replace(timePattern, '').replace(/[|;,]+/g, ' ').trim();
    results.push({
      hari: currentDay,
      jamMulai: menitKeWaktu(startMinutes),
      jamSelesai: menitKeWaktu(endMinutes),
      mataKuliah: subject.slice(0, 80) || 'Jadwal Kuliah',
    });
  });
  return results;
}

export function cariSlotKosongMin2Jam(
  jadwalKuliahHari = [],
  jamBuka = '08:00',
  jamTutup = '16:00',
  minDurasiMenit = SEKRETARIAT_CONFIG.minDurationMinutes,
) {
  const open = waktuKeMenit(jamBuka);
  const close = waktuKeMenit(jamTutup);
  if (open === null || close === null || close <= open) return [];

  const busy = (Array.isArray(jadwalKuliahHari) ? jadwalKuliahHari : [])
    .map((item) => ({
      start: waktuKeMenit(item.jamMulai),
      end: waktuKeMenit(item.jamSelesai),
    }))
    .filter((item) => item.start !== null && item.end !== null && item.end > item.start
      && item.end > open && item.start < close)
    .map((item) => ({ start: Math.max(open, item.start), end: Math.min(close, item.end) }))
    .sort((first, second) => first.start - second.start);

  const merged = [];
  busy.forEach((interval) => {
    const previous = merged[merged.length - 1];
    if (previous && interval.start <= previous.end) previous.end = Math.max(previous.end, interval.end);
    else merged.push({ ...interval });
  });

  const freeSlots = [];
  let cursor = open;
  merged.forEach((interval) => {
    if (interval.start - cursor >= minDurasiMenit) {
      freeSlots.push({
        mulai: menitKeWaktu(cursor),
        selesai: menitKeWaktu(interval.start),
        durasiMenit: interval.start - cursor,
      });
    }
    cursor = Math.max(cursor, interval.end);
  });
  if (close - cursor >= minDurasiMenit) {
    freeSlots.push({
      mulai: menitKeWaktu(cursor),
      selesai: menitKeWaktu(close),
      durasiMenit: close - cursor,
    });
  }
  return freeSlots;
}

export function generateJadwalPiketOtomatis(
  daftarKsmPengurus = [],
  {
    jamBuka = '08:00',
    jamTutup = '16:00',
    minDurasiMenit = SEKRETARIAT_CONFIG.minDurationMinutes,
    maksPetugasPerHari = 12,
  } = {},
) {
  const jadwalPerHari = Object.fromEntries(HARI_PIKET_OPERASIONAL.map((day) => [day, []]));
  const detailPenempatan = Object.fromEntries(HARI_PIKET_OPERASIONAL.map((day) => [day, []]));
  const belumTerjadwal = [];
  const candidates = daftarKsmPengurus.map((member) => {
    const opsiHari = HARI_PIKET_OPERASIONAL.map((hari) => {
      const classes = (member.jadwalKuliah || []).filter((item) => normalizeHari(item.hari) === hari);
      const slots = cariSlotKosongMin2Jam(classes, jamBuka, jamTutup, minDurasiMenit);
      const slotTerbaik = [...slots].sort((first, second) => second.durasiMenit - first.durasiMenit)[0];
      return slotTerbaik ? { hari, slotTerbaik } : null;
    }).filter(Boolean);
    return { ...member, opsiHari, bebanKuliah: (member.jadwalKuliah || []).length };
  }).sort((first, second) => first.opsiHari.length - second.opsiHari.length
    || second.bebanKuliah - first.bebanKuliah
    || String(first.nama).localeCompare(String(second.nama), 'id'));

  candidates.forEach((member) => {
    const opsiTerbaik = member.opsiHari
      .filter(({ hari }) => jadwalPerHari[hari].length < maksPetugasPerHari)
      .sort((first, second) => jadwalPerHari[first.hari].length - jadwalPerHari[second.hari].length
        || second.slotTerbaik.durasiMenit - first.slotTerbaik.durasiMenit)[0];
    if (!opsiTerbaik) {
      belumTerjadwal.push({
        nama: member.nama,
        divisi: member.divisi,
        alasan: member.opsiHari.length ? 'Kuota petugas pada hari yang tersedia sudah penuh' : 'Tidak ada slot kosong minimal 2 jam pada Senin–Jumat',
      });
      return;
    }
    const memberId = member.memberId || member.id || member.nama;
    jadwalPerHari[opsiTerbaik.hari].push(memberId);
    detailPenempatan[opsiTerbaik.hari].push({
      id: memberId,
      memberId,
      nama: member.nama,
      divisi: member.divisi || 'Pengurus',
      rekomendasiJam: `${opsiTerbaik.slotTerbaik.mulai} - ${opsiTerbaik.slotTerbaik.selesai}`,
      durasiKosongMenit: opsiTerbaik.slotTerbaik.durasiMenit,
    });
  });
  return { jadwalPerHari, detailPenempatan, belumTerjadwal };
}

const APPROVED_LOG_STATUSES = new Set(['approved', 'disetujui', 'verified']);

function getLogMonth(log) {
  const value = log.tanggal || log.tanggalKey || log.createdAt || log.waktu
    || log.waktuPulang || log.submittedAt;
  if (typeof value === 'string' && /^\d{4}-\d{2}/.test(value)) return value.slice(0, 7);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function isApprovedLog(log) {
  return APPROVED_LOG_STATUSES.has(String(log.status || '').trim().toLocaleLowerCase('id-ID'));
}

function activityCategory(log) {
  const category = `${log.kategori || ''} ${log.category || ''} ${log.jenis || ''} ${log.kegiatan || ''}`
    .toLocaleLowerCase('id-ID');
  if (category.includes('piket')) return 'Piket Sekretariat';
  if (category.includes('proker') || category.includes('program kerja') || category.includes('program')) {
    return 'Program Kerja';
  }
  if (category.includes('panitia') || category.includes('kepanitiaan') || category.includes('event')) {
    return 'Kepanitiaan';
  }
  return 'Rapat/Lainnya';
}

function isKabidPosition(value) {
  return /kepala\s+bidang|\bkabid\b/i.test(String(value || '').trim());
}

function isStaffPosition(value) {
  return /^(staf|staff)$/i.test(String(value || '').trim());
}

function sortRankings(first, second) {
  return second.totalPoin - first.totalPoin
    || second.jumlahKegiatan - first.jumlahKegiatan
    || first.nama.localeCompare(second.nama, 'id');
}

export function hitungPeringkatApresiasiBulanan(
  daftarLogbook = [],
  bulanTahunIso = new Date().toISOString().slice(0, 7),
) {
  const rankings = new Map();
  (Array.isArray(daftarLogbook) ? daftarLogbook : []).forEach((log) => {
    if (!isApprovedLog(log) || (bulanTahunIso && getLogMonth(log) !== bulanTahunIso)) return;
    const userId = log.userId || log.memberId || log.idPengurus;
    const key = String(userId || log.nama || '').trim().toLocaleLowerCase('id-ID');
    if (!key) return;
    const role = String(log.jabatan || log.role || '').trim();
    const kabid = isKabidPosition(role);
    if (!kabid && !isStaffPosition(role)) return;
    const entry = rankings.get(key) || {
      id: userId || key,
      userId: userId || key,
      nama: String(log.nama || 'Pengurus'),
      divisi: log.divisi || log.bidang || 'Bidang belum ditentukan',
      bidang: log.divisi || log.bidang || 'Bidang belum ditentukan',
      jabatan: kabid ? 'Kepala Bidang' : 'Staf',
      isKabid: kabid,
      totalPoin: 0,
      jumlahKegiatan: 0,
    };
    entry.totalPoin += Number(log.poin) || 0;
    entry.jumlahKegiatan += 1;
    rankings.set(key, entry);
  });
  const entries = [...rankings.values()];
  return {
    bestStaffList: entries.filter((entry) => !entry.isKabid).sort(sortRankings),
    bestKabidList: entries.filter((entry) => entry.isKabid).sort(sortRankings),
  };
}

export function hitungAnalitikRekapitulasi(
  daftarLogbook = [],
  daftarPengurus = [],
  bulanTahunIso = '',
) {
  const peopleById = new Map();
  const divisionMap = new Map();
  (Array.isArray(daftarPengurus) ? daftarPengurus : []).forEach((person) => {
    if (person.aktif === false) return;
    const personId = person.id || person.memberId || person.userId;
    if (personId) peopleById.set(String(personId), person);
    const divisi = person.divisi || person.bidang || person.namaBidang || person.bidangId;
    if (!divisi) return;
    const division = divisionMap.get(divisi) || {
      divisi,
      totalPoin: 0,
      jumlahKegiatan: 0,
      jumlahPengurus: 0,
    };
    division.jumlahPengurus += 1;
    divisionMap.set(divisi, division);
  });

  const categoryCounts = {
    'Piket Sekretariat': 0,
    'Program Kerja': 0,
    Kepanitiaan: 0,
    'Rapat/Lainnya': 0,
  };
  let totalPoinSemua = 0;
  let totalKegiatanDisetujui = 0;
  (Array.isArray(daftarLogbook) ? daftarLogbook : []).forEach((log) => {
    if (!isApprovedLog(log) || (bulanTahunIso && getLogMonth(log) !== bulanTahunIso)) return;
    const personId = String(log.userId || log.memberId || log.idPengurus || '');
    const person = peopleById.get(personId);
    const divisi = log.divisi || log.bidang || person?.divisi || person?.bidang
      || person?.namaBidang || person?.bidangId || 'Bidang belum ditentukan';
    const division = divisionMap.get(divisi) || {
      divisi,
      totalPoin: 0,
      jumlahKegiatan: 0,
      jumlahPengurus: 0,
    };
    const poin = Number(log.poin) || 0;
    division.totalPoin += poin;
    division.jumlahKegiatan += 1;
    divisionMap.set(divisi, division);
    totalPoinSemua += poin;
    totalKegiatanDisetujui += 1;
    categoryCounts[activityCategory(log)] += 1;
  });

  const poinPerDivisi = [...divisionMap.values()]
    .map((division) => ({
      ...division,
      rataRataPoin: division.jumlahPengurus
        ? division.totalPoin / division.jumlahPengurus
        : 0,
    }))
    .sort((first, second) => second.totalPoin - first.totalPoin
      || second.jumlahKegiatan - first.jumlahKegiatan
      || String(first.divisi).localeCompare(String(second.divisi), 'id'));
  const bidangTeraktif = [...poinPerDivisi]
    .sort((first, second) => second.jumlahKegiatan - first.jumlahKegiatan
      || second.totalPoin - first.totalPoin)[0]?.divisi || '-';
  const categoryColors = {
    'Piket Sekretariat': '#0F172A',
    'Program Kerja': '#1E3A8A',
    Kepanitiaan: '#0284C7',
    'Rapat/Lainnya': '#38BDF8',
  };
  const distribusiKategori = Object.entries(categoryCounts).map(([label, jumlah]) => ({
    label,
    jumlah,
    persentase: totalKegiatanDisetujui
      ? Math.round((jumlah / totalKegiatanDisetujui) * 100)
      : 0,
    warna: categoryColors[label],
  }));
  return {
    totalPoinSemua,
    totalKegiatanDisetujui,
    bidangTeraktif,
    poinPerDivisi,
    distribusiKategori,
  };
}

export function cekKetersediaanKsmHari(namaPengurus, hariTarget, jamBuka = '08:00', jamTutup = '16:00') {
  if (!HARI_PIKET_OPERASIONAL.includes(hariTarget)) {
    return { status: 'BENTROK', pesan: 'Piket hanya beroperasi pada hari Senin sampai Jumat', slotTersedia: [] };
  }
  try {
    const list = JSON.parse(localStorage.getItem(KSM_DATA_STORAGE_KEY) || '[]');
    const member = (Array.isArray(list) ? list : []).find((item) =>
      normalizePiketName(item.nama) === normalizePiketName(namaPengurus));
    if (!member) return { status: 'BELUM_ADA_KSM', pesan: 'Data KSM belum diunggah', slotTersedia: [] };
    const classes = (member.jadwalKuliah || []).filter((item) => normalizeHari(item.hari) === normalizeHari(hariTarget));
    const slotTersedia = cariSlotKosongMin2Jam(classes, jamBuka, jamTutup);
    return slotTersedia.length
      ? { status: 'AMAN', pesan: `Slot kosong ${slotTersedia[0].mulai}–${slotTersedia[0].selesai}`, slotTersedia }
      : { status: 'BENTROK', pesan: 'Tidak tersedia slot kosong minimal 2 jam', slotTersedia: [] };
  } catch {
    return { status: 'BELUM_ADA_KSM', pesan: 'Data KSM belum dapat dibaca', slotTersedia: [] };
  }
}

export function prosesTukarJadwalAktif(jadwalSaatIni, hariAsal, namaPengaju, hariTujuan, namaPengganti) {
  if (!isWeeklySchedule(jadwalSaatIni)
    || !HARI_PIKET_OPERASIONAL.includes(hariAsal)
    || !HARI_PIKET_OPERASIONAL.includes(hariTujuan)
    || hariAsal === hariTujuan
    || !namaPengaju || !namaPengganti || normalizePiketName(namaPengaju) === normalizePiketName(namaPengganti)) return null;
  const jadwalBaru = { ...jadwalSaatIni };
  const listAsal = [...(jadwalBaru[hariAsal] || [])];
  const listTujuan = [...(jadwalBaru[hariTujuan] || [])];
  const idxPengaju = listAsal.findIndex((value) => String(value) === String(namaPengaju));
  const idxPengganti = listTujuan.findIndex((value) => String(value) === String(namaPengganti));
  if (idxPengaju < 0 || idxPengganti < 0) return null;
  listAsal.splice(idxPengaju, 1);
  listTujuan.splice(idxPengganti, 1);
  if (!listTujuan.includes(namaPengaju)) listTujuan.push(namaPengaju);
  if (!listAsal.includes(namaPengganti)) listAsal.push(namaPengganti);
  jadwalBaru[hariAsal] = [...new Set(listAsal)];
  jadwalBaru[hariTujuan] = [...new Set(listTujuan)];
  return jadwalBaru;
}

const namaDepan = [
  'Aisyah', 'Aditya', 'Agung', 'Alya', 'Amira', 'Andi', 'Anisa', 'Arif', 'Ayu', 'Bagas',
  'Bima', 'Citra', 'Daffa', 'Dewi', 'Dimas', 'Dina', 'Farhan', 'Fitri', 'Gilang', 'Hana',
  'Ilham', 'Intan', 'Iqbal', 'Kezia', 'Laila', 'Maya', 'Nadia', 'Naufal', 'Nisa', 'Putra',
  'Rafi', 'Rani', 'Rizky', 'Salsabila', 'Satria', 'Sekar', 'Taufik', 'Vina', 'Wahyu', 'Zahra',
];
const namaBelakang = ['Pratama', 'Putri', 'Santoso', 'Wulandari', 'Ramadhan', 'Kusuma', 'Saputra', 'Lestari'];
const bidangPengurus = ['bph', 'psdm', 'kominfo', 'humas', 'kewirausahaan', 'pengabdian', 'minat-bakat'];
const anggota = Array.from({ length: 60 }, (_, index) => {
  const first = namaDepan[index % namaDepan.length];
  const last = namaBelakang[Math.floor(index / namaDepan.length)];
  const isSekum = index === 0;
  const isPersonalia = index === 1;
  return {
    id: `m${String(index + 1).padStart(3, '0')}`,
    nama: isSekum ? 'Sekretaris Umum Demo' : isPersonalia ? 'Personalia Demo' : `${first} ${last}`,
    username: isSekum ? 'sekum' : isPersonalia ? 'personalia' : `pengurus${String(index - 1).padStart(2, '0')}`,
    password: isSekum ? 'sekum123' : isPersonalia ? 'personalia123' : 'pengurus123',
    bidangId: isPersonalia ? 'personalia' : isSekum ? 'bph' : bidangPengurus[(index - 2) % bidangPengurus.length],
    jabatanId: isSekum ? 'sekum' : isPersonalia ? 'personalia' : index % 12 === 2 ? 'ketua' : index % 12 === 3 ? 'kabid' : 'staf',
    aktif: true,
  };
});

const demoLogTypes = Object.keys(bobotPoin);
const logs = Array.from({ length: 18 }, (_, index) => {
  const member = anggota[index + 2];
  const jenis = demoLogTypes[index % demoLogTypes.length];
  const status = index % 6 === 0 ? 'Menunggu' : index % 11 === 0 ? 'Ditolak' : 'Disetujui';
  return {
    id: `demo-${index + 1}`,
    memberId: member.id,
    nama: member.nama,
    username: member.username,
    bidangId: member.bidangId,
    jabatanId: member.jabatanId,
    bidang: bidang.find((item) => item.id === member.bidangId)?.nama || '',
    jabatan: jabatan.find((item) => item.id === member.jabatanId)?.nama || '',
    jenis,
    kegiatan: ['Rapat koordinasi bidang', 'Persiapan program kerja', 'Pelaksanaan kegiatan organisasi'][index % 3],
    catatan: 'Contoh data untuk demo aplikasi.',
    poin: bobotPoin[jenis],
    status,
    alasan: status === 'Ditolak' ? 'Contoh alasan: bukti kegiatan perlu dilengkapi.' : '',
    foto: '',
    lat: -6.2 + index * 0.001,
    lng: 106.8 + index * 0.001,
    alamat: 'Lokasi contoh, Jakarta',
    waktu: Date.now() - index * 86400000,
    verifikator: status === 'Menunggu' ? '' : 'personalia',
    waktuVerifikasi: status === 'Menunggu' ? null : Date.now() - index * 80000000,
    isDemo: true,
  };
});

function demoSession(id, title, jenis, daysFromNow) {
  const scheduledAt = new Date();
  scheduledAt.setDate(scheduledAt.getDate() + daysFromNow);
  scheduledAt.setHours(13, 0, 0, 0);
  return {
    id,
    judul: title,
    jenis,
    tanggalPelaksanaan: scheduledAt.toISOString(),
    deadline: new Date(scheduledAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    status: 'Buka',
    dibuatOleh: 'Personalia',
    isDemo: true,
  };
}

export const initialData = {
  bidang,
  jabatan,
  bobotPoin,
  members: anggota,
  logs,
  sesiKegiatan: [
    demoSession('session-demo-1', 'Rapat Pleno I · Periode 2027 (Simulasi)', 'Rapat Internal', 7),
    demoSession('session-demo-2', 'Persiapan Program Kerja · Periode 2027 (Simulasi)', 'Kepanitiaan / Event', 14),
  ],
  permohonanIzin: [],
  certificates: [],
  jadwalPiket: INITIAL_JADWAL_PIKET,
  sekreConfig: DEFAULT_SEKRE_CONFIG,
  piketReports: [],
  piketPermissions: [],
  piketSwapRequests: [],
  piketActive: {},
};

const isAdminAccountRole = (role) => ['admin', 'sekum', 'personalia'].includes(String(role || '').toLowerCase());

function accountRecordsFromData(sourceData) {
  return (sourceData.members || []).map((member) => {
    const position = (sourceData.jabatan || []).find((item) => item.id === member.jabatanId);
    const department = (sourceData.bidang || []).find((item) => item.id === member.bidangId);
    const role = position?.id || member.role || 'pengurus';
    return {
      id: member.id,
      username: member.username || member.nim || '',
      nim: member.nim || member.username || '',
      nama: member.nama || '',
      divisi: department?.nama || member.bidang || 'Pengurus',
      bidangId: member.bidangId,
      jabatanId: member.jabatanId,
      role,
      isAdmin: Boolean(position?.isAdminEvaluator || position?.admin || isAdminAccountRole(role)),
      aktif: member.aktif !== false,
      password: member.password || '',
    };
  });
}

export function getDaftarAkunPengurus() {
  let savedAccounts = [];
  let appData = null;
  try {
    const saved = JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || 'null');
    savedAccounts = Array.isArray(saved) ? saved : [];
    const storedAppData = JSON.parse(localStorage.getItem(APP_DATA_STORAGE_KEY) || 'null');
    if (storedAppData && Array.isArray(storedAppData.members)) appData = storedAppData;
  } catch {
    savedAccounts = [];
  }

  const sourceData = appData || initialData;
  const baseAccounts = accountRecordsFromData(sourceData);
  const savedByUsername = new Map(savedAccounts
    .filter((account) => account?.username)
    .map((account) => [String(account.username).toLocaleLowerCase('id-ID'), account]));
  const result = baseAccounts.map((account) => {
    const saved = savedByUsername.get(String(account.username).toLocaleLowerCase('id-ID'));
    return appData
      ? { ...saved, ...account, password: account.password || saved?.password || '' }
      : { ...account, ...saved, password: saved?.password || account.password };
  });
  const usernames = new Set(result.map((account) => String(account.username).toLocaleLowerCase('id-ID')));
  savedAccounts.forEach((account) => {
    const key = String(account?.username || '').toLocaleLowerCase('id-ID');
    if (key && !usernames.has(key)) result.push(account);
  });

  if (!savedAccounts.length) {
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(result));
    } catch {
      // The primary application data remains usable if this browser cannot persist the account cache.
    }
  }
  return result;
}

export function buatAkunMassalDariDaftar(teksInputMassal) {
  const accounts = getDaftarAkunPengurus();
  const accountsByUsername = new Map(accounts
    .filter((account) => account?.username)
    .map((account) => [String(account.username).toLocaleLowerCase('id-ID'), account]));
  const lines = String(teksInputMassal || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let jumlahDitambah = 0;
  let jumlahDiperbarui = 0;
  let jumlahDilewati = 0;

  lines.forEach((line) => {
    const columns = line.split(/[,;\t|]+/).map((column) => column.trim());
    if (columns.length >= 2 && /^(nim|username|no nim)$/i.test(columns[0])) {
      jumlahDilewati += 1;
      return;
    }
    if (columns.length < 2 || !columns[0] || !columns[1]) {
      jumlahDilewati += 1;
      return;
    }
    const nim = columns[0].toUpperCase();
    const usernameKey = nim.toLocaleLowerCase('id-ID');
    const nama = columns[1];
    const divisi = columns[2] || 'Pengurus';
    const role = (columns[3] || 'pengurus').toLocaleLowerCase('id-ID');
    const existing = accountsByUsername.get(usernameKey);
    const account = {
      ...existing,
      id: existing?.id || `member-${nim}`,
      username: nim,
      nim,
      nama,
      divisi,
      role,
      isAdmin: isAdminAccountRole(role),
      aktif: existing?.aktif !== false,
      password: existing?.password || (existing ? '' : nim),
    };
    if (existing) jumlahDiperbarui += 1;
    else jumlahDitambah += 1;
    accountsByUsername.set(usernameKey, account);
  });

  const daftarTerbaru = [...accountsByUsername.values()];
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(daftarTerbaru));
  } catch (error) {
    return {
      daftarTerbaru: accounts,
      jumlahDitambah: 0,
      jumlahDiperbarui: 0,
      jumlahDilewati: lines.length,
      error: error.message || 'Daftar akun tidak dapat disimpan di browser.',
    };
  }
  return { daftarTerbaru, jumlahDitambah, jumlahDiperbarui, jumlahDilewati };
}

export function validasiLoginPengurus(username, password) {
  const normalizedUsername = String(username || '').trim().toLocaleLowerCase('id-ID');
  const account = getDaftarAkunPengurus().find((item) =>
    String(item.username || item.nim || '').trim().toLocaleLowerCase('id-ID') === normalizedUsername
    && item.password === password
    && item.aktif !== false);
  if (!account) return null;
  const { password: hiddenPassword, ...safeAccount } = account;
  void hiddenPassword;
  return safeAccount;
}

export function simpanSesiLogin(user, tetapMasuk = true) {
  const accountId = typeof user === 'string' ? user : user?.id || user?.accountId;
  if (!accountId) throw new Error('ID akun wajib tersedia untuk menyimpan sesi.');
  const payload = JSON.stringify({ accountId: String(accountId), loggedInAt: Date.now() });
  if (tetapMasuk) {
    localStorage.setItem(AUTH_SESSION_KEY, payload);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
  } else {
    sessionStorage.setItem(AUTH_SESSION_KEY, payload);
    localStorage.removeItem(AUTH_SESSION_KEY);
  }
}

export function ambilSesiLoginAktif() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.accountId || parsed?.user?.id || (typeof parsed?.user === 'string' ? parsed.user : null);
  } catch {
    return null;
  }
}

export function hapusSesiLogin() {
  localStorage.removeItem(AUTH_SESSION_KEY);
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}

export const demoAccounts = [
  { username: 'sekum', password: 'sekum123', label: 'Login demo Sekum' },
  { username: 'personalia', password: 'personalia123', label: 'Login demo Personalia' },
  { username: 'pengurus01', password: 'pengurus123', label: 'Login demo Pengurus' },
];
