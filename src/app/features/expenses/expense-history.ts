import { LucideDynamicIcon } from '@lucide/angular';
import { categoryDropdownOptions } from '../../shared/utils/category-dropdown-options';
import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent, type DropdownOption } from '../../shared/components/dropdown/dropdown.component';
import { UiControlDirective } from '../../shared/components/ui-field/ui-control.directive';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiListItem } from '../../shared/components/ui-list-item/ui-list-item';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { selectedRange } from '../../shared/components/ui-period-range/ui-period-range-model';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { CategoryService } from '../../core/firebase/category-service';
import { type ExpenseHistoryEntry, type ExpenseHistoryRequest, ExpenseService } from '../../core/firebase/expense-service';
import type { Group, GroupMember } from '../../core/firebase/group-model';
import { loadSharedMemberProfiles } from '../../core/firebase/member-profile-service';
import { BrowserDateTimeFormat, formatBrowserDateTime } from '../../shared/utils/browser-date-time';
import { formatMinor } from '../../shared/utils/currency';
import { type CategoryDefinition, categories, categoryColorClass } from '../../shared/utils/categories';
import { categoryLabel } from '../../shared/utils/category-label';
import { language, locale, usesSingular } from '../../shared/utils/i18n';
import { CommentPanel } from './comment-panel';
import { matchesExpenseHistoryFilters } from './expense-history-filter';
import { ReceiptPanel } from './receipt-panel';
import { expenseMessage, expenseText } from './expense-text';
import { unnamedMemberLabel } from '../../shared/utils/unnamed-member';
import { recordedExpenseImpact } from './expense-impact';
import { parseMinor } from './expense-draft';

