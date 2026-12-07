import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-ui-progress-bar',
  templateUrl: './ui-progress-bar.html',
})
export class UiProgressBar {
  @Input() value: number | null = null;
  @Input() max = 100;
  @Input({ required: true }) label = '';
  @Input() size: 'sm' | 'md' = 'md';

  get percentage(): number {
    if (this.value === null) return 100;
    return Math.max(0, Math.min(100, (this.value / Math.max(1, this.max)) * 100));
  }
}
