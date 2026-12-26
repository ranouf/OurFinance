import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiChip } from '../../shared/components/ui-chip/ui-chip';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatMinorExact } from '../../shared/utils/currency';
import { categoryLabel } from '../../shared/utils/category-label';
import { language, locale } from '../../shared/utils/i18n';
import type { LedgerTotal } from '../../shared/utils/ledger';
import type { CategorySlice, ChartData, TimePoint } from './chart-data';
import { barPercent, percentLabel, periodLabel } from './chart-labels';
import { statisticsText } from './statistics-text';

const colors = ['var(--color-pop-primary)', 'var(--color-pop-coral)', 'var(--color-pop-sun)', 'var(--color-pop-mint)', 'var(--color-pop-primary-dark)', 'var(--color-pop-muted)'];
const circumference = 2 * Math.PI * 40;

@Component({
  selector: 'app-statistics-charts',
imports: [UiChip, UiAlert, RouterLink],
  templateUrl: './statistics-charts.html',
})
export class StatisticsCharts {
  @Input({ required: true }) data!: ChartData;
  @Input({ required: true }) currency = '';
  @Input() userId = '';
  @Input() groupId = '';
  @Input() range: { readonly start: string; readonly end: string } = { start: '', end: '' };
  @Input() memberNames: Readonly<Record<string, string>> = {};
  selectedCategoryId = '';
  selectedPeriod = '';
  readonly text = statisticsText;

  hasData(): boolean { return this.data.totalMinor > 0n; }
  amount(value: bigint): string { return formatMinorExact(value, this.currency, locale()); }
  color(index: number): string { return colors[index % colors.length]; }
  categoryName(slice: CategorySlice): string { return categoryLabel(slice.id, language(), slice.label); }
  percent(value: bigint): number { return this.data.totalMinor ? Number((value * 10000n + this.data.totalMinor / 2n) / this.data.totalMinor) / 100 : 0; }
  percentText(value: bigint): string { return percentLabel(this.percent(value), locale()); }
  period(value: string): string { return periodLabel(value, locale()); }
  dash(slice: CategorySlice): string { return `${circumference * this.percent(slice.amountMinor) / 100} ${circumference}`; }
  offset(index: number): number { return -circumference * this.data.categories.slice(0, index).reduce((sum, slice) => sum + this.percent(slice.amountMinor), 0) / 100; }
  chosenCategory(): CategorySlice | undefined { return this.data.categories.find(slice => slice.id === this.selectedCategoryId); }
  memberLabel(member: LedgerTotal): string {
    if (member.userId === this.userId) return this.text('me');
    return this.memberNames[member.userId] || `${this.text('member')} ${this.data.members.indexOf(member) + 1}`;
  }
  bar(value: bigint): number {
    return barPercent(value, this.data.members);
  }
  chosenPeriod(): TimePoint | undefined { return this.data.timeline.find(point => point.period === this.selectedPeriod); }
  hasPeriodAmount(point: TimePoint): boolean { return point.amountMinor > 0n; }
  pointX(index: number): number { return this.data.timeline.length === 1 ? 150 : 10 + 280 * index / (this.data.timeline.length - 1); }
  pointY(point: TimePoint): number {
    const maximum = this.data.timeline.reduce((max, item) => item.amountMinor > max ? item.amountMinor : max, 0n);
    return maximum ? 100 - Number(point.amountMinor * 80n / maximum) : 100;
  }
  linePoints(): string { return this.data.timeline.map((point, index) => `${this.pointX(index)},${this.pointY(point)}`).join(' '); }
}
