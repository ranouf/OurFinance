import { UiControlDirective } from '../../shared/components/ui-field/ui-control.directive';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, ViewChild, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { Group } from '../../core/firebase/group-model';
import { ReceiptCleanupService } from '../../core/firebase/receipt-cleanup-service';
import { BrowserDateTimeFormat, formatBrowserDateTime } from '../../shared/utils/browser-date-time';
import { locale, t } from '../../shared/utils/i18n';
import { decodeBackupZipV2 } from './backup-zip-read';
import { type BackupGroupChoice, archiveForGroup, backupGroupChoices } from './backup-bundle';
import { FirebaseExportReader } from './export-collector';
import { type RestoreFailureMessage, restoreFailure } from './restore-failure';
import { RestoreAttemptStore } from './restore-attempt-store';
import { type RestorePreflightV2, preflightBackupRestoreV2 } from './restore-preflight-v2';
import { RestoreService } from './restore-service';

interface RestoreDiffCounts { readonly create: number; readonly replace: number; readonly delete: number }
interface GroupRestorePlan { readonly groupId: string; readonly archive: Uint8Array; readonly preview: RestorePreflightV2; readonly diff: RestoreDiffCounts }

@Component({
  selector: 'app-restore-panel',
  imports: [UiControlDirective, UiAlert, UiButton, FormsModule],
  template: `
    <section class="rounded-3xl border border-pop-border bg-white p-5 text-pop-text shadow-pop-card md:p-7" [attr.aria-label]="t('restoreHeading')">
      <div class="mb-5"><ng-content /></div>
      <h2 class="text-xl font-extrabold tracking-tight sm:text-2xl">{{ t('restoreHeading') }}</h2>
      <p class="mt-1 text-sm text-pop-muted">{{ t('restoreBundleHelp') }}</p>
@if (!ownedGroups().length && !outcomePending()) {
        <p class="mt-4 text-sm">{{ t('restoreOwnerOnly') }}</p>
      } @else {
      <div class="mt-4 space-y-3">
        @if (uploadGate() === 'checking') {
          <p class="text-sm text-pop-muted" role="status">{{ t('restoreCheckingReceipts') }}</p>
        } @else if (uploadGate() === 'uploading' || uploadGate() === 'cleanup') {
          <app-ui-alert variant="warning" class="block" role="status">
            {{ t(uploadGate() === 'uploading' ? 'restoreUploadInProgress' : 'restoreUploadCleanupPending') }}
            @if (blockedGroupNames()) { <span class="block font-semibold">{{ blockedGroupNames() }}</span> }
          </app-ui-alert>
        } @else if (uploadGate() === 'unavailable') {
          <app-ui-alert variant="warning" class="block" role="status">{{ t('restoreReceiptCheckUnavailable') }}</app-ui-alert>
        }
        @if (uploadGate() === 'ready') {
        <label class="block text-sm font-bold">{{ t('restoreFile') }}
          <input #restoreFileInput appUiControl class="mt-1 block w-full min-w-0 rounded-pop-control border border-pop-border p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pop-primary-dark" type="file" [disabled]="outcomePending() || busy() || batchBusy()"
            accept=".zip,application/zip" [attr.aria-invalid]="message() === 'restoreInvalid' ? 'true' : null" [attr.aria-describedby]="message() === 'restoreInvalid' ? 'restoreFeedback' : null" (change)="selectFile($event)" />
        </label>
        }
        @if (selectedFile && archiveChoices().length) {
          <fieldset class="space-y-2 rounded-xl border border-pop-border p-3">
            <legend class="px-1 font-bold">{{ t('group') }}</legend>
            @for (choice of archiveChoices(); track choice.groupId) {
              <label class="flex min-h-11 items-center gap-3 rounded-xl px-2 hover:bg-pop-lavender">
                <input type="checkbox" class="size-5 accent-pop-primary" [checked]="selectedIds().includes(choice.groupId)" [disabled]="busy() || batchBusy() || outcomePending() || !canRestoreChoice(choice)" (change)="toggleGroup(choice.groupId, $event)" />
                <span class="flex-1 font-semibold">{{ groupName(choice.groupId) }}</span>
                @if (!canRestoreChoice(choice)) { <span class="text-sm text-pop-muted">{{ ownedGroups().some(group => group.id === choice.groupId) ? t('restoreArchivedUnavailable') : t('backupJoinedGroup') }}</span> }
              </label>
            }
          </fieldset>
        }
        @if (message()) {
          <app-ui-alert id="restoreFeedback" [variant]="feedbackVariant()" class="block">{{ t(message()!) }}
            @if (outcomePending() || message() === 'restorePreparedUncertain' || message() === 'restorePreparedQuota') { <span class="break-all">{{ attemptId() }}</span> }
          </app-ui-alert>
        }
        @if (uploadGate() === 'ready') {
          <app-ui-button variant="outline" class="ui-form-action" type="button"
            [disabled]="busy() || batchBusy() || outcomePending() || !selectedIds().length || !selectedFile || !user?.emailVerified" (click)="previewFile()">
            {{ busy() || batchBusy() ? t('exportPreparing') : t('restorePreview') }}
          </app-ui-button>
        }
        @if (plans().length > 1) {
          <div class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p class="font-semibold">{{ t('restoreReplace') }}</p>
            <ul class="mt-3 space-y-3">
              @for (item of plans(); track item.groupId) {
                <li class="border-t border-amber-200 pt-3">
                  <strong>{{ groupName(item.groupId) }}</strong> · {{ exportDate(item.preview.sourceExportedAt) }}
                  <p>{{ t('restoreExpenses') }} : {{ item.preview.expenseCount }} · {{ t('restoreSettlements') }} : {{ item.preview.settlementCount }} · {{ t('restoreReceipts') }} : {{ item.preview.receiptCount }}</p>
                  <p>{{ t('restoreCreate') }} : {{ item.diff.create }} · {{ t('restoreOverwrite') }} : {{ item.diff.replace }} · {{ t('restoreDelete') }} : {{ item.diff.delete }}</p>
                </li>
              }
            </ul>
            <p class="mt-3">{{ t('restoreChangesNote') }}</p>
            <label class="mt-3 block font-semibold">{{ t('restoreMultiConfirmHelp') }}
              <input appUiControl class="mt-1 w-full" type="text" name="restoreConfirmation" [(ngModel)]="confirmation" autocomplete="off" />
            </label>
            <app-ui-button variant="danger" class="ui-form-action mt-3" type="button" [disabled]="busy() || confirmation !== 'RESTAURER' || outcomePending()" (click)="restoreSelected()">{{ t('restoreAction') }}</app-ui-button>
          </div>
        }
        @if (preview(); as plan) {
          <div class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p class="font-semibold">{{ t('restoreReplace') }}</p>
            <p class="mt-1 break-all">{{ selectedGroupName() }} · {{ exportDate(plan.sourceExportedAt) }}</p>
            <ul class="mt-2 list-inside list-disc">
              <li>{{ t('restoreExpenses') }} : {{ plan.expenseCount }}</li>
              <li>{{ t('restoreSettlements') }} : {{ plan.settlementCount }}</li>
              <li>{{ t('restoreImports') }} : {{ plan.importCount }}</li>
              <li>{{ t('restoreComments') }} : {{ plan.commentCount }}</li>
              <li>{{ t('restoreReceipts') }} : {{ plan.receiptCount }}</li>
              <li>{{ t('restorePreferences') }} : {{ plan.preferenceCount }} · {{ t('restoreAbsent') }} : {{ plan.absentPreferenceCount }}</li>
            </ul>
            @if (diff(); as changes) {
              <p class="mt-3 font-semibold">{{ t('restoreChanges') }}</p>
              <p>{{ t('restoreCreate') }} : {{ changes.create }} · {{ t('restoreOverwrite') }} : {{ changes.replace }} · {{ t('restoreDelete') }} : {{ changes.delete }}</p>
              <p class="mt-1">{{ t('restoreChangesNote') }}</p>
            }
            <p class="mt-3">{{ t('restoreConfirmHelp') }}</p>
            <label class="mt-2 block font-medium">{{ t('groupName') }}
              <input appUiControl class="mt-1 w-full" type="text" name="restoreConfirmation"
                [(ngModel)]="confirmation" autocomplete="off" />
            </label>
            <app-ui-button variant="danger" class="ui-form-action mt-3" type="button"
              [disabled]="busy() || !diff() || confirmation !== selectedGroupName() || outcomePending()"
              (click)="restore()">{{ t('restoreAction') }}</app-ui-button>
          </div>
        }
        @if (completedIds().length) {
          <ul class="space-y-1" aria-live="polite">
            @for (id of completedIds(); track id) { <li class="rounded-lg bg-pop-mint-soft p-2 text-sm">{{ groupName(id) }} · {{ t('restoreDone') }}</li> }
          </ul>
        }
        @if (message()) {
          @if (message() === 'restorePreparedUncertain' || message() === 'restorePreparedQuota') {
            <app-ui-button variant="outline" class="ui-form-action" type="button"
              [disabled]="busy()" (click)="restore()">{{ t(message() === 'restorePreparedQuota' ? 'restoreQuotaRetry' : 'restorePreparedRetry') }}</app-ui-button>
          }
          @if (outcomePending()) {
            <app-ui-button variant="outline" class="ui-form-action" type="button" [disabled]="busy()" (click)="checkOutcome()">{{ t('restoreCheckOutcome') }}</app-ui-button>
          }
          @if (message() === 'restoreCleanupPending' || message() === 'restoreCleanupQuota') {
            <div class="ui-form-actions">
              <app-ui-button variant="outline" type="button"
                [disabled]="busy()" (click)="retryCleanup()">{{ t('restoreCleanupRetry') }}</app-ui-button>
            </div>
          }
        }
      </div>
      }
    </section>
  `,
})
export class RestorePanel implements OnChanges, OnDestroy {
  @ViewChild('restoreFileInput') private fileInput?: ElementRef<HTMLInputElement>;
  readonly t = t;
  exportDate(value: string): string { return formatBrowserDateTime(value, BrowserDateTimeFormat.DateTime, locale()) || value; }
  @Input({ required: true }) groups: Group[] = [];
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  @Output() restored = new EventEmitter<void>();

