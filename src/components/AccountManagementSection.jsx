import { useEffect, useMemo, useState } from 'react';
import { Copy, KeyRound, RotateCcw, Search, UserPlus } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import { bisaAksesAdmin, getDaftarAkunPengurus } from '../data/initialData';
import { isSupabaseConfigured } from '../lib/supabase';

export default function AccountManagementSection() {
  const { user, members, cloudStatus, generateMemberAccounts, resetAccountPassword } = useLogbook();
  const [accounts, setAccounts] = useState(getDaftarAkunPengurus);
  const [search, setSearch] = useState('');
  const [rawList, setRawList] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setAccounts(getDaftarAkunPengurus());
  }, [members]);

  const filteredAccounts = useMemo(() => accounts.filter((account) =>
    `${account.nim} ${account.username} ${account.nama}`.toLocaleLowerCase('id-ID')
      .includes(search.trim().toLocaleLowerCase('id-ID'))),
  [accounts, search]);

  if (!bisaAksesAdmin(user)) return null;

  const generate = (event) => {
    event.preventDefault();
    setNotice('');
    setError('');
    const result = generateMemberAccounts(rawList);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(`${result.jumlahDitambah} akun ditambahkan, ${result.jumlahDiperbarui} akun diperbarui, ${result.jumlahDilewati} baris dilewati.`);
    setRawList('');
    setAccounts(getDaftarAkunPengurus());
  };

  const resetPassword = async (account) => {
    if (!window.confirm(`Reset password ${account.nama} ke NIM ${account.nim || account.username}?`)) return;
    setNotice('');
    setError('');
    try {
      const result = await resetAccountPassword(account.id);
      if (result.status === 'error') {
        setError(result.message);
        return;
      }
      setNotice(`Password ${account.nama} berhasil direset ke NIM.`);
      setAccounts(getDaftarAkunPengurus());
    } catch (reason) {
      setError(reason.message || 'Password gagal direset.');
    }
  };

  const copyCredentials = async () => {
    setNotice('');
    setError('');
    const staffAccounts = accounts.filter((account) =>
      account.aktif !== false && !account.isAdmin && !['admin', 'sekum', 'personalia'].includes(String(account.role).toLowerCase()));
    const credentialText = [
      'NIM\tNama\tPassword',
      ...staffAccounts.map((account) => `${account.nim || account.username}\t${account.nama}\t${account.password}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(credentialText);
      setNotice(`Kredensial ${staffAccounts.length} akun pengurus non-admin disalin.`);
    } catch (copyError) {
      setError(copyError.message || 'Clipboard tidak tersedia. Buka aplikasi melalui HTTPS atau localhost.');
    }
  };

  return (
    <section className="card space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Personalia · Sekum</p>
        <h2 className="mt-1 text-lg font-extrabold text-slate-900">Kelola Akun Pengurus</h2>
        <p className="mt-1 text-sm text-slate-500">Buat akun dari daftar NIM, cari pengurus, dan reset password ke NIM.</p>
      </div>

      <form className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4" onSubmit={generate}>
        <label className="block text-sm font-bold text-slate-700">Generate akun massal
          <span className="mt-1 block text-xs font-medium text-slate-500">Satu baris per pengurus: NIM, Nama, Bidang, Jabatan, Role akses (opsional; default pengurus).</span>
          <textarea required rows={5} value={rawList} onChange={(event) => setRawList(event.target.value)} placeholder={'NIM, Nama, Bidang, Jabatan, Role\nH1A123001, Rina Wulandari, PSDM, Kepala Bidang, pengurus'} className="mt-2 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-blue-950/15" />
        </label>
        <button className="btn primary min-h-11 w-full sm:w-auto"><UserPlus size={16} />Generate Akun</button>
      </form>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block sm:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau NIM" className="field pl-9" /></label>
        {!isSupabaseConfigured && <button type="button" className="btn min-h-11 border border-[#0F294A] bg-white text-[#0F294A] hover:bg-blue-50" onClick={copyCredentials}><Copy size={15} />Salin Daftar Kredensial</button>}
      </div>
      {isSupabaseConfigured && <p className="text-xs text-slate-500">{cloudStatus === 'connected' ? 'Password cloud diverifikasi server-side dan tidak dibaca atau disimpan dalam cache pengurus.' : 'Mode cloud disiapkan; kredensial tidak disalin dari browser.'}</p>}

      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error}</p>}

      <div className="max-h-[28rem] overflow-auto rounded-xl border border-slate-200">
        <table className="min-w-[620px] w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 bg-slate-100 text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-3 py-3">NIM / Username</th><th className="px-3 py-3">Nama</th><th className="px-3 py-3">Divisi</th><th className="px-3 py-3 text-right">Aksi</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredAccounts.map((account) => <tr key={account.id} className="align-middle">
              <td className="px-3 py-3 font-semibold text-slate-800">{account.nim || account.username}</td>
              <td className="px-3 py-3 text-slate-700">{account.nama}{account.isAdmin && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Akun Sistem Terkunci</span>}</td>
              <td className="px-3 py-3 text-slate-600">{account.divisi || 'Pengurus'}</td>
              <td className="px-3 py-3 text-right">
                <button type="button" onClick={() => resetPassword(account)} className="btn min-h-11 border border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-50" title={`Reset password ke ${account.nim || account.username}`}>
                  {account.isAdmin ? <KeyRound size={14} /> : <RotateCcw size={14} />}
                  <span className="hidden sm:inline">{account.isAdmin ? 'Ubah Password' : 'Reset ke NIM'}</span>
                  <span className="sm:hidden"><KeyRound size={14} /></span>
                </button>
              </td>
            </tr>)}
            {!filteredAccounts.length && <tr><td colSpan="4" className="px-3 py-8 text-center text-sm text-slate-500">Tidak ada akun yang cocok.</td></tr>}
          </tbody>
        </table>
      </div>
      {!isSupabaseConfigured && <p className="text-xs leading-relaxed text-amber-800">Mode lokal menyimpan password di browser. Bagikan kredensial melalui kanal organisasi yang aman.</p>}
    </section>
  );
}
