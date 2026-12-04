import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import {
  createCalendarItem,
  deleteCalendarItem,
  updateCalendarItem,
} from '../services/dataService';
import { exportCalendarAsCsv } from '../lib/exportUtils';
import { CalendarItem, CalendarStatus } from '../types/marketscale';

const STATUS_OPTIONS: Array<{ id: CalendarStatus; label: string; colorClass: string }> = [
  { id: 'idea', label: 'Idea', colorClass: 'text-slate-600' },
  { id: 'draft', label: 'Draft', colorClass: 'text-amber-700' },
  { id: 'ready', label: 'Ready', colorClass: 'text-[#09647D]' },
  { id: 'scheduled', label: 'Scheduled', colorClass: 'text-blue-700' },
  { id: 'published', label: 'Published', colorClass: 'text-[#059669]' },
];

const PLATFORMS = ['Instagram', 'TikTok', 'WhatsApp', 'Facebook', 'Threads', 'Marketplace'];
const PILLARS = ['Educational', 'Promotional', 'Entertainment', 'Storytelling', 'Product Showcase', 'Engagement'];

function getDaysInMonthMatrix(year: number, month: number): string[] {
  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: string[] = [];

  for (let i = 0; i < startWeekday; i++) {
    const d = new Date(year, month, 1 - (startWeekday - i));
    cells.push(d.toISOString().slice(0, 10));
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    cells.push(d.toISOString().slice(0, 10));
  }
  while (cells.length % 7 !== 0) {
    const last = new Date(cells[cells.length - 1]);
    last.setDate(last.getDate() + 1);
    cells.push(last.toISOString().slice(0, 10));
  }
  return cells;
}

