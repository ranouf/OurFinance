import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface SectionNavigationItem {
  id: string;
  label: string;
  href?: readonly string[];
}

@Component({
  selector: 'app-ui-section-navigation',
  imports: [RouterLink],
  template: `
    <nav class="p-3"
         [class.rounded-3xl]="!embedded"
         [class.border]="!embedded"
         [class.border-pop-border]="!embedded"
         [class.bg-white]="!embedded"
         [class.shadow-pop-card]="!embedded"
         [attr.aria-label]="ariaLabel">
      @for (item of items; track item.id) {
        @if (item.href) {
          <a class="mb-1 flex min-h-12 items-center rounded-xl px-4 font-bold hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary"
             [class.bg-pop-lavender]="activeId === item.id"
             [class.text-pop-primary-dark]="activeId === item.id"
             [routerLink]="item.href"
             [attr.aria-current]="activeId === item.id ? 'page' : null">{{ item.label }}</a>
        } @else {
          <button class="mb-1 flex min-h-12 w-full items-center rounded-xl px-4 text-left font-bold hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary"
                  [class.bg-pop-lavender]="activeId === item.id"
                  [class.text-pop-primary-dark]="activeId === item.id"
                  type="button"
                  [attr.aria-current]="activeId === item.id ? 'page' : null"
                  (click)="selected.emit(item.id)">{{ item.label }}</button>
        }
      }
    </nav>
  `,
})
export class UiSectionNavigation {
  @Input() embedded = false;
  @Input({ required: true }) items: readonly SectionNavigationItem[] = [];
  @Input({ required: true }) activeId = '';
  @Input({ required: true }) ariaLabel = '';
  @Output() readonly selected = new EventEmitter<string>();
}
