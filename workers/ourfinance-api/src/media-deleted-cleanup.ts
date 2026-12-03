import { destroyAuthenticated } from './cloudinary';
import type { MediaEnv } from './media';
import { authorizedReceiptPublicId } from './media-public-id';
import { isProviderQuotaStatus, ProviderQuotaError } from './provider-quota';

interface PendingReceipt { readonly name: string; readonly publicId: string }
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;

/** A bounded server-only collection-group query; only this owner's group leaves the Worker. */
async function pendingReceipts(groupId: string, token: string, env: MediaEnv, transport: typeof fetch): Promise<PendingReceipt[]> {
  const base = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const response = await transport(`https://firestore.googleapis.com/v1/${base}:runQuery`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: 'attachments', allDescendants: true }],
      where: { fieldFilter: { field: { fieldPath: 'cleanupPending' }, op: 'EQUAL', value: { booleanValue: true } } },
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      startAt: { values: [{ referenceValue: `${base}/groups/${groupId}/expenses/-` }] },
      endAt: { values: [{ referenceValue: `${base}/groups/${groupId}/expenses/~` }], before: true },
      limit: 101,
    } }),
  });
  if (isProviderQuotaStatus(response.status)) throw new ProviderQuotaError();
  if (!response.ok) throw new Error('Recherche des reçus en attente indisponible');
  const rows = await response.json() as Array<{ document?: { name?: string; fields?: Record<string, { stringValue?: string }> } }>;
  if (!Array.isArray(rows)) throw new Error('Résultat de recherche des reçus invalide');
  if (rows.filter(row => row.document).length > 100) throw new Error('Trop de reçus en attente pour ce contrôle');
  const prefix = `${base}/groups/${groupId}/expenses/`;
  return rows.filter(row => row.document?.name?.startsWith(prefix)).map(({ document }) => {
    const name = document?.name ?? '';
    const match = name.startsWith(prefix) ? /^([A-Za-z0-9_-]{1,128})\/attachments\/([A-Za-z0-9_-]{1,128})$/.exec(name.slice(prefix.length)) : null;
    const fields = document?.fields;
    const publicId = fields?.['publicId']?.stringValue;
    if (!match || !idPattern.test(match[1]) || !idPattern.test(match[2]) || fields?.['status']?.stringValue !== 'deleted' ||
        fields['type']?.stringValue !== 'authenticated' ||
        !authorizedReceiptPublicId(publicId, env.FIREBASE_PROJECT_ID, groupId, match[1], match[2])) {
      throw new Error('Reçu en attente invalide');
    }
    return { name, publicId };
  });
}

export async function pendingDeletedReceipts(groupId: string, token: string, env: MediaEnv, transport: typeof fetch = fetch): Promise<number> {
  return (await pendingReceipts(groupId, token, env, transport)).length;
}

export async function cleanupDeletedReceipts(groupId: string, token: string, env: MediaEnv,
  transport: typeof fetch = fetch): Promise<{ cleaned: number; pending: number }> {
  const rows = await pendingReceipts(groupId, token, env, transport);
  let cleaned = 0;
  let pending = rows.length > 8 ? 1 : 0;
  for (const receipt of rows.slice(0, 8)) {
    try {
      await destroyAuthenticated(receipt.publicId, env, transport);
      const response = await transport(`https://firestore.googleapis.com/v1/${receipt.name}?updateMask.fieldPaths=cleanupPending`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { cleanupPending: { booleanValue: false } } }),
      });
      if (isProviderQuotaStatus(response.status)) throw new ProviderQuotaError();
      if (!response.ok) throw new Error('Nettoyage du reçu non acquitté');
      cleaned++;
    } catch (error) {
      if (error instanceof ProviderQuotaError) throw error;
      pending++;
    }
  }
  return { cleaned, pending };
}
