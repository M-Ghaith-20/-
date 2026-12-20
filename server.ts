import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { z } from 'zod';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Dedicated module-scope Gemini SDK clients
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Per-school in-memory Telegram runtime store (never leaks raw tokens to client)
interface StoredTelegramState {
  token: string;
  botUsername?: string;
  botName?: string;
  botId?: number;
  lastUpdateId: number;
  groups: {
    id: string;
    title: string;
    chatId: string;
    type: string;
    autoSendPlans: boolean;
    aiAutoReply: boolean;
    lastMessageAt?: string;
  }[];
  logs: {
    id: string;
    direction: 'outbound' | 'inbound';
    chatTitle: string;
    chatId: string;
    text: string;
    sender?: string;
    status: 'sent' | 'failed' | 'received' | 'replied';
    timestamp: string;
  }[];
  schoolContext?: {
    schoolName: string;
    statsSummary: string;
    plansSummary: string;
    scheduleSummary: string;
  };
}

const telegramStates = new Map<string, StoredTelegramState>();
const TELEGRAM_TOKEN_REGEX = /^[0-9]{6,15}:[A-Za-z0-9_-]{30,50}$/;

function maskToken(token: string): string {
  if (!token || token.length < 10) return '****';
  return `${token.slice(0, 6)}****${token.slice(-4)}`;
}

function getEffectiveToken(schoolId: string): string | null {
  const schoolState = telegramStates.get(schoolId);
  if (schoolState?.token) return schoolState.token;
  if (process.env.TELEGRAM_BOT_TOKEN && TELEGRAM_TOKEN_REGEX.test(process.env.TELEGRAM_BOT_TOKEN.trim())) {
    return process.env.TELEGRAM_BOT_TOKEN.trim();
  }
  return null;
}

function getOrCreateTelegramState(schoolId: string, token?: string): StoredTelegramState | null {
  const existing = telegramStates.get(schoolId);
  if (existing) {
    if (token) existing.token = token;
    return existing;
  }
  const effective = token || getEffectiveToken(schoolId);
  if (!effective) return null;
  const created: StoredTelegramState = {
    token: effective,
    lastUpdateId: 0,
    groups: [],
    logs: [],
  };
  telegramStates.set(schoolId, created);
  return created;
}

async function callTelegramApi(
  token: string,
  method: 'getMe' | 'getUpdates' | 'sendMessage' | 'getChatMemberCount',
  payload?: Record<string, unknown>
) {
  if (!TELEGRAM_TOKEN_REGEX.test(token)) {
    throw new Error('صيغة توكن بوت تيليجرام غير صحيحة.');
  }
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
    signal: AbortSignal.timeout(12000),
  });
  const data = (await response.json()) as {
    ok: boolean;
    result?: unknown;
    description?: string;
    error_code?: number;
  };
  if (!data.ok) {
    throw new Error(data.description || 'تعذر الاتصال بواجهة Telegram Bot API.');
  }
  return data.result;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'تعذر الوصول لنموذج الذكاء الاصطناعي. يرجى التحقق من مفتاح API في إعدادات Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'تم الوصول لحد الاستخدام المؤقت لهذا النموذج. يمكنك التبديل إلى نموذج gemini-helium أو اختيار مفتاح مدفوع من Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'النموذج المطلوب غير متاح حالياً. جرب نموذج gemini-helium.',
    };
  }
  return {
    status: 500,
    message: raw.length > 260 ? 'حدث خطأ أثناء معالجة طلب الذكاء الاصطناعي.' : raw,
  };
}

