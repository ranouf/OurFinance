import { Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { App } from '../../app';
import { t } from '../../shared/utils/i18n';
import { ExpenseForm } from './expense-form';
import { ExpenseHistory } from './expense-history';
import { expenseText } from './expense-text';

@Component({
  imports: [ExpenseForm, ExpenseHistory],
  templateUrl: './expenses-page.html',
})
export class ExpensesPage implements OnDestroy {
  @ViewChild('expenseDialog') expenseDialog?: ElementRef<HTMLDialogElement>;
  readonly app = inject(App);
  readonly t = t;
  readonly expenseText = expenseText;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly showEditor = signal(this.route.snapshot.queryParamMap.get('action') === 'add');
  readonly isDesktop = signal(typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);
  readonly detailOpen = signal(false);
  private lastAction = this.route.snapshot.queryParamMap.get('action');
  private editorTrigger?: HTMLElement;
  private readonly onWidthChange = (event: MediaQueryListEvent) => { this.isDesktop.set(event.matches); if (event.matches) this.expenseDialog?.nativeElement.close(); else if (this.showEditor()) this.openEditor(); };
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
    this.showEditor.set(true);
    if (!this.isDesktop()) setTimeout(() => { if (this.showEditor() && !this.expenseDialog?.nativeElement.open) this.expenseDialog?.nativeElement.showModal(); }, 0);
  }
  async requestCloseEditor(): Promise<void> {
    if (!await this.app.confirmLeaveExpensePage()) return;
    this.closeEditor();
  }
  onEditorCancel(event: Event): void { event.preventDefault(); void this.requestCloseEditor(); }
  closeEditor(): void {
    this.expenseDialog?.nativeElement.close();
    this.showEditor.set(false);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { action: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.editorTrigger?.focus();
  }
  ngOnDestroy(): void { window.matchMedia('(min-width: 1280px)').removeEventListener('change', this.onWidthChange); this.app.expenseDraftActive.set(false); }
}

