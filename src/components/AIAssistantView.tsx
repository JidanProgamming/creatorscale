import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  Copy,
  Edit2,
  ImagePlus,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useMarketScale } from '../context/MarketScaleContext';
import { callAIEndpoint, toBusinessPayload, toChannelPayload, toProductPayload } from '../lib/apiClient';
import {
  getActiveRuntimeAIConfig,
  getProviderDefinition,
  subscribeAIConfigChanges,
} from '../lib/aiProviders';
import {
  addChatMessage,
  createCalendarItem,
  createChatSession,
  deleteChatSession,
  saveContentItem,
  subscribeChatMessages,
  updateChatSession,
} from '../services/dataService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { sanitizeAssistantPlainText } from '../lib/textSanitizer';
import { ChatMessage } from '../types/marketscale';

const STARTER_PROMPTS = [
  'Susun strategi promosi yang paling efektif untuk meningkatkan penjualan produk ini.',
  'Berikan rekomendasi konsep video pendek yang profesional dan relevan untuk target pasar bisnis kami.',
  'Bagaimana skema penawaran bundling yang menarik bagi pelanggan sekaligus menjaga margin keuntungan?',
  'Buatkan draf pesan penawaran WhatsApp yang sopan, personal, dan persuasif bagi pelanggan.',
];

