import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiActivityItem } from '../../shared/components/ui-activity-item/ui-activity-item';
import { Component, Input, OnChanges, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { type ActivityEntry, ActivityService } from '../../core/firebase/activity-service';
import type { Group } from '../../core/firebase/group-model';
import { locale, t } from '../../shared/utils/i18n';
import { formatActivityDate } from '../activity/activity-date';

@Component({
  selector: 'app-group-overview',
  imports: [UiAlert, UiActivityItem, RouterLink],
  template: `
    <section class="mt-6 rounded-2xl border border-pop-border bg-white p-5 sm:p-6" [attr.aria-label]="t('recentActivity')">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-lg font-extrabold">{{ t('recentActivity') }}</h2>
        <a class="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-pop-primary-dark hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary" routerLink="/groups">{{ t('viewAll') }} →</a>
      </div>
      <p class="mt-1 break-words text-sm font-semibold text-pop-muted">{{ group.name }} · {{ group.currency }}</p>
      @if (busy()) {
        <app-ui-alert variant="info" class="mt-4">{{ t('loadingActivity') }}</app-ui-alert>
      } @else if (error()) {
        <app-ui-alert variant="error" class="mt-4">{{ t('activityUnavailable') }}</app-ui-alert>
      } @else if (entries().length) {
        <ol class="mt-4 divide-y divide-pop-border">
          @for (entry of entries(); track entry.id) {
            <li><app-ui-activity-item [entry]="entry"
                                      [groupId]="group.id"
                                      [actor]="entry.actorId === user.uid ? t('me') : t('otherMember')"
                                      [date]="date(entry)" /></li>
          }
        </ol>
      } @else {
        <p class="mt-4 text-sm text-pop-muted">{{ t('noActivity') }}</p>
      }
    </section>
  `,
})
export class GroupOverview implements OnChanges {
  @Input({ required: true }) group!: Group;
  @Input({ required: true }) user!: User;
  @Input({ required: true }) firebaseApp!: FirebaseApp;
  @Input() revision = 0;
  @Input() timeZone = 'UTC';
  readonly t = t;
  readonly entries = signal<ActivityEntry[]>([]);
  readonly busy = signal(false);
  readonly error = signal(false);
  private requestId = 0;

  ngOnChanges(): void { void this.load(); }
  date(entry: ActivityEntry): string {
    return entry.at?.toDate ? formatActivityDate(entry.at.toDate(), locale(), this.timeZone, false) : '';
  }
  private async load(): Promise<void> {
    const requestId = ++this.requestId;
    this.busy.set(true); this.error.set(false); this.entries.set([]);
    try {
      const result = await new ActivityService(this.firebaseApp).history(this.group.id, undefined, 3);
      if (requestId === this.requestId) this.entries.set(result.entries);
    } catch {
      if (requestId === this.requestId) this.error.set(true);
    } finally {
      if (requestId === this.requestId) this.busy.set(false);
    }
  }
}
