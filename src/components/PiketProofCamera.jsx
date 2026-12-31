import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Check, LoaderCircle, MapPin, RotateCcw, SwitchCamera, X } from 'lucide-react';
import { compressDataUrl, formatFileSize } from '../lib/imageCompressor';
import { haversineDistance } from '../utils/geoValidator';

const GPS_OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 };

const formatTimestamp = (timestamp) => `${new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZone: 'Asia/Jakarta',
}).format(new Date(timestamp))} WIB`;

function isInsecureOrigin() {
  return !window.isSecureContext
    && !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
}

function describeCameraError(error) {
  if (isInsecureOrigin()) return 'Akses kamera memerlukan HTTPS (atau localhost). Buka halaman melalui koneksi aman.';
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'Izin kamera diblokir. Izinkan kamera untuk situs ini melalui pengaturan browser.';
  }
  return `Kamera tidak dapat dibuka. Periksa izin dan perangkat kamera${error?.message ? `: ${error.message}` : '.'}`;
}

function describeGpsError(error) {
  if (isInsecureOrigin()) return 'Akses GPS memerlukan HTTPS (atau localhost). Buka halaman melalui koneksi aman.';
  if (error?.code === 1 || /permission|denied/i.test(error?.message || '')) {
    return 'Izin lokasi diblokir. Izinkan akses lokasi untuk situs ini melalui pengaturan browser.';
  }
  if (error?.code === 2) return 'Posisi GPS belum tersedia. Aktifkan layanan lokasi dan coba lagi.';
  if (error?.code === 3) return 'Pencarian GPS melewati batas waktu. Pastikan layanan lokasi aktif.';
  return error?.message || 'Koordinat GPS belum tersedia.';
}

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser atau perangkat ini tidak mendukung layanan GPS.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, GPS_OPTIONS);
  });
}

function positionData(position) {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
  };
}

