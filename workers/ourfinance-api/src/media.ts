import { bearerToken, verifyFirebaseIdToken } from './auth';
import { readMember } from './firestore';
import { readDocumentInTransaction } from './firestore-transaction-read';
import { serviceAccessToken } from './service-account';
import { fetchCloudinaryPrivate, MediaDiagnosticError } from './media-diagnostic';
import { authenticatedDownloadUrl, destroyAuthenticated, imageFormat, uploadAuthenticated, type CloudinaryEnv } from './cloudinary';
import { validateSafeImage } from './safe-image';
import { isProviderQuotaStatus, ProviderQuotaError } from './provider-quota';
import { cleanupUploadJournals, pendingUploadJournals, createUploadJournal, recoverFailedUpload, uploadJournalPath } from './media-upload-journal';

export interface MediaEnv extends CloudinaryEnv {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
}
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const restoreSegment = /^restore_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Restored media can use an isolated asset path while its logical receipt ID stays stable. */
export function authorizedReceiptPublicId(publicId: unknown, projectId: string, groupId: string, expenseId: string, attachmentId: string): publicId is string {
  if (typeof publicId !== 'string') return false;
  const base = `${projectId}/${groupId}/${expenseId}/`;
  if (publicId === `${base}${attachmentId}`) return true;
  const parts = publicId.slice(base.length).split('/');
  return publicId.startsWith(base) && parts.length === 2 && restoreSegment.test(parts[0]) && parts[1] === attachmentId;
}
const string = (value: string) => ({ stringValue: value });

/** Firestore hides the receipt before remote deletion; a failed remote call remains retryable. */
export async function deleteReceiptAsset(path: string, publicId: string, alreadyDeleted: boolean, accessToken: string, env: MediaEnv, transport: typeof fetch = fetch): Promise<void> {
  const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const name = `${root}/${path}`;
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  if (!alreadyDeleted) {
    const update = await transport(`https://firestore.googleapis.com/v1/${root}:commit`, {
      method: 'POST', headers,
      body: JSON.stringify({ writes: [{ update: { name, fields: { status: string('deleted'), cleanupPending: { booleanValue: true }, deletedAt: { timestampValue: new Date().toISOString() } } }, updateMask: { fieldPaths: ['status', 'cleanupPending', 'deletedAt'] }, currentDocument: { exists: true } }] }),
    });
    if (isProviderQuotaStatus(update.status)) throw new ProviderQuotaError();
    if (!update.ok) throw new Error('Suppression logique refusée');
  }
  await destroyAuthenticated(publicId, env, transport);
  const cleared = await transport(`https://firestore.googleapis.com/v1/${name}?updateMask.fieldPaths=cleanupPending`, {
    method: 'PATCH', headers, body: JSON.stringify({ fields: { cleanupPending: { booleanValue: false } } }),
  });
  if (isProviderQuotaStatus(cleared.status)) throw new ProviderQuotaError();
  if (!cleared.ok) throw new Error('Nettoyage du reçu non acquitté');
}

/** Read membership and expense in the same transaction as the metadata write. */
export async function persistUploadedReceipt(groupId: string, expenseId: string, attachmentId: string, uid: string, publicId: string, format: 'jpg' | 'png', accessToken: string, projectId: string, transport: typeof fetch = fetch, journalPath?: string): Promise<void> {
  const root = `projects/${projectId}/databases/(default)/documents`;
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  const begin = await transport(`https://firestore.googleapis.com/v1/${root}:beginTransaction`, { method: 'POST', headers, body: '{}' });
  if (isProviderQuotaStatus(begin.status)) throw new ProviderQuotaError();
  if (!begin.ok) throw new Error('Transaction média indisponible');
  const transaction = (await begin.json() as { transaction?: string }).transaction;
  if (!transaction) throw new Error('Transaction média invalide');
  let committed = false;
  try {
    const read = async (path: string): Promise<Record<string, { stringValue?: string; booleanValue?: boolean }> | null> => {
      const response = await readDocumentInTransaction(root, path, transaction, headers, transport);
      if (response.status === 404) return null;
      if (isProviderQuotaStatus(response.status)) throw new ProviderQuotaError();
      if (!response.ok) throw new Error('Lecture transactionnelle refusée');
      return (await response.json() as { fields?: Record<string, { stringValue?: string; booleanValue?: boolean }> }).fields ?? null;
    };
    const group = await read(`groups/${groupId}`);
    const member = await read(`groups/${groupId}/members/${uid}`);
    const expense = await read(`groups/${groupId}/expenses/${expenseId}`);
    if (group?.['status']?.stringValue !== 'active' || member?.['status']?.stringValue !== 'active' || !expense || expense['deleted']?.booleanValue === true) {
      throw new Error('Groupe, membre ou dépense indisponible');
    }
    if (journalPath) {
      const journal = await read(journalPath);
      if (journal?.['status']?.stringValue !== 'uploading' || journal['publicId']?.stringValue !== publicId ||
          journal['ownerId']?.stringValue !== uid || journal['expenseId']?.stringValue !== expenseId) throw new Error('Journal média indisponible');
    }
    // DELETE also writes the expense in its transaction. Writing it here makes
    // receipt activation and expense deletion conflict even if a collection
    // query does not detect a newly inserted attachment as a phantom.
    const writes: unknown[] = [
      { update: { name: `${root}/groups/${groupId}/expenses/${expenseId}`, fields: { receiptUpdatedAt: { timestampValue: new Date().toISOString() } } }, updateMask: { fieldPaths: ['receiptUpdatedAt'] } },
      { update: { name: `${root}/groups/${groupId}/expenses/${expenseId}/attachments/${attachmentId}`, fields: { publicId: string(publicId), format: string(format), type: string('authenticated'), status: string('active'), ownerId: string(uid), createdAt: { timestampValue: new Date().toISOString() } } }, currentDocument: { exists: false } },
    ];
    if (journalPath) writes.push({ delete: `${root}/${journalPath}`, currentDocument: { exists: true } });
    const response = await transport(`https://firestore.googleapis.com/v1/${root}:commit`, {
      method: 'POST', headers,
      body: JSON.stringify({ transaction, writes }),
    });
    if (isProviderQuotaStatus(response.status)) throw new ProviderQuotaError();
    if (!response.ok) throw new Error('Écriture de la pièce jointe refusée');
    committed = true;
  } finally {
    if (!committed) {
      try { await transport(`https://firestore.googleapis.com/v1/${root}:rollback`, { method: 'POST', headers, body: JSON.stringify({ transaction }) }); }
      catch { /* Preserve the original failure. */ }
    }
  }
}

