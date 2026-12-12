import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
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

function getStringField(
  fields: Record<string, { stringValue?: string }> | undefined,
  key: string,
): string {
  return fields?.[key]?.stringValue ?? '';
}

async function fetchPublicLinkDoc(
  cfg: FirebaseConfig,
  linkId: string,
): Promise<FirestoreLinkDoc | null> {
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(linkId)) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/links/${encodeURIComponent(
    linkId,
  )}?key=${encodeURIComponent(cfg.apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    const fields = json.fields;
    if (!fields) return null;

    const mediaTypeRaw = getStringField(fields, 'mediaType');
    const sourceTypeRaw = getStringField(fields, 'sourceType');
    const redirectModeRaw = getStringField(fields, 'redirectMode');

    return {
      id: getStringField(fields, 'id') || linkId,
      title: getStringField(fields, 'title'),
      description: getStringField(fields, 'description'),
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
    };
  } catch {
    return null;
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
  origin: string,
): string {
  const pageUrl = `${origin}/v/${encodeURIComponent(linkDoc.id)}`;
  const safeTitle = escapeHtmlAttr(linkDoc.title || 'مِرسال');
  const safeDesc = escapeHtmlAttr(
    linkDoc.description || 'شاهد المحتوى عبر مِرسال — استوديو مشاركة الفيديو والصور.',
  );

  let absoluteThumb = '';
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

  const isDirectMp4 =
    linkDoc.mediaType === 'video' &&
    linkDoc.sourceType === 'direct' &&
    /\.mp4(\?|$)/i.test(linkDoc.resolvedMediaUrl);

  const metaLines = [
    `<title>${safeTitle} — مِرسال</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<meta property="og:site_name" content="مِرسال · Mirsal" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(pageUrl)}" />`,
    `<meta property="og:type" content="${linkDoc.mediaType === 'video' ? 'video.other' : 'website'}" />`,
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
  } else if (linkDoc.mediaType === 'video' && linkDoc.sourceType === 'youtube' && linkDoc.resolvedMediaUrl) {
    const ytEmbed = escapeHtmlAttr(linkDoc.resolvedMediaUrl);
    metaLines.push(`<meta property="og:video:url" content="${ytEmbed}" />`);
    metaLines.push(`<meta property="og:video:secure_url" content="${ytEmbed}" />`);
    metaLines.push(`<meta property="og:video:type" content="text/html" />`);
    metaLines.push(`<meta property="og:video:width" content="1280" />`);
    metaLines.push(`<meta property="og:video:height" content="720" />`);
    metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
  } else if (linkDoc.mediaType === 'video' && linkDoc.sourceType === 'gdrive' && linkDoc.gdriveFileId) {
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

  // Strip default title/description/og/twitter meta tags before injecting link-specific ones
  const cleanedHtml = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '')
    .replace(/<meta\s+name="twitter:[^"]+"[^>]*>/gi, '');

  const instantRedirectScript =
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

  const firebaseCfg = loadFirebaseConfig();
  const isProd = process.env.NODE_ENV === 'production';

  // Proxy Google Drive thumbnails so WhatsApp / Telegram / LINE crawlers receive direct image bytes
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

  // Dynamic Open Graph injection for /v/:id watch pages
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
        const linkDoc = await fetchPublicLinkDoc(firebaseCfg, linkId);
        if (linkDoc) {
          htmlTemplate = injectOpenGraphTags(htmlTemplate, linkDoc, origin);
        }
      }

      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(htmlTemplate);
    } catch (err) {
      console.error('Error rendering /v/:id:', err);
      res.status(500).send('Internal Server Error');
    }
  });

  // Fallback SPA route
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
