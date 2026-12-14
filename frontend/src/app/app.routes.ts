import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { AppShell } from './layout/shell';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · Epictenes',
    loadComponent: () => import('./features/auth/login').then((m) => m.LoginPage),
  },
  {
    path: 'entrar',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'register',
    title: 'Create account · Epictenes',
    loadComponent: () => import('./features/auth/register').then((m) => m.RegisterPage),
  },
  {
    path: 'forgot-password',
    title: 'Reset password · Epictenes',
    loadComponent: () =>
      import('./features/auth/forgot-password').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'olvide-contrasena',
    redirectTo: 'forgot-password',
    pathMatch: 'full',
  },
  {
    path: 'reset-password',
    title: 'Choose new passphrase · Epictenes',
    loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'restablecer',
    title: 'Choose new passphrase · Epictenes',
    loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'verify-email',
    title: 'Verify email · Epictenes',
    loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmailPage),
  },
  {
    path: 'verificar',
    title: 'Verify email · Epictenes',
    loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmailPage),
  },
  {
    path: '',
    component: AppShell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        title: 'Home · Epictenes',
        loadComponent: () => import('./features/home/home').then((m) => m.HomePage),
      },
      {
        path: 'session',
        title: 'Voice Session · Epictenes',
        loadComponent: () => import('./features/session/session').then((m) => m.SessionPage),
      },
      {
        path: 'history',
        title: 'Session History · Epictenes',
        loadComponent: () => import('./features/history/history').then((m) => m.HistoryPage),
      },
      {
        path: 'history/:id',
        title: 'Session Detail · Epictenes',
        loadComponent: () =>
          import('./features/history/session-detail').then((m) => m.SessionDetailPage),
      },
      {
        path: 'settings',
        title: 'Settings · Epictenes',
        loadComponent: () =>
          import('./features/settings/settings-menu').then((m) => m.SettingsMenuPage),
      },
      {
        path: 'settings/profile',
        title: 'Profile · Epictenes',
        loadComponent: () => import('./features/settings/profile').then((m) => m.ProfilePage),
      },
      {
        path: 'settings/aspect',
        title: 'Aspect · Epictenes',
        loadComponent: () => import('./features/settings/aspect').then((m) => m.AspectPage),
      },
      {
        path: 'settings/configuration',
        title: 'Configuration · Epictenes',
        loadComponent: () =>
          import('./features/settings/configuration').then((m) => m.ConfigurationPage),
      },
      {
        path: 'settings/account',
        title: 'Account · Epictenes',
        loadComponent: () => import('./features/settings/account').then((m) => m.AccountPage),
      },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
