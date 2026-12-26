import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent } from '../../shared/components/dropdown/dropdown.component';
import { currencyDropdownOptions, groupDropdownOptions } from '../../shared/components/dropdown/dropdown-options';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, EventEmitter, Input, OnChanges, Output, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { GroupService } from '../../core/firebase/group-service';
import type { Group } from '../../core/firebase/group-model';
import { currencyCatalog } from '../../shared/utils/currency';
import { language, locale, t } from '../../shared/utils/i18n';
import { groupMetadataText } from './group-metadata-text';

@Component({
  selector: 'app-group-currency-panel', imports: [FieldComponent, DropdownComponent, UiAlert, UiButton, FormsModule],
  template: `
    @if (editableGroups().length) {
      <div [attr.aria-label]="t('changeGroupCurrency')">
        <h2 class="text-lg font-extrabold tracking-tight">{{ t('changeGroupCurrency') }}</h2>
        <p class="mt-1 text-sm text-pop-muted">{{ t('currencyBeforeFirst') }}</p>
        <form class="mt-4 space-y-4" (ngSubmit)="save()">
          @if (editableGroups().length > 1) { <app-field class="block" controlId="currencyGroup" [label]="t('group')"><app-dropdown controlId="currencyGroup" [options]="groupDropdownOptions(editableGroups(), t('chooseGroup'), true)" name="currencyGroup" [(ngModel)]="selectedGroupId" (ngModelChange)="selectGroup()" required /></app-field> }
          @if (selectedGroupId) {
            <app-field class="block" controlId="new-group-currency" [label]="t('groupCurrency')" [required]="true">
              <app-dropdown controlId="new-group-currency" name="newGroupCurrency" [options]="currencyDropdownOptions(currencies(), true)" [searchable]="true" [searchLabel]="t('search')" [(ngModel)]="currencyCode" required />
            </app-field>
            <div class="flex gap-2 max-sm:flex-col">
              <app-ui-button variant="primary" [mobileBlock]="true" type="submit" [disabled]="busy() || currencyCode === selectedGroup()?.currency">{{ t('saveGroupCurrency') }}</app-ui-button>
              <app-ui-button variant="secondary" [mobileBlock]="true" type="button" [disabled]="busy()" (click)="cancel()">{{ cancelLabel() }}</app-ui-button>
            </div>
          }
        </form>
        @if (message()) { <app-ui-alert [variant]="messageVariant()" class="mt-3">{{ message() }}</app-ui-alert> }
      </div>
    }
  `,
})
export class GroupCurrencyPanel implements OnChanges {
  readonly groupDropdownOptions = groupDropdownOptions;
  readonly currencyDropdownOptions = currencyDropdownOptions;
  @Input({ required: true }) groups: readonly Group[] = [];
  @Input() preferredGroupId = '';
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  @Output() changed = new EventEmitter<void>();
  @Output() readonly cancelled = new EventEmitter<void>();
  readonly t = t;
  readonly currencies = computed(() => currencyCatalog(locale()));
  readonly cancelLabel = computed(() => groupMetadataText[language()].cancel);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly messageVariant = signal<'error' | 'success'>('error');
  selectedGroupId = '';
  currencyCode = '';
  ngOnChanges(): void {
    if (this.preferredGroupId && this.editableGroups().some(group => group.id === this.preferredGroupId) && this.selectedGroupId !== this.preferredGroupId) {
      this.selectedGroupId = this.preferredGroupId;
      this.selectGroup();
    }
  }
  editableGroups(): Group[] { return this.groups.filter(group => group.status === 'active' && !group.currencyLocked && group.ownerId === this.user?.uid); }
  selectedGroup(): Group | undefined { return this.editableGroups().find(group => group.id === this.selectedGroupId); }
  selectGroup(): void { this.currencyCode = this.selectedGroup()?.currency ?? ''; this.message.set(''); }
  cancel(): void {
    if (this.busy()) return;
    this.selectGroup();
    this.cancelled.emit();
  }
  async save(): Promise<void> {
    const group = this.selectedGroup();
    if (!this.user || !this.firebaseApp || !this.workerUrl || !group || this.busy() || this.currencyCode === group.currency) return;
    this.busy.set(true); this.message.set(''); this.messageVariant.set('error');
    try {
      await new GroupService(this.firebaseApp, this.workerUrl).changeCurrency(this.user, group.id, this.currencyCode);
      this.messageVariant.set('success'); this.message.set(t('currencyChanged'));
      this.changed.emit();
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      this.message.set(t(code === 'currency_locked' ? 'currencyLocked' : code === 'currency_disabled' ? 'currencyDisabled' : 'currencyChangeFailed'));
    } finally { this.busy.set(false); }
  }
}
