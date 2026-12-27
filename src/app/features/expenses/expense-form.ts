import { LucideDynamicIcon } from '@lucide/angular';
import { categoryDropdownOptions } from '../../shared/utils/category-dropdown-options';
import { FieldComponent } from '../../shared/components/field/field.component';
import { ControlErrorsComponent } from '../../shared/components/control-errors/control-errors.component';
import { DropdownComponent, type DropdownOption } from '../../shared/components/dropdown/dropdown.component';
import { UiCheckboxDirective } from '../../shared/components/checkbox/ui-checkbox.directive';
import { UiControlDirective } from '../../shared/components/ui-field/ui-control.directive';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiAllocationRow } from '../../shared/components/ui-allocation-row/ui-allocation-row';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiMobileSheet } from '../../shared/components/ui-mobile-sheet/ui-mobile-sheet';
import { ChangeDetectorRef, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, QueryList, SimpleChanges, ViewChild, ViewChildren, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { Group } from '../../core/firebase/group-model';
import { ExpenseCreateConflictError, ExpenseCreateUncertainError, ExpenseService } from '../../core/firebase/expense-service';
import { type Receipt, ReceiptService } from '../../core/firebase/receipt-service';
import type { ExpenseHistoryEntry } from '../../core/firebase/expense-service';
import { CategoryService } from '../../core/firebase/category-service';
import { loadSharedMemberProfiles } from '../../core/firebase/member-profile-service';
import { formatMinor, formatMinorExact, minorDigits } from '../../shared/utils/currency';
import { type CustomCategory, categories } from '../../shared/utils/categories';
import { categoryLabel } from '../../shared/utils/category-label';
import { isCalendarDate } from '../../shared/utils/calendar-date';
import { language, locale, t } from '../../shared/utils/i18n';
import { localDateIso } from '../../shared/components/ui-period-range/ui-period-range-model';
import { type ExpenseDraft, parseMinor, prepareExpense } from './expense-draft';
import { formatBasisPoints, splitDraftFeedback } from './expense-split-feedback';
import { expenseImpact } from './expense-impact';
import { readExpenseParticipants, readExpenseSplit, rememberExpenseSplit } from './expense-split-memory';
import type { SplitMode } from '../../shared/utils/split-engine';
import { expenseMessage, expenseText } from './expense-text';
import { unnamedMemberLabel } from '../../shared/utils/unnamed-member';

@Component({
  selector: 'app-expense-form', imports: [LucideDynamicIcon, FieldComponent, ControlErrorsComponent, DropdownComponent, UiCheckboxDirective, UiControlDirective, UiAlert, UiAllocationRow, UiButton, UiMobileSheet, FormsModule, NgTemplateOutlet],
  templateUrl: './expense-form.html',
})
export class ExpenseForm implements OnChanges, OnDestroy {
  expenseCategoryOptions(): DropdownOption[] { return categoryDropdownOptions(this.availableCategories(), category => categoryLabel(category.id, language(), category.label)); }
  payerOptions(): DropdownOption[] { return this.members().map(member => ({ value: member.userId, label: this.memberLabel(member.userId) })); }
  splitModeOptions(): DropdownOption[] { return (['equal', 'exact', 'percentage', 'shares', 'adjustment'] as const).map(value => ({ value, label: this.text(value) })); }
  mobileSplitModeOptions(): DropdownOption[] { return (['equal', 'percentage', 'exact', 'shares', 'adjustment'] as const).map(value => ({ value, label: this.text(value) })); }
  constructor(private readonly changeDetector: ChangeDetectorRef) {}
  @ViewChild('descriptionInput') private descriptionInput?: ElementRef<HTMLInputElement>;
  @ViewChild('amountInput') private amountInput?: ElementRef<HTMLInputElement>;
  @ViewChild('dateInput') private dateInput?: ElementRef<HTMLInputElement>;
  @ViewChildren('paymentInput') private paymentInputs?: QueryList<ElementRef<HTMLInputElement>>;
  @ViewChildren('payerCheckbox') private payerCheckboxes?: QueryList<ElementRef<HTMLInputElement>>;
  @Output() readonly saved = new EventEmitter<void>();
  /** La dépense est écrite, mais son reçu reste à envoyer. */
  @Output() readonly stored = new EventEmitter<void>();
  @Output() readonly closeRequested = new EventEmitter<void>();
  @Input() showClose = false;
  @Output() readonly editCancelled = new EventEmitter<void>();
  @Output() readonly draftChanged = new EventEmitter<boolean>();
  @Input({ required: true }) groups: Group[] = [];
  @Input() preferredGroupId = '';
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  @Input() categoryRevision = 0;
  @Input() editing?: { groupId: string; entry: ExpenseHistoryEntry };
  readonly categories = categories;
  readonly categoryLabel = categoryLabel;
  readonly language = language;
  readonly t = t;
  readonly locale = locale;
  readonly formatMinor = formatMinor;
  readonly formatMinorExact = formatMinorExact;
  readonly splitDraftFeedback = splitDraftFeedback;
  readonly formatBasisPoints = formatBasisPoints;
  readonly text = expenseText;
  readonly displayMessage = expenseMessage;
  readonly members = signal<{ userId: string }[]>([]);
  readonly memberNames = signal<Record<string, string>>({});
  readonly customCategories = signal<CustomCategory[]>([]);
  readonly busy = signal(false);
  readonly loadingGroup = signal(false);
  readonly message = signal('');
  readonly paymentError = signal(false);
  /** Section « Modifier le paiement » : une erreur l'ouvre, et la corriger ne la referme pas. */
  readonly payerOpen = signal(false);
  readonly amountError = signal('');
  readonly descriptionError = signal(false);
  readonly dateError = signal(false);
  readonly previewRows = signal<{ userId: string; amountMinor: number }[]>([]);
  readonly mobileStep = signal<'form' | 'participants' | 'split' | 'receipt'>('form');
  readonly desktopStep = signal<'form' | 'participants' | 'split' | 'receipt'>('form');
  private desktopSplitBefore?: { kind: ExpenseDraft['kind']; values: string[] };
  readonly receipts = signal<Receipt[]>([]);
  readonly receiptFile = signal<File | null>(null);
  readonly receiptPreviewUrl = signal('');
  readonly receiptImageUrl = signal('');
  readonly receiptBusy = signal(false);
  readonly receiptError = signal('');
  readonly receiptDeleteId = signal('');
  private receiptTouchStartX = 0;
  receiptTouchStart(event: TouchEvent): void { this.receiptTouchStartX = event.changedTouches[0]?.clientX ?? 0; }
  receiptTouchEnd(event: TouchEvent, receiptId: string): void {
    const endX = event.changedTouches[0]?.clientX ?? this.receiptTouchStartX;
    if (this.receiptTouchStartX - endX > 48) this.receiptDeleteId.set(receiptId);
    else if (endX - this.receiptTouchStartX > 48) this.receiptDeleteId.set('');
  }
  canRemoveReceipt(receipt: Receipt): boolean { return receipt.ownerId === this.user?.uid || this.groups.find(group => group.id === this.selectedGroupId)?.ownerId === this.user?.uid; }
  readonly mobileViewport = signal(typeof window !== 'undefined' && window.innerWidth < 1280);
  @HostListener('window:resize') onResize(): void { this.mobileViewport.set(window.innerWidth < 1280); }
  readonly participantSelection = signal<string[]>([]);
  readonly previousSplitUsed = signal(false);
  readonly draftDirty = signal(false);
  selectedGroupId = '';
  private groupRequestId = 0;
  private participantRequestId = 0;
  draft: ExpenseDraft = this.emptyDraft();
  private service?: ExpenseService;
  private receiptService?: ReceiptService;
  private createdExpenseId = '';
  private receiptsLoaded = false;
  /** Reçus connus avant un envoi sans réponse : le Worker a pu l'enregistrer. */
  private uncertainReceiptBaseline?: ReadonlySet<string>;
  private editedExpenseSaved = false;
  private storedContent = '';
  private categoryService?: CategoryService;
  private pendingKey?: string;
  private pendingBody?: string;
  private pendingUncertain = false;
  ngOnDestroy(): void { this.groupRequestId++; this.revokeReceiptUrls(); }
  markDraft(): void { this.draftDirty.set(true); this.draftChanged.emit(true); }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp && this.workerUrl) {
      this.service = new ExpenseService(this.firebaseApp, this.workerUrl);
      this.receiptService = new ReceiptService(this.firebaseApp, this.workerUrl);
      this.categoryService = new CategoryService(this.firebaseApp, this.workerUrl);
    }
    let reloadGroup = false;
    if (!this.editing && this.selectedGroupId !== this.preferredGroupId && this.groups.some(group => group.id === this.preferredGroupId)) {
      this.selectedGroupId = this.preferredGroupId;
      reloadGroup = true;
    }
    if (changes['categoryRevision'] && !changes['categoryRevision'].firstChange && this.selectedGroupId) void this.loadCategories().catch(() => this.message.set('categoriesUnavailable'));
    if (changes['user'] && !changes['user'].firstChange && changes['user'].previousValue?.uid !== this.user?.uid) reloadGroup = true;
    if (changes['editing']) {
      this.payerOpen.set(false);
      if (this.editing) { this.selectedGroupId = this.editing.groupId; reloadGroup = true; }
      else if (!changes['editing'].firstChange) reloadGroup = true;
    }
    if (reloadGroup) void this.loadGroup();
  }
  availableCategories() { return [...categories, ...this.customCategories().filter(category => category.status === 'active' || category.id === this.editing?.entry.categoryId)]; }
  private async loadCategories(): Promise<void> {
    const groupId = this.selectedGroupId;
    if (!groupId || !this.categoryService) return;
    const items = await this.categoryService.list(groupId);
    if (this.selectedGroupId !== groupId) return;
    this.customCategories.set(items);
    if (!this.availableCategories().some(category => category.id === this.draft.categoryId)) this.draft.categoryId = 'other';
  }
  private emptyDraft(): ExpenseDraft { return { description: '', amount: '', currency: 'CAD', date: localDateIso(new Date()), categoryId: 'other', payerId: '', multiplePayers: false, paymentRows: [], kind: 'equal', rows: [] }; }
  private decimal(amount: number): string {
    const digits = minorDigits(this.draft.currency);
    const absolute = Math.abs(amount);
    const scale = 10 ** digits;
    return `${amount < 0 ? '-' : ''}${Math.floor(absolute / scale)}${digits ? (locale().startsWith('fr') ? ',' : '.') + String(absolute % scale).padStart(digits, '0') : ''}`;
  }
  clearValues(): void { this.previewRows.set([]); this.draft.rows.forEach(row => row.value = ''); this.clearSplitMessage(); }
  /** Une erreur corrigée ne reste pas affichée ; une création incertaine garde sa consigne. */
  clearSplitMessage(): void { if (!this.pendingUncertain) this.message.set(''); }
  amountChanged(): void {
    this.previewRows.set([]);
    if (this.amountError()) { this.amountError.set(''); this.clearSplitMessage(); }
  }
  memberInitials(userId: string): string { return this.memberLabel(userId).trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase() ?? '').join(''); }
  openParticipants(): void { this.participantSelection.set(this.draft.rows.filter(row => row.selected).map(row => row.userId)); this.mobileStep.set('participants'); }
  toggleParticipant(userId: string): void {
    this.participantSelection.update(ids => ids.includes(userId) ? ids.filter(id => id !== userId) : [...ids, userId]);
  }
  confirmParticipants(): void {
    const chosen = new Set(this.participantSelection());
    if (!chosen.size) return;
    const changed = this.draft.rows.some(row => row.selected !== chosen.has(row.userId));
    this.draft.rows.forEach(row => { row.selected = chosen.has(row.userId); });
    if (changed) {
      const saved = this.readRememberedSplit([...chosen]);
      if (saved) { this.applyPreference(saved); this.previousSplitUsed.set(true); }
      else { this.draft.kind = 'equal'; this.clearValues(); this.previousSplitUsed.set(false); }
    }
    this.mobileStep.set('form'); this.markDraft();
  }
  openDesktopParticipants(): void { this.participantSelection.set(this.draft.rows.filter(row => row.selected).map(row => row.userId)); this.desktopStep.set('participants'); }
  confirmDesktopParticipants(): void { this.confirmParticipants(); this.desktopStep.set('form'); }
  openDesktopSplit(): void { this.desktopSplitBefore = { kind: this.draft.kind, values: this.draft.rows.map(row => row.value) }; this.desktopStep.set('split'); }
  backDesktopStep(): void {
    if (this.desktopStep() === 'split' && this.desktopSplitBefore) {
      this.draft.kind = this.desktopSplitBefore.kind;
      this.draft.rows.forEach((row, index) => { row.value = this.desktopSplitBefore!.values[index] ?? ''; });
      this.previewRows.set([]); this.message.set('');
    }
    this.desktopSplitBefore = undefined; this.desktopStep.set('form');
  }
  confirmDesktopSplit(): void { this.confirmSplit(); if (this.previewRows().length) { this.desktopSplitBefore = undefined; this.desktopStep.set('form'); } }
  openSplit(): void { this.mobileStep.set('split'); }
  openReceipt(): void { this.mobileStep.set('receipt'); }
  closeReceipt(): void { this.mobileStep.set('form'); this.receiptDeleteId.set(''); }
  private revokeReceiptUrls(): void {
    if (this.receiptPreviewUrl()) URL.revokeObjectURL(this.receiptPreviewUrl());
    if (this.receiptImageUrl()) URL.revokeObjectURL(this.receiptImageUrl());
    this.receiptPreviewUrl.set(''); this.receiptImageUrl.set('');
  }
  selectReceipt(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) { this.receiptError.set('receiptInvalidType'); return; }
    if (file.size > 2_000_000) { this.receiptError.set('receiptTooLarge'); return; }
    this.uncertainReceiptBaseline = undefined; this.revokeReceiptUrls(); this.receiptFile.set(file); this.receiptPreviewUrl.set(URL.createObjectURL(file));
    this.receiptError.set(''); this.markDraft();
  }
  discardPendingReceipt(): void { this.uncertainReceiptBaseline = undefined; this.revokeReceiptUrls(); this.receiptFile.set(null); this.markDraft(); }
  async viewReceipt(receipt: Receipt): Promise<void> {
    if (!this.receiptService || !this.user || !this.editing || this.receiptBusy()) return;
    const requestId = this.groupRequestId;
    this.receiptBusy.set(true);
    try {
      const blob = await this.receiptService.read(this.user, this.selectedGroupId, this.editing.entry.id, receipt.id);
      if (requestId !== this.groupRequestId) return;
      if (this.receiptImageUrl()) URL.revokeObjectURL(this.receiptImageUrl());
      this.receiptImageUrl.set(URL.createObjectURL(blob)); this.receiptError.set('');
    } catch { if (requestId === this.groupRequestId) this.receiptError.set('receiptReadFailed'); }
    finally { if (requestId === this.groupRequestId) this.receiptBusy.set(false); }
  }
  async removeReceipt(receipt: Receipt): Promise<void> {
    if (!this.receiptService || !this.user || !this.editing || this.receiptBusy() || !this.canRemoveReceipt(receipt)) return;
    const requestId = this.groupRequestId;
    this.receiptBusy.set(true);
    try {
      await this.receiptService.remove(this.user, this.selectedGroupId, this.editing.entry.id, receipt.id);
      if (requestId !== this.groupRequestId) return;
      this.receipts.update(items => items.filter(item => item.id !== receipt.id));
      this.receiptDeleteId.set(''); this.receiptError.set('');
      if (this.receiptImageUrl()) URL.revokeObjectURL(this.receiptImageUrl());
      this.receiptImageUrl.set('');
    } catch { if (requestId === this.groupRequestId) this.receiptError.set('receiptRemoveFailed'); }
    finally { if (requestId === this.groupRequestId) this.receiptBusy.set(false); }
  }
  private async loadReceipts(groupId: string, expenseId: string, requestId: number): Promise<void> {
    if (!this.receiptService) return;
    try {
      const items = await this.receiptService.list(groupId, expenseId);
      if (requestId !== this.groupRequestId) return;
      this.receipts.set(items); this.receiptsLoaded = true;
      if (items[0] && this.user && this.mobileViewport()) await this.viewReceipt(items[0]);
    }
    catch { if (requestId === this.groupRequestId) this.receiptError.set('receiptsUnavailable'); }
  }
  confirmSplit(): void { this.preview(); if (this.previewRows().length) { this.mobileStep.set('form'); this.markDraft(); } }
  private readRememberedSplit(ids: readonly string[]): SplitMode | undefined {
    try { return readExpenseSplit(localStorage, this.user?.uid ?? '', this.selectedGroupId, ids, new Set(this.members().map(member => member.userId))); }
    catch { return undefined; }
  }
  private rememberSplit(mode: SplitMode): void {
    try { rememberExpenseSplit(localStorage, this.user?.uid ?? '', this.selectedGroupId, mode); }
    catch { /* Local preferences remain optional when storage is unavailable. */ }
  }
  async loadGroup(): Promise<void> {
    this.loadingGroup.set(true);
    this.draftDirty.set(false);
    this.draftChanged.emit(false);
    const requestId = ++this.groupRequestId;
    this.members.set([]); this.memberNames.set({}); this.customCategories.set([]); this.previewRows.set([]); this.mobileStep.set('form'); this.desktopStep.set('form'); this.desktopSplitBefore = undefined; this.previousSplitUsed.set(false); this.message.set(''); this.amountError.set(''); this.descriptionError.set(false); this.dateError.set(false); this.draft = this.emptyDraft();
    this.revokeReceiptUrls(); this.receiptFile.set(null); this.uncertainReceiptBaseline = undefined; this.receiptsLoaded = false; this.receipts.set([]); this.receiptError.set(''); this.receiptDeleteId.set(''); this.createdExpenseId = ''; this.editedExpenseSaved = false; this.storedContent = '';
    this.pendingKey = undefined; this.pendingBody = undefined; this.pendingUncertain = false;
    const groupId = this.selectedGroupId;
    const group = this.groups.find(item => item.id === groupId);
    if (!group || !this.service || !this.user) { this.loadingGroup.set(false); return; }
    this.draft.currency = group.currency;
    try {
      await this.loadCategories();
      const [members, names] = await Promise.all([
        this.service.members(groupId),
        this.workerUrl ? loadSharedMemberProfiles(this.workerUrl, groupId, this.user).catch(() => []) : [],
      ]);
      if (this.selectedGroupId !== groupId || requestId !== this.groupRequestId) return;
      this.memberNames.set(Object.fromEntries(names.filter(item => item.displayName).map(item => [item.userId, item.displayName!])));
      // Un membre retiré garde la part ou le paiement déjà inscrit sur la dépense modifiée.
      const involved = new Set(this.editing?.groupId === groupId ? [...this.editing.entry.payments, ...this.editing.entry.allocations].map(item => item.userId) : []);
      const activeMembers = members.filter(member => member.status === 'active' || involved.has(member.userId));
      this.members.set(activeMembers);
      this.draft.payerId = activeMembers.find(member => member.userId === this.user?.uid)?.userId ?? activeMembers[0]?.userId ?? '';
      this.draft.rows = activeMembers.map(member => ({ userId: member.userId, selected: false, value: '' }));
      this.draft.paymentRows = activeMembers.map(member => ({ userId: member.userId, selected: false, value: '' }));
      const preference = this.editing?.groupId === groupId ? this.editing.entry.splitMode : await this.service.preference(this.user, groupId, new Set(activeMembers.map(member => member.userId)));
      if (this.selectedGroupId === groupId && requestId === this.groupRequestId && !preference) {
        this.draft.rows.forEach(row => { row.selected = true; });
        this.changeDetector.markForCheck();
      }
      if (this.selectedGroupId === groupId && requestId === this.groupRequestId && preference) {
        this.previousSplitUsed.set(!this.editing);
        if (this.editing?.groupId === groupId) {
          const entry = this.editing.entry;
          this.draft.description = entry.description;
          this.draft.amount = this.decimal(entry.amountMinor);
          this.draft.date = entry.date;
          this.draft.categoryId = entry.categoryId;
          this.draft.payerId = entry.payments[0]?.userId ?? '';
          this.draft.multiplePayers = entry.payments.length > 1;
          this.draft.paymentRows.forEach(row => { const payment = entry.payments.find(item => item.userId === row.userId); row.selected = !!payment; row.value = payment ? this.decimal(payment.amountMinor) : ''; });
        }
        this.applyPreference(preference);
        this.changeDetector.markForCheck();
      }
      if (!this.editing && this.selectedGroupId === groupId && requestId === this.groupRequestId) {
        try {
          const active = new Set(activeMembers.map(member => member.userId));
          const savedIds = readExpenseParticipants(localStorage, this.user.uid, groupId, active);
          if (savedIds) {
            const saved = this.readRememberedSplit(savedIds);
            if (saved) { this.applyPreference(saved); this.previousSplitUsed.set(true); }
            else this.draft.rows.forEach(row => { row.selected = savedIds.includes(row.userId); });
          }
        } catch { /* Fall back to the server preference. */ }
      }
      if (this.editing?.groupId === groupId) void this.loadReceipts(groupId, this.editing.entry.id, requestId);
    } catch { if (requestId === this.groupRequestId) this.message.set('membersUnavailable'); }
    finally { if (requestId === this.groupRequestId) this.loadingGroup.set(false); }
  }
  memberLabel(userId: string): string {
    if (userId === this.user?.uid) return this.text('me');
    return this.memberNames()[userId] || unnamedMemberLabel(expenseText('otherMember'), userId, this.members(), this.user?.uid);
  }
  summaryAllocations(): readonly { userId: string; amountMinor: number }[] {
    if (!this.draft.amount) return [];
    try {
      const payerId = this.members().find(member => member.userId === this.user?.uid)?.userId ?? this.members()[0]?.userId ?? '';
      return prepareExpense({ ...this.draft, multiplePayers: false, payerId }, new Set(this.members().map(member => member.userId))).allocations;
    } catch { return []; }
  }
  impact(): { total: number; paid: number; owed: number; net: number } | null {
    if (!this.draft.amount || !this.user?.uid) return null;
    try { return expenseImpact(this.draft, new Set(this.members().map(member => member.userId)), this.user.uid); }
    catch { return null; }
  }
  summaryAmount(userId: string): string {
    const assigned = this.summaryAllocations().find(row => row.userId === userId);
    if (assigned) return formatMinor(assigned.amountMinor, this.draft.currency, locale());
    return '—';
  }
  summaryInput(userId: string): string {
    if (this.draft.kind === 'equal') return '';
    const value = this.draft.rows.find(row => row.userId === userId)?.value;
    return value ? `${value}${this.draft.kind === 'percentage' ? ' %' : this.draft.kind === 'shares' ? ' ×' : ` ${this.draft.currency}`}` : '';
  }
  private applyPreference(mode: SplitMode): void {
    this.draft.kind = mode.kind;
    const values = new Map<string, string>();
    if (mode.kind === 'equal') mode.users.forEach(id => values.set(id, ''));
    else if (mode.kind === 'exact') mode.amounts.forEach(item => values.set(item.userId, this.decimal(item.amountMinor)));
    else if (mode.kind === 'percentage') mode.weightsBasisPoints.forEach(item => values.set(item.userId, String(item.value / 100)));
    else if (mode.kind === 'shares') mode.weights.forEach(item => values.set(item.userId, String(item.value)));
    else mode.adjustments.forEach(item => values.set(item.userId, this.decimal(item.amountMinor)));
    const order = [...values.keys()];
    this.draft.rows.sort((a, b) => {
      const left = order.indexOf(a.userId);
      const right = order.indexOf(b.userId);
      return (left < 0 ? order.length : left) - (right < 0 ? order.length : right);
    });
    this.draft.rows.forEach(row => { row.selected = values.has(row.userId); row.value = values.get(row.userId) ?? ''; });
  }
  async participantsChanged(): Promise<void> {
    this.previewRows.set([]);
    this.markDraft();
    if (this.editing || !this.service || !this.user) return;
    const groupId = this.selectedGroupId;
    const groupRequestId = this.groupRequestId;
    const requestId = ++this.participantRequestId;
    const selected = this.draft.rows.filter(row => row.selected).map(row => row.userId);
    try {
      const mode = await this.service.preferenceForMembers(this.user, groupId, selected, new Set(this.members().map(member => member.userId)));
      if (requestId !== this.participantRequestId || groupRequestId !== this.groupRequestId || groupId !== this.selectedGroupId ||
          selected.length !== this.draft.rows.filter(row => row.selected).length || selected.some(id => !this.draft.rows.find(row => row.userId === id)?.selected)) return;
      if (mode) this.applyPreference(mode);
      else { this.draft.kind = 'equal'; this.draft.rows.forEach(row => { row.value = ''; }); }
      this.previousSplitUsed.set(!!mode);
      this.changeDetector.markForCheck();
    } catch { /* Keep the current selection available when a saved split cannot be loaded. */ }
  }
  preview(): void {
    this.previewRows.set([]); this.message.set(''); this.paymentError.set(false); this.amountError.set('');
    try {
      const result = prepareExpense(this.draft, new Set(this.members().map(member => member.userId)));
      this.previewRows.set(result.allocations.map(item => ({ userId: item.userId, amountMinor: item.amountMinor })));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'splitInvalid';
      this.message.set(message);
      if (this.invalidAmount()) {
        this.amountError.set(message === 'Montant ou payeur invalide' ? 'positiveAmount' : message);
        queueMicrotask(() => this.amountInput?.nativeElement.focus());
        return;
      }
      const invalidPayment = this.draft.multiplePayers ? this.invalidPaymentIndex() : -1;
      if (this.draft.multiplePayers && (message === 'Choisissez des payeurs actifs' || message === 'La somme des paiements doit égaler le montant' || invalidPayment >= 0)) {
        this.paymentError.set(true); this.payerOpen.set(true);
        queueMicrotask(() => (this.paymentInputs?.get(Math.max(invalidPayment, 0)) ?? this.payerCheckboxes?.first)?.nativeElement.focus());
      }
    }
  }
  private invalidAmount(): boolean {
    try { return parseMinor(this.draft.amount, this.draft.currency) <= 0; }
    catch { return true; }
  }
  private invalidPaymentIndex(): number {
    return this.draft.paymentRows.filter(row => row.selected).findIndex(row => {
      try { parseMinor(row.value, this.draft.currency); return false; } catch { return true; }
    });
  }
  async save(): Promise<void> {
    if (!this.service || !this.user || !this.selectedGroupId || this.busy()) return;
    this.preview(); if (!this.previewRows().length) return;
    if (!this.draft.description.trim() || this.draft.description.length > 160) {
      this.message.set('descriptionRequired'); this.descriptionError.set(true);
      queueMicrotask(() => this.descriptionInput?.nativeElement.focus());
      return;
    }
    if (!isCalendarDate(this.draft.date)) {
      this.dateError.set(true);
      queueMicrotask(() => this.dateInput?.nativeElement.focus());
      return;
    }
    this.busy.set(true);
    const requestGroup = this.selectedGroupId;
    const requestUser = this.user.uid;
    const requestGeneration = this.groupRequestId;
    const wasEditing = !!this.editing;
    try {
      const result = prepareExpense(this.draft, new Set(this.members().map(member => member.userId)));
      const content = { description: this.draft.description.trim(), currency: this.draft.currency, date: this.draft.date, categoryId: this.draft.categoryId, amountMinor: result.amountMinor, payments: result.payments, splitMode: result.splitMode };
      const serialized = JSON.stringify(content);
      if (this.storedContent && serialized !== this.storedContent) { this.message.set('expenseStoredReceiptPending'); return; }
      let expenseId = this.editing?.entry.id ?? this.createdExpenseId;
      if (this.editing && !this.editedExpenseSaved) {
        await this.service.mutate(this.user, this.selectedGroupId, expenseId, 'PATCH', { expectedRevision: this.editing.entry.revision, ...content });
        this.editedExpenseSaved = true;
        this.storedContent = serialized;
      } else if (!expenseId) {
        if (this.pendingUncertain && serialized !== this.pendingBody) { this.message.set('creationPendingChanged'); return; }
        if (serialized !== this.pendingBody) this.pendingKey = undefined;
        const idempotencyKey = this.pendingKey ?? crypto.randomUUID();
        this.pendingKey = idempotencyKey; this.pendingBody = serialized;
        expenseId = await this.service.create(this.user, this.selectedGroupId, { idempotencyKey, ...content });
        this.createdExpenseId = expenseId;
        this.storedContent = serialized;
        this.rememberSplit(result.splitMode);
      }
      if (this.receiptFile() && this.receiptService) {
        const baseline = this.uncertainReceiptBaseline;
        if (!baseline || !(await this.receiptService.list(this.selectedGroupId, expenseId)).some(receipt => receipt.ownerId === requestUser && !baseline.has(receipt.id))) {
          // Sans liste lue avant l'envoi, un ancien reçu passerait pour le nouveau.
          const knownReceipts = !wasEditing || this.receiptsLoaded ? new Set(this.receipts().map(receipt => receipt.id)) : undefined;
          try { await this.receiptService.upload(this.user, this.selectedGroupId, expenseId, this.receiptFile()!); }
          catch (error) {
            if (error instanceof TypeError && knownReceipts) this.uncertainReceiptBaseline = knownReceipts;
            throw error;
          }
        }
        this.discardPendingReceipt();
        // « Remplacer » vise l'unique reçu ; avec plusieurs reçus, le nouveau s'ajoute.
        const oldReceipts = this.receipts().length === 1 ? this.receipts() : [];
        for (const receipt of oldReceipts) {
          if (receipt.ownerId === this.user.uid || this.groups.find(group => group.id === requestGroup)?.ownerId === this.user.uid) {
            try { await this.receiptService.remove(this.user, requestGroup, expenseId, receipt.id); }
            catch { this.receiptError.set('receiptRemoveFailed'); }
          }
        }
      }
      if (this.selectedGroupId !== requestGroup || this.user?.uid !== requestUser || this.groupRequestId !== requestGeneration) return;
      this.pendingKey = undefined; this.pendingBody = undefined; this.pendingUncertain = false;
      // Le prochain enregistrement est une nouvelle dépense, pas une reprise de celle-ci.
      this.createdExpenseId = ''; this.editedExpenseSaved = false; this.storedContent = '';
      this.message.set(wasEditing ? '' : 'saved'); this.draft.description = ''; this.draft.amount = ''; this.previewRows.set([]); this.draftDirty.set(false); this.draftChanged.emit(false); this.saved.emit();
      if (wasEditing) this.editCancelled.emit();
    } catch (error) {
      if (this.selectedGroupId !== requestGroup || this.user?.uid !== requestUser || this.groupRequestId !== requestGeneration) return;
      this.pendingUncertain = error instanceof ExpenseCreateUncertainError || error instanceof ExpenseCreateConflictError;
      if (!this.pendingUncertain) { this.pendingKey = undefined; this.pendingBody = undefined; }
      if (this.storedContent) {
        this.receiptError.set(error instanceof TypeError || !(error instanceof Error) ? 'receiptAddFailed' : error.message);
        this.message.set('expenseStoredReceiptFailed'); this.draftDirty.set(false); this.draftChanged.emit(false); this.stored.emit();
        return;
      }
      this.message.set(error instanceof TypeError ? 'saveFailed' : error instanceof Error ? error.message : 'saveFailed');
    }
    finally { this.busy.set(false); }
  }
}
