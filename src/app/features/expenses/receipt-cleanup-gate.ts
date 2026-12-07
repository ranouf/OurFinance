import { Component, Input, OnChanges, signal } from '@angular/core';
import type { User } from 'firebase/auth';
import type { Group } from '../../core/firebase/group-model';
import { ReceiptCleanupService } from '../../core/firebase/receipt-cleanup-service';
import { UiProgressBar } from '../../shared/components/ui-progress-bar/ui-progress-bar';
import { expenseText } from './expense-text';

/** Checks durable private-file cleanup markers once the owner's groups become available. */
@Component({
  selector: 'app-receipt-cleanup-gate',
  imports: [UiProgressBar],
  templateUrl: './receipt-cleanup-gate.html',
})
export class ReceiptCleanupGate implements OnChanges {
  @Input({ required: true }) groups: Group[] = [];
  @Input({ required: true }) groupsBusy = true;
  @Input({ required: true }) user?: User;
  @Input({ required: true }) workerUrl?: string;
  readonly Math = Math;
  readonly text = expenseText;
  readonly visible = signal(false);
  readonly failed = signal(false);
  readonly cleaned = signal(0);
  readonly pending = signal(0);
  readonly currentGroup = signal('');
  private checkedUser = '';
  private runId = 0;

  ngOnChanges(): void {
    const user = this.user;
    if (!user?.emailVerified) {
      this.runId++;
      this.checkedUser = '';
      this.visible.set(false);
      return;
    }
    if (!this.workerUrl || this.groupsBusy) return;
    if (this.checkedUser === user.uid) return;
    this.checkedUser = user.uid;
    void this.check();
  }

  async retry(): Promise<void> { await this.check(); }

  private async check(): Promise<void> {
    const user = this.user;
    const workerUrl = this.workerUrl;
    if (!user || !workerUrl) return;
    const runId = ++this.runId;
    const service = new ReceiptCleanupService(workerUrl);
    const owned = this.groups.filter(group => group.ownerId === user.uid && group.status === 'active');
    this.failed.set(false);
    this.cleaned.set(0);
    this.pending.set(0);
    try {
      const pendingGroups: { group: Group; count: number }[] = [];
      for (const group of owned) {
        const count = await service.pending(user, group.id);
        if (runId !== this.runId || this.user?.uid !== user.uid) return;
        if (count) pendingGroups.push({ group, count });
      }
      if (!pendingGroups.length) { this.visible.set(false); return; }
      this.pending.set(pendingGroups.reduce((total, item) => total + item.count, 0));
      this.visible.set(true);
      for (const { group } of pendingGroups) {
        this.currentGroup.set(group.name);
        // The Worker deletes at most eight journals per request. Progress comes from its real counts.
        for (let attempt = 0; attempt < 20; attempt++) {
          const result = await service.run(user, group.id);
          if (runId !== this.runId || this.user?.uid !== user.uid) return;
          this.cleaned.update(count => count + result.cleaned);
          this.pending.set(Math.max(0, this.pending() - result.cleaned));
          if (result.pending === 0) break;
          if (attempt === 19 || result.cleaned === 0) { this.failed.set(true); return; }
        }
      }
      this.pending.set(0);
      this.visible.set(false);
    } catch {
      if (this.visible()) this.failed.set(true);
      // A status endpoint failure cannot establish that files are pending; keep the site usable.
    }
  }
}
