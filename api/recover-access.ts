import { createHash, randomInt } from 'crypto';
import fs from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';

interface VercelRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

interface FirebaseCfg {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseCfg(): FirebaseCfg | null {
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8'),
    );
    return {
      projectId: String(raw.projectId || ''),
      apiKey: String(raw.apiKey || ''),
      firestoreDatabaseId: String(raw.firestoreDatabaseId || '(default)'),
    };
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function readJsonBody(req: VercelRequest): Promise<unknown> {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    if (chunks.reduce((sum, c) => sum + c.length, 0) > 64 * 1024) {
      throw new Error('Payload too large');
    }
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

async function patchAccessCodeHash(
  cfg: FirebaseCfg,
  idToken: string,
  newHash: string,
): Promise<boolean> {
  const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/settings/access`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit`;

  const resp = await fetch(commitUrl, {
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
              operatorCodeHash: { stringValue: newHash },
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
  return resp.ok;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const cfg = loadFirebaseCfg();
  if (!cfg || !cfg.projectId || !cfg.apiKey) {
    res.status(500).json({ error: 'إعدادات Firebase غير متوفرة على الخادم.' });
    return;
  }

  try {
    const body = (await readJsonBody(req)) as { idToken?: unknown };
    const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken || idToken.length > 8192) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' });
      return;
    }

    // 1. Verify Firebase ID Token
    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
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

    // 2. Read settings/access with user's token (enforces Firestore security rules)
    const accessUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId,
    )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/settings/access`;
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

    const operatorName = accessDoc.fields?.operatorName?.stringValue || 'المشرف';
    const oldHash = accessDoc.fields?.operatorCodeHash?.stringValue || '';

    // 3. Check if Resend email service is configured
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      res.status(200).json({
        emailSent: false,
        reason: 'email_not_configured',
        email,
      });
      return;
    }

    // 4. Generate fresh 6-digit access code & update hash
    const newCode = String(randomInt(100000, 1000000));
    const newHash = createHash('sha256').update(newCode).digest('hex');

    const updated = await patchAccessCodeHash(cfg, idToken, newHash);
    if (!updated) {
      res.status(500).json({ error: 'تعذر تحديث رمز الدخول المؤقت في قاعدة البيانات.' });
      return;
    }

    const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || 'Mirsal Security <onboarding@resend.dev>';
    const safeName = escapeHtml(operatorName);
    const safeCode = escapeHtml(newCode);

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
        text: `مرحباً ${operatorName},\n\nبيانات الدخول المؤقتة الخاصة بك:\nالاسم: ${operatorName}\nرقم الدخول الجديد: ${newCode}\n\nيُنصح بتغيير رقم الدخول لاحقاً من تبويب الإعدادات.`,
        html: `<div dir="rtl" style="font-family:sans-serif;line-height:1.8;color:#0f172a">
          <h2 style="margin:0 0 12px">استعادة بيانات الدخول</h2>
          <p>تم إنشاء رقم دخول مؤقت لحسابك المعتمد:</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:12px 0">
            <p style="margin:4px 0"><strong>الاسم:</strong> ${safeName}</p>
            <p style="margin:4px 0"><strong>رقم الدخول الجديد:</strong> <span dir="ltr" style="font-family:monospace;font-size:18px;font-weight:bold">${safeCode}</span></p>
          </div>
          <p style="font-size:12px;color:#64748b">يمكنك تعديل الاسم والرقم في أي وقت من الإعدادات ← الدخول والأمان.</p>
        </div>`,
      }),
    });

    if (!emailResp.ok) {
      // Roll back hash so user isn't locked out of old code
      if (oldHash) {
        await patchAccessCodeHash(cfg, idToken, oldHash);
      }
      res.status(502).json({
        error: 'تعذر إرسال رسالة البريد الإلكتروني حالياً. تأكد من صلاحية RESEND_API_KEY أو استخدم خيار إعادة التعيين عبر Google.',
      });
      return;
    }

    res.status(200).json({
      emailSent: true,
      email,
    });
  } catch (err) {
    console.error('Recover access error:', err);
    res.status(500).json({ error: 'حدث خطأ أثناء معالجة طلب الاستعادة.' });
  }
}
