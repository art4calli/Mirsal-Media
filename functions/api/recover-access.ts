interface Env {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  FIREBASE_DATABASE_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}

const DEFAULT_PROJECT_ID = 'smurfy-study-78spf';
const DEFAULT_DB_ID = 'ai-studio-884f78f7-fdd5-4112-852d-baab4e333353';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSixDigitCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function patchAccessCodeHash(
  projectId: string,
  dbId: string,
  idToken: string,
  newHash: string,
): Promise<boolean> {
  const docName = `projects/${projectId}/databases/${dbId}/documents/settings/access`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/${encodeURIComponent(dbId)}/documents:commit`;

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

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const projectId = context.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
  const dbId = context.env.FIREBASE_DATABASE_ID || DEFAULT_DB_ID;
  const apiKey = context.env.FIREBASE_API_KEY || '';
  const resendKey = context.env.RESEND_API_KEY || '';

  if (!apiKey) {
    return new Response(JSON.stringify({ emailSent: false, reason: 'missing_firebase_key' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await context.request.json()) as { idToken?: unknown };
    const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      return new Response(JSON.stringify({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!verifyResp.ok) {
      return new Response(JSON.stringify({ error: 'جلسة Google غير صالحة.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const verifyJson = (await verifyResp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const account = verifyJson.users?.[0];
    const email = (account?.email || '').trim().toLowerCase();
    if (!email || !account?.emailVerified) {
      return new Response(JSON.stringify({ error: 'البريد غير موثق.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const accessUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId,
    )}/databases/${encodeURIComponent(dbId)}/documents/settings/access`;
    const accessResp = await fetch(accessUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!accessResp.ok) {
      return new Response(JSON.stringify({ error: 'البريد غير مصرح له.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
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
      return new Response(JSON.stringify({ error: 'البريد غير مصرح له.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!resendKey) {
      return new Response(
        JSON.stringify({ emailSent: false, reason: 'email_not_configured', email }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const operatorName = accessDoc.fields?.operatorName?.stringValue || 'المشرف';
    const oldHash = accessDoc.fields?.operatorCodeHash?.stringValue || '';
    const newCode = generateSixDigitCode();
    const newHash = await sha256Hex(newCode);

    const updated = await patchAccessCodeHash(projectId, dbId, idToken, newHash);
    if (!updated) {
      return new Response(JSON.stringify({ error: 'تعذر تحديث الرمز.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const fromAddress = context.env.RESEND_FROM_EMAIL || 'Mirsal Security <onboarding@resend.dev>';
    const emailResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [email],
        subject: 'استعادة اسم الدخول والرقم السري',
        text: `الاسم: ${operatorName}\nرقم الدخول الجديد: ${newCode}`,
        html: `<div dir="rtl" style="font-family:sans-serif"><p><strong>الاسم:</strong> ${escapeHtml(
          operatorName,
        )}</p><p><strong>رقم الدخول الجديد:</strong> ${escapeHtml(newCode)}</p></div>`,
      }),
    });

    if (!emailResp.ok) {
      if (oldHash) await patchAccessCodeHash(projectId, dbId, idToken, oldHash);
      return new Response(JSON.stringify({ error: 'تعذر إرسال البريد.' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ emailSent: true, email }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'حدث خطأ أثناء الاستعادة.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
