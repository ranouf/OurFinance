import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';

/** Catalogue réservé au développement : la route n'existe pas dans le build de production. */
export const galleryRoutes: Routes = isDevMode() ? [
  { path: 'ui/components', loadComponent: () => import('../templates/gallery-layout/gallery-layout.component').then(m => m.GalleryLayoutComponent), children: [
    { path: '', loadComponent: () => import('./gallery/gallery.component').then(m => m.GalleryComponent) },
  ] },
] : [];
