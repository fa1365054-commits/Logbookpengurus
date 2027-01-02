export const DEFAULT_COMPRESSION_OPTIONS = {
  maxWidth: 1280,
  quality: 0.72,
  fallbackQuality: 0.55,
  maxSizeBytes: 350 * 1024,
};

function toJpgFileName(name = 'foto') {
  const base = String(name || 'foto').trim().replace(/\.[^.]+$/, '') || 'foto';
  return `${base}.jpg`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar tidak dapat diproses untuk kompresi.'));
    img.src = src;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    if (!canvas.toBlob) {
      reject(new Error('Browser tidak mendukung kompresi canvas toBlob.'));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal membuat file gambar hasil kompresi.'));
    }, type, quality);
  });
}

function toJpgFile(blob, originalName) {
  const fileName = toJpgFileName(originalName);
  if (typeof File === 'function') {
    return new File([blob], fileName, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  }
  return Object.assign(blob, { name: fileName });
}

export async function compressProfileImage(file) {
  if (!file || !String(file.type || '').toLowerCase().startsWith('image/')) {
    throw new Error('Pilih file gambar untuk foto profil.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('Ukuran gambar tidak valid.');

    const side = Math.min(sourceWidth, sourceHeight);
    const targetSide = Math.min(400, side);
    const sourceX = (sourceWidth - side) / 2;
    const sourceY = (sourceHeight - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = targetSide;
    canvas.height = targetSide;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Browser tidak dapat memproses gambar profil.');

    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, targetSide, targetSide);
    context.drawImage(image, sourceX, sourceY, side, side, 0, 0, targetSide, targetSide);

    let resultBlob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
    for (const quality of [0.72, 0.64, 0.56]) {
      if (resultBlob.size <= 80 * 1024) break;
      const smallerBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
      if (smallerBlob.size < resultBlob.size) resultBlob = smallerBlob;
    }
    if (resultBlob.size > 80 * 1024) {
      throw new Error('Ukuran foto masih terlalu besar. Pilih gambar lain.');
    }
    return toJpgFile(resultBlob, file.name || 'foto-profil.jpg');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatFileSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function estimateDataUrlBytes(dataUrl) {
  if (typeof dataUrl !== 'string') return 0;
  const base64 = dataUrl.split(',')[1] || '';
  const padding = (base64.match(/=+$/) || [''])[0].length;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('File tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Mengompres file gambar di sisi klien menggunakan HTML5 Canvas.
 * Jika file bukan gambar (misalnya PDF), file asli dikembalikan tanpa diubah.
 */
export async function compressImage(file, options = {}) {
  if (!file || typeof file !== 'object') return file;
  const mimeType = String(file.type || '').toLowerCase();
  if (!mimeType.startsWith('image/')) {
    return file;
  }

  const {
    maxWidth,
    quality,
    fallbackQuality,
    maxSizeBytes,
  } = { ...DEFAULT_COMPRESSION_OPTIONS, ...options };

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    if (!naturalWidth || !naturalHeight) return file;

    const shouldResize = naturalWidth > maxWidth;
    const targetWidth = shouldResize ? maxWidth : naturalWidth;
    const targetHeight = shouldResize
      ? Math.max(1, Math.round((naturalHeight * maxWidth) / naturalWidth))
      : naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    if (!context) return file;

    // Isi latar putih agar gambar PNG transparan tidak menjadi hitam pada JPEG.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.drawImage(img, 0, 0, targetWidth, targetHeight);

    let resultBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (resultBlob.size > maxSizeBytes && fallbackQuality < quality) {
      const lowerBlob = await canvasToBlob(canvas, 'image/jpeg', fallbackQuality);
      if (lowerBlob.size < resultBlob.size) {
        resultBlob = lowerBlob;
      }
    }

    return toJpgFile(resultBlob, file.name || 'foto.jpg');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Mengompres DataURL gambar (misalnya hasil tangkapan kamera canvas)
 * melalui `compressImage` dan mengembalikan File, DataURL, serta ukurannya.
 */
export async function compressDataUrl(dataUrl, fileName = 'capture.jpg', options = {}) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const inputFile = typeof File === 'function'
    ? new File([blob], toJpgFileName(fileName), { type: blob.type || 'image/jpeg' })
    : Object.assign(blob, { name: toJpgFileName(fileName) });
  const compressedFile = await compressImage(inputFile, options);
  const compressedDataUrl = await readFileAsDataUrl(compressedFile);
  return {
    file: compressedFile,
    dataUrl: compressedDataUrl,
    sizeBytes: compressedFile.size || estimateDataUrlBytes(compressedDataUrl),
  };
}
