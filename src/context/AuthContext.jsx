import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCOUNTS_STORAGE_KEY, APP_DATA_STORAGE_KEY, DEFAULT_SEKRE_CONFIG, HARI_PIKET_OPERASIONAL,
  JADWAL_PIKET_STORAGE_KEY, LOG_PIKET_SELESAI_KEY, ORG_CONFIG,
  PIKET_TERLEWAT_LUNAS_KEY, RADIUS_STORAGE_KEY, TUKAR_JADWAL_STORAGE_KEY,
  ambilSesiLoginAktif, getSystemAccessRole, isOfficialAdminAccount,
  bisaAksesAdmin, bisaKelolaPengaturanPiket, buatAkunMassalDariDaftar,
  getDaftarAkunPengurus, getDaftarJadwalTerlewat, getJadwalPiketAktif,
  getKoordinatSekretariat, getDaftarPengajuanTukar,
  getTanggalOperasionalTerdekat, hapusSesiLogin, initialData, isHariOperasionalPiket,
  simpanSesiLogin, validasiLoginPengurus,
} from '../data/initialData';
import { haversineDistance } from '../utils/geoValidator';
import { enqueueOfflineSubmission, listenForNetworkRestore, syncOfflineQueue } from '../utils/offlineQueue';
import {
  loginPengurusCloud, callHimesbangAuth, formatCloudError, isSupabaseConfigured, supabase,
} from '../lib/supabase';
import {
  fetchCloudSnapshot, mapProfile, seedCloudConfiguration, syncChangedCloudData,
  upsertCloudLog, uploadEvidenceIfOnline,
} from '../lib/cloudData';
import { clearProfileAvatar, saveProfileAvatar } from '../lib/data';
import { estimateDataUrlBytes, readFileAsDataUrl } from '../lib/imageCompressor';

const STORAGE_KEY = APP_DATA_STORAGE_KEY;
const LEGACY_KEY = 'logbook-v1';
const SESSION_KEY = 'logbook-session-v2';
const PERMISSION_CATEGORIES = new Set([
  'Sakit',
  'Jadwal Kuliah Pengganti / Akademik',
  'Keperluan Keluarga / Mendesak',
]);
const WEEKDAYS = ['Minggu', ...HARI_PIKET_OPERASIONAL, 'Sabtu'];
const AuthContext = createContext(null);
const LogbookContext = createContext(null);

