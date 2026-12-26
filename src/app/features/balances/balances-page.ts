import { Component, ElementRef, OnDestroy, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { App } from '../../app';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { AuthPageTemplate } from '../../templates/auth-page-template';
import { BalanceSummary } from './balance-summary';
import { SettlementForm } from '../settlements/settlement-form';
import { settlementText } from '../settlements/settlement-text';
import { SettlementHistory } from '../settlements/settlement-history';
import { balancesText } from './balances-text';
import type { SuggestedTransfer } from '../../shared/utils/suggested-transfers';
import { type RepaymentPrefill, repaymentPrefillFor } from './repayment-prefill';

@Component({
  imports: [UiAlert, AuthPageTemplate, BalanceSummary, SettlementForm, SettlementHistory],
  templateUrl: './balances-page.html',
})
export class BalancesPage implements OnDestroy {
  @ViewChild('settlementDialog') settlementDialog?: ElementRef<HTMLDialogElement>;
  readonly app = inject(App);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly viewForm = computed(() => this.params().get('view') === 'form');
  readonly targetSettlementId = computed(() => this.params().get('settlement') ?? '');
  readonly isDesktop = signal(typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  private readonly chosenDebt = signal<{ groupId: string; prefill: RepaymentPrefill } | null>(null);
  /** Une dette choisie dans un groupe ne préremplit jamais le remboursement d'un autre. */
  readonly selectedDebt = computed(() => {
    const debt = this.chosenDebt();
    return debt && debt.groupId === this.app.selectedGroupId() ? debt.prefill : null;
  });
  private readonly onWidthChange = (event: MediaQueryListEvent) => { this.isDesktop.set(event.matches); if (event.matches) this.settlementDialog?.nativeElement.close(); };
  private trigger?: HTMLElement;
  private readonly dialogEffect = effect(() => {
    if (this.viewForm() && !this.isDesktop()) {
      this.trigger = document.activeElement as HTMLElement;
      setTimeout(() => { if (this.viewForm() && !this.isDesktop() && !this.settlementDialog?.nativeElement.open) this.settlementDialog?.nativeElement.showModal(); }, 0);
    } else if (this.settlementDialog?.nativeElement.open) {
      this.settlementDialog.nativeElement.close();
      if (!this.viewForm()) untracked(() => this.chosenDebt.set(null));
    }
  });
  readonly text = balancesText;
  readonly settlementText = settlementText;
  selectDebt(transfer: SuggestedTransfer): void {
    const prefill = repaymentPrefillFor(transfer, this.app.auth?.user()?.uid ?? '');
    if (!prefill) return;
    this.chosenDebt.set({ groupId: this.app.selectedGroupId(), prefill });
    if (!this.isDesktop()) void this.router.navigate([], { relativeTo: this.route, queryParams: { view: 'form' }, queryParamsHandling: 'merge' });
  }
  onSettlementSaved(): void { this.chosenDebt.set(null); this.app.onSettlementSaved(); }
  constructor() { window.matchMedia('(min-width: 1024px)').addEventListener('change', this.onWidthChange); }
  closeForm(): void {
    this.settlementDialog?.nativeElement.close();
    this.chosenDebt.set(null);
    if (this.route.snapshot.queryParamMap.get('view') === 'form') void this.router.navigate([], { relativeTo: this.route, queryParams: { view: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.trigger?.focus();
  }
  onFormCancel(event: Event): void { event.preventDefault(); this.closeForm(); }
  ngOnDestroy(): void { window.matchMedia('(min-width: 1024px)').removeEventListener('change', this.onWidthChange); }
}
