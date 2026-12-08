import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityEntry } from '../../../core/firebase/activity-service';
import { type MessageKey, t } from '../../utils/i18n';
import { UiListItem } from '../ui-list-item/ui-list-item';

const actionLabels: Record<string, MessageKey> = {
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
  selector: 'app-ui-activity-item',
  imports: [RouterLink, UiListItem],
  host: { class: 'block min-w-0' },
  templateUrl: './ui-activity-item.html',
})
export class UiActivityItem {
  @Input({ required: true }) entry!: ActivityEntry;
  @Input({ required: true }) groupId = '';
  @Input({ required: true }) actor = '';
  @Input({ required: true }) date = '';

  label(): string { return t(actionLabels[this.entry.action] ?? 'activityRecorded'); }
  expenseId(): string | undefined {
    const expenseId = this.entry.expenseId;
    return ['expense_created', 'expense_updated', 'comment_created'].includes(this.entry.action)
      && expenseId && /^[A-Za-z0-9_-]{1,128}$/.test(expenseId) ? expenseId : undefined;
  }
  settlementId(): string | undefined {
    const id = this.entry.settlementId;
    return this.entry.action === 'settlement_recorded' && id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : undefined;
  }
  categoryId(): string | undefined {
    const id = this.entry.categoryId;
    return this.entry.action.startsWith('category_') && id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : undefined;
  }
}
