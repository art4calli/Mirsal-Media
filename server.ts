import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createHash, randomInt } from 'crypto';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

interface FirestoreLinkDoc {
  id: string;
  title: string;
  description: string;
  mediaType: 'video' | 'image' | 'gif' | 'link';
  sourceType: 'gdrive' | 'youtube' | 'direct';
  gdriveFileId: string;
  resolvedMediaUrl: string;
  thumbnailUrl: string;
  targetUrl: string;
  redirectMode: 'instant' | 'page';
  isHidden: boolean;
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  mapValue?: { fields?: FirestoreFieldMap };
}

interface FirestoreFieldMap {
  [key: string]: FirestoreFieldValue | undefined;
}

function loadFirebaseConfig(): FirebaseConfig | null {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    return {
      projectId: String(raw.projectId || ''),
      apiKey: String(raw.apiKey || ''),
      firestoreDatabaseId: String(raw.firestoreDatabaseId || '(default)'),
    };
  } catch {
    return null;
  }
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getStringField(fields: FirestoreFieldMap | undefined, key: string): string {
  return fields?.[key]?.stringValue ?? '';
}

function getBooleanField(fields: FirestoreFieldMap | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

async function fetchPublicLinkAndBrand(
  cfg: FirebaseConfig,
  linkId: string,
  lang: string = '',
): Promise<{ linkDoc: FirestoreLinkDoc | null; brandTitle: string }> {
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(linkId)) {
    return { linkDoc: null, brandTitle: 'مِرسال' };
  }

  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const [linkResp, siteResp] = await Promise.all([
      fetch(`${baseDocUrl}/links/${encodeURIComponent(linkId)}?key=${encodeURIComponent(cfg.apiKey)}`, {
        signal: controller.signal,
      }),
      fetch(`${baseDocUrl}/settings/site?key=${encodeURIComponent(cfg.apiKey)}`, {
        signal: controller.signal,
      }),
    ]);

    let brandTitle = 'مِرسال';
    if (siteResp.ok) {
      const siteJson = (await siteResp.json()) as { fields?: FirestoreFieldMap };
      const customBrand = getStringField(siteJson.fields, 'brandTitle').trim();
      if (customBrand) brandTitle = customBrand;
    }

    if (!linkResp.ok) return { linkDoc: null, brandTitle };
    const json = (await linkResp.json()) as { fields?: FirestoreFieldMap };
    const fields = json.fields;
    if (!fields) return { linkDoc: null, brandTitle };

    const mediaTypeRaw = getStringField(fields, 'mediaType');
    const sourceTypeRaw = getStringField(fields, 'sourceType');
    const redirectModeRaw = getStringField(fields, 'redirectMode');

    const baseTitle = getStringField(fields, 'title');
    const baseDesc = getStringField(fields, 'description');
    const normalizedLang = lang.toLowerCase();
    const trFields =
      normalizedLang === 'en' || normalizedLang === 'th'
        ? fields.translations?.mapValue?.fields?.[normalizedLang]?.mapValue?.fields
        : undefined;

    return {
      brandTitle,
      linkDoc: {
        id: getStringField(fields, 'id') || linkId,
        title: getStringField(trFields, 'title').trim() || baseTitle,
        description: getStringField(trFields, 'description').trim() || baseDesc,
        mediaType:
          mediaTypeRaw === 'image' || mediaTypeRaw === 'gif' || mediaTypeRaw === 'link'
            ? mediaTypeRaw
            : 'video',
        sourceType:
          sourceTypeRaw === 'youtube'
            ? 'youtube'
            : sourceTypeRaw === 'gdrive'
              ? 'gdrive'
              : 'direct',
        gdriveFileId: getStringField(fields, 'gdriveFileId'),
        resolvedMediaUrl: getStringField(fields, 'resolvedMediaUrl'),
        thumbnailUrl: getStringField(fields, 'thumbnailUrl'),
        targetUrl: getStringField(fields, 'targetUrl'),
        redirectMode: redirectModeRaw === 'instant' ? 'instant' : 'page',
        isHidden: getBooleanField(fields, 'isHidden'),
      },
    };
  } catch {
    return { linkDoc: null, brandTitle: 'مِرسال' };
  } finally {
    clearTimeout(timer);
  }
}

function getRequestOrigin(req: Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.length > 0
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'https';
  const hostHeader = req.headers['x-forwarded-host'] || req.get('host');
  if (typeof hostHeader === 'string' && hostHeader.length > 0) {
    return `${proto}://${hostHeader}`;
  }
  return process.env.APP_URL || 'http://localhost:3000';
}

