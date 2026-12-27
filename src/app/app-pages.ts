import { LucideDynamicIcon } from '@lucide/angular';
import { FieldComponent } from './shared/components/field/field.component';
import { ControlErrorsComponent } from './shared/components/control-errors/control-errors.component';
import { DropdownComponent, type DropdownOption } from './shared/components/dropdown/dropdown.component';
import { currencyDropdownOptions } from './shared/components/dropdown/dropdown-options';
import { UiGroupCard } from './shared/components/ui-group-card/ui-group-card';
import { TextInputComponent } from './shared/components/input/text-input.component';
import { TextareaComponent } from './shared/components/textarea/textarea.component';
import { InputComponent } from './shared/components/input/input.component';
import { UiButton } from './shared/components/ui-button/ui-button';
import { UiControlDirective } from './shared/components/ui-field/ui-control.directive';
import { UiButtonLinkDirective, UiMoreLinkDirective } from './shared/components/ui-link/ui-link.directives';
import { UiAlert } from './shared/components/ui-alert/ui-alert';
import { UiSectionNavigation } from './shared/components/ui-section-navigation/ui-section-navigation';
import { Component, ElementRef, OnDestroy, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationSkipped, NavigationSkippedCode, Router, RouterLink } from '@angular/router';
import { filter, scan } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from './app';
import { LoginPage } from './login-page';
import { groupMemberCountLabel, language, locale, t } from './shared/utils/i18n';
import { categoryById, categoryColorClass, categoryColors, categoryIcons } from './shared/utils/categories';
import { categoryDropdownIcon } from './shared/utils/category-dropdown-options';
import { GroupOverview } from './features/groups/group-overview';
import { ActivityHistory } from './features/activity/activity-history';
import { GroupCurrencyPanel } from './features/groups/group-currency-panel';
import { GroupLifecyclePanel } from './features/groups/group-lifecycle-panel';
import { GroupMetadataPanel } from './features/groups/group-metadata-panel';
import { groupMetadataText } from './features/groups/group-metadata-text';
import { UiTabs } from './shared/components/ui-tabs/ui-tabs';
import { groupsPageText } from './features/groups/groups-page-text';
import { QrInvitationPanel } from './features/groups/qr-invitation-panel';
import { QrJoinScanner } from './features/groups/qr-join-scanner';
import { InviteAcceptanceCard } from './features/groups/invite-acceptance-card';
import { CategoryManager } from './features/categories/category-manager';
import { ExpenseHistory } from './features/expenses/expense-history';
import { StatisticsSummary } from './features/statistics/statistics-summary';
import { codeInviteUrl, validateInviteLink } from './core/firebase/pending-invite';
import { UiBanner } from './shared/components/ui-banner/ui-banner';
import { PublicScene } from './shared/components/public-scene/public-scene';
import { AuthPageTemplate } from './templates/auth-page-template';
import { UiMetricCard } from './shared/components/ui-metric-card/ui-metric-card';
import { compactCurrencyIdentity } from './shared/utils/currency';

