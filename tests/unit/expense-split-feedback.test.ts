import test from 'node:test';
import assert from 'node:assert/strict';
import { splitDraftFeedback, formatBasisPoints } from '../../src/app/features/expenses/expense-split-feedback';
import type { ExpenseDraft } from '../../src/app/features/expenses/expense-draft';

function draft(): ExpenseDraft {
  return {
    description: 'Dîner fictif', amount: '100.00', currency: 'CAD', date: '2026-11-16', categoryId: 'restaurant',
    payerId: 'alex', multiplePayers: true,
    paymentRows: [{ userId: 'alex', selected: true, value: '60.00' }, { userId: 'camille', selected: true, value: '30.00' }],
    kind: 'exact',
    rows: [{ userId: 'alex', selected: true, value: '50.00' }, { userId: 'camille', selected: true, value: '40.00' }],
  };
}

test('les paiements et parts affichent leurs écarts exacts, y compris en excès', () => {
  const expense = draft();
  assert.deepEqual(splitDraftFeedback(expense), {
    payments: { direction: 'missing', absolute: 1000n },
    exactParts: { direction: 'missing', absolute: 1000n },
    percentages: undefined,
    mayRound: false,
  });
  expense.paymentRows[1].value = '50.00';
  expense.rows[1].value = '60.01';
  assert.deepEqual(splitDraftFeedback(expense).payments, { direction: 'excess', absolute: 1000n });
  assert.deepEqual(splitDraftFeedback(expense).exactParts, { direction: 'excess', absolute: 1001n });
});

test('les pourcentages utilisent des points de base sans arrondi flottant', () => {
  const expense = draft();
  expense.kind = 'percentage';
  expense.rows[0].value = '33.33';
  expense.rows[1].value = '66.66';
  assert.deepEqual(splitDraftFeedback(expense).percentages, { direction: 'missing', absolute: 1n });
  assert.equal(formatBasisPoints(1n), '0.01 %');
  assert.equal(splitDraftFeedback(expense).mayRound, true);
});

test('une saisie incomplète laisse la validation des champs gérer les erreurs', () => {
  const expense = draft();
  expense.paymentRows[1].value = '';
  expense.rows[1].value = 'oops';
  assert.equal(splitDraftFeedback(expense).payments, undefined);
  assert.equal(splitDraftFeedback(expense).exactParts, undefined);
});
