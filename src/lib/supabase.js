import { createClient } from '@supabase/supabase-js';

function getSupabaseProjectUrl(value) {
  const url = new URL(value.trim());
  const apiPathIndex = url.pathname.search(/\/(?:rest|functions)\/v1(?:\/|$)/i);
  if (apiPathIndex >= 0) url.pathname = url.pathname.slice(0, apiPathIndex);
  url.pathname = url.pathname.replace(/\/+$/, '');
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

const configuredSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseUrl = configuredSupabaseUrl
  ? getSupabaseProjectUrl(configuredSupabaseUrl)
  : '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
    realtime: {
      params: { eventsPerSecond: 5 },
    },
  })
  : null;

export async function uploadWatermarkedEvidence(dataUrl, folder, accountId) {
  if (!supabase || !dataUrl?.startsWith('data:image/')) {
    throw new Error('Bukti foto atau koneksi Supabase tidak tersedia.');
  }
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const extension = blob.type === 'image/png' ? 'png' : 'jpg';
  const safeAccountId = String(accountId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `${folder}/${safeAccountId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from('bukti-piket')
    .upload(objectPath, blob, { contentType: blob.type, upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('bukti-piket').getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function loginPengurusCloud(identifier, password) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase.functions.invoke('himesbang-auth', {
    body: { action: 'login', identifier, password },
  });
  if (error) throw error;
  if (!data?.session?.access_token || !data?.session?.refresh_token || !data?.profile) {
    throw new Error('Respons autentikasi Supabase tidak lengkap.');
  }
  const { error: sessionError } = await supabase.auth.setSession(data.session);
  if (sessionError) throw sessionError;
  return data.profile;
}

export async function callHimesbangAuth(action, payload = {}) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase.functions.invoke('himesbang-auth', {
    body: { action, ...payload },
  });
  if (error) throw error;
  return data;
}
