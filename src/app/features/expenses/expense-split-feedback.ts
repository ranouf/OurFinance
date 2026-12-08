import { type ExpenseDraft, parseMinor, parsePercentBasisPoints } from './expense-draft';

export interface Gap { readonly direction: 'missing' | 'excess' | 'balanced'; readonly absolute: bigint; }
export interface SplitDraftFeedback {
  readonly payments?: Gap;
  readonly exactParts?: Gap;
  readonly percentages?: Gap;
  readonly mayRound: boolean;
}

function gap(target: bigint, values: readonly bigint[]): Gap {
  const difference = target - values.reduce((sum, value) => sum + value, 0n);
  return { direction: difference > 0n ? 'missing' : difference < 0n ? 'excess' : 'balanced', absolute: difference < 0n ? -difference : difference };
}

/** Values stay exact while the user edits; malformed inputs keep the normal field validation in charge. */
export function splitDraftFeedback(draft: ExpenseDraft): SplitDraftFeedback {
  const selected = draft.rows.filter(row => row.selected);
  const feedback: SplitDraftFeedback = { mayRound: selected.length > 1 && draft.kind !== 'exact' };
  let total: bigint;
  try { total = BigInt(parseMinor(draft.amount, draft.currency)); }
  catch { return feedback; }
  const parse = (values: readonly string[], convert: (value: string) => number): bigint[] | undefined => {
    try { return values.map(value => BigInt(convert(value))); }
    catch { return undefined; }
  };
  const payments = draft.multiplePayers
    ? parse(draft.paymentRows.filter(row => row.selected).map(row => row.value), value => parseMinor(value, draft.currency))
    : undefined;
  const exactParts = draft.kind === 'exact'
    ? parse(selected.map(row => row.value), value => parseMinor(value, draft.currency))
    : undefined;
  const percentages = draft.kind === 'percentage'
    ? parse(selected.map(row => row.value), parsePercentBasisPoints)
    : undefined;
  return {
    mayRound: feedback.mayRound,
    payments: payments?.length ? gap(total, payments) : undefined,
    exactParts: exactParts?.length ? gap(total, exactParts) : undefined,
    percentages: percentages?.length ? gap(10000n, percentages) : undefined,
  };
}

export function formatBasisPoints(value: bigint): string {
  const whole = value / 100n;
  const fractional = value % 100n;
  return `${whole}${fractional ? `.${fractional.toString().padStart(2, '0').replace(/0$/, '')}` : ''} %`;
}