function injectOpenGraphTags(
  html: string,
  linkDoc: FirestoreLinkDoc,
  brandTitle: string,
  origin: string,
): string {
  const pageUrl = `${origin}/v/${encodeURIComponent(linkDoc.id)}`;
  const safeBrand = escapeHtmlAttr(brandTitle || 'مِرسال');
  const safeTitle = escapeHtmlAttr(
    linkDoc.isHidden ? brandTitle : linkDoc.title || brandTitle,
  );
  const safeDesc = escapeHtmlAttr(
    linkDoc.isHidden
      ? 'هذا المحتوى غير متاح حالياً.'
      : linkDoc.description || `شاهد المحتوى عبر ${brandTitle}.`,
  );

  let absoluteThumb = '';
  if (!linkDoc.isHidden) {
    if (linkDoc.thumbnailUrl) {
      absoluteThumb = linkDoc.thumbnailUrl.startsWith('/')
        ? `${origin}${linkDoc.thumbnailUrl}`
        : linkDoc.thumbnailUrl;
    } else if (linkDoc.sourceType === 'gdrive' && linkDoc.gdriveFileId) {
      absoluteThumb = `${origin}/api/media/thumb/${encodeURIComponent(linkDoc.gdriveFileId)}.jpg`;
    } else if (linkDoc.sourceType === 'youtube' && linkDoc.resolvedMediaUrl) {
      const ytMatch = linkDoc.resolvedMediaUrl.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
      if (ytMatch?.[1]) {
        absoluteThumb = `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
      }
    }
  }

  const isDirectMp4 =
    !linkDoc.isHidden &&
    linkDoc.mediaType === 'video' &&
    linkDoc.sourceType === 'direct' &&
    /\.mp4(\?|$)/i.test(linkDoc.resolvedMediaUrl);

  const metaLines = [
    `<title>${safeTitle} — ${safeBrand}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<meta property="og:site_name" content="${safeBrand}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(pageUrl)}" />`,
    `<meta property="og:type" content="${!linkDoc.isHidden && linkDoc.mediaType === 'video' ? 'video.other' : 'website'}" />`,
  ];

  if (absoluteThumb) {
    metaLines.push(`<meta property="og:image" content="${escapeHtmlAttr(absoluteThumb)}" />`);
    metaLines.push(`<meta property="og:image:secure_url" content="${escapeHtmlAttr(absoluteThumb)}" />`);
    metaLines.push(`<meta property="og:image:width" content="1200" />`);
    metaLines.push(`<meta property="og:image:height" content="630" />`);
    metaLines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(absoluteThumb)}" />`);
  }

  if (isDirectMp4 && linkDoc.resolvedMediaUrl) {
    const safeVideo = escapeHtmlAttr(linkDoc.resolvedMediaUrl);
    metaLines.push(`<meta property="og:video" content="${safeVideo}" />`);
    metaLines.push(`<meta property="og:video:url" content="${safeVideo}" />`);
    metaLines.push(`<meta property="og:video:secure_url" content="${safeVideo}" />`);
    metaLines.push(`<meta property="og:video:type" content="video/mp4" />`);
    metaLines.push(`<meta property="og:video:width" content="1280" />`);
    metaLines.push(`<meta property="og:video:height" content="720" />`);
    metaLines.push(`<meta name="twitter:card" content="player" />`);
    metaLines.push(`<meta name="twitter:player:stream" content="${safeVideo}" />`);
  } else if (!linkDoc.isHidden && linkDoc.mediaType === 'video' && linkDoc.sourceType === 'youtube' && linkDoc.resolvedMediaUrl) {
    const ytEmbed = escapeHtmlAttr(linkDoc.resolvedMediaUrl);
    metaLines.push(`<meta property="og:video:url" content="${ytEmbed}" />`);
    metaLines.push(`<meta property="og:video:secure_url" content="${ytEmbed}" />`);
    metaLines.push(`<meta property="og:video:type" content="text/html" />`);
    metaLines.push(`<meta property="og:video:width" content="1280" />`);
    metaLines.push(`<meta property="og:video:height" content="720" />`);
    metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
  } else if (!linkDoc.isHidden && linkDoc.mediaType === 'video' && linkDoc.sourceType === 'gdrive' && linkDoc.gdriveFileId) {
    const previewEmbed = escapeHtmlAttr(
      `https://drive.google.com/file/d/${linkDoc.gdriveFileId}/preview`,
    );
    metaLines.push(`<meta property="og:video:url" content="${previewEmbed}" />`);
    metaLines.push(`<meta property="og:video:type" content="text/html" />`);
    metaLines.push(`<meta property="og:video:width" content="1280" />`);
    metaLines.push(`<meta property="og:video:height" content="720" />`);
    metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
  } else {
    metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
  }

  const cleanedHtml = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '')
    .replace(/<meta\s+name="twitter:[^"]+"[^>]*>/gi, '');

  const instantRedirectScript =
    !linkDoc.isHidden &&
    linkDoc.mediaType === 'link' &&
    linkDoc.redirectMode === 'instant' &&
    /^https?:\/\//i.test(linkDoc.targetUrl)
      ? `<script>if(!/bot|crawl|spider|whatsapp|telegram|line|facebook|twitter|discord|slack|preview/i.test(navigator.userAgent)){window.location.replace(${JSON.stringify(linkDoc.targetUrl).replace(/</g, '\\u003c')});}</script>`
      : '';

  return cleanedHtml.replace(
    '</head>',
    `  ${metaLines.join('\n    ')}\n    ${instantRedirectScript}\n  </head>`,
  );
}