  readonly busy = signal(false);
  readonly uploadGate = signal<'checking' | 'ready' | 'uploading' | 'cleanup' | 'unavailable'>('checking');
  readonly blockedGroupNames = signal('');
  readonly batchBusy = signal(false);
  readonly archiveChoices = signal<readonly BackupGroupChoice[]>([]);
  readonly selectedIds = signal<readonly string[]>([]);
  readonly plans = signal<readonly GroupRestorePlan[]>([]);
  readonly completedIds = signal<readonly string[]>([]);
  readonly preview = signal<RestorePreflightV2 | null>(null);
  readonly diff = signal<RestoreDiffCounts | null>(null);
  readonly message = signal<RestoreFailureMessage | 'restoreDone' | 'restoreCleanupPending' | 'restoreCleanupQuota' | 'restoreStillLocked' | 'restoreOutcomeUnavailable' | null>(null);
  readonly attemptId = signal('');
  groupId = '';
  confirmation = '';
  selectedFile?: File;
  private archive?: Uint8Array;
  private previewGroupId?: string;
  private previewUid?: string;
  private attemptGroupId?: string;
  private preparedAttemptId?: string;
  private commitAttemptId?: string;
  private readonly attemptStore = new RestoreAttemptStore();
  private recoveredUid?: string;
  private gateKey = '';
  private gateGeneration = 0;
  private gateTimer?: ReturnType<typeof setTimeout>;

