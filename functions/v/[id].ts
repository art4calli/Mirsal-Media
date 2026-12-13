import firebaseConfig from '../../firebase-applet-config.json';

interface CfContext {
  request: Request;
  params: { id?: string };
  env: { ASSETS: { fetch: (req: Request | URL | string) => Promise<Response> } };
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  mapValue?: { fields?: FirestoreFieldMap };
}

interface FirestoreFieldMap {
  [key: string]: FirestoreFieldValue | undefined;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getStr(fields: FirestoreFieldMap | undefined, key: string): string {
  return fields?.[key]?.stringValue ?? '';
}

function getBool(fields: FirestoreFieldMap | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

function getLocalizedLinkMeta(
  fields: FirestoreFieldMap | undefined,
  lang: string,
): { title: string; description: string } {
  const baseTitle = getStr(fields, 'title');
  const baseDesc = getStr(fields, 'description');
  if (lang !== 'en' && lang !== 'th') {
    return { title: baseTitle, description: baseDesc };
  }
  const trFields = fields?.translations?.mapValue?.fields;
  const langFields = trFields?.[lang]?.mapValue?.fields;
  const trTitle = getStr(langFields, 'title').trim();
  const trDesc = getStr(langFields, 'description').trim();
  return {
    title: trTitle || baseTitle,
    description: trDesc || baseDesc,
  };
}

export async function onRequestGet(context: CfContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const origin = reqUrl.origin;
  const linkId = String(context.params?.id || '');
  const reqLang = (reqUrl.searchParams.get('lang') || '').toLowerCase();

  const assetResp = await context.env.ASSETS.fetch(new Request(`${origin}/index.html`));
  if (!assetResp.ok) {
    return new Response('Application shell not found', { status: 500 });
  }
  let html = await assetResp.text();

  if (/^[a-zA-Z0-9_-]{4,64}$/.test(linkId) && firebaseConfig?.projectId && firebaseConfig?.apiKey) {
    try {
      const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
      const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId,
      )}/databases/${encodeURIComponent(dbId)}/documents`;

      const [linkResp, siteResp] = await Promise.all([
        fetch(`${base}/links/${encodeURIComponent(linkId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`),
        fetch(`${base}/settings/site?key=${encodeURIComponent(firebaseConfig.apiKey)}`),
      ]);

      let brandTitle = 'مِرسال';
      if (siteResp.ok) {
        const siteJson = (await siteResp.json()) as { fields?: FirestoreFieldMap };
        const customBrand = getStr(siteJson.fields, 'brandTitle').trim();
        if (customBrand) brandTitle = customBrand;
      }

      if (linkResp.ok) {
        const json = (await linkResp.json()) as { fields?: FirestoreFieldMap };
        const fields = json.fields;
        if (fields) {
          const isHidden = getBool(fields, 'isHidden');
          const localized = getLocalizedLinkMeta(fields, reqLang);
          const safeBrand = escapeHtmlAttr(brandTitle);
          const title = escapeHtmlAttr(isHidden ? brandTitle : localized.title || brandTitle);
          const desc = escapeHtmlAttr(
            isHidden
              ? 'هذا المحتوى غير متاح حالياً.'
              : localized.description || `شاهد المحتوى عبر ${brandTitle}.`,
          );
          const mediaType = getStr(fields, 'mediaType') || 'video';
          const sourceType = getStr(fields, 'sourceType') || 'direct';
          const gdriveFileId = getStr(fields, 'gdriveFileId');
          const resolvedMediaUrl = getStr(fields, 'resolvedMediaUrl');
          const rawThumb = getStr(fields, 'thumbnailUrl');
          const targetUrl = getStr(fields, 'targetUrl');
          const redirectMode = getStr(fields, 'redirectMode') === 'instant' ? 'instant' : 'page';

          let absoluteThumb = rawThumb;
          if (rawThumb.startsWith('/')) {
            absoluteThumb = `${origin}${rawThumb}`;
          } else if (!rawThumb && sourceType === 'gdrive' && gdriveFileId) {
            absoluteThumb = `${origin}/api/media/thumb/${encodeURIComponent(gdriveFileId)}.jpg`;
          } else if (!rawThumb && sourceType === 'youtube' && resolvedMediaUrl) {
            const ytMatch = resolvedMediaUrl.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
            if (ytMatch?.[1]) {
              absoluteThumb = `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
            }
          }

          const pageUrl = `${origin}/v/${encodeURIComponent(linkId)}`;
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
      // Fallback cleanly to shell
    }
  }

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=60',
    },
  });
}
