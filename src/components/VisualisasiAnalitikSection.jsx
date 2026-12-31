import { useMemo, useState } from 'react';
import { Activity, BarChart3, CalendarCheck2, Star, Users } from 'lucide-react';
import { hitungAnalitikRekapitulasi } from '../data/initialData';

export default function VisualisasiAnalitikSection({
  daftarLogbook = [],
  daftarPengurus = [],
  bulanFilter = '',
  tingkatKehadiranPiket = null,
}) {
  const [selectedDivision, setSelectedDivision] = useState('');
  const analitik = useMemo(
    () => hitungAnalitikRekapitulasi(daftarLogbook, daftarPengurus, bulanFilter),
    [daftarLogbook, daftarPengurus, bulanFilter],
  );
  const maxPoints = Math.max(1, ...analitik.poinPerDivisi.map((item) => item.totalPoin));
  const selected = analitik.poinPerDivisi.find((item) => item.divisi === selectedDivision)
    || analitik.poinPerDivisi[0];
  const circumference = 2 * Math.PI * 52;
  let accumulated = 0;

  const kpis = [
    { title: 'Total Poin Terverifikasi', value: analitik.totalPoinSemua, unit: 'poin', Icon: Star },
    { title: 'Total Kegiatan Disetujui', value: analitik.totalKegiatanDisetujui, unit: 'kegiatan', Icon: CalendarCheck2 },
    { title: 'Bidang Paling Aktif', value: analitik.bidangTeraktif, unit: '', Icon: Users },
    {
      title: 'Tingkat Kehadiran Piket',
      value: tingkatKehadiranPiket === null ? '—' : `${tingkatKehadiranPiket}%`,
      unit: '',
      Icon: Activity,
    },
  ];

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">Visualisasi Data &amp; Performa HIMESBANG</p>
        <h2 className="text-lg font-extrabold text-[#0F172A]">Grafik Rekapitulasi &amp; Analitik Keaktifan</h2>
        <p className="mt-1 text-xs text-slate-500">
          Data hanya menghitung kegiatan dengan status disetujui{bulanFilter ? ` pada ${bulanFilter}` : ' di semua periode'}.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ title, value, unit, Icon }) => (
          <article key={title} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500">{title}</p>
              <Icon size={16} className="shrink-0 text-[#1E3A8A]" />
            </div>
            <p className={`mt-2 truncate font-extrabold text-[#0F172A] ${typeof value === 'number' ? 'text-2xl' : 'text-lg'}`}>
              {value}{unit && <span className="ml-1 text-xs font-bold">{unit}</span>}
            </p>
          </article>
        ))}
      </div>
      <p className="-mt-2 text-[11px] text-slate-500">
        Tingkat kehadiran dihitung dari jumlah laporan piket selesai yang disetujui dibanding total slot roster pada bulan terpilih; bukti simulasi tidak dihitung.
      </p>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 size={17} className="text-[#1E3A8A]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Perbandingan Total Poin &amp; Keaktifan per Bidang HIMESBANG
            </h3>
          </div>
          {!analitik.poinPerDivisi.length ? (
            <p className="rounded-xl bg-white py-10 text-center text-xs text-slate-500">Belum ada data bidang untuk ditampilkan.</p>
          ) : (
            <>
              <div className="space-y-3">
                {analitik.poinPerDivisi.map((item) => {
                  const width = Math.max(item.totalPoin > 0 ? 3 : 0, (item.totalPoin / maxPoints) * 100);
                  const active = selected?.divisi === item.divisi;
                  return (
                    <button
                      type="button"
                      key={item.divisi}
                      aria-pressed={active}
                      title={`${item.divisi}: ${item.totalPoin} poin, ${item.jumlahKegiatan} kegiatan`}
                      onClick={() => setSelectedDivision(item.divisi)}
                      className={`block w-full rounded-lg p-2 text-left transition ${active ? 'bg-white shadow-sm ring-1 ring-blue-200' : 'hover:bg-white/70'}`}
                    >
                      <span className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-bold text-slate-800">{item.divisi}</span>
                        <span className="font-mono font-bold text-[#0F172A]">
                          {item.totalPoin} poin · {item.jumlahKegiatan} kegiatan
                        </span>
                      </span>
                      <span className="block h-3 w-full overflow-hidden rounded-full bg-slate-200">
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-[#0F172A] to-[#0284C7] transition-all duration-500"
                          style={{ width: `${width}%` }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
              {selected && (
                <p className="mt-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-950">
                  {selected.divisi}: rata-rata {selected.rataRataPoin.toFixed(1)} poin per pengurus
                  {' · '}{selected.jumlahPengurus} pengurus terdaftar.
                </p>
              )}
            </>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-5">
          <h3 className="mb-3 text-sm font-extrabold text-[#0F172A]">Proporsi Jenis Aktivitas Kepengurusan</h3>
          <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
            <div className="relative size-36 shrink-0">
              <svg viewBox="0 0 140 140" className="size-full" role="img" aria-label="Diagram donat proporsi kegiatan">
                <circle cx="70" cy="70" r="52" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                {analitik.totalKegiatanDisetujui > 0 && analitik.distribusiKategori.map((segment) => {
                  const length = (segment.jumlah / analitik.totalKegiatanDisetujui) * circumference;
                  const offset = -accumulated;
                  accumulated += length;
                  return (
                    <circle
                      key={segment.label}
                      cx="70"
                      cy="70"
                      r="52"
                      fill="none"
                      stroke={segment.warna}
                      strokeWidth="18"
                      strokeDasharray={`${length} ${circumference}`}
                      strokeDashoffset={offset}
                      transform="rotate(-90 70 70)"
                    >
                      <title>{segment.label}: {segment.jumlah} kegiatan ({segment.persentase}%)</title>
                    </circle>
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold text-[#0F172A]">{analitik.totalKegiatanDisetujui}</span>
                <span className="text-[10px] font-semibold text-slate-500">Total kegiatan</span>
              </div>
            </div>
            <div className="w-full space-y-2">
              {analitik.distribusiKategori.map((segment) => (
                <div key={segment.label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: segment.warna }} />
                    <span className="truncate font-medium text-slate-700">{segment.label}</span>
                  </span>
                  <span className="shrink-0 font-mono font-bold text-slate-900">{segment.jumlah} · {segment.persentase}%</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
