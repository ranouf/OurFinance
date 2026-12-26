import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent } from '../../shared/components/dropdown/dropdown.component';
import { groupDropdownOptions } from '../../shared/components/dropdown/dropdown-options';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, Input, OnChanges, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { User } from 'firebase/auth';
import type { Group } from '../../core/firebase/group-model';
import { QrInvitationService, type QrInviteCreated, type QrInviteEntry } from '../../core/firebase/qr-invitation-service';
import { InviteQrCode } from '../../shared/components/invite-qr-code/invite-qr-code';
import { codeInviteUrl } from '../../core/firebase/pending-invite';
import { language, locale } from '../../shared/utils/i18n';
import { canRetryInvitation, invitationCreateErrorKey, isInvitationCreateError } from './qr-invitation-error';
import { qrInvitationText } from './qr-invitation-text';

@Component({
  selector: 'app-qr-invitation-panel',
  imports: [FieldComponent, DropdownComponent, UiAlert, UiButton, FormsModule, InviteQrCode],
  template: `
    <section [class]="dialogContent || autoCreate ? 'mt-3' : 'mt-6 rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card sm:p-7'" [attr.aria-label]="text().heading">
      @if (!dialogContent && !autoCreate) { <h2 class="text-xl font-extrabold text-pop-text">{{ text().heading }}</h2> }
      <p class="mt-2 text-sm text-pop-muted">{{ dialogContent ? text().compactIntro : text().intro }}</p>
      @if (ownedGroups().length) {
        <form [class]="dialogContent || autoCreate ? 'mt-5 grid grid-cols-1 gap-3' : 'mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2'" (ngSubmit)="!dialogContent && !autoCreate && create()">
          <app-field controlId="qrGroup" [label]="text().group"><app-dropdown controlId="qrGroup" [options]="groupDropdownOptions(ownedGroups(), text().choose, true)" name="qrGroup" [(ngModel)]="selectedGroupId" required (ngModelChange)="onGroupChanged()" /></app-field>
          @if (!dialogContent) { <p class="self-end text-sm text-pop-muted">{{ text().openWarning }}</p> }
          @if (!dialogContent && !autoCreate) { <app-ui-button variant="primary" class="sm:w-fit" type="submit" [disabled]="busy() || !selectedGroupId">{{ text().create }}</app-ui-button> }
          @if (createFailed()) {
            <app-ui-alert variant="error" class="sm:col-span-2">{{ message() }}</app-ui-alert>
            @if ((dialogContent || autoCreate) && canRetry()) { <app-ui-button variant="outline" class="w-fit" type="button" [disabled]="busy()" (click)="create()">{{ text().retry }}</app-ui-button> }
          }
        </form>
        @if (created(); as invite) {
          <div class="mt-5 rounded-2xl bg-pop-lavender p-4 text-pop-text" role="status">
            @if (dialogContent) {
              <div class="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] items-center gap-3">
                <app-invite-qr-code class="block min-w-0" [compact]="true" [showCopy]="false" [link]="invite.link" [label]="text().qrLabel" [copyLabel]="text().copy" shareLabel="" [copiedLabel]="text().copied" [failedLabel]="text().copyFailed" />
                <div class="min-w-0"><p class="text-sm text-pop-muted">{{ text().shortCode }}</p><strong class="block break-all font-mono text-lg font-black tracking-wider sm:text-2xl" data-testid="invitation-short-code">{{ invite.code }}</strong><p class="mt-2 text-xs text-pop-muted">{{ text().singleUse }}</p></div>
              </div>
              <p class="mt-3 text-xs text-pop-muted">{{ text().expires }} : {{ formatDate(invite.expiresAt) }}</p>
              <button class="mt-4 min-h-12 w-full rounded-pop-control bg-pop-primary px-4 py-2 text-base font-extrabold text-white" type="button" (click)="shareCode(invite.code)">{{ text().share }}</button>
            } @else {
              <p class="text-sm font-bold">{{ text().created }}</p>
              <p class="mt-1 text-sm">{{ text().expires }} : {{ formatDate(invite.expiresAt) }}</p>
              <app-invite-qr-code class="mt-4 block" [link]="invite.link" [label]="text().qrLabel" [copyLabel]="text().copy" shareLabel="" [copiedLabel]="text().copied" [failedLabel]="text().copyFailed" />
              <div class="mt-4 text-center"><p class="text-sm font-bold">{{ text().shortCode }}</p><div class="mt-2 flex items-center justify-center gap-2"><strong class="rounded-xl bg-white px-3 py-2 font-mono text-lg tracking-[0.12em]" data-testid="invitation-short-code">{{ invite.code }}</strong><button class="min-h-11 rounded-xl bg-pop-primary px-3 py-2 font-bold text-white" type="button" (click)="shareCode(invite.code)">{{ text().share }}</button></div></div>
            }
            @if (shareMessage()) { <p class="mt-2 text-center text-sm" role="status">{{ shareMessage() }}</p> }
            @if (!dialogContent && !autoCreate) { <app-ui-button variant="outline" class="mt-3" type="button" (click)="created.set(null)">{{ text().close }}</app-ui-button> }
          </div>
        }
        @if (selectedGroupId && !dialogContent && !autoCreate) {
          <div class="mt-6 border-t border-pop-border pt-4">
            <h3 class="font-extrabold">{{ text().current }}</h3>
            @if (loading()) { <app-ui-alert variant="info" class="mt-2">{{ text().loading }}</app-ui-alert> }
            @if (listError()) { <app-ui-alert variant="error" class="mt-2">{{ text().listFailed }}</app-ui-alert> }
            <ul class="mt-3 space-y-2">
              @for (entry of entries(); track entry.invitationId) {
                <li class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pop-background p-3 text-sm">
                  <span class="min-w-0 break-words">{{ status(entry.status) }} · {{ formatDate(entry.expiresAt) }} @if (entry.targetEmail) { · {{ entry.targetEmail }} }</span>
                  @if (entry.status === 'active') { <app-ui-button variant="outline"  type="button" [disabled]="busy()" (click)="revoke(entry.invitationId)">{{ text().revoke }}</app-ui-button> }
                </li>
              }
            </ul>
            @if (nextPageToken()) { <app-ui-button variant="secondary" class="mt-3" type="button" [disabled]="loading()" (click)="loadMore()">{{ text().more }}</app-ui-button> }
          </div>
        }
      }
      @if (message() && !createFailed()) { <app-ui-alert [variant]="messageKey() === 'revokedDone' ? 'success' : 'error'" class="mt-3">{{ message() }}</app-ui-alert> }
    </section>
  `,
})
export class QrInvitationPanel implements OnChanges {
  readonly groupDropdownOptions = groupDropdownOptions;
  @Input({ required: true }) groups: Group[] = [];
  @Input({ required: true }) user?: User;
  @Input({ required: true }) workerUrl = '';
  @Input() preferredGroupId = '';
  @Input() dialogContent = false;
  @Input() autoCreate = false;
  readonly text = computed(() => qrInvitationText[language()]);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly listError = signal(false);
  readonly created = signal<QrInviteCreated | null>(null);
  readonly entries = signal<QrInviteEntry[]>([]);
  readonly nextPageToken = signal<string | null>(null);
  protected readonly messageKey = signal<keyof typeof qrInvitationText.fr | null>(null);
  readonly message = computed(() => this.messageKey() ? this.text()[this.messageKey()!] : '');
  readonly createFailed = computed(() => isInvitationCreateError(this.messageKey()));
  readonly canRetry = computed(() => canRetryInvitation(this.messageKey()));
  selectedGroupId = '';
  private pendingGroupCreate = false;
  readonly shareMessage = signal('');

