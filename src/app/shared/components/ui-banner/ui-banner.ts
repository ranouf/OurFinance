import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-ui-banner',
  templateUrl: './ui-banner.html',
  styleUrl: './ui-banner.css',
  host: {
    '[class.banner-xl]': "mobileBreakpoint === 'xl'",
    '[class.mobile-only-copy]': 'mobileOnlyCopy',
    '[class.hide-on-mobile]': 'hideOnMobile',
    '[class.desktop-art-left]': "desktopArtShift === 'left'",
    '[class.hat-overflow]': 'hatOverflow',
    '[class.scooter-overflow]': "artOverhang === 'scooter'",
    '[class.giraffe-overflow]': "artOverhang === 'giraffe'",
  },
})
export class UiBanner {
  @Input({ required: true }) desktopSrc = '';
  /** Scène mobile pleine, au format 3:1 et sans coin arrondi : le composant découpe les coins. */
  @Input({ required: true }) mobileSrc = '';
  /** Objet détouré qui dépasse du bandeau mobile (1920 × 860, soit 110 px au-dessus et au-dessous). */
  @Input() mobileOverhangSrc = '';
  @Input() desktopWidth = 1205;
  @Input() desktopHeight = 247;
  @Input() mobileWidth = 1920;
  @Input() mobileHeight = 640;
  @Input() mobileBreakpoint: 'md' | 'xl' = 'md';
  @Input() variant: 'stacked' | 'overlay-left' | 'overlay-right' = 'stacked';
  @Input() mobileOnlyCopy = false;
  @Input() desktopArtShift: 'none' | 'left' = 'none';
  @Input() hatOverflow = false;
  @Input() artOverhang: 'none' | 'scooter' | 'cart' | 'giraffe' = 'none';
  @Input() hideOnMobile = false;
}
