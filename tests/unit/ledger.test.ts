import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'node:assert';
import { calculateBalances, ExpenseLedgerEntry } from '../../src/app/shared/utils/ledger';
const expense: ExpenseLedgerEntry = {
  groupId: 'g1', currency: 'CAD', date: '2026-11-10', amountMinor: 101,
  payments: [{ userId: 'a', amountMinor: 101 }],
  allocations: [{ userId: 'a', amountMinor: 50 }, { userId: 'b', amountMinor: 51 }],
};
test('balances reconcile exactly after partial settlement', () => {
  const rows = calculateBalances([expense], [{ groupId: 'g1', currency: 'CAD', date: '2026-11-11', fromUserId: 'b', toUserId: 'a', amountMinor: 30 }]);
  strictEqual(rows.find(row => row.userId === 'a')?.balanceMinor, 21n);
  strictEqual(rows.find(row => row.userId === 'b')?.balanceMinor, -21n);
  strictEqual(rows.reduce((sum, row) => sum + row.balanceMinor, 0n), 0n);
});
test('group, currency and date remain separate', () => {
  const rows = calculateBalances([expense, { ...expense, groupId: 'g2', currency: 'JPY', date: '2026-10-01' }], [], '2026-11-01', '2026-11-30');
  strictEqual(rows.length, 2);
  deepStrictEqual(new Set(rows.map(row => row.currency)), new Set(['CAD']));
});
test('confirmed CSV impacts change active balances once and undo restores them', () => {
  const imports = [{ groupId: 'g1', currency: 'CAD', date: '2026-11-12', status: 'active' as const,
    netImpactsMinor: { a: 600, b: -600 } }];
  const active = calculateBalances([], [], undefined, undefined, imports);
  deepStrictEqual(active.map(row => [row.userId, row.balanceMinor]), [['a', 600n], ['b', -600n]]);
  const undone = calculateBalances([], [], undefined, undefined, [{ ...imports[0], status: 'undone' as const }]);
  deepStrictEqual(undone, []);
});
