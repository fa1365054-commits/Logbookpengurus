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

async function invokeHimesbangAuth(action, payload = {}) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase.functions.invoke('himesbang-auth', {
    body: { action, ...payload },
  });
  if (error) {
    const context = error.context;
    let responseBody = null;
    if (context && typeof context.clone === 'function') {
      try {
        responseBody = await context.clone().json();
      } catch {
        responseBody = null;
      }
    }
    const status = context?.status || error.status;
    const message = responseBody?.error
      || responseBody?.message
      || context?.message
      || error.message
      || 'Panggilan Edge Function gagal.';
    throw new Error(`${status ? `HTTP ${status}: ` : ''}${message}`);
  }
  if (typeof data?.error === 'string') throw new Error(data.error);
  return data;
}

export function formatCloudError(error) {
  if (typeof error?.message === 'string' && /^HTTP \d+:/.test(error.message)) {
    return error.message;
  }
  const parts = [];
  if (error?.status) parts.push(`HTTP ${error.status}`);
  if (error?.code) parts.push(`kode ${error.code}`);
  if (error?.message) parts.push(error.message);
  if (error?.details) parts.push(`Detail: ${error.details}`);
  if (error?.hint) parts.push(`Petunjuk: ${error.hint}`);
  return parts.length ? parts.join(' — ') : String(error || 'Kesalahan cloud tidak diketahui.');
}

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
  const data = await invokeHimesbangAuth('login', { identifier, password });
  if (!data?.session?.access_token || !data?.session?.refresh_token || !data?.profile) {
    throw new Error('Respons Edge Function tidak lengkap: session atau profile tidak tersedia.');
  }
  const { error: sessionError } = await supabase.auth.setSession(data.session);
  if (sessionError) throw new Error(`Gagal memasang sesi Supabase: ${formatCloudError(sessionError)}`);
  return data.profile;
}

export async function callHimesbangAuth(action, payload = {}) {
  return invokeHimesbangAuth(action, payload);
}
