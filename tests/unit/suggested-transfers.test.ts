import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestTransfers } from '../../src/app/shared/utils/suggested-transfers';

test('partial then full repayment reduces the suggested transfer exactly', () => {
  assert.deepEqual(suggestTransfers([
    { userId: 'payer', balanceMinor: 600n },
    { userId: 'debtor', balanceMinor: -600n },
  ]), [{ fromUserId: 'debtor', toUserId: 'payer', amountMinor: 600n }]);
  assert.deepEqual(suggestTransfers([
    { userId: 'payer', balanceMinor: 350n },
    { userId: 'debtor', balanceMinor: -350n },
  ]), [{ fromUserId: 'debtor', toUserId: 'payer', amountMinor: 350n }]);
  assert.deepEqual(suggestTransfers([
    { userId: 'payer', balanceMinor: 0n },
    { userId: 'debtor', balanceMinor: 0n },
  ]), []);
});

test('multiple creditors and debtors conserve exact minor units', () => {
  const balances = [
    { userId: 'a', balanceMinor: -700n },
    { userId: 'b', balanceMinor: -300n },
    { userId: 'c', balanceMinor: 600n },
    { userId: 'd', balanceMinor: 400n },
  ];
  assert.deepEqual(suggestTransfers(balances), [
    { fromUserId: 'a', toUserId: 'c', amountMinor: 600n },
    { fromUserId: 'a', toUserId: 'd', amountMinor: 100n },
    { fromUserId: 'b', toUserId: 'd', amountMinor: 300n },
  ]);
  assert.equal(balances[0].balanceMinor, -700n);
});
