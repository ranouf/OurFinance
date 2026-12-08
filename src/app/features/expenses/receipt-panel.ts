import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiProgressBar } from '../../shared/components/ui-progress-bar/ui-progress-bar';
import { Component, Input, OnChanges, OnDestroy, SimpleChanges, signal } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { type Receipt, ReceiptService } from '../../core/firebase/receipt-service';
import { expenseMessage, expenseText } from './expense-text';
import { publishThenRefresh } from './publish-refresh';

@Component({
  selector: 'app-receipt-panel', imports: [UiButton, UiAlert, UiProgressBar],
  templateUrl: './receipt-panel.html',
})
export class ReceiptPanel implements OnChanges, OnDestroy {
  @Input() readOnly = false;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  @Input({ required: true }) user?: User;
  @Input({ required: true }) groupId = '';
  @Input({ required: true }) expenseId = '';
  @Input({ required: true }) groupOwnerId = '';
  readonly receipts = signal<Receipt[]>([]);
  readonly busy = signal(false);
  readonly uploading = signal(false);
  readonly message = signal('');
  readonly imageUrl = signal('');
  readonly pendingUrl = signal('');
  private pendingFile?: File;
  readonly text = expenseText;
  readonly displayMessage = expenseMessage;
  private service?: ReceiptService;
  private contextVersion = 0;
  private pendingUploadBaseline?: Set<string>;
  uploadCheckPending(): boolean { return this.pendingUploadBaseline !== undefined; }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp && this.workerUrl) this.service = new ReceiptService(this.firebaseApp, this.workerUrl);
    if (changes['readOnly'] && this.readOnly) { this.contextVersion++; this.closeImage(); this.clearPending(); this.busy.set(false); this.uploading.set(false); }
    if (changes['groupId'] || changes['expenseId'] || changes['user']) { this.contextVersion++; this.closeImage(); this.clearPending(); this.receipts.set([]); this.busy.set(false); this.uploading.set(false); void this.refresh(); }
  }
  ngOnDestroy(): void { this.contextVersion++; this.closeImage(); this.clearPending(); }
  closeImage(): void { if (this.imageUrl()) URL.revokeObjectURL(this.imageUrl()); this.imageUrl.set(''); }
  clearPending(): void { if (this.pendingUrl()) URL.revokeObjectURL(this.pendingUrl()); this.pendingUrl.set(''); this.pendingFile = undefined; this.pendingUploadBaseline = undefined; }

  async refresh(): Promise<void> {
    if (!this.service || !this.groupId || !this.expenseId) return;
    const version = this.contextVersion;
    this.busy.set(true);
    try {
      const receipts = await this.service.list(this.groupId, this.expenseId);
      if (version !== this.contextVersion) return;
      this.receipts.set(receipts);
      if (this.pendingUploadBaseline) {
        if (receipts.some(receipt => !this.pendingUploadBaseline?.has(receipt.id))) {
          this.clearPending();
          this.message.set('receiptPossiblyAdded');
        } else {
          this.pendingUploadBaseline = undefined;
          this.message.set('receiptRetryAfterCheck');
        }
      } else this.message.set('');
    } catch { if (version === this.contextVersion) this.message.set(this.pendingUploadBaseline ? 'receiptCheckUnavailable' : 'receiptsUnavailable'); }
    finally { if (version === this.contextVersion) this.busy.set(false); }
  }

  selectFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.readOnly || this.busy()) return;
    this.clearPending();
    if (!['image/png', 'image/jpeg'].includes(file.type)) { this.message.set('receiptInvalidType'); return; }
    if (file.size > 2_000_000) { this.message.set('receiptTooLarge'); return; }
    this.pendingFile = file;
    this.pendingUrl.set(URL.createObjectURL(file));
    this.message.set('');
  }

  async upload(): Promise<void> {
    const file = this.pendingFile;
    if (!file || !this.service || !this.user || this.readOnly || this.busy() || this.pendingUploadBaseline) return;
    const version = this.contextVersion;
    const groupId = this.groupId;
    const expenseId = this.expenseId;
    const user = this.user;
    const service = this.service;
    const knownIds = new Set(this.receipts().map(receipt => receipt.id));
    this.busy.set(true);
    this.uploading.set(true);
    try {
      const result = await publishThenRefresh(
        () => service.upload(user, groupId, expenseId, file),
        () => service.list(groupId, expenseId),
      );
      if (version !== this.contextVersion) return;
      this.message.set(result.refreshed ? 'receiptAdded' : 'receiptAddedRefreshFailed');
      if (result.refreshed) this.receipts.set(result.value);
      this.clearPending();
    }
    catch (error) {
      if (version !== this.contextVersion) return;
      if (error instanceof TypeError) {
        this.pendingUploadBaseline = knownIds;
        await this.refresh();
      } else this.message.set(error instanceof Error ? error.message : 'receiptAddFailed');
    }
    finally { if (version === this.contextVersion) { this.busy.set(false); this.uploading.set(false); } }
  }

  async view(receipt: Receipt): Promise<void> {
    if (!this.service || !this.user || this.busy()) return;
    const version = this.contextVersion;
    const groupId = this.groupId;
    const expenseId = this.expenseId;
    const user = this.user;
    const service = this.service;
    this.busy.set(true);
    try { const image = await service.read(user, groupId, expenseId, receipt.id); if (version !== this.contextVersion) return; this.closeImage(); this.imageUrl.set(URL.createObjectURL(image)); this.message.set(''); }
    catch (error) { if (version === this.contextVersion) this.message.set(error instanceof TypeError ? 'receiptReadFailed' : error instanceof Error ? error.message : 'receiptReadFailed'); }
    finally { if (version === this.contextVersion) this.busy.set(false); }
  }

  async remove(receipt: Receipt): Promise<void> {
    if (!this.service || !this.user || this.readOnly || this.busy()) return;
    const version = this.contextVersion;
    const groupId = this.groupId;
    const expenseId = this.expenseId;
    const user = this.user;
    const service = this.service;
    this.busy.set(true);
    try { await service.remove(user, groupId, expenseId, receipt.id); if (version !== this.contextVersion) return; this.closeImage(); this.receipts.set(this.receipts().filter(item => item.id !== receipt.id)); this.message.set('receiptRemoved'); }
    catch (error) { if (version === this.contextVersion) this.message.set(error instanceof TypeError ? 'receiptRemoveFailed' : error instanceof Error ? error.message : 'receiptRemoveFailed'); }
    finally { if (version === this.contextVersion) this.busy.set(false); }
  }
}
