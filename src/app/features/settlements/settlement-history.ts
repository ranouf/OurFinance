import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiSection } from '../../shared/components/ui-section/ui-section';
import { Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import type { Group } from '../../core/firebase/group-model';
import { type SettlementHistoryEntry, SettlementService } from '../../core/firebase/settlement-service';
import { formatMinor } from '../../shared/utils/currency';
import { locale, t } from '../../shared/utils/i18n';
import { unnamedMemberLabel } from '../../shared/utils/unnamed-member';

@Component({
  selector: 'app-settlement-history',
  imports: [UiAlert, UiButton, UiSection],
  templateUrl: './settlement-history.html',
})
export class SettlementHistory implements OnChanges {
  @Input({ required: true }) groups: Group[] = [];
  @Input() memberNames: Record<string, string> = {};
  @Input() preferredGroupId = '';
  @Input() targetSettlementId = '';
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) user?: User;
  @Input({ required: true }) workerUrl?: string;
  @Input() revision = 0;
  readonly entries = signal<SettlementHistoryEntry[]>([]);
  readonly t = t;
  readonly hasMore = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  selectedGroupId = '';
  private service?: SettlementService;
  private last?: QueryDocumentSnapshot<DocumentData>;
  private requestId = 0;
  private shownTargetId = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp && this.workerUrl) this.service = new SettlementService(this.firebaseApp, this.workerUrl);
    if (this.selectedGroupId !== this.preferredGroupId && (!this.preferredGroupId || this.groups.some(group => group.id === this.preferredGroupId))) {
      this.selectedGroupId = this.preferredGroupId;
      void this.refresh();
    }
    if (changes['revision'] && !changes['revision'].firstChange && this.selectedGroupId) void this.refresh();
  }
  amount(entry: SettlementHistoryEntry): string { return formatMinor(entry.amountMinor, entry.currency, locale()); }
  displayDate(value: string): string { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)); }
  memberLabel(userId: string): string {
    if (userId === this.user?.uid) return t('me');
    return this.memberNames[userId] || unnamedMemberLabel(t('otherMember'), userId, this.entries().flatMap(entry => [{ userId: entry.fromUserId }, { userId: entry.toUserId }]), this.user?.uid);
  }
  async refresh(): Promise<void> { this.entries.set([]); this.last = undefined; this.hasMore.set(false); await this.load(); }
  async loadMore(): Promise<void> { await this.load(); }
  private async load(): Promise<void> {
    const groupId = this.selectedGroupId;
    const requestId = ++this.requestId;
    this.message.set('');
    if (!groupId || !this.service) { this.busy.set(false); return; }
    this.busy.set(true);
    try {
      const page = await this.service.history(groupId, this.last);
      if (requestId !== this.requestId) return;
      this.entries.update(entries => [...entries, ...page.entries]);
      const target = this.targetSettlementId !== this.shownTargetId && this.targetSettlementId;
      if (target && page.entries.some(entry => entry.id === target)) {
        this.shownTargetId = target;
        setTimeout(() => document.getElementById(`settlement-${this.targetSettlementId}`)?.scrollIntoView({ block: 'center' }), 0);
      }
      this.last = page.last;
      this.hasMore.set(page.hasMore);
      if (target && this.shownTargetId !== target) {
        // Le remboursement visé peut être au-delà de la première page.
        if (page.hasMore) await this.load();
        else { this.shownTargetId = target; this.message.set(t('settlementNotFound')); }
      }
    } catch { if (requestId === this.requestId) this.message.set(t('historyUnavailable')); }
    finally { if (requestId === this.requestId) this.busy.set(false); }
  }
}
