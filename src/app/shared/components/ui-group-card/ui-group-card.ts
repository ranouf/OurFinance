import { Component, EventEmitter, Input, Output } from '@angular/core';
import { UiIconBadge, type UiIconTone } from '../ui-icon-badge/ui-icon-badge';
import { UiListItem } from '../ui-list-item/ui-list-item';

@Component({
  selector: 'app-ui-group-card',
  host: { class: 'block w-full' },
  imports: [UiListItem],
  templateUrl: './ui-group-card.html',
})
export class UiGroupCard {
  @Input({ required: true }) name = '';
  @Input() detail = '';
  @Input() amount = '';
  @Input() icon: UiIconBadge['name'] = 'house';
  @Input() iconTone: UiIconTone = 'violet';
  @Input() amountTone: 'positive' | 'negative' | 'neutral' = 'neutral';
  @Input() selected = false;
  /** Sans cadre ni fond, pour une ligne déjà posée dans une liste qui porte la sélection. */
  @Input() plain = false;
  @Input() interactive = false;
  @Output() readonly activated = new EventEmitter<void>();
}
