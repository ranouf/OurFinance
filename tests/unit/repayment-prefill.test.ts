import assert from 'node:assert/strict';
import test from 'node:test';
import { repaymentInputAmount, repaymentPrefillFor } from '../../src/app/features/balances/repayment-prefill';

test('choosing another payable debt replaces both recipient and amount', () => {
  const first = repaymentPrefillFor({ fromUserId: 'me', toUserId: 'yuu', amountMinor: 500n }, 'me');
  const second = repaymentPrefillFor({ fromUserId: 'me', toUserId: 'emma', amountMinor: 1205n }, 'me');
  assert.deepEqual(first, { recipientId: 'yuu', amountMinor: 500n });
  assert.deepEqual(second, { recipientId: 'emma', amountMinor: 1205n });
  assert.equal(repaymentInputAmount(first!.amountMinor, 'CAD'), '5,00');
  assert.equal(repaymentInputAmount(second!.amountMinor, 'CAD'), '12,05');
});

test('a debt owed to the user cannot prefill an outgoing repayment', () => {
  assert.equal(repaymentPrefillFor({ fromUserId: 'emma', toUserId: 'me', amountMinor: 700n }, 'me'), null);
  assert.equal(repaymentPrefillFor({ fromUserId: 'me', toUserId: 'emma', amountMinor: 0n }, 'me'), null);
});

test('amount conversion respects the currency minor unit', () => {
  assert.equal(repaymentInputAmount(1250n, 'JPY'), '1250');
  assert.equal(repaymentInputAmount(1250n, 'CAD'), '12,50');
});
