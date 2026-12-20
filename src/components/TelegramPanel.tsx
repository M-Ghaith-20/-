import React, { useState, useEffect } from 'react';
import {
  Send,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Plus,
  Bot,
  MessageSquare,
  Loader2,
  Link2,
  Unlink,
} from 'lucide-react';
import { TelegramGroup, TelegramLog, WeeklyPlan } from '../types/madar';

interface TelegramPanelProps {
  schoolId: string;
  schoolName: string;
  statsSummary: string;
  plans: WeeklyPlan[];
  scheduleSummary: string;
  onBroadcastPlans: (chatIds?: string[]) => Promise<void>;
  sendingPlans: boolean;
}

export const TelegramPanel: React.FC<TelegramPanelProps> = ({
  schoolId,
  schoolName,
  statsSummary,
  plans,
  scheduleSummary,
  onBroadcastPlans,
  sendingPlans,
}) => {
  const [tokenInput, setTokenInput] = useState('');
  const [connected, setConnected] = useState(false);
  const [hasEnvToken, setHasEnvToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState<string | null>(null);
  const [botUsername, setBotUsername] = useState<string | null>(null);
  const [botName, setBotName] = useState<string | null>(null);
  const [groups, setGroups] = useState<TelegramGroup[]>([]);
  const [logs, setLogs] = useState<TelegramLog[]>([]);
  const [autoReply, setAutoReply] = useState(true);

  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupChatId, setNewGroupChatId] = useState('');
  const [announcementChatId, setAnnouncementChatId] = useState('');
  const [announcementText, setAnnouncementText] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const plansSummary = plans
    .filter((p) => p.status === 'approved' || p.status === 'sent')
    .map((p) => `${p.subject} (${p.gradeLevel} ${p.className}) — الأسبوع ${p.weekNumber}`)
    .join('\n');

  async function fetchStatus() {
    try {
      const resp = await fetch(`/api/telegram/status?schoolId=${encodeURIComponent(schoolId)}`);
      const data = await resp.json();
      setConnected(Boolean(data.connected));
      setHasEnvToken(data.source === 'env_secret' || Boolean(data.hasToken));
      setMaskedToken(data.maskedToken || null);
      setBotUsername(data.botUsername || null);
      setBotName(data.botName || null);
      if (Array.isArray(data.groups) && data.groups.length > 0) {
        setGroups(
          data.groups.map((g: any) => ({
            id: g.id,
            title: g.title,
            chatId: g.chatId,
            type: g.type || 'school',
            autoSendPlans: g.autoSendPlans ?? true,
            aiAutoReply: g.aiAutoReply ?? true,
            lastMessageAt: g.lastMessageAt,
          }))
        );
        if (!announcementChatId) setAnnouncementChatId(data.groups[0].chatId);
      }
      if (Array.isArray(data.logs)) setLogs(data.logs);
    } catch {
      // ignore initial check errors
    }
  }

  useEffect(() => {
    fetchStatus();
  }, [schoolId]);

  async function handleConnect(useEnvToken = false) {
    setBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/telegram/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId,
          token: useEnvToken ? undefined : tokenInput.trim(),
          useEnvToken,
          schoolContext: {
            schoolName,
            statsSummary,
            plansSummary: plansSummary || 'لا توجد خطط معتمدة بعد.',
            scheduleSummary,
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر ربط البوت.');
      setConnected(true);
      setMaskedToken(data.maskedToken);
      setBotUsername(data.botUsername);
      setBotName(data.botName);
      setTokenInput('');
      setFeedback({
        type: 'ok',
        text: `تم ربط البوت @${data.botUsername || data.botName} بنجاح وهو جاهز لإدارة المجموعات واستقبال رسائل «مدار الذكي».`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'فشل الاتصال ببوت تيليجرام.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    try {
      await fetch('/api/telegram/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId }),
      });
      setConnected(false);
      setBotUsername(null);
      setBotName(null);
      setMaskedToken(null);
      setFeedback({ type: 'ok', text: 'تم فصل البوت عن هذه المدرسة.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncUpdates() {
    setBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/telegram/sync-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId,
          autoReplyEnabled: autoReply,
          schoolContext: {
            schoolName,
            statsSummary,
            plansSummary: plansSummary || 'لا توجد خطط معتمدة بعد.',
            scheduleSummary,
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر جلب الرسائل.');
      if (Array.isArray(data.groups)) {
        setGroups(
          data.groups.map((g: any) => ({
            id: g.id,
            title: g.title,
            chatId: g.chatId,
            type: g.type || 'school',
            autoSendPlans: g.autoSendPlans ?? true,
            aiAutoReply: g.aiAutoReply ?? true,
            lastMessageAt: g.lastMessageAt,
          }))
        );
        if (!announcementChatId && data.groups[0]?.chatId) {
          setAnnouncementChatId(data.groups[0].chatId);
        }
      }
      if (Array.isArray(data.logs)) setLogs(data.logs);
      setFeedback({
        type: 'ok',
        text: `تمت المزامنة: ${data.processed} رسالة واردة، وأرسل مدار الذكي ${data.replied} رداً ذكياً.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'فشلت مزامنة التحديثات.',
      });
    } finally {
      setBusy(false);
    }
  }

  function addManualGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupTitle.trim() || !newGroupChatId.trim()) return;
    const grp: TelegramGroup = {
      id: `manual-${Date.now()}`,
      title: newGroupTitle.trim(),
      chatId: newGroupChatId.trim(),
      type: 'school',
      autoSendPlans: true,
      aiAutoReply: true,
    };
    setGroups((prev) => [grp, ...prev]);
    setAnnouncementChatId(grp.chatId);
    setNewGroupTitle('');
    setNewGroupChatId('');
  }

  async function handleSendAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!announcementChatId.trim() || !announcementText.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/telegram/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId,
          chatId: announcementChatId.trim(),
          chatTitle: groups.find((g) => g.chatId === announcementChatId.trim())?.title,
          text: announcementText.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر إرسال الرسالة.');
      setLogs((prev) => [data.log, ...prev]);
      setAnnouncementText('');
      setFeedback({ type: 'ok', text: 'تم إرسال الرسالة إلى مجموعة تيليجرام بنجاح.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'فشل الإرسال.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            تكامل بوت تيليجرام وإدارة المجموعات
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            اربط بوت المدرسة الرسمي لإرسال الخطط الأسبوعية تلقائياً، وقراءة رسائل المجموعات، وتمكين «مدار الذكي» من الرد مباشرة عبر تيليجرام.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleSyncUpdates}
            disabled={busy || !connected}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            مزامنة الرسائل والمجموعات
          </button>
          <button
            onClick={() => onBroadcastPlans(groups.filter((g) => g.autoSendPlans).map((g) => g.chatId))}
            disabled={sendingPlans || !connected}
            className="px-4 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            {sendingPlans ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 rotate-180" />}
            إرسال الخطط الأسبوعية
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Bot Connection Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0a2540] text-white flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 dark:text-white">
                {connected ? `متصل: ${botName || 'بوت مدار'} ${botUsername ? `(@${botUsername})` : ''}` : 'البوت غير متصل حالياً'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {maskedToken ? `التوكن المخفي: ${maskedToken}` : 'يُحفظ التوكن على الخادم فقط ولا يظهر في المتصفح'}
              </div>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoReply}
              onChange={(e) => setAutoReply(e.target.checked)}
              className="rounded border-slate-300 text-violet-700 focus:ring-violet-600"
            />
            تفعيل رد «مدار الذكي» التلقائي داخل المجموعات
          </label>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="أدخل توكن بوت تيليجرام من @BotFather لربطه بهذه المدرسة..."
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white dir-ltr text-left"
          />
          <button
            onClick={() => handleConnect(false)}
            disabled={busy || !tokenInput.trim()}
            className="px-4 py-2.5 rounded-lg bg-[#0a2540] hover:bg-[#133b63] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Link2 className="w-4 h-4" />
            ربط البوت واختبار الاتصال
          </button>
          {hasEnvToken && (
            <button
              onClick={() => handleConnect(true)}
              disabled={busy}
              className="px-4 py-2.5 rounded-lg border border-[#008b9a] text-[#008b9a] hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              استخدام التوكن المحفوظ
            </button>
          )}
          {connected && (
            <button
              onClick={handleDisconnect}
              disabled={busy}
              className="px-3 py-2.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Unlink className="w-4 h-4" />
              فصل
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          لإضافة البوت إلى مجموعة المدرسة: افتح إعدادات المجموعة في تيليجرام ← أضف البوت كمشرف ليتمكن من رؤية الرسائل وإرسال الخطط الأسبوعية ← ثم اضغط «مزامنة الرسائل والمجموعات» لاكتشاف معرّف المجموعة تلقائياً.
        </p>
      </div>

      {/* Groups & Quick Composer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">المجموعات المرتبطة</h3>

          <form onSubmit={addManualGroup} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              value={newGroupTitle}
              onChange={(e) => setNewGroupTitle(e.target.value)}
              placeholder="اسم المجموعة"
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newGroupChatId}
              onChange={(e) => setNewGroupChatId(e.target.value)}
              placeholder="Chat ID (مثل -100...)"
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold px-3 py-2 inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة
            </button>
          </form>

          {groups.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              لا توجد مجموعات مسجلة بعد. أضف البوت لمجموعة المدرسة واضغط «مزامنة الرسائل والمجموعات» أو أدخل معرّف المجموعة أعلاه.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {groups.map((grp) => (
                <div key={grp.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{grp.title}</div>
                    <div className="text-xs text-slate-500 tabular-nums mt-0.5">{grp.chatId}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs">
                    <button
                      onClick={() => setAnnouncementChatId(grp.chatId)}
                      className="text-[#008b9a] hover:underline font-semibold"
                    >
                      مراسلة
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            إرسال إعلان أو رسالة فورية لمجموعة
          </h3>
          <form onSubmit={handleSendAnnouncement} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                معرّف المجموعة (Chat ID)
              </label>
              <input
                type="text"
                value={announcementChatId}
                onChange={(e) => setAnnouncementChatId(e.target.value)}
                placeholder="-1001234567890"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                نص الإعلان / التعميم
              </label>
              <textarea
                rows={4}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="اكتب الرسالة التي سيقوم البوت بإرسالها لمجموعة المدرسة..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !connected || !announcementChatId.trim() || !announcementText.trim()}
              className="w-full py-2.5 rounded-lg bg-[#008b9a] hover:bg-[#007380] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4 rotate-180" />
              إرسال الآن إلى تيليجرام
            </button>
          </form>
        </div>
      </div>

      {/* Live Messages & Logs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#008b9a]" />
            سجل رسائل المجموعات وردود «مدار الذكي»
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">{logs.length} سجل</span>
        </div>

        {logs.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500">
            لا توجد رسائل مسجلة في هذه الجلسة بعد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">الاتجاه</th>
                  <th className="py-2.5 px-2 font-semibold">المجموعة</th>
                  <th className="py-2.5 px-2 font-semibold">المرسل</th>
                  <th className="py-2.5 px-2 font-semibold">نص الرسالة</th>
                  <th className="py-2.5 px-2 font-semibold">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-2 font-semibold whitespace-nowrap">
                      {log.direction === 'inbound' ? 'واردة' : 'صادرة'} · {log.status === 'replied' ? 'رد ذكي' : log.status === 'sent' ? 'تم الإرسال' : log.status === 'failed' ? 'فشل' : 'مستلمة'}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">{log.chatTitle}</td>
                    <td className="py-2.5 px-2 whitespace-nowrap text-slate-500">{log.sender || '-'}</td>
                    <td className="py-2.5 px-2 max-w-md truncate">{log.text}</td>
                    <td className="py-2.5 px-2 whitespace-nowrap text-slate-500 tabular-nums">
                      {new Date(log.timestamp).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
                    </td>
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
