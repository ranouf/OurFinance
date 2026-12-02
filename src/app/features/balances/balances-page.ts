import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { App } from '../../app';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { BalanceSummary } from './balance-summary';
import { SettlementForm } from '../settlements/settlement-form';
import { SettlementHistory } from '../settlements/settlement-history';
import { balancesText } from './balances-text';

@Component({
  imports: [RouterLink, UiAlert, BalanceSummary, SettlementForm, SettlementHistory],
  templateUrl: './balances-page.html',
  styleUrl: './balances-page.css',
})
export class BalancesPage {
  readonly app = inject(App);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly viewForm = computed(() => this.params().get('view') === 'form');
  readonly text = balancesText;
}