function buildMadarSystemInstruction(persona: {
  role: string;
  displayName: string;
  schoolName: string;
  specialty?: string;
  gradeLevel?: string;
  className?: string;
  assignedClasses?: string[];
  subjects?: string[];
}, contextSummary: string): string {
  const baseHeader = `أنت «مدار الذكي» — المساعد التعليمي والإداري الرسمي داخل «منصة مدار التعليمية» في المملكة العربية السعودية (العام الدراسي 1447-1448هـ).
أجب دائماً باللغة العربية الفصيحة السلسة والمناسبة، وبأسلوب منظم وعملي يعتمد على البيانات الفعلية للمدرسة والمنهج السعودي الرسمي المرفق أدناه.
لا تختلق درجات أو طلاب أو حصص غير موجودة في البيانات المرفقة. ميّز بوضوح بين البيانات المسجلة في المنصة والاقتراحات التي تولدها.`;

  let roleScope = '';
  if (persona.role === 'teacher') {
    roleScope = `
نطاق صلاحيتك الصارم (وضع المعلم):
المستخدم الحالي هو المعلم/المعلمة: ${persona.displayName}
المدرسة: ${persona.schoolName}
التخصص والمادة المسموحة فقط: ${persona.specialty || (persona.subjects || []).join('، ')}
الفصول المعيّنة له فقط: ${(persona.assignedClasses || []).join('، ')}
قاعدة صارمة جداً: أجب المعلم حصراً ضمن تخصصه (${persona.specialty || 'المحدد'}) والفصول التي يدرسها (${(persona.assignedClasses || []).join('، ') || 'المعينة'}) فقط. إذا سأل عن مادة أخرى أو فصل لا يدرسه أو بيانات مالية/إدارية عامة للمنصة، اعتذر بلباقة وأوضح أن صلاحياته تقتصر على مواده وفصوله المسندة إليه.`;
  } else if (persona.role === 'student') {
    roleScope = `
نطاق صلاحيتك الصارم (وضع الطالب — المعلم الخصوصي الذكي):
المستخدم الحالي هو الطالب: ${persona.displayName}
المدرسة: ${persona.schoolName}
الصف الدراسي: ${persona.gradeLevel || 'غير محدد'}
الفصل: ${persona.className || 'غير محدد'}
قاعدة صارمة جداً: أجب الطالب بما يناسب مرحلته العمرية وصفه وفصله فقط. اشرح الدروس وبسّط المفاهيم وأعطِ تدريبات ومراجعات وبطاقات استذكار، وتجنب إعطاء حلول مباشرة للغش في الاختبارات النشطة، ووجّهه نحو الفهم خطوة بخطوة. لا تكشف بيانات طلاب آخرين أو تقارير المعلمين الإدارية.`;
  } else if (persona.role === 'parent') {
    roleScope = `
نطاق صلاحيتك (وضع ولي الأمر):
المستخدم الحالي هو ولي الأمر: ${persona.displayName}
المدرسة: ${persona.schoolName}
ساعده في متابعة أداء أبنائه وحضورهم وجداولهم وخططهم الأسبوعية واختباراتهم القادمة فقط دون كشف بيانات طلاب آخرين.`;
  } else if (persona.role === 'school_admin') {
    roleScope = `
نطاق صلاحيتك (وضع مدير المدرسة التنفيذي):
المستخدم الحالي هو مدير المدرسة: ${persona.displayName}
المدرسة: ${persona.schoolName}
أنت الذراع التنفيذي الذكي للمدير لإدارة كامل المدرسة: يمكنك صياغة التعاميم الرسمية، محاضر الاجتماعات، الخطابات المدرسية، تحليل أداء الفصول والطلاب المتعثرين، اقتراح خطط علاجية وإثرائية، تجهيز رسائل بوت تيليجرام للخطط الأسبوعية، وتنفيذ الأوامر الإدارية ومساعدته في كل مهام المدرسة.`;
  } else {
    roleScope = `
نطاق صلاحيتك (وضع مالك المنصة - Super Admin):
المستخدم الحالي هو: ${persona.displayName}
أنت تدير منصة مدار التعليمية متعددة المدارس بالكامل: ساعد في تقييم طلبات إنشاء المدارس الجديدة، مقارنة مؤشرات الاستخدام والباقات، إدارة مصادر المناهج السعودية والتقويم الدراسي، ومراقبة استقرار النظام.`;
  }

  return `${baseHeader}
${roleScope}

=== البيانات الحية الحالية من قاعدة بيانات منصة مدار ===
${contextSummary || 'لا توجد بيانات إضافية مرفقة.'}
=== نهاية البيانات ===`;
}

function extractSafeTextFromDoc(fileName: string, base64Data: string, mimeType: string): Promise<{ kind: 'inline' | 'text'; text?: string; mimeType: string }> {
  const lower = fileName.toLowerCase();
  const buffer = Buffer.from(base64Data, 'base64');

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv') || mimeType.includes('spreadsheet') || mimeType === 'text/csv') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetsText: string[] = [];
    for (const sheetName of workbook.SheetNames.slice(0, 5)) {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      sheetsText.push(`--- ورقة: ${sheetName} ---\n${csv}`);
    }
    return Promise.resolve({ kind: 'text', text: sheetsText.join('\n\n').slice(0, 45000), mimeType });
  }

  if (lower.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    return mammoth.extractRawText({ buffer }).then((res) => ({
      kind: 'text',
      text: res.value.slice(0, 45000),
      mimeType,
    }));
  }

  if (lower.endsWith('.txt') || mimeType === 'text/plain') {
    return Promise.resolve({ kind: 'text', text: buffer.toString('utf-8').slice(0, 45000), mimeType });
  }

  // PDF, PPTX, images passed as inlineData directly to Gemini
  return Promise.resolve({ kind: 'inline', mimeType: mimeType || 'application/pdf' });
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'منصة مدار التعليمية' });
});