  ngOnChanges(): void {
    const user = this.user;
    const key = `${user?.uid ?? ''}:${this.workerUrl ?? ''}:${this.ownedGroups().map(group => group.id).sort().join(',')}`;
    if (key !== this.gateKey) {
      this.gateKey = key;
      void this.checkUploadGate();
    }
    if (!user?.emailVerified || !this.workerUrl || !this.groups.length || this.recoveredUid === user.uid) return;
    this.recoveredUid = user.uid;
    const pending = this.attemptStore.find(user.uid, this.groups.map(group => group.id));
    if (!pending) return;
    this.groupId = pending.groupId;
    this.attemptId.set(pending.restoreId);
    this.attemptGroupId = pending.groupId;
    this.message.set('restoreUncertain');
    void this.checkOutcome();
  }

  ngOnDestroy(): void {
    this.gateGeneration++;
    if (this.gateTimer) clearTimeout(this.gateTimer);
  }

  private async checkUploadGate(): Promise<void> {
    const generation = ++this.gateGeneration;
    if (this.gateTimer) clearTimeout(this.gateTimer);
    const groups = this.ownedGroups().filter(group => group.status === 'active');
    const user = this.user;
    if (!user?.emailVerified || !this.workerUrl || !groups.length) return;
    this.uploadGate.set('checking');
    try {
      const service = new ReceiptCleanupService(this.workerUrl);
      const statuses = await Promise.all(groups.map(async group => ({ group, jobs: await service.uploadStatus(user, group.id) })));
      if (generation !== this.gateGeneration) return;
      const blocked = statuses.filter(item => item.jobs.uploading || item.jobs.cleanupPending || item.jobs.more);
      this.blockedGroupNames.set(blocked.map(item => item.group.name).join(', '));
      if (blocked.length) {
        this.selectedFile = undefined;
        this.archiveChoices.set([]);
        this.selectedIds.set([]);
        this.clearPreview();
        this.uploadGate.set(blocked.some(item => item.jobs.cleanupPending || item.jobs.more) ? 'cleanup' : 'uploading');
      } else {
        this.uploadGate.set('ready');
      }
    } catch {
      if (generation !== this.gateGeneration) return;
      this.uploadGate.set('unavailable');
    }
    if (generation === this.gateGeneration && this.uploadGate() !== 'ready') {
      this.gateTimer = setTimeout(() => void this.checkUploadGate(), 15000);
    }
  }