async function fetchDriveThumbnail(fileId: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const candidates = [
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1200`,
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1200`,
  ];

  for (const targetUrl of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(targetUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MirsalPreviewProxy/1.0)',
        },
      });
      if (!resp.ok) continue;
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) continue;

      const arr = await resp.arrayBuffer();
      if (arr.byteLength === 0 || arr.byteLength > 4_500_000) continue;
      return { buffer: Buffer.from(arr), contentType };
    } catch {
      // Try next candidate
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '256kb' }));

  const firebaseCfg = loadFirebaseConfig();
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/translate', (_req: Request, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    res.json({
      configured: Boolean(apiKey),
      model: 'gemini-4-hydrogen',
    });
  });

  app.post('/api/translate', async (req: Request, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'مفتاح GEMINI_API_KEY غير مضاف في إعدادات الاستضافة (Environment Variables). يمكنك تعديل الترجمات يدوياً أو إضافة المفتاح من إعدادات الاستضافة ثم إعادة النشر.',
      });
      return;
    }

    try {
      const body = req.body as { items?: Array<{ key?: unknown; ar?: unknown }> };
      const rawItems = Array.isArray(body?.items) ? body.items : [];
      const items = rawItems
        .filter((x) => x && typeof x.key === 'string' && typeof x.ar === 'string' && x.ar.trim())
        .slice(0, 60)
        .map((x) => ({
          key: String(x.key).trim().slice(0, 80),
          ar: String(x.ar).trim().slice(0, 300),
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

      res.json({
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
      console.error('Server /api/translate error:', err);
      res.status(500).json({
        error: 'تعذر إتمام الترجمة التلقائية حالياً. يرجى المحاولة مجدداً أو التعديل يدوياً.',
      });
    }
  });

  app.post('/api/recover-access', async (req: Request, res: Response) => {
    if (!firebaseCfg || !firebaseCfg.projectId || !firebaseCfg.apiKey) {
      res.status(500).json({ error: 'إعدادات Firebase غير متوفرة على الخادم.' });
      return;
    }

    try {
      const body = req.body as { idToken?: unknown };
      const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
      if (!idToken || idToken.length > 8192) {
        res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' });
        return;
      }

      const verifyResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        },
      );
      if (!verifyResp.ok) {
        res.status(401).json({ error: 'جلسة Google غير صالحة أو منتهية الصلاحية.' });
        return;
      }

      const verifyJson = (await verifyResp.json()) as {
        users?: Array<{ email?: string; emailVerified?: boolean }>;
      };
      const account = verifyJson.users?.[0];
      const email = (account?.email || '').trim().toLowerCase();
      if (!email || !account?.emailVerified) {
        res.status(403).json({ error: 'يجب أن يكون البريد الإلكتروني موثقاً في Google.' });
        return;
      }

      const accessUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseCfg.projectId,
      )}/databases/${encodeURIComponent(firebaseCfg.firestoreDatabaseId)}/documents/settings/access`;
      const accessResp = await fetch(accessUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!accessResp.ok) {
        res.status(403).json({ error: 'هذا البريد غير مدرج في قائمة البريد المعتمد.' });
        return;
      }

      const accessDoc = (await accessResp.json()) as {
        fields?: {
          operatorName?: { stringValue?: string };
          operatorCodeHash?: { stringValue?: string };
          allowedEmails?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        };
      };

      const allowedList =
        accessDoc.fields?.allowedEmails?.arrayValue?.values
          ?.map((v) => (v.stringValue || '').trim().toLowerCase())
          .filter(Boolean) ?? [];
      if (!allowedList.includes(email)) {
        res.status(403).json({ error: 'البريد غير مصرح له باستعادة بيانات الدخول.' });
        return;
      }

      const resendKey = process.env.RESEND_API_KEY?.trim();
      if (!resendKey) {
        res.status(200).json({
          emailSent: false,
          reason: 'email_not_configured',
          email,
        });
        return;
      }

      const operatorName = accessDoc.fields?.operatorName?.stringValue || 'المشرف';
      const oldHash = accessDoc.fields?.operatorCodeHash?.stringValue || '';
      const newCode = String(randomInt(100000, 1000000));
      const newHash = createHash('sha256').update(newCode).digest('hex');

      const docName = `projects/${firebaseCfg.projectId}/databases/${firebaseCfg.firestoreDatabaseId}/documents/settings/access`;
      const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseCfg.projectId,
      )}/databases/${encodeURIComponent(firebaseCfg.firestoreDatabaseId)}/documents:commit`;

      const commitHash = async (hashValue: string) =>
        fetch(commitUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            writes: [
              {
                update: {
                  name: docName,
                  fields: {
                    operatorCodeHash: { stringValue: hashValue },
                    requireSecondStep: { booleanValue: true },
                  },
                },
                updateMask: {
                  fieldPaths: ['operatorCodeHash', 'requireSecondStep'],
                },
                updateTransforms: [
                  {
                    fieldPath: 'updatedAt',
                    setToServerValue: 'REQUEST_TIME',
                  },
                ],
              },
            ],
          }),
        });

      const patchResp = await commitHash(newHash);
      if (!patchResp.ok) {
        res.status(500).json({ error: 'تعذر تحديث رمز الدخول المؤقت في قاعدة البيانات.' });
        return;
      }

      const fromAddress =
        process.env.RESEND_FROM_EMAIL?.trim() || 'Mirsal Security <onboarding@resend.dev>';
      const emailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [email],
          subject: 'استعادة اسم الدخول والرقم السري — لوحة التحكم',
          text: `مرحباً ${operatorName},\n\nبيانات الدخول المؤقتة الخاصة بك:\nالاسم: ${operatorName}\nرقم الدخول الجديد: ${newCode}`,
          html: `<div dir="rtl" style="font-family:sans-serif;line-height:1.8;color:#0f172a">
            <h2 style="margin:0 0 12px">استعادة بيانات الدخول</h2>
            <p><strong>الاسم:</strong> ${escapeHtmlAttr(operatorName)}</p>
            <p><strong>رقم الدخول الجديد:</strong> <span dir="ltr" style="font-family:monospace;font-size:18px;font-weight:bold">${escapeHtmlAttr(newCode)}</span></p>
          </div>`,
        }),
      });

      if (!emailResp.ok) {
        if (oldHash) await commitHash(oldHash);
        res.status(502).json({
          error: 'تعذر إرسال رسالة البريد الإلكتروني حالياً. يمكنك استخدام التحقق عبر Google لإعادة التعيين.',
        });
        return;
      }

      res.json({ emailSent: true, email });
    } catch (err) {
      console.error('Server /api/recover-access error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء معالجة طلب الاستعادة.' });
    }
  });

  app.get('/api/media/thumb/:fileId', async (req: Request, res: Response) => {
    const rawId = String(req.params.fileId || '').replace(/\.(jpg|jpeg|png|webp|gif)$/i, '');
    if (!/^[a-zA-Z0-9_-]{10,128}$/.test(rawId)) {
      res.status(400).send('Invalid file ID');
      return;
    }

    const result = await fetchDriveThumbnail(rawId);
    if (!result) {
      res.status(404).send('Thumbnail unavailable');
      return;
    }

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(result.buffer);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  let viteServer: Awaited<ReturnType<typeof import('vite').createServer>> | null = null;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
  }

  app.get('/v/:id', async (req: Request, res: Response) => {
    const linkId = String(req.params.id || '');
    const origin = getRequestOrigin(req);

    try {
      let htmlTemplate: string;
      if (!isProd && viteServer) {
        const rawTemplate = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        htmlTemplate = await viteServer.transformIndexHtml(req.originalUrl, rawTemplate);
      } else {
        htmlTemplate = fs.readFileSync(path.resolve(__dirname, 'dist', 'index.html'), 'utf-8');
      }

      if (firebaseCfg) {
        const reqLang = typeof req.query.lang === 'string' ? req.query.lang : '';
        const { linkDoc, brandTitle } = await fetchPublicLinkAndBrand(
          firebaseCfg,
          linkId,
          reqLang,
        );
        if (linkDoc) {
          htmlTemplate = injectOpenGraphTags(htmlTemplate, linkDoc, brandTitle, origin);
        }
      }

      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(htmlTemplate);
    } catch (err) {
      console.error('Error rendering /v/:id:', err);
      res.status(500).send('Internal Server Error');
    }
  });

  app.get('*', async (req: Request, res: Response) => {
    try {
      if (!isProd && viteServer) {
        const rawTemplate = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        const html = await viteServer.transformIndexHtml(req.originalUrl, rawTemplate);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } else {
        res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
      }
    } catch (err) {
      console.error('SPA fallback error:', err);
      res.status(500).send('Internal Server Error');
    }
  });

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
