import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const officialAdminProfiles: Record<string, { nama: string; divisi: string; jabatan: string }> = {
  sekum: {
    nama: 'Sekretaris Umum HIMESBANG',
    divisi: 'BPH',
    jabatan: 'Sekretaris Umum',
  },
  personalia: {
    nama: 'Divisi Personalia HIMESBANG',
    divisi: 'Personalia',
    jabatan: 'Koordinator Personalia',
  },
};

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const missingConfiguration = [
  !supabaseUrl && 'SUPABASE_URL',
  !serviceRoleKey && 'SUPABASE_SERVICE_ROLE_KEY',
  !anonKey && 'SUPABASE_ANON_KEY',
].filter(Boolean);
const adminClient = supabaseUrl && serviceRoleKey ? createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
}) : null;
const publicClient = supabaseUrl && anonKey ? createClient(supabaseUrl, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
}) : null;

function getAdminClient() {
  if (!adminClient) throw new Error('Klien Supabase Admin tidak tersedia.');
  return adminClient;
}

function getPublicClient() {
  if (!publicClient) throw new Error('Klien Supabase publik tidak tersedia.');
  return publicClient;
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function base64ToBytes(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function hashPassword(password: string) {
  const iterations = 310000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt,
    iterations,
  }, key, 256);
  return `pbkdf2-sha256$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(derived))}`;
}

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }
  return String(error);
}

async function verifyPassword(password: string, stored: string) {
  if (/^(sha256\$)?[a-f0-9]{64}$/i.test(stored)) {
    const expected = stored.replace(/^sha256\$/i, '').toLowerCase();
    return await sha256(password) === expected;
  }
  const [scheme, iterationText, saltText, hashText] = stored.split('$');
  const iterations = Number(iterationText);
  if (scheme !== 'pbkdf2-sha256' || !Number.isInteger(iterations)
    || iterations < 100000 || iterations > 1000000 || !saltText || !hashText) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const actual = new Uint8Array(await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt: base64ToBytes(saltText),
    iterations,
  }, key, 256));
  const expected = base64ToBytes(hashText);
  if (actual.length !== expected.length) return false;
  let difference = 0;
  actual.forEach((byte, index) => { difference |= byte ^ expected[index]; });
  return difference === 0;
}

function accountProfile(account: Record<string, unknown>) {
  const username = String(account.username || '').trim().toLowerCase();
  const nim = String(account.nim || '').trim().toLowerCase();
  const officialKey = officialAdminProfiles[username] ? username : nim;
  const officialProfile = officialAdminProfiles[officialKey];
  const isOfficialAdmin = Boolean(officialProfile);
  return {
    id: account.id,
    username: account.username,
    nim: account.nim,
    nama: officialProfile?.nama || account.nama,
    divisi: officialProfile?.divisi || account.divisi,
    jabatan: officialProfile?.jabatan || account.jabatan,
    role: isOfficialAdmin ? officialKey : 'pengurus',
    is_admin: isOfficialAdmin,
    aktif: isOfficialAdmin || account.aktif,
    avatar_url: account.avatar_url || null,
  };
}

function isOfficialAdminAccount(account: Record<string, unknown>) {
  const username = String(account.username || '').trim().toLowerCase();
  const nim = String(account.nim || '').trim().toLowerCase();
  return Boolean(officialAdminProfiles[username] || officialAdminProfiles[nim]);
}

async function findAccount(identifier: string) {
  const normalized = identifier.trim();
  const byUsername = await getAdminClient().from('pengurus_accounts')
    .select('id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, password, supabase_user_id, avatar_url')
    .ilike('username', normalized)
    .maybeSingle();
  if (byUsername.error) throw byUsername.error;
  if (byUsername.data) return byUsername.data;
  const byNim = await getAdminClient().from('pengurus_accounts')
    .select('id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, password, supabase_user_id, avatar_url')
    .ilike('nim', normalized)
    .maybeSingle();
  if (byNim.error) throw byNim.error;
  return byNim.data;
}

