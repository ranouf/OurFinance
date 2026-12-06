import { test } from 'node:test';
import { deepStrictEqual, strictEqual } from 'node:assert';
import { StatisticsService } from '../../src/app/features/statistics/statistics-service';
import { selectedRange } from '../../src/app/features/statistics/period-range';
import type { ExpenseLedgerEntry, SettlementLedgerEntry } from '../../src/app/shared/utils/ledger';

const expense = (groupId: string, currency: string, date: string, amountMinor: number): ExpenseLedgerEntry => ({
  groupId, currency, date, amountMinor, categoryId: 'food',
  payments: [{ userId: 'alice', amountMinor }],
  allocations: [{ userId: 'alice', amountMinor: Math.floor(amountMinor / 2) },
    { userId: 'bob', amountMinor: Math.ceil(amountMinor / 2) }],
});
const settlement = (groupId: string, currency: string, date: string, amountMinor: number): SettlementLedgerEntry => ({
  groupId, currency, date, amountMinor, fromUserId: 'bob', toUserId: 'alice',
});

test('statistics service isolates a group and currency with exact paid, owed and repayment totals', () => {
  const service = new StatisticsService();
  const expenses = [expense('a', 'CAD', '2026-11-01', 101), expense('b', 'CAD', '2026-11-01', 1000),
    expense('a', 'JPY', '2026-11-01', 500), { ...expense('a', 'CAD', '2026-11-02', 200), deleted: true }];
  const settlements = [settlement('a', 'CAD', '2026-11-02', 20), settlement('b', 'CAD', '2026-11-02', 800)];
  const result = service.summarize('a', 'CAD', 'alice', expenses, settlements, '2026-11-01', '2026-11-30', 'days');
  deepStrictEqual(result?.totals, { currency: 'CAD', spentMinor: 101n, settledMinor: 20n,
    myPaidMinor: 101n, myOwedMinor: 50n, myBalanceMinor: 31n });
  strictEqual(result.chart.totalMinor, 101n);
  strictEqual(result.chart.timeline.length, 30);
  deepStrictEqual(result.chart.timeline[0], { period: '2026-11-01', amountMinor: 101n });
  deepStrictEqual(result.chart.timeline[29], { period: '2026-11-30', amountMinor: 0n });
  deepStrictEqual(result.chart.members.map(row => [row.userId, row.balanceMinor]), [['alice', 31n], ['bob', -31n]]);
});

test('statistics service honors inclusive period boundaries and keeps empty and single-member groups honest', () => {
  const service = new StatisticsService();
  const range = selectedRange('months', '2024-02', '2024-02')!;
  const single: ExpenseLedgerEntry = { groupId: 'solo', currency: 'JPY', date: '2024-02-29', amountMinor: 101,
    payments: [{ userId: 'alice', amountMinor: 101 }], allocations: [{ userId: 'alice', amountMinor: 101 }] };
  const result = service.summarize('solo', 'JPY', 'alice', [single], [], range.start, range.end, 'months');
  strictEqual(result?.totals.myBalanceMinor, 0n);
  strictEqual(result?.chart.totalMinor, 101n);
  strictEqual(result?.chart.timeline.length, 29);
  deepStrictEqual(result?.chart.timeline[0], { period: '2024-02-01', amountMinor: 0n });
  deepStrictEqual(result?.chart.timeline[28], { period: '2024-02-29', amountMinor: 101n });
  strictEqual(service.summarize('solo', 'JPY', 'alice', [single], [], '2024-03-01', '2024-03-31', 'months'), undefined);
});

test('statistics service records a repayment-only period without inventing expense categories', () => {
  const result = new StatisticsService().summarize('a', 'CAD', 'outsider', [],
    [settlement('a', 'CAD', '2026-11-18', 25)], '2026-11-18', '2026-11-18', 'days');
  deepStrictEqual(result?.totals, { currency: 'CAD', spentMinor: 0n, settledMinor: 25n,
    myPaidMinor: 0n, myOwedMinor: 0n, myBalanceMinor: 0n });
  deepStrictEqual(result?.chart.categories, []);
  deepStrictEqual(result?.chart.members.map(row => [row.userId, row.balanceMinor]), [['alice', -25n], ['bob', 25n]]);
});
test('statistics show imported net impacts for the selected period without inventing spending', () => {
  const imported = [{ groupId: 'a', currency: 'CAD', date: '2026-11-18', status: 'active' as const,
    netImpactsMinor: { alice: 600, bob: -600 } }];
  const service = new StatisticsService();
  const result = service.summarize('a', 'CAD', 'alice', [], [], '2026-11-01', '2026-11-30', 'months', imported);
  deepStrictEqual(result?.totals, { currency: 'CAD', spentMinor: 0n, settledMinor: 0n,
    myPaidMinor: 0n, myOwedMinor: 0n, myBalanceMinor: 600n });
  deepStrictEqual(result?.chart.members.map(row => [row.userId, row.balanceMinor]), [['alice', 600n], ['bob', -600n]]);
  strictEqual(service.summarize('a', 'CAD', 'alice', [], [], '2026-12-01', '2026-12-31', 'months', imported), undefined);
});
