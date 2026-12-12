import type { IncomingMessage, ServerResponse } from 'http';

interface VercelRequest extends IncomingMessage {
  query: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  send: (body: Buffer | string) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const rawParam = Array.isArray(req.query.fileId) ? req.query.fileId[0] : req.query.fileId;
  const fileId = String(rawParam || '').replace(/\.(jpg|jpeg|png|webp|gif)$/i, '');

  if (!/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
    res.status(400).send('Invalid file ID');
    return;
  }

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
      if (arr.byteLength === 0 || arr.byteLength > 4_000_000) continue;

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.status(200).send(Buffer.from(arr));
      return;
    } catch {
      // Try next URL
    } finally {
      clearTimeout(timer);
    }
  }

  res.status(404).send('Thumbnail unavailable');
}