async function authenticateAccount(identifier: string, password: string) {
  let account = await findAccount(identifier);
  if (!account || !password) return null;
  const isOfficialAdmin = isOfficialAdminAccount(account);
  if (isOfficialAdmin) {
    const officialKey = officialAdminProfiles[String(account.username || '').trim().toLowerCase()]
      ? String(account.username).trim().toLowerCase()
      : String(account.nim || '').trim().toLowerCase();
    const officialProfile = officialAdminProfiles[officialKey];
    const { error } = await getAdminClient().from('pengurus_accounts')
      .update({
        role: officialKey,
        is_admin: true,
        divisi: officialProfile.divisi,
        jabatan: officialProfile.jabatan,
        aktif: true,
      })
      .eq('id', account.id);
    if (error) throw error;
    account = {
      ...account,
      role: officialKey,
      is_admin: true,
      divisi: officialProfile.divisi,
      jabatan: officialProfile.jabatan,
      aktif: true,
    };
  }
  if (!account.aktif) return null;
  const passwordMatches = await verifyPassword(password, String(account.password || ''))
    || (isOfficialAdmin && String(account.password || '') === password);
  if (!passwordMatches) return null;

  const email = `u-${await sha256(String(account.username).toLowerCase())}@login.himesbang.invalid`;
  const profile = accountProfile(account);
  const appMetadata = {
    account_id: profile.id,
    username: profile.username,
    nim: profile.nim,
    nama: profile.nama,
    divisi: profile.divisi,
    jabatan: profile.jabatan,
    himesbang_role: profile.role,
    is_himesbang_admin: isOfficialAdmin || profile.is_admin,
  };
  const syncAuthUser = async (userId: string) => {
    const { error } = await getAdminClient().auth.admin.updateUserById(userId, {
      email,
      password,
      email_confirm: true,
      app_metadata: appMetadata,
    });
    if (error) throw error;
    return userId;
  };
  const findAuthUserByEmail = async () => {
    const perPage = 1000;
    for (let page = 1; ; page += 1) {
      const { data, error } = await getAdminClient().auth.admin.listUsers({ page, perPage });
      if (error) throw error;
      const existing = data.users.find((user) => user.email?.toLowerCase() === email);
      if (existing) return existing.id;
      if (data.users.length < perPage) return null;
    }
  };
  let authUserId = account.supabase_user_id;
  if (authUserId) {
    try {
      authUserId = await syncAuthUser(authUserId);
    } catch (syncError) {
      authUserId = await findAuthUserByEmail();
      if (!authUserId) {
        throw new Error(`User Auth tertaut gagal disinkronkan: ${errorMessage(syncError)}`);
      }
      authUserId = await syncAuthUser(authUserId);
    }
  } else {
    authUserId = await findAuthUserByEmail();
    if (authUserId) {
      authUserId = await syncAuthUser(authUserId);
    } else {
      const { data, error } = await getAdminClient().auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: appMetadata,
      });
      if (error) {
        authUserId = await findAuthUserByEmail();
        if (!authUserId) throw error;
        authUserId = await syncAuthUser(authUserId);
      } else {
        authUserId = data.user.id;
      }
    }
  }
  if (authUserId !== account.supabase_user_id) {
    const { error: updateError } = await getAdminClient().from('pengurus_accounts')
      .update({ supabase_user_id: authUserId })
      .eq('id', account.id);
    if (updateError) throw updateError;
  }
  if (!String(account.password).startsWith('pbkdf2-sha256$')) {
    const { error } = await getAdminClient().from('pengurus_accounts')
      .update({ password: await hashPassword(password) })
      .eq('id', account.id);
    if (error) throw error;
  }

  const { data: sessionData, error: loginError } = await getPublicClient().auth.signInWithPassword({
    email,
    password,
  });
  if (loginError) throw loginError;
  if (!sessionData.session) throw new Error('Supabase Auth tidak mengembalikan sesi login.');
  return {
    session: {
      access_token: sessionData.session.access_token,
      refresh_token: sessionData.session.refresh_token,
    },
    profile: accountProfile({ ...account, supabase_user_id: authUserId }),
  };
}

async function authenticatedAccount(request: Request) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await getAdminClient().auth.getUser(token);
  if (error || !data.user) return null;
  const { data: account, error: accountError } = await getAdminClient().from('pengurus_accounts')
    .select('id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, password, supabase_user_id, avatar_url')
    .eq('supabase_user_id', data.user.id)
    .maybeSingle();
  if (accountError || !account?.aktif) return null;
  return { user: data.user, account };
}

