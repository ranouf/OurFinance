import assert from 'node:assert/strict';
import test from 'node:test';
import { formatActivityDate } from '../../src/app/features/activity/activity-date';

const event = new Date('2026-12-04T16:04:00.000Z');

test('activity time follows the saved profile zone in French, English and Japanese', () => {
  for (const locale of ['fr-CA', 'en-CA', 'ja-JP']) {
    const toronto = formatActivityDate(event, locale, 'America/Toronto');
    const utc = formatActivityDate(event, locale, 'UTC');
    const expected = (timeZone: string) => new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium', timeStyle: 'short', timeZone,
    }).format(event);
    assert.equal(toronto, expected('America/Toronto'));
    assert.equal(utc, expected('UTC'));
    assert.notEqual(toronto, utc);
  }
});

test('activity date can cross a day boundary in the profile zone', () => {
  const event = new Date('2026-12-05T02:04:00.000Z');
  const toronto = formatActivityDate(event, 'en-CA', 'America/Toronto');
  const utc = formatActivityDate(event, 'en-CA', 'UTC');
  assert.match(toronto, /Dec 4/);
  assert.match(utc, /Dec 5/);
});
