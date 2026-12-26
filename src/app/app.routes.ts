import { Routes } from '@angular/router';
import { accountIndexGuard } from './features/account/account-index-guard';
import type { ExpensesPage } from './features/expenses/expenses-page';
import { galleryRoutes } from './gallery/gallery.routes';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: '',
    loadComponent: () => import('./templates/public-layout').then((m) => m.PublicLayout),
    children: [
      { path: 'login', loadComponent: () => import('./login-page').then((m) => m.LoginPage) },
      { path: 'join', loadComponent: () => import('./app-pages').then((m) => m.JoinPage) },
    ],
  },
  {
    path: '',
    loadComponent: () => import('./templates/application-layout').then((m) => m.ApplicationLayout),
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./app-pages').then((m) => m.DashboardPage),
      },
      { path: 'groups', loadComponent: () => import('./app-pages').then((m) => m.GroupsPage) },
      {
        path: 'expenses',
        loadComponent: () =>
          import('./features/expenses/expenses-page').then((m) => m.ExpensesPage),
        canDeactivate: [
          (component: ExpensesPage | null) => component?.app.confirmLeaveExpensePage() ?? true,
        ],
      },
      {
        path: 'statistics',
        loadComponent: () => import('./app-pages').then((m) => m.StatisticsPage),
      },
      {
        path: 'balances',
        loadComponent: () =>
          import('./features/balances/balances-page').then((m) => m.BalancesPage),
      },
      {
        path: 'account',
        loadComponent: () => import('./features/account/account-page').then((m) => m.AccountPage),
        canActivate: [accountIndexGuard],
      },
      {
        path: 'account/:section',
        loadComponent: () => import('./features/account/account-page').then((m) => m.AccountPage),
      },
    ],
  },
  ...galleryRoutes,
  { path: '**', redirectTo: 'dashboard' },
];
