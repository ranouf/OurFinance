import type { FirebaseApp } from 'firebase/app';
import { type DocumentData, type QuerySnapshot, collection, getDocsFromServer, getFirestore } from 'firebase/firestore';
import { type ExpenseLedgerEntry, type ImportedImpactLedgerEntry, type LedgerTotal, type SettlementLedgerEntry, calculateBalances } from '../../shared/utils/ledger';
import { minorDigits } from '../../shared/utils/currency';

export interface BalanceRepository {
  expenses(app: FirebaseApp, groupId: string): Promise<QuerySnapshot<DocumentData>>;
  settlements(app: FirebaseApp, groupId: string): Promise<QuerySnapshot<DocumentData>>;
  importedRecords(app: FirebaseApp, groupId: string): Promise<QuerySnapshot<DocumentData>>;
}

/** Lecture serveur : hors ligne, un cache vide afficherait un solde nul au lieu d'une erreur. */
const firestoreBalanceRepository: BalanceRepository = {
  expenses: (app, groupId) => getDocsFromServer(collection(getFirestore(app), 'groups', groupId, 'expenses')),
  settlements: (app, groupId) => getDocsFromServer(collection(getFirestore(app), 'groups', groupId, 'settlements')),
  importedRecords: (app, groupId) => getDocsFromServer(collection(getFirestore(app), 'groups', groupId, 'importedRecords')),
};

/** Historical exact fractions below a currency's smallest unit remain intact in storage, outside spendable balances. */
export function importedImpact(groupId: string, data: DocumentData): ImportedImpactLedgerEntry | null {
  if (data['status'] !== 'active') return null;
  const currency = data['currency'];
  const date = data['date'];
  if (typeof currency !== 'string' || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Import invalide');
  let impacts: Record<string, bigint>;
  if (data['netImpactsExact'] && typeof data['netImpactsExact'] === 'object') {
    const precision = data['sourcePrecision'];
    if (!Number.isInteger(precision) || precision < 0 || precision > 12) throw new Error('Précision importée invalide');
    const minor = minorDigits(currency);
    impacts = {};
    for (const [userId, raw] of Object.entries(data['netImpactsExact'] as Record<string, unknown>)) {
      if (typeof raw !== 'string' || !/^-?\d{1,30}(?:\.\d{1,12})?$/.test(raw)) throw new Error('Impact importé invalide');
      const negative = raw.startsWith('-');
      const [whole, fraction = ''] = raw.replace(/^-/, '').split('.');
      if (fraction.length > precision) throw new Error('Précision importée incohérente');
      const units = (BigInt(whole) * 10n ** BigInt(precision) + BigInt(fraction.padEnd(precision, '0') || '0')) * (negative ? -1n : 1n);
      const scale = 10n ** BigInt(Math.max(0, precision - minor));
      if (precision > minor && units % scale !== 0n) return null;
      impacts[userId] = precision > minor ? units / scale : units * 10n ** BigInt(minor - precision);
    }
  } else {
    const raw = data['netImpactsMinor'];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Impacts importés invalides');
    impacts = Object.fromEntries(Object.entries(raw as Record<string, unknown>).map(([userId, amount]) => {
      if (!Number.isSafeInteger(amount)) throw new Error('Impact importé invalide');
      return [userId, BigInt(amount as number)];
    }));
  }
  return { groupId, currency, date, status: 'active', netImpactsMinor: impacts };
}

export class BalanceService {
  constructor(private readonly app: FirebaseApp, private readonly repository: BalanceRepository = firestoreBalanceRepository) {}

  async load(groupId: string): Promise<{ totals: LedgerTotal[]; incompleteCount: number }> {
    const { expenses, settlements, importedImpacts, incompleteCount } = await this.entries(groupId);
    return { totals: calculateBalances(expenses, settlements, undefined, undefined, importedImpacts), incompleteCount };
  }

  async entries(groupId: string): Promise<{ expenses: ExpenseLedgerEntry[]; settlements: SettlementLedgerEntry[]; importedImpacts: ImportedImpactLedgerEntry[]; incompleteCount: number }> {
    const [expenseDocs, settlementDocs, importDocs] = await Promise.all([
      this.repository.expenses(this.app, groupId),
      this.repository.settlements(this.app, groupId),
      this.repository.importedRecords(this.app, groupId),
    ]);
    let incompleteCount = 0;
    const expenses: ExpenseLedgerEntry[] = [];
    for (const item of expenseDocs.docs) {
      const data = item.data();
      if (data['deleted'] === true) continue;
      if (!Array.isArray(data['payments']) || !Array.isArray(data['allocations'])) { incompleteCount++; continue; }
      expenses.push({ groupId, currency: String(data['currency']), date: String(data['date']), amountMinor: Number(data['amountMinor']), categoryId: String(data['categoryId'] ?? 'other'), categoryLabel: typeof data['categoryLabel'] === 'string' ? data['categoryLabel'] : undefined, categoryIcon: typeof data['categoryIcon'] === 'string' ? data['categoryIcon'] : undefined, payments: data['payments'], allocations: data['allocations'] });
    }
    const settlements: SettlementLedgerEntry[] = settlementDocs.docs.filter(item => item.data()['deleted'] !== true).map(item => {
      const data = item.data();
      return { groupId, currency: String(data['currency']), date: String(data['date']), amountMinor: Number(data['amountMinor']), fromUserId: String(data['fromUserId']), toUserId: String(data['toUserId']) };
    });
    const importedImpacts: ImportedImpactLedgerEntry[] = [];
    for (const item of importDocs.docs) {
      const parsed = importedImpact(groupId, item.data());
      if (parsed) importedImpacts.push(parsed);
    }
    return { expenses, settlements, importedImpacts, incompleteCount };
  }
}
