import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import { useLogbook } from '../context/AuthContext';
import {
  HARI_PIKET, TUKAR_JADWAL_STORAGE_KEY, bisaKelolaPengaturanPiket,
  cekKetersediaanKsmHari, getDaftarPengajuanTukar, prosesTukarJadwalAktif,
} from '../data/initialData';

const statusLabel = {
  MENUNGGU_BPH: 'Menunggu BPH',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
};

const statusStyle = {
  MENUNGGU_BPH: 'border-amber-200 bg-amber-50 text-amber-800',
  DISETUJUI: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  DITOLAK: 'border-rose-200 bg-rose-50 text-rose-700',
};

export default function PanelTukarJadwalPiket() {
  const { user, bidang, piketAllMembers, jadwalPiket, replacePiketSchedule } = useLogbook();
  const isApprover = bisaKelolaPengaturanPiket(user.role);
  const [requests, setRequests] = useState(getDaftarPengajuanTukar);
  const [originDay, setOriginDay] = useState('');
  const [targetDay, setTargetDay] = useState('');
  const [peerId, setPeerId] = useState('');
  const [message, setMessage] = useState('');
  const [, refreshKsm] = useState(0);

  useEffect(() => {
    const refresh = () => {
      setRequests(getDaftarPengajuanTukar());
      refreshKsm((revision) => revision + 1);
    };
    window.addEventListener('storage', refresh);
    window.addEventListener('piket-status-updated', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('piket-status-updated', refresh);
    };
  }, []);

  const memberById = useMemo(() => new Map(piketAllMembers.map((member) => [member.id, member])), [piketAllMembers]);
  const ownDays = HARI_PIKET.filter((day) => (jadwalPiket[day] || []).includes(user.id));
  const selectedOriginDay = ownDays.includes(originDay) ? originDay : ownDays[0] || '';
  const targetDays = HARI_PIKET.filter((day) => day !== selectedOriginDay
    && (jadwalPiket[day] || []).some((id) => id !== user.id));
  const selectedTargetDay = targetDays.includes(targetDay) ? targetDay : targetDays[0] || '';
  const peers = (jadwalPiket[selectedTargetDay] || [])
    .filter((id) => id !== user.id)
    .map((id) => memberById.get(id))
    .filter(Boolean);
  const selectedPeer = peers.find((member) => member.id === peerId) || peers[0] || null;
  const requesterKsm = selectedTargetDay
    ? cekKetersediaanKsmHari(user.nama, selectedTargetDay)
    : { status: 'BELUM_ADA_KSM', pesan: 'Pilih hari tujuan', slotTersedia: [] };
  const peerKsm = selectedPeer && selectedOriginDay
    ? cekKetersediaanKsmHari(selectedPeer.nama, selectedOriginDay)
    : { status: 'BELUM_ADA_KSM', pesan: 'Pilih rekan dan hari asal', slotTersedia: [] };
  const visibleRequests = isApprover
    ? requests
    : requests.filter((request) => request.pengajuId === user.id || request.penggantiId === user.id);

  const saveRequests = (nextRequests) => {
    try {
      localStorage.setItem(TUKAR_JADWAL_STORAGE_KEY, JSON.stringify(nextRequests));
      setRequests(nextRequests);
      window.dispatchEvent(new Event('piket-status-updated'));
      return true;
    } catch (error) {
      setMessage(`Pengajuan tukar jadwal gagal disimpan: ${error.message || 'penyimpanan browser tidak tersedia.'}`);
      return false;
    }
  };

  const submitRequest = () => {
    if (!selectedOriginDay || !selectedTargetDay || !selectedPeer) {
      setMessage('Pilih jadwal asal, hari tujuan, dan rekan pengurus yang terjadwal.');
      return;
    }
    if (requesterKsm.status === 'BENTROK' || peerKsm.status === 'BENTROK') {
      setMessage('Pengajuan belum dapat dikirim karena salah satu KSM menunjukkan bentrok kuliah pada hari baru.');
      return;
    }
    const duplicate = requests.some((request) => request.status === 'MENUNGGU_BPH'
      && request.pengajuId === user.id && request.hariAsal === selectedOriginDay);
    if (duplicate) {
      setMessage('Masih ada pengajuan tukar jadwal Anda yang menunggu tinjauan.');
      return;
    }
    const nextRequest = {
      id: `swap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      pengajuId: user.id,
      namaPengaju: user.nama,
      bidangPengaju: user.bidang,
      hariAsal: selectedOriginDay,
      penggantiId: selectedPeer.id,
      namaPengganti: selectedPeer.nama,
      bidangPengganti: selectedPeer.bidang,
      hariTujuan: selectedTargetDay,
      status: 'MENUNGGU_BPH',
      diajukanPada: new Date().toISOString(),
    };
    if (saveRequests([nextRequest, ...requests])) {
      setPeerId('');
      setMessage('Pengajuan tukar jadwal dikirim untuk persetujuan Personalia/Sekum.');
    }
  };

  const reviewRequest = (request, approved) => {
    if (approved) {
      const requesterSlot = cekKetersediaanKsmHari(request.namaPengaju, request.hariTujuan);
      const peerSlot = cekKetersediaanKsmHari(request.namaPengganti, request.hariAsal);
      if (requesterSlot.status === 'BENTROK' || peerSlot.status === 'BENTROK') {
        setMessage('Pertukaran ditolak: data KSM menunjukkan bentrok kuliah pada hari baru.');
        return;
      }
      const nextSchedule = prosesTukarJadwalAktif(
        jadwalPiket, request.hariAsal, request.pengajuId, request.hariTujuan, request.penggantiId,
      );
      if (!nextSchedule) {
        setMessage('Jadwal aktif berubah atau pertukaran tidak valid. Muat ulang sebelum menyetujui.');
        return;
      }
      const updatedRequests = requests.map((item) => item.id === request.id ? {
        ...item,
        status: 'DISETUJUI',
        disetujuiOleh: user.nama,
        ditinjauPada: new Date().toISOString(),
      } : item);
      if (!saveRequests(updatedRequests)) return;
      if (!replacePiketSchedule(nextSchedule)) {
        saveRequests(requests);
        setMessage('Jadwal aktif gagal diperbarui; pengajuan dikembalikan ke status menunggu.');
        return;
      }
      window.dispatchEvent(new Event('piket-status-updated'));
      setMessage('Pertukaran disetujui dan jadwal aktif telah diperbarui.');
      return;
    }
    const updatedRequests = requests.map((item) => item.id === request.id ? {
      ...item,
      status: 'DITOLAK',
      disetujuiOleh: user.nama,
      ditinjauPada: new Date().toISOString(),
    } : item);
    if (saveRequests(updatedRequests)) setMessage('Pengajuan tukar jadwal ditolak.');
  };

  const statusSummary = (status) => status === 'AMAN' ? 'Ada slot ≥ 2 jam'
    : status === 'BENTROK' ? 'Bentrok kuliah'
      : 'KSM belum diunggah';

  return (
    <section className="card space-y-4">
      <header className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#0F294A]"><ArrowLeftRight size={19} /></div>
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-sky-700">Pertukaran jadwal</p><h2 className="font-extrabold text-slate-900">Tukar Jadwal Piket</h2><p className="text-sm text-slate-500">Ajukan pertukaran dengan pengurus lain yang sudah terjadwal. Perubahan aktif setelah disetujui BPH.</p></div>
      </header>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-600">Jadwal asal Anda
          <select className="field mt-1.5" value={selectedOriginDay} onChange={(event) => { setOriginDay(event.target.value); setTargetDay(''); setPeerId(''); }}><option value="">Pilih hari asal</option>{ownDays.map((day) => <option key={day}>{day}</option>)}</select>
        </label>
        <label className="text-xs font-bold text-slate-600">Hari tujuan
          <select className="field mt-1.5" value={selectedTargetDay} onChange={(event) => { setTargetDay(event.target.value); setPeerId(''); }}><option value="">Pilih hari tujuan</option>{targetDays.map((day) => <option key={day}>{day}</option>)}</select>
        </label>
        <label className="text-xs font-bold text-slate-600">Rekan yang bertukar
          <select className="field mt-1.5" value={selectedPeer?.id || ''} onChange={(event) => setPeerId(event.target.value)}><option value="">Pilih rekan terjadwal</option>{peers.map((member) => <option key={member.id} value={member.id}>{member.nama}</option>)}</select>
        </label>
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs sm:col-span-3">
          <p className="font-bold text-slate-700">Pemeriksaan KSM untuk hari baru</p>
          <p className={`mt-1 ${requesterKsm.status === 'AMAN' ? 'text-emerald-700' : requesterKsm.status === 'BENTROK' ? 'text-rose-700' : 'text-amber-700'}`}>{user.nama} · {selectedTargetDay || 'hari tujuan'}: {statusSummary(requesterKsm.status)}{requesterKsm.pesan && requesterKsm.status === 'AMAN' ? ` (${requesterKsm.pesan})` : ''}</p>
          <p className={`mt-1 ${peerKsm.status === 'AMAN' ? 'text-emerald-700' : peerKsm.status === 'BENTROK' ? 'text-rose-700' : 'text-amber-700'}`}>{selectedPeer?.nama || 'Rekan'} · {selectedOriginDay || 'hari asal'}: {statusSummary(peerKsm.status)}{peerKsm.pesan && peerKsm.status === 'AMAN' ? ` (${peerKsm.pesan})` : ''}</p>
        </div>
        <button type="button" className="btn primary min-h-10 sm:col-span-3 sm:justify-self-start" disabled={!selectedPeer || !selectedOriginDay || !selectedTargetDay || requesterKsm.status === 'BENTROK' || peerKsm.status === 'BENTROK'} onClick={submitRequest}>Ajukan Tukar Jadwal</button>
      </div>

      {visibleRequests.length > 0 && <div className="space-y-2">
        <h3 className="font-bold text-slate-800">Riwayat pengajuan tukar jadwal</h3>
        {visibleRequests.map((request) => <article key={request.id} className="rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-bold text-slate-900">{request.namaPengaju} <span className="font-normal text-slate-500">({request.hariAsal})</span> ↔ {request.namaPengganti} <span className="font-normal text-slate-500">({request.hariTujuan})</span></p><p className="mt-1 text-xs text-slate-500">Divisi: {request.bidangPengaju || '-'} ↔ {request.bidangPengganti || '-'}</p></div>
            <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusStyle[request.status] || statusStyle.MENUNGGU_BPH}`}>{statusLabel[request.status] || request.status}</span>
          </div>
          {isApprover && request.status === 'MENUNGGU_BPH' && <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn min-h-9 bg-emerald-600 px-3 text-xs text-white hover:bg-emerald-700" onClick={() => reviewRequest(request, true)}><Check size={14} />Setujui & Tukar</button>
            <button type="button" className="btn min-h-9 border border-rose-200 bg-white px-3 text-xs text-rose-700 hover:bg-rose-50" onClick={() => reviewRequest(request, false)}><X size={14} />Tolak</button>
          </div>}
          {request.ditinjauPada && <p className="mt-2 text-xs text-slate-500">Ditinjau {request.disetujuiOleh ? `oleh ${request.disetujuiOleh} · ` : ''}{new Date(request.ditinjauPada).toLocaleString('id-ID')}</p>}
        </article>)}
      </div>}
      {message && <p role="status" className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-900">{message}</p>}
    </section>
  );
}
