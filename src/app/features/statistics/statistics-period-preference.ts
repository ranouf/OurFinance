import type { UiAppliedRange } from '../../shared/components/ui-period-range/ui-period-range';
import { selectedRange } from './period-range';

const prefix = 'ourfinance.statistics.period.v1';

function key(userId: string, groupId: string): string { return `${prefix}.${userId}.${groupId}`; }

/** Keep the selected period while moving between pages, scoped to one user and group. */
export function readStatisticsPeriod(userId: string, groupId: string): UiAppliedRange | undefined {
  if (!userId || !groupId || typeof sessionStorage === 'undefined') return undefined;
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key(userId, groupId)) ?? 'null');
    if (!stored || typeof stored !== 'object') return undefined;
    const { start, end, unit } = stored as Record<string, unknown>;
    if (typeof start !== 'string' || typeof end !== 'string' || (unit !== 'days' && unit !== 'months' && unit !== 'years')) return undefined;
    const length = unit === 'days' ? 10 : unit === 'months' ? 7 : 4;
    const valid = selectedRange(unit, start.slice(0, length), end.slice(0, length));
    return valid?.start === start && valid.end === end ? { start, end, unit } : undefined;
  } catch { return undefined; }
}

export function saveStatisticsPeriod(userId: string, groupId: string, range: UiAppliedRange): void {
  if (!userId || !groupId || typeof sessionStorage === 'undefined') return;
  try { sessionStorage.setItem(key(userId, groupId), JSON.stringify(range)); }
  catch { /* The page remains usable when browser storage is unavailable. */ }
}