export function AIAssistantView() {
  const {
    user,
    userProfile,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    selectedBusiness,
    products,
    selectedProductId,
    setSelectedProductId,
    selectedProduct,
    channels,
    selectedChannelId,
    setSelectedChannelId,
    selectedChannel,
    chatSessions,
    setActiveNav,
    notify,
  } = useMarketScale();

  const [activeSessionId, setActiveSessionId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState('');
  const [sending, setSending] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [configTick, setConfigTick] = useState(0);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeAIConfigChanges(() => setConfigTick((t) => t + 1));
  }, []);

  const activeAiConfig = getActiveRuntimeAIConfig(user?.uid, userProfile);
  const activeProviderDef = getProviderDefinition(activeAiConfig.provider);
  void configTick;

  useEffect(() => {
    if (!activeSessionId && chatSessions.length > 0) {
      setActiveSessionId(chatSessions[0].id);
    }
  }, [chatSessions, activeSessionId]);

  useEffect(() => {
    if (!activeSessionId || !user) {
      setMessages([]);
      return;
    }
    const unsub = subscribeChatMessages(activeSessionId, user.uid, setMessages);
    return () => unsub();
  }, [activeSessionId, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleNewChat = async () => {
    if (!user) return;
    try {
      const id = await createChatSession(
        user.uid,
        `Diskusi ${selectedProduct?.name || selectedBusiness?.businessName || 'Marketing'}`,
        selectedBusiness?.id || '',
        selectedProduct?.id || ''
      );
      setActiveSessionId(id);
    } catch {
      notify('Gagal membuat sesi percakapan baru.', 'error');
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (!user || !renameText.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      await updateChatSession(user.uid, id, { title: renameText.trim() });
      setRenamingId(null);
    } catch {
      notify('Gagal mengubah judul percakapan.', 'error');
    }
  };

  const handleDeleteSession = async (id: string) => {
    if (!user) return;
    try {
      await deleteChatSession(user.uid, id);
      if (activeSessionId === id) {
        setActiveSessionId('');
      }
      notify('Percakapan dihapus.', 'info');
    } catch {
      notify('Gagal menghapus percakapan.', 'error');
    }
  };

  const handleUploadImage = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setAttachedImage(dataUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat gambar.', 'error');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    if (!user) return;
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    setSending(true);
    setInput('');
    let sessionId = activeSessionId;

    try {
      if (!sessionId) {
        sessionId = await createChatSession(
          user.uid,
          text.slice(0, 60),
          selectedBusiness?.id || '',
          selectedProduct?.id || ''
        );
        setActiveSessionId(sessionId);
      }

      const imageToSend = attachedImage || '';
      setAttachedImage('');

      await addChatMessage(sessionId, user.uid, 'user', text, Boolean(imageToSend));

      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const liveAiConfig = getActiveRuntimeAIConfig(user.uid, userProfile);
      const res = await callAIEndpoint<{ reply: string }>({
        endpoint: '/api/ai/chat',
        body: {
          message: text,
          history: historyPayload,
          business: toBusinessPayload(selectedBusiness),
          product: toProductPayload(selectedProduct),
          channel: toChannelPayload(selectedChannel),
          imageDataUrl: imageToSend || undefined,
          model: liveAiConfig.model,
        },
        aiConfig: liveAiConfig,
        toolType: 'assistant',
        platform: selectedBusiness?.primaryPlatform || 'Umum',
        title: text.slice(0, 80),
        inputSummary: text.slice(0, 200),
        businessId: selectedBusiness?.id,
        productId: selectedProduct?.id,
      });

      const cleanReply = sanitizeAssistantPlainText(res.result.reply) || res.result.reply;

      await addChatMessage(sessionId, user.uid, 'assistant', cleanReply, false);
      await updateChatSession(user.uid, sessionId, {
        businessId: selectedBusiness?.id || '',
        productId: selectedProduct?.id || '',
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI sedang mengalami kendala.', 'error');
    } finally {
      setSending(false);
    }
  };

  const saveReply = async (content: string) => {
    if (!user) return;
    try {
      await saveContentItem(user.uid, {
        generationId: '',
        folderId: '',
        title: `Saran AI: ${selectedProduct?.name || selectedBusiness?.businessName || 'Marketing'}`,
        contentType: 'assistant',
        platform: selectedBusiness?.primaryPlatform || 'Instagram',
        contentText: sanitizeAssistantPlainText(content),
        structuredData: {},
      });
      notify('Jawaban AI disimpan ke Saved Content.', 'success');
    } catch {
      notify('Gagal menyimpan jawaban.', 'error');
    }
  };

  const scheduleReply = async (content: string) => {
    if (!user) return;
    const cleanContent = sanitizeAssistantPlainText(content);
    try {
      await createCalendarItem(user.uid, {
        businessId: selectedBusiness?.id || '',
        productId: selectedProduct?.id || '',
        title: cleanContent.split('\n')[0]?.slice(0, 80) || 'Konten dari AI Assistant',
        contentType: 'Post',
        contentPillar: 'Promotional',
        platform: selectedBusiness?.primaryPlatform || 'Instagram',
        hook: '',
        caption: cleanContent,
        script: '',
        cta: '',
        publishDate: new Date().toISOString().slice(0, 10),
        publishTime: '19:00',
        status: 'idea',
        notes: 'Dibuat dari AI Marketing Assistant',
        campaign: '',
      });
      notify('Ditambahkan ke Content Calendar.', 'success');
    } catch {
      notify('Gagal menjadwalkan konten.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-8.5rem)] min-h-[540px]">
      {/* Session Sidebar */}
      <aside className="lg:col-span-3 bg-white border border-[#DCE3EC] rounded-xl flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-[#DCE3EC] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1B2230]">Riwayat Chat</h2>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            Baru
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chatSessions.length === 0 ? (
            <p className="text-xs text-[#5A667A] p-3 text-center">Belum ada percakapan. Mulai tanya AI di sebelah kanan.</p>
          ) : (
            chatSessions.map((sess) => {
              const active = sess.id === activeSessionId;
              return (
                <div
                  key={sess.id}
                  className={`group rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active ? 'bg-[#E6F6FA] text-[#09647D]' : 'hover:bg-[#F4F7FA] text-[#1B2230]'
                  }`}
                  onClick={() => setActiveSessionId(sess.id)}
                >
                  {renamingId === sess.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => handleRenameSubmit(sess.id)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit(sess.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full text-xs bg-white border border-[#0C7D9B] rounded px-1.5 py-0.5 text-[#1B2230]"
                    />
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span className="text-xs font-medium truncate">{sess.title}</span>
                      </div>
                      <div className="hidden group-hover:flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(sess.id);
                            setRenameText(sess.title);
                          }}
                          className="p-1 text-[#5A667A] hover:text-[#1B2230]"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(sess.id)}
                          className="p-1 text-[#5A667A] hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 bg-white border border-[#DCE3EC] rounded-xl flex flex-col overflow-hidden">
        {/* Context Header */}
        <div className="px-4 py-3 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-3 bg-[#F4F7FA]">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[#1B2230]">AI Marketing Assistant</h1>
            <p className="text-[11px] text-[#5A667A] truncate">
              Provider: <span className="font-semibold text-[#09647D]">{activeProviderDef.name}</span> · Model:{' '}
              <span className="font-mono text-[#1B2230]">{activeAiConfig.model}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedBusinessId}
              onChange={(e) => setSelectedBusinessId(e.target.value)}
              aria-label="Konteks bisnis"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg max-w-[150px]"
            >
              <option value="">Semua Bisnis</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.businessName}
                </option>
              ))}
            </select>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              aria-label="Konteks produk"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg max-w-[150px]"
            >
              <option value="">Umum</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={selectedChannelId}
              onChange={(e) => setSelectedChannelId(e.target.value)}
              aria-label="Konteks channel"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DCE3EC] rounded-lg max-w-[160px]"
            >
              <option value="">Tanpa Channel</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  [{ch.platform === 'youtube' ? 'YT' : 'IG'}] {ch.channelName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#09647D] bg-white hover:bg-[#E6F6FA] border border-[#DCE3EC] rounded-lg transition-colors"
              title="Ubah Provider, Base URL, Model AI Chat, atau API Key"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Atur API &amp; Model
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#1B2230]">Mulai Diskusi Pemasaran</h2>
                <p className="text-xs text-[#5A667A]">
                  Tanyakan apa saja seputar promosi {selectedProduct?.name || selectedBusiness?.businessName || 'bisnis Anda'}.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                {STARTER_PROMPTS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => sendMessage(sp)}
                    className="text-left p-3 text-xs text-[#1B2230] bg-[#F4F7FA] hover:bg-[#E6F6FA] border border-[#DCE3EC] rounded-xl transition-colors"
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const displayContent =
                msg.role === 'assistant' ? sanitizeAssistantPlainText(msg.content) : msg.content;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#0C7D9B] text-white'
                        : 'bg-[#F4F7FA] border border-[#DCE3EC] text-[#1B2230]'
                    }`}
                  >
                    {msg.hasImage && (
                      <p className="text-[11px] opacity-80 mb-1">[Melampirkan foto produk]</p>
                    )}
                    {displayContent}
                  </div>

                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-2 mt-1.5 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(displayContent);
                          notify('Jawaban disalin.', 'success');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-[#5A667A] hover:text-[#1B2230]"
                      >
                        <Copy className="w-3 h-3" />
                        Salin
                      </button>
                      <button
                        type="button"
                        onClick={() => saveReply(displayContent)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#5A667A] hover:text-[#1B2230]"
                      >
                        <Bookmark className="w-3 h-3" />
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => scheduleReply(displayContent)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#5A667A] hover:text-[#09647D]"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        + Kalender
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#5A667A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0C7D9B]" />
              CreatorScale sedang menyusun jawaban...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3.5 border-t border-[#DCE3EC] bg-white space-y-2"
        >
          {attachedImage && (
            <div className="flex items-center gap-2">
              <img src={attachedImage} alt="Lampiran" className="w-12 h-12 rounded-lg object-cover border border-[#DCE3EC]" />
              <button
                type="button"
                onClick={() => setAttachedImage('')}
                className="text-xs text-red-600 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Hapus gambar
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <label className="p-2.5 text-[#5A667A] hover:text-[#1B2230] bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg cursor-pointer shrink-0">
              <ImagePlus className="w-4 h-4" />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleUploadImage(e.target.files?.[0])}
              />
            </label>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Tulis pertanyaan atau minta ide konten..."
              className="flex-1 px-3.5 py-2.5 text-sm border border-[#DCE3EC] rounded-lg focus:outline-none focus:border-[#0C7D9B] resize-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0C7D9B] hover:bg-[#09647D] rounded-lg disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              Kirim
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
