import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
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
import { isHttpUrl, isLocalOrHttpUrl, parseMediaInput } from './mediaParser';
import {
  AttachmentType,
  CtaType,
  EMPTY_LINK_TRANSLATIONS,
  EMPTY_SOURCE_STATS,
  LINK_CONSTRAINTS,
  LinkTranslations,
  MediaAttachment,
  MediaLink,
  MediaLinkDraft,
  SourceStats,
  SourceType,
  TrafficSource,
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
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function toNonNegInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.floor(num);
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
      rawType === 'video' ||
      rawType === 'audio' ||
      rawType === 'page' ||
      rawType === 'pdf' ||
      rawType === 'text'
        ? rawType
        : 'image';
    const label = String(obj.label ?? '').trim().slice(0, LINK_CONSTRAINTS.ATTACHMENT_LABEL_MAX);

    if (type === 'text') {
      const text = String(obj.text ?? '').trim().slice(0, LINK_CONSTRAINTS.ATTACHMENT_TEXT_MAX);
      if (!label && !text) continue;
      cleaned.push({ type: 'text', url: '', label, text });
      continue;
    }

    const url = String(obj.url ?? '').trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
    if (!isHttpUrl(url)) continue;
    cleaned.push({ type, url, label, text: '' });
  }
  return cleaned;
}

function sanitizeSourceStats(raw: unknown): SourceStats {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    line: toNonNegInt(obj.line),
    whatsapp: toNonNegInt(obj.whatsapp),
    telegram: toNonNegInt(obj.telegram),
    facebook: toNonNegInt(obj.facebook),
    x: toNonNegInt(obj.x),
    direct: toNonNegInt(obj.direct),
  };
}

export function sanitizeLinkTranslations(raw: unknown): LinkTranslations {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const enObj = obj.en && typeof obj.en === 'object' ? (obj.en as Record<string, unknown>) : {};
  const thObj = obj.th && typeof obj.th === 'object' ? (obj.th as Record<string, unknown>) : {};
  return {
    en: {
      title: String(enObj.title ?? '').trim().slice(0, LINK_CONSTRAINTS.TITLE_MAX),
      description: String(enObj.description ?? '').trim().slice(0, LINK_CONSTRAINTS.DESCRIPTION_MAX),
    },
    th: {
      title: String(thObj.title ?? '').trim().slice(0, LINK_CONSTRAINTS.TITLE_MAX),
      description: String(thObj.description ?? '').trim().slice(0, LINK_CONSTRAINTS.DESCRIPTION_MAX),
    },
  };
}

