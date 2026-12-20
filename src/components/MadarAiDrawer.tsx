import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Volume2,
  Paperclip,
  Image as ImageIcon,
  X,
  Bot,
  Loader2,
  FileText,
  Sparkles,
  StopCircle,
} from 'lucide-react';
import { ActivePersona, ChatMessage } from '../types/madar';

interface MadarAiPanelProps {
  persona: ActivePersona;
  contextSummary: string;
  compact?: boolean;
  onClose?: () => void;
  initialPrompt?: string;
}

const MODEL_OPTIONS = [
  { id: 'gemini-helium', label: 'متوازن (عام ومستندات)' },
  { id: 'gemini-3.5-flash-lite', label: 'سريع جداً' },
  { id: 'gemini-4-neon', label: 'متقدم (رياضيات وصور)' },
  { id: 'gemini-4-carbon', label: 'تحليل عميق' },
] as const;

function pcmToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function getRoleIntro(persona: ActivePersona): string {
  switch (persona.role) {
    case 'teacher':
      return `مرحباً أستاذ/ة ${persona.displayName}. نطاقي معك محصور حصراً في تخصصك (${persona.specialty || 'المعين'}) والفصول التي تدرسها (${persona.assignedClasses?.join('، ') || 'المعينة'}). كيف أساعدك اليوم في التحضير أو الخطط أو الاختبارات؟`;
    case 'student':
      return `أهلاً بك يا ${persona.displayName}! أنا معلمك الخصوصي «مدار الذكي» لصفك (${persona.gradeLevel || ''} - ${persona.className || ''}). اسألني عن جدولك اليومي أو أي درس في المنهج السعودي وسأبسطه لك خطوة بخطوة.`;
    case 'parent':
      return `أهلاً بك ولي الأمر الكريم ${persona.displayName}. أساعدك في متابعة الأبناء وحضورهم وخططهم الأسبوعية واختباراتهم القادمة.`;
    case 'school_admin':
      return `أهلاً بسعادة المدير ${persona.displayName}. أنا ذراعك التنفيذي في ${persona.schoolName}: اطلب صياغة تعميم رسمي، تحليل نتائج الفصول، محضر اجتماع، أو تجهيز رسائل الخطط الأسبوعية لتيليجرام.`;
    default:
      return `مرحباً بك في الإدارة العامة لمنصة مدار التعليمية. أساعدك في مراجعة طلبات إنشاء المدارس، مؤشرات الاستخدام، الباقات، وإدارة المناهج السعودية.`;
  }
}

function getQuickPrompts(persona: ActivePersona): string[] {
  if (persona.role === 'teacher') {
    return [
      `أعد تحضير درس من منهج ${persona.specialty || 'المادة'} لصف ${persona.gradeLevel || ''}`,
      `ما حالة الخطط الأسبوعية لفصولي (${persona.assignedClasses?.join(' و ') || ''})؟`,
      'اقترح 3 أسئلة تقويمية سريعة لدرسي القادم',
    ];
  }
  if (persona.role === 'student') {
    return [
      'ما هو جدولي الدراسي اليوم؟',
      'اشرح لي درس ضرب وحيدات الحد بأسلوب بسيط',
      'ما الاختبارات المتاحة لي حالياً؟',
    ];
  }
  if (persona.role === 'school_admin') {
    return [
      'حلّل وضع المدرسة والخطط الأسبوعية والطلاب الذين يحتاجون متابعة',
      'اكتب تعميماً رسمياً لأولياء الأمور بموعد الاختبارات الدورية',
      'جهّز محضر اجتماع الهيئة التعليمية لمناقشة نتائج التحصيل',
    ];
  }
  if (persona.role === 'parent') {
    return [
      'أعطني ملخصاً عن حضور ومعدل ابني ومواعيد اختباراته',
      'ما هي دروس هذا الأسبوع لصف ابني؟',
    ];
  }
  return [
    'قيّم طلبات إنشاء المدارس الجديدة الحالية',
    'قارن استهلاك الذكاء الاصطناعي وعدد الطلاب بين المدارس المفعلة',
  ];
}

