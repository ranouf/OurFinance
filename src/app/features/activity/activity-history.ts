import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent } from '../../shared/components/dropdown/dropdown.component';
import { groupDropdownOptions } from '../../shared/components/dropdown/dropdown-options';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { type ActivityEntry, ActivityService } from '../../core/firebase/activity-service';
import type { Group } from '../../core/firebase/group-model';
import { loadSharedMemberProfiles } from '../../core/firebase/member-profile-service';
import { type MessageKey, locale, t } from '../../shared/utils/i18n';
import { activityGroupForChange } from './activity-group';
import { formatActivityDate } from './activity-date';

const labels: Record<string, MessageKey> = {
  expense_created: 'expenseCreated',
  expense_updated: 'expenseUpdated',
  expense_deleted: 'expenseDeleted',
  settlement_recorded: 'settlementRecorded',
  import_created: 'importCreated',
  import_undone: 'importUndone',
  category_created: 'categoryCreated',
  category_updated: 'categoryUpdated',
  category_archived: 'categoryArchived',
  category_reactivated: 'categoryReactivated',
  comment_created: 'commentCreated',
};

@Component({
  selector: 'app-activity-history',
  imports: [FieldComponent, DropdownComponent, UiAlert, UiButton, FormsModule, RouterLink],
  template: `
    <div class="mt-6" [attr.aria-label]="t('groupActivity')">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-lg font-semibold">{{ t('groupActivity') }}</h2>
        @if (canShowMore()) {
          <app-ui-button variant="ghost"
                         size="sm"
                         type="button"
                         [disabled]="busy()"
                         (click)="showAll()">{{ t('viewAllActivity') }} →</app-ui-button>
        }
      </div>
      @if (showGroupSelector) { <app-field class="mt-4" controlId="activityGroup" [label]="t('group')"><app-dropdown controlId="activityGroup" [options]="groupDropdownOptions(groups, t('chooseGroup'), false)" name="activityGroup" [(ngModel)]="selectedGroupId" (ngModelChange)="onGroupChange()" /></app-field> }
      @if (selectedGroupId) {
        @if (busy()) { <app-ui-alert variant="info" class="mt-4">{{ t('loadingActivity') }}</app-ui-alert> }
        @if (entries().length) {
          <ol class="mt-4 divide-y divide-slate-200">
            @for (entry of visibleEntries(); track entry.id) {
              <li class="py-3 text-sm">
                @if (linkedExpenseId(entry); as expenseId) {
                  <a class="block rounded-lg py-1 hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary"
                     routerLink="/expenses"
                     [queryParams]="{ group: selectedGroupId, expense: expenseId }"
                     [fragment]="'expense-' + expenseId">
                    <span class="block font-medium">{{ label(entry.action) }}</span>
                    <span class="mt-1 block text-slate-600">{{ actorLabel(entry.actorId) }} · {{ date(entry) }}</span>
                  </a>
                } @else {
                  <p class="font-medium">{{ label(entry.action) }}</p>
                  <p class="mt-1 text-slate-600">{{ actorLabel(entry.actorId) }} · {{ date(entry) }}</p>
                }
              </li>
            }
          </ol>
        } @else if (!busy() && !message()) { <p class="mt-4 text-sm text-slate-600">{{ t('noActivity') }}</p> }
      }
      @if (message(); as key) { <app-ui-alert variant="error" class="mt-4">{{ t(key) }}</app-ui-alert> }
    </div>
  `,
})
export class ActivityHistory implements OnChanges {
  readonly groupDropdownOptions = groupDropdownOptions;
  @Output() readonly groupChange = new EventEmitter<string>();
  @Input({ required: true }) groups: Group[] = [];
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) user?: User;
  @Input() workerUrl?: string;
  @Input() preferredGroupId = '';
  @Input() showGroupSelector = true;
  @Input() revision = 0;
  @Input() timeZone = 'UTC';
  readonly entries = signal<ActivityEntry[]>([]);
  readonly visibleCount = signal(5);
  readonly visibleEntries = computed(() => this.entries().slice(0, this.visibleCount()));
  readonly canShowMore = computed(() => this.entries().length > this.visibleCount() || this.hasMore());
  readonly memberNames = signal<Record<string, string>>({});
  readonly t = t;
  readonly hasMore = signal(false);
  readonly busy = signal(false);
  readonly message = signal<MessageKey | null>(null);
  selectedGroupId = '';
  private service?: ActivityService;
  private last?: QueryDocumentSnapshot<DocumentData>;
  private requestId = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp) this.service = new ActivityService(this.firebaseApp);
    if (changes['groups'] || changes['preferredGroupId']) {
      const next = activityGroupForChange(this.selectedGroupId, this.preferredGroupId, this.groups.map(group => group.id),
        !!changes['preferredGroupId'] && changes['preferredGroupId'].previousValue !== changes['preferredGroupId'].currentValue);
      if (next !== this.selectedGroupId) { this.selectedGroupId = next; void this.refresh(); }
    }
    if (changes['revision'] && !changes['revision'].firstChange && this.selectedGroupId) void this.refresh();
  }
  label(action: string): string { return t(labels[action] ?? 'activityRecorded'); }
  linkedExpenseId(entry: ActivityEntry): string | undefined {
    return ['expense_created', 'expense_updated', 'comment_created'].includes(entry.action) && entry.expenseId && /^[A-Za-z0-9_-]{1,128}$/.test(entry.expenseId) ? entry.expenseId : undefined;
  }
  onGroupChange(): void { this.groupChange.emit(this.selectedGroupId); void this.refresh(); }
  actorLabel(userId: string): string { return userId === this.user?.uid ? t('me') : this.memberNames()[userId] || t('otherMember'); }
  date(entry: ActivityEntry): string { return formatActivityDate(entry.at.toDate(), locale(), this.timeZone); }
  async refresh(): Promise<void> {
    this.entries.set([]);
    this.visibleCount.set(5);
    this.memberNames.set({});
    this.last = undefined;
    this.hasMore.set(false);
    await this.load();
  }
  async loadMore(): Promise<void> { await this.load(); }
  async showAll(): Promise<void> {
    const groupId = this.selectedGroupId;
    this.visibleCount.set(Number.MAX_SAFE_INTEGER);
    while (this.hasMore() && !this.message() && groupId === this.selectedGroupId) await this.loadMore();
  }
  private async load(): Promise<void> {
    const groupId = this.selectedGroupId;
    const requestId = ++this.requestId;
    this.message.set(null);
    if (!groupId || !this.service) { this.busy.set(false); return; }
    this.busy.set(true);
    try {
      const [page, names] = await Promise.all([
        this.service.history(groupId, this.last),
        this.workerUrl && this.user ? loadSharedMemberProfiles(this.workerUrl, groupId, this.user).catch(() => []) : [],
      ]);
      if (requestId !== this.requestId) return;
      this.memberNames.set(Object.fromEntries(names.filter(item => item.displayName).map(item => [item.userId, item.displayName!])));
      this.entries.update(entries => [...entries, ...page.entries]);
      this.last = page.last;
      this.hasMore.set(page.hasMore);
    } catch { if (requestId === this.requestId) this.message.set('activityUnavailable'); }
    finally { if (requestId === this.requestId) this.busy.set(false); }
  }
}
