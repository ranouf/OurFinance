import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { type DocumentData, type DocumentSnapshot, type QueryDocumentSnapshot, type QuerySnapshot, collection, doc, getDoc, getDocFromServer, getDocs, getFirestore, limit, orderBy, query, startAfter, where } from 'firebase/firestore';
import { type ExpenseFingerprintInput, expenseFingerprint } from '../../shared/utils/expense-fingerprint';
import { splitAmount } from '../../shared/utils/split-engine';
import { decodeStoredPreference } from '../../shared/utils/split-preference';
import { participantPreferenceId } from '../../shared/utils/participant-preference';
import { type CategoryColor, categoryById } from '../../shared/utils/categories';
import type { Allocation, SplitMode } from '../../shared/utils/split-engine';
import type { GroupMember } from './group-model';

/** Recherche ou dépense demandée depuis l'en-tête. */
export interface ExpenseHistoryRequest { readonly search?: string; readonly expenseId?: string; }
export interface ExpenseHistoryEntry {
  readonly id: string;
  readonly createdBy: string;
  readonly revision: number;
  readonly description: string;
  readonly categoryId: string;
  readonly categoryLabel: string;
  readonly categoryIcon: string;
  readonly categoryColor: CategoryColor;
  readonly date: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly payments: readonly Allocation[];
  readonly allocations: readonly Allocation[];
  readonly splitMode?: SplitMode;
}

export interface ExpenseRepository {
  history(app: FirebaseApp, groupId: string, after?: QueryDocumentSnapshot<DocumentData>, from?: string, to?: string): Promise<QuerySnapshot<DocumentData>>;
  members(app: FirebaseApp, groupId: string): Promise<QuerySnapshot<DocumentData>>;
  preference(app: FirebaseApp, uid: string, groupId: string): Promise<DocumentSnapshot<DocumentData>>;
  participantPreference?(app: FirebaseApp, uid: string, groupId: string, preferenceId: string): Promise<DocumentSnapshot<DocumentData>>;
  expenseById?(app: FirebaseApp, groupId: string, expenseId: string): Promise<DocumentSnapshot<DocumentData>>;
}
const firestoreExpenseRepository: ExpenseRepository = {
  history: (app, groupId, after, from, to) => {
    const expenses = collection(getFirestore(app), 'groups', groupId, 'expenses');
    const ordered = query(expenses, ...(from ? [where('date', '>=', from)] : []), ...(to ? [where('date', '<=', to)] : []),
      orderBy('date', 'desc'), limit(20), ...(after ? [startAfter(after)] : []));
    return getDocs(ordered);
  },
  members: (app, groupId) => getDocs(collection(getFirestore(app), 'groups', groupId, 'members')),
  preference: (app, uid, groupId) => getDoc(doc(getFirestore(app), 'users', uid, 'groupPreferences', groupId)),
  participantPreference: (app, uid, groupId, preferenceId) => getDoc(doc(getFirestore(app), 'users', uid, 'groupPreferences', groupId, 'participantSets', preferenceId)),
  expenseById: (app, groupId, expenseId) => getDocFromServer(doc(getFirestore(app), 'groups', groupId, 'expenses', expenseId)),
};

export class ExpenseCreateUncertainError extends Error { constructor() { super('creationUncertain'); } }
export class ExpenseCreateConflictError extends Error { constructor() { super('creationConflict'); } }

export class ExpenseService {
  constructor(
    private readonly app: FirebaseApp,
    private readonly workerUrl: string,
    private readonly repository: ExpenseRepository = firestoreExpenseRepository,
    private readonly transport: typeof fetch = (...args) => fetch(...args),
  ) {}