// 1. Multi-turn Role-Scoped AI Chat ("مدار الذكي")
const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(4000) }))
    .max(24)
    .optional(),
  model: z.enum(['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-neon', 'gemini-4-carbon']).optional(),
  persona: z.object({
    role: z.enum(['super_admin', 'school_admin', 'teacher', 'student', 'parent']),
    displayName: z.string().max(160),
    schoolName: z.string().max(200),
    specialty: z.string().max(120).optional(),
    gradeLevel: z.string().max(120).optional(),
    className: z.string().max(80).optional(),
    assignedClasses: z.array(z.string()).max(30).optional(),
    subjects: z.array(z.string()).max(20).optional(),
  }),
  contextSummary: z.string().max(16000).optional(),
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات المحادثة غير مكتملة أو غير صالحة.' });
    }
    const { message, history = [], model = 'gemini-helium', persona, contextSummary = '' } = parsed.data;

    const systemInstruction = buildMadarSystemInstruction(persona, contextSummary);
    const inputBlocks = [
      ...history.map((turn) =>
        turn.role === 'user'
          ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: turn.text }] }
          : { type: 'model_output' as const, content: [{ type: 'text' as const, text: turn.text }] }
      ),
      { type: 'user_input' as const, content: [{ type: 'text' as const, text: message }] },
    ];

    const interaction = await ai.interactions.create({
      model,
      input: inputBlocks,
      system_instruction: systemInstruction,
      store: false,
    });

    res.json({
      reply: interaction.output_text || 'تمت المعالجة بنجاح.',
      model,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Document & File Analysis (PDF, DOCX, XLSX, PPTX) with gemini-helium
app.post('/api/ai/analyze-document', async (req, res) => {
  try {
    const { fileName, mimeType, base64Data, prompt } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      prompt?: string;
    };
    if (!fileName || !base64Data) {
      return res.status(400).json({ error: 'يرجى رفع ملف صالح للتحليل.' });
    }

    const extracted = await extractSafeTextFromDoc(fileName, base64Data, mimeType || 'application/pdf');
    const userPrompt = prompt?.trim() || 'لخّص أهم النقاط واستخرج البيانات والجداول والتوصيات التعليمية من هذا الملف بدقة وبصيغة عربية واضحة ومنظمة.';

    const input =
      extracted.kind === 'text'
        ? `اسم الملف: ${fileName}\n\nالمحتوى المستخرج:\n${extracted.text}\n\nالمطلوب:\n${userPrompt}`
        : [
            {
              type: 'document' as const,
              mime_type: extracted.mimeType,
              data: base64Data,
            },
            {
              type: 'text' as const,
              text: `اسم الملف: ${fileName}\n${userPrompt}`,
            },
          ];

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      system_instruction:
        'أنت «مدار الذكي» محلل المستندات التعليمية الرسمي في منصة مدار التعليمية. استخرج النقاط الرئيسية، الأرقام، الجداول، وأي مهام أو توصيات من الملف بدقة باللغة العربية الواضحة.',
      store: false,
    });

    res.json({ analysis: interaction.output_text || 'لم يتم استخراج نص من الملف.', fileName });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Smart Import Extraction (Excel, Word, PDF, CSV -> structured JSON records)
app.post('/api/ai/smart-import', async (req, res) => {
  try {
    const { fileName, mimeType, base64Data, targetRole } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      targetRole?: 'teacher' | 'student' | 'parent' | 'mixed';
    };
    if (!fileName || !base64Data) {
      return res.status(400).json({ error: 'يرجى رفع ملف Excel أو Word أو PDF أو CSV للاستيراد الذكي.' });
    }

    const extracted = await extractSafeTextFromDoc(fileName, base64Data, mimeType || 'application/pdf');
    const instruction = `استخرج جميع سجلات ${targetRole === 'teacher' ? 'المعلمين' : targetRole === 'student' ? 'الطلاب' : 'المعلمين والطلاب وأولياء الأمور'} الموجودة في الملف بدقة دون حذف أو اختلاق أسماء.
أعد قائمة JSON تحتوي على الحقول المتوفرة لكل شخص: fullName, role (teacher | student | parent), email, phone, specialty, gradeLevel, className, studentCode, subjects (مصفوفة نصوص), assignedClasses (مصفوفة نصوص).
إذا لم يوجد بريد إلكتروني، اقترح بريداً بصيغة منطقية أو اتركه فارغاً.`;

    const input =
      extracted.kind === 'text'
        ? `اسم الملف: ${fileName}\nالمحتوى:\n${extracted.text}\n\n${instruction}`
        : [
            { type: 'document' as const, mime_type: extracted.mimeType, data: base64Data },
            { type: 'text' as const, text: `اسم الملف: ${fileName}\n${instruction}` },
          ];

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            records: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  fullName: { type: 'string' },
                  role: { type: 'string' },
                  email: { type: 'string' },
                  phone: { type: 'string' },
                  specialty: { type: 'string' },
                  gradeLevel: { type: 'string' },
                  className: { type: 'string' },
                  studentCode: { type: 'string' },
                  subjects: { type: 'array', items: { type: 'string' } },
                  assignedClasses: { type: 'array', items: { type: 'string' } },
                },
                required: ['fullName', 'role'],
              },
            },
            warnings: { type: 'array', items: { type: 'string' } },
            summary: { type: 'string' },
          },
          required: ['records', 'warnings', 'summary'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{"records":[],"warnings":[],"summary":""}');
    res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Image Analysis (uses gemini-4-neon as specified)
app.post('/api/ai/analyze-image', async (req, res) => {
  try {
    const { base64Data, mimeType, prompt, gradeLevel, subject } = req.body as {
      base64Data?: string;
      mimeType?: string;
      prompt?: string;
      gradeLevel?: string;
      subject?: string;
    };
    if (!base64Data || !mimeType) {
      return res.status(400).json({ error: 'يرجى رفع صورة صالحة للتحليل.' });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-4-neon',
      input: [
        { type: 'image', mime_type: mimeType, data: base64Data },
        {
          type: 'text',
          text:
            prompt?.trim() ||
            `حلّل هذه الصورة التعليمية بدقة (المادة: ${subject || 'عام'}، الصف: ${gradeLevel || 'المنهج السعودي'}). اشرح المسألة أو المخطط خطوة بخطوة باللغة العربية الواضحة.`,
        },
      ],
      system_instruction:
        'أنت «مدار الذكي» خبير تحليل الصور والمسائل الرياضية والعلمية وأوراق العمل وفق المنهج السعودي.',
      store: false,
    });

    res.json({ analysis: interaction.output_text || 'تم تحليل الصورة.', model: 'gemini-4-neon' });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. NotebookLM Lesson Summary & Mind Map Generator (Exportable to PNG on client)
app.post('/api/ai/notebooklm', async (req, res) => {
  try {
    const { subject, gradeLevel, unitName, lessonTitle, extraNotes } = req.body as {
      subject: string;
      gradeLevel: string;
      unitName?: string;
      lessonTitle: string;
      extraNotes?: string;
    };
    if (!subject || !lessonTitle) {
      return res.status(400).json({ error: 'يرجى تحديد المادة وعنوان الدرس.' });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `أنشئ ملخصاً تعليمياً شاملاً بأسلوب NotebookLM وخريطة ذهنية وبطاقات مراجعة لدرس من المنهج السعودي:
المادة: ${subject}
الصف: ${gradeLevel || 'الثالث المتوسط'}
الوحدة: ${unitName || ''}
عنوان الدرس: ${lessonTitle}
${extraNotes ? `ملاحظات إضافية أو نص من الكتاب:\n${extraNotes}` : ''}
اجعل النقاط مختصرة ومركزة وجميلة بصرياً لتصديرها كصورة إنفوجرافيك PNG.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overview: { type: 'string' },
            keyPoints: { type: 'array', items: { type: 'string' } },
            definitions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  term: { type: 'string' },
                  meaning: { type: 'string' },
                },
                required: ['term', 'meaning'],
              },
            },
            mindMap: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  branch: { type: 'string' },
                  items: { type: 'array', items: { type: 'string' } },
                },
                required: ['branch', 'items'],
              },
            },
            flashcards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  answer: { type: 'string' },
                },
                required: ['question', 'answer'],
              },
            },
            studyTips: { type: 'array', items: { type: 'string' } },
          },
          required: ['overview', 'keyPoints', 'definitions', 'mindMap', 'flashcards', 'studyTips'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    res.json({
      ...parsed,
      subject,
      gradeLevel: gradeLevel || 'الثالث المتوسط',
      unitName: unitName || '',
      lessonTitle,
      sourceNote: 'ملخص مولّد بالذكاء الاصطناعي «مدار الذكي» ومرتبط بعناوين المنهج السعودي الرسمي.',
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. EduForms AI Exam Generator
app.post('/api/ai/generate-exam', async (req, res) => {
  try {
    const { subject, gradeLevel, unitName, lessonTitles, count = 5, difficulty = 'متوسط' } = req.body as {
      subject: string;
      gradeLevel: string;
      unitName: string;
      lessonTitles?: string[];
      count?: number;
      difficulty?: string;
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `أنشئ ${Math.min(Math.max(Number(count) || 5, 2), 15)} أسئلة اختبار إلكتروني (EduForms) مرتبطة بالمنهج السعودي:
المادة: ${subject}
الصف: ${gradeLevel}
الوحدة: ${unitName}
الدروس: ${(lessonTitles || []).join('، ') || unitName}
مستوى الصعوبة: ${difficulty}
نوّع بين اختيار من متعدد (mcq) وصح وخطأ (true_false). تأكد أن correctAnswer مطابق تماماً لأحد عناصر options.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctAnswer: { type: 'string' },
                  points: { type: 'number' },
                  lessonRef: { type: 'string' },
                  difficulty: { type: 'string' },
                },
                required: ['type', 'prompt', 'options', 'correctAnswer', 'points', 'difficulty'],
              },
            },
          },
          required: ['title', 'description', 'questions'],
        },
      },
    });

    res.json(JSON.parse(interaction.output_text || '{}'));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Weekly Plan AI Generator
