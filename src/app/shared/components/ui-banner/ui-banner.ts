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
    '[class.cart-overflow]': "artOverhang === 'cart'",
    '[class.giraffe-overflow]': "artOverhang === 'giraffe'",
  },
})
export class UiBanner {
  @Input({ required: true }) desktopSrc = '';
  @Input({ required: true }) mobileSrc = '';
  @Input() desktopWidth = 1205;
  @Input() desktopHeight = 247;
  @Input() mobileWidth = 1942;
  @Input() mobileHeight = 809;
  @Input() mobileBreakpoint: 'md' | 'xl' = 'md';
  @Input() variant: 'stacked' | 'overlay-left' | 'overlay-right' = 'stacked';
  @Input() mobileOnlyCopy = false;
  @Input() desktopArtShift: 'none' | 'left' = 'none';
  @Input() hatOverflow = false;
  @Input() artOverhang: 'none' | 'scooter' | 'cart' | 'giraffe' = 'none';
  @Input() hideOnMobile = false;
}
