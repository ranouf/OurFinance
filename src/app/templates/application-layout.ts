import { LucideDynamicIcon } from '@lucide/angular';
import { Component, ElementRef, HostListener, Input, OnDestroy, ViewChild, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import type { ExpenseHistoryEntry, ExpenseService } from '../core/firebase/expense-service';
import { App } from '../app';
import type { User } from 'firebase/auth';
import { type SharedMemberProfile, loadSharedMemberProfiles } from '../core/firebase/member-profile-service';
import { DropdownComponent, type DropdownOption } from '../shared/components/dropdown/dropdown.component';
import { groupDropdownOptions } from '../shared/components/dropdown/dropdown-options';
import { categoryDropdownIcon } from '../shared/utils/category-dropdown-options';
import { UiAutocomplete, type UiAutocompleteOption, type UiAutocompleteSection } from '../shared/components/ui-autocomplete/ui-autocomplete';
import { groupMemberCountLabel, t } from '../shared/utils/i18n';
import { provideOurFinanceIcons } from '../shared/icons/lucide-icons';
import { compactCurrencyIdentity } from '../shared/utils/currency';
import { UiDialog } from '../shared/components/ui-dialog/ui-dialog';
import { UiButton } from '../shared/components/ui-button/ui-button';
import { AppVersion } from '../features/app-update/app-version';
import { accountText } from '../features/account/account-text';

@Component({
  selector: 'app-nav-icon',
  imports: [LucideDynamicIcon],
  template: `<svg [lucideIcon]="iconName" [size]="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>`,
})
class NavIcon {
  @Input({ required: true }) name = '';
  @Input() size = 22;
  get iconName(): string {
    const icons: Record<string, string> = {
      home: 'house',
      groups: 'users-round',
      expenses: 'receipt-text',
      balances: 'shuffle',
      statistics: 'chart-no-axes-column',
      account: 'user-round',
      plus: 'plus',
      qr: 'qr-code',
      invite: 'user-round-plus',
    };
    return icons[this.name] ?? this.name;
  }
}

@Component({
  selector: 'app-application-layout',
  imports: [AppVersion, DropdownComponent, RouterLink, RouterLinkActive, RouterOutlet, UiAutocomplete, UiButton, UiDialog, NavIcon],
  providers: [provideOurFinanceIcons()],
  templateUrl: './application-layout.html',
  styleUrl: './application-layout.css',
})
export class ApplicationLayout implements OnDestroy {
  readonly app = inject(App);
  private readonly router = inject(Router);
  get signedIn(): boolean { return true; }
  get dashboardLayout(): boolean { return this.app.isDashboardRoute(); }
  get accountLayout(): boolean { return this.app.isAccountRoute(); }
  get hasGroups(): boolean { return this.app.groups().length > 0; }
  get canInvite(): boolean { return this.app.selectedGroup()?.ownerId === this.app.auth?.user()?.uid && !!this.app.workerUrl; }
  get userInitial(): string { return this.app.userInitial(); }
  get pageTitle(): string { return this.app.pageTitle(); }
  get groups() { return this.app.groups(); }
  get firebaseApp() { return this.app.firebaseApp; }
  get workerUrl(): string { return this.app.workerUrl || ''; }
  get memberNames() { return this.app.dashboardMemberNames(); }
  get userId(): string { return this.app.auth?.user()?.uid || ''; }
  get selectedGroupId(): string { return this.app.selectedGroupId(); }
  @ViewChild('profileMenu') profileMenu?: ElementRef<HTMLDetailsElement>;
  @ViewChild('quickMenu') quickMenu?: ElementRef<HTMLDetailsElement>;
  @ViewChild('groupPicker') groupPicker?: DropdownComponent;
  readonly t = t;
  readonly accountText = accountText;
  readonly accountSections = ['profile', 'preferences', 'security', 'data'] as const;
  get accountSection(): string { return this.app.accountSection(); }
  readonly searchOptions = signal<readonly UiAutocompleteOption[]>([]);
  readonly participantOptions = signal<readonly UiAutocompleteOption[]>([]);
  readonly searchBusy = signal(false);
  searchQuery = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchRequest = 0;
  @ViewChild(UiAutocomplete) private autocomplete?: UiAutocomplete;
  /** Groupe affiché quand le texte a été tapé ; vide sans recherche. */
  private searchedGroupId = '';
  /** Une recherche appartient à son groupe : elle repart de zéro quand il change. */
  private readonly groupSearchEffect = effect(() => {
    const groupId = this.app.selectedGroupId();
    if (this.searchedGroupId && groupId !== this.searchedGroupId) untracked(() => { this.autocomplete?.clear(); this.suggestExpenses(''); });
    // Texte tapé avant l'arrivée des groupes : il vaut pour le premier affiché.
    else if (groupId && !this.searchedGroupId && this.searchQuery) untracked(() => this.suggestExpenses(this.searchQuery));
  });
  private memberCacheUser = '';
  private readonly memberCache = new Map<string, { profiles: readonly SharedMemberProfile[]; retryAt: number }>();
  /** Un ajout ou un retrait de membre recharge les groupes : les participants connus sont relus. */
  private readonly memberCacheEffect = effect(() => { this.app.groups(); this.memberCache.clear(); });
  /** Une lecture en échec est retentée après une minute, sans relire les autres groupes à chaque frappe. */
  private async groupProfiles(groupId: string, user: User): Promise<readonly SharedMemberProfile[]> {
    if (this.memberCacheUser !== user.uid) { this.memberCache.clear(); this.memberCacheUser = user.uid; }
    const cached = this.memberCache.get(groupId);
    if (cached && Date.now() < cached.retryAt) return cached.profiles;
    const profiles = await loadSharedMemberProfiles(this.workerUrl, groupId, user).catch(() => []);
    if (this.memberCacheUser === user.uid) this.memberCache.set(groupId, { profiles, retryAt: profiles.length ? Infinity : Date.now() + 60_000 });
    return profiles;
  }
  searchSections(): readonly UiAutocompleteSection[] {
    const query = this.searchQuery.toLocaleLowerCase();
    return [
      { kind: 'expenses', title: t('navExpenses'), emptyLabel: t('noSearchExpenses'), options: this.searchOptions() },
      { kind: 'groups', title: t('navGroups'), emptyLabel: t('noSearchGroups'), options: this.groups.filter(group => group.name.toLocaleLowerCase().includes(query)).map(group => ({ id: group.id, title: group.name, detail: group.currency, icon: '⌂' })) },
      { kind: 'participants', title: t('searchParticipants'), emptyLabel: t('noSearchParticipants'), options: this.participantOptions() },
    ];
  }
  suggestExpenses(query: string): void {
    clearTimeout(this.searchTimer);
    const request = ++this.searchRequest;
    this.searchQuery = query;
    this.searchedGroupId = query ? this.selectedGroupId : '';
    this.searchOptions.set([]);
    this.participantOptions.set([]);
    this.searchBusy.set(!!query);
    if (!query || !this.firebaseApp || !this.selectedGroupId) { this.searchBusy.set(false); return; }
    this.searchTimer = setTimeout(() => { void this.loadSuggestions(query, request, this.selectedGroupId); }, 250);
  }
  private async loadSuggestions(query: string, request: number, groupId: string): Promise<void> {
    try {
      const { ExpenseService } = await import('../core/firebase/expense-service');
      const { searchExpenseOption } = await import('../shared/components/app-shell/search-expense-option');
      const service = new ExpenseService(this.firebaseApp!, this.workerUrl);
      const matches: ExpenseHistoryEntry[] = [];
      let after: Awaited<ReturnType<ExpenseService['history']>>['last'];
      let hasMore = true;
      while (hasMore && request === this.searchRequest && groupId === this.selectedGroupId) {
        const page = await service.history(groupId, after);
        matches.push(...page.entries.filter(entry => entry.description.toLocaleLowerCase().includes(query.toLocaleLowerCase())));
        after = page.last;
        hasMore = page.hasMore && !!after;
      }
      if (request === this.searchRequest && groupId === this.selectedGroupId) this.searchOptions.set(matches.map(entry => searchExpenseOption(entry, this.memberNames, this.userId)));
      if (request === this.searchRequest) this.searchBusy.set(false);
      const user = this.app.auth?.user();
      const members = user && this.workerUrl
        ? (await Promise.all(this.groups.map(async group => (await this.groupProfiles(group.id, user)).map(profile => ({ ...profile, groupId: group.id, groupName: group.name }))))).flat()
        : [];
      if (request === this.searchRequest) {
        const profiles = [...members];
        const currentGroup = this.groups.find(group => group.id === groupId);
        for (const [userId, displayName] of Object.entries(this.memberNames)) {
          if (currentGroup && !profiles.some(profile => profile.groupId === groupId && profile.userId === userId)) profiles.push({ userId, displayName, groupId, groupName: currentGroup.name });
        }
        this.participantOptions.set(profiles.filter(profile => profile.displayName?.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(profile => ({ id: profile.userId, groupId: profile.groupId, title: profile.displayName!, detail: profile.groupName })));
      }
    } catch { if (request === this.searchRequest) this.searchOptions.set([]); }
    finally { if (request === this.searchRequest) this.searchBusy.set(false); }
  }
  selectSearchResult(result: { kind: UiAutocompleteSection['kind']; option: UiAutocompleteOption }): void {
    const { kind, option } = result;
    if (kind === 'expenses') this.app.openExpense(option.id);
    else void this.router.navigate(['/groups'], { queryParams: { group: option.groupId ?? option.id, view: 'detail', ...(kind === 'participants' ? { tab: 'members' } : {}) } });
  }
  showMoreSearch(kind: UiAutocompleteSection['kind']): void {
    if (kind === 'expenses') this.app.searchExpenses(this.searchQuery);
    else void this.router.navigate(['/groups'], { queryParams: { search: this.searchQuery, ...(kind === 'participants' ? { view: 'members' } : {}) } });
  }
  ngOnDestroy(): void { clearTimeout(this.searchTimer); this.searchRequest++; }
  groupOptions(): readonly DropdownOption[] {
    // Un groupe archivé se consulte depuis Groupes : il ne peut pas devenir le groupe courant.
    const groups = this.groups.filter(group => group.status === 'active');
    return groupDropdownOptions(groups, undefined, true).map((option, index) => {
      const group = groups[index];
      const currency = compactCurrencyIdentity(group.currency);
      return {
        ...option,
        label: currency.flagSrc ? `${group.name} (${currency.symbol}` : `${group.name} (${currency.symbol})`,
        suffixIconSrc: currency.flagSrc || undefined,
        cardTitle: group.name,
        detail: `${groupMemberCountLabel(group.memberCount ?? 1)} · ${group.currency}`,
        amount: undefined,
        iconName: categoryDropdownIcon(group.iconId || 'home') || 'house',
      };
    });
  }
  onGroupChange(groupId: string): void {
    this.app.requestGroupSelection(groupId);
    queueMicrotask(() => this.groupPicker?.writeValue(this.selectedGroupId));
  }
  @HostListener('document:click', ['$event']) closeMenuOutside(event: MouseEvent): void {
    const menu = this.profileMenu?.nativeElement;
    if (menu && !menu.contains(event.target as Node)) menu.open = false;
    const quickMenu = this.quickMenu?.nativeElement;
    if (quickMenu && !quickMenu.contains(event.target as Node)) quickMenu.open = false;
  }
  @HostListener('document:keydown.escape') closeMenuOnEscape(): void {
    if (this.profileMenu?.nativeElement?.open) this.closeProfileMenu();
    if (this.quickMenu?.nativeElement?.open) { this.quickMenu.nativeElement.open = false; this.quickMenu.nativeElement.querySelector('summary')?.focus(); }
  }
  closeProfileMenu(): void {
    const menu = this.profileMenu?.nativeElement;
    if (!menu) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
  closeQuickMenu(): void { if (this.quickMenu?.nativeElement) this.quickMenu.nativeElement.open = false; }
}
