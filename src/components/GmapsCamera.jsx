import { useEffect, useRef, useState } from 'react';
import { Camera, LoaderCircle, MapPin, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { compressDataUrl, formatFileSize } from '../lib/imageCompressor';
import { captureWatermarkedPhoto } from '../utils/canvasWatermark';
import { collectGpsSamples, detectGpsAnomaly } from '../utils/geoValidator';

const GPS_OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 };

function isInsecureOrigin() {
  return !window.isSecureContext
    && !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
}

function cameraErrorMessage(error) {
  if (isInsecureOrigin()) return 'Akses kamera memerlukan HTTPS (atau localhost). Buka halaman melalui koneksi aman.';
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'Izin kamera diblokir. Izinkan kamera untuk situs ini melalui pengaturan browser.';
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'Kamera tidak ditemukan. Pastikan perangkat memiliki kamera yang dapat digunakan.';
  }
  return `Kamera tidak dapat dibuka. Periksa izin dan koneksi kamera browser${error?.message ? `: ${error.message}` : '.'}`;
}

function locationErrorMessage(error) {
  if (isInsecureOrigin()) return 'Akses lokasi memerlukan HTTPS (atau localhost). Buka halaman melalui koneksi aman.';
  if (error?.code === 1 || /permission|denied/i.test(error?.message || '')) {
    return 'Izin lokasi diblokir. Izinkan akses lokasi untuk situs ini melalui pengaturan browser.';
  }
  if (error?.code === 2) return 'Posisi GPS belum tersedia. Aktifkan layanan lokasi dan coba lagi.';
  if (error?.code === 3) return 'Pencarian GPS melewati batas waktu. Pastikan layanan lokasi aktif.';
  return error?.message || 'Lokasi belum terbaca. Aktifkan GPS dan izinkan akses lokasi.';
}

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser atau perangkat ini tidak mendukung layanan lokasi.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, GPS_OPTIONS);
  });
}

function normalizePosition(position) {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    timestamp: position.timestamp || Date.now(),
    isMock: Boolean(position.coords.isMock),
  };
}

