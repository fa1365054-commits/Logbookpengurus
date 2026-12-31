import { useMemo } from 'react';
import { Award } from 'lucide-react';
import { hitungPeringkatApresiasiBulanan } from '../data/initialData';

const rankBadge = [
  'border-amber-300 bg-amber-100 text-amber-800',
  'border-slate-300 bg-slate-200 text-slate-700',
  'border-orange-300 bg-orange-100 text-orange-800',
];

export default function ApresiasiBulananSection({
  daftarLogbook = [],
  bulanTerpilih,
  onBulanTerpilihChange,
  certificates = [],
  onBukaSertifikat,
}) {
  const { bestStaffList, bestKabidList } = useMemo(
    () => hitungPeringkatApresiasiBulanan(daftarLogbook, bulanTerpilih),
    [daftarLogbook, bulanTerpilih],
  );

  const renderRanking = (title, description, entries, category, roleLabel) => {
    const issuedForCategory = certificates.some((certificate) => certificate.period === bulanTerpilih
      && (certificate.judulPenghargaan || 'BEST STAFF OF THE MONTH') === category);
    return (
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
        <div className="border-b border-slate-200 pb-2.5">
          <h3 className="text-base font-extrabold text-[#0F172A]">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            Belum ada kegiatan terverifikasi untuk {roleLabel} pada bulan terpilih.
          </p>
        ) : (
          <div className="space-y-2.5">
            {entries.slice(0, 3).map((entry, index) => {
              const candidateId = entry.userId;
              const alreadyIssued = certificates.some((certificate) => certificate.period === bulanTerpilih
                && certificate.memberId === candidateId
                && (certificate.judulPenghargaan || 'BEST STAFF OF THE MONTH') === category);
              return (
                <article key={candidateId} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-xl border text-xs font-extrabold ${rankBadge[index]}`}>
                      #{index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{entry.nama}</p>
                      <p className="text-xs text-slate-500">
                        {roleLabel === 'Staf' ? entry.divisi : entry.bidang}
                        {' · '}{entry.jumlahKegiatan} kegiatan terverifikasi
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="whitespace-nowrap text-sm font-extrabold text-[#0F172A]">{entry.totalPoin} poin</span>
                    <button
                      type="button"
                      disabled={alreadyIssued}
                      onClick={() => onBukaSertifikat?.({
                        ...entry,
                        id: candidateId,
                        peringkat: index + 1,
                        bulanTahun: bulanTerpilih,
                        judulPenghargaan: category,
                      })}
                      className="min-h-11 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      {alreadyIssued ? 'Sertifikat Terbit' : 'Buat Sertifikat'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {issuedForCategory && (
          <p className="text-[11px] font-semibold text-emerald-700">
            Sertifikat kategori ini telah diterbitkan untuk satu atau lebih penerima.
          </p>
        )}
      </section>
    );
  };

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700"><Award size={20} /></div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Apresiasi Bulanan HIMESBANG</p>
            <h2 className="text-lg font-extrabold text-[#0F172A]">Best Staff &amp; Best Kabid of the Month</h2>
            <p className="text-xs text-slate-500">Peringkat terpisah dari poin kegiatan dan piket yang telah disetujui.</p>
          </div>
        </div>
        <label className="text-xs font-bold text-slate-600">
          Bulan &amp; tahun
          <input
            type="month"
            className="field mt-1.5 sm:w-48"
            value={bulanTerpilih}
            onChange={(event) => onBulanTerpilihChange(event.target.value)}
          />
        </label>
      </header>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {renderRanking(
          'Best Staff of the Month',
          'Top 3 staf dengan poin terverifikasi tertinggi.',
          bestStaffList,
          'BEST STAFF OF THE MONTH',
          'Staf',
        )}
        {renderRanking(
          'Best Kabid of the Month',
          'Top 3 Kepala Bidang dengan poin terverifikasi tertinggi.',
          bestKabidList,
          'BEST KABID OF THE MONTH',
          'Kepala Bidang',
        )}
      </div>
    </section>
  );
}
