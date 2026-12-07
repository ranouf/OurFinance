import { Component, Input } from '@angular/core';

export const uiButtonVariants = [
  'primary',
  'coral',
  'secondary',
  'outline',
  'ghost',
  'danger',
] as const;
export type UiButtonVariant = (typeof uiButtonVariants)[number];

@Component({
  selector: 'app-ui-button',
  host: { class: 'inline-flex align-middle', '[class.w-full]': 'block' },
  templateUrl: './ui-button.html',
})
export class UiButton {
  @Input() variant: UiButtonVariant = 'primary';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() type: 'button' | 'submit' | 'reset' = 'button';
  @Input() disabled = false;
  @Input() loading = false;
  @Input() block = false;
  @Input() icon: 'plus' | undefined;
}
