import type { SuggestedTransfer } from '../../shared/utils/suggested-transfers';
import { minorDigits } from '../../shared/utils/currency';

export interface RepaymentPrefill { readonly recipientId: string; readonly amountMinor: bigint; }

export function repaymentPrefillFor(transfer: SuggestedTransfer, payerId: string): RepaymentPrefill | null {
  return transfer.fromUserId === payerId && transfer.amountMinor > 0n
    ? { recipientId: transfer.toUserId, amountMinor: transfer.amountMinor }
    : null;
}

export function repaymentInputAmount(amountMinor: bigint, currency: string): string {
  if (amountMinor < 0n) throw new RangeError('Le montant du remboursement doit être positif.');
  const digits = minorDigits(currency);
  const scale = 10n ** BigInt(digits);
  return `${amountMinor / scale}${digits ? `,${String(amountMinor % scale).padStart(digits, '0')}` : ''}`;
}
