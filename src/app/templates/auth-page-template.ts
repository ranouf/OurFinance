import { Component, Input } from '@angular/core';
import { UiBanner } from '../shared/components/ui-banner/ui-banner';

@Component({
  selector: 'app-auth-page-template',
  imports: [UiBanner],
  template: `
    <div class="mx-auto w-full max-w-6xl">
      @if (headingPlacement !== 'none') {
        <div class="mb-4"
             [class.max-md:hidden]="headingPlacement === 'desktop'"
             [class.max-lg:hidden]="headingPlacement === 'large'"
             [class.md:hidden]="headingPlacement === 'mobile'"><ng-content select="[pageHeading]" /></div>
      }
      @if (showBanner) {
        <app-ui-banner [desktopSrc]="desktopSrc"
                       [mobileSrc]="mobileSrc"
                       [mobileBreakpoint]="mobileBreakpoint"
                       [variant]="textPosition"
                       [desktopWidth]="desktopWidth"
                       [desktopHeight]="desktopHeight"
                       [mobileWidth]="mobileWidth"
                       [mobileHeight]="mobileHeight"
                       [mobileOnlyCopy]="mobileOnlyCopy"
                       [desktopArtShift]="desktopArtShift"
                       [hatOverflow]="hatOverflow"
                       [artOverhang]="artOverhang"
                       [hideOnMobile]="hideBannerOnMobile">
          <ng-content select="[bannerCopy]" />
        </app-ui-banner>
      }
      <div [class.mt-2]="compactBodyGap && artOverhang !== 'cart' && artOverhang !== 'scooter'"
           [class.mt-5]="!compactBodyGap && artOverhang !== 'cart' && artOverhang !== 'scooter'"
           [class.mt-8]="artOverhang === 'cart'"
           [class.mt-10]="artOverhang === 'scooter'"
           [class.xl:mt-14]="artOverhang === 'scooter'"
           [class.max-sm:mt-0]="!showBanner"
           [class.max-lg:mt-0]="hideBannerOnMobile"><ng-content /></div>
    </div>
  `,
})
export class AuthPageTemplate {
  @Input() desktopSrc = '';
  @Input() mobileSrc = '';
  @Input() mobileBreakpoint: 'md' | 'xl' = 'md';
  @Input() textPosition: 'stacked' | 'overlay-left' | 'overlay-right' = 'stacked';
  @Input() desktopWidth = 1205;
  @Input() desktopHeight = 247;
  @Input() mobileWidth = 1942;
  @Input() mobileHeight = 809;
  @Input() showBanner = true;
  @Input() mobileOnlyCopy = false;
  @Input() desktopArtShift: 'none' | 'left' = 'none';
  @Input() hatOverflow = false;
  @Input() artOverhang: 'none' | 'scooter' | 'cart' | 'giraffe' = 'none';
  @Input() hideBannerOnMobile = false;
  @Input() headingPlacement: 'none' | 'desktop' | 'large' | 'mobile' | 'both' = 'none';
  @Input() compactBodyGap = false;
}
