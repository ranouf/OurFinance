import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { Group } from '../../../core/firebase/group-model';
import { t } from '../../utils/i18n';

@Component({
  selector: 'app-nav-icon',
  template: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    @switch (name) {
      @case ('home') { <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /> }
      @case ('groups') { <circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2zM17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 5v1" /> }
      @case ('expenses') { <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /> }
      @case ('statistics') { <path d="M3 21h18M5 17h3v4H5zM11 11h3v10h-3zM17 5h3v16h-3z" /> }
      @case ('balances') { <use href="/illustrations/lucide-actions.svg#shuffle" /> }
      @case ('account') { <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0z" /> }
    }
  </svg>`,
})
class NavIcon { @Input({ required: true }) name = ''; }

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, NavIcon],
  template: `
    <div class="pop-app-shell min-h-screen text-pop-text">
      @if (signedIn) {
        <img class="pop-footer-frieze pointer-events-none fixed bottom-[5.5rem] right-0 -z-10 h-auto w-[min(90vw,34rem)] sm:w-[min(48vw,42rem)] lg:bottom-0" src="/illustrations/footer-paris-houses.png" alt="" aria-hidden="true" />
        <aside class="pop-sidebar fixed inset-y-0 left-0 z-20 hidden w-56 overflow-hidden border-r border-pop-border px-4 py-7 lg:flex lg:flex-col" [class.lg:w-64]="dashboardLayout" [attr.aria-label]="t('navLabel')">
          <a class="mb-10 flex items-center gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-pop-primary" routerLink="/dashboard">
            <img src="/illustrations/ourfinance-mark.svg" width="40" height="40" alt="" />
            <span class="text-lg font-black tracking-tight text-pop-primary-dark">ourfinance.</span>
          </a>
          <nav class="space-y-2" [attr.aria-label]="t('navLabel')">
            <a class="pop-nav-link" routerLink="/dashboard" routerLinkActive="pop-nav-active"><app-nav-icon name="home" />{{ t('navHome') }}</a>
            <a class="pop-nav-link" routerLink="/groups" routerLinkActive="pop-nav-active"><app-nav-icon name="groups" />{{ t('navGroups') }}</a>
            <a class="pop-nav-link" routerLink="/expenses" routerLinkActive="pop-nav-active"><app-nav-icon name="expenses" />{{ t('navExpenses') }}</a>
            <a class="pop-nav-link" routerLink="/balances" routerLinkActive="pop-nav-active"><app-nav-icon name="balances" />{{ t('navBalances') }}</a>
            <a class="pop-nav-link" routerLink="/statistics" routerLinkActive="pop-nav-active"><app-nav-icon name="statistics" />{{ t('navStatistics') }}</a>
          </nav>
          <div class="mt-auto h-36" aria-hidden="true"></div>
          <img class="pointer-events-none absolute bottom-0 left-0 w-56" [class.w-64]="dashboardLayout" src="/illustrations/sidebar-paris-cafe.webp" alt="" />
        </aside>
      }
      <div [class.lg:pl-56]="signedIn && !dashboardLayout" [class.lg:pl-64]="signedIn && dashboardLayout">
        @if (signedIn) {
          <header class="relative z-40 bg-transparent" [class.dashboard-shell-header]="dashboardLayout" [class.groups-mobile-header]="compactGroupsHeader">
            <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-7 lg:flex-nowrap lg:px-8" [class.lg:max-w-none]="dashboardLayout" [class.max-lg:flex-nowrap]="compactGroupsHeader">
              @if (compactGroupsHeader) {
                <a class="flex items-center gap-1.5 lg:hidden" routerLink="/dashboard"><img src="/illustrations/ourfinance-mark.svg" width="34" height="34" alt="" /><strong class="max-[180px]:sr-only text-base font-black text-pop-primary-dark">ourfinance.</strong></a>
              } @else {
                <a class="flex min-h-11 items-center gap-1.5 lg:hidden" routerLink="/dashboard"><img src="/illustrations/ourfinance-mark.svg" width="34" height="34" alt="" /><strong class="max-[180px]:sr-only text-base font-black text-pop-primary-dark">ourfinance.</strong></a>
              }
              @if (!dashboardLayout) { <span class="hidden font-black text-pop-primary-dark lg:block">{{ pageTitle }}</span> }
              @if (groups.length) {
                <div class="order-3 flex min-w-0 w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-end lg:order-none lg:w-auto lg:flex-1" [class.max-lg:hidden]="compactGroupsHeader" [class.max-sm:hidden]="dashboardLayout">
                  @if (showExpenseSearch) { <form class="pop-header-search" role="search" (submit)="submitSearch($event)">
                    <label class="sr-only" for="global-expense-search">{{ t('searchExpenses') }}</label>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>
                    <input id="global-expense-search" type="search" name="globalExpenseSearch" [value]="searchText" (input)="onSearchInput($event)" [placeholder]="t('searchExpenses')" />
                    <button class="sr-only focus:not-sr-only" type="submit">{{ t('search') }}</button>
                  </form> }
                  <label class="pop-group-picker"><span class="sr-only">{{ t('chooseGroup') }}</span><select [value]="selectedGroupId" (change)="onGroupChange($event)">@for (group of groups; track group.id) { <option [value]="group.id" [selected]="group.id === selectedGroupId">{{ group.name }} · {{ group.currency }}</option> }</select></label>
                </div>
              }
              <details #profileMenu class="relative order-2 group lg:order-none">
                <summary class="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-2xl px-1 focus-visible:outline-2 focus-visible:outline-pop-primary [&::-webkit-details-marker]:hidden">
                  <span class="sr-only">{{ t('navAccount') }}</span>
                  <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-pop-coral font-black text-white" aria-hidden="true">{{ userInitial }}</span>
                </summary>
                <div class="absolute right-0 top-full z-50 mt-2 min-w-44 max-[195px]:min-w-0 max-[195px]:w-[calc(100vw-2rem)] rounded-2xl border border-pop-border bg-white p-2 shadow-xl">
                  <a class="flex min-h-11 items-center rounded-xl px-3 text-sm font-bold hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary" routerLink="/account/profile">{{ t('navAccount') }}</a>
                  <a class="flex min-h-11 items-center rounded-xl px-3 text-sm font-bold hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary" routerLink="/account/preferences">{{ t('preferences') }}</a>
                  <button class="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-bold hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary" type="button" (click)="signOut.emit()">{{ t('logout') }}</button>
                </div>
              </details>
            </div>
          </header>
        }
        <main class="mx-auto max-w-6xl px-4 max-[180px]:px-1 max-[180px]:[overflow-wrap:anywhere] py-5 sm:px-7 sm:py-8" [class.lg:max-w-none]="dashboardLayout" [class.pb-28]="signedIn" [class.sm:pb-28]="signedIn" [class.lg:px-8]="signedIn"><ng-content /></main>
      </div>
      @if (signedIn) {
        <nav class="fixed max-[240px]:static inset-x-0 bottom-0 z-30 border-t border-pop-border bg-white px-2 pt-1.5 pb-[calc(.4rem+env(safe-area-inset-bottom))] shadow-[0_-8px_30px_#30275212] lg:hidden" [attr.aria-label]="t('navLabel')">
          <div class="mx-auto grid max-w-lg grid-cols-5 max-[240px]:grid-cols-2 gap-1">
            <a class="pop-bottom-link" routerLink="/dashboard" routerLinkActive="pop-bottom-active"><app-nav-icon name="home" />{{ t('navHome') }}</a>
            <a class="pop-bottom-link" routerLink="/groups" routerLinkActive="pop-bottom-active"><app-nav-icon name="groups" />{{ t('navGroups') }}</a>
            <details #quickMenu class="pop-bottom-quick-menu relative flex items-center justify-center">
              <summary role="button" class="flex min-h-12 cursor-pointer list-none items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-pop-primary-dark [&::-webkit-details-marker]:hidden" [attr.aria-label]="t('quickActions')" [attr.aria-expanded]="quickMenu.open"><span class="flex h-11 w-11 items-center justify-center rounded-full bg-pop-coral text-white shadow-md" aria-hidden="true"><svg class="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14" /></svg></span></summary>
              <div class="absolute bottom-[calc(100%+1rem)] left-1/2 z-50 w-[min(19rem,calc(100vw-2rem))] -translate-x-1/2 rounded-[1.4rem] border border-pop-border bg-white p-2 text-pop-text shadow-[0_18px_50px_#30275240]" [attr.aria-label]="t('quickActions')">
                @if (hasGroups) { <a class="pop-quick-action" routerLink="/expenses" [queryParams]="{ group: selectedGroupId, action: 'add' }" (click)="closeQuickMenu()"><span class="pop-quick-action-icon bg-pop-peach text-pop-coral"><app-nav-icon name="expenses" /></span>{{ t('addExpenseAction') }}</a> }
                <a class="pop-quick-action" routerLink="/groups" [queryParams]="{ action: 'create' }" (click)="closeQuickMenu()"><span class="pop-quick-action-icon bg-pop-lavender text-pop-primary-dark"><app-nav-icon name="groups" /></span>{{ t('createGroup') }}</a>
                <a class="pop-quick-action" routerLink="/groups" [queryParams]="{ action: 'join' }" (click)="closeQuickMenu()"><span class="pop-quick-action-icon bg-pop-lavender text-pop-primary-dark"><svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="7" height="7" rx="1"/><rect x="15" y="2" width="7" height="7" rx="1"/><rect x="2" y="15" width="7" height="7" rx="1"/><path d="M15 15h3v3h-3zM22 15v3h-3M15 22h3m4-3v3h-3"/></svg></span>{{ t('joinGroupAction') }}</a>
                @if (hasGroups) { <a class="pop-quick-action" routerLink="/balances" [queryParams]="{ view: 'form' }" (click)="closeQuickMenu()"><span class="pop-quick-action-icon bg-pop-mint-soft text-pop-primary-dark"><app-nav-icon name="balances" /></span>{{ t('recordSettlementAction') }}</a> }
                @if (canInvite) { <a class="pop-quick-action" routerLink="/groups" [queryParams]="{ action: 'invite', group: selectedGroupId }" (click)="closeQuickMenu()"><span class="pop-quick-action-icon bg-pop-peach text-pop-primary-dark"><svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m4-6v8m-4-4h8"/></svg></span>{{ t('inviteQrAction') }}</a> }
              </div>
            </details>
            <a class="pop-bottom-link" routerLink="/expenses" routerLinkActive="pop-bottom-active"><app-nav-icon name="expenses" />{{ t('navExpenses') }}</a>
            <a class="pop-bottom-link" routerLink="/statistics" routerLinkActive="pop-bottom-active"><app-nav-icon name="statistics" />{{ t('navStatistics') }}</a>
          </div>
        </nav>
      }
    </div>
  `,
  styles: [`
    .pop-app-shell { position:relative; isolation:isolate; background:linear-gradient(115deg,#efe9ff 0%,#ebe3fc 48%,#f4eafa 100%); }
    .pop-sidebar { background:linear-gradient(180deg,#faf4fd 0%,#f5ecfc 55%,#f0e5fb 100%); }
    .pop-footer-frieze { max-height:40vh; object-fit:contain; object-position:right bottom; }
    .pop-nav-link { display:flex; align-items:center; gap:.75rem; min-height:2.75rem; border-radius:.75rem; padding:0 .75rem; color:var(--color-pop-text); font-weight:750; font-size:.9rem; }
    .pop-nav-link:hover, .pop-nav-link:focus-visible, .pop-nav-active { background:var(--color-pop-lavender); color:var(--color-pop-primary-dark); }
    .pop-nav-link app-nav-icon { display:flex; width:1.35rem; justify-content:center; }
    .pop-bottom-link { display:flex; min-height:3.35rem; flex-direction:column; align-items:center; justify-content:center; gap:.1rem; border-radius:.7rem; color:var(--color-pop-muted); font-size:.62rem; font-weight:750; text-align:center; }
    .pop-bottom-link app-nav-icon { display:flex; }
    .pop-bottom-active { color:var(--color-pop-primary-dark); }
    .pop-bottom-link:focus-visible { outline:2px solid var(--color-pop-primary); outline-offset:2px; }
    .pop-quick-action { display:flex; align-items:center; gap:.75rem; min-height:3.25rem; border-radius:1rem; padding:.35rem .6rem; font-size:.875rem; font-weight:800; color:var(--color-pop-text); }
    .pop-quick-action:hover, .pop-quick-action:focus-visible { background:var(--color-pop-lavender); outline:none; }
    .pop-quick-action:focus-visible { box-shadow:inset 0 0 0 2px var(--color-pop-primary); }
    .pop-quick-action-icon { display:flex; width:2.4rem; height:2.4rem; flex:none; align-items:center; justify-content:center; border-radius:.85rem; }
    .pop-header-search { display:flex; align-items:center; gap:.5rem; min-width:0; width:100%; max-width:18rem; min-height:2.75rem; border:1px solid var(--color-pop-border); border-radius:999px; background:white; padding:0 .8rem; box-shadow:0 4px 12px #6455ec14; }
    .pop-header-search:focus-within, .pop-group-picker:focus-within { outline:2px solid var(--color-pop-primary); outline-offset:2px; }
    .pop-header-search svg { width:1.1rem; height:1.1rem; flex:none; color:var(--color-pop-primary-dark); }
    .pop-header-search input { min-width:0; width:100%; background:transparent; outline:none; font-size:.82rem; }
    .pop-group-picker { min-width:0; max-width:13rem; border:1px solid var(--color-pop-border); border-radius:999px; background:white; padding:.45rem .7rem; }
    .pop-group-picker select { max-width:100%; background:transparent; font-size:.78rem; font-weight:800; outline:none; }
    @media (min-width:1280px) { .dashboard-shell-header { position:absolute; top:0; right:0; left:16rem; background:transparent; } .dashboard-shell-header > div { justify-content:flex-end; } }
    @media (max-width:1023px) { .groups-mobile-header { background:transparent; } }
    @media (max-width:639px) { .pop-header-search { max-width:none; } .pop-group-picker { max-width:none; } }
  `],
})
export class AppShell {
  @Input() signedIn = false;
  @Input() dashboardLayout = false;
  @Input() hasGroups = false;
  @Input() canInvite = false;
  @Input() userInitial = '?';
  @Input() userName = '';
  @Input() pageTitle = '';
  @Input() groups: readonly Group[] = [];
  @Input() selectedGroupId = '';
  @Input() showExpenseSearch = true;
  @Input() compactGroupsHeader = false;
  @Output() signOut = new EventEmitter<void>();
  @Output() groupSelected = new EventEmitter<string>();
  @Output() searchRequested = new EventEmitter<string>();
  @ViewChild('profileMenu') profileMenu?: ElementRef<HTMLDetailsElement>;
  @ViewChild('quickMenu') quickMenu?: ElementRef<HTMLDetailsElement>;
  readonly t = t;
  searchText = '';
  onSearchInput(event: Event): void { this.searchText = (event.target as HTMLInputElement).value; }
  submitSearch(event: Event): void { event.preventDefault(); this.searchRequested.emit(this.searchText.trim()); }
  onGroupChange(event: Event): void { const select = event.target as HTMLSelectElement; const requested = select.value; select.value = this.selectedGroupId; this.groupSelected.emit(requested); }
  @HostListener('document:click', ['$event']) closeMenuOutside(event: MouseEvent): void {
    const menu = this.profileMenu?.nativeElement;
    if (menu && !menu.contains(event.target as Node)) menu.open = false;
    const quickMenu = this.quickMenu?.nativeElement;
    if (quickMenu && !quickMenu.contains(event.target as Node)) quickMenu.open = false;
  }
  @HostListener('document:keydown.escape') closeMenuOnEscape(): void {
    if (this.profileMenu?.nativeElement) this.profileMenu.nativeElement.open = false;
    if (this.quickMenu?.nativeElement?.open) { this.quickMenu.nativeElement.open = false; this.quickMenu.nativeElement.querySelector('summary')?.focus(); }
  }
  closeQuickMenu(): void { if (this.quickMenu?.nativeElement) this.quickMenu.nativeElement.open = false; }
}
