import type { ExpenseHistoryEntry } from '../../core/firebase/expense-service';
import { matchesDescription } from './matches-description';

export interface ExpenseHistoryFilters {
  readonly search: string;
  readonly categoryId: string;
  readonly participantId: string;
  readonly minMinor: number | null;
  readonly maxMinor: number | null;
}

export function matchesExpenseHistoryFilters(entry: Pick<ExpenseHistoryEntry, 'description' | 'categoryId' | 'allocations' | 'amountMinor'>, filters: ExpenseHistoryFilters): boolean {
  return (!filters.search || matchesDescription(entry.description, filters.search)) &&
    (!filters.categoryId || entry.categoryId === filters.categoryId) &&
    (!filters.participantId || entry.allocations.some(part => part.userId === filters.participantId)) &&
    (filters.minMinor === null || entry.amountMinor >= filters.minMinor) &&
    (filters.maxMinor === null || entry.amountMinor <= filters.maxMinor);
}