const clone = (value) => JSON.parse(JSON.stringify(value));
const withoutOfflineQueueId = (record) => {
  const { offlineQueueId, ...cleanRecord } = record;
  return cleanRecord;
};
const normalizeName = (value) => String(value || '').trim().toLocaleLowerCase('id-ID');
const localDateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const getWeekday = (date = new Date()) => WEEKDAYS[date.getDay()];
const makeOfflineId = () => `offline-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const ADMIN_USERNAMES = new Set(initialData.members.map((member) => normalizeName(member.username)));
const normalizePiketSchedule = (schedule) => Object.fromEntries(
  HARI_PIKET_OPERASIONAL.map((day) => [day, Array.isArray(schedule?.[day]) ? schedule[day] : []]),
);

function isLegacyDemoMember(member) {
  return Boolean(member && (
    member.isDemo === true
    || /^m\d{3}$/i.test(String(member.id || ''))
    || /^pengurus\d+$/i.test(String(member.username || ''))
    || /\bdemo\b/i.test(String(member.nama || ''))
  ));
}

function isLegacyDemoRecord(record) {
  return Boolean(record && (
    record.isDemo === true
    || /^(demo-|session-demo-|dummy-)/i.test(String(record.id || ''))
    || /contoh data untuk demo aplikasi/i.test(String(record.catatan || record.deskripsi || ''))
  ));
}

function sanitizeLocalData(source) {
  const sourceMembers = Array.isArray(source.members)
    ? source.members.filter((member) => member && typeof member === 'object')
    : [];
  const demoMembers = sourceMembers.filter(isLegacyDemoMember);
  const idRemap = new Map();
  const identifierRemap = new Map();
  const adminMembers = initialData.members.map((defaults) => {
    const previous = sourceMembers.find((member) =>
      normalizeName(member.username || member.nim) === normalizeName(defaults.username));
    const isLegacyDemo = isLegacyDemoMember(previous);
    if (previous && isLegacyDemo) {
      idRemap.set(String(previous.id), defaults.id);
      [previous.id, previous.username, previous.nim, previous.nama].forEach((value) => {
        if (value) identifierRemap.set(normalizeName(value), defaults.id);
      });
    }
    return {
      ...defaults,
      ...(previous && !isLegacyDemo ? previous : {}),
      id: previous && !isLegacyDemo ? previous.id : defaults.id,
      username: defaults.username,
      nim: defaults.nim,
      nama: defaults.nama,
      bidangId: defaults.bidangId,
      jabatanId: defaults.jabatanId,
      role: defaults.role,
      isAdmin: true,
      aktif: true,
      password: previous && !isLegacyDemo ? previous.password || '' : defaults.password,
    };
  });
  const remappedDemoIds = new Set(idRemap.keys());
  const removedDemoIds = new Set(demoMembers
    .map((member) => String(member.id || ''))
    .filter((id) => id && !remappedDemoIds.has(id)));
  const removedDemoNames = new Set(demoMembers
    .filter((member) => !remappedDemoIds.has(String(member.id || '')))
    .flatMap((member) => [member.nama, member.username, member.nim])
    .filter(Boolean)
    .map(normalizeName));
  const keptMembers = sourceMembers.filter((member) =>
    !isLegacyDemoMember(member) && !ADMIN_USERNAMES.has(normalizeName(member.username || member.nim)));
  const members = [
    ...adminMembers,
    ...keptMembers.map((member) => ({ ...member, role: 'pengurus', isAdmin: false })),
  ];

  const resolveMemberReference = (value) => {
    const text = String(value || '');
    return idRemap.get(text) || identifierRemap.get(normalizeName(text)) || value;
  };
  const recordReferencesDemoMember = (record) => [
    record.memberId, record.userId, record.pengurusId, record.pengajuId,
    record.penggantiId, record.namaPengurus, record.namaPengaju, record.namaPengganti,
    record.idTerlewat,
  ].some((value) => {
    const text = String(value || '');
    return removedDemoIds.has(text)
      || [...removedDemoIds].some((id) => id && text.includes(id))
      || removedDemoNames.has(normalizeName(text));
  });
  const cleanRecords = (records = []) => (Array.isArray(records) ? records : [])
    .filter((record) => record && typeof record === 'object')
    .filter((record) => !isLegacyDemoRecord(record) && !recordReferencesDemoMember(record))
    .map((record) => ({
      ...record,
      ...['memberId', 'userId', 'pengurusId', 'pengajuId', 'penggantiId'].reduce((mapped, key) => {
        if (record[key]) mapped[key] = resolveMemberReference(record[key]);
        return mapped;
      }, {}),
    }));
  const sanitizeSchedule = (schedule) => Object.fromEntries(
    HARI_PIKET_OPERASIONAL.map((day) => [
      day,
      (Array.isArray(schedule?.[day]) ? schedule[day] : [])
        .filter((value) => !removedDemoIds.has(String(value))
          && !removedDemoNames.has(normalizeName(value)))
        .map(resolveMemberReference),
    ]),
  );
  const piketSwapRequests = cleanRecords(
    source.piketSwapRequests || getDaftarPengajuanTukar(),
  );
  const piketActive = Object.fromEntries(
    Object.entries(source.piketActive || {})
      .filter(([id]) => !removedDemoIds.has(id))
      .map(([id, value]) => [resolveMemberReference(id), value]),
  );
  const cleaned = {
    ...source,
    jabatan: (Array.isArray(source.jabatan) ? source.jabatan : initialData.jabatan)
      .map((position) => {
        const cleanedPosition = { ...position };
        delete cleanedPosition.admin;
        delete cleanedPosition.isAdminEvaluator;
        return cleanedPosition;
      }),
    members,
    logs: cleanRecords(source.logs),
    sesiKegiatan: (Array.isArray(source.sesiKegiatan) ? source.sesiKegiatan : [])
      .filter((session) => !isLegacyDemoRecord(session)),
    permohonanIzin: cleanRecords(source.permohonanIzin),
    certificates: cleanRecords(source.certificates),
    jadwalPiket: sanitizeSchedule(source.jadwalPiket),
    piketReports: cleanRecords(source.piketReports),
    piketPermissions: cleanRecords(source.piketPermissions),
    piketSwapRequests,
    piketActive,
  };
  const departmentById = new Map((cleaned.bidang || []).map((department) => [department.id, department]));
  const accountCache = cleaned.members.map((member) => ({
    id: member.id,
    username: member.username || member.nim || '',
    nim: member.nim || member.username || '',
    nama: member.nama || '',
    divisi: departmentById.get(member.bidangId)?.nama || member.bidang || 'Pengurus',
    bidangId: member.bidangId,
    jabatanId: member.jabatanId,
    role: getSystemAccessRole(member),
    isAdmin: isOfficialAdminAccount(member),
    aktif: member.aktif !== false,
    password: member.password || '',
  }));
  const savedAccounts = (() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();
  const cachedUsernames = new Set(accountCache.map((account) => normalizeName(account.username)));
  savedAccounts.filter((account) => account && typeof account === 'object'
    && !isLegacyDemoMember(account)
    && !ADMIN_USERNAMES.has(normalizeName(account.username || account.nim))
    && !cachedUsernames.has(normalizeName(account.username || account.nim)))
    .forEach((account) => accountCache.push(account));

  const standaloneSchedule = getJadwalPiketAktif();
  try {
    const savedSchedule = JSON.parse(localStorage.getItem(JADWAL_PIKET_STORAGE_KEY) || 'null');
    if (savedSchedule && typeof savedSchedule === 'object' && !Array.isArray(savedSchedule)) {
      localStorage.setItem(JADWAL_PIKET_STORAGE_KEY, JSON.stringify(sanitizeSchedule(savedSchedule)));
    } else {
      localStorage.setItem(JADWAL_PIKET_STORAGE_KEY, JSON.stringify(sanitizeSchedule(standaloneSchedule)));
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accountCache));
    localStorage.setItem(TUKAR_JADWAL_STORAGE_KEY, JSON.stringify(piketSwapRequests));
    localStorage.removeItem(LEGACY_KEY);
    for (const key of [LOG_PIKET_SELESAI_KEY, PIKET_TERLEWAT_LUNAS_KEY]) {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify(cleanRecords(saved)));
    }
    const activeId = ambilSesiLoginAktif();
    if (removedDemoIds.has(String(activeId || ''))) hapusSesiLogin();
  } catch (error) {
    console.error('Gagal membersihkan cache demo dari localStorage:', error);
  }
  return cleaned;
}

function migrateLegacyData() {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) return clone(initialData);
  const legacy = JSON.parse(raw);
  const migrated = clone(initialData);
  const oldPositions = Array.isArray(legacy.jabatan) ? legacy.jabatan : [];
  oldPositions.forEach((position) => {
    if (!migrated.jabatan.some((item) => item.id === position.id)) {
      const cleanPosition = { ...position };
      delete cleanPosition.admin;
      delete cleanPosition.isAdminEvaluator;
      migrated.jabatan.push(cleanPosition);
    }
  });
  const oldDepartments = Array.isArray(legacy.bidang) ? legacy.bidang : [];
  oldDepartments.forEach((department) => {
    if (!migrated.bidang.some((item) => item.id === department.id)) {
      migrated.bidang.push(department);
    }
  });
  const oldMembers = Array.isArray(legacy.members) ? legacy.members : [];
  oldMembers.forEach((member, index) => {
    if (migrated.members.some((item) => normalizeName(item.nama) === normalizeName(member.nama))) return;
    migrated.members.push({
      ...member,
      username: `legacy${index + 1}`,
      password: 'ubahpassword',
      aktif: Boolean(member.aktif),
    });
  });
  const oldMembersByName = new Map(migrated.members.map((member) => [normalizeName(member.nama), member]));
  migrated.logs = (Array.isArray(legacy.logs) ? legacy.logs : []).map((log, index) => {
    const member = oldMembersByName.get(normalizeName(log.nama));
    const position = migrated.jabatan.find((item) => item.id === member?.jabatanId);
    const department = migrated.bidang.find((item) => item.id === member?.bidangId);
    return {
      ...log,
      id: `legacy-${log.id || index}`,
      memberId: member?.id || log.memberId,
      username: member?.username || '',
      jabatan: position?.nama || log.jabatan || '-',
      bidang: department?.nama || log.bidang || '-',
      status: log.status || 'Menunggu',
      verifikator: '',
    };
  });
  migrated.bobotPoin = legacy.weights || migrated.bobotPoin;
  migrated.sesiKegiatan = clone(initialData.sesiKegiatan);
  migrated.permohonanIzin = [];
  migrated.certificates = [];
  migrated.jadwalPiket = clone(initialData.jadwalPiket);
  migrated.sekreConfig = clone(initialData.sekreConfig);
  migrated.piketReports = [];
  migrated.piketPermissions = [];
  migrated.piketActive = {};
  return migrated;
}

function loadData() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    const parsed = JSON.parse(stored);
    return sanitizeLocalData({
      ...clone(initialData),
      ...parsed,
      bidang: parsed.bidang || clone(initialData.bidang),
      jabatan: parsed.jabatan || clone(initialData.jabatan),
      bobotPoin: parsed.bobotPoin || parsed.weights || clone(initialData.bobotPoin),
      members: parsed.members || clone(initialData.members),
      logs: parsed.logs || [],
      sesiKegiatan: parsed.sesiKegiatan || clone(initialData.sesiKegiatan),
      permohonanIzin: parsed.permohonanIzin || [],
      certificates: parsed.certificates || [],
      jadwalPiket: normalizePiketSchedule(parsed.jadwalPiket || initialData.jadwalPiket),
      sekreConfig: {
        ...clone(DEFAULT_SEKRE_CONFIG),
        ...parsed.sekreConfig,
        namaSekretariat: parsed.sekreConfig?.namaSekretariat === 'Sekretariat HIMA'
          ? DEFAULT_SEKRE_CONFIG.namaSekretariat
          : parsed.sekreConfig?.namaSekretariat || DEFAULT_SEKRE_CONFIG.namaSekretariat,
      },
      piketReports: parsed.piketReports || [],
      piketPermissions: parsed.piketPermissions || [],
      piketSwapRequests: parsed.piketSwapRequests || getDaftarPengajuanTukar(),
      piketActive: parsed.piketActive || {},
    });
  }
  return sanitizeLocalData(migrateLegacyData());
}

function hasEvaluatorAccess(member) {
  return Boolean(member?.aktif && isOfficialAdminAccount(member));
}

function publicProfile(data, member) {
  if (!member) return null;
  const { password, ...safeMember } = member;
  const position = data.jabatan.find((item) => item.id === member.jabatanId);
  const department = data.bidang.find((item) => item.id === member.bidangId);
  return {
    ...safeMember,
    role: getSystemAccessRole(member),
    bidang: department?.nama || '-',
    jabatan: position?.nama || '-',
    isAdminEvaluator: hasEvaluatorAccess(member),
  };
}

export function AuthProvider({ children }) {
  const [data, setData] = useState(loadData);
  const dataRef = useRef(data);
  const [memberId, setMemberId] = useState(() => {
    try {
      return ambilSesiLoginAktif() || sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [storageError, setStorageError] = useState('');
  const [cloudStatus, setCloudStatus] = useState(isSupabaseConfigured ? 'offline' : 'unconfigured');
  const cloudAuthenticatedRef = useRef(false);
  dataRef.current = data;

  const userRecord = data.members.find((member) => member.id === memberId && member.aktif) || null;
  const user = publicProfile(data, userRecord);
  const isAdminEvaluator = Boolean(user && hasEvaluatorAccess(userRecord));
  const memberIdRef = useRef(memberId);
  const isAdminRef = useRef(isAdminEvaluator);
  memberIdRef.current = memberId;
  isAdminRef.current = isAdminEvaluator;

  useEffect(() => {
    if (memberId && !data.members.some((member) => member.id === memberId && member.aktif)) {
      hapusSesiLogin();
      sessionStorage.removeItem(SESSION_KEY);
      setMemberId(null);
    }
  }, [data.members, memberId]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    const restoreSession = async () => {
      const { data: sessionData, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error) {
        setCloudStatus('error');
        setStorageError(`Sesi Supabase gagal dibaca: ${error.message}`);
        return;
      }
      const session = sessionData.session;
      const accountId = session?.user?.app_metadata?.account_id;
      if (!session || !accountId) {
        setCloudStatus(navigator.onLine ? 'offline' : 'offline');
        return;
      }
      try {
        const metadata = session.user.app_metadata || {};
        const profile = {
          id: accountId,
          username: metadata.username || '',
          nim: metadata.nim || metadata.username || '',
          nama: metadata.nama || '',
          divisi: metadata.divisi || '',
          jabatan: metadata.jabatan || '',
          role: metadata.himesbang_role || '',
          is_admin: Boolean(metadata.is_himesbang_admin),
        };
        const admin = isOfficialAdminAccount(profile);
        await seedCloudConfiguration(dataRef.current, admin);
        const snapshot = await fetchCloudSnapshot(dataRef.current, accountId, admin);
        const member = mapProfile(profile, snapshot);
        const cloudMember = snapshot.members.find((item) => item.id === member.id);
        const localMember = dataRef.current.members.find((item) => item.id === member.id);
        const retainLocalAvatar = localMember?.avatarSyncPending === true;
        snapshot.members = [
          ...snapshot.members.filter((item) => item.id !== member.id),
          {
            ...cloudMember,
            ...member,
            avatarUrl: retainLocalAvatar
              ? localMember.avatarUrl || ''
              : cloudMember?.avatarUrl || member.avatarUrl,
            avatarSyncPending: retainLocalAvatar,
          },
        ];
        if (!active) return;
        if (!replaceWithCloudSnapshot(snapshot)) {
          setCloudStatus('error');
          return;
        }
        cloudAuthenticatedRef.current = true;
        setMemberId(accountId);
        setCloudStatus('connected');
      } catch (reason) {
        if (!active) return;
        setCloudStatus('error');
        setStorageError(`Sesi cloud aktif, tetapi data Supabase belum dapat dibaca: ${reason.message || 'periksa migration dan RLS.'}`);
      }
    };
    void restoreSession();
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        cloudAuthenticatedRef.current = false;
        setCloudStatus(navigator.onLine ? 'offline' : 'offline');
      }
    });
    const onOffline = () => setCloudStatus('offline');
    const onOnline = () => {
      if (cloudAuthenticatedRef.current) setCloudStatus('syncing');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (!supabase || !memberId || !cloudAuthenticatedRef.current) return undefined;
    let refreshTimer;
    let active = true;
    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(async () => {
        try {
          const snapshot = await fetchCloudSnapshot(dataRef.current, memberId, isAdminEvaluator);
          if (!active) return;
          const pendingLogs = dataRef.current.logs.filter((log) => log.offlineQueueId);
          const pendingPiket = dataRef.current.piketReports.filter((report) => report.offlineQueueId);
          const remoteLogIds = new Set(snapshot.logs.map((log) => log.id));
          const remotePiketIds = new Set(snapshot.piketReports.map((report) => report.id));
          snapshot.logs = [...snapshot.logs, ...pendingLogs.filter((log) => !remoteLogIds.has(log.id))];
          snapshot.piketReports = [
            ...snapshot.piketReports,
            ...pendingPiket.filter((report) => !remotePiketIds.has(report.id)),
          ];
          replaceWithCloudSnapshot(snapshot);
          setCloudStatus('connected');
        } catch (error) {
          if (!active) return;
          setCloudStatus('error');
          setStorageError(`Pembaruan real-time gagal: ${error.message || 'periksa koneksi Supabase.'}`);
        }
      }, 180);
    };
    const channel = supabase.channel(`himesbang-${memberId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pengurus_accounts' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'logbook_piket' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'konfigurasi_piket' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pengajuan_tukar_jadwal' }, refresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setCloudStatus('connected');
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setCloudStatus('error');
          setStorageError('Channel real-time Supabase gagal. Pastikan tabel sudah ditambahkan ke publication.');
        }
      });
    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [memberId, isAdminEvaluator]);

  const persist = (nextData, { skipCloudSync = false } = {}) => {
    const previousData = dataRef.current;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextData));
      dataRef.current = nextData;
      setData(nextData);
      setStorageError('');
      if (!skipCloudSync && cloudAuthenticatedRef.current && navigator.onLine) {
        setCloudStatus('syncing');
        syncChangedCloudData(previousData, nextData, memberIdRef.current, isAdminRef.current)
          .then(() => {
            const latestData = dataRef.current;
            const safeMembers = latestData.members.map(({ password, ...member }) => member);
            if (latestData.members.some((member) => typeof member.password === 'string' && member.password)) {
              const sanitized = { ...latestData, members: safeMembers };
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
                const cachedAccounts = JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || '[]');
                const safeAccounts = (Array.isArray(cachedAccounts) ? cachedAccounts : [])
                  .map(({ password, ...account }) => account);
                localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(safeAccounts));
                dataRef.current = sanitized;
                setData(sanitized);
              } catch (error) {
                setStorageError(`Cloud tersinkron, tetapi kredensial lokal gagal dibersihkan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
              }
            }
            setCloudStatus('connected');
          })
          .catch((error) => {
            setCloudStatus('error');
            setStorageError(`Data tersimpan lokal, tetapi sinkronisasi cloud gagal: ${error.message || 'periksa koneksi Supabase.'}`);
          });
      } else if (isSupabaseConfigured && !navigator.onLine) {
        setCloudStatus('offline');
      }
      return true;
    } catch {
      setStorageError('Perubahan tidak tersimpan. Periksa ruang penyimpanan browser.');
      return false;
    }
  };

  const persistAccountData = (nextData) => {
    if (!persist(nextData)) return false;
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(getDaftarAkunPengurus()));
    } catch (error) {
      setStorageError(`Data akun tersimpan, tetapi cache akun gagal diperbarui: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
    }
    return true;
  };

  const replaceWithCloudSnapshot = (snapshot) => {
    try {
      const localPendingAvatars = new Map(dataRef.current.members
        .filter((member) => member.avatarSyncPending === true)
        .map((member) => [member.id, member]));
      snapshot.members = snapshot.members.map((member) => {
        const localMember = localPendingAvatars.get(member.id);
        return localMember
          ? {
            ...member,
            avatarUrl: localMember.avatarUrl || '',
            avatarSyncPending: true,
          }
          : member;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(snapshot.members.map((member) => ({
        id: member.id,
        username: member.username || '',
        nim: member.nim || member.username || '',
        nama: member.nama,
        divisi: snapshot.bidang.find((item) => item.id === member.bidangId)?.nama || member.divisi || '',
        bidangId: member.bidangId,
        jabatanId: member.jabatanId,
        role: member.role || '',
        isAdmin: Boolean(member.isAdmin),
        aktif: member.aktif !== false,
      }))));
      dataRef.current = snapshot;
      setData(snapshot);
      setStorageError('');
      return true;
    } catch (error) {
      setStorageError(`Data cloud terbaca, tetapi cache lokal gagal diperbarui: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return false;
    }
  };

  const updateOwnAvatar = async (file) => {
    const account = dataRef.current.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    if (!file || file.type !== 'image/jpeg' || file.size > 80 * 1024) {
      return { status: 'error', message: 'Foto profil harus berupa JPEG persegi berukuran maksimal 80 KB.' };
    }

    let avatarUrl;
    let avatarSyncPending = true;
    let message = '';
    try {
      avatarUrl = await readFileAsDataUrl(file);
      if (estimateDataUrlBytes(avatarUrl) > 80 * 1024) {
        return { status: 'error', message: 'Ukuran foto profil melebihi batas 80 KB.' };
      }
      if (cloudAuthenticatedRef.current && navigator.onLine) {
        try {
          const result = await saveProfileAvatar(file, account.id);
          avatarUrl = result.avatarUrl;
          avatarSyncPending = result.source === 'local';
          if (result.source === 'local') message = 'Foto disimpan di perangkat ini; cloud belum tersedia.';
          if (result.warning) message = result.warning;
        } catch (error) {
          message = `Foto disimpan di perangkat ini, tetapi sinkronisasi cloud gagal: ${error.message || 'coba lagi saat koneksi tersedia.'}`;
        }
      } else {
        message = 'Foto disimpan di perangkat ini; unggah kembali saat online untuk menyinkronkannya.';
      }

      const currentData = dataRef.current;
      const nextData = {
        ...currentData,
        members: currentData.members.map((member) => (
          member.id === account.id ? { ...member, avatarUrl, avatarSyncPending } : member
        )),
      };
      if (!persist(nextData, { skipCloudSync: true })) {
        return { status: 'error', message: 'Foto tidak dapat disimpan. Periksa ruang penyimpanan browser.' };
      }
      return { status: 'saved', avatarUrl, message };
    } catch (error) {
      return { status: 'error', message: error.message || 'Foto profil gagal diproses.' };
    }
  };

  const removeOwnAvatar = async () => {
    const account = dataRef.current.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };

    let message = '';
    let avatarSyncPending = true;
    if (cloudAuthenticatedRef.current && navigator.onLine) {
      try {
        const result = await clearProfileAvatar(account.id);
        avatarSyncPending = result.source === 'local';
        message = result.warning || '';
      } catch (error) {
        message = `Foto dihapus di perangkat ini, tetapi sinkronisasi cloud gagal: ${error.message || 'coba lagi saat koneksi tersedia.'}`;
      }
    } else {
      message = 'Foto dihapus di perangkat ini; perubahan cloud memerlukan koneksi internet.';
    }

    const currentData = dataRef.current;
    const nextData = {
      ...currentData,
      members: currentData.members.map((member) => (
        member.id === account.id ? { ...member, avatarUrl: '', avatarSyncPending } : member
      )),
    };
    if (!persist(nextData, { skipCloudSync: true })) {
      return { status: 'error', message: 'Foto tidak dapat dihapus. Periksa ruang penyimpanan browser.' };
    }
    return { status: 'saved', message };
  };

  const login = async (username, password, tetapMasuk = true) => {
    if (navigator.onLine && !isSupabaseConfigured) {
      const error = new Error('Login cloud tidak dapat dijalankan: VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY belum dikonfigurasi.');
      setCloudStatus('error');
      setStorageError(error.message);
      throw error;
    }
    if (navigator.onLine) {
      setCloudStatus('connecting');
      try {
        const profile = await loginPengurusCloud(username, password);
        const admin = isOfficialAdminAccount(profile);
        await seedCloudConfiguration(initialData, admin);
        const cloudSnapshot = await fetchCloudSnapshot(initialData, profile.id, admin);
        const profileMember = mapProfile(profile, cloudSnapshot);
        const cloudMember = cloudSnapshot.members.find((member) => member.id === profileMember.id);
        const localMember = dataRef.current.members.find((member) => member.id === profileMember.id);
        const retainLocalAvatar = localMember?.avatarSyncPending === true;
        cloudSnapshot.members = [
          ...cloudSnapshot.members.filter((member) => member.id !== profileMember.id),
          {
            ...cloudMember,
            ...profileMember,
            avatarUrl: retainLocalAvatar
              ? localMember.avatarUrl || ''
              : cloudMember?.avatarUrl || profileMember.avatarUrl,
            avatarSyncPending: retainLocalAvatar,
          },
        ];
        if (!replaceWithCloudSnapshot(cloudSnapshot)) {
          await supabase.auth.signOut();
          setCloudStatus('error');
          return false;
        }
        try {
          simpanSesiLogin(profileMember, tetapMasuk);
          sessionStorage.removeItem(SESSION_KEY);
        } catch (error) {
          setStorageError(error.message || 'Sesi login tidak dapat disimpan di browser.');
          await supabase.auth.signOut();
          setCloudStatus('error');
          return false;
        }
        cloudAuthenticatedRef.current = true;
        setMemberId(profileMember.id);
        setCloudStatus('connected');
        setStorageError('');
        return true;
      } catch (error) {
        await supabase.auth.signOut();
        setCloudStatus('error');
        const message = formatCloudError(error);
        setStorageError(message);
        throw new Error(message);
      }
    }

    const verifiedAccount = validasiLoginPengurus(username, password);
    const account = dataRef.current.members.find((member) =>
      normalizeName(member.username) === normalizeName(username) && member.password === password && member.aktif);
    if (!account || (verifiedAccount && verifiedAccount.id !== account.id)) return false;
    try {
      simpanSesiLogin(account, tetapMasuk);
      sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      setStorageError(error.message || 'Sesi login tidak dapat disimpan di browser.');
      return false;
    }
    setMemberId(account.id);
    cloudAuthenticatedRef.current = false;
    setCloudStatus(isSupabaseConfigured ? 'offline' : 'unconfigured');
    setStorageError('');
    return true;
  };

  const logout = () => {
    if (supabase) void supabase.auth.signOut();
    cloudAuthenticatedRef.current = false;
    hapusSesiLogin();
    sessionStorage.removeItem(SESSION_KEY);
    setMemberId(null);
    setCloudStatus(isSupabaseConfigured ? 'offline' : 'unconfigured');
  };

  const buildLogRecord = (currentData, account, submission, submittedAt, offlineQueueId = '', allowQueuedSession = false) => {
    const session = currentData.sesiKegiatan.find((item) => item.id === submission.sessionId);
    const closedBeforeSubmission = session?.closedAt && submittedAt >= new Date(session.closedAt).getTime();
    if (!session || (!allowQueuedSession && session.status !== 'Buka')
      || submittedAt > new Date(session.deadline).getTime() || closedBeforeSubmission) return null;
    const position = currentData.jabatan.find((item) => item.id === account.jabatanId);
    const department = currentData.bidang.find((item) => item.id === account.bidangId);
    return {
      ...submission,
      id: `log-${submittedAt}-${Math.random().toString(36).slice(2, 8)}`,
      memberId: account.id,
      nama: account.nama,
      username: account.username,
      bidangId: account.bidangId,
      bidang: department?.nama || '-',
      jabatanId: account.jabatanId,
      jabatan: position?.nama || '-',
      sessionId: session.id,
      sessionTitle: session.judul,
      jenis: session.jenis,
      poin: currentData.bobotPoin[session.jenis] || 0,
      status: 'Menunggu',
      alasan: '',
      verifikator: '',
      waktuVerifikasi: null,
      waktu: Number(submission.waktu) || submittedAt,
      submittedAt,
      offlineQueueId,
    };
  };

  const enqueueSubmission = async (kind, account, record) => {
    const queueId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const payload = { ...record, offlineQueueId: queueId };
    await enqueueOfflineSubmission({ id: queueId, ownerId: account.id, kind, payload });
    return { status: 'queued', record: payload };
  };

  const submitLog = async (submission) => {
    const currentData = dataRef.current;
    const account = currentData.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    if (!submission.kegiatan?.trim() || !submission.foto || submission.gpsValidated !== true
      || !Number.isFinite(Number(submission.lat)) || !Number.isFinite(Number(submission.lng))) {
      return { status: 'error', message: 'Logbook harus berisi kegiatan dan bukti foto dengan GPS tervalidasi.' };
    }
    const submittedAt = Number(submission.submittedAt) || Date.now();
    let preparedSubmission = submission;
    if (cloudAuthenticatedRef.current && navigator.onLine) {
      try {
        preparedSubmission = await uploadEvidenceIfOnline(submission, 'logbook', account.id);
      } catch (error) {
        return { status: 'error', message: `Foto gagal diunggah ke Supabase Storage: ${error.message || 'coba lagi.'}` };
      }
    }
    const log = buildLogRecord(currentData, account, preparedSubmission, submittedAt);
    if (!log) return { status: 'error', message: 'Sesi kegiatan sudah ditutup atau melewati batas waktu.' };
    if (!navigator.onLine) return enqueueSubmission('logbook', account, log);
    if (persist({ ...currentData, logs: [log, ...currentData.logs] })) return { status: 'saved', record: log };
    try {
      return await enqueueSubmission('logbook', account, log);
    } catch (error) {
      return { status: 'error', message: error.message || 'Laporan gagal disimpan.' };
    }
  };

  const submitPermission = async (submission) => {
    const currentData = dataRef.current;
    const account = currentData.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    if (!PERMISSION_CATEGORIES.has(submission.kategori) || !submission.alasan?.trim() || !submission.bukti) {
      return { status: 'error', message: 'Kategori, alasan, dan lampiran bukti izin wajib diisi.' };
    }
    const session = currentData.sesiKegiatan.find((item) => item.id === submission.sessionId);
    const submittedAt = Number(submission.submittedAt) || Date.now();
    if (!session || session.status !== 'Buka' || submittedAt > new Date(session.deadline).getTime()) {
      return { status: 'error', message: 'Sesi izin tidak tersedia atau batas pengajuannya telah lewat.' };
    }
    const position = currentData.jabatan.find((item) => item.id === account.jabatanId);
    const department = currentData.bidang.find((item) => item.id === account.bidangId);
    const request = {
      ...submission,
      id: `izin-${submittedAt}-${Math.random().toString(36).slice(2, 8)}`,
      memberId: account.id,
      nama: account.nama,
      username: account.username,
      bidang: department?.nama || '-',
      jabatan: position?.nama || '-',
      sessionTitle: session.judul,
      attendanceType: 'Izin / Sakit',
      poin: 0,
      status: 'Menunggu',
      alasanVerifikasi: '',
      verifikator: '',
      waktuVerifikasi: null,
      waktu: submittedAt,
      submittedAt,
    };
    if (!navigator.onLine) return enqueueSubmission('permission', account, request);
    if (persist({ ...currentData, permohonanIzin: [request, ...currentData.permohonanIzin] })) {
      return { status: 'saved', record: request };
    }
    try {
      return await enqueueSubmission('permission', account, request);
    } catch (error) {
      return { status: 'error', message: error.message || 'Pengajuan izin gagal disimpan.' };
    }
  };

  const isPiketDutyAllowed = (currentData, account, dateKey, weekday, proof = {}) => {
    if (!isHariOperasionalPiket(dateKey)) return false;
    const approvedLeave = currentData.piketPermissions.some((request) =>
      request.tanggalKey === dateKey
      && request.pengurusId === account.id
      && request.status === 'Disetujui');
    if (approvedLeave) return false;
    const roster = currentData.jadwalPiket[weekday] || [];
    const approvedSubstitution = currentData.piketPermissions.find((request) =>
      request.tanggalKey === dateKey
      && request.penggantiId === account.id
      && request.status === 'Disetujui');
    const jenisPiket = proof.jenisPiket === 'PENGGANTI' ? 'PENGGANTI' : 'BIASA';
    if (jenisPiket === 'BIASA') {
      return roster.includes(account.id) || Boolean(approvedSubstitution);
    }

    const namaDigantikan = normalizeName(proof.namaDigantikan);
    if (!namaDigantikan
      || (namaDigantikan === normalizeName(account.nama) && !proof.idJadwalTerlewat)) return false;
    if (proof.idJadwalTerlewat) {
      return getDaftarJadwalTerlewat().some((missed) =>
        missed.id === proof.idJadwalTerlewat
        && normalizeName(missed.nama) === namaDigantikan
        && (!proof.jadwalAsalTerlewat?.memberId
          || missed.memberId === proof.jadwalAsalTerlewat.memberId));
    }
    const targetMember = currentData.members.find((member) =>
      roster.includes(member.id) && normalizeName(member.nama) === namaDigantikan);
    const approvedTarget = approvedSubstitution && (
      normalizeName(approvedSubstitution.namaPengurus) === namaDigantikan
      || currentData.members.some((member) =>
        member.id === approvedSubstitution.pengurusId && normalizeName(member.nama) === namaDigantikan)
    );
    if (roster.length && !targetMember && !approvedTarget
      && proof.sumberPengganti !== 'HARI_INI_MANUAL') return false;
    const alreadyOnDuty = currentData.piketReports.some((report) =>
      report.status === 'Berjalan'
      && ((targetMember && report.memberId === targetMember.id)
        || normalizeName(report.nama) === namaDigantikan));
    if (alreadyOnDuty) return false;
    return true;
  };

  const validatePiketProof = (proof) => {
    const latitude = Number(proof.latitude);
    const longitude = Number(proof.longitude);
    if (!proof.foto || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return { valid: false, message: 'Bukti foto dan koordinat GPS wajib tersedia.' };
    }
    const coordinates = getKoordinatSekretariat();
    const storedRadius = localStorage.getItem(RADIUS_STORAGE_KEY);
    const parsedRadius = Number(storedRadius);
    const radiusMeters = storedRadius !== null && Number.isFinite(parsedRadius)
      && parsedRadius >= 5 && parsedRadius <= 500
      ? parsedRadius
      : Number(dataRef.current.sekreConfig.radiusMeters);
    const distanceMeters = haversineDistance(
      { latitude, longitude },
      coordinates,
    );
    if (distanceMeters > Number(radiusMeters)) {
      return { valid: false, message: `Lokasi berada di luar radius sekretariat ${radiusMeters} meter.` };
    }
    return { valid: true, distanceMeters };
  };

  const savePiketCheckIn = async (proof) => {
    const currentData = dataRef.current;
    const account = currentData.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    const date = new Date();
    const dateKey = localDateKey(date);
    const weekday = getWeekday(date);
    const simulatedTesting = import.meta.env.DEV && proof.simulasiLokasi === true;
    if (!simulatedTesting && !isHariOperasionalPiket(date)) {
      return { status: 'error', message: 'Piket hanya beroperasi pada hari Senin sampai Jumat.' };
    }
    const jenisPiket = proof.jenisPiket === 'PENGGANTI' ? 'PENGGANTI' : 'BIASA';
    const namaDigantikan = String(proof.namaDigantikan || '').trim();
    if (!simulatedTesting
      && !isPiketDutyAllowed(currentData, account, dateKey, weekday, { ...proof, jenisPiket, namaDigantikan })) {
      return {
        status: 'error',
        message: jenisPiket === 'PENGGANTI'
          ? 'Pengurus yang digantikan tidak valid, sudah hadir, atau nama pengganti belum diisi.'
          : `Anda tidak tercatat bertugas pada hari ${weekday}.`,
      };
    }
    if (currentData.piketReports.some((report) => report.memberId === account.id && report.status === 'Berjalan')) {
      return { status: 'error', message: 'Anda sudah memiliki piket yang sedang berjalan.' };
    }
    const location = validatePiketProof(proof);
    if (!location.valid) return { status: 'error', message: location.message };
    let fotoMasukUrl = proof.foto;
    if (cloudAuthenticatedRef.current && navigator.onLine) {
      try {
        ({ fotoMasukUrl } = await uploadEvidenceIfOnline({ fotoMasukUrl }, 'piket', account.id));
      } catch (error) {
        return { status: 'error', message: `Foto masuk gagal diunggah ke Supabase Storage: ${error.message || 'coba lagi.'}` };
      }
    }
    const position = currentData.jabatan.find((item) => item.id === account.jabatanId);
    const department = currentData.bidang.find((item) => item.id === account.bidangId);
    const reportId = `piket-${account.id}-${Date.now()}`;
    const offlineQueueId = navigator.onLine ? '' : makeOfflineId();
    const report = {
      id: reportId,
      memberId: account.id,
      nama: account.nama,
      jenisPiket,
      namaDigantikan: jenisPiket === 'PENGGANTI' ? namaDigantikan : '',
      catatanPengganti: jenisPiket === 'PENGGANTI' ? String(proof.catatanPengganti || '').trim() : '',
      tanggalPengganti: jenisPiket === 'PENGGANTI' ? String(proof.tanggalPengganti || dateKey) : dateKey,
      tanggalPenggantiFormatted: jenisPiket === 'PENGGANTI'
        ? String(proof.tanggalPenggantiFormatted || '')
        : '',
      idJadwalTerlewat: jenisPiket === 'PENGGANTI' ? String(proof.idJadwalTerlewat || '') : '',
      jadwalAsalTerlewat: jenisPiket === 'PENGGANTI' ? proof.jadwalAsalTerlewat || null : null,
      bidangId: account.bidangId,
      bidang: department?.nama || '-',
      jabatan: position?.nama || '-',
      tanggalKey: dateKey,
      hari: weekday,
      status: 'Berjalan',
      waktuMasuk: Number(proof.capturedAt) || Date.now(),
      koordinatMasuk: { latitude: Number(proof.latitude), longitude: Number(proof.longitude) },
      jarakMasukMeter: Math.round(location.distanceMeters),
      fotoMasukUrl,
      simulasiLokasi: simulatedTesting,
      poin: 0,
      offlineQueueId,
    };
    if (offlineQueueId) {
      try {
        await enqueueOfflineSubmission({
          id: offlineQueueId,
          ownerId: account.id,
          kind: 'piket',
          payload: { action: 'masuk', report },
        });
      } catch (error) {
        return { status: 'error', message: error.message || 'Bukti piket belum dapat dimasukkan ke antrean offline.' };
      }
    }
    if (!persist({ ...currentData, piketReports: [report, ...currentData.piketReports] })) {
      return { status: 'error', message: 'Bukti piket gagal disimpan di penyimpanan perangkat.' };
    }
    window.dispatchEvent(new Event('piket-status-updated'));
    return { status: offlineQueueId ? 'queued' : 'saved', record: report };
  };

  const savePiketCheckOut = async (proof) => {
    const currentData = dataRef.current;
    const account = currentData.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    if (!isHariOperasionalPiket(new Date())) {
      return { status: 'error', message: 'Absen piket hanya dapat diselesaikan pada hari Senin sampai Jumat.' };
    }
    const report = currentData.piketReports.find((item) => item.memberId === account.id && item.status === 'Berjalan');
    if (!report) return { status: 'error', message: 'Tidak ada sesi piket berjalan untuk diselesaikan.' };
    const capturedAt = Number(proof.capturedAt) || Date.now();
    const minDurationMs = Number(currentData.sekreConfig.minDurasiMenit) * 60000;
    if (capturedAt - new Date(report.waktuMasuk).getTime() < minDurationMs) {
      return { status: 'error', message: `Durasi piket minimal ${currentData.sekreConfig.minDurasiMenit} menit belum terpenuhi.` };
    }
    const location = validatePiketProof(proof);
    if (!location.valid) return { status: 'error', message: location.message };
    let fotoPulangUrl = proof.foto;
    if (cloudAuthenticatedRef.current && navigator.onLine) {
      try {
        ({ fotoPulangUrl } = await uploadEvidenceIfOnline({ fotoPulangUrl }, 'piket', account.id));
      } catch (error) {
        return { status: 'error', message: `Foto pulang gagal diunggah ke Supabase Storage: ${error.message || 'coba lagi.'}` };
      }
    }
    const offlineQueueId = navigator.onLine ? '' : makeOfflineId();
    const updatedReport = {
      ...report,
      status: 'Disetujui',
      waktuPulang: capturedAt,
      koordinatPulang: { latitude: Number(proof.latitude), longitude: Number(proof.longitude) },
      jarakPulangMeter: Math.round(location.distanceMeters),
      fotoPulangUrl,
      simulasiLokasi: Boolean(report.simulasiLokasi || proof.simulasiLokasi),
      durasiMenit: Math.floor((capturedAt - new Date(report.waktuMasuk).getTime()) / 60000),
      poin: Number(currentData.sekreConfig.poinPerPiket) || 0,
      kategoriLogbook: report.jenisPiket === 'PENGGANTI'
        ? report.idJadwalTerlewat
          ? `Piket Pengganti Terlewat (a.n. ${report.namaDigantikan} · Jadwal ${report.jadwalAsalTerlewat?.tanggalLengkap || '-'} → Diganti ${report.tanggalPenggantiFormatted || report.tanggalPengganti || report.tanggalKey})`
          : `Piket Pengganti (a.n. ${report.namaDigantikan} · ${report.tanggalPenggantiFormatted || report.tanggalPengganti || report.tanggalKey})`
        : `Piket Sekretariat (Reguler · ${report.tanggalPenggantiFormatted || report.tanggalKey})`,
      offlineQueueId: offlineQueueId || report.offlineQueueId,
    };
    if (offlineQueueId) {
      try {
        await enqueueOfflineSubmission({
          id: offlineQueueId,
          ownerId: account.id,
          kind: 'piket',
          payload: { action: 'pulang', report: updatedReport },
        });
      } catch (error) {
        return { status: 'error', message: error.message || 'Piket selesai, tetapi bukti belum masuk antrean offline.' };
      }
    }
    const piketReports = currentData.piketReports.map((item) => item.id === report.id ? updatedReport : item);
    if (!persist({ ...currentData, piketReports })) {
      return { status: 'error', message: 'Piket selesai, tetapi laporan gagal disimpan di perangkat.' };
    }
    window.dispatchEvent(new Event('piket-status-updated'));
    return { status: offlineQueueId ? 'queued' : 'saved', record: updatedReport };
  };

  const submitPiketPermission = async (form) => {
    const { kategoriAlasan, penggantiId } = form;
    const alasanIzin = String(form.alasanIzin || form.alasanDetail || '').trim();
    const currentData = dataRef.current;
    const account = currentData.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    const dateKey = String(form.tanggalKey || '').slice(0, 10);
    if (!isHariOperasionalPiket(dateKey)) {
      return { status: 'error', message: 'Tanggal izin harus jatuh pada hari Senin sampai Jumat.' };
    }
    if (!dateKey || dateKey < getTanggalOperasionalTerdekat()) {
      return { status: 'error', message: 'Pilih tanggal piket berikutnya, bukan tanggal yang sudah lewat.' };
    }
    const date = new Date(`${dateKey}T12:00:00`);
    const weekday = getWeekday(date);
    if (!(currentData.jadwalPiket[weekday] || []).includes(account.id)) {
      return { status: 'error', message: `Anda tidak memiliki jadwal piket pada hari ${weekday}, ${dateKey}.` };
    }
    const replacement = currentData.members.find((member) => member.id === penggantiId && member.aktif);
    if (!replacement || replacement.id === account.id || !alasanIzin
      || !String(kategoriAlasan || '').trim()) {
      return { status: 'error', message: 'Pilih pengurus pengganti dan isi kategori serta alasan izin.' };
    }
    if (currentData.piketPermissions.some((request) =>
      request.pengurusId === account.id && request.tanggalKey === dateKey && request.status !== 'Ditolak')) {
      return { status: 'error', message: 'Pengajuan izin piket untuk tanggal tersebut sudah tercatat.' };
    }
    const position = currentData.jabatan.find((item) => item.id === account.jabatanId);
    const department = currentData.bidang.find((item) => item.id === account.bidangId);
    const replacementPosition = currentData.jabatan.find((item) => item.id === replacement.jabatanId);
    const replacementDepartment = currentData.bidang.find((item) => item.id === replacement.bidangId);
    const offlineQueueId = navigator.onLine ? '' : makeOfflineId();
    const request = {
      id: `piket-izin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tanggalKey: dateKey,
      sesiPiket: form.sesiPiket || 'PAGI',
      hari: weekday,
      pengurusId: account.id,
      namaPengurus: account.nama,
      bidangPengurus: department?.nama || '-',
      bidang: department?.nama || '-',
      jabatan: position?.nama || '-',
      kategoriAlasan,
      alasanIzin,
      alasanDetail: alasanIzin,
      penggantiId: replacement.id,
      namaPengganti: replacement.nama,
      bidangPengganti: replacementDepartment?.nama || '-',
      jabatanPengganti: replacementPosition?.nama || '-',
      tanggal: dateKey,
      status: 'Menunggu Tinjauan',
      catatanAdmin: '',
      ditinjauOleh: '',
      waktuAjukan: new Date().toISOString(),
      offlineQueueId,
    };
    if (offlineQueueId) {
      try {
        await enqueueOfflineSubmission({
          id: offlineQueueId,
          ownerId: account.id,
          kind: 'piket-permission',
          payload: request,
        });
      } catch (error) {
        return { status: 'error', message: error.message || 'Pengajuan izin belum dapat dimasukkan ke antrean offline.' };
      }
    }
    if (!persist({ ...currentData, piketPermissions: [request, ...currentData.piketPermissions] })) {
      return { status: 'error', message: 'Pengajuan izin gagal disimpan di perangkat.' };
    }
    return { status: offlineQueueId ? 'queued' : 'saved', record: request };
  };

  const verifyPiketPermission = (requestId, status, note = '') => {
    if (!isAdminEvaluator || !['Disetujui', 'Ditolak'].includes(status)) return false;
    if (status === 'Ditolak' && !note.trim()) return false;
    const request = dataRef.current.piketPermissions.find((item) => item.id === requestId);
    if (!request || request.status !== 'Menunggu Tinjauan') return false;
    const piketPermissions = dataRef.current.piketPermissions.map((item) => item.id === requestId ? {
      ...item,
      status,
      catatanAdmin: status === 'Ditolak' ? note.trim() : '',
      ditinjauOleh: userRecord.nama,
      waktuTinjau: new Date().toISOString(),
    } : item);
    return persist({ ...dataRef.current, piketPermissions });
  };

  const updateSekreConfig = (sekreConfig) => {
    const role = dataRef.current.jabatan.find((item) => item.id === userRecord?.jabatanId)?.id;
    if (!isAdminEvaluator || !bisaKelolaPengaturanPiket(role)) {
      setStorageError('Pengaturan sekretariat hanya dapat dikelola Personalia atau Sekum.');
      return false;
    }
    if (!/^\d{6}$/.test(String(sekreConfig.adminPin || ''))) {
      setStorageError('PIN Admin harus terdiri dari tepat 6 angka.');
      return false;
    }
    return persist({ ...dataRef.current, sekreConfig: { ...dataRef.current.sekreConfig, ...sekreConfig } });
  };

  const syncQueuedSubmission = async (queuedItem) => {
    const currentData = dataRef.current;
    const account = currentData.members.find((member) => member.id === queuedItem.ownerId && member.aktif);
    if (!account) return false;
    const record = queuedItem.payload;
    if (queuedItem.kind === 'logbook') {
      const existing = currentData.logs.find((item) => item.id === record.id
        || item.offlineQueueId === queuedItem.id);
      let normalizedLog = existing;
      if (!normalizedLog) {
        const session = currentData.sesiKegiatan.find((item) => item.id === record.sessionId);
        if (!session || Number(record.submittedAt) > new Date(session.deadline).getTime()) return false;
        if (session.closedAt && Number(record.submittedAt) >= new Date(session.closedAt).getTime()) return false;
        normalizedLog = buildLogRecord(currentData, account, record, record.submittedAt, queuedItem.id, true);
        if (!normalizedLog) return false;
        normalizedLog.poin = Number(record.poin) || 0;
      }
      if (cloudAuthenticatedRef.current && navigator.onLine) {
        normalizedLog = await uploadEvidenceIfOnline(normalizedLog, 'logbook', account.id);
        await upsertCloudLog(normalizedLog, 'logbook');
        setCloudStatus('connected');
      }
      const syncedLog = withoutOfflineQueueId(normalizedLog);
      const logs = existing
        ? currentData.logs.map((item) => item.id === existing.id ? syncedLog : item)
        : [syncedLog, ...currentData.logs];
      return persist({ ...currentData, logs }, { skipCloudSync: true });
    }
    if (queuedItem.kind === 'permission') {
      if (currentData.permohonanIzin.some((item) => item.offlineQueueId === queuedItem.id)) return true;
      const session = currentData.sesiKegiatan.find((item) => item.id === record.sessionId);
      if (!session || Number(record.submittedAt) > new Date(session.deadline).getTime()) return false;
      if (session.closedAt && Number(record.submittedAt) >= new Date(session.closedAt).getTime()) return false;
      const position = currentData.jabatan.find((item) => item.id === account.jabatanId);
      const department = currentData.bidang.find((item) => item.id === account.bidangId);
      const normalizedRequest = {
        ...record,
        memberId: account.id,
        nama: account.nama,
        username: account.username,
        jabatan: position?.nama || '-',
        bidang: department?.nama || '-',
        sessionTitle: session.judul,
        poin: 0,
        offlineQueueId: queuedItem.id,
      };
      return persist({ ...currentData, permohonanIzin: [normalizedRequest, ...currentData.permohonanIzin] });
    }
    if (queuedItem.kind === 'piket') {
      const { report: queuedReport } = record;
      const existing = currentData.piketReports.find((item) => item.id === queuedReport.id);
      let reportToSync = existing || queuedReport;
      if (cloudAuthenticatedRef.current && navigator.onLine) {
        reportToSync = await uploadEvidenceIfOnline(reportToSync, 'piket', account.id);
        await upsertCloudLog(reportToSync, 'piket');
        setCloudStatus('connected');
      }
      const syncedReport = withoutOfflineQueueId(reportToSync);
      const piketReports = existing
        ? currentData.piketReports.map((item) => item.id === existing.id ? syncedReport : item)
        : [syncedReport, ...currentData.piketReports];
      return persist({ ...currentData, piketReports }, { skipCloudSync: true });
    }
    if (queuedItem.kind === 'piket-permission') {
      if (currentData.piketPermissions.some((item) => item.id === record.id)) return true;
      return persist({ ...currentData, piketPermissions: [record, ...currentData.piketPermissions] });
    }
    return false;
  };

  const syncQueuedSubmissionRef = useRef(syncQueuedSubmission);
  syncQueuedSubmissionRef.current = syncQueuedSubmission;
  useEffect(() => listenForNetworkRestore((item) => syncQueuedSubmissionRef.current(item)), []);

  const syncOfflineNow = (ownerId = isAdminEvaluator ? undefined : memberId) =>
    syncOfflineQueue((item) => syncQueuedSubmissionRef.current(item), ownerId);

  const verifyLog = (logId, status, note = '') => {
    if (!isAdminEvaluator || !['Disetujui', 'Ditolak'].includes(status)) return false;
    if (status === 'Ditolak' && !note.trim()) return false;
    const log = dataRef.current.logs.find((item) => item.id === logId);
    if (!log || log.status !== 'Menunggu') return false;
    const updatedLogs = dataRef.current.logs.map((item) => item.id === logId ? {
      ...item,
      status,
      alasan: status === 'Ditolak' ? note.trim() : '',
      verifikator: userRecord.nama,
      waktuVerifikasi: Date.now(),
    } : item);
    return persist({ ...dataRef.current, logs: updatedLogs });
  };

  const verifyPermission = (requestId, status, note = '') => {
    if (!isAdminEvaluator || !['Disetujui', 'Ditolak'].includes(status)) return false;
    if (status === 'Ditolak' && !note.trim()) return false;
    const request = dataRef.current.permohonanIzin.find((item) => item.id === requestId);
    if (!request || request.status !== 'Menunggu') return false;
    const permohonanIzin = dataRef.current.permohonanIzin.map((item) => item.id === requestId ? {
      ...item,
      status,
      alasanVerifikasi: status === 'Ditolak' ? note.trim() : '',
      verifikator: userRecord.nama,
      waktuVerifikasi: Date.now(),
    } : item);
    return persist({ ...dataRef.current, permohonanIzin });
  };

  const replaceSessions = (sesiKegiatan) => {
    if (!isAdminEvaluator) return false;
    if (sesiKegiatan.some((session) => {
      const scheduledAt = new Date(session.tanggalPelaksanaan).getTime();
      const deadline = new Date(session.deadline).getTime();
      return !session.judul?.trim() || !Object.hasOwn(dataRef.current.bobotPoin, session.jenis)
        || !Number.isFinite(scheduledAt) || !Number.isFinite(deadline) || deadline <= scheduledAt;
    })) {
      setStorageError('Judul, jenis kegiatan, waktu pelaksanaan, dan deadline sesi harus valid.');
      return false;
    }
    return persist({ ...dataRef.current, sesiKegiatan });
  };

  const replacePiketSchedule = (jadwalPiket) => {
    if (!isAdminEvaluator) return false;
    const activeDays = Object.keys(initialData.jadwalPiket);
    const activeMemberIds = new Set(dataRef.current.members.filter((member) => member.aktif).map((member) => member.id));
    const valid = jadwalPiket && typeof jadwalPiket === 'object'
      && Object.keys(jadwalPiket).every((hari) => activeDays.includes(hari))
      && activeDays.every((hari) => Array.isArray(jadwalPiket[hari])
      && new Set(jadwalPiket[hari]).size === jadwalPiket[hari].length
      && jadwalPiket[hari].every((id) => activeMemberIds.has(id)));
    if (!valid) {
      setStorageError('Jadwal piket tidak valid. Periksa kembali anggota dan hari yang dipilih.');
      return false;
    }
    const previousSchedule = localStorage.getItem(JADWAL_PIKET_STORAGE_KEY);
    try {
      localStorage.setItem(JADWAL_PIKET_STORAGE_KEY, JSON.stringify(jadwalPiket));
    } catch (error) {
      setStorageError(`Jadwal piket gagal disimpan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return false;
    }
    if (!persist({ ...dataRef.current, jadwalPiket })) {
      try {
        if (previousSchedule === null) localStorage.removeItem(JADWAL_PIKET_STORAGE_KEY);
        else localStorage.setItem(JADWAL_PIKET_STORAGE_KEY, previousSchedule);
      } catch {
        setStorageError('Jadwal gagal disimpan dan nilai jadwal lokal sebelumnya tidak dapat dipulihkan.');
      }
      return false;
    }
    window.dispatchEvent(new Event('piket-status-updated'));
    return true;
  };

  const replacePiketSwapRequests = (piketSwapRequests) => {
    try {
      localStorage.setItem(TUKAR_JADWAL_STORAGE_KEY, JSON.stringify(piketSwapRequests));
    } catch (error) {
      setStorageError(`Pengajuan tukar jadwal gagal disimpan lokal: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return false;
    }
    return persist({ ...dataRef.current, piketSwapRequests });
  };

  const issueCertificate = (candidate, period, signatories, awardCategory) => {
    if (!isAdminEvaluator) return { error: 'Hanya evaluator yang dapat menerbitkan sertifikat.' };
    const currentData = dataRef.current;
    const category = awardCategory || candidate.judulPenghargaan || 'BEST STAFF OF THE MONTH';
    const previous = currentData.certificates.find((certificate) =>
      certificate.period === period
      && certificate.memberId === candidate.id
      && (certificate.judulPenghargaan || 'BEST STAFF OF THE MONTH') === category);
    if (previous) return { certificate: previous };
    const [year, month] = period.split('-').map(Number);
    const romanMonths = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const sequence = String(currentData.certificates.length + 1).padStart(3, '0');
    const code = category.includes('KABID') ? 'BK' : 'BS';
    const certificate = {
      id: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nomor: `${sequence}/SERT-${code}/${ORG_CONFIG.singkatan}/${romanMonths[month]}/${year}`,
      period,
      memberId: candidate.id,
      nama: candidate.nama,
      jabatan: candidate.jabatan,
      bidang: candidate.bidang,
      judulPenghargaan: category,
      signatories,
      diterbitkanPada: Date.now(),
    };
    if (!persist({ ...currentData, certificates: [...currentData.certificates, certificate] })) {
      return { error: 'Sertifikat dibuat, tetapi nomor penerbitan tidak dapat disimpan.' };
    }
    return { certificate };
  };

  const replaceMasterData = async (collection, items) => {
    const fail = (message) => {
      setStorageError(message);
      return { ok: false, cloudSynced: false, message };
    };
    if (!isAdminEvaluator || !['bidang', 'jabatan', 'members'].includes(collection)) {
      return fail('Hanya evaluator yang dapat mengelola Master Data.');
    }
    const currentData = dataRef.current;
    let updatedItems = items;
    if (collection === 'members') {
      const currentMembers = new Map(currentData.members.map((member) => [member.id, member]));
      if (items.some((member) => isOfficialAdminAccount(member) && !currentMembers.has(member.id))) {
        return fail('Username sekum dan personalia dicadangkan untuk akun sistem resmi.');
      }
      if (items.some((member) => !isOfficialAdminAccount(member)
        && ['admin', 'sekum', 'personalia'].includes(normalizeName(member.role)))) {
        return fail('Role akses Sekum dan Personalia hanya dapat dimiliki akun sistem resmi.');
      }
      updatedItems = items.map((item) => {
        const previous = currentMembers.get(item.id);
        if (isOfficialAdminAccount(previous)) {
          return {
            ...item,
            ...previous,
            role: getSystemAccessRole(previous),
            isAdmin: true,
            aktif: true,
          };
        }
        return {
          ...item,
          role: 'pengurus',
          isAdmin: false,
          password: item.password || previous?.password || '',
        };
      });
      const includedIds = new Set(updatedItems.map((member) => member.id));
      updatedItems.push(...currentData.members.filter((member) =>
        isOfficialAdminAccount(member) && !includedIds.has(member.id)));
      if (updatedItems.some((member) => !member.username
        || (!member.password && (!cloudAuthenticatedRef.current || !currentMembers.has(member.id))))) {
        return fail('Setiap akun baru harus memiliki username dan password.');
      }
      const usernames = updatedItems.map((member) => normalizeName(member.username));
      if (new Set(usernames).size !== usernames.length) {
        return fail('Username harus unik.');
      }
      if (currentData.logs.some((log) => !updatedItems.some((member) => member.id === log.memberId))
        || currentData.permohonanIzin.some((request) => !updatedItems.some((member) => member.id === request.memberId))) {
        return fail('Pengurus dengan riwayat logbook atau izin tidak dapat dihapus. Ubah statusnya menjadi nonaktif.');
      }
    }
    const nextData = { ...currentData, [collection]: updatedItems };
    if (collection === 'members') {
      const memberIds = new Set(updatedItems.map((member) => member.id));
      const activeMemberIds = new Set(updatedItems.filter((member) => member.aktif).map((member) => member.id));
      nextData.jadwalPiket = Object.fromEntries(
        Object.entries(currentData.jadwalPiket).map(([hari, ids]) => [
          hari,
          ids.filter((id) => memberIds.has(id) && activeMemberIds.has(id)),
        ]),
      );
    }
    const hasActiveEvaluator = nextData.members.some((member) => hasEvaluatorAccess(member));
    if (!hasActiveEvaluator) {
      return fail('Minimal satu pengurus aktif harus memiliki akses Personalia/Sekum.');
    }
    if (collection === 'bidang') {
      const removedItemIds = new Set(
        currentData.bidang
          .filter((item) => !updatedItems.some((updatedItem) => updatedItem.id === item.id))
          .map((item) => item.id),
      );
      if (nextData.members.some((member) => removedItemIds.has(member.bidangId))) {
        return fail('Bidang yang masih digunakan pengurus tidak dapat dihapus.');
      }
    }
    if (collection === 'jabatan') {
      const removedItemIds = new Set(
        currentData.jabatan
          .filter((item) => !updatedItems.some((updatedItem) => updatedItem.id === item.id))
          .map((item) => item.id),
      );
      if (nextData.members.some((member) => removedItemIds.has(member.jabatanId))) {
        return fail('Jabatan yang masih digunakan pengurus tidak dapat dihapus.');
      }
    }
    if (!persist(nextData, { skipCloudSync: true })) {
      return { ok: false, cloudSynced: false, message: 'Perubahan tidak tersimpan. Periksa ruang penyimpanan browser.' };
    }
    if (!supabase) {
      return { ok: true, cloudSynced: false, message: 'Tersimpan di perangkat ini; Supabase Cloud belum dikonfigurasi.' };
    }
    if (!cloudAuthenticatedRef.current || !navigator.onLine) {
      return {
        ok: true,
        cloudSynced: false,
        message: !navigator.onLine
          ? 'Tersimpan lokal, tetapi belum tersinkron ke cloud karena perangkat offline.'
          : 'Tersimpan lokal, tetapi belum tersinkron ke cloud karena sesi Supabase belum aktif.',
      };
    }
    setCloudStatus('syncing');
    try {
      await syncChangedCloudData(currentData, nextData, memberIdRef.current, isAdminRef.current);
      const latestData = dataRef.current;
      const sanitized = {
        ...latestData,
        members: latestData.members.map(({ password, ...member }) => member),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      const cachedAccounts = JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || '[]');
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(
        (Array.isArray(cachedAccounts) ? cachedAccounts : [])
          .map(({ password, ...account }) => account),
      ));
      dataRef.current = sanitized;
      setData(sanitized);
      setCloudStatus('connected');
      setStorageError('');
      return { ok: true, cloudSynced: true, message: 'Berhasil disimpan dan tersinkron ke Supabase Cloud.' };
    } catch (error) {
      setCloudStatus('error');
      const message = `Tersimpan lokal, tetapi sinkronisasi cloud gagal: ${error.message || 'periksa koneksi Supabase.'}`;
      setStorageError(message);
      return { ok: true, cloudSynced: false, message };
    }
  };

  const generateMemberAccounts = (rawText) => {
    if (!bisaAksesAdmin(user)) return { error: 'Hanya Personalia dan Sekum yang dapat mengelola akun.' };
    let previousCache;
    try {
      previousCache = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    } catch (error) {
      return { error: error.message || 'Penyimpanan akun tidak dapat dibaca.' };
    }

    const generated = buatAkunMassalDariDaftar(rawText);
    if (generated.error) return { error: generated.error };
    const currentData = dataRef.current;
    const departments = [...currentData.bidang];
    const usedIds = new Set(currentData.members.map((member) => member.id));
    const getDepartment = (account) => {
      let department = departments.find((item) =>
        item.id === account.bidangId || normalizeName(item.nama) === normalizeName(account.divisi));
      if (!department) {
        const baseId = `bidang-${normalizeName(account.divisi).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pengurus'}`;
        let id = baseId;
        let suffix = 2;
        while (departments.some((item) => item.id === id)) {
          id = `${baseId}-${suffix}`;
          suffix += 1;
        }
        department = { id, nama: account.divisi || 'Pengurus' };
        departments.push(department);
      }
      return department;
    };
    const getPosition = (account) => {
      const requestedPosition = normalizeName(account.jabatanId || account.jabatan || 'staf');
      const match = currentData.jabatan.find((position) =>
        normalizeName(position.id) === requestedPosition || normalizeName(position.nama) === requestedPosition);
      if (match) return match;
      return currentData.jabatan.find((position) => position.id === 'staf')
        || currentData.jabatan[0];
    };
    const members = generated.daftarTerbaru
      .filter((account) => account.username && account.nama)
      .map((account) => {
        const previous = currentData.members.find((member) =>
          normalizeName(member.username) === normalizeName(account.username));
        if (isOfficialAdminAccount(previous)) {
          return {
            ...previous,
            role: getSystemAccessRole(previous),
            isAdmin: true,
            aktif: true,
          };
        }
        const department = getDepartment(account);
        const position = getPosition(account);
        let id = previous?.id || account.id || `member-${account.nim || account.username}`;
        if (!previous && usedIds.has(id)) {
          id = `${id}-${Date.now().toString(36)}`;
        }
        usedIds.add(id);
        return {
          ...previous,
          id,
          username: account.username,
          nim: account.nim || account.username,
          nama: account.nama,
          password: account.password || previous?.password || (previous ? '' : account.nim || account.username),
          bidangId: department.id,
          jabatanId: position?.id || 'staf',
          role: 'pengurus',
          isAdmin: false,
          aktif: previous?.aktif ?? account.aktif ?? true,
        };
      });
    const nextData = { ...currentData, bidang: departments, members };
    if (!nextData.members.some((member) => hasEvaluatorAccess(member))) {
      try {
        if (previousCache === null) localStorage.removeItem(ACCOUNTS_STORAGE_KEY);
        else localStorage.setItem(ACCOUNTS_STORAGE_KEY, previousCache);
      } catch {
        setStorageError('Akun tidak diubah; cache akun lama gagal dipulihkan.');
      }
      return { error: 'Minimal satu akun aktif Personalia/Sekum harus tetap tersedia.' };
    }
    if (!persistAccountData(nextData)) {
      try {
        if (previousCache === null) localStorage.removeItem(ACCOUNTS_STORAGE_KEY);
        else localStorage.setItem(ACCOUNTS_STORAGE_KEY, previousCache);
      } catch {
        setStorageError('Akun gagal disimpan dan cache akun lama gagal dipulihkan.');
      }
      return { error: 'Akun gagal disimpan. Periksa kapasitas penyimpanan browser.' };
    }
    return { ...generated, jumlahDiperbarui: generated.jumlahDiperbarui };
  };

  const resetAccountPassword = async (targetMemberId) => {
    if (!bisaAksesAdmin(user)) return { status: 'error', message: 'Hanya Personalia dan Sekum yang dapat mereset password.' };
    const currentData = dataRef.current;
    const target = currentData.members.find((member) => member.id === targetMemberId);
    if (!target) return { status: 'error', message: 'Akun pengurus tidak ditemukan.' };
    if (isOfficialAdminAccount(target) && isSupabaseConfigured && !cloudAuthenticatedRef.current) {
      return {
        status: 'error',
        message: 'Password akun sistem hanya dapat diubah saat login cloud tersambung.',
      };
    }
    const password = target.nim || target.username;
    if (cloudAuthenticatedRef.current) {
      try {
        await callHimesbangAuth('reset-password', { targetId: targetMemberId });
        return { status: 'saved', password };
      } catch (error) {
        return { status: 'error', message: error.message || 'Password gagal direset melalui Supabase.' };
      }
    }
    const nextData = {
      ...currentData,
      members: currentData.members.map((member) =>
        member.id === targetMemberId ? { ...member, password } : member),
    };
    if (!persistAccountData(nextData)) {
      return { status: 'error', message: 'Password gagal direset. Periksa penyimpanan browser.' };
    }
    return { status: 'saved', password };
  };

  const updateOwnPassword = async (currentPassword, nextPassword) => {
    const account = dataRef.current.members.find((member) => member.id === memberId && member.aktif);
    if (!account) return { status: 'error', message: 'Sesi akun tidak aktif.' };
    if (cloudAuthenticatedRef.current) {
      try {
        await callHimesbangAuth('change-password', { currentPassword, newPassword: nextPassword });
        return { status: 'saved' };
      } catch (error) {
        return { status: 'error', message: error.message || 'Password gagal diperbarui melalui Supabase.' };
      }
    }
    if (account.password !== currentPassword) {
      return { status: 'error', message: 'Password saat ini tidak sesuai.' };
    }
    if (String(nextPassword || '').length < 8) {
      return { status: 'error', message: 'Password baru harus terdiri dari minimal 8 karakter.' };
    }
    if (nextPassword === currentPassword) {
      return { status: 'error', message: 'Password baru harus berbeda dari password saat ini.' };
    }
    const nextData = {
      ...dataRef.current,
      members: dataRef.current.members.map((member) =>
        member.id === account.id ? { ...member, password: nextPassword } : member),
    };
    if (!persistAccountData(nextData)) {
      return { status: 'error', message: 'Password gagal diperbarui. Periksa penyimpanan browser.' };
    }
    return { status: 'saved' };
  };

  const updateWeights = (bobotPoin) => {
    if (!isAdminEvaluator) return false;
    return persist({ ...dataRef.current, bobotPoin });
  };

  const authValue = useMemo(() => ({
    user,
    isAuthenticated: Boolean(user),
    isAdminEvaluator,
    cloudStatus,
    login,
    logout,
    updateOwnAvatar,
    removeOwnAvatar,
    storageError,
  }), [user, isAdminEvaluator, cloudStatus, storageError]);

  const logbookValue = useMemo(() => {
    if (!userRecord) return null;
    const currentIsAdmin = hasEvaluatorAccess(userRecord);
    const scopedLogs = currentIsAdmin
      ? data.logs
      : data.logs.filter((log) => log.memberId === userRecord.id).map(({ poin, ...log }) => log);
    const scopedPermissions = currentIsAdmin
      ? data.permohonanIzin
      : data.permohonanIzin.filter((request) => request.memberId === userRecord.id).map(({ poin, ...request }) => request);
    const visibleSessions = currentIsAdmin
      ? data.sesiKegiatan
      : data.sesiKegiatan.filter((session) => session.status === 'Buka' && new Date(session.deadline).getTime() > Date.now());
    const weekday = getWeekday();
    const safePiketMembers = data.members.filter((member) => member.aktif).map((member) => ({
      id: member.id,
      nama: member.nama,
      bidangId: member.bidangId,
      bidang: data.bidang.find((item) => item.id === member.bidangId)?.nama || '-',
    }));
    const activeCoordinates = getKoordinatSekretariat();
    return {
      user,
      isAdminEvaluator: currentIsAdmin,
      cloudStatus,
      logs: scopedLogs,
      permohonanIzin: scopedPermissions,
      sesiKegiatan: visibleSessions,
      bidang: data.bidang,
      jabatan: currentIsAdmin ? data.jabatan : [],
      members: currentIsAdmin ? data.members.map((member) => {
        const { password, ...safeMember } = member;
        return safeMember;
      }) : [],
      bobotPoin: currentIsAdmin ? data.bobotPoin : {},
      jenisKegiatan: Object.keys(data.bobotPoin),
      submitLog,
      submitPermission,
      verifyLog,
      verifyPermission,
      replaceMasterData,
      generateMemberAccounts,
      resetAccountPassword,
      updateOwnPassword,
      updateWeights,
      replaceSessions,
      jadwalPiket: data.jadwalPiket,
      piketAllMembers: safePiketMembers,
      replacePiketSchedule,
      piketSwapRequests: data.piketSwapRequests || [],
      replacePiketSwapRequests,
      sekreConfig: currentIsAdmin ? data.sekreConfig : {},
      piketConfig: currentIsAdmin ? {
        ...data.sekreConfig,
        lat: activeCoordinates.latitude,
        lng: activeCoordinates.longitude,
      } : {
        namaSekretariat: data.sekreConfig.namaSekretariat,
        lat: activeCoordinates.latitude,
        lng: activeCoordinates.longitude,
        radiusMeters: data.sekreConfig.radiusMeters,
        minDurasiMenit: data.sekreConfig.minDurasiMenit,
      },
      piketPengurusOptions: currentIsAdmin ? safePiketMembers : safePiketMembers.filter((member) => member.id !== userRecord.id),
      piketRosterHariIni: (data.jadwalPiket[weekday] || []).map((id) => safePiketMembers.find((member) => member.id === id)).filter(Boolean),
      piketSubstitutions: currentIsAdmin ? data.piketPermissions : data.piketPermissions.filter((request) => request.penggantiId === userRecord.id),
      updateSekreConfig,
      piketReports: currentIsAdmin
        ? data.piketReports
        : data.piketReports.filter((report) => report.memberId === userRecord.id)
          .map(({ poin, ...report }) => report),
      piketPermissions: currentIsAdmin
        ? data.piketPermissions
        : data.piketPermissions.filter((request) => request.pengurusId === userRecord.id),
      savePiketCheckIn,
      savePiketCheckOut,
      submitPiketPermission,
      verifyPiketPermission,
      activePiket: data.piketReports.find((report) => report.memberId === userRecord.id && report.status === 'Berjalan') || null,
      issueCertificate,
      certificates: currentIsAdmin ? data.certificates : [],
      syncOfflineNow,
      storageError,
    };
  }, [data, user, userRecord, isAdminEvaluator, cloudStatus, storageError]);

  return (
    <AuthContext.Provider value={authValue}>
      <LogbookContext.Provider value={logbookValue}>{children}</LogbookContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return context;
}

export function useLogbook() {
  const context = useContext(LogbookContext);
  if (!context) throw new Error('useLogbook harus digunakan setelah login di dalam AuthProvider.');
  return context;
}
