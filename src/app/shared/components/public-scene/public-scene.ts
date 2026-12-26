import { Component, Input } from '@angular/core';

/** Marque et illustration des pages publiques : connexion (« login ») et invitation. */
@Component({
  selector: 'app-public-scene',
  templateUrl: './public-scene.html',
  styleUrl: './public-scene.css',
  host: { '[class.mobile-only]': 'mobileOnly' },
})
export class PublicScene {
  @Input() scene: 'login' | 'invitation' = 'login';
  /** Pour les messages courts, qui gardent une simple carte sans image à partir de 768 px. */
  @Input() mobileOnly = false;

  get mobileSrc(): string {
    return this.scene === 'invitation'
      ? '/illustrations/invitation-terrace-mobile.webp'
      : '/illustrations/login-friends-mobile.webp';
  }
  /** Objet détouré (1140 × 240) dont les 110 px du haut dépassent de la scène mobile. */
  get overhangSrc(): string {
    return this.scene === 'invitation'
      ? '/illustrations/invitation-terrace-mobile-overhang.webp'
      : '/illustrations/login-friends-mobile-overhang.webp';
  }
  get desktopSrc(): string {
    return this.scene === 'invitation'
      ? '/illustrations/invitation-terrace-desktop.webp'
      : '/illustrations/login-terrace-desktop.webp';
  }
}