@Component({
  imports: [LucideDynamicIcon, UiButton, UiAlert, UiButtonLinkDirective, UiControlDirective, UiMoreLinkDirective, RouterLink, GroupOverview, QrInvitationPanel, AuthPageTemplate, UiBanner],
  template: `
    <app-auth-page-template [showBanner]="false">
    <div class="dashboard-page relative" [class.xl:pt-14]="app.groupsBusy() || app.groupsError() || !app.selectedGroup()">
      <header class="dashboard-greeting mb-[.9rem] sm:hidden" [class.max-sm:hidden]="!!app.selectedGroup()"><h1 class="text-[clamp(2rem,4vw,3rem)] font-[1000] leading-[1.05] text-pop-text">{{ t('dashboardHello') }} !</h1><p class="mt-[.35rem] text-[clamp(.95rem,1.35vw,1.15rem)] font-extrabold text-pop-text">{{ t('dashboardIntro') }}</p></header>
      @if (app.groupsBusy()) {
        <app-ui-alert variant="info" class="mt-6">{{ t('loadingGroupList') }}</app-ui-alert>
      } @else if (app.groupsError()) {
        <app-ui-alert variant="error" class="mt-6">{{ t('groupsUnavailable') }}</app-ui-alert>
        <app-ui-button variant="outline" type="button" class="mt-3" (click)="app.refreshGroups()">{{ t('retry') }}</app-ui-button>
      } @else if (app.selectedGroup(); as group) {
        <section class="dashboard-mobile-hero sm:hidden" [attr.aria-label]="t('dashboardHello')">
          <app-ui-banner mobileBreakpoint="xl" desktopSrc="/illustrations/dashboard-welcome-desktop-v5.webp" mobileSrc="/illustrations/dashboard-welcome-mobile-landscape.webp" mobileOverhangSrc="/illustrations/dashboard-welcome-mobile-landscape-overhang.webp">
            <h1 class="text-[clamp(1.3rem,6vw,1.9rem)] font-black leading-[1.02]">{{ t('dashboardHello') }} !</h1><p class="mt-2 text-[clamp(.6rem,2.5vw,.9rem)] font-semibold leading-snug">{{ t('dashboardIntro') }}</p>
          </app-ui-banner>
        </section>
        <section class="dashboard-cloud relative mt-3 hidden flex-col gap-3 text-white sm:mt-5 sm:grid sm:grid-cols-[minmax(0,42fr)_minmax(0,58fr)] sm:gap-4 xl:mt-[3.75rem] xl:block" [attr.aria-label]="t('myBalance')">
          <div class="flex justify-center sm:items-center xl:hidden">
            <img class="pointer-events-none block h-auto w-full object-contain" src="/illustrations/dashboard-welcome-mobile.webp" alt="" />
          </div>
          <div class="relative z-10 rounded-[1.5rem] bg-pop-primary px-4 py-4 shadow-[0_12px_30px_#6455ec30] sm:self-center xl:hidden">
            <p class="text-lg font-black">{{ group.name }} <span class="text-xs font-bold">· {{ group.currency }}</span></p>
            <div class="mt-2 flex -space-x-2" role="group" [attr.aria-label]="t('whoOwes')">@for (item of app.dashboardActiveMembers(); track item.userId) { @if (app.dashboardMemberName(item.userId); as name) { <span class="group relative flex size-9 items-center justify-center rounded-full border-2 border-white bg-pop-peach text-sm font-black text-pop-primary-dark shadow-md outline-none focus-visible:ring-2 focus-visible:ring-pop-sun" tabindex="0" [attr.aria-label]="name + ' · ' + memberBalanceLabel(item.balanceMinor) + ' ' + app.formatDashboardMinor(item.balanceMinor)">{{ name.slice(0, 1).toLocaleUpperCase() }}<span class="pointer-events-none absolute bottom-full left-0 mb-2 hidden min-w-max rounded-xl bg-pop-text px-3 py-2 text-xs font-bold text-white shadow-lg group-hover:block group-focus:block">{{ name }} · {{ memberBalanceLabel(item.balanceMinor) }} {{ app.formatDashboardMinor(item.balanceMinor) }}</span></span> } }</div>
            @if (app.balanceBusy()) { <app-ui-alert variant="info" class="mt-2">{{ t('loadingBalances') }}</app-ui-alert> }
            @else if (app.balanceError()) { <app-ui-alert variant="error" class="mt-2">{{ t('balancesUnavailable') }}</app-ui-alert> }
            @else { <p class="mt-2 text-xs text-white/85">{{ balancePhrase() }}</p><strong class="block text-2xl font-black">{{ balanceMagnitude() }}</strong>
              <div class="mt-3 grid grid-cols-3 gap-2 border-t border-white/25 pt-2 text-left"><div><span class="block text-[10px] text-white/80">{{ t('groupSpentThisMonth') }}</span><strong class="text-xs">{{ app.monthlySpent() }}</strong></div><div><span class="block text-[10px] text-white/80">{{ t('myShareThisMonth') }}</span><strong class="text-xs">{{ app.monthlyOwed() }}</strong></div><div><span class="block text-[10px] text-white/80">{{ t('paidByMeThisMonth') }}</span><strong class="text-xs">{{ app.monthlyPaid() }}</strong></div></div> }
          </div>
          <div class="relative hidden xl:block">
            <img class="pointer-events-none block h-auto w-full xl:aspect-[1205/247] xl:object-cover" src="/illustrations/dashboard-welcome-desktop-v5.webp" alt="" />
            <div class="absolute inset-y-0 left-[53%] right-0 flex min-w-0 flex-col justify-center px-4 pt-4 pb-2 2xl:px-8"><h2 class="break-words text-xl font-black 2xl:text-3xl">{{ group.name }}</h2>
              <div class="mt-1 flex -space-x-2" role="group" [attr.aria-label]="t('whoOwes')">@for (item of app.dashboardActiveMembers(); track item.userId) { @if (app.dashboardMemberName(item.userId); as name) { <span class="group relative flex size-8 items-center justify-center rounded-full border-2 border-white bg-pop-peach text-sm font-black text-pop-primary-dark shadow-md outline-none focus-visible:ring-2 focus-visible:ring-pop-sun 2xl:size-9" tabindex="0" [attr.aria-label]="name + ' · ' + memberBalanceLabel(item.balanceMinor) + ' ' + app.formatDashboardMinor(item.balanceMinor)">{{ name.slice(0, 1).toLocaleUpperCase() }}<span class="pointer-events-none absolute bottom-full left-0 mb-2 hidden min-w-max rounded-xl bg-pop-text px-3 py-2 text-xs font-bold text-white shadow-lg group-hover:block group-focus:block">{{ name }} · {{ memberBalanceLabel(item.balanceMinor) }} {{ app.formatDashboardMinor(item.balanceMinor) }}</span></span> } }</div>
              @if (app.balanceBusy()) { <app-ui-alert variant="info" class="mt-2">{{ t('loadingBalances') }}</app-ui-alert> } @else if (app.balanceError()) { <app-ui-alert variant="error" class="mt-2">{{ t('balancesUnavailable') }}</app-ui-alert> } @else { <p class="mt-1 text-xs text-white/85">{{ balancePhrase() }}</p><strong class="text-2xl 2xl:text-3xl">{{ balanceMagnitude() }}</strong><div class="mt-1 grid grid-cols-3 gap-2 border-t border-white/25 pt-1.5"><div><span class="block text-[9px] text-white/80 2xl:text-[10px]">{{ t('groupSpentThisMonth') }}</span><strong class="text-xs 2xl:text-sm">{{ app.monthlySpent() }}</strong></div><div><span class="block text-[9px] text-white/80 2xl:text-[10px]">{{ t('myShareThisMonth') }}</span><strong class="text-xs 2xl:text-sm">{{ app.monthlyOwed() }}</strong></div><div><span class="block text-[9px] text-white/80 2xl:text-[10px]">{{ t('paidByMeThisMonth') }}</span><strong class="text-xs 2xl:text-sm">{{ app.monthlyPaid() }}</strong></div></div> }
            </div>
          </div>
        </section>
        <div class="flex flex-col">
        <nav class="order-3 mt-5 hidden gap-2 sm:order-1 sm:grid sm:grid-cols-3 sm:gap-3 lg:gap-5 2xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(7rem,.65fr)]" [attr.aria-label]="t('quickActions')">
          <a class="dashboard-action dashboard-action-coral" routerLink="/expenses" [queryParams]="{ group: app.selectedGroupId(), action: 'add' }"><span class="dashboard-action-icon dashboard-action-icon-coral" aria-hidden="true"><svg lucideIcon="plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg></span><strong>{{ t('addExpenseAction') }}</strong></a>
          @if (app.auth?.user()?.uid === group.ownerId && app.workerUrl) { <button class="dashboard-action dashboard-action-lavender text-left" type="button" (click)="openInvite()"><span class="dashboard-action-icon" aria-hidden="true"><svg lucideIcon="user-round-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg></span><strong>{{ t('inviteQrAction') }}</strong><svg lucideIcon="qr-code" class="ml-auto size-[1.85rem] shrink-0 text-[#7954dd]" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg></button> } @else { <a class="dashboard-action dashboard-action-lavender" routerLink="/groups" fragment="qr-invitations"><span class="dashboard-action-icon" aria-hidden="true"><svg lucideIcon="user-round-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg></span><span><strong class="block">{{ t('inviteQrAction') }}</strong><small class="text-xs font-normal">{{ t('inviteOwnerHelp') }}</small></span></a> }
          <a class="dashboard-action dashboard-action-lavender hidden sm:flex" routerLink="/balances"><span class="dashboard-action-icon" aria-hidden="true"><svg lucideIcon="shuffle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg></span><strong>{{ t('settleAction') }}</strong></a>
          <img class="hidden h-24 w-full object-contain 2xl:block" src="/illustrations/dashboard-calendar.svg" alt="" aria-hidden="true" />
        </nav>
        <div class="dashboard-summary-grid contents sm:order-2 sm:mt-5 sm:grid sm:gap-4 lg:mt-6 lg:grid-cols-[.95fr_1.08fr_1.08fr] lg:gap-5">
          <section class="order-4 mt-5 min-w-0 rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card sm:order-2 sm:mt-0 lg:order-1" [attr.aria-label]="t('whoOwes')">
            <h2 class="flex items-center gap-2 text-lg font-extrabold tracking-tight"><svg lucideIcon="scale" class="size-5 shrink-0 text-pop-primary-dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>{{ t('whoOwes') }}</h2>
            @if (app.balanceBusy()) { <app-ui-alert variant="info" class="mt-4">{{ t('loadingBalances') }}</app-ui-alert> }
            @else if (app.balanceError()) { <app-ui-alert variant="error" class="mt-4">{{ t('balancesUnavailable') }}</app-ui-alert> }
            @else if ((group.memberCount ?? 1) <= 1) { <p class="mt-4 text-sm text-pop-muted">{{ t('dashboardPersonal') }}</p> }
            @else if (!app.dashboardSuggestedTransfers().length) { <p class="mt-4 text-sm text-pop-muted">{{ t('dashboardBalanced') }}</p> }
            @else { <p class="mt-2 text-xs text-pop-muted">{{ t('suggestedTransfers') }}</p><ul class="mt-3 divide-y divide-pop-border">
              @for (item of app.dashboardSuggestedTransfers(); track item.fromUserId + item.toUserId) {
                <li class="flex min-h-12 items-center gap-2 py-1.5 text-sm"><span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pop-peach to-pop-lavender font-black text-pop-primary-dark" aria-hidden="true">{{ app.dashboardMemberName(item.fromUserId).slice(0, 1).toLocaleUpperCase() }}</span><span class="min-w-0 flex-1 font-bold">{{ app.dashboardMemberName(item.fromUserId) }} {{ t('owes') }} {{ app.dashboardMemberName(item.toUserId) }}</span><strong class="shrink-0 rounded-full bg-pop-mint-soft px-2.5 py-1 text-xs text-emerald-700">{{ app.formatDashboardMinor(item.amountMinor) }}</strong></li>
              }
            </ul> }
          </section>
          <section class="order-2 mt-5 min-w-0 rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card sm:order-1 sm:mt-0 lg:order-2" [attr.aria-label]="t('recentExpenses')">
            <div class="flex items-center justify-between gap-2"><h2 class="flex min-w-0 items-center gap-2 text-lg font-extrabold tracking-tight"><svg lucideIcon="clock-3" class="size-5 shrink-0 text-pop-primary-dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"></svg>{{ t('recentExpenses') }}</h2><a appUiMoreLink routerLink="/expenses">{{ t('viewAll') }} →</a></div>
            <div class="mt-3 divide-y divide-pop-border">
              @if (app.recentExpensesBusy()) { <app-ui-alert variant="info" class="py-3">{{ t('loadingExpenseHistory') }}</app-ui-alert> }
              @else if (app.recentExpensesError()) { <app-ui-alert variant="error" class="py-3">{{ t('historyUnavailable') }}</app-ui-alert> }
              @else if (!app.recentExpenses().length) { <p class="py-3 text-sm text-pop-muted">{{ t('noRecentExpenses') }}</p> }
              @else { @for (entry of app.recentExpenses(); track entry.id) { <a class="flex min-h-12 items-center gap-2 py-1.5 focus-visible:outline-2 focus-visible:outline-pop-primary" routerLink="/expenses" [queryParams]="{ group: app.selectedGroupId(), expense: entry.id }" [fragment]="'expense-' + entry.id"><span class="flex size-9 shrink-0 items-center justify-center rounded-full text-lg" [class]="categoryColorClass(entry.categoryColor)" aria-hidden="true">{{ entry.categoryIcon }}</span><span class="min-w-0 flex-1"><strong class="block truncate text-sm">{{ entry.description }}</strong><small class="text-pop-muted">{{ expenseDate(entry.date) }}</small></span><strong class="shrink-0 text-xs text-pop-primary-dark">{{ app.formatRecentExpense(entry) }}</strong></a> } }
            </div>
          </section>
          <section class="order-5 mt-5 min-w-0 rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card sm:order-3 sm:mt-0" [attr.aria-label]="t('byCategory')">
            <div class="flex items-center justify-between gap-2"><h2 class="flex min-w-0 items-center gap-2 text-lg font-extrabold tracking-tight"><svg lucideIcon="shapes" class="size-5 shrink-0 text-pop-primary-dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>{{ t('byCategory') }}</h2><a appUiMoreLink routerLink="/statistics">{{ t('viewAll') }} →</a></div><p class="mt-1 text-xs text-pop-muted">{{ t('monthlyExpenses') }}</p>
            @if (app.balanceBusy()) { <app-ui-alert variant="info" class="mt-4">{{ t('loadingStatistics') }}</app-ui-alert> }
            @else if (app.balanceError()) { <app-ui-alert variant="error" class="mt-4">{{ t('balancesUnavailable') }}</app-ui-alert> }
            @else if (!app.dashboardCategories().length) { <p class="mt-4 text-sm text-pop-muted">{{ t('noRecentExpenses') }}</p> }
            @else { <div class="mt-4 flex flex-wrap items-center gap-4 sm:flex-nowrap"><div class="flex size-28 shrink-0 items-center justify-center rounded-full" [style.background]="app.dashboardDonut()" role="img" [attr.aria-label]="t('byCategory')"><div class="flex size-16 flex-col items-center justify-center rounded-full bg-white px-1 text-center"><strong class="text-[11px] font-black leading-tight">{{ app.monthlySpent() }}</strong><small class="text-[9px] text-pop-muted">{{ t('totalLabel') }}</small></div></div><ul class="min-w-0 flex-1 text-xs">
              @for (item of app.dashboardCategories().slice(0, 4); track item.id; let i = $index) { <li class="flex min-h-7 items-center gap-1.5 border-b border-pop-border/60"><span aria-hidden="true">{{ item.icon || categoryIcon(item.id) }}</span><span class="min-w-0 flex-1 truncate">{{ app.dashboardCategoryLabel(item) }}</span><strong>{{ categoryPercent(item.amountMinor) }} %</strong></li> }
              @if (hasOtherCategories()) { <li class="flex min-h-7 items-center gap-1.5"><span class="size-2 shrink-0 rounded-full bg-pop-border" aria-hidden="true"></span><span class="min-w-0 flex-1 truncate">{{ t('otherCategories') }}</span><strong>{{ categoryPercent(otherCategoryAmount()) }} %</strong></li> }
            </ul></div> }
          </section>
        </div>
        </div>
        @if (app.auth?.user(); as user) { <dialog #inviteDialog class="max-h-[90vh] w-[min(94vw,40rem)] overflow-y-auto rounded-3xl border border-pop-border bg-white p-4 text-pop-text shadow-2xl backdrop:bg-pop-text/60 sm:p-6" [attr.aria-label]="t('inviteQrAction')" (close)="onInviteClosed()"><div class="flex items-center justify-between gap-3"><h2 class="text-2xl font-black">{{ t('inviteQrAction') }}</h2><button class="flex size-11 items-center justify-center rounded-full border border-pop-border bg-white text-2xl focus-visible:outline-2 focus-visible:outline-pop-primary" type="button" [attr.aria-label]="t('closeDialog')" (click)="closeInvite()">×</button></div>@if (invitePanelOpen()) { <app-qr-invitation-panel [groups]="[group]" [preferredGroupId]="group.id" [user]="user" [workerUrl]="app.workerUrl || ''" [autoCreate]="true" /> }</dialog> }
        @if (app.firebaseApp && app.auth?.user(); as user) { <app-group-overview [group]="group" [firebaseApp]="app.firebaseApp" [user]="user" [timeZone]="app.profileTimeZone()" [revision]="app.expenseRevision() + app.settlementRevision() + app.categoryRevision() + app.commentRevision()" /> }
      } @else {
        <section class="relative mt-6 overflow-hidden rounded-3xl bg-pop-primary px-6 pt-8 text-white shadow-[0_15px_35px_#6455ec33] sm:px-10 sm:pt-12 lg:min-h-[330px]">
          <div class="relative z-10 max-w-md pb-2 sm:max-w-[48%] sm:pb-12 lg:max-w-md">
            <h2 class="text-3xl font-black leading-tight lg:text-5xl">{{ t('emptyDashboardTitle') }} 👋</h2>
            <p class="mt-4 max-w-sm text-base font-semibold text-white/90 sm:text-xl">{{ t('emptyDashboardText') }}</p>
            <a appUiButtonLink variant="coral" class="mt-6" routerLink="/groups">+ {{ t('createFirstGroup') }}</a>
          </div>
          <img class="pointer-events-none relative z-0 mx-auto -mb-3 h-48 w-full max-w-sm object-contain sm:absolute sm:-right-4 sm:bottom-0 sm:mb-0 sm:h-[280px] sm:w-[55%] sm:max-w-none lg:h-[330px]" src="/illustrations/friends-celebrating.webp" alt="" />
        </section>
        <section class="relative mt-6 overflow-hidden rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:p-7" [attr.aria-label]="t('gettingStarted')">
          <div class="grid gap-5">
            <div class="relative min-w-0 pb-1"><h2 class="text-xl font-extrabold tracking-tight sm:text-2xl">{{ t('gettingStarted') }} ✨</h2><p class="mt-3 max-w-lg text-sm leading-relaxed text-pop-muted lg:text-base">{{ t('gettingStartedIntro') }}</p></div>
            <ol class="grid gap-3 sm:grid-cols-3 lg:gap-4">
              <li class="min-w-0 rounded-2xl bg-gradient-to-br from-[#fff2ec] to-[#ffe8e5] p-5 text-center"><span class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/75" aria-hidden="true"><svg lucideIcon="users-round" [size]="53" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-pop-primary-dark"></svg></span><strong class="mt-3 block text-base font-black leading-snug">1. {{ t('stepGroup') }}</strong><p class="mt-2 text-sm leading-relaxed text-pop-muted">{{ t('stepGroupText') }}</p></li>
              <li class="min-w-0 rounded-2xl bg-gradient-to-br from-[#f7f0ff] to-[#eee8ff] p-5 text-center"><span class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/75" aria-hidden="true"><svg lucideIcon="receipt-text" [size]="53" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-pop-primary-dark"></svg></span><strong class="mt-3 block text-base font-black leading-snug">2. {{ t('stepExpense') }}</strong><p class="mt-2 text-sm leading-relaxed text-pop-muted">{{ t('stepExpenseText') }}</p></li>
              <li class="min-w-0 rounded-2xl bg-gradient-to-br from-[#fff9eb] to-[#fff1dd] p-5 text-center"><span class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/75" aria-hidden="true"><svg lucideIcon="chart-no-axes-column" [size]="53" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-pop-primary-dark"></svg></span><strong class="mt-3 block text-base font-black leading-snug">3. {{ t('stepBalance') }}</strong><p class="mt-2 text-sm leading-relaxed text-pop-muted">{{ t('stepBalanceText') }}</p></li>
            </ol>
          </div>
        </section>
        <section class="mt-5 grid gap-5 sm:grid-cols-2" [attr.aria-label]="t('gettingStarted')">
          <form class="rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card" (submit)="joinFromLink($event)">
            <label class="block text-sm font-bold" for="dashboard-invite-link">{{ t('joinGroupAction') }}</label>
            <input appUiControl id="dashboard-invite-link" class="mt-2" type="text" autocomplete="off" autocapitalize="characters" [value]="inviteLink" (input)="inviteLink = $any($event.target).value; inviteLinkError.set(false)" [attr.aria-invalid]="inviteLinkError()" [placeholder]="t('invitationLinkPlaceholder')" required />
            @if (inviteLinkError()) { <p class="mt-2 text-sm text-red-700" role="alert">{{ t('invitationLinkInvalid') }}</p> }
            <div class="mt-3"><app-ui-button variant="secondary" type="submit">{{ t('joinGroupAction') }}</app-ui-button></div>
          </form>
          <div class="rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card"><h2 class="text-sm font-bold">{{ t('importExpensesAction') }}</h2><p class="mt-2 text-sm text-pop-muted">{{ t('importNeedsGroup') }}</p><a appUiButtonLink class="mt-3" routerLink="/groups" [queryParams]="{ intent: 'import' }">{{ t('createFirstGroup') }}</a></div>
        </section>
      }
    </div>
    </app-auth-page-template>
  `,
})
export class DashboardPage {
  balanceTone(amount: bigint): 'positive' | 'negative' | 'neutral' { return amount > 0n ? 'positive' : amount < 0n ? 'negative' : 'neutral'; }
  readonly app = inject(App);
  private readonly router = inject(Router);
  readonly t = t;
  inviteLink = '';
  readonly inviteLinkError = signal(false);
  joinFromLink(event: Event): void {
    event.preventDefault();
    try {
      const input = this.inviteLink.trim().toUpperCase();
      const link = /^[A-F0-9]{6}$/.test(input) ? codeInviteUrl(window.location.origin, input) : validateInviteLink(this.inviteLink.trim(), window.location.origin);
      window.location.assign(link);
    }
    catch { this.inviteLinkError.set(true); }
  }
  expenseDate(date: string): string { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)); }
  @ViewChild('inviteDialog') inviteDialog?: ElementRef<HTMLDialogElement>;
  private inviteTrigger?: HTMLElement;
  readonly invitePanelOpen = signal(false);
  openInvite(): void { this.inviteTrigger = document.activeElement as HTMLElement; this.invitePanelOpen.set(true); this.inviteDialog?.nativeElement.showModal(); }
  closeInvite(): void { this.inviteDialog?.nativeElement.close(); }
  onInviteClosed(): void { this.invitePanelOpen.set(false); this.inviteTrigger?.focus(); }
  balancePhrase(): string { return this.app.selectedBalanceMinor() > 0n ? t('dashboardReceivable') : this.app.selectedBalanceMinor() < 0n ? t('dashboardPayable') : t('dashboardBalanced'); }
  balanceMagnitude(): string { return this.app.formatDashboardMinor(this.app.selectedBalanceMinor() < 0n ? -this.app.selectedBalanceMinor() : this.app.selectedBalanceMinor()); }
  search = '';
  memberBalanceLabel(value: bigint): string { return value > 0n ? t('receivable') : value < 0n ? t('payable') : t('balanced'); }
  searchExpenses(): void {
    const search = this.search.trim();
    void this.router.navigate(['/expenses'], { queryParams: { group: this.app.selectedGroupId(), ...(search ? { search } : {}) } });
  }
  readonly categoryColorClass = categoryColorClass;
  readonly categoryDropdownIcon = categoryDropdownIcon;
  categoryIcon(id: string): string { return categoryById(id).icon; }
  categoryPercent(amount: bigint): number {
    const total = this.app.dashboardCategories().reduce((sum, row) => sum + row.amountMinor, 0n);
    return total > 0n ? Number((amount * 100n + total / 2n) / total) : 0;
  }
  otherCategoryAmount(): bigint { return this.app.dashboardCategories().slice(4).reduce((sum, row) => sum + row.amountMinor, 0n); }
  hasOtherCategories(): boolean { return this.otherCategoryAmount() > 0n; }
}

