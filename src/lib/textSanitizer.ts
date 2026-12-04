/**
 * Membersihkan respons AI Assistant agar tampil sebagai teks profesional
 * yang rapi tanpa simbol Markdown/AI (*, #, -, >, `, ~, _, |).
 */
export function sanitizeAssistantPlainText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw
    // Hapus blok reasoning/think jika ada
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    // Normalisasi line endings
    .replace(/\r\n/g, '\n');

  // Ekstrak isi blok kode ```...``` tanpa menyisakan backtick
  text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, '$1');

  // Ubah tautan Markdown [teks](url) menjadi "teks (url)" atau "teks"
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // Hapus inline code backticks & tilde strikethrough
  text = text.replace(/`([^`]*)`/g, '$1');
  text = text.replace(/~~([^~]*)~~/g, '$1');

  // Hapus bold/italic underscore (_teks_ / __teks__) pada batas kata
  text = text.replace(/(^|[\s(])_{1,3}([^_\n]+?)_{1,3}(?=[\s).,!?:;]|$)/g, '$1$2');

  // Proses baris per baris
  const cleanedLines = text
    .split('\n')
    .map((line) => {
      let current = line;

      // Hapus garis pemisah horizontal Markdown (---, ***, ===, ___)
      if (/^\s*[-_*=]{3,}\s*$/.test(current)) {
        return '';
      }

      // Hapus garis pembatas tabel Markdown (|---|---|)
      if (/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(current)) {
        return '';
      }

      // Bersihkan baris tabel bertanda pipe (| kol 1 | kol 2 |)
      if (/^\s*\|.*\|\s*$/.test(current)) {
        current = current
          .replace(/^\s*\|/, '')
          .replace(/\|\s*$/, '')
          .replace(/\s*\|\s*/g, ', ');
      }

      // Hapus simbol heading (#), blockquote (>), dan bullet list (-, *, +, •, –) di awal baris
      current = current
        .replace(/^\s*>+\s*/g, '')
        .replace(/^\s*#{1,6}\s*/g, '')
        .replace(/^\s*(?:[-–—*+•▪▫◦‣⁃]|>{1,})\s+/g, '');

      // Hapus simbol AI yang tersisa: *, #, `, ~, |, serta > di awal/tengah kalimat
      current = current
        .replace(/[*#`~|]/g, '')
        .replace(/(?:^|\s)[<>]+(?:\s|$)/g, ' ');

      // Ubah pemisah " - " atau " — " di tengah kalimat menjadi ": " atau ", "
      current = current
        .replace(/\s+[-–—]\s+/g, ': ')
        .replace(/\s{2,}/g, ' ')
        .trimEnd();

      return current;
    });

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
