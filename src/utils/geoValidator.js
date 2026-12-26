const toRadians = (degrees) => (degrees * Math.PI) / 180;

export function haversineDistance(first, second) {
  const earthRadiusMeters = 6371000;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(toRadians(first.latitude)) * Math.cos(toRadians(second.latitude))
    * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function readGpsPosition(timeoutMs) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Perangkat ini tidak mendukung layanan lokasi.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp || Date.now(),
        isMock: Boolean(position.coords.isMock),
      }),
      (error) => reject(new Error(error.message || 'Lokasi GPS tidak dapat dibaca.')),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
  });
}

export async function collectGpsSamples({ count = 3, intervalMs = 900, timeoutMs = 12000 } = {}) {
  const samples = [];
  for (let index = 0; index < count; index += 1) {
    samples.push(await readGpsPosition(timeoutMs));
    if (index < count - 1) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  }
  return samples;
}

export function detectGpsAnomaly(samples) {
  if (!Array.isArray(samples) || samples.length < 2) {
    return { isAnomaly: true, reason: 'Belum cukup sampel GPS untuk memeriksa lokasi.' };
  }

  if (samples.some((sample) =>
    !Number.isFinite(sample.latitude) || sample.latitude < -90 || sample.latitude > 90
    || !Number.isFinite(sample.longitude) || sample.longitude < -180 || sample.longitude > 180
    || !Number.isFinite(sample.accuracy) || sample.accuracy < 0)) {
    return { isAnomaly: true, reason: 'Sampel berisi koordinat atau akurasi yang tidak valid.' };
  }

  if (samples.some((sample) => sample.isMock)) {
    return { isAnomaly: true, reason: 'Perangkat menandai koordinat GPS sebagai lokasi simulasi.' };
  }

  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    const elapsedSeconds = Math.abs(current.timestamp - previous.timestamp) / 1000;
    const distanceMeters = haversineDistance(previous, current);
    const accuracyAllowance = Math.max(50, previous.accuracy || 0, current.accuracy || 0);
    const speedMetersPerSecond = elapsedSeconds > 0 ? distanceMeters / elapsedSeconds : Infinity;

    if (distanceMeters > accuracyAllowance && speedMetersPerSecond > 70) {
      return { isAnomaly: true, reason: 'Perubahan koordinat terlalu cepat dan perlu diperiksa.' };
    }
  }

  return { isAnomaly: false, reason: '' };
}
