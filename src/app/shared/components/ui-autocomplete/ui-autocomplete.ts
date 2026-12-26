import { LucideDynamicIcon } from '@lucide/angular';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output, signal } from '@angular/core';
import { UiMoreLinkDirective } from '../ui-link/ui-link.directives';
import { UiListItem } from '../ui-list-item/ui-list-item';

export interface UiAutocompleteOption {
  readonly id: string;
  readonly groupId?: string;
  readonly title: string;
  readonly detail: string;
  readonly parts?: readonly { readonly label: string; readonly percent: number; readonly amount: string }[];
  readonly impact?: { readonly label: string; readonly amount: string; readonly positive: boolean };
  readonly amount?: string;
  readonly icon?: string;
  readonly iconClass?: string;
}

export interface UiAutocompleteSection {
  readonly kind: 'expenses' | 'groups' | 'participants';
  readonly title: string;
  readonly emptyLabel: string;
  readonly options: readonly UiAutocompleteOption[];
}

@Component({
  selector: 'app-ui-autocomplete',
  imports: [LucideDynamicIcon, UiListItem, UiMoreLinkDirective],
  templateUrl: './ui-autocomplete.html',
})
export class UiAutocomplete {
  @Input() sections: readonly UiAutocompleteSection[] = [];
  @Input() loading = false;
  @Input() expanded = false;
  @Input() label = '';
  @Input() placeholder = '';
  @Input() loadingLabel = '';
  @Input() moreLabel = '';
  @Output() readonly queryChange = new EventEmitter<string>();
  @Output() readonly submitted = new EventEmitter<string>();
  @Output() readonly selected = new EventEmitter<{ kind: UiAutocompleteSection['kind']; option: UiAutocompleteOption }>();
  @Output() readonly moreRequested = new EventEmitter<UiAutocompleteSection['kind']>();
  readonly open = signal(false);
  query = '';

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  update(event: Event): void {
    this.query = (event.target as HTMLInputElement).value;
    this.open.set(!!this.query.trim());
    this.queryChange.emit(this.query.trim());
  }

  clear(): void { this.query = ''; this.open.set(false); }

  submit(event: Event): void {
    event.preventDefault();
    this.open.set(false);
    this.submitted.emit(this.query.trim());
  }

  choose(kind: UiAutocompleteSection['kind'], option: UiAutocompleteOption): void {
    this.open.set(false);
    this.selected.emit({ kind, option });
  }

  parts(title: string): { before: string; match: string; after: string } {
    const term = this.query.trim();
    const index = title.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
    if (!term || index < 0) return { before: title, match: '', after: '' };
    return { before: title.slice(0, index), match: title.slice(index, index + term.length), after: title.slice(index + term.length) };
  }

  @HostListener('document:click', ['$event'])
  closeOutside(event: MouseEvent): void { if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false); }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void { this.open.set(false); }
}
