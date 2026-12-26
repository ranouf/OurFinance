import { Directive, Input } from '@angular/core';

/** « Tout voir » : même taille, même alignement à droite et même survol partout, sur un lien ou un bouton. */
@Directive({
  selector: 'a[appUiMoreLink], button[appUiMoreLink]',
  host: {
    class: '-my-2 -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-pop-control px-2 text-sm font-bold text-pop-primary-dark hover:bg-pop-lavender focus-visible:outline-2 focus-visible:outline-pop-primary disabled:cursor-not-allowed disabled:opacity-50',
  },
})
export class UiMoreLinkDirective {}

/** Lien de navigation présenté comme `app-ui-button`, dont il reprend les variantes. */
@Directive({
  selector: 'a[appUiButtonLink]',
  host: {
    class: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-pop-control border px-4 text-sm font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pop-primary-dark',
    '[class.border-pop-border]': "variant === 'secondary'",
    '[class.bg-white]': "variant === 'secondary'",
    '[class.text-pop-primary-dark]': "variant === 'secondary'",
    '[class.hover:bg-pop-lavender]': "variant === 'secondary'",
    '[class.border-pop-coral]': "variant === 'coral'",
    '[class.ui-button-coral]': "variant === 'coral'",
    '[class.hover:brightness-95]': "variant === 'coral'",
  },
})
export class UiButtonLinkDirective { @Input() variant: 'secondary' | 'coral' = 'secondary'; }