app.post('/api/ai/generate-weekly-plan', async (req, res) => {
  try {
    const { subject, gradeLevel, className, weekNumber, focusTopic } = req.body as {
      subject: string;
      gradeLevel: string;
      className: string;
      weekNumber: number;
      focusTopic?: string;
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `أعد خطة أسبوعية متكاملة (من الأحد إلى الخميس) وفق المنهج السعودي:
المادة: ${subject}
الصف: ${gradeLevel}
الفصل: ${className}
الأسبوع الدراسي: ${weekNumber}
الموضوع/الوحدة المستهدفة: ${focusTopic || 'حسب توزيع المنهج السعودي الرسمي'}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            days: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  day: { type: 'string' },
                  lessonTitle: { type: 'string' },
                  objectives: { type: 'string' },
                  activities: { type: 'string' },
                  homework: { type: 'string' },
                },
                required: ['day', 'lessonTitle', 'objectives', 'activities', 'homework'],
              },
            },
          },
          required: ['days'],
        },
      },
    });

    res.json(JSON.parse(interaction.output_text || '{"days":[]}'));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 8. Gemini Text-to-Speech (gemini-3.8-flash-lite-tts unary WAV)
app.post('/api/ai/tts', async (req, res) => {
  try {
    const { text, voice = 'Kore' } = req.body as { text?: string; voice?: string };
    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'لا يوجد نص للقراءة الصوتية.' });
    }
    const cleanText = text.replace(/[#*_`]/g, '').slice(0, 1500);

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Clear, warm, professional Arabic educational narrator',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'ar-SA',
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'لم يُرجع نموذج الصوت مقطعاً صوتياً.' });
    }
    // Unary WAV output returned directly without adding a WAV header
    res.json({ audioBase64: audio.data, mimeType: 'audio/wav' });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ============ TELEGRAM BOT INTEGRATION API ============

