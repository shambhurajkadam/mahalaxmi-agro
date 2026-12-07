import { SHOP } from '../shop';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  FileArchive,
  ImagePlus,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AlertType,
  AuditLog,
  ChatMessage,
  Conversation,
  CropAlert,
  Product,
  ShopGalleryItem,
  StaffMember,
  StaffPermissions,
} from '../types';
import {
  apiRequest,
  formatAlertTypeLabel,
  formatINR,
  formatTime,
  uploadImageFile,
} from '../utils/api';
import { CLIENT_APP_VERSION } from '../version';
import { triggerAppZipDownload } from './PWAComponents';
import { SafeImage } from './SafeImage';

export const PortalChatInboxPanel: React.FC<{
  idToken: string;
  products: Product[];
  onRefreshOverview: () => void;
}> = ({ idToken, products, onRefreshOverview }) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadInbox = async () => {
    try {
      const rows = await apiRequest<Conversation[]>('/api/portal/conversations', {
        idToken,
      });
      setConversations(rows);
      if (!activeConv && rows.length > 0) {
        setActiveConv(rows[0]);
      }
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    loadInbox();
  }, []);

  useEffect(() => {
    if (!activeConv) return;
    apiRequest<{ conversation: Conversation; messages: ChatMessage[] }>(
      `/api/chat/conversations/${activeConv.id}/messages`,
      { idToken }
    )
      .then((data) => {
        setMessages(data.messages);
        return apiRequest(`/api/chat/conversations/${activeConv.id}/seen`, {
          method: 'POST',
          idToken,
        });
      })
      .then(() => {
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConv.id ? { ...c, unreadForStaff: 0 } : c))
        );
        onRefreshOverview();
      })
      .catch(() => {});
  }, [activeConv?.id]);

  // Real-time staff WebSocket listener
  useEffect(() => {
    let closed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'auth_staff', token: idToken }));
    };
    ws.onmessage = (e) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(e.data);
        if (parsed.type === 'conversation:created') {
          loadInbox();
          onRefreshOverview();
        } else if (parsed.type === 'message:created' && parsed.payload?.message) {
          const msg: ChatMessage = parsed.payload.message;
          const convId = parsed.payload.conversationId;
          if (activeConv?.id === convId) {
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          } else {
            loadInbox();
          }
        }
      } catch {
        // Ignore
      }
    };
    return () => {
      closed = true;
      ws.close();
    };
  }, [idToken, activeConv?.id]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageFile(file, 'chat', { idToken });
      setPendingPhoto(res.url);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || (!replyText.trim() && !pendingPhoto)) return;
    const body = replyText.trim();
    const img = pendingPhoto;
    setReplyText('');
    setPendingPhoto('');
    const created = await apiRequest<ChatMessage>(
      `/api/chat/conversations/${activeConv.id}/messages`,
      {
        method: 'POST',
        idToken,
        body: JSON.stringify({ body, imageUrl: img }),
      }
    );
    setMessages((prev) =>
      prev.some((m) => m.id === created.id) ? prev : [...prev, created]
    );
  };

  const toggleStatus = async (conv: Conversation) => {
    const nextStatus = conv.status === 'open' ? 'resolved' : 'open';
    const updated = await apiRequest<Conversation>(
      `/api/portal/conversations/${conv.id}/status`,
      {
        method: 'PATCH',
        idToken,
        body: JSON.stringify({ status: nextStatus }),
      }
    );
    setActiveConv(updated);
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">Customer Chat &amp; Consultations</h2>
        <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
          Respond to customer enquiries, inspect uploaded leaf photos, and resolve tickets.
        </p>
      </div>

      {conversations.length === 0 ? (
        <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-10 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
          No customer chats yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-4 rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-3 space-y-2 max-h-[560px] overflow-y-auto">
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConv(c)}
                className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                  activeConv?.id === c.id
                    ? 'border-[#1B5E3A] dark:border-[#4ADE80]/50 bg-[#F4F8F4] dark:bg-[#16271D]'
                    : 'border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] hover:bg-white dark:hover:bg-[#1E2C23]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                    {c.guestName}
                  </span>
                  {(c.unreadForStaff ?? 0) > 0 && (
                    <span className="text-xs font-mono font-semibold text-[#B45309] dark:text-[#FBBF24]">
                      {c.unreadForStaff} unread
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] font-mono tabular-nums mt-0.5">
                  {c.guestMobile} {c.guestVillage ? `· ${c.guestVillage}` : ''}
                </p>
                <p className="text-[11px] text-[#707D73] dark:text-[#8E9F94] mt-1 capitalize">
                  {c.status}
                  {c.farmerLoginId ? ` · ID: ${c.farmerLoginId}` : ''} · Code {c.recoveryCode}
                </p>
              </button>
            ))}
          </div>

          {activeConv && (
            <div className="lg:col-span-8 rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] flex flex-col min-h-[500px] max-h-[600px]">
              <div className="p-4 border-b border-[#E4E6E0] dark:border-[#243329] flex items-center justify-between bg-[#FBFBF9] dark:bg-[#18221C] rounded-t-xl">
                <div>
                  <h3 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {activeConv.guestName} ·{' '}
                    <span className="font-mono font-normal text-[#525E55] dark:text-[#A5B5AA]">
                      {activeConv.guestMobile}
                    </span>
                  </h3>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    {activeConv.guestVillage || 'Village not specified'}
                    {activeConv.farmerLoginId ? ` · Farmer ID: ${activeConv.farmerLoginId}` : ''} · Recovery:{' '}
                    {activeConv.recoveryCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleStatus(activeConv)}
                  className="rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer"
                >
                  {activeConv.status === 'open' ? 'Mark Resolved' : 'Reopen Chat'}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FBFBF9] dark:bg-[#0D1310]">
                {messages.map((m) => {
                  const isStaff = m.senderType === 'staff';
                  const prod = m.productId
                    ? products.find((p) => p.id === m.productId)
                    : null;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isStaff ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm space-y-2 ${
                          isStaff
                            ? 'bg-[#1B5E3A] text-white'
                            : 'bg-white dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329] text-[#18201B] dark:text-[#F1F5F2]'
                        }`}
                      >
                        {prod && (
                          <div className="text-xs opacity-90 border-b border-current/20 pb-1">
                            Product Enquiry: <strong>{prod.name}</strong> ({formatINR(prod.price)})
                          </div>
                        )}
                        {m.attachments?.map((att) => (
                          <div key={att.id} className="rounded overflow-hidden max-w-xs">
                            <SafeImage src={att.imageUrl} alt="Customer upload" />
                          </div>
                        ))}
                        {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                        <div className="flex items-center justify-end gap-1 text-[10px] font-mono opacity-75">
                          <span>{formatTime(m.createdAt)}</span>
                          {isStaff &&
                            (m.isSeen ? (
                              <CheckCheck className="w-3.5 h-3.5" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-3 border-t border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] rounded-b-xl space-y-2"
              >
                {pendingPhoto && (
                  <div className="relative w-16 h-16 rounded overflow-hidden border border-[#D4DCD5] dark:border-[#2C3E33]">
                    <SafeImage src={pendingPhoto} alt="Reply attachment" />
                    <button
                      type="button"
                      onClick={() => setPendingPhoto('')}
                      className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type reply to farmer/customer..."
                    className="flex-1 min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Reply</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const PortalAlertsPanel: React.FC<{
  idToken: string;
  alerts: CropAlert[];
  canUploadPhotos: boolean;
  onRefreshStorefront: () => Promise<void>;
}> = ({ idToken, alerts, canUploadPhotos, onRefreshStorefront }) => {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [form, setForm] = useState({
    title: '',
    alertType: 'pest_outbreak' as AlertType,
    crop: '',
    villages: '',
    symptoms: '',
    advisory: '',
    recommendedManagement: '',
    safetyPrecautions: '',
    alertDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    imageUrl: '',
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageFile(file, 'alert', { idToken });
      setForm((prev) => ({ ...prev, imageUrl: res.url }));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      if (editingId) {
        await apiRequest(`/api/portal/alerts/${editingId}`, {
          method: 'PATCH',
          idToken,
          body: JSON.stringify(form),
        });
        setFeedback('Alert updated.');
      } else {
        await apiRequest('/api/portal/alerts', {
          method: 'POST',
          idToken,
          body: JSON.stringify(form),
        });
        setFeedback('Alert published and broadcast to customers.');
      }
      setShowForm(false);
      await onRefreshStorefront();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save alert.');
    }
  };

  const toggleExpire = async (a: CropAlert) => {
    await apiRequest(`/api/portal/alerts/${a.id}`, {
      method: 'PATCH',
      idToken,
      body: JSON.stringify({ status: a.status === 'active' ? 'expired' : 'active' }),
    });
    await onRefreshStorefront();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            Pesticide &amp; Crop Alert Manager
          </h2>
          <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
            Publish village advisories, symptoms, recommended sprays, and expiry dates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setShowForm(true);
          }}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Publish Alert</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-[#D4DCD5] dark:border-[#2C543B] bg-[#F4F8F4] dark:bg-[#16271D] px-4 py-2.5 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80]">
          {feedback}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
            <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {editingId ? 'Edit Crop Alert' : 'New Crop / Pesticide Alert'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Alert Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Alert Type *</label>
              <select
                value={form.alertType}
                onChange={(e) => setForm({ ...form, alertType: e.target.value as AlertType })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              >
                <option value="pest_outbreak">Pest Outbreak</option>
                <option value="crop_disease">Crop Disease</option>
                <option value="pesticide_safety">Pesticide Safety</option>
                <option value="weather_warning">Weather Spray Warning</option>
                <option value="seasonal_advisory">Seasonal Crop Advisory</option>
                <option value="fertilizer_advisory">Fertilizer Advisory</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Crop *</label>
              <input
                required
                value={form.crop}
                onChange={(e) => setForm({ ...form, crop: e.target.value })}
                placeholder="e.g. Cotton, Soybean"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Villages / Region *</label>
              <input
                required
                value={form.villages}
                onChange={(e) => setForm({ ...form, villages: e.target.value })}
                placeholder="e.g. village names"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Alert Date</label>
              <input
                type="date"
                value={form.alertDate}
                onChange={(e) => setForm({ ...form, alertDate: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Expiry Date</label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Symptoms</label>
              <textarea
                rows={2}
                value={form.symptoms}
                onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] p-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Advisory *</label>
              <textarea
                required
                rows={2}
                value={form.advisory}
                onChange={(e) => setForm({ ...form, advisory: e.target.value })}
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] p-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Recommended Management
              </label>
              <textarea
                rows={2}
                value={form.recommendedManagement}
                onChange={(e) =>
                  setForm({ ...form, recommendedManagement: e.target.value })
                }
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] p-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Safety Precautions</label>
              <textarea
                rows={2}
                value={form.safetyPrecautions}
                onChange={(e) => setForm({ ...form, safetyPrecautions: e.target.value })}
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] p-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {canUploadPhotos ? (
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Alert Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={uploading}
              className="min-h-[42px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer"
            >
              {editingId ? 'Update Alert' : 'Publish Alert'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {alerts.map((a) => (
          <div
            key={a.id}
            className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                <span className="font-semibold text-[#B45309] dark:text-[#FBBF24]">
                  {formatAlertTypeLabel(a.alertType)}
                </span>
                <span>·</span>
                <span>{a.crop}</span>
                <span>·</span>
                <span className="font-mono">Expires {a.expiryDate}</span>
                <span>·</span>
                <span className="capitalize font-medium text-[#18201B] dark:text-[#F1F5F2]">{a.status}</span>
              </div>
              <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">{a.title}</h3>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Villages: {a.villages}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingId(a.id);
                  setForm({
                    title: a.title,
                    alertType: a.alertType,
                    crop: a.crop,
                    villages: a.villages,
                    symptoms: a.symptoms,
                    advisory: a.advisory,
                    recommendedManagement: a.recommendedManagement,
                    safetyPrecautions: a.safetyPrecautions,
                    alertDate: a.alertDate,
                    expiryDate: a.expiryDate,
                    imageUrl: a.imageUrl,
                  });
                  setShowForm(true);
                }}
                className="rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => toggleExpire(a)}
                className="rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer"
              >
                {a.status === 'active' ? 'Expire Alert' : 'Reactivate'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PortalGalleryPanel: React.FC<{
  idToken: string;
  gallery: ShopGalleryItem[];
  isOwner: boolean;
  onRefreshStorefront: () => Promise<void>;
}> = ({ idToken, gallery, isOwner, onRefreshStorefront }) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Storefront');
  const [caption, setCaption] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageFile(file, 'gallery', { idToken });
      setImageUrl(res.url);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !imageUrl) return;
    await apiRequest('/api/portal/gallery', {
      method: 'POST',
      idToken,
      body: JSON.stringify({ title, category, caption, imageUrl }),
    });
    setTitle('');
    setCaption('');
    setImageUrl('');
    await onRefreshStorefront();
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/portal/gallery/${id}`, { method: 'DELETE', idToken });
    await onRefreshStorefront();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
          Shop &amp; Field Consultation Gallery
        </h2>
        <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
          Upload shop counter, product display, and field consultation photos.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Photo title *"
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
          >
            <option value="Storefront">Storefront</option>
            <option value="Products">Products</option>
            <option value="Crop Consultation">Crop Consultation</option>
            <option value="Field Visit">Field Visit</option>
          </select>
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Short caption"
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3.5 py-2 text-xs font-medium text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>
              {uploading
                ? 'Uploading...'
                : imageUrl
                ? 'Photo Ready (Change)'
                : 'Select Photo File *'}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            disabled={!imageUrl || uploading}
            className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] disabled:opacity-50 cursor-pointer"
          >
            Add to Gallery
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {gallery.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
          >
            <div className="aspect-[4/3] bg-[#F3F4F1] dark:bg-[#18221C]">
              <SafeImage src={item.imageUrl} alt={item.title} />
            </div>
            <div className="p-4 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">{item.category}</p>
                <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">{item.title}</p>
                {item.caption && (
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-1">{item.caption}</p>
                )}
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="text-[#B91C1C] dark:text-[#F87171] p-1 cursor-pointer"
                  title="Delete photo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const DEFAULT_NEW_STAFF_PERMISSIONS: StaffPermissions = {
  canAddProducts: false,
  canEditProducts: false,
  canDeleteProducts: false,
  canChangeStock: true,
  canRegisterFarmers: true,
  canManageFarmers: true,
  canManageAlerts: false,
  canManageChat: true,
  canUploadPhotos: true,
};

export const PortalStaffPermissionsPanel: React.FC<{
  idToken: string;
  currentProfileId?: number;
  onRefreshStorefront: () => Promise<void>;
}> = ({ idToken, currentProfileId, onRefreshStorefront }) => {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newStaff, setNewStaff] = useState({
    loginId: '',
    password: '',
    email: '',
    fullName: '',
    role: 'staff' as 'staff' | 'owner',
    specialty: 'Crop Support',
    phone: '',
    bio: '',
    photoUrl: '',
    permissions: { ...DEFAULT_NEW_STAFF_PERMISSIONS },
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    loginId: '',
    password: '',
    clearPassword: false,
    email: '',
    fullName: '',
    role: 'staff' as 'staff' | 'owner',
    specialty: '',
    phone: '',
    bio: '',
    photoUrl: '',
  });
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadStaff = async () => {
    const rows = await apiRequest<StaffMember[]>('/api/portal/staff', { idToken });
    setStaffList(rows);
  };

  useEffect(() => {
    loadStaff();
  }, []);

  const openAddForm = (role: 'staff' | 'owner') => {
    setEditingMemberId(null);
    setConfirmDeleteId(null);
    setFeedback(null);
    setShowNewPassword(false);
    setNewStaff({
      loginId: '',
      password: '',
      email: '',
      fullName: '',
      role,
      specialty: role === 'owner' ? 'Co-Owner & Operations' : 'Crop Support',
      phone: '',
      bio: '',
      photoUrl: '',
      permissions: { ...DEFAULT_NEW_STAFF_PERMISSIONS },
    });
    setShowAdd(true);
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'new' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const res = await uploadImageFile(file, 'staff', { idToken });
      if (target === 'new') {
        setNewStaff((prev) => ({ ...prev, photoUrl: res.url }));
      } else {
        setEditForm((prev) => ({ ...prev, photoUrl: res.url }));
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload staff photo.',
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await apiRequest('/api/portal/staff', {
        method: 'POST',
        idToken,
        body: JSON.stringify(newStaff),
      });
      setShowAdd(false);
      setFeedback({
        type: 'ok',
        text:
          newStaff.role === 'owner'
            ? `Owner "${newStaff.fullName}" added and authorized with full portal access.`
            : `Staff member "${newStaff.fullName}" created and authorized for portal sign-in.`,
      });
      await loadStaff();
      await onRefreshStorefront();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create portal account.',
      });
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (member: StaffMember) => {
    setShowAdd(false);
    setConfirmDeleteId(null);
    setFeedback(null);
    setShowEditPassword(false);
    setEditingMemberId(member.id);
    setEditForm({
      loginId: member.loginId || '',
      password: '',
      clearPassword: false,
      email: member.email || '',
      fullName: member.fullName,
      role: member.role,
      specialty: member.specialty,
      phone: member.phone || '',
      bio: member.bio || '',
      photoUrl: member.photoUrl || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent, memberId: number) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await apiRequest(`/api/portal/staff/${memberId}`, {
        method: 'PATCH',
        idToken,
        body: JSON.stringify(editForm),
      });
      setEditingMemberId(null);
      setFeedback({
        type: 'ok',
        text: `Updated profile & login credentials for ${editForm.fullName}.`,
      });
      await loadStaff();
      await onRefreshStorefront();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMember = async (member: StaffMember) => {
    setFeedback(null);
    setSaving(true);
    try {
      await apiRequest(`/api/portal/staff/${member.id}`, {
        method: 'DELETE',
        idToken,
      });
      setConfirmDeleteId(null);
      setFeedback({
        type: 'ok',
        text: `Removed ${member.role} account "${member.fullName}".`,
      });
      await loadStaff();
      await onRefreshStorefront();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not remove account.',
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = async (
    member: StaffMember,
    key: keyof StaffPermissions
  ) => {
    if (!member.permissions) return;
    setFeedback(null);
    const updatedPerms = {
      ...member.permissions,
      [key]: !member.permissions[key],
    };
    try {
      await apiRequest(`/api/portal/staff/${member.id}`, {
        method: 'PATCH',
        idToken,
        body: JSON.stringify({ permissions: updatedPerms }),
      });
      setStaffList((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, permissions: updatedPerms } : m))
      );
      await onRefreshStorefront();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update permission.',
      });
    }
  };

  const updateMemberField = async (
    member: StaffMember,
    patch: Partial<StaffMember>
  ) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/portal/staff/${member.id}`, {
        method: 'PATCH',
        idToken,
        body: JSON.stringify(patch),
      });
      await loadStaff();
      await onRefreshStorefront();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update account.',
      });
    }
  };

  const PERMISSION_LABELS: Array<{ key: keyof StaffPermissions; label: string }> = [
    { key: 'canAddProducts', label: 'Add Products' },
    { key: 'canEditProducts', label: 'Edit Products' },
    { key: 'canDeleteProducts', label: 'Delete Products' },
    { key: 'canChangeStock', label: 'Change Stock' },
    { key: 'canRegisterFarmers', label: 'Register Farmers' },
    { key: 'canManageFarmers', label: 'Manage Farmers' },
    { key: 'canManageAlerts', label: 'Manage Alerts' },
    { key: 'canManageChat', label: 'Manage Chat' },
    { key: 'canUploadPhotos', label: 'Upload Photos' },
  ];

  const activeOwnerCount = staffList.filter(
    (s) => s.role === 'owner' && s.isActive
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            Owners, Staff Roster &amp; Permissions
          </h2>
          <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
            Add or remove staff and co-owners, edit profile details, and manage portal access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => openAddForm('staff')}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#154A2E] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff</span>
          </button>
          <button
            type="button"
            onClick={() => openAddForm('owner')}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80]/50 bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#F3F8F4] dark:hover:bg-[#16271D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Add Owner</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'err'
              ? 'border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414] text-[#991B1B] dark:text-[#FCA5A5]'
              : 'border-[#D4DCD5] dark:border-[#2C543B] bg-[#F4F8F4] dark:bg-[#16271D] text-[#1B5E3A] dark:text-[#4ADE80]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddStaff}
          className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {newStaff.role === 'owner' ? 'Add New Owner Account' : 'Add New Staff Account'}
              </h3>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                {newStaff.role === 'owner'
                  ? 'Create a Login ID & Password and/or link a Google email for full Owner access.'
                  : 'Create a Login ID & Password and/or link a Google email so staff can sign in cleanly.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-xs text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Account Role *
              </label>
              <select
                value={newStaff.role}
                onChange={(e) => {
                  const nextRole = e.target.value as 'staff' | 'owner';
                  setNewStaff((prev) => ({
                    ...prev,
                    role: nextRole,
                    specialty:
                      nextRole === 'owner' && prev.specialty === 'Crop Support'
                        ? 'Co-Owner & Operations'
                        : nextRole === 'staff' && prev.specialty === 'Co-Owner & Operations'
                        ? 'Crop Support'
                        : prev.specialty,
                  }));
                }}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
              >
                <option value="staff">Staff Member (Permission-Based)</option>
                <option value="owner">Owner (Full Portal Access)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Full Name *
              </label>
              <input
                required
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                placeholder="Full name"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Login ID {newStaff.email.trim() ? '(Optional)' : '*'}
              </label>
              <input
                type="text"
                required={!newStaff.email.trim()}
                value={newStaff.loginId}
                onChange={(e) =>
                  setNewStaff({
                    ...newStaff,
                    loginId: e.target.value.toLowerCase().replace(/\s+/g, ''),
                  })
                }
                placeholder="your Login ID"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] placeholder:font-sans placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Password {newStaff.loginId.trim() ? '* (Min 6 chars)' : '(Set if Login ID used)'}
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required={Boolean(newStaff.loginId.trim())}
                  minLength={newStaff.loginId.trim() ? 6 : undefined}
                  value={newStaff.password}
                  onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                  placeholder="Create password"
                  className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] pl-3 pr-9 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] p-1 cursor-pointer"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Google Email {newStaff.loginId.trim() ? '(Optional)' : '*'}
              </label>
              <input
                type="email"
                required={!newStaff.loginId.trim()}
                value={newStaff.email}
                onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                placeholder="Optional if ID & Password set"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Role / Specialty
              </label>
              <input
                value={newStaff.specialty}
                onChange={(e) => setNewStaff({ ...newStaff, specialty: e.target.value })}
                placeholder="e.g. Fertilizer Sales, Hardware, Co-Owner"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Phone Number
              </label>
              <input
                value={newStaff.phone}
                onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                placeholder="+91 98..."
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
                Short Bio / Duties
              </label>
              <input
                value={newStaff.bio}
                onChange={(e) => setNewStaff({ ...newStaff, bio: e.target.value })}
                placeholder="Soil nutrition, customer support..."
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
              />
            </div>
          </div>

          {newStaff.role === 'staff' && (
            <div className="space-y-2 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
              <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                Initial Staff Permissions
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {PERMISSION_LABELS.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] px-3 py-2 text-xs cursor-pointer hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(newStaff.permissions[item.key])}
                      onChange={() =>
                        setNewStaff((prev) => ({
                          ...prev,
                          permissions: {
                            ...prev.permissions,
                            [item.key]: !prev.permissions[item.key],
                          },
                        }))
                      }
                    />
                    <span className="text-[#18201B] dark:text-[#D5DFD8]">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingPhoto ? 'Uploading...' : 'Upload Profile Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handlePhotoUpload(e, 'new')}
                className="hidden"
              />
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-xs text-[#525E55] dark:text-[#A5B5AA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingPhoto}
                className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] disabled:opacity-50 cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : newStaff.role === 'owner'
                  ? 'Authorize Owner'
                  : 'Authorize Staff'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {staffList.map((member) => {
          const isSelf = currentProfileId === member.id;
          const isPrimaryOwner =
            member.email?.toLowerCase() === SHOP.ownerEmail;
          const isLastActiveOwner =
            member.role === 'owner' && member.isActive && activeOwnerCount <= 1;
          const canRemove = !isSelf && !isPrimaryOwner && !isLastActiveOwner;
          const isEditing = editingMemberId === member.id;

          return (
            <div
              key={member.id}
              className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-[#EEF2ED] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329] shrink-0">
                    <SafeImage src={member.photoUrl} alt={member.fullName} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                        {member.fullName}
                      </h3>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          member.role === 'owner' ? 'text-[#1B5E3A] dark:text-[#4ADE80]' : 'text-[#525E55] dark:text-[#A5B5AA]'
                        }`}
                      >
                        · {member.role}
                      </span>
                      {isSelf && (
                        <span className="text-[11px] font-medium text-[#1B5E3A] dark:text-[#4ADE80]">
                          · You
                        </span>
                      )}
                      {!member.isActive && (
                        <span className="text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
                          · Suspended
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] truncate">
                      {member.loginId && (
                        <span className="inline-flex items-center gap-1 font-mono text-[#18201B] dark:text-[#F1F5F2] mr-1.5">
                          <KeyRound className="w-3 h-3 text-[#1B5E3A] dark:text-[#4ADE80]" />
                          ID: {member.loginId}
                          {member.hasPassword ? ' (Password Set)' : ''}
                        </span>
                      )}
                      {member.loginId && member.email ? '· ' : ''}
                      {member.email && <span className="font-mono">{member.email} · </span>}
                      {member.specialty}
                      {member.phone ? ` · ${member.phone}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={member.availability}
                    onChange={(e) =>
                      updateMemberField(member, {
                        availability: e.target.value as StaffMember['availability'],
                      })
                    }
                    className="min-h-[36px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 py-1.5 text-xs text-[#18201B] dark:text-[#F1F5F2]"
                    aria-label={`Availability for ${member.fullName}`}
                  >
                    <option value="available">Available</option>
                    <option value="busy">Busy</option>
                    <option value="offline">Offline</option>
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      isEditing ? setEditingMemberId(null) : startEditing(member)
                    }
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isEditing ? 'Close Edit' : 'Edit'}</span>
                  </button>

                  {!isSelf && !isLastActiveOwner && (
                    <button
                      type="button"
                      onClick={() =>
                        updateMemberField(member, { isActive: !member.isActive })
                      }
                      className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        member.isActive
                          ? 'border-[#D4DCD5] dark:border-[#2C3E33] text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23]'
                          : 'border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414] text-[#991B1B] dark:text-[#FCA5A5]'
                      }`}
                    >
                      {member.isActive ? 'Active' : 'Suspended'}
                    </button>
                  )}

                  {canRemove &&
                    (confirmDeleteId === member.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDeleteMember(member)}
                          className="min-h-[36px] rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-2.5 py-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(member.id)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#FCA5A5] dark:border-[#6B2626] bg-white dark:bg-[#261414] px-3 py-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#331919] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    ))}
                </div>
              </div>

              {isEditing && (
                <form
                  onSubmit={(e) => handleSaveEdit(e, member.id)}
                  className="rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Full Name *
                      </label>
                      <input
                        required
                        value={editForm.fullName}
                        onChange={(e) =>
                          setEditForm({ ...editForm, fullName: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Login ID {editForm.email.trim() ? '(Optional)' : '*'}
                      </label>
                      <input
                        type="text"
                        required={!editForm.email.trim()}
                        value={editForm.loginId}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            loginId: e.target.value.toLowerCase().replace(/\s+/g, ''),
                          })
                        }
                        placeholder="e.g. ramesh.patil"
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] placeholder:font-sans placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        {member.hasPassword
                          ? 'New Password (blank keeps current)'
                          : 'Set Password (Min 6 chars)'}
                      </label>
                      <div className="relative">
                        <input
                          type={showEditPassword ? 'text' : 'password'}
                          disabled={editForm.clearPassword}
                          required={Boolean(editForm.loginId.trim()) && !member.hasPassword && !editForm.clearPassword}
                          minLength={editForm.password ? 6 : undefined}
                          value={editForm.password}
                          onChange={(e) =>
                            setEditForm({ ...editForm, password: e.target.value })
                          }
                          placeholder={
                            editForm.clearPassword
                              ? 'Password will be cleared'
                              : member.hasPassword
                              ? 'Enter new password to change'
                              : 'Create password'
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] pl-3 pr-9 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] disabled:opacity-60"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPassword((prev) => !prev)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] p-1 cursor-pointer"
                          aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                        >
                          {showEditPassword ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      {member.hasPassword && Boolean(editForm.email.trim()) && (
                        <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#525E55] dark:text-[#A5B5AA] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editForm.clearPassword}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                clearPassword: e.target.checked,
                                password: e.target.checked ? '' : editForm.password,
                                loginId: e.target.checked ? '' : editForm.loginId,
                              })
                            }
                          />
                          <span>Remove ID &amp; password (Google only)</span>
                        </label>
                      )}
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Google Email {editForm.loginId.trim() ? '(Optional)' : '*'}
                      </label>
                      <input
                        type="email"
                        required={!editForm.loginId.trim()}
                        disabled={isPrimaryOwner}
                        value={editForm.email}
                        onChange={(e) =>
                          setEditForm({ ...editForm, email: e.target.value })
                        }
                        placeholder="Optional if ID & Password set"
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Portal Role
                      </label>
                      <select
                        disabled={isSelf || isLastActiveOwner}
                        value={editForm.role}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            role: e.target.value as 'staff' | 'owner',
                          })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] disabled:opacity-60"
                      >
                        <option value="staff">Staff Member</option>
                        <option value="owner">Owner (Full Access)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Specialty / Designation
                      </label>
                      <input
                        value={editForm.specialty}
                        onChange={(e) =>
                          setEditForm({ ...editForm, specialty: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Phone
                      </label>
                      <input
                        value={editForm.phone}
                        onChange={(e) =>
                          setEditForm({ ...editForm, phone: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA] mb-1">
                        Bio
                      </label>
                      <input
                        value={editForm.bio}
                        onChange={(e) =>
                          setEditForm({ ...editForm, bio: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingPhoto ? 'Uploading...' : 'Change Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handlePhotoUpload(e, 'edit')}
                        className="hidden"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMemberId(null)}
                        className="px-3 py-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving || uploadingPhoto}
                        className="min-h-[38px] rounded-lg bg-[#1B5E3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#154A2E] disabled:opacity-50 cursor-pointer"
                      >
                        {saving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {member.role === 'owner' ? (
                <p className="text-xs text-[#1B5E3A] dark:text-[#4ADE80] font-medium pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
                  Owner has unrestricted access to all modules, reports, staff/owner accounts, and shop settings.
                </p>
              ) : (
                member.permissions && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-[#E4E6E0] dark:border-[#243329]">
                    {PERMISSION_LABELS.map((item) => {
                      const enabled = Boolean(member.permissions?.[item.key]);
                      return (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] px-3 py-2 text-xs cursor-pointer hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23]"
                        >
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => togglePermission(member, item.key)}
                          />
                          <span className="text-[#18201B] dark:text-[#D5DFD8]">{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PortalSettingsAndAuditPanel: React.FC<{
  idToken: string;
  settings: Record<string, string>;
  auditLogs: AuditLog[];
  onRefreshStorefront: () => Promise<void>;
}> = ({ idToken, settings, auditLogs, onRefreshStorefront }) => {
  const [form, setForm] = useState({
    shopName: settings.shopName || '',
    tagline: settings.tagline || '',
    address: settings.address || '',
    phone: settings.phone || '',
    hours: settings.hours || '',
    licenseNo: settings.licenseNo || '',
  });
  const [savedMsg, setSavedMsg] = useState('');

  const [updateForm, setUpdateForm] = useState({
    latestVersion: settings.latestAppVersion || CLIENT_APP_VERSION,
    updateNotes:
      settings.updateNotes ||
      'New catalog updates, crop advisories, and offline sync improvements.',
  });
  const [updateStatus, setUpdateStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [publishingUpdate, setPublishingUpdate] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [zipExportError, setZipExportError] = useState('');

  const handleExportZip = async () => {
    setExportingZip(true);
    setZipExportError('');
    try {
      await triggerAppZipDownload();
    } catch {
      setZipExportError('Could not package ZIP archive right now.');
    } finally {
      setExportingZip(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/portal/settings', {
      method: 'PATCH',
      idToken,
      body: JSON.stringify(form),
    });
    setSavedMsg('Shop settings updated.');
    await onRefreshStorefront();
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdateStatus(null);
    setPublishingUpdate(true);
    try {
      const res = await apiRequest<{ latestVersion: string }>('/api/portal/app-update', {
        method: 'POST',
        idToken,
        body: JSON.stringify(updateForm),
      });
      setUpdateStatus({
        type: 'ok',
        text: `Published app update v${res.latestVersion}. Connected devices will auto-update; users on older versions receive an in-app update notification.`,
      });
      await onRefreshStorefront();
    } catch (err) {
      setUpdateStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to publish app update.',
      });
    } finally {
      setPublishingUpdate(false);
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
          <h2 className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">Shop Information &amp; Settings</h2>
          {savedMsg && <span className="text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80]">{savedMsg}</span>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Shop Name</label>
            <input
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Tagline</label>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Phone</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Operating Hours</label>
            <input
              value={form.hours}
              onChange={(e) => setForm({ ...form, hours: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2]"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer"
          >
            Save Shop Info
          </button>
        </div>
      </form>

      <form
        onSubmit={handlePublishUpdate}
        className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
              App Version &amp; Auto-Update Broadcast
            </h2>
            <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
              Publish a new version release. Online/Wi-Fi devices auto-update; users still on
              older versions receive an in-app update notification.
            </p>
          </div>
          <span className="text-xs font-mono text-[#525E55] dark:text-[#A5B5AA]">
            Client v{CLIENT_APP_VERSION}
          </span>
        </div>

        {updateStatus && (
          <div
            className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
              updateStatus.type === 'err'
                ? 'border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414] text-[#991B1B] dark:text-[#FCA5A5]'
                : 'border-[#D4DCD5] dark:border-[#2C543B] bg-[#F4F8F4] dark:bg-[#16271D] text-[#1B5E3A] dark:text-[#4ADE80]'
            }`}
          >
            {updateStatus.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
              Target Version (Semver) *
            </label>
            <input
              required
              pattern="\d+\.\d+\.\d+"
              value={updateForm.latestVersion}
              onChange={(e) =>
                setUpdateForm({ ...updateForm, latestVersion: e.target.value })
              }
              placeholder="e.g. 1.2.1"
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#354039] dark:text-[#D5DFD8] mb-1">
              Release Notes for Users *
            </label>
            <input
              required
              value={updateForm.updateNotes}
              onChange={(e) =>
                setUpdateForm({ ...updateForm, updateNotes: e.target.value })
              }
              placeholder="What changed in this update..."
              className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={publishingUpdate}
            className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] disabled:opacity-50 cursor-pointer"
          >
            {publishingUpdate ? 'Broadcasting...' : 'Publish App Update Notice'}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
            Download App Source Archive (.zip)
          </h2>
          <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
            Export the complete React, Express, and database source code as a ready-to-run ZIP
            archive (excludes private secrets and node_modules).
          </p>
          {zipExportError && (
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{zipExportError}</p>
          )}
        </div>
        <button
          type="button"
          disabled={exportingZip}
          onClick={handleExportZip}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-[#F4F8F4] dark:bg-[#16271D] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#E8F3EC] dark:hover:bg-[#1D3527] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {exportingZip ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <FileArchive className="w-4 h-4 shrink-0" />
          )}
          <span>{exportingZip ? 'Packaging ZIP...' : 'Download App ZIP'}</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C]">
          <h2 className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">Owner Audit Log &amp; Activity</h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-6 text-xs text-[#525E55] dark:text-[#A5B5AA]">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E4E6E0] dark:border-[#243329] text-[#525E55] dark:text-[#A5B5AA]">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6E0] dark:divide-[#243329]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#18201B] dark:text-[#F1F5F2]">{log.actorEmail}</td>
                    <td className="py-2.5 px-4 font-mono text-[#1B5E3A] dark:text-[#4ADE80]">{log.action}</td>
                    <td className="py-2.5 px-4 text-[#354039] dark:text-[#D5DFD8]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
