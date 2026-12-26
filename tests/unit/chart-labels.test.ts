import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { barPercent, percentLabel, periodLabel } from '../../src/app/features/statistics/chart-labels';

test('les périodes du graphique s’écrivent dans la langue choisie', () => {
  strictEqual(periodLabel('2026-12-01', 'en-US'), 'Dec 1, 2026');
  strictEqual(periodLabel('2026-12-01', 'fr-CA'), '1 déc. 2026');
  strictEqual(periodLabel('2026-12', 'fr-CA'), 'décembre 2026');
  strictEqual(periodLabel('2026', 'fr-CA'), '2026');
});

test('un pourcentage suit le séparateur décimal de la langue', () => {
  strictEqual(percentLabel(94.11, 'fr-CA'), '94,11 %');
  strictEqual(percentLabel(94.11, 'en-US'), '94.11 %');
  strictEqual(percentLabel(100, 'fr-CA'), '100 %');
});

test('une barre ne dépasse jamais la largeur disponible', () => {
  const members = [{ paidMinor: 500n, owedMinor: 100n }, { paidMinor: 600n, owedMinor: 1000n }];
  strictEqual(barPercent(1000n, members), 100);
  strictEqual(barPercent(500n, members), 50);
  strictEqual(barPercent(0n, []), 0);
});