app.get('/api/telegram/status', (req, res) => {
  const schoolId = String(req.query.schoolId || 'sch-madar-01');
  const state = telegramStates.get(schoolId);
  const envConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN && TELEGRAM_TOKEN_REGEX.test(process.env.TELEGRAM_BOT_TOKEN.trim()));
  const token = state?.token || (envConfigured ? process.env.TELEGRAM_BOT_TOKEN!.trim() : null);

  res.json({
    connected: Boolean(token && (state?.botUsername || envConfigured)),
    hasToken: Boolean(token),
    source: state?.token ? 'school_override' : envConfigured ? 'env_secret' : 'none',
    maskedToken: token ? maskToken(token) : null,
    botUsername: state?.botUsername || null,
    botName: state?.botName || null,
    groups: state?.groups || [],
    logs: (state?.logs || []).slice(0, 60),
  });
});

app.post('/api/telegram/connect', async (req, res) => {
  try {
    const { schoolId = 'sch-madar-01', token, useEnvToken, schoolContext } = req.body as {
      schoolId?: string;
      token?: string;
      useEnvToken?: boolean;
      schoolContext?: StoredTelegramState['schoolContext'];
    };

    const resolvedToken = useEnvToken
      ? process.env.TELEGRAM_BOT_TOKEN?.trim()
      : token?.trim() || getEffectiveToken(schoolId);

    if (!resolvedToken || !TELEGRAM_TOKEN_REGEX.test(resolvedToken)) {
      return res.status(400).json({
        error: 'يرجى إدخال توكن بوت تيليجرام صالح من @BotFather أو ضبط TELEGRAM_BOT_TOKEN في Settings > Secrets.',
      });
    }

    const me = (await callTelegramApi(resolvedToken, 'getMe')) as {
      id: number;
      first_name: string;
      username?: string;
    };

    const state = getOrCreateTelegramState(schoolId, resolvedToken)!;
    state.botId = me.id;
    state.botName = me.first_name;
    state.botUsername = me.username;
    if (schoolContext) state.schoolContext = schoolContext;

    res.json({
      connected: true,
      maskedToken: maskToken(resolvedToken),
      botUsername: me.username,
      botName: me.first_name,
      groups: state.groups,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'تعذر ربط بوت تيليجرام.',
    });
  }
});

