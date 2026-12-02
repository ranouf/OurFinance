import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { BalanceService } from '../../core/firebase/balance-service';
import type { Group } from '../../core/firebase/group-model';
import { formatMinorExact } from '../../shared/utils/currency';
import type { LedgerTotal } from '../../shared/utils/ledger';
import { suggestTransfers, type SuggestedTransfer } from '../../shared/utils/suggested-transfers';
import { locale, t } from '../../shared/utils/i18n';
import { balancesText } from './balances-text';

@Component({
  selector: 'app-balance-summary',
  imports: [UiAlert, UiButton],
  templateUrl: './balance-summary.html',
  styleUrl: './balance-summary.css',
})
export class BalanceSummary implements OnChanges {
  @Input({ required: true }) groups: Group[] = [];
  @Input() memberNames: Record<string, string> = {};
  @Input() preferredGroupId = '';
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) user?: User;
  @Input() revision = 0;
  readonly totals = signal<LedgerTotal[]>([]);
  readonly t = t;
  readonly text = balancesText;
  readonly incompleteCount = signal(0);
  readonly busy = signal(false);
  readonly message = signal('');
  selectedGroupId = '';
  private service?: BalanceService;
  private requestId = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp) this.service = new BalanceService(this.firebaseApp);
    if (this.selectedGroupId !== this.preferredGroupId && (!this.preferredGroupId || this.groups.some(group => group.id === this.preferredGroupId))) {
      this.selectedGroupId = this.preferredGroupId;
      void this.refresh();
    }
    if (changes['revision'] && !changes['revision'].firstChange && this.selectedGroupId) void this.refresh();
  }
  currencies(): string[] { return [...new Set(this.totals().map(row => row.currency))].sort(); }
  rowsFor(currency: string): LedgerTotal[] { return this.totals().filter(row => row.currency === currency); }
  private currentCurrency(): string { return this.groups.find(group => group.id === this.selectedGroupId)?.currency ?? 'CAD'; }
  myBalance(): bigint { return this.totals().find(row => row.userId === this.user?.uid && row.currency === this.currentCurrency())?.balanceMinor ?? 0n; }
  myBalancePositive(): boolean { return this.myBalance() > 0n; }
  myBalanceNegative(): boolean { return this.myBalance() < 0n; }
  receivable(): bigint { return this.myBalancePositive() ? this.myBalance() : 0n; }
  payable(): bigint { return this.myBalanceNegative() ? -this.myBalance() : 0n; }
  amountOf(value: bigint): string { return formatMinorExact(value, this.currentCurrency(), locale()); }
  transfers() { return suggestTransfers(this.totals().filter(row => row.currency === this.currentCurrency())); }
  transferAmount(amountMinor: bigint): string { return this.amountOf(amountMinor); }
  transferMemberId(transfer: SuggestedTransfer): string { return transfer.fromUserId === this.user?.uid ? transfer.toUserId : transfer.fromUserId; }
  transferIsReceivable(transfer: SuggestedTransfer): boolean { return transfer.toUserId === this.user?.uid; }
  transferIsPayable(transfer: SuggestedTransfer): boolean { return transfer.fromUserId === this.user?.uid; }
  transferLabel(transfer: SuggestedTransfer): string {
    if (this.transferIsReceivable(transfer)) return `${this.memberLabel(transfer.fromUserId)} ${this.text('owesYou')}`;
    if (this.transferIsPayable(transfer)) return `${this.text('youOwe')} ${this.memberLabel(transfer.toUserId)}`;
    return `${this.memberLabel(transfer.fromUserId)} ${this.text('owes')} ${this.memberLabel(transfer.toUserId)}`;
  }
  memberInitials(userId: string): string { return this.memberLabel(userId).trim().slice(0, 2).toLocaleUpperCase(locale()); }
  memberLabel(userId: string): string {
    if (userId === this.user?.uid) return t('me');
    return this.memberNames[userId] || `${t('otherMember')} ${this.totals().filter(row => row.userId !== this.user?.uid).findIndex(row => row.userId === userId) + 1}`;
  }
  amount(row: LedgerTotal): string { return formatMinorExact(row.balanceMinor, row.currency, locale()); }
  isReceivable(row: LedgerTotal): boolean { return row.balanceMinor > 0n; }
  isPayable(row: LedgerTotal): boolean { return row.balanceMinor < 0n; }
  label(row: LedgerTotal): string { return row.balanceMinor > 0n ? t('receivable') : row.balanceMinor < 0n ? t('payable') : t('balanced'); }
  async refresh(): Promise<void> {
    const groupId = this.selectedGroupId;
    const requestId = ++this.requestId;
    this.totals.set([]); this.incompleteCount.set(0); this.message.set('');
    if (!groupId || !this.service) { this.busy.set(false); return; }
    this.busy.set(true);
    try {
      const result = await this.service.load(groupId);
      if (requestId !== this.requestId) return;
      this.totals.set(result.totals); this.incompleteCount.set(result.incompleteCount);
    } catch { if (requestId === this.requestId) this.message.set(t('balancesUnavailable')); }
    finally { if (requestId === this.requestId) this.busy.set(false); }
  }
}
