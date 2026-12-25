import { Component, Input } from '@angular/core';
import { UiBanner } from '../shared/components/ui-banner/ui-banner';

@Component({
  selector: 'app-auth-page-template',
  imports: [UiBanner],
  template: `
    <div class="mx-auto w-full max-w-6xl">
      @if (showBanner) {
        <app-ui-banner mobileBreakpoint="xl"
                       [desktopSrc]="desktopSrc"
                       [mobileSrc]="mobileSrc"
                       [variant]="textPosition"
                       [desktopWidth]="desktopWidth"
                       [desktopHeight]="desktopHeight"
                       [hatOverflow]="hatOverflow"
                       [artOverhang]="artOverhang">
          <h1 class="text-[clamp(1rem,5vw,1.4rem)] font-black leading-tight sm:text-3xl">{{ bannerTitle }}</h1>
          <p class="mt-1 hidden max-w-56 text-sm leading-snug sm:block xl:max-w-none">{{ bannerIntro }}</p>
        </app-ui-banner>
      }
      <div [class.mt-5]="artOverhang !== 'cart' && artOverhang !== 'scooter'"
           [class.mt-8]="artOverhang === 'cart'"
           [class.mt-10]="artOverhang === 'scooter'"
           [class.xl:mt-14]="artOverhang === 'scooter'"
           [class.max-sm:mt-0]="!showBanner"><ng-content /></div>
    </div>
  `,
})
export class AuthPageTemplate {
  @Input() bannerTitle = '';
  @Input() bannerIntro = '';
  @Input() desktopSrc = '';
  @Input() mobileSrc = '';
  @Input() textPosition: 'stacked' | 'overlay-left' | 'overlay-right' = 'stacked';
  @Input() desktopWidth = 1205;
  @Input() desktopHeight = 247;
  @Input() showBanner = true;
  @Input() hatOverflow = false;
  @Input() artOverhang: 'none' | 'scooter' | 'cart' | 'giraffe' = 'none';
}