app.post('/api/telegram/disconnect', (req, res) => {
  const { schoolId = 'sch-madar-01' } = req.body as { schoolId?: string };
  telegramStates.delete(schoolId);
  res.json({ ok: true });
});

app.post('/api/telegram/context', (req, res) => {
  const { schoolId = 'sch-madar-01', schoolContext } = req.body as {
    schoolId?: string;
    schoolContext?: StoredTelegramState['schoolContext'];
  };
  const state = getOrCreateTelegramState(schoolId);
  if (state && schoolContext) {
    state.schoolContext = schoolContext;
  }
  res.json({ ok: true });
});

// Sync updates (discovers groups, reads messages, replies with مدار الذكي!)
app.post('/api/telegram/sync-updates', async (req, res) => {
  try {
    const { schoolId = 'sch-madar-01', schoolContext, autoReplyEnabled = true } = req.body as {
      schoolId?: string;
      schoolContext?: StoredTelegramState['schoolContext'];
      autoReplyEnabled?: boolean;
    };

    const state = getOrCreateTelegramState(schoolId);
    if (!state) {
      return res.status(400).json({ error: 'البوت غير مربوط بعد. يرجى ربط توكن البوت أولاً.' });
    }
    if (schoolContext) state.schoolContext = schoolContext;

    const updates = (await callTelegramApi(state.token, 'getUpdates', {
      offset: state.lastUpdateId > 0 ? state.lastUpdateId + 1 : undefined,
      limit: 25,
      timeout: 0,
    })) as Array<{
      update_id: number;
      message?: {
        message_id: number;
        text?: string;
        from?: { first_name?: string; username?: string; is_bot?: boolean };
        chat: { id: number; type: string; title?: string };
      };
      my_chat_member?: {
        chat: { id: number; type: string; title?: string };
      };
    }>;

    let processed = 0;
    let replied = 0;

    for (const upd of updates) {
      state.lastUpdateId = Math.max(state.lastUpdateId, upd.update_id);

      const chat = upd.message?.chat || upd.my_chat_member?.chat;
      if (chat && (chat.type === 'group' || chat.type === 'supergroup' || chat.type === 'channel')) {
        const chatIdStr = String(chat.id);
        if (!state.groups.some((g) => g.chatId === chatIdStr)) {
          state.groups.push({
            id: `tg-${chatIdStr}`,
            title: chat.title || `مجموعة ${chatIdStr}`,
            chatId: chatIdStr,
            type: chat.type === 'channel' ? 'school' : 'school',
            autoSendPlans: true,
            aiAutoReply: true,
            lastMessageAt: new Date().toISOString(),
          });
        }
      }

      const msg = upd.message;
      if (!msg || !msg.text || msg.from?.is_bot) continue;
      processed++;

      const chatIdStr = String(msg.chat.id);
      const chatTitle = msg.chat.title || msg.from?.first_name || 'محادثة خاصة';
      const sender = msg.from?.first_name || msg.from?.username || 'مستخدم';

      state.logs.unshift({
        id: `in-${upd.update_id}`,
        direction: 'inbound',
        chatTitle,
        chatId: chatIdStr,
        text: msg.text,
        sender,
        status: 'received',
        timestamp: new Date().toISOString(),
      });

      const grp = state.groups.find((g) => g.chatId === chatIdStr);
      if (grp) grp.lastMessageAt = new Date().toISOString();

      // Determine whether مدار الذكي should reply
      const trimmed = msg.text.trim();
      const isCommand = trimmed.startsWith('/');
      const mentionsBot = state.botUsername ? trimmed.includes(`@${state.botUsername}`) : false;
      const shouldReply =
        autoReplyEnabled && (msg.chat.type === 'private' || isCommand || mentionsBot || grp?.aiAutoReply);

      if (shouldReply) {
        let replyText = '';
        const ctx = state.schoolContext;

        if (trimmed.startsWith('/start') || trimmed.startsWith('/help')) {
          replyText = `أهلاً بك في بوت منصة مدار التعليمية (${ctx?.schoolName || 'مدار الذكي'})!\n\nالأوامر المتاحة:\n/stats - إحصائيات المدرسة\n/plans - ملخص الخطط الأسبوعية\n/schedule - الجدول الدراسي\n\nأو اكتب سؤالك مباشرة باللغة العربية وسيرد عليك «مدار الذكي».`;
        } else if (trimmed.startsWith('/stats') || trimmed.includes('إحصائيات')) {
          replyText = ctx?.statsSummary || 'تم الاتصال بقاعدة بيانات منصة مدار. لم تصل إحصائيات محدثة بعد.';
        } else if (trimmed.startsWith('/plans') || trimmed.includes('الخطط')) {
          replyText = ctx?.plansSummary || 'يمكن لمدير المدرسة الضغط على «إرسال الخطط الأسبوعية» من لوحة التحكم لإرسالها فوراً.';
        } else if (trimmed.startsWith('/schedule') || trimmed.includes('الجدول')) {
          replyText = ctx?.scheduleSummary || 'الجدول المدرسي متاح لكل طالب في بوابة الطالب عبر منصة مدار التعليمية.';
        } else {
          try {
            const aiResp = await ai.interactions.create({
              model: 'gemini-helium',
              input: trimmed.replace(`@${state.botUsername || ''}`, '').trim(),
              system_instruction: `أنت «مدار الذكي» داخل بوت تيليجرام الرسمي لمنصة مدار التعليمية (${ctx?.schoolName || 'المدرسة'}).
أجب باختصار ووضوح باللغة العربية المناسبة لتطبيق تيليجرام (بدون تنسيق Markdown معقد).
بيانات المدرسة:
${ctx?.statsSummary || ''}
${ctx?.plansSummary || ''}
${ctx?.scheduleSummary || ''}`,
              store: false,
            });
            replyText = aiResp.output_text || 'تم استلام رسالتك في منصة مدار التعليمية.';
          } catch {
            replyText = 'تم استلام رسالتك. تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً.';
          }
        }

        try {
          await callTelegramApi(state.token, 'sendMessage', {
            chat_id: msg.chat.id,
            text: replyText.slice(0, 3900),
            reply_to_message_id: msg.message_id,
          });
          replied++;
          state.logs.unshift({
            id: `out-reply-${upd.update_id}`,
            direction: 'outbound',
            chatTitle,
            chatId: chatIdStr,
            text: replyText,
            sender: 'مدار الذكي',
            status: 'replied',
            timestamp: new Date().toISOString(),
          });
        } catch (sendErr) {
          state.logs.unshift({
            id: `err-reply-${upd.update_id}`,
            direction: 'outbound',
            chatTitle,
            chatId: chatIdStr,
            text: sendErr instanceof Error ? sendErr.message : 'فشل إرسال الرد',
            status: 'failed',
            timestamp: new Date().toISOString(),
          });
        }
      }
    }

    state.logs = state.logs.slice(0, 100);
    res.json({
      processed,
      replied,
      groups: state.groups,
      logs: state.logs.slice(0, 60),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'فشل مزامنة رسائل تيليجرام.' });
  }
});