  async history(groupId: string, after?: QueryDocumentSnapshot<DocumentData>, from?: string, to?: string): Promise<{ entries: ExpenseHistoryEntry[]; last?: QueryDocumentSnapshot<DocumentData>; hasMore: boolean; scanned: number }> {
    const snapshot = await this.repository.history(this.app, groupId, after, from, to);
    return {
      entries: snapshot.docs.filter(item => item.data()['deleted'] !== true).map(item => {
        const data = item.data();
        const fallback = categoryById(String(data['categoryId'] ?? 'other'));
        return {
          id: item.id,
          createdBy: String(data['createdBy'] ?? ''),
          revision: Number(data['revision'] ?? 0),
          description: String(data['description']),
          categoryId: String(data['categoryId'] ?? 'other'),
          categoryLabel: String(data['categoryLabel'] ?? fallback.label),
          categoryIcon: String(data['categoryIcon'] ?? fallback.icon),
          categoryColor: (data['categoryColor'] ?? fallback.color) as CategoryColor,
          date: String(data['date']),
          amountMinor: Number(data['amountMinor']),
          currency: String(data['currency']),
          payments: (data['payments'] as Allocation[] | undefined) ?? [],
          allocations: (data['allocations'] as Allocation[] | undefined) ?? [],
          splitMode: data['splitSnapshotJson'] ? JSON.parse(String(data['splitSnapshotJson'])) as SplitMode : undefined,
        };
      }),
      last: snapshot.docs.at(-1),
      hasMore: snapshot.size === 20,
      scanned: snapshot.docs.filter(item => item.data()['deleted'] !== true).length,
    };
  }

  async members(groupId: string): Promise<GroupMember[]> {
    const snapshot = await this.repository.members(this.app, groupId);
    return snapshot.docs.map(item => ({ userId: item.id, role: item.data()['role'] === 'owner' ? 'owner' : 'member', status: item.data()['status'] === 'active' ? 'active' : 'revoked' }));
  }

  async preference(user: User, groupId: string, activeIds: ReadonlySet<string>): Promise<SplitMode | undefined> {
    const snapshot = await this.repository.preference(this.app, user.uid, groupId);
    if (!snapshot.exists()) return undefined;
    return decodeStoredPreference(snapshot.data()['modeJson'], activeIds);
  }

  async preferenceForMembers(user: User, groupId: string, selectedIds: readonly string[], activeIds: ReadonlySet<string>): Promise<SplitMode | undefined> {
    if (!selectedIds.length || selectedIds.some(id => !activeIds.has(id)) || new Set(selectedIds).size !== selectedIds.length) return undefined;
    const id = await participantPreferenceId(selectedIds);
    const read = this.repository.participantPreference ?? firestoreExpenseRepository.participantPreference!;
    const snapshot = await read(this.app, user.uid, groupId, id);
    const mode = snapshot.exists() ? decodeStoredPreference(snapshot.data()['modeJson'], activeIds) : undefined;
    if (mode && (await participantPreferenceId(mode.kind === 'equal' ? mode.users : mode.kind === 'exact' ? mode.amounts.map(item => item.userId) : mode.kind === 'percentage' ? mode.weightsBasisPoints.map(item => item.userId) : mode.kind === 'shares' ? mode.weights.map(item => item.userId) : mode.adjustments.map(item => item.userId))) === id) return mode;
    const latest = await this.preference(user, groupId, activeIds);
    if (!latest) return undefined;
    const latestIds = latest.kind === 'equal' ? latest.users : latest.kind === 'exact' ? latest.amounts.map(item => item.userId) : latest.kind === 'percentage' ? latest.weightsBasisPoints.map(item => item.userId) : latest.kind === 'shares' ? latest.weights.map(item => item.userId) : latest.adjustments.map(item => item.userId);
    return (await participantPreferenceId(latestIds)) === id ? latest : undefined;
  }

