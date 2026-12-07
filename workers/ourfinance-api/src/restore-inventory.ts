import { listCollectionPageInTransaction, readDocumentInTransaction } from './firestore-transaction-read';
import { unavailableCode } from './provider-quota';
import { serviceAccessToken } from './service-account';
import { listExpenseDescendants } from './firestore-descendants';

export interface RestoreInventoryEnv { readonly FIREBASE_PROJECT_ID: string; readonly FIREBASE_SERVICE_ACCOUNT_JSON: string }
export interface LiveRestoreInventory {
  readonly groupDocuments: readonly string[];
  readonly userDocuments: readonly string[];
  readonly receiptPublicIds: readonly string[];
}
export class RestoreInventoryError extends Error {
  constructor(readonly status: 400 | 403 | 409 | 503, readonly code: string) { super(code); }
}

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
type Field = { stringValue?: string };
type Document = { name?: string; fields?: Record<string, Field> };

/** Owner-only read transaction; no restoration write is issued here. */
export async function collectLiveRestoreInventory(uid: string, groupId: string, env: RestoreInventoryEnv, transport: typeof fetch = fetch, restoreId?: string): Promise<LiveRestoreInventory> {
  if (!idPattern.test(uid) || !idPattern.test(groupId) || (restoreId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(restoreId))) throw new RestoreInventoryError(400, 'invalid_path');
  const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const token = await serviceAccessToken(env.FIREBASE_SERVICE_ACCOUNT_JSON, env.FIREBASE_PROJECT_ID, transport);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const checked = async (response: Response): Promise<Record<string, unknown>> => {
    if (!response.ok) throw new RestoreInventoryError(response.status === 409 ? 409 : 503, unavailableCode(response, 'firestore_unavailable'));
    return await response.json() as Record<string, unknown>;
  };
  // Inventory never writes. A read-write transaction can retain document locks
  // until rollback and contend with the subsequent replacement transaction.
  const begin = await checked(await transport(`https://firestore.googleapis.com/v1/${root}:beginTransaction`, {
    method: 'POST', headers, body: JSON.stringify({ options: { readOnly: {} } }),
  }));
  if (typeof begin['transaction'] !== 'string') throw new RestoreInventoryError(503, 'transaction_unavailable');
  const transaction = begin['transaction'];
  let count = 0;
  try {
    const read = async (path: string): Promise<Document | null> => {
      const response = await readDocumentInTransaction(root, path, transaction, headers, transport);
      return response.status === 404 ? null : await checked(response) as Document;
    };
    const list = async (path: string): Promise<Document[]> => {
      const documents: Document[] = [];
      let pageToken: string | undefined;
      let pages = 0;
      do {
        if (++pages > 100) throw new RestoreInventoryError(409, 'inventory_too_large');
        const page = await checked(await listCollectionPageInTransaction(root, path, 100, transaction, headers, transport, pageToken));
        if (page['documents'] !== undefined && !Array.isArray(page['documents'])) throw new RestoreInventoryError(503, 'invalid_inventory');
        const rows = (page['documents'] ?? []) as Document[];
        count += rows.length;
        if (count > 5000) throw new RestoreInventoryError(409, 'inventory_too_large');
        for (const row of rows) {
          const id = row.name?.slice(`${root}/${path}/`.length);
          if (!row.name?.startsWith(`${root}/${path}/`) || !id || !idPattern.test(id)) throw new RestoreInventoryError(503, 'invalid_inventory');
        }
        documents.push(...rows);
        pageToken = typeof page['nextPageToken'] === 'string' ? page['nextPageToken'] : undefined;
      } while (pageToken);
      return documents;
    };
    const assertCollections = async (path: string, allowed: ReadonlySet<string>): Promise<ReadonlySet<string>> => {
      const found = new Set<string>();
      let pageToken: string | undefined;
      let pages = 0;
      do {
        if (++pages > 100) throw new RestoreInventoryError(409, 'inventory_too_large');
        const body = { pageSize: 100, ...(pageToken ? { pageToken } : {}) };
        const response = await checked(await transport(`https://firestore.googleapis.com/v1/${root}/${path}:listCollectionIds`, {
          method: 'POST', headers, body: JSON.stringify(body),
        }));
        if (response['collectionIds'] !== undefined && !Array.isArray(response['collectionIds'])) throw new RestoreInventoryError(503, 'invalid_inventory');
        for (const id of (response['collectionIds'] ?? []) as unknown[]) {
          if (typeof id !== 'string' || !allowed.has(id)) throw new RestoreInventoryError(409, 'unknown_collection');
          found.add(id);
        }
        pageToken = typeof response['nextPageToken'] === 'string' ? response['nextPageToken'] : undefined;
      } while (pageToken);
      return found;
    };
    const group = await read(`groups/${groupId}`);
    const caller = await read(`groups/${groupId}/members/${uid}`);
    const expectedStatus = restoreId ? 'restoring' : 'active';
    if (group?.fields?.['status']?.stringValue !== expectedStatus ||
        (restoreId && group.fields['restoreId']?.stringValue !== restoreId) ||
        caller?.fields?.['status']?.stringValue !== 'active' || caller.fields['role']?.stringValue !== 'owner') throw new RestoreInventoryError(403, 'owner_required');
    const groupCollections = ['members', 'categories', 'expenses', 'settlements', 'importedRecords', 'activity', 'balances', 'statistics', 'invitations'];
    const presentCollections = await assertCollections(`groups/${groupId}`, new Set([...groupCollections, 'restoreJobs', 'receiptUploadJobs']));
    if (presentCollections.has('receiptUploadJobs')) {
      // A receipt upload journal is server-owned transient state. Never replace
      // group documents while a private asset may still need recovery/deletion.
      const journal = await checked(await listCollectionPageInTransaction(root, `groups/${groupId}/receiptUploadJobs`, 1, transaction, headers, transport));
      if (journal['documents'] !== undefined && !Array.isArray(journal['documents'])) throw new RestoreInventoryError(503, 'invalid_inventory');
      if ((journal['documents'] as unknown[] | undefined)?.length || journal['nextPageToken']) throw new RestoreInventoryError(409, 'pending_media_cleanup');
    }
    const pages = await Promise.all(groupCollections.map(name => list(`groups/${groupId}/${name}`)));
    const groupDocuments = [`groups/${groupId}`, ...pages.flatMap(page => page.map(row => row.name!.slice(`${root}/`.length)))];
    const members = pages[0].map(row => row.name!.slice(row.name!.lastIndexOf('/') + 1));
    if (!members.includes(uid)) throw new RestoreInventoryError(503, 'invalid_members');
    const [comments, attachments] = await Promise.all([
      listExpenseDescendants(root, groupId, 'comments', transaction, headers, transport),
      listExpenseDescendants(root, groupId, 'attachments', transaction, headers, transport),
    ]);
    count += [...comments.values(), ...attachments.values()].reduce((sum, rows) => sum + rows.length, 0);
    if (count > 5000) throw new RestoreInventoryError(409, 'inventory_too_large');
    const receiptPublicIds: string[] = [];
    for (const rows of comments.values()) for (const row of rows) groupDocuments.push(row.name.slice(`${root}/`.length));
    for (const rows of attachments.values()) for (const row of rows) {
      groupDocuments.push(row.name.slice(`${root}/`.length));
      const fields = row.fields as Record<string, Field> | undefined;
      const publicId = fields?.['publicId']?.stringValue;
      if (publicId) receiptPublicIds.push(publicId);
    }
    const userDocuments: string[] = [];
    for (const memberId of members) {
      for (const kind of ['groupMemberships', 'groupPreferences']) {
        const path = `users/${memberId}/${kind}/${groupId}`;
        if (await read(path)) userDocuments.push(path);
        if (kind === 'groupPreferences') for (const item of await list(`${path}/participantSets`)) userDocuments.push(item.name!.slice(`${root}/`.length));
      }
      for (const batch of await list(`users/${memberId}/importBatches`)) {
        if (batch.fields?.['groupId']?.stringValue === groupId) userDocuments.push(batch.name!.slice(`${root}/`.length));
      }
    }
    if (new Set(groupDocuments).size !== groupDocuments.length || new Set(userDocuments).size !== userDocuments.length) throw new RestoreInventoryError(503, 'invalid_inventory');
    return { groupDocuments, userDocuments, receiptPublicIds };
  } finally {
    try { await transport(`https://firestore.googleapis.com/v1/${root}:rollback`, { method: 'POST', headers, body: JSON.stringify({ transaction }) }); }
    catch { /* The read transaction expires if rollback fails. */ }
  }
}
