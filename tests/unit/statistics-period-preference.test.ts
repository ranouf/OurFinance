import assert from 'node:assert/strict';
import test from 'node:test';
import { readStatisticsPeriod, saveStatisticsPeriod } from '../../src/app/features/statistics/statistics-period-preference';

test('the statistics period survives page navigation without crossing users or groups', () => {
  const values = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    },
  });
  try {
    const period = { start: '2026-10-01', end: '2026-11-30', unit: 'months' as const };
    saveStatisticsPeriod('alice', 'family', period);
    assert.deepEqual(readStatisticsPeriod('alice', 'family'), period);
    assert.equal(readStatisticsPeriod('bob', 'family'), undefined);
    assert.equal(readStatisticsPeriod('alice', 'travel'), undefined);

    values.set('ourfinance.statistics.period.v1.alice.family', JSON.stringify({ start: '2026-02-30', end: '2026-03-31', unit: 'days' }));
    assert.equal(readStatisticsPeriod('alice', 'family'), undefined);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
});
