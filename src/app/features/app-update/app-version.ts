import { Component, HostListener, Input, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiDialog } from '../../shared/components/ui-dialog/ui-dialog';
import { UiToast } from '../../shared/components/ui-toast/ui-toast';
import { appUpdateText } from './app-update-text';
import { AppUpdater, TapSequence, runningVersion, versionLabel } from './app-updater';

type UpdateMessage = 'checking' | 'updating' | 'current' | 'offline' | 'failed';

/** Numéro de version posé sur le paysage ; trois appuis chargent la version déployée. */
@Component({
  selector: 'app-version',
  imports: [UiButton, UiDialog, UiToast],
  templateUrl: './app-version.html',
  styleUrl: './app-version.css',
})
export class AppVersion implements OnDestroy {
  @Input() unsaved = false;
  @ViewChild('confirmDialog') confirmDialog?: UiDialog;
  readonly text = appUpdateText;
  readonly label = versionLabel(runningVersion);
  readonly message = signal<UpdateMessage | null>(null);
  private readonly updater = new AppUpdater(inject(SwUpdate));
  private readonly taps = new TapSequence();
  private busy = false;
  private hideTimer?: ReturnType<typeof setTimeout>;
  private confirmResolver?: (accepted: boolean) => void;

  @HostListener('document:visibilitychange') onVisibilityChange(): void {
    if (document.visibilityState === 'visible') this.updater.checkInBackground();
  }
  ngOnDestroy(): void { clearTimeout(this.hideTimer); this.answer(false); }

  onTap(): void {
    if (!this.busy && this.taps.tap(performance.now())) void this.update();
  }
  answer(accepted: boolean): void {
    const resolve = this.confirmResolver;
    this.confirmResolver = undefined;
    if (accepted) this.confirmDialog?.close();
    resolve?.(accepted);
  }

  private async update(): Promise<void> {
    this.busy = true;
    this.show('checking');
    const outcome = await this.updater.update(() => this.confirmIfUnsaved(), () => this.show('updating'));
    if (outcome === 'reloading') return;
    this.busy = false;
    if (outcome === 'cancelled') { this.show(null); return; }
    this.show(outcome);
    this.hideTimer = setTimeout(() => this.message.set(null), 5000);
  }
  private confirmIfUnsaved(): Promise<boolean> {
    // Angular marque « ng-dirty » tout champ modifié à la main.
    if (!this.unsaved && !document.querySelector('main .ng-dirty')) return Promise.resolve(true);
    this.show(null);
    return new Promise(resolve => { this.confirmResolver = resolve; this.confirmDialog?.open(); });
  }
  private show(message: UpdateMessage | null): void {
    clearTimeout(this.hideTimer);
    this.message.set(message);
  }
}
