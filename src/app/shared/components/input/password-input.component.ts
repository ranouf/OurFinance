import { LucideDynamicIcon } from '@lucide/angular';
import { Component, forwardRef } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { InputComponent, type InputKind } from './input.component';

@Component({
  selector: 'app-password-input',
  imports: [LucideDynamicIcon],
  templateUrl: './input.component.html',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => PasswordInputComponent),
      multi: true,
    },
  ],
})
export class PasswordInputComponent extends InputComponent {
  override type: InputKind = 'password';
}
