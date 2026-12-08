import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { App } from '../app';
import { AppShell } from '../shared/components/app-shell/app-shell';

@Component({
  selector: 'app-application-layout',
  imports: [AppShell, RouterOutlet],
  templateUrl: './application-layout.html',
})
export class ApplicationLayout {
  readonly app = inject(App);
}
