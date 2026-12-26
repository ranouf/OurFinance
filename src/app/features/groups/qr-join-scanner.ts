import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, signal } from '@angular/core';
import type { IScannerControls } from '@zxing/browser';
import { validateInviteLink } from '../../core/firebase/pending-invite';
import { language } from '../../shared/utils/i18n';

const copy = {
  fr: { title: 'Scanner un QR d’invitation', starting: 'Ouverture de l’appareil photo…', active: 'Place le QR dans le cadre.', unavailable: 'Appareil photo indisponible. Touche « Retour aux choix » pour saisir le code ou le lien.', stopped: 'Appareil photo arrêté.', invalid: 'Ce QR ne contient pas un lien d’invitation OurFinance valide.', stop: 'Arrêter la caméra', retry: 'Réessayer le scan' },
  en: { title: 'Scan an invitation QR code', starting: 'Opening the camera…', active: 'Place the QR code in the frame.', unavailable: 'Camera unavailable. Use “Back to choices” to enter the code or link.', stopped: 'Camera stopped.', invalid: 'This QR code does not contain a valid OurFinance invitation link.', stop: 'Stop camera', retry: 'Try scanning again' },
  ja: { title: '招待QRコードを読み取る', starting: 'カメラを起動しています…', active: 'QRコードを枠内に入れてください。', unavailable: 'カメラを使用できません。「選択に戻る」からコードまたはリンクを入力してください。', stopped: 'カメラを停止しました。', invalid: '有効なOurFinanceの招待リンクではありません。', stop: 'カメラを停止', retry: '再度読み取る' },
};

@Component({
  selector: 'app-qr-join-scanner',
  template: `
    <section class="rounded-2xl bg-pop-lavender p-4" [attr.aria-label]="text().title">
      <h3 class="font-black">{{ text().title }}</h3>
      <p class="mt-1 text-sm" role="status">{{ status() === 'starting' ? text().starting : status() === 'active' ? text().active : status() === 'invalid' ? text().invalid : status() === 'stopped' ? text().stopped : text().unavailable }}</p>
      <video #preview class="mt-3 aspect-square w-full rounded-xl bg-pop-text object-cover" [class.hidden]="status() === 'unavailable' || status() === 'stopped'" autoplay muted playsinline [attr.aria-label]="text().title"></video>
      <button class="mt-3 min-h-11 rounded-pop-control bg-white px-4 text-sm font-extrabold text-pop-primary-dark focus-visible:outline-2 focus-visible:outline-pop-primary" type="button" (click)="status() === 'active' || status() === 'starting' ? stop() : start()">{{ status() === 'active' || status() === 'starting' ? text().stop : text().retry }}</button>
    </section>
  `,
})
export class QrJoinScanner implements AfterViewInit, OnDestroy {
  @ViewChild('preview') preview?: ElementRef<HTMLVideoElement>;
  readonly text = () => copy[language()];
  readonly status = signal<'starting' | 'active' | 'invalid' | 'stopped' | 'unavailable'>('starting');
  private controls?: IScannerControls;
  private generation = 0;

  ngAfterViewInit(): void { void this.start(); }
  ngOnDestroy(): void { this.stop(); }

  async start(): Promise<void> {
    const generation = ++this.generation;
    this.status.set('starting');
    if (!this.preview || !navigator.mediaDevices?.getUserMedia) { this.status.set('unavailable'); return; }
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (generation !== this.generation) return;
      const controls = await new BrowserQRCodeReader().decodeFromVideoDevice(undefined, this.preview.nativeElement, result => {
        if (!result || generation !== this.generation) return;
        try {
          const link = validateInviteLink(result.getText(), window.location.origin);
          this.stop();
          window.location.assign(link);
        } catch { this.status.set('invalid'); }
      });
      if (generation !== this.generation) { controls.stop(); return; }
      this.controls = controls;
      this.status.set('active');
    } catch { if (generation === this.generation) this.status.set('unavailable'); }
  }

  stop(): void {
    this.generation++;
    this.controls?.stop();
    this.controls = undefined;
    const stream = this.preview?.nativeElement.srcObject;
    if (stream instanceof MediaStream) stream.getTracks().forEach(track => track.stop());
    this.status.set('stopped');
  }
}
