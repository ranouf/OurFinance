import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent, type DropdownOption } from '../../shared/components/dropdown/dropdown.component';
import { groupDropdownOptions } from '../../shared/components/dropdown/dropdown-options';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { CheckboxComponent } from '../../shared/components/checkbox/checkbox.component';
import { Component, Input, OnChanges, type SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { Group } from '../../core/firebase/group-model';
import { buildBackupPackageV1 } from './backup-package';
import { encodeBackupZipV1, encodeBackupZipV2 } from './backup-zip';
import { buildBackupPackageV2FromServerSnapshot } from './backup-package-v2';
import { encodePortfolioBundle } from './backup-bundle';
import { FirebaseExportReader, collectGroupExportV1 } from './export-collector';
import { serializeGroupLedgerCsvV1 } from './group-csv';
import type { GroupExportV1 } from './export-v1';
import { type MessageKey, t } from '../../shared/utils/i18n';

type ExportKind = 'csv' | 'json' | 'zip' | 'zip-v2';

@Component({
  selector: 'app-export-panel',
  imports: [FieldComponent, DropdownComponent, UiAlert, UiButton, CheckboxComponent, FormsModule],
  template: `
    <section class="mt-6 rounded-3xl border border-pop-border bg-pop-surface p-5 text-pop-text shadow-sm md:p-7" [attr.aria-label]="title || t('exportGroup')">
      <div class="mb-5"><ng-content /></div>
      <div class="mb-5 h-1.5 w-14 rounded-full bg-pop-sun" aria-hidden="true"></div>
      <h2 class="text-2xl font-extrabold tracking-tight">{{ title || t('exportGroup') }}</h2>
      <p class="mt-1 text-sm text-pop-muted">{{ t(formatScope === 'backup' ? 'backupPartial' : kind === 'zip-v2' ? 'exportV2Partial' : 'exportPartial') }}</p>
      <div class="mt-5 space-y-4">
        @if (formatScope === 'backup') {
          <p class="text-sm text-pop-muted">{{ t('backupAllGroups') }}</p>
          @if (backupGroups().length) {
            <ul class="rounded-xl border border-pop-border bg-pop-lavender/50 p-3 text-sm font-semibold">
              @for (group of backupGroups(); track group.id) { <li class="py-1">{{ group.name }} · {{ group.currency }} · {{ group.ownerId === user?.uid ? t('backupOwnerGroup') : t('backupJoinedGroup') }}</li> }
            </ul>
          } @else { <app-ui-alert variant="info">{{ t('backupNoOwnedGroup') }}</app-ui-alert> }
          <app-checkbox controlId="backup-receipts" [label]="t('backupIncludeReceipts')" name="backupReceipts" [(ngModel)]="includeReceipts" />
          @if (!includeReceipts) { <p class="text-sm text-pop-muted">{{ t('backupWithoutReceipts') }}</p> }
        } @else {
        <app-field class="block" controlId="exportGroup" [label]="t('group')"><app-dropdown controlId="exportGroup" [options]="groupDropdownOptions(groups, t('chooseGroup'), false)" name="exportGroup" [(ngModel)]="groupId" /></app-field>
        <app-field class="block" controlId="export-kind" [label]="t('exportFormat')">
          <app-dropdown controlId="export-kind" name="exportKind" [options]="exportKindOptions()" [(ngModel)]="kind" />
        </app-field>
        }
        @if (kind === 'zip' || (kind === 'zip-v2' && includeReceipts)) { <p class="rounded-xl bg-pop-peach p-3 text-sm text-pop-text">{{ t('exportPrivate') }}</p> }
        @if (kind === 'zip-v2' && formatScope !== 'backup') { <p class="text-sm text-pop-muted">{{ t('exportV2Owner') }}</p> }
        <div class="ui-form-action"><app-ui-button variant="primary" [block]="true" type="button"
          [disabled]="busy() || !user?.emailVerified || (formatScope === 'backup' ? !backupGroups().length : !groupId || (kind === 'zip-v2' && !isOwner()))" (click)="download()">
          {{ busy() ? t('exportPreparing') : actionLabel || t('exportDownload') }}
        </app-ui-button></div>
        @if (message(); as key) { <app-ui-alert [variant]="key === 'exportReady' || key === 'backupReady' ? 'success' : 'error'">{{ t(key) }}</app-ui-alert> }
      </div>
    </section>
  `,
})
export class ExportPanel implements OnChanges {
  exportKindOptions(): DropdownOption[] {
    const options = [{ value: 'csv', label: this.t('exportCsv') }, { value: 'json', label: this.t('exportJson') }, { value: 'zip', label: this.t('exportZip') }, { value: 'zip-v2', label: this.t('exportZipV2') }];
    return this.formatScope === 'all' ? options : options.filter(option => this.formatScope === 'backup' ? option.value === 'zip-v2' : option.value === 'csv' || option.value === 'json');
  }
  readonly groupDropdownOptions = groupDropdownOptions;
  readonly t = t;
  @Input({ required: true }) groups: Group[] = [];
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  @Input() preferredGroupId = '';
  @Input() preferredKind: ExportKind = 'csv';
  @Input() formatScope: 'all' | 'consultation' | 'backup' = 'all';
  @Input() title = '';
  @Input() actionLabel = '';

  readonly busy = signal(false);
  readonly message = signal<MessageKey | null>(null);
  groupId = '';
  kind: ExportKind = 'csv';
  includeReceipts = true;

  backupGroups(): Group[] { return this.groups.filter(group => ['active', 'archived'].includes(group.status)); }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.preferredGroupId && this.groups.some(group => group.id === this.preferredGroupId)) this.groupId = this.preferredGroupId;
    if (changes['preferredKind']) this.kind = this.preferredKind;
  }

  isOwner(): boolean { return this.groups.some(group => group.id === this.groupId && group.ownerId === this.user?.uid); }

  async download(): Promise<void> {
    const user = this.user;
    const app = this.firebaseApp;
    const groupId = this.groupId;
    const kind = this.kind;
    if (this.busy() || !user?.emailVerified || !app || (this.formatScope !== 'backup' && !this.groups.some(group => group.id === groupId)) ||
        !this.exportKindOptions().some(option => option.value === kind) ||
        (this.formatScope === 'backup' ? !this.backupGroups().length : kind === 'zip-v2' && !this.isOwner())) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      const reader = new FirebaseExportReader(app);
      let bytes: Uint8Array;
      let extension: string;
      let contentType: string;
      if (this.formatScope === 'backup') {
        if (!this.workerUrl) throw new Error(t('exportWorkerMissing'));
        const groupIds = this.backupGroups().map(group => group.id);
        const includeReceipts = this.includeReceipts;
        const owned = [];
        const joined = [];
        for (const group of this.backupGroups()) {
          if (group.ownerId === user.uid) owned.push(await buildBackupPackageV2FromServerSnapshot(reader, user, group.id, this.workerUrl, fetch, includeReceipts));
          else joined.push(await buildBackupPackageV1(reader, user, group.id, this.workerUrl, fetch, includeReceipts));
        }
        if (this.backupGroups().map(group => group.id).join('\n') !== groupIds.join('\n') || this.user?.uid !== user.uid) throw new Error(t('exportSelectionChanged'));
        bytes = await encodePortfolioBundle(owned, joined, includeReceipts);
        extension = 'zip'; contentType = 'application/zip';
      } else if (kind === 'zip-v2') {
        if (!this.workerUrl) throw new Error(t('exportWorkerMissing'));
        const backup = await buildBackupPackageV2FromServerSnapshot(reader, user, groupId, this.workerUrl);
        bytes = await encodeBackupZipV2(backup);
        extension = 'zip'; contentType = 'application/zip';
      } else if (kind === 'zip') {
        if (!this.workerUrl) throw new Error(t('exportWorkerMissing'));
        const backup = await buildBackupPackageV1(reader, user, groupId, this.workerUrl);
        bytes = await encodeBackupZipV1(backup);
        extension = 'zip'; contentType = 'application/zip';
      } else {
        const json = await collectGroupExportV1(reader, user, groupId);
        const content = kind === 'csv' ? serializeGroupLedgerCsvV1(JSON.parse(json) as GroupExportV1) : json;
        bytes = new TextEncoder().encode(content);
        extension = kind; contentType = kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json';
      }
      if ((this.formatScope !== 'backup' && this.groupId !== groupId) || this.user?.uid !== user.uid) throw new Error(t('exportSelectionChanged'));
      // A fresh, owned ArrayBuffer avoids exposing a subarray or unsafe BlobPart type.
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const url = URL.createObjectURL(new Blob([copy.buffer], { type: contentType }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = this.formatScope === 'backup' ? `ourfinance-tous-groupes-v2-${new Date().toISOString().slice(0, 10)}.zip` : `ourfinance-${groupId}-${kind === 'zip-v2' ? 'v2-partiel' : 'partiel'}-${new Date().toISOString().slice(0, 10)}.${extension}`;
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.message.set(this.formatScope === 'backup' ? 'backupReady' : 'exportReady');
    } catch (error) {
      this.message.set(this.formatScope === 'backup' && error instanceof Error && /volumineux/.test(error.message)
        ? (this.includeReceipts ? 'backupTooLarge' : 'backupTooLargeNoReceipts') : 'exportFailed');
    } finally { this.busy.set(false); }
  }
}
