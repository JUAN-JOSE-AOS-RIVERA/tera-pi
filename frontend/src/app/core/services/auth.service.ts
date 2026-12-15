import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { ApiService } from './api.service';

export interface AuthUser {
  email: string;
  nombre: string;
  email_verificado: boolean;
}

export interface RegisterPayload {
  email: string;
  nombre: string;
  password: string;
  mayor_de_edad: true;
  acepta_terminos: true;
  acepta_privacidad: true;
  acepta_datos_salud: true;
}

export interface MessageResponse {
  detail: string;
}

/**
 * Extracts a user-facing error message from a FastAPI HttpErrorResponse.
 */
export function extractApiError(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return 'Unable to reach the server. Please verify that the backend is running.';
  }
  const detail = (error.error as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) => (typeof item === 'object' && item && 'msg' in item ? String(item.msg) : ''))
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join(' ');
    }
  }
  return fallback;
}

/**
 * Real auth session service backed by the Epictenes FastAPI `/api/auth/*` endpoints
 * and HttpOnly session cookies (`__Host-tera_sesion`, ADR-004).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);

  readonly currentUser = signal<AuthUser | null>(null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  private sessionChecked = false;
  private inFlightSession$: Observable<boolean> | null = null;

  /**
   * Ensures session state has been synchronized with `GET /api/auth/me`.
   * Reuses an already-verified session or an in-flight request.
   */
  ensureSession(): Observable<boolean> {
    if (this.isAuthenticated()) {
      return of(true);
    }
    if (this.sessionChecked) {
      return of(false);
    }
    if (this.inFlightSession$) {
      return this.inFlightSession$;
    }
    this.inFlightSession$ = this.api.get<AuthUser>('/api/auth/me').pipe(
      tap((user) => {
        this.currentUser.set(user);
        this.sessionChecked = true;
      }),
      map(() => true),
      catchError(() => {
        this.currentUser.set(null);
        this.sessionChecked = true;
        return of(false);
      }),
      finalize(() => {
        this.inFlightSession$ = null;
      }),
      shareReplay(1),
    );
    return this.inFlightSession$;
  }

  /**
   * Forces a fresh `GET /api/auth/me` check (for example after email verification).
   */
  refreshSession(): Observable<boolean> {
    this.sessionChecked = false;
    return this.ensureSession();
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.api.post<AuthUser>('/api/auth/login', { email, password }).pipe(
      tap((user) => {
        this.currentUser.set(user);
        this.sessionChecked = true;
      }),
    );
  }

  register(payload: RegisterPayload): Observable<MessageResponse> {
    return this.api.post<MessageResponse>('/api/auth/registro', payload);
  }

  verifyEmail(token: string): Observable<MessageResponse> {
    return this.api.post<MessageResponse>('/api/auth/verificar-email', { token }).pipe(
      tap(() => {
        const current = this.currentUser();
        if (current) {
          this.currentUser.set({ ...current, email_verificado: true });
        }
      }),
    );
  }

  resendVerification(): Observable<MessageResponse> {
    return this.api.post<MessageResponse>('/api/auth/reenviar-verificacion', {});
  }

  forgotPassword(email: string): Observable<MessageResponse> {
    return this.api.post<MessageResponse>('/api/auth/olvide-contrasena', { email });
  }

  resetPassword(token: string, password: string): Observable<MessageResponse> {
    return this.api.post<MessageResponse>('/api/auth/restablecer-contrasena', { token, password });
  }

  logout(): Observable<void> {
    return this.api.post<void>('/api/auth/logout', {}).pipe(
      catchError(() => of(void 0)),
      tap(() => {
        this.currentUser.set(null);
        this.sessionChecked = true;
      }),
    );
  }
}
