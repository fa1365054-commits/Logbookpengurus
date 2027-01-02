import { callHimesbangAuth, supabase, uploadWatermarkedEvidence } from './supabase';
import { getSystemAccessRole, initialData, isOfficialAdminAccount } from '../data/initialData';

const TABLE_LOGS = 'logbook_piket';
const TABLE_CONFIG = 'konfigurasi_piket';
const TABLE_SWAPS = 'pengajuan_tukar_jadwal';
const PROFILE_COLUMNS = 'id,username,nim,nama,divisi,jabatan,role,is_admin,aktif,avatar_url';

const cleanDate = (value) => value ? new Date(value).toISOString() : null;
const sameJson = (first, second) => JSON.stringify(first) === JSON.stringify(second);

function getMasterItems(value, fallback) {
  if (!Array.isArray(value)) return fallback;
  return value.filter((item) => item && typeof item.id === 'string' && typeof item.nama === 'string');
}

function normalizeMasterItems(value, defaults, legacyNames) {
  const items = getMasterItems(value, []);
  const defaultIds = new Set(defaults.map((item) => item.id));
  const defaultNames = new Set(defaults.map((item) => item.nama.toLocaleLowerCase('id-ID')));
  const excludedNames = new Set([
    ...defaultNames,
    ...legacyNames.map((name) => name.toLocaleLowerCase('id-ID')),
  ]);
  const customNames = new Set();
  const customItems = items.filter((item) => {
    const name = item.nama.trim();
    const normalizedName = name.toLocaleLowerCase('id-ID');
    if (!name || defaultIds.has(item.id) || excludedNames.has(normalizedName) || customNames.has(normalizedName)) {
      return false;
    }
    customNames.add(normalizedName);
    return true;
  });
  return [...defaults, ...customItems];
}

const LEGACY_DIVISION_NAMES = [
  'BPH',
  'Personalia',
  'PSDM',
  'Komunikasi dan Informasi',
  'Hubungan Masyarakat',
  'Kewirausahaan',
  'Pengabdian Masyarakat',
  'Minat dan Bakat',
];

const LEGACY_POSITION_NAMES = [
  'Sekretaris Umum',
  'Koordinator Personalia',
  'Ketua Umum',
  'Wakil Ketua Umum',
  'Wakil Ketua',
  'Bendahara Umum',
  'Bendahara',
  'Kepala Bidang',
  'Sekretaris Bidang',
  'Staf',
];

export function mapProfile(profile, data) {
  const department = data.bidang.find((item) =>
    item.id === profile.bidangId || item.nama.toLocaleLowerCase('id-ID') === String(profile.divisi || '').toLocaleLowerCase('id-ID'));
  const position = data.jabatan.find((item) =>
    item.id === profile.jabatanId || item.nama.toLocaleLowerCase('id-ID') === String(profile.jabatan || '').toLocaleLowerCase('id-ID'));
  return {
    id: profile.id,
    username: profile.username || '',
    nim: profile.nim || profile.username || '',
    nama: profile.nama || '',
    bidangId: department?.id || profile.bidangId || 'bph',
    jabatanId: position?.id || profile.jabatanId || 'staf',
    aktif: profile.aktif !== false,
    avatarUrl: profile.avatar_url || profile.avatarUrl || '',
    role: getSystemAccessRole(profile),
    isAdmin: isOfficialAdminAccount(profile),
  };
}

function mapCloudLog(row) {
  const metadata = row.metadata || {};
  const base = {
    ...metadata,
    id: row.client_id || row.id,
    memberId: row.user_id,
    nama: row.nama,
    bidang: row.divisi,
    jabatan: row.jabatan,
    poin: Number(row.poin) || 0,
    status: row.status,
    waktu: row.waktu_masuk ? new Date(row.waktu_masuk).getTime() : new Date(row.created_at).getTime(),
    foto: row.foto_masuk_url || '',
    fotoMasukUrl: row.foto_masuk_url || '',
    fotoPulangUrl: row.foto_pulang_url || '',
    koordinatMasuk: row.koordinat_masuk,
    koordinatPulang: row.koordinat_pulang,
    tanggalKey: row.tanggal_iso,
    diverifikasiOleh: row.diverifikasi_oleh || '',
  };
  if (row.kategori === 'LOGBOOK') {
    return {
      ...base,
      kegiatan: row.judul_kegiatan || '',
      catatan: row.deskripsi || '',
      jenis: metadata.jenis || row.jenis_piket || '',
      sessionId: metadata.sessionId || '',
      sessionTitle: metadata.sessionTitle || '',
      lat: row.koordinat_masuk?.latitude,
      lng: row.koordinat_masuk?.longitude,
      gpsValidated: true,
    };
  }
  return {
    ...base,
    jenisPiket: row.jenis_piket || 'BIASA',
    namaDigantikan: row.nama_digantikan || '',
    catatanPengganti: row.deskripsi || '',
    waktuMasuk: row.waktu_masuk,
    waktuPulang: row.waktu_pulang,
    jarakMasukMeter: metadata.jarakMasukMeter || 0,
    jarakPulangMeter: metadata.jarakPulangMeter || 0,
    kategoriLogbook: row.judul_kegiatan || '',
    simulasiLokasi: Boolean(metadata.simulasiLokasi),
  };
}

