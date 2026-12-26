function wrapText(context, value, maxWidth) {
  const words = String(value).split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  return lines;
}

export function captureWatermarkedPhoto(video, metadata) {
  if (!video?.videoWidth || !video?.videoHeight) {
    throw new Error('Kamera belum siap untuk mengambil foto.');
  }
  const width = Math.min(1280, video.videoWidth);
  const height = Math.round((video.videoHeight * width) / video.videoWidth);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas tidak dapat digunakan pada browser ini.');

  context.drawImage(video, 0, 0, width, height);
  const fontSize = Math.max(14, Math.round(Math.min(width, height) / 38));
  const lineHeight = fontSize * 1.4;
  const padding = fontSize * 1.2;
  context.font = `600 ${fontSize}px system-ui, sans-serif`;

  const date = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(new Date(metadata.waktu));
  const location = Number.isFinite(metadata.lat) && Number.isFinite(metadata.lng)
    ? `${metadata.lat.toFixed(6)}, ${metadata.lng.toFixed(6)} (akurasi ±${Math.round(metadata.accuracy)} m)`
    : metadata.statusGps || 'GPS belum mendapatkan sinyal';
  const details = [
    `Nama: ${metadata.nama} | Divisi: ${metadata.bidang || metadata.divisi || 'Pengurus'}`,
    `Waktu pengambilan: ${date} WIB`,
    `Koordinat GPS: ${location}`,
  ].flatMap((line) => wrapText(context, line, width - padding * 2));
  const panelHeight = padding * 2 + lineHeight * (details.length + 1);
  const panelTop = Math.max(0, height - panelHeight);

  context.fillStyle = 'rgba(5, 15, 30, 0.78)';
  context.fillRect(0, panelTop, width, height - panelTop);
  context.textBaseline = 'top';
  context.font = `800 ${fontSize}px system-ui, sans-serif`;
  context.fillStyle = '#7dd3fc';
  context.fillText('LOGBOOK HIMESBANG FEB UNSOED', padding, panelTop + padding / 2);
  context.font = `600 ${fontSize}px system-ui, sans-serif`;
  context.fillStyle = '#ffffff';
  details.forEach((line, index) => {
    context.fillText(line, padding, panelTop + padding / 2 + lineHeight * (index + 1));
  });

  return canvas.toDataURL('image/jpeg', 0.82);
}
