import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  Check,
  Copy,
  Download,
  Loader2,
  Printer,
  Redo2,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { callAIEndpoint, toBusinessPayload, toChannelPayload, toProductPayload } from '../lib/apiClient';
import { getActiveRuntimeAIConfig } from '../lib/aiProviders';
import { createCalendarItem, saveContentItem } from '../services/dataService';
import { exportAsMarkdown, exportAsTxt } from '../lib/exportUtils';

interface RichOutputEditorProps {
  title: string;
  contentType: string;
  platform: string;
  initialText: string;
  structuredData?: Record<string, unknown>;
  hook?: string;
  cta?: string;
  onRegenerate?: () => void;
  regenerating?: boolean;
}

const REWRITE_ACTIONS = [
  { id: 'improve', label: 'Perbagus' },
  { id: 'shorten', label: 'Persingkat' },
  { id: 'expand', label: 'Perpanjang' },
  { id: 'rewrite', label: 'Tulis Ulang' },
  { id: 'more_persuasive', label: 'Lebih Persuasif' },
  { id: 'more_natural', label: 'Lebih Natural' },
  { id: 'more_casual', label: 'Lebih Santai' },
  { id: 'more_professional', label: 'Lebih Profesional' },
  { id: 'add_cta', label: 'Tambah CTA' },
  { id: 'remove_cta', label: 'Hapus CTA' },
];

const PLATFORMS = ['Instagram', 'TikTok', 'Facebook', 'WhatsApp', 'Threads', 'Marketplace'];

