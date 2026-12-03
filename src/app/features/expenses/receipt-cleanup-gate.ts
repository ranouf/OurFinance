import { Component, Input, OnChanges, signal } from '@angular/core';
import type { User } from 'firebase/auth';
import type { Group } from '../../core/firebase/group-model';
import { ReceiptCleanupService } from '../../core/firebase/receipt-cleanup-service';
import { expenseText } from './expense-text';

/** Checks durable private-upload journals once the owner's groups become available. */
@Component({
  selector: 'app-receipt-cleanup-gate',
  template: `
    @if (visible()) {
      <div class="fixed inset-0 z-[100] flex items-center justify-center bg-pop-lavender p-5" role="dialog" aria-modal="true" [attr.aria-label]="text('receiptCleanupGateTitle')">
        <main class="w-full max-w-lg rounded-3xl border border-pop-border bg-white p-6 text-pop-text shadow-xl">
          <img src="/illustrations/ourfinance-mark.svg" width="48" height="48" alt="" />
          <h1 class="mt-4 text-2xl font-black">{{ text('receiptCleanupGateTitle') }}</h1>
          <p class="mt-2 text-pop-muted">{{ text('receiptCleanupGateIntro') }}</p>
          <p class="mt-5 font-bold" aria-live="polite">{{ currentGroup() }} · {{ text('receiptCleanupCount') }} : {{ cleaned() }} · {{ text('receiptCleanupLeft') }} : {{ pending() }}</p>
          <progress class="mt-3 h-3 w-full accent-pop-primary" [value]="cleaned()" [max]="Math.max(1, cleaned() + pending())" [attr.aria-label]="text('receiptCleanupGateProgress')"></progress>
          @if (failed()) {
            <p class="mt-3 text-sm text-red-700" role="alert">{{ text('receiptCleanupPending') }}</p>
            <button type="button" class="mt-4 min-h-11 rounded-xl bg-pop-primary px-5 font-bold text-white" (click)="retry()">{{ text('receiptCleanupAction') }}</button>
          }
        </main>
      </div>
    }
  `,
  styles: [`progress { appearance: none; overflow: hidden; border-radius: 999px; background: #eee9ff; }
    progress::-webkit-progress-bar { background: #eee9ff; border-radius: 999px; }
    progress::-webkit-progress-value { background: #6651ed; border-radius: 999px; }
    progress::-moz-progress-bar { background: #6651ed; border-radius: 999px; }`],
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
