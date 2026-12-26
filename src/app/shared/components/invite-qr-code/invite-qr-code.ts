import { Component, HostListener, Input, signal } from '@angular/core';
import { QRCodeComponent } from 'angularx-qrcode';

@Component({
  selector: 'app-invite-qr-code',
  imports: [QRCodeComponent],
  template: `
    <div class="mx-auto w-fit max-w-full rounded-2xl bg-white p-2 shadow-sm sm:p-4" role="img" [attr.aria-label]="label">
      <qrcode [qrdata]="link" [width]="compact ? (qrWidth() < 200 ? 120 : 144) : qrWidth()" [margin]="4" [errorCorrectionLevel]="'M'" [ariaLabel]="label" />
    </div>
    <div class="mt-3 flex flex-wrap justify-center gap-2">
      @if (showCopy) { <button class="min-h-11 rounded-pop-control bg-pop-primary px-4 py-2 text-sm font-extrabold text-white" type="button" (click)="copy()">{{ copyLabel }}</button> }
      @if (shareLabel && canShare()) { <button class="min-h-11 rounded-pop-control border border-pop-primary bg-white px-4 py-2 text-sm font-extrabold text-pop-primary-dark" type="button" (click)="share()">{{ shareLabel }}</button> }
    </div>
    @if (message()) { <p class="mt-2 text-center text-sm" role="status">{{ message() }}</p> }
  `,
})
export class InviteQrCode {
  @Input({ required: true }) link = '';
  @Input({ required: true }) label = '';
  @Input({ required: true }) copyLabel = '';
  @Input({ required: true }) shareLabel = '';
  @Input({ required: true }) copiedLabel = '';
  @Input({ required: true }) failedLabel = '';
  @Input() compact = false;
  @Input() showCopy = true;
  readonly message = signal('');
  readonly canShare = signal(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  readonly qrWidth = signal(typeof window === 'undefined' ? 256 : this.widthFor(window.innerWidth));

  @HostListener('window:resize') onResize(): void { this.qrWidth.set(this.widthFor(window.innerWidth)); }
  private widthFor(viewport: number): number { return viewport < 350 ? 160 : viewport < 480 ? 208 : 256; }

  async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(this.link); this.message.set(this.copiedLabel); }
    catch { this.message.set(this.failedLabel); }
  }

  async share(): Promise<void> {
    try { await navigator.share({ url: this.link }); this.message.set(this.copiedLabel); }
    catch { this.message.set(this.failedLabel); }
  }
}
