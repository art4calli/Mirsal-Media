interface CfContext {
  request: Request;
  env: { GEMINI_API_KEY?: string };
}

export async function onRequestPost(context: CfContext): Promise<Response> {
  const apiKey = context.env?.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error:
          'مفتاح GEMINI_API_KEY غير مضاف في إعدادات Cloudflare Pages. يمكنك التعديل يدوياً أو إضافة المفتاح في Environment Variables.',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }

  try {
    const body = (await context.request.json()) as {
      items?: Array<{ key?: unknown; ar?: unknown }>;
    };
    const items = (Array.isArray(body?.items) ? body.items : [])
      .filter((x) => x && typeof x.key === 'string' && typeof x.ar === 'string' && x.ar.trim())
      .slice(0, 60)
      .map((x) => ({
        key: String(x.key).trim().slice(0, 80),
        ar: String(x.ar).trim().slice(0, 300),
      }));

    if (items.length === 0) {
      return new Response(JSON.stringify({ error: 'لا توجد نصوص للترجمة.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(
      apiKey,
    )}`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are a professional Arabic-to-English and Arabic-to-Thai UI and marketing translator. Return clean JSON matching the requested schema.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Translate each Arabic item into concise natural English (en) and natural polite Thai (th). Preserve placeholders like {n}.\n${JSON.stringify(items)}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              translations: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    key: { type: 'STRING' },
                    en: { type: 'STRING' },
                    th: { type: 'STRING' },
                  },
                  required: ['key', 'en', 'th'],
                },
              },
            },
            required: ['translations'],
          },
        },
      }),
    });

    if (!resp.ok) {
      return new Response(
        JSON.stringify({ error: 'تعذر الاتصال بخدمة الترجمة.' }),
        { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(text) as {
      translations?: Array<{ key: string; en: string; th: string }>;
    };

    return new Response(
      JSON.stringify({
        translations: Array.isArray(parsed.translations) ? parsed.translations : [],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  } catch {
    return new Response(
      JSON.stringify({ error: 'تعذر إتمام الترجمة التلقائية حالياً.' }),
      { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
}
