import { UiControlDirective } from '../../shared/components/ui-field/ui-control.directive';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { CommentService, type ExpenseComment } from '../../core/firebase/comment-service';
import { locale } from '../../shared/utils/i18n';
import { expenseMessage, expenseText } from './expense-text';
import { publishThenRefresh } from './publish-refresh';

@Component({
  selector: 'app-comment-panel',
  imports: [UiControlDirective, UiAlert, UiButton, FormsModule],
  templateUrl: './comment-panel.html',
})
export class CommentPanel implements OnChanges, OnDestroy {
  @Input() readOnly = false;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  @Input({ required: true }) user?: User;
  @Input({ required: true }) groupId = '';
  @Input({ required: true }) expenseId = '';
  @Input() memberNames: Readonly<Record<string, string>> = {};
  @Output() readonly changed = new EventEmitter<void>();
  readonly entries = signal<ExpenseComment[]>([]);
  readonly hasMore = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly text = expenseText;
  readonly displayMessage = expenseMessage;
  draft = '';
  private service?: CommentService;
  private last?: QueryDocumentSnapshot<DocumentData>;
  private pendingKey?: string;
  private pendingText?: string;
  private contextVersion = 0;
  private requestVersion = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp && this.workerUrl) this.service = new CommentService(this.firebaseApp, this.workerUrl);
    if (changes['groupId'] || changes['expenseId'] || changes['user'] || (changes['readOnly'] && this.readOnly)) {
      this.contextVersion++;
      this.requestVersion++;
      this.draft = '';
      this.pendingKey = undefined;
      this.pendingText = undefined;
      this.busy.set(false);
      void this.refresh();
    }
  }
  ngOnDestroy(): void { this.contextVersion++; this.requestVersion++; }
  date(entry: ExpenseComment): string { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(entry.createdAt.toDate()); }
  authorLabel(userId: string): string { return userId === this.user?.uid ? this.text('me') : this.memberNames[userId] || this.text('otherMember'); }
  async refresh(): Promise<void> { this.requestVersion++; this.busy.set(false); this.entries.set([]); this.last = undefined; this.hasMore.set(false); this.message.set(''); await this.loadMore(); }
  async loadMore(): Promise<void> {
    if (!this.service || !this.groupId || !this.expenseId || this.busy()) return;
    const version = ++this.requestVersion;
    const context = this.contextVersion;
    const service = this.service;
    const groupId = this.groupId;
    const expenseId = this.expenseId;
    const cursor = this.last;
    this.busy.set(true);
    try {
      const page = await service.history(groupId, expenseId, cursor);
      if (version !== this.requestVersion || context !== this.contextVersion) return;
      this.entries.update(entries => [...entries, ...page.entries]); this.last = page.last; this.hasMore.set(page.hasMore);
    } catch { if (version === this.requestVersion && context === this.contextVersion) this.message.set('commentsUnavailable'); }
    finally { if (version === this.requestVersion && context === this.contextVersion) this.busy.set(false); }
  }
  async save(): Promise<void> {
    if (!this.service || !this.user || !this.draft.trim() || this.busy() || this.readOnly) return;
    const text = this.draft.trim();
    if (text.length > 1000) { this.message.set('commentTooLong'); return; }
    if (this.pendingText !== text) this.pendingKey = undefined;
    const idempotencyKey = this.pendingKey ?? crypto.randomUUID();
    this.pendingKey = idempotencyKey; this.pendingText = text;
    const context = this.contextVersion;
    const service = this.service;
    const user = this.user;
    const groupId = this.groupId;
    const expenseId = this.expenseId;
    this.busy.set(true);
    try {
      const result = await publishThenRefresh(
        () => service.create(user, groupId, expenseId, text, idempotencyKey),
        () => service.history(groupId, expenseId),
      );
      if (context !== this.contextVersion) return;
      this.pendingKey = undefined; this.pendingText = undefined; this.draft = '';
      this.message.set(result.refreshed ? 'commentPublished' : 'commentPublishedRefreshFailed'); this.changed.emit();
      if (result.refreshed) {
        const page = result.value;
        this.entries.set(page.entries); this.last = page.last; this.hasMore.set(page.hasMore);
      }
    } catch (error) { if (context === this.contextVersion) this.message.set(error instanceof TypeError ? 'commentFailed' : error instanceof Error ? error.message : 'commentFailed'); }
    finally { if (context === this.contextVersion) this.busy.set(false); }
  }
}