export default function PiketProofCamera({
  user,
  action,
  location,
  locationSimulated = false,
  config,
  shiftDetails = {},
  onConfirm,
  onCancel,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facingMode, setFacingMode] = useState('environment');
  const [now, setNow] = useState(Date.now());
  const [captured, setCaptured] = useState(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState('');
  const [gpsError, setGpsError] = useState('');
  const [deviceLocation, setDeviceLocation] = useState(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    let active = true;
    const stopStream = () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
    const startCamera = async () => {
      setStarting(true);
      setError('');
      stopStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser tidak mendukung kamera langsung.');
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    };
    startCamera()
      .catch((reason) => {
        if (active) setError(describeCameraError(reason));
      })
      .finally(() => {
        if (active) setStarting(false);
      });
    return () => {
      active = false;
      stopStream();
    };
  }, [facingMode]);

  useEffect(() => {
    let active = true;
    let watchId;
    if (!navigator.geolocation) {
      setGpsError('Browser atau perangkat ini tidak mendukung layanan GPS.');
      return undefined;
    }
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!active) return;
        setDeviceLocation(positionData(position));
        setGpsError('');
      },
      (reason) => {
        if (active) setGpsError(describeGpsError(reason));
      },
      GPS_OPTIONS,
    );
    getCurrentPosition()
      .then((position) => {
        if (!active) return;
        setDeviceLocation(positionData(position));
        setGpsError('');
      })
      .catch((reason) => {
        if (active) setGpsError(describeGpsError(reason));
      });
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const gpsCoordinates = locationSimulated ? location : deviceLocation;
  const distanceMeters = gpsCoordinates ? haversineDistance(
    { latitude: gpsCoordinates.latitude, longitude: gpsCoordinates.longitude },
    { latitude: config.lat, longitude: config.lng },
  ) : null;
  const cameraLocation = gpsCoordinates && distanceMeters !== null
    ? { ...gpsCoordinates, distanceMeters }
    : null;
  const withinRadius = cameraLocation !== null && distanceMeters <= Number(config.radiusMeters);

  const capture = async () => {
    const video = videoRef.current;
    if (!video?.videoWidth) {
      setError('Kamera belum siap untuk mengambil foto.');
      return;
    }
    if (!cameraLocation) {
      setGpsError('Tunggu sampai koordinat GPS tersedia sebelum mengambil bukti.');
      return;
    }
    if (!withinRadius) {
      setGpsError(`Lokasi berada di luar radius sekretariat (${Math.round(distanceMeters)} m; batas ${config.radiusMeters} m).`);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setError('Canvas tidak dapat digunakan untuk membuat bukti foto.');
      return;
    }
    const capturedAt = Date.now();
    const distance = Math.round(distanceMeters);
    const replacement = shiftDetails.jenisPiket === 'PENGGANTI';
    const status = `ABSEN ${action === 'masuk' ? 'MASUK' : 'PULANG'} • ${replacement ? 'PIKET PENGGANTI' : 'PIKET REGULER'}`;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const left = Math.round(canvas.width * 0.035);
    const fontSize = Math.max(16, Math.round(canvas.width / 52));
    const lineHeight = Math.max(24, Math.round(canvas.width / 44));
    const watermarkLines = [
      `Nama Petugas: ${user.nama} · Divisi: ${user.bidang || user.divisi || '-'}`,
      `Pengurus yang Digantikan: ${replacement ? shiftDetails.namaDigantikan || '-' : '-'}`,
      `Tanggal Pelaksanaan: ${shiftDetails.tanggalPenggantiFormatted || '-'}`,
      `Waktu: ${formatTimestamp(capturedAt)}`,
      `GPS: ${cameraLocation.latitude.toFixed(6)}, ${cameraLocation.longitude.toFixed(6)} · jarak ${distance} m dari sekretariat`,
      ...(locationSimulated ? ['[TESTING] SIMULASI LOKASI - BUKAN BUKTI AKTUAL'] : []),
    ];
    const panelHeight = Math.max(
      172,
      Math.round(canvas.height * 0.29),
      lineHeight * (watermarkLines.length + 1) + 32,
    );
    const panelTop = Math.max(0, canvas.height - panelHeight);
    context.fillStyle = 'rgba(5, 18, 38, 0.88)';
    context.fillRect(0, panelTop, canvas.width, canvas.height - panelTop);
    context.textAlign = 'left';
    context.textBaseline = 'top';
    context.fillStyle = '#7DD3FC';
    context.font = `700 ${fontSize + 2}px Arial, sans-serif`;
    context.fillText(status, left, panelTop + 12, canvas.width - left * 2);
    context.fillStyle = '#FFFFFF';
    context.font = `600 ${fontSize}px Arial, sans-serif`;
    watermarkLines.forEach((line, index) => {
      context.fillText(line, left, panelTop + 16 + lineHeight * (index + 1), canvas.width - left * 2);
    });
    setCompressing(true);
    setError('');
    setGpsError('');
    try {
      const rawFoto = canvas.toDataURL('image/jpeg', 0.85);
      const compressed = await compressDataUrl(rawFoto, `piket-${action}-${capturedAt}.jpg`);
      setCaptured({
        foto: compressed.dataUrl,
        fotoSizeBytes: compressed.sizeBytes,
        capturedAt,
        latitude: cameraLocation.latitude,
        longitude: cameraLocation.longitude,
        distanceMeters: distance,
        simulasiLokasi: locationSimulated,
      });
    } catch (compressionError) {
      setError(compressionError.message || 'Gagal mengoptimalkan ukuran foto.');
    } finally {
      setCompressing(false);
    }
  };

  const confirm = () => {
    if (captured) onConfirm(captured);
  };

  const actionTitle = action === 'masuk' ? 'ABSEN MASUK' : 'ABSEN PULANG';

  return (
    <div role="presentation" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="piket-camera-title" className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-700 bg-[#0F172A] text-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div><p className="text-[10px] font-bold uppercase tracking-widest text-sky-300">Bukti kamera langsung</p><h2 id="piket-camera-title" className="font-extrabold">{actionTitle} · {shiftDetails.jenisPiket === 'PENGGANTI' ? 'PIKET PENGGANTI' : 'PIKET REGULER'}</h2></div>
          <button type="button" aria-label="Tutup kamera" className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-300 hover:bg-white/10" onClick={onCancel}><X size={19} /></button>
        </header>
        <div className="p-3 sm:p-5">
          <div className="relative h-[60vh] min-h-64 max-h-[600px] overflow-hidden rounded-xl border border-slate-700 bg-black sm:h-[65vh] sm:min-h-96">
            <video ref={videoRef} autoPlay playsInline muted className={`${captured ? 'invisible' : 'absolute inset-0'} h-full w-full object-contain`} />
            {captured && <img src={captured.foto} alt="Pratinjau bukti piket ber-watermark" className="absolute inset-0 h-full w-full object-contain" />}
            {!captured && <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 to-transparent p-3">
              <span className="inline-flex rounded-full border border-sky-300/30 bg-[#0F294A]/90 px-3 py-1 text-[10px] font-extrabold tracking-wide text-sky-100">{actionTitle} · {shiftDetails.jenisPiket === 'PENGGANTI' ? 'PIKET PENGGANTI' : 'PIKET REGULER'}</span>
              {locationSimulated && <span className="ml-2 inline-flex rounded-full border border-amber-300/50 bg-amber-950/90 px-2 py-1 text-[10px] font-extrabold tracking-wide text-amber-200">SIMULASI TESTING</span>}
            </div>}
            {!captured && <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-3 pt-10 text-[10px] leading-relaxed text-white sm:text-xs">
              <p className="font-bold">{user.nama} · Divisi {user.bidang || user.divisi || '-'}</p>
              {shiftDetails.jenisPiket === 'PENGGANTI' && <p>Pengurus yang Digantikan: {shiftDetails.namaDigantikan || '-'}</p>}
              <p>Tanggal Pelaksanaan: {shiftDetails.tanggalPenggantiFormatted || '-'}</p>
              <p>{formatTimestamp(now)}</p>
              <p>{cameraLocation
                ? `${cameraLocation.latitude.toFixed(6)}, ${cameraLocation.longitude.toFixed(6)} · jarak ${Math.round(distanceMeters)} m dari ${config.namaSekretariat}`
                : 'Mencari koordinat GPS…'}</p>
              {locationSimulated && <p className="font-extrabold text-amber-300">SIMULASI LOKASI TESTING - BUKAN BUKTI AKTUAL</p>}
            </div>}
            {starting && !error && <div className="absolute inset-0 grid place-items-center bg-slate-950/70 text-sm text-slate-200"><Camera size={19} className="mr-2 inline" />Membuka kamera…</div>}
            {error && <div role="alert" className="absolute inset-x-3 top-14 rounded-xl border border-rose-300/30 bg-rose-950/90 p-3 text-xs text-rose-100">{error}</div>}
            {!starting && !error && !captured && <button type="button" onClick={() => setFacingMode((mode) => mode === 'environment' ? 'user' : 'environment')} className="absolute right-3 top-3 grid size-11 place-items-center rounded-full border border-white/20 bg-black/55 text-white hover:bg-black/80" aria-label="Ganti kamera"><SwitchCamera size={18} /></button>}
          </div>
          <div className={`mt-3 flex items-start gap-2 rounded-xl border p-3 ${withinRadius ? 'border-emerald-800 bg-emerald-950/50 text-emerald-100' : 'border-amber-800 bg-amber-950/50 text-amber-100'}`}>
            <MapPin size={17} className="mt-0.5 shrink-0" />
            <div className="min-w-0 text-xs">
              <p className="font-extrabold">{cameraLocation
                ? `${cameraLocation.latitude.toFixed(6)}, ${cameraLocation.longitude.toFixed(6)} · akurasi ±${Math.round(cameraLocation.accuracy)} m`
                : 'Menunggu koordinat GPS…'}</p>
              <p className="mt-0.5">{cameraLocation
                ? `Jarak sekretariat ${Math.round(distanceMeters)} m · batas ${config.radiusMeters} m`
                : 'Pastikan GPS aktif dan izin lokasi diberikan.'}</p>
              {gpsError && <p role="alert" className="mt-1 font-semibold text-rose-200">{gpsError}</p>}
            </div>
          </div>
          {compressing && <p role="status" className="mt-3 flex items-center gap-2 text-xs font-semibold text-sky-300"><LoaderCircle size={15} className="animate-spin" />Mengoptimalkan ukuran foto...</p>}
          {captured && !compressing && <p className="mt-3 text-xs font-semibold text-emerald-300">Foto siap ({formatFileSize(captured.fotoSizeBytes)})</p>}
          <div className="mt-4 grid gap-2 md:grid-cols-2">
            {captured ? <>
              <button type="button" className="btn border border-slate-600 bg-slate-800 text-white hover:bg-slate-700" onClick={() => setCaptured(null)}><RotateCcw size={16} />Ambil Ulang</button>
              <button type="button" className="btn bg-[#0F172A] text-white hover:bg-[#1E3A8A]" onClick={confirm}><Check size={16} />Konfirmasi Bukti</button>
            </> : <>
              <button type="button" className="btn border border-slate-600 bg-slate-800 text-white hover:bg-slate-700" onClick={onCancel}><CameraOff size={16} />Batal</button>
              <button type="button" className="btn bg-[#0F172A] text-white hover:bg-[#1E3A8A]" disabled={starting || compressing || Boolean(error) || !cameraLocation || !withinRadius} onClick={capture}><Camera size={17} />{compressing ? 'Mengoptimalkan ukuran foto...' : `Ambil Foto & Absen ${action === 'masuk' ? 'Masuk' : 'Pulang'}`}</button>
            </>}
          </div>
        </div>
      </section>
    </div>
  );
}
