import { Component, OnDestroy, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { App } from '../../app';
import { AuthPageTemplate } from '../../templates/auth-page-template';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiMetricCard } from '../../shared/components/ui-metric-card/ui-metric-card';
import { t } from '../../shared/utils/i18n';
import { ExpenseForm } from './expense-form';
import { ExpenseHistory } from './expense-history';
import { expenseText } from './expense-text';

@Component({
  imports: [ExpenseForm, ExpenseHistory, AuthPageTemplate, UiAlert, UiMetricCard],
  templateUrl: './expenses-page.html',
})
export class ExpensesPage implements OnDestroy {
  readonly app = inject(App);
  readonly t = t;
  readonly expenseText = expenseText;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly showEditor = signal(this.route.snapshot.queryParamMap.get('action') === 'add');
  private readonly wide = signal(typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);
  /** Une saisie en cours garde son formulaire quand l'écran tourne : en changer l'effacerait. */
  readonly isDesktop = signal(this.wide());
  /** Groupe d'une dépense enregistrée dont le reçu reste à renvoyer : le formulaire garde le fichier. */
  private readonly receiptRetryGroup = signal('');
  private readonly widthEffect = effect(() => { const wide = this.wide(); if (!this.app.expenseDraftActive() && (!this.receiptRetryGroup() || this.receiptRetryGroup() !== this.app.selectedGroupId())) this.isDesktop.set(wide); });
  readonly detailOpen = signal(false);
  /** Le formulaire se ferme après une modification : la confirmation est donc portée par la page. */
  readonly updatedNotice = signal(false);
  private lastAction = this.route.snapshot.queryParamMap.get('action');
  private editorTrigger?: HTMLElement;
  private readonly onWidthChange = (event: MediaQueryListEvent) => { this.wide.set(event.matches); };
  constructor() {
    window.matchMedia('(min-width: 1280px)').addEventListener('change', this.onWidthChange);
    if (this.showEditor()) setTimeout(() => this.openEditor(), 0);
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const action = params.get('action');
      if (action === 'add' && action !== this.lastAction) this.openEditor();
      this.lastAction = action;
    });
  }
  openEditor(): void {
    this.editorTrigger = document.activeElement as HTMLElement;
    this.updatedNotice.set(false);
    this.showEditor.set(true);
  }
  async requestCloseEditor(): Promise<void> {
    if (!await this.app.confirmLeaveExpensePage()) return;
    this.closeEditor();
  }
  cancelInline(): void {
    if (!this.wide()) { void this.requestCloseEditor(); return; }
    this.app.expenseDraftActive.set(false);
    this.closeEditor();
  }
  onDeleted(expenseId: string): void {
    this.app.onExpenseSaved();
    if (this.app.editingExpense()?.entry.id !== expenseId) return;
    this.app.expenseDraftActive.set(false);
    this.closeEditor();
  }
  onStored(): void { this.receiptRetryGroup.set(this.app.selectedGroupId()); this.app.onExpenseSaved(); }
  onSaved(): void {
    const edited = !!this.app.editingExpense();
    this.app.onExpenseSaved();
    this.closeEditor();
    this.updatedNotice.set(edited);
  }
  closeEditor(): void {
    this.receiptRetryGroup.set('');
    this.showEditor.set(false);
    // Sans cela, « Ajouter une dépense » rouvrirait sur téléphone la dernière dépense modifiée.
    this.app.editingExpense.set(undefined);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { action: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.editorTrigger?.focus();
  }
  ngOnDestroy(): void { window.matchMedia('(min-width: 1280px)').removeEventListener('change', this.onWidthChange); this.app.expenseDraftActive.set(false); this.app.editingExpense.set(undefined); }
}