@Component({
  imports: [LucideDynamicIcon, FieldComponent, DropdownComponent, InputComponent, TextInputComponent, UiGroupCard, UiMetricCard, TextareaComponent, UiButton, UiAlert, UiSectionNavigation, UiTabs, FormsModule, RouterLink, GroupCurrencyPanel, GroupLifecyclePanel, GroupMetadataPanel, QrInvitationPanel, QrJoinScanner, CategoryManager, ExpenseHistory, ActivityHistory, AuthPageTemplate, ControlErrorsComponent],
  templateUrl: './groups-page.html',
})
export class GroupsPage implements OnDestroy {
  readonly compactCurrencyIdentity = compactCurrencyIdentity;
  @ViewChild('createDialog') createDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('joinDialog') joinDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('groupInviteDialog') groupInviteDialog?: ElementRef<HTMLDialogElement>;
  private joinTrigger?: HTMLElement;
  private createTrigger?: HTMLElement;
  private groupInviteTrigger?: HTMLElement;
  readonly groupMemberCountLabel = groupMemberCountLabel;
  balanceTone(amount: bigint): 'positive' | 'negative' | 'neutral' { return amount > 0n ? 'positive' : amount < 0n ? 'negative' : 'neutral'; }
  readonly app = inject(App);
  readonly t = t;
  readonly ux = computed(() => groupsPageText[language()]);
  readonly activeGroups = computed(() => this.app.groups().filter(group => group.status === 'active'));
  readonly archivedGroups = computed(() => this.app.groups().filter(group => group.status === 'archived'));
  readonly groupSearch = signal('');
  readonly visibleGroups = computed(() => this.activeGroups().filter(group => group.name.toLocaleLowerCase().includes(this.groupSearch().toLocaleLowerCase())));
  readonly visibleArchivedGroups = computed(() => this.archivedGroups().filter(group => group.name.toLocaleLowerCase().includes(this.groupSearch().toLocaleLowerCase())));
  readonly memberSearchMode = computed(() => this.actionParams().get('view') === 'members');
  readonly memberSearchResults = signal<readonly { userId: string; name: string; groupId: string; groupName: string }[]>([]);
  readonly detailOpen = signal(true);
  private readonly pendingDetailGroupId = signal('');
  readonly showCreate = signal(false);
  private readonly createDialogEffect = effect(() => {
    if (!this.showCreate() || !this.app.groupServiceReady()) return;
    setTimeout(() => { if (this.showCreate() && this.createDialog && !this.createDialog.nativeElement.open) this.createDialog.nativeElement.showModal(); }, 0);
  });
  readonly showArchived = signal(false);
  readonly showJoin = signal(false);
  readonly showGroupInvite = signal(false);
  readonly showScanner = signal(false);
  readonly tab = signal<'overview' | 'members' | 'categories' | 'settings'>('overview');
  readonly settingsTab = signal('customize');
  readonly mobileSettingsView = signal<'menu' | 'customize' | 'currency' | 'archive'>('menu');
  private readonly desktopQuery = window.matchMedia('(min-width: 1024px)');
  readonly desktopSettings = signal(this.desktopQuery.matches);
  private readonly onDesktopChange = (event: MediaQueryListEvent) => this.desktopSettings.set(event.matches);
  readonly activeSettingsView = computed(() => this.desktopSettings() ? this.settingsTab() : this.mobileSettingsView());
  readonly settingsTabs = computed(() => {
    const labels = { fr: ['Personnaliser', 'Devise', 'Archivage'], en: ['Customize', 'Currency', 'Archive'], ja: ['カスタマイズ', '通貨', 'アーカイブ'] }[language()];
    return [
      { value: 'customize', label: labels[0] },
      { value: 'currency', label: labels[1] },
      { value: 'archive', label: labels[2] },
    ];
  });
  currencyName(code: string): string { return new Intl.DisplayNames([locale()], { type: 'currency' }).of(code) ?? code; }
  constructor() { this.desktopQuery.addEventListener('change', this.onDesktopChange); }
  ngOnDestroy(): void { this.desktopQuery.removeEventListener('change', this.onDesktopChange); }
  readonly detailGroupId = signal('');
  readonly detailGroup = computed(() => this.app.groups().find(group => group.id === (this.detailGroupId() || this.app.selectedGroupId())));
  readonly inviteGroup = computed(() => this.app.groups().find(group => group.id === this.detailGroupId() && group.status === 'active' && group.ownerId === this.app.auth?.user()?.uid));
  readonly showDetail = computed(() => this.detailOpen() && !!this.detailGroup());
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actionParams = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly targetCategoryId = computed(() => this.actionParams().get('category') ?? '');
  /** Lien direct déjà appliqué : une relecture des groupes ne doit pas y ramener. */
  private appliedDetailLink = '';
  /** Rouvrir le même lien n'est pas une navigation pour Angular : la demande est comptée ici. */
  private readonly repeatedLink = toSignal(this.router.events.pipe(
    filter(event => event instanceof NavigationSkipped && event.code === NavigationSkippedCode.IgnoredSameUrlNavigation), scan(count => count + 1, 0)), { initialValue: 0 });
  private readonly actionEffect = effect(() => {
    const params = this.actionParams();
    const repeated = this.repeatedLink();
    this.groupSearch.set(params.get('search') ?? '');
    this.detailOpen.set(!params.get('search') && params.get('view') !== 'members');
    const action = params.get('action');
    if (params.get('view') !== 'detail') this.appliedDetailLink = '';
    if (action === 'create') { this.openCreate(); this.showJoin.set(false); return; }
    if (action === 'join') { this.closeCreate(); this.openJoin(); return; }
    if (action === 'invite') {
      const groupId = params.get('group') || this.app.selectedGroupId();
      if (!this.app.groups().some(group => group.id === groupId)) return;
      this.detailGroupId.set(groupId);
      this.closeCreate();
      this.showJoin.set(false);
      this.openGroupInvite();
      return;
    }
    if (params.get('view') === 'detail') {
      const groupId = params.get('group');
      const link = `${groupId}|${params.get('tab') ?? ''}|${params.get('category') ?? ''}|${repeated}`;
      if (link === this.appliedDetailLink) return;
      const group = this.app.groups().find(item => item.id === groupId);
      if (group) {
        this.appliedDetailLink = link;
        if (group.status === 'archived') this.openArchived(group.id);
        else untracked(() => this.openGroup(group.id));
        if (params.get('tab') === 'members') this.tab.set('members');
        if (params.get('tab') === 'categories') this.tab.set('categories');
      }
    }
  });
  private lastSelectedGroupId = '';
  private readonly selectionEffect = effect(() => {
    const selected = this.app.selectedGroupId();
    if (this.lastSelectedGroupId && selected !== this.lastSelectedGroupId) {
      this.detailGroupId.set('');
      // Après un archivage, l'écran « Archivage » viserait sinon le groupe suivant.
      if (untracked(() => this.activeSettingsView()) === 'archive') { this.settingsTab.set('customize'); this.mobileSettingsView.set('menu'); }
    }
    this.lastSelectedGroupId = selected;
  });
  openInvite(groupId: string): void {
    void this.router.navigate(['/groups'], { queryParams: { action: 'invite', group: groupId } });
  }
  private readonly memberSearchEffect = effect(() => {
    const query = this.actionParams().get('search')?.trim() ?? '';
    if (this.actionParams().get('view') !== 'members' || !query || !this.app.auth?.user()) { this.memberSearchResults.set([]); return; }
    const groups = this.app.groups().filter(group => group.status === 'active');
    void this.loadMemberSearch(query, groups);
  });
  private async loadMemberSearch(query: string, groups: readonly { id: string; name: string }[]): Promise<void> {
    const user = this.app.auth?.user();
    const workerUrl = this.app.workerUrl;
    if (!user || !workerUrl) return;
    const { loadSharedMemberProfiles } = await import('./core/firebase/member-profile-service');
    const lists = await Promise.all(groups.map(async group => (await loadSharedMemberProfiles(workerUrl, group.id, user).catch(() => []))
      .filter(member => member.displayName?.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
      .map(member => ({ userId: member.userId, name: member.displayName!, groupId: group.id, groupName: group.name }))));
    if (this.actionParams().get('search') === query && this.memberSearchMode()) {
      const results = lists.flat();
      const selectedGroup = this.app.selectedGroup();
      if (selectedGroup) for (const [userId, name] of Object.entries(this.app.dashboardMemberNames())) {
        if (name.toLocaleLowerCase().includes(query.toLocaleLowerCase()) && !results.some(member => member.userId === userId && member.groupId === selectedGroup.id)) results.push({ userId, name, groupId: selectedGroup.id, groupName: selectedGroup.name });
      }
      this.memberSearchResults.set(results);
    }
  }
  updateGroupSearch(value: string): void {
    this.groupSearch.set(value);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { search: value || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  private readonly detailSelectionEffect = effect(() => {
    const target = this.pendingDetailGroupId();
    if (!target) return;
    if (this.app.selectedGroupId() === target) {
      this.pendingDetailGroupId.set('');
      this.detailOpen.set(true);
      this.focusDetail();
    } else if (!this.app.pendingGroupId()) this.pendingDetailGroupId.set('');
  });
  readonly tabs = computed(() => [
    { id: 'overview' as const, label: this.ux().overview },
    { id: 'members' as const, label: this.ux().members },
    { id: 'categories' as const, label: this.ux().categories },
    { id: 'settings' as const, label: this.ux().settings },
  ]);
  readonly mobileTabs = computed(() => this.tabs().map(item => ({ value: item.id, label: item.label })));
  /** « Annuler » d’un écran de Paramètres : retour au début de l’onglet (menu sur mobile, premier volet sur ordinateur). */
  closeSettings(): void {
    this.mobileSettingsView.set('menu');
    this.settingsTab.set('customize');
    if (!this.desktopSettings()) setTimeout(() => document.getElementById('group-tab-settings')?.focus());
  }
  selectSection(id: string): void {
    if (id === 'overview' || id === 'members' || id === 'categories' || id === 'settings') {
      if (id === 'settings') this.mobileSettingsView.set('menu');
      this.tab.set(id);
    }
  }
  inviteLink = '';
  readonly inviteLinkError = signal(false);
  readonly createNameError = signal(false);
  openCreate(): void {
    if (this.createDialog?.nativeElement.open) return;
    this.createNameError.set(false); this.app.groupCreateFailed.set(false);
    this.createTrigger = document.activeElement as HTMLElement;
    this.showCreate.set(true);
    if (this.createDialog) this.createDialog.nativeElement.showModal();
  }
  openJoin(): void {
    if (this.joinDialog?.nativeElement.open) return;
    this.joinTrigger = document.activeElement as HTMLElement;
    this.showJoin.set(true);
    this.showScanner.set(false);
    setTimeout(() => { if (this.showJoin() && this.joinDialog && !this.joinDialog.nativeElement.open) this.joinDialog.nativeElement.showModal(); }, 0);
  }
  closeJoin(): void { this.joinDialog?.nativeElement.close(); }
  openGroupInvite(): void {
    if (this.groupInviteDialog?.nativeElement.open || !this.inviteGroup()) return;
    this.groupInviteTrigger = document.activeElement as HTMLElement;
    this.showGroupInvite.set(true);
    setTimeout(() => { if (this.showGroupInvite() && this.groupInviteDialog && !this.groupInviteDialog.nativeElement.open) this.groupInviteDialog.nativeElement.showModal(); }, 0);
  }
  closeGroupInvite(): void { this.groupInviteDialog?.nativeElement.close(); }
  onGroupInviteClosed(): void {
    this.showGroupInvite.set(false);
    if (this.route.snapshot.queryParamMap.get('action') === 'invite') void this.router.navigate([], { relativeTo: this.route, queryParams: { action: null, group: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.groupInviteTrigger?.focus();
  }
  onJoinClosed(): void {
    this.showJoin.set(false);
    this.showScanner.set(false);
    this.inviteLinkError.set(false);
    if (this.route.snapshot.queryParamMap.get('action') === 'join') void this.router.navigate([], { relativeTo: this.route, queryParams: { action: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.joinTrigger?.focus();
  }
  closeCreate(): void {
    if (this.createDialog?.nativeElement.open) this.createDialog.nativeElement.close();
    else this.onCreateClosed();
  }
  onCreateClosed(): void {
    this.showCreate.set(false);
    if (this.route.snapshot.queryParamMap.get('action') === 'create') void this.router.navigate([], { relativeTo: this.route, queryParams: { action: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.createTrigger?.focus();
  }
  joinFromLink(event: Event): void {
    event.preventDefault();
    this.openInvitation(this.inviteLink.trim());
  }
  /** Les six cases coupent un lien collé : il est lu en entier ici, et un code garde le collage habituel. */
  pasteInvitation(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text').trim() ?? '';
    if (!/^https?:\/\//i.test(text)) return;
    event.preventDefault();
    this.openInvitation(text);
  }
  private openInvitation(value: string): void {
    try {
      const code = value.toUpperCase();
      const link = /^[A-F0-9]{6}$/.test(code) ? codeInviteUrl(window.location.origin, code) : validateInviteLink(value, window.location.origin);
      window.location.assign(link);
    }
    catch { this.inviteLinkError.set(true); }
  }
  openGroup(groupId: string): void {
    this.detailGroupId.set(''); this.tab.set('overview'); this.settingsTab.set('customize'); this.mobileSettingsView.set('menu');
    if (this.app.expenseDraftActive() && groupId !== this.app.selectedGroupId()) {
      this.app.requestGroupSelection(groupId);
      if (this.app.pendingGroupId() === groupId) this.pendingDetailGroupId.set(groupId);
      return;
    }
    this.app.requestGroupSelection(groupId);
    this.detailOpen.set(true);
    this.focusDetail();
  }
  openArchived(groupId: string): void { this.detailGroupId.set(groupId); this.detailOpen.set(true); this.tab.set('overview'); this.focusDetail(); }
  closeDetail(): void {
    if (this.detailGroupId() && !this.groupSearch() && !this.memberSearchMode()) { this.detailGroupId.set(''); this.tab.set('overview'); this.focusDetail(); return; }
    const groupId = this.detailGroup()?.id;
    this.detailOpen.set(false);
    if (groupId) setTimeout(() => document.getElementById(`group-card-${groupId}`)?.querySelector('button')?.focus(), 0);
  }
  private focusDetail(): void { setTimeout(() => document.getElementById('group-detail')?.focus(), 0); }
  async createGroup(): Promise<void> {
    if (!this.app.groupName.trim()) {
      this.createNameError.set(true); this.app.groupCreateFailed.set(false);
      document.getElementById('group-name')?.focus();
      return;
    }
    const createdGroupId = await this.app.createGroup();
    if (!createdGroupId) return;
    this.detailGroupId.set('');
    this.detailOpen.set(true);
    this.closeCreate();
  }
  readonly currencyDropdownOptions = currencyDropdownOptions;
  readonly categoryDropdownIcon = categoryDropdownIcon;
  readonly metadataText = computed(() => groupMetadataText[language()]);
  readonly iconOptions = computed<DropdownOption[]>(() => [
    { value: '', label: this.metadataText().none },
    ...categoryIcons.map((icon, index) => ({ value: icon.id, iconName: categoryDropdownIcon(icon.id), label: this.metadataText().icons[index] })),
  ]);
  readonly colorOptions = computed<DropdownOption[]>(() => [
    { value: '', label: this.metadataText().none },
    ...categoryColors.map((color, index) => ({ value: color.id, swatch: color.swatch, label: this.metadataText().colors[index] })),
  ]);
}

@Component({
  imports: [StatisticsSummary],
  template: `
    <div class="mx-auto max-w-5xl">
      @if (app.firebaseApp && app.auth?.user(); as user) {
        @if (app.groups().length) {
          <app-statistics-summary [groups]="app.groups()" [preferredGroupId]="app.selectedGroupId()" [groupLabel]="(app.selectedGroup()?.name ?? '') + ' · ' + (app.selectedGroup()?.currency ?? '')" [memberNames]="app.dashboardMemberNames()" [settlementAvailable]="!!app.workerUrl" [user]="user" [firebaseApp]="app.firebaseApp" [revision]="app.expenseRevision() + app.settlementRevision()" />
        } @else { <h1 class="text-3xl font-black">{{ t('navStatistics') }}</h1><p class="mt-5 rounded-3xl border border-pop-border bg-white p-5 text-sm text-pop-muted shadow-pop-card" role="status">{{ t(app.groupsBusy() ? 'loadingGroupList' : app.groupsError() ? 'groupsUnavailable' : 'noGroups') }}</p> }
      }
    </div>
  `,
})
export class StatisticsPage { readonly app = inject(App); readonly t = t; }

@Component({
  imports: [InviteAcceptanceCard, LoginPage, UiButton, UiAlert, PublicScene],
  template: `
    @if (app.inviteJoinedNotice(); as notice) { <app-ui-alert variant="success" class="mx-auto mb-4 block max-w-5xl">{{ t(notice) }}</app-ui-alert> }
    @if (app.auth?.user(); as user) {
      @if (user.emailVerified && app.pendingInvite() && app.workerUrl) {
        <div class="mx-auto max-w-5xl max-md:max-w-md md:overflow-hidden md:rounded-3xl md:bg-white md:shadow-[0_18px_50px_#30275214] lg:grid lg:min-h-[620px] lg:grid-cols-[1.08fr_1fr]">
          <app-public-scene scene="invitation" />
          <div class="max-md:mt-5 max-md:rounded-3xl max-md:border max-md:border-pop-border max-md:bg-white max-md:p-5 max-md:shadow-pop-card md:flex md:items-center md:p-8"><app-invite-acceptance-card class="block w-full" [user]="user" [workerUrl]="app.workerUrl" [token]="app.pendingInvite()!" (joined)="app.onQrJoined($event)" (declined)="app.declineInvite()" (changeAccount)="app.logout()" (invalidated)="app.invalidateInvite($event)" /></div>
        </div>
      } @else if (app.pendingInvite() && !user.emailVerified) {
        <app-login-page />
      } @else if (app.inviteTerminalError(); as reason) {
        <app-public-scene class="mx-auto max-w-md" scene="invitation" [mobileOnly]="true" /><section class="mx-auto mt-5 max-w-md rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:mt-6 md:max-w-xl md:p-6" role="alert"><h1 class="text-2xl font-black">{{ app.qrText()[reason] }}</h1><app-ui-button variant="secondary" class="mt-4" type="button" (click)="app.declineInvite()">{{ app.qrText().decline }}</app-ui-button></section>
      } @else if (app.invalidInvite() || app.inviteStorageUnavailable()) {
        <app-public-scene class="mx-auto max-w-md" scene="invitation" [mobileOnly]="true" /><section class="mx-auto mt-5 max-w-md rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:mt-6 md:max-w-xl md:p-6" role="alert"><h1 class="text-2xl font-black">{{ app.inviteStorageUnavailable() ? t('invitationStorageUnavailable') : t('invitationLinkInvalid') }}</h1><app-ui-button variant="secondary" class="mt-4" type="button" (click)="app.declineInvite()">{{ app.qrText().decline }}</app-ui-button></section>
      } @else { <app-public-scene class="mx-auto max-w-md" scene="invitation" [mobileOnly]="true" /><section class="mx-auto mt-5 max-w-md rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:mt-6 md:max-w-xl md:p-6" role="status"><h1 class="text-2xl font-black">{{ t('invitationMissing') }}</h1><app-ui-button variant="secondary" class="mt-4" type="button" (click)="goBack()">{{ t('navHome') }}</app-ui-button></section> }
    } @else if (app.pendingInvite() || app.invalidInvite() || app.inviteStorageUnavailable()) { <app-login-page /> }
    @else { <app-public-scene class="mx-auto max-w-md" scene="invitation" [mobileOnly]="true" /><section class="mx-auto mt-5 max-w-md rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:mt-6 md:max-w-xl md:p-6" role="status"><h1 class="text-2xl font-black">{{ t('invitationMissing') }}</h1><app-ui-button variant="secondary" class="mt-4" type="button" (click)="goBack()">{{ t('connection') }}</app-ui-button></section> }
  `,
})
export class JoinPage {
  readonly app = inject(App);
  readonly t = t;
  private readonly router = inject(Router);
  goBack(): void { void this.router.navigateByUrl(this.app.auth?.user() ? '/dashboard' : '/login'); }
}
