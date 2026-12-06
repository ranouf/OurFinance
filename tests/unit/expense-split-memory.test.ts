import test from 'node:test';
import assert from 'node:assert/strict';
import { readExpenseParticipants, readExpenseSplit, rememberExpenseSplit } from '../../src/app/features/expenses/expense-split-memory';
import { splitAmount, type SplitMode } from '../../src/app/shared/utils/split-engine';

function memory() {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value); } };
}

for (const [label, ids, weights] of [
  ['deux', ['moi', 'emma'], [6000, 4000]],
  ['trois', ['moi', 'emma', 'lucas'], [5000, 3000, 2000]],
] as const) {
  test(`la deuxième dépense reprend la répartition mémorisée de ${label} participants`, () => {
    const store = memory();
    const mode: SplitMode = { kind: 'percentage', weightsBasisPoints: ids.map((userId, i) => ({ userId, value: weights[i] })) };
    rememberExpenseSplit(store, 'owner', 'famille', mode);
    assert.deepEqual(readExpenseParticipants(store, 'owner', 'famille', new Set(ids)), [...ids]);
    const restored = readExpenseSplit(store, 'owner', 'famille', ids, new Set(ids));
    assert.deepEqual(restored, mode);
    assert.deepEqual(splitAmount(20000, restored!), weights.map((value, i) => ({ userId: ids[i], amountMinor: value * 2 })));
    assert.equal(readExpenseSplit(store, 'other-user', 'famille', ids, new Set(ids)), undefined);
    assert.equal(readExpenseSplit(store, 'owner', 'another-group', ids, new Set(ids)), undefined);
  });
}

test('les répartitions restent distinctes selon les participants et ignorent un membre révoqué', () => {
  const store = memory();
  const two: SplitMode = { kind: 'percentage', weightsBasisPoints: [{ userId: 'moi', value: 6000 }, { userId: 'emma', value: 4000 }] };
  const three: SplitMode = { kind: 'percentage', weightsBasisPoints: [{ userId: 'moi', value: 5000 }, { userId: 'emma', value: 3000 }, { userId: 'lucas', value: 2000 }] };
  rememberExpenseSplit(store, 'owner', 'famille', two);
  rememberExpenseSplit(store, 'owner', 'famille', three);
  assert.deepEqual(readExpenseSplit(store, 'owner', 'famille', ['emma', 'moi'], new Set(['moi', 'emma', 'lucas'])), two);
  assert.deepEqual(readExpenseSplit(store, 'owner', 'famille', ['moi', 'emma', 'lucas'], new Set(['moi', 'emma', 'lucas'])), three);
  assert.equal(readExpenseSplit(store, 'owner', 'famille', ['moi', 'emma', 'lucas'], new Set(['moi', 'emma'])), undefined);
  assert.equal(readExpenseParticipants(store, 'owner', 'famille', new Set(['moi', 'emma'])), undefined);
});
