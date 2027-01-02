import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen, ClipboardList, Copy, ExternalLink, FileText, FolderOpen, Pencil,
  Plus, Search, ShieldCheck, Trash2, X,
} from 'lucide-react';
import ScrollReveal from '../components/ScrollReveal';
import { useLogbook } from '../context/AuthContext';
import {
  ARSIP_BIDANG, ARSIP_CATEGORIES, loadArsipDokumen, saveArsipDokumen,
} from '../lib/data';

const categoryIcons = {
  'Notulensi Rapat': ClipboardList,
  'SOP & Pedoman': ShieldCheck,
  'Template Surat': FileText,
  'Materi & Publikasi': BookOpen,
};

const emptyDocument = () => ({
  id: '',
  judul: '',
  kategori: ARSIP_CATEGORIES[0],
  bidang: ARSIP_BIDANG[0],
  tanggal: new Date().toISOString().slice(0, 10),
  url_dokumen: '',
  deskripsi: '',
  dibuat_oleh: '',
});

export default function ArsipDokumenPage() {
  const { user, isAdminEvaluator } = useLogbook();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [field, setField] = useState('');
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const canManage = Boolean(isAdminEvaluator);

  useEffect(() => {
    let active = true;
    loadArsipDokumen().then((result) => {
      if (!active) return;
      setDocuments(result.documents);
      setMessage(result.warning ? 'Mode lokal aktif; arsip cloud tidak dapat dimuat.' : '');
    }).catch((error) => {
      if (active) setMessage(`Arsip gagal dimuat: ${error.message}`);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const filteredDocuments = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('id-ID');
    return documents.filter((item) => (
      (!search || `${item.judul} ${item.deskripsi}`.toLocaleLowerCase('id-ID').includes(search))
      && (!category || item.kategori === category)
      && (!field || item.bidang === field)
    )).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [documents, query, category, field]);

  const hasFilters = Boolean(query.trim() || category || field);
  const resetFilters = () => {
    setQuery('');
    setCategory('');
    setField('');
  };
  const copyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setToast('Tautan disalin');
      window.setTimeout(() => setToast(''), 2200);
    } catch (error) {
      console.error('Gagal menyalin tautan arsip:', error);
      setMessage('Tautan tidak dapat disalin. Periksa izin clipboard browser.');
    }
  };
  const saveDraft = async (event) => {
    event.preventDefault();
    const url = draft.url_dokumen.trim();
    try {
      const parsedUrl = new URL(url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Gunakan protokol HTTPS atau HTTP.');
    } catch {
      setMessage('Masukkan tautan dokumen yang valid, termasuk https://.');
      return;
    }
    const nextDocument = {
      ...draft,
      id: draft.id || globalThis.crypto?.randomUUID?.() || `arsip-${Date.now()}`,
      judul: draft.judul.trim(),
      url_dokumen: url,
      deskripsi: draft.deskripsi.trim(),
      dibuat_oleh: draft.dibuat_oleh.trim() || user.nama,
    };
    const next = draft.id
      ? documents.map((item) => item.id === draft.id ? nextDocument : item)
      : [nextDocument, ...documents];
    setBusy(true);
    try {
      const result = await saveArsipDokumen(next);
      setDocuments(next);
      setDraft(null);
      setMessage(result.warning ? 'Tersimpan di perangkat; sinkronisasi cloud gagal.' : 'Arsip berhasil disimpan.');
    } catch (error) {
      setMessage(`Arsip gagal disimpan: ${error.message}`);
    } finally {
      setBusy(false);
    }
  };
  const deleteDocument = async (item) => {
    if (!window.confirm(`Hapus arsip "${item.judul}"?`)) return;
    const next = documents.filter((document) => document.id !== item.id);
    setBusy(true);
    try {
      const result = await saveArsipDokumen(next);
      setDocuments(next);
      setMessage(result.warning ? 'Dihapus dari perangkat; sinkronisasi cloud gagal.' : 'Arsip berhasil dihapus.');
    } catch (error) {
      setMessage(`Arsip gagal dihapus: ${error.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ScrollReveal direction="fade" duration={400}>
        <header className="card flex flex-col gap-3 bg-[#0F172A] text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10"><FolderOpen size={22} /></div>
            <div><p className="text-xs font-bold uppercase tracking-[.12em] text-blue-200">Pusat dokumen</p><h2 className="mt-1 text-xl font-extrabold">Arsip Notulensi & SOP</h2><p className="mt-1 text-sm text-blue-100">Dokumen rujukan kabinet dan seluruh bidang HIMESBANG.</p></div>
          </div>
          {canManage && <button type="button" className="btn min-h-11 w-full bg-white text-[#0F172A] hover:bg-blue-50 sm:w-auto" onClick={() => { setMessage(''); setDraft(emptyDocument()); }}><Plus size={17} />Tambah Arsip / SOP</button>}
        </header>
      </ScrollReveal>

      <ScrollReveal>
        <section className="card space-y-3">
          <div className="relative">
            <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="field min-h-[44px] pl-10 pr-10" placeholder="Cari judul atau deskripsi dokumen..." value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Cari arsip dokumen" />
            {query && <button type="button" aria-label="Hapus pencarian" className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" onClick={() => setQuery('')}><X size={15} /></button>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <select className="field min-h-[44px]" aria-label="Filter bidang dokumen" value={field} onChange={(event) => setField(event.target.value)}>
              <option value="">Semua Bidang</option>{ARSIP_BIDANG.map((option) => <option key={option}>{option}</option>)}
            </select>
            <select className="field min-h-[44px]" aria-label="Filter kategori dokumen" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">Semua Kategori</option>{ARSIP_CATEGORIES.map((option) => <option key={option}>{option}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">Menampilkan {filteredDocuments.length} dari {documents.length} dokumen</p>
            {hasFilters && <button className="btn ghost !min-h-9 !px-3 !py-1.5 text-xs" onClick={resetFilters}>Reset Filter</button>}
          </div>
        </section>
      </ScrollReveal>

      {draft && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4" role="presentation">
        <form onSubmit={saveDraft} className="my-auto w-full max-w-xl space-y-3 rounded-2xl bg-white p-5 shadow-2xl" aria-label="Form arsip dokumen">
          <div className="flex items-center justify-between"><h3 className="text-lg font-extrabold text-slate-900">{draft.id ? 'Edit Arsip' : 'Tambah Arsip / SOP'}</h3><button type="button" className="btn ghost !min-h-10 !px-2.5" aria-label="Tutup form" onClick={() => setDraft(null)}><X size={17} /></button></div>
          <label className="block text-sm font-bold text-slate-700">Judul<input required maxLength={180} className="field mt-1.5 min-h-[44px]" value={draft.judul} onChange={(event) => setDraft({ ...draft, judul: event.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700">Kategori<select className="field mt-1.5 min-h-[44px]" value={draft.kategori} onChange={(event) => setDraft({ ...draft, kategori: event.target.value })}>{ARSIP_CATEGORIES.map((option) => <option key={option}>{option}</option>)}</select></label>
            <label className="block text-sm font-bold text-slate-700">Bidang<select className="field mt-1.5 min-h-[44px]" value={draft.bidang} onChange={(event) => setDraft({ ...draft, bidang: event.target.value })}>{ARSIP_BIDANG.map((option) => <option key={option}>{option}</option>)}</select></label>
          </div>
          <label className="block text-sm font-bold text-slate-700">Tanggal<input required type="date" className="field mt-1.5 min-h-[44px]" value={draft.tanggal} onChange={(event) => setDraft({ ...draft, tanggal: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Tautan dokumen<input required type="url" className="field mt-1.5 min-h-[44px]" placeholder="https://..." value={draft.url_dokumen} onChange={(event) => setDraft({ ...draft, url_dokumen: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Deskripsi<textarea maxLength={1000} className="field mt-1.5 min-h-20" value={draft.deskripsi} onChange={(event) => setDraft({ ...draft, deskripsi: event.target.value })} /></label>
          <label className="block text-sm font-bold text-slate-700">Dibuat oleh<input className="field mt-1.5 min-h-[44px]" value={draft.dibuat_oleh} onChange={(event) => setDraft({ ...draft, dibuat_oleh: event.target.value })} placeholder={user.nama} /></label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" className="btn ghost" onClick={() => setDraft(null)}>Batal</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan Arsip'}</button></div>
        </form>
      </div>}

      {message && <p role="status" className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-900">{message}</p>}
      {toast && <p role="status" className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-bold text-white shadow-xl">{toast}</p>}
      {loading ? <p className="card text-center text-sm text-slate-500">Memuat arsip dokumen…</p>
        : filteredDocuments.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDocuments.map((item, index) => {
            const Icon = categoryIcons[item.kategori] || FileText;
            return <ScrollReveal key={item.id} delay={(index % 3) * 70}>
              <article className="card flex h-full flex-col">
                <div className="flex items-start gap-3"><div className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1E3A8A]"><Icon size={20} /></div><div className="min-w-0"><span className="inline-flex rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-900">{item.kategori}</span><h3 className="mt-2 break-words font-extrabold text-slate-900">{item.judul}</h3></div></div>
                <p className="mt-3 flex-1 text-sm leading-6 text-slate-600">{item.deskripsi || 'Tidak ada deskripsi.'}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500"><span className="rounded-lg bg-slate-100 px-2 py-1">{item.bidang}</span><span className="rounded-lg bg-slate-100 px-2 py-1">{new Date(`${item.tanggal}T00:00:00`).toLocaleDateString('id-ID')}</span><span className="rounded-lg bg-slate-100 px-2 py-1">Oleh {item.dibuat_oleh || 'Pengurus'}</span></div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <a className="btn primary !px-2 text-xs" href={item.url_dokumen} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Buka Dokumen</a>
                  <button className="btn ghost !px-2 text-xs" onClick={() => copyLink(item.url_dokumen)}><Copy size={15} />Salin Link</button>
                </div>
                {canManage && <div className="mt-2 flex justify-end gap-2 border-t border-slate-100 pt-2"><button className="btn ghost !min-h-10 !px-3 text-xs" onClick={() => { setMessage(''); setDraft({ ...emptyDocument(), ...item }); }}><Pencil size={14} />Edit</button><button disabled={busy} className="btn border border-rose-200 bg-white !min-h-10 !px-3 text-xs text-rose-700 hover:bg-rose-50" onClick={() => deleteDocument(item)}><Trash2 size={14} />Hapus</button></div>}
              </article>
            </ScrollReveal>;
          })}
        </div> : <ScrollReveal><div className="card space-y-3 py-8 text-center"><p className="font-semibold text-slate-600">{hasFilters ? 'Tidak ada data yang cocok dengan filter yang dipilih' : 'Arsip belum tersedia.'}</p>{hasFilters && <button className="btn ghost mx-auto" onClick={resetFilters}>Reset Filter</button>}</div></ScrollReveal>}
    </div>
  );
}
