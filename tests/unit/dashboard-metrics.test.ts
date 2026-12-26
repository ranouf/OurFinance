import { test } from 'node:test';
import { deepStrictEqual, throws } from 'node:assert';
import { dashboardMetrics } from '../../src/app/features/dashboard/dashboard-metrics';

test('dashboard uses only the selected group, currency and month for its cards', () => {
  const expenses = [
    { groupId: 'canada', currency: 'CAD', date: '2026-11-02', amountMinor: 101,
      payments: [{ userId: 'alex', amountMinor: 101 }], allocations: [{ userId: 'alex', amountMinor: 50 }, { userId: 'camille', amountMinor: 51 }] },
    { groupId: 'canada', currency: 'CAD', date: '2026-10-30', amountMinor: 200,
      payments: [{ userId: 'camille', amountMinor: 200 }], allocations: [{ userId: 'alex', amountMinor: 100 }, { userId: 'camille', amountMinor: 100 }] },
    { groupId: 'japan', currency: 'JPY', date: '2026-11-03', amountMinor: 900,
      payments: [{ userId: 'alex', amountMinor: 900 }], allocations: [{ userId: 'alex', amountMinor: 900 }] },
    { groupId: 'canada', currency: 'CAD', date: '2026-11-04', amountMinor: 999, deleted: true,
      payments: [{ userId: 'alex', amountMinor: 999 }], allocations: [{ userId: 'alex', amountMinor: 999 }] },
  ];
  deepStrictEqual(dashboardMetrics(expenses, [], 'canada', 'CAD', 'alex', '2026-11'), {
    balanceMinor: -49n, groupSpentMinor: 301n, monthlySpentMinor: 101n, monthlyPaidMinor: 101n, monthlyOwedMinor: 50n, settlementTotalMinor: 0n,
    memberBalances: [{ userId: 'alex', balanceMinor: -49n }, { userId: 'camille', balanceMinor: 49n }],
    suggestedTransfers: [{ fromUserId: 'alex', toUserId: 'camille', amountMinor: 49n }],
    categories: [{ id: 'other', label: undefined, amountMinor: 101n }],
  });
  throws(() => dashboardMetrics(expenses, [], 'canada', 'CAD', 'alex', 'novembre'));
});

test('dashboard derives repayments, member balances and categories from active group entries', () => {
  const expenses = [{ groupId: 'canada', currency: 'CAD', date: '2026-11-02', amountMinor: 101,
    categoryId: 'groceries', categoryLabel: 'Épicerie', payments: [{ userId: 'alex', amountMinor: 101 }],
    allocations: [{ userId: 'alex', amountMinor: 50 }, { userId: 'camille', amountMinor: 51 }] }];
  const settlements = [
    { groupId: 'canada', currency: 'CAD', date: '2026-11-03', fromUserId: 'camille', toUserId: 'alex', amountMinor: 20 },
    { groupId: 'japan', currency: 'JPY', date: '2026-11-03', fromUserId: 'camille', toUserId: 'alex', amountMinor: 999 },
  ];
  deepStrictEqual(dashboardMetrics(expenses, settlements, 'canada', 'CAD', 'alex', '2026-11'), {
    balanceMinor: 31n, groupSpentMinor: 101n, monthlySpentMinor: 101n, monthlyPaidMinor: 101n, monthlyOwedMinor: 50n,
    settlementTotalMinor: 20n,
    memberBalances: [{ userId: 'alex', balanceMinor: 31n }, { userId: 'camille', balanceMinor: -31n }],
    suggestedTransfers: [{ fromUserId: 'camille', toUserId: 'alex', amountMinor: 31n }],
    categories: [{ id: 'groceries', label: 'Épicerie', amountMinor: 101n }],
  });
});

test('dashboard suggestions balance a shared group without confusing a member net with a direct debt', () => {
  const expenses = [
    { groupId: 'g', currency: 'CAD', date: '2026-11-04', amountMinor: 300,
      categoryId: 'restaurant', payments: [{ userId: 'a', amountMinor: 300 }],
      allocations: [{ userId: 'a', amountMinor: 100 }, { userId: 'b', amountMinor: 100 }, { userId: 'c', amountMinor: 100 }] },
    { groupId: 'g', currency: 'CAD', date: '2026-10-04', amountMinor: 90,
      categoryId: 'groceries', payments: [{ userId: 'b', amountMinor: 90 }],
      allocations: [{ userId: 'a', amountMinor: 30 }, { userId: 'b', amountMinor: 30 }, { userId: 'c', amountMinor: 30 }] },
  ];
  const result = dashboardMetrics(expenses, [], 'g', 'CAD', 'a', '2026-11');
  deepStrictEqual(result.suggestedTransfers, [
    { fromUserId: 'b', toUserId: 'a', amountMinor: 40n },
    { fromUserId: 'c', toUserId: 'a', amountMinor: 130n },
  ]);
  deepStrictEqual(result.categories, [{ id: 'restaurant', label: undefined, amountMinor: 300n }]);
  deepStrictEqual([result.monthlySpentMinor, result.monthlyPaidMinor, result.monthlyOwedMinor], [300n, 300n, 100n]);
});
test('dashboard includes confirmed CSV impacts in balances but not in spending', () => {
  const result = dashboardMetrics([], [], 'canada', 'CAD', 'alex', '2026-11', [
    { groupId: 'canada', currency: 'CAD', date: '2026-11-02', status: 'active', netImpactsMinor: { alex: 600, camille: -600 } },
    { groupId: 'japan', currency: 'JPY', date: '2026-11-02', status: 'active', netImpactsMinor: { alex: 900, camille: -900 } },
  ]);
  deepStrictEqual([result.balanceMinor, result.groupSpentMinor, result.monthlySpentMinor], [600n, 0n, 0n]);
  deepStrictEqual(result.suggestedTransfers, [{ fromUserId: 'camille', toUserId: 'alex', amountMinor: 600n }]);
});

test('une catégorie du groupe garde son icône sur l’accueil', () => {
  const [category] = dashboardMetrics([{ groupId: 'canada', currency: 'CAD', date: '2026-11-02', amountMinor: 101,
    categoryId: 'custom_cafe', categoryLabel: 'Café', categoryIcon: '🛒', payments: [{ userId: 'alex', amountMinor: 101 }],
    allocations: [{ userId: 'alex', amountMinor: 101 }] }], [], 'canada', 'CAD', 'alex', '2026-11').categories;
  deepStrictEqual(category, { id: 'custom_cafe', label: 'Café', icon: '🛒', amountMinor: 101n });
});
