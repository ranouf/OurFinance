import { Component, Input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { UiIconBadge, type UiIconTone } from '../ui-icon-badge/ui-icon-badge';

export interface UiListItemPart {
  readonly label: string;
  readonly percent: number;
  readonly amount: string;
}

@Component({
  selector: 'app-ui-list-item',
  host: { class: 'block min-w-0 w-full' },
  imports: [LucideDynamicIcon, UiIconBadge],
  templateUrl: './ui-list-item.html',
})
export class UiListItem {
  @Input({ required: true }) title = '';
  @Input() detail = '';
  @Input() secondaryDetail = '';
  @Input() amount = '';
  @Input() icon = '';
  @Input() iconClass = '';
  @Input() badgeName?: UiIconBadge['name'];
  @Input() badgeTone: UiIconTone = 'violet';
  @Input() amountTone: 'positive' | 'negative' | 'neutral' = 'neutral';
  @Input() impact?: { readonly label: string; readonly amount: string; readonly positive: boolean };
  @Input() parts?: readonly UiListItemPart[];
  @Input() query = '';
  @Input() variant: 'expense' | 'group' | 'participant' = 'expense';
  @Input() compact = false;
  @Input() chevron = false;

  titleParts(): { before: string; match: string; after: string } {
    const term = this.query.trim();
    const index = this.title.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
    if (!term || index < 0) return { before: this.title, match: '', after: '' };
    return { before: this.title.slice(0, index), match: this.title.slice(index, index + term.length), after: this.title.slice(index + term.length) };
  }
}
