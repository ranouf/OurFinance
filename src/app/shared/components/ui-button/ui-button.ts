import { Component, Input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

export const uiButtonVariants = [
  'primary',
  'coral',
  'secondary',
  'outline',
  'ghost',
  'soft',
  'danger',
] as const;
export type UiButtonVariant = (typeof uiButtonVariants)[number];

@Component({
  imports: [LucideDynamicIcon],
  selector: 'app-ui-button',
  host: {
    class: 'inline-flex align-middle',
    '[class.w-full]': 'block',
    '[class.max-sm:w-full]': 'mobileBlock',
  },
  templateUrl: './ui-button.html',
})
export class UiButton {
  @Input() variant: UiButtonVariant = 'primary';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() type: 'button' | 'submit' | 'reset' = 'button';
  @Input() disabled = false;
  @Input() loading = false;
  @Input() block = false;
  @Input() mobileBlock = false;
  @Input() icon:
    | 'plus'
    | 'qr-code'
    | 'user-round-plus'
    | 'archive'
    | 'link-2'
    | 'log-out'
    | 'chevron-right'
    | undefined;
  @Input() ariaLabel = '';
}
