import { useState } from 'react';
import { Database, FileUp, Pencil, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';

const kindNames = { members: 'Pengurus', bidang: 'Bidang', jabatan: 'Jabatan' };
const makeId = () => `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const parseCsvRow = (row, separator) => row.split(new RegExp(`${separator}(?=(?:[^"]*"[^"]*")*[^"]*$)`))
  .map((cell) => cell.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"').trim());

export default function MasterDataPage({ initialKind = 'members', embedded = false }) {
  const { bidang, jabatan, members, logs, replaceMasterData, storageError } = useLogbook();
  const [kind, setKind] = useState(initialKind);
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState('');
  const items = kind === 'members' ? members : kind === 'bidang' ? bidang : jabatan;
  const blankMember = () => ({
    id: '',
    nama: '',
    username: '',
    password: '',
    bidangId: bidang[0]?.id || '',
    jabatanId: jabatan.find((position) => position.nama === 'Staf')?.id || jabatan[0]?.id || '',
    aktif: true,
  });
  const blankSimple = () => ({ id: '', nama: '', isAdminEvaluator: false });
  const currentDraft = draft || (kind === 'members' ? blankMember() : blankSimple());

  const chooseKind = (nextKind) => {
    setKind(nextKind);
    setDraft(null);
    setMessage('');
  };

  const save = (event) => {
    event.preventDefault();
    const nama = currentDraft.nama.trim();
    if (!nama) {
      setMessage('Nama harus diisi.');
      return;
    }
    if (items.some((item) => item.id !== currentDraft.id && item.nama.trim().toLocaleLowerCase('id-ID') === nama.toLocaleLowerCase('id-ID'))) {
      setMessage(`${kindNames[kind]} dengan nama tersebut sudah ada.`);
      return;
    }
    let item;
    if (kind === 'members') {
      if (!currentDraft.username.trim() || (!currentDraft.id && !currentDraft.password.trim())) {
        setMessage('Username dan password wajib untuk pengurus baru.');
        return;
      }
      item = { ...currentDraft, nama, username: currentDraft.username.trim(), password: currentDraft.password.trim() };
    } else if (kind === 'jabatan') {
      const defaultEvaluator = ['personalia', 'sekum'].includes(nama.toLocaleLowerCase('id-ID'));
      item = { ...currentDraft, id: currentDraft.id || makeId(), nama, isAdminEvaluator: currentDraft.id ? currentDraft.isAdminEvaluator : defaultEvaluator };
    } else {
      item = { ...currentDraft, id: currentDraft.id || makeId(), nama };
    }
    const next = currentDraft.id
      ? items.map((existing) => existing.id === currentDraft.id ? item : existing)
      : [...items, item];
    if (replaceMasterData(kind, next)) {
      setDraft(null);
      setMessage(`${kindNames[kind]} berhasil disimpan.`);
    }
  };

  const edit = (item) => {
    setDraft(kind === 'members' ? { ...item, password: '' } : { ...item });
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = (item) => {
    if (kind === 'members' && logs.some((log) => log.memberId === item.id)) {
      setMessage('Akun memiliki riwayat. Ubah statusnya menjadi nonaktif agar riwayat tetap utuh.');
      return;
    }
    if (!window.confirm(`Hapus ${kindNames[kind].toLowerCase()} "${item.nama}"?`)) return;
    const next = items.filter((existing) => existing.id !== item.id);
    if (replaceMasterData(kind, next)) {
      setDraft(null);
      setMessage(`${kindNames[kind]} berhasil dihapus.`);
    }
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const rows = (await file.text()).replace(/^\ufeff/, '').split(/\r?\n/).filter((row) => row.trim());
      if (!rows.length) {
        setMessage('File CSV kosong.');
        return;
      }
      const separator = rows[0].includes(';') ? ';' : ',';
      const parsed = rows.map((row) => parseCsvRow(row, separator));
      const header = parsed[0].map((cell) => cell.toLocaleLowerCase('id-ID'));
      const hasHeader = header.includes('nama') || header.includes('name');
      const start = hasHeader ? 1 : 0;
      const positionNames = new Map(jabatan.map((position) => [position.nama.toLocaleLowerCase('id-ID'), position]));
      const departmentNames = new Map(bidang.map((department) => [department.nama.toLocaleLowerCase('id-ID'), department]));
      const imported = [];
      const skipped = [];
      parsed.slice(start).forEach((cells, index) => {
        const row = hasHeader
          ? Object.fromEntries(header.map((key, column) => [key, cells[column] || '']))
          : { nama: cells[0], username: cells[1], password: cells[2], bidang: cells[3], jabatan: cells[4], status: cells[5] };
        const name = row.nama || row.name || '';
        const department = departmentNames.get((row.bidang || '').toLocaleLowerCase('id-ID'));
        const position = positionNames.get((row.jabatan || '').toLocaleLowerCase('id-ID'));
        const username = row.username || row.nim || '';
        const password = row.password || '';
        const active = !['nonaktif', 'tidak aktif', 'inactive'].includes((row.status || '').toLocaleLowerCase('id-ID'));
        const duplicate = [...members, ...imported].some((member) => member.username.toLocaleLowerCase('id-ID') === username.toLocaleLowerCase('id-ID'));
        if (!name || !username || !password || !department || !position || duplicate) {
          skipped.push(start + index + 1);
        } else {
          imported.push({ id: makeId(), nama: name, username, password, bidangId: department.id, jabatanId: position.id, aktif: active });
        }
      });
      if (!imported.length) {
        setMessage(`Tidak ada baris valid untuk diimpor.${skipped.length ? ` Baris dilewati: ${skipped.join(', ')}.` : ''}`);
        return;
      }
      if (replaceMasterData('members', [...members, ...imported])) {
        setMessage(`${imported.length} pengurus diimpor.${skipped.length ? ` Baris dilewati: ${skipped.join(', ')}.` : ''}`);
      }
    } catch (error) {
      setMessage(`CSV tidak dapat dibaca: ${error.message}`);
    }
  };

  return (
    <div className="space-y-5">
      <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pengaturan organisasi</p><h2 className="mt-1 text-xl font-extrabold text-slate-900">{embedded ? 'Master Pengurus' : 'Master Data'}</h2><p className="mt-1 text-sm text-slate-500">Kelola akun pengurus, bidang, jabatan, dan hak akses evaluator.</p></div>
      {!embedded && <div className="grid grid-cols-3 gap-2">
        {Object.entries(kindNames).map(([key, label]) => <button key={key} className={`btn ${kind === key ? 'primary' : 'ghost'}`} onClick={() => chooseKind(key)}><Database size={16} />{label}</button>)}
      </div>}

      <div className="grid gap-5 lg:grid-cols-[minmax(280px,.8fr)_minmax(0,1.2fr)]">
        <form onSubmit={save} className="card h-fit space-y-3">
          <div className="flex items-center gap-2"><div className="grid size-9 place-items-center rounded-xl bg-blue-50 text-[#0F294A]">{currentDraft.id ? <Pencil size={17} /> : <Plus size={18} />}</div><h3 className="font-extrabold text-slate-900">{currentDraft.id ? 'Edit' : 'Tambah'} {kindNames[kind]}</h3></div>
          <label className="block text-sm font-bold text-slate-700">Nama lengkap
            <input required className="field mt-1.5" value={currentDraft.nama} onChange={(event) => setDraft({ ...currentDraft, nama: event.target.value })} placeholder={`Nama ${kindNames[kind].toLocaleLowerCase('id-ID')}`} />
          </label>

          {kind === 'members' && <>
            <label className="block text-sm font-bold text-slate-700">NIM / Username
              <input required className="field mt-1.5" value={currentDraft.username} onChange={(event) => setDraft({ ...currentDraft, username: event.target.value })} />
            </label>
            <label className="block text-sm font-bold text-slate-700">Password {currentDraft.id && <span className="font-medium text-slate-400">(kosongkan untuk mempertahankan)</span>}
              <input type="password" autoComplete="new-password" required={!currentDraft.id} className="field mt-1.5" value={currentDraft.password || ''} onChange={(event) => setDraft({ ...currentDraft, password: event.target.value })} />
            </label>
            <label className="block text-sm font-bold text-slate-700">Bidang<select className="field mt-1.5" value={currentDraft.bidangId} onChange={(event) => setDraft({ ...currentDraft, bidangId: event.target.value })}>{bidang.map((department) => <option key={department.id} value={department.id}>{department.nama}</option>)}</select></label>
            <label className="block text-sm font-bold text-slate-700">Jabatan<select className="field mt-1.5" value={currentDraft.jabatanId} onChange={(event) => setDraft({ ...currentDraft, jabatanId: event.target.value })}>{jabatan.map((position) => <option key={position.id} value={position.id}>{position.nama}</option>)}</select></label>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={Boolean(currentDraft.aktif)} onChange={(event) => setDraft({ ...currentDraft, aktif: event.target.checked })} />Status aktif</label>
            <p className="text-xs leading-5 text-slate-400">Akun nonaktif tidak dapat login dan tidak muncul sebagai pengurus aktif. Riwayat tetap tersimpan.</p>
          </>}

          {kind === 'jabatan' && <label className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-sm font-semibold text-slate-700"><input type="checkbox" className="mt-0.5" checked={Boolean(currentDraft.isAdminEvaluator)} onChange={(event) => setDraft({ ...currentDraft, isAdminEvaluator: event.target.checked })} /><span><span className="flex items-center gap-1"><ShieldCheck size={15} className="text-sky-700" />Akses Admin / Evaluator</span><span className="mt-1 block text-xs font-normal text-slate-500">Hak akses dashboard, verifikasi, rekap poin, dan master data.</span></span></label>}

          <div className="flex gap-2"><button className="btn primary grow"><Save size={16} />Simpan</button>{currentDraft.id && <button type="button" className="btn ghost" onClick={() => setDraft(null)}>Batal</button>}</div>
          {message && <p role="status" className="text-sm font-semibold text-sky-800">{message}</p>}
          {storageError && <p role="alert" className="text-sm text-rose-700">{storageError}</p>}
        </form>

        <section className="space-y-3">
          {kind === 'members' && <div className="card space-y-2">
            <h3 className="font-extrabold text-slate-900">Import pengurus dari CSV</h3>
            <p className="text-xs leading-5 text-slate-500">Kolom: <code>nama;username;password;bidang;jabatan;status</code>. Nama bidang dan jabatan harus sesuai master. Status dapat berisi Aktif atau Nonaktif.</p>
            <label className="btn ghost w-full cursor-pointer sm:w-fit"><FileUp size={17} />Pilih file CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={importCsv} /></label>
          </div>}
          <div className="card !p-0">
            <div className="flex items-center justify-between border-b border-slate-100 p-4"><h3 className="font-extrabold text-slate-900">Daftar {kindNames[kind]}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">{items.length}</span></div>
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const department = kind === 'members' ? bidang.find((entry) => entry.id === item.bidangId)?.nama : '';
                const position = kind === 'members' ? jabatan.find((entry) => entry.id === item.jabatanId)?.nama : '';
                return <li key={item.id} className="flex items-center gap-2 px-4 py-3">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{item.nama}</p><p className="truncate text-xs text-slate-500">{kind === 'members' ? `${item.username} · ${department} · ${position} · ${item.aktif ? 'Aktif' : 'Nonaktif'}` : kind === 'jabatan' ? item.isAdminEvaluator ? 'Hak akses evaluator aktif' : 'Jabatan pengurus' : `${members.filter((member) => member.bidangId === item.id).length} pengurus`}</p></div>
                  <button className="btn ghost !min-h-9 !px-2.5 !py-1.5" aria-label={`Edit ${item.nama}`} onClick={() => edit(item)}><Pencil size={15} /></button>
                  <button className="btn border border-rose-200 bg-white !min-h-9 !px-2.5 !py-1.5 text-rose-700 hover:bg-rose-50" aria-label={`Hapus ${item.nama}`} onClick={() => remove(item)}><Trash2 size={15} /></button>
                </li>;
              })}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