export async function readLimitedBody(request: Request | Response, limit: number): Promise<Uint8Array> {
  if (!request.body) throw new Error('Corps absent');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) { await reader.cancel(); throw new Error('Corps trop volumineux'); }
    chunks.push(value);
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

async function firestoreDocument(path: string, token: string, env: MediaEnv, transport: typeof fetch = fetch): Promise<Record<string, { stringValue?: string; booleanValue?: boolean }> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
  const response = await transport(url, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404 || response.status === 403) return null;
  if (isProviderQuotaStatus(response.status)) throw new ProviderQuotaError();
  if (!response.ok) throw new Error(`Lecture Firestore refusée (${response.status})`);
  const body = await response.json() as { fields?: Record<string, { stringValue?: string; booleanValue?: boolean }> };
  return body.fields ?? null;
}

export async function handleMedia(request: Request, ids: { groupId: string; expenseId: string; attachmentId?: string }, env: MediaEnv, headers: Headers,
  transport: typeof fetch = fetch, verifyIdentity: typeof verifyFirebaseIdToken = verifyFirebaseIdToken): Promise<Response> {
  const { groupId, expenseId, attachmentId } = ids;
  if (![groupId, expenseId, ...(attachmentId ? [attachmentId] : [])].every(id => idPattern.test(id))) return Response.json({ error: 'Identifiant invalide' }, { status: 400, headers });
  let uid: string, token: string;
  try {
    token = bearerToken(request);
    uid = await verifyIdentity(token, env.FIREBASE_PROJECT_ID);
  } catch { return Response.json({ error: 'Non authentifié' }, { status: 401, headers }); }
  let member;
  try { member = await readMember(env.FIREBASE_PROJECT_ID, groupId, uid, token, transport); }
  catch (error) { if (error instanceof ProviderQuotaError) throw error; throw new MediaDiagnosticError('member_read'); }
  if (!member || member.status !== 'active') return Response.json({ error: 'Accès refusé' }, { status: 403, headers });
  const expensePath = `groups/${groupId}/expenses/${expenseId}`;
  let expense;
  try { expense = await firestoreDocument(expensePath, token, env, transport); }
  catch (error) { if (error instanceof ProviderQuotaError) throw error; throw new MediaDiagnosticError('expense_read'); }
  if (!expense || expense['deleted']?.booleanValue === true) return Response.json({ error: 'Dépense absente' }, { status: 404, headers });

  if (request.method === 'POST' && !attachmentId) {
    if (Number(request.headers.get('Content-Length') ?? 0) > 2_000_000) return Response.json({ error: 'Image trop volumineuse' }, { status: 413, headers });
    let bytes: Uint8Array;
    try { bytes = await readLimitedBody(request, 2_000_000); }
    catch { return Response.json({ error: 'Image trop volumineuse ou absente' }, { status: 413, headers }); }
    let format: 'jpg' | 'png';
    try { format = imageFormat(bytes, request.headers.get('Content-Type') ?? ''); validateSafeImage(bytes, format); }
    catch { return Response.json({ error: 'Image invalide' }, { status: 400, headers }); }
    const id = crypto.randomUUID();
    const publicId = `${env.FIREBASE_PROJECT_ID}/${groupId}/${expenseId}/${id}`;
    const accessToken = await serviceAccessToken(env.FIREBASE_SERVICE_ACCOUNT_JSON, env.FIREBASE_PROJECT_ID, transport);
    await createUploadJournal(groupId, expenseId, id, uid, publicId, format, accessToken, env, transport);
    try {
      await uploadAuthenticated(bytes, format, publicId, env, transport);
      await persistUploadedReceipt(groupId, expenseId, id, uid, publicId, format, accessToken, env.FIREBASE_PROJECT_ID, transport, uploadJournalPath(groupId, id));
      return Response.json({ attachmentId: id }, { status: 201, headers });
    } catch (error) {
      if (await recoverFailedUpload(groupId, expenseId, id, publicId, accessToken, env, transport)) return Response.json({ attachmentId: id }, { status: 201, headers });
      throw error;
    }
  }
  if ((request.method === 'GET' || request.method === 'DELETE') && attachmentId) {
    let meta;
    try { meta = await firestoreDocument(`${expensePath}/attachments/${attachmentId}`, token, env, transport); }
    catch (error) { if (error instanceof ProviderQuotaError) throw error; throw new MediaDiagnosticError('metadata_read'); }
    if (!meta || meta['type']?.stringValue !== 'authenticated' ||
        (meta['status']?.stringValue !== 'active' && !(request.method === 'DELETE' && meta['status']?.stringValue === 'deleted' && meta['cleanupPending']?.booleanValue === true))) {
      return Response.json({ error: 'Pièce jointe absente' }, { status: 404, headers });
    }
    if (request.method === 'DELETE' && meta['ownerId']?.stringValue !== uid && member.role !== 'owner') return Response.json({ error: 'Suppression refusée' }, { status: 403, headers });
    const publicId = meta['publicId']?.stringValue;
    const format = meta['format']?.stringValue;
    if (!authorizedReceiptPublicId(publicId, env.FIREBASE_PROJECT_ID, groupId, expenseId, attachmentId) || (format !== 'jpg' && format !== 'png')) return Response.json({ error: 'Métadonnées invalides' }, { status: 500, headers });
    if (request.method === 'DELETE') {
      const accessToken = await serviceAccessToken(env.FIREBASE_SERVICE_ACCOUNT_JSON, env.FIREBASE_PROJECT_ID, transport);
      await deleteReceiptAsset(`${expensePath}/attachments/${attachmentId}`, publicId, meta['status']?.stringValue === 'deleted', accessToken, env, transport);
      return new Response(null, { status: 204, headers });
    }
    let url: URL;
    try { url = await authenticatedDownloadUrl(publicId, format, env); }
    catch { throw new MediaDiagnosticError('download_sign'); }
    const upstream = await fetchCloudinaryPrivate(url, transport);
    if (isProviderQuotaStatus(upstream.status)) throw new ProviderQuotaError();
    if (!upstream.ok) return Response.json({ error: 'Image indisponible' }, { status: 502, headers });
    let image: Uint8Array;
    try {
      image = await readLimitedBody(upstream, 2_000_000);
      validateSafeImage(image, format);
    } catch { return Response.json({ error: 'Image indisponible' }, { status: 502, headers }); }
    headers.set('Content-Type', format === 'jpg' ? 'image/jpeg' : 'image/png');
    headers.set('Content-Disposition', 'inline');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cache-Control', 'no-store');
    try { return new Response(new Uint8Array(image).buffer, { status: 200, headers }); }
    catch { throw new MediaDiagnosticError('download_response'); }
  }
  return Response.json({ error: 'Méthode inconnue' }, { status: 405, headers });
}

