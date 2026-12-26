import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { isCalendarDate } from '../../src/app/shared/utils/calendar-date';

test('seul un jour réel du calendrier est accepté', () => {
  strictEqual(isCalendarDate('2026-12-26'), true);
  strictEqual(isCalendarDate('2028-02-29'), true);
  for (const invalid of ['', '2026-02-29', '2026-13-01', '2026-12', '26/12/2026']) strictEqual(isCalendarDate(invalid), false, invalid);
});
