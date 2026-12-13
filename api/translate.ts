import { GoogleGenAI, Type } from '@google/genai';
import type { IncomingMessage, ServerResponse } from 'http';

interface VercelRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

interface TranslateItemInput {
  key: string;
  ar: string;
}

async function readJsonBody(req: VercelRequest): Promise<unknown> {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    if (chunks.reduce((sum, c) => sum + c.length, 0) > 256 * 1024) {
      throw new Error('Payload too large');
    }
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();

  if (req.method === 'GET') {
    res.status(200).json({
      configured: Boolean(apiKey),
      model: 'gemini-4-hydrogen',
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!apiKey) {
    res.status(503).json({
      error:
        'مفتاح GEMINI_API_KEY غير مضاف في إعدادات الاستضافة (Vercel Environment Variables). يمكنك تعديل الترجمات يدوياً أو إضافة المفتاح من لوحة Vercel ← Settings ← Environment Variables ثم عمل Redeploy.',
    });
    return;
  }

  try {
    const body = (await readJsonBody(req)) as { items?: TranslateItemInput[] };
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    const items = rawItems
      .filter((x) => x && typeof x.key === 'string' && typeof x.ar === 'string' && x.ar.trim())
      .slice(0, 60)
      .map((x) => ({
        key: x.key.trim().slice(0, 80),
        ar: x.ar.trim().slice(0, 300),
      }));

    if (items.length === 0) {
      res.status(400).json({ error: 'لا توجد نصوص صالحة للترجمة.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate the following Arabic UI and promotional landing page strings into natural, concise English (en) and natural polite Thai (th). Preserve placeholders like {n} if any. Return JSON matching the schema.\n\nItems:\n${JSON.stringify(items)}`,
      config: {
        systemInstruction:
          'You are a professional Arabic-to-English and Arabic-to-Thai UI and marketing translator. Keep translations concise, accurate, and natural for buttons, headers, and promotional landing pages.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING },
                  en: { type: Type.STRING },
                  th: { type: Type.STRING },
                },
                required: ['key', 'en', 'th'],
              },
            },
          },
          required: ['translations'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      translations?: Array<{ key: string; en: string; th: string }>;
    };

    const promptTokens = response.usageMetadata?.promptTokenCount ?? 0;
    const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
    const totalTokens =
      response.usageMetadata?.totalTokenCount ?? promptTokens + outputTokens;

    res.status(200).json({
      translations: Array.isArray(parsed.translations) ? parsed.translations : [],
      usage: {
        promptTokens,
        outputTokens,
        totalTokens,
        itemsTranslated: items.length,
        model: 'gemini-4-hydrogen',
      },
    });
  } catch (err) {
    console.error('Translate API error:', err);
    res.status(500).json({
      error: 'تعذر إتمام الترجمة التلقائية حالياً. يرجى المحاولة مجدداً أو التعديل يدوياً.',
    });
  }
}
