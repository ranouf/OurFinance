import { UiButtonLinkDirective } from '../../shared/components/ui-link/ui-link.directives';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { BalanceService } from '../../core/firebase/balance-service';
import type { Group } from '../../core/firebase/group-model';
import { formatMinorExact } from '../../shared/utils/currency';
import { locale, t } from '../../shared/utils/i18n';
import { type ExpenseLedgerEntry, type ImportedImpactLedgerEntry, type SettlementLedgerEntry } from '../../shared/utils/ledger';
import { type ChartData } from './chart-data';
import { type UiAppliedRange, UiPeriodRange } from '../../shared/components/ui-period-range/ui-period-range';
import { localDateIso } from '../../shared/components/ui-period-range/ui-period-range-model';
import { selectedRange } from './period-range';
import { StatisticsCharts } from './statistics-charts';
import { AuthPageTemplate } from '../../templates/auth-page-template';
import { statisticsText } from './statistics-text';
import { StatisticsService, type StatisticsTotals } from './statistics-service';
import { readStatisticsPeriod, saveStatisticsPeriod } from './statistics-period-preference';


@Component({
  selector: 'app-statistics-summary',
  imports: [UiAlert, UiButtonLinkDirective, UiPeriodRange, StatisticsCharts, RouterLink, AuthPageTemplate],
  templateUrl: './statistics-summary.html',
})
export class StatisticsSummary implements OnChanges {
  @Input({ required: true }) groups: Group[] = [];
  @Input() preferredGroupId = '';
  @Input() groupLabel = '';
  @Input() memberNames: Readonly<Record<string, string>> = {};
  @Input() settlementAvailable = false;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) user?: User;
  @Input() revision = 0;
  readonly statistics = signal<StatisticsTotals[]>([]);
  readonly charts = signal<Record<string, ChartData>>({});
  readonly incompleteCount = signal(0);
  readonly busy = signal(false);
  readonly message = signal('');
  selectedGroupId = '';
  range: UiAppliedRange = this.defaultRange();
  private service?: BalanceService;
  private readonly statisticsService = new StatisticsService();
  private expenses: ExpenseLedgerEntry[] = [];
  private settlements: SettlementLedgerEntry[] = [];
  private importedImpacts: ImportedImpactLedgerEntry[] = [];
  private requestId = 0;
  readonly text = statisticsText;
  readonly t = t;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp) this.service = new BalanceService(this.firebaseApp);
    if (this.selectedGroupId !== this.preferredGroupId && (!this.preferredGroupId || this.groups.some(group => group.id === this.preferredGroupId))) {
      this.selectedGroupId = this.preferredGroupId;
      this.range = readStatisticsPeriod(this.user?.uid ?? '', this.selectedGroupId) ?? this.defaultRange();
      void this.refresh();
    } else if (changes['user'] && this.selectedGroupId) {
      this.range = readStatisticsPeriod(this.user?.uid ?? '', this.selectedGroupId) ?? this.defaultRange();
      void this.refresh();
    }
    if (changes['revision'] && !changes['revision'].firstChange && this.selectedGroupId) void this.refresh();
  }
  amount(value: bigint, currency: string): string { return formatMinorExact(value, currency, locale()); }
  setRange(range: UiAppliedRange): void {
    this.range = range;
    saveStatisticsPeriod(this.user?.uid ?? '', this.selectedGroupId, range);
    this.recompute();
  }
  private defaultRange(): UiAppliedRange {
    const month = localDateIso(new Date()).slice(0, 7);
    return { ...selectedRange('months', month, month)!, unit: 'months' };
  }
  async refresh(): Promise<void> {
    const groupId = this.selectedGroupId;
    const requestId = ++this.requestId;
    this.statistics.set([]); this.charts.set({}); this.incompleteCount.set(0); this.message.set(''); this.expenses = []; this.settlements = []; this.importedImpacts = [];
    if (!groupId || !this.service) { this.busy.set(false); return; }
    this.busy.set(true);
    try {
      const result = await this.service.entries(groupId);
      if (requestId !== this.requestId) return;
      this.expenses = result.expenses; this.settlements = result.settlements; this.importedImpacts = result.importedImpacts; this.incompleteCount.set(result.incompleteCount);
      this.recompute();
    } catch { if (requestId === this.requestId) this.message.set('unavailable'); }
    finally { if (requestId === this.requestId) this.busy.set(false); }
  }
  recompute(): void {
    if (!this.selectedGroupId) return;
    const group = this.groups.find(item => item.id === this.selectedGroupId);
    const view = group && this.statisticsService.summarize(group.id, group.currency, this.user?.uid ?? '',
      this.expenses, this.settlements, this.range.start, this.range.end, this.range.unit ?? 'months', this.importedImpacts);
    this.statistics.set(view ? [view.totals] : []);
    this.charts.set(view ? { [view.totals.currency]: view.chart } : {});
  }
}