@Component({
  selector: 'app-expense-history',
  imports: [LucideDynamicIcon, FieldComponent, DropdownComponent, UiControlDirective, UiAlert, UiButton, UiListItem, FormsModule, ReceiptPanel, CommentPanel],
  templateUrl: './expense-history.html',
})
export class ExpenseHistory implements OnChanges {
  @Input() readOnly = false;
  @Output() readonly commented = new EventEmitter<void>();
  @Output() readonly editRequested = new EventEmitter<{ groupId: string; entry: ExpenseHistoryEntry }>();
  @Output() readonly deleted = new EventEmitter<string>();
  @Output() readonly detailChange = new EventEmitter<boolean>();
  @Input({ required: true }) groups: Group[] = [];
  @Input() preferredGroupId = '';
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) user?: User;
  @Input({ required: true }) workerUrl?: string;
  @Input() revision = 0;
  @Input() request?: ExpenseHistoryRequest;
  @Input() categoryRevision = 0;
  readonly entries = signal<ExpenseHistoryEntry[]>([]);
  readonly categoryOptions = signal<readonly CategoryDefinition[]>(categories);
  readonly participantOptions = signal<readonly GroupMember[]>([]);
  readonly memberNames = signal<Record<string, string>>({});
  readonly hasMore = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly scannedCount = signal(0);
  readonly opened = signal<ReadonlySet<string>>(new Set());
  readonly deleteConfirmId = signal('');
  readonly deleteBusy = signal(false);
  readonly usesSingular = usesSingular;
  readonly text = expenseText;
  onHistoryItemClick(entry: ExpenseHistoryEntry, event: MouseEvent): void {
    if (this.isReadOnly() || entry.createdBy !== this.user?.uid || !entry.splitMode) return;
    event.preventDefault();
    this.editRequested.emit({ groupId: this.selectedGroupId, entry });
  }
  readonly displayMessage = expenseMessage;
  readonly categoryLabel = categoryLabel;
  readonly language = language;
  selectedGroupId = '';
  from = '';
  to = '';
  amountMin = '';
  amountMax = '';
  private readonly route = inject(ActivatedRoute);
  search = this.route.snapshot.queryParamMap.get('search') ?? '';
  private targetExpenseId = this.route.snapshot.queryParamMap.get('expense') ?? '';
  /** Groupe du lien ; vide lorsque le lien n'en précise pas. */
  private targetGroupId = this.route.snapshot.queryParamMap.get('group') ?? '';
  searchTerm = '';
  selectedCategoryId = '';
  selectedParticipantId = '';
  private service?: ExpenseService;
  private categoryService?: CategoryService;
  private last?: QueryDocumentSnapshot<DocumentData>;
  private requestId = 0;
  private filterRequestId = 0;
  private contextUserId = '';
  private detailScrollY = 0;
  private detailTrigger?: HTMLElement;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.firebaseApp && this.workerUrl) {
      this.service = new ExpenseService(this.firebaseApp, this.workerUrl);
      this.categoryService = new CategoryService(this.firebaseApp, this.workerUrl);
    }
    const groupId = this.groups.some(group => group.id === this.preferredGroupId) ? this.preferredGroupId : '';
    const userId = this.user?.uid ?? '';
    if (this.selectedGroupId !== groupId || this.contextUserId !== userId) {
      this.selectedGroupId = groupId;
      this.contextUserId = userId;
      this.onGroupChange();
    }
    if (changes['revision'] && !changes['revision'].firstChange && this.selectedGroupId) void this.refresh();
    if (changes['request'] && !changes['request'].firstChange && this.request) this.applyRequest(this.request);
    if (changes['categoryRevision'] && !changes['categoryRevision'].firstChange && this.selectedGroupId) void this.loadFilters();
  }

  amount(entry: ExpenseHistoryEntry): string { return this.format(entry.amountMinor, entry.currency); }
  impact(entry: ExpenseHistoryEntry): ReturnType<typeof recordedExpenseImpact> { return recordedExpenseImpact(entry, this.user?.uid ?? ''); }
  listImpact(entry: ExpenseHistoryEntry): { label: string; amount: string; positive: boolean } | undefined {
    const net = this.impact(entry).net;
    return net ? { label: this.text(net > 0 ? 'impactToReceive' : 'impactToPay'), amount: this.format(Math.abs(net), entry.currency), positive: net > 0 } : undefined;
  }
  paymentLabels(entry: ExpenseHistoryEntry): string { return `${this.text('paidBy')} : ${entry.payments.map(payment => this.memberLabel(payment.userId)).join(', ')}`; }
  format(amountMinor: number, currency: string): string { return formatMinor(amountMinor, currency, locale()); }
  displayDate(date: string): string { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)); }
  categoryDropdownOptions(): DropdownOption[] { return categoryDropdownOptions(this.categoryOptions(), category => categoryLabel(category.id, language(), category.label), this.text('allCategories')); }
  participantDropdownOptions(): DropdownOption[] { return [{ value: '', label: this.text('allParticipants') }, ...this.participantOptions().map(member => ({ value: member.userId, label: this.memberLabel(member.userId) }))]; }
  memberLabel(userId: string): string {
    if (userId === this.user?.uid) return this.text('me');
    return this.memberNames()[userId] || unnamedMemberLabel(expenseText('otherMember'), userId, this.participantOptions(), this.user?.uid);
  }
  groupOwnerId(): string { return this.groups.find(group => group.id === this.selectedGroupId)?.ownerId ?? ''; }
  groupName(): string { return this.groups.find(group => group.id === this.selectedGroupId)?.name ?? ''; }
  isReadOnly(): boolean { return this.readOnly || this.groups.find(group => group.id === this.selectedGroupId)?.status === 'archived'; }
  openDetail(expenseId: string): void {
    this.detailScrollY = window.scrollY;
    this.detailTrigger = document.querySelector<HTMLElement>(`#expense-${CSS.escape(expenseId)} summary`) ?? undefined;
    this.opened.set(new Set([expenseId]));
    this.detailChange.emit(true);
  }
  onToggle(expenseId: string, event: Event): void {
    const details = event.target as HTMLDetailsElement;
    if (details.open && !this.opened().has(expenseId)) {
      this.detailScrollY = window.scrollY;
      this.detailTrigger = details.querySelector('summary') ?? undefined;
    }
    const next = details.open ? new Set([expenseId]) : new Set(this.opened());
    if (!details.open) next.delete(expenseId);
    this.opened.set(next);
    this.detailChange.emit(next.size > 0);
  }
  closeDetail(restorePosition = true): void {
    const trigger = restorePosition ? this.detailTrigger : undefined;
    const scrollY = this.detailScrollY;
    this.opened.set(new Set());
    this.detailChange.emit(false);
    this.detailTrigger = undefined;
    if (trigger) requestAnimationFrame(() => {
      if (!trigger.isConnected) return;
      window.scrollTo(0, scrollY);
      trigger.focus({ preventScroll: true });
    });
  }
  categoryColorClass = categoryColorClass;
  async deleteExpense(entry: ExpenseHistoryEntry): Promise<void> {
    if (!this.service || !this.user || this.deleteBusy() || this.isReadOnly()) return;
    this.deleteBusy.set(true);
    try {
      await this.service.mutate(this.user, this.selectedGroupId, entry.id, 'DELETE', { expectedRevision: entry.revision });
      this.deleteConfirmId.set('');
      this.deleted.emit(entry.id);
      await this.refresh();
      this.message.set('deleted');
    } catch (error) { this.message.set(error instanceof Error && !(error instanceof TypeError) ? error.message : 'deleteFailed'); }
    finally { this.deleteBusy.set(false); }
  }
  private amountMinor(value: string): number | null {
    if (!value.trim()) return null;
    try { return parseMinor(value, this.groups.find(group => group.id === this.selectedGroupId)?.currency ?? 'CAD'); }
    catch { return NaN; }
  }
  amountRangeError(): 'invalidAmountRange' | null {
    const min = this.amountMinor(this.amountMin);
    const max = this.amountMinor(this.amountMax);
    if (Number.isNaN(min) || Number.isNaN(max) || (min !== null && max !== null && min > max)) return 'invalidAmountRange';
    return null;
  }
  private applyRequest(request: ExpenseHistoryRequest): void {
    this.targetExpenseId = request.expenseId ?? '';
    this.targetGroupId = this.selectedGroupId;
    this.search = request.search ?? '';
    if (this.targetExpenseId) { this.resetFilters(); return; }
    if (this.selectedGroupId) void this.refresh();
  }
  hasFilter(): boolean { return !!(this.searchTerm || this.from || this.to || this.selectedCategoryId || this.selectedParticipantId || this.amountMin || this.amountMax); }
  resetFilters(): void {
    this.search = '';
    this.searchTerm = '';
    this.from = '';
    this.to = '';
    this.amountMin = '';
    this.amountMax = '';
    this.selectedCategoryId = '';
    this.selectedParticipantId = '';
    void this.refresh();
  }
  removeFilter(filter: 'search' | 'from' | 'to' | 'category' | 'participant' | 'amountMin' | 'amountMax'): void {
    if (filter === 'search') { this.search = ''; this.searchTerm = ''; }
    else if (filter === 'from') this.from = '';
    else if (filter === 'to') this.to = '';
    else if (filter === 'category') this.selectedCategoryId = '';
    else if (filter === 'amountMin') this.amountMin = '';
    else if (filter === 'amountMax') this.amountMax = '';
    else this.selectedParticipantId = '';
    void this.refresh();
  }
  categoryFilterLabel(): string { return this.categoryLabel(this.selectedCategoryId, this.language(), this.categoryOptions().find(item => item.id === this.selectedCategoryId)?.label ?? this.selectedCategoryId); }
  participantFilterLabel(): string { return this.memberLabel(this.selectedParticipantId); }
  onGroupChange(): void {
    this.filterRequestId++;
    this.closeDetail(false);
    const params = this.route.snapshot.queryParamMap;
    const matchingLink = params.get('group') === this.selectedGroupId;
    const category = params.get('category') ?? '';
    this.selectedCategoryId = matchingLink && /^[A-Za-z0-9_-]{1,128}$/.test(category) ? category : '';
    const date = (value: string | null): string => value && selectedRange('days', value, value) ? value : '';
    this.from = matchingLink ? date(params.get('from')) : '';
    this.to = matchingLink ? date(params.get('to')) : '';
    if (this.from && this.to && this.from > this.to) { this.from = ''; this.to = ''; }
    this.selectedParticipantId = '';
    this.amountMin = '';
    this.amountMax = '';
    this.categoryOptions.set(categories);
    this.participantOptions.set([]);
    this.memberNames.set({});
    void this.loadFilters();
    void this.refresh();
  }

  private async loadFilters(): Promise<void> {
    const groupId = this.selectedGroupId;
    const requestId = ++this.filterRequestId;
    if (!groupId || !this.service || !this.categoryService) return;
    try {
      const [customCategories, members, names] = await Promise.all([
        this.categoryService.list(groupId), this.service.members(groupId),
        this.user && this.workerUrl ? loadSharedMemberProfiles(this.workerUrl, groupId, this.user).catch(() => []) : [],
      ]);
      if (requestId !== this.filterRequestId) return;
      this.categoryOptions.set([...categories, ...customCategories]);
      this.participantOptions.set(members);
      this.memberNames.set(Object.fromEntries(names.filter(item => item.displayName).map(item => [item.userId, item.displayName!])));
    } catch {
      if (requestId === this.filterRequestId) this.message.set('categoriesUnavailable');
    }
  }
  async refresh(): Promise<void> {
    this.searchTerm = this.search.trim();
    this.entries.set([]);
    this.opened.set(new Set());
    this.detailChange.emit(false);
    this.detailTrigger = undefined;
    this.scannedCount.set(0);
    this.last = undefined;
    this.hasMore.set(false);
    await this.load();
  }

  filterDate(value: string): string { return formatBrowserDateTime(value, BrowserDateTimeFormat.ShortDate, locale()) || value; }

  async loadMore(): Promise<void> { await this.load(); }

  private async load(): Promise<void> {
    const groupId = this.selectedGroupId;
    const requestId = ++this.requestId;
    this.message.set('');
    if (!groupId || !this.service || (this.from && this.to && this.from > this.to) || this.amountRangeError()) { this.busy.set(false); return; }
    this.busy.set(true);
    try {
      const amountMin = this.amountMinor(this.amountMin);
      const amountMax = this.amountMinor(this.amountMax);
      let cursor = this.last;
      let hasMore = false;
      const matches: ExpenseHistoryEntry[] = [];
      let scanned = 0;
      const target = !this.targetGroupId || this.targetGroupId === groupId ? this.targetExpenseId : '';
      const targetFound = () => matches.some(entry => entry.id === target);
      // Une dépense ouverte par un lien peut être ancienne : on lit l'historique jusqu'à elle.
      for (let pageNumber = 0; pageNumber < (this.hasFilter() ? 5 : 1) || (target && !targetFound()); pageNumber++) {
        const page = await this.service.history(groupId, cursor, this.from, this.to);
        if (requestId !== this.requestId) return;
        matches.push(...page.entries.filter(entry => matchesExpenseHistoryFilters(entry, {
          search: this.searchTerm,
          categoryId: this.selectedCategoryId,
          participantId: this.selectedParticipantId,
          minMinor: amountMin,
          maxMinor: amountMax,
        })));
        scanned += page.scanned;
        cursor = page.last;
        hasMore = page.hasMore;
        if (!hasMore) break;
      }
      this.entries.update(entries => {
        const seen = new Set(entries.map(entry => entry.id));
        const additions = matches.filter(entry => {
          if (seen.has(entry.id)) return false;
          seen.add(entry.id);
          return true;
        });
        return [...entries, ...additions];
      });
      if (target) {
        // Le lien ne s'applique qu'une fois : filtrer ensuite ne doit pas rouvrir la dépense.
        this.targetExpenseId = '';
        if (targetFound()) { this.opened.set(new Set([target])); this.detailChange.emit(true); }
        else this.message.set('expenseNotFound');
      }
      this.scannedCount.update(count => count + scanned);
      this.last = cursor;
      this.hasMore.set(hasMore);
    } catch {
      if (requestId === this.requestId) this.message.set('historyUnavailable');
    } finally {
      if (requestId === this.requestId) this.busy.set(false);
    }
  }
}
