export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportAsTxt(filename: string, title: string, content: string) {
  const safeName = filename.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'creatorscale_export';
  const body = `${title}\n${'='.repeat(Math.min(title.length, 60))}\n\n${content}\n\n— Diekspor dari CreatorScale`;
  downloadTextFile(`${safeName}.txt`, body, 'text/plain;charset=utf-8');
}

export function exportAsMarkdown(filename: string, title: string, content: string) {
  const safeName = filename.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'creatorscale_export';
  const body = `# ${title}\n\n${content}\n\n---\n*Diekspor dari CreatorScale*`;
  downloadTextFile(`${safeName}.md`, body, 'text/markdown;charset=utf-8');
}

export function exportCalendarAsCsv(
  rows: Array<{
    publishDate: string;
    publishTime: string;
    title: string;
    platform: string;
    contentType: string;
    contentPillar: string;
    status: string;
    hook: string;
    caption: string;
    cta: string;
    campaign: string;
  }>
) {
  const headers = [
    'Tanggal',
    'Jam',
    'Judul',
    'Platform',
    'Tipe Konten',
    'Content Pillar',
    'Status',
    'Hook',
    'Caption',
    'CTA',
    'Campaign',
  ];
  const escape = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.publishDate,
        r.publishTime,
        r.title,
        r.platform,
        r.contentType,
        r.contentPillar,
        r.status,
        r.hook,
        r.caption,
        r.cta,
        r.campaign,
      ]
        .map(escape)
        .join(',')
    ),
  ];
  downloadTextFile(`creatorscale_calendar_${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
}

export function formatIDR(amount?: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount) || amount <= 0) return 'Rp0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatTimestampId(ts: unknown): string {
  if (!ts) return '-';
  let date: Date | null = null;
  if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    date = new Date(ts);
  }
  if (!date || Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function timestampToDate(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}