function toCloudLog(record, kind) {
  const isPiket = kind === 'piket';
  const metadata = { ...record };
  delete metadata.foto;
  delete metadata.fotoMasukUrl;
  delete metadata.fotoPulangUrl;
  delete metadata.offlineQueueId;
  const row = {
    client_id: String(record.id),
    user_id: String(record.memberId),
    nama: record.nama || '',
    divisi: record.bidang || record.divisi || '',
    jabatan: record.jabatan || '',
    kategori: isPiket ? 'PIKET' : 'LOGBOOK',
    jenis_piket: isPiket ? record.jenisPiket || 'BIASA' : record.jenis || '',
    nama_digantikan: isPiket ? record.namaDigantikan || '' : '',
    judul_kegiatan: isPiket ? record.kategoriLogbook || '' : record.kegiatan || '',
    deskripsi: isPiket ? record.catatanPengganti || '' : record.catatan || '',
    poin: ['approved', 'disetujui', 'verified'].includes(String(record.status || '').toLowerCase())
      ? Number(record.poin) || 0
      : 0,
    status: record.status || 'Menunggu',
    tanggal_iso: record.tanggalKey || new Date(record.waktu || Date.now()).toISOString().slice(0, 10),
    waktu_masuk: cleanDate(isPiket ? record.waktuMasuk : record.waktu),
    waktu_pulang: cleanDate(record.waktuPulang),
    koordinat_masuk: isPiket
      ? record.koordinatMasuk || null
      : Number.isFinite(Number(record.lat)) && Number.isFinite(Number(record.lng))
        ? { latitude: Number(record.lat), longitude: Number(record.lng) }
        : null,
    koordinat_pulang: record.koordinatPulang || null,
    foto_masuk_url: record.fotoMasukUrl || record.foto || '',
    foto_pulang_url: record.fotoPulangUrl || '',
    diverifikasi_oleh: record.verifikator || record.diverifikasiOleh || '',
    metadata,
  };
  return row;
}

async function getAccountRows(isAdmin) {
  if (isAdmin) {
    const data = await callHimesbangAuth('list-accounts');
    return data.accounts || [];
  }
  const { data, error } = await supabase.from('pengurus_accounts')
    .select(PROFILE_COLUMNS)
    .eq('aktif', true);
  if (error) throw error;
  return data || [];
}