  async create(user: User, groupId: string, body: object): Promise<string> {
    if (!user.emailVerified) throw new Error('Adresse courriel non confirmée');
    const url = new URL(`/groups/${encodeURIComponent(groupId)}/expenses`, this.workerUrl);
    if (url.protocol !== 'https:') throw new Error('URL Worker non sécurisée');
    const request = body as ExpenseFingerprintInput & { idempotencyKey?: string };
    const headers = { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' };
    const send = () => this.transport(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const reconcile = async (): Promise<boolean> => {
      if (!request.idempotencyKey) throw new ExpenseCreateUncertainError();
      let snapshot: DocumentSnapshot<DocumentData>;
      try {
        const read = this.repository.expenseById ?? firestoreExpenseRepository.expenseById!;
        snapshot = await read(this.app, groupId, request.idempotencyKey);
      } catch { throw new ExpenseCreateUncertainError(); }
      if (snapshot.exists()) {
        let fingerprint: string;
        try { fingerprint = await expenseFingerprint(request, splitAmount(request.amountMinor, request.splitMode)); }
        catch { throw new ExpenseCreateUncertainError(); }
        const data = snapshot.data();
        if (data['createdBy'] !== user.uid || data['contentFingerprint'] !== fingerprint) throw new ExpenseCreateConflictError();
        return true;
      }
      return false;
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      let response: Response | undefined;
      try { response = await send(); } catch { /* The write may already have committed. */ }
      if (response?.ok) {
        let result: { expenseId?: string } | undefined;
        try { result = await response.json() as { expenseId?: string }; } catch { /* Reconcile malformed success. */ }
        if (result?.expenseId && (!request.idempotencyKey || result.expenseId === request.idempotencyKey)) return result.expenseId;
        if (!request.idempotencyKey) throw new Error('Réponse Worker invalide');
      } else if (response && response.status < 500) {
        if (response.status === 409 && request.idempotencyKey) throw new ExpenseCreateConflictError();
        throw new Error(`Création refusée (HTTP ${response.status})`);
      } else if (response?.status === 503 && !request.idempotencyKey) {
        throw new Error('Création de dépenses désactivée sur cet environnement');
      }
      if (await reconcile()) return request.idempotencyKey!;
    }
    throw new ExpenseCreateUncertainError();
  }

  async mutate(user: User, groupId: string, expenseId: string, method: 'PATCH' | 'DELETE', body: object): Promise<void> {
    if (!user.emailVerified) throw new Error('Adresse courriel non confirmée');
    const url = new URL(`/groups/${encodeURIComponent(groupId)}/expenses/${encodeURIComponent(expenseId)}`, this.workerUrl);
    if (url.protocol !== 'https:') throw new Error('URL Worker non sécurisée');
    const headers = { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' };
    let response: Response;
    try { response = await this.transport(url, { method, headers, body: JSON.stringify(body) }); }
    catch (error) {
      if (await this.mutationApplied(user, groupId, expenseId, method, body)) return;
      throw error;
    }
    if (response.ok) return;
    if ((response.status === 409 || response.status >= 500) && await this.mutationApplied(user, groupId, expenseId, method, body)) {
      // La dépense est supprimée ; une seconde demande, sans autre effet, termine le nettoyage de ses reçus.
      if (method === 'DELETE' && response.status >= 500) await this.transport(url, { method, headers, body: JSON.stringify(body) }).catch(() => undefined);
      return;
    }
    throw new Error(response.status === 503 ? 'Modification des dépenses désactivée sur cet environnement' : `Modification refusée (HTTP ${response.status})`);
  }

  /** Une réponse perdue ou un nettoyage de reçu échoué peut suivre une écriture réussie : le document fait foi. */
  private async mutationApplied(user: User, groupId: string, expenseId: string, method: 'PATCH' | 'DELETE', body: object): Promise<boolean> {
    const read = this.repository.expenseById ?? firestoreExpenseRepository.expenseById!;
    let data: DocumentData | undefined;
    try { data = (await read(this.app, groupId, expenseId)).data(); } catch { return false; }
    if (!data || data['createdBy'] !== user.uid) return false;
    if (method === 'DELETE') return data['deleted'] === true;
    const sent = body as Partial<ExpenseFingerprintInput> & { expectedRevision?: number };
    const samePayments = (stored: unknown): boolean => Array.isArray(stored) && stored.length === sent.payments?.length &&
      sent.payments.every((item, index) => stored[index]?.userId === item.userId && stored[index]?.amountMinor === item.amountMinor);
    return data['deleted'] !== true && Number(data['revision'] ?? 0) === (sent.expectedRevision ?? NaN) + 1 &&
      data['description'] === sent.description && data['date'] === sent.date && data['categoryId'] === sent.categoryId &&
      data['amountMinor'] === sent.amountMinor && data['splitSnapshotJson'] === JSON.stringify(sent.splitMode) && samePayments(data['payments']);
  }
}