// Send arbitrary message / announcement to a Telegram group
app.post('/api/telegram/send-message', async (req, res) => {
  try {
    const { schoolId = 'sch-madar-01', chatId, text, chatTitle } = req.body as {
      schoolId?: string;
      chatId?: string;
      text?: string;
      chatTitle?: string;
    };
    const state = getOrCreateTelegramState(schoolId);
    if (!state) {
      return res.status(400).json({ error: 'البوت غير مربوط بعد. يرجى ربط توكن البوت أولاً.' });
    }
    if (!chatId || !text?.trim()) {
      return res.status(400).json({ error: 'يرجى تحديد معرّف المجموعة ونص الرسالة.' });
    }

    await callTelegramApi(state.token, 'sendMessage', {
      chat_id: chatId.trim(),
      text: text.trim().slice(0, 4000),
    });

    const entry = {
      id: `out-${Date.now()}`,
      direction: 'outbound' as const,
      chatTitle: chatTitle || chatId,
      chatId: chatId.trim(),
      text: text.trim(),
      sender: 'منصة مدار',
      status: 'sent' as const,
      timestamp: new Date().toISOString(),
    };
    state.logs.unshift(entry);
    res.json({ ok: true, log: entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر إرسال الرسالة عبر تيليجرام.' });
  }
});

// Broadcast all approved Weekly Plans to Telegram groups
app.post('/api/telegram/send-plans', async (req, res) => {
  try {
    const { schoolId = 'sch-madar-01', chatIds, formattedMessage } = req.body as {
      schoolId?: string;
      chatIds?: string[];
      formattedMessage?: string;
    };
    const state = getOrCreateTelegramState(schoolId);
    if (!state) {
      return res.status(400).json({ error: 'البوت غير مربوط بعد. يرجى ربط البوت أولاً في قسم تيليجرام.' });
    }
    if (!formattedMessage?.trim()) {
      return res.status(400).json({ error: 'لا توجد خطط أسبوعية معتمدة للإرسال.' });
    }

    const targets =
      chatIds && chatIds.length > 0
        ? chatIds.filter(Boolean)
        : state.groups.filter((g) => g.autoSendPlans && g.chatId).map((g) => g.chatId);

    if (targets.length === 0) {
      return res.status(400).json({
        error: 'لم يتم تسجيل معرّف (Chat ID) لأي مجموعة بعد. أضف البوت لمجموعة المدرسة ثم اضغط «مزامنة الرسائل والمجموعات» أو أدخل Chat ID يدوياً.',
      });
    }

    const results: { chatId: string; ok: boolean; error?: string }[] = [];
    for (const cid of targets) {
      try {
        await callTelegramApi(state.token, 'sendMessage', {
          chat_id: cid,
          text: formattedMessage.slice(0, 4000),
        });
        results.push({ chatId: cid, ok: true });
        state.logs.unshift({
          id: `plan-${Date.now()}-${cid}`,
          direction: 'outbound',
          chatTitle: state.groups.find((g) => g.chatId === cid)?.title || cid,
          chatId: cid,
          text: formattedMessage.slice(0, 600) + (formattedMessage.length > 600 ? '...' : ''),
          sender: 'إرسال الخطط الأسبوعية',
          status: 'sent',
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        results.push({ chatId: cid, ok: false, error: e instanceof Error ? e.message : 'خطأ' });
      }
    }

    res.json({
      sentCount: results.filter((r) => r.ok).length,
      failedCount: results.filter((r) => !r.ok).length,
      results,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'تعذر إرسال الخطط الأسبوعية.' });
  }
});

// Create HTTP server for Express + WebSocket (Gemini Live API)
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/api/live-ws' });

wss.on('connection', async (clientWs: WebSocket, req) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const roleLabel = url.searchParams.get('role') || 'مستخدم';
  const schoolName = url.searchParams.get('school') || 'منصة مدار التعليمية';

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction: `أنت «مدار الذكي» في محادثة صوتية مباشرة داخل ${schoolName}. المستخدم الحالي: ${roleLabel}. تحدث باللغة العربية الفصيحة الدافئة والمختصرة والواضحة.`,
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
          }
          if (content?.outputTranscription?.text) {
            clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
            }
          }
          if (content?.interrupted) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
        },
        onerror: (e) => {
          clientWs.send(JSON.stringify({ error: e?.message || 'خطأ في الجلسة الصوتية' }));
        },
      },
    });
    clientWs.send(JSON.stringify({ ready: true }));
  } catch (err) {
    const formatted = formatGeminiError(err);
    clientWs.send(JSON.stringify({ error: formatted.message }));
    clientWs.close();
    return;
  }

  clientWs.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString()) as { audio?: string; text?: string };
      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.text && session) {
        session.sendRealtimeInput({ text: msg.text });
      }
    } catch {
      // Ignore malformed frames
    }
  });

  clientWs.on('close', () => {
    try {
      session?.close();
    } catch {
      // Ignore close errors
    }
  });
});

// Mount Vite in dev, static dist/ in prod
async function bootstrap() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Madar Educational Platform running on http://localhost:${PORT}`);
  });
}

bootstrap();
