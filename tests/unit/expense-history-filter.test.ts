import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { matchesExpenseHistoryFilters, type ExpenseHistoryFilters } from '../../src/app/features/expenses/expense-history-filter';

const restaurant = { description: 'Repas de recette', categoryId: 'restaurant', amountMinor: 1001, allocations: [{ userId: 'camille', amountMinor: 501 }, { userId: 'alex', amountMinor: 500 }] };
const groceries = { description: 'Épicerie du groupe', categoryId: 'groceries', amountMinor: 2500, allocations: [{ userId: 'camille', amountMinor: 2500 }] };
const all: ExpenseHistoryFilters = { search: '', categoryId: '', participantId: '', minMinor: null, maxMinor: null };

test('les filtres de l’historique combinent recherche, catégorie et participant', () => {
  strictEqual(matchesExpenseHistoryFilters(restaurant, { ...all, search: 'repas', categoryId: 'restaurant', participantId: 'alex' }), true);
  strictEqual(matchesExpenseHistoryFilters(restaurant, { ...all, search: 'epicerie' }), false);
  strictEqual(matchesExpenseHistoryFilters(restaurant, { ...all, categoryId: 'groceries' }), false);
  strictEqual(matchesExpenseHistoryFilters(groceries, { ...all, participantId: 'alex' }), false);
});

test('les bornes de montant sont inclusives et se combinent aux autres filtres', () => {
  strictEqual(matchesExpenseHistoryFilters(restaurant, { ...all, minMinor: 1001, maxMinor: 1001 }), true);
  strictEqual(matchesExpenseHistoryFilters(restaurant, { ...all, minMinor: 1002 }), false);
  strictEqual(matchesExpenseHistoryFilters(groceries, { ...all, maxMinor: 2499 }), false);
  strictEqual(matchesExpenseHistoryFilters(groceries, { ...all, minMinor: 2000, maxMinor: 3000, categoryId: 'groceries' }), true);
});
