export interface MemberBalance {
  readonly userId: string;
  readonly balanceMinor: bigint;
}

export interface SuggestedTransfer {
  readonly fromUserId: string;
  readonly toUserId: string;
  readonly amountMinor: bigint;
}

/** Suggests a settlement plan from net balances without changing the ledger. */
export function suggestTransfers(balances: readonly MemberBalance[]): SuggestedTransfer[] {
  const debtors = balances.filter(row => row.balanceMinor < 0n).map(row => ({ userId: row.userId, remaining: -row.balanceMinor }));
  const creditors = balances.filter(row => row.balanceMinor > 0n).map(row => ({ userId: row.userId, remaining: row.balanceMinor }));
  const transfers: SuggestedTransfer[] = [];
  for (let debit = 0, credit = 0; debit < debtors.length && credit < creditors.length;) {
    const amountMinor = debtors[debit].remaining < creditors[credit].remaining ? debtors[debit].remaining : creditors[credit].remaining;
    transfers.push({ fromUserId: debtors[debit].userId, toUserId: creditors[credit].userId, amountMinor });
    debtors[debit].remaining -= amountMinor;
    creditors[credit].remaining -= amountMinor;
    if (debtors[debit].remaining === 0n) debit++;
    if (creditors[credit].remaining === 0n) credit++;
  }
  return transfers;
}