export const MadarAiPanel: React.FC<MadarAiPanelProps> = ({
  persona,
  contextSummary,
  compact = false,
  onClose,
  initialPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'voice' | 'files'>('chat');
  const [model, setModel] = useState<string>('gemini-helium');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: getRoleIntro(persona),
      timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState(initialPrompt || '');
  const [loading, setLoading] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Document & image analysis state
  const [filePrompt, setFilePrompt] = useState('');
  const [fileResult, setFileResult] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  // Live Voice Conversation state (gemini-4-live)
  const [liveActive, setLiveActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>('جاهز لبدء محادثة صوتية مباشرة');
  const [liveTranscripts, setLiveTranscripts] = useState<{ role: 'user' | 'ai'; text: string }[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages([
      {
        id: `welcome-${persona.role}-${persona.displayName}`,
        role: 'assistant',
        text: getRoleIntro(persona),
        timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, [persona.role, persona.displayName, persona.schoolName]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      stopLiveVoice();
    };
  }, []);

  async function sendMessage(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;
    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: content,
      timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: content,
          model,
          history: nextHistory
            .filter((m) => m.id !== 'welcome' && !m.id.startsWith('welcome-'))
            .slice(-10)
            .map((m) => ({ role: m.role, text: m.text })),
          persona: {
            role: persona.role,
            displayName: persona.displayName,
            schoolName: persona.schoolName,
            specialty: persona.specialty,
            gradeLevel: persona.gradeLevel,
            className: persona.className,
            assignedClasses: persona.assignedClasses,
            subjects: persona.subjects,
          },
          contextSummary,
        }),
      });
      const data = (await resp.json()) as { reply?: string; error?: string; model?: string };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'تعذر الحصول على رد من مدار الذكي.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply || '',
          model: data.model,
          timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال.');
    } finally {
      setLoading(false);
    }
  }

  async function speakMessage(msg: ChatMessage) {
    if (speakingId === msg.id) {
      audioPlayerRef.current?.pause();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(msg.id);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.text }),
      });
      const data = (await resp.json()) as { audioBase64?: string; error?: string };
      if (!resp.ok || !data.audioBase64) {
        throw new Error(data.error || 'تعذر توليد الصوت.');
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      await audio.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'فشلت القراءة الصوتية.');
      setSpeakingId(null);
    }
  }

  async function handleDocumentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setFileLoading(true);
    setFileResult(null);
    setErrorMsg(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('تعذر قراءة الملف.'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/ai/analyze-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
          prompt: filePrompt,
        }),
      });
      const data = (await resp.json()) as { analysis?: string; error?: string };
      if (!resp.ok || data.error) throw new Error(data.error || 'فشل تحليل المستند.');
      setFileResult(data.analysis || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحليل الملف.');
    } finally {
      setFileLoading(false);
      e.target.value = '';
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setFileLoading(true);
    setFileResult(null);
    setErrorMsg(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/ai/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Data,
          mimeType: file.type || 'image/jpeg',
          prompt: filePrompt,
          gradeLevel: persona.gradeLevel,
          subject: persona.specialty,
        }),
      });
      const data = (await resp.json()) as { analysis?: string; error?: string };
      if (!resp.ok || data.error) throw new Error(data.error || 'فشل تحليل الصورة.');
      setFileResult(data.analysis || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحليل الصورة.');
    } finally {
      setFileLoading(false);
      e.target.value = '';
    }
  }

  function playPcm24k(base64Pcm: string) {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    const binary = atob(base64Pcm);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 0x8000;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
  }

  async function startLiveVoice() {
    setErrorMsg(null);
    setLiveStatus('جاري الاتصال بـ مدار الذكي الصوتي...');
    setLiveTranscripts([]);
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/live-ws?role=${encodeURIComponent(persona.role)}&school=${encodeURIComponent(persona.schoolName)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data) as {
          ready?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          error?: string;
        };
        if (msg.ready) {
          setLiveActive(true);
          setLiveStatus('متصل — تكلّم الآن وسيرد عليك مدار الذكي مباشرة');
        }
        if (msg.audio) playPcm24k(msg.audio);
        if (msg.inputTranscript) {
          setLiveTranscripts((prev) => [...prev.slice(-12), { role: 'user', text: msg.inputTranscript! }]);
        }
        if (msg.outputTranscript) {
          setLiveTranscripts((prev) => [...prev.slice(-12), { role: 'ai', text: msg.outputTranscript! }]);
        }
        if (msg.error) {
          setErrorMsg(msg.error);
          stopLiveVoice();
        }
      };

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(inputCtx.destination);
        processor.onaudioprocess = (e) => {
          if (ws.readyState === WebSocket.OPEN) {
            const b64 = pcmToBase64(e.inputBuffer.getChannelData(0));
            ws.send(JSON.stringify({ audio: b64 }));
          }
        };
      };

      ws.onclose = () => {
        setLiveActive(false);
        setLiveStatus('انتهت الجلسة الصوتية');
      };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تفعيل الميكروفون أو بدء المحادثة الصوتية.');
      stopLiveVoice();
    }
  }

  function stopLiveVoice() {
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    inputCtxRef.current?.close().catch(() => {});
    outputCtxRef.current?.close().catch(() => {});
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    setLiveActive(false);
  }

  return (
    <div
      className={`flex flex-col bg-white dark:bg-slate-900 ${
        compact
          ? 'h-full border-r border-slate-200 dark:border-slate-800'
          : 'rounded-xl border border-slate-200 dark:border-slate-800 min-h-[660px]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-violet-700 text-white flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">مدار الذكي</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {persona.role === 'teacher'
                ? `نطاق: ${persona.specialty || 'المعلم'} · ${persona.assignedClasses?.join('، ') || ''}`
                : persona.role === 'student'
                ? `نطاق: ${persona.gradeLevel || ''} · ${persona.className || ''}`
                : persona.schoolName}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'chat'
                ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            محادثة ذكية
          </button>
          <button
            onClick={() => setActiveTab('voice')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'voice'
                ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            صوت مباشر
          </button>
          <button
            onClick={() => setActiveTab('files')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'files'
                ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            تحليل ملفات وصور
          </button>
        </div>

        {activeTab === 'chat' && !compact && (
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-600"
          >
            {MODEL_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {errorMsg && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* CHAT TAB */}
      {activeTab === 'chat' && (
        <>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#0a2540] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  <div
                    className={`mt-2 flex items-center justify-between gap-4 text-[11px] ${
                      msg.role === 'user' ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span className="tabular-nums">{msg.timestamp}</span>
                    {msg.role === 'assistant' && (
                      <button
                        onClick={() => speakMessage(msg)}
                        className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400 hover:underline font-medium"
                      >
                        {speakingId === msg.id ? (
                          <>
                            <StopCircle className="w-3.5 h-3.5" />
                            إيقاف
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            استماع
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-end">
                <div className="inline-flex items-center gap-2 rounded-xl px-4 py-3 bg-violet-50 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  مدار الذكي يراجع قاعدة بيانات المدرسة والمنهج السعودي...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick prompts */}
          <div className="px-4 pb-2 flex items-center gap-2 overflow-x-auto">
            {getQuickPrompts(persona).map((prompt) => (
              <button
                key={prompt}
                onClick={() => sendMessage(prompt)}
                className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-violet-50 hover:text-violet-700 dark:hover:bg-violet-950/50 dark:hover:text-violet-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل مدار الذكي عن المدرسة أو المنهج أو اطلب تنفيذ مهمة..."
              className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-lg bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Send className="w-4 h-4 rotate-180" />
              إرسال
            </button>
          </form>
        </>
      )}

      {/* LIVE VOICE TAB */}
      {activeTab === 'voice' && (
        <div className="flex-1 flex flex-col items-center justify-between p-6 text-center">
          <div className="max-w-md space-y-3 mt-4">
            <div
              className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center transition-colors ${
                liveActive
                  ? 'bg-violet-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {liveActive ? <Mic className="w-9 h-9" /> : <MicOff className="w-9 h-9" />}
            </div>
            <h4 className="font-bold text-base text-slate-900 dark:text-white">
              محادثة صوتية مباشرة مع مدار الذكي
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {liveStatus}
            </p>
            <div className="pt-2">
              {!liveActive ? (
                <button
                  onClick={startLiveVoice}
                  className="px-6 py-2.5 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Mic className="w-4 h-4" />
                  بدء المحادثة الصوتية
                </button>
              ) : (
                <button
                  onClick={stopLiveVoice}
                  className="px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <StopCircle className="w-4 h-4" />
                  إنهاء المحادثة
                </button>
              )}
            </div>
          </div>

          <div className="w-full mt-6 text-right space-y-2 max-h-56 overflow-y-auto border-t border-slate-200 dark:border-slate-800 pt-4">
            {liveTranscripts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center">
                سيظهر هنا نص الحوار المباشر بينك وبين مدار الذكي فور بدء التحدث.
              </p>
            ) : (
              liveTranscripts.map((t, idx) => (
                <div
                  key={idx}
                  className={`text-xs px-3 py-2 rounded-lg ${
                    t.role === 'user'
                      ? 'bg-[#0a2540] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="font-bold ml-1">{t.role === 'user' ? 'أنت:' : 'مدار الذكي:'}</span>
                  {t.text}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT & IMAGE ANALYSIS TAB */}
      {activeTab === 'files' && (
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              تحليل المستندات والملفات والصور التعليمية
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ارفع ملفات PDF أو Word أو Excel أو PowerPoint لتلخيصها واستخراج بياناتها، أو ارفع صورة مسألة رياضية أو ورقة عمل لشرحها خطوة بخطوة.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              سؤال أو طلب محدد حول الملف / الصورة (اختياري)
            </label>
            <input
              type="text"
              value={filePrompt}
              onChange={(e) => setFilePrompt(e.target.value)}
              placeholder="مثال: لخّص النقاط الرئيسية، أو حل المسألة الرياضية الموضحة في الصورة..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.xls,.pptx,.csv,.txt"
              onChange={handleDocumentUpload}
              className="hidden"
            />
            <button
              onClick={() => docInputRef.current?.click()}
              disabled={fileLoading}
              className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-teal-600 transition-colors"
            >
              <Paperclip className="w-6 h-6 text-[#008b9a]" />
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                رفع مستند (PDF / Word / Excel / PPTX)
              </span>
              <span className="text-xs text-slate-500">تلخيص واستخراج البيانات المنظمة</span>
            </button>

            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              onClick={() => imgInputRef.current?.click()}
              disabled={fileLoading}
              className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-violet-600 transition-colors"
            >
              <ImageIcon className="w-6 h-6 text-violet-700 dark:text-violet-400" />
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                رفع صورة تعليمية أو مسألة
              </span>
              <span className="text-xs text-slate-500">تحليل وشرح بصري متقدم</span>
            </button>
          </div>

          {fileLoading && (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              جاري فحص وتحليل «{selectedFileName}» بواسطة مدار الذكي...
            </div>
          )}

          {fileResult && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <FileText className="w-4 h-4 text-[#008b9a]" />
                  نتيجة تحليل: {selectedFileName}
                </span>
                <span className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  مدار الذكي
                </span>
              </div>
              <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                {fileResult}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
