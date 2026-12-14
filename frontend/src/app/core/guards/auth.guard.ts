import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Protects private Sanctuary routes (`/home`, `/session`, `/history`, `/settings/*`).
 * Verifies the HttpOnly session cookie via `/api/auth/me` and redirects signed-out users to `/login`.
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) {
    return true;
  }
  return auth.ensureSession().pipe(
    map((authenticated) => (authenticated ? true : router.createUrlTree(['/login']))),
  );
};
