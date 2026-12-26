import { callHimesbangAuth, supabase, uploadWatermarkedEvidence } from './supabase';
import { getSystemAccessRole, isOfficialAdminAccount } from '../data/initialData';

const TABLE_LOGS = 'logbook_piket';
const TABLE_CONFIG = 'konfigurasi_piket';
const TABLE_SWAPS = 'pengajuan_tukar_jadwal';
const PROFILE_COLUMNS = 'id,username,nim,nama,divisi,jabatan,role,is_admin,aktif';

const cleanDate = (value) => value ? new Date(value).toISOString() : null;
const sameJson = (first, second) => JSON.stringify(first) === JSON.stringify(second);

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
  const [accounts, configs, entries, swapsResult] = await Promise.all([
    getAccountRows(isAdmin),
    supabase.from(TABLE_CONFIG).select('kunci,nilai').then((result) => {
      if (result.error) throw result.error;
      return result.data || [];
    }),
    supabase.from(TABLE_LOGS).select('*').order('created_at', { ascending: false }).then((result) => {
      if (result.error) throw result.error;
      return result.data || [];
    }),
    supabase.from(TABLE_SWAPS).select('*').order('created_at', { ascending: false }),
  ]);
  if (swapsResult.error) throw swapsResult.error;

  const members = accounts.map((profile) => mapProfile(profile, data));
  const configMap = new Map(configs.map((item) => [item.kunci, item.nilai]));
  const schedule = configMap.get('jadwal_piket');
  const sekreConfig = configMap.get('sekre_config');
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
    .select('kunci')
    .in('kunci', ['jadwal_piket', 'sekre_config']);
  if (error) throw error;
  const keys = new Set((existing || []).map((row) => row.kunci));
  const rows = [];
  if (!keys.has('jadwal_piket')) {
    rows.push({ kunci: 'jadwal_piket', nilai: data.jadwalPiket, updated_at: new Date().toISOString() });
  }
  if (!keys.has('sekre_config')) {
    const { adminPin, ...safeConfig } = data.sekreConfig;
    void adminPin;
    rows.push({ kunci: 'sekre_config', nilai: safeConfig, updated_at: new Date().toISOString() });
  }
  if (!rows.length) return;
  const { error: saveError } = await supabase.from(TABLE_CONFIG).upsert(rows, { onConflict: 'kunci' });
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
  const changedMembers = next.members.filter((member) => !isOfficialAdminAccount(member)
    && !sameJson(beforeMembers.get(member.id), member));
  if (changedMembers.length && isAdmin) {
    tasks.push(callHimesbangAuth('sync-accounts', {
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
  if (!sameJson(previous.jadwalPiket, next.jadwalPiket) && isAdmin) {
    tasks.push(supabase.from(TABLE_CONFIG).upsert({
      kunci: 'jadwal_piket',
      nilai: next.jadwalPiket,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'kunci' }).then(({ error }) => {
      if (error) throw error;
    }));
  }
  if (!sameJson(previous.sekreConfig, next.sekreConfig) && isAdmin) {
    const { adminPin, ...safeConfig } = next.sekreConfig;
    void adminPin;
    tasks.push(supabase.from(TABLE_CONFIG).upsert({
      kunci: 'sekre_config',
      nilai: safeConfig,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'kunci' }).then(({ error }) => {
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
