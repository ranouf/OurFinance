import type { ExpenseHistoryEntry } from '../../../core/firebase/expense-service';
import { recordedExpenseImpact } from '../../../features/expenses/expense-impact';
import { expenseText } from '../../../features/expenses/expense-text';
import { categoryColorClass } from '../../utils/categories';
import { formatMinorExact } from '../../utils/currency';
import { locale, t } from '../../utils/i18n';
import type { UiAutocompleteOption } from '../ui-autocomplete/ui-autocomplete';

export function searchExpenseOption(
  entry: ExpenseHistoryEntry,
  memberNames: Readonly<Record<string, string>>,
  userId: string,
): UiAutocompleteOption {
  const money = (minor: number): string =>
    formatMinorExact(BigInt(minor), entry.currency, locale());
  const net = recordedExpenseImpact(entry, userId).net;
  return {
    id: entry.id,
    title: entry.description,
    detail: entry.allocations
      .map(
        (part) =>
          `${memberNames[part.userId] || t('otherMember')} ${entry.amountMinor ? Math.round((part.amountMinor * 100) / entry.amountMinor) : 0} %`,
      )
      .join(' · '),
    parts: entry.allocations.map((part) => ({
      label: memberNames[part.userId] || t('otherMember'),
      percent: entry.amountMinor ? Math.round((part.amountMinor * 100) / entry.amountMinor) : 0,
      amount: money(part.amountMinor),
    })),
    amount: money(entry.amountMinor),
    impact: net
      ? {
          label: expenseText(net > 0 ? 'impactToReceive' : 'impactToPay'),
          amount: money(Math.abs(net)),
          positive: net > 0,
        }
      : undefined,
    icon: entry.categoryIcon,
    iconClass: categoryColorClass(entry.categoryColor),
  };
}