export function ContentCalendarView() {
  const { user, businesses, products, calendarItems, selectedBusiness, selectedProduct, openStudioWithTool, notify } =
    useMarketScale();

  const [viewMode, setViewMode] = useState<'monthly' | 'weekly' | 'list'>('monthly');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPlatform, setFilterPlatform] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterPillar, setFilterPillar] = useState('all');
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CalendarItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    businessId: '',
    productId: '',
    title: '',
    contentType: 'Feed / Reels',
    contentPillar: 'Promotional',
    platform: 'Instagram',
    hook: '',
    caption: '',
    script: '',
    cta: '',
    publishDate: new Date().toISOString().slice(0, 10),
    publishTime: '19:00',
    status: 'draft' as CalendarStatus,
    notes: '',
    campaign: '',
  });

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return calendarItems.filter((item) => {
      if (filterPlatform !== 'all' && item.platform !== filterPlatform) return false;
      if (filterStatus !== 'all' && item.status !== filterStatus) return false;
      if (filterPillar !== 'all' && item.contentPillar !== filterPillar) return false;
      if (q) {
        const hay = `${item.title} ${item.caption} ${item.hook} ${item.campaign}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [calendarItems, searchTerm, filterPlatform, filterStatus, filterPillar]);

  const monthYear = cursorDate.getFullYear();
  const monthIdx = cursorDate.getMonth();
  const monthCells = useMemo(() => getDaysInMonthMatrix(monthYear, monthIdx), [monthYear, monthIdx]);

  const weekDates = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(cursorDate.getDate() - cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [cursorDate]);

  const monthTitle = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(cursorDate);

  const openNewModal = (dateStr?: string) => {
    setEditingItem(null);
    setForm({
      businessId: selectedBusiness?.id || '',
      productId: selectedProduct?.id || '',
      title: '',
      contentType: 'Post',
      contentPillar: 'Promotional',
      platform: selectedBusiness?.primaryPlatform || 'Instagram',
      hook: '',
      caption: '',
      script: '',
      cta: '',
      publishDate: dateStr || new Date().toISOString().slice(0, 10),
      publishTime: '19:00',
      status: 'draft',
      notes: '',
      campaign: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: CalendarItem) => {
    setEditingItem(item);
    setForm({
      businessId: item.businessId || '',
      productId: item.productId || '',
      title: item.title,
      contentType: item.contentType,
      contentPillar: item.contentPillar || 'Promotional',
      platform: item.platform,
      hook: item.hook || '',
      caption: item.caption || '',
      script: item.script || '',
      cta: item.cta || '',
      publishDate: item.publishDate,
      publishTime: item.publishTime || '19:00',
      status: item.status,
      notes: item.notes || '',
      campaign: item.campaign || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.title.trim()) {
      notify('Judul konten wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingItem) {
        await updateCalendarItem(user.uid, editingItem.id, form);
        notify('Jadwal konten diperbarui.', 'success');
      } else {
        await createCalendarItem(user.uid, form);
        notify('Konten ditambahkan ke kalender.', 'success');
      }
      setModalOpen(false);
    } catch {
      notify('Gagal menyimpan jadwal konten.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (item: CalendarItem) => {
    if (!user) return;
    try {
      await createCalendarItem(user.uid, {
        businessId: item.businessId,
        productId: item.productId,
        title: `${item.title} (Salinan)`,
        contentType: item.contentType,
        contentPillar: item.contentPillar,
        platform: item.platform,
        hook: item.hook,
        caption: item.caption,
        script: item.script,
        cta: item.cta,
        publishDate: item.publishDate,
        publishTime: item.publishTime,
        status: 'draft',
        notes: item.notes,
        campaign: item.campaign,
      });
      notify('Jadwal diduplikasi sebagai Draft.', 'success');
    } catch {
      notify('Gagal menduplikasi jadwal.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteCalendarItem(user.uid, id);
      notify('Jadwal dihapus.', 'info');
    } catch {
      notify('Gagal menghapus jadwal.', 'error');
    }
  };

  const handleDropOnDate = async (targetDate: string) => {
    if (!user || !draggedId) return;
    const item = calendarItems.find((c) => c.id === draggedId);
    setDraggedId(null);
    if (!item || item.publishDate === targetDate) return;
    if (item.status === 'published') {
      notify('Konten berstatus Published terkunci. Duplikat ke Draft untuk menjadwalkan ulang.', 'info');
      return;
    }
    try {
      await updateCalendarItem(user.uid, item.id, { publishDate: targetDate });
      notify(`Dipindahkan ke tanggal ${targetDate}.`, 'success');
    } catch {
      notify('Gagal memindahkan tanggal konten.', 'error');
    }
  };

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === 'weekly') {
      next.setDate(cursorDate.getDate() + dir * 7);
    } else {
      next.setMonth(cursorDate.getMonth() + dir);
    }
    setCursorDate(next);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1B2230]">Content Calendar</h1>
          <p className="text-sm text-[#5A667A] mt-0.5">
            Rencanakan, geser jadwal, dan pantau status seluruh konten pemasaran Anda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE3EC] rounded-lg">
            {(
              [
                ['monthly', 'Bulanan'],
                ['weekly', 'Mingguan'],
                ['list', 'Daftar'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === id ? 'bg-[#E6F6FA] text-[#09647D]' : 'text-[#5A667A] hover:text-[#1B2230]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => exportCalendarAsCsv(filteredItems)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1B2230] bg-white border border-[#DCE3EC] hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>

          <button
            type="button"
            onClick={() => openStudioWithTool('content-plan')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#09647D] bg-[#E6F6FA] hover:bg-[#0C7D9B] hover:text-white rounded-lg transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Rencana 30 Hari AI
          </button>

          <button
            type="button"
            onClick={() => openNewModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Tambah Jadwal
          </button>
        </div>
      </div>

      {/* Filters & Navigation */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Periode sebelumnya"
            className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold text-[#1B2230] min-w-[140px] text-center capitalize">
            {monthTitle}
          </span>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Periode berikutnya"
            className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="px-2.5 py-1 text-xs font-medium text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
          >
            Hari Ini
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5A667A] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari judul atau campaign..."
              className="pl-8 pr-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B]"
            />
          </div>
          <select
            value={filterPlatform}
            onChange={(e) => setFilterPlatform(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
          >
            <option value="all">Semua Platform</option>
            {PLATFORMS.map((pl) => (
              <option key={pl} value={pl}>
                {pl}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
          >
            <option value="all">Semua Status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>
          <select
            value={filterPillar}
            onChange={(e) => setFilterPillar(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg"
          >
            <option value="all">Semua Pilar</option>
            {PILLARS.map((pi) => (
              <option key={pi} value={pi}>
                {pi}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Empty State */}
      {calendarItems.length === 0 ? (
        <div className="bg-white border border-[#DCE3EC] rounded-xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-[#E6F6FA] text-[#0C7D9B] flex items-center justify-center mx-auto">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-[#1B2230]">Belum ada konten yang dijadwalkan.</h2>
          <p className="text-sm text-[#5A667A] max-w-md mx-auto">
            Tambahkan konten secara manual atau buat rencana 30 hari otomatis menggunakan AI Content Studio.
          </p>
          <div className="flex justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => openNewModal()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
            >
              Buat Konten Pertama
            </button>
          </div>
        </div>
      ) : viewMode === 'monthly' ? (
        <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#DCE3EC] bg-[#F4F7FA] text-center py-2 text-xs font-semibold text-[#5A667A]">
            {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[#DCE3EC]">
            {monthCells.map((dateStr) => {
              const inCurrentMonth = Number(dateStr.slice(5, 7)) - 1 === monthIdx;
              const dayItems = filteredItems.filter((c) => c.publishDate === dateStr);
              return (
                <div
                  key={dateStr}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnDate(dateStr)}
                  className={`min-h-[118px] p-2 flex flex-col gap-1.5 ${
                    inCurrentMonth ? 'bg-white' : 'bg-[#F4F7FA]/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        inCurrentMonth ? 'text-[#1B2230] font-medium' : 'text-[#5A667A]'
                      }`}
                    >
                      {Number(dateStr.slice(8, 10))}
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewModal(dateStr)}
                      title={`Tambah jadwal ${dateStr}`}
                      className="text-[#5A667A] hover:text-[#0C7D9B] p-0.5 rounded"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {dayItems.map((item) => {
                      const stObj = STATUS_OPTIONS.find((s) => s.id === item.status);
                      return (
                        <div
                          key={item.id}
                          draggable={item.status !== 'published'}
                          onDragStart={() => setDraggedId(item.id)}
                          onClick={() => openEditModal(item)}
                          className="p-1.5 rounded-lg border border-[#DCE3EC] bg-[#F4F7FA] hover:border-[#0C7D9B] cursor-pointer text-left space-y-0.5"
                        >
                          <p className="text-[11px] font-semibold text-[#1B2230] truncate">{item.title}</p>
                          <p className={`text-[10px] truncate ${stObj?.colorClass || 'text-[#5A667A]'}`}>
                            {item.platform} · {stObj?.label || item.status}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === 'weekly' ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((dateStr) => {
            const dayItems = filteredItems.filter((c) => c.publishDate === dateStr);
            return (
              <div
                key={dateStr}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnDate(dateStr)}
                className="bg-white border border-[#DCE3EC] rounded-xl p-3 space-y-2.5 min-h-[260px]"
              >
                <div className="flex items-center justify-between border-b border-[#DCE3EC] pb-2">
                  <span className="text-xs font-mono font-semibold text-[#1B2230] tabular-nums">{dateStr}</span>
                  <button
                    type="button"
                    onClick={() => openNewModal(dateStr)}
                    className="p-1 text-[#5A667A] hover:text-[#0C7D9B]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-2">
                  {dayItems.map((item) => (
                    <div
                      key={item.id}
                      draggable={item.status !== 'published'}
                      onDragStart={() => setDraggedId(item.id)}
                      onClick={() => openEditModal(item)}
                      className="p-2.5 rounded-lg border border-[#DCE3EC] bg-[#F4F7FA] hover:border-[#0C7D9B] cursor-pointer space-y-1"
                    >
                      <p className="text-[10px] text-[#5A667A] tabular-nums">
                        {item.publishTime} · {item.platform}
                      </p>
                      <p className="text-xs font-semibold text-[#1B2230]">{item.title}</p>
                      <p className="text-[11px] text-[#0C7D9B] capitalize">{item.status}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
          <div className="divide-y divide-[#DCE3EC]">
            {filteredItems.map((item) => {
              const stObj = STATUS_OPTIONS.find((s) => s.id === item.status);
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F4F7FA]"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-mono text-[#5A667A] tabular-nums">
                      {item.publishDate} {item.publishTime} · {item.platform} · {item.contentPillar || item.contentType} ·{' '}
                      <span className={`font-semibold ${stObj?.colorClass}`}>{stObj?.label}</span>
                    </p>
                    <h3 className="text-sm font-semibold text-[#1B2230]">{item.title}</h3>
                    {item.caption && <p className="text-xs text-[#5A667A] line-clamp-1">{item.caption}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                      title="Edit jadwal"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(item)}
                      className="p-1.5 text-[#5A667A] hover:text-[#1B2230] border border-[#DCE3EC] rounded-lg"
                      title="Duplikat ke Draft"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-[#5A667A] hover:text-red-600 border border-[#DCE3EC] rounded-lg"
                      title="Hapus jadwal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Add / Edit Calendar Item */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl max-w-2xl w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3EC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1B2230]">
                {editingItem ? 'Detail & Edit Jadwal Konten' : 'Tambah Jadwal Konten'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-[#5A667A]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {editingItem?.status === 'published' && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-2">
                  <span>Konten ini sudah berstatus Published dan terkunci.</span>
                  <button
                    type="button"
                    onClick={() => {
                      handleDuplicate(editingItem);
                      setModalOpen(false);
                    }}
                    className="font-semibold underline"
                  >
                    Duplikat ke Draft
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Judul Konten *</label>
                  <input
                    type="text"
                    required
                    disabled={editingItem?.status === 'published'}
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Status</label>
                  <select
                    disabled={editingItem?.status === 'published'}
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as CalendarStatus }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg bg-white"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Tanggal</label>
                  <input
                    type="date"
                    disabled={editingItem?.status === 'published'}
                    value={form.publishDate}
                    onChange={(e) => setForm((p) => ({ ...p, publishDate: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs border border-[#DCE3EC] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Jam</label>
                  <input
                    type="time"
                    disabled={editingItem?.status === 'published'}
                    value={form.publishTime}
                    onChange={(e) => setForm((p) => ({ ...p, publishTime: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs border border-[#DCE3EC] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Platform</label>
                  <select
                    disabled={editingItem?.status === 'published'}
                    value={form.platform}
                    onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs border border-[#DCE3EC] rounded-lg bg-white"
                  >
                    {PLATFORMS.map((pl) => (
                      <option key={pl} value={pl}>
                        {pl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Content Pillar</label>
                  <select
                    disabled={editingItem?.status === 'published'}
                    value={form.contentPillar}
                    onChange={(e) => setForm((p) => ({ ...p, contentPillar: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs border border-[#DCE3EC] rounded-lg bg-white"
                  >
                    {PILLARS.map((pi) => (
                      <option key={pi} value={pi}>
                        {pi}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Produk</label>
                  <select
                    disabled={editingItem?.status === 'published'}
                    value={form.productId}
                    onChange={(e) => setForm((p) => ({ ...p, productId: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg bg-white"
                  >
                    <option value="">Umum</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Nama Campaign</label>
                  <input
                    type="text"
                    disabled={editingItem?.status === 'published'}
                    value={form.campaign}
                    onChange={(e) => setForm((p) => ({ ...p, campaign: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Hook</label>
                <input
                  type="text"
                  disabled={editingItem?.status === 'published'}
                  value={form.hook}
                  onChange={(e) => setForm((p) => ({ ...p, hook: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B2230] mb-1">Caption</label>
                <textarea
                  rows={4}
                  disabled={editingItem?.status === 'published'}
                  value={form.caption}
                  onChange={(e) => setForm((p) => ({ ...p, caption: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">CTA</label>
                  <input
                    type="text"
                    disabled={editingItem?.status === 'published'}
                    value={form.cta}
                    onChange={(e) => setForm((p) => ({ ...p, cta: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1B2230] mb-1">Catatan</label>
                  <input
                    type="text"
                    disabled={editingItem?.status === 'published'}
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3EC] rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#DCE3EC] flex items-center justify-between">
                {editingItem ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleDelete(editingItem.id);
                      setModalOpen(false);
                    }}
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    Hapus Jadwal
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-[#5A667A]"
                  >
                    Tutup
                  </button>
                  {editingItem?.status !== 'published' && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-60"
                    >
                      {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
