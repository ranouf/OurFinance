import { type ExpenseDraft, prepareExpense } from './expense-draft';
import type { ExpenseHistoryEntry } from '../../core/firebase/expense-service';

/** Impact of this draft alone; group balances and past repayments are excluded. */
export function expenseImpact(draft: ExpenseDraft, activeIds: ReadonlySet<string>, userId: string): { total: number; paid: number; owed: number; net: number } {
  const result = prepareExpense(draft, activeIds);
  const paid = result.payments.find(row => row.userId === userId)?.amountMinor ?? 0;
  const owed = result.allocations.find(row => row.userId === userId)?.amountMinor ?? 0;
  return { total: result.amountMinor, paid, owed, net: paid - owed };
}

/** Reuse the amounts actually saved with an expense, never a newer split preference. */
export function recordedExpenseImpact(entry: Pick<ExpenseHistoryEntry, 'amountMinor' | 'payments' | 'allocations'>, userId: string): { total: number; paid: number; owed: number; net: number } {
  const paid = entry.payments.find(row => row.userId === userId)?.amountMinor ?? 0;
  const owed = entry.allocations.find(row => row.userId === userId)?.amountMinor ?? 0;
  return { total: entry.amountMinor, paid, owed, net: paid - owed };
}
