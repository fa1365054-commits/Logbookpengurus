import { useEffect, useRef, useState } from 'react';
import { Camera, Check, LoaderCircle, Trash2, Upload } from 'lucide-react';
import ProfileAvatar from '../components/ProfileAvatar';
import ScrollReveal from '../components/ScrollReveal';
import { useAuth } from '../context/AuthContext';
import { compressProfileImage } from '../lib/imageCompressor';

export default function ProfilePage() {
  const { user, updateOwnAvatar, removeOwnAvatar } = useAuth();
  const inputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);

  useEffect(() => {
    if (!previewUrl) return undefined;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const choosePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('');
    if (!String(file.type || '').startsWith('image/')) {
      setMessageIsError(true);
      setMessage('Pilih file gambar untuk foto profil.');
      return;
    }

    setProcessing(true);
    try {
      const compressed = await compressProfileImage(file);
      setSelectedFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
      setMessage('Pratinjau siap. Simpan untuk memperbarui foto profil.');
      setMessageIsError(false);
    } catch (error) {
      setMessage(error.message || 'Foto profil gagal diproses.');
      setMessageIsError(true);
    } finally {
      setProcessing(false);
    }
  };

  const savePhoto = async () => {
    if (!selectedFile) return;
    setSaving(true);
    const result = await updateOwnAvatar(selectedFile);
    setSaving(false);
    setMessageIsError(result.status === 'error');
    if (result.status === 'saved') {
      setSelectedFile(null);
      setPreviewUrl('');
      setMessage(result.message
        ? `Foto profil berhasil diperbarui. ${result.message}`
        : 'Foto profil berhasil diperbarui.');
    } else {
      setMessage(result.message);
    }
  };

  const deletePhoto = async () => {
    if (selectedFile) {
      setSelectedFile(null);
      setPreviewUrl('');
      setMessage('Perubahan foto dibatalkan.');
      setMessageIsError(false);
      return;
    }
    if (!user.avatarUrl) return;
    setSaving(true);
    const result = await removeOwnAvatar();
    setSaving(false);
    setMessageIsError(result.status === 'error');
    setMessage(result.status === 'saved'
      ? `Foto profil dihapus. ${result.message || ''}`.trim()
      : result.message);
  };

  return (
    <div className="space-y-5">
      <ScrollReveal direction="fade" duration={400}>
        <header>
          <p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Akun Pengurus</p>
          <h2 className="mt-1 text-xl font-extrabold text-slate-900">Profil Saya</h2>
          <p className="mt-1 text-sm text-slate-500">Perbarui foto profil yang tampil di dashboard dan daftar pengurus.</p>
        </header>
      </ScrollReveal>

      <ScrollReveal>
        <section className="card mx-auto max-w-2xl space-y-5">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative">
              <ProfileAvatar
                name={user.nama}
                avatarUrl={previewUrl || user.avatarUrl}
                className="h-24 w-24 text-2xl"
              />
              <button
                type="button"
                aria-label="Pilih foto profil"
                title="Pilih foto profil"
                disabled={processing || saving}
                onClick={() => inputRef.current?.click()}
                className="absolute bottom-0 right-0 grid size-9 place-items-center rounded-full border-2 border-white bg-[#1e3a8a] text-white shadow-md hover:bg-[#172554] disabled:cursor-wait disabled:opacity-60"
              >
                {processing ? <LoaderCircle size={16} className="animate-spin" /> : <Camera size={16} />}
              </button>
              <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={choosePhoto} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold text-slate-900">{user.nama}</h3>
              <p className="mt-1 text-sm text-slate-600">{user.jabatan} · {user.bidang}</p>
              <p className="mt-1 text-xs font-semibold text-emerald-700">Akun {user.aktif === false ? 'Nonaktif' : 'Aktif'}</p>
            </div>
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm leading-6 text-slate-700">
            Foto otomatis dipotong persegi dan disimpan sebagai JPEG maksimal 400 × 400 piksel dengan ukuran hingga 80 KB.
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn ghost min-h-11 w-full sm:w-auto" onClick={() => inputRef.current?.click()} disabled={processing || saving}>
              <Upload size={16} />Pilih Foto
            </button>
            {selectedFile && (
              <button type="button" className="btn primary min-h-11 w-full sm:w-auto" onClick={savePhoto} disabled={saving || processing}>
                {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}
                {saving ? 'Menyimpan…' : 'Simpan Foto Profil'}
              </button>
            )}
            {(selectedFile || user.avatarUrl) && (
              <button type="button" className="btn min-h-11 w-full border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 sm:w-auto" onClick={deletePhoto} disabled={saving || processing}>
                <Trash2 size={16} />{selectedFile ? 'Batal' : 'Hapus Foto'}
              </button>
            )}
          </div>
          {message && <p role={messageIsError ? 'alert' : 'status'} className={`text-sm font-semibold ${messageIsError ? 'text-rose-700' : 'text-sky-800'}`}>{message}</p>}
        </section>
      </ScrollReveal>
    </div>
  );
}
