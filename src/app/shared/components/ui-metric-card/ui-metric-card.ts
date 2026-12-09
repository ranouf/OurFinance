import { Component, Input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

@Component({
  selector: 'app-ui-metric-card',
  imports: [LucideDynamicIcon],
  templateUrl: './ui-metric-card.html',
})
export class UiMetricCard {
  @Input({ required: true }) label = '';
  @Input({ required: true }) value = '';
  @Input() icon = '';
  @Input() variant: 'lavender' | 'mint' | 'peach' = 'lavender';
}
