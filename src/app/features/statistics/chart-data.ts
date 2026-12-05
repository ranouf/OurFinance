import { categoryById } from '../../shared/utils/categories';
import { calculateBalances, type ExpenseLedgerEntry, type ImportedImpactLedgerEntry, type LedgerTotal, type SettlementLedgerEntry } from '../../shared/utils/ledger';
import type { SelectionUnit } from './period-range';

export interface CategorySlice {
  readonly id: string;
  readonly label: string;
  readonly amountMinor: bigint;
}

export interface TimePoint {
  readonly period: string;
  readonly amountMinor: bigint;
}

export interface ChartData {
  readonly categories: readonly CategorySlice[];
  readonly members: readonly LedgerTotal[];
  readonly timeline: readonly TimePoint[];
  readonly totalMinor: bigint;
}

function timelinePeriods(start: string, end: string): { periods: string[]; key: (date: string) => string } {
  const first = Date.parse(`${start}T00:00:00Z`);
  const last = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) return { periods: [], key: date => date };
  const days = Math.round((last - first) / 86_400_000) + 1;
  const width = days <= 45 ? 10 : days <= 400 ? 7 : 4;
  const key = (date: string): string => date.slice(0, width);
  const periods: string[] = [];
  const cursor = new Date(first);
  while (cursor.getTime() <= last) {
    const period = key(cursor.toISOString());
    if (periods.at(-1) !== period) periods.push(period);
    if (width === 10) cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (width === 7) cursor.setUTCFullYear(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1, 0, 1);
  }
  return { periods, key };
}

export function chartData(
  expenses: readonly ExpenseLedgerEntry[],
  settlements: readonly SettlementLedgerEntry[],
  currency: string,
  start: string,
  end: string,
  _selectionUnit: SelectionUnit,
  importedImpacts: readonly ImportedImpactLedgerEntry[] = [],
): ChartData {
  // The picker unit describes how the range was chosen; chart buckets follow its actual duration.
  void _selectionUnit;
  const inRange = (date: string) => date >= start && date <= end;
  const relevant = expenses.filter(expense => !expense.deleted && expense.currency === currency && inRange(expense.date));
  const byCategory = new Map<string, CategorySlice>();
  const byTime = new Map<string, bigint>();
  const timeline = timelinePeriods(start, end);
  let totalMinor = 0n;
  for (const expense of relevant) {
    const amount = BigInt(expense.amountMinor);
    totalMinor += amount;
    const id = expense.categoryId ?? 'other';
    const current = byCategory.get(id);
    byCategory.set(id, { id, label: expense.categoryLabel ?? categoryById(id).label, amountMinor: (current?.amountMinor ?? 0n) + amount });
    const period = timeline.key(expense.date);
    byTime.set(period, (byTime.get(period) ?? 0n) + amount);
  }
  const members = calculateBalances(relevant, settlements.filter(settlement => !settlement.deleted && settlement.currency === currency && inRange(settlement.date)),
    start, end, importedImpacts.filter(row => row.currency === currency));
  return {
    categories: [...byCategory.values()].sort((a, b) => a.amountMinor === b.amountMinor ? a.label.localeCompare(b.label) : a.amountMinor > b.amountMinor ? -1 : 1),
    members,
    timeline: timeline.periods.map(period => ({ period, amountMinor: byTime.get(period) ?? 0n })),
    totalMinor,
  };
}
