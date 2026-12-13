interface CfContext {
  params: { fileId?: string };
}

export async function onRequestGet(context: CfContext): Promise<Response> {
  const raw = String(context.params?.fileId || '').replace(/\.(jpg|jpeg|png|webp|gif)$/i, '');
  if (!/^[a-zA-Z0-9_-]{10,128}$/.test(raw)) {
    return new Response('Invalid file ID', { status: 400 });
  }

  const candidates = [
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(raw)}=w1200`,
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(raw)}&sz=w1200`,
  ];

  for (const url of candidates) {
    try {
      const resp = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MirsalPreviewProxy/1.0)' },
      });
      if (!resp.ok) continue;
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) continue;
      const buf = await resp.arrayBuffer();
      if (buf.byteLength === 0 || buf.byteLength > 4_000_000) continue;

      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      // Try next candidate
    }
  }

  return new Response('Thumbnail unavailable', { status: 404 });
}
