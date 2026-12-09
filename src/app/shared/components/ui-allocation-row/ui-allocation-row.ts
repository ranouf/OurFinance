import { Component, Input } from '@angular/core';

@Component({
  selector: 'li[appUiAllocationRow]',
  host: { class: 'flex min-h-14 items-center gap-2 py-2 text-sm' },
  templateUrl: './ui-allocation-row.html',
})
export class UiAllocationRow {
  @Input({ required: true }) initials = '';
  @Input({ required: true }) name = '';
  @Input({ required: true }) share = '';
  @Input({ required: true }) amount = '—';
}
