const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 840,
  maxBytes = 320_000
): Promise<string> {
  if (!ACCEPTED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Format gambar tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file terlalu besar (maksimal 10 MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gambar tidak valid atau rusak.'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    const scale = Math.min(maxDimension / width, maxDimension / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.85;
  let output = canvas.toDataURL('image/jpeg', quality);
  while (output.length > maxBytes && quality > 0.4) {
    quality -= 0.1;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  if (output.length > maxBytes) {
    throw new Error('Gambar masih terlalu besar setelah kompresi. Coba gambar dengan resolusi lebih kecil.');
  }

  return output;
}
