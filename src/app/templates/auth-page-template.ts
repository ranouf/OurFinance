import { Component, Input } from '@angular/core';
import { UiBanner } from '../shared/components/ui-banner/ui-banner';

@Component({
  selector: 'app-auth-page-template',
  imports: [UiBanner],
  template: `
    <div class="mx-auto w-full max-w-6xl">
      <div class="mb-4 empty:hidden"><ng-content select="[pageHeading]" /></div>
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
                       [hideOnMobile]="hideBannerOnMobile">
          <ng-content select="[bannerCopy]" />
        </app-ui-banner>
      }
      <div class="mt-5"><ng-content /></div>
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
  @Input() hideBannerOnMobile = false;
}
