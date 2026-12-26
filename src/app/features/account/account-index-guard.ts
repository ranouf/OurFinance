import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

/** Sous cette largeur, les sections de Mon compte sont dans le menu de l'avatar, pas dans la page. */
export const accountNavigationQuery = '(min-width: 768px)';

/** Sur mobile, `/account` ouvre Profil. Les anciennes ancres restent traitées par la page Compte. */
export const accountIndexGuard: CanActivateFn = route =>
  route.fragment || window.matchMedia(accountNavigationQuery).matches
    ? true
    : inject(Router).createUrlTree(['/account/profile'], { queryParams: route.queryParams });
