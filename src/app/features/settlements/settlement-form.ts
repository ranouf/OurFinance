import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent, type DropdownOption } from '../../shared/components/dropdown/dropdown.component';
import { UiControlDirective } from '../../shared/components/ui-field/ui-control.directive';
import { ControlErrorsComponent } from '../../shared/components/control-errors/control-errors.component';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiSection } from '../../shared/components/ui-section/ui-section';
import { ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { ExpenseService } from '../../core/firebase/expense-service';
import { BalanceService } from '../../core/firebase/balance-service';
import type { Group, GroupMember } from '../../core/firebase/group-model';
import { type SettlementRequest, SettlementService } from '../../core/firebase/settlement-service';
import { isCalendarDate } from '../../shared/utils/calendar-date';
import { t } from '../../shared/utils/i18n';
import { unnamedMemberLabel } from '../../shared/utils/unnamed-member';
import { formatMinorExact } from '../../shared/utils/currency';
import { locale } from '../../shared/utils/i18n';
import { suggestTransfers } from '../../shared/utils/suggested-transfers';
import { localDateIso } from '../../shared/components/ui-period-range/ui-period-range-model';
import { parseMinor } from '../expenses/expense-draft';
import { settlementMessage, settlementText } from './settlement-text';
import { repaymentInputAmount } from '../balances/repayment-prefill';

@Component({
  selector: 'app-settlement-form',
  imports: [FieldComponent, DropdownComponent, UiControlDirective, ControlErrorsComponent, UiAlert, UiButton, UiSection, FormsModule],
  templateUrl: './settlement-form.html',
})
export class SettlementForm implements OnChanges {
  @ViewChild('amountInput') private amountInput?: ElementRef<HTMLInputElement>;
  @ViewChild('dateInput') private dateInput?: ElementRef<HTMLInputElement>;
  recipientOptions(): DropdownOption[] { return [{ value: '', label: this.text('chooseMember') }, ...this.recipients().map(member => ({ value: member.userId, label: this.memberLabel(member.userId) }))]; }
  @Output() readonly saved = new EventEmitter<void>();
  @Output() readonly closeRequested = new EventEmitter<void>();
  @Input() showClose = false;
  @Output() readonly groupChange = new EventEmitter<string>();
  @Input({ required: true }) groups: Group[] = [];
  @Input() memberNames: Record<string, string> = {};
  @Input() preferredGroupId = '';
  @Input() prefillRecipientId = '';
  @Input() prefillAmountMinor?: bigint;
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  readonly recipients = signal<GroupMember[]>([]);
  readonly suggested = signal<{ toUserId: string; amountMinor: bigint }[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly amountError = signal(false);
  readonly dateError = signal(false);
  readonly messageVariant = signal<'error' | 'success'>('error');
  readonly text = settlementText;
  readonly t = t;
  readonly displayMessage = settlementMessage;
  memberLabel(userId: string): string { return this.memberNames[userId] || unnamedMemberLabel(t('otherMember'), userId, this.recipients(), this.user?.uid); }
  selectedGroupId = '';
  recipientId = '';
  amount = '';
  currency = 'CAD';
  date = localDateIso(new Date());
  private expenseService?: ExpenseService;
  private balanceService?: BalanceService;
  private settlementService?: SettlementService;
  private pendingKey?: string;
  private pendingBody?: string;
  private loadedContext = '';
  private recipientsLoaded = false;

  constructor(private readonly changeDetector: ChangeDetectorRef) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp && this.workerUrl) {
      this.expenseService = new ExpenseService(this.firebaseApp, this.workerUrl);
      this.settlementService = new SettlementService(this.firebaseApp, this.workerUrl);
      this.balanceService = new BalanceService(this.firebaseApp);
    }
    if (this.selectedGroupId !== this.preferredGroupId && (!this.preferredGroupId || this.groups.some(group => group.id === this.preferredGroupId))) {
      this.selectedGroupId = this.preferredGroupId;
      void this.loadMembers();
    } else if (this.selectedGroupId && (changes['user'] || changes['firebaseApp'] || changes['workerUrl'])) {
      void this.loadMembers();
    }
    if (changes['prefillRecipientId'] || changes['prefillAmountMinor']) this.applyPrefill();
  }

  private applyPrefill(): void {
    if (this.prefillRecipientId && this.recipientsLoaded && !this.recipients().some(member => member.userId === this.prefillRecipientId)) {
      this.recipientId = ''; this.amount = ''; this.amountError.set(false);
      this.messageVariant.set('error'); this.message.set('Ce membre a quitté le groupe.');
      this.changeDetector.markForCheck();
      return;
    }
    if (!this.prefillRecipientId || this.prefillAmountMinor === undefined || !this.recipients().some(member => member.userId === this.prefillRecipientId)) return;
    this.recipientId = this.prefillRecipientId;
    this.amount = repaymentInputAmount(this.prefillAmountMinor, this.currency);
    this.amountError.set(false); this.message.set('');
    this.changeDetector.markForCheck();
  }

  onGroupChange(): void { this.groupChange.emit(this.selectedGroupId); void this.loadMembers(); }
  clearAmountError(): void {
    if (this.amountError() || this.messageVariant() === 'success') {
      this.amountError.set(false); this.message.set('');
    }
  }
  previewAmount(): string | null {
    try {
      const value = parseMinor(this.amount, this.currency);
      return value > 0 ? formatMinorExact(BigInt(value), this.currency, locale()) : null;
    } catch { return null; }
  }
  remainingAfter(): string | null {
    const due = this.suggested().find(row => row.toUserId === this.recipientId)?.amountMinor;
    if (due === undefined) return null;
    try {
      const remaining = due - BigInt(parseMinor(this.amount, this.currency));
      return formatMinorExact(remaining > 0n ? remaining : 0n, this.currency, locale());
    } catch { return null; }
  }
  private rejectAmount(message: string): void { this.message.set(message); this.amountError.set(true); this.amountInput?.nativeElement.focus(); }

  async loadMembers(): Promise<void> {
    const groupId = this.selectedGroupId;
    const context = `${groupId}:${this.user?.uid ?? ''}`;
    if (context !== this.loadedContext) {
      this.loadedContext = context;
      this.recipientsLoaded = false; this.recipients.set([]); this.suggested.set([]); this.recipientId = ''; this.amount = ''; this.message.set(''); this.amountError.set(false); this.dateError.set(false);
      this.pendingKey = undefined; this.pendingBody = undefined;
    }
    const group = this.groups.find(item => item.id === groupId);
    if (!group || !this.expenseService || !this.user) return;
    this.currency = group.currency;
    try {
      const members = await this.expenseService.members(groupId);
      if (this.loadedContext !== context) return;
      this.recipients.set(members.filter(member => member.status === 'active' && member.userId !== this.user?.uid));
      this.recipientsLoaded = true;
      this.applyPrefill();
      if (this.balanceService) {
        const balances = await this.balanceService.load(groupId);
        if (this.loadedContext !== context) return;
        this.suggested.set(suggestTransfers(balances.totals.filter(row => row.currency === this.currency)).filter(row => row.fromUserId === this.user?.uid));
      }
      this.changeDetector.markForCheck();
    } catch { if (this.loadedContext === context) this.message.set('Membres indisponibles.'); }
  }

  async save(): Promise<void> {
    if (!this.settlementService || !this.user || !this.selectedGroupId || this.busy()) return;
    this.messageVariant.set('error');
    this.amountError.set(false); this.dateError.set(false);
    if (!this.recipients().some(member => member.userId === this.recipientId)) { this.message.set('Choisissez un membre actif.'); return; }
    let amountMinor: number;
    try { amountMinor = parseMinor(this.amount, this.currency); }
    catch (error) { this.rejectAmount(error instanceof Error ? error.message : 'Montant invalide'); return; }
    if (amountMinor <= 0) { this.rejectAmount('Montant positif requis.'); return; }
    const suggested = this.suggested().find(row => row.toUserId === this.recipientId)?.amountMinor;
    if (suggested !== undefined && BigInt(amountMinor) > suggested) { this.rejectAmount('Le montant dépasse le remboursement conseillé.'); return; }
    if (!isCalendarDate(this.date)) { this.message.set(''); this.dateError.set(true); this.dateInput?.nativeElement.focus(); return; }
    const content = { date: this.date, currency: this.currency, amountMinor, fromUserId: this.user.uid, toUserId: this.recipientId };
    const serialized = JSON.stringify(content);
    if (serialized !== this.pendingBody) this.pendingKey = undefined;
    const idempotencyKey = this.pendingKey ?? crypto.randomUUID();
    this.pendingKey = idempotencyKey; this.pendingBody = serialized;
    this.busy.set(true); this.message.set(''); this.messageVariant.set('error');
    try {
      await this.settlementService.create(this.user, this.selectedGroupId, { idempotencyKey, ...content } satisfies SettlementRequest);
      this.pendingKey = undefined; this.pendingBody = undefined;
      this.suggested.update(rows => rows.flatMap(row => {
        if (row.toUserId !== this.recipientId) return [row];
        const remaining = row.amountMinor - BigInt(amountMinor);
        return remaining > 0n ? [{ ...row, amountMinor: remaining }] : [];
      }));
      this.amount = ''; this.messageVariant.set('success'); this.message.set('Remboursement enregistré.'); this.saved.emit();
    } catch (error) { this.message.set(error instanceof Error ? error.message : 'Enregistrement impossible'); }
    finally { this.busy.set(false); }
  }
}
