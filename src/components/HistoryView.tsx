import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Copy,
  ExternalLink,
  History as HistoryIcon,
  Search,
  Trash2,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { deleteGeneration, saveContentItem } from '../services/dataService';
import { formatTimestampId } from '../lib/exportUtils';
import { ContentGeneration, StudioToolId } from '../types/marketscale';

const TOOL_LABELS: Record<string, string> = {
  ideas: 'Ide Konten',
  'content-plan': 'Rencana 30 Hari',
  caption: 'Caption Generator',
  hooks: 'Hook 3 Detik',
  'video-script': 'Script Video',
  'headline-cta': 'Headline & CTA',
  promo: 'Promo Generator',
  'design-brief': 'Poster Brief',
  rewrite: 'Penyuntingan AI',
  assistant: 'AI Assistant',
};

function extractReadableText(gen: ContentGeneration): string {
  const d = gen.outputData;
  if (!d) return '';
  if (typeof d.fullCaption === 'string') return d.fullCaption;
  if (typeof d.editedText === 'string') return d.editedText;
  if (typeof d.reply === 'string') return d.reply;
  if (typeof d.promoCopy === 'string') return `${d.promoName}\n\n${d.promoCopy}\n\n${d.caption || ''}`;
  if (typeof d.imageGenerationPrompt === 'string') return `${d.designConcept}\n\nPrompt: ${d.imageGenerationPrompt}`;
  if (typeof d.fullVoiceover === 'string') return d.fullVoiceover;
  if (Array.isArray(d.ideas)) {
    return (d.ideas as Array<{ title?: string; hook?: string }>)
      .map((i, idx) => `${idx + 1}. ${i.title || ''}\nHook: ${i.hook || ''}`)
      .join('\n\n');
  }
  if (Array.isArray(d.hooks)) {
    return (d.hooks as Array<{ hookLine?: string }>).map((h, idx) => `${idx + 1}. ${h.hookLine || ''}`).join('\n');
  }
  return JSON.stringify(d, null, 2);
}

export function HistoryView() {
  const { user, generations, openStudioWithTool, notify } = useMarketScale();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterTool, setFilterTool] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'success' | 'failed'>('all');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return generations.filter((g) => {
      if (filterTool !== 'all' && g.toolType !== filterTool) return false;
      if (filterStatus !== 'all' && g.status !== filterStatus) return false;
      if (q) {
        const hay = `${g.title} ${g.inputSummary} ${g.platform} ${extractReadableText(g)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [generations, searchTerm, filterTool, filterStatus]);

  const handleReopen = (gen: ContentGeneration) => {
    const validStudioTools: Set<string> = new Set([
      'ideas',
      'content-plan',
      'caption',
      'hooks',
      'video-script',
      'headline-cta',
      'promo',
      'design-brief',
    ]);
    if (validStudioTools.has(gen.toolType)) {
      openStudioWithTool(gen.toolType as StudioToolId, {
        platform: gen.platform,
        reopenData: gen.outputData,
      });
      notify('Hasil generasi sebelumnya dibuka kembali di AI Studio.', 'info');
    } else {
      const txt = extractReadableText(gen);
      navigator.clipboard.writeText(txt);
      notify('Teks hasil generasi disalin ke clipboard.', 'success');
    }
  };

  const handleSave = async (gen: ContentGeneration) => {
    if (!user) return;
    try {
      await saveContentItem(user.uid, {
        generationId: gen.id,
        folderId: '',
        title: gen.title,
        contentType: gen.toolType,
        platform: gen.platform,
        contentText: extractReadableText(gen),
        structuredData: gen.outputData,
      });
      notify('Disimpan ke Saved Content.', 'success');
    } catch {
      notify('Gagal menyimpan konten.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteGeneration(user.uid, id);
      notify('Riwayat dihapus.', 'info');
    } catch {
      notify('Gagal menghapus riwayat.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#1B2230]">Riwayat Generasi AI</h1>
        <p className="text-sm text-[#5A667A] mt-0.5">
          Buka kembali hasil generasi sebelumnya tanpa harus mengulang proses generate.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#5A667A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari judul atau isi hasil..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
          />
        </div>

        <select
          value={filterTool}
          onChange={(e) => setFilterTool(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
        >
          <option value="all">Semua Tool</option>
          {Object.entries(TOOL_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | 'success' | 'failed')}
          className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
        >
          <option value="all">Semua Status</option>
          <option value="success">Berhasil</option>
          <option value="failed">Gagal</option>
        </select>
      </div>

      {generations.length === 0 ? (
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center mx-auto">
            <HistoryIcon className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-[#1B2230]">Belum Ada Riwayat Generasi</h2>
          <p className="text-sm text-[#5A667A] max-w-md mx-auto">
            Setiap konten yang Anda buat di AI Content Studio akan tercatat otomatis di sini.
          </p>
          <button
            type="button"
            onClick={() => openStudioWithTool('caption')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
          >
            Buka AI Content Studio
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE3EC] rounded-xl divide-y divide-[#DCE3EC]">
          {filtered.map((gen) => {
            const preview = extractReadableText(gen);
            return (
              <div
                key={gen.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F4F7FA]/60"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <p className="text-xs text-[#5A667A] tabular-nums">
                    {TOOL_LABELS[gen.toolType] || gen.toolType} · {gen.platform || 'Umum'} · {gen.model} ·{' '}
                    {formatTimestampId(gen.createdAt)} ·{' '}
                    <span className={gen.status === 'success' ? 'text-[#059669] font-medium' : 'text-red-600 font-medium'}>
                      {gen.status === 'success' ? 'Berhasil' : 'Gagal'}
                    </span>
                  </p>
                  <h3 className="text-sm font-semibold text-[#1B2230]">{gen.title}</h3>
                  <p className="text-xs text-[#5A667A] line-clamp-2">{preview}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {gen.status === 'success' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleReopen(gen)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka Kembali
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(preview);
                          notify('Hasil disalin.', 'success');
                        }}
                        className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                        title="Salin"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSave(gen)}
                        className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                        title="Simpan ke Saved Content"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(gen.id)}
                    className="p-1.5 text-[#5A667A] hover:text-red-600 border border-[#DCE3EC] rounded-lg"
                    title="Hapus riwayat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
