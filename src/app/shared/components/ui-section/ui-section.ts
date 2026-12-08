import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-ui-section',
  templateUrl: './ui-section.html',
})
export class UiSection {
  @Input({ required: true }) title = '';
  @Input() description = '';
  @Input() variant: 'surface' | 'subtle' | 'embedded' = 'surface';
  @Input() accent: 'none' | 'violet' | 'yellow' = 'none';
  @Input() size: 'regular' | 'large' = 'regular';
  @Input() contentGap: 'standard' | 'none' = 'standard';
}