export async function fetchCloudSnapshot(data, currentMemberId, isAdmin) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const [accounts, configuration, entries, swapsResult] = await Promise.all([
    getAccountRows(isAdmin),
    supabase.from(TABLE_CONFIG).select('*').eq('id', 'default').maybeSingle().then((result) => {
      if (result.error) throw result.error;
      return result.data;
    }),
    supabase.from(TABLE_LOGS).select('*').order('created_at', { ascending: false }).then((result) => {
      if (result.error) throw result.error;
      return result.data || [];
    }),
    supabase.from(TABLE_SWAPS).select('*').order('created_at', { ascending: false }),
  ]);
  if (swapsResult.error) throw swapsResult.error;

  const bidang = normalizeMasterItems(
    configuration?.custom_divisions,
    initialData.bidang,
    LEGACY_DIVISION_NAMES,
  );
  const jabatan = normalizeMasterItems(
    configuration?.custom_positions,
    initialData.jabatan,
    LEGACY_POSITION_NAMES,
  );
  if (isAdmin && configuration
    && (!sameJson(configuration.custom_divisions, bidang)
      || !sameJson(configuration.custom_positions, jabatan))) {
    const { adminPin, ...safeConfig } = data.sekreConfig;
    void adminPin;
    const { error } = await supabase.from(TABLE_CONFIG).upsert({
      ...configuration,
      id: 'default',
      kunci: configuration.kunci || 'sekre_config',
      nilai: configuration.nilai || safeConfig,
      custom_divisions: bidang,
      custom_positions: jabatan,
      jadwal_piket: configuration.jadwal_piket || data.jadwalPiket,
      sekre_config: configuration.sekre_config || safeConfig,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' });
    if (error) throw error;
  }
  const cloudData = { ...data, bidang, jabatan };
  const members = accounts.map((profile) => mapProfile(profile, cloudData));
  const schedule = configuration?.jadwal_piket;
  const sekreConfig = configuration?.sekre_config;
  const logRows = entries.filter((row) => row.kategori === 'LOGBOOK').map(mapCloudLog);
  const piketRows = entries.filter((row) => row.kategori === 'PIKET').map(mapCloudLog);
  const swapRows = (swapsResult.data || []).map((row) => ({
    id: row.client_id || row.id,
    pengajuId: row.pengaju_id,
    namaPengaju: row.nama_pengaju,
    bidangPengaju: row.divisi_pengaju,
    hariAsal: row.hari_asal,
    penggantiId: row.pengganti_id,
    namaPengganti: row.nama_pengganti,
    hariTujuan: row.hari_tujuan,
    status: row.status,
    alasan: row.alasan || '',
    infoKsm: row.info_ksm || {},
    diajukanPada: row.created_at,
    disetujuiOleh: row.diproses_oleh || '',
    ditinjauPada: row.ditinjau_pada || null,
  }));
  return {
    ...data,
    bidang,
    jabatan,
    members,
    logs: logRows,
    piketReports: piketRows,
    jadwalPiket: schedule || data.jadwalPiket,
    sekreConfig: sekreConfig ? { ...data.sekreConfig, ...sekreConfig } : data.sekreConfig,
    piketSwapRequests: swapRows,
  };
}

export async function seedCloudConfiguration(data, isAdmin) {
  if (!supabase || !isAdmin) return;
  const { data: existing, error } = await supabase.from(TABLE_CONFIG)
    .select('id')
    .eq('id', 'default')
    .maybeSingle();
  if (error) throw error;
  if (existing) return;
  const { adminPin, ...safeConfig } = data.sekreConfig;
  void adminPin;
  const { error: saveError } = await supabase.from(TABLE_CONFIG).upsert({
    id: 'default',
    kunci: 'sekre_config',
    nilai: safeConfig,
    custom_divisions: data.bidang,
    custom_positions: data.jabatan,
    jadwal_piket: data.jadwalPiket,
    sekre_config: safeConfig,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' });
  if (saveError) throw saveError;
}

export async function upsertCloudLog(record, kind) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const row = toCloudLog(record, kind);
  if (kind === 'piket' && row.status === 'Disetujui') {
    const { data: existing, error: lookupError } = await supabase.from(TABLE_LOGS)
      .select('status')
      .eq('client_id', row.client_id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing?.status === 'Disetujui') return;
    if (!existing) {
      const { error: insertError } = await supabase.from(TABLE_LOGS)
        .insert({
          ...row,
          status: 'Berjalan',
          poin: 0,
          waktu_pulang: null,
          koordinat_pulang: null,
          foto_pulang_url: '',
        });
      if (insertError) throw insertError;
    }
  }
  const { error } = await supabase.from(TABLE_LOGS).upsert(row, { onConflict: 'client_id' });
  if (error) throw error;
}

export async function syncChangedCloudData(previous, next, actor, isAdmin) {
  if (!supabase || !actor) return;
  const tasks = [];
  const beforeMembers = new Map(previous.members.map((member) => [member.id, member]));
  const changedMembers = next.members.filter((member) => {
    if (isOfficialAdminAccount(member)) return false;
    const previousMember = beforeMembers.get(member.id);
    const oldDivisionName = previous.bidang.find((item) => item.id === previousMember?.bidangId)?.nama;
    const newDivisionName = next.bidang.find((item) => item.id === member.bidangId)?.nama;
    const oldPositionName = previous.jabatan.find((item) => item.id === previousMember?.jabatanId)?.nama;
    const newPositionName = next.jabatan.find((item) => item.id === member.jabatanId)?.nama;
    return !sameJson(previousMember, member)
      || oldDivisionName !== newDivisionName
      || oldPositionName !== newPositionName;
  });
  const nextMemberIds = new Set(next.members.map((member) => member.id));
  const deletedAccountIds = previous.members
    .filter((member) => !nextMemberIds.has(member.id) && !isOfficialAdminAccount(member))
    .map((member) => member.id);
  if ((changedMembers.length || deletedAccountIds.length) && isAdmin) {
    tasks.push(callHimesbangAuth('sync-accounts', {
      deleteAccountIds: deletedAccountIds,
      accounts: changedMembers.map((member) => {
        const department = next.bidang.find((item) => item.id === member.bidangId);
        const position = next.jabatan.find((item) => item.id === member.jabatanId);
        return {
          ...member,
          divisi: department?.nama || member.bidang || 'Pengurus',
          jabatan: position?.nama || member.jabatan || 'Staf',
          role: getSystemAccessRole(member),
          is_admin: false,
        };
      }),
    }));
  }
  const { adminPin, ...safeConfig } = next.sekreConfig;
  void adminPin;
  const configurationUpdate = {
    id: 'default',
    kunci: 'sekre_config',
    nilai: safeConfig,
    custom_divisions: next.bidang,
    custom_positions: next.jabatan,
    jadwal_piket: next.jadwalPiket,
    sekre_config: safeConfig,
    updated_at: new Date().toISOString(),
  };
  let configurationChanged = false;
  if (!sameJson(previous.jadwalPiket, next.jadwalPiket) && isAdmin) {
    configurationChanged = true;
  }
  if (!sameJson(previous.bidang, next.bidang) && isAdmin) {
    configurationChanged = true;
  }
  if (!sameJson(previous.jabatan, next.jabatan) && isAdmin) {
    configurationChanged = true;
  }
  if (!sameJson(previous.sekreConfig, next.sekreConfig) && isAdmin) {
    configurationChanged = true;
  }
  if (configurationChanged) {
    tasks.push(supabase.from(TABLE_CONFIG).upsert(configurationUpdate, { onConflict: 'id' }).then(({ error }) => {
      if (error) throw error;
    }));
  }

  const priorLogs = new Map(previous.logs.map((log) => [log.id, log]));
  for (const log of next.logs) {
    if (sameJson(priorLogs.get(log.id), log)) continue;
    tasks.push(upsertCloudLog(log, 'logbook'));
  }
  const priorPiket = new Map(previous.piketReports.map((report) => [report.id, report]));
  for (const report of next.piketReports) {
    if (sameJson(priorPiket.get(report.id), report)) continue;
    tasks.push(upsertCloudLog(report, 'piket'));
  }
  const priorSwaps = new Map((previous.piketSwapRequests || []).map((request) => [request.id, request]));
  for (const request of next.piketSwapRequests || []) {
    if (sameJson(priorSwaps.get(request.id), request)) continue;
    tasks.push(upsertSwapRequest(request));
  }
  const results = await Promise.allSettled(tasks);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
}

export async function upsertSwapRequest(request) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { error } = await supabase.from(TABLE_SWAPS).upsert({
    client_id: request.id,
    pengaju_id: request.pengajuId,
    nama_pengaju: request.namaPengaju,
    divisi_pengaju: request.bidangPengaju,
    hari_asal: request.hariAsal,
    pengganti_id: request.penggantiId,
    nama_pengganti: request.namaPengganti,
    hari_tujuan: request.hariTujuan,
    alasan: request.alasan || '',
    info_ksm: request.infoKsm || {},
    status: request.status,
    diproses_oleh: request.disetujuiOleh || null,
    ditinjau_pada: request.ditinjauPada || null,
  }, { onConflict: 'client_id' });
  if (error) throw error;
}

export async function uploadEvidenceIfOnline(record, kind, memberId) {
  if (!navigator.onLine) return record;
  const updates = {};
  if (record.foto?.startsWith('data:image/')) {
    updates.foto = await uploadWatermarkedEvidence(record.foto, 'logbook', memberId);
  }
  if (record.fotoMasukUrl?.startsWith('data:image/')) {
    updates.fotoMasukUrl = await uploadWatermarkedEvidence(record.fotoMasukUrl, 'masuk', memberId);
  }
  if (record.fotoPulangUrl?.startsWith('data:image/')) {
    updates.fotoPulangUrl = await uploadWatermarkedEvidence(record.fotoPulangUrl, 'pulang', memberId);
  }
  if (kind === 'logbook' && updates.foto) updates.fotoMasukUrl = updates.foto;
  return { ...record, ...updates };
}