  ownedGroups(): Group[] { return this.groups.filter(group => group.ownerId === this.user?.uid); }
  groupName(id: string): string { return this.groups.find(group => group.id === id)?.name ?? id; }
  canRestoreChoice(choice: BackupGroupChoice): boolean { return choice.restorable && this.ownedGroups().some(group => group.id === choice.groupId && group.status === 'active'); }
  toggleGroup(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedIds.update(ids => checked ? [...ids, id] : ids.filter(value => value !== id));
    this.clearPreview();
  }
  selectedGroupName(): string { return this.groups.find(group => group.id === this.groupId)?.name ?? ''; }
  outcomePending(): boolean { return ['restoreUncertain', 'restoreQuotaUncertain', 'restoreStillLocked', 'restoreOutcomeUnavailable'].includes(this.message() ?? ''); }
  feedbackVariant(): 'error' | 'warning' | 'success' {
    const message = this.message();
    return message === 'restoreDone' ? 'success' : message?.includes('Quota') || message?.includes('Uncertain') || message === 'restoreStillLocked' || message === 'restoreCleanupPending' || message === 'restorePendingUploads' ? 'warning' : 'error';
  }
  clearPreview(): void {
    if (this.outcomePending()) { this.groupId = this.attemptGroupId ?? this.groupId; return; }
    this.preview.set(null);
    this.diff.set(null);
    this.plans.set([]);
    this.archive = undefined;
    this.confirmation = '';
    this.message.set(null);
    this.attemptId.set('');
    this.attemptGroupId = undefined;
    this.preparedAttemptId = undefined;
    this.commitAttemptId = undefined;
  }
  async selectFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.selectedFile = file;
    this.clearPreview();
    this.groupId = '';
    this.archiveChoices.set([]);
    this.selectedIds.set([]);
    this.completedIds.set([]);
    if (!file) return;
    this.busy.set(true);
    let invalid = false;
    try {
      if (file.size > 60_000_000) throw new Error('archive_too_large');
      const choices = await backupGroupChoices(new Uint8Array(await file.arrayBuffer()));
      if (this.selectedFile !== file) return;
      const visible = choices.filter(choice => this.groups.some(group => group.id === choice.groupId));
      if (!visible.some(choice => this.canRestoreChoice(choice))) throw new Error('no_owned_group');
      this.archiveChoices.set(visible);
      this.selectedIds.set(visible.filter(choice => this.canRestoreChoice(choice)).map(choice => choice.groupId));
    } catch {
      if (this.selectedFile === file) { this.message.set('restoreInvalid'); invalid = true; }
    } finally {
      this.busy.set(false);
      if (invalid) setTimeout(() => this.fileInput?.nativeElement.focus(), 0);
    }
  }

  async previewFile(): Promise<void> {
    if (this.selectedIds().length > 1) { await this.previewSelected(); return; }
    this.groupId = this.selectedIds()[0] ?? '';
    const group = this.groups.find(item => item.id === this.groupId);
    const user = this.user;
    const app = this.firebaseApp;
    const file = this.selectedFile;
    if (this.busy() || !group || !user?.emailVerified || user.uid !== group.ownerId || !app || !file || !this.workerUrl) return;
    this.busy.set(true);
    this.clearPreview();
    try {
      if (file.size > 60_000_000) throw new Error('archive_too_large');
      const bytes = await archiveForGroup(new Uint8Array(await file.arrayBuffer()), group.id);
      const backup = await decodeBackupZipV2(bytes);
      const reader = new FirebaseExportReader(app);
      const [root, members] = await Promise.all([reader.read(`groups/${group.id}`), reader.list(`groups/${group.id}/members`)]);
      if (root?.data['status'] !== 'active' || root.data['ownerId'] !== user.uid ||
          !members.some(member => member.id === user.uid && member.data['status'] === 'active' && member.data['role'] === 'owner')) {
        throw new Error('owner_required');
      }
      const plan = await preflightBackupRestoreV2(backup, {
        groupId: group.id, currency: group.currency, ownerId: group.ownerId,
        memberIds: members.map(member => member.id),
        memberStatuses: Object.fromEntries(members.map(member => [member.id, member.data['status']])) as Record<string, 'active' | 'revoked'>,
      });
      const response = await new RestoreService(this.workerUrl).preview(user, group.id, bytes);
      if (!response.ok) throw new Error(await restoreFailure(response, false));
      const changes = await response.json() as RestoreDiffCounts;
      if (![changes.create, changes.replace, changes.delete].every(value => Number.isSafeInteger(value) && value >= 0)) throw new Error('invalid_preview');
      if (this.groupId !== group.id || this.user?.uid !== user.uid || this.selectedFile !== file) throw new Error('selection_changed');
      this.archive = bytes;
      this.previewGroupId = group.id;
      this.previewUid = user.uid;
      this.preview.set(plan);
      this.diff.set(changes);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      this.message.set(message === 'restoreQuota' ? 'restoreQuota' : message === 'restoreUnavailable' ? 'restoreUnavailable' : message === 'restorePendingUploads' ? 'restorePendingUploads' : 'restoreInvalid');
      if (this.message() === 'restoreInvalid') this.fileInput?.nativeElement.focus();
    }
    finally { this.busy.set(false); }
  }

  private async previewSelected(): Promise<void> {
    const ids = [...this.selectedIds()];
    const file = this.selectedFile;
    const userId = this.user?.uid;
    const previews: GroupRestorePlan[] = [];
    this.batchBusy.set(true);
    try {
      for (const id of ids) {
        if (!file || this.selectedFile !== file || this.user?.uid !== userId) return;
        this.selectedIds.set([id]);
        await this.previewFile();
        if (!this.preview() || !this.diff() || !this.archive) return;
        previews.push({ groupId: id, archive: this.archive, preview: this.preview()!, diff: this.diff()! });
      }
      this.preview.set(null);
      this.diff.set(null);
      this.archive = undefined;
      this.confirmation = '';
      this.plans.set(previews);
    } finally {
      this.selectedIds.set(ids);
      this.batchBusy.set(false);
    }
  }

  async restoreSelected(): Promise<void> {
    const selected = [...this.plans()];
    const userId = this.user?.uid;
    if (selected.length < 2 || this.confirmation !== 'RESTAURER' || !userId || this.busy() || this.batchBusy()) return;
    this.completedIds.set([]);
    this.batchBusy.set(true);
    try {
      for (const item of selected) {
        if (this.user?.uid !== userId) return;
        this.groupId = item.groupId;
        this.archive = item.archive;
        this.preview.set(item.preview);
        this.diff.set(item.diff);
        this.previewGroupId = item.groupId;
        this.previewUid = userId;
        this.confirmation = this.groupName(item.groupId);
        await this.restore();
        if (this.message() !== 'restoreDone') {
          this.plans.set([]);
          this.selectedIds.set(selected.filter(plan => !this.completedIds().includes(plan.groupId)).map(plan => plan.groupId));
          return;
        }
        this.completedIds.update(ids => [...ids, item.groupId]);
      }
      this.selectedIds.set([]);
      this.plans.set([]);
      this.message.set('restoreDone');
    } finally {
      this.batchBusy.set(false);
    }
  }

  async restore(): Promise<void> {
    const user = this.user;
    const group = this.groups.find(item => item.id === this.groupId);
    if (this.busy() || this.outcomePending() ||
        !user?.emailVerified || !group || user.uid !== group.ownerId || !this.archive || !this.preview() || !this.diff() ||
        !this.workerUrl || this.confirmation !== group.name || this.previewGroupId !== group.id || this.previewUid !== user.uid) return;
    const archive = this.archive;
    const retryPrepared = (this.message() === 'restorePreparedUncertain' || this.message() === 'restorePreparedQuota') &&
      this.preview()?.receiptCount && this.preview()!.receiptCount > 25;
    let commitSubmitted = false;
    this.busy.set(true);
    this.message.set(null);
    const restoreId = retryPrepared && this.attemptId() ? this.attemptId() : crypto.randomUUID();
    this.attemptId.set(restoreId);
    this.attemptGroupId = group.id;
    try {
      const service = new RestoreService(this.workerUrl);
      const token = await user.getIdToken();
      const sendZip = (step: 'restore' | 'prepare' | 'commit'): Promise<Response> =>
        service.postArchive(token, group.id, restoreId, step, archive);
      const contents = await decodeBackupZipV2(archive);
      let response: Response;
      if (contents.receipts.length > 25) {
        if (this.preparedAttemptId !== restoreId && this.commitAttemptId !== restoreId) {
          const prepared = await sendZip('prepare');
          if (prepared.status !== 201) throw new Error(await restoreFailure(prepared, true));
          this.preparedAttemptId = restoreId;
        }
        if (this.commitAttemptId !== restoreId) {
          for (const [index, receipt] of contents.receipts.entries()) {
            const staged = await service.stageReceipt(token, group.id, restoreId, index, receipt.contentType, receipt.bytes);
            if (!staged.ok) throw new Error(await restoreFailure(staged, true));
          }
          this.commitAttemptId = restoreId;
        }
        commitSubmitted = true;
        this.attemptStore.remember(user.uid, group.id, restoreId);
        response = await sendZip('commit');
      } else {
        commitSubmitted = true;
        this.attemptStore.remember(user.uid, group.id, restoreId);
        response = await sendZip('restore');
      }
      if (response.status === 200 || response.status === 202) {
        if (response.status === 200) this.attemptStore.forget(user.uid, group.id, restoreId);
        this.clearPreview();
        this.attemptId.set(restoreId);
        this.attemptGroupId = group.id;
        this.message.set(response.status === 202 ? 'restoreCleanupPending' : 'restoreDone');
        this.restored.emit();
      } else {
        const body = await response.clone().json().catch(() => null) as { error?: string } | null;
        if (body?.error === 'receipts_not_staged') {
          this.commitAttemptId = undefined;
          this.attemptStore.forget(user.uid, group.id, restoreId);
        }
        this.message.set(body?.error === 'receipts_not_staged' ? 'restorePreparedUncertain' :
          await restoreFailure(response, contents.receipts.length > 25, true));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      this.message.set(commitSubmitted || message === 'restoreUncertain' ? 'restoreUncertain' :
        message === 'restorePreparedQuota' ? 'restorePreparedQuota' :
        this.preview()?.receiptCount && this.preview()!.receiptCount > 25 ? 'restorePreparedUncertain' : 'restoreUncertain');
    }
    finally { this.busy.set(false); }
  }

  async checkOutcome(): Promise<void> {
    const user = this.user;
    const restoreId = this.attemptId();
    const groupId = this.attemptGroupId;
    if (this.busy() || !this.outcomePending() || !user?.emailVerified || !groupId || !restoreId ||
        this.groupId !== groupId || !this.workerUrl) return;
    this.busy.set(true);
    try {
      const token = await user.getIdToken();
      const service = new RestoreService(this.workerUrl);
      const response = await service.outcome(token, groupId, restoreId);
      if (this.user?.uid !== user.uid || this.groupId !== groupId || this.attemptId() !== restoreId) return;
      if (response.ok) {
        const result = await response.json() as { restoreId?: string; outcome?: string };
        if (result.restoreId !== restoreId) throw new Error('restore_id_mismatch');
        if (result.outcome === 'committed') {
          const current = await service.current(token, groupId);
          if (!current.ok) throw new Error('restore_state_unavailable');
          const state = await current.json() as { status?: string; restoreId?: string };
          if (this.user?.uid !== user.uid || this.groupId !== groupId || this.attemptId() !== restoreId) return;
          if (state.status === 'cleanup_pending' && state.restoreId === restoreId) this.message.set('restoreCleanupPending');
          else if (state.status === 'active') {
            this.attemptStore.forget(user.uid, groupId, restoreId);
            this.message.set(null);
            this.clearPreview();
            this.message.set('restoreDone');
            this.restored.emit();
          } else this.message.set('restoreOutcomeUnavailable');
        } else this.message.set(result.outcome === 'locked' ? 'restoreStillLocked' : 'restoreOutcomeUnavailable');
      } else this.message.set('restoreOutcomeUnavailable');
    } catch {
      if (this.user?.uid === user.uid && this.groupId === groupId && this.attemptId() === restoreId)
        this.message.set('restoreOutcomeUnavailable');
    }
    finally { this.busy.set(false); }
  }

  async retryCleanup(): Promise<void> {
    const user = this.user;
    const restoreId = this.attemptId();
    const groupId = this.attemptGroupId;
    if (this.busy() || !user?.emailVerified || !groupId || !restoreId || !this.workerUrl ||
        (this.message() !== 'restoreCleanupPending' && this.message() !== 'restoreCleanupQuota')) return;
    this.busy.set(true);
    try {
      const service = new RestoreService(this.workerUrl);
      const token = await user.getIdToken();
      for (let index = 0; index < 50; index++) {
        const response = await service.cleanup(token, groupId, restoreId);
        if (response.status === 204) { this.attemptStore.forget(user.uid, groupId, restoreId); this.message.set('restoreDone'); return; }
        if (response.status !== 202) {
          const failure = await restoreFailure(response, false);
          if (failure === 'restoreQuota') { this.message.set('restoreCleanupQuota'); return; }
          throw new Error('cleanup_failed');
        }
      }
      this.message.set('restoreCleanupPending');
    } catch { this.message.set('restoreCleanupPending'); }
    finally { this.busy.set(false); }
  }
}