function validateAvatarUrl(value: unknown) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 120000) {
    throw new Error('Tautan foto profil tidak valid atau terlalu besar.');
  }
  if (value.startsWith('data:')) {
    const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!match || base64ToBytes(match[1]).byteLength > 80 * 1024) {
      throw new Error('Foto profil lokal harus berupa JPEG dengan ukuran maksimal 80 KB.');
    }
    return value;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Tautan foto profil tidak valid.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Tautan foto profil harus menggunakan HTTP atau HTTPS.');
  }
  return value;
}

async function updateAvatar(request: Request, body: Record<string, unknown>) {
  const current = await authenticatedAccount(request);
  if (!current) return response({ error: 'Sesi tidak valid.' }, 401);
  let avatarUrl: string | null;
  try {
    avatarUrl = validateAvatarUrl(body.avatarUrl);
  } catch (error) {
    return response({ error: errorMessage(error) }, 400);
  }
  const { error } = await getAdminClient().from('pengurus_accounts')
    .update({ avatar_url: avatarUrl })
    .eq('id', current.account.id);
  if (error) return response({ error: error.message }, 500);
  return response({ status: 'saved', avatar_url: avatarUrl });
}

async function changePassword(request: Request, body: Record<string, unknown>) {
  const current = await authenticatedAccount(request);
  const oldPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  if (!current) return response({ error: 'Sesi tidak valid.' }, 401);
  if (newPassword.length < 8 || oldPassword === newPassword) {
    return response({ error: 'Password baru harus berbeda dan minimal 8 karakter.' }, 400);
  }
  if (!await verifyPassword(oldPassword, String(current.account.password || ''))) {
    return response({ error: 'Password saat ini tidak sesuai.' }, 400);
  }
  const { error: authError } = await getAdminClient().auth.admin.updateUserById(current.user.id, {
    password: newPassword,
  });
  if (authError) return response({ error: authError.message }, 400);
  const { error } = await getAdminClient().from('pengurus_accounts')
    .update({ password: await hashPassword(newPassword) })
    .eq('id', current.account.id);
  if (error) return response({ error: error.message }, 500);
  return response({ status: 'saved' });
}

async function resetPassword(request: Request, body: Record<string, unknown>) {
  const current = await authenticatedAccount(request);
  if (!current || !isOfficialAdminAccount(current.account)) {
    return response({ error: 'Hanya evaluator yang dapat mereset password.' }, 403);
  }
  const targetId = String(body.targetId || '');
  const { data: target, error: targetError } = await getAdminClient().from('pengurus_accounts')
    .select('id, username, nim, supabase_user_id')
    .eq('id', targetId)
    .maybeSingle();
  if (targetError || !target) return response({ error: 'Akun pengurus tidak ditemukan.' }, 404);
  const newPassword = String(target.nim || target.username);
  const hashed = await hashPassword(newPassword);
  if (target.supabase_user_id) {
    const { error } = await getAdminClient().auth.admin.updateUserById(target.supabase_user_id, {
      password: newPassword,
    });
    if (error) return response({ error: error.message }, 400);
  }
  const { error } = await getAdminClient().from('pengurus_accounts')
    .update({ password: hashed })
    .eq('id', target.id);
  if (error) return response({ error: error.message }, 500);
  return response({ status: 'saved', password: newPassword });
}

