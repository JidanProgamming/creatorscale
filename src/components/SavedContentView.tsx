import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  Copy,
  Download,
  Edit3,
  Folder,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import {
  createCalendarItem,
  createFolder,
  deleteFolder,
  deleteSavedContent,
  saveContentItem,
  updateSavedContent,
} from '../services/dataService';
import { exportAsMarkdown, exportAsTxt, formatTimestampId } from '../lib/exportUtils';
import { SavedContent } from '../types/marketscale';

const FOLDER_COLORS = ['#0C7D9B', '#059669', '#F59E0B', '#EC4899', '#0EA5E9'];

export function SavedContentView() {
  const {
    user,
    folders,
    savedContents,
    selectedBusiness,
    selectedProduct,
    openStudioWithTool,
    notify,
  } = useMarketScale();

  const [selectedFolderId, setSelectedFolderId] = useState<'all' | string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'title'>('newest');

  // Create Folder Modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#0C7D9B');

  // Edit Saved Content Modal
  const [editingItem, setEditingItem] = useState<SavedContent | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFolderId, setEditFolderId] = useState('');
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = savedContents.filter((item) => {
      if (selectedFolderId !== 'all' && item.folderId !== selectedFolderId) return false;
      if (filterType !== 'all' && item.contentType !== filterType) return false;
      if (q) {
        const hay = `${item.title} ${item.contentText} ${item.platform}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [savedContents, selectedFolderId, filterType, searchTerm, sortBy]);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newFolderName.trim()) return;
    try {
      await createFolder(user.uid, newFolderName.trim(), newFolderColor);
      setNewFolderName('');
      setFolderModalOpen(false);
      notify('Folder baru dibuat.', 'success');
    } catch {
      notify('Gagal membuat folder.', 'error');
    }
  };

  const openEditor = (item: SavedContent) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditFolderId(item.folderId || '');
    setEditText(item.contentText);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingItem) return;
    setSavingEdit(true);
    try {
      await updateSavedContent(user.uid, editingItem.id, {
        title: editTitle.trim() || editingItem.title,
        folderId: editFolderId,
        contentText: editText,
      });
      setEditingItem(null);
      notify('Perubahan konten disimpan.', 'success');
    } catch {
      notify('Gagal menyimpan perubahan.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDuplicate = async (item: SavedContent) => {
    if (!user) return;
    try {
      await saveContentItem(user.uid, {
        generationId: item.generationId,
        folderId: item.folderId,
        title: `${item.title} (Salinan)`,
        contentType: item.contentType,
        platform: item.platform,
        contentText: item.contentText,
        structuredData: item.structuredData,
      });
      notify('Konten diduplikasi.', 'success');
    } catch {
      notify('Gagal menduplikasi konten.', 'error');
    }
  };

  const handleAddToCalendar = async (item: SavedContent) => {
    if (!user) return;
    try {
      await createCalendarItem(user.uid, {
        businessId: selectedBusiness?.id || '',
        productId: selectedProduct?.id || '',
        title: item.title,
        contentType: item.contentType,
        contentPillar: 'Promotional',
        platform: item.platform || 'Instagram',
        hook: item.contentText.split('\n')[0]?.slice(0, 160) || '',
        caption: item.contentText,
        script: item.contentType === 'video-script' ? item.contentText : '',
        cta: '',
        publishDate: new Date().toISOString().slice(0, 10),
        publishTime: '19:00',
        status: 'draft',
        notes: 'Dari Saved Content',
        campaign: '',
      });
      notify('Konten ditambahkan ke Content Calendar.', 'success');
    } catch {
      notify('Gagal menambahkan ke kalender.', 'error');
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!user) return;
    try {
      await deleteSavedContent(user.uid, id);
      notify('Konten dihapus.', 'info');
    } catch {
      notify('Gagal menghapus konten.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1B2230]">Saved Content</h1>
          <p className="text-sm text-[#5A667A] mt-0.5">
            Kelola, kelompokkan dalam folder kampanye, sunting, dan ekspor konten terbaik Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFolderModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B2230] bg-white border border-[#DCE3EC] hover:bg-slate-50 rounded-lg self-start sm:self-auto"
        >
          <FolderPlus className="w-4 h-4 text-[#0C7D9B]" />
          Folder Baru
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Folder Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-[#DCE3EC] rounded-xl p-3 space-y-1">
          <button
            type="button"
            onClick={() => setSelectedFolderId('all')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
              selectedFolderId === 'all' ? 'bg-[#E6F6FA] text-[#09647D]' : 'text-[#5A667A] hover:bg-[#F4F7FA]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Bookmark className="w-3.5 h-3.5" />
              Semua Konten
            </span>
            <span className="tabular-nums">{savedContents.length}</span>
          </button>

          {folders.map((folder) => {
            const count = savedContents.filter((s) => s.folderId === folder.id).length;
            const active = selectedFolderId === folder.id;
            return (
              <div
                key={folder.id}
                className={`group flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  active ? 'bg-[#E6F6FA] text-[#09647D]' : 'text-[#5A667A] hover:bg-[#F4F7FA]'
                }`}
                onClick={() => setSelectedFolderId(folder.id)}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                  <span className="truncate">{folder.name}</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="tabular-nums">{count}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (user) {
                        void deleteFolder(user.uid, folder.id);
                      }
                      if (selectedFolderId === folder.id) setSelectedFolderId('all');
                    }}
                    className="hidden group-hover:inline text-[#5A667A] hover:text-red-600"
                    title="Hapus folder"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </aside>

        {/* Saved Items Main Area */}
        <div className="lg:col-span-9 space-y-4">
          {/* Search & Filters */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-3.5 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#5A667A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari konten tersimpan..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
              />
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
            >
              <option value="all">Semua Tipe</option>
              <option value="caption">Caption</option>
              <option value="ideas">Ide Konten</option>
              <option value="hooks">Hook Video</option>
              <option value="video-script">Script Video</option>
              <option value="headline-cta">Headline & CTA</option>
              <option value="promo">Promo</option>
              <option value="design-brief">Poster Brief</option>
              <option value="assistant">AI Assistant</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'title')}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
            >
              <option value="newest">Terbaru</option>
              <option value="title">Judul A-Z</option>
            </select>
          </div>

          {savedContents.length === 0 ? (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center mx-auto">
                <Bookmark className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1B2230]">Konten favoritmu akan muncul di sini.</h2>
              <p className="text-sm text-[#5A667A] max-w-md mx-auto">
                Simpan caption, skrip video, atau ide terbaik dari AI Content Studio agar mudah digunakan ulang.
              </p>
              <button
                type="button"
                onClick={() => openStudioWithTool('caption')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Mulai Buat Konten
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white border border-[#DCE3EC] rounded-xl p-8 text-center text-xs text-[#5A667A]">
              Tidak ada konten tersimpan yang cocok dengan filter Anda.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => {
                const folder = folders.find((f) => f.id === item.folderId);
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-[#DCE3EC] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <p className="text-xs text-[#5A667A] tabular-nums">
                        {item.contentType} · {item.platform || 'Umum'}
                        {folder ? ` · ${folder.name}` : ''} · {formatTimestampId(item.updatedAt)}
                      </p>
                      <h3 className="text-sm font-bold text-[#1B2230]">{item.title}</h3>
                      <p className="text-xs text-[#5A667A] whitespace-pre-line line-clamp-4 leading-relaxed">
                        {item.contentText}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditor(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] hover:bg-slate-100 rounded-lg"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(item.contentText);
                            notify('Teks disalin.', 'success');
                          }}
                          className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                          title="Salin"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddToCalendar(item)}
                          className="p-1.5 text-[#5A667A] hover:text-[#09647D] border border-[#DCE3EC] rounded-lg"
                          title="Masukkan ke kalender"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => exportAsTxt(item.title, item.title, item.contentText)}
                          className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                          title="Unduh TXT"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(item)}
                          className="text-xs text-[#5A667A] hover:text-[#1B2230] px-2 py-1"
                        >
                          Duplikat
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          className="p-1.5 text-[#5A667A] hover:text-red-600 rounded-lg"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Folder Modal */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFolder}
            className="bg-white border border-[#DCE3EC] rounded-xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1B2230]">Buat Folder Konten</h3>
              <button type="button" onClick={() => setFolderModalOpen(false)} className="text-[#5A667A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Folder</label>
              <input
                type="text"
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Contoh: Promo Ramadan / Konten TikTok"
                className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1B2230] mb-1.5">Warna Ikon</label>
              <div className="flex gap-2">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewFolderColor(c)}
                    className={`w-6 h-6 rounded-full border-2 ${
                      newFolderColor === c ? 'border-[#1B2230]' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="px-3 py-1.5 text-xs text-[#5A667A]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
              >
                Buat Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Saved Content Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white border border-[#DCE3EC] rounded-xl max-w-2xl w-full overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#DCE3EC] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1B2230]">Sunting Konten Tersimpan</h3>
              <button type="button" onClick={() => setEditingItem(null)} className="text-[#5A667A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Judul</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Folder</label>
                  <select
                    value={editFolderId}
                    onChange={(e) => setEditFolderId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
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
              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Isi Konten</label>
                <textarea
                  rows={10}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg leading-relaxed"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => exportAsTxt(editTitle, editTitle, editText)}
                  className="px-2.5 py-1.5 text-xs border border-[#DCE3EC] rounded-lg text-[#5A667A] hover:text-[#1B2230]"
                >
                  Unduh TXT
                </button>
                <button
                  type="button"
                  onClick={() => exportAsMarkdown(editTitle, editTitle, editText)}
                  className="px-2.5 py-1.5 text-xs border border-[#DCE3EC] rounded-lg text-[#5A667A] hover:text-[#1B2230]"
                >
                  Unduh MD
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-xs font-medium text-[#5A667A]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-60"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
