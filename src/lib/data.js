import { callHimesbangAuth, supabase } from './supabase';
import { estimateDataUrlBytes, readFileAsDataUrl } from './imageCompressor';

export const ARSIP_STORAGE_KEY = 'himesbang_arsip_dokumen_v1';
export const ARSIP_ROW_ID = 'arsip_dokumen';
export const ARSIP_CATEGORIES = [
  'Notulensi Rapat',
  'SOP & Pedoman',
  'Template Surat',
  'Materi & Publikasi',
];
export const ARSIP_BIDANG = [
  'Umum / Kabinet',
  'Sekretaris Umum',
  'Bendahara Umum',
  'Kajian dan Pendidikan',
  'Penelitian',
  'Eksternal',
  'PSDM',
  'Penerbitan Informasi',
  'Advokasi',
  'Personalia',
  'Kewirausahaan',
];

export const DEFAULT_ARSIP_DOKUMEN = [
  {
    id: 'seed-sop-piket-himesbang',
    judul: 'SOP Piket Sekretariat & Presensi GPS HIMESBANG',
    kategori: 'SOP & Pedoman',
    bidang: 'Umum / Kabinet',
    tanggal: '2027-01-01',
    url_dokumen: 'https://drive.google.com/drive/my-drive',
    deskripsi: 'Contoh arsip awal: panduan presensi masuk dan pulang, validasi GPS, serta dokumentasi foto. Ganti tautan setelah dokumen resmi tersedia.',
    dibuat_oleh: 'Sekretariat HIMESBANG',
  },
  {
    id: 'seed-template-surat-2027',
    judul: 'Template Surat Menyurat & Proposal Kegiatan 2027',
    kategori: 'Template Surat',
    bidang: 'Sekretaris Umum',
    tanggal: '2027-01-01',
    url_dokumen: 'https://drive.google.com/drive/my-drive',
    deskripsi: 'Contoh arsip awal untuk template surat dan proposal kabinet. Ganti tautan ini dengan dokumen resmi yang akan disalin pengurus.',
    dibuat_oleh: 'Sekretaris Umum',
  },
];

export const PROFILE_AVATAR_BUCKET = 'avatars';
export const PROFILE_AVATAR_MAX_BYTES = 80 * 1024;

export async function saveProfileAvatar(file, accountId) {
  if (!file || file.type !== 'image/jpeg' || file.size > PROFILE_AVATAR_MAX_BYTES) {
    throw new Error('Foto profil harus berupa JPEG persegi berukuran maksimal 80 KB.');
  }
  const dataUrl = await readFileAsDataUrl(file);
  if (estimateDataUrlBytes(dataUrl) > PROFILE_AVATAR_MAX_BYTES) {
    throw new Error('Ukuran foto profil melebihi batas 80 KB.');
  }
  if (!supabase) return { avatarUrl: dataUrl, source: 'local' };

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return { avatarUrl: dataUrl, source: 'local' };

  const safeAccountId = String(accountId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `${safeAccountId}.jpg`;
  const { error: uploadError } = await supabase.storage.from(PROFILE_AVATAR_BUCKET)
    .upload(objectPath, file, { contentType: 'image/jpeg', upsert: true });

  if (uploadError) {
    await callHimesbangAuth('update-avatar', { avatarUrl: dataUrl });
    return { avatarUrl: dataUrl, source: 'cloud-inline' };
  }

  const { data: publicUrl } = supabase.storage.from(PROFILE_AVATAR_BUCKET).getPublicUrl(objectPath);
  const avatarUrl = `${publicUrl.publicUrl}?t=${Date.now()}`;
  await callHimesbangAuth('update-avatar', { avatarUrl });
  return { avatarUrl, source: 'cloud-storage' };
}

export async function clearProfileAvatar(accountId) {
  if (!supabase) return { source: 'local' };
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return { source: 'local' };

  await callHimesbangAuth('update-avatar', { avatarUrl: null });
  const safeAccountId = String(accountId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const { error } = await supabase.storage.from(PROFILE_AVATAR_BUCKET).remove([`${safeAccountId}.jpg`]);
  return error
    ? { source: 'cloud', warning: `Foto dihapus dari profil, tetapi berkas lama belum dapat dibersihkan: ${error.message}` }
    : { source: 'cloud' };
}

const normalizeDocuments = (value) => Array.isArray(value)
  ? value.filter((item) => item && typeof item.id === 'string' && typeof item.judul === 'string')
  : null;

const readLocalArchives = () => {
  try {
    const value = localStorage.getItem(ARSIP_STORAGE_KEY);
    return value ? normalizeDocuments(JSON.parse(value)) : null;
  } catch (error) {
    console.error('Gagal membaca arsip lokal:', error);
    return null;
  }
};

const saveLocalArchives = (documents) => {
  try {
    localStorage.setItem(ARSIP_STORAGE_KEY, JSON.stringify(documents));
    return true;
  } catch (error) {
    console.error('Gagal menyimpan arsip lokal:', error);
    return false;
  }
};

export async function loadArsipDokumen() {
  const localDocuments = readLocalArchives();
  if (!supabase) {
    return { documents: localDocuments || DEFAULT_ARSIP_DOKUMEN, source: 'local' };
  }
  try {
    const { data, error } = await supabase.from('konfigurasi_piket')
      .select('nilai')
      .eq('id', ARSIP_ROW_ID)
      .maybeSingle();
    if (error) throw error;
    const cloudDocuments = normalizeDocuments(data?.nilai);
    const documents = cloudDocuments || localDocuments || DEFAULT_ARSIP_DOKUMEN;
    saveLocalArchives(documents);
    return { documents, source: 'cloud' };
  } catch (error) {
    console.error('Gagal memuat arsip dari Supabase; menggunakan penyimpanan lokal:', error);
    return { documents: localDocuments || DEFAULT_ARSIP_DOKUMEN, source: 'local', warning: error.message };
  }
}

export async function saveArsipDokumen(documents) {
  const savedLocally = saveLocalArchives(documents);
  if (!supabase) {
    if (!savedLocally) throw new Error('Arsip tidak dapat disimpan di penyimpanan lokal.');
    return { source: 'local' };
  }
  try {
    const { error } = await supabase.from('konfigurasi_piket').upsert({
      id: ARSIP_ROW_ID,
      kunci: ARSIP_ROW_ID,
      nilai: documents,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' });
    if (error) throw error;
    return { source: 'cloud' };
  } catch (error) {
    console.error('Gagal menyimpan arsip ke Supabase:', error);
    if (!savedLocally) throw error;
    return { source: 'local', warning: error.message };
  }
}
