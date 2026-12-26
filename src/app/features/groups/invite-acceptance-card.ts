import { LucideDynamicIcon } from '@lucide/angular';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, signal } from '@angular/core';
import type { User } from 'firebase/auth';
import { QrInvitationService, type QrInvitePreview, QrInviteRequestError } from '../../core/firebase/qr-invitation-service';
import { language, locale } from '../../shared/utils/i18n';
import { qrInvitationText } from './qr-invitation-text';

type InviteErrorKey = 'inviteFailed' | 'alreadyMember' | 'memberRevoked' | 'wrongAccount' | 'inviteExpired' | 'codeRateLimited' | 'joinOffline' | 'joinSignedOut' | 'joinUnavailable';

@Component({
  selector: 'app-invite-acceptance-card', imports: [LucideDynamicIcon, UiButton, UiAlert],
  template: `
    <section class="md:rounded-3xl md:border md:border-pop-border md:bg-white md:p-8 md:shadow-pop-card" [attr.aria-label]="text().received">
      <span class="hidden size-14 items-center justify-center rounded-2xl bg-pop-lavender text-pop-primary-dark md:flex" aria-hidden="true"><svg lucideIcon="mail" [size]="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg></span>
      <p class="font-extrabold text-pop-primary-dark md:mt-4 md:text-pop-primary">{{ text().received }}</p>
      @if (busy()) { <app-ui-alert variant="info" class="mt-4 block">{{ text().loading }}</app-ui-alert> }
      @if (preview(); as group) {
        <h2 class="mt-4 break-words text-3xl font-black text-pop-text">{{ group.groupName }}</h2>
        <p class="mt-2 text-sm text-pop-muted">{{ text().singleUse }}</p>
        <dl class="mt-5 divide-y divide-pop-border rounded-2xl border border-pop-border bg-white px-4 text-sm">
          <div class="flex justify-between gap-3 py-3"><dt>{{ text().currency }}</dt><dd class="text-right font-bold">{{ group.currency }}</dd></div>
          @if (user.email) { <div class="flex justify-between gap-3 py-3"><dt>{{ text().joinAs }}</dt><dd class="break-all text-right font-bold">{{ user.email }}</dd></div> }
          <div class="flex justify-between gap-3 py-3"><dt>{{ text().expires }}</dt><dd class="text-right font-bold">{{ formatDate(group.expiresAt) }}</dd></div>
        </dl>
      } @else if (!busy()) {
        <app-ui-alert variant="error" class="mt-4 block">{{ text()[errorKey()] }}</app-ui-alert>
      }
      <div class="mt-5 grid gap-3">
        @if (preview()) { <app-ui-button variant="primary" [block]="true" type="button" [disabled]="busy() || accepting() || done()" (click)="accept()">{{ text().join }}</app-ui-button> }
        @else if (!busy() && !unusable()) { <app-ui-button variant="outline" [block]="true" type="button" (click)="load()">{{ text().retry }}</app-ui-button> }
        <app-ui-button variant="secondary" [block]="true" type="button" [disabled]="accepting()" (click)="changeAccount.emit()">{{ text().changeAccount }}</app-ui-button>
        <app-ui-button variant="soft" [block]="true" type="button" [disabled]="accepting()" (click)="declined.emit()">{{ text().decline }}</app-ui-button>
      </div>
      @if (message()) { <app-ui-alert [variant]="messageKey() === 'done' ? 'success' : 'info'" class="mt-3 block">{{ message() }}</app-ui-alert> }
    </section>
  `,
})
export class InviteAcceptanceCard implements OnChanges {
  @Input({ required: true }) user!: User;
  @Input({ required: true }) workerUrl = '';
  @Input({ required: true }) token = '';
  @Output() readonly joined = new EventEmitter<{ groupId: string; token: string; uid: string }>();
  @Output() readonly declined = new EventEmitter<void>();
  @Output() readonly changeAccount = new EventEmitter<void>();
  @Output() readonly invalidated = new EventEmitter<'inviteExpired' | 'inviteFailed'>();
  readonly text = computed(() => qrInvitationText[language()]);
  readonly preview = signal<QrInvitePreview | null>(null);
  readonly errorKey = signal<InviteErrorKey>('inviteFailed');
  readonly unusable = signal(false);
  readonly busy = signal(false);
  readonly accepting = signal(false);
  private requestVersion = 0;
  private readonly messageKey = signal<'inviteFailed' | 'joining' | 'done' | null>(null);
  /** L'invitation est consommée : un second appui échouerait malgré l'adhésion. */
  readonly done = computed(() => this.messageKey() === 'done');
  readonly message = computed(() => this.messageKey() ? this.text()[this.messageKey()!] : '');

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['token'] || changes['user'] || changes['workerUrl']) {
      ++this.requestVersion;
      this.preview.set(null);
      if (this.token && this.workerUrl && this.user) void this.load();
      else { this.busy.set(false); this.messageKey.set(null); }
    }
  }
  formatDate(value: string): string { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
  async load(): Promise<void> {
    const version = ++this.requestVersion;
    const token = this.token;
    const user = this.user;
    this.busy.set(true); this.messageKey.set(null); this.unusable.set(false);
    try { const preview = await new QrInvitationService(this.workerUrl).preview(user, token); if (version === this.requestVersion) this.preview.set(preview); }
    catch (error) { if (version === this.requestVersion) { this.preview.set(null); this.errorKey.set(this.keyFor(error)); this.clearUnusableToken(error); } }
    finally { if (version === this.requestVersion) this.busy.set(false); }
  }
  async accept(): Promise<void> {
    if (this.busy() || this.accepting() || this.done() || !this.preview()) return;
    const version = ++this.requestVersion;
    const token = this.token;
    const user = this.user;
    this.busy.set(true); this.accepting.set(true); this.messageKey.set('joining');
    try {
      const result = await new QrInvitationService(this.workerUrl).accept(user, token);
      if (version === this.requestVersion) this.messageKey.set('done');
      this.joined.emit({ groupId: result.groupId, token, uid: user.uid });
    } catch (error) { if (version === this.requestVersion) { this.messageKey.set(null); this.errorKey.set(this.keyFor(error)); this.preview.set(null); this.clearUnusableToken(error); } }
    finally { this.accepting.set(false); if (version === this.requestVersion) this.busy.set(false); }
  }

  private keyFor(error: unknown): InviteErrorKey {
    if ((error as { code?: unknown } | null)?.code === 'auth/network-request-failed') return 'joinOffline';
    if (!(error instanceof QrInviteRequestError)) return 'inviteFailed';
    if (error.code === 'network_unavailable') return 'joinOffline';
    if (error.code === 'member_revoked') return 'memberRevoked';
    if (error.code === 'already_member') return 'alreadyMember';
    if (error.code === 'email_mismatch') return 'wrongAccount';
    if (error.code === 'invitation_expired') return 'inviteExpired';
    if (error.code === 'code_rate_limited') return 'codeRateLimited';
    if (error.status === 401) return 'joinSignedOut';
    if (error.status === 429 || error.status >= 500) return 'joinUnavailable';
    return 'inviteFailed';
  }

  private clearUnusableToken(error: unknown): void {
    if (error instanceof QrInviteRequestError && error.code === 'member_revoked') this.unusable.set(true);
    if (error instanceof QrInviteRequestError &&
        (error.code === 'invitation_expired' || (error.status === 403 && error.code === 'invitation_unavailable'))) {
      this.unusable.set(true);
      this.invalidated.emit(this.errorKey() === 'inviteExpired' ? 'inviteExpired' : 'inviteFailed');
    }
  }
}
