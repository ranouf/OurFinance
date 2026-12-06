export function formatActivityDate(value: Date, locale: string, timeZone: string, includeTime = true): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...(includeTime ? { timeStyle: 'short' as const } : {}),
    timeZone,
  }).format(value);
}
