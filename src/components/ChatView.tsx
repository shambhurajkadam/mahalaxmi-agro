import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Package,
  Send,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import type {
  ChatMessage,
  Conversation,
  FarmerAuthProfile,
  Product,
  StaffMember,
} from '../types';
import { apiRequest, formatINR, formatTime, uploadImageFile } from '../utils/api';
import { SafeImage } from './SafeImage';

interface ChatViewProps {
  team: StaffMember[];
  products: Product[];
  guestToken: string | null;
  farmerToken: string | null;
  farmerProfile: FarmerAuthProfile | null;
  gps?: GpsLocationState;
  onGuestTokenChange: (token: string) => void;
  onFarmerAuthSuccess: (token: string, farmer: FarmerAuthProfile) => void;
  onFarmerSignOut: () => void;
  preselectedStaff: StaffMember | null;
  preselectedProduct: Product | null;
  prefilledSubject: string;
  onClearPreselection: () => void;
}

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionResultItem;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const SPEECH_LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'mr-IN', label: 'मराठी (Marathi)' },
  { code: 'hi-IN', label: 'हिंदी (Hindi)' },
];

export const ChatView: React.FC<ChatViewProps> = ({
  team,
  products,
  guestToken,
  farmerToken,
  farmerProfile,
  gps,
  onGuestTokenChange,
  onFarmerAuthSuccess,
  onFarmerSignOut,
  preselectedStaff,
  preselectedProduct,
  prefilledSubject,
  onClearPreselection,
}) => {
  const { language, tr } = useLanguage();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<'new' | 'recover' | 'active'>('new');

  // Farmer ID Registration / Sign-In state
  const [authTab, setAuthTab] = useState<'register' | 'login' | 'recover'>('register');
  const [regForm, setRegForm] = useState({
    fullName: '',
    mobile: '',
    village: '',
    taluka: '',
    district: '',
    landArea: '',
    cropFocus: 'All Crops',
    loginId: '',
    password: '',
  });
  const [loginForm, setLoginForm] = useState({
    loginId: '',
    password: '',
  });
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // New chat form state
  const [selectedStaffId, setSelectedStaffId] = useState<number>(
    preselectedStaff?.id || team[0]?.id || 0
  );
  const [guestVillage, setGuestVillage] = useState('');
  const [initialMessage, setInitialMessage] = useState(prefilledSubject || '');
  const [linkedProductId, setLinkedProductId] = useState<number | ''>(
    preselectedProduct?.id || ''
  );

  // Recovery form state
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [recoveryMobileInput, setRecoveryMobileInput] = useState('');

  // Active message composer
  const [composerText, setComposerText] = useState('');
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [composerProductId, setComposerProductId] = useState<number | ''>('');
  const [showProductPicker, setShowProductPicker] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  // Voice dictation (Web Speech API) state
  const [dictatingTarget, setDictatingTarget] = useState<'initial' | 'composer' | null>(null);
  const [speechLang, setSpeechLang] = useState<string>(language === 'mr' ? 'mr-IN' : 'en-IN');
  const [interimTranscript, setInterimTranscript] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const dictationBaseRef = useRef<string>('');
  const dictationFinalRef = useRef<string>('');

  useEffect(() => {
    if (dictatingTarget === null) {
      setSpeechLang(language === 'mr' ? 'mr-IN' : 'en-IN');
    }
  }, [language, dictatingTarget]);

  useEffect(() => {
    if (farmerProfile && !guestVillage) {
      setGuestVillage(
        [farmerProfile.village, farmerProfile.taluka].filter(Boolean).join(', ')
      );
    }
  }, [farmerProfile?.id]);

  useEffect(() => {
    if (preselectedStaff) {
      setSelectedStaffId(preselectedStaff.id);
      setMode('new');
    }
  }, [preselectedStaff]);

  useEffect(() => {
    if (preselectedProduct) {
      setLinkedProductId(preselectedProduct.id);
      setInitialMessage(
        (prev) =>
          prev ||
          `Hello, I would like guidance on "${preselectedProduct.name}" (${preselectedProduct.unit}).`
      );
      setMode('new');
    }
  }, [preselectedProduct]);

  useEffect(() => {
    if (prefilledSubject) {
      setInitialMessage(prefilledSubject);
      setMode('new');
    }
  }, [prefilledSubject]);

  // Load farmer / guest conversations when tokens change
  useEffect(() => {
    if (!farmerToken && !guestToken) {
      setConversations([]);
      setActiveConv(null);
      return;
    }
    apiRequest<Conversation[]>('/api/chat/guest/conversations', {
      farmerToken,
      guestToken,
    })
      .then((list) => {
        setConversations(list);
        if (!activeConv && list.length > 0 && !preselectedProduct && !prefilledSubject && !preselectedStaff) {
          setActiveConv(list[0]);
          setMode('active');
        }
      })
      .catch(() => {});
  }, [farmerToken, guestToken]);

  // Load messages for active conversation & mark seen
  useEffect(() => {
    if ((!farmerToken && !guestToken) || !activeConv) return;
    let cancelled = false;
    apiRequest<{ conversation: Conversation; messages: ChatMessage[] }>(
      `/api/chat/conversations/${activeConv.id}/messages`,
      { farmerToken, guestToken }
    )
      .then((data) => {
        if (cancelled) return;
        setMessages(data.messages);
        return apiRequest(`/api/chat/conversations/${activeConv.id}/seen`, {
          method: 'POST',
          farmerToken,
          guestToken,
        });
      })
      .then(() => {
        if (cancelled) return;
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConv.id ? { ...c, unreadForGuest: 0 } : c))
        );
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConv?.id, farmerToken, guestToken]);

  // Real-time WebSocket connection for farmer / guest chat
  useEffect(() => {
    if (!farmerToken && !guestToken) return;
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        if (farmerToken) {
          ws.send(JSON.stringify({ type: 'auth_farmer', token: farmerToken }));
        } else if (guestToken) {
          ws.send(JSON.stringify({ type: 'auth_guest', token: guestToken }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.type === 'message:created' && parsed.payload?.message) {
            const incoming: ChatMessage = parsed.payload.message;
            const convId = parsed.payload.conversationId;
            if (activeConv?.id === convId) {
              setMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
              );
              if (incoming.senderType === 'staff') {
                apiRequest(`/api/chat/conversations/${convId}/seen`, {
                  method: 'POST',
                  farmerToken,
                  guestToken,
                }).catch(() => {});
              }
            }
          } else if (parsed.type === 'message:seen') {
            const convId = parsed.payload?.conversationId;
            if (activeConv?.id === convId && parsed.payload?.seenBy === 'staff') {
              setMessages((prev) =>
                prev.map((m) => (m.senderType === 'guest' ? { ...m, isSeen: true } : m))
              );
            }
          }
        } catch {
          // Ignore invalid socket frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [farmerToken, guestToken, activeConv?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const stopDictation = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null;
    }
    setDictatingTarget(null);
    setInterimTranscript('');
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  useEffect(() => {
    stopDictation();
  }, [mode, activeConv?.id]);

  const toggleDictation = (target: 'initial' | 'composer') => {
    if (dictatingTarget === target) {
      stopDictation();
      return;
    }
    if (dictatingTarget !== null) {
      stopDictation();
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setErrorMsg(
        tr(
          'Voice dictation is not supported in this browser. Please type your message.',
          'या ब्राउझरमध्ये आवाज टाइपिंग उपलब्ध नाही. कृपया संदेश टाइप करा.'
        )
      );
      return;
    }

    setErrorMsg('');
    const currentText = target === 'initial' ? initialMessage : composerText;
    dictationBaseRef.current = currentText.trimEnd();
    dictationFinalRef.current = '';
    setInterimTranscript('');

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = speechLang;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let newFinal = '';
        let newInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            newFinal += text;
          } else {
            newInterim += text;
          }
        }

        if (newFinal) {
          dictationFinalRef.current = `${dictationFinalRef.current} ${newFinal}`.trim();
        }

        const combined = [dictationBaseRef.current, dictationFinalRef.current, newInterim.trim()]
          .filter(Boolean)
          .join(' ');

        setInterimTranscript(newInterim.trim());
        if (target === 'initial') {
          setInitialMessage(combined);
        } else {
          setComposerText(combined);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'aborted') return;
        setErrorMsg(
          tr(
            'Voice dictation paused. Please check microphone permissions and try again.',
            'माइक रेकॉर्डिंग थांबले आहे. कृपया परवानगी तपासा.'
          )
        );
        stopDictation();
      };

      recognition.onend = () => {
        const finalOnly = [dictationBaseRef.current, dictationFinalRef.current]
          .filter(Boolean)
          .join(' ');
        if (target === 'initial') {
          setInitialMessage(finalOnly);
        } else {
          setComposerText(finalOnly);
        }
        recognitionRef.current = null;
        setDictatingTarget(null);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      setDictatingTarget(target);
      recognition.start();
    } catch {
      setErrorMsg('Unable to start microphone dictation.');
      stopDictation();
    }
  };

  const handleRegisterFarmer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{
        farmerToken: string;
        farmer: FarmerAuthProfile;
        conversations: Conversation[];
      }>('/api/chat/farmer/register', {
        method: 'POST',
        body: JSON.stringify(regForm),
      });
      onFarmerAuthSuccess(res.farmerToken, res.farmer);
      setConversations(res.conversations);
      setGuestVillage([res.farmer.village, res.farmer.taluka].filter(Boolean).join(', '));
      setMode('new');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create Farmer ID.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFarmerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{
        farmerToken: string;
        farmer: FarmerAuthProfile;
        conversations: Conversation[];
      }>('/api/chat/farmer/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      });
      onFarmerAuthSuccess(res.farmerToken, res.farmer);
      setConversations(res.conversations);
      setGuestVillage([res.farmer.village, res.farmer.taluka].filter(Boolean).join(', '));
      setLoginForm({ loginId: '', password: '' });
      if (res.conversations.length > 0 && !preselectedProduct && !prefilledSubject && !preselectedStaff) {
        setActiveConv(res.conversations[0]);
        setMode('active');
      } else {
        setMode('new');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid Farmer ID or password.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleStartConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmerToken || !farmerProfile) {
      setErrorMsg(
        tr(
          'Please create or sign in with your Farmer ID first.',
          'कृपया प्रथम तुमचा शेतकरी आयडी तयार करा किंवा लॉगिन करा.'
        )
      );
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        conversation: Conversation;
        guestToken: string;
        recoveryCode: string;
        initialMessage: ChatMessage | null;
      }>('/api/chat/conversations', {
        method: 'POST',
        farmerToken,
        body: JSON.stringify({
          guestName: farmerProfile.fullName,
          guestMobile: farmerProfile.mobile,
          guestVillage: guestVillage || farmerProfile.village,
          staffId: selectedStaffId || null,
          productId: linkedProductId || null,
          initialMessage: initialMessage.trim() || 'Hello, I need crop or product advice.',
          existingGuestToken: guestToken,
        }),
      });

      onGuestTokenChange(res.guestToken);
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveConv(res.conversation);
      setMessages(
        res.initialMessage ? [{ ...res.initialMessage, attachments: [] }] : []
      );
      setInitialMessage('');
      setLinkedProductId('');
      onClearPreselection();
      setMode('active');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start chat.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await apiRequest<{ guestToken: string; conversation: Conversation }>(
        '/api/chat/recover',
        {
          method: 'POST',
          body: JSON.stringify({
            recoveryCode: recoveryCodeInput,
            mobile: recoveryMobileInput,
            existingGuestToken: guestToken,
          }),
        }
      );
      onGuestTokenChange(res.guestToken);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === res.conversation.id);
        return exists ? prev : [res.conversation, ...prev];
      });
      setActiveConv(res.conversation);
      setRecoveryCodeInput('');
      setRecoveryMobileInput('');
      setMode('active');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not recover chat.');
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || (!farmerToken && !guestToken)) return;
    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadImageFile(file, 'chat', {
        farmerToken,
        guestToken,
      });
      setPendingPhotoUrl(uploaded.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || (!farmerToken && !guestToken)) return;
    if (!composerText.trim() && !pendingPhotoUrl && !composerProductId) return;

    if (dictatingTarget === 'composer') {
      stopDictation();
    }

    const textToSend = composerText.trim();
    const photoToSend = pendingPhotoUrl;
    const prodToSend = composerProductId || null;

    setComposerText('');
    setPendingPhotoUrl('');
    setComposerProductId('');
    setShowProductPicker(false);

    try {
      const created = await apiRequest<ChatMessage>(
        `/api/chat/conversations/${activeConv.id}/messages`,
        {
          method: 'POST',
          farmerToken,
          guestToken,
          body: JSON.stringify({
            body: textToSend,
            imageUrl: photoToSend,
            productId: prodToSend,
          }),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send message.');
    }
  };

  const copyRecoveryCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const assignedStaff = team.find((t) => t.id === activeConv?.assignedStaffId) || team[0];
  const isFarmerAuthenticated = Boolean(farmerToken && farmerProfile);

  return (
    <div className="py-8 space-y-8 pb-24 md:pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            {tr('Team Consultation & Crop Photo Chat', 'कृषी तज्ज्ञ सल्ला व पीक फोटो चॅट')}
          </h1>
          <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
            {tr(
              'Register your Farmer ID once to consult directly with our agronomy staff, upload leaf photos, and track past advice.',
              'तुमचा शेतकरी आयडी एकदाच तयार करा आणि कृषी तज्ज्ञांशी थेट चर्चा करा, पिकांचे फोटो पाठवा व जुने सल्ले जतन ठेवा.'
            )}
          </p>
        </div>

        {(isFarmerAuthenticated || guestToken) && (
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#19221D] border border-[#E4E6E0] dark:border-[#2C3A31] self-start">
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'new'
                  ? 'bg-white dark:bg-[#25332B] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#525E55] dark:text-[#9BB0A1]'
              }`}
            >
              {tr('New Consultation', 'नवीन सल्ला')}
            </button>
            <button
              type="button"
              onClick={() => setMode('recover')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'recover'
                  ? 'bg-white dark:bg-[#25332B] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#525E55] dark:text-[#9BB0A1]'
              }`}
            >
              {tr('Recover Code', 'कोडद्वारे उघडा')}
            </button>
            {conversations.length > 0 && (
              <button
                type="button"
                onClick={() => setMode('active')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                  mode === 'active'
                    ? 'bg-white dark:bg-[#25332B] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#525E55] dark:text-[#9BB0A1]'
                }`}
              >
                {tr('My Chats', 'माझे चॅट')} ({conversations.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Verified Farmer Session Bar */}
      {isFarmerAuthenticated && farmerProfile && (
        <div className="rounded-xl border border-[#B7D6C2] dark:border-[#2B533C] bg-[#F3F8F4] dark:bg-[#17261D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#1B5E3A] text-white flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {farmerProfile.fullName}{' '}
                <span className="font-mono text-xs font-semibold text-[#1B5E3A] dark:text-[#6EE7B7]">
                  @{farmerProfile.loginId}
                </span>
              </p>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                {farmerProfile.village}
                {farmerProfile.taluka ? `, ${farmerProfile.taluka}` : ''} ·{' '}
                <span className="font-mono">{farmerProfile.mobile}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFarmerSignOut}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#141D18] px-3 py-1.5 text-xs font-semibold text-[#354039] dark:text-[#D3DFD6] hover:border-[#B91C1C] hover:text-[#B91C1C] cursor-pointer self-start sm:self-auto"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{tr('Switch Farmer ID', 'शेतकरी आयडी बदला')}</span>
          </button>
        </div>
      )}

      {/* Staff Profiles Directory */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {team.map((member) => {
          const isPicked = selectedStaffId === member.id && mode === 'new';
          const availLabel =
            member.availability === 'available'
              ? tr('Available', 'उपलब्ध')
              : member.availability === 'busy'
              ? tr('Busy', 'व्यस्त')
              : tr('Offline', 'ऑफलाइन');
          return (
            <button
              key={member.id}
              type="button"
              onClick={() => {
                setSelectedStaffId(member.id);
                if (isFarmerAuthenticated) setMode('new');
              }}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer flex items-center gap-3.5 ${
                isPicked
                  ? 'border-[#1B5E3A] bg-white dark:bg-[#19241D] shadow-sm'
                  : 'border-[#E4E6E0] dark:border-[#26322B] bg-[#FBFBF9] dark:bg-[#151D18] hover:bg-white dark:hover:bg-[#1A241E]'
              }`}
            >
              <div className="w-12 h-12 rounded-full overflow-hidden bg-[#EEF2ED] dark:bg-[#223027] border border-[#E4E6E0] dark:border-[#2C3A31] shrink-0">
                <SafeImage
                  src={member.photoUrl}
                  alt={member.fullName}
                  fallbackLabel={member.fullName}
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                  {member.fullName}
                </p>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] truncate">
                  {member.specialty}
                </p>
                <p
                  className={`text-[11px] font-medium mt-0.5 ${
                    member.availability === 'available'
                      ? 'text-[#1B5E3A] dark:text-[#6EE7B7]'
                      : member.availability === 'busy'
                      ? 'text-[#B45309] dark:text-[#FBBF24]'
                      : 'text-[#707D73] dark:text-[#839689]'
                  }`}
                >
                  {availLabel}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      {errorMsg && (
        <div className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1616] dark:border-[#7F1D1D] px-4 py-3 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {/* Gate: Farmer ID Registration / Sign-In Required Before New Consultation */}
      {!isFarmerAuthenticated && mode !== 'active' && (
        <div className="max-w-2xl rounded-xl border border-[#D4DCD5] dark:border-[#2A3830] bg-white dark:bg-[#151D18] p-6 space-y-5 shadow-[0_1px_3px_rgba(24,32,27,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E6E0] dark:border-[#243129] pb-4">
            <div>
              <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr(
                  'Create Farmer ID to Consult Staff',
                  'तज्ज्ञ सल्ल्यासाठी शेतकरी आयडी तयार करा'
                )}
              </h2>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-0.5">
                {tr(
                  'Register your Farmer ID once or sign in to message agronomy specialists & save all consultations.',
                  'फक्त एकदाच तुमचा शेतकरी आयडी बनवा किंवा लॉगिन करून आमच्या टीमशी चर्चा सुरू करा.'
                )}
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#1B251F] border border-[#D4DCD5] dark:border-[#2E3D34]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setErrorMsg('');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                  authTab === 'register'
                    ? 'bg-white dark:bg-[#26362C] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#525E55] dark:text-[#9BB0A1]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{tr('Create ID', 'नवीन आयडी')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setErrorMsg('');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                  authTab === 'login'
                    ? 'bg-white dark:bg-[#26362C] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#525E55] dark:text-[#9BB0A1]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{tr('Sign In', 'लॉगिन')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('recover');
                  setErrorMsg('');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  authTab === 'recover'
                    ? 'bg-white dark:bg-[#26362C] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#525E55] dark:text-[#9BB0A1]'
                }`}
              >
                {tr('Code', 'कोड')}
              </button>
            </div>
          </div>

          {authTab === 'register' && (
            <form onSubmit={handleRegisterFarmer} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Farmer Full Name *', 'शेतकऱ्याचे पूर्ण नाव *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                    placeholder={tr('e.g. Suresh Patil', 'उदा. सुरेश पाटील')}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Mobile Number (10 digits) *', 'मोबाईल नंबर (१० अंकी) *')}
                  </label>
                  <input
                    type="tel"
                    required
                    value={regForm.mobile}
                    onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9]">
                      {tr('Village *', 'गाव *')}
                    </label>
                    {gps && (
                      <button
                        type="button"
                        disabled={gps.status === 'locating'}
                        onClick={async () => {
                          const resolved = gps.place || (await gps.enableGps());
                          if (resolved) {
                            setRegForm((prev) => ({
                              ...prev,
                              village: resolved.village || resolved.shortName,
                              taluka: resolved.taluka || prev.taluka,
                              district: resolved.district || prev.district,
                            }));
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B5E3A] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>{gps.status === 'locating' ? '...' : tr('GPS', 'GPS')}</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={regForm.village}
                    onChange={(e) => setRegForm({ ...regForm, village: e.target.value })}
                    placeholder={tr('e.g. village name', 'उदा. गावाचे नाव')}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Taluka', 'तालुका')}
                  </label>
                  <input
                    type="text"
                    value={regForm.taluka}
                    onChange={(e) => setRegForm({ ...regForm, taluka: e.target.value })}
                    placeholder={tr('e.g. Wathar Phata', 'उदा. वाठार फाटा')}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Main Crop', 'मुख्य पीक')}
                  </label>
                  <select
                    value={regForm.cropFocus}
                    onChange={(e) => setRegForm({ ...regForm, cropFocus: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                  >
                    <option value="All Crops">{tr('All Crops', 'सर्व पिके')}</option>
                    <option value="Sugarcane">{tr('Sugarcane', 'ऊस')}</option>
                    <option value="Soybean">{tr('Soybean', 'सोयाबीन')}</option>
                    <option value="Paddy">{tr('Paddy / Rice', 'भात')}</option>
                    <option value="Onion">{tr('Onion', 'कांदा')}</option>
                    <option value="Tomato & Vegetables">{tr('Tomato & Vegetables', 'टोमॅटो व भाजीपाला')}</option>
                    <option value="Grapes & Turmeric">{tr('Grapes & Turmeric', 'द्राक्षे व हळद')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E4E6E0] dark:border-[#243129]">
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Create Farmer ID *', 'शेतकरी आयडी निवडा *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={regForm.loginId}
                    onChange={(e) =>
                      setRegForm({
                        ...regForm,
                        loginId: e.target.value.toLowerCase().replace(/\s+/g, ''),
                      })
                    }
                    placeholder="e.g. suresh.patil"
                    className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] placeholder:font-sans focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Create Password * (Min 6 chars)', 'पासवर्ड सेट करा * (किमान ६ अक्षरे)')}
                  </label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regForm.password}
                      onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                      placeholder={tr('Minimum 6 characters', 'किमान ६ अक्षरे')}
                      className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] pl-3 pr-9 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#525E55] dark:text-[#9BB0A1] p-1 cursor-pointer"
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#154A2E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {authLoading
                    ? tr('Creating Farmer ID...', 'आयडी तयार होत आहे...')
                    : tr('Create Farmer ID & Continue to Chat', 'शेतकरी आयडी तयार करा व चॅट सुरू करा')}
                </span>
              </button>
            </form>
          )}

          {authTab === 'login' && (
            <form onSubmit={handleFarmerLogin} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Farmer ID *', 'शेतकरी आयडी *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={loginForm.loginId}
                    onChange={(e) =>
                      setLoginForm({
                        ...loginForm,
                        loginId: e.target.value.toLowerCase().replace(/\s+/g, ''),
                      })
                    }
                    placeholder="e.g. suresh.patil"
                    className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Password *', 'पासवर्ड *')}
                  </label>
                  <div className="relative">
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      placeholder={tr('Enter your password', 'पासवर्ड टाका')}
                      className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] pl-3.5 pr-9 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#525E55] dark:text-[#9BB0A1] p-1 cursor-pointer"
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#154A2E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {authLoading
                    ? tr('Signing in...', 'लॉगिन होत आहे...')
                    : tr('Sign In with Farmer ID', 'शेतकरी आयडीने लॉगिन करा')}
                </span>
              </button>
            </form>
          )}

          {authTab === 'recover' && (
            <form onSubmit={handleRecoverConversation} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Recovery Code *', 'रिकव्हरी कोड *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. KRS-7X92M"
                    className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm font-mono uppercase text-[#18201B] dark:text-[#F1F5F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1">
                    {tr('Mobile Number *', 'मोबाईल नंबर *')}
                  </label>
                  <input
                    type="tel"
                    required
                    value={recoveryMobileInput}
                    onChange={(e) => setRecoveryMobileInput(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] cursor-pointer"
              >
                {loading
                  ? tr('Verifying...', 'तपासत आहे...')
                  : tr('Open Recovered Conversation', 'जुने संभाषण उघडा')}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Mode 1: Start New Consultation (Shown when authenticated with Farmer ID) */}
      {isFarmerAuthenticated && farmerProfile && mode === 'new' && (
        <div className="max-w-2xl rounded-xl border border-[#E4E6E0] dark:border-[#26322B] bg-white dark:bg-[#151D18] p-6 space-y-5">
          <div>
            <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('Start New Consultation', 'नवीन पीक सल्ला सुरू करा')}
            </h2>
            <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-1">
              {tr(
                `Sending as ${farmerProfile.fullName} (@${farmerProfile.loginId}). Your consultation will stay saved to your Farmer ID.`,
                `शेतकरी आयडी @${farmerProfile.loginId} मधून संदेश पाठवला जाईल आणि सर्व चॅट जतन राहतील.`
              )}
            </p>
          </div>

          <form onSubmit={handleStartConversation} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9]">
                    {tr('Plot / Village Location', 'शेत / गाव ठिकाण')}
                  </label>
                  {gps && (
                    <button
                      type="button"
                      disabled={gps.status === 'locating'}
                      onClick={async () => {
                        const resolved = gps.place || (await gps.enableGps());
                        if (resolved) {
                          const label = [resolved.village, resolved.taluka, resolved.district]
                            .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
                            .join(', ');
                          setGuestVillage(label || resolved.shortName);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B5E3A] dark:text-[#6EE7B7] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>
                        {gps.status === 'locating'
                          ? tr('Locating...', 'शोधत आहे...')
                          : tr('Use GPS', 'GPS वापरा')}
                      </span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={guestVillage}
                  onChange={(e) => setGuestVillage(e.target.value)}
                  placeholder={tr('e.g. village, taluka', 'उदा. गाव, तालुका')}
                  className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1.5">
                  {tr('Specialist', 'तज्ज्ञ निवडा')}
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                >
                  {team.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} — {t.specialty}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1.5">
                {tr('Product Enquiry (Optional)', 'उत्पादनाबाबत चौकशी (ऐच्छिक)')}
              </label>
              <select
                value={linkedProductId}
                onChange={(e) =>
                  setLinkedProductId(e.target.value ? Number(e.target.value) : '')
                }
                className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              >
                <option value="">
                  {tr('General crop or hardware question', 'सामान्य पीक किंवा साहित्य प्रश्न')}
                </option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price)} / {p.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9]">
                  {tr('Your Question or Crop Issue *', 'तुमचा प्रश्न किंवा पिकाची समस्या *')}
                </label>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={tr('Dictation language', 'बोलण्याची भाषा')}
                    value={speechLang}
                    onChange={(e) => setSpeechLang(e.target.value)}
                    disabled={dictatingTarget !== null}
                    className="min-h-[34px] rounded-md border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] px-2 text-xs text-[#354039] dark:text-[#CBD6CE] focus:outline-none focus:border-[#1B5E3A] disabled:opacity-60"
                  >
                    {SPEECH_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => toggleDictation('initial')}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dictatingTarget === 'initial'
                        ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                        : 'border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] text-[#354039] dark:text-[#CBD6CE] hover:bg-[#EEF2ED] dark:hover:bg-[#223027]'
                    }`}
                  >
                    {dictatingTarget === 'initial' ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" />
                        <span>{tr('Stop Listening', 'थांबवा')}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                        <span>{tr('Dictate', 'बोलून लिहा')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                required
                value={initialMessage}
                onChange={(e) => setInitialMessage(e.target.value)}
                placeholder={tr(
                  'Describe or dictate crop stage, pest symptoms, or hardware requirement. You can upload leaf photos inside the chat.',
                  'पिकाची अवस्था, कीड-रोग लक्षणे किंवा लागणारे साहित्य लिहा किंवा माइकने बोला.'
                )}
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] p-3.5 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              />
              {dictatingTarget === 'initial' && (
                <p className="mt-1.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5] font-medium">
                  {tr('Listening', 'ऐकत आहे')} ({SPEECH_LANGUAGES.find((l) => l.code === speechLang)?.label})
                  {interimTranscript ? ` · "${interimTranscript}"` : '...'}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>
                {loading
                  ? tr('Starting Chat...', 'चॅट सुरू होत आहे...')
                  : tr('Start Consultation', 'सल्ला सुरू करा')}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* Mode 2: Recover Past Conversation (When already signed in) */}
      {isFarmerAuthenticated && mode === 'recover' && (
        <div className="max-w-lg rounded-xl border border-[#E4E6E0] dark:border-[#26322B] bg-white dark:bg-[#151D18] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-[#1B5E3A] dark:text-[#6EE7B7] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr('Recover Conversation by Code', 'रिकव्हरी कोडने संभाषण उघडा')}
              </h2>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-1">
                {tr(
                  'Enter a previous Recovery Code and mobile number to add it here.',
                  'जुने संभाषण जोडण्यासाठी रिकव्हरी कोड आणि मोबाईल नंबर टाका.'
                )}
              </p>
            </div>
          </div>

          <form onSubmit={handleRecoverConversation} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1.5">
                {tr('Recovery Code *', 'रिकव्हरी कोड *')}
              </label>
              <input
                type="text"
                required
                value={recoveryCodeInput}
                onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. KRS-7X92M"
                className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm font-mono uppercase text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#E7EFE9] mb-1.5">
                {tr('Mobile Number *', 'मोबाईल नंबर *')}
              </label>
              <input
                type="tel"
                required
                value={recoveryMobileInput}
                onChange={(e) => setRecoveryMobileInput(e.target.value)}
                placeholder={tr('10-digit mobile used in chat', 'चॅटमध्ये वापरलेला १० अंकी मोबाईल')}
                className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm font-mono tabular-nums text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading
                ? tr('Verifying...', 'तपासत आहे...')
                : tr('Open My Conversation', 'माझे संभाषण उघडा')}
            </button>
          </form>
        </div>
      )}

      {/* Mode 3: Active Real-Time Chat Workspace */}
      {mode === 'active' && activeConv && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Conversation History Sidebar */}
          <aside className="lg:col-span-4 rounded-xl border border-[#E4E6E0] dark:border-[#26322B] bg-white dark:bg-[#151D18] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243129] pb-2.5">
              <span className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr('Your Consultations', 'तुमची संभाषणे')}
              </span>
              <span className="text-[11px] font-mono text-[#525E55] dark:text-[#9BB0A1]">
                {wsConnected ? tr('Live Sync', 'लाइव्ह') : tr('Connecting', 'जोडत आहे')}
              </span>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {conversations.map((conv) => {
                const staff = team.find((t) => t.id === conv.assignedStaffId);
                const isSelected = activeConv.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConv(conv)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1B5E3A] bg-[#F4F8F4] dark:bg-[#1B2B21] dark:border-[#4ADE80]/50'
                        : 'border-[#E4E6E0] dark:border-[#26322B] bg-[#FBFBF9] dark:bg-[#19221D] hover:bg-white dark:hover:bg-[#1E2922]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                        {staff ? staff.fullName : tr('Kendra Team', 'केंद्र टीम')}
                      </span>
                      <span className="text-[11px] font-mono text-[#525E55] dark:text-[#9BB0A1]">
                        {conv.recoveryCode}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                      <span className="truncate">{staff?.specialty || tr('Support', 'मदत')}</span>
                      {(conv.unreadForGuest ?? 0) > 0 && (
                        <span className="font-mono font-semibold text-[#1B5E3A] dark:text-[#6EE7B7]">
                          {conv.unreadForGuest} {tr('new', 'नवीन')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Chat Thread */}
          <section className="lg:col-span-8 rounded-xl border border-[#E4E6E0] dark:border-[#26322B] bg-white dark:bg-[#151D18] flex flex-col min-h-[520px] max-h-[680px]">
            {/* Chat Header */}
            <div className="p-4 border-b border-[#E4E6E0] dark:border-[#243129] flex flex-wrap items-center justify-between gap-3 bg-[#FBFBF9] dark:bg-[#19221D] rounded-t-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full overflow-hidden bg-[#EEF2ED] dark:bg-[#223027] shrink-0">
                  <SafeImage
                    src={assignedStaff?.photoUrl}
                    alt={assignedStaff?.fullName || 'Staff'}
                  />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                    {assignedStaff?.fullName || tr('Kendra Team', 'केंद्र टीम')} ·{' '}
                    <span className="font-normal text-[#525E55] dark:text-[#A5B5AA]">
                      {assignedStaff?.specialty || tr('Agronomy Support', 'कृषी मार्गदर्शन')}
                    </span>
                  </h2>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    {activeConv.farmerLoginId ? `@${activeConv.farmerLoginId} · ` : ''}
                    {activeConv.guestName} ({activeConv.guestMobile})
                  </p>
                </div>
              </div>

              {activeConv.recoveryCode && (
                <button
                  type="button"
                  onClick={() => copyRecoveryCode(activeConv.recoveryCode!)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#131B16] px-3 py-1.5 text-xs font-mono text-[#18201B] dark:text-[#E7EFE9] hover:bg-[#F3F4F1] dark:hover:bg-[#1D2821] cursor-pointer"
                >
                  <span>
                    {tr('Code:', 'कोड:')} {activeConv.recoveryCode}
                  </span>
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#525E55] dark:text-[#9BB0A1]" />
                  )}
                </button>
              )}
            </div>

            {/* Messages Feed */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#FBFBF9] dark:bg-[#101612]">
              {messages.map((msg) => {
                const isMine = msg.senderType === 'guest';
                const linkedProd = msg.productId
                  ? products.find((p) => p.id === msg.productId)
                  : null;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[72%] rounded-xl px-4 py-3 text-sm space-y-2 ${
                        isMine
                          ? 'bg-[#1B5E3A] text-white'
                          : 'bg-white dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#26322B] text-[#18201B] dark:text-[#F1F5F2]'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[11px] font-semibold text-[#1B5E3A] dark:text-[#6EE7B7]">
                          {msg.senderName}
                        </p>
                      )}

                      {linkedProd && (
                        <div
                          className={`rounded-lg p-2.5 text-xs flex items-center gap-2.5 ${
                            isMine
                              ? 'bg-white/15 text-white'
                              : 'bg-[#F3F4F1] dark:bg-[#1F2C24] text-[#18201B] dark:text-[#F1F5F2]'
                          }`}
                        >
                          <Package className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{linkedProd.name}</p>
                            <p className="opacity-85 font-mono tabular-nums">
                              {formatINR(linkedProd.price)} / {linkedProd.unit}
                            </p>
                          </div>
                        </div>
                      )}

                      {msg.attachments?.map((att) => (
                        <div
                          key={att.id}
                          className="rounded-lg overflow-hidden border border-black/10 max-w-xs"
                        >
                          <SafeImage
                            src={att.imageUrl}
                            alt={att.fileName || 'Crop photo'}
                            className="w-full max-h-60 object-cover"
                          />
                        </div>
                      ))}

                      {msg.body && <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>}

                      <div
                        className={`flex items-center justify-end gap-1.5 text-[10px] font-mono tabular-nums ${
                          isMine ? 'text-white/75' : 'text-[#707D73] dark:text-[#839689]'
                        }`}
                      >
                        <span>{formatTime(msg.createdAt)}</span>
                        {isMine &&
                          (msg.isSeen ? (
                            <CheckCheck className="w-3.5 h-3.5" aria-label="Seen" />
                          ) : (
                            <Check className="w-3.5 h-3.5" aria-label="Sent" />
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendMessage}
              className="p-3.5 border-t border-[#E4E6E0] dark:border-[#243129] bg-white dark:bg-[#151D18] rounded-b-xl space-y-2.5"
            >
              {(pendingPhotoUrl || composerProductId) && (
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  {pendingPhotoUrl && (
                    <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#D4DCD5] dark:border-[#2E3D34]">
                      <SafeImage src={pendingPhotoUrl} alt="Pending upload" />
                      <button
                        type="button"
                        onClick={() => setPendingPhotoUrl('')}
                        className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5 cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {composerProductId && (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] px-3 py-1.5 text-xs">
                      <Package className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                      <span>
                        {products.find((p) => p.id === composerProductId)?.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setComposerProductId('')}
                        className="text-[#525E55] dark:text-[#9BB0A1] hover:text-[#18201B] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {showProductPicker && (
                <select
                  value={composerProductId}
                  onChange={(e) =>
                    setComposerProductId(e.target.value ? Number(e.target.value) : '')
                  }
                  className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] px-3 text-xs text-[#18201B] dark:text-[#F1F5F2]"
                >
                  <option value="">{tr('Attach a product enquiry...', 'उत्पादन चौकशी जोडा...')}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatINR(p.price)}
                    </option>
                  ))}
                </select>
              )}

              {dictatingTarget === 'composer' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1616] px-3 py-2 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-medium truncate">
                      {tr('Listening', 'ऐकत आहे')} ({SPEECH_LANGUAGES.find((l) => l.code === speechLang)?.label})
                      {interimTranscript
                        ? `: "${interimTranscript}"`
                        : ` — ${tr('speak to dictate...', 'बोलून लिहिण्यासाठी बोला...')}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={stopDictation}
                    className="font-semibold underline shrink-0 cursor-pointer"
                  >
                    {tr('Stop', 'थांबवा')}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] text-[#354039] dark:text-[#CBD6CE] hover:bg-[#EEF2ED] dark:hover:bg-[#223027] cursor-pointer shrink-0"
                  title={tr('Upload crop or leaf photo', 'पीक किंवा पानाचा फोटो पाठवा')}
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowProductPicker((prev) => !prev)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] text-[#354039] dark:text-[#CBD6CE] hover:bg-[#EEF2ED] dark:hover:bg-[#223027] cursor-pointer shrink-0"
                  title={tr('Attach product enquiry', 'उत्पादन जोडा')}
                >
                  <Package className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleDictation('composer')}
                  className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    dictatingTarget === 'composer'
                      ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] text-[#354039] dark:text-[#CBD6CE] hover:bg-[#EEF2ED] dark:hover:bg-[#223027]'
                  }`}
                  title={tr('Dictate message with microphone', 'माइकने संदेश बोला')}
                >
                  {dictatingTarget === 'composer' ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4 text-[#1B5E3A] dark:text-[#6EE7B7]" />
                  )}
                </button>
                <select
                  aria-label={tr('Dictation language', 'बोलण्याची भाषा')}
                  value={speechLang}
                  onChange={(e) => setSpeechLang(e.target.value)}
                  disabled={dictatingTarget !== null}
                  className="hidden sm:block min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-[#FBFBF9] dark:bg-[#1B251F] px-2 text-xs text-[#354039] dark:text-[#CBD6CE] focus:outline-none focus:border-[#1B5E3A] disabled:opacity-60 shrink-0"
                >
                  <option value="en-IN">EN</option>
                  <option value="mr-IN">MR</option>
                  <option value="hi-IN">HI</option>
                </select>
                <input
                  type="text"
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder={
                    uploadingPhoto
                      ? tr('Uploading crop photo...', 'फोटो अपलोड होत आहे...')
                      : dictatingTarget === 'composer'
                      ? tr('Listening to your voice...', 'तुमचा आवाज ऐकत आहे...')
                      : tr('Type or dictate your message...', 'संदेश लिहा किंवा माइकने बोला...')
                  }
                  className="flex-1 min-w-0 min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2E3D34] bg-white dark:bg-[#1B251F] px-3.5 text-sm text-[#18201B] dark:text-[#F1F5F2] focus:outline-none focus:border-[#1B5E3A]"
                />
                <button
                  type="submit"
                  disabled={uploadingPhoto}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 text-sm font-medium text-white hover:bg-[#154A2E] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{tr('Send', 'पाठवा')}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};