/** Explicit owner-only retry even when the original expense has since been deleted. */
export async function handleMediaCleanup(request: Request, groupId: string, env: MediaEnv, headers: Headers,
  transport: typeof fetch = fetch, verifyIdentity: typeof verifyFirebaseIdToken = verifyFirebaseIdToken): Promise<Response> {
  if (!idPattern.test(groupId)) return Response.json({ error: 'Identifiant invalide' }, { status: 400, headers });
  let uid: string, token: string;
  try { token = bearerToken(request); uid = await verifyIdentity(token, env.FIREBASE_PROJECT_ID); }
  catch { return Response.json({ error: 'Non authentifié' }, { status: 401, headers }); }
  const member = await readMember(env.FIREBASE_PROJECT_ID, groupId, uid, token, transport);
  if (!member || member.status !== 'active' || member.role !== 'owner') return Response.json({ error: 'Accès refusé' }, { status: 403, headers });
  const accessToken = await serviceAccessToken(env.FIREBASE_SERVICE_ACCOUNT_JSON, env.FIREBASE_PROJECT_ID, transport);
  if (request.method === 'GET') {
    const pending = await pendingUploadJournals(groupId, accessToken, env, transport);
    return Response.json({ pending }, { status: 200, headers });
  }
  const result = await cleanupUploadJournals(groupId, accessToken, env, transport);
  return Response.json(result, { status: result.pending ? 202 : 200, headers });
}