export default function GmapsCamera({ info, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [ready, setReady] = useState(false);
  const [geo, setGeo] = useState(null);
  const [cameraError, setCameraError] = useState('');
  const [gpsError, setGpsError] = useState('');
  const [anomaly, setAnomaly] = useState('');
  const [captured, setCaptured] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [compressing, setCompressing] = useState(false);

  useEffect(() => {
    let active = true;
    let watchId;
    const stopStream = () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
    const openCamera = async () => {
      setReady(false);
      setCameraError('');
      stopStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Kamera tidak tersedia. Akses kamera memerlukan HTTPS (atau localhost) dan dukungan browser.');
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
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

    const startLocation = async () => {
      if (!navigator.geolocation) {
        setGpsError('Browser atau perangkat ini tidak mendukung layanan lokasi.');
        return;
      }
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (!active) return;
          setGeo(normalizePosition(position));
          setGpsError('');
        },
        (error) => {
          if (active) setGpsError(locationErrorMessage(error));
        },
        GPS_OPTIONS,
      );
      try {
        const position = await getCurrentPosition();
        if (active) {
          setGeo(normalizePosition(position));
          setGpsError('');
        }
      } catch (error) {
        if (active) setGpsError(locationErrorMessage(error));
      }
    };

    Promise.allSettled([openCamera(), startLocation()]).then((results) => {
      if (!active) return;
      const cameraResult = results[0];
      if (cameraResult.status === 'rejected') {
        setCameraError(cameraErrorMessage(cameraResult.reason));
      }
    });

    return () => {
      active = false;
      if (watchId !== undefined) navigator.geolocation?.clearWatch(watchId);
      stopStream();
    };
  }, [facing]);

  const capture = async () => {
    if (!ready || !videoRef.current) {
      setCameraError('Tunggu sampai pratinjau kamera siap sebelum mengambil foto.');
      return;
    }
    setCapturing(true);
    setAnomaly('');
    try {
      let finalGeo = geo;
      let gpsValidated = false;
      let gpsSamples = [];
      if (geo) {
        try {
          gpsSamples = await collectGpsSamples();
          const validation = detectGpsAnomaly(gpsSamples);
          finalGeo = gpsSamples[gpsSamples.length - 1];
          gpsValidated = !validation.isAnomaly;
          if (validation.isAnomaly) setAnomaly(validation.reason);
        } catch (error) {
          setGpsError(locationErrorMessage(error));
        }
      }
      const metadata = {
        ...info,
        waktu: Date.now(),
        lat: finalGeo?.latitude,
        lng: finalGeo?.longitude,
        accuracy: finalGeo?.accuracy,
        statusGps: gpsError || 'Sinyal GPS lemah; koordinat belum tersedia saat foto diambil.',
        gpsValidated,
        gpsSamples,
      };
      if (finalGeo?.isMock) {
        metadata.gpsValidated = false;
        setAnomaly('Perangkat menandai koordinat GPS sebagai lokasi simulasi. Periksa pengaturan lokasi perangkat.');
      }
      const rawFoto = captureWatermarkedPhoto(videoRef.current, metadata);
      setCompressing(true);
      const compressed = await compressDataUrl(rawFoto, `logbook-${metadata.waktu}.jpg`);
      setCaptured({ ...metadata, foto: compressed.dataUrl, fotoSizeBytes: compressed.sizeBytes });
    } catch (error) {
      setCameraError(error.message || 'Foto tidak dapat dibuat. Coba lagi.');
    } finally {
      setCompressing(false);
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 p-1.5">
        <div className="relative overflow-hidden rounded-xl bg-black">
          {captured
            ? <img src={captured.foto} alt="Pratinjau foto logbook dengan watermark" className="max-h-[70vh] min-h-64 w-full object-contain" />
            : <video ref={videoRef} autoPlay playsInline muted onPlaying={() => setReady(true)} className="min-h-64 w-full object-cover" />}
          {!captured && !ready && <div className="absolute inset-0 grid place-items-center bg-slate-950/75 text-sm font-semibold text-slate-200">{cameraError || 'Menyiapkan kamera…'}</div>}
          {!captured && <span className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white">
            <span className={`size-2 rounded-full ${ready ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />{ready ? 'Kamera aktif' : 'Menghubungkan'}
          </span>}
        </div>
        {!captured && <button type="button" aria-label="Ganti kamera depan atau belakang" onClick={() => setFacing((current) => current === 'user' ? 'environment' : 'user')}
          className="absolute right-3 top-3 rounded-full bg-black/60 p-3 text-white hover:bg-black/80"><RefreshCw size={20} /></button>}
      </div>

      <div className={`rounded-xl border p-3 ${geo ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <div className="flex items-start gap-2.5">
          <MapPin size={19} className={`mt-0.5 shrink-0 ${geo ? 'text-emerald-700' : 'text-amber-700'}`} />
          <div className="min-w-0">
            <p className={`flex items-center gap-2 text-sm font-extrabold ${geo ? 'text-emerald-800' : 'text-amber-800'}`}>
              <span className={`size-2 rounded-full animate-pulse ${geo ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {geo ? 'Koordinat GPS terkunci' : 'Mencari sinyal GPS'}
            </p>
            <p className="mt-1 break-words text-xs text-slate-600">{geo ? `${geo.latitude.toFixed(6)}, ${geo.longitude.toFixed(6)} · akurasi ±${Math.round(geo.accuracy)} m` : 'Koordinat belum tersedia; foto dapat diambil dengan status GPS saat ini.'}</p>
          </div>
        </div>
      </div>
      {cameraError && <p role="alert" className="text-sm text-rose-700">{cameraError}</p>}
      {gpsError && <p role="alert" className="text-sm text-rose-700">{gpsError}</p>}
      {anomaly && <p role="alert" className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><ShieldAlert size={18} className="shrink-0" />{anomaly}</p>}
      {compressing && <p role="status" className="flex items-center gap-2 text-xs font-semibold text-sky-700"><LoaderCircle size={15} className="animate-spin" />Mengoptimalkan ukuran foto...</p>}
      {captured && !compressing && <p className="text-xs font-semibold text-emerald-700">Foto siap ({formatFileSize(captured.fotoSizeBytes)})</p>}
      {!captured && <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={15} className="text-sky-700" />Watermark memuat identitas, waktu WIB, dan koordinat atau status GPS.</p>}
      {captured
        ? <div className="grid gap-2 md:grid-cols-2">
          <button type="button" onClick={() => setCaptured(null)} className="btn w-full border border-slate-300 bg-white py-4 text-slate-800 hover:bg-slate-50"><RefreshCw size={19} />Foto Ulang</button>
          <button type="button" onClick={() => onCapture(captured)} className="btn w-full bg-[#0F172A] py-4 text-white hover:bg-[#1E3A8A]"><Camera size={19} />Gunakan Foto Ini</button>
        </div>
        : <button type="button" onClick={capture} disabled={!ready || capturing || compressing}
          className="btn w-full rounded-2xl bg-[#0F172A] py-5 text-base text-white shadow-md hover:bg-[#1E3A8A] disabled:opacity-50 sm:text-lg">
          <Camera size={21} />{compressing ? 'Mengoptimalkan ukuran foto...' : capturing ? 'Menyiapkan foto…' : 'Ambil Foto'}
        </button>}
    </div>
  );
}