async function syncAccounts(request: Request, body: Record<string, unknown>) {
  const current = await authenticatedAccount(request);
  if (!current || !isOfficialAdminAccount(current.account)) {
    return response({ error: 'Hanya evaluator yang dapat mengelola akun.' }, 403);
  }
  if (!Array.isArray(body.accounts)) return response({ error: 'Daftar akun tidak valid.' }, 400);
  const accounts = body.accounts as Record<string, unknown>[];
  const rows = [];
  let protectedSkipped = 0;
  for (const account of accounts) {
    const id = String(account.id || '');
    const username = String(account.username || account.nim || '').trim();
    const nama = String(account.nama || '').trim();
    if (!id || !username || !nama) return response({ error: 'ID, username, dan nama akun wajib diisi.' }, 400);
    const { data: existing, error: existingError } = await getAdminClient().from('pengurus_accounts')
      .select('id, username, nim, password, avatar_url')
      .eq('id', id)
      .maybeSingle();
    if (existingError) return response({ error: existingError.message }, 500);
    if (isOfficialAdminAccount(existing || {}) || isOfficialAdminAccount({ username })) {
      protectedSkipped += 1;
      continue;
    }
    const requestedRole = String(account.role || 'pengurus').trim().toLowerCase();
    if (['admin', 'sekum', 'personalia'].includes(requestedRole)) {
      return response({ error: `Role akses ${requestedRole} hanya tersedia untuk akun sistem resmi.` }, 400);
    }
    const row: Record<string, unknown> = {
      id,
      username,
      nim: String(account.nim || username),
      nama,
      divisi: String(account.divisi || 'Pengurus'),
      jabatan: String(account.jabatan || 'Staf'),
      role: 'pengurus',
      is_admin: false,
      aktif: account.aktif !== false,
      avatar_url: existing?.avatar_url || null,
    };
    if (typeof account.password === 'string' && account.password.length > 0) {
      row.password = await hashPassword(account.password);
    } else {
      if (!existing) return response({ error: `Password awal wajib diisi untuk akun ${username}.` }, 400);
      row.password = existing.password;
    }
    rows.push(row);
  }
  if (rows.length) {
    const { error } = await getAdminClient().from('pengurus_accounts').upsert(rows, { onConflict: 'id' });
    if (error) return response({ error: error.message }, 500);
  }
  const deleteIds = Array.isArray(body.deleteAccountIds)
    ? [...new Set(body.deleteAccountIds.map((id) => String(id || '').trim()).filter(Boolean))]
    : [];
  let deletedCount = 0;
  if (deleteIds.length) {
    const { data: targets, error: targetError } = await getAdminClient().from('pengurus_accounts')
      .select('id, username, nim')
      .in('id', deleteIds);
    if (targetError) return response({ error: targetError.message }, 500);
    const safeIds = (targets || [])
      .filter((target) => !isOfficialAdminAccount(target))
      .map((target) => target.id);
    if (safeIds.length) {
      const { error, count } = await getAdminClient().from('pengurus_accounts')
        .delete({ count: 'exact' })
        .in('id', safeIds);
      if (error) return response({ error: error.message }, 500);
      deletedCount = count || 0;
    }
  }
  return response({ status: 'saved', count: rows.length, deletedCount, protectedSkipped });
}

async function listAccounts(request: Request) {
  const current = await authenticatedAccount(request);
  if (!current || !isOfficialAdminAccount(current.account)) {
    return response({ error: 'Hanya evaluator yang dapat melihat daftar akun.' }, 403);
  }
  const { data, error } = await getAdminClient().from('pengurus_accounts')
    .select('id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, avatar_url, created_at')
    .order('nama');
  if (error) return response({ error: error.message }, 500);
  return response({ accounts: data || [] });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return response({ error: 'Method not allowed.' }, 405);
  if (missingConfiguration.length) {
    return response({
      error: `Konfigurasi Edge Function belum lengkap: ${missingConfiguration.join(', ')}.`,
    }, 500);
  }
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action || '');
    if (action === 'login') {
      const identifier = String(body.identifier || '').trim();
      const password = String(body.password || '');
      if (!identifier || !password) {
        return response({ error: 'Username/NIM dan password wajib diisi.' }, 400);
      }
      const result = await authenticateAccount(
        identifier,
        password,
      );
      return result
        ? response(result)
        : response({ error: 'Username atau password salah, atau akun tidak aktif.' }, 401);
    }
    if (action === 'change-password') return await changePassword(request, body);
    if (action === 'update-avatar') return await updateAvatar(request, body);
    if (action === 'reset-password') return await resetPassword(request, body);
    if (action === 'sync-accounts') return await syncAccounts(request, body);
    if (action === 'list-accounts') return await listAccounts(request);
    return response({ error: 'Action tidak dikenali.' }, 400);
  } catch (error) {
    console.error('himesbang-auth request failed:', error);
    return response({ error: `Permintaan autentikasi gagal: ${errorMessage(error)}` }, 500);
  }
});
