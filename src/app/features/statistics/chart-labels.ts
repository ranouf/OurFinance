import { BrowserDateTimeFormat, formatBrowserDateTime } from '../../shared/utils/browser-date-time';

/** Jour, mois ou année d'un point du graphique, écrit dans la langue de l'app. */
export function periodLabel(period: string, locale: string): string {
  if (period.length === 7) return formatBrowserDateTime(`${period}-01`, BrowserDateTimeFormat.MonthYear, locale);
  return period.length === 10 ? formatBrowserDateTime(period, BrowserDateTimeFormat.ShortDate, locale) : period;
}

export function percentLabel(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)} %`;
}

/** Largeur d'une barre rapportée au plus grand montant affiché, payé ou attribué : jamais plus de 100. */
export function barPercent(value: bigint, members: readonly { paidMinor: bigint; owedMinor: bigint }[]): number {
  const maximum = members.flatMap(member => [member.paidMinor, member.owedMinor]).reduce((max, amount) => amount > max ? amount : max, 0n);
  return maximum ? Number(value * 100n / maximum) : 0;
}