export function resolveCtaType(url: string, explicit?: CtaType): CtaType {
  const cleanUrl = url.trim();
  if (!cleanUrl) return 'none';
  if (explicit === 'pdf' || explicit === 'page') return explicit;
  return /\.pdf(\?|$|#)/i.test(cleanUrl) ? 'pdf' : 'page';
}

function mapDocToMediaLink(id: string, data: Record<string, unknown>): MediaLink {
  const rawSource = String(data.sourceType ?? 'direct');
  const sourceType: SourceType =
    rawSource === 'gdrive' || rawSource === 'youtube' ? rawSource : 'direct';

  const ctaUrl = String(data.ctaUrl ?? '').trim();
  const rawCtaType = String(data.ctaType ?? 'none');
  const ctaType: CtaType =
    rawCtaType === 'pdf' || rawCtaType === 'page'
      ? rawCtaType
      : ctaUrl
        ? resolveCtaType(ctaUrl)
        : 'none';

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
    isHidden: Boolean(data.isHidden),
    expiresAt: toNonNegInt(data.expiresAt),
    ctaUrl,
    ctaType,
    translations: sanitizeLinkTranslations(data.translations),
    viewsCount: toNonNegInt(data.viewsCount),
    clicksCount: toNonNegInt(data.clicksCount),
    sourceStats: sanitizeSourceStats(data.sourceStats),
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
    const label = (item.label || '').trim().slice(0, LINK_CONSTRAINTS.ATTACHMENT_LABEL_MAX);

    if (item.type === 'text') {
      const text = (item.text || '').trim().slice(0, LINK_CONSTRAINTS.ATTACHMENT_TEXT_MAX);
      if (!label && !text) continue;
      if (result.length >= LINK_CONSTRAINTS.MAX_ATTACHMENTS) {
        throw new Error(`الحد الأقصى للمرفقات الإضافية هو ${LINK_CONSTRAINTS.MAX_ATTACHMENTS}.`);
      }
      result.push({ type: 'text', url: '', label, text });
      continue;
    }

    const url = (item.url || '').trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
    if (!url) continue;
    if (!isHttpUrl(url)) {
      throw new Error(`رابط المرفق رقم ${i + 1} غير صالح. يجب أن يبدأ بـ https:// أو http://`);
    }
    if (result.length >= LINK_CONSTRAINTS.MAX_ATTACHMENTS) {
      throw new Error(`الحد الأقصى للمرفقات الإضافية هو ${LINK_CONSTRAINTS.MAX_ATTACHMENTS}.`);
    }
    result.push({ type: item.type, url, label, text: '' });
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

  const ctaUrl = draft.ctaUrl.trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
  if (ctaUrl && !isLocalOrHttpUrl(ctaUrl)) {
    throw new Error('الرابط الإضافي أو رابط ملف PDF يجب أن يبدأ بـ https:// أو http://');
  }
  const ctaType = resolveCtaType(
    parsed.mediaType === 'link' ? targetUrl : ctaUrl,
    draft.ctaType,
  );
  const expiresAt = toNonNegInt(draft.expiresAt);
  const isHidden = Boolean(draft.isHidden);
  const translations = sanitizeLinkTranslations(draft.translations || EMPTY_LINK_TRANSLATIONS);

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
      isHidden,
      expiresAt,
      ctaUrl,
      ctaType,
      translations,
      viewsCount: 0,
      clicksCount: 0,
      sourceStats: { ...EMPTY_SOURCE_STATS },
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
      isHidden,
      expiresAt,
      ctaUrl,
      ctaType,
      translations,
      viewsCount: 0,
      clicksCount: 0,
      sourceStats: { ...EMPTY_SOURCE_STATS },
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMediaLink(
  existingItem: MediaLink,
  draft: MediaLinkDraft,
): Promise<Partial<MediaLink>> {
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

  const ctaUrl = draft.ctaUrl.trim().slice(0, LINK_CONSTRAINTS.URL_MAX);
  if (ctaUrl && !isLocalOrHttpUrl(ctaUrl)) {
    throw new Error('الرابط الإضافي أو رابط ملف PDF يجب أن يبدأ بـ https:// أو http://');
  }
  const ctaType = resolveCtaType(
    parsed.mediaType === 'link' ? targetUrl : ctaUrl,
    draft.ctaType,
  );
  const expiresAt = toNonNegInt(draft.expiresAt);
  const isHidden = typeof draft.isHidden === 'boolean' ? draft.isHidden : existingItem.isHidden;
  const translations = sanitizeLinkTranslations(draft.translations ?? existingItem.translations);

  const path = `${COLLECTION}/${existingItem.id}`;
  try {
    const docRef = doc(db, COLLECTION, existingItem.id);
    const liveSnap = await getDoc(docRef);
    const liveData = liveSnap.exists() ? (liveSnap.data() as Record<string, unknown>) : {};
    const liveViews =
      typeof liveData.viewsCount === 'number'
        ? toNonNegInt(liveData.viewsCount)
        : existingItem.viewsCount ?? 0;
    const liveClicks =
      typeof liveData.clicksCount === 'number'
        ? toNonNegInt(liveData.clicksCount)
        : existingItem.clicksCount ?? 0;
    const liveStats = liveData.sourceStats
      ? sanitizeSourceStats(liveData.sourceStats)
      : existingItem.sourceStats ?? { ...EMPTY_SOURCE_STATS };

    await updateDoc(docRef, {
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
      isHidden,
      expiresAt,
      ctaUrl,
      ctaType,
      translations,
      viewsCount: liveViews,
      clicksCount: liveClicks,
      sourceStats: liveStats,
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
      isHidden,
      expiresAt,
      ctaUrl,
      ctaType,
      translations,
      viewsCount: liveViews,
      clicksCount: liveClicks,
      sourceStats: liveStats,
      updatedAt: Date.now(),
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLinkTranslations(
  item: MediaLink,
  nextArTitle: string,
  nextArDescription: string,
  nextTranslations: LinkTranslations,
): Promise<MediaLink> {
  const title = nextArTitle.trim().slice(0, LINK_CONSTRAINTS.TITLE_MAX) || item.title;
  const description = nextArDescription.trim().slice(0, LINK_CONSTRAINTS.DESCRIPTION_MAX);
  const translations = sanitizeLinkTranslations(nextTranslations);
  const path = `${COLLECTION}/${item.id}`;

  try {
    const docRef = doc(db, COLLECTION, item.id);
    const liveSnap = await getDoc(docRef);
    const liveData = liveSnap.exists() ? (liveSnap.data() as Record<string, unknown>) : {};
    const liveLink = liveSnap.exists() ? mapDocToMediaLink(liveSnap.id, liveData) : item;

    const liveViews =
      typeof liveData.viewsCount === 'number'
        ? toNonNegInt(liveData.viewsCount)
        : item.viewsCount ?? 0;
    const liveClicks =
      typeof liveData.clicksCount === 'number'
        ? toNonNegInt(liveData.clicksCount)
        : item.clicksCount ?? 0;
    const liveStats = liveData.sourceStats
      ? sanitizeSourceStats(liveData.sourceStats)
      : item.sourceStats ?? { ...EMPTY_SOURCE_STATS };

    const safeOriginalUrl = (liveLink.originalUrl || item.originalUrl || '').trim();
    const safeResolvedUrl = (liveLink.resolvedMediaUrl || item.resolvedMediaUrl || safeOriginalUrl).trim();
    const safeTargetUrl =
      liveLink.mediaType === 'link'
        ? (liveLink.targetUrl || safeResolvedUrl || safeOriginalUrl).trim()
        : (liveLink.targetUrl || '').trim();

    await updateDoc(docRef, {
      title,
      description,
      mediaType: liveLink.mediaType || 'video',
      sourceType: liveLink.sourceType || 'direct',
      originalUrl: safeOriginalUrl,
      gdriveFileId: liveLink.gdriveFileId || '',
      resolvedMediaUrl: safeResolvedUrl,
      thumbnailUrl: liveLink.thumbnailUrl || '',
      targetUrl: safeTargetUrl,
      redirectMode: liveLink.redirectMode === 'instant' ? 'instant' : 'page',
      attachments: sanitizeAttachments(liveLink.attachments),
      isHidden: Boolean(liveLink.isHidden),
      expiresAt: toNonNegInt(liveLink.expiresAt),
      ctaUrl: liveLink.ctaUrl || '',
      ctaType: liveLink.ctaType || 'none',
      translations,
      viewsCount: liveViews,
      clicksCount: liveClicks,
      sourceStats: liveStats,
      updatedAt: serverTimestamp(),
    });
    return {
      ...liveLink,
      title,
      description,
      translations,
      viewsCount: liveViews,
      clicksCount: liveClicks,
      sourceStats: liveStats,
      updatedAt: Date.now(),
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleLinkVisibility(item: MediaLink, nextHidden: boolean): Promise<void> {
  const path = `${COLLECTION}/${item.id}`;
  try {
    const docRef = doc(db, COLLECTION, item.id);
    const liveSnap = await getDoc(docRef);
    const liveData = liveSnap.exists() ? (liveSnap.data() as Record<string, unknown>) : {};
    const liveLink = liveSnap.exists() ? mapDocToMediaLink(liveSnap.id, liveData) : item;

    const liveViews =
      typeof liveData.viewsCount === 'number'
        ? toNonNegInt(liveData.viewsCount)
        : item.viewsCount ?? 0;
    const liveClicks =
      typeof liveData.clicksCount === 'number'
        ? toNonNegInt(liveData.clicksCount)
        : item.clicksCount ?? 0;
    const liveStats = liveData.sourceStats
      ? sanitizeSourceStats(liveData.sourceStats)
      : item.sourceStats ?? { ...EMPTY_SOURCE_STATS };

    const safeOriginalUrl = (liveLink.originalUrl || item.originalUrl || '').trim();
    const safeResolvedUrl = (liveLink.resolvedMediaUrl || item.resolvedMediaUrl || safeOriginalUrl).trim();
    const safeTargetUrl =
      liveLink.mediaType === 'link'
        ? (liveLink.targetUrl || safeResolvedUrl || safeOriginalUrl).trim()
        : (liveLink.targetUrl || '').trim();

    await updateDoc(docRef, {
      title: (liveLink.title || item.title || 'موضوع').slice(0, LINK_CONSTRAINTS.TITLE_MAX),
      description: (liveLink.description || '').slice(0, LINK_CONSTRAINTS.DESCRIPTION_MAX),
      mediaType: liveLink.mediaType || 'video',
      sourceType: liveLink.sourceType || 'direct',
      originalUrl: safeOriginalUrl,
      gdriveFileId: liveLink.gdriveFileId || '',
      resolvedMediaUrl: safeResolvedUrl,
      thumbnailUrl: liveLink.thumbnailUrl || '',
      targetUrl: safeTargetUrl,
      redirectMode: liveLink.redirectMode === 'instant' ? 'instant' : 'page',
      attachments: sanitizeAttachments(liveLink.attachments),
      isHidden: nextHidden,
      expiresAt: toNonNegInt(liveLink.expiresAt),
      ctaUrl: liveLink.ctaUrl || '',
      ctaType: liveLink.ctaType || 'none',
      translations: sanitizeLinkTranslations(liveLink.translations),
      viewsCount: liveViews,
      clicksCount: liveClicks,
      sourceStats: liveStats,
      updatedAt: serverTimestamp(),
    });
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

export function detectTrafficSource(): TrafficSource {
  if (typeof window === 'undefined') return 'direct';
  const params = new URLSearchParams(window.location.search);
  const via = (params.get('via') || '').toLowerCase();
  if (via === 'line' || via === 'whatsapp' || via === 'telegram' || via === 'facebook' || via === 'x') {
    return via;
  }
  if (params.get('openExternalBrowser') === '1') {
    return 'line';
  }
  const ref = (document.referrer || '').toLowerCase();
  if (ref.includes('line.me') || ref.includes('line-apps')) return 'line';
  if (ref.includes('whatsapp.com') || ref.includes('wa.me')) return 'whatsapp';
  if (ref.includes('t.me') || ref.includes('telegram')) return 'telegram';
  if (ref.includes('facebook.com') || ref.includes('fb.com') || ref.includes('l.facebook')) return 'facebook';
  if (ref.includes('t.co') || ref.includes('twitter.com') || ref.includes('x.com')) return 'x';
  return 'direct';
}

export async function recordLinkView(linkId: string, source: TrafficSource): Promise<void> {
  if (typeof window === 'undefined') return;
  const sessionKey = `mirsal_view_${linkId}`;
  try {
    if (window.sessionStorage.getItem(sessionKey)) return;
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // Ignore storage errors
  }

  try {
    await updateDoc(doc(db, COLLECTION, linkId), {
      viewsCount: increment(1),
      [`sourceStats.${source}`]: increment(1),
    });
  } catch {
    // Legacy documents or quota caps fail silently without affecting visitor playback
  }
}

export async function recordLinkClick(linkId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const sessionKey = `mirsal_click_${linkId}`;
  try {
    if (window.sessionStorage.getItem(sessionKey)) return;
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // Ignore storage errors
  }

  try {
    await updateDoc(doc(db, COLLECTION, linkId), {
      clicksCount: increment(1),
    });
  } catch {
    // Silent fallback
  }
}
