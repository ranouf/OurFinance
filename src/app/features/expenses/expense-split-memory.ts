import type { SplitMode } from '../../shared/utils/split-engine';
import { decodeStoredPreference } from '../../shared/utils/split-preference';

export interface SplitMemoryStore { getItem(key: string): string | null; setItem(key: string, value: string): void; }

const membersKey = (uid: string, groupId: string) => `ourfinance:expense-participants:${uid}:${groupId}`;
const splitKey = (uid: string, groupId: string, ids: readonly string[]) =>
  `ourfinance:expense-split:${uid}:${groupId}:${[...ids].sort().join(',')}`;

export function splitMemberIds(mode: SplitMode): string[] {
  switch (mode.kind) {
    case 'equal': return [...mode.users];
    case 'exact': return mode.amounts.map(row => row.userId);
    case 'percentage': return mode.weightsBasisPoints.map(row => row.userId);
    case 'shares': return mode.weights.map(row => row.userId);
    case 'adjustment': return mode.adjustments.map(row => row.userId);
  }
}

export function rememberExpenseSplit(store: SplitMemoryStore, uid: string, groupId: string, mode: SplitMode): void {
  const ids = splitMemberIds(mode);
  store.setItem(splitKey(uid, groupId, ids), JSON.stringify(mode));
  store.setItem(membersKey(uid, groupId), JSON.stringify(ids));
}

export function readExpenseSplit(store: SplitMemoryStore, uid: string, groupId: string, ids: readonly string[], activeIds: ReadonlySet<string>): SplitMode | undefined {
  if (!ids.length || ids.some(id => !activeIds.has(id)) || new Set(ids).size !== ids.length) return undefined;
  const mode = decodeStoredPreference(store.getItem(splitKey(uid, groupId, ids)), activeIds);
  return mode && splitMemberIds(mode).length === ids.length && splitMemberIds(mode).every(id => ids.includes(id)) ? mode : undefined;
}

export function readExpenseParticipants(store: SplitMemoryStore, uid: string, groupId: string, activeIds: ReadonlySet<string>): string[] | undefined {
  let value: unknown;
  try { value = JSON.parse(store.getItem(membersKey(uid, groupId)) ?? 'null'); } catch { return undefined; }
  return Array.isArray(value) && value.length && value.every(id => typeof id === 'string' && activeIds.has(id)) && new Set(value).size === value.length ? value : undefined;
}
