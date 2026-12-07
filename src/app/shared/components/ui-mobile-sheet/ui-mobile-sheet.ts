import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-ui-mobile-sheet',
  templateUrl: './ui-mobile-sheet.html',
})
export class UiMobileSheet {
  @Input({ required: true }) label = '';
}