export function RichOutputEditor({
  title,
  contentType,
  platform,
  initialText,
  structuredData = {},
  hook = '',
  cta = '',
  onRegenerate,
  regenerating = false,
}: RichOutputEditorProps) {
  const {
    user,
    userProfile,
    selectedBusiness,
    selectedProduct,
    selectedChannel,
    folders,
    notify,
  } = useMarketScale();

  const [text, setText] = useState(initialText);
  const [past, setPast] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);
  const [editTitle, setEditTitle] = useState(title);
  const [copied, setCopied] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [convertTarget, setConvertTarget] = useState('TikTok');

  // Save Modal
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [saving, setSaving] = useState(false);

  // Calendar Modal
  const [calModalOpen, setCalModalOpen] = useState(false);
  const [calDate, setCalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [calTime, setCalTime] = useState('19:00');
  const [calPlatform, setCalPlatform] = useState(platform || 'Instagram');
  const [calSaving, setCalSaving] = useState(false);

  useEffect(() => {
    setText(initialText);
    setEditTitle(title);
    setPast([]);
    setFuture([]);
    setChangeNote('');
    setCalPlatform(platform || 'Instagram');
  }, [initialText, title, platform]);

  const commitText = (next: string) => {
    if (next === text) return;
    setPast((p) => [...p.slice(-24), text]);
    setFuture([]);
    setText(next);
  };

  const handleUndo = () => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [text, ...f]);
    setText(prev);
  };

  const handleRedo = () => {
    if (!future.length) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, text]);
    setText(next);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify('Teks berhasil disalin ke clipboard.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('Gagal menyalin teks.', 'error');
    }
  };

  const handleAIAction = async (action: string, extra?: { targetPlatform?: string }) => {
    if (!text.trim()) return;
    setRewriting(true);
    setChangeNote('');
    try {
      const runtimeConfig = getActiveRuntimeAIConfig(user?.uid, userProfile);
      const res = await callAIEndpoint<{ editedText: string; changeNote: string }>({
        endpoint: '/api/ai/rewrite',
        body: {
          contentText: text,
          action,
          targetPlatform: extra?.targetPlatform,
          business: toBusinessPayload(selectedBusiness),
          product: toProductPayload(selectedProduct),
          channel: toChannelPayload(selectedChannel),
          model: runtimeConfig.model,
        },
        aiConfig: runtimeConfig,
        toolType: 'rewrite',
        platform: extra?.targetPlatform || platform,
        title: `${editTitle} (${action})`,
        inputSummary: `Aksi editor: ${action}`,
        businessId: selectedBusiness?.id,
        productId: selectedProduct?.id,
      });
      commitText(res.result.editedText);
      setChangeNote(res.result.changeNote);
      notify('Konten berhasil diperbarui oleh AI.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyunting konten.', 'error');
    } finally {
      setRewriting(false);
    }
  };

  const handleSaveContent = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await saveContentItem(user.uid, {
        generationId: '',
        folderId: selectedFolderId,
        title: editTitle.trim() || 'Konten Tanpa Judul',
        contentType,
        platform,
        contentText: text,
        structuredData,
      });
      setSaveModalOpen(false);
      notify('Konten tersimpan ke Saved Content.', 'success');
    } catch {
      notify('Gagal menyimpan konten.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCalendar = async () => {
    if (!user) return;
    setCalSaving(true);
    try {
      await createCalendarItem(user.uid, {
        businessId: selectedBusiness?.id || '',
        productId: selectedProduct?.id || '',
        title: editTitle.trim() || 'Konten Terjadwal',
        contentType,
        contentPillar: 'Promotional',
        platform: calPlatform,
        hook: hook || text.split('\n')[0]?.slice(0, 160) || '',
        caption: text,
        script: contentType === 'video-script' ? text : '',
        cta,
        publishDate: calDate,
        publishTime: calTime,
        status: 'draft',
        notes: '',
        campaign: '',
      });
      setCalModalOpen(false);
      notify('Konten ditambahkan ke Content Calendar.', 'success');
    } catch {
      notify('Gagal menambahkan ke kalender.', 'error');
    } finally {
      setCalSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
      {/* Header Toolbar */}
      <div className="px-4 py-3 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2 bg-[#F4F7FA]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            aria-label="Judul konten"
            className="text-sm font-semibold text-[#1B2230] bg-transparent border-b border-transparent focus:border-[#0C7D9B] focus:outline-none truncate min-w-[160px] flex-1"
          />
          <span className="text-xs text-[#5A667A] shrink-0 hidden sm:inline">
            {platform} · {contentType}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!past.length}
            title="Undo"
            className="p-1.5 text-[#5A667A] hover:text-[#1B2230] hover:bg-white rounded-lg border border-transparent hover:border-[#DCE3EC] disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!future.length}
            title="Redo"
            className="p-1.5 text-[#5A667A] hover:text-[#1B2230] hover:bg-white rounded-lg border border-transparent hover:border-[#DCE3EC] disabled:opacity-40"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={regenerating}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1B2230] bg-white border border-[#DCE3EC] hover:bg-slate-50 rounded-lg disabled:opacity-50"
            >
              {regenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#0C7D9B]" />}
              Regenerate
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1B2230] bg-white border border-[#DCE3EC] hover:bg-slate-50 rounded-lg"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Disalin' : 'Salin'}
          </button>

          <button
            type="button"
            onClick={() => setSaveModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
          >
            <Bookmark className="w-3.5 h-3.5" />
            Simpan
          </button>

          <button
            type="button"
            onClick={() => setCalModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Jadwalkan
          </button>
        </div>
      </div>

      {/* Inline Textarea Editor */}
      <div className="p-4">
        <textarea
          rows={11}
          value={text}
          onChange={(e) => commitText(e.target.value)}
          className="w-full text-sm text-[#1B2230] leading-relaxed bg-white border border-[#DCE3EC] rounded-lg p-3.5 focus:outline-none focus:border-[#0C7D9B] resize-y"
        />
        {changeNote && (
          <p className="mt-2 text-xs text-[#059669] font-medium">
            Pembaruan AI: {changeNote}
          </p>
        )}
      </div>

      {/* AI Rewrite Controls + Export */}
      <div className="px-4 pb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#5A667A] mr-1">Sempurnakan dengan AI:</span>
          {REWRITE_ACTIONS.map((act) => (
            <button
              key={act.id}
              type="button"
              disabled={rewriting}
              onClick={() => handleAIAction(act.id)}
              className="px-2.5 py-1 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] hover:bg-[#E6F6FA] hover:text-[#09647D] border border-[#DCE3EC] rounded-lg transition-colors disabled:opacity-50"
            >
              {act.label}
            </button>
          ))}
        </div>

        <div className="pt-2 border-t border-[#DCE3EC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#5A667A]">Konversi ke platform:</span>
            <select
              value={convertTarget}
              onChange={(e) => setConvertTarget(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            >
              {PLATFORMS.map((pl) => (
                <option key={pl} value={pl}>
                  {pl}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={rewriting}
              onClick={() => handleAIAction('convert_platform', { targetPlatform: convertTarget })}
              className="px-2.5 py-1 text-xs font-medium text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors disabled:opacity-50"
            >
              {rewriting ? 'Memproses...' : 'Konversi'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportAsTxt(editTitle, editTitle, text)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              TXT
            </button>
            <button
              type="button"
              onClick={() => exportAsMarkdown(editTitle, editTitle, text)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
          </div>
        </div>
      </div>

      {/* Save Modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1B2230]">Simpan ke Saved Content</h3>
              <button type="button" onClick={() => setSaveModalOpen(false)} className="text-[#5A667A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Judul Konten</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Pilih Folder (Opsional)</label>
                <select
                  value={selectedFolderId}
                  onChange={(e) => setSelectedFolderId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white focus:outline-none focus:border-[#0C7D9B]"
                >
                  <option value="">Tanpa Folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#5A667A]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveContent}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Konten'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Calendar Modal */}
      {calModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1B2230]">Jadwalkan ke Content Calendar</h3>
              <button type="button" onClick={() => setCalModalOpen(false)} className="text-[#5A667A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Judul Jadwal</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Tanggal Tayang</label>
                  <input
                    type="date"
                    value={calDate}
                    onChange={(e) => setCalDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Jam</label>
                  <input
                    type="time"
                    value={calTime}
                    onChange={(e) => setCalTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Platform</label>
                <select
                  value={calPlatform}
                  onChange={(e) => setCalPlatform(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                >
                  {PLATFORMS.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCalModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#5A667A]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={calSaving}
                onClick={handleAddCalendar}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-60"
              >
                {calSaving ? 'Menambahkan...' : 'Masukkan Kalender'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
