import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../firebase';
import { OperationType } from './firestoreErrors';
import { isHttpUrl, parseMediaInput } from './mediaParser';
import {
  AttachmentType,
  LINK_CONSTRAINTS,
  MediaAttachment,
  MediaLink,
  MediaLinkDraft,
  SourceType,
} from '../types/mediaLink';

const COLLECTION = 'links';

export function generateShortId(length: number = 8): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let result = '';
  const array = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(array);
    for (let i = 0; i < length; i++) {
      result += chars[array[i] % chars.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      result += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return result;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function sanitizeAttachments(raw: unknown): MediaAttachment[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: MediaAttachment[] = [];
  for (const item of raw) {
    if (cleaned.length >= LINK_CONSTRAINTS.MAX_ATTACHMENTS) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawType = String(obj.type ?? 'image');
    const type: AttachmentType =
      rawType === 'video' || rawType === 'audio' ? rawType : 'image';
    const url = String(obj.url ?? '').trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
    const label = String(obj.label ?? '').trim().slice(0, LINK_CONSTRAINTS.ATTACHMENT_LABEL_MAX);
    if (!isHttpUrl(url)) continue;
    cleaned.push({ type, url, label });
  }
  return cleaned;
}

function mapDocToMediaLink(id: string, data: Record<string, unknown>): MediaLink {
  const rawSource = String(data.sourceType ?? 'direct');
  const sourceType: SourceType =
    rawSource === 'gdrive' || rawSource === 'youtube' ? rawSource : 'direct';

  return {
    id: typeof data.id === 'string' ? data.id : id,
    ownerId: String(data.ownerId ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    mediaType: (data.mediaType as MediaLink['mediaType']) || 'video',
    sourceType,
    originalUrl: String(data.originalUrl ?? ''),
    gdriveFileId: String(data.gdriveFileId ?? ''),
    resolvedMediaUrl: String(data.resolvedMediaUrl ?? ''),
    thumbnailUrl: String(data.thumbnailUrl ?? ''),
    targetUrl: String(data.targetUrl ?? ''),
    redirectMode: data.redirectMode === 'instant' ? 'instant' : 'page',
    attachments: sanitizeAttachments(data.attachments),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function listUserLinks(uid: string): Promise<MediaLink[]> {
  try {
    const q = query(collection(db, COLLECTION), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapDocToMediaLink(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  } catch (error) {
    throw handleFirestoreError(error, OperationType.LIST, COLLECTION);
  }
}

export async function getPublicMediaLink(linkId: string): Promise<MediaLink | null> {
  if (!LINK_CONSTRAINTS.ID_PATTERN.test(linkId) || linkId.length < LINK_CONSTRAINTS.ID_MIN) {
    return null;
  }
  const path = `${COLLECTION}/${linkId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTION, linkId));
    if (!snap.exists()) return null;
    return mapDocToMediaLink(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    throw handleFirestoreError(error, OperationType.GET, path);
  }
}

function validateAttachmentsDraft(attachments: MediaAttachment[]): MediaAttachment[] {
  const result: MediaAttachment[] = [];
  for (let i = 0; i < attachments.length; i++) {
    const item = attachments[i];
    const url = item.url.trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
    const label = item.label.trim().slice(0, LINK_CONSTRAINTS.ATTACHMENT_LABEL_MAX);
    if (!url) continue;
    if (!isHttpUrl(url)) {
      throw new Error(`رابط المرفق رقم ${i + 1} غير صالح. يجب أن يبدأ بـ https:// أو http://`);
    }
    if (result.length >= LINK_CONSTRAINTS.MAX_ATTACHMENTS) {
      throw new Error(`الحد الأقصى للمرفقات الإضافية هو ${LINK_CONSTRAINTS.MAX_ATTACHMENTS}.`);
    }
    result.push({ type: item.type, url, label });
  }
  return result;
}

export async function createMediaLink(uid: string, draft: MediaLinkDraft): Promise<MediaLink> {
  const id = generateShortId(8);
  const parsed = parseMediaInput(
    draft.originalUrl,
    draft.mediaType,
    draft.customThumbnailUrl,
    draft.targetUrl,
  );
  if (!parsed.isValid) {
    throw new Error(parsed.errorMessage || 'الرابط المدخل غير صالح.');
  }

  const title = draft.title.trim().slice(0, LINK_CONSTRAINTS.TITLE_MAX);
  if (!title) {
    throw new Error('يرجى إدخال عنوان الموضوع.');
  }
  const description = draft.description.trim().slice(0, LINK_CONSTRAINTS.DESCRIPTION_MAX);
  const originalUrl = draft.originalUrl.trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
  const resolvedMediaUrl = parsed.resolvedMediaUrl.slice(0, LINK_CONSTRAINTS.URL_MAX);
  const thumbnailUrl = parsed.thumbnailUrl.slice(0, LINK_CONSTRAINTS.URL_MAX);
  const gdriveFileId = parsed.gdriveFileId.slice(0, LINK_CONSTRAINTS.GDRIVE_ID_MAX);
  const targetUrl =
    parsed.mediaType === 'link' ? parsed.targetUrl.slice(0, LINK_CONSTRAINTS.URL_MAX) : '';
  const redirectMode = parsed.mediaType === 'link' ? draft.redirectMode : 'page';
  const attachments = validateAttachmentsDraft(draft.attachments || []);

  const path = `${COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, COLLECTION, id), {
      id,
      ownerId: uid,
      title,
      description,
      mediaType: parsed.mediaType,
      sourceType: parsed.sourceType,
      originalUrl,
      gdriveFileId,
      resolvedMediaUrl,
      thumbnailUrl,
      targetUrl,
      redirectMode,
      attachments,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const now = Date.now();
    return {
      id,
      ownerId: uid,
      title,
      description,
      mediaType: parsed.mediaType,
      sourceType: parsed.sourceType,
      originalUrl,
      gdriveFileId,
      resolvedMediaUrl,
      thumbnailUrl,
      targetUrl,
      redirectMode,
      attachments,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMediaLink(linkId: string, draft: MediaLinkDraft): Promise<Partial<MediaLink>> {
  const parsed = parseMediaInput(
    draft.originalUrl,
    draft.mediaType,
    draft.customThumbnailUrl,
    draft.targetUrl,
  );
  if (!parsed.isValid) {
    throw new Error(parsed.errorMessage || 'الرابط المدخل غير صالح.');
  }

  const title = draft.title.trim().slice(0, LINK_CONSTRAINTS.TITLE_MAX);
  if (!title) {
    throw new Error('يرجى إدخال عنوان الموضوع.');
  }
  const description = draft.description.trim().slice(0, LINK_CONSTRAINTS.DESCRIPTION_MAX);
  const originalUrl = draft.originalUrl.trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
  const resolvedMediaUrl = parsed.resolvedMediaUrl.slice(0, LINK_CONSTRAINTS.URL_MAX);
  const thumbnailUrl = parsed.thumbnailUrl.slice(0, LINK_CONSTRAINTS.URL_MAX);
  const gdriveFileId = parsed.gdriveFileId.slice(0, LINK_CONSTRAINTS.GDRIVE_ID_MAX);
  const targetUrl =
    parsed.mediaType === 'link' ? parsed.targetUrl.slice(0, LINK_CONSTRAINTS.URL_MAX) : '';
  const redirectMode = parsed.mediaType === 'link' ? draft.redirectMode : 'page';
  const attachments = validateAttachmentsDraft(draft.attachments || []);

  const path = `${COLLECTION}/${linkId}`;
  try {
    await updateDoc(doc(db, COLLECTION, linkId), {
      title,
      description,
      mediaType: parsed.mediaType,
      sourceType: parsed.sourceType,
      originalUrl,
      gdriveFileId,
      resolvedMediaUrl,
      thumbnailUrl,
      targetUrl,
      redirectMode,
      attachments,
      updatedAt: serverTimestamp(),
    });

    return {
      title,
      description,
      mediaType: parsed.mediaType,
      sourceType: parsed.sourceType,
      originalUrl,
      gdriveFileId,
      resolvedMediaUrl,
      thumbnailUrl,
      targetUrl,
      redirectMode,
      attachments,
      updatedAt: Date.now(),
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMediaLink(linkId: string): Promise<void> {
  const path = `${COLLECTION}/${linkId}`;
  try {
    await deleteDoc(doc(db, COLLECTION, linkId));
  } catch (error) {
    throw handleFirestoreError(error, OperationType.DELETE, path);
  }
}