  ngOnChanges(): void {
    if (this.preferredGroupId && this.ownedGroups().some(group => group.id === this.preferredGroupId) && this.selectedGroupId !== this.preferredGroupId) {
      this.selectedGroupId = this.preferredGroupId;
      this.onGroupChanged();
    }
  }

  private service(): QrInvitationService { return new QrInvitationService(this.workerUrl); }
  ownedGroups(): Group[] { return this.groups.filter(group => group.ownerId === this.user?.uid && group.status === 'active'); }
  formatDate(value: string): string { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
  status(value: string): string { return value === 'active' ? this.text().pending : this.text()[value as 'accepted' | 'revoked' | 'expired'] ?? value; }
  onGroupChanged(): void { this.messageKey.set(null); this.shareMessage.set(''); this.created.set(null); this.entries.set([]); this.nextPageToken.set(null); if (this.dialogContent || this.autoCreate) void this.create(); else void this.loadMore(); }

  async create(): Promise<void> {
    if (!this.user || !this.selectedGroupId) return;
    if (this.busy()) { this.pendingGroupCreate = true; return; }
    const groupId = this.selectedGroupId;
    this.busy.set(true); this.messageKey.set(null); this.created.set(null);
    try {
      const invite = await this.service().create(this.user, groupId);
      if (this.selectedGroupId === groupId) {
        this.created.set(invite);
        if (!this.dialogContent && !this.autoCreate) await this.loadMore(true);
      }
    } catch (error) { if (this.selectedGroupId === groupId) this.messageKey.set(invitationCreateErrorKey(error)); }
    finally {
      this.busy.set(false);
      if (this.pendingGroupCreate || ((this.dialogContent || this.autoCreate) && this.selectedGroupId !== groupId)) {
        this.pendingGroupCreate = false;
        void this.create();
      }
    }
  }

  async shareCode(code: string): Promise<void> {
    const url = codeInviteUrl(window.location.origin, code);
    const message = this.text().shareMessage.replace('{url}', url);
    this.shareMessage.set('');
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text: message, url });
        this.shareMessage.set(this.text().shared);
      } else {
        await navigator.clipboard.writeText(message);
        this.shareMessage.set(this.text().copied);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.shareMessage.set(this.text().copyFailed);
    }
  }

  async loadMore(reset = false): Promise<void> {
    if (!this.user || !this.selectedGroupId || this.loading()) return;
    if (reset) { this.entries.set([]); this.nextPageToken.set(null); }
    this.loading.set(true); this.listError.set(false);
    try {
      const result = await this.service().list(this.user, this.selectedGroupId, this.nextPageToken() ?? undefined);
      this.entries.update(current => [...current, ...result.invitations]);
      this.nextPageToken.set(result.nextPageToken);
    } catch { this.listError.set(true); }
    finally { this.loading.set(false); }
  }

  async revoke(invitationId: string): Promise<void> {
    if (!this.user || this.busy()) return;
    this.busy.set(true); this.messageKey.set(null);
    try {
      await this.service().revoke(this.user, this.selectedGroupId, invitationId);
      this.entries.update(entries => entries.map(entry => entry.invitationId === invitationId ? { ...entry, status: 'revoked' } : entry));
      if (this.created()?.invitationId === invitationId) this.created.set(null);
      this.messageKey.set('revokedDone');
    } catch { this.messageKey.set('revokeFailed'); }
    finally { this.busy.set(false); }
  }
}
