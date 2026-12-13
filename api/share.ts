import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

interface VercelRequest extends IncomingMessage {
  query: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  send: (body: string) => void;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  mapValue?: { fields?: FirestoreFields };
}

interface FirestoreFields {
  [key: string]: FirestoreFieldValue | undefined;
}

function getStringField(fields: FirestoreFields | undefined, key: string): string {
  return fields?.[key]?.stringValue ?? '';
}

function getBooleanField(fields: FirestoreFields | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

function getLocalizedLinkMeta(
  fields: FirestoreFields | undefined,
  lang: string,
): { title: string; description: string } {
  const baseTitle = getStringField(fields, 'title');
  const baseDesc = getStringField(fields, 'description');
  if (lang !== 'en' && lang !== 'th') {
    return { title: baseTitle, description: baseDesc };
  }
  const trFields = fields?.translations?.mapValue?.fields;
  const langFields = trFields?.[lang]?.mapValue?.fields;
  const trTitle = getStringField(langFields, 'title').trim();
  const trDesc = getStringField(langFields, 'description').trim();
  return {
    title: trTitle || baseTitle,
    description: trDesc || baseDesc,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const linkId = String(rawId || '');
  const rawLang = Array.isArray(req.query.lang) ? req.query.lang[0] : req.query.lang;
  const reqLang = String(rawLang || '').toLowerCase();

  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const origin = host ? `${proto}://${host}` : '';

  let html = '';
  const distIndexPath = path.resolve(process.cwd(), 'dist', 'index.html');
  if (fs.existsSync(distIndexPath)) {
    html = fs.readFileSync(distIndexPath, 'utf-8');
  } else if (origin) {
    const resp = await fetch(`${origin}/index.html`);
    html = await resp.text();
  }

  if (!html) {
    res.status(500).send('Application shell not found');
    return;
  }

  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath) && /^[a-zA-Z0-9_-]{4,64}$/.test(linkId)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId: string;
        apiKey: string;
        firestoreDatabaseId: string;
      };
      const baseDocPath = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId,
      )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId || '(default)')}/documents`;

      const [docResp, siteResp] = await Promise.all([
        fetch(`${baseDocPath}/links/${encodeURIComponent(linkId)}?key=${encodeURIComponent(cfg.apiKey)}`),
        fetch(`${baseDocPath}/settings/site?key=${encodeURIComponent(cfg.apiKey)}`),
      ]);

      let brandTitle = 'مِرسال';
      if (siteResp.ok) {
        const siteJson = (await siteResp.json()) as { fields?: FirestoreFields };
        const customBrand = getStringField(siteJson.fields, 'brandTitle').trim();
        if (customBrand) brandTitle = customBrand;
      }

      if (docResp.ok) {
        const json = (await docResp.json()) as { fields?: FirestoreFields };
        const fields = json.fields;
        if (fields) {
          const isHidden = getBooleanField(fields, 'isHidden');
          const localized = getLocalizedLinkMeta(fields, reqLang);
          const safeBrand = escapeHtmlAttr(brandTitle);
          const title = escapeHtmlAttr(
            isHidden ? brandTitle : localized.title || brandTitle,
          );
          const desc = escapeHtmlAttr(
            isHidden
              ? 'هذا المحتوى غير متاح حالياً.'
              : localized.description || `شاهد المحتوى عبر ${brandTitle}.`,
          );
          const mediaType = getStringField(fields, 'mediaType') || 'video';
          const sourceType = getStringField(fields, 'sourceType') || 'direct';
          const gdriveFileId = getStringField(fields, 'gdriveFileId');
          const resolvedMediaUrl = getStringField(fields, 'resolvedMediaUrl');
          const rawThumb = getStringField(fields, 'thumbnailUrl');
          const targetUrl = getStringField(fields, 'targetUrl');
          const redirectMode =
            getStringField(fields, 'redirectMode') === 'instant' ? 'instant' : 'page';

          let absoluteThumb = rawThumb;
          if (rawThumb.startsWith('/') && origin) {
            absoluteThumb = `${origin}${rawThumb}`;
          } else if (!rawThumb && sourceType === 'gdrive' && gdriveFileId && origin) {
            absoluteThumb = `${origin}/api/media/thumb/${encodeURIComponent(gdriveFileId)}.jpg`;
          } else if (!rawThumb && sourceType === 'youtube' && resolvedMediaUrl) {
            const ytMatch = resolvedMediaUrl.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
            if (ytMatch?.[1]) {
              absoluteThumb = `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
            }
          }

          const pageUrl = origin ? `${origin}/v/${encodeURIComponent(linkId)}` : `/v/${linkId}`;
          const isDirectMp4 =
            !isHidden &&
            mediaType === 'video' &&
            sourceType === 'direct' &&
            /\.mp4(\?|$)/i.test(resolvedMediaUrl);

          const metaLines = [
            `<title>${title} — ${safeBrand}</title>`,
            `<meta name="description" content="${desc}" />`,
            `<meta property="og:site_name" content="${safeBrand}" />`,
            `<meta property="og:title" content="${title}" />`,
            `<meta property="og:description" content="${desc}" />`,
            `<meta property="og:url" content="${escapeHtmlAttr(pageUrl)}" />`,
            `<meta property="og:type" content="${!isHidden && mediaType === 'video' ? 'video.other' : 'website'}" />`,
          ];

          if (!isHidden && absoluteThumb) {
            metaLines.push(`<meta property="og:image" content="${escapeHtmlAttr(absoluteThumb)}" />`);
            metaLines.push(`<meta property="og:image:secure_url" content="${escapeHtmlAttr(absoluteThumb)}" />`);
            metaLines.push(`<meta property="og:image:width" content="1200" />`);
            metaLines.push(`<meta property="og:image:height" content="630" />`);
            metaLines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(absoluteThumb)}" />`);
          }

          if (isDirectMp4 && resolvedMediaUrl) {
            const safeVideo = escapeHtmlAttr(resolvedMediaUrl);
            metaLines.push(`<meta property="og:video" content="${safeVideo}" />`);
            metaLines.push(`<meta property="og:video:url" content="${safeVideo}" />`);
            metaLines.push(`<meta property="og:video:secure_url" content="${safeVideo}" />`);
            metaLines.push(`<meta property="og:video:type" content="video/mp4" />`);
            metaLines.push(`<meta property="og:video:width" content="1280" />`);
            metaLines.push(`<meta property="og:video:height" content="720" />`);
            metaLines.push(`<meta name="twitter:card" content="player" />`);
            metaLines.push(`<meta name="twitter:player:stream" content="${safeVideo}" />`);
          } else if (!isHidden && mediaType === 'video' && sourceType === 'youtube' && resolvedMediaUrl) {
            const ytEmbed = escapeHtmlAttr(resolvedMediaUrl);
            metaLines.push(`<meta property="og:video:url" content="${ytEmbed}" />`);
            metaLines.push(`<meta property="og:video:secure_url" content="${ytEmbed}" />`);
            metaLines.push(`<meta property="og:video:type" content="text/html" />`);
            metaLines.push(`<meta property="og:video:width" content="1280" />`);
            metaLines.push(`<meta property="og:video:height" content="720" />`);
            metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
          } else if (!isHidden && mediaType === 'video' && sourceType === 'gdrive' && gdriveFileId) {
            const previewEmbed = escapeHtmlAttr(
              `https://drive.google.com/file/d/${gdriveFileId}/preview`,
            );
            metaLines.push(`<meta property="og:video:url" content="${previewEmbed}" />`);
            metaLines.push(`<meta property="og:video:type" content="text/html" />`);
            metaLines.push(`<meta property="og:video:width" content="1280" />`);
            metaLines.push(`<meta property="og:video:height" content="720" />`);
            metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
          } else {
            metaLines.push(`<meta name="twitter:card" content="summary_large_image" />`);
          }

          const instantRedirectScript =
            !isHidden &&
            mediaType === 'link' &&
            redirectMode === 'instant' &&
            /^https?:\/\//i.test(targetUrl)
              ? `<script>if(!/bot|crawl|spider|whatsapp|telegram|line|facebook|twitter|discord|slack|preview/i.test(navigator.userAgent)){window.location.replace(${JSON.stringify(targetUrl).replace(/</g, '\\u003c')});}</script>`
              : '';

          html = html
            .replace(/<title>[\s\S]*?<\/title>/i, '')
            .replace(/<meta\s+name="description"[^>]*>/gi, '')
            .replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '')
            .replace(/<meta\s+name="twitter:[^"]+"[^>]*>/gi, '')
            .replace('</head>', `  ${metaLines.join('\n    ')}\n    ${instantRedirectScript}\n  </head>`);
        }
      }
    } catch {
      // Fallback to base shell if Firestore fetch fails
    }
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.status(200).send(html);
}
